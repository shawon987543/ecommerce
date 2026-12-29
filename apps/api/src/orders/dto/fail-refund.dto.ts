import { IsString, MaxLength, MinLength } from 'class-validator';

export class FailRefundDto {
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  failureReason: string;
}
