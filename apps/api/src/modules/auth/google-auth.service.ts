import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import * as crypto from 'crypto';

export interface VerifiedGoogleProfile {
  googleId: string;
  email: string;
  name: string | null;
  picture: string | null;
}

interface GoogleTokenInfoResponse {
  sub?: string;
  email?: string;
  email_verified?: string | boolean;
  name?: string;
  picture?: string;
  aud?: string;
  exp?: string;
  error_description?: string;
}

@Injectable()
export class GoogleAuthService {
  private readonly logger = new Logger(GoogleAuthService.name);

  private getAllowedAudiences(): string[] {
    return [
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_WEB_CLIENT_ID,
      process.env.GOOGLE_ANDROID_CLIENT_ID,
      process.env.GOOGLE_IOS_CLIENT_ID,
    ]
      .map((id) => id?.trim() ?? '')
      .filter((id) => id.length > 0);
  }

  /**
   * Verify a Google OAuth ID token via Google's tokeninfo endpoint.
   * In non-production environments without GOOGLE_CLIENT_ID configured, also
   * supports `dev-google:<email>[:<name>]` tokens for local QA testing.
   */
  async verifyIdToken(idToken: string): Promise<VerifiedGoogleProfile> {
    const trimmed = idToken.trim();
    if (!trimmed) {
      throw new UnauthorizedException('Google ID token is required');
    }

    const isProd = process.env.NODE_ENV === 'production';
    const allowedAudiences = this.getAllowedAudiences();

    // Non-production dev fallback when no real Google OAuth client ID is configured
    if (!isProd && trimmed.startsWith('dev-google:')) {
      if (allowedAudiences.length > 0 && process.env.ALLOW_DEV_GOOGLE_AUTH !== 'true') {
        throw new UnauthorizedException(
          'Dev Google tokens are disabled when GOOGLE_CLIENT_ID is configured',
        );
      }

      const parts = trimmed.slice('dev-google:'.length).split(':');
      const email = (parts[0] ?? '').trim().toLowerCase();
      const name = parts[1]?.trim() || email.split('@')[0] || 'Google User';

      if (!email || !email.includes('@')) {
        throw new UnauthorizedException('Invalid dev Google token email');
      }

      const googleId = `dev_google_${crypto
        .createHash('sha256')
        .update(email)
        .digest('hex')
        .slice(0, 20)}`;

      this.logger.warn(
        `[DEV GOOGLE AUTH] Accepted local dev Google token for ${email}`,
      );

      return {
        googleId,
        email,
        name,
        picture: null,
      };
    }

    let payload: GoogleTokenInfoResponse;
    try {
      const url = `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(trimmed)}`;
      const response = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });

      if (!response.ok) {
        throw new UnauthorizedException('Invalid or expired Google ID token');
      }

      payload = (await response.json()) as GoogleTokenInfoResponse;
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      this.logger.warn(
        `Google token verification request failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new UnauthorizedException('Unable to verify Google ID token');
    }

    if (!payload.sub || !payload.email) {
      throw new UnauthorizedException('Google token is missing required identity claims');
    }

    const emailVerified =
      payload.email_verified === true || payload.email_verified === 'true';
    if (!emailVerified) {
      throw new UnauthorizedException('Google account email is not verified');
    }

    if (payload.exp) {
      const expSeconds = Number(payload.exp);
      if (Number.isFinite(expSeconds) && expSeconds * 1000 < Date.now()) {
        throw new UnauthorizedException('Google ID token has expired');
      }
    }

    if (allowedAudiences.length > 0) {
      if (!payload.aud || !allowedAudiences.includes(payload.aud)) {
        throw new UnauthorizedException('Google ID token audience mismatch');
      }
    } else if (isProd) {
      throw new UnauthorizedException(
        'GOOGLE_CLIENT_ID is not configured on the server',
      );
    }

    return {
      googleId: payload.sub,
      email: payload.email.trim().toLowerCase(),
      name: payload.name?.trim() || null,
      picture: payload.picture?.trim() || null,
    };
  }
}
