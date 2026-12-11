import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { UserRole } from '@yourmart/shared-types';

export interface AuthenticatedUser {
  sub: string;
  phone: string;
  role: UserRole;
  accountType?: UserRole;
  sessionId?: string;
  subRoles?: string[];
  vendorId?: string;
  partnerId?: string;
  permissions?: string[];
}

export const CurrentUser = createParamDecorator(
  (data: keyof AuthenticatedUser | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest<{ user?: AuthenticatedUser }>();
    const user = request.user;
    return data ? user?.[data] : user;
  },
);
