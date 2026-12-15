import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Patch,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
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
import { UserRole } from '@packages/shared';
import { memoryStorage } from 'multer';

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
