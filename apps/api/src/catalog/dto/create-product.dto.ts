import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import { ProductStatus } from '../entities/product.entity.js';
import {
  CreateProductOptionDto,
  CreateProductVariantDto,
  ProductSpecificationDto,
} from './product-variant.dto.js';

export class CreateProductDto {
  @ApiProperty({ example: 'SAM-S24' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  @Matches(/^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/)
  sku!: string;

  @ApiProperty({ example: 'Samsung Galaxy S24' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(180)
  name!: string;

  @ApiPropertyOptional({
    example: 'samsung-galaxy-s24',
    description:
      'Optional URL-friendly slug. Generated from name when omitted.',
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  slug?: string;

  @ApiPropertyOptional({
    example: 'A flagship Android smartphone.',
    nullable: true,
  })
  @IsOptional()
  @IsString()
  description?: string | null;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  categoryId!: string;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID()
  brandId?: string | null;

  @ApiPropertyOptional({
    enum: ProductStatus,
    default: ProductStatus.DRAFT,
  })
  @IsOptional()
  @IsEnum(ProductStatus)
  status?: ProductStatus;

  @ApiPropertyOptional({ default: false })
  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  isFeatured?: boolean;

  @ApiPropertyOptional({
    type: [CreateProductOptionDto],
    example: [
      {
        name: 'Storage',
        slug: 'storage',
        values: ['128GB', '256GB'],
      },
      {
        name: 'Colour',
        slug: 'colour',
        values: ['Black', 'Violet'],
      },
    ],
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateProductOptionDto)
  options?: CreateProductOptionDto[];

  @ApiPropertyOptional({
    type: [ProductSpecificationDto],
    example: [
      { name: 'Display', value: '6.2 inch AMOLED' },
      { name: 'Processor', value: 'Snapdragon 8 Gen 3' },
    ],
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProductSpecificationDto)
  specifications?: ProductSpecificationDto[];

  @ApiProperty({
    type: [CreateProductVariantDto],
    minItems: 1,
    example: [
      {
        name: '128GB Black',
        sku: 'SAM-S24-128-BLK',
        regularPrice: '89999.00',
        discountPrice: '84999.00',
        isDefault: true,
        isActive: true,
        optionSelections: [
          { optionSlug: 'storage', value: '128GB' },
          { optionSlug: 'colour', value: 'Black' },
        ],
      },
    ],
  })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateProductVariantDto)
  variants!: CreateProductVariantDto[];
}
