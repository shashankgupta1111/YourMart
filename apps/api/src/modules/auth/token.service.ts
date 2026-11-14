import { Injectable, UnauthorizedException } from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService } from '../../core/database/prisma.service';
import { AuthenticatedUser } from './decorators/current-user.decorator';

export interface JwtPayload extends AuthenticatedUser {
  iat: number;
  exp: number;
}

@Injectable()
export class TokenService {
  private readonly accessSecret: string;
  private readonly accessExpiresInSeconds: number; // 15 minutes = 900s
  private readonly refreshExpiresInDays: number; // 7 days

  constructor(private readonly prisma: PrismaService) {
    this.accessSecret = process.env.JWT_ACCESS_SECRET || 'yourmart_super_secure_access_secret_min32chars_test';
    this.accessExpiresInSeconds = 15 * 60; // 15 minutes
    this.refreshExpiresInDays = 7;
  }

  /**
   * Create signed HMAC-SHA256 JWT Access Token (RFC 7519 compliant)
   */
  createAccessToken(user: AuthenticatedUser): string {
    const now = Math.floor(Date.now() / 1000);
    const exp = now + this.accessExpiresInSeconds;

    const header = { alg: 'HS256', typ: 'JWT' };
    const payload: JwtPayload = {
      ...user,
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

      const isValid = crypto.timingSafeEqual(
        Buffer.from(signatureB64),
        Buffer.from(expectedSignature),
      );

      if (!isValid) return null;

      const payload: JwtPayload = JSON.parse(
        Buffer.from(payloadB64, 'base64url').toString('utf8'),
      );

      const now = Math.floor(Date.now() / 1000);
      if (payload.exp && payload.exp < now) {
        return null; // Expired
      }

      return payload;
    } catch {
      return null;
    }
  }

  /**
   * Generate an unguessable 96-hex-character Refresh Token and store hashed in PostgreSQL
   */
  async createRefreshToken(userId: string): Promise<string> {
    const rawToken = crypto.randomBytes(48).toString('hex');
    const tokenHash = this.hashToken(rawToken);

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + this.refreshExpiresInDays);

    await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash,
        expiresAt,
        isRevoked: false,
      },
    });

    return rawToken;
  }

  /**
   * Rotate refresh token: verify existence, not expired, not revoked, then atomically replace
   */
  async rotateRefreshToken(
    rawRefreshToken: string,
    userPayload: AuthenticatedUser,
  ): Promise<{ newAccessToken: string; newRefreshToken: string }> {
    const tokenHash = this.hashToken(rawRefreshToken);

    const record = await this.prisma.refreshToken.findFirst({
      where: { tokenHash },
      include: { user: true },
    });

    if (!record) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (record.isRevoked) {
      // Security warning: attempted reuse of revoked token! Revoke all tokens for this user
      await this.revokeAllUserTokens(record.userId);
      throw new UnauthorizedException('Revoked token reuse detected. All active sessions invalidated.');
    }

    if (new Date() > record.expiresAt) {
      throw new UnauthorizedException('Refresh token has expired');
    }

    if (!record.user.isActive) {
      throw new UnauthorizedException('User account is inactive');
    }

    // Atomically revoke current refresh token and generate new one
    const newRawToken = crypto.randomBytes(48).toString('hex');
    const newTokenHash = this.hashToken(newRawToken);

    const newExpiresAt = new Date();
    newExpiresAt.setDate(newExpiresAt.getDate() + this.refreshExpiresInDays);

    await this.prisma.$transaction([
      this.prisma.refreshToken.update({
        where: { id: record.id },
        data: { isRevoked: true },
      }),
      this.prisma.refreshToken.create({
        data: {
          userId: record.userId,
          tokenHash: newTokenHash,
          expiresAt: newExpiresAt,
          isRevoked: false,
        },
      }),
    ]);

    const newAccessToken = this.createAccessToken(userPayload);
    return {
      newAccessToken,
      newRefreshToken: newRawToken,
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

  private hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }
}
