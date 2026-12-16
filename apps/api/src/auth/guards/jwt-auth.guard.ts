import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Request } from 'express';
import { Repository } from 'typeorm';

import { UserAccount } from '../../database/entities/user-account.entity.js';

interface AccessTokenPayload {
  sub: string;
  email: string;
  role: string;
  authVersion: number;
}

export interface AuthenticatedRequest extends Request {
  user: UserAccount;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    @InjectRepository(UserAccount)
    private readonly userRepository: Repository<UserAccount>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();

    const authHeader = request.headers.authorization;

    if (!authHeader?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Access token is required.');
    }

    const accessToken = authHeader.slice(7).trim();

    if (!accessToken) {
      throw new UnauthorizedException('Access token is required.');
    }

    let payload: AccessTokenPayload;

    try {
      payload = await this.jwtService.verifyAsync<AccessTokenPayload>(
        accessToken,
        {
          algorithms: ['HS256'],
        },
      );
    } catch {
      throw new UnauthorizedException('Invalid or expired access token.');
    }

    if (
      !payload.sub ||
      !payload.email ||
      !Number.isInteger(payload.authVersion) ||
      payload.authVersion < 0
    ) {
      throw new UnauthorizedException('Invalid access token.');
    }

    const user = await this.userRepository.findOne({
      where: { id: payload.sub },
    });

    if (
      !user ||
      !user.emailVerifiedAt ||
      user.status !== 'ACTIVE' ||
      user.authVersion !== payload.authVersion
    ) {
      throw new UnauthorizedException('Account is not authorized.');
    }

    request.user = user;

    return true;
  }
}
