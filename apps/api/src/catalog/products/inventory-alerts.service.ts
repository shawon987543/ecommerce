import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { InventoryAlert } from '../entities/inventory-alert.entity.js';
import { ProductVariant } from '../entities/product-variant.entity.js';

@Injectable()
export class InventoryAlertsService {
  async sync(manager: EntityManager, variant: ProductVariant): Promise<void> {
    const repository = manager.getRepository(InventoryAlert);

    const availableStock =
      variant.stockQuantity - variant.reservedStockQuantity;

    const shouldAlert =
      variant.isActive &&
      (availableStock === 0 ||
        (variant.lowStockThreshold > 0 &&
          availableStock <= variant.lowStockThreshold));

    const activeAlert = await repository.findOne({
      where: { variantId: variant.id, status: 'ACTIVE' },
    });

    if (!shouldAlert) {
      if (activeAlert) {
        activeAlert.status = 'RESOLVED';
        activeAlert.resolvedAt = new Date();
        await repository.save(activeAlert);
      }
      return;
    }

    const severity = availableStock === 0 ? 'OUT_OF_STOCK' : 'LOW_STOCK';

    if (activeAlert) {
      const severityChanged = activeAlert.severity !== severity;

      activeAlert.severity = severity;
      activeAlert.availableStock = availableStock;
      activeAlert.threshold = variant.lowStockThreshold;

      if (severityChanged) {
        activeAlert.readAt = null;
      }

      activeAlert.resolvedAt = null;
      await repository.save(activeAlert);
      return;
    }

    await repository.save(
      repository.create({
        variantId: variant.id,
        severity,
        status: 'ACTIVE',
        availableStock,
        threshold: variant.lowStockThreshold,
        readAt: null,
        resolvedAt: null,
      }),
    );
  }
}
