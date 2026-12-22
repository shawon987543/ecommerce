import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsString, Length, NotEquals } from 'class-validator';

export class AdjustStockDto {
  @ApiProperty({ example: 10 })
  @Type(() => Number)
  @IsInt()
  @NotEquals(0)
  change: number; // +10 মানে stock বাড়ে, -3 মানে কমে

  @ApiProperty({ example: 'Received new shipment' })
  @IsString()
  @Length(3, 250)
  reason: string;
}
