import {
  Controller,
  Post,
  Get,
  Body,
  Header,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { SendOtpDto } from './dto/send-otp.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { GoogleLoginDto } from './dto/google-login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { RegisterDeviceDto } from './dto/register-device.dto';
import { AuthResponseDto, UserSummaryDto } from './dto/auth-response.dto';
import { Public } from './decorators/public.decorator';
import { RateLimit } from '../../core/guards/rate-limit.guard';
import { CurrentUser, AuthenticatedUser } from './decorators/current-user.decorator';
import { JwtAuthGuard } from './guards/jwt-auth.guard';

@ApiTags('Auth')
@Controller('auth')
@UseGuards(JwtAuthGuard)
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Get('config')
  @Header('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=60')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Retrieve public authentication feature flags and OAuth config' })
  @ApiResponse({ status: 200, description: 'Public auth feature configuration' })
  async getAuthConfig() {
    return await this.authService.getPublicAuthConfig();
  }

  @Public()
  @RateLimit({ limit: 10, ttlSeconds: 60, keyPrefix: 'auth-google' })
  @Post('google')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Authenticate mobile user with Google ID token (feature-flagged)' })
  @ApiResponse({ status: 200, description: 'Authenticated successfully', type: AuthResponseDto })
  @ApiResponse({ status: 403, description: 'Google login disabled by administrator' })
  @ApiResponse({ status: 401, description: 'Invalid Google ID token' })
  async loginWithGoogle(@Body() dto: GoogleLoginDto) {
    return await this.authService.loginWithGoogle(dto);
  }

  @Public()
  @RateLimit({ limit: 5, ttlSeconds: 60, keyPrefix: 'auth-send-otp' })
  @Post('send-otp')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request 6-digit OTP code for mobile phone' })
  @ApiResponse({ status: 200, description: 'OTP dispatched successfully' })
  @ApiResponse({ status: 429, description: 'Resend cooldown active' })
  async sendOtp(@Body() dto: SendOtpDto) {
    return await this.authService.sendOtp(dto);
  }

  @Public()
  @RateLimit({ limit: 10, ttlSeconds: 60, keyPrefix: 'auth-verify-otp' })
  @Post('verify-otp')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify OTP code and authenticate user' })
  @ApiResponse({ status: 200, description: 'Authenticated successfully', type: AuthResponseDto })
  @ApiResponse({ status: 400, description: 'Invalid or expired OTP' })
  @ApiResponse({ status: 429, description: 'Too many failed attempts' })
  async verifyOtp(@Body() dto: VerifyOtpDto) {
    return await this.authService.verifyOtp(dto);
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate refresh token and retrieve a fresh JWT access token' })
  @ApiResponse({ status: 200, description: 'Token refreshed successfully' })
  @ApiResponse({ status: 401, description: 'Invalid or revoked refresh token' })
  async refreshToken(@Body() dto: RefreshTokenDto) {
    return await this.authService.refreshToken(dto);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke active session and refresh token' })
  @ApiResponse({ status: 200, description: 'Logged out successfully' })
  async logout(
    @CurrentUser('sub') userId: string,
    @Body() body?: { refreshToken?: string },
  ) {
    return await this.authService.logout(userId, body?.refreshToken);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Retrieve authenticated profile with roles and permissions' })
  @ApiResponse({ status: 200, description: 'User profile details', type: UserSummaryDto })
  async getMe(@CurrentUser('sub') userId: string) {
    return await this.authService.getMe(userId);
  }

  @Post('device-token')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Register or update device FCM push notification token' })
  @ApiResponse({ status: 200, description: 'Device token registered' })
  async registerDevice(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RegisterDeviceDto,
  ) {
    return await this.authService.registerDevice(
      user.sub,
      dto,
      user.accountType ?? user.role,
    );
  }
}
