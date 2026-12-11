import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { UserRole } from '@yourmart/shared-types';
import { AuthenticatedUser } from '../decorators/current-user.decorator';

interface OwnershipRequest {
  user?: AuthenticatedUser;
  params?: Record<string, string | undefined>;
}

@Injectable()
export class ResourceOwnershipGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<OwnershipRequest>();
    const user = request.user;
    const params = request.params ?? {};

    if (!user) {
      throw new ForbiddenException('Access denied: Unauthenticated');
    }

    if (user.accountType && user.accountType !== user.role) {
      throw new ForbiddenException('Access denied: Account workspace mismatch');
    }

    // Admins can inspect across tenants
    if (user.role === UserRole.ADMIN) {
      return true;
    }

    // Check user ID if present in route params (e.g. /users/:userId/addresses)
    if (params.userId && params.userId !== user.sub) {
      throw new ForbiddenException("Access denied: Cannot access another user's resources");
    }

    // Check vendor ID if present in route params (e.g. /vendors/:vendorId/shops)
    if (params.vendorId && (!user.vendorId || params.vendorId !== user.vendorId)) {
      throw new ForbiddenException("Access denied: Cannot access another vendor's resources");
    }

    // Check partner ID if present in route params
    if (params.partnerId && (!user.partnerId || params.partnerId !== user.partnerId)) {
      throw new ForbiddenException(
        "Access denied: Cannot access another delivery partner's resources",
      );
    }

    return true;
  }
}
