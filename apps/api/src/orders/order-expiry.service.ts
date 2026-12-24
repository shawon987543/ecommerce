import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';

import { OrdersService } from './orders.service.js';

@Injectable()
export class OrderExpiryService {
  private readonly logger = new Logger(OrderExpiryService.name);

  constructor(private readonly ordersService: OrdersService) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async expirePendingOrders(): Promise<void> {
    try {
      const expiredCount = await this.ordersService.expirePendingOrders();

      if (expiredCount > 0) {
        this.logger.log(
          `Processed ${expiredCount} expired order reservation(s).`,
        );
      }
    } catch (error) {
      this.logger.error(
        'Failed to process expired orders.',
        error instanceof Error ? error.stack : String(error),
      );
    }
  }
}
