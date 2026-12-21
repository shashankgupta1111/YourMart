import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  Logger,
  Optional,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../core/database/prisma.service';
import {
  FEATURE_FLAG_KEYS,
  FeatureFlagsService,
} from '../auth/feature-flags.service';
import { RegisterVendorDto } from './dto/register-vendor.dto';
import { UpdateVendorDto } from './dto/update-vendor.dto';
import { UploadDocumentDto } from './dto/upload-document.dto';
import { CreateStaffDto } from './dto/create-staff.dto';
import { AdminCreateVendorDto } from './dto/admin-create-vendor.dto';
import { UserRole, VerificationStatus } from '@yourmart/shared-types';

@Injectable()
export class VendorsService {
  private readonly logger = new Logger(VendorsService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly featureFlagsService?: FeatureFlagsService,
  ) {}

  /**
   * Register business details for a vendor onboarding application
   */
  async registerVendor(userId: string, dto: RegisterVendorDto) {
    const existing = await this.prisma.vendor.findUnique({
      where: { userId },
    });

    if (existing) {
      if (existing.verificationStatus === VerificationStatus.APPROVED) {
        throw new ConflictException('Vendor profile is already approved.');
      }

      // If rejected or pending, allow re-submitting updated details
      return await this.prisma.vendor.update({
        where: { id: existing.id },
        data: {
          businessName: dto.businessName,
          ownerName: dto.ownerName,
          gstin: dto.gstin,
          pan: dto.pan,
          verificationStatus: VerificationStatus.PENDING,
          rejectionReason: null,
        },
        include: { documents: true },
      });
    }

    if (!existing) {
      await this.featureFlagsService?.assertEnabled(
        FEATURE_FLAG_KEYS.VENDOR_SELF_REGISTRATION_ENABLED,
        'New vendor self-registration is currently paused by administration.',
      );
    }

    return await this.prisma.vendor.create({
      data: {
        userId,
        businessName: dto.businessName,
        ownerName: dto.ownerName,
        gstin: dto.gstin,
        pan: dto.pan,
        verificationStatus: VerificationStatus.PENDING,
      },
      include: { documents: true },
    });
  }

  /**
   * Fetch vendor profile by user ID
   */
  async getVendorProfile(userId: string) {
    const vendor = await this.prisma.vendor.findUnique({
      where: { userId },
      include: {
        documents: true,
        shops: {
          include: {
            category: true,
            hours: true,
            deliverySettings: true,
          },
        },
        subscriptions: {
          where: { status: 'ACTIVE' },
          include: { plan: true },
          take: 1,
        },
      },
    });

    if (!vendor) {
      throw new NotFoundException('Vendor profile not found for this user account.');
    }

    return vendor;
  }

  /**
   * Update vendor details
   */
  async updateVendorProfile(vendorId: string, dto: UpdateVendorDto) {
    return await this.prisma.vendor.update({
      where: { id: vendorId },
      data: dto,
    });
  }

  /**
   * Upload or attach a verification document
   */
  async uploadDocument(vendorId: string, dto: UploadDocumentDto) {
    const vendor = await this.prisma.vendor.findUnique({ where: { id: vendorId } });
    if (!vendor) {
      throw new NotFoundException('Vendor not found');
    }

    return await this.prisma.vendorDocument.create({
      data: {
        vendorId,
        documentType: dto.documentType,
        fileUrl: dto.fileUrl,
        status: VerificationStatus.PENDING,
      },
    });
  }

  /**
   * Admin: List all vendors with pagination, search, and status filter
   */
  async listVendors(query: {
    page?: number;
    limit?: number;
    status?: VerificationStatus;
    search?: string;
  }) {
    const page = Math.max(Number(query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(query.limit) || 20, 1), 100);
    const skip = (page - 1) * limit;

    const where: Prisma.VendorWhereInput = {};
    if (query.status) {
      where.verificationStatus = query.status;
    }
    if (query.search) {
      where.OR = [
        { businessName: { contains: query.search, mode: 'insensitive' } },
        { ownerName: { contains: query.search, mode: 'insensitive' } },
        { user: { phone: { contains: query.search } } },
      ];
    }

    const [total, items] = await Promise.all([
      this.prisma.vendor.count({ where }),
      this.prisma.vendor.findMany({
        where,
        skip,
        take: limit,
        include: {
          user: { select: { id: true, phone: true, email: true, createdAt: true } },
          _count: { select: { documents: true, shops: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return {
      items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Admin: Get comprehensive vendor details
   */
  async getVendorById(vendorId: string) {
    const vendor = await this.prisma.vendor.findUnique({
      where: { id: vendorId },
      include: {
        user: { select: { id: true, phone: true, email: true, role: true, createdAt: true } },
        documents: true,
        shops: {
          include: {
            category: true,
            hours: true,
            deliverySettings: true,
          },
        },
        subscriptions: {
          include: { plan: true },
        },
      },
    });

    if (!vendor) {
      throw new NotFoundException(`Vendor with ID ${vendorId} not found`);
    }

    return vendor;
  }

  /**
   * Admin: Approve vendor application and promote user role to VENDOR
   */
  async approveVendor(vendorId: string, adminId: string) {
    const vendor = await this.prisma.vendor.findUnique({
      where: { id: vendorId },
      include: { user: true },
    });

    if (!vendor) {
      throw new NotFoundException(`Vendor with ID ${vendorId} not found`);
    }

    if (vendor.verificationStatus === VerificationStatus.APPROVED) {
      return vendor;
    }

    // Atomic transaction: mark vendor approved, mark user role VENDOR, mark docs verified, log audit
    const [updatedVendor] = await this.prisma.$transaction([
      this.prisma.vendor.update({
        where: { id: vendorId },
        data: {
          verificationStatus: VerificationStatus.APPROVED,
          rejectionReason: null,
        },
      }),
      this.prisma.user.update({
        where: { id: vendor.userId },
        data: { role: UserRole.VENDOR },
      }),
      this.prisma.vendorDocument.updateMany({
        where: { vendorId, status: VerificationStatus.PENDING },
        data: { status: VerificationStatus.APPROVED },
      }),
      this.prisma.auditLog.create({
        data: {
          actorId: adminId,
          action: 'VENDOR_APPROVED',
          entityType: 'VENDOR',
          entityId: vendorId,
          metadata: {
            businessName: vendor.businessName,
            userId: vendor.userId,
          },
        },
      }),
    ]);

    this.logger.log(`Vendor ${vendorId} approved by admin ${adminId}`);
    return updatedVendor;
  }

  /**
   * Admin: Reject vendor application with mandatory reason
   */
  async rejectVendor(vendorId: string, adminId: string, reason: string) {
    const vendor = await this.prisma.vendor.findUnique({ where: { id: vendorId } });
    if (!vendor) {
      throw new NotFoundException(`Vendor with ID ${vendorId} not found`);
    }

    const [updatedVendor] = await this.prisma.$transaction([
      this.prisma.vendor.update({
        where: { id: vendorId },
        data: {
          verificationStatus: VerificationStatus.REJECTED,
          rejectionReason: reason,
        },
      }),
      this.prisma.vendorDocument.updateMany({
        where: { vendorId },
        data: { status: VerificationStatus.REJECTED },
      }),
      this.prisma.auditLog.create({
        data: {
          actorId: adminId,
          action: 'VENDOR_REJECTED',
          entityType: 'VENDOR',
          entityId: vendorId,
          metadata: { reason },
        },
      }),
    ]);

    this.logger.log(`Vendor ${vendorId} rejected by admin ${adminId}. Reason: ${reason}`);
    return updatedVendor;
  }

  /**
   * Vendor: Add private delivery staff member
   */
  async createStaff(vendorId: string, dto: CreateStaffDto) {
    // 1. Verify vendor is approved
    const vendor = await this.prisma.vendor.findUnique({ where: { id: vendorId } });
    if (!vendor || vendor.verificationStatus !== VerificationStatus.APPROVED) {
      throw new BadRequestException('Only approved vendors can manage delivery staff.');
    }

    // 2. Find or create user record for staff using composite (phone, role) key
    let staffUser = await this.prisma.user.findUnique({
      where: {
        phone_role: {
          phone: dto.phone,
          role: UserRole.VENDOR,
        },
      },
    });
    if (!staffUser) {
      staffUser = await this.prisma.user.create({
        data: {
          phone: dto.phone,
          name: dto.name,
          role: UserRole.VENDOR,
        },
      });
    }

    // 3. Upsert vendor delivery staff record
    return await this.prisma.vendorDeliveryStaff.upsert({
      where: {
        vendorId_userId: { vendorId, userId: staffUser.id },
      },
      update: {
        name: dto.name,
        phone: dto.phone,
        isActive: true,
      },
      create: {
        vendorId,
        userId: staffUser.id,
        name: dto.name,
        phone: dto.phone,
        isActive: true,
      },
    });
  }

  /**
   * Admin: Manually onboard & approve a Vendor Partner account
   */
  async createVendorByAdmin(adminId: string, dto: AdminCreateVendorDto) {
    const normalizedPhone = dto.phone.trim();
    const cleanedEmail = dto.email?.trim().toLowerCase() || null;

    return await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.upsert({
        where: {
          phone_role: {
            phone: normalizedPhone,
            role: UserRole.VENDOR,
          },
        },
        update: {
          name: dto.ownerName.trim(),
          ...(cleanedEmail ? { email: cleanedEmail } : {}),
          isActive: true,
        },
        create: {
          phone: normalizedPhone,
          name: dto.ownerName.trim(),
          email: cleanedEmail,
          role: UserRole.VENDOR,
          isActive: true,
        },
      });

      const existingVendor = await tx.vendor.findUnique({
        where: { userId: user.id },
      });
      if (existingVendor) {
        throw new ConflictException(
          'A vendor profile already exists for this phone number.',
        );
      }

      const vendor = await tx.vendor.create({
        data: {
          userId: user.id,
          businessName: dto.businessName.trim(),
          ownerName: dto.ownerName.trim(),
          gstin: dto.gstin?.trim() || null,
          pan: dto.pan?.trim() || null,
          verificationStatus: VerificationStatus.APPROVED,
        },
        include: {
          user: {
            select: { id: true, name: true, phone: true, email: true },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: adminId,
          action: 'VENDOR_CREATED_BY_ADMIN',
          entityType: 'VENDOR',
          entityId: vendor.id,
          metadata: {
            businessName: vendor.businessName,
            ownerName: vendor.ownerName,
            phone: normalizedPhone,
          },
        },
      });

      this.logger.log(
        `[ADMIN] Manually created & approved vendor ${vendor.businessName} (${normalizedPhone}) by admin ${adminId}`,
      );

      return vendor;
    });
  }

  /**
   * Vendor: List all delivery staff members
   */
  async listStaff(vendorId: string) {
    return await this.prisma.vendorDeliveryStaff.findMany({
      where: { vendorId },
      orderBy: { name: 'asc' },
    });
  }
}
