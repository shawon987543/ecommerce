import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';

export class UpdateLowStockThresholdDto {
  @ApiProperty({
    example: 5,
    minimum: 0,
    description:
      'Available stock level at or below which the variant is considered low stock.',
  })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(2147483647)
  threshold!: number;
}
