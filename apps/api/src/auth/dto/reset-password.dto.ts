import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length, Matches } from 'class-validator';

export class ResetPasswordDto {
  @ApiProperty({
    example: 'a'.repeat(64),
    description: '64-character lowercase hexadecimal password reset token.',
    minLength: 64,
    maxLength: 64,
    pattern: '^[a-f0-9]{64}$',
  })
  @IsString()
  @Length(64, 64)
  @Matches(/^[a-f0-9]{64}$/)
  token: string;

  @ApiProperty({
    example: 'NewStrongPassword123',
    description: 'New account password. Must contain 8–128 characters.',
    minLength: 8,
    maxLength: 128,
    format: 'password',
  })
  @IsString()
  @Length(8, 128)
  newPassword: string;
}
