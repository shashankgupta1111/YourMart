import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { UserRole } from '@yourmart/shared-types';

export interface AuthenticatedUser {
  sub: string;
  phone: string;
  role: UserRole;
  subRoles?: string[];
  vendorId?: string;
  partnerId?: string;
  permissions?: string[];
}

export const CurrentUser = createParamDecorator(
  (data: keyof AuthenticatedUser | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    const user = request.user as AuthenticatedUser;
    return data ? user?.[data] : user;
  },
);
