import {
  BadRequestException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { fileTypeFromBuffer } from 'file-type';
import { UsersService } from './users.service.js';

vi.mock('file-type', () => ({
  fileTypeFromBuffer: vi.fn(),
}));

describe('UsersService updateProfileImage', () => {
  const userId = 'user-123';

  const uploadedImage = {
    secureUrl: 'https://res.cloudinary.com/test/image/upload/new-image.jpg',
    publicId: 'voltique/profiles/new-image',
  };

  const existingProfile = {
    userId,
    firstName: 'Test',
    lastName: 'Customer',
    phoneNumber: null,
    profileImageUrl: 'https://example.com/old-image.jpg',
    profileImagePublicId: 'voltique/profiles/old-image',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const user = {
    id: userId,
    email: 'customer@example.com',
    role: 'CUSTOMER',
    status: 'ACTIVE',
    emailVerifiedAt: new Date(),
    createdAt: new Date(),
  };

  const validFile = {
    buffer: Buffer.from('test-image-buffer'),
    mimetype: 'image/jpeg',
  } as Express.Multer.File;

  let service: UsersService;
  let userRepository: {
    findOne: ReturnType<typeof vi.fn>;
  };
  let profileRepository: {
    findOne: ReturnType<typeof vi.fn>;
  };
  let cloudinaryService: {
    uploadProfileImage: ReturnType<typeof vi.fn>;
    deleteImage: ReturnType<typeof vi.fn>;
  };
  let dataSource: {
    transaction: ReturnType<typeof vi.fn>;
  };
  let transactionalProfileRepository: {
    createQueryBuilder: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
  };
  let queryBuilder: {
    setLock: ReturnType<typeof vi.fn>;
    where: ReturnType<typeof vi.fn>;
    getOne: ReturnType<typeof vi.fn>;
  };
  let transactionCommitted: boolean;

  beforeEach(() => {
    vi.clearAllMocks();

    transactionCommitted = false;

    vi.mocked(fileTypeFromBuffer).mockResolvedValue({
      ext: 'jpg',
      mime: 'image/jpeg',
    } as Awaited<ReturnType<typeof fileTypeFromBuffer>>);

    userRepository = {
      findOne: vi.fn().mockResolvedValue(user),
    };

    profileRepository = {
      findOne: vi.fn().mockResolvedValue(existingProfile),
    };

    cloudinaryService = {
      uploadProfileImage: vi.fn().mockResolvedValue(uploadedImage),
      deleteImage: vi.fn().mockResolvedValue(undefined),
    };

    queryBuilder = {
      setLock: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      getOne: vi.fn().mockResolvedValue({ ...existingProfile }),
    };

    transactionalProfileRepository = {
      createQueryBuilder: vi.fn().mockReturnValue(queryBuilder),
      save: vi.fn().mockImplementation(async (profile) => profile),
    };

    const manager = {
      getRepository: vi.fn().mockReturnValue(transactionalProfileRepository),
    };

    dataSource = {
      transaction: vi.fn(async (callback) => {
        const result = await callback(manager);
        transactionCommitted = true;
        return result;
      }),
    };

    service = new UsersService(
      userRepository as never,
      profileRepository as never,
      cloudinaryService as never,
      {} as never,
      dataSource as never,
      {} as never,
    );
  });

  it('uploads a new image and saves its URL and public ID', async () => {
    profileRepository.findOne.mockResolvedValue({
      ...existingProfile,
      profileImageUrl: uploadedImage.secureUrl,
      profileImagePublicId: uploadedImage.publicId,
    });

    const result = await service.updateProfileImage(userId, validFile);

    expect(dataSource.transaction).toHaveBeenCalledTimes(1);
    expect(queryBuilder.setLock).toHaveBeenCalledWith('pessimistic_write');

    expect(cloudinaryService.uploadProfileImage).toHaveBeenCalledWith(
      validFile.buffer,
    );

    expect(transactionalProfileRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        profileImageUrl: uploadedImage.secureUrl,
        profileImagePublicId: uploadedImage.publicId,
      }),
    );

    expect(cloudinaryService.deleteImage).toHaveBeenCalledWith(
      existingProfile.profileImagePublicId,
    );

    expect(transactionCommitted).toBe(true);
    expect(result.profile.profileImageUrl).toBe(uploadedImage.secureUrl);
  });

  it('rejects an invalid image before uploading', async () => {
    vi.mocked(fileTypeFromBuffer).mockResolvedValue({
      ext: 'png',
      mime: 'image/png',
    } as Awaited<ReturnType<typeof fileTypeFromBuffer>>);

    await expect(
      service.updateProfileImage(userId, validFile),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(dataSource.transaction).not.toHaveBeenCalled();
    expect(cloudinaryService.uploadProfileImage).not.toHaveBeenCalled();
  });

  it('rejects when the user profile does not exist', async () => {
    queryBuilder.getOne.mockResolvedValue(null);

    await expect(
      service.updateProfileImage(userId, validFile),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(cloudinaryService.uploadProfileImage).not.toHaveBeenCalled();
    expect(cloudinaryService.deleteImage).not.toHaveBeenCalled();
  });

  it('deletes the newly uploaded image when database saving fails', async () => {
    transactionalProfileRepository.save.mockRejectedValue(
      new Error('Database save failed'),
    );

    await expect(
      service.updateProfileImage(userId, validFile),
    ).rejects.toBeInstanceOf(InternalServerErrorException);

    expect(cloudinaryService.uploadProfileImage).toHaveBeenCalledTimes(1);

    expect(cloudinaryService.deleteImage).toHaveBeenCalledWith(
      uploadedImage.publicId,
    );

    expect(transactionCommitted).toBe(false);
  });

  it('deletes the previous image only after the transaction commits', async () => {
    cloudinaryService.deleteImage.mockImplementation(async () => {
      expect(transactionCommitted).toBe(true);
    });

    await service.updateProfileImage(userId, validFile);

    expect(cloudinaryService.deleteImage).toHaveBeenCalledWith(
      existingProfile.profileImagePublicId,
    );
  });

  it('keeps the successful update when deleting the previous image fails', async () => {
    cloudinaryService.deleteImage.mockRejectedValue(
      new Error('Cloudinary deletion failed'),
    );

    await expect(
      service.updateProfileImage(userId, validFile),
    ).resolves.toBeDefined();

    expect(transactionCommitted).toBe(true);
    expect(transactionalProfileRepository.save).toHaveBeenCalledTimes(1);
  });

  it('does not delete an old image when no previous public ID exists', async () => {
    queryBuilder.getOne.mockResolvedValue({
      ...existingProfile,
      profileImagePublicId: null,
    });

    await service.updateProfileImage(userId, validFile);

    expect(cloudinaryService.deleteImage).not.toHaveBeenCalled();
  });
});
