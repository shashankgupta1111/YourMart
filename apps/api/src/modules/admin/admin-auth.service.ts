import {
  ForbiddenException,
  Injectable,
  Logger,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { UserRole } from '@yourmart/shared-types';
import { PrismaService } from '../../core/database/prisma.service';
import { TokenService } from '../auth/token.service';
import {
  FEATURE_FLAG_KEYS,
  FeatureFlagsService,
} from '../auth/feature-flags.service';
import { GoogleAuthService } from '../auth/google-auth.service';
import { AuthenticatedUser } from '../auth/decorators/current-user.decorator';
import { AdminGoogleLoginDto } from '../auth/dto/google-login.dto';
import { AdminLoginDto } from './dto/admin-login.dto';

export interface AdminUserProfile {
  id: string;
  email: string | null;
  name: string | null;
  phone: string;
  role: UserRole;
  subRoles: string[];
  permissions: string[];
}

export interface AdminAuthResult {
  accessToken: string;
  refreshToken: string;
  user: AdminUserProfile;
}

interface AdminUserRecord {
  id: string;
  email: string | null;
  name: string | null;
  phone: string;
  passwordHash: string | null;
  role: string;
  isActive: boolean;
  userRoles?: Array<{
    role: {
      name: string;
      permissions?: Array<{
        permission: {
          key: string;
        };
      }>;
    };
  }>;
}

@Injectable()
export class AdminAuthService {
  private readonly logger = new Logger(AdminAuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tokenService: TokenService,
    @Optional() private readonly featureFlagsService?: FeatureFlagsService,
    @Optional() private readonly googleAuthService?: GoogleAuthService,
  ) {}

  async loginWithGoogle(dto: AdminGoogleLoginDto): Promise<AdminAuthResult> {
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

    const googleProfile = await this.googleAuthService.verifyIdToken(dto.idToken);

    const user = (await this.prisma.user.findFirst({
      where: {
        role: UserRole.ADMIN,
        OR: [{ googleId: googleProfile.googleId }, { email: googleProfile.email }],
      },
      include: {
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
    })) as unknown as AdminUserRecord | null;

    if (!user) {
      throw new UnauthorizedException(
        `No admin account found for ${googleProfile.email}. Admin accounts must be provisioned by a Super Admin.`,
      );
    }

    if (!user.isActive) {
      throw new UnauthorizedException('Admin account is suspended or inactive');
    }

    if ((user.role as UserRole) !== UserRole.ADMIN) {
      throw new UnauthorizedException('Account does not have admin privileges');
    }

    await this.prisma.user
      .update({
        where: { id: user.id },
        data: {
          googleId: googleProfile.googleId,
          name: user.name ?? googleProfile.name,
        },
      })
      .catch(() => null);

    const profile = this.toAdminProfile(user);
    const session = await this.tokenService.createRefreshSession(user.id, UserRole.ADMIN);

    const payload: AuthenticatedUser = {
      sub: user.id,
      phone: user.phone,
      role: UserRole.ADMIN,
      accountType: UserRole.ADMIN,
      sessionId: session.sessionId,
      subRoles: profile.subRoles,
      permissions: profile.permissions,
    };

    const accessToken = this.tokenService.createAccessToken(payload);

    await this.prisma.auditLog.create({
      data: {
        actorId: user.id,
        action: 'ADMIN_LOGIN_GOOGLE',
        entityType: 'USER',
        entityId: user.id,
        metadata: { email: user.email, subRoles: profile.subRoles },
      },
    });

    this.logger.log(`[ADMIN GOOGLE LOGIN] Admin ${user.id} (${user.email}) signed in`);

    return {
      accessToken,
      refreshToken: session.refreshToken,
      user: profile,
    };
  }

  async login(dto: AdminLoginDto): Promise<AdminAuthResult> {
    const normalizedEmail = dto.email.trim().toLowerCase();

    const user = (await this.prisma.user.findFirst({
      where: {
        email: normalizedEmail,
        role: UserRole.ADMIN,
      },
      include: {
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
    })) as unknown as AdminUserRecord | null;

    if (!user || !user.passwordHash) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (!user.isActive) {
      throw new UnauthorizedException('Admin account is suspended or inactive');
    }

    if ((user.role as UserRole) !== UserRole.ADMIN) {
      throw new UnauthorizedException('Account does not have admin privileges');
    }

    const passwordMatches = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordMatches) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const profile = this.toAdminProfile(user);
    const session = await this.tokenService.createRefreshSession(user.id, UserRole.ADMIN);

    const payload: AuthenticatedUser = {
      sub: user.id,
      phone: user.phone,
      role: UserRole.ADMIN,
      accountType: UserRole.ADMIN,
      sessionId: session.sessionId,
      subRoles: profile.subRoles,
      permissions: profile.permissions,
    };

    const accessToken = this.tokenService.createAccessToken(payload);

    await this.prisma.auditLog.create({
      data: {
        actorId: user.id,
        action: 'ADMIN_LOGIN',
        entityType: 'USER',
        entityId: user.id,
        metadata: { email: user.email, subRoles: profile.subRoles },
      },
    });

    this.logger.log(`[ADMIN LOGIN] Admin ${user.id} (${user.email}) signed in`);

    return {
      accessToken,
      refreshToken: session.refreshToken,
      user: profile,
    };
  }

  async refresh(rawRefreshToken: string | null): Promise<AdminAuthResult> {
    if (!rawRefreshToken) {
      throw new UnauthorizedException('Admin refresh token is missing');
    }

    const tokenHash = this.tokenService.hashToken(rawRefreshToken);

    const tokenRecord = (await this.prisma.refreshToken.findFirst({
      where: { tokenHash },
      include: {
        user: {
          include: {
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
    })) as unknown as {
      id: string;
      userId: string;
      isRevoked: boolean;
      expiresAt: Date;
      user: AdminUserRecord | null;
    } | null;

    if (!tokenRecord || !tokenRecord.user) {
      throw new UnauthorizedException('Invalid admin refresh token');
    }

    const user = tokenRecord.user;
    if ((user.role as UserRole) !== UserRole.ADMIN || !user.isActive) {
      throw new UnauthorizedException('Admin session is no longer valid');
    }

    const profile = this.toAdminProfile(user);
    const payload: AuthenticatedUser = {
      sub: user.id,
      phone: user.phone,
      role: UserRole.ADMIN,
      accountType: UserRole.ADMIN,
      subRoles: profile.subRoles,
      permissions: profile.permissions,
    };

    const rotated = await this.tokenService.rotateRefreshToken(rawRefreshToken, payload);

    return {
      accessToken: rotated.newAccessToken,
      refreshToken: rotated.newRefreshToken,
      user: profile,
    };
  }

  async logout(rawRefreshToken: string | null): Promise<{ loggedOut: true }> {
    if (rawRefreshToken) {
      await this.tokenService.revokeRefreshToken(rawRefreshToken);
    }
    return { loggedOut: true };
  }

  async getMe(adminId: string): Promise<AdminUserProfile> {
    const user = (await this.prisma.user.findUnique({
      where: { id: adminId },
      include: {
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
    })) as unknown as AdminUserRecord | null;

    if (!user || !user.isActive || (user.role as UserRole) !== UserRole.ADMIN) {
      throw new UnauthorizedException('Admin account is inactive or unauthorized');
    }

    return this.toAdminProfile(user);
  }

  private toAdminProfile(user: AdminUserRecord): AdminUserProfile {
    const subRoles = (user.userRoles ?? []).map((ur) => ur.role.name);
    const permissions = Array.from(
      new Set(
        (user.userRoles ?? []).flatMap((ur) =>
          (ur.role.permissions ?? []).map((rp) => rp.permission.key),
        ),
      ),
    );

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      phone: user.phone,
      role: UserRole.ADMIN,
      subRoles,
      permissions,
    };
  }
}
