import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length, Matches } from 'class-validator';

export class VerifyEmailDto {
  @ApiProperty({
    example: 'a'.repeat(64),
    description: '64-character hexadecimal email verification token.',
    minLength: 64,
    maxLength: 64,
    pattern: '^[a-fA-F0-9]{64}$',
  })
  @IsString()
  @Length(64, 64)
  @Matches(/^[a-fA-F0-9]{64}$/)
  token: string;
}
