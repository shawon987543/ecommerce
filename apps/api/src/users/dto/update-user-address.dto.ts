import { ApiPropertyOptional } from '@nestjs/swagger';
import { AddressLabel } from '@packages/shared';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';

export class UpdateUserAddressDto {
  @ApiPropertyOptional({ enum: AddressLabel })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(AddressLabel)
  label?: AddressLabel;

  @ApiPropertyOptional({
    example: 'Sazzad Hossain',
    maxLength: 150,
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  recipientName?: string;

  @ApiPropertyOptional({
    example: '+8801XXXXXXXXX',
    maxLength: 20,
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  @Matches(/^\+?[0-9][0-9\s()-]{5,18}[0-9]$/, {
    message: 'phoneNumber must be a valid phone number.',
  })
  phoneNumber?: string;

  @ApiPropertyOptional({
    example: 'House 12, Road 5',
    maxLength: 255,
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  addressLine1?: string;

  @ApiPropertyOptional({
    example: 'Flat 4B',
    maxLength: 255,
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  addressLine2?: string | null;

  @ApiPropertyOptional({
    example: 'Dhaka',
    maxLength: 100,
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  city?: string;

  @ApiPropertyOptional({
    example: 'Dhaka Division',
    maxLength: 100,
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  state?: string | null;

  @ApiPropertyOptional({
    example: '1207',
    maxLength: 20,
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  postalCode?: string;

  @ApiPropertyOptional({
    example: 'Bangladesh',
    maxLength: 100,
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  country?: string;
}
