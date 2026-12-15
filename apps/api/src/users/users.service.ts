import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { fileTypeFromBuffer } from 'file-type';
import { Repository } from 'typeorm';

import { UserAccount } from '../database/entities/user-account.entity.js';
import { UserProfile } from '../database/entities/user-profile.entity.js';

import { CloudinaryService } from './cloudinary.service.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';

const ALLOWED_IMAGE_TYPES = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
} as const;

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(UserAccount)
    private readonly userRepository: Repository<UserAccount>,

    @InjectRepository(UserProfile)
    private readonly profileRepository: Repository<UserProfile>,

    private readonly cloudinaryService: CloudinaryService,
  ) {}

  async findAll() {
    return this.userRepository.find({
      select: {
        id: true,
        email: true,
        role: true,
        status: true,
        emailVerifiedAt: true,
        createdAt: true,
        updatedAt: true,
      },
      order: {
        createdAt: 'DESC',
      },
    });
  }

  async getMyProfile(userId: string) {
    const user = await this.userRepository.findOne({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        role: true,
        status: true,
        emailVerifiedAt: true,
        createdAt: true,
      },
    });

    if (!user) {
      throw new NotFoundException('User account not found.');
    }

    const profile = await this.profileRepository.findOne({
      where: { userId },
      select: {
        userId: true,
        firstName: true,
        lastName: true,
        phoneNumber: true,
        profileImageUrl: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!profile) {
      throw new NotFoundException('User profile not found.');
    }

    return {
      ...user,
      profile: {
        firstName: profile.firstName,
        lastName: profile.lastName,
        phoneNumber: profile.phoneNumber,
        profileImageUrl: profile.profileImageUrl,
        createdAt: profile.createdAt,
        updatedAt: profile.updatedAt,
      },
    };
  }

  async updateMyProfile(userId: string, dto: UpdateProfileDto) {
    const profile = await this.profileRepository.findOne({
      where: { userId },
    });

    if (!profile) {
      throw new NotFoundException('User profile not found.');
    }

    if (dto.firstName !== undefined) {
      profile.firstName = dto.firstName;
    }

    if (dto.lastName !== undefined) {
      profile.lastName = dto.lastName;
    }

    if (dto.phoneNumber !== undefined) {
      profile.phoneNumber = dto.phoneNumber;
    }

    await this.profileRepository.save(profile);

    return this.getMyProfile(userId);
  }

  async updateProfileImage(userId: string, file: Express.Multer.File) {
    if (!file?.buffer?.length) {
      throw new BadRequestException('An image file is required.');
    }

    const detectedType = await fileTypeFromBuffer(file.buffer);

    const expectedExtension =
      ALLOWED_IMAGE_TYPES[file.mimetype as keyof typeof ALLOWED_IMAGE_TYPES];

    if (
      !detectedType ||
      !expectedExtension ||
      detectedType.ext !== expectedExtension ||
      detectedType.mime !== file.mimetype
    ) {
      throw new BadRequestException(
        'Only valid JPEG, PNG, and WebP images are allowed.',
      );
    }

    const profile = await this.profileRepository.findOne({
      where: { userId },
    });

    if (!profile) {
      throw new NotFoundException('User profile not found.');
    }

    const uploadedImage = await this.cloudinaryService.uploadProfileImage(
      file.buffer,
    );

    try {
      profile.profileImageUrl = uploadedImage.secureUrl;
      await this.profileRepository.save(profile);
    } catch {
      try {
        await this.cloudinaryService.deleteImage(uploadedImage.publicId);
      } catch {
        // Preserve the original database error.
      }

      throw new InternalServerErrorException(
        'Failed to save the uploaded profile image.',
      );
    }

    return this.getMyProfile(userId);
  }
}
