import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  EntityManager,
  QueryFailedError,
  Repository,
} from 'typeorm';

import { Brand } from '../entities/brand.entity.js';
import { Category } from '../entities/category.entity.js';
import { Product, ProductStatus } from '../entities/product.entity.js';
import { ProductVariant } from '../entities/product-variant.entity.js';
import { CreateProductDto } from '../dto/create-product.dto.js';
import { UpdateProductDto } from '../dto/update-product.dto.js';
import { ProductQueryDto } from '../dto/product-query.dto.js';

@Injectable()
export class ProductsService {
  constructor(
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,

    @InjectRepository(ProductVariant)
    private readonly variantRepository: Repository<ProductVariant>,

    @InjectRepository(Category)
    private readonly categoryRepository: Repository<Category>,

    @InjectRepository(Brand)
    private readonly brandRepository: Repository<Brand>,

    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  private generateSlug(value: string): string {
    return value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  private normalizeSku(value: string): string {
    return value.trim().toUpperCase();
  }

  private toPriceInCents(value: string): bigint {
    const [whole, fraction = ''] = value.split('.');

    return BigInt(whole) * 100n + BigInt((fraction + '00').slice(0, 2));
  }

  private validateVariantPrices(
    regularPrice: string,
    discountPrice: string | null,
  ): void {
    const regular = this.toPriceInCents(regularPrice);

    if (regular <= 0n) {
      throw new BadRequestException('Regular price must be greater than zero.');
    }

    if (discountPrice !== null) {
      const discount = this.toPriceInCents(discountPrice);

      if (discount <= 0n || discount >= regular) {
        throw new BadRequestException(
          'Discount price must be greater than zero and less than regular price.',
        );
      }
    }
  }

  private isUniqueViolation(error: unknown): boolean {
    if (!(error instanceof QueryFailedError)) {
      return false;
    }

    const driverError = error.driverError as {
      code?: string;
    };

    return driverError.code === '23505';
  }

  private handleDatabaseError(error: unknown): never {
    if (this.isUniqueViolation(error)) {
      throw new ConflictException(
        'A product slug or variant SKU already exists.',
      );
    }

    throw error;
  }

  private async ensureUniqueSlug(
    slug: string,
    excludeId?: string,
    manager?: EntityManager,
  ): Promise<void> {
    const repository =
      manager?.getRepository(Product) ?? this.productRepository;

    const existing = await repository.findOne({
      where: { slug },
      select: { id: true },
    });

    if (existing && existing.id !== excludeId) {
      throw new ConflictException('A product with this slug already exists.');
    }
  }

  private async ensureCategoryIsVisible(
    categoryId: string,
    manager: EntityManager,
  ): Promise<void> {
    const rows: Array<{ id: string }> = await manager.query(
      `
        WITH RECURSIVE visible_categories AS (
          SELECT category.id
          FROM "category" AS category
          WHERE
            category."parentId" IS NULL
            AND category."isActive" = TRUE

          UNION

          SELECT child.id
          FROM "category" AS child
          INNER JOIN visible_categories AS parent
            ON child."parentId" = parent.id
          WHERE child."isActive" = TRUE
        )
        SELECT id
        FROM visible_categories
        WHERE id = $1
        LIMIT 1
      `,
      [categoryId],
    );

    if (rows.length === 0) {
      throw new BadRequestException(
        'The selected category is inactive or does not exist, or one of its parent categories is inactive.',
      );
    }
  }

  private async ensureBrandIsActive(
    brandId: string | null | undefined,
    manager: EntityManager,
  ): Promise<void> {
    if (!brandId) {
      return;
    }

    const brand = await manager.getRepository(Brand).findOne({
      where: {
        id: brandId,
        isActive: true,
      },
      select: {
        id: true,
      },
    });

    if (!brand) {
      throw new BadRequestException(
        'The selected brand is inactive or does not exist.',
      );
    }
  }

  private validateVariantAttributes(
    attributes: Record<string, string> | undefined,
  ): Record<string, string> {
    if (attributes === undefined) {
      return {};
    }

    if (
      attributes === null ||
      typeof attributes !== 'object' ||
      Array.isArray(attributes)
    ) {
      throw new BadRequestException('Variant attributes must be an object.');
    }

    const normalized: Record<string, string> = {};

    for (const [key, value] of Object.entries(attributes)) {
      const normalizedKey = key.trim();

      if (!normalizedKey || typeof value !== 'string') {
        throw new BadRequestException(
          'Variant attribute keys and values must be non-empty strings.',
        );
      }

      const normalizedValue = value.trim();

      if (!normalizedValue) {
        throw new BadRequestException(
          'Variant attribute values cannot be empty.',
        );
      }

      normalized[normalizedKey] = normalizedValue;
    }

    return normalized;
  }

  private async ensureVariantSkusAreAvailable(
    skus: string[],
    excludeProductId?: string,
    manager?: EntityManager,
  ): Promise<void> {
    const uniqueSkus = new Set(skus);

    if (uniqueSkus.size !== skus.length) {
      throw new ConflictException('Duplicate variant SKUs were provided.');
    }

    if (skus.length === 0) {
      return;
    }

    const repository =
      manager?.getRepository(ProductVariant) ?? this.variantRepository;

    const query = repository
      .createQueryBuilder('variant')
      .where('variant.sku IN (:...skus)', { skus });

    if (excludeProductId) {
      query.andWhere('variant.productId != :productId', {
        productId: excludeProductId,
      });
    }

    const existing = await query.getMany();

    if (existing.length > 0) {
      throw new ConflictException(
        'One or more variant SKUs are already in use.',
      );
    }
  }

  private async saveVariants(
    manager: EntityManager,
    productId: string,
    variants: CreateProductDto['variants'],
  ): Promise<ProductVariant[]> {
    const repository = manager.getRepository(ProductVariant);

    const normalizedVariants = variants.map((variant) => {
      const name = variant.name.trim();
      const sku = this.normalizeSku(variant.sku);

      if (!name || !sku) {
        throw new BadRequestException('Variant name and SKU cannot be empty.');
      }

      const discountPrice = variant.discountPrice ?? null;

      this.validateVariantPrices(variant.regularPrice, discountPrice);

      return {
        productId,
        name,
        sku,
        attributes: this.validateVariantAttributes(variant.attributes),
        regularPrice: variant.regularPrice,
        discountPrice,
        isActive: variant.isActive ?? true,
      };
    });

    await this.ensureVariantSkusAreAvailable(
      normalizedVariants.map((variant) => variant.sku),
      productId,
      manager,
    );

    const entities = repository.create(normalizedVariants);

    return repository.save(entities);
  }

  private buildProductQuery(query: ProductQueryDto, publicOnly: boolean) {
    const queryBuilder = this.productRepository
      .createQueryBuilder('product')
      .leftJoinAndSelect('product.category', 'category')
      .leftJoinAndSelect('product.brand', 'brand');

    if (publicOnly) {
      queryBuilder
        .leftJoinAndSelect(
          'product.variants',
          'variant',
          'variant."isActive" = TRUE',
        )
        .andWhere('product.status = :status', {
          status: ProductStatus.PUBLISHED,
        })
        .andWhere('(brand.id IS NULL OR brand."isActive" = TRUE)')
        .andWhere(
          `
          product."categoryId" IN (
            WITH RECURSIVE visible_categories AS (
              SELECT category.id
              FROM "category" AS category
              WHERE
                category."parentId" IS NULL
                AND category."isActive" = TRUE

              UNION

              SELECT child.id
              FROM "category" AS child
              INNER JOIN visible_categories AS parent
                ON child."parentId" = parent.id
              WHERE child."isActive" = TRUE
            )
            SELECT id FROM visible_categories
          )
        `,
        )
        .andWhere('variant.id IS NOT NULL');
    } else {
      queryBuilder.leftJoinAndSelect('product.variants', 'variant');
    }

    if (query.search?.trim()) {
      const search = `%${query.search.trim()}%`;

      queryBuilder.andWhere(
        `(
          product.name ILIKE :search
          OR product.slug ILIKE :search
          OR product.description ILIKE :search
        )`,
        { search },
      );
    }

    if (query.categoryId) {
      queryBuilder.andWhere('product.categoryId = :categoryId', {
        categoryId: query.categoryId,
      });
    }

    if (query.brandId) {
      queryBuilder.andWhere('product.brandId = :brandId', {
        brandId: query.brandId,
      });
    }

    if (query.isFeatured !== undefined) {
      queryBuilder.andWhere('product.isFeatured = :isFeatured', {
        isFeatured: query.isFeatured === 'true',
      });
    }

    const sortColumn =
      query.sortBy === 'name' ? 'product.name' : 'product.createdAt';

    queryBuilder
      .orderBy(sortColumn, query.sortOrder ?? 'DESC')
      .addOrderBy('product.id', 'ASC');

    return queryBuilder;
  }

  async create(dto: CreateProductDto): Promise<Product> {
    try {
      return await this.dataSource.transaction(async (manager) => {
        const name = dto.name.trim();

        if (!name) {
          throw new BadRequestException('Product name cannot be empty.');
        }

        const slug = dto.slug?.trim() || this.generateSlug(name);

        if (!slug) {
          throw new BadRequestException(
            'A valid slug could not be generated from the product name.',
          );
        }

        await this.ensureUniqueSlug(slug, undefined, manager);

        await this.ensureCategoryIsVisible(dto.categoryId, manager);

        await this.ensureBrandIsActive(dto.brandId, manager);

        const productRepository = manager.getRepository(Product);

        const product = productRepository.create({
          name,
          slug,
          description: dto.description?.trim() || null,
          categoryId: dto.categoryId,
          brandId: dto.brandId ?? null,
          status: dto.status ?? ProductStatus.DRAFT,
          isFeatured: dto.isFeatured ?? false,
        });

        const savedProduct = await productRepository.save(product);

        await this.saveVariants(manager, savedProduct.id, dto.variants);

        const result = await productRepository.findOne({
          where: { id: savedProduct.id },
          relations: {
            category: true,
            brand: true,
            variants: true,
          },
        });

        if (!result) {
          throw new NotFoundException(
            'Created product could not be retrieved.',
          );
        }

        return result;
      });
    } catch (error) {
      this.handleDatabaseError(error);
    }
  }

  async findAll(query: ProductQueryDto): Promise<{
    data: Product[];
    meta: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    };
  }> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const [data, total] = await this.buildProductQuery(query, true)
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return {
      data,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findAllForAdmin(query: ProductQueryDto): Promise<{
    data: Product[];
    meta: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    };
  }> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const [data, total] = await this.buildProductQuery(query, false)
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return {
      data,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(slug: string): Promise<Product> {
    const product = await this.productRepository
      .createQueryBuilder('product')
      .leftJoinAndSelect('product.category', 'category')
      .leftJoinAndSelect('product.brand', 'brand')
      .leftJoinAndSelect(
        'product.variants',
        'variant',
        'variant."isActive" = TRUE',
      )
      .where('product.slug = :slug', { slug })
      .andWhere('product.status = :status', {
        status: ProductStatus.PUBLISHED,
      })
      .andWhere('(brand.id IS NULL OR brand."isActive" = TRUE)')
      .andWhere('variant.id IS NOT NULL')
      .andWhere(
        `
        product."categoryId" IN (
          WITH RECURSIVE visible_categories AS (
            SELECT category.id
            FROM "category" AS category
            WHERE
              category."parentId" IS NULL
              AND category."isActive" = TRUE

            UNION

            SELECT child.id
            FROM "category" AS child
            INNER JOIN visible_categories AS parent
              ON child."parentId" = parent.id
            WHERE child."isActive" = TRUE
          )
          SELECT id FROM visible_categories
        )
      `,
      )
      .getOne();

    if (!product) {
      throw new NotFoundException('Product not found.');
    }

    return product;
  }

  async findOneForAdmin(id: string): Promise<Product> {
    const product = await this.productRepository.findOne({
      where: { id },
      relations: {
        category: true,
        brand: true,
        variants: true,
      },
    });

    if (!product) {
      throw new NotFoundException('Product not found.');
    }

    return product;
  }

  async update(id: string, dto: UpdateProductDto): Promise<Product> {
    try {
      return await this.dataSource.transaction(async (manager) => {
        const productRepository = manager.getRepository(Product);

        const product = await productRepository.findOne({
          where: { id },
          lock: { mode: 'pessimistic_write' },
        });

        if (!product) {
          throw new NotFoundException('Product not found.');
        }

        if (product.status === ProductStatus.ARCHIVED) {
          throw new BadRequestException('Archived products cannot be updated.');
        }

        if (dto.name !== undefined) {
          const name = dto.name.trim();

          if (!name) {
            throw new BadRequestException('Product name cannot be empty.');
          }

          product.name = name;
        }

        if (dto.slug !== undefined) {
          const slug = dto.slug.trim();

          if (!slug) {
            throw new BadRequestException('Product slug cannot be empty.');
          }

          await this.ensureUniqueSlug(slug, id, manager);

          product.slug = slug;
        }

        if (dto.description !== undefined) {
          product.description = dto.description?.trim() || null;
        }

        if (dto.categoryId !== undefined) {
          await this.ensureCategoryIsVisible(dto.categoryId, manager);

          product.categoryId = dto.categoryId;
        }

        if (dto.brandId !== undefined) {
          await this.ensureBrandIsActive(dto.brandId, manager);

          product.brandId = dto.brandId;
        }

        if (dto.status !== undefined) {
          product.status = dto.status;
        }

        if (dto.isFeatured !== undefined) {
          product.isFeatured = dto.isFeatured;
        }

        await productRepository.save(product);

        if (dto.variants !== undefined) {
          const variantRepository = manager.getRepository(ProductVariant);

          await variantRepository.delete({
            productId: id,
          });

          await this.saveVariants(manager, id, dto.variants);
        }

        const result = await productRepository.findOne({
          where: { id },
          relations: {
            category: true,
            brand: true,
            variants: true,
          },
        });

        if (!result) {
          throw new NotFoundException(
            'Updated product could not be retrieved.',
          );
        }

        return result;
      });
    } catch (error) {
      this.handleDatabaseError(error);
    }
  }

  async remove(id: string): Promise<{ message: string }> {
    try {
      await this.dataSource.transaction(async (manager) => {
        const productRepository = manager.getRepository(Product);

        const product = await productRepository.findOne({
          where: { id },
          lock: { mode: 'pessimistic_write' },
        });

        if (!product) {
          throw new NotFoundException('Product not found.');
        }

        if (product.status === ProductStatus.ARCHIVED) {
          throw new BadRequestException('Product is already archived.');
        }

        product.status = ProductStatus.ARCHIVED;

        await productRepository.save(product);
      });
    } catch (error) {
      this.handleDatabaseError(error);
    }

    return {
      message: 'Product archived successfully.',
    };
  }
}
