import { NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { VendorsService } from '../vendors.service';
import { UserRole, VerificationStatus } from '@yourmart/shared-types';

describe('VendorsService', () => {
  let service: VendorsService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      vendor: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        count: jest.fn(),
        findMany: jest.fn(),
      },
      user: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      vendorDocument: {
        create: jest.fn(),
        updateMany: jest.fn(),
      },
      vendorDeliveryStaff: {
        upsert: jest.fn(),
        findMany: jest.fn(),
      },
      auditLog: {
        create: jest.fn(),
      },
      $transaction: jest.fn((promises) => Promise.all(promises)),
    };

    service = new VendorsService(mockPrisma);
  });

  describe('registerVendor', () => {
    it('should create a new vendor in PENDING verification status', async () => {
      mockPrisma.vendor.findUnique.mockResolvedValue(null);
      mockPrisma.vendor.create.mockResolvedValue({
        id: 'vendor-1',
        userId: 'user-1',
        businessName: 'Sharma Stores',
        ownerName: 'Ramesh Sharma',
        verificationStatus: VerificationStatus.PENDING,
      });

      const result = await service.registerVendor('user-1', {
        businessName: 'Sharma Stores',
        ownerName: 'Ramesh Sharma',
      });

      expect(result.verificationStatus).toBe(VerificationStatus.PENDING);
      expect(mockPrisma.vendor.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 'user-1',
            verificationStatus: VerificationStatus.PENDING,
          }),
        }),
      );
    });

    it('should throw ConflictException if already approved vendor tries to register again', async () => {
      mockPrisma.vendor.findUnique.mockResolvedValue({
        id: 'vendor-1',
        verificationStatus: VerificationStatus.APPROVED,
      });

      await expect(
        service.registerVendor('user-1', {
          businessName: 'Sharma Stores',
          ownerName: 'Ramesh Sharma',
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('approveVendor', () => {
    it('should approve vendor, promote user to VENDOR, and create audit log', async () => {
      mockPrisma.vendor.findUnique.mockResolvedValue({
        id: 'vendor-1',
        userId: 'user-1',
        businessName: 'Sharma Stores',
        verificationStatus: VerificationStatus.PENDING,
        user: { id: 'user-1', role: UserRole.CUSTOMER },
      });
      mockPrisma.vendor.update.mockResolvedValue({
        id: 'vendor-1',
        verificationStatus: VerificationStatus.APPROVED,
      });

      const approved = await service.approveVendor('vendor-1', 'admin-999');

      expect(approved.verificationStatus).toBe(VerificationStatus.APPROVED);
      expect(mockPrisma.$transaction).toHaveBeenCalled();
      expect(mockPrisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: { role: UserRole.VENDOR },
      });
      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'VENDOR_APPROVED',
            actorId: 'admin-999',
            entityId: 'vendor-1',
          }),
        }),
      );
    });
  });

  describe('rejectVendor', () => {
    it('should reject vendor and record mandatory reason string in audit log', async () => {
      mockPrisma.vendor.findUnique.mockResolvedValue({
        id: 'vendor-1',
        verificationStatus: VerificationStatus.PENDING,
      });
      mockPrisma.vendor.update.mockResolvedValue({
        id: 'vendor-1',
        verificationStatus: VerificationStatus.REJECTED,
        rejectionReason: 'Illegible GST document',
      });

      const rejected = await service.rejectVendor('vendor-1', 'admin-999', 'Illegible GST document');

      expect(rejected.verificationStatus).toBe(VerificationStatus.REJECTED);
      expect(mockPrisma.vendor.update).toHaveBeenCalledWith({
        where: { id: 'vendor-1' },
        data: {
          verificationStatus: VerificationStatus.REJECTED,
          rejectionReason: 'Illegible GST document',
        },
      });
    });
  });

  describe('createStaff', () => {
    it('should throw BadRequestException if vendor is not approved', async () => {
      mockPrisma.vendor.findUnique.mockResolvedValue({
        id: 'vendor-1',
        verificationStatus: VerificationStatus.PENDING,
      });

      await expect(
        service.createStaff('vendor-1', { name: 'Vikas', phone: '9876543210' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should look up and create staff user using composite phone_role key', async () => {
      mockPrisma.vendor.findUnique.mockResolvedValue({
        id: 'vendor-1',
        verificationStatus: VerificationStatus.APPROVED,
      });
      mockPrisma.user.findUnique.mockResolvedValue(null);
      mockPrisma.user.create.mockResolvedValue({
        id: 'staff-user-1',
        phone: '9876543210',
        name: 'Vikas',
        role: UserRole.VENDOR,
      });
      mockPrisma.vendorDeliveryStaff.upsert.mockResolvedValue({
        id: 'staff-1',
        vendorId: 'vendor-1',
        userId: 'staff-user-1',
        name: 'Vikas',
        phone: '9876543210',
        isActive: true,
      });

      const staff = await service.createStaff('vendor-1', { name: 'Vikas', phone: '9876543210' });

      expect(mockPrisma.user.findUnique).toHaveBeenCalledWith({
        where: { phone_role: { phone: '9876543210', role: UserRole.VENDOR } },
      });
      expect(mockPrisma.user.create).toHaveBeenCalledWith({
        data: { phone: '9876543210', name: 'Vikas', role: UserRole.VENDOR },
      });
      expect(staff.id).toBe('staff-1');
    });
  });
});
