import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from '../guards/roles.guard';
import { PermissionsGuard } from '../guards/permissions.guard';
import { ResourceOwnershipGuard } from '../guards/resource-ownership.guard';
import { UserRole } from '@yourmart/shared-types';

describe('Auth Guards', () => {
  let reflector: Reflector;

  beforeEach(() => {
    reflector = new Reflector();
  });

  const createMockContext = (user: any, params: any = {}): ExecutionContext => {
    return {
      switchToHttp: () => ({
        getRequest: () => ({ user, params }),
      }),
      getHandler: () => ({}),
      getClass: () => ({}),
    } as unknown as ExecutionContext;
  };

  describe('RolesGuard', () => {
    let guard: RolesGuard;

    beforeEach(() => {
      guard = new RolesGuard(reflector);
    });

    it('should allow access when no roles are required', () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);
      const ctx = createMockContext({ role: UserRole.CUSTOMER });
      expect(guard.canActivate(ctx)).toBe(true);
    });

    it('should allow access when user possesses required role', () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([UserRole.VENDOR]);
      const ctx = createMockContext({ role: UserRole.VENDOR });
      expect(guard.canActivate(ctx)).toBe(true);
    });

    it('should allow access for ADMIN role across general roles', () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([UserRole.VENDOR]);
      const ctx = createMockContext({ role: UserRole.ADMIN });
      expect(guard.canActivate(ctx)).toBe(true);
    });

    it('should throw ForbiddenException when user lacks required role', () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([UserRole.VENDOR]);
      const ctx = createMockContext({ role: UserRole.CUSTOMER });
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
      const ctx = createMockContext({
        permissions: ['vendor.verify', 'shop.edit', 'reports.view'],
      });
      expect(guard.canActivate(ctx)).toBe(true);
    });

    it('should throw ForbiddenException when user is missing a permission', () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['vendor.verify', 'financial.settle']);
      const ctx = createMockContext({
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
      const ctx = createMockContext({ sub: 'user-123', role: UserRole.CUSTOMER }, { userId: 'user-123' });
      expect(guard.canActivate(ctx)).toBe(true);
    });

    it('should throw ForbiddenException when customer attempts to access another user\'s resource', () => {
      const ctx = createMockContext({ sub: 'user-123', role: UserRole.CUSTOMER }, { userId: 'user-456' });
      expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
    });

    it('should allow vendor to access their own shops by vendorId', () => {
      const ctx = createMockContext(
        { sub: 'user-123', vendorId: 'vendor-789', role: UserRole.VENDOR },
        { vendorId: 'vendor-789' },
      );
      expect(guard.canActivate(ctx)).toBe(true);
    });

    it('should throw ForbiddenException when vendor attempts cross-vendor access', () => {
      const ctx = createMockContext(
        { sub: 'user-123', vendorId: 'vendor-789', role: UserRole.VENDOR },
        { vendorId: 'vendor-999' },
      );
      expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
    });

    it('should allow ADMIN to bypass ownership checks for audit and platform oversight', () => {
      const ctx = createMockContext({ sub: 'admin-1', role: UserRole.ADMIN }, { userId: 'user-456' });
      expect(guard.canActivate(ctx)).toBe(true);
    });
  });
});
