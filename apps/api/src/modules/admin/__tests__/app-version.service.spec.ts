import { BadRequestException } from '@nestjs/common';
import { AppVersionService, compareSemver } from '../app-version.service';
import { PrismaService } from '../../../core/database/prisma.service';

describe('AppVersionService', () => {
  const mockPrisma = {
    mobileAppVersionPolicy: {
      upsert: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    auditLog: {
      create: jest.fn(),
    },
  };

  let service: AppVersionService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new AppVersionService(mockPrisma as unknown as PrismaService);
  });

  describe('compareSemver', () => {
    it('compares semantic versions numerically', () => {
      expect(compareSemver('1.0.0', '1.0.0')).toBe(0);
      expect(compareSemver('1.0.0', '1.2.0')).toBe(-1);
      expect(compareSemver('1.10.0', '1.2.0')).toBe(1);
      expect(compareSemver('2.0.0', '1.9.9')).toBe(1);
    });
  });

  describe('checkMobileUpdate', () => {
    it('returns FORCE when forceUpdateEnabled is true and currentVersion < minSupportedVersion', async () => {
      mockPrisma.mobileAppVersionPolicy.upsert.mockResolvedValue({});
      mockPrisma.mobileAppVersionPolicy.findUnique.mockResolvedValue({
        id: 'policy-android',
        platform: 'android',
        latestVersion: '1.3.0',
        minSupportedVersion: '1.2.0',
        softUpdateEnabled: true,
        forceUpdateEnabled: true,
        storeUrl: 'https://play.google.com/store/apps/details?id=com.yourmart',
        updateTitle: 'Critical Security Update',
        updateMessage: 'Please update immediately.',
      });

      const result = await service.checkMobileUpdate('android', '1.0.0');
      expect(result.updateType).toBe('FORCE');
      expect(result.title).toBe('Critical Security Update');
      expect(result.minSupportedVersion).toBe('1.2.0');
    });

    it('returns SOFT when force does not apply and currentVersion < latestVersion with softUpdateEnabled', async () => {
      mockPrisma.mobileAppVersionPolicy.upsert.mockResolvedValue({});
      mockPrisma.mobileAppVersionPolicy.findUnique.mockResolvedValue({
        id: 'policy-ios',
        platform: 'ios',
        latestVersion: '1.3.0',
        minSupportedVersion: '1.0.0',
        softUpdateEnabled: true,
        forceUpdateEnabled: true,
        storeUrl: 'https://apps.apple.com/app/yourmart/id0000000000',
        updateTitle: 'Fresh New UI',
        updateMessage: 'Update for a faster checkout!',
      });

      const result = await service.checkMobileUpdate('ios', '1.1.0');
      expect(result.updateType).toBe('SOFT');
      expect(result.latestVersion).toBe('1.3.0');
    });

    it('returns NONE when app is already on latestVersion', async () => {
      mockPrisma.mobileAppVersionPolicy.upsert.mockResolvedValue({});
      mockPrisma.mobileAppVersionPolicy.findUnique.mockResolvedValue({
        id: 'policy-android',
        platform: 'android',
        latestVersion: '1.2.0',
        minSupportedVersion: '1.1.0',
        softUpdateEnabled: true,
        forceUpdateEnabled: true,
        storeUrl: 'https://play.google.com/store/apps/details?id=com.yourmart',
        updateTitle: null,
        updateMessage: null,
      });

      const result = await service.checkMobileUpdate('android', '1.2.0');
      expect(result.updateType).toBe('NONE');
    });
  });

  describe('updatePolicy', () => {
    it('rejects minSupportedVersion greater than latestVersion', async () => {
      await expect(
        service.updatePolicy('admin-1', 'android', {
          latestVersion: '1.1.0',
          minSupportedVersion: '1.2.0',
          softUpdateEnabled: true,
          forceUpdateEnabled: true,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('updates policy and writes an audit log entry', async () => {
      mockPrisma.mobileAppVersionPolicy.upsert.mockResolvedValue({});
      mockPrisma.mobileAppVersionPolicy.findUnique.mockResolvedValue({
        id: 'policy-android',
        platform: 'android',
        latestVersion: '1.0.0',
        minSupportedVersion: '1.0.0',
        softUpdateEnabled: false,
        forceUpdateEnabled: false,
      });
      mockPrisma.mobileAppVersionPolicy.update.mockResolvedValue({
        id: 'policy-android',
        platform: 'android',
        latestVersion: '1.2.0',
        minSupportedVersion: '1.1.0',
        softUpdateEnabled: true,
        forceUpdateEnabled: true,
        storeUrl: 'https://play.google.com/store/apps/details?id=com.yourmart',
        updateTitle: 'Update Available',
        updateMessage: 'Please update.',
        updatedById: 'admin-1',
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      mockPrisma.auditLog.create.mockResolvedValue({});

      const updated = await service.updatePolicy('admin-1', 'android', {
        latestVersion: '1.2.0',
        minSupportedVersion: '1.1.0',
        softUpdateEnabled: true,
        forceUpdateEnabled: true,
        storeUrl: 'https://play.google.com/store/apps/details?id=com.yourmart',
        updateTitle: 'Update Available',
        updateMessage: 'Please update.',
      });

      expect(updated.latestVersion).toBe('1.2.0');
      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            actorId: 'admin-1',
            action: 'APP_VERSION_POLICY_UPDATED',
            entityType: 'MOBILE_APP_VERSION_POLICY',
          }),
        }),
      );
    });
  });
});
