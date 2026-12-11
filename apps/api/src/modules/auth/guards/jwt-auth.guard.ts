import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '@yourmart/shared-types';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { AuthenticatedUser } from '../decorators/current-user.decorator';
import { TokenService } from '../token.service';
import { PrismaService } from '../../../core/database/prisma.service';

interface RequestWithAuth {
  headers: {
    authorization?: string;
  };
  user?: AuthenticatedUser;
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

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Authentication token is missing or malformed');
    }

    const token = authHeader.substring(7).trim();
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
}
