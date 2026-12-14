import { Body, Controller, Get, Patch, Req, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { UserRole } from '@packages/shared';

import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import type { AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';

import { UpdateProfileDto } from './dto/update-profile.dto.js';
import { UsersService } from './users.service.js';

@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'List all users (ADMIN only)' })
  @ApiResponse({
    status: 200,
    description: 'Successfully retrieved all users.',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized. A valid access token is required.',
  })
  @ApiForbiddenResponse({
    description: 'Forbidden. Only administrators can access this endpoint.',
  })
  findAll() {
    return this.usersService.findAll();
  }

  @Get('me/profile')
  @Roles(UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Get the authenticated customer profile' })
  @ApiResponse({
    status: 200,
    description: 'Customer account and profile returned successfully.',
  })
  @ApiResponse({
    status: 401,
    description: 'Authentication is required.',
  })
  @ApiForbiddenResponse({
    description: 'Only customers can access this endpoint.',
  })
  getMyProfile(@Req() request: AuthenticatedRequest) {
    return this.usersService.getMyProfile(request.user.id);
  }

  @Patch('me/profile')
  @Roles(UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Update the authenticated customer profile' })
  @ApiResponse({
    status: 200,
    description: 'Customer profile updated successfully.',
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid profile data.',
  })
  @ApiForbiddenResponse({
    description: 'Only customers can update this profile.',
  })
  updateMyProfile(
    @Req() request: AuthenticatedRequest,
    @Body() dto: UpdateProfileDto,
  ) {
    return this.usersService.updateMyProfile(request.user.id, dto);
  }
}
