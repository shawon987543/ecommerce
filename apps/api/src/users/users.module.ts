import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuthModule } from '../auth/auth.module.js';
import { UserAccount } from '../database/entities/user-account.entity.js';
import { UserProfile } from '../database/entities/user-profile.entity.js';

import { CloudinaryService } from './cloudinary.service.js';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([UserAccount, UserProfile]), AuthModule],
  controllers: [UsersController],
  providers: [UsersService, CloudinaryService],
})
export class UsersModule {}
