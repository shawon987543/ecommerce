import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { createHash, randomUUID } from 'node:crypto';
import { DataSource, LessThanOrEqual } from 'typeorm';
import type { EntityManager } from 'typeorm';

import { UserAccount } from '../database/entities/user-account.entity.js';
import { UserAddress } from '../database/entities/user-address.entity.js';
import { ProductVariant } from '../catalog/entities/product-variant.entity.js';
import { InventoryTransaction } from '../catalog/entities/inventory-transaction.entity.js';
import { InventoryAlertsService } from '../catalog/products/inventory-alerts.service.js';
import { CouponsService } from '../coupons/coupons.service.js';
import { CouponUsageStatus } from '../coupons/entities/coupon-usage.entity.js';

import {
  Order,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
} from './entities/order.entity.js';
import { OrderItem } from './entities/order-item.entity.js';
import { Refund, RefundStatus } from './entities/refund.entity.js';
import { OrderStatusHistory } from './entities/order-status-history.entity.js';
import {
  ReturnRequest,
  ReturnRequestStatus,
} from './entities/return-request.entity.js';
import { CreateRefundDto } from './dto/create-refund.dto.js';
import { ProcessRefundDto } from './dto/process-refund.dto.js';
import { FailRefundDto } from './dto/fail-refund.dto.js';
import { CreateOrderDto } from './dto/create-order.dto.js';
import { CreateReturnRequestDto } from './dto/create-return-request.dto.js';
import { InspectReturnDto } from './dto/inspect-return.dto.js';

@Injectable()
export class OrdersService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly inventoryAlertsService: InventoryAlertsService,
    private readonly couponsService: CouponsService,
  ) {}

  async inspectReturnRequest(
    returnRequestId: string,
    dto: InspectReturnDto,
    admin: UserAccount,
  ): Promise<ReturnRequest> {
    if (admin.role !== 'ADMIN') {
      throw new ForbiddenException('Admin access required.');
    }

    return this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(ReturnRequest);

      const returnRequest = await repository
        .createQueryBuilder('returnRequest')
        .where('returnRequest.id = :id', { id: returnRequestId })
        .setLock('pessimistic_write')
        .getOne();

      if (!returnRequest) {
        throw new NotFoundException('Return request not found.');
      }

      if (returnRequest.status !== ReturnRequestStatus.APPROVED) {
        throw new BadRequestException(
          'Only approved returns can be inspected.',
        );
      }

      if (
        !Number.isInteger(dto.restockableQuantity) ||
        dto.restockableQuantity < 0 ||
        dto.restockableQuantity > returnRequest.quantity
      ) {
        throw new BadRequestException(
          'Restockable quantity must be between zero and the requested quantity.',
        );
      }

      if (dto.inspectionNotes.trim().length < 3) {
        throw new BadRequestException(
          'Inspection notes must contain at least 3 characters.',
        );
      }

      returnRequest.restockableQuantity = dto.restockableQuantity;
      returnRequest.inspectionNotes = dto.inspectionNotes.trim();
      returnRequest.inspectedBy = admin.id;
      returnRequest.inspectedAt = new Date();
      returnRequest.status =
        dto.restockableQuantity === 0
          ? ReturnRequestStatus.CLOSED
          : ReturnRequestStatus.INSPECTED;

      // Inspection does not modify inventory.
      return repository.save(returnRequest);
    });
  }

  async restockReturnRequest(
    returnRequestId: string,
    admin: UserAccount,
  ): Promise<ReturnRequest> {
    if (admin.role !== 'ADMIN') {
      throw new ForbiddenException('Admin access required.');
    }

    return this.dataSource.transaction(async (manager) => {
      const returnRepository = manager.getRepository(ReturnRequest);

      const returnRequest = await returnRepository
        .createQueryBuilder('returnRequest')
        .where('returnRequest.id = :id', { id: returnRequestId })
        .setLock('pessimistic_write')
        .getOne();

      if (!returnRequest) {
        throw new NotFoundException('Return request not found.');
      }

      // Safe retry: do not add the same returned quantity twice.
      if (returnRequest.status === ReturnRequestStatus.RESTOCKED) {
        return returnRequest;
      }

      if (returnRequest.status !== ReturnRequestStatus.INSPECTED) {
        throw new BadRequestException(
          'Only inspected returns can be restocked.',
        );
      }

      if (returnRequest.restockableQuantity <= 0) {
        throw new BadRequestException(
          'This return has no restockable quantity.',
        );
      }

      const order = await manager.getRepository(Order).findOne({
        where: { id: returnRequest.orderId },
      });

      if (!order) {
        throw new NotFoundException('Order not found.');
      }

      const orderItem = await manager.getRepository(OrderItem).findOne({
        where: {
          id: returnRequest.orderItemId,
          orderId: returnRequest.orderId,
        },
      });

      if (!orderItem) {
        throw new NotFoundException('Order item not found.');
      }

      const variant = await manager
        .getRepository(ProductVariant)
        .createQueryBuilder('variant')
        .where('variant.id = :id', { id: orderItem.variantId })
        .setLock('pessimistic_write')
        .getOne();

      if (!variant) {
        throw new NotFoundException('Product variant not found.');
      }

      const movementKey = `RETURN:${returnRequest.id}:RESTOCK`;

      const existingMovement = await manager
        .getRepository(InventoryTransaction)
        .findOne({ where: { movementKey } });

      if (existingMovement) {
        throw new BadRequestException(
          'A restock movement already exists for this return request.',
        );
      }

      const quantityToRestock = returnRequest.restockableQuantity;

      if (variant.stockQuantity + quantityToRestock > 2_147_483_647) {
        throw new BadRequestException(
          'Restocking would exceed the maximum supported stock quantity.',
        );
      }

      const stockBefore = variant.stockQuantity;
      const reservedBefore = variant.reservedStockQuantity;

      // Only physical stock increases. Reserved stock remains unchanged.
      variant.stockQuantity += quantityToRestock;

      await manager.getRepository(ProductVariant).save(variant);

      await manager.getRepository(InventoryTransaction).insert({
        variantId: variant.id,
        orderId: order.id,
        orderItemId: orderItem.id,
        quantityBefore: stockBefore,
        quantityAfter: variant.stockQuantity,
        change: quantityToRestock,
        reservedQuantityBefore: reservedBefore,
        reservedQuantityAfter: variant.reservedStockQuantity,
        reason: `Inspected return restocked for order ${order.orderNumber}`,
        adjustedBy: admin.id,
        type: 'RETURN_RESTOCK',
        movementKey,
      });

      await this.inventoryAlertsService.sync(manager, variant);

      returnRequest.status = ReturnRequestStatus.RESTOCKED;
      returnRequest.restockedAt = new Date();

      return returnRepository.save(returnRequest);
    });
  }

  async createOrder(user: UserAccount, dto: CreateOrderDto): Promise<Order> {
    if (user.role !== 'CUSTOMER') {
      throw new ForbiddenException('Only customers can place orders.');
    }

    const mergedItems = new Map<string, number>();

    for (const item of dto.items) {
      const quantity = (mergedItems.get(item.variantId) ?? 0) + item.quantity;

      if (!Number.isSafeInteger(quantity)) {
        throw new BadRequestException('Invalid item quantity.');
      }

      mergedItems.set(item.variantId, quantity);
    }

    const checkoutFingerprint = createHash('sha256')
      .update(
        JSON.stringify({
          addressId: dto.addressId,
          paymentMethod: dto.paymentMethod,
          couponCode: dto.couponCode?.trim().toUpperCase() || null,
          items: [...mergedItems.entries()]
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([variantId, quantity]) => ({
              variantId,
              quantity,
            })),
        }),
      )
      .digest('hex');

    return this.dataSource.transaction(async (manager) => {
      // Serialize checkout retries using a transaction-scoped PostgreSQL lock.
      await manager.query(
        'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))',
        [`voltique-checkout:${user.id}:${dto.idempotencyKey}`],
      );

      const existingOrder = await manager.getRepository(Order).findOne({
        where: {
          userId: user.id,
          checkoutKey: dto.idempotencyKey,
        },
        relations: { items: true },
      });

      if (existingOrder) {
        if (existingOrder.checkoutFingerprint !== checkoutFingerprint) {
          throw new ConflictException(
            'This idempotency key was already used with a different checkout payload.',
          );
        }
        return existingOrder;
      }

      const address = await manager.getRepository(UserAddress).findOne({
        where: {
          id: dto.addressId,
          userId: user.id,
        },
      });

      if (!address) {
        throw new NotFoundException('Delivery address not found.');
      }

      const variantIds = [...mergedItems.keys()].sort();

      const variants = await manager
        .getRepository(ProductVariant)
        .createQueryBuilder('variant')
        .innerJoinAndSelect('variant.product', 'product')
        .where('variant.id IN (:...variantIds)', { variantIds })
        .orderBy('variant.id', 'ASC')
        .setLock('pessimistic_write')
        .getMany();

      if (variants.length !== variantIds.length) {
        throw new NotFoundException(
          'One or more product variants were not found.',
        );
      }

      const variantMap = new Map(
        variants.map((variant) => [variant.id, variant]),
      );

      let subtotal = 0;

      for (const [variantId, quantity] of mergedItems) {
        const variant = variantMap.get(variantId);

        if (!variant) {
          throw new NotFoundException('Product variant not found.');
        }

        if (
          !variant.isActive ||
          variant.product.status !== 'PUBLISHED' ||
          variant.product.deletedAt !== null
        ) {
          throw new BadRequestException(
            `Product variant ${variant.sku} is not available.`,
          );
        }

        const availableStock =
          variant.stockQuantity - variant.reservedStockQuantity;

        if (availableStock < quantity) {
          throw new BadRequestException(
            `Insufficient available stock for ${variant.sku}. Available: ${availableStock}.`,
          );
        }

        const price = Number(variant.discountPrice ?? variant.regularPrice);

        if (!Number.isFinite(price) || price < 0) {
          throw new BadRequestException('Invalid product price.');
        }

        subtotal += price * quantity;
      }

      subtotal = Number(subtotal.toFixed(2));

      const shippingCost = 120;
      const couponCode = dto.couponCode?.trim().toUpperCase() || null;
      const initialTotal = Number((subtotal + shippingCost).toFixed(2));
      const reservationExpiresAt =
        dto.paymentMethod === PaymentMethod.ONLINE
          ? new Date(Date.now() + 15 * 60 * 1000)
          : new Date(Date.now() + 24 * 60 * 60 * 1000);

      const orderRepository = manager.getRepository(Order);

      const order = orderRepository.create({
        orderNumber: `VLT-${randomUUID().replaceAll('-', '').slice(0, 20).toUpperCase()}`,
        checkoutKey: dto.idempotencyKey,
        checkoutFingerprint,
        userId: user.id,
        status:
          dto.paymentMethod === PaymentMethod.COD
            ? OrderStatus.CONFIRMED
            : OrderStatus.PENDING_PAYMENT,
        paymentStatus: PaymentStatus.PENDING,
        paymentMethod: dto.paymentMethod,
        subtotal: subtotal.toFixed(2),
        shippingCost: shippingCost.toFixed(2),
        discountAmount: '0.00',
        couponCode,
        total: initialTotal.toFixed(2),
        reservationExpiresAt,
        paidAt: null,
        cancelledAt: null,
        recipientName: address.recipientName,
        phoneNumber: address.phoneNumber,
        addressLine1: address.addressLine1,
        addressLine2: address.addressLine2,
        city: address.city,
        state: address.state,
        postalCode: address.postalCode,
        country: address.country,
      });

      const savedOrder = await orderRepository.save(order);
      await manager.getRepository(OrderStatusHistory).insert({
        orderId: savedOrder.id,
        previousStatus: null,
        newStatus: savedOrder.status,
        changedBy: user.id,
        note: 'Order created.',
      });

      let discountAmount = 0;
      if (couponCode) {
        discountAmount = await this.couponsService.reserveCoupon(
          manager,
          couponCode,
          subtotal,
          user.id,
          savedOrder.id,
        );
      }

      const finalTotal = Number(
        (subtotal + shippingCost - discountAmount).toFixed(2),
      );

      if (
        dto.paymentMethod === PaymentMethod.ONLINE &&
        (finalTotal < 10 || finalTotal > 500_000)
      ) {
        throw new BadRequestException(
          'Online payment amount must be between BDT 10.00 and BDT 500,000.00.',
        );
      }

      savedOrder.discountAmount = discountAmount.toFixed(2);
      savedOrder.total = finalTotal.toFixed(2);
      await orderRepository.save(savedOrder);

      const orderItems: OrderItem[] = [];
      const inventoryTransactions: InventoryTransaction[] = [];

      for (const [variantId, quantity] of mergedItems) {
        const variant = variantMap.get(variantId)!;

        const unitPrice = Number(variant.discountPrice ?? variant.regularPrice);

        const itemSubtotal = Number((unitPrice * quantity).toFixed(2));

        const orderItem = manager.getRepository(OrderItem).create({
          orderId: savedOrder.id,
          productId: variant.productId,
          variantId: variant.id,
          productName: variant.product.name,
          variantName: variant.name,
          sku: variant.sku,
          quantity,
          unitPrice: unitPrice.toFixed(2),
          subtotal: itemSubtotal.toFixed(2),
        });

        orderItems.push(await manager.getRepository(OrderItem).save(orderItem));

        const reservedBefore = variant.reservedStockQuantity;

        variant.reservedStockQuantity += quantity;

        await manager.getRepository(ProductVariant).save(variant);

        inventoryTransactions.push(
          manager.getRepository(InventoryTransaction).create({
            variantId: variant.id,
            orderId: savedOrder.id,
            orderItemId: orderItems[orderItems.length - 1].id,
            quantityBefore: variant.stockQuantity,
            quantityAfter: variant.stockQuantity,
            change: 0,
            reservedQuantityBefore: reservedBefore,
            reservedQuantityAfter: variant.reservedStockQuantity,
            reason: `Stock reserved for order ${savedOrder.orderNumber}`,
            adjustedBy: null,
            type: 'RESERVATION',
            movementKey: `ORDER:${savedOrder.id}:ITEM:${orderItems[orderItems.length - 1].id}:RESERVATION`,
          }),
        );

        await this.inventoryAlertsService.sync(manager, variant);
      }

      await manager
        .getRepository(InventoryTransaction)
        .save(inventoryTransactions);

      savedOrder.items = orderItems;

      return savedOrder;
    });
  }

  async confirmPayment(orderId: string): Promise<Order> {
    return this.dataSource.transaction(async (manager: EntityManager) => {
      const order = await manager
        .getRepository(Order)
        .createQueryBuilder('order')
        .where('order.id = :orderId', { orderId })
        .setLock('pessimistic_write')
        .getOne();

      if (!order) {
        throw new NotFoundException('Order not found.');
      }

      // Idempotent retry: payment already confirmed.
      if (order.paymentStatus === PaymentStatus.PAID) {
        return order;
      }

      if (
        order.paymentMethod !== PaymentMethod.ONLINE ||
        order.status !== OrderStatus.PENDING_PAYMENT ||
        order.paymentStatus !== PaymentStatus.PENDING
      ) {
        throw new BadRequestException(
          'Order is not eligible for payment confirmation.',
        );
      }

      if (
        !order.reservationExpiresAt ||
        order.reservationExpiresAt <= new Date()
      ) {
        throw new BadRequestException(
          'Order reservation has expired. Payment requires reconciliation.',
        );
      }

      const items = await manager.getRepository(OrderItem).find({
        where: { orderId: order.id },
        order: { variantId: 'ASC' },
      });

      for (const item of items) {
        const variant = await manager
          .getRepository(ProductVariant)
          .createQueryBuilder('variant')
          .where('variant.id = :id', { id: item.variantId })
          .setLock('pessimistic_write')
          .getOne();

        if (!variant) {
          throw new NotFoundException(`Variant ${item.variantId} not found.`);
        }

        if (
          variant.stockQuantity < item.quantity ||
          variant.reservedStockQuantity < item.quantity
        ) {
          throw new BadRequestException(
            `Inventory inconsistency for SKU ${item.sku}.`,
          );
        }

        const movementKey = `ORDER:${order.id}:ITEM:${item.id}:DEDUCTION`;
        const existingMovement = await manager
          .getRepository(InventoryTransaction)
          .findOne({ where: { movementKey } });

        if (existingMovement) {
          throw new BadRequestException(
            `Duplicate deduction detected for SKU ${item.sku}.`,
          );
        }

        const stockBefore = variant.stockQuantity;
        const reservedBefore = variant.reservedStockQuantity;
        variant.stockQuantity -= item.quantity;
        variant.reservedStockQuantity -= item.quantity;

        await manager.getRepository(ProductVariant).save(variant);
        await manager.getRepository(InventoryTransaction).insert({
          variantId: variant.id,
          orderId: order.id,
          orderItemId: item.id,
          quantityBefore: stockBefore,
          quantityAfter: variant.stockQuantity,
          change: -item.quantity,
          reservedQuantityBefore: reservedBefore,
          reservedQuantityAfter: variant.reservedStockQuantity,
          reason: `Payment confirmed for order ${order.orderNumber}`,
          adjustedBy: null,
          type: 'ORDER_DEDUCTION',
          movementKey,
        });

        await this.inventoryAlertsService.sync(manager, variant);
      }

      await this.transitionOrderStatus(
        manager,
        order,
        OrderStatus.CONFIRMED,
        null,
        'Online payment confirmed.',
      );
      order.paymentStatus = PaymentStatus.PAID;
      order.paidAt = new Date();
      order.reservationExpiresAt = null;

      await this.couponsService.updateUsageStatus(
        manager,
        order.id,
        CouponUsageStatus.REDEEMED,
      );

      return manager.getRepository(Order).save(order);
    });
  }

  async failPayment(orderId: string): Promise<Order> {
    return this.dataSource.transaction(async (manager: EntityManager) => {
      const order = await manager
        .getRepository(Order)
        .createQueryBuilder('order')
        .where('order.id = :orderId', { orderId })
        .setLock('pessimistic_write')
        .getOne();

      if (!order) {
        throw new NotFoundException('Order not found.');
      }

      if (
        order.paymentStatus === PaymentStatus.FAILED ||
        order.status === OrderStatus.EXPIRED
      ) {
        return order;
      }

      if (
        order.paymentMethod !== PaymentMethod.ONLINE ||
        order.status !== OrderStatus.PENDING_PAYMENT ||
        order.paymentStatus !== PaymentStatus.PENDING
      ) {
        throw new BadRequestException(
          'Order is not eligible for payment failure processing.',
        );
      }

      const items = await manager.getRepository(OrderItem).find({
        where: { orderId: order.id },
        order: { variantId: 'ASC' },
      });

      for (const item of items) {
        const variant = await manager
          .getRepository(ProductVariant)
          .createQueryBuilder('variant')
          .where('variant.id = :id', { id: item.variantId })
          .setLock('pessimistic_write')
          .getOne();

        if (!variant || variant.reservedStockQuantity < item.quantity) {
          throw new BadRequestException(
            `Reserved stock inconsistency for SKU ${item.sku}.`,
          );
        }

        const movementKey = `ORDER:${order.id}:ITEM:${item.id}:RELEASE`;
        const existingMovement = await manager
          .getRepository(InventoryTransaction)
          .findOne({ where: { movementKey } });

        if (existingMovement) {
          throw new BadRequestException(
            `Duplicate reservation release detected for SKU ${item.sku}.`,
          );
        }

        const reservedBefore = variant.reservedStockQuantity;
        variant.reservedStockQuantity -= item.quantity;
        await manager.getRepository(ProductVariant).save(variant);

        await manager.getRepository(InventoryTransaction).insert({
          variantId: variant.id,
          orderId: order.id,
          orderItemId: item.id,
          quantityBefore: variant.stockQuantity,
          quantityAfter: variant.stockQuantity,
          change: 0,
          reservedQuantityBefore: reservedBefore,
          reservedQuantityAfter: variant.reservedStockQuantity,
          reason: `Payment failed for order ${order.orderNumber}`,
          adjustedBy: null,
          type: 'RESERVATION_RELEASE',
          movementKey,
        });

        await this.inventoryAlertsService.sync(manager, variant);
      }

      await this.transitionOrderStatus(
        manager,
        order,
        OrderStatus.CANCELLED,
        null,
        'Online payment failed.',
      );
      order.paymentStatus = PaymentStatus.FAILED;
      order.cancelledAt = new Date();
      order.reservationExpiresAt = null;

      await this.couponsService.updateUsageStatus(
        manager,
        order.id,
        CouponUsageStatus.RELEASED,
      );

      return manager.getRepository(Order).save(order);
    });
  }

  async flagPaymentForReview(orderId: string, reason: string): Promise<Order> {
    return this.dataSource.transaction(async (manager: EntityManager) => {
      const order = await manager
        .getRepository(Order)
        .createQueryBuilder('order')
        .where('order.id = :orderId', { orderId })
        .setLock('pessimistic_write')
        .getOne();

      if (!order) {
        throw new NotFoundException('Order not found.');
      }

      if (
        order.paymentMethod !== PaymentMethod.ONLINE ||
        order.paymentStatus === PaymentStatus.PAID ||
        order.paymentStatus === PaymentStatus.REFUND_PENDING
      ) {
        return order;
      }

      const items = await manager.getRepository(OrderItem).find({
        where: { orderId: order.id },
        order: { variantId: 'ASC' },
      });

      for (const item of items) {
        const movementKey = `ORDER:${order.id}:ITEM:${item.id}:RELEASE`;
        const existingMovement = await manager
          .getRepository(InventoryTransaction)
          .findOne({ where: { movementKey } });

        // The expiry scheduler or a verified failure callback may already have
        // released this reservation. Never release the same quantity twice.
        if (existingMovement) continue;

        const variant = await manager
          .getRepository(ProductVariant)
          .createQueryBuilder('variant')
          .where('variant.id = :id', { id: item.variantId })
          .setLock('pessimistic_write')
          .getOne();

        if (!variant || variant.reservedStockQuantity < item.quantity) {
          throw new BadRequestException(
            `Reserved stock inconsistency for SKU ${item.sku}.`,
          );
        }

        const reservedBefore = variant.reservedStockQuantity;
        variant.reservedStockQuantity -= item.quantity;
        await manager.getRepository(ProductVariant).save(variant);

        await manager.getRepository(InventoryTransaction).insert({
          variantId: variant.id,
          orderId: order.id,
          orderItemId: item.id,
          quantityBefore: variant.stockQuantity,
          quantityAfter: variant.stockQuantity,
          change: 0,
          reservedQuantityBefore: reservedBefore,
          reservedQuantityAfter: variant.reservedStockQuantity,
          reason: reason.slice(0, 250),
          adjustedBy: null,
          type: 'RESERVATION_RELEASE',
          movementKey,
        });

        await this.inventoryAlertsService.sync(manager, variant);
      }

      // Money was reported as received, but stock must not be allocated to a
      // payment that is risky or whose reservation is no longer valid.
      await this.transitionOrderStatus(
        manager,
        order,
        OrderStatus.CANCELLED,
        null,
        `Payment flagged for review: ${reason}`,
      );
      order.paymentStatus = PaymentStatus.REFUND_PENDING;
      order.cancelledAt ??= new Date();
      order.reservationExpiresAt = null;

      return manager.getRepository(Order).save(order);
    });
  }

  async processOrder(orderId: string, admin: UserAccount): Promise<Order> {
    return this.dataSource.transaction(async (manager) => {
      const order = await manager
        .getRepository(Order)
        .createQueryBuilder('order')
        .where('order.id = :orderId', { orderId })
        .setLock('pessimistic_write')
        .getOne();

      if (!order) throw new NotFoundException('Order not found.');

      if (
        order.status === OrderStatus.PROCESSING ||
        order.status === OrderStatus.SHIPPED ||
        order.status === OrderStatus.DELIVERED
      ) {
        return order;
      }

      if (order.status !== OrderStatus.CONFIRMED) {
        throw new BadRequestException(
          'Only confirmed orders can enter processing.',
        );
      }

      if (
        order.paymentMethod === PaymentMethod.COD &&
        (!order.reservationExpiresAt ||
          order.reservationExpiresAt <= new Date())
      ) {
        throw new BadRequestException(
          'COD stock reservation has expired. This order cannot be processed.',
        );
      }

      const items = await manager.getRepository(OrderItem).find({
        where: { orderId: order.id },
        order: { variantId: 'ASC' },
      });

      for (const item of items) {
        const variant = await manager
          .getRepository(ProductVariant)
          .createQueryBuilder('variant')
          .where('variant.id = :id', { id: item.variantId })
          .setLock('pessimistic_write')
          .getOne();

        if (!variant) {
          throw new NotFoundException(`Variant ${item.variantId} not found.`);
        }

        // Online payment already deducted stock during confirmation.
        if (order.paymentMethod === PaymentMethod.ONLINE) {
          const deduction = await manager
            .getRepository(InventoryTransaction)
            .findOne({
              where: {
                movementKey: `ORDER:${order.id}:ITEM:${item.id}:DEDUCTION`,
              },
            });

          if (!deduction) {
            throw new BadRequestException(
              `Missing payment deduction for SKU ${item.sku}.`,
            );
          }
          continue;
        }

        const movementKey = `ORDER:${order.id}:ITEM:${item.id}:DEDUCTION`;
        const existingMovement = await manager
          .getRepository(InventoryTransaction)
          .findOne({ where: { movementKey } });

        if (existingMovement) {
          throw new BadRequestException(
            `Duplicate deduction detected for SKU ${item.sku}.`,
          );
        }

        if (
          variant.stockQuantity < item.quantity ||
          variant.reservedStockQuantity < item.quantity
        ) {
          throw new BadRequestException(
            `Inventory inconsistency for SKU ${item.sku}.`,
          );
        }

        const stockBefore = variant.stockQuantity;
        const reservedBefore = variant.reservedStockQuantity;
        variant.stockQuantity -= item.quantity;
        variant.reservedStockQuantity -= item.quantity;

        await manager.getRepository(ProductVariant).save(variant);
        await manager.getRepository(InventoryTransaction).insert({
          variantId: variant.id,
          orderId: order.id,
          orderItemId: item.id,
          quantityBefore: stockBefore,
          quantityAfter: variant.stockQuantity,
          change: -item.quantity,
          reservedQuantityBefore: reservedBefore,
          reservedQuantityAfter: variant.reservedStockQuantity,
          reason: `COD order processing: ${order.orderNumber}`,
          adjustedBy: null,
          type: 'ORDER_DEDUCTION',
          movementKey,
        });
        await this.inventoryAlertsService.sync(manager, variant);
      }

      await this.transitionOrderStatus(
        manager,
        order,
        OrderStatus.PROCESSING,
        admin.id,
        'Order processing started.',
      );
      order.reservationExpiresAt = null;

      return manager.getRepository(Order).save(order);
    });
  }

  async cancelOrder(orderId: string, user: UserAccount): Promise<Order> {
    return this.dataSource.transaction(async (manager) => {
      const order = await manager
        .getRepository(Order)
        .createQueryBuilder('order')
        .where('order.id = :orderId', { orderId })
        .setLock('pessimistic_write')
        .getOne();

      if (!order) throw new NotFoundException('Order not found.');

      if (user.role !== 'ADMIN' && order.userId !== user.id) {
        throw new ForbiddenException('You cannot cancel this order.');
      }
      if (order.status === OrderStatus.CANCELLED) return order;

      if (
        order.status === OrderStatus.SHIPPED ||
        order.status === OrderStatus.DELIVERED ||
        order.status === OrderStatus.EXPIRED
      ) {
        throw new BadRequestException(
          'This order cannot be cancelled in its current status.',
        );
      }

      const items = await manager.getRepository(OrderItem).find({
        where: { orderId: order.id },
        order: { variantId: 'ASC' },
      });

      for (const item of items) {
        const variant = await manager
          .getRepository(ProductVariant)
          .createQueryBuilder('variant')
          .where('variant.id = :id', { id: item.variantId })
          .setLock('pessimistic_write')
          .getOne();

        if (!variant) {
          throw new NotFoundException(`Variant ${item.variantId} not found.`);
        }

        const deduction = await manager
          .getRepository(InventoryTransaction)
          .findOne({
            where: {
              movementKey: `ORDER:${order.id}:ITEM:${item.id}:DEDUCTION`,
            },
          });
        const cancellationKey = `ORDER:${order.id}:ITEM:${item.id}:CANCELLATION`;
        const existingCancellation = await manager
          .getRepository(InventoryTransaction)
          .findOne({ where: { movementKey: cancellationKey } });

        if (existingCancellation) continue;

        const stockBefore = variant.stockQuantity;
        const reservedBefore = variant.reservedStockQuantity;

        if (deduction) {
          variant.stockQuantity += item.quantity;
        } else {
          if (variant.reservedStockQuantity < item.quantity) {
            throw new BadRequestException(
              `Reserved stock inconsistency for SKU ${item.sku}.`,
            );
          }
          variant.reservedStockQuantity -= item.quantity;
        }

        await manager.getRepository(ProductVariant).save(variant);
        await manager.getRepository(InventoryTransaction).insert({
          variantId: variant.id,
          orderId: order.id,
          orderItemId: item.id,
          quantityBefore: stockBefore,
          quantityAfter: variant.stockQuantity,
          change: variant.stockQuantity - stockBefore,
          reservedQuantityBefore: reservedBefore,
          reservedQuantityAfter: variant.reservedStockQuantity,
          reason: `Order cancellation: ${order.orderNumber}`,
          adjustedBy: user.role === 'ADMIN' ? user.id : null,
          type: 'ORDER_CANCELLATION',
          movementKey: cancellationKey,
        });
        await this.inventoryAlertsService.sync(manager, variant);
      }

      await this.transitionOrderStatus(
        manager,
        order,
        OrderStatus.CANCELLED,
        user.id,
        'Order cancelled.',
      );
      order.cancelledAt = new Date();
      order.reservationExpiresAt = null;

      if (order.paymentStatus === PaymentStatus.PAID) {
        order.paymentStatus = PaymentStatus.REFUND_PENDING;

        const existingRefund = await manager.getRepository(Refund).findOne({
          where: {
            orderId: order.id,
            reason: `Order cancellation: ${order.orderNumber}`,
          },
        });

        if (!existingRefund) {
          await manager.getRepository(Refund).insert({
            orderId: order.id,
            returnRequestId: null,
            amount: order.total,
            reason: `Order cancellation: ${order.orderNumber}`,
            status: RefundStatus.PENDING,
          });
        }
      } else if (
        order.paymentMethod === PaymentMethod.ONLINE &&
        order.paymentStatus === PaymentStatus.PENDING
      ) {
        // The customer cancelled before completing online payment.
        order.paymentStatus = PaymentStatus.FAILED;
      }

      if (order.paymentStatus !== PaymentStatus.REFUND_PENDING) {
        await this.couponsService.updateUsageStatus(
          manager,
          order.id,
          CouponUsageStatus.RELEASED,
        );
      }

      return manager.getRepository(Order).save(order);
    });
  }

  async shipOrder(orderId: string, admin: UserAccount): Promise<Order> {
    return this.dataSource.transaction(async (manager) => {
      const order = await manager
        .getRepository(Order)
        .createQueryBuilder('order')
        .where('order.id = :orderId', { orderId })
        .setLock('pessimistic_write')
        .getOne();

      if (!order) {
        throw new NotFoundException('Order not found.');
      }

      // Safe retry: an already shipped or delivered order stays unchanged.
      if (
        order.status === OrderStatus.SHIPPED ||
        order.status === OrderStatus.DELIVERED
      ) {
        return order;
      }

      if (order.status !== OrderStatus.PROCESSING) {
        throw new BadRequestException('Only processing orders can be shipped.');
      }

      await this.transitionOrderStatus(
        manager,
        order,
        OrderStatus.SHIPPED,
        admin.id,
        'Order shipped.',
      );
      order.shippedAt = new Date();

      return manager.getRepository(Order).save(order);
    });
  }

  async deliverOrder(orderId: string, admin: UserAccount): Promise<Order> {
    return this.dataSource.transaction(async (manager) => {
      const order = await manager
        .getRepository(Order)
        .createQueryBuilder('order')
        .where('order.id = :orderId', { orderId })
        .setLock('pessimistic_write')
        .getOne();

      if (!order) {
        throw new NotFoundException('Order not found.');
      }

      // Safe retry.
      if (order.status === OrderStatus.DELIVERED) {
        return order;
      }

      if (order.status !== OrderStatus.SHIPPED) {
        throw new BadRequestException(
          'Only shipped orders can be marked as delivered.',
        );
      }

      await this.transitionOrderStatus(
        manager,
        order,
        OrderStatus.DELIVERED,
        admin.id,
        'Order delivered.',
      );
      order.deliveredAt = new Date();

      if (order.paymentMethod === PaymentMethod.COD) {
        await this.couponsService.updateUsageStatus(
          manager,
          order.id,
          CouponUsageStatus.REDEEMED,
        );
      }

      return manager.getRepository(Order).save(order);
    });
  }

  async expirePendingOrders(): Promise<number> {
    const orderRepository = this.dataSource.getRepository(Order);
    const now = new Date();

    const expiredOrders = await orderRepository.find({
      select: { id: true },
      where: [
        {
          status: OrderStatus.PENDING_PAYMENT,
          paymentMethod: PaymentMethod.ONLINE,
          paymentStatus: PaymentStatus.PENDING,
          reservationExpiresAt: LessThanOrEqual(now),
        },
        {
          status: OrderStatus.CONFIRMED,
          paymentMethod: PaymentMethod.COD,
          paymentStatus: PaymentStatus.PENDING,
          reservationExpiresAt: LessThanOrEqual(now),
        },
      ],
      order: { reservationExpiresAt: 'ASC' },
      take: 100,
    });

    let expiredCount = 0;

    for (const candidate of expiredOrders) {
      const wasExpired = await this.dataSource.transaction(async (manager) => {
        const order = await manager
          .getRepository(Order)
          .createQueryBuilder('order')
          .where('order.id = :id', { id: candidate.id })
          .setLock('pessimistic_write')
          .getOne();

        if (!order || !order.reservationExpiresAt) {
          return false;
        }

        const onlineExpired =
          order.paymentMethod === PaymentMethod.ONLINE &&
          order.status === OrderStatus.PENDING_PAYMENT &&
          order.paymentStatus === PaymentStatus.PENDING;

        const codExpired =
          order.paymentMethod === PaymentMethod.COD &&
          order.status === OrderStatus.CONFIRMED &&
          order.paymentStatus === PaymentStatus.PENDING;

        if (
          (!onlineExpired && !codExpired) ||
          order.reservationExpiresAt > new Date()
        ) {
          return false;
        }

        const items = await manager.getRepository(OrderItem).find({
          where: { orderId: order.id },
          order: { variantId: 'ASC' },
        });

        for (const item of items) {
          const variant = await manager
            .getRepository(ProductVariant)
            .createQueryBuilder('variant')
            .where('variant.id = :id', { id: item.variantId })
            .setLock('pessimistic_write')
            .getOne();

          if (!variant) {
            throw new NotFoundException(`Variant ${item.variantId} not found.`);
          }

          if (variant.reservedStockQuantity < item.quantity) {
            throw new BadRequestException(
              `Reserved stock inconsistency for SKU ${item.sku}.`,
            );
          }

          const movementKey = `ORDER:${order.id}:ITEM:${item.id}:RELEASE`;
          const existingMovement = await manager
            .getRepository(InventoryTransaction)
            .findOne({ where: { movementKey } });

          if (existingMovement) continue;

          const reservedBefore = variant.reservedStockQuantity;
          variant.reservedStockQuantity -= item.quantity;
          await manager.getRepository(ProductVariant).save(variant);

          await manager.getRepository(InventoryTransaction).insert({
            variantId: variant.id,
            orderId: order.id,
            orderItemId: item.id,
            quantityBefore: variant.stockQuantity,
            quantityAfter: variant.stockQuantity,
            change: 0,
            reservedQuantityBefore: reservedBefore,
            reservedQuantityAfter: variant.reservedStockQuantity,
            reason: `Reservation expired for order ${order.orderNumber}`,
            adjustedBy: null,
            type: 'RESERVATION_RELEASE',
            movementKey,
          });

          await this.inventoryAlertsService.sync(manager, variant);
        }

        if (onlineExpired) {
          await this.transitionOrderStatus(
            manager,
            order,
            OrderStatus.EXPIRED,
            null,
            'Online payment reservation expired.',
          );
          order.paymentStatus = PaymentStatus.FAILED;
        } else {
          // Expired COD orders are cancelled without marking payment failed.
          await this.transitionOrderStatus(
            manager,
            order,
            OrderStatus.CANCELLED,
            null,
            'COD reservation expired.',
          );
          order.cancelledAt = new Date();
        }
        order.reservationExpiresAt = null;
        await this.couponsService.updateUsageStatus(
          manager,
          order.id,
          CouponUsageStatus.RELEASED,
        );
        await manager.getRepository(Order).save(order);
        return true;
      });

      if (wasExpired) expiredCount++;
    }

    return expiredCount;
  }

  async createReturnRequest(
    user: UserAccount,
    dto: CreateReturnRequestDto,
  ): Promise<ReturnRequest> {
    if (user.role !== 'CUSTOMER') {
      throw new ForbiddenException(
        'Only customers can request product returns.',
      );
    }

    if (dto.reason.trim().length < 3) {
      throw new BadRequestException(
        'Return reason must contain at least 3 characters.',
      );
    }

    if (!Number.isInteger(dto.quantity) || dto.quantity < 1) {
      throw new BadRequestException(
        'Return quantity must be a positive integer.',
      );
    }

    return this.dataSource.transaction(async (manager) => {
      // Serialize return requests for the same order item.
      const orderItem = await manager
        .getRepository(OrderItem)
        .createQueryBuilder('item')
        .where('item.id = :orderItemId', { orderItemId: dto.orderItemId })
        .setLock('pessimistic_write')
        .getOne();

      if (!orderItem) {
        throw new NotFoundException('Order item not found.');
      }

      const order = await manager.getRepository(Order).findOne({
        where: { id: orderItem.orderId },
      });

      if (!order) {
        throw new NotFoundException('Order not found.');
      }

      if (order.userId !== user.id) {
        throw new ForbiddenException(
          'You cannot request a return for this order.',
        );
      }

      if (order.status !== OrderStatus.DELIVERED) {
        throw new BadRequestException(
          'Returns can only be requested for delivered orders.',
        );
      }

      const result = await manager
        .getRepository(ReturnRequest)
        .createQueryBuilder('returnRequest')
        .select('COALESCE(SUM(returnRequest.quantity), 0)', 'total')
        .where('returnRequest.orderItemId = :orderItemId', {
          orderItemId: orderItem.id,
        })
        .andWhere('returnRequest.status != :rejected', {
          rejected: ReturnRequestStatus.REJECTED,
        })
        .getRawOne<{ total: string }>();

      const alreadyRequestedQuantity = Number(result?.total ?? 0);
      const remainingQuantity = orderItem.quantity - alreadyRequestedQuantity;

      if (dto.quantity > remainingQuantity) {
        throw new BadRequestException(
          `Return quantity exceeds the remaining eligible quantity: ${remainingQuantity}.`,
        );
      }

      const returnRequest = manager.getRepository(ReturnRequest).create({
        orderId: order.id,
        orderItemId: orderItem.id,
        requestedBy: user.id,
        quantity: dto.quantity,
        restockableQuantity: 0,
        reason: dto.reason.trim(),
        status: ReturnRequestStatus.REQUESTED,
      });

      return manager.getRepository(ReturnRequest).save(returnRequest);
    });
  }

  async approveReturnRequest(
    returnRequestId: string,
    admin: UserAccount,
  ): Promise<ReturnRequest> {
    if (admin.role !== 'ADMIN') {
      throw new ForbiddenException('Admin access required.');
    }

    return this.dataSource.transaction(async (manager) => {
      const returnRequest = await manager
        .getRepository(ReturnRequest)
        .createQueryBuilder('returnRequest')
        .where('returnRequest.id = :id', { id: returnRequestId })
        .setLock('pessimistic_write')
        .getOne();

      if (!returnRequest) {
        throw new NotFoundException('Return request not found.');
      }

      if (returnRequest.status !== ReturnRequestStatus.REQUESTED) {
        throw new BadRequestException(
          'Only requested returns can be approved.',
        );
      }

      returnRequest.status = ReturnRequestStatus.APPROVED;
      returnRequest.reviewedBy = admin.id;
      returnRequest.reviewedAt = new Date();

      return manager.getRepository(ReturnRequest).save(returnRequest);
    });
  }

  async rejectReturnRequest(
    returnRequestId: string,
    admin: UserAccount,
  ): Promise<ReturnRequest> {
    if (admin.role !== 'ADMIN') {
      throw new ForbiddenException('Admin access required.');
    }

    return this.dataSource.transaction(async (manager) => {
      const returnRequest = await manager
        .getRepository(ReturnRequest)
        .createQueryBuilder('returnRequest')
        .where('returnRequest.id = :id', { id: returnRequestId })
        .setLock('pessimistic_write')
        .getOne();

      if (!returnRequest) {
        throw new NotFoundException('Return request not found.');
      }

      if (returnRequest.status !== ReturnRequestStatus.REQUESTED) {
        throw new BadRequestException(
          'Only requested returns can be rejected.',
        );
      }

      returnRequest.status = ReturnRequestStatus.REJECTED;
      returnRequest.reviewedBy = admin.id;
      returnRequest.reviewedAt = new Date();

      return manager.getRepository(ReturnRequest).save(returnRequest);
    });
  }

  async createRefund(
    orderId: string,
    dto: CreateRefundDto,
    admin: UserAccount,
  ): Promise<Refund> {
    if (admin.role !== 'ADMIN') {
      throw new ForbiddenException('Admin access required.');
    }

    const amountInCents = Math.round(dto.amount * 100);

    if (!Number.isSafeInteger(amountInCents) || amountInCents <= 0) {
      throw new BadRequestException('Refund amount must be positive.');
    }

    return this.dataSource.transaction(async (manager) => {
      const order = await manager
        .getRepository(Order)
        .createQueryBuilder('order')
        .where('order.id = :orderId', { orderId })
        .setLock('pessimistic_write')
        .getOne();

      if (!order) {
        throw new NotFoundException('Order not found.');
      }

      if (
        ![
          PaymentStatus.PAID,
          PaymentStatus.PARTIALLY_REFUNDED,
          PaymentStatus.REFUND_PENDING,
        ].includes(order.paymentStatus)
      ) {
        throw new BadRequestException('Only paid orders can be refunded.');
      }

      let returnRequest: ReturnRequest | null = null;

      if (dto.returnRequestId) {
        returnRequest = await manager
          .getRepository(ReturnRequest)
          .createQueryBuilder('returnRequest')
          .where('returnRequest.id = :id', {
            id: dto.returnRequestId,
          })
          .setLock('pessimistic_write')
          .getOne();

        if (!returnRequest || returnRequest.orderId !== order.id) {
          throw new NotFoundException(
            'Return request not found for this order.',
          );
        }

        if (
          ![
            ReturnRequestStatus.INSPECTED,
            ReturnRequestStatus.RESTOCKED,
            ReturnRequestStatus.CLOSED,
          ].includes(returnRequest.status)
        ) {
          throw new BadRequestException(
            'Return request must be inspected before refund.',
          );
        }

        const existingRefund = await manager.getRepository(Refund).findOne({
          where: { returnRequestId: returnRequest.id },
        });

        if (existingRefund) {
          throw new ConflictException(
            'A refund already exists for this return request.',
          );
        }
      }

      const refundRepository = manager.getRepository(Refund);

      const totals = await refundRepository
        .createQueryBuilder('refund')
        .select('COALESCE(SUM(refund.amount), 0)', 'total')
        .where('refund.orderId = :orderId', { orderId: order.id })
        .andWhere('refund.status IN (:...statuses)', {
          statuses: [
            RefundStatus.PENDING,
            RefundStatus.PROCESSING,
            RefundStatus.COMPLETED,
          ],
        })
        .getRawOne<{ total: string }>();

      const existingAmountInCents = Math.round(
        Number(totals?.total ?? 0) * 100,
      );
      const orderTotalInCents = Math.round(Number(order.total) * 100);

      if (
        !Number.isSafeInteger(orderTotalInCents) ||
        existingAmountInCents + amountInCents > orderTotalInCents
      ) {
        throw new BadRequestException(
          'Total refunds cannot exceed the order total.',
        );
      }

      const refund = refundRepository.create({
        orderId: order.id,
        returnRequestId: returnRequest?.id ?? null,
        amount: (amountInCents / 100).toFixed(2),
        reason: dto.reason.trim(),
        status: RefundStatus.PENDING,
      });

      order.paymentStatus = PaymentStatus.REFUND_PENDING;

      await manager.getRepository(Order).save(order);

      return refundRepository.save(refund);
    });
  }

  async getMyRefunds(user: UserAccount, page: number, limit: number) {
    if (user.role !== 'CUSTOMER') {
      throw new ForbiddenException('Customer access required.');
    }

    const pagination = this.validatePagination(page, limit);

    const [data, total] = await this.dataSource
      .getRepository(Refund)
      .findAndCount({
        where: {
          order: { userId: user.id },
        },
        relations: {
          order: true,
          returnRequest: true,
        },
        order: { createdAt: 'DESC' },
        skip: pagination.skip,
        take: pagination.limit,
      });

    return {
      data,
      pagination: {
        page: pagination.page,
        limit: pagination.limit,
        total,
        totalPages: Math.ceil(total / pagination.limit),
      },
    };
  }

  async getAdminRefunds(admin: UserAccount, page: number, limit: number) {
    if (admin.role !== 'ADMIN') {
      throw new ForbiddenException('Admin access required.');
    }

    const pagination = this.validatePagination(page, limit);

    const [data, total] = await this.dataSource
      .getRepository(Refund)
      .findAndCount({
        relations: {
          order: true,
          returnRequest: true,
        },
        order: { createdAt: 'DESC' },
        skip: pagination.skip,
        take: pagination.limit,
      });

    return {
      data,
      pagination: {
        page: pagination.page,
        limit: pagination.limit,
        total,
        totalPages: Math.ceil(total / pagination.limit),
      },
    };
  }

  async startRefundProcessing(
    refundId: string,
    admin: UserAccount,
  ): Promise<Refund> {
    if (admin.role !== 'ADMIN') {
      throw new ForbiddenException('Admin access required.');
    }

    return this.dataSource.transaction(async (manager) => {
      const refund = await manager
        .getRepository(Refund)
        .createQueryBuilder('refund')
        .where('refund.id = :refundId', { refundId })
        .setLock('pessimistic_write')
        .getOne();

      if (!refund) {
        throw new NotFoundException('Refund not found.');
      }

      if (refund.status === RefundStatus.PROCESSING) {
        return refund;
      }

      if (
        refund.status !== RefundStatus.PENDING &&
        refund.status !== RefundStatus.FAILED
      ) {
        throw new BadRequestException(
          'Only pending or failed refunds can be processed.',
        );
      }

      refund.status = RefundStatus.PROCESSING;
      refund.processedBy = admin.id;
      refund.processedAt = new Date();
      refund.failureReason = null;

      return manager.getRepository(Refund).save(refund);
    });
  }

  async completeRefund(
    refundId: string,
    dto: ProcessRefundDto,
    admin: UserAccount,
  ): Promise<Refund> {
    if (admin.role !== 'ADMIN') {
      throw new ForbiddenException('Admin access required.');
    }

    return this.dataSource.transaction(async (manager) => {
      const refund = await manager
        .getRepository(Refund)
        .createQueryBuilder('refund')
        .where('refund.id = :refundId', { refundId })
        .setLock('pessimistic_write')
        .getOne();

      if (!refund) {
        throw new NotFoundException('Refund not found.');
      }

      if (refund.status === RefundStatus.COMPLETED) {
        return refund;
      }

      if (refund.status !== RefundStatus.PROCESSING) {
        throw new BadRequestException(
          'Only processing refunds can be completed.',
        );
      }

      const order = await manager
        .getRepository(Order)
        .createQueryBuilder('order')
        .where('order.id = :orderId', { orderId: refund.orderId })
        .setLock('pessimistic_write')
        .getOne();

      if (!order) {
        throw new NotFoundException('Order not found.');
      }

      refund.status = RefundStatus.COMPLETED;
      refund.refundMethod = dto.refundMethod.trim();
      refund.transactionReference = dto.transactionReference.trim();
      refund.processedBy = admin.id;
      refund.completedAt = new Date();

      await manager.getRepository(Refund).save(refund);

      await this.syncRefundPaymentStatus(manager, order);

      return refund;
    });
  }

  async failRefund(
    refundId: string,
    dto: FailRefundDto,
    admin: UserAccount,
  ): Promise<Refund> {
    if (admin.role !== 'ADMIN') {
      throw new ForbiddenException('Admin access required.');
    }

    return this.dataSource.transaction(async (manager) => {
      const refund = await manager
        .getRepository(Refund)
        .createQueryBuilder('refund')
        .where('refund.id = :refundId', { refundId })
        .setLock('pessimistic_write')
        .getOne();

      if (!refund) {
        throw new NotFoundException('Refund not found.');
      }

      if (refund.status === RefundStatus.FAILED) {
        return refund;
      }

      if (
        refund.status !== RefundStatus.PENDING &&
        refund.status !== RefundStatus.PROCESSING
      ) {
        throw new BadRequestException(
          'Only pending or processing refunds can fail.',
        );
      }

      const order = await manager
        .getRepository(Order)
        .createQueryBuilder('order')
        .where('order.id = :orderId', { orderId: refund.orderId })
        .setLock('pessimistic_write')
        .getOne();

      if (!order) {
        throw new NotFoundException('Order not found.');
      }

      refund.status = RefundStatus.FAILED;
      refund.failureReason = dto.failureReason.trim();

      await manager.getRepository(Refund).save(refund);

      await this.syncRefundPaymentStatus(manager, order);

      return refund;
    });
  }

  private async syncRefundPaymentStatus(
    manager: EntityManager,
    order: Order,
  ): Promise<void> {
    const totals = await manager
      .getRepository(Refund)
      .createQueryBuilder('refund')
      .select(
        `COALESCE(SUM(
          CASE WHEN refund.status = :completed
          THEN refund.amount ELSE 0 END
        ), 0)`,
        'completedTotal',
      )
      .addSelect(
        `COUNT(*) FILTER (
          WHERE refund.status IN (:...activeStatuses)
        )`,
        'activeCount',
      )
      .where('refund.orderId = :orderId', { orderId: order.id })
      .setParameters({
        completed: RefundStatus.COMPLETED,
        activeStatuses: [RefundStatus.PENDING, RefundStatus.PROCESSING],
      })
      .getRawOne<{
        completedTotal: string;
        activeCount: string;
      }>();

    const completedInCents = Math.round(
      Number(totals?.completedTotal ?? 0) * 100,
    );
    const orderTotalInCents = Math.round(Number(order.total) * 100);
    const activeCount = Number(totals?.activeCount ?? 0);

    if (completedInCents >= orderTotalInCents) {
      order.paymentStatus = PaymentStatus.REFUNDED;
    } else if (activeCount > 0) {
      order.paymentStatus = PaymentStatus.REFUND_PENDING;
    } else if (completedInCents > 0) {
      order.paymentStatus = PaymentStatus.PARTIALLY_REFUNDED;
    } else {
      order.paymentStatus = PaymentStatus.PAID;
    }

    await manager.getRepository(Order).save(order);
  }

  private validatePagination(
    page: number,
    limit: number,
  ): { page: number; limit: number; skip: number } {
    if (
      !Number.isInteger(page) ||
      !Number.isInteger(limit) ||
      page < 1 ||
      limit < 1 ||
      limit > 100
    ) {
      throw new BadRequestException(
        'Page must be positive and limit must be between 1 and 100.',
      );
    }

    return { page, limit, skip: (page - 1) * limit };
  }

  async getMyOrders(user: UserAccount, page: number, limit: number) {
    if (user.role !== 'CUSTOMER') {
      throw new ForbiddenException('Customer access required.');
    }

    const pagination = this.validatePagination(page, limit);
    const [data, total] = await this.dataSource
      .getRepository(Order)
      .findAndCount({
        where: { userId: user.id },
        relations: { items: true },
        order: { createdAt: 'DESC' },
        skip: pagination.skip,
        take: pagination.limit,
      });

    return {
      data,
      pagination: {
        page: pagination.page,
        limit: pagination.limit,
        total,
        totalPages: Math.ceil(total / pagination.limit),
      },
    };
  }

  async getMyOrderStatusHistory(orderId: string, user: UserAccount) {
    if (user.role !== 'CUSTOMER') {
      throw new ForbiddenException('Customer access required.');
    }

    const order = await this.dataSource.getRepository(Order).findOne({
      where: {
        id: orderId,
        userId: user.id,
      },
      select: {
        id: true,
      },
    });

    if (!order) {
      throw new NotFoundException('Order not found.');
    }

    return this.dataSource.getRepository(OrderStatusHistory).find({
      where: { orderId: order.id },
      order: { createdAt: 'ASC' },
    });
  }

  async getAdminOrders(admin: UserAccount, page: number, limit: number) {
    if (admin.role !== 'ADMIN') {
      throw new ForbiddenException('Admin access required.');
    }

    const pagination = this.validatePagination(page, limit);
    const [data, total] = await this.dataSource
      .getRepository(Order)
      .findAndCount({
        relations: { items: true },
        order: { createdAt: 'DESC' },
        skip: pagination.skip,
        take: pagination.limit,
      });

    return {
      data,
      pagination: {
        page: pagination.page,
        limit: pagination.limit,
        total,
        totalPages: Math.ceil(total / pagination.limit),
      },
    };
  }

  async getMyReturnRequests(user: UserAccount, page: number, limit: number) {
    if (user.role !== 'CUSTOMER') {
      throw new ForbiddenException('Customer access required.');
    }

    const pagination = this.validatePagination(page, limit);
    const [data, total] = await this.dataSource
      .getRepository(ReturnRequest)
      .findAndCount({
        where: { requestedBy: user.id },
        relations: { orderItem: true },
        order: { createdAt: 'DESC' },
        skip: pagination.skip,
        take: pagination.limit,
      });

    return {
      data,
      pagination: {
        page: pagination.page,
        limit: pagination.limit,
        total,
        totalPages: Math.ceil(total / pagination.limit),
      },
    };
  }

  async getAdminReturnRequests(
    admin: UserAccount,
    page: number,
    limit: number,
  ) {
    if (admin.role !== 'ADMIN') {
      throw new ForbiddenException('Admin access required.');
    }

    const pagination = this.validatePagination(page, limit);
    const [data, total] = await this.dataSource
      .getRepository(ReturnRequest)
      .findAndCount({
        relations: { order: true, orderItem: true },
        order: { createdAt: 'DESC' },
        skip: pagination.skip,
        take: pagination.limit,
      });

    return {
      data,
      pagination: {
        page: pagination.page,
        limit: pagination.limit,
        total,
        totalPages: Math.ceil(total / pagination.limit),
      },
    };
  }

  private async transitionOrderStatus(
    manager: EntityManager,
    order: Order,
    newStatus: OrderStatus,
    changedBy: string | null,
    note: string,
  ): Promise<void> {
    const previousStatus = order.status;

    if (previousStatus === newStatus) {
      return;
    }

    await manager.getRepository(OrderStatusHistory).insert({
      orderId: order.id,
      previousStatus,
      newStatus,
      changedBy,
      note: note.slice(0, 250),
    });

    order.status = newStatus;
  }
}
