import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { Brand } from '../entities/brand.entity.js';
import { CreateBrandDto } from '../dto/create-brand.dto.js';
import { UpdateBrandDto } from '../dto/update-brand.dto.js';

@Injectable()
export class BrandsService {
  constructor(
    @InjectRepository(Brand)
    private readonly brandRepository: Repository<Brand>,
  ) {}

  private generateSlug(value: string): string {
    return value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  private async ensureUniqueSlug(
    slug: string,
    excludeId?: string,
  ): Promise<void> {
    const existingBrand = await this.brandRepository.findOne({
      where: { slug },
    });

    if (existingBrand && existingBrand.id !== excludeId) {
      throw new ConflictException('A brand with this slug already exists.');
    }
  }

  private async saveBrand(brand: Brand): Promise<Brand> {
    try {
      return await this.brandRepository.save(brand);
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error as QueryFailedError & { driverError?: { code?: string } })
          .driverError?.code === '23505'
      ) {
        throw new ConflictException('A brand with this slug already exists.');
      }

      throw error;
    }
  }

  async create(dto: CreateBrandDto): Promise<Brand> {
    const name = dto.name.trim();

    if (!name) {
      throw new ConflictException('Brand name cannot be empty.');
    }

    const slug = dto.slug?.trim() || this.generateSlug(name);

    if (!slug) {
      throw new ConflictException('A valid slug could not be generated.');
    }

    await this.ensureUniqueSlug(slug);

    const brand = this.brandRepository.create({
      name,
      slug,
      description: dto.description?.trim() || null,
      logoUrl: dto.logoUrl?.trim() || null,
      isActive: dto.isActive ?? true,
    });

    return this.saveBrand(brand);
  }

  async findAll(): Promise<Brand[]> {
    return this.brandRepository.find({
      where: { isActive: true },
      order: { name: 'ASC' },
    });
  }

  async findAllForAdmin(): Promise<Brand[]> {
    return this.brandRepository.find({
      order: { name: 'ASC' },
    });
  }

  async findOne(id: string): Promise<Brand> {
    const brand = await this.brandRepository.findOne({
      where: { id, isActive: true },
    });

    if (!brand) {
      throw new NotFoundException('Brand not found.');
    }

    return brand;
  }

  async update(id: string, dto: UpdateBrandDto): Promise<Brand> {
    const brand = await this.brandRepository.findOne({
      where: { id },
    });

    if (!brand) {
      throw new NotFoundException('Brand not found.');
    }

    if (dto.name !== undefined) {
      const name = dto.name.trim();

      if (!name) {
        throw new ConflictException('Brand name cannot be empty.');
      }

      brand.name = name;
    }

    if (dto.slug !== undefined) {
      const slug = dto.slug.trim();

      if (!slug) {
        throw new ConflictException('Brand slug cannot be empty.');
      }

      await this.ensureUniqueSlug(slug, id);
      brand.slug = slug;
    }

    if (dto.description !== undefined) {
      brand.description = dto.description?.trim() || null;
    }

    if (dto.logoUrl !== undefined) {
      brand.logoUrl = dto.logoUrl?.trim() || null;
    }

    if (dto.isActive !== undefined) {
      brand.isActive = dto.isActive;
    }

    return this.saveBrand(brand);
  }

  async remove(id: string): Promise<{ message: string }> {
    const brand = await this.brandRepository.findOne({
      where: { id },
    });

    if (!brand) {
      throw new NotFoundException('Brand not found.');
    }

    await this.brandRepository.remove(brand);

    return { message: 'Brand deleted successfully.' };
  }
}
