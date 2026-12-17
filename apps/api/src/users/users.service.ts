import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { fileTypeFromBuffer } from 'file-type';
import { DataSource, Repository, EntityManager, In } from 'typeorm';

import { UserAccount } from '../database/entities/user-account.entity.js';
import { UserProfile } from '../database/entities/user-profile.entity.js';

import { CloudinaryService } from './cloudinary.service.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';

import { AddressLabel, UserRole, UserStatus } from '@packages/shared';

import { UserAddress } from '../database/entities/user-address.entity.js';
import { CreateUserAddressDto } from './dto/create-user-address.dto.js';
import { UpdateUserAddressDto } from './dto/update-user-address.dto.js';

import { RefreshToken } from '../database/entities/refresh-token.entity.js';

const ALLOWED_IMAGE_TYPES = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
} as const;

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);
  constructor(
    @InjectRepository(UserAccount)
    private readonly userRepository: Repository<UserAccount>,

    @InjectRepository(UserProfile)
    private readonly profileRepository: Repository<UserProfile>,

    private readonly cloudinaryService: CloudinaryService,

    @InjectRepository(UserAddress)
    private readonly addressRepository: Repository<UserAddress>,

    private readonly dataSource: DataSource,

    @InjectRepository(RefreshToken)
    private readonly refreshTokenRepository: Repository<RefreshToken>,
  ) {}

  private async lockUserAccount(
    manager: EntityManager,
    userId: string,
  ): Promise<void> {
    const user = await manager
      .getRepository(UserAccount)
      .createQueryBuilder('user')
      .setLock('pessimistic_write')
      .where('user.id = :userId', { userId })
      .getOne();

    if (!user) {
      throw new NotFoundException('User account not found.');
    }
  }

  async findAll() {
    const users = await this.userRepository.find({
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

    if (users.length === 0) {
      return [];
    }

    const profiles = await this.profileRepository.find({
      where: {
        userId: In(users.map((user) => user.id)),
      },
      select: {
        userId: true,
        firstName: true,
        lastName: true,
        profileImageUrl: true,
      },
    });

    const profileMap = new Map(
      profiles.map((profile) => [profile.userId, profile]),
    );

    return users.map((user) => {
      const profile = profileMap.get(user.id);

      return {
        id: user.id,
        email: user.email,
        role: user.role,
        status: user.status,
        emailVerifiedAt: user.emailVerifiedAt,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
        profile: profile
          ? {
              firstName: profile.firstName,
              lastName: profile.lastName,
              profileImageUrl: profile.profileImageUrl,
            }
          : null,
      };
    });
  }

  async updateCustomerStatus(
    adminId: string,
    customerId: string,
    status: UserStatus.ACTIVE | UserStatus.SUSPENDED,
  ) {
    if (adminId === customerId) {
      throw new BadRequestException(
        'You cannot change your own account status.',
      );
    }

    return this.dataSource.transaction(async (manager) => {
      // Lock the customer account first.
      const customer = await manager.getRepository(UserAccount).findOne({
        where: { id: customerId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!customer) {
        throw new NotFoundException('Customer account not found.');
      }

      if (customer.role !== UserRole.CUSTOMER) {
        throw new BadRequestException('Only customer accounts can be updated.');
      }

      if (customer.status === UserStatus.PENDING_VERIFICATION) {
        throw new BadRequestException(
          'Unverified accounts cannot have their status changed.',
        );
      }

      if (customer.status === status) {
        return {
          id: customer.id,
          email: customer.email,
          role: customer.role,
          status: customer.status,
          emailVerifiedAt: customer.emailVerifiedAt,
          createdAt: customer.createdAt,
          updatedAt: customer.updatedAt,
        };
      }

      customer.status = status;
      customer.authVersion += 1;

      await manager.getRepository(UserAccount).save(customer);

      if (status === UserStatus.SUSPENDED) {
        await manager
          .getRepository(RefreshToken)
          .createQueryBuilder()
          .update(RefreshToken)
          .set({ revokedAt: new Date() })
          .where('"userId" = :customerId', { customerId })
          .andWhere('"revokedAt" IS NULL')
          .execute();
      }

      return {
        id: customer.id,
        email: customer.email,
        role: customer.role,
        status: customer.status,
        emailVerifiedAt: customer.emailVerifiedAt,
        createdAt: customer.createdAt,
        updatedAt: customer.updatedAt,
      };
    });
  }

  async getMyAddresses(userId: string) {
    return this.addressRepository.find({
      where: { userId },
      order: {
        isDefault: 'DESC',
        createdAt: 'ASC',
      },
    });
  }

  async createMyAddress(userId: string, dto: CreateUserAddressDto) {
    return this.dataSource.transaction(async (manager) => {
      await this.lockUserAccount(manager, userId);
      const repository = manager.getRepository(UserAddress);

      const addressCount = await repository.count({
        where: { userId },
      });

      const shouldBeDefault = addressCount === 0 || dto.isDefault === true;

      if (shouldBeDefault) {
        await repository.update(
          { userId, isDefault: true },
          { isDefault: false },
        );
      }

      const address = repository.create({
        userId,
        label: dto.label ?? AddressLabel.HOME,
        recipientName: dto.recipientName,
        phoneNumber: dto.phoneNumber,
        addressLine1: dto.addressLine1,
        addressLine2: dto.addressLine2 ?? null,
        city: dto.city,
        state: dto.state ?? null,
        postalCode: dto.postalCode,
        country: dto.country,
        isDefault: shouldBeDefault,
      });

      return repository.save(address);
    });
  }

  async updateMyAddress(
    userId: string,
    addressId: string,
    dto: UpdateUserAddressDto,
  ) {
    return this.dataSource.transaction(async (manager) => {
      await this.lockUserAccount(manager, userId);
      const repository = manager.getRepository(UserAddress);

      const address = await repository.findOne({
        where: {
          id: addressId,
          userId,
        },
      });

      if (!address) {
        throw new NotFoundException('Address not found.');
      }

      Object.assign(address, dto);

      return repository.save(address);
    });
  }

  async setDefaultAddress(userId: string, addressId: string) {
    return this.dataSource.transaction(async (manager) => {
      await this.lockUserAccount(manager, userId);
      const repository = manager.getRepository(UserAddress);

      const address = await repository.findOne({
        where: {
          id: addressId,
          userId,
        },
      });

      if (!address) {
        throw new NotFoundException('Address not found.');
      }

      if (address.isDefault) {
        return address;
      }

      await repository.update(
        { userId, isDefault: true },
        { isDefault: false },
      );

      address.isDefault = true;

      return repository.save(address);
    });
  }

  // Address Method

  async deleteMyAddress(userId: string, addressId: string) {
    return this.dataSource.transaction(async (manager) => {
      await this.lockUserAccount(manager, userId);
      const repository = manager.getRepository(UserAddress);

      const address = await repository.findOne({
        where: {
          id: addressId,
          userId,
        },
      });

      if (!address) {
        throw new NotFoundException('Address not found.');
      }

      const wasDefault = address.isDefault;

      await repository.remove(address);

      if (wasDefault) {
        const nextDefault = await repository.findOne({
          where: { userId },
          order: { createdAt: 'ASC' },
        });

        if (nextDefault) {
          nextDefault.isDefault = true;
          await repository.save(nextDefault);
        }
      }

      return { message: 'Address deleted successfully.' };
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
      id: user.id,
      email: user.email,
      role: user.role,
      status: user.status,
      emailVerifiedAt: user.emailVerifiedAt,
      createdAt: user.createdAt,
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

    const uploadedImage: {
      current: {
        secureUrl: string;
        publicId: string;
      } | null;
    } = { current: null };

    let previousPublicId: string | null = null;

    try {
      await this.dataSource.transaction(async (manager) => {
        const profileRepository = manager.getRepository(UserProfile);

        const profile = await profileRepository
          .createQueryBuilder('profile')
          .setLock('pessimistic_write')
          .where('profile.userId = :userId', { userId })
          .getOne();

        if (!profile) {
          throw new NotFoundException('User profile not found.');
        }

        previousPublicId = profile.profileImagePublicId;

        const uploaded = await this.cloudinaryService.uploadProfileImage(
          file.buffer,
        );
        uploadedImage.current = uploaded;

        profile.profileImageUrl = uploaded.secureUrl;
        profile.profileImagePublicId = uploaded.publicId;

        await profileRepository.save(profile);
      });
    } catch (error) {
      if (uploadedImage.current) {
        try {
          await this.cloudinaryService.deleteImage(
            uploadedImage.current.publicId,
          );
        } catch (cleanupError) {
          this.logger.error(
            'Failed to clean up the newly uploaded profile image.',
            cleanupError instanceof Error ? cleanupError.stack : undefined,
          );
        }
      }

      if (
        error instanceof NotFoundException ||
        error instanceof InternalServerErrorException
      ) {
        throw error;
      }

      this.logger.error(
        'Failed to update the profile image.',
        error instanceof Error ? error.stack : undefined,
      );

      throw new InternalServerErrorException(
        'Failed to save the uploaded profile image.',
      );
    }

    if (
      previousPublicId &&
      uploadedImage.current &&
      previousPublicId !== uploadedImage.current.publicId
    ) {
      try {
        await this.cloudinaryService.deleteImage(previousPublicId);
      } catch (error) {
        this.logger.error(
          'Failed to delete the previous profile image.',
          error instanceof Error ? error.stack : undefined,
        );
      }
    }

    return this.getMyProfile(userId);
  }
}
