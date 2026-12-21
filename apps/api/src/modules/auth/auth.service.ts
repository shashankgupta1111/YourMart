import {
  Injectable,
  Optional,
  UnauthorizedException,
  BadRequestException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../core/database/prisma.service';
import { OtpService } from './otp.service';
import { TokenService } from './token.service';
import {
  DEFAULT_SHOP_DISCOVERY_RADIUS_KM,
  FEATURE_FLAG_KEYS,
  FeatureFlagsService,
  PublicAuthConfig,
} from './feature-flags.service';
import { GoogleAuthService } from './google-auth.service';
import { SendOtpDto } from './dto/send-otp.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { GoogleLoginDto } from './dto/google-login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { RegisterDeviceDto } from './dto/register-device.dto';
import { AuthResponseDto, UserSummaryDto } from './dto/auth-response.dto';
import { AuthenticatedUser } from './decorators/current-user.decorator';
import { UserRole } from '@yourmart/shared-types';

const MOBILE_SELF_REG_ROLES = new Set<UserRole>([
  UserRole.CUSTOMER,
  UserRole.VENDOR,
  UserRole.DELIVERY_PARTNER,
]);

interface RefreshTokenLookupRecord {
  id: string;
  userId: string;
  accountType?: UserRole;
  user: {
    id: string;
    phone: string;
    role: string;
    isActive: boolean;
    vendorProfile: { id: string } | null;
    deliveryProfile: { id: string } | null;
    userRoles: Array<{
      role: {
        name: string;
        permissions: Array<{
          permission: { key: string };
        }>;
      };
    }>;
  } | null;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly otpService: OtpService,
    private readonly tokenService: TokenService,
    @Optional() private readonly featureFlagsService?: FeatureFlagsService,
    @Optional() private readonly googleAuthService?: GoogleAuthService,
  ) {}

  async getPublicAuthConfig(): Promise<PublicAuthConfig> {
    if (!this.featureFlagsService) {
      return {
        googleLoginEnabled: false,
        googleClientId: null,
        devGoogleAuthAvailable: false,
        ratingsReviewsEnabled: true,
        shopDiscoveryRadiusKm: DEFAULT_SHOP_DISCOVERY_RADIUS_KM,
        codEnabled: true,
        onlinePaymentsEnabled: true,
        couponsEnabled: true,
        orderCancellationEnabled: true,
        maintenanceMode: false,
        vendorSelfRegistrationEnabled: true,
        deliveryPartnerRegistrationEnabled: true,
        liveTrackingEnabled: true,
        oneTapReorderEnabled: true,
        productVariantsEnabled: true,
        autoDispatchEnabled: true,
        codFloatingCashLimitEnabled: true,
      };
    }
    return await this.featureFlagsService.getPublicAuthConfig();
  }

  /**
   * Authenticate or register a mobile workspace user via Google OAuth ID token.
   * Controlled by the admin-managed `google_login_enabled` feature flag.
   */
  async loginWithGoogle(dto: GoogleLoginDto): Promise<AuthResponseDto> {
    const enabled = this.featureFlagsService
      ? await this.featureFlagsService.isEnabled(FEATURE_FLAG_KEYS.GOOGLE_LOGIN_ENABLED)
      : false;

    if (!enabled) {
      throw new ForbiddenException(
        'Google login is currently disabled by the platform administrator.',
      );
    }

    if (!this.googleAuthService) {
      throw new ForbiddenException('Google authentication service is unavailable.');
    }

    const accountType: UserRole = dto.accountType ?? UserRole.CUSTOMER;
    if (!MOBILE_SELF_REG_ROLES.has(accountType)) {
      throw new BadRequestException(
        'Mobile Google login is only supported for CUSTOMER, VENDOR, and DELIVERY_PARTNER accounts.',
      );
    }

    const googleProfile = await this.googleAuthService.verifyIdToken(dto.idToken);

    const userInclude = {
      vendorProfile: { select: { id: true, verificationStatus: true } },
      deliveryProfile: { select: { id: true, isVerified: true } },
      userRoles: {
        include: {
          role: {
            include: {
              permissions: {
                include: {
                  permission: true,
                },
              },
            },
          },
        },
      },
    } as const;

    let user = await this.prisma.user.findFirst({
      where: {
        role: accountType,
        OR: [{ googleId: googleProfile.googleId }, { email: googleProfile.email }],
      },
      include: userInclude,
    });

    if (!user) {
      const syntheticPhone = `g_${crypto
        .createHash('sha256')
        .update(`${accountType}:${googleProfile.googleId}`)
        .digest('hex')
        .slice(0, 13)}`;

      user = await this.prisma.user.create({
        data: {
          phone: syntheticPhone,
          email: googleProfile.email,
          googleId: googleProfile.googleId,
          name: googleProfile.name,
          role: accountType,
          isActive: true,
        },
        include: userInclude,
      });

      this.logger.log(
        `[USER REGISTRATION] New ${accountType} created via Google OAuth: ${user.id} (${googleProfile.email})`,
      );
    } else if (!user.googleId || (!user.name && googleProfile.name)) {
      user = await this.prisma.user.update({
        where: { id: user.id },
        data: {
          googleId: user.googleId ?? googleProfile.googleId,
          name: user.name ?? googleProfile.name,
        },
        include: userInclude,
      });
    }

    if (!user.isActive) {
      throw new UnauthorizedException(
        'Your account has been deactivated. Please contact support.',
      );
    }

    const subRoles = user.userRoles.map((ur) => ur.role.name as string);
    const permissionsSet = new Set<string>();
    user.userRoles.forEach((ur) => {
      ur.role.permissions.forEach((rp) => {
        permissionsSet.add(rp.permission.key);
      });
    });

    const userRole = user.role as UserRole;
    const refreshSession = await this.tokenService.createRefreshSession(user.id, userRole);
    const sessionId = refreshSession.sessionId || undefined;

    const userPayload: AuthenticatedUser = {
      sub: user.id,
      phone: user.phone,
      role: userRole,
      accountType: userRole,
      sessionId,
      subRoles: subRoles.length > 0 ? subRoles : undefined,
      vendorId: user.vendorProfile?.id,
      partnerId: user.deliveryProfile?.id,
      permissions: Array.from(permissionsSet),
    };

    const accessToken = this.tokenService.createAccessToken(userPayload);

    await this.prisma.auditLog
      .create({
        data: {
          actorId: user.id,
          action: 'USER_LOGIN_GOOGLE',
          entityType: 'USER',
          entityId: user.id,
          metadata: {
            email: googleProfile.email,
            platform: dto.platform || 'unknown',
            role: user.role,
            accountType: userRole,
            sessionId,
          },
        },
      })
      .catch(() => null);

    const userSummary: UserSummaryDto = {
      id: user.id,
      phone: user.phone,
      name: user.name,
      email: user.email,
      role: userRole,
      accountType: userRole,
      sessionId,
      subRoles: subRoles.length > 0 ? subRoles : undefined,
      vendorId: user.vendorProfile?.id,
      partnerId: user.deliveryProfile?.id,
      permissions: Array.from(permissionsSet),
      isActive: user.isActive,
      createdAt: user.createdAt.toISOString(),
    };

    return {
      accessToken,
      refreshToken: refreshSession.refreshToken,
      accountType: userRole,
      sessionId,
      user: userSummary,
    };
  }

  /**
   * Request OTP code for mobile phone scoped by accountType
   */
  async sendOtp(dto: SendOtpDto) {
    const accountType: UserRole = dto.accountType ?? UserRole.CUSTOMER;
    if (!MOBILE_SELF_REG_ROLES.has(accountType)) {
      throw new BadRequestException(
        'Mobile OTP authentication is only supported for CUSTOMER, VENDOR, and DELIVERY_PARTNER accounts.',
      );
    }
    return await this.otpService.sendOtp(dto.phone, accountType);
  }

  /**
   * Verify OTP and issue scoped JWT access token & rotating refresh token
   */
  async verifyOtp(dto: VerifyOtpDto): Promise<AuthResponseDto> {
    const accountType: UserRole = dto.accountType ?? UserRole.CUSTOMER;
    if (!MOBILE_SELF_REG_ROLES.has(accountType)) {
      throw new BadRequestException(
        'Mobile OTP authentication is only supported for CUSTOMER, VENDOR, and DELIVERY_PARTNER accounts.',
      );
    }

    // 1. Verify OTP scoped by (accountType, phone)
    await this.otpService.verifyOtp(dto.phone, dto.otp, accountType);

    // 2. Find or register user scoped by (phone, role=accountType)
    let user = await this.prisma.user.findFirst({
      where: { phone: dto.phone, role: accountType },
      include: {
        vendorProfile: { select: { id: true, verificationStatus: true } },
        deliveryProfile: { select: { id: true, isVerified: true } },
        userRoles: {
          include: {
            role: {
              include: {
                permissions: {
                  include: {
                    permission: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!user) {
      // Self-registration strictly creates the requested mobile workspace role (never ADMIN)
      user = await this.prisma.user.create({
        data: {
          phone: dto.phone,
          role: accountType,
          isActive: true,
        },
        include: {
          vendorProfile: { select: { id: true, verificationStatus: true } },
          deliveryProfile: { select: { id: true, isVerified: true } },
          userRoles: {
            include: {
              role: {
                include: {
                  permissions: {
                    include: {
                      permission: true,
                    },
                  },
                },
              },
            },
          },
        },
      });

      this.logger.log(
        `[USER REGISTRATION] New ${accountType} created: ${user.id} (${dto.phone.slice(0, 3)}****${dto.phone.slice(7)})`,
      );
    }

    if (!user.isActive) {
      throw new UnauthorizedException(
        'Your account has been deactivated. Please contact support.',
      );
    }

    // 3. Assemble permissions and roles
    const subRoles = user.userRoles.map((ur) => ur.role.name as string);
    const permissionsSet = new Set<string>();
    user.userRoles.forEach((ur) => {
      ur.role.permissions.forEach((rp) => {
        permissionsSet.add(rp.permission.key);
      });
    });

    const userRole = user.role as UserRole;

    // 4. Create refresh session first so sessionId is embedded in the access JWT
    const refreshSession = await this.tokenService.createRefreshSession(user.id, userRole);
    const sessionId = refreshSession.sessionId || undefined;

    const userPayload: AuthenticatedUser = {
      sub: user.id,
      phone: user.phone,
      role: userRole,
      accountType: userRole,
      sessionId,
      subRoles: subRoles.length > 0 ? subRoles : undefined,
      vendorId: user.vendorProfile?.id,
      partnerId: user.deliveryProfile?.id,
      permissions: Array.from(permissionsSet),
    };

    const accessToken = this.tokenService.createAccessToken(userPayload);

    // 5. Register Device Token scoped safely to (userId, deviceToken)
    if (dto.deviceToken && dto.platform) {
      await this.upsertDeviceToken(
        user.id,
        dto.deviceToken,
        dto.platform,
        userRole,
      ).catch((err: unknown) => {
        const message = err instanceof Error ? err.message : String(err);
        this.logger.warn(`Failed to store device token: ${message}`);
      });
    }

    // 6. Security Audit Log
    await this.prisma.auditLog
      .create({
        data: {
          actorId: user.id,
          action: 'USER_LOGIN_OTP',
          entityType: 'USER',
          entityId: user.id,
          metadata: {
            platform: dto.platform || 'unknown',
            role: user.role,
            accountType: userRole,
            sessionId,
          },
        },
      })
      .catch(() => null);

    const userSummary: UserSummaryDto = {
      id: user.id,
      phone: user.phone,
      name: user.name,
      email: user.email,
      role: userRole,
      accountType: userRole,
      sessionId,
      subRoles: subRoles.length > 0 ? subRoles : undefined,
      vendorId: user.vendorProfile?.id,
      partnerId: user.deliveryProfile?.id,
      permissions: Array.from(permissionsSet),
      isActive: user.isActive,
      createdAt: user.createdAt.toISOString(),
    };

    return {
      accessToken,
      refreshToken: refreshSession.refreshToken,
      accountType: userRole,
      sessionId,
      user: userSummary,
    };
  }

  /**
   * Rotate refresh token and obtain new access token
   */
  async refreshToken(dto: RefreshTokenDto): Promise<{
    accessToken: string;
    refreshToken: string;
    accountType: UserRole;
    sessionId?: string;
  }> {
    const rawToken = dto.refreshToken;
    const tokenHash = this.tokenService.hashToken(rawToken);

    const record = (await this.prisma.refreshToken.findFirst({
      where: { tokenHash },
      include: {
        user: {
          include: {
            vendorProfile: { select: { id: true } },
            deliveryProfile: { select: { id: true } },
            userRoles: {
              include: {
                role: {
                  include: {
                    permissions: {
                      include: {
                        permission: true,
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    })) as unknown as RefreshTokenLookupRecord | null;

    if (!record || !record.user) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    const user = record.user;
    const userRole = user.role as UserRole;

    if (record.accountType !== undefined && record.accountType !== userRole) {
      await this.tokenService.revokeAllUserTokens(user.id);
      throw new UnauthorizedException('Refresh token account type mismatch');
    }

    const subRoles = user.userRoles.map((ur) => ur.role.name);
    const permissionsSet = new Set<string>();
    user.userRoles.forEach((ur) => {
      ur.role.permissions.forEach((rp) => {
        permissionsSet.add(rp.permission.key);
      });
    });

    const userPayload: AuthenticatedUser = {
      sub: user.id,
      phone: user.phone,
      role: userRole,
      accountType: record.accountType ?? userRole,
      sessionId: record.id,
      subRoles: subRoles.length > 0 ? subRoles : undefined,
      vendorId: user.vendorProfile?.id,
      partnerId: user.deliveryProfile?.id,
      permissions: Array.from(permissionsSet),
    };

    const rotated = await this.tokenService.rotateRefreshToken(rawToken, userPayload);

    return {
      accessToken: rotated.newAccessToken,
      refreshToken: rotated.newRefreshToken,
      accountType: rotated.accountType,
      sessionId: rotated.sessionId,
    };
  }

  /**
   * Logout user and revoke refresh token
   */
  async logout(userId: string, rawRefreshToken?: string): Promise<{ success: boolean }> {
    if (rawRefreshToken) {
      await this.tokenService.revokeRefreshToken(rawRefreshToken);
    } else {
      await this.tokenService.revokeAllUserTokens(userId);
    }

    await this.prisma.auditLog
      .create({
        data: {
          actorId: userId,
          action: 'USER_LOGOUT',
          entityType: 'USER',
          entityId: userId,
        },
      })
      .catch(() => null);

    return { success: true };
  }

  /**
   * Fetch current authenticated user's profile
   */
  async getMe(userId: string): Promise<UserSummaryDto> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        vendorProfile: { select: { id: true, businessName: true, verificationStatus: true } },
        deliveryProfile: { select: { id: true, isVerified: true, isOnline: true } },
        userRoles: {
          include: {
            role: {
              include: {
                permissions: {
                  include: {
                    permission: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    const subRoles = user.userRoles.map((ur) => ur.role.name as string);
    const permissionsSet = new Set<string>();
    user.userRoles.forEach((ur) => {
      ur.role.permissions.forEach((rp) => {
        permissionsSet.add(rp.permission.key);
      });
    });

    const userRole = user.role as UserRole;

    return {
      id: user.id,
      phone: user.phone,
      name: user.name,
      email: user.email,
      role: userRole,
      accountType: userRole,
      subRoles: subRoles.length > 0 ? subRoles : undefined,
      vendorId: user.vendorProfile?.id,
      partnerId: user.deliveryProfile?.id,
      permissions: Array.from(permissionsSet),
      isActive: user.isActive,
      createdAt: user.createdAt.toISOString(),
    };
  }

  /**
   * Register or update FCM device token scoped to (userId, deviceToken)
   */
  async registerDevice(
    userId: string,
    dto: RegisterDeviceDto,
    accountType?: UserRole,
  ): Promise<{ success: boolean }> {
    let resolvedAccountType = accountType;
    if (!resolvedAccountType) {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { role: true },
      });
      resolvedAccountType = (user?.role as UserRole) ?? UserRole.CUSTOMER;
    }

    await this.upsertDeviceToken(
      userId,
      dto.deviceToken,
      dto.platform,
      resolvedAccountType,
    );

    return { success: true };
  }

  private async upsertDeviceToken(
    userId: string,
    deviceToken: string,
    platform: string,
    accountType: UserRole,
  ): Promise<void> {
    const existing = await this.prisma.deviceToken.findFirst({
      where: { userId, deviceToken },
    });

    if (existing) {
      const updateData = {
        platform,
        isActive: true,
        accountType,
      } as unknown as Prisma.DeviceTokenUncheckedUpdateInput;

      await this.prisma.deviceToken.update({
        where: { id: existing.id },
        data: updateData,
      });
      return;
    }

    const createData = {
      userId,
      deviceToken,
      platform,
      isActive: true,
      accountType,
    } as unknown as Prisma.DeviceTokenUncheckedCreateInput;

    await this.prisma.deviceToken.create({
      data: createData,
    });
  }
}
