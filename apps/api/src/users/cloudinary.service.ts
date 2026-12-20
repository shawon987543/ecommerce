import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary } from 'cloudinary';
import { Readable } from 'node:stream';

@Injectable()
export class CloudinaryService {
  private readonly logger = new Logger(CloudinaryService.name);

  constructor(private readonly configService: ConfigService) {
    this.logger.log(
      `Cloudinary config check: cloud_name=${this.configService.get<string>('CLOUDINARY_CLOUD_NAME') ? 'SET' : 'MISSING'}, api_key=${this.configService.get<string>('CLOUDINARY_API_KEY') ? 'SET' : 'MISSING'}, api_secret=${this.configService.get<string>('CLOUDINARY_API_SECRET') ? 'SET' : 'MISSING'}`,
    );

    cloudinary.config({
      cloud_name: this.configService.getOrThrow<string>(
        'CLOUDINARY_CLOUD_NAME',
      ),
      api_key: this.configService.getOrThrow<string>('CLOUDINARY_API_KEY'),
      api_secret: this.configService.getOrThrow<string>(
        'CLOUDINARY_API_SECRET',
      ),
      secure: true,
    });
  }

  private logUploadError(error: unknown): void {
    const details =
      error && typeof error === 'object'
        ? (error as {
            message?: string;
            http_code?: number;
            name?: string;
            error?: {
              message?: string;
              http_code?: number;
            };
            response?: {
              headers?: Record<string, unknown>;
            };
          })
        : undefined;

    const headers = details?.response?.headers ?? {};

    const cloudinaryErrorHeader = Object.entries(headers).find(
      ([key]) => key.toLowerCase() === 'x-cld-error',
    )?.[1];

    this.logger.error(
      JSON.stringify({
        message: details?.message ?? String(error),
        statusCode: details?.http_code ?? details?.error?.http_code,
        errorName: details?.name,
        nestedError: details?.error?.message,
        cloudinaryError: cloudinaryErrorHeader,
      }),
    );
  }

  async uploadProfileImage(
    buffer: Buffer,
  ): Promise<{ secureUrl: string; publicId: string }> {
    return new Promise((resolve, reject) => {
      let settled = false;

      const rejectUpload = (error: unknown): void => {
        if (settled) {
          return;
        }

        settled = true;
        this.logUploadError(error);

        reject(
          new InternalServerErrorException('Profile image upload failed.'),
        );
      };

      const uploadStream = cloudinary.uploader.upload_stream(
        {
          folder: 'voltique/profiles',
          resource_type: 'image',
          allowed_formats: ['jpg', 'png', 'webp'],
          transformation: [
            {
              width: 512,
              height: 512,
              crop: 'limit',
              quality: 'auto',
              fetch_format: 'auto',
            },
          ],
        },
        (error, result) => {
          if (error) {
            rejectUpload(error);
            return;
          }

          if (!result?.secure_url || !result.public_id) {
            if (!settled) {
              settled = true;
              this.logger.error(
                'Cloudinary upload completed without a secure URL or public ID.',
              );
              reject(
                new InternalServerErrorException(
                  'Profile image upload failed.',
                ),
              );
            }
            return;
          }

          if (settled) {
            return;
          }

          settled = true;

          resolve({
            secureUrl: result.secure_url,
            publicId: result.public_id,
          });
        },
      );

      uploadStream.on('error', rejectUpload);

      const readable = Readable.from([buffer]);

      readable.on('error', (error) => {
        rejectUpload(error);
        uploadStream.destroy();
      });

      readable.pipe(uploadStream);
    });
  }

  async uploadProductImage(
    buffer: Buffer,
    productId: string,
  ): Promise<{ secureUrl: string; publicId: string }> {
    return new Promise((resolve, reject) => {
      let settled = false;

      const rejectUpload = (error: unknown): void => {
        if (settled) {
          return;
        }

        settled = true;
        this.logUploadError(error);

        reject(
          new InternalServerErrorException('Product image upload failed.'),
        );
      };

      const uploadStream = cloudinary.uploader.upload_stream(
        {
          folder: `voltique/products/${productId}`,
          resource_type: 'image',
          allowed_formats: ['jpg', 'png', 'webp'],
          transformation: [
            {
              width: 1600,
              height: 1600,
              crop: 'limit',
              quality: 'auto',
              fetch_format: 'auto',
            },
          ],
        },
        (error, result) => {
          if (error) {
            rejectUpload(error);
            return;
          }

          if (!result?.secure_url || !result.public_id) {
            if (!settled) {
              settled = true;
              this.logger.error(
                'Product image upload completed without a secure URL or public ID.',
              );
              reject(
                new InternalServerErrorException(
                  'Product image upload failed.',
                ),
              );
            }
            return;
          }

          if (settled) {
            return;
          }

          settled = true;

          resolve({
            secureUrl: result.secure_url,
            publicId: result.public_id,
          });
        },
      );

      uploadStream.on('error', rejectUpload);

      const readable = Readable.from([buffer]);

      readable.on('error', (error) => {
        rejectUpload(error);
        uploadStream.destroy();
      });

      readable.pipe(uploadStream);
    });
  }

  async deleteImage(publicId: string): Promise<void> {
    let result: { result: string };

    try {
      result = await cloudinary.uploader.destroy(publicId, {
        resource_type: 'image',
        invalidate: true,
      });
    } catch {
      throw new InternalServerErrorException('Profile image deletion failed.');
    }

    // Already deleted assets are treated as successful cleanup.
    if (result.result === 'ok' || result.result === 'not found') {
      return;
    }

    throw new InternalServerErrorException('Profile image deletion failed.');
  }
}
