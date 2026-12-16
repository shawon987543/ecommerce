import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, QueryFailedError, Repository } from 'typeorm';

import { Category } from '../entities/category.entity.js';
import { CreateCategoryDto } from '../dto/create-category.dto.js';
import { UpdateCategoryDto } from '../dto/update-category.dto.js';

@Injectable()
export class CategoriesService {
  constructor(
    @InjectRepository(Category)
    private readonly categoryRepository: Repository<Category>,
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
    const existing = await this.categoryRepository.findOneBy({ slug });

    if (existing && existing.id !== excludeId) {
      throw new ConflictException('A category with this slug already exists.');
    }
  }

  private async saveCategory(category: Category): Promise<Category> {
    try {
      return await this.categoryRepository.save(category);
    } catch (error) {
      if (error instanceof QueryFailedError) {
        const driverError = error.driverError as {
          code?: string;
        };

        if (driverError.code === '23505') {
          throw new ConflictException(
            'A category with this slug already exists.',
          );
        }
      }

      throw error;
    }
  }

  private async ensureParentIsValid(
    parentId: string | null | undefined,
    categoryId?: string,
  ): Promise<void> {
    if (!parentId) {
      return;
    }

    if (parentId === categoryId) {
      throw new BadRequestException('A category cannot be its own parent.');
    }

    let parent = await this.categoryRepository.findOneBy({
      id: parentId,
    });

    if (!parent) {
      throw new NotFoundException('Parent category not found.');
    }

    const visited = new Set<string>();

    while (parent) {
      if (parent.id === categoryId) {
        throw new BadRequestException(
          'This parent would create a circular category hierarchy.',
        );
      }

      if (visited.has(parent.id)) {
        throw new BadRequestException(
          'The existing category hierarchy contains a circular reference.',
        );
      }

      visited.add(parent.id);

      if (!parent.parentId) {
        break;
      }

      const nextParent = await this.categoryRepository.findOneBy({
        id: parent.parentId,
      });

      if (!nextParent) {
        break;
      }

      parent = nextParent;
    }
  }

  async create(dto: CreateCategoryDto): Promise<Category> {
    const name = dto.name.trim();

    if (!name) {
      throw new BadRequestException('Category name cannot be empty.');
    }

    const slug = dto.slug?.trim() || this.generateSlug(name);

    if (!slug) {
      throw new BadRequestException(
        'A valid slug could not be generated from the category name.',
      );
    }

    await this.ensureUniqueSlug(slug);
    await this.ensureParentIsValid(dto.parentId);

    const category = this.categoryRepository.create({
      name,
      slug,
      description: dto.description ?? null,
      parentId: dto.parentId ?? null,
      isActive: dto.isActive ?? true,
    });

    return this.saveCategory(category);
  }

  async findAll(): Promise<Category[]> {
    const visibleCategories: Array<{ id: string }> = await this
      .categoryRepository.query(`
      WITH RECURSIVE visible_categories AS (
        SELECT
          category.id
        FROM "category" AS category
        WHERE
          category."parentId" IS NULL
          AND category."isActive" = TRUE

        UNION

        SELECT
          child.id
        FROM "category" AS child
        INNER JOIN visible_categories AS parent
          ON child."parentId" = parent.id
        WHERE child."isActive" = TRUE
      )
      SELECT id
      FROM visible_categories
    `);

    if (visibleCategories.length === 0) {
      return [];
    }

    return this.categoryRepository.find({
      where: {
        id: In(visibleCategories.map(({ id }) => id)),
      },
      order: {
        name: 'ASC',
      },
    });
  }

  async findAllForAdmin(): Promise<Category[]> {
    return this.categoryRepository.find({
      relations: { parent: true },
      order: { name: 'ASC' },
    });
  }

  async findOne(id: string): Promise<Category> {
    const category = await this.categoryRepository.findOne({
      where: {
        id,
        isActive: true,
      },
      relations: {
        parent: true,
      },
    });

    if (!category) {
      throw new NotFoundException('Category not found.');
    }

    return category;
  }

  async update(id: string, dto: UpdateCategoryDto): Promise<Category> {
    const category = await this.categoryRepository.findOneBy({ id });

    if (!category) {
      throw new NotFoundException('Category not found.');
    }

    if (dto.slug !== undefined) {
      const slug = dto.slug.trim();

      if (!slug) {
        throw new BadRequestException('Category slug cannot be empty.');
      }

      await this.ensureUniqueSlug(slug, id);
      category.slug = slug;
    }

    if (dto.parentId !== undefined) {
      await this.ensureParentIsValid(dto.parentId, id);
      category.parentId = dto.parentId;
    }

    if (dto.name !== undefined) {
      const name = dto.name.trim();

      if (!name) {
        throw new BadRequestException('Category name cannot be empty.');
      }

      category.name = name;
    }

    if (dto.description !== undefined) {
      category.description = dto.description;
    }

    if (dto.isActive !== undefined) {
      category.isActive = dto.isActive;
    }

    return this.saveCategory(category);
  }

  async remove(id: string): Promise<{ message: string }> {
    const category = await this.categoryRepository.findOneBy({ id });

    if (!category) {
      throw new NotFoundException('Category not found.');
    }

    const childCount = await this.categoryRepository.count({
      where: {
        parentId: id,
      },
    });

    if (childCount > 0) {
      throw new BadRequestException(
        'Cannot delete a category that has child categories.',
      );
    }

    await this.categoryRepository.remove(category);

    return {
      message: 'Category deleted successfully.',
    };
  }
}
