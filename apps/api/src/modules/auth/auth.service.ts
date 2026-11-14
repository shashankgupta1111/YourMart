import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service';
import { OtpService } from './otp.service';
import { TokenService } from './token.service';
import { SendOtpDto } from './dto/send-otp.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { RegisterDeviceDto } from './dto/register-device.dto';
import { AuthResponseDto, UserSummaryDto } from './dto/auth-response.dto';
import { AuthenticatedUser } from './decorators/current-user.decorator';
import { UserRole } from '@yourmart/shared-types';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly otpService: OtpService,
    private readonly tokenService: TokenService,
  ) {}

  /**
   * Request OTP code for mobile phone
   */
  async sendOtp(dto: SendOtpDto) {
    return await this.otpService.sendOtp(dto.phone);
  }

  /**
   * Verify OTP and issue JWT access token & rotating refresh token
   */
  async verifyOtp(dto: VerifyOtpDto): Promise<AuthResponseDto> {
    // 1. Verify OTP
    await this.otpService.verifyOtp(dto.phone, dto.otp);

    // 2. Find or register user (default new registration is strictly CUSTOMER)
    let user = await this.prisma.user.findUnique({
      where: { phone: dto.phone },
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
      // New user self-registration: strictly CUSTOMER
      user = await this.prisma.user.create({
        data: {
          phone: dto.phone,
          role: UserRole.CUSTOMER,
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

      this.logger.log(`[USER REGISTRATION] New customer created: ${user.id} (${dto.phone})`);
    }

    if (!user.isActive) {
      throw new UnauthorizedException('Your account has been deactivated. Please contact support.');
    }

    // 3. Assemble permissions and roles
    const subRoles = user.userRoles.map((ur) => ur.role.name as string);
    const permissionsSet = new Set<string>();
    user.userRoles.forEach((ur) => {
      ur.role.permissions.forEach((rp) => {
        permissionsSet.add(rp.permission.key);
      });
    });

    const userPayload: AuthenticatedUser = {
      sub: user.id,
      phone: user.phone,
      role: user.role as UserRole,
      subRoles: subRoles.length > 0 ? subRoles : undefined,
      vendorId: user.vendorProfile?.id,
      partnerId: user.deliveryProfile?.id,
      permissions: Array.from(permissionsSet),
    };

    // 4. Generate JWT tokens
    const accessToken = this.tokenService.createAccessToken(userPayload);
    const refreshToken = await this.tokenService.createRefreshToken(user.id);

    // 5. Register Device Token if provided
    if (dto.deviceToken && dto.platform) {
      await this.prisma.deviceToken.upsert({
        where: { deviceToken: dto.deviceToken },
        update: {
          userId: user.id,
          platform: dto.platform,
          isActive: true,
        },
        create: {
          userId: user.id,
          deviceToken: dto.deviceToken,
          platform: dto.platform,
          isActive: true,
        },
      }).catch((err) => {
        this.logger.warn(`Failed to store device token: ${err.message}`);
      });
    }

    // 6. Security Audit Log
    await this.prisma.auditLog.create({
      data: {
        actorId: user.id,
        action: 'USER_LOGIN_OTP',
        entityType: 'USER',
        entityId: user.id,
        metadata: {
          platform: dto.platform || 'unknown',
          role: user.role,
        },
      },
    }).catch(() => null);

    const userSummary: UserSummaryDto = {
      id: user.id,
      phone: user.phone,
      name: user.name,
      email: user.email,
      role: user.role as UserRole,
      subRoles: subRoles.length > 0 ? subRoles : undefined,
      vendorId: user.vendorProfile?.id,
      partnerId: user.deliveryProfile?.id,
      permissions: Array.from(permissionsSet),
      isActive: user.isActive,
      createdAt: user.createdAt.toISOString(),
    };

    return {
      accessToken,
      refreshToken,
      user: userSummary,
    };
  }

  /**
   * Rotate refresh token and obtain new access token
   */
  async refreshToken(dto: RefreshTokenDto): Promise<{ accessToken: string; refreshToken: string }> {
    const rawToken = dto.refreshToken;
    const tokenHash = (this.tokenService as any).hashToken(rawToken);

    const record = await this.prisma.refreshToken.findFirst({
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
    });

    if (!record || !record.user) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    const user = record.user;
    const subRoles = user.userRoles.map((ur) => ur.role.name as string);
    const permissionsSet = new Set<string>();
    user.userRoles.forEach((ur) => {
      ur.role.permissions.forEach((rp) => {
        permissionsSet.add(rp.permission.key);
      });
    });

    const userPayload: AuthenticatedUser = {
      sub: user.id,
      phone: user.phone,
      role: user.role as UserRole,
      subRoles: subRoles.length > 0 ? subRoles : undefined,
      vendorId: user.vendorProfile?.id,
      partnerId: user.deliveryProfile?.id,
      permissions: Array.from(permissionsSet),
    };

    const rotated = await this.tokenService.rotateRefreshToken(rawToken, userPayload);

    return {
      accessToken: rotated.newAccessToken,
      refreshToken: rotated.newRefreshToken,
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

    await this.prisma.auditLog.create({
      data: {
        actorId: userId,
        action: 'USER_LOGOUT',
        entityType: 'USER',
        entityId: userId,
      },
    }).catch(() => null);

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

    return {
      id: user.id,
      phone: user.phone,
      name: user.name,
      email: user.email,
      role: user.role as UserRole,
      subRoles: subRoles.length > 0 ? subRoles : undefined,
      vendorId: user.vendorProfile?.id,
      partnerId: user.deliveryProfile?.id,
      permissions: Array.from(permissionsSet),
      isActive: user.isActive,
      createdAt: user.createdAt.toISOString(),
    };
  }

  /**
   * Register or update FCM device token
   */
  async registerDevice(userId: string, dto: RegisterDeviceDto): Promise<{ success: boolean }> {
    await this.prisma.deviceToken.upsert({
      where: { deviceToken: dto.deviceToken },
      update: {
        userId,
        platform: dto.platform,
        isActive: true,
      },
      create: {
        userId,
        deviceToken: dto.deviceToken,
        platform: dto.platform,
        isActive: true,
      },
    });

    return { success: true };
  }
}
