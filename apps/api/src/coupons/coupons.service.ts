import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager, In } from 'typeorm';

import { CreateCouponDto } from './dto/create-coupon.dto.js';
import { UpdateCouponDto } from './dto/update-coupon.dto.js';
import { Coupon, CouponType } from './entities/coupon.entity.js';
import {
  CouponUsage,
  CouponUsageStatus,
} from './entities/coupon-usage.entity.js';

const ACTIVE_USAGE_STATUSES = [
  CouponUsageStatus.RESERVED,
  CouponUsageStatus.REDEEMED,
];

@Injectable()
export class CouponsService {
  constructor(private readonly dataSource: DataSource) {}

  private normalizeCode(code: string): string {
    return code.trim().toUpperCase();
  }

  private validateCouponConfiguration(data: {
    type: CouponType;
    value: number;
    minimumOrderAmount?: number;
    startsAt?: string | Date | null;
    expiresAt?: string | Date | null;
  }): void {
    if (!Number.isFinite(data.value) || data.value <= 0) {
      throw new BadRequestException('Coupon value must be greater than zero.');
    }

    if (data.type === CouponType.PERCENTAGE && data.value > 100) {
      throw new BadRequestException('Percentage discount cannot exceed 100%.');
    }

    if (
      data.minimumOrderAmount !== undefined &&
      (!Number.isFinite(data.minimumOrderAmount) || data.minimumOrderAmount < 0)
    ) {
      throw new BadRequestException('Minimum order amount cannot be negative.');
    }

    const startsAt = data.startsAt ? new Date(data.startsAt) : null;
    const expiresAt = data.expiresAt ? new Date(data.expiresAt) : null;

    if (startsAt && expiresAt && startsAt.getTime() >= expiresAt.getTime()) {
      throw new BadRequestException(
        'Coupon expiry must be later than its start date.',
      );
    }
  }

  private calculateDiscount(coupon: Coupon, subtotal: number): number {
    const value = Number(coupon.value);

    const discount =
      coupon.type === CouponType.PERCENTAGE ? (subtotal * value) / 100 : value;

    return Math.min(
      subtotal,
      Math.round((discount + Number.EPSILON) * 100) / 100,
    );
  }

  private async getUsageCounts(
    manager: EntityManager,
    couponId: string,
    userId: string,
  ) {
    const repository = manager.getRepository(CouponUsage);

    const totalUsage = await repository.count({
      where: {
        couponId,
        status: In(ACTIVE_USAGE_STATUSES),
      },
    });

    const customerUsage = await repository.count({
      where: {
        couponId,
        userId,
        status: In(ACTIVE_USAGE_STATUSES),
      },
    });

    return { totalUsage, customerUsage };
  }

  private async validateCoupon(
    manager: EntityManager,
    code: string,
    subtotal: number,
    userId: string,
    lock = false,
  ): Promise<Coupon> {
    if (!Number.isFinite(subtotal) || subtotal < 0) {
      throw new BadRequestException('Invalid order subtotal.');
    }

    const query = manager
      .getRepository(Coupon)
      .createQueryBuilder('coupon')
      .where('coupon.code = :code', {
        code: this.normalizeCode(code),
      });

    if (lock) {
      query.setLock('pessimistic_write');
    }

    const coupon = await query.getOne();

    if (!coupon || !coupon.isActive) {
      throw new NotFoundException('Coupon is invalid or inactive.');
    }

    const now = Date.now();

    if (coupon.startsAt && coupon.startsAt.getTime() > now) {
      throw new BadRequestException('This coupon is not active yet.');
    }

    if (coupon.expiresAt && coupon.expiresAt.getTime() <= now) {
      throw new BadRequestException('This coupon has expired.');
    }

    if (subtotal < Number(coupon.minimumOrderAmount)) {
      throw new BadRequestException(
        `Minimum order amount for this coupon is BDT ${Number(
          coupon.minimumOrderAmount,
        ).toFixed(2)}.`,
      );
    }

    const { totalUsage, customerUsage } = await this.getUsageCounts(
      manager,
      coupon.id,
      userId,
    );

    if (coupon.usageLimit !== null && totalUsage >= coupon.usageLimit) {
      throw new BadRequestException('This coupon has reached its usage limit.');
    }

    if (
      coupon.perCustomerUsageLimit !== null &&
      customerUsage >= coupon.perCustomerUsageLimit
    ) {
      throw new BadRequestException(
        'You have reached the usage limit for this coupon.',
      );
    }

    return coupon;
  }

  async create(dto: CreateCouponDto) {
    const code = this.normalizeCode(dto.code);

    if (!/^[A-Z0-9_-]{3,50}$/.test(code)) {
      throw new BadRequestException(
        'Coupon code can contain only letters, numbers, hyphens and underscores.',
      );
    }

    this.validateCouponConfiguration({
      type: dto.type,
      value: dto.value,
      minimumOrderAmount: dto.minimumOrderAmount,
      startsAt: dto.startsAt,
      expiresAt: dto.expiresAt,
    });

    const repository = this.dataSource.getRepository(Coupon);

    const existing = await repository.findOne({ where: { code } });

    if (existing) {
      throw new ConflictException('This coupon code already exists.');
    }

    const coupon = repository.create({
      ...dto,
      code,
      minimumOrderAmount: String(dto.minimumOrderAmount ?? 0),
      value: String(dto.value),
      startsAt: dto.startsAt ? new Date(dto.startsAt) : null,
      expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
    });

    try {
      return await repository.save(coupon);
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === '23505') {
        throw new ConflictException('This coupon code already exists.');
      }

      throw error;
    }
  }

  async findAll() {
    return this.dataSource.getRepository(Coupon).find({
      order: { createdAt: 'DESC' },
    });
  }

  async findOne(id: string) {
    const coupon = await this.dataSource
      .getRepository(Coupon)
      .findOne({ where: { id } });

    if (!coupon) {
      throw new NotFoundException('Coupon not found.');
    }

    return coupon;
  }

  async update(id: string, dto: UpdateCouponDto) {
    const repository = this.dataSource.getRepository(Coupon);
    const coupon = await this.findOne(id);

    const nextType = dto.type ?? coupon.type;
    const nextValue =
      dto.value !== undefined ? dto.value : Number(coupon.value);
    const nextMinimum =
      dto.minimumOrderAmount !== undefined
        ? dto.minimumOrderAmount
        : Number(coupon.minimumOrderAmount);

    const nextStartsAt =
      dto.startsAt !== undefined ? dto.startsAt : coupon.startsAt;

    const nextExpiresAt =
      dto.expiresAt !== undefined ? dto.expiresAt : coupon.expiresAt;

    this.validateCouponConfiguration({
      type: nextType,
      value: nextValue,
      minimumOrderAmount: nextMinimum,
      startsAt: nextStartsAt,
      expiresAt: nextExpiresAt,
    });

    if (dto.code !== undefined) {
      const code = this.normalizeCode(dto.code);

      if (!/^[A-Z0-9_-]{3,50}$/.test(code)) {
        throw new BadRequestException('Invalid coupon code format.');
      }

      const existing = await repository.findOne({ where: { code } });

      if (existing && existing.id !== id) {
        throw new ConflictException('This coupon code already exists.');
      }

      coupon.code = code;
    }

    if (dto.type !== undefined) coupon.type = dto.type;
    if (dto.value !== undefined) coupon.value = String(dto.value);

    if (dto.minimumOrderAmount !== undefined) {
      coupon.minimumOrderAmount = String(dto.minimumOrderAmount);
    }

    if (dto.usageLimit !== undefined) coupon.usageLimit = dto.usageLimit;
    if (dto.perCustomerUsageLimit !== undefined) {
      coupon.perCustomerUsageLimit = dto.perCustomerUsageLimit;
    }

    if (dto.startsAt !== undefined) {
      coupon.startsAt = dto.startsAt ? new Date(dto.startsAt) : null;
    }

    if (dto.expiresAt !== undefined) {
      coupon.expiresAt = dto.expiresAt ? new Date(dto.expiresAt) : null;
    }

    if (dto.isActive !== undefined) coupon.isActive = dto.isActive;

    return repository.save(coupon);
  }

  async deactivate(id: string) {
    const coupon = await this.findOne(id);
    coupon.isActive = false;

    return this.dataSource.getRepository(Coupon).save(coupon);
  }

  async validateForCustomer(userId: string, code: string, subtotal: number) {
    return this.dataSource.transaction(async (manager) => {
      const coupon = await this.validateCoupon(manager, code, subtotal, userId);

      const discountAmount = this.calculateDiscount(coupon, subtotal);

      return {
        valid: true,
        code: coupon.code,
        type: coupon.type,
        value: Number(coupon.value),
        subtotal: Number(subtotal.toFixed(2)),
        discountAmount,
        payableAmount: Number((subtotal - discountAmount).toFixed(2)),
      };
    });
  }

  async reserveCoupon(
    manager: EntityManager,
    code: string,
    subtotal: number,
    userId: string,
    orderId: string,
  ): Promise<number> {
    const existingUsage = await manager.getRepository(CouponUsage).findOne({
      where: { orderId },
    });

    if (existingUsage) {
      return Number(existingUsage.discountAmount);
    }

    const coupon = await this.validateCoupon(
      manager,
      code,
      subtotal,
      userId,
      true,
    );

    const discountAmount = this.calculateDiscount(coupon, subtotal);

    await manager.getRepository(CouponUsage).save(
      manager.getRepository(CouponUsage).create({
        couponId: coupon.id,
        orderId,
        userId,
        discountAmount: discountAmount.toFixed(2),
        status: CouponUsageStatus.RESERVED,
      }),
    );

    return discountAmount;
  }

  async updateUsageStatus(
    manager: EntityManager,
    orderId: string,
    nextStatus: CouponUsageStatus,
  ): Promise<void> {
    const usageRepository = manager.getRepository(CouponUsage);

    const usage = await usageRepository.findOne({
      where: { orderId },
      lock: { mode: 'pessimistic_write' },
    });

    if (!usage || usage.status !== CouponUsageStatus.RESERVED) {
      return;
    }

    usage.status = nextStatus;
    await usageRepository.save(usage);
  }
}
