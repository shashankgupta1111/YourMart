import { Injectable, UnauthorizedException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as crypto from 'crypto';
import { UserRole } from '@yourmart/shared-types';
import { PrismaService } from '../../core/database/prisma.service';
import { AuthenticatedUser } from './decorators/current-user.decorator';

const KNOWN_INSECURE_SECRETS = new Set<string>([
  'yourmart_super_secure_access_secret_min32chars_test',
  'yourmart_super_secure_access_secret_change_in_production_min32chars',
  'yourmart_super_secure_refresh_secret_min32chars_test',
  'yourmart_super_secure_refresh_secret_change_in_production_min32chars',
  'dev_secret',
  'secret',
  'changeme',
]);

const MIN_PRODUCTION_SECRET_LENGTH = 32;
const VALID_USER_ROLES = new Set<string>(Object.values(UserRole));

export interface JwtPayload extends AuthenticatedUser {
  accountType: UserRole;
  iat: number;
  exp: number;
}

export interface RefreshSessionResult {
  refreshToken: string;
  sessionId: string;
  accountType: UserRole;
}

interface RefreshTokenWithUser {
  id: string;
  userId: string;
  tokenHash: string;
  isRevoked: boolean;
  expiresAt: Date;
  accountType?: UserRole;
  user: {
    id: string;
    isActive: boolean;
    role?: string;
  };
}

@Injectable()
export class TokenService {
  private readonly accessSecret: string;
  private readonly refreshSecret: string;
  private readonly accessExpiresInSeconds: number; // 15 minutes = 900s
  private readonly refreshExpiresInDays: number; // 7 days

  constructor(private readonly prisma: PrismaService) {
    const isProd = process.env.NODE_ENV === 'production';
    const rawAccessSecret = process.env.JWT_ACCESS_SECRET?.trim() ?? '';
    const rawRefreshSecret = process.env.JWT_REFRESH_SECRET?.trim() ?? '';

    if (isProd) {
      if (
        rawAccessSecret.length < MIN_PRODUCTION_SECRET_LENGTH ||
        KNOWN_INSECURE_SECRETS.has(rawAccessSecret)
      ) {
        throw new Error(
          'FATAL: JWT_ACCESS_SECRET must be set to a strong non-default secret (>= 32 chars) in production.',
        );
      }

      if (
        rawRefreshSecret.length < MIN_PRODUCTION_SECRET_LENGTH ||
        KNOWN_INSECURE_SECRETS.has(rawRefreshSecret)
      ) {
        throw new Error(
          'FATAL: JWT_REFRESH_SECRET must be set to a strong non-default secret (>= 32 chars) in production.',
        );
      }

      if (rawAccessSecret === rawRefreshSecret) {
        throw new Error(
          'FATAL: JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be distinct in production.',
        );
      }
    }

    this.accessSecret =
      rawAccessSecret.length > 0
        ? rawAccessSecret
        : 'yourmart_super_secure_access_secret_min32chars_test';
    this.refreshSecret =
      rawRefreshSecret.length > 0
        ? rawRefreshSecret
        : 'yourmart_super_secure_refresh_secret_min32chars_test';
    this.accessExpiresInSeconds = 15 * 60; // 15 minutes
    this.refreshExpiresInDays = 7;
  }

  /**
   * Create signed HMAC-SHA256 JWT Access Token (RFC 7519 compliant)
   */
  createAccessToken(user: AuthenticatedUser): string {
    const now = Math.floor(Date.now() / 1000);
    const exp = now + this.accessExpiresInSeconds;
    const accountType = user.accountType ?? user.role;

    const header = { alg: 'HS256', typ: 'JWT' };
    const payload: JwtPayload = {
      ...user,
      accountType,
      iat: now,
      exp,
    };

    const headerB64 = Buffer.from(JSON.stringify(header)).toString('base64url');
    const payloadB64 = Buffer.from(JSON.stringify(payload)).toString('base64url');

    const signature = crypto
      .createHmac('sha256', this.accessSecret)
      .update(`${headerB64}.${payloadB64}`)
      .digest('base64url');

    return `${headerB64}.${payloadB64}.${signature}`;
  }

  /**
   * Verify and decode HMAC-SHA256 JWT Access Token
   */
  verifyAccessToken(token: string): JwtPayload | null {
    try {
      const parts = token.split('.');
      if (parts.length !== 3) return null;

      const [headerB64, payloadB64, signatureB64] = parts;
      if (!headerB64 || !payloadB64 || !signatureB64) return null;

      const expectedSignature = crypto
        .createHmac('sha256', this.accessSecret)
        .update(`${headerB64}.${payloadB64}`)
        .digest('base64url');

      const sigBuf = Buffer.from(signatureB64);
      const expectedBuf = Buffer.from(expectedSignature);
      if (sigBuf.length !== expectedBuf.length) {
        return null;
      }

      const isValid = crypto.timingSafeEqual(sigBuf, expectedBuf);
      if (!isValid) return null;

      const parsed: unknown = JSON.parse(
        Buffer.from(payloadB64, 'base64url').toString('utf8'),
      );
      if (!this.isValidJwtPayload(parsed)) {
        return null;
      }

      const now = Math.floor(Date.now() / 1000);
      if (parsed.exp && parsed.exp < now) {
        return null; // Expired
      }

      const accountType = parsed.accountType ?? parsed.role;
      if (accountType !== parsed.role) {
        return null;
      }

      return {
        ...parsed,
        accountType,
      };
    } catch {
      return null;
    }
  }

  /**
   * Generate an unguessable 96-hex-character Refresh Token, persist hashed session in PostgreSQL,
   * and return the raw token together with the persisted session ID.
   */
  async createRefreshSession(
    userId: string,
    accountType: UserRole = UserRole.CUSTOMER,
  ): Promise<RefreshSessionResult> {
    const rawToken = crypto.randomBytes(48).toString('hex');
    const tokenHash = this.hashToken(rawToken);

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + this.refreshExpiresInDays);

    const createData = {
      userId,
      tokenHash,
      expiresAt,
      isRevoked: false,
      accountType,
    } as unknown as Prisma.RefreshTokenUncheckedCreateInput;

    const created = await this.prisma.refreshToken.create({
      data: createData,
    });

    return {
      refreshToken: rawToken,
      sessionId: created?.id ?? '',
      accountType,
    };
  }

  /**
   * Generate an unguessable 96-hex-character Refresh Token and store hashed in PostgreSQL
   */
  async createRefreshToken(
    userId: string,
    accountType: UserRole = UserRole.CUSTOMER,
  ): Promise<string> {
    const session = await this.createRefreshSession(userId, accountType);
    return session.refreshToken;
  }

  /**
   * Rotate refresh token: verify existence, not expired, not revoked, accountType/role consistency,
   * then atomically replace.
   */
  async rotateRefreshToken(
    rawRefreshToken: string,
    userPayload: AuthenticatedUser,
  ): Promise<{
    newAccessToken: string;
    newRefreshToken: string;
    accountType: UserRole;
    sessionId?: string;
  }> {
    const tokenHash = this.hashToken(rawRefreshToken);

    const record = (await this.prisma.refreshToken.findFirst({
      where: { tokenHash },
      include: { user: true },
    })) as unknown as RefreshTokenWithUser | null;

    if (!record) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (record.isRevoked) {
      // Security warning: attempted reuse of revoked token! Revoke all tokens for this user
      await this.revokeAllUserTokens(record.userId);
      throw new UnauthorizedException(
        'Revoked token reuse detected. All active sessions invalidated.',
      );
    }

    if (new Date() > record.expiresAt) {
      throw new UnauthorizedException('Refresh token has expired');
    }

    if (!record.user || !record.user.isActive) {
      throw new UnauthorizedException('User account is inactive');
    }

    // Enforce accountType <-> user.role consistency during refresh rotation
    if (record.accountType !== undefined && record.user.role !== undefined) {
      if (record.user.role !== record.accountType) {
        await this.revokeAllUserTokens(record.userId);
        throw new UnauthorizedException('Refresh token account type mismatch');
      }
    }

    if (record.user.role !== undefined && record.user.role !== userPayload.role) {
      throw new UnauthorizedException('Refresh token role mismatch');
    }

    if (
      record.accountType !== undefined &&
      userPayload.accountType !== undefined &&
      record.accountType !== userPayload.accountType
    ) {
      throw new UnauthorizedException('Refresh token workspace mismatch');
    }

    const effectiveAccountType: UserRole =
      record.accountType ?? userPayload.accountType ?? userPayload.role;

    // Atomically revoke current refresh token and generate new one
    const newRawToken = crypto.randomBytes(48).toString('hex');
    const newTokenHash = this.hashToken(newRawToken);

    const newExpiresAt = new Date();
    newExpiresAt.setDate(newExpiresAt.getDate() + this.refreshExpiresInDays);

    const nextTokenData = {
      userId: record.userId,
      tokenHash: newTokenHash,
      expiresAt: newExpiresAt,
      isRevoked: false,
      accountType: effectiveAccountType,
    } as unknown as Prisma.RefreshTokenUncheckedCreateInput;

    const [, createdToken] = await this.prisma.$transaction([
      this.prisma.refreshToken.update({
        where: { id: record.id },
        data: { isRevoked: true },
      }),
      this.prisma.refreshToken.create({
        data: nextTokenData,
      }),
    ]);

    const newSessionId = createdToken?.id ?? userPayload.sessionId;
    const newAccessToken = this.createAccessToken({
      ...userPayload,
      accountType: effectiveAccountType,
      sessionId: newSessionId,
    });

    return {
      newAccessToken,
      newRefreshToken: newRawToken,
      accountType: effectiveAccountType,
      sessionId: newSessionId,
    };
  }

  /**
   * Revoke a single refresh token (on logout)
   */
  async revokeRefreshToken(rawRefreshToken: string): Promise<void> {
    const tokenHash = this.hashToken(rawRefreshToken);
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash },
      data: { isRevoked: true },
    });
  }

  /**
   * Revoke all tokens for a user (on password change, account suspension, or breach detection)
   */
  async revokeAllUserTokens(userId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { userId, isRevoked: false },
      data: { isRevoked: true },
    });
  }

  /**
   * Compute SHA-256 hash for refresh token persistence and lookup
   */
  hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  private isValidJwtPayload(value: unknown): value is JwtPayload {
    if (typeof value !== 'object' || value === null) {
      return false;
    }
    const candidate = value as Record<string, unknown>;
    return (
      typeof candidate.sub === 'string' &&
      candidate.sub.length > 0 &&
      typeof candidate.phone === 'string' &&
      typeof candidate.role === 'string' &&
      VALID_USER_ROLES.has(candidate.role) &&
      (candidate.accountType === undefined ||
        (typeof candidate.accountType === 'string' &&
          VALID_USER_ROLES.has(candidate.accountType)))
    );
  }
}
