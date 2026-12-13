import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { UserAccount } from '../database/entities/user-account.entity.js';
import { AuthModule } from '../auth/auth.module.js';

import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([UserAccount]), AuthModule],
  controllers: [UsersController],
  providers: [UsersService],
})
export class UsersModule {}
