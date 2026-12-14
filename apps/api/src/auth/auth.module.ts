import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule, JwtModuleOptions } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';

import { EmailVerificationToken } from '../database/entities/email-verification-token.entity.js';
import { UserAccount } from '../database/entities/user-account.entity.js';
import { MailModule } from '../mail/mail.module.js';

import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';

import { PasswordResetToken } from '../database/entities/password-reset-token.entity.js';
import { RefreshToken } from '../database/entities/refresh-token.entity.js';

import { JwtAuthGuard } from './guards/jwt-auth.guard.js';
import { RolesGuard } from './guards/roles.guard.js';

import { UserProfile } from '../database/entities/user-profile.entity.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      UserAccount,
      UserProfile,
      EmailVerificationToken,
      PasswordResetToken,
      RefreshToken,
    ]),
    MailModule,

    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService): JwtModuleOptions => ({
        secret: configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
        signOptions: {
          algorithm: 'HS256',
          expiresIn: configService.getOrThrow<string>(
            'JWT_ACCESS_EXPIRES_IN',
          ) as NonNullable<JwtModuleOptions['signOptions']>['expiresIn'],
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtAuthGuard, RolesGuard],
  exports: [AuthService, JwtModule, JwtAuthGuard, RolesGuard],
})
export class AuthModule {}
