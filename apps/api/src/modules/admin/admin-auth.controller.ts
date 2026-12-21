import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { CookieOptions, Request, Response } from 'express';
import { UserRole } from '@yourmart/shared-types';
import { Public } from '../auth/decorators/public.decorator';
import { RateLimit } from '../../core/guards/rate-limit.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import {
  ADMIN_ACCESS_COOKIE_NAME,
  extractCookieValue,
  JwtAuthGuard,
} from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AdminAuthService } from './admin-auth.service';
import { AdminLoginDto } from './dto/admin-login.dto';
import { AdminGoogleLoginDto } from '../auth/dto/google-login.dto';

export const ADMIN_REFRESH_COOKIE_NAME = 'ym_admin_refresh';

const ACCESS_COOKIE_MAX_AGE_MS = 15 * 60 * 1000; // 15 minutes
const REFRESH_COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

@ApiTags('Admin Authentication')
@Controller('admin/auth')
export class AdminAuthController {
  constructor(private readonly adminAuthService: AdminAuthService) {}

  @Public()
  @RateLimit({ limit: 10, ttlSeconds: 60, keyPrefix: 'admin-login' })
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Authenticate admin with email & password and issue httpOnly cookies' })
  @ApiResponse({ status: 200, description: 'Admin authenticated; httpOnly cookies set' })
  @ApiResponse({ status: 401, description: 'Invalid credentials or inactive account' })
  async login(
    @Body() dto: AdminLoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.adminAuthService.login(dto);
    this.setAuthCookies(res, result.accessToken, result.refreshToken);
    return { user: result.user };
  }

  @Public()
  @RateLimit({ limit: 10, ttlSeconds: 60, keyPrefix: 'admin-google-login' })
  @Post('google')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Authenticate admin with Google ID token (feature-flagged) and issue httpOnly cookies' })
  @ApiResponse({ status: 200, description: 'Admin authenticated via Google; httpOnly cookies set' })
  @ApiResponse({ status: 403, description: 'Google login disabled by administrator' })
  @ApiResponse({ status: 401, description: 'Invalid Google token or no matching admin account' })
  async loginWithGoogle(
    @Body() dto: AdminGoogleLoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.adminAuthService.loginWithGoogle(dto);
    this.setAuthCookies(res, result.accessToken, result.refreshToken);
    return { user: result.user };
  }

  @Public()
  @RateLimit({ limit: 20, ttlSeconds: 60, keyPrefix: 'admin-refresh' })
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate admin refresh cookie and issue fresh httpOnly access cookie' })
  @ApiResponse({ status: 200, description: 'Admin session refreshed' })
  @ApiResponse({ status: 401, description: 'Invalid, revoked, or expired refresh cookie' })
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const refreshToken = extractCookieValue(req.headers.cookie, ADMIN_REFRESH_COOKIE_NAME);
    const result = await this.adminAuthService.refresh(refreshToken);
    this.setAuthCookies(res, result.accessToken, result.refreshToken);
    return { user: result.user };
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke admin refresh token and clear httpOnly auth cookies' })
  @ApiResponse({ status: 200, description: 'Admin signed out' })
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const refreshToken = extractCookieValue(req.headers.cookie, ADMIN_REFRESH_COOKIE_NAME);
    const result = await this.adminAuthService.logout(refreshToken);
    this.clearAuthCookies(res);
    return result;
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @Get('me')
  @ApiOperation({ summary: 'Return currently authenticated admin profile and sub-roles' })
  @ApiResponse({ status: 200, description: 'Authenticated admin profile' })
  @ApiResponse({ status: 401, description: 'Not authenticated' })
  async me(@CurrentUser('sub') adminId: string) {
    const user = await this.adminAuthService.getMe(adminId);
    return { user };
  }

  private getBaseCookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
    };
  }

  private setAuthCookies(res: Response, accessToken: string, refreshToken: string): void {
    const base = this.getBaseCookieOptions();
    res.cookie(ADMIN_ACCESS_COOKIE_NAME, accessToken, {
      ...base,
      maxAge: ACCESS_COOKIE_MAX_AGE_MS,
    });
    res.cookie(ADMIN_REFRESH_COOKIE_NAME, refreshToken, {
      ...base,
      maxAge: REFRESH_COOKIE_MAX_AGE_MS,
    });
  }

  private clearAuthCookies(res: Response): void {
    const base = this.getBaseCookieOptions();
    res.clearCookie(ADMIN_ACCESS_COOKIE_NAME, base);
    res.clearCookie(ADMIN_REFRESH_COOKIE_NAME, base);
  }
}
