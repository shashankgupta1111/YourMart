import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service';

export const FEATURE_FLAG_KEYS = {
  GOOGLE_LOGIN_ENABLED: 'google_login_enabled',
} as const;

export interface FeatureFlagItem {
  id: string;
  key: string;
  name: string;
  description: string | null;
  enabled: boolean;
  updatedById: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface PublicAuthConfig {
  googleLoginEnabled: boolean;
  googleClientId: string | null;
  devGoogleAuthAvailable: boolean;
}

const DEFAULT_FLAGS: Array<{
  key: string;
  name: string;
  description: string;
  enabled: boolean;
}> = [
  {
    key: FEATURE_FLAG_KEYS.GOOGLE_LOGIN_ENABLED,
    name: 'Google Login',
    description:
      'Allow users (Admin, Customer, Vendor, Delivery Partner) to sign in with Google OAuth.',
    enabled: false,
  },
];

@Injectable()
export class FeatureFlagsService {
  private readonly logger = new Logger(FeatureFlagsService.name);

  constructor(private readonly prisma: PrismaService) {}

  private async ensureDefaultFlags(): Promise<void> {
    for (const def of DEFAULT_FLAGS) {
      await this.prisma.featureFlag.upsert({
        where: { key: def.key },
        update: {},
        create: {
          key: def.key,
          name: def.name,
          description: def.description,
          enabled: def.enabled,
        },
      });
    }
  }

  async listFlags(): Promise<FeatureFlagItem[]> {
    await this.ensureDefaultFlags();
    return await this.prisma.featureFlag.findMany({
      orderBy: { name: 'asc' },
    });
  }

  async isEnabled(key: string): Promise<boolean> {
    const flag = await this.prisma.featureFlag.findUnique({
      where: { key },
      select: { enabled: true },
    });
    return flag?.enabled ?? false;
  }

  async updateFlag(
    adminId: string,
    key: string,
    enabled: boolean,
  ): Promise<FeatureFlagItem> {
    await this.ensureDefaultFlags();

    const existing = await this.prisma.featureFlag.findUnique({
      where: { key },
    });
    if (!existing) {
      throw new NotFoundException(`Feature flag '${key}' not found`);
    }

    const updated = await this.prisma.featureFlag.update({
      where: { key },
      data: {
        enabled,
        updatedById: adminId,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorId: adminId,
        action: 'FEATURE_FLAG_UPDATED',
        entityType: 'FEATURE_FLAG',
        entityId: updated.id,
        metadata: {
          key: updated.key,
          previousValue: existing.enabled,
          newValue: updated.enabled,
        },
      },
    });

    this.logger.log(
      `[FEATURE FLAG] ${updated.key} set to ${updated.enabled} by admin ${adminId}`,
    );

    return updated;
  }

  async getPublicAuthConfig(): Promise<PublicAuthConfig> {
    const googleLoginEnabled = await this.isEnabled(
      FEATURE_FLAG_KEYS.GOOGLE_LOGIN_ENABLED,
    );
    const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim() || null;
    const isProd = process.env.NODE_ENV === 'production';

    return {
      googleLoginEnabled,
      googleClientId,
      devGoogleAuthAvailable: !isProd && !googleClientId,
    };
  }
}
