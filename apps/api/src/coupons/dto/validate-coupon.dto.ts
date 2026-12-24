import { ApiProperty } from '@nestjs/swagger';
import { IsNumber, IsString, MaxLength, Min } from 'class-validator';

export class ValidateCouponDto {
  @ApiProperty({ example: 'WELCOME10' })
  @IsString()
  @MaxLength(50)
  code!: string;

  @ApiProperty({
    example: 5000,
    description:
      'Cart subtotal for preview. Final amount is recalculated by the server during order creation.',
  })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  subtotal!: number;
}
