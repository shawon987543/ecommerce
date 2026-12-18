import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { ProductStatus } from '../entities/product.entity.js';
import { ProductQueryDto } from './product-query.dto.js';

export class AdminProductQueryDto extends ProductQueryDto{
    @ApiPropertyOptional({ enum: ProductStatus })
    @IsOptional()
    @IsEnum(ProductStatus)
    status?: ProductStatus;
}