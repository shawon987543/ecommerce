import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuthModule } from '../auth/auth.module.js';
import { UserAccount } from '../database/entities/user-account.entity.js';

import { CouponsController } from './coupons.controller.js';
import { CouponsService } from './coupons.service.js';
import { Coupon } from './entities/coupon.entity.js';
import { CouponUsage } from './entities/coupon-usage.entity.js';

@Module({
  imports: [
    AuthModule,
    TypeOrmModule.forFeature([Coupon, CouponUsage, UserAccount]),
  ],
  controllers: [CouponsController],
  providers: [CouponsService],
  exports: [CouponsService],
})
export class CouponsModule {}
