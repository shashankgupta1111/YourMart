import { UnauthorizedException } from '@nestjs/common';
import { TokenService } from '../token.service';
import { UserRole } from '@yourmart/shared-types';

describe('TokenService', () => {
  let service: TokenService;
  let mockPrisma: any;

  beforeEach(() => {
    mockPrisma = {
      refreshToken: {
        create: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      $transaction: jest.fn((promises) => Promise.all(promises)),
    };

    service = new TokenService(mockPrisma);
  });

  describe('createAccessToken & verifyAccessToken', () => {
    it('should create and verify a valid access token', () => {
      const user = {
        sub: 'user-uuid-1',
        phone: '9876543210',
        role: UserRole.CUSTOMER,
      };

      const token = service.createAccessToken(user);
      expect(typeof token).toBe('string');

      const payload = service.verifyAccessToken(token);
      expect(payload).not.toBeNull();
      expect(payload?.sub).toBe(user.sub);
      expect(payload?.phone).toBe(user.phone);
      expect(payload?.role).toBe(UserRole.CUSTOMER);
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

    it('should reject a malformed token', () => {
      expect(service.verifyAccessToken('invalid.token')).toBeNull();
      expect(service.verifyAccessToken('')).toBeNull();
    });
  });

  describe('createRefreshToken & rotateRefreshToken', () => {
    it('should store a hashed refresh token and return raw string', async () => {
      mockPrisma.refreshToken.create.mockResolvedValue({ id: 'rt-1' });

      const rawToken = await service.createRefreshToken('user-uuid-1');

      expect(typeof rawToken).toBe('string');
      expect(rawToken.length).toBe(96);
      expect(mockPrisma.refreshToken.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 'user-uuid-1',
            isRevoked: false,
          }),
        }),
      );
    });

    it('should rotate a valid refresh token atomically', async () => {
      const rawToken = 'sample_raw_refresh_token_string';
      const userPayload = {
        sub: 'user-uuid-1',
        phone: '9876543210',
        role: UserRole.CUSTOMER,
      };

      const validFutureDate = new Date();
      validFutureDate.setDate(validFutureDate.getDate() + 5);

      mockPrisma.refreshToken.findFirst.mockResolvedValue({
        id: 'rt-1',
        userId: 'user-uuid-1',
        isRevoked: false,
        expiresAt: validFutureDate,
        user: { id: 'user-uuid-1', isActive: true },
      });
      mockPrisma.refreshToken.update.mockResolvedValue({ id: 'rt-1', isRevoked: true });
      mockPrisma.refreshToken.create.mockResolvedValue({ id: 'rt-2' });

      const result = await service.rotateRefreshToken(rawToken, userPayload);

      expect(result).toHaveProperty('newAccessToken');
      expect(result).toHaveProperty('newRefreshToken');
      expect(result.newRefreshToken).not.toBe(rawToken);
      expect(mockPrisma.$transaction).toHaveBeenCalled();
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
        user: { id: 'user-uuid-1', isActive: true },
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
        user: { id: 'user-uuid-1', isActive: true },
      });

      await expect(
        service.rotateRefreshToken(rawToken, userPayload),
      ).rejects.toThrow('Refresh token has expired');
    });
  });
});
