import { BadRequestException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { UserRole } from '@yourmart/shared-types';
import { FeatureFlagsService, FEATURE_FLAG_KEYS } from '../feature-flags.service';
import { GoogleAuthService } from '../google-auth.service';
import { AuthService } from '../auth.service';

describe('FeatureFlagsService & Google Login Toggle', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    jest.restoreAllMocks();
  });

  it('rejects mobile Google login with 403 when google_login_enabled flag is OFF', async () => {
    const mockFeatureFlags = {
      isEnabled: jest.fn().mockResolvedValue(false),
    } as unknown as FeatureFlagsService;

    const mockGoogleAuth = {
      verifyIdToken: jest.fn(),
    } as unknown as GoogleAuthService;

    const authService = new AuthService(
      {} as never,
      {} as never,
      {} as never,
      mockFeatureFlags,
      mockGoogleAuth,
    );

    await expect(
      authService.loginWithGoogle({
        idToken: 'dev-google:priya@gmail.com',
        accountType: UserRole.CUSTOMER,
      }),
    ).rejects.toThrow(ForbiddenException);

    expect(mockFeatureFlags.isEnabled).toHaveBeenCalledWith(
      FEATURE_FLAG_KEYS.GOOGLE_LOGIN_ENABLED,
    );
    expect(mockGoogleAuth.verifyIdToken).not.toHaveBeenCalled();
  });

  it('accepts dev-google token in non-production when GOOGLE_CLIENT_ID is unset', async () => {
    process.env.NODE_ENV = 'development';
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_WEB_CLIENT_ID;
    delete process.env.GOOGLE_ANDROID_CLIENT_ID;
    delete process.env.GOOGLE_IOS_CLIENT_ID;

    const googleAuth = new GoogleAuthService();
    const profile = await googleAuth.verifyIdToken('dev-google:priya@gmail.com:Priya Sharma');

    expect(profile.email).toBe('priya@gmail.com');
    expect(profile.name).toBe('Priya Sharma');
    expect(profile.googleId).toMatch(/^dev_google_/);
  });

  it('rejects dev-google token in production', async () => {
    process.env.NODE_ENV = 'production';
    process.env.GOOGLE_CLIENT_ID = 'prod-client-id.apps.googleusercontent.com';

    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: false,
      status: 400,
    } as Response);

    const googleAuth = new GoogleAuthService();
    await expect(
      googleAuth.verifyIdToken('dev-google:admin@yourmart.com'),
    ).rejects.toThrow(UnauthorizedException);

    expect(fetchSpy).toHaveBeenCalled();
  });

  it('updates feature flag and writes audit log', async () => {
    const mockPrisma = {
      featureFlag: {
        upsert: jest.fn().mockResolvedValue({}),
        findUnique: jest.fn().mockResolvedValue({
          id: 'flag-1',
          key: 'google_login_enabled',
          name: 'Google Login',
          enabled: false,
        }),
        update: jest.fn().mockResolvedValue({
          id: 'flag-1',
          key: 'google_login_enabled',
          name: 'Google Login',
          enabled: true,
          updatedById: 'admin-1',
        }),
      },
      auditLog: {
        create: jest.fn().mockResolvedValue({}),
      },
    };

    const service = new FeatureFlagsService(mockPrisma as never);
    const updated = await service.updateFlag('admin-1', 'google_login_enabled', true);

    expect(updated.enabled).toBe(true);
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          actorId: 'admin-1',
          action: 'FEATURE_FLAG_UPDATED',
          entityType: 'FEATURE_FLAG',
        }),
      }),
    );
  });

  it('validates and updates shop_discovery_radius_km feature flag value', async () => {
    const mockPrisma = {
      featureFlag: {
        upsert: jest.fn().mockResolvedValue({}),
        findUnique: jest.fn().mockResolvedValue({
          id: 'flag-radius',
          key: FEATURE_FLAG_KEYS.SHOP_DISCOVERY_RADIUS_KM,
          name: 'Shop Visibility Radius (km)',
          enabled: true,
          value: '10',
        }),
        update: jest.fn().mockResolvedValue({
          id: 'flag-radius',
          key: FEATURE_FLAG_KEYS.SHOP_DISCOVERY_RADIUS_KM,
          name: 'Shop Visibility Radius (km)',
          enabled: true,
          value: '25',
          updatedById: 'admin-1',
        }),
      },
      auditLog: {
        create: jest.fn().mockResolvedValue({}),
      },
    };

    const service = new FeatureFlagsService(mockPrisma as never);

    await expect(
      service.updateFlag('admin-1', FEATURE_FLAG_KEYS.SHOP_DISCOVERY_RADIUS_KM, true, '25000'),
    ).rejects.toThrow(BadRequestException);

    const updated = await service.updateFlag(
      'admin-1',
      FEATURE_FLAG_KEYS.SHOP_DISCOVERY_RADIUS_KM,
      true,
      '25',
    );
    expect(updated.value).toBe('25');

    const radiusConfig = await service.getShopDiscoveryRadiusConfig();
    expect(radiusConfig).toEqual({ enabled: true, radiusKm: 25 });
  });

  it('exposes Phase 1 parity feature flags in getPublicAuthConfig with safe defaults', async () => {
    const mockPrisma = {
      featureFlag: {
        findUnique: jest.fn().mockImplementation(async (args: { where: { key: string } }) => {
          if (args.where.key === FEATURE_FLAG_KEYS.AUTO_DISPATCH_ENABLED) {
            return { enabled: false, value: null };
          }
          return null;
        }),
      },
    };

    const service = new FeatureFlagsService(mockPrisma as never);
    const config = await service.getPublicAuthConfig();

    expect(config.liveTrackingEnabled).toBe(true);
    expect(config.oneTapReorderEnabled).toBe(true);
    expect(config.productVariantsEnabled).toBe(true);
    expect(config.autoDispatchEnabled).toBe(false);
    expect(config.codFloatingCashLimitEnabled).toBe(true);
  });
});
