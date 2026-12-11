import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '@yourmart/shared-types';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { PermissionsGuard } from '../guards/permissions.guard';
import { ResourceOwnershipGuard } from '../guards/resource-ownership.guard';
import { AuthenticatedUser } from '../decorators/current-user.decorator';
import { TokenService } from '../token.service';
import { PrismaService } from '../../../core/database/prisma.service';

describe('Auth Guards', () => {
  let reflector: Reflector;

  beforeEach(() => {
    reflector = new Reflector();
  });

  const createMockContext = (
    user?: Partial<AuthenticatedUser>,
    params: Record<string, string | undefined> = {},
    headers: { authorization?: string; cookie?: string; origin?: string; referer?: string } = {},
    method = 'GET',
  ): {
    ctx: ExecutionContext;
    request: {
      method: string;
      user?: Partial<AuthenticatedUser>;
      params: Record<string, string | undefined>;
      headers: { authorization?: string; cookie?: string; origin?: string; referer?: string };
    };
  } => {
    const request = { method, user, params, headers };
    const ctx = {
      switchToHttp: () => ({
        getRequest: () => request,
      }),
      getHandler: () => ({}),
      getClass: () => ({}),
    } as unknown as ExecutionContext;
    return { ctx, request };
  };

  describe('JwtAuthGuard', () => {
    let guard: JwtAuthGuard;
    let mockTokenService: { verifyAccessToken: jest.Mock };
    let mockPrisma: { user: { findUnique: jest.Mock } };

    beforeEach(() => {
      mockTokenService = { verifyAccessToken: jest.fn() };
      mockPrisma = { user: { findUnique: jest.fn() } };
      guard = new JwtAuthGuard(
        reflector,
        mockTokenService as unknown as TokenService,
        mockPrisma as unknown as PrismaService,
      );
    });

    it('should allow @Public routes without Authorization header', async () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(true);
      const { ctx } = createMockContext();
      await expect(guard.canActivate(ctx)).resolves.toBe(true);
    });

    it('should reject when DB user role mismatches token accountType', async () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(false);
      mockTokenService.verifyAccessToken.mockReturnValue({
        sub: 'user-1',
        phone: '9876543210',
        role: UserRole.VENDOR,
        accountType: UserRole.VENDOR,
        sessionId: 'sess-1',
      });
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        isActive: true,
        role: UserRole.CUSTOMER,
      });

      const { ctx } = createMockContext(undefined, {}, { authorization: 'Bearer valid.jwt.token' });
      await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
    });

    it('should attach normalized accountType and sessionId when valid', async () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(false);
      mockTokenService.verifyAccessToken.mockReturnValue({
        sub: 'user-1',
        phone: '9876543210',
        role: UserRole.VENDOR,
        accountType: UserRole.VENDOR,
        sessionId: 'sess-1',
      });
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        isActive: true,
        role: UserRole.VENDOR,
      });

      const { ctx, request } = createMockContext(
        undefined,
        {},
        { authorization: 'Bearer valid.jwt.token' },
      );
      await expect(guard.canActivate(ctx)).resolves.toBe(true);
      expect(request.user?.accountType).toBe(UserRole.VENDOR);
      expect(request.user?.sessionId).toBe('sess-1');
    });

    it('should authenticate admin via ym_admin_access cookie when Authorization header is absent', async () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(false);
      mockTokenService.verifyAccessToken.mockReturnValue({
        sub: 'admin-1',
        phone: '+919999999999',
        role: UserRole.ADMIN,
        accountType: UserRole.ADMIN,
        sessionId: 'sess-admin-1',
      });
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'admin-1',
        isActive: true,
        role: UserRole.ADMIN,
      });

      const { ctx, request } = createMockContext(
        undefined,
        {},
        { cookie: 'foo=bar; ym_admin_access=cookie.jwt.token' },
        'GET',
      );
      await expect(guard.canActivate(ctx)).resolves.toBe(true);
      expect(mockTokenService.verifyAccessToken).toHaveBeenCalledWith('cookie.jwt.token');
      expect(request.user?.sub).toBe('admin-1');
    });

    it('should allow cookie-authenticated state-changing request from trusted CORS origin', async () => {
      const prevCors = process.env.CORS_ORIGINS;
      process.env.CORS_ORIGINS = 'https://admin.yourmart.in';
      try {
        jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(false);
        mockTokenService.verifyAccessToken.mockReturnValue({
          sub: 'admin-1',
          phone: '+919999999999',
          role: UserRole.ADMIN,
          accountType: UserRole.ADMIN,
        });
        mockPrisma.user.findUnique.mockResolvedValue({
          id: 'admin-1',
          isActive: true,
          role: UserRole.ADMIN,
        });

        const { ctx } = createMockContext(
          undefined,
          {},
          {
            cookie: 'ym_admin_access=cookie.jwt.token',
            origin: 'https://admin.yourmart.in',
          },
          'POST',
        );
        await expect(guard.canActivate(ctx)).resolves.toBe(true);
      } finally {
        if (prevCors === undefined) delete process.env.CORS_ORIGINS;
        else process.env.CORS_ORIGINS = prevCors;
      }
    });

    it('should reject cookie-authenticated state-changing request with untrusted Origin (CSRF defense)', async () => {
      const prevCors = process.env.CORS_ORIGINS;
      process.env.CORS_ORIGINS = 'https://admin.yourmart.in';
      try {
        jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(false);
        const { ctx } = createMockContext(
          undefined,
          {},
          {
            cookie: 'ym_admin_access=cookie.jwt.token',
            origin: 'https://evil.example.com',
          },
          'POST',
        );
        await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
      } finally {
        if (prevCors === undefined) delete process.env.CORS_ORIGINS;
        else process.env.CORS_ORIGINS = prevCors;
      }
    });

    it('should reject cookie-authenticated PUT request with untrusted Referer when Origin is absent', async () => {
      const prevCors = process.env.CORS_ORIGINS;
      process.env.CORS_ORIGINS = 'https://admin.yourmart.in';
      try {
        jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(false);
        const { ctx } = createMockContext(
          undefined,
          {},
          {
            cookie: 'ym_admin_access=cookie.jwt.token',
            referer: 'https://evil.example.com/phish',
          },
          'PUT',
        );
        await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
      } finally {
        if (prevCors === undefined) delete process.env.CORS_ORIGINS;
        else process.env.CORS_ORIGINS = prevCors;
      }
    });
  });

  describe('RolesGuard', () => {
    let guard: RolesGuard;

    beforeEach(() => {
      guard = new RolesGuard(reflector);
    });

    it('should allow access when no roles are required', () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);
      const { ctx } = createMockContext({ role: UserRole.CUSTOMER });
      expect(guard.canActivate(ctx)).toBe(true);
    });

    it('should allow access when user possesses required role', () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([UserRole.VENDOR]);
      const { ctx } = createMockContext({
        role: UserRole.VENDOR,
        accountType: UserRole.VENDOR,
      });
      expect(guard.canActivate(ctx)).toBe(true);
    });

    it('should reject when accountType mismatches role', () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([UserRole.VENDOR]);
      const { ctx } = createMockContext({
        role: UserRole.VENDOR,
        accountType: UserRole.CUSTOMER,
      });
      expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
    });

    it('should allow access for ADMIN role across general roles', () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([UserRole.VENDOR]);
      const { ctx } = createMockContext({ role: UserRole.ADMIN });
      expect(guard.canActivate(ctx)).toBe(true);
    });

    it('should throw ForbiddenException when user lacks required role', () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([UserRole.VENDOR]);
      const { ctx } = createMockContext({ role: UserRole.CUSTOMER });
      expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
    });
  });

  describe('PermissionsGuard', () => {
    let guard: PermissionsGuard;

    beforeEach(() => {
      guard = new PermissionsGuard(reflector);
    });

    it('should allow access when user has all required permissions', () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['vendor.verify', 'shop.edit']);
      const { ctx } = createMockContext({
        role: UserRole.ADMIN,
        permissions: ['vendor.verify', 'shop.edit', 'reports.view'],
      });
      expect(guard.canActivate(ctx)).toBe(true);
    });

    it('should throw ForbiddenException when user is missing a permission', () => {
      jest
        .spyOn(reflector, 'getAllAndOverride')
        .mockReturnValue(['vendor.verify', 'financial.settle']);
      const { ctx } = createMockContext({
        role: UserRole.ADMIN,
        permissions: ['vendor.verify'],
      });
      expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
    });
  });

  describe('ResourceOwnershipGuard', () => {
    let guard: ResourceOwnershipGuard;

    beforeEach(() => {
      guard = new ResourceOwnershipGuard();
    });

    it('should allow user to access their own resource by userId', () => {
      const { ctx } = createMockContext(
        { sub: 'user-123', role: UserRole.CUSTOMER },
        { userId: 'user-123' },
      );
      expect(guard.canActivate(ctx)).toBe(true);
    });

    it("should throw ForbiddenException when customer attempts to access another user's resource", () => {
      const { ctx } = createMockContext(
        { sub: 'user-123', role: UserRole.CUSTOMER },
        { userId: 'user-456' },
      );
      expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
    });

    it('should allow vendor to access their own shops by vendorId', () => {
      const { ctx } = createMockContext(
        { sub: 'user-123', vendorId: 'vendor-789', role: UserRole.VENDOR },
        { vendorId: 'vendor-789' },
      );
      expect(guard.canActivate(ctx)).toBe(true);
    });

    it('should throw ForbiddenException when vendor attempts cross-vendor access', () => {
      const { ctx } = createMockContext(
        { sub: 'user-123', vendorId: 'vendor-789', role: UserRole.VENDOR },
        { vendorId: 'vendor-999' },
      );
      expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException when a user without vendorId accesses a vendorId-scoped route', () => {
      const { ctx } = createMockContext(
        { sub: 'user-123', role: UserRole.CUSTOMER },
        { vendorId: 'vendor-999' },
      );
      expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException when a user without partnerId accesses a partnerId-scoped route', () => {
      const { ctx } = createMockContext(
        { sub: 'user-123', role: UserRole.CUSTOMER },
        { partnerId: 'partner-999' },
      );
      expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
    });

    it('should allow ADMIN to bypass ownership checks for audit and platform oversight', () => {
      const { ctx } = createMockContext(
        { sub: 'admin-1', role: UserRole.ADMIN },
        { userId: 'user-456' },
      );
      expect(guard.canActivate(ctx)).toBe(true);
    });
  });
});
