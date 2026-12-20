import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service';
import { UpdateAppVersionPolicyDto } from './dto/update-app-version-policy.dto';

export type MobilePlatform = 'android' | 'ios';
export type MobileUpdateType = 'NONE' | 'SOFT' | 'FORCE';

export interface MobileAppVersionPolicyRecord {
  id: string;
  platform: string;
  latestVersion: string;
  minSupportedVersion: string;
  softUpdateEnabled: boolean;
  forceUpdateEnabled: boolean;
  storeUrl: string | null;
  updateTitle: string | null;
  updateMessage: string | null;
  updatedById: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface MobileUpdateCheckResult {
  platform: MobilePlatform;
  currentVersion: string;
  latestVersion: string;
  minSupportedVersion: string;
  updateType: MobileUpdateType;
  storeUrl: string | null;
  title: string;
  message: string;
}

const DEFAULT_POLICIES: Record<
  MobilePlatform,
  {
    latestVersion: string;
    minSupportedVersion: string;
    softUpdateEnabled: boolean;
    forceUpdateEnabled: boolean;
    storeUrl: string;
    updateTitle: string;
    updateMessage: string;
  }
> = {
  android: {
    latestVersion: '1.0.0',
    minSupportedVersion: '1.0.0',
    softUpdateEnabled: false,
    forceUpdateEnabled: false,
    storeUrl: 'https://play.google.com/store/apps/details?id=com.yourmart',
    updateTitle: 'Update YourMart App',
    updateMessage:
      'A newer version of YourMart is available with faster checkout, improved tracking, and bug fixes.',
  },
  ios: {
    latestVersion: '1.0.0',
    minSupportedVersion: '1.0.0',
    softUpdateEnabled: false,
    forceUpdateEnabled: false,
    storeUrl: 'https://apps.apple.com/app/yourmart/id0000000000',
    updateTitle: 'Update YourMart App',
    updateMessage:
      'A newer version of YourMart is available with faster checkout, improved tracking, and bug fixes.',
  },
};

/**
 * Compares two semantic version strings (e.g. "1.2.10" vs "1.2.3").
 * Returns -1 if a < b, 0 if equal, 1 if a > b.
 */
export function compareSemver(a: string, b: string): number {
  const parse = (v: string): [number, number, number] => {
    const cleaned = v.trim().replace(/^v/i, '');
    const parts = cleaned.split('.').map((p) => {
      const n = Number.parseInt(p, 10);
      return Number.isFinite(n) && n >= 0 ? n : 0;
    });
    return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
  };

  const [aMaj, aMin, aPat] = parse(a);
  const [bMaj, bMin, bPat] = parse(b);

  if (aMaj !== bMaj) return aMaj < bMaj ? -1 : 1;
  if (aMin !== bMin) return aMin < bMin ? -1 : 1;
  if (aPat !== bPat) return aPat < bPat ? -1 : 1;
  return 0;
}

export function normalizePlatform(raw: string): MobilePlatform {
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'android' || normalized === 'ios') {
    return normalized;
  }
  throw new BadRequestException(
    `Unsupported platform '${raw}'. Must be 'android' or 'ios'.`,
  );
}

const POLICY_CACHE_TTL_MS = 60_000;

@Injectable()
export class AppVersionService {
  private readonly logger = new Logger(AppVersionService.name);
  private defaultsEnsured = false;
  private policyCache = new Map<
    MobilePlatform,
    { record: MobileAppVersionPolicyRecord; expiresAt: number }
  >();

  constructor(private readonly prisma: PrismaService) {}

  private async ensureDefaultPolicies(): Promise<void> {
    if (this.defaultsEnsured) {
      return;
    }
    const platforms: MobilePlatform[] = ['android', 'ios'];
    for (const platform of platforms) {
      const def = DEFAULT_POLICIES[platform];
      await this.prisma.mobileAppVersionPolicy.upsert({
        where: { platform },
        update: {},
        create: {
          platform,
          latestVersion: def.latestVersion,
          minSupportedVersion: def.minSupportedVersion,
          softUpdateEnabled: def.softUpdateEnabled,
          forceUpdateEnabled: def.forceUpdateEnabled,
          storeUrl: def.storeUrl,
          updateTitle: def.updateTitle,
          updateMessage: def.updateMessage,
        },
      });
    }
    this.defaultsEnsured = true;
  }

  async listPolicies(): Promise<MobileAppVersionPolicyRecord[]> {
    await this.ensureDefaultPolicies();
    return await this.prisma.mobileAppVersionPolicy.findMany({
      orderBy: { platform: 'asc' },
    });
  }

  async updatePolicy(
    adminId: string,
    rawPlatform: string,
    dto: UpdateAppVersionPolicyDto,
  ): Promise<MobileAppVersionPolicyRecord> {
    const platform = normalizePlatform(rawPlatform);

    if (compareSemver(dto.minSupportedVersion, dto.latestVersion) > 0) {
      throw new BadRequestException(
        'minSupportedVersion cannot be greater than latestVersion.',
      );
    }

    await this.ensureDefaultPolicies();

    const existing = await this.prisma.mobileAppVersionPolicy.findUnique({
      where: { platform },
    });

    const updated = await this.prisma.mobileAppVersionPolicy.update({
      where: { platform },
      data: {
        latestVersion: dto.latestVersion.trim(),
        minSupportedVersion: dto.minSupportedVersion.trim(),
        softUpdateEnabled: dto.softUpdateEnabled,
        forceUpdateEnabled: dto.forceUpdateEnabled,
        storeUrl: dto.storeUrl?.trim() || null,
        updateTitle: dto.updateTitle?.trim() || null,
        updateMessage: dto.updateMessage?.trim() || null,
        updatedById: adminId,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorId: adminId,
        action: 'APP_VERSION_POLICY_UPDATED',
        entityType: 'MOBILE_APP_VERSION_POLICY',
        entityId: updated.id,
        metadata: {
          platform,
          previous: existing
            ? {
                latestVersion: existing.latestVersion,
                minSupportedVersion: existing.minSupportedVersion,
                softUpdateEnabled: existing.softUpdateEnabled,
                forceUpdateEnabled: existing.forceUpdateEnabled,
              }
            : null,
          next: {
            latestVersion: updated.latestVersion,
            minSupportedVersion: updated.minSupportedVersion,
            softUpdateEnabled: updated.softUpdateEnabled,
            forceUpdateEnabled: updated.forceUpdateEnabled,
          },
        },
      },
    });

    this.policyCache.set(platform, {
      record: updated,
      expiresAt: Date.now() + POLICY_CACHE_TTL_MS,
    });

    this.logger.log(
      `[APP VERSION] ${platform} updated by admin ${adminId}: latest=${updated.latestVersion}, min=${updated.minSupportedVersion}, soft=${updated.softUpdateEnabled}, force=${updated.forceUpdateEnabled}`,
    );

    return updated;
  }

  async checkMobileUpdate(
    rawPlatform: string,
    rawCurrentVersion: string,
  ): Promise<MobileUpdateCheckResult> {
    const platform = normalizePlatform(rawPlatform);
    const currentVersion = (rawCurrentVersion || '1.0.0').trim();

    let policy: MobileAppVersionPolicyRecord | null = null;
    const cached = this.policyCache.get(platform);
    if (cached && cached.expiresAt > Date.now()) {
      policy = cached.record;
    } else {
      await this.ensureDefaultPolicies();
      policy = await this.prisma.mobileAppVersionPolicy.findUnique({
        where: { platform },
      });
      if (policy) {
        this.policyCache.set(platform, {
          record: policy,
          expiresAt: Date.now() + POLICY_CACHE_TTL_MS,
        });
      }
    }

    const fallback = DEFAULT_POLICIES[platform];
    const latestVersion = policy?.latestVersion ?? fallback.latestVersion;
    const minSupportedVersion =
      policy?.minSupportedVersion ?? fallback.minSupportedVersion;
    const forceUpdateEnabled = policy?.forceUpdateEnabled ?? false;
    const softUpdateEnabled = policy?.softUpdateEnabled ?? false;

    let updateType: MobileUpdateType = 'NONE';
    if (
      forceUpdateEnabled &&
      compareSemver(currentVersion, minSupportedVersion) < 0
    ) {
      updateType = 'FORCE';
    } else if (
      softUpdateEnabled &&
      compareSemver(currentVersion, latestVersion) < 0
    ) {
      updateType = 'SOFT';
    }

    const defaultTitle =
      updateType === 'FORCE'
        ? 'Update Required'
        : 'New Version Available';
    const defaultMessage =
      updateType === 'FORCE'
        ? `Please update YourMart to version ${latestVersion} to continue using the app.`
        : `YourMart v${latestVersion} is now available with new features and improvements.`;

    return {
      platform,
      currentVersion,
      latestVersion,
      minSupportedVersion,
      updateType,
      storeUrl: policy?.storeUrl ?? fallback.storeUrl,
      title: policy?.updateTitle?.trim() || defaultTitle,
      message: policy?.updateMessage?.trim() || defaultMessage,
    };
  }
}
