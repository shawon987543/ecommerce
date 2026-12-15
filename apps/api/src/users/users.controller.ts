import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Patch,
  Post,
  Req,
  Delete,
  Param,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  ParseUUIDPipe,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiForbiddenResponse,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { UserRole, UserStatus } from '@packages/shared';
import { memoryStorage } from 'multer';

import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import type { AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';

import { UpdateProfileDto } from './dto/update-profile.dto.js';
import { UsersService } from './users.service.js';

import { CreateUserAddressDto } from './dto/create-user-address.dto.js';
import { UpdateUserAddressDto } from './dto/update-user-address.dto.js';

import { UpdateUserStatusDto } from './dto/update-user-status.dto.js';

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

  @Patch(':id/status')
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: 'Update a customer account status (ADMIN only)',
  })
  @ApiResponse({
    status: 200,
    description: 'Customer account status updated successfully.',
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid status or account cannot be updated.',
  })
  @ApiResponse({
    status: 404,
    description: 'Customer account not found.',
  })
  @ApiForbiddenResponse({
    description: 'Only administrators can update customer account status.',
  })
  updateCustomerStatus(
    @Req() request: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe()) customerId: string,
    @Body() dto: UpdateUserStatusDto,
  ) {
    return this.usersService.updateCustomerStatus(
      request.user.id,
      customerId,
      dto.status,
    );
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

  @Get('me/addresses')
  @Roles(UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Get the authenticated customer addresses' })
  @ApiResponse({ status: 200, description: 'Customer addresses retrieved.' })
  getMyAddresses(@Req() request: AuthenticatedRequest) {
    return this.usersService.getMyAddresses(request.user.id);
  }

  @Post('me/addresses')
  @Roles(UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Create a customer shipping address' })
  @ApiResponse({ status: 201, description: 'Address created successfully.' })
  createMyAddress(
    @Req() request: AuthenticatedRequest,
    @Body() dto: CreateUserAddressDto,
  ) {
    return this.usersService.createMyAddress(request.user.id, dto);
  }

  @Patch('me/addresses/:id')
  @Roles(UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Update a customer shipping address' })
  @ApiResponse({ status: 200, description: 'Address updated successfully.' })
  updateMyAddress(
    @Req() request: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe()) addressId: string,
    @Body() dto: UpdateUserAddressDto,
  ) {
    return this.usersService.updateMyAddress(request.user.id, addressId, dto);
  }

  @Patch('me/addresses/:id/default')
  @Roles(UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Set a customer default shipping address' })
  @ApiResponse({ status: 200, description: 'Default address updated.' })
  setDefaultAddress(
    @Req() request: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe()) addressId: string,
  ) {
    return this.usersService.setDefaultAddress(request.user.id, addressId);
  }

  @Delete('me/addresses/:id')
  @Roles(UserRole.CUSTOMER)
  @ApiOperation({ summary: 'Delete a customer shipping address' })
  @ApiResponse({ status: 200, description: 'Address deleted successfully.' })
  deleteMyAddress(
    @Req() request: AuthenticatedRequest,
    @Param('id', new ParseUUIDPipe()) addressId: string,
  ) {
    return this.usersService.deleteMyAddress(request.user.id, addressId);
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

  @Post('me/profile/image')
  @Roles(UserRole.CUSTOMER)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: {
        fileSize: 5 * 1024 * 1024,
        files: 1,
      },
      fileFilter: (_request, file, callback) => {
        const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];

        if (!allowedTypes.includes(file.mimetype)) {
          callback(
            new BadRequestException(
              'Only JPEG, PNG, and WebP images are allowed.',
            ),
            false,
          );
          return;
        }

        callback(null, true);
      },
    }),
  )
  @ApiOperation({
    summary: 'Upload the authenticated customer profile image',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: {
          type: 'string',
          format: 'binary',
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Profile image uploaded successfully.',
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid image file or file size exceeds 5 MB.',
  })
  @ApiForbiddenResponse({
    description: 'Only customers can upload a profile image.',
  })
  uploadProfileImage(
    @Req() request: AuthenticatedRequest,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (!file) {
      throw new BadRequestException('An image file is required.');
    }

    return this.usersService.updateProfileImage(request.user.id, file);
  }
}
