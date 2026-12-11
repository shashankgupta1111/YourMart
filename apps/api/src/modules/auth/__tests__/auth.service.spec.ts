import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { UserRole } from '@yourmart/shared-types';
import { AuthService } from '../auth.service';
import { OtpService } from '../otp.service';
import { TokenService } from '../token.service';
import { PrismaService } from '../../../core/database/prisma.service';
import { RedisService } from '../../../core/redis/redis.service';

interface MockAuthPrisma {
  user: {
    findFirst: jest.Mock;
    findUnique: jest.Mock;
    create: jest.Mock;
  };
  refreshToken: {
    create: jest.Mock;
    findFirst: jest.Mock;
    update: jest.Mock;
    updateMany: jest.Mock;
  };
  deviceToken: {
    findFirst: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
  };
  auditLog: {
    create: jest.Mock;
  };
  $transaction: jest.Mock;
}

describe('AuthService', () => {
  let authService: AuthService;
  let otpService: OtpService;
  let tokenService: TokenService;
  let mockPrisma: MockAuthPrisma;

  beforeEach(() => {
    process.env.NODE_ENV = 'test';

    mockPrisma = {
      user: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
      },
      refreshToken: {
        create: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      deviceToken: {
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      auditLog: {
        create: jest.fn().mockResolvedValue({ id: 'audit-1' }),
      },
      $transaction: jest.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
    };

    const mockRedis = {
      getClient: jest.fn().mockReturnValue(null),
    };

    otpService = new OtpService(mockRedis as unknown as RedisService);
    tokenService = new TokenService(mockPrisma as unknown as PrismaService);
    authService = new AuthService(
      mockPrisma as unknown as PrismaService,
      otpService,
      tokenService,
    );
  });

  describe('multi-role same-phone OTP isolation', () => {
    it('should create isolated CUSTOMER and VENDOR accounts for the same phone number and scope device tokens', async () => {
      const now = new Date('2026-12-11T10:00:00.000Z');
      const customerOtp = await authService.sendOtp({
        phone: '9876543210',
        accountType: UserRole.CUSTOMER,
      });
      const vendorOtp = await authService.sendOtp({
        phone: '9876543210',
        accountType: UserRole.VENDOR,
      });

      mockPrisma.user.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null);

      mockPrisma.user.create
        .mockResolvedValueOnce({
          id: 'cust-uuid-1',
          phone: '9876543210',
          name: null,
          email: null,
          role: UserRole.CUSTOMER,
          isActive: true,
          createdAt: now,
          vendorProfile: null,
          deliveryProfile: null,
          userRoles: [],
        })
        .mockResolvedValueOnce({
          id: 'vend-uuid-1',
          phone: '9876543210',
          name: null,
          email: null,
          role: UserRole.VENDOR,
          isActive: true,
          createdAt: now,
          vendorProfile: null,
          deliveryProfile: null,
          userRoles: [],
        });

      mockPrisma.refreshToken.create
        .mockResolvedValueOnce({ id: 'sess-cust-1' })
        .mockResolvedValueOnce({ id: 'sess-vend-1' });

      mockPrisma.deviceToken.findFirst.mockResolvedValue(null);
      mockPrisma.deviceToken.create.mockResolvedValue({ id: 'dt-1' });

      const custAuth = await authService.verifyOtp({
        phone: '9876543210',
        otp: customerOtp.devOtp ?? '',
        accountType: UserRole.CUSTOMER,
        deviceToken: 'fcm-device-token-abc',
        platform: 'android',
      });

      const vendAuth = await authService.verifyOtp({
        phone: '9876543210',
        otp: vendorOtp.devOtp ?? '',
        accountType: UserRole.VENDOR,
        deviceToken: 'fcm-device-token-abc',
        platform: 'android',
      });

      expect(custAuth.user.id).toBe('cust-uuid-1');
      expect(custAuth.accountType).toBe(UserRole.CUSTOMER);
      expect(custAuth.sessionId).toBe('sess-cust-1');

      expect(vendAuth.user.id).toBe('vend-uuid-1');
      expect(vendAuth.accountType).toBe(UserRole.VENDOR);
      expect(vendAuth.sessionId).toBe('sess-vend-1');

      expect(mockPrisma.user.findFirst).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          where: { phone: '9876543210', role: UserRole.CUSTOMER },
        }),
      );
      expect(mockPrisma.user.findFirst).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          where: { phone: '9876543210', role: UserRole.VENDOR },
        }),
      );

      // Device token lookup is scoped by (userId, deviceToken)
      expect(mockPrisma.deviceToken.findFirst).toHaveBeenNthCalledWith(1, {
        where: { userId: 'cust-uuid-1', deviceToken: 'fcm-device-token-abc' },
      });
      expect(mockPrisma.deviceToken.findFirst).toHaveBeenNthCalledWith(2, {
        where: { userId: 'vend-uuid-1', deviceToken: 'fcm-device-token-abc' },
      });
    });

    it('should reject ADMIN role on mobile OTP routes', async () => {
      await expect(
        authService.sendOtp({
          phone: '9876543210',
          accountType: UserRole.ADMIN as unknown as UserRole.CUSTOMER,
        }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        authService.verifyOtp({
          phone: '9876543210',
          otp: '123456',
          accountType: UserRole.ADMIN as unknown as UserRole.CUSTOMER,
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('refreshToken', () => {
    it('should rotate refresh token and return accountType and sessionId', async () => {
      const future = new Date(Date.now() + 86_400_000);
      const userRecord = {
        id: 'vend-uuid-1',
        phone: '9876543210',
        role: UserRole.VENDOR,
        isActive: true,
        vendorProfile: { id: 'vendor-profile-1' },
        deliveryProfile: null,
        userRoles: [],
      };

      mockPrisma.refreshToken.findFirst.mockResolvedValue({
        id: 'rt-1',
        userId: 'vend-uuid-1',
        accountType: UserRole.VENDOR,
        isRevoked: false,
        expiresAt: future,
        user: userRecord,
      });
      mockPrisma.refreshToken.update.mockResolvedValue({ id: 'rt-1', isRevoked: true });
      mockPrisma.refreshToken.create.mockResolvedValue({ id: 'rt-2' });

      const result = await authService.refreshToken({ refreshToken: 'raw-refresh-token' });

      expect(result.accountType).toBe(UserRole.VENDOR);
      expect(result.sessionId).toBe('rt-2');
      const payload = tokenService.verifyAccessToken(result.accessToken);
      expect(payload?.accountType).toBe(UserRole.VENDOR);
      expect(payload?.vendorId).toBe('vendor-profile-1');
    });

    it('should reject refresh when record.accountType mismatches user.role', async () => {
      const future = new Date(Date.now() + 86_400_000);
      mockPrisma.refreshToken.findFirst.mockResolvedValue({
        id: 'rt-1',
        userId: 'cust-uuid-1',
        accountType: UserRole.VENDOR,
        isRevoked: false,
        expiresAt: future,
        user: {
          id: 'cust-uuid-1',
          phone: '9876543210',
          role: UserRole.CUSTOMER,
          isActive: true,
          vendorProfile: null,
          deliveryProfile: null,
          userRoles: [],
        },
      });

      await expect(
        authService.refreshToken({ refreshToken: 'raw-refresh-token' }),
      ).rejects.toThrow(UnauthorizedException);
      expect(mockPrisma.refreshToken.updateMany).toHaveBeenCalled();
    });
  });
});
