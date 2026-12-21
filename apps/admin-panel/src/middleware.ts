import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const ADMIN_ACCESS_COOKIE = 'ym_admin_access';
const ADMIN_REFRESH_COOKIE = 'ym_admin_refresh';

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname === '/login') {
    return NextResponse.next();
  }

  const hasAccess = Boolean(request.cookies.get(ADMIN_ACCESS_COOKIE)?.value);
  const hasRefresh = Boolean(request.cookies.get(ADMIN_REFRESH_COOKIE)?.value);

  if (!hasAccess && !hasRefresh) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/login';
    if (pathname !== '/') {
      loginUrl.searchParams.set('next', pathname);
    }
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Protect all admin routes except /login, Next.js internals, and static assets.
     */
    '/((?!login|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
