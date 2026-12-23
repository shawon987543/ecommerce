import { createHash } from 'node:crypto';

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
  In,
  QueryFailedError,
  Repository,
} from 'typeorm';

import { CreateProductDto } from '../dto/create-product.dto.js';
import { ProductQueryDto } from '../dto/product-query.dto.js';
import { UpdateProductDto } from '../dto/update-product.dto.js';
import { AdminProductQueryDto } from '../dto/admin-product-query.dto.js';

import { Brand } from '../entities/brand.entity.js';
import { Category } from '../entities/category.entity.js';
import { Product, ProductStatus } from '../entities/product.entity.js';
import { ProductOption } from '../entities/product-option.entity.js';
import { ProductOptionValue } from '../entities/product-option-value.entity.js';
import { ProductSpecification } from '../entities/product-specification.entity.js';
import { ProductVariant } from '../entities/product-variant.entity.js';
import { InventoryTransaction } from '../entities/inventory-transaction.entity.js';
import { InventoryAlert } from '../entities/inventory-alert.entity.js';
import { ProductVariantOption } from '../entities/product-variant-option.entity.js';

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

  private normalizeProductSku(value: string): string {
    const sku = this.normalizeSku(value);

    if (!sku || !/^[A-Z0-9-]+$/.test(sku)) {
      throw new BadRequestException('Product SKU is invalid.');
    }

    return sku;
  }

  private normalizeOptions(options: CreateProductDto['options']): Array<{
    name: string;
    slug: string;
    values: string[];
  }> {
    if (!options) {
      return [];
    }

    const seenSlugs = new Set<string>();

    return options.map((option) => {
      const name = option.name.trim();
      const slug = option.slug.trim().toLowerCase();

      if (!name) {
        throw new BadRequestException('Product option name cannot be empty.');
      }

      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
        throw new BadRequestException(`Invalid product option slug: ${slug}`);
      }

      if (seenSlugs.has(slug)) {
        throw new ConflictException(`Duplicate product option slug: ${slug}`);
      }

      seenSlugs.add(slug);

      const seenValues = new Set<string>();

      const values = option.values.map((value) => {
        const normalizedValue = value.trim();

        if (!normalizedValue) {
          throw new BadRequestException(
            `Option "${name}" contains an empty value.`,
          );
        }

        const comparisonValue = normalizedValue.toLowerCase();

        if (seenValues.has(comparisonValue)) {
          throw new ConflictException(
            `Option "${name}" contains duplicate values.`,
          );
        }

        seenValues.add(comparisonValue);

        return normalizedValue;
      });

      return { name, slug, values };
    });
  }

  private normalizeSpecifications(
    specifications: CreateProductDto['specifications'],
  ): Array<{ name: string; value: string }> {
    if (!specifications) {
      return [];
    }

    const seenNames = new Set<string>();

    return specifications.map((specification) => {
      const name = specification.name.trim();
      const value = specification.value.trim();

      if (!name || !value) {
        throw new BadRequestException(
          'Specification name and value cannot be empty.',
        );
      }

      const comparisonName = name.toLowerCase();

      if (seenNames.has(comparisonName)) {
        throw new ConflictException(`Duplicate specification name: ${name}`);
      }

      seenNames.add(comparisonName);

      return { name, value };
    });
  }

  private generateCombinationHash(
    selections: Array<{
      optionSlug: string;
      value: string;
    }>,
  ): string {
    const canonicalCombination = selections
      .map(
        (selection) =>
          `${selection.optionSlug.toLowerCase()}=${selection.value.trim().toLowerCase()}`,
      )
      .sort()
      .join('|');

    return createHash('sha256').update(canonicalCombination).digest('hex');
  }

  private validateDefaultVariantCount(
    variants: CreateProductDto['variants'],
  ): void {
    const defaultCount = variants.filter((variant) => variant.isDefault).length;

    if (defaultCount !== 1) {
      throw new BadRequestException(
        'Exactly one product variant must be marked as default.',
      );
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

  private async ensureUniqueProductSku(
    sku: string,
    excludeId?: string,
    manager?: EntityManager,
  ): Promise<void> {
    const repository =
      manager?.getRepository(Product) ?? this.productRepository;

    const query = repository
      .createQueryBuilder('product')
      .withDeleted()
      .where('product.sku = :sku', { sku });

    if (excludeId) {
      query.andWhere('product.id != :excludeId', { excludeId });
    }

    const existing = await query.getOne();

    if (existing) {
      throw new ConflictException('A product with this SKU already exists.');
    }
  }

  private async ensureUniqueSlug(
    slug: string,
    excludeId?: string,
    manager?: EntityManager,
  ): Promise<void> {
    const repository =
      manager?.getRepository(Product) ?? this.productRepository;

    const query = repository
      .createQueryBuilder('product')
      .withDeleted()
      .where('product.slug = :slug', { slug });

    if (excludeId) {
      query.andWhere('product.id != :excludeId', { excludeId });
    }

    const existing = await query.getOne();

    if (existing) {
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

  private async syncProductOptions(
    manager: EntityManager,
    productId: string,
    options: CreateProductDto['options'],
    variantsWillBeUpdated: boolean,
  ): Promise<Map<string, { optionId: string; values: Map<string, string> }>> {
    const normalizedOptions = this.normalizeOptions(options);

    const optionRepository = manager.getRepository(ProductOption);
    const valueRepository = manager.getRepository(ProductOptionValue);
    const mappingRepository = manager.getRepository(ProductVariantOption);

    const existingOptions = await optionRepository.find({
      where: { productId },
      relations: { values: true },
    });

    const requestedSlugs = new Set(
      normalizedOptions.map((option) => option.slug),
    );

    const result = new Map<
      string,
      { optionId: string; values: Map<string, string> }
    >();

    for (const option of normalizedOptions) {
      const existingOption = existingOptions.find(
        (item) => item.slug === option.slug,
      );

      const savedOption = existingOption
        ? await optionRepository.save({
            ...existingOption,
            name: option.name,
          })
        : await optionRepository.save(
            optionRepository.create({
              productId,
              name: option.name,
              slug: option.slug,
            }),
          );

      const existingValues = existingOption?.values ?? [];
      const requestedValues = new Set(
        option.values.map((value) => value.toLowerCase()),
      );

      const savedValues: ProductOptionValue[] = [];

      for (const value of option.values) {
        const existingValue = existingValues.find(
          (item) => item.value.toLowerCase() === value.toLowerCase(),
        );

        const savedValue = existingValue
          ? await valueRepository.save({
              ...existingValue,
              value,
            })
          : await valueRepository.save(
              valueRepository.create({
                optionId: savedOption.id,
                value,
              }),
            );

        savedValues.push(savedValue);
      }

      const removedValues = existingValues.filter(
        (item) => !requestedValues.has(item.value.toLowerCase()),
      );

      if (removedValues.length > 0 && !variantsWillBeUpdated) {
        const usedValueIds = removedValues.map((item) => item.id);

        const usageCount = await mappingRepository
          .createQueryBuilder('mapping')
          .where('mapping.optionValueId IN (:...ids)', {
            ids: usedValueIds,
          })
          .getCount();

        if (usageCount > 0) {
          throw new BadRequestException(
            `Option "${option.name}" contains values used by existing variants. Update variants in the same request.`,
          );
        }
      }

      if (removedValues.length > 0) {
        await valueRepository.delete({
          id: In(removedValues.map((item) => item.id)),
        });
      }

      result.set(option.slug, {
        optionId: savedOption.id,
        values: new Map(
          savedValues.map((item) => [item.value.toLowerCase(), item.id]),
        ),
      });
    }

    const removedOptions = existingOptions.filter(
      (item) => !requestedSlugs.has(item.slug),
    );

    if (removedOptions.length > 0 && !variantsWillBeUpdated) {
      const removedOptionIds = removedOptions.map((item) => item.id);

      const usageCount = await mappingRepository
        .createQueryBuilder('mapping')
        .where('mapping.optionId IN (:...ids)', {
          ids: removedOptionIds,
        })
        .getCount();

      if (usageCount > 0) {
        throw new BadRequestException(
          'Some product options are used by existing variants. Update variants in the same request.',
        );
      }
    }

    if (removedOptions.length > 0) {
      await optionRepository.remove(removedOptions);
    }

    return result;
  }

  private async loadProductOptions(
    manager: EntityManager,
    productId: string,
  ): Promise<Map<string, { optionId: string; values: Map<string, string> }>> {
    const options = await manager.getRepository(ProductOption).find({
      where: { productId },
      relations: { values: true },
    });

    return new Map(
      options.map((option) => [
        option.slug,
        {
          optionId: option.id,
          values: new Map(
            option.values.map((value) => [value.value.toLowerCase(), value.id]),
          ),
        },
      ]),
    );
  }

  private async saveProductOptions(
    manager: EntityManager,
    productId: string,
    options: CreateProductDto['options'],
  ): Promise<Map<string, { optionId: string; values: Map<string, string> }>> {
    const normalizedOptions = this.normalizeOptions(options);
    const optionRepository = manager.getRepository(ProductOption);
    const valueRepository = manager.getRepository(ProductOptionValue);

    const savedOptions = new Map<
      string,
      { optionId: string; values: Map<string, string> }
    >();

    for (const option of normalizedOptions) {
      const savedOption = await optionRepository.save(
        optionRepository.create({
          productId,
          name: option.name,
          slug: option.slug,
        }),
      );

      const savedValues = await valueRepository.save(
        option.values.map((value) =>
          valueRepository.create({
            optionId: savedOption.id,
            value,
          }),
        ),
      );

      savedOptions.set(option.slug, {
        optionId: savedOption.id,
        values: new Map(
          savedValues.map((value) => [value.value.toLowerCase(), value.id]),
        ),
      });
    }

    return savedOptions;
  }

  private async saveProductSpecifications(
    manager: EntityManager,
    productId: string,
    specifications: CreateProductDto['specifications'],
  ): Promise<void> {
    const normalizedSpecifications =
      this.normalizeSpecifications(specifications);

    if (normalizedSpecifications.length === 0) {
      return;
    }

    const repository = manager.getRepository(ProductSpecification);

    await repository.save(
      normalizedSpecifications.map((specification) =>
        repository.create({
          productId,
          name: specification.name,
          value: specification.value,
        }),
      ),
    );
  }

  private async ensureVariantSkusAreAvailable(
    variants: Array<{ sku: string; id?: string }>,
    manager: EntityManager,
  ): Promise<void> {
    const skus = variants.map((variant) => variant.sku);

    if (new Set(skus).size !== skus.length) {
      throw new ConflictException('Duplicate variant SKUs were provided.');
    }

    if (skus.length === 0) {
      return;
    }

    const repository = manager.getRepository(ProductVariant);

    const existingVariants = await repository
      .createQueryBuilder('variant')
      .where('variant.sku IN (:...skus)', { skus })
      .getMany();

    const existingBySku = new Map(
      existingVariants.map((variant) => [variant.sku, variant]),
    );

    for (const requested of variants) {
      const existing = existingBySku.get(requested.sku);

      if (existing && existing.id !== requested.id) {
        throw new ConflictException(
          `Variant SKU "${requested.sku}" is already in use.`,
        );
      }
    }
  }

  private async syncInventoryAlert(
    manager: EntityManager,
    variant: ProductVariant,
  ): Promise<void> {
    const alertRepository = manager.getRepository(InventoryAlert);
    const availableStock =
      variant.stockQuantity - variant.reservedStockQuantity;
    const shouldAlert =
      variant.isActive &&
      (availableStock === 0 ||
        (variant.lowStockThreshold > 0 &&
          availableStock <= variant.lowStockThreshold));

    const activeAlert = await alertRepository.findOne({
      where: { variantId: variant.id, status: 'ACTIVE' },
    });

    if (!shouldAlert) {
      if (activeAlert) {
        activeAlert.status = 'RESOLVED';
        activeAlert.resolvedAt = new Date();
        await alertRepository.save(activeAlert);
      }
      return;
    }

    const severity = availableStock === 0 ? 'OUT_OF_STOCK' : 'LOW_STOCK';
    if (activeAlert) {
      const severityChanged = activeAlert.severity !== severity;
      activeAlert.severity = severity;
      activeAlert.availableStock = availableStock;
      activeAlert.threshold = variant.lowStockThreshold;
      if (severityChanged) activeAlert.readAt = null;
      activeAlert.resolvedAt = null;
      await alertRepository.save(activeAlert);
      return;
    }

    await alertRepository.save(
      alertRepository.create({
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

  private async syncVariants(
    manager: EntityManager,
    productId: string,
    variants: NonNullable<UpdateProductDto['variants']>,
    options: Map<string, { optionId: string; values: Map<string, string> }>,
  ): Promise<ProductVariant[]> {
    this.validateDefaultVariantCount(variants);

    if (options.size === 0 && variants.length > 1) {
      throw new BadRequestException(
        'A product without options can have only one variant.',
      );
    }

    const repository = manager.getRepository(ProductVariant);
    const mappingRepository = manager.getRepository(ProductVariantOption);

    const existingVariants = await repository.find({
      where: { productId },
    });

    const existingById = new Map(
      existingVariants.map((variant) => [variant.id, variant]),
    );

    const requestedIds = new Set<string>();

    for (const variant of variants) {
      if (!variant.id) {
        continue;
      }

      if (requestedIds.has(variant.id)) {
        throw new BadRequestException(
          'The same variant ID cannot be provided more than once.',
        );
      }

      requestedIds.add(variant.id);

      if (!existingById.has(variant.id)) {
        throw new BadRequestException(
          'A variant ID does not belong to this product.',
        );
      }
    }

    const normalizedVariants = variants.map((variant) => {
      const name = variant.name.trim();
      const sku = this.normalizeSku(variant.sku);

      if (!name || !sku) {
        throw new BadRequestException('Variant name and SKU cannot be empty.');
      }

      if (!/^[A-Z0-9-]+$/.test(sku)) {
        throw new BadRequestException('Variant SKU is invalid.');
      }

      const discountPrice = variant.discountPrice ?? null;

      this.validateVariantPrices(variant.regularPrice, discountPrice);

      const selections = variant.optionSelections ?? [];
      const selectedSlugs = new Set<string>();

      const normalizedSelections = selections.map((selection) => {
        const optionSlug = selection.optionSlug.trim().toLowerCase();
        const selectedValue = selection.value.trim();

        if (!optionSlug || !selectedValue) {
          throw new BadRequestException(
            'Variant option selections cannot be empty.',
          );
        }

        if (selectedSlugs.has(optionSlug)) {
          throw new BadRequestException(
            `Duplicate option selection: ${optionSlug}`,
          );
        }

        selectedSlugs.add(optionSlug);

        const option = options.get(optionSlug);

        if (!option) {
          throw new BadRequestException(
            `Unknown product option: ${optionSlug}`,
          );
        }

        const optionValueId = option.values.get(selectedValue.toLowerCase());

        if (!optionValueId) {
          throw new BadRequestException(
            `Invalid value "${selectedValue}" for option "${optionSlug}".`,
          );
        }

        return {
          optionSlug,
          optionId: option.optionId,
          optionValueId,
          value: selectedValue,
        };
      });

      if (selectedSlugs.size !== options.size) {
        throw new BadRequestException(
          'Every product option must be selected exactly once.',
        );
      }

      const combinationHash =
        this.generateCombinationHash(normalizedSelections);

      return {
        id: variant.id,
        productId,
        name,
        sku,
        regularPrice: variant.regularPrice,
        discountPrice,
        isDefault: variant.isDefault,
        isActive: variant.isActive ?? true,
        stockQuantity: variant.stockQuantity,
        reservedStockQuantity: 0,
        lowStockThreshold: variant.lowStockThreshold,
        combinationHash,
        selections: normalizedSelections,
      };
    });

    const hashes = normalizedVariants.map((variant) => variant.combinationHash);

    if (new Set(hashes).size !== hashes.length) {
      throw new ConflictException(
        'Duplicate variant option combinations were provided.',
      );
    }

    const assignedIds = new Set<string>();

    for (const variant of normalizedVariants) {
      if (!variant.id) {
        const matchingVariant = existingVariants.find(
          (existing) =>
            existing.combinationHash === variant.combinationHash &&
            !assignedIds.has(existing.id),
        );

        if (matchingVariant) {
          variant.id = matchingVariant.id;
        }
      }

      if (variant.id) {
        if (assignedIds.has(variant.id)) {
          throw new BadRequestException(
            'A variant cannot be synchronized more than once.',
          );
        }

        assignedIds.add(variant.id);
      }
    }

    // Preserve existing inventory when stock fields are omitted.
    for (const variant of normalizedVariants) {
      const existingVariant = variant.id
        ? existingById.get(variant.id)
        : undefined;

      variant.stockQuantity =
        variant.stockQuantity ?? existingVariant?.stockQuantity ?? 0;
      variant.reservedStockQuantity =
        existingVariant?.reservedStockQuantity ?? 0;

      if (variant.stockQuantity < variant.reservedStockQuantity) {
        throw new BadRequestException(
          'Physical stock cannot be lower than reserved stock.',
        );
      }

      variant.lowStockThreshold =
        variant.lowStockThreshold ?? existingVariant?.lowStockThreshold ?? 5;
    }

    await this.ensureVariantSkusAreAvailable(
      normalizedVariants.map((variant) => ({
        id: variant.id,
        sku: variant.sku,
      })),
      manager,
    );

    // Clear the existing default before assigning the new default.
    await repository.update({ productId }, { isDefault: false });

    const savedVariants = await repository.save(
      normalizedVariants.map(({ selections: _selections, ...variant }) =>
        repository.create(variant),
      ),
    );

    const submittedIds = new Set(savedVariants.map((variant) => variant.id));

    const omittedVariants = existingVariants.filter(
      (variant) => !submittedIds.has(variant.id),
    );

    if (omittedVariants.length > 0) {
      const deactivatedVariants = await repository.save(
        omittedVariants.map((variant) => ({
          ...variant,
          isActive: false,
          isDefault: false,
        })),
      );
      for (const variant of deactivatedVariants) {
        await this.syncInventoryAlert(manager, variant);
      }
    }

    if (savedVariants.length > 0) {
      await mappingRepository.delete({
        variantId: In(savedVariants.map((variant) => variant.id)),
      });
    }

    const mappings = normalizedVariants.flatMap((variant, index) =>
      variant.selections.map((selection) =>
        mappingRepository.create({
          variantId: savedVariants[index].id,
          productId,
          optionId: selection.optionId,
          optionValueId: selection.optionValueId,
        }),
      ),
    );

    if (mappings.length > 0) {
      await mappingRepository.save(mappings);
    }

    for (const variant of savedVariants) {
      await this.syncInventoryAlert(manager, variant);
    }

    return savedVariants;
  }

  private buildProductQuery(
    query: ProductQueryDto | AdminProductQueryDto,
    publicOnly: boolean,
  ) {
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
        .leftJoinAndSelect(
          'product.images',
          'image',
          'image."isPrimary" = TRUE',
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
      queryBuilder
        .leftJoinAndSelect('product.variants', 'variant')
        .leftJoinAndSelect(
          'product.images',
          'image',
          'image."isPrimary" = TRUE',
        );
    }

    if (
      query.minPrice !== undefined &&
      query.maxPrice !== undefined &&
      query.minPrice > query.maxPrice
    ) {
      throw new BadRequestException(
        'Minimum price cannot be greater than maximum price.',
      );
    }

    if (query.minPrice !== undefined || query.maxPrice !== undefined) {
      const priceConditions = [
        'price_variant."productId" = product.id',
        'price_variant."isActive" = TRUE',
      ];
      const priceParameters: Record<string, number> = {};

      if (query.minPrice !== undefined) {
        priceConditions.push(
          'COALESCE(price_variant."discountPrice", price_variant."regularPrice") >= :minPrice',
        );
        priceParameters.minPrice = query.minPrice;
      }

      if (query.maxPrice !== undefined) {
        priceConditions.push(
          'COALESCE(price_variant."discountPrice", price_variant."regularPrice") <= :maxPrice',
        );
        priceParameters.maxPrice = query.maxPrice;
      }

      queryBuilder.andWhere(
        `EXISTS (
          SELECT 1
          FROM "productVariant" AS price_variant
          WHERE ${priceConditions.join(' AND ')}
        )`,
        priceParameters,
      );
    }

    if (query.search?.trim()) {
      const search = `%${query.search.trim()}%`;

      queryBuilder.andWhere(
        `(
          product.name ILIKE :search
          OR product.sku ILIKE :search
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

    if (!publicOnly && 'status' in query && query.status) {
      queryBuilder.andWhere('product.status = :status', {
        status: query.status,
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

        const sku = this.normalizeProductSku(dto.sku);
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
          sku,
          name,
          slug,
          description: dto.description?.trim() || null,
          categoryId: dto.categoryId,
          brandId: dto.brandId ?? null,
          status: dto.status ?? ProductStatus.DRAFT,
          isFeatured: dto.isFeatured ?? false,
        });

        const savedProduct = await productRepository.save(product);

        const savedOptions = await this.saveProductOptions(
          manager,
          savedProduct.id,
          dto.options,
        );

        await this.saveProductSpecifications(
          manager,
          savedProduct.id,
          dto.specifications,
        );

        await this.syncVariants(
          manager,
          savedProduct.id,
          dto.variants,
          savedOptions,
        );

        const result = await productRepository.findOne({
          where: { id: savedProduct.id },
          relations: {
            category: true,
            brand: true,
            options: {
              values: true,
            },
            specifications: true,
            variants: {
              optionSelections: {
                option: true,
                optionValue: true,
              },
            },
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

  async findAllForAdmin(query: AdminProductQueryDto): Promise<{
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

  async findRelated(slug: string, limit?: string): Promise<Product[]> {
    const currentProduct = await this.findOne(slug);

    const parsedLimit = limit === undefined ? 8 : Number(limit);

    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 12) {
      throw new BadRequestException(
        'Limit must be an integer between 1 and 12.',
      );
    }

    return this.productRepository
      .createQueryBuilder('product')
      .leftJoinAndSelect('product.category', 'category')
      .leftJoinAndSelect('product.brand', 'brand')
      .leftJoinAndSelect(
        'product.variants',
        'variant',
        'variant."isActive" = TRUE',
      )
      .leftJoinAndSelect('product.images', 'image', 'image."isPrimary" = TRUE')
      .where('product.categoryId = :categoryId', {
        categoryId: currentProduct.categoryId,
      })
      .andWhere('product.id != :productId', {
        productId: currentProduct.id,
      })
      .andWhere('product.status = :status', {
        status: ProductStatus.PUBLISHED,
      })
      .andWhere('(brand.id IS NULL OR brand."isActive" = TRUE)')
      .andWhere('variant.id IS NOT NULL')
      .orderBy('product.createdAt', 'DESC')
      .addOrderBy('product.id', 'ASC')
      .take(parsedLimit)
      .getMany();
  }

  async adjustStock(
    variantId: string,
    change: number,
    reason: string,
    adminId: string,
  ): Promise<ProductVariant> {
    if (!Number.isInteger(change) || change === 0) {
      throw new BadRequestException('Stock change must be a non-zero integer.');
    }

    const normalizedReason = reason.trim();
    if (normalizedReason.length < 3 || normalizedReason.length > 250) {
      throw new BadRequestException(
        'Stock adjustment reason must be between 3 and 250 characters.',
      );
    }

    return this.dataSource.transaction(async (manager) => {
      const variantRepository = manager.getRepository(ProductVariant);
      const transactionRepository = manager.getRepository(InventoryTransaction);
      const variant = await variantRepository.findOne({
        where: { id: variantId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!variant) {
        throw new NotFoundException('Product variant not found.');
      }

      const quantityBefore = variant.stockQuantity;
      const quantityAfter = quantityBefore + change;
      if (quantityAfter < 0) {
        throw new BadRequestException('Stock cannot be negative.');
      }

      if (quantityAfter < variant.reservedStockQuantity) {
        throw new BadRequestException(
          'Physical stock cannot be lower than reserved stock.',
        );
      }

      variant.stockQuantity = quantityAfter;
      await variantRepository.save(variant);
      await this.syncInventoryAlert(manager, variant);
      await transactionRepository.save(
        transactionRepository.create({
          variantId,
          quantityBefore,
          quantityAfter,
          change,
          reason: normalizedReason,
          adjustedBy: adminId,
        }),
      );

      return variant;
    });
  }

  async replenishStock(
    variantId: string,
    quantity: number,
    reason: string,
    adminId: string,
  ): Promise<ProductVariant> {
    if (!Number.isInteger(quantity) || quantity < 1) {
      throw new BadRequestException(
        'Replenishment quantity must be a positive integer.',
      );
    }

    const normalizedReason = reason.trim();
    if (normalizedReason.length < 3 || normalizedReason.length > 250) {
      throw new BadRequestException(
        'Replenishment reason must be between 3 and 250 characters.',
      );
    }

    return this.dataSource.transaction(async (manager) => {
      const variantRepository = manager.getRepository(ProductVariant);
      const transactionRepository = manager.getRepository(InventoryTransaction);

      const variant = await variantRepository.findOne({
        where: { id: variantId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!variant) {
        throw new NotFoundException('Product variant not found.');
      }

      const quantityBefore = variant.stockQuantity;
      const quantityAfter = quantityBefore + quantity;

      if (quantityAfter > 2147483647) {
        throw new BadRequestException(
          'Replenishment would exceed the maximum supported stock quantity.',
        );
      }

      variant.stockQuantity = quantityAfter;
      await variantRepository.save(variant);
      await this.syncInventoryAlert(manager, variant);

      await transactionRepository.save(
        transactionRepository.create({
          variantId,
          quantityBefore,
          quantityAfter,
          change: quantity,
          reason: normalizedReason,
          adjustedBy: adminId,
          type: 'REPLENISHMENT',
        }),
      );

      return variant;
    });
  }

  async updateLowStockThreshold(
    variantId: string,
    threshold: number,
  ): Promise<ProductVariant> {
    if (
      !Number.isInteger(threshold) ||
      threshold < 0 ||
      threshold > 2147483647
    ) {
      throw new BadRequestException(
        'Low-stock threshold must be an integer between 0 and 2147483647.',
      );
    }

    return this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(ProductVariant);
      const variant = await repository.findOne({
        where: { id: variantId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!variant) {
        throw new NotFoundException('Product variant not found.');
      }

      variant.lowStockThreshold = threshold;
      await repository.save(variant);
      await this.syncInventoryAlert(manager, variant);
      return variant;
    });
  }

  async reserveStock(
    variantId: string,
    quantity: number,
  ): Promise<ProductVariant> {
    if (!Number.isInteger(quantity) || quantity < 1) {
      throw new BadRequestException(
        'Reservation quantity must be a positive integer.',
      );
    }

    return this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(ProductVariant);
      const variant = await repository.findOne({
        where: { id: variantId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!variant) throw new NotFoundException('Product variant not found.');

      const availableStock =
        variant.stockQuantity - variant.reservedStockQuantity;
      if (quantity > availableStock) {
        throw new BadRequestException(
          'Reservation quantity exceeds available stock.',
        );
      }

      variant.reservedStockQuantity += quantity;
      await repository.save(variant);
      await this.syncInventoryAlert(manager, variant);
      return variant;
    });
  }

  async releaseReservedStock(
    variantId: string,
    quantity: number,
  ): Promise<ProductVariant> {
    if (!Number.isInteger(quantity) || quantity < 1) {
      throw new BadRequestException(
        'Release quantity must be a positive integer.',
      );
    }

    return this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(ProductVariant);
      const variant = await repository.findOne({
        where: { id: variantId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!variant) throw new NotFoundException('Product variant not found.');

      if (quantity > variant.reservedStockQuantity) {
        throw new BadRequestException(
          'Release quantity exceeds reserved stock.',
        );
      }

      variant.reservedStockQuantity -= quantity;
      await repository.save(variant);
      await this.syncInventoryAlert(manager, variant);
      return variant;
    });
  }

  async findInventoryTransactions(
    variantId?: string,
    limit?: string,
  ): Promise<InventoryTransaction[]> {
    const parsedLimit = limit === undefined ? 50 : Number(limit);

    if (
      !Number.isInteger(parsedLimit) ||
      parsedLimit < 1 ||
      parsedLimit > 100
    ) {
      throw new BadRequestException(
        'Limit must be an integer between 1 and 100.',
      );
    }

    const query = this.dataSource
      .getRepository(InventoryTransaction)
      .createQueryBuilder('transaction')
      .leftJoinAndSelect('transaction.variant', 'variant')
      .leftJoinAndSelect('variant.product', 'product')
      .orderBy('transaction.createdAt', 'DESC')
      .take(parsedLimit);

    if (variantId) {
      query.andWhere('transaction.variantId = :variantId', {
        variantId,
      });
    }

    return query.getMany();
  }
  async findInventoryAlerts(limit?: string): Promise<InventoryAlert[]> {
    const parsedLimit = limit === undefined ? 50 : Number(limit);
    if (
      !Number.isInteger(parsedLimit) ||
      parsedLimit < 1 ||
      parsedLimit > 100
    ) {
      throw new BadRequestException(
        'Limit must be an integer between 1 and 100.',
      );
    }

    return this.dataSource
      .getRepository(InventoryAlert)
      .createQueryBuilder('alert')
      .leftJoinAndSelect('alert.variant', 'variant')
      .leftJoinAndSelect('variant.product', 'product')
      .where('alert.status = :status', { status: 'ACTIVE' })
      .orderBy('alert.createdAt', 'DESC')
      .take(parsedLimit)
      .getMany();
  }

  async getInventoryAlertSummary(): Promise<{
    total: number;
    lowStock: number;
    outOfStock: number;
    unread: number;
  }> {
    const result = await this.dataSource
      .getRepository(InventoryAlert)
      .createQueryBuilder('alert')
      .select('COUNT(*)', 'total')
      .addSelect(
        `COUNT(*) FILTER (WHERE alert.severity = 'LOW_STOCK')`,
        'lowStock',
      )
      .addSelect(
        `COUNT(*) FILTER (WHERE alert.severity = 'OUT_OF_STOCK')`,
        'outOfStock',
      )
      .addSelect('COUNT(*) FILTER (WHERE alert."readAt" IS NULL)', 'unread')
      .where('alert.status = :status', { status: 'ACTIVE' })
      .getRawOne<{
        total: string;
        lowStock: string;
        outOfStock: string;
        unread: string;
      }>();

    return {
      total: Number(result?.total ?? 0),
      lowStock: Number(result?.lowStock ?? 0),
      outOfStock: Number(result?.outOfStock ?? 0),
      unread: Number(result?.unread ?? 0),
    };
  }

  async markInventoryAlertAsRead(id: string): Promise<InventoryAlert> {
    const repository = this.dataSource.getRepository(InventoryAlert);
    const alert = await repository.findOne({ where: { id } });
    if (!alert) {
      throw new NotFoundException('Inventory alert not found.');
    }
    if (!alert.readAt) {
      alert.readAt = new Date();
      await repository.save(alert);
    }
    return alert;
  }

  async findOne(slug: string): Promise<Product> {
    const product = await this.productRepository
      .createQueryBuilder('product')
      .leftJoinAndSelect('product.category', 'category')
      .leftJoinAndSelect('product.brand', 'brand')
      .leftJoinAndSelect('product.images', 'image')
      .leftJoinAndSelect('product.options', 'option')
      .leftJoinAndSelect('option.values', 'optionValue')
      .leftJoinAndSelect('product.specifications', 'specification')
      .leftJoinAndSelect(
        'product.variants',
        'variant',
        'variant."isActive" = TRUE',
      )
      .leftJoinAndSelect('variant.optionSelections', 'selection')
      .leftJoinAndSelect('selection.option', 'selectionOption')
      .leftJoinAndSelect('selection.optionValue', 'selectionOptionValue')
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
      .orderBy('image.sortOrder', 'ASC')
      .addOrderBy('image.createdAt', 'ASC')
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
        images: true,
        brand: true,
        options: {
          values: true,
        },
        specifications: true,
        variants: {
          optionSelections: {
            option: true,
            optionValue: true,
          },
        },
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

        // Product SKU
        if (dto.sku !== undefined) {
          const sku = this.normalizeProductSku(dto.sku);

          await this.ensureUniqueProductSku(sku, id, manager);

          product.sku = sku;
        }

        // Product name
        if (dto.name !== undefined) {
          const name = dto.name.trim();

          if (!name) {
            throw new BadRequestException('Product name cannot be empty.');
          }

          product.name = name;
        }

        // Product slug
        if (dto.slug !== undefined) {
          const slug = dto.slug.trim();

          if (!slug) {
            throw new BadRequestException('Product slug cannot be empty.');
          }

          await this.ensureUniqueSlug(slug, id, manager);

          product.slug = slug;
        }

        // Description
        if (dto.description !== undefined) {
          product.description = dto.description?.trim() || null;
        }

        // Category
        if (dto.categoryId !== undefined) {
          await this.ensureCategoryIsVisible(dto.categoryId, manager);

          product.categoryId = dto.categoryId;
        }

        // Brand
        if (dto.brandId !== undefined) {
          await this.ensureBrandIsActive(dto.brandId, manager);

          product.brandId = dto.brandId;
        }

        // Status
        if (dto.status !== undefined) {
          product.status = dto.status;
        }

        // Featured status
        if (dto.isFeatured !== undefined) {
          product.isFeatured = dto.isFeatured;
        }

        // Options must be synchronized with variants.
        if (dto.options !== undefined && dto.variants === undefined) {
          throw new BadRequestException(
            'Variants must be provided when product options are updated.',
          );
        }

        await productRepository.save(product);

        // Synchronize product options.
        let options:
          | Map<string, { optionId: string; values: Map<string, string> }>
          | undefined;

        if (dto.options !== undefined) {
          options = await this.syncProductOptions(
            manager,
            id,
            dto.options,
            true,
          );
        } else if (dto.variants !== undefined) {
          options = await this.loadProductOptions(manager, id);
        }

        // Replace product specifications.
        if (dto.specifications !== undefined) {
          const specificationRepository =
            manager.getRepository(ProductSpecification);

          await specificationRepository.delete({ productId: id });

          await this.saveProductSpecifications(manager, id, dto.specifications);
        }

        // Synchronize product variants.
        if (dto.variants !== undefined) {
          await this.syncVariants(manager, id, dto.variants, options!);
        }

        // Return the complete updated product.
        const result = await productRepository.findOne({
          where: { id },
          relations: {
            category: true,
            brand: true,
            options: {
              values: true,
            },
            specifications: true,
            variants: {
              optionSelections: {
                option: true,
                optionValue: true,
              },
            },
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

  async restore(id: string): Promise<{ message: string }> {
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

        if (product.status !== ProductStatus.ARCHIVED) {
          throw new BadRequestException(
            'Only archived products can be restored.',
          );
        }

        product.status = ProductStatus.DRAFT;

        await productRepository.save(product);
      });
    } catch (error) {
      this.handleDatabaseError(error);
    }

    return {
      message: 'Product restored successfully as draft.',
    };
  }
}
