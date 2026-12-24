import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';

import { Product, ProductStatus } from '../catalog/entities/product.entity.js';
import { Wishlist } from './entities/wishlist.entity.js';
import { WishlistItem } from './entities/wishlist-item.entity.js';

@Injectable()
export class WishlistService {
  constructor(private readonly dataSource: DataSource) {}

  private async getOrCreateWishlist(
    manager: EntityManager,
    userId: string,
  ): Promise<Wishlist> {
    const repository = manager.getRepository(Wishlist);

    let wishlist = await repository.findOne({ where: { userId } });

    if (!wishlist) {
      await repository
        .createQueryBuilder()
        .insert()
        .into(Wishlist)
        .values({ userId })
        .orIgnore()
        .execute();

      wishlist = await repository.findOneOrFail({ where: { userId } });
    }

    return wishlist;
  }

  async getWishlist(userId: string) {
    const wishlist = await this.dataSource.transaction((manager) =>
      this.getOrCreateWishlist(manager, userId),
    );

    const items = await this.dataSource
      .getRepository(WishlistItem)
      .createQueryBuilder('item')
      .innerJoinAndSelect('item.product', 'product')
      .leftJoinAndSelect('product.images', 'image')
      .leftJoinAndSelect(
        'product.variants',
        'variant',
        'variant.isActive = true',
      )
      .where('item.wishlistId = :wishlistId', {
        wishlistId: wishlist.id,
      })
      .andWhere('product.deletedAt IS NULL')
      .orderBy('item.createdAt', 'DESC')
      .getMany();

    return {
      id: wishlist.id,
      items: items.map((item) => {
        const product = item.product;
        const variants = product.variants ?? [];
        const availableVariants = variants.filter(
          (variant) =>
            variant.stockQuantity - variant.reservedStockQuantity > 0,
        );
        const primaryImage =
          product.images?.find((image) => image.isPrimary) ??
          product.images?.[0] ??
          null;

        return {
          id: item.id,
          productId: product.id,
          name: product.name,
          slug: product.slug,
          sku: product.sku,
          status: product.status,
          imageUrl: primaryImage?.secureUrl ?? null,
          variants: variants.map((variant) => ({
            id: variant.id,
            name: variant.name,
            sku: variant.sku,
            regularPrice: String(variant.regularPrice),
            discountPrice: variant.discountPrice
              ? String(variant.discountPrice)
              : null,
            availableStockQuantity: Math.max(
              0,
              variant.stockQuantity - variant.reservedStockQuantity,
            ),
          })),
          isAvailable:
            product.status === ProductStatus.PUBLISHED &&
            availableVariants.length > 0,
          createdAt: item.createdAt,
        };
      }),
    };
  }

  async addItem(userId: string, productId: string) {
    await this.dataSource.transaction(async (manager) => {
      const product = await manager
        .getRepository(Product)
        .createQueryBuilder('product')
        .where('product.id = :productId', { productId })
        .andWhere('product.status = :status', {
          status: ProductStatus.PUBLISHED,
        })
        .andWhere('product.deletedAt IS NULL')
        .getOne();

      if (!product) {
        throw new NotFoundException(
          'This product is not available for wishlist.',
        );
      }

      const wishlist = await this.getOrCreateWishlist(manager, userId);
      const repository = manager.getRepository(WishlistItem);

      await repository
        .createQueryBuilder()
        .insert()
        .into(WishlistItem)
        .values({
          wishlistId: wishlist.id,
          productId,
        })
        .orIgnore()
        .execute();
    });

    return this.getWishlist(userId);
  }

  async removeItem(userId: string, productId: string) {
    const wishlist = await this.dataSource.transaction((manager) =>
      this.getOrCreateWishlist(manager, userId),
    );

    await this.dataSource.getRepository(WishlistItem).delete({
      wishlistId: wishlist.id,
      productId,
    });

    return this.getWishlist(userId);
  }
}
