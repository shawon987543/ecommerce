import { AddressLabel } from '@packages/shared';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';

export class CreateUserAddressDto {
  @ApiPropertyOptional({
    enum: AddressLabel,
    example: AddressLabel.HOME,
    default: AddressLabel.HOME,
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(AddressLabel)
  label?: AddressLabel;

  @ApiProperty({
    example: 'Shawon Hossain',
    maxLength: 150,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  recipientName: string;

  @ApiProperty({
    example: '+8801XXXXXXXXX',
    maxLength: 20,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  @Matches(/^\+?[0-9][0-9\s()-]{5,18}[0-9]$/, {
    message: 'phoneNumber must be a valid phone number.',
  })
  phoneNumber: string;

  @ApiProperty({
    example: 'House 12, Road 5',
    maxLength: 255,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  addressLine1: string;

  @ApiPropertyOptional({
    example: 'Flat 4B',
    maxLength: 255,
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  addressLine2?: string | null;

  @ApiProperty({
    example: 'Dhaka',
    maxLength: 100,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  city: string;

  @ApiPropertyOptional({
    example: 'Dhaka Division',
    maxLength: 100,
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  state?: string | null;

  @ApiProperty({
    example: '1207',
    maxLength: 20,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  postalCode: string;

  @ApiProperty({
    example: 'Bangladesh',
    maxLength: 100,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  country: string;

  @ApiPropertyOptional({
    example: true,
    default: false,
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  isDefault?: boolean;
}
