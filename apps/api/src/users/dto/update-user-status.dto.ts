import { ApiProperty } from '@nestjs/swagger';
import { UserStatus } from '@packages/shared';
import { IsIn } from 'class-validator';

export class UpdateUserStatusDto {
  @ApiProperty({
    enum: [UserStatus.ACTIVE, UserStatus.SUSPENDED],
    example: UserStatus.SUSPENDED,
    description: 'New status for a verified customer account.',
  })
  @IsIn([UserStatus.ACTIVE, UserStatus.SUSPENDED])
  status: UserStatus.ACTIVE | UserStatus.SUSPENDED;
}
