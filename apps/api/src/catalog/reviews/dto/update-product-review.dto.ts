import { PartialType } from '@nestjs/swagger';
import { CreateProductReviewDto } from './create-product-review.dto.js';

export class UpdateProductReviewDto extends PartialType(
  CreateProductReviewDto,
) {}
