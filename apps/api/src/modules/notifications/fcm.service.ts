import { Injectable, Logger } from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService } from '../../core/database/prisma.service';

export interface FcmSendPayload {
  token: string;
  title: string;
  body: string;
  data?: Record<string, string>;
}

export interface FcmSendResult {
  success: boolean;
  stubbed?: boolean;
  messageId?: string;
  tokenInvalid?: boolean;
  errorCode?: string;
  errorMessage?: string;
}

interface CachedAccessToken {
  accessToken: string;
  expiresAtMs: number;
}

const GOOGLE_TOKEN_URI = 'https://oauth2.googleapis.com/token';
const FCM_SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';

const INVALID_TOKEN_CODES = new Set<string>([
  'UNREGISTERED',
  'NOT_FOUND',
  'MESSAGING/REGISTRATION-TOKEN-NOT-REGISTERED',
  'REGISTRATION-TOKEN-NOT-REGISTERED',
]);

@Injectable()
export class FcmService {
  private readonly logger = new Logger(FcmService.name);
  private cachedToken: CachedAccessToken | null = null;

  constructor(private readonly prisma: PrismaService) {}

  isConfigured(): boolean {
    return Boolean(
      process.env.FIREBASE_PROJECT_ID?.trim() &&
        process.env.FIREBASE_CLIENT_EMAIL?.trim() &&
        process.env.FIREBASE_PRIVATE_KEY?.trim(),
    );
  }

  /**
   * Dispatch a single push notification via FCM HTTP v1 API.
   * Automatically deactivates invalid/unregistered device tokens in PostgreSQL.
   */
  async sendToToken(payload: FcmSendPayload): Promise<FcmSendResult> {
    if (!this.isConfigured()) {
      if (process.env.NODE_ENV === 'production') {
        this.logger.error(
          'FCM dispatch skipped in production: FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, or FIREBASE_PRIVATE_KEY is missing.',
        );
        return {
          success: false,
          errorCode: 'FCM_NOT_CONFIGURED',
          errorMessage: 'Firebase credentials are not configured',
        };
      }

      this.logger.debug(
        `[FCM DEV STUB] Would send "${payload.title}" to token ${payload.token.slice(0, 12)}...`,
      );
      return {
        success: true,
        stubbed: true,
        messageId: `stub-${crypto.randomUUID()}`,
      };
    }

    const projectId = process.env.FIREBASE_PROJECT_ID!.trim();
    const accessToken = await this.getAccessToken();

    const response = await fetch(
      `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/messages:send`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: {
            token: payload.token,
            notification: {
              title: payload.title,
              body: payload.body,
            },
            ...(payload.data ? { data: payload.data } : {}),
          },
        }),
      },
    );

    if (response.ok) {
      const body = (await response.json()) as { name?: string };
      return {
        success: true,
        messageId: body.name,
      };
    }

    let rawErrorText = '';
    try {
      rawErrorText = await response.text();
    } catch {
      rawErrorText = response.statusText;
    }

    const { errorCode, errorMessage } = this.parseFcmError(
      response.status,
      rawErrorText,
    );

    if (this.isInvalidTokenError(response.status, errorCode, errorMessage)) {
      await this.deactivateToken(payload.token);
      this.logger.warn(
        `Deactivated unregistered FCM device token (${errorCode}): ${payload.token.slice(0, 12)}...`,
      );
      return {
        success: false,
        tokenInvalid: true,
        errorCode,
        errorMessage,
      };
    }

    return {
      success: false,
      errorCode,
      errorMessage,
    };
  }

  /**
   * Build and sign a Google OAuth2 RS256 service-account JWT using Node crypto.
   */
  createSignedServiceAccountJwt(
    clientEmail: string,
    privateKey: string,
    nowSeconds = Math.floor(Date.now() / 1000),
  ): string {
    const header = { alg: 'RS256', typ: 'JWT' };
    const claimSet = {
      iss: clientEmail,
      scope: FCM_SCOPE,
      aud: GOOGLE_TOKEN_URI,
      iat: nowSeconds,
      exp: nowSeconds + 3600,
    };

    const encodedHeader = Buffer.from(JSON.stringify(header)).toString('base64url');
    const encodedClaims = Buffer.from(JSON.stringify(claimSet)).toString('base64url');
    const signingInput = `${encodedHeader}.${encodedClaims}`;

    const normalizedKey = privateKey.replace(/\\n/g, '\n');
    const signer = crypto.createSign('RSA-SHA256');
    signer.update(signingInput);
    signer.end();
    const signature = signer.sign(normalizedKey).toString('base64url');

    return `${signingInput}.${signature}`;
  }

  async deactivateToken(deviceToken: string): Promise<void> {
    await this.prisma.deviceToken.updateMany({
      where: { deviceToken },
      data: { isActive: false },
    });
  }

  private async getAccessToken(): Promise<string> {
    const nowMs = Date.now();
    if (this.cachedToken && this.cachedToken.expiresAtMs > nowMs + 60_000) {
      return this.cachedToken.accessToken;
    }

    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL!.trim();
    const privateKey = process.env.FIREBASE_PRIVATE_KEY!.trim();
    const assertion = this.createSignedServiceAccountJwt(clientEmail, privateKey);

    const formBody = new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    });

    const response = await fetch(GOOGLE_TOKEN_URI, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: formBody.toString(),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => response.statusText);
      throw new Error(
        `Failed to obtain Google OAuth2 access token (${response.status}): ${errText}`,
      );
    }

    const tokenJson = (await response.json()) as {
      access_token?: string;
      expires_in?: number;
    };

    if (!tokenJson.access_token) {
      throw new Error('Google OAuth2 response missing access_token');
    }

    const expiresInSec = Number(tokenJson.expires_in ?? 3600);
    this.cachedToken = {
      accessToken: tokenJson.access_token,
      expiresAtMs: nowMs + Math.max(60, expiresInSec - 300) * 1000,
    };

    return this.cachedToken.accessToken;
  }

  private parseFcmError(
    status: number,
    rawBody: string,
  ): { errorCode: string; errorMessage: string } {
    try {
      const parsed = JSON.parse(rawBody) as {
        error?: {
          status?: string;
          message?: string;
          details?: Array<{ errorCode?: string }>;
        };
      };
      const detailCode = parsed.error?.details?.find((d) => d.errorCode)?.errorCode;
      const errorCode = detailCode || parsed.error?.status || `HTTP_${status}`;
      const errorMessage = parsed.error?.message || rawBody || `FCM HTTP ${status}`;
      return { errorCode, errorMessage };
    } catch {
      return {
        errorCode: `HTTP_${status}`,
        errorMessage: rawBody || `FCM HTTP ${status}`,
      };
    }
  }

  private isInvalidTokenError(
    httpStatus: number,
    errorCode: string,
    errorMessage: string,
  ): boolean {
    if (httpStatus === 404) {
      return true;
    }
    const upperCode = errorCode.toUpperCase();
    if (INVALID_TOKEN_CODES.has(upperCode)) {
      return true;
    }
    const lowerMsg = errorMessage.toLowerCase();
    return (
      lowerMsg.includes('unregistered') ||
      lowerMsg.includes('registration-token-not-registered') ||
      lowerMsg.includes('not a valid fcm registration token')
    );
  }
}
