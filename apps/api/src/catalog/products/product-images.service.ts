import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { fileTypeFromBuffer } from 'file-type';
import { DataSource, Repository } from 'typeorm';

import { CloudinaryService } from '../../users/cloudinary.service.js';
import { ProductImage } from '../entities/product-image.entity.js';
import { Product } from '../entities/product.entity.js';

const MAX_IMAGES_PER_PRODUCT = 10;
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

@Injectable()
export class ProductImagesService {
  private readonly logger = new Logger(ProductImagesService.name);

  constructor(
    @InjectRepository(ProductImage)
    private readonly imageRepository: Repository<ProductImage>,

    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,

    private readonly cloudinaryService: CloudinaryService,

    private readonly dataSource: DataSource,
  ) {}

  private async validateImage(file: Express.Multer.File): Promise<void> {
    if (!file.buffer || file.buffer.length === 0) {
      throw new BadRequestException('Image file cannot be empty.');
    }

    if (file.size > MAX_IMAGE_SIZE) {
      throw new BadRequestException(
        'Each product image must be 5 MB or smaller.',
      );
    }

    const fileType = await fileTypeFromBuffer(file.buffer);

    if (!fileType || !ALLOWED_IMAGE_TYPES.has(fileType.mime)) {
      throw new BadRequestException(
        'Only valid JPG, PNG, and WebP images are allowed.',
      );
    }
  }

  async uploadImages(
    productId: string,
    files: Express.Multer.File[],
  ): Promise<ProductImage[]> {
    if (!files?.length) {
      throw new BadRequestException('At least one image is required.');
    }

    if (files.length > MAX_IMAGES_PER_PRODUCT) {
      throw new BadRequestException(
        `You can upload a maximum of ${MAX_IMAGES_PER_PRODUCT} images at once.`,
      );
    }

    const product = await this.productRepository.findOne({
      where: { id: productId },
    });

    if (!product) {
      throw new NotFoundException('Product not found.');
    }

    for (const file of files) {
      await this.validateImage(file);
    }

    const currentCount = await this.imageRepository.count({
      where: { productId },
    });

    if (currentCount + files.length > MAX_IMAGES_PER_PRODUCT) {
      throw new BadRequestException(
        `A product can have a maximum of ${MAX_IMAGES_PER_PRODUCT} images.`,
      );
    }

    const uploadedAssets: Array<{
      secureUrl: string;
      publicId: string;
    }> = [];

    try {
      for (const file of files) {
        const asset = await this.cloudinaryService.uploadProductImage(
          file.buffer,
          productId,
        );

        uploadedAssets.push(asset);
      }

      return await this.dataSource.transaction(async (manager) => {
        // Serialize image changes for this product.
        const lockedProduct = await manager.getRepository(Product).findOne({
          where: { id: productId },
          lock: { mode: 'pessimistic_write' },
        });

        if (!lockedProduct) {
          throw new NotFoundException('Product not found.');
        }

        const imageRepository = manager.getRepository(ProductImage);

        const existingImages = await imageRepository.find({
          where: { productId },
          order: { sortOrder: 'ASC' },
        });

        if (
          existingImages.length + uploadedAssets.length >
          MAX_IMAGES_PER_PRODUCT
        ) {
          throw new BadRequestException(
            `A product can have a maximum of ${MAX_IMAGES_PER_PRODUCT} images.`,
          );
        }

        const hasPrimaryImage = existingImages.some((image) => image.isPrimary);

        const newImages = uploadedAssets.map((asset, index) =>
          imageRepository.create({
            productId,
            secureUrl: asset.secureUrl,
            publicId: asset.publicId,
            altText: null,
            sortOrder: existingImages.length + index,
            isPrimary: !hasPrimaryImage && index === 0,
          }),
        );

        return imageRepository.save(newImages);
      });
    } catch (error) {
      // Database failure must not leave uploaded assets behind.
      const cleanupResults = await Promise.allSettled(
        uploadedAssets.map((asset) =>
          this.cloudinaryService.deleteImage(asset.publicId),
        ),
      );

      cleanupResults.forEach((result, index) => {
        if (result.status === 'rejected') {
          this.logger.error(
            `Failed to clean up Cloudinary asset ${uploadedAssets[index].publicId}.`,
            result.reason instanceof Error
              ? result.reason.stack
              : String(result.reason),
          );
        }
      });

      throw error;
    }
  }

  async findImages(productId: string): Promise<ProductImage[]> {
    const product = await this.productRepository.findOne({
      where: { id: productId },
    });

    if (!product) {
      throw new NotFoundException('Product not found.');
    }

    return this.imageRepository.find({
      where: { productId },
      order: { sortOrder: 'ASC', createdAt: 'ASC' },
    });
  }

  async setPrimary(productId: string, imageId: string): Promise<ProductImage> {
    return this.dataSource.transaction(async (manager) => {
      const product = await manager.getRepository(Product).findOne({
        where: { id: productId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!product) {
        throw new NotFoundException('Product not found.');
      }

      const repository = manager.getRepository(ProductImage);

      const image = await repository.findOne({
        where: { id: imageId, productId },
      });

      if (!image) {
        throw new NotFoundException('Product image not found.');
      }

      // Clear the current primary first to satisfy the unique partial index.
      await repository.update(
        { productId, isPrimary: true },
        {
          isPrimary: false,
        },
      );

      image.isPrimary = true;

      return repository.save(image);
    });
  }

  async reorderImages(
    productId: string,
    imageIds: string[],
  ): Promise<ProductImage[]> {
    if (!Array.isArray(imageIds) || imageIds.length === 0) {
      throw new BadRequestException('Image IDs are required.');
    }

    if (new Set(imageIds).size !== imageIds.length) {
      throw new BadRequestException('Duplicate image IDs are not allowed.');
    }

    return this.dataSource.transaction(async (manager) => {
      const product = await manager.getRepository(Product).findOne({
        where: { id: productId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!product) {
        throw new NotFoundException('Product not found.');
      }

      const repository = manager.getRepository(ProductImage);

      const images = await repository.find({
        where: { productId },
        order: { sortOrder: 'ASC' },
      });

      if (
        images.length !== imageIds.length ||
        imageIds.some((id) => !images.some((image) => image.id === id))
      ) {
        throw new BadRequestException(
          'Image IDs must contain every image belonging to this product exactly once.',
        );
      }

      const imageById = new Map(images.map((image) => [image.id, image]));

      for (const [index, id] of imageIds.entries()) {
        const image = imageById.get(id);

        if (!image) {
          throw new BadRequestException('Invalid image ID.');
        }

        image.sortOrder = index;
      }

      return repository.save(imageIds.map((id) => imageById.get(id)!));
    });
  }

  async deleteImage(
    productId: string,
    imageId: string,
  ): Promise<{
    message: string;
    cloudinaryCleanupPending: boolean;
  }> {
    const image = await this.dataSource.transaction(async (manager) => {
      const product = await manager.getRepository(Product).findOne({
        where: { id: productId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!product) {
        throw new NotFoundException('Product not found.');
      }

      const repository = manager.getRepository(ProductImage);

      const target = await repository.findOne({
        where: { id: imageId, productId },
      });

      if (!target) {
        throw new NotFoundException('Product image not found.');
      }

      await repository.remove(target);

      const remaining = await repository.find({
        where: { productId },
        order: { sortOrder: 'ASC' },
      });

      // Re-index remaining images and promote the first one if needed.
      for (const [index, remainingImage] of remaining.entries()) {
        remainingImage.sortOrder = index;

        if (target.isPrimary && index === 0) {
          remainingImage.isPrimary = true;
        }
      }

      if (remaining.length > 0) {
        await repository.save(remaining);
      }

      return target;
    });

    let cloudinaryCleanupPending = false;

    try {
      await this.cloudinaryService.deleteImage(image.publicId);
    } catch (error) {
      cloudinaryCleanupPending = true;

      this.logger.error(
        `Database image ${image.id} was deleted, but Cloudinary cleanup failed for ${image.publicId}.`,
        error instanceof Error ? error.stack : String(error),
      );
    }

    return {
      message: 'Product image deleted.',
      cloudinaryCleanupPending,
    };
  }
}
