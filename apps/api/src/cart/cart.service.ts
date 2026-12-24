import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';

import { Cart } from './entities/cart.entity.js';
import { CartItem } from './entities/cart-item.entity.js';
import { ProductVariant } from '../catalog/entities/product-variant.entity.js';
import { ProductStatus } from '../catalog/entities/product.entity.js';
import { CartItemDto } from './dto/cart-item.dto.js';

@Injectable()
export class CartService {
  constructor(private readonly dataSource: DataSource) {}

  private async getOrCreateCart(
    manager: EntityManager,
    userId: string,
  ): Promise<Cart> {
    const repository = manager.getRepository(Cart);

    let cart = await repository.findOne({ where: { userId } });

    if (!cart) {
      await repository
        .createQueryBuilder()
        .insert()
        .into(Cart)
        .values({ userId })
        .orIgnore()
        .execute();

      cart = await repository.findOneOrFail({ where: { userId } });
    }

    return cart;
  }

  private async getValidVariant(
    manager: EntityManager,
    variantId: string,
    lock = false,
  ): Promise<ProductVariant> {
    const query = manager
      .getRepository(ProductVariant)
      .createQueryBuilder('variant')
      .innerJoinAndSelect('variant.product', 'product')
      .where('variant.id = :variantId', { variantId })
      .andWhere('variant.isActive = true')
      .andWhere('product.status = :status', {
        status: ProductStatus.PUBLISHED,
      })
      .andWhere('product.deletedAt IS NULL');

    if (lock) {
      query.setLock('pessimistic_write', undefined, ['variant']);
    }

    const variant = await query.getOne();

    if (!variant) {
      throw new NotFoundException(
        'This product variant is no longer available.',
      );
    }

    return variant;
  }

  private getAvailableStock(variant: ProductVariant): number {
    return Math.max(
      0,
      variant.stockQuantity - variant.reservedStockQuantity,
    );
  }

  private async lockCart(
    manager: EntityManager,
    cartId: string,
  ): Promise<void> {
    await manager
      .getRepository(Cart)
      .createQueryBuilder('cart')
      .setLock('pessimistic_write')
      .where('cart.id = :cartId', { cartId })
      .getOneOrFail();
  }

  private async getCartResponse(
    manager: EntityManager,
    userId: string,
  ) {
    const cart = await this.getOrCreateCart(manager, userId);

    const items = await manager
      .getRepository(CartItem)
      .createQueryBuilder('item')
      .innerJoinAndSelect('item.variant', 'variant')
      .innerJoinAndSelect('variant.product', 'product')
      .leftJoinAndSelect('product.images', 'image')
      .where('item.cartId = :cartId', { cartId: cart.id })
      .andWhere('variant.isActive = true')
      .andWhere('product.status = :status', {
        status: ProductStatus.PUBLISHED,
      })
      .andWhere('product.deletedAt IS NULL')
      .orderBy('item.createdAt', 'ASC')
      .getMany();

    return {
      id: cart.id,
      items: items.map((item) => {
        const variant = item.variant;
        const product = variant.product;
        const primaryImage =
          product.images?.find((image) => image.isPrimary) ??
          product.images?.[0] ??
          null;

        return {
          variantId: variant.id,
          productId: product.id,
          productName: product.name,
          productSlug: product.slug,
          variantName: variant.name,
          sku: variant.sku,
          unitPrice: String(
            variant.discountPrice ?? variant.regularPrice,
          ),
          imageUrl: primaryImage?.secureUrl ?? null,
          availableStockQuantity: this.getAvailableStock(variant),
          quantity: item.quantity,
        };
      }),
    };
  }

  async getCart(userId: string) {
    return this.dataSource.transaction((manager) =>
      this.getCartResponse(manager, userId),
    );
  }

  async addItem(userId: string, dto: CartItemDto) {
    await this.dataSource.transaction(async (manager) => {
      const cart = await this.getOrCreateCart(manager, userId);

      // Serialize cart mutations for this customer.
      await this.lockCart(manager, cart.id);

      const variant = await this.getValidVariant(manager, dto.variantId, true);
      const available = this.getAvailableStock(variant);

      if (available < 1) {
        throw new BadRequestException('This product is out of stock.');
      }

      const repository = manager.getRepository(CartItem);
      const existing = await repository.findOne({
        where: { cartId: cart.id, variantId: variant.id },
      });
      const nextQuantity = (existing?.quantity ?? 0) + dto.quantity;

      if (nextQuantity > available) {
        throw new BadRequestException(
          `Only ${available} item(s) are currently available.`,
        );
      }

      if (existing) {
        existing.quantity = nextQuantity;
        await repository.save(existing);
      } else {
        await repository.save(
          repository.create({
            cartId: cart.id,
            variantId: variant.id,
            quantity: nextQuantity,
          }),
        );
      }
    });

    return this.getCart(userId);
  }

  async setItem(userId: string, dto: CartItemDto) {
    await this.dataSource.transaction(async (manager) => {
      const cart = await this.getOrCreateCart(manager, userId);
      await this.lockCart(manager, cart.id);
      const variant = await this.getValidVariant(
        manager,
        dto.variantId,
        true,
      );

      const available = this.getAvailableStock(variant);

      if (available < 1) {
        throw new BadRequestException('This product is out of stock.');
      }

      if (dto.quantity > available) {
        throw new BadRequestException(
          `Only ${available} item(s) are currently available.`,
        );
      }

      const repository = manager.getRepository(CartItem);
      const existing = await repository.findOne({
        where: {
          cartId: cart.id,
          variantId: variant.id,
        },
      });

      if (existing) {
        existing.quantity = dto.quantity;
        await repository.save(existing);
      } else {
        await repository.save(
          repository.create({
            cartId: cart.id,
            variantId: variant.id,
            quantity: dto.quantity,
          }),
        );
      }
    });

    return this.getCart(userId);
  }

  async removeItem(userId: string, variantId: string) {
    await this.dataSource.transaction(async (manager) => {
      const cart = await this.getOrCreateCart(manager, userId);
      await this.lockCart(manager, cart.id);

      await manager.getRepository(CartItem).delete({
        cartId: cart.id,
        variantId,
      });
    });

    return this.getCart(userId);
  }

  async syncCart(userId: string, guestItems: CartItemDto[]) {
    const warnings: string[] = [];

    await this.dataSource.transaction(async (manager) => {
      const cart = await this.getOrCreateCart(manager, userId);
      await this.lockCart(manager, cart.id);
      const repository = manager.getRepository(CartItem);

      // A repeated variant in the guest payload must not be counted twice.
      const uniqueItems = new Map<string, number>();

      for (const item of guestItems) {
        uniqueItems.set(
          item.variantId,
          Math.max(
            uniqueItems.get(item.variantId) ?? 0,
            item.quantity,
          ),
        );
      }

      const sortedItems = [...uniqueItems.entries()].sort(([a], [b]) =>
        a.localeCompare(b),
      );

      for (const [variantId, guestQuantity] of sortedItems) {
        try {
          const variant = await this.getValidVariant(
            manager,
            variantId,
            true,
          );

          const existing = await repository.findOne({
            where: {
              cartId: cart.id,
              variantId,
            },
          });

          const desiredQuantity = Math.max(
            existing?.quantity ?? 0,
            guestQuantity,
          );

          const available = this.getAvailableStock(variant);

          if (desiredQuantity > available) {
            warnings.push(
              `${variant.name}: requested ${desiredQuantity}, but only ${available} available. Existing account quantity was preserved.`,
            );
            continue;
          }

          if (existing) {
            existing.quantity = desiredQuantity;
            await repository.save(existing);
          } else {
            await repository.save(
              repository.create({
                cartId: cart.id,
                variantId,
                quantity: desiredQuantity,
              }),
            );
          }
        } catch (error) {
          if (error instanceof NotFoundException) {
            warnings.push(
              `A guest cart item (${variantId}) is no longer available and was skipped.`,
            );
            continue;
          }

          throw error;
        }
      }
    });

    return {
      ...(await this.getCart(userId)),
      warnings,
    };
  }

  async clearCart(userId: string) {
    await this.dataSource.transaction(async (manager) => {
      const cart = await this.getOrCreateCart(manager, userId);
      await this.lockCart(manager, cart.id);

      await manager.getRepository(CartItem).delete({
        cartId: cart.id,
      });
    });

    return { message: 'Cart cleared successfully.' };
  }
}
