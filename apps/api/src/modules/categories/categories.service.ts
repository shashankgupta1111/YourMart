import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../core/database/prisma.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { CreateAttributeDto } from './dto/create-attribute.dto';

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(activeOnly = true) {
    return await this.prisma.vendorCategory.findMany({
      where: activeOnly ? { isActive: true } : undefined,
      include: {
        attributes: true,
        _count: { select: { shops: true } },
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
  }

  async findById(id: string) {
    const category = await this.prisma.vendorCategory.findUnique({
      where: { id },
      include: { attributes: true },
    });
    if (!category) {
      throw new NotFoundException(`Category with ID ${id} not found`);
    }
    return category;
  }

  async createCategory(dto: CreateCategoryDto) {
    const slug = dto.slug || this.slugify(dto.name);

    const existing = await this.prisma.vendorCategory.findUnique({
      where: { slug },
    });
    if (existing) {
      throw new ConflictException(`Category with slug '${slug}' already exists`);
    }

    return await this.prisma.vendorCategory.create({
      data: {
        name: dto.name,
        slug,
        iconUrl: dto.iconUrl,
        sortOrder: dto.sortOrder ?? 0,
        isActive: dto.isActive ?? true,
      },
      include: { attributes: true },
    });
  }

  async updateCategory(id: string, dto: Partial<CreateCategoryDto>) {
    await this.findById(id);

    if (dto.slug) {
      const existing = await this.prisma.vendorCategory.findFirst({
        where: { slug: dto.slug, id: { not: id } },
      });
      if (existing) {
        throw new ConflictException(`Category with slug '${dto.slug}' already exists`);
      }
    }

    return await this.prisma.vendorCategory.update({
      where: { id },
      data: dto,
      include: { attributes: true },
    });
  }

  async addAttribute(categoryId: string, dto: CreateAttributeDto) {
    await this.findById(categoryId);

    const existing = await this.prisma.categoryAttribute.findUnique({
      where: {
        categoryId_key: { categoryId, key: dto.key },
      },
    });

    if (existing) {
      throw new ConflictException(`Attribute with key '${dto.key}' already exists for this category`);
    }

    return await this.prisma.categoryAttribute.create({
      data: {
        categoryId,
        key: dto.key,
        label: dto.label,
        type: dto.type,
        isRequired: dto.isRequired ?? false,
        options: dto.options ? (dto.options as Prisma.InputJsonValue) : undefined,
      },
    });
  }

  async removeAttribute(id: string) {
    return await this.prisma.categoryAttribute.delete({
      where: { id },
    });
  }

  private slugify(text: string): string {
    return text
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, '')
      .replace(/[\s_-]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }
}
