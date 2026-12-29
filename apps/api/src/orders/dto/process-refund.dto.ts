import { IsString, MaxLength, MinLength } from 'class-validator';

export class ProcessRefundDto {
  @IsString()
  @MinLength(2)
  @MaxLength(30)
  refundMethod: string;

  @IsString()
  @MinLength(3)
  @MaxLength(120)
  transactionReference: string;
}
