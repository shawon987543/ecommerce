import {
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';

import { createHash, randomBytes } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { EmailVerificationToken } from '../database/entities/email-verification-token.entity.js';
import { MailService } from '../mail/mail.service.js';

import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as argon2 from 'argon2';
import { QueryFailedError, Repository } from 'typeorm';

import { UserAccount } from '../database/entities/user-account.entity.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(UserAccount)
    private readonly userRepository: Repository<UserAccount>,

    @InjectRepository(EmailVerificationToken)
    private readonly verificationTokenRepository: Repository<EmailVerificationToken>,

    private readonly jwtService: JwtService,
    private readonly mailService: MailService,
    private readonly configService: ConfigService,
  ) {}

  async register(registerDto: RegisterDto) {
    const email = registerDto.email.trim().toLowerCase();

    const existingUser = await this.userRepository.findOne({
      where: { email },
    });

    if (existingUser) {
      throw new ConflictException('An account with this email already exists.');
    }

    const passwordHash = await argon2.hash(registerDto.password, {
      type: argon2.argon2id,
    });

    const user = this.userRepository.create({
      email,
      passwordHash,
      role: 'CUSTOMER',
      status: 'PENDING_VERIFICATION',
    });

    let savedUser: UserAccount;

    try {
      savedUser = await this.userRepository.save(user);
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error as QueryFailedError & { driverError?: { code?: string } })
          .driverError?.code === '23505'
      ) {
        throw new ConflictException(
          'An account with this email already exists.',
        );
      }

      throw error;
    }

    // Generate a cryptographically secure 256-bit token.
    const verificationToken = randomBytes(32).toString('hex');

    // Store only the SHA-256 hash, never the original token.
    const tokenHash = createHash('sha256')
      .update(verificationToken)
      .digest('hex');

    const verificationTokenRecord = this.verificationTokenRepository.create({
      userId: savedUser.id,
      tokenHash,
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
      usedAt: null,
    });

    await this.verificationTokenRepository.save(verificationTokenRecord);

    // Build the verification URL using the configured frontend origin.
    const frontendUrl = this.configService.getOrThrow<string>('FRONTEND_URL');
    const verificationUrl = new URL('/verify-email', frontendUrl);

    verificationUrl.searchParams.set('token', verificationToken);

    // Send the verification email.
    await this.mailService.sendVerificationEmail(
      savedUser.email,
      verificationUrl.toString(),
    );

    return {
      message: 'Registration successful. Please verify your email.',
      user: {
        id: savedUser.id,
        email: savedUser.email,
        role: savedUser.role,
        status: savedUser.status,
        createdAt: savedUser.createdAt,
      },
    };
  }

  async login(loginDto: LoginDto) {
    const email = loginDto.email.trim().toLowerCase();

    const user = await this.userRepository.findOne({
      where: { email },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    const passwordIsValid = await argon2.verify(
      user.passwordHash,
      loginDto.password,
    );

    if (!passwordIsValid) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    if (!user.emailVerifiedAt) {
      throw new ForbiddenException(
        'Please verify your email before logging in.',
      );
    }

    if (user.status !== 'ACTIVE') {
      throw new ForbiddenException('This account is not active.');
    }

    const accessToken = await this.jwtService.signAsync({
      sub: user.id,
      email: user.email,
      role: user.role,
    });

    return {
      accessToken,
      tokenType: 'Bearer',
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        status: user.status,
      },
    };
  }

  async verifyEmail(token: string) {
    const tokenHash = createHash('sha256').update(token).digest('hex');

    return this.userRepository.manager.transaction(async (manager) => {
      const verificationToken = await manager
        .getRepository(EmailVerificationToken)
        .findOne({
          where: { tokenHash },
          lock: { mode: 'pessimistic_write' },
        });

      const now = new Date();

      if (
        !verificationToken ||
        verificationToken.usedAt ||
        verificationToken.expiresAt <= now
      ) {
        throw new BadRequestException('Invalid or expired verification token.');
      }

      const user = await manager.getRepository(UserAccount).findOne({
        where: { id: verificationToken.userId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!user || user.emailVerifiedAt) {
        throw new BadRequestException('Invalid or expired verification token.');
      }

      verificationToken.usedAt = now;
      await manager
        .getRepository(EmailVerificationToken)
        .save(verificationToken);

      user.emailVerifiedAt = now;
      user.status = 'ACTIVE';
      await manager.getRepository(UserAccount).save(user);

      return {
        message: 'Email verified successfully. You can now log in.',
      };
    });
  }
}
