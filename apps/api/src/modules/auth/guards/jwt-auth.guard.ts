import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '@yourmart/shared-types';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { AuthenticatedUser } from '../decorators/current-user.decorator';
import { TokenService } from '../token.service';
import { PrismaService } from '../../../core/database/prisma.service';

export const ADMIN_ACCESS_COOKIE_NAME = 'ym_admin_access';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

const DEFAULT_DEV_CORS_ORIGINS = [
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://localhost:4000',
  'http://127.0.0.1:4000',
];

interface RequestWithAuth {
  method?: string;
  headers: {
    authorization?: string;
    cookie?: string;
    origin?: string;
    referer?: string;
  };
  user?: AuthenticatedUser;
}

export function extractCookieValue(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) {
    return null;
  }

  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const eqIndex = part.indexOf('=');
    if (eqIndex === -1) continue;
    const key = part.slice(0, eqIndex).trim();
    if (key === name) {
      const rawValue = part.slice(eqIndex + 1).trim();
      if (!rawValue) return null;
      try {
        return decodeURIComponent(rawValue);
      } catch {
        return rawValue;
      }
    }
  }
  return null;
}

function getAllowedCorsOrigins(): string[] {
  const rawOrigins = process.env.CORS_ORIGINS;
  const parsed = (rawOrigins ?? '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter((origin) => origin.length > 0 && origin !== '*');

  if (parsed.length > 0) {
    return parsed;
  }

  if (process.env.NODE_ENV === 'production') {
    return [];
  }

  return DEFAULT_DEV_CORS_ORIGINS;
}

function normalizeOrigin(value: string): string | null {
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private reflector: Reflector,
    private tokenService: TokenService,
    private prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithAuth>();
    const authHeader = request.headers.authorization;

    let token: string | null = null;
    let authSource: 'bearer' | 'cookie' | null = null;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.substring(7).trim();
      authSource = 'bearer';
    } else {
      const cookieToken = extractCookieValue(request.headers.cookie, ADMIN_ACCESS_COOKIE_NAME);
      if (cookieToken) {
        token = cookieToken;
        authSource = 'cookie';
      }
    }

    if (!token || !authSource) {
      throw new UnauthorizedException('Authentication token is missing or malformed');
    }

    if (authSource === 'cookie') {
      this.verifyCsrfOrigin(request);
    }

    const payload = this.tokenService.verifyAccessToken(token);

    if (!payload || !payload.sub || !payload.role) {
      throw new UnauthorizedException('Invalid or expired authentication token');
    }

    const tokenAccountType = payload.accountType ?? payload.role;
    if (tokenAccountType !== payload.role) {
      throw new UnauthorizedException('Invalid authentication token account context');
    }

    // Verify user exists, is active, and role matches token accountType
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, isActive: true, role: true },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('User account is inactive or no longer exists');
    }

    if ((user.role as UserRole) !== payload.role || (user.role as UserRole) !== tokenAccountType) {
      throw new UnauthorizedException('Token account context mismatch. Please sign in again.');
    }

    request.user = {
      ...payload,
      accountType: tokenAccountType,
    };
    return true;
  }

  private verifyCsrfOrigin(request: RequestWithAuth): void {
    const method = (request.method ?? 'GET').toUpperCase();
    if (!STATE_CHANGING_METHODS.has(method)) {
      return;
    }

    const originHeader = request.headers.origin?.trim();
    const refererHeader = request.headers.referer?.trim();

    if (!originHeader && !refererHeader) {
      return;
    }

    const allowedOrigins = getAllowedCorsOrigins();

    if (originHeader) {
      const normalized = normalizeOrigin(originHeader);
      if (!normalized || !allowedOrigins.includes(normalized)) {
        throw new ForbiddenException('CSRF origin verification failed');
      }
      return;
    }

    if (refererHeader) {
      const normalized = normalizeOrigin(refererHeader);
      if (!normalized || !allowedOrigins.includes(normalized)) {
        throw new ForbiddenException('CSRF referer verification failed');
      }
    }
  }
}
