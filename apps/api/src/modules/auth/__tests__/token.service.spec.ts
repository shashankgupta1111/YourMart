import { UnauthorizedException } from '@nestjs/common';
import { UserRole } from '@yourmart/shared-types';
import { TokenService } from '../token.service';
import { PrismaService } from '../../../core/database/prisma.service';

interface MockPrismaForToken {
  refreshToken: {
    create: jest.Mock;
    findFirst: jest.Mock;
    update: jest.Mock;
    updateMany: jest.Mock;
  };
  $transaction: jest.Mock;
}

describe('TokenService', () => {
  let service: TokenService;
  let mockPrisma: MockPrismaForToken;
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv, NODE_ENV: 'test' };
    mockPrisma = {
      refreshToken: {
        create: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      $transaction: jest.fn((promises: Promise<unknown>[]) => Promise.all(promises)),
    };

    service = new TokenService(mockPrisma as unknown as PrismaService);
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('production secret validation', () => {
    it('should throw on startup in production if JWT_ACCESS_SECRET is missing', () => {
      process.env.NODE_ENV = 'production';
      delete process.env.JWT_ACCESS_SECRET;
      process.env.JWT_REFRESH_SECRET = 'prod_refresh_secret_with_more_than_32_characters_here';

      expect(() => new TokenService(mockPrisma as unknown as PrismaService)).toThrow(
        /JWT_ACCESS_SECRET/,
      );
    });

    it('should throw on startup in production if JWT_ACCESS_SECRET uses dev default', () => {
      process.env.NODE_ENV = 'production';
      process.env.JWT_ACCESS_SECRET =
        'yourmart_super_secure_access_secret_change_in_production_min32chars';
      process.env.JWT_REFRESH_SECRET = 'prod_refresh_secret_with_more_than_32_characters_here';

      expect(() => new TokenService(mockPrisma as unknown as PrismaService)).toThrow(
        /JWT_ACCESS_SECRET/,
      );
    });

    it('should throw on startup in production if JWT_REFRESH_SECRET is missing or too short', () => {
      process.env.NODE_ENV = 'production';
      process.env.JWT_ACCESS_SECRET = 'prod_access_secret_with_more_than_32_characters_here';
      process.env.JWT_REFRESH_SECRET = 'short_secret';

      expect(() => new TokenService(mockPrisma as unknown as PrismaService)).toThrow(
        /JWT_REFRESH_SECRET/,
      );
    });

    it('should throw on startup in production if access and refresh secrets are identical', () => {
      process.env.NODE_ENV = 'production';
      const sameSecret = 'identical_production_secret_over_32_chars_long';
      process.env.JWT_ACCESS_SECRET = sameSecret;
      process.env.JWT_REFRESH_SECRET = sameSecret;

      expect(() => new TokenService(mockPrisma as unknown as PrismaService)).toThrow(
        /distinct/,
      );
    });

    it('should initialize in production when strong distinct secrets are provided', () => {
      process.env.NODE_ENV = 'production';
      process.env.JWT_ACCESS_SECRET = 'prod_access_secret_with_more_than_32_characters_here';
      process.env.JWT_REFRESH_SECRET = 'prod_refresh_secret_with_more_than_32_characters_here';

      expect(() => new TokenService(mockPrisma as unknown as PrismaService)).not.toThrow();
    });
  });

  describe('createAccessToken & verifyAccessToken', () => {
    it('should create and verify a valid access token with accountType and sessionId', () => {
      const user = {
        sub: 'user-uuid-1',
        phone: '9876543210',
        role: UserRole.VENDOR,
        accountType: UserRole.VENDOR,
        sessionId: 'session-uuid-1',
      };

      const token = service.createAccessToken(user);
      expect(typeof token).toBe('string');

      const payload = service.verifyAccessToken(token);
      expect(payload).not.toBeNull();
      expect(payload?.sub).toBe(user.sub);
      expect(payload?.phone).toBe(user.phone);
      expect(payload?.role).toBe(UserRole.VENDOR);
      expect(payload?.accountType).toBe(UserRole.VENDOR);
      expect(payload?.sessionId).toBe('session-uuid-1');
      expect(payload?.exp).toBeGreaterThan(Math.floor(Date.now() / 1000));
    });

    it('should reject a tampered token signature', () => {
      const user = {
        sub: 'user-uuid-1',
        phone: '9876543210',
        role: UserRole.CUSTOMER,
      };

      const token = service.createAccessToken(user);
      const tampered = token.slice(0, -5) + 'xxxxx';

      const payload = service.verifyAccessToken(tampered);
      expect(payload).toBeNull();
    });

    it('should reject a token whose accountType mismatches role', () => {
      const token = service.createAccessToken({
        sub: 'user-uuid-1',
        phone: '9876543210',
        role: UserRole.CUSTOMER,
        accountType: UserRole.ADMIN,
      });

      expect(service.verifyAccessToken(token)).toBeNull();
    });

    it('should reject a malformed token', () => {
      expect(service.verifyAccessToken('invalid.token')).toBeNull();
      expect(service.verifyAccessToken('')).toBeNull();
    });
  });

  describe('createRefreshToken & rotateRefreshToken', () => {
    it('should store a hashed refresh token with accountType and return raw string', async () => {
      mockPrisma.refreshToken.create.mockResolvedValue({ id: 'rt-1' });

      const rawToken = await service.createRefreshToken('user-uuid-1', UserRole.VENDOR);

      expect(typeof rawToken).toBe('string');
      expect(rawToken.length).toBe(96);
      expect(mockPrisma.refreshToken.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 'user-uuid-1',
            accountType: UserRole.VENDOR,
            isRevoked: false,
          }),
        }),
      );
    });

    it('should rotate a valid refresh token atomically and preserve accountType & new sessionId', async () => {
      const rawToken = 'sample_raw_refresh_token_string';
      const userPayload = {
        sub: 'user-uuid-1',
        phone: '9876543210',
        role: UserRole.VENDOR,
        accountType: UserRole.VENDOR,
        sessionId: 'rt-1',
      };

      const validFutureDate = new Date();
      validFutureDate.setDate(validFutureDate.getDate() + 5);

      mockPrisma.refreshToken.findFirst.mockResolvedValue({
        id: 'rt-1',
        userId: 'user-uuid-1',
        accountType: UserRole.VENDOR,
        isRevoked: false,
        expiresAt: validFutureDate,
        user: { id: 'user-uuid-1', isActive: true, role: UserRole.VENDOR },
      });
      mockPrisma.refreshToken.update.mockResolvedValue({ id: 'rt-1', isRevoked: true });
      mockPrisma.refreshToken.create.mockResolvedValue({ id: 'rt-2' });

      const result = await service.rotateRefreshToken(rawToken, userPayload);

      expect(result).toHaveProperty('newAccessToken');
      expect(result).toHaveProperty('newRefreshToken');
      expect(result.accountType).toBe(UserRole.VENDOR);
      expect(result.sessionId).toBe('rt-2');
      expect(result.newRefreshToken).not.toBe(rawToken);
      expect(mockPrisma.$transaction).toHaveBeenCalled();

      const decoded = service.verifyAccessToken(result.newAccessToken);
      expect(decoded?.accountType).toBe(UserRole.VENDOR);
      expect(decoded?.sessionId).toBe('rt-2');
    });

    it('should reject refresh rotation and revoke all tokens when record.user.role !== record.accountType', async () => {
      const rawToken = 'mismatched_account_type_token';
      const userPayload = {
        sub: 'user-uuid-1',
        phone: '9876543210',
        role: UserRole.CUSTOMER,
        accountType: UserRole.CUSTOMER,
      };

      const validFutureDate = new Date();
      validFutureDate.setDate(validFutureDate.getDate() + 5);

      mockPrisma.refreshToken.findFirst.mockResolvedValue({
        id: 'rt-1',
        userId: 'user-uuid-1',
        accountType: UserRole.VENDOR,
        isRevoked: false,
        expiresAt: validFutureDate,
        user: { id: 'user-uuid-1', isActive: true, role: UserRole.CUSTOMER },
      });

      await expect(
        service.rotateRefreshToken(rawToken, userPayload),
      ).rejects.toThrow(UnauthorizedException);

      expect(mockPrisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { userId: 'user-uuid-1', isRevoked: false },
        data: { isRevoked: true },
      });
    });

    it('should throw UnauthorizedException and revoke all user tokens when a revoked token is reused', async () => {
      const rawToken = 'revoked_raw_token';
      const userPayload = {
        sub: 'user-uuid-1',
        phone: '9876543210',
        role: UserRole.CUSTOMER,
      };

      mockPrisma.refreshToken.findFirst.mockResolvedValue({
        id: 'rt-1',
        userId: 'user-uuid-1',
        isRevoked: true, // Already revoked!
        expiresAt: new Date(Date.now() + 100000),
        user: { id: 'user-uuid-1', isActive: true, role: UserRole.CUSTOMER },
      });

      await expect(
        service.rotateRefreshToken(rawToken, userPayload),
      ).rejects.toThrow(UnauthorizedException);

      // Verify that all user tokens were invalidated due to security breach
      expect(mockPrisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { userId: 'user-uuid-1', isRevoked: false },
        data: { isRevoked: true },
      });
    });

    it('should throw UnauthorizedException when refresh token is expired', async () => {
      const rawToken = 'expired_token';
      const userPayload = {
        sub: 'user-uuid-1',
        phone: '9876543210',
        role: UserRole.CUSTOMER,
      };

      const pastDate = new Date(Date.now() - 100000); // In the past

      mockPrisma.refreshToken.findFirst.mockResolvedValue({
        id: 'rt-1',
        userId: 'user-uuid-1',
        isRevoked: false,
        expiresAt: pastDate,
        user: { id: 'user-uuid-1', isActive: true, role: UserRole.CUSTOMER },
      });

      await expect(
        service.rotateRefreshToken(rawToken, userPayload),
      ).rejects.toThrow('Refresh token has expired');
    });
  });
});
