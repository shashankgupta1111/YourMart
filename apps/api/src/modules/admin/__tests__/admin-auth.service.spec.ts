import { UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import type { Request, Response } from 'express';
import { UserRole } from '@yourmart/shared-types';
import { AdminAuthService } from '../admin-auth.service';
import { AdminAuthController, ADMIN_REFRESH_COOKIE_NAME } from '../admin-auth.controller';
import { ADMIN_ACCESS_COOKIE_NAME } from '../../auth/guards/jwt-auth.guard';
import { PrismaService } from '../../../core/database/prisma.service';
import { TokenService } from '../../auth/token.service';

describe('AdminAuthService & AdminAuthController', () => {
  let service: AdminAuthService;
  let controller: AdminAuthController;
  let mockPrisma: {
    user: { findFirst: jest.Mock; findUnique: jest.Mock };
    refreshToken: { findFirst: jest.Mock };
    auditLog: { create: jest.Mock };
  };
  let mockTokenService: {
    createRefreshSession: jest.Mock;
    createAccessToken: jest.Mock;
    hashToken: jest.Mock;
    rotateRefreshToken: jest.Mock;
    revokeRefreshToken: jest.Mock;
  };
  let validPasswordHash: string;

  beforeAll(async () => {
    validPasswordHash = await bcrypt.hash('Admin@YourMart2026!', 10);
  });

  beforeEach(() => {
    mockPrisma = {
      user: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
      },
      refreshToken: {
        findFirst: jest.fn(),
      },
      auditLog: {
        create: jest.fn().mockResolvedValue({ id: 'audit-1' }),
      },
    };

    mockTokenService = {
      createRefreshSession: jest.fn().mockResolvedValue({
        refreshToken: 'raw-refresh-token-123',
        sessionId: 'sess-admin-1',
        accountType: UserRole.ADMIN,
      }),
      createAccessToken: jest.fn().mockReturnValue('signed.jwt.access'),
      hashToken: jest.fn().mockReturnValue('hashed-refresh-token'),
      rotateRefreshToken: jest.fn().mockResolvedValue({
        newAccessToken: 'rotated.jwt.access',
        newRefreshToken: 'rotated-refresh-token-456',
        accountType: UserRole.ADMIN,
        sessionId: 'sess-admin-2',
      }),
      revokeRefreshToken: jest.fn().mockResolvedValue(undefined),
    };

    service = new AdminAuthService(
      mockPrisma as unknown as PrismaService,
      mockTokenService as unknown as TokenService,
    );
    controller = new AdminAuthController(service);
  });

  const makeAdminRecord = (overrides: Record<string, unknown> = {}) => ({
    id: 'admin-uuid-1',
    email: 'admin@yourmart.com',
    name: 'YourMart Super Admin',
    phone: '+919999999999',
    passwordHash: validPasswordHash,
    role: UserRole.ADMIN,
    isActive: true,
    userRoles: [
      {
        role: {
          name: 'SUPER_ADMIN',
          permissions: [{ permission: { key: 'vendor.verify' } }],
        },
      },
    ],
    ...overrides,
  });

  describe('AdminAuthService.login', () => {
    it('authenticates active ADMIN with valid bcrypt password and writes audit log', async () => {
      mockPrisma.user.findFirst.mockResolvedValue(makeAdminRecord());

      const result = await service.login({
        email: '  ADMIN@YourMart.com ',
        password: 'Admin@YourMart2026!',
      });

      expect(mockPrisma.user.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { email: 'admin@yourmart.com', role: UserRole.ADMIN },
        }),
      );
      expect(result.accessToken).toBe('signed.jwt.access');
      expect(result.refreshToken).toBe('raw-refresh-token-123');
      expect(result.user.subRoles).toEqual(['SUPER_ADMIN']);
      expect(result.user.permissions).toEqual(['vendor.verify']);
      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'ADMIN_LOGIN',
            actorId: 'admin-uuid-1',
          }),
        }),
      );
    });

    it('rejects wrong password with UnauthorizedException', async () => {
      mockPrisma.user.findFirst.mockResolvedValue(makeAdminRecord());

      await expect(
        service.login({ email: 'admin@yourmart.com', password: 'WrongPassword123!' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('rejects inactive admin account with UnauthorizedException', async () => {
      mockPrisma.user.findFirst.mockResolvedValue(makeAdminRecord({ isActive: false }));

      await expect(
        service.login({ email: 'admin@yourmart.com', password: 'Admin@YourMart2026!' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('rejects unknown email or missing passwordHash', async () => {
      mockPrisma.user.findFirst.mockResolvedValue(null);

      await expect(
        service.login({ email: 'nobody@yourmart.com', password: 'Admin@YourMart2026!' }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('AdminAuthService.refresh', () => {
    it('rotates refresh token for active ADMIN user', async () => {
      mockPrisma.refreshToken.findFirst.mockResolvedValue({
        id: 'rt-1',
        userId: 'admin-uuid-1',
        isRevoked: false,
        expiresAt: new Date(Date.now() + 86400000),
        user: makeAdminRecord(),
      });

      const result = await service.refresh('raw-refresh-token-123');

      expect(mockTokenService.rotateRefreshToken).toHaveBeenCalledWith(
        'raw-refresh-token-123',
        expect.objectContaining({
          sub: 'admin-uuid-1',
          role: UserRole.ADMIN,
          accountType: UserRole.ADMIN,
        }),
      );
      expect(result.accessToken).toBe('rotated.jwt.access');
      expect(result.refreshToken).toBe('rotated-refresh-token-456');
    });

    it('throws UnauthorizedException when refresh cookie is missing', async () => {
      await expect(service.refresh(null)).rejects.toThrow(UnauthorizedException);
    });

    it('throws UnauthorizedException when token belongs to non-admin user', async () => {
      mockPrisma.refreshToken.findFirst.mockResolvedValue({
        id: 'rt-2',
        userId: 'cust-1',
        isRevoked: false,
        expiresAt: new Date(Date.now() + 86400000),
        user: makeAdminRecord({ role: UserRole.CUSTOMER }),
      });

      await expect(service.refresh('raw-refresh-token-123')).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('AdminAuthService.getMe & logout', () => {
    it('returns admin profile with subRoles and permissions', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(makeAdminRecord());

      const profile = await service.getMe('admin-uuid-1');
      expect(profile.email).toBe('admin@yourmart.com');
      expect(profile.subRoles).toEqual(['SUPER_ADMIN']);
    });

    it('revokes refresh token on logout', async () => {
      const res = await service.logout('raw-refresh-token-123');
      expect(mockTokenService.revokeRefreshToken).toHaveBeenCalledWith('raw-refresh-token-123');
      expect(res).toEqual({ loggedOut: true });
    });
  });

  describe('AdminAuthController cookie handling', () => {
    it('sets httpOnly SameSite=Lax cookies on login and does not expose raw tokens in body', async () => {
      mockPrisma.user.findFirst.mockResolvedValue(makeAdminRecord());
      const res = {
        cookie: jest.fn(),
        clearCookie: jest.fn(),
      } as unknown as Response;

      const body = await controller.login(
        { email: 'admin@yourmart.com', password: 'Admin@YourMart2026!' },
        res,
      );

      expect(body).toEqual({
        user: expect.objectContaining({
          id: 'admin-uuid-1',
          email: 'admin@yourmart.com',
          role: UserRole.ADMIN,
        }),
      });
      expect((body as Record<string, unknown>).accessToken).toBeUndefined();
      expect(res.cookie).toHaveBeenCalledWith(
        ADMIN_ACCESS_COOKIE_NAME,
        'signed.jwt.access',
        expect.objectContaining({ httpOnly: true, sameSite: 'lax', path: '/' }),
      );
      expect(res.cookie).toHaveBeenCalledWith(
        ADMIN_REFRESH_COOKIE_NAME,
        'raw-refresh-token-123',
        expect.objectContaining({ httpOnly: true, sameSite: 'lax', path: '/' }),
      );
    });

    it('clears auth cookies on logout', async () => {
      const req = {
        headers: { cookie: `${ADMIN_REFRESH_COOKIE_NAME}=raw-refresh-token-123` },
      } as unknown as Request;
      const res = {
        cookie: jest.fn(),
        clearCookie: jest.fn(),
      } as unknown as Response;

      const body = await controller.logout(req, res);

      expect(body).toEqual({ loggedOut: true });
      expect(mockTokenService.revokeRefreshToken).toHaveBeenCalledWith('raw-refresh-token-123');
      expect(res.clearCookie).toHaveBeenCalledWith(
        ADMIN_ACCESS_COOKIE_NAME,
        expect.objectContaining({ httpOnly: true, sameSite: 'lax', path: '/' }),
      );
      expect(res.clearCookie).toHaveBeenCalledWith(
        ADMIN_REFRESH_COOKIE_NAME,
        expect.objectContaining({ httpOnly: true, sameSite: 'lax', path: '/' }),
      );
    });
  });
});
