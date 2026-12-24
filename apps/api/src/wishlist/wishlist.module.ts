import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module.js';
import { UserAccount } from '../database/entities/user-account.entity.js';
import { Wishlist } from './entities/wishlist.entity.js';
import { WishlistItem } from './entities/wishlist-item.entity.js';
import { WishlistController } from './wishlist.controller.js';
import { WishlistService } from './wishlist.service.js';

@Module({
  imports: [
    AuthModule,
    TypeOrmModule.forFeature([Wishlist, WishlistItem, UserAccount]),
  ],
  controllers: [WishlistController],
  providers: [WishlistService],
  exports: [WishlistService],
})
export class WishlistModule {}
