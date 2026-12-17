import { v2 as cloudinary } from 'cloudinary';
import { CloudinaryService } from './cloudinary.service.js';
import { PassThrough } from 'node:stream';
import { InternalServerErrorException } from '@nestjs/common';

vi.mock('cloudinary', () => ({
  v2: {
    config: vi.fn(),
    uploader: {
      destroy: vi.fn(),
      upload_stream: vi.fn(),
    },
  },
}));

describe('CloudinaryService uploadProfileImage', () => {
  let service: CloudinaryService;

  beforeEach(() => {
    vi.clearAllMocks();

    const values: Record<string, string> = {
      CLOUDINARY_CLOUD_NAME: 'test-cloud',
      CLOUDINARY_API_KEY: 'test-api-key',
      CLOUDINARY_API_SECRET: 'test-api-secret',
    };

    const configService = {
      get: vi.fn((key: string) => values[key]),
      getOrThrow: vi.fn((key: string) => {
        const value = values[key];

        if (!value) {
          throw new Error(`Missing configuration: ${key}`);
        }

        return value;
      }),
    };

    service = new CloudinaryService(configService as never);
  });

  it('uploads an image and returns its secure URL and public ID', async () => {
    const uploadStream = new PassThrough();

    let uploadCallback:
      | ((
          error: Error | null,
          result?: {
            secure_url?: string;
            public_id?: string;
          },
        ) => void)
      | undefined;

    vi.mocked(cloudinary.uploader.upload_stream).mockImplementation(((
      _options: unknown,
      callback: typeof uploadCallback,
    ) => {
      uploadCallback = callback;
      return uploadStream;
    }) as never);

    const buffer = Buffer.from('test-image');

    const uploadPromise = service.uploadProfileImage(buffer);

    uploadCallback?.(null, {
      secure_url: 'https://res.cloudinary.com/test/image/upload/profile.jpg',
      public_id: 'voltique/profiles/profile',
    });

    await expect(uploadPromise).resolves.toEqual({
      secureUrl: 'https://res.cloudinary.com/test/image/upload/profile.jpg',
      publicId: 'voltique/profiles/profile',
    });

    expect(cloudinary.uploader.upload_stream).toHaveBeenCalledWith(
      expect.objectContaining({
        folder: 'voltique/profiles',
        resource_type: 'image',
        allowed_formats: ['jpg', 'png', 'webp'],
      }),
      expect.any(Function),
    );
  });

  it('rejects when the Cloudinary upload stream emits an error', async () => {
    const uploadStream = new PassThrough();

    vi.mocked(cloudinary.uploader.upload_stream).mockReturnValue(
      uploadStream as never,
    );

    const uploadPromise = service.uploadProfileImage(Buffer.from('test-image'));

    uploadStream.destroy(new Error('Cloudinary stream failed'));

    await expect(uploadPromise).rejects.toBeInstanceOf(
      InternalServerErrorException,
    );
  });

  it('rejects when Cloudinary callback returns an error', async () => {
    const uploadStream = new PassThrough();

    let uploadCallback:
      | ((
          error: Error | null,
          result?: {
            secure_url?: string;
            public_id?: string;
          },
        ) => void)
      | undefined;

    vi.mocked(cloudinary.uploader.upload_stream).mockImplementation(((
      _options: unknown,
      callback: typeof uploadCallback,
    ) => {
      uploadCallback = callback;
      return uploadStream;
    }) as never);

    const uploadPromise = service.uploadProfileImage(Buffer.from('test-image'));

    uploadCallback?.(new Error('Cloudinary API failed'));

    await expect(uploadPromise).rejects.toBeInstanceOf(
      InternalServerErrorException,
    );
  });

  it('rejects when Cloudinary returns an incomplete upload result', async () => {
    const uploadStream = new PassThrough();

    let uploadCallback:
      | ((
          error: Error | null,
          result?: {
            secure_url?: string;
            public_id?: string;
          },
        ) => void)
      | undefined;

    vi.mocked(cloudinary.uploader.upload_stream).mockImplementation(((
      _options: unknown,
      callback: typeof uploadCallback,
    ) => {
      uploadCallback = callback;
      return uploadStream;
    }) as never);

    const uploadPromise = service.uploadProfileImage(Buffer.from('test-image'));

    uploadCallback?.(null, {
      secure_url: 'https://res.cloudinary.com/test/image/upload/profile.jpg',
    });

    await expect(uploadPromise).rejects.toBeInstanceOf(
      InternalServerErrorException,
    );
  });
});

describe('CloudinaryService deleteImage', () => {
  let service: CloudinaryService;

  const publicId = 'voltique/profiles/test-image';

  beforeEach(() => {
    vi.clearAllMocks();

    const values: Record<string, string> = {
      CLOUDINARY_CLOUD_NAME: 'test-cloud',
      CLOUDINARY_API_KEY: 'test-api-key',
      CLOUDINARY_API_SECRET: 'test-api-secret',
    };

    const configService = {
      get: vi.fn((key: string) => values[key]),
      getOrThrow: vi.fn((key: string) => {
        const value = values[key];

        if (!value) {
          throw new Error(`Missing configuration: ${key}`);
        }

        return value;
      }),
    };

    service = new CloudinaryService(configService as never);
  });

  it('deletes an image successfully', async () => {
    vi.mocked(cloudinary.uploader.destroy).mockResolvedValue({
      result: 'ok',
    } as never);

    await expect(service.deleteImage(publicId)).resolves.toBeUndefined();

    expect(cloudinary.uploader.destroy).toHaveBeenCalledWith(publicId, {
      resource_type: 'image',
      invalidate: true,
    });
  });

  it('treats an already deleted image as successful cleanup', async () => {
    vi.mocked(cloudinary.uploader.destroy).mockResolvedValue({
      result: 'not found',
    } as never);

    await expect(service.deleteImage(publicId)).resolves.toBeUndefined();
  });

  it('throws when Cloudinary returns an unexpected result', async () => {
    vi.mocked(cloudinary.uploader.destroy).mockResolvedValue({
      result: 'error',
    } as never);

    await expect(service.deleteImage(publicId)).rejects.toBeInstanceOf(
      InternalServerErrorException,
    );
  });

  it('throws when Cloudinary API request fails', async () => {
    vi.mocked(cloudinary.uploader.destroy).mockRejectedValue(
      new Error('Cloudinary API request failed'),
    );

    await expect(service.deleteImage(publicId)).rejects.toBeInstanceOf(
      InternalServerErrorException,
    );
  });
});
