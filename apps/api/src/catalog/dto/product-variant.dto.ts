import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class CreateProductOptionDto {
  @ApiProperty({ example: 'Storage' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name!: string;

  @ApiProperty({ example: 'storage' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  slug!: string;

  @ApiProperty({
    example: ['128GB', '256GB'],
    type: [String],
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  values!: string[];
}

export class ProductVariantOptionSelectionDto {
  @ApiProperty({ example: 'storage' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  optionSlug!: string;

  @ApiProperty({ example: '128GB' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  value!: string;
}

export class ProductSpecificationDto {
  @ApiProperty({ example: 'Display' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name!: string;

  @ApiProperty({ example: '6.2 inch AMOLED' })
  @IsString()
  @IsNotEmpty()
  value!: string;
}

export class CreateProductVariantDto {
  @ApiProperty({ example: '128GB Black' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name!: string;

  @ApiProperty({ example: 'SAM-S24-128-BLK' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  sku!: string;

  @ApiProperty({ example: '89999.00', type: String })
  @IsString()
  @Matches(/^\d{1,10}(\.\d{1,2})?$/)
  regularPrice!: string;

  @ApiPropertyOptional({
    example: '84999.00',
    type: String,
    nullable: true,
  })
  @IsOptional()
  @IsString()
  @Matches(/^\d{1,10}(\.\d{1,2})?$/)
  discountPrice?: string | null;

  @ApiProperty({ default: false })
  @IsBoolean()
  isDefault!: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({
    example: 15,
    minimum: 0,
    default: 0,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  stockQuantity?: number;

  @ApiPropertyOptional({
    example: 5,
    minimum: 0,
    default: 5,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  lowStockThreshold?: number;

  @ApiPropertyOptional({
    type: [ProductVariantOptionSelectionDto],
    example: [
      { optionSlug: 'storage', value: '128GB' },
      { optionSlug: 'colour', value: 'Black' },
    ],
  })
  @IsOptional()
  @IsArray()
  @ArrayUnique(
    (selection: ProductVariantOptionSelectionDto) => selection.optionSlug,
  )
  @ValidateNested({ each: true })
  @Type(() => ProductVariantOptionSelectionDto)
  optionSelections?: ProductVariantOptionSelectionDto[];
}

export class UpdateProductVariantDto extends CreateProductVariantDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Existing variant ID. Omit when creating a new variant.',
  })
  @IsOptional()
  @IsUUID()
  id?: string;
}
