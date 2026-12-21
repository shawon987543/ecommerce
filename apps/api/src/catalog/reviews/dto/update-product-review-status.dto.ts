import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';

import { ProductReviewStatus } from '../../entities/product-review.entity.js';

export class UpdateProductReviewStatusDto {
  @ApiProperty({ enum: ProductReviewStatus })
  @IsEnum(ProductReviewStatus)
  status: ProductReviewStatus;
}
