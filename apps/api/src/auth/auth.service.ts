import {
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';

import { PasswordResetToken } from '../database/entities/password-reset-token.entity.js';

import { createHash, randomBytes, randomUUID } from 'node:crypto';

import { RefreshToken } from '../database/entities/refresh-token.entity.js';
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

import { UserProfile } from '../database/entities/user-profile.entity.js';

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

    @InjectRepository(PasswordResetToken)
    private readonly passwordResetTokenRepository: Repository<PasswordResetToken>,

    @InjectRepository(RefreshToken)
    private readonly refreshTokenRepository: Repository<RefreshToken>,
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

    const verificationToken = randomBytes(32).toString('hex');

    const tokenHash = createHash('sha256')
      .update(verificationToken)
      .digest('hex');

    let savedUser: UserAccount;

    try {
      savedUser = await this.userRepository.manager.transaction(
        async (manager) => {
          const userRepository = manager.getRepository(UserAccount);
          const profileRepository = manager.getRepository(UserProfile);
          const verificationTokenRepository = manager.getRepository(
            EmailVerificationToken,
          );

          const user = userRepository.create({
            email,
            passwordHash,
            role: 'CUSTOMER',
            status: 'PENDING_VERIFICATION',
          });

          const createdUser = await userRepository.save(user);

          await profileRepository.insert({
            userId: createdUser.id,
            firstName: null,
            lastName: null,
            phoneNumber: null,
            profileImageUrl: null,
          });

          const verificationTokenRecord = verificationTokenRepository.create({
            userId: createdUser.id,
            tokenHash,
            expiresAt: new Date(Date.now() + 30 * 60 * 1000),
            usedAt: null,
          });

          await verificationTokenRepository.save(verificationTokenRecord);

          return createdUser;
        },
      );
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

    const frontendUrl = this.configService.getOrThrow<string>('FRONTEND_URL');
    const verificationUrl = new URL('/verify-email', frontendUrl);

    verificationUrl.searchParams.set('token', verificationToken);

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

  // Login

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

    return this.userRepository.manager.transaction(async (manager) => {
      // Always lock the user before creating a refresh token.
      const lockedUser = await manager.getRepository(UserAccount).findOne({
        where: { id: user.id },
        lock: { mode: 'pessimistic_write' },
      });

      if (
        !lockedUser ||
        !lockedUser.emailVerifiedAt ||
        lockedUser.status !== 'ACTIVE'
      ) {
        throw new ForbiddenException('This account is not active.');
      }
      // Reject login if the password changed after initial verification.
      if (lockedUser.passwordHash !== user.passwordHash) {
        throw new UnauthorizedException('Invalid email or password.');
      }

      const accessToken = await this.jwtService.signAsync({
        sub: lockedUser.id,
        email: lockedUser.email,
        role: lockedUser.role,
        authVersion: lockedUser.authVersion,
      });
      const refreshToken = randomBytes(32).toString('hex');
      const familyId = randomUUID();

      const tokenHash = createHash('sha256').update(refreshToken).digest('hex');

      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

      const tokenRepository = manager.getRepository(RefreshToken);

      const refreshTokenRecord = tokenRepository.create({
        userId: lockedUser.id,
        tokenHash,
        familyId,
        isPersistent: loginDto.rememberMe ?? false,
        expiresAt,
        usedAt: null,
        revokedAt: null,
      });

      await tokenRepository.save(refreshTokenRecord);

      return {
        accessToken,
        refreshToken,
        tokenType: 'Bearer',
        user: {
          id: lockedUser.id,
          email: lockedUser.email,
          role: lockedUser.role,
          status: lockedUser.status,
        },
      };
    });
  }

  async refresh(rawRefreshToken: string) {
    if (!rawRefreshToken || typeof rawRefreshToken !== 'string') {
      throw new UnauthorizedException('Invalid refresh token.');
    }

    const tokenHash = createHash('sha256')
      .update(rawRefreshToken)
      .digest('hex');

    // Read the owner first without acquiring a row lock.
    const existingToken = await this.refreshTokenRepository.findOne({
      where: { tokenHash },
      select: {
        id: true,
        userId: true,
      },
    });

    if (!existingToken) {
      throw new UnauthorizedException('Invalid or expired refresh token.');
    }

    const result = await this.userRepository.manager.transaction(
      async (manager) => {
        const userRepository = manager.getRepository(UserAccount);
        const tokenRepository = manager.getRepository(RefreshToken);

        // Always lock UserAccount before RefreshToken.
        const user = await userRepository.findOne({
          where: { id: existingToken.userId },
          lock: { mode: 'pessimistic_write' },
        });

        if (!user) {
          return { error: true as const };
        }

        const tokenRecord = await tokenRepository.findOne({
          where: { tokenHash, userId: user.id },
          lock: { mode: 'pessimistic_write' },
        });

        const now = new Date();

        if (!tokenRecord) {
          return { error: true as const };
        }

        // Reuse of an already rotated token compromises its family.
        if (tokenRecord.usedAt) {
          await tokenRepository
            .createQueryBuilder()
            .update(RefreshToken)
            .set({ revokedAt: now })
            .where('"familyId" = :familyId', {
              familyId: tokenRecord.familyId,
            })
            .andWhere('"revokedAt" IS NULL')
            .execute();

          return { error: true as const };
        }

        if (tokenRecord.revokedAt || tokenRecord.expiresAt <= now) {
          return { error: true as const };
        }

        if (!user.emailVerifiedAt || user.status !== 'ACTIVE') {
          await tokenRepository
            .createQueryBuilder()
            .update(RefreshToken)
            .set({ revokedAt: now })
            .where('"familyId" = :familyId', {
              familyId: tokenRecord.familyId,
            })
            .andWhere('"revokedAt" IS NULL')
            .execute();

          return { error: true as const };
        }

        // Consume the old refresh token.
        tokenRecord.usedAt = now;
        await tokenRepository.save(tokenRecord);

        // Generate a replacement refresh token.
        const newRefreshToken = randomBytes(32).toString('hex');

        const newTokenHash = createHash('sha256')
          .update(newRefreshToken)
          .digest('hex');

        const newTokenRecord = tokenRepository.create({
          userId: tokenRecord.userId,
          tokenHash: newTokenHash,
          familyId: tokenRecord.familyId,
          isPersistent: tokenRecord.isPersistent,
          expiresAt: tokenRecord.expiresAt,
          usedAt: null,
          revokedAt: null,
        });

        await tokenRepository.save(newTokenRecord);

        const accessToken = await this.jwtService.signAsync({
          sub: user.id,
          email: user.email,
          role: user.role,
          authVersion: user.authVersion,
        });

        return {
          error: false as const,
          accessToken,
          refreshToken: newRefreshToken,
          isPersistent: tokenRecord.isPersistent,
          expiresAt: tokenRecord.expiresAt,
        };
      },
    );

    if (result.error) {
      throw new UnauthorizedException('Invalid or expired refresh token.');
    }

    return result;
  }

  async logout(rawRefreshToken: string) {
    if (!rawRefreshToken || typeof rawRefreshToken !== 'string') {
      return { message: 'Logged out successfully.' };
    }

    const tokenHash = createHash('sha256')
      .update(rawRefreshToken)
      .digest('hex');

    await this.userRepository.manager.transaction(async (manager) => {
      const tokenRepository = manager.getRepository(RefreshToken);

      const tokenRecord = await tokenRepository.findOne({
        where: { tokenHash },
        lock: { mode: 'pessimistic_write' },
      });

      if (!tokenRecord) {
        return;
      }

      await tokenRepository
        .createQueryBuilder()
        .update(RefreshToken)
        .set({ revokedAt: new Date() })
        .where('"familyId" = :familyId', {
          familyId: tokenRecord.familyId,
        })
        .andWhere('"revokedAt" IS NULL')
        .execute();
    });

    return { message: 'Logged out successfully.' };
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

  async forgotPassword(emailInput: string) {
    const email = emailInput.trim().toLowerCase();

    const resetToken = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(resetToken).digest('hex');

    const resetRecord = await this.userRepository.manager.transaction(
      async (manager) => {
        const user = await manager.getRepository(UserAccount).findOne({
          where: { email },
          lock: { mode: 'pessimistic_write' },
        });

        // Always return the same public response for unknown or
        // ineligible accounts.
        if (!user || !user.emailVerifiedAt || user.status !== 'ACTIVE') {
          return null;
        }

        const tokenRepository = manager.getRepository(PasswordResetToken);
        const now = new Date();

        // Invalidate any previously issued unused reset token.
        await tokenRepository
          .createQueryBuilder()
          .update(PasswordResetToken)
          .set({ usedAt: now })
          .where('"userId" = :userId', { userId: user.id })
          .andWhere('"usedAt" IS NULL')
          .execute();

        const token = tokenRepository.create({
          userId: user.id,
          tokenHash,
          expiresAt: new Date(now.getTime() + 15 * 60 * 1000),
          usedAt: null,
        });

        return {
          email: user.email,
          token: await tokenRepository.save(token),
        };
      },
    );

    if (resetRecord) {
      const frontendUrl = this.configService.getOrThrow<string>('FRONTEND_URL');

      const resetUrl = new URL('/reset-password', frontendUrl);
      resetUrl.searchParams.set('token', resetToken);

      try {
        await this.mailService.sendPasswordResetEmail(
          resetRecord.email,
          resetUrl.toString(),
        );
      } catch {
        // Do not expose whether an account exists through email errors.
        // Operational logging can be added separately.
      }
    }

    return {
      message:
        'If an eligible account exists for that email, a password reset link will be sent.',
    };
  }

  async resetPassword(token: string, newPassword: string) {
    const tokenHash = createHash('sha256').update(token).digest('hex');

    // Read the token's userId without acquiring a row lock.
    // The user row must always be locked before the reset-token row.
    const tokenReference = await this.passwordResetTokenRepository.findOne({
      where: { tokenHash },
      select: {
        id: true,
        userId: true,
      },
    });

    if (!tokenReference) {
      throw new BadRequestException('Invalid or expired password reset token.');
    }

    return this.userRepository.manager.transaction(async (manager) => {
      const userRepository = manager.getRepository(UserAccount);

      // Lock order: UserAccount first.
      const user = await userRepository.findOne({
        where: { id: tokenReference.userId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!user) {
        throw new BadRequestException(
          'Invalid or expired password reset token.',
        );
      }

      const tokenRepository = manager.getRepository(PasswordResetToken);

      // Lock order: PasswordResetToken second.
      // Re-fetch and validate because the token may have changed
      // after the initial non-locking lookup.
      const resetRecord = await tokenRepository.findOne({
        where: {
          id: tokenReference.id,
          userId: user.id,
          tokenHash,
        },
        lock: { mode: 'pessimistic_write' },
      });

      const now = new Date();

      if (!resetRecord || resetRecord.usedAt || resetRecord.expiresAt <= now) {
        throw new BadRequestException(
          'Invalid or expired password reset token.',
        );
      }

      user.passwordHash = await argon2.hash(newPassword, {
        type: argon2.argon2id,
      });

      user.authVersion += 1;

      await userRepository.save(user);

      const refreshTokenRepository = manager.getRepository(RefreshToken);

      await refreshTokenRepository
        .createQueryBuilder()
        .update(RefreshToken)
        .set({ revokedAt: now })
        .where('"userId" = :userId', { userId: user.id })
        .andWhere('"revokedAt" IS NULL')
        .execute();

      resetRecord.usedAt = now;
      await tokenRepository.save(resetRecord);

      return {
        message: 'Password reset successfully. You can now log in.',
      };
    });
  }
}
