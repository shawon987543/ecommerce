import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuthModule } from '../auth/auth.module.js';
import { CouponsModule } from '../coupons/coupons.module.js';
import { UserAccount } from '../database/entities/user-account.entity.js';
import { UserAddress } from '../database/entities/user-address.entity.js';
import { Product } from '../catalog/entities/product.entity.js';
import { ProductVariant } from '../catalog/entities/product-variant.entity.js';
import { InventoryTransaction } from '../catalog/entities/inventory-transaction.entity.js';
import { CatalogModule } from '../catalog/catalog.module.js';

import { Order } from './entities/order.entity.js';
import { OrderItem } from './entities/order-item.entity.js';
import { ReturnRequest } from './entities/return-request.entity.js';
import { Refund } from './entities/refund.entity.js';
import { OrderStatusHistory } from './entities/order-status-history.entity.js';
import { OrdersController } from './orders.controller.js';
import { OrdersService } from './orders.service.js';
import { OrderExpiryService } from './order-expiry.service.js';
import { SslcommerzController } from './sslcommerz.controller.js';
import { SslcommerzService } from './sslcommerz.service.js';

@Module({
  imports: [
    AuthModule,
    CouponsModule,
    TypeOrmModule.forFeature([
      Order,
      OrderItem,
      UserAccount,
      UserAddress,
      Product,
      ProductVariant,
      InventoryTransaction,
      ReturnRequest,
      Refund,
      OrderStatusHistory,
    ]),
    CatalogModule,
  ],
  controllers: [OrdersController, SslcommerzController],
  providers: [OrdersService, OrderExpiryService, SslcommerzService],
  exports: [OrdersService],
})
export class OrdersModule {}
