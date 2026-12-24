import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { ProductsService } from './products.service.js';
import { Product, ProductStatus } from '../entities/product.entity.js';
import { ProductVariant } from '../entities/product-variant.entity.js';
import { ProductOption } from '../entities/product-option.entity.js';
import { ProductOptionValue } from '../entities/product-option-value.entity.js';
import { ProductVariantOption } from '../entities/product-variant-option.entity.js';
import { ProductSpecification } from '../entities/product-specification.entity.js';

describe('ProductsService remove', () => {
  const productId = 'product-123';

  let service: ProductsService;
  let productRepository: {
    findOne: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
  };
  let manager: {
    getRepository: ReturnType<typeof vi.fn>;
  };
  let dataSource: {
    transaction: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    vi.clearAllMocks();

    productRepository = {
      findOne: vi.fn(),
      save: vi.fn(),
    };

    manager = {
      getRepository: vi.fn().mockReturnValue(productRepository),
    };

    dataSource = {
      transaction: vi.fn(async (callback) => callback(manager)),
    };

    service = new ProductsService(
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      dataSource as never,
      { sync: vi.fn() } as never,
    );
  });

  it('archives a product successfully inside a transaction', async () => {
    const product = {
      id: productId,
      status: ProductStatus.PUBLISHED,
    };

    productRepository.findOne.mockResolvedValue(product);
    productRepository.save.mockImplementation(async (value) => value);

    const result = await service.remove(productId);

    expect(dataSource.transaction).toHaveBeenCalledTimes(1);

    expect(manager.getRepository).toHaveBeenCalledWith(Product);

    expect(productRepository.findOne).toHaveBeenCalledWith({
      where: { id: productId },
      lock: { mode: 'pessimistic_write' },
    });

    expect(product.status).toBe(ProductStatus.ARCHIVED);
    expect(productRepository.save).toHaveBeenCalledWith(product);

    expect(result).toEqual({
      message: 'Product archived successfully.',
    });
  });

  it('throws NotFoundException when the product does not exist', async () => {
    productRepository.findOne.mockResolvedValue(null);

    await expect(service.remove(productId)).rejects.toBeInstanceOf(
      NotFoundException,
    );

    expect(productRepository.save).not.toHaveBeenCalled();
  });

  it('rejects an already archived product', async () => {
    productRepository.findOne.mockResolvedValue({
      id: productId,
      status: ProductStatus.ARCHIVED,
    });

    await expect(service.remove(productId)).rejects.toBeInstanceOf(
      BadRequestException,
    );

    expect(productRepository.save).not.toHaveBeenCalled();
  });

  it('propagates database errors and rolls back the transaction', async () => {
    const databaseError = new Error('Database save failed');

    productRepository.findOne.mockResolvedValue({
      id: productId,
      status: ProductStatus.PUBLISHED,
    });

    productRepository.save.mockRejectedValue(databaseError);

    await expect(service.remove(productId)).rejects.toThrow(
      'Database save failed',
    );

    expect(dataSource.transaction).toHaveBeenCalledTimes(1);
  });
});

describe('ProductsService update', () => {
  const productId = 'product-123';
  const categoryId = '550e8400-e29b-41d4-a716-446655440000';

  let service: ProductsService;
  let productRepository: {
    findOne: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
    createQueryBuilder: ReturnType<typeof vi.fn>;
  };
  let manager: {
    getRepository: ReturnType<typeof vi.fn>;
    query: ReturnType<typeof vi.fn>;
  };
  let dataSource: {
    transaction: ReturnType<typeof vi.fn>;
  };

  const existingProduct = () => ({
    id: productId,
    name: 'Samsung Galaxy S24',
    slug: 'samsung-galaxy-s24',
    description: null,
    categoryId,
    brandId: null,
    status: ProductStatus.DRAFT,
    isFeatured: false,
  });

  beforeEach(() => {
    vi.clearAllMocks();

    const productQueryBuilder = {
      withDeleted: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      getOne: vi.fn().mockResolvedValue(null),
    };

    productRepository = {
      findOne: vi
        .fn()
        .mockResolvedValueOnce(existingProduct())
        .mockResolvedValueOnce({
          ...existingProduct(),
          name: 'Samsung Galaxy S24 Ultra',
        }),
      save: vi.fn(async (value) => value),
      createQueryBuilder: vi.fn().mockReturnValue(productQueryBuilder),
    };

    manager = {
      getRepository: vi.fn().mockReturnValue(productRepository),
      query: vi.fn().mockResolvedValue([{ id: categoryId }]),
    };

    dataSource = {
      transaction: vi.fn(async (callback) => callback(manager)),
    };

    service = new ProductsService(
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      dataSource as never,
      { sync: vi.fn() } as never,
    );
  });

  it('updates product fields without replacing variants', async () => {
    const result = await service.update(productId, {
      name: ' Samsung Galaxy S24 Ultra ',
      description: ' Premium smartphone ',
      isFeatured: true,
    });

    expect(dataSource.transaction).toHaveBeenCalledTimes(1);

    expect(productRepository.findOne).toHaveBeenNthCalledWith(1, {
      where: { id: productId },
      lock: { mode: 'pessimistic_write' },
    });

    expect(productRepository.save).toHaveBeenCalledTimes(1);

    expect(productRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Samsung Galaxy S24 Ultra',
        description: 'Premium smartphone',
        isFeatured: true,
      }),
    );

    expect(manager.getRepository).toHaveBeenCalledTimes(1);
    expect(result.name).toBe('Samsung Galaxy S24 Ultra');
  });

  it('throws NotFoundException when product does not exist', async () => {
    productRepository.findOne.mockReset();
    productRepository.findOne.mockResolvedValueOnce(null);

    await expect(
      service.update(productId, { name: 'Updated Product' }),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(productRepository.save).not.toHaveBeenCalled();
  });

  it('rejects updates to archived products', async () => {
    productRepository.findOne.mockReset();
    productRepository.findOne.mockResolvedValueOnce({
      ...existingProduct(),
      status: ProductStatus.ARCHIVED,
    });

    await expect(
      service.update(productId, { name: 'Updated Product' }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(productRepository.save).not.toHaveBeenCalled();
  });

  it('rejects an empty product name', async () => {
    await expect(
      service.update(productId, { name: '   ' }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(productRepository.save).not.toHaveBeenCalled();
  });

  it('rejects a slug that already belongs to another product', async () => {
    productRepository.findOne.mockReset();
    productRepository.findOne.mockResolvedValueOnce(existingProduct());

    const queryBuilder = {
      withDeleted: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      getOne: vi.fn().mockResolvedValue({ id: 'another-product' }),
    };

    productRepository.createQueryBuilder.mockReturnValue(queryBuilder);

    await expect(
      service.update(productId, { slug: 'existing-product-slug' }),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(productRepository.save).not.toHaveBeenCalled();
  });

  it('rejects a category that is inactive or unavailable', async () => {
    manager.query.mockResolvedValue([]);

    await expect(
      service.update(productId, { categoryId }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(productRepository.save).not.toHaveBeenCalled();
  });
});

describe('ProductsService create', () => {
  const categoryId = '550e8400-e29b-41d4-a716-446655440000';
  const productId = 'product-123';

  const createDto = {
    sku: 'SAM-S24',
    name: ' Samsung Galaxy S24 ',
    categoryId,
    options: [
      {
        name: 'Storage',
        slug: 'storage',
        values: ['128GB'],
      },
      {
        name: 'Colour',
        slug: 'colour',
        values: ['Black'],
      },
    ],
    variants: [
      {
        name: ' 128GB Black ',
        sku: ' sam-s24-128-blk ',
        regularPrice: '89999.00',
        discountPrice: '84999.00',
        isDefault: true,
        optionSelections: [
          { optionSlug: 'storage', value: '128GB' },
          { optionSlug: 'colour', value: 'Black' },
        ],
      },
    ],
  };

  let service: ProductsService;
  let productRepository: {
    create: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
    findOne: ReturnType<typeof vi.fn>;
    createQueryBuilder: ReturnType<typeof vi.fn>;
  };
  let productQueryBuilder: {
    withDeleted: ReturnType<typeof vi.fn>;
    where: ReturnType<typeof vi.fn>;
    andWhere: ReturnType<typeof vi.fn>;
    getOne: ReturnType<typeof vi.fn>;
  };
  let variantRepository: {
    create: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
    createQueryBuilder: ReturnType<typeof vi.fn>;
    find: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };
  let brandRepository: {
    findOne: ReturnType<typeof vi.fn>;
  };
  let manager: {
    getRepository: ReturnType<typeof vi.fn>;
    query: ReturnType<typeof vi.fn>;
  };
  let dataSource: {
    transaction: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    vi.clearAllMocks();

    const createdProduct = {
      id: productId,
      name: 'Samsung Galaxy S24',
      slug: 'samsung-galaxy-s24',
      description: null,
      categoryId,
      brandId: null,
      status: ProductStatus.DRAFT,
      isFeatured: false,
      variants: [],
    };

    productQueryBuilder = {
      withDeleted: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      getOne: vi.fn().mockResolvedValue(null),
    };

    productRepository = {
      create: vi.fn((value) => value),
      save: vi.fn(async (value) => ({
        ...value,
        id: productId,
      })),
      findOne: vi.fn().mockResolvedValueOnce(createdProduct),
      createQueryBuilder: vi.fn().mockReturnValue(productQueryBuilder),
    };

    const skuQueryBuilder = {
      where: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      getMany: vi.fn().mockResolvedValue([]),
    };

    let variantSequence = 0;

    variantRepository = {
      create: vi.fn((value) => value),
      save: vi.fn(async (values: Record<string, unknown>[]) =>
        values.map((value) => ({
          ...value,
          id: value.id ?? `variant-${++variantSequence}`,
        })),
      ),
      createQueryBuilder: vi.fn().mockReturnValue(skuQueryBuilder),
      find: vi.fn().mockResolvedValue([]),
      update: vi.fn().mockResolvedValue({ affected: 0 }),
    };

    let optionSequence = 0;
    let valueSequence = 0;
    const optionRepository = {
      create: vi.fn((value) => value),
      save: vi.fn(async (value) => ({
        ...value,
        id: `option-${++optionSequence}`,
      })),
    };
    const optionValueRepository = {
      create: vi.fn((value) => value),
      save: vi.fn(async (values: Record<string, unknown>[]) =>
        values.map((value: Record<string, unknown>) => ({
          ...value,
          id: `option-value-${++valueSequence}`,
        })),
      ),
    };
    const mappingRepository = {
      create: vi.fn((value) => value),
      save: vi.fn(async (values) => values),
      delete: vi.fn().mockResolvedValue({ affected: 0 }),
      createQueryBuilder: vi.fn(() => ({
        where: vi.fn().mockReturnThis(),
        getCount: vi.fn().mockResolvedValue(0),
      })),
    };
    const specificationRepository = {
      create: vi.fn((value) => value),
      save: vi.fn(async (values) => values),
    };

    brandRepository = {
      findOne: vi.fn().mockResolvedValue(null),
    };

    manager = {
      getRepository: vi.fn((entity) => {
        if (entity === Product) return productRepository;
        if (entity === ProductVariant) return variantRepository;
        if (entity === ProductOption) return optionRepository;
        if (entity === ProductOptionValue) return optionValueRepository;
        if (entity === ProductVariantOption) return mappingRepository;
        if (entity === ProductSpecification) return specificationRepository;
        if (entity.name === 'Brand') return brandRepository;

        throw new Error('Unexpected repository requested.');
      }),
      query: vi.fn().mockResolvedValue([{ id: categoryId }]),
    };

    dataSource = {
      transaction: vi.fn(async (callback) => callback(manager)),
    };

    service = new ProductsService(
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      dataSource as never,
      { sync: vi.fn() } as never,
    );
  });

  it('creates a product with generated slug and normalized variant data', async () => {
    const result = await service.create(createDto);

    expect(dataSource.transaction).toHaveBeenCalledTimes(1);

    expect(productRepository.create).toHaveBeenCalledWith({
      sku: 'SAM-S24',
      name: 'Samsung Galaxy S24',
      slug: 'samsung-galaxy-s24',
      description: null,
      categoryId,
      brandId: null,
      status: ProductStatus.DRAFT,
      isFeatured: false,
    });

    expect(variantRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        productId,
        name: '128GB Black',
        sku: 'SAM-S24-128-BLK',
        regularPrice: '89999.00',
        discountPrice: '84999.00',
        isDefault: true,
        isActive: true,
        combinationHash: expect.stringMatching(/^[a-f0-9]{64}$/),
      }),
    );

    expect(result.id).toBe(productId);
    expect(result.slug).toBe('samsung-galaxy-s24');
  });

  it('rejects a product when the slug already exists', async () => {
    productQueryBuilder.getOne.mockResolvedValue({
      id: 'existing-product',
    });

    await expect(service.create(createDto)).rejects.toBeInstanceOf(
      ConflictException,
    );

    expect(manager.query).not.toHaveBeenCalled();
    expect(productRepository.save).not.toHaveBeenCalled();
  });

  it('rejects a product when its category is inactive or unavailable', async () => {
    manager.query.mockResolvedValue([]);

    await expect(service.create(createDto)).rejects.toBeInstanceOf(
      BadRequestException,
    );

    expect(productRepository.save).not.toHaveBeenCalled();
    expect(variantRepository.save).not.toHaveBeenCalled();
  });

  it('rejects invalid variant discount prices', async () => {
    const invalidDto = {
      ...createDto,
      variants: [
        {
          ...createDto.variants[0],
          discountPrice: '89999.00',
        },
      ],
    };

    await expect(service.create(invalidDto)).rejects.toBeInstanceOf(
      BadRequestException,
    );

    expect(variantRepository.save).not.toHaveBeenCalled();
  });

  describe('ProductsService update', () => {
    const productId = 'product-123';
    const categoryId = '550e8400-e29b-41d4-a716-446655440000';

    let service: ProductsService;
    let productRepository: {
      findOne: ReturnType<typeof vi.fn>;
      save: ReturnType<typeof vi.fn>;
    };
    let variantRepository: {
      delete: ReturnType<typeof vi.fn>;
      find: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
      save: ReturnType<typeof vi.fn>;
      createQueryBuilder: ReturnType<typeof vi.fn>;
    };
    let skuQueryBuilder: {
      where: ReturnType<typeof vi.fn>;
      andWhere: ReturnType<typeof vi.fn>;
      getMany: ReturnType<typeof vi.fn>;
    };
    let manager: {
      getRepository: ReturnType<typeof vi.fn>;
      query: ReturnType<typeof vi.fn>;
    };
    let dataSource: {
      transaction: ReturnType<typeof vi.fn>;
    };

    beforeEach(() => {
      vi.clearAllMocks();

      productRepository = {
        findOne: vi.fn(),
        save: vi.fn(async (value) => value),
      };

      skuQueryBuilder = {
        where: vi.fn().mockReturnThis(),
        andWhere: vi.fn().mockReturnThis(),
        getMany: vi.fn().mockResolvedValue([]),
      };

      variantRepository = {
        delete: vi.fn().mockResolvedValue({ affected: 1 }),
        find: vi.fn().mockResolvedValue([]),
        update: vi.fn().mockResolvedValue({ affected: 0 }),
        create: vi.fn((values: Record<string, unknown>) => values),
        save: vi.fn(async (values: Array<Record<string, unknown>>) =>
          values.map((value, index) => ({
            ...value,
            id: value.id ?? `variant-${index}`,
          })),
        ),
        createQueryBuilder: vi.fn().mockReturnValue(skuQueryBuilder),
      };

      manager = {
        getRepository: vi.fn((entity) => {
          if (entity === Product) return productRepository;
          if (entity === ProductVariant) return variantRepository;
          if (entity === ProductOption)
            return { find: vi.fn().mockResolvedValue([]) };
          if (entity === ProductOptionValue) return {};
          if (entity === ProductVariantOption) return { delete: vi.fn() };
          if (entity === ProductSpecification) return {};

          throw new Error('Unexpected repository requested.');
        }),
        query: vi.fn().mockResolvedValue([{ id: categoryId }]),
      };

      dataSource = {
        transaction: vi.fn(async (callback) => callback(manager)),
      };

      service = new ProductsService(
        {} as never,
        {} as never,
        {} as never,
        {} as never,
        dataSource as never,
        { sync: vi.fn() } as never,
      );
    });

    it('updates product fields without replacing existing variants', async () => {
      const product = {
        id: productId,
        name: 'Old Product Name',
        slug: 'old-product-name',
        description: null,
        categoryId,
        brandId: null,
        status: ProductStatus.DRAFT,
        isFeatured: false,
      };

      const updatedProduct = {
        ...product,
        name: 'Updated Product Name',
      };

      productRepository.findOne
        .mockResolvedValueOnce(product)
        .mockResolvedValueOnce(updatedProduct);

      const result = await service.update(productId, {
        name: ' Updated Product Name ',
      });

      expect(dataSource.transaction).toHaveBeenCalledTimes(1);

      expect(productRepository.findOne).toHaveBeenNthCalledWith(1, {
        where: { id: productId },
        lock: { mode: 'pessimistic_write' },
      });

      expect(product.name).toBe('Updated Product Name');
      expect(productRepository.save).toHaveBeenCalledWith(product);

      expect(variantRepository.delete).not.toHaveBeenCalled();
      expect(variantRepository.save).not.toHaveBeenCalled();

      expect(result).toEqual(updatedProduct);
    });

    it('replaces existing variants when variants are provided', async () => {
      const product = {
        id: productId,
        name: 'Samsung Galaxy S24',
        slug: 'samsung-galaxy-s24',
        description: null,
        categoryId,
        brandId: null,
        status: ProductStatus.DRAFT,
        isFeatured: false,
      };

      const updatedProduct = {
        ...product,
        variants: [
          {
            name: '256GB Black',
            sku: 'SAM-S24-256-BLK',
          },
        ],
      };

      productRepository.findOne
        .mockResolvedValueOnce(product)
        .mockResolvedValueOnce(updatedProduct);

      const dto = {
        variants: [
          {
            name: '256GB Black',
            sku: 'sam-s24-256-blk',
            regularPrice: '99999.00',
            discountPrice: null,
            isDefault: true,
            attributes: {
              storage: '256GB',
              colour: 'Black',
            },
          },
        ],
      };

      const result = await service.update(productId, dto);

      expect(variantRepository.update).toHaveBeenCalledWith(
        { productId },
        { isDefault: false },
      );

      expect(variantRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          productId,
          name: '256GB Black',
          sku: 'SAM-S24-256-BLK',
          regularPrice: '99999.00',
          discountPrice: null,
          isActive: true,
          stockQuantity: 0,
          reservedStockQuantity: 0,
        }),
      );

      expect(variantRepository.save).toHaveBeenCalledTimes(1);
      expect(result).toEqual(updatedProduct);
    });

    it('rejects duplicate SKUs within the replacement variants', async () => {
      const product = {
        id: productId,
        name: 'Samsung Galaxy S24',
        slug: 'samsung-galaxy-s24',
        categoryId,
        brandId: null,
        status: ProductStatus.DRAFT,
        isFeatured: false,
      };

      productRepository.findOne.mockResolvedValueOnce(product);
      manager.getRepository.mockImplementation((entity) => {
        if (entity === Product) return productRepository;
        if (entity === ProductVariant) return variantRepository;
        if (entity === ProductOption)
          return {
            find: vi.fn().mockResolvedValue([
              {
                id: 'option-storage',
                slug: 'storage',
                values: [
                  { id: 'value-128', value: '128GB' },
                  { id: 'value-256', value: '256GB' },
                ],
              },
            ]),
          };
        if (entity === ProductVariantOption) return {};
        throw new Error('Unexpected repository requested.');
      });

      await expect(
        service.update(productId, {
          variants: [
            {
              name: '128GB Black',
              sku: 'sam-s24-128-blk',
              regularPrice: '89999.00',
              isDefault: true,
              optionSelections: [{ optionSlug: 'storage', value: '128GB' }],
            },
            {
              name: '256GB Black',
              sku: 'SAM-S24-128-BLK',
              regularPrice: '99999.00',
              isDefault: false,
              optionSelections: [{ optionSlug: 'storage', value: '256GB' }],
            },
          ],
        }),
      ).rejects.toBeInstanceOf(ConflictException);

      expect(variantRepository.update).not.toHaveBeenCalled();

      // Duplicate request SKUs are detected before querying the database.
      expect(variantRepository.createQueryBuilder).not.toHaveBeenCalled();
    });

    it('rejects a SKU already used by another product', async () => {
      const product = {
        id: productId,
        name: 'Samsung Galaxy S24',
        slug: 'samsung-galaxy-s24',
        categoryId,
        brandId: null,
        status: ProductStatus.DRAFT,
        isFeatured: false,
      };

      productRepository.findOne.mockResolvedValueOnce(product);

      skuQueryBuilder.getMany.mockResolvedValue([
        {
          id: 'existing-variant-456',
          productId: 'another-product-456',
          sku: 'SAM-S24-128-BLK',
        },
      ]);

      await expect(
        service.update(productId, {
          variants: [
            {
              name: '128GB Black',
              sku: 'sam-s24-128-blk',
              regularPrice: '89999.00',
              isDefault: true,
            },
          ],
        }),
      ).rejects.toBeInstanceOf(ConflictException);

      expect(variantRepository.createQueryBuilder).toHaveBeenCalled();
      expect(skuQueryBuilder.where).toHaveBeenCalledWith(
        'variant.sku IN (:...skus)',
        {
          skus: ['SAM-S24-128-BLK'],
        },
      );
    });

    it('removes the existing brand when brandId is null', async () => {
      const productWithBrand = {
        id: productId,
        name: 'Samsung Galaxy S24',
        slug: 'samsung-galaxy-s24',
        description: null,
        categoryId,
        brandId: 'brand-123',
        status: ProductStatus.DRAFT,
        isFeatured: false,
      };

      productRepository.findOne.mockReset();
      productRepository.findOne
        .mockResolvedValueOnce(productWithBrand)
        .mockResolvedValueOnce({
          ...productWithBrand,
          brandId: null,
        });

      const result = await service.update(productId, {
        brandId: null,
      });

      expect(productRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          id: productId,
          brandId: null,
        }),
      );

      expect(result.brandId).toBeNull();
    });

    it('throws NotFoundException when the product does not exist', async () => {
      productRepository.findOne.mockResolvedValue(null);

      await expect(
        service.update(productId, { name: 'Updated Product' }),
      ).rejects.toBeInstanceOf(NotFoundException);

      expect(productRepository.save).not.toHaveBeenCalled();
    });

    it('rejects updates to archived products', async () => {
      productRepository.findOne.mockResolvedValue({
        id: productId,
        status: ProductStatus.ARCHIVED,
      });

      await expect(
        service.update(productId, { name: 'Updated Product' }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(productRepository.save).not.toHaveBeenCalled();
    });

    it('rejects an empty product name', async () => {
      productRepository.findOne.mockResolvedValue({
        id: productId,
        name: 'Existing Product',
        status: ProductStatus.DRAFT,
      });

      await expect(
        service.update(productId, { name: '   ' }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(productRepository.save).not.toHaveBeenCalled();
    });

    it('rolls back the transaction when variant replacement fails', async () => {
      const product = {
        id: productId,
        name: 'Samsung Galaxy S24',
        slug: 'samsung-galaxy-s24',
        categoryId,
        brandId: null,
        status: ProductStatus.DRAFT,
        isFeatured: false,
      };

      productRepository.findOne.mockResolvedValueOnce(product);

      const databaseError = new Error('Variant save failed');
      variantRepository.save.mockRejectedValue(databaseError);

      await expect(
        service.update(productId, {
          variants: [
            {
              name: '128GB Black',
              sku: 'sam-s24-128-blk',
              regularPrice: '89999.00',
              isDefault: true,
            },
          ],
        }),
      ).rejects.toThrow('Variant save failed');

      expect(dataSource.transaction).toHaveBeenCalledTimes(1);
      expect(variantRepository.update).toHaveBeenCalledWith(
        { productId },
        { isDefault: false },
      );
    });
  });
});
