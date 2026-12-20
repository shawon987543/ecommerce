import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuthModule } from '../auth/auth.module.js';
import { RefreshToken } from '../database/entities/refresh-token.entity.js';
import { UserAccount } from '../database/entities/user-account.entity.js';
import { UserAddress } from '../database/entities/user-address.entity.js';
import { UserProfile } from '../database/entities/user-profile.entity.js';

import { CloudinaryModule } from '../cloudinary/cloudinary.module.js';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      UserAccount,
      UserProfile,
      UserAddress,
      RefreshToken,
    ]),
    AuthModule,
    CloudinaryModule,
  ],
  controllers: [UsersController],
  providers: [UsersService],
})
export class UsersModule {}
