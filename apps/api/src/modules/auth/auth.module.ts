import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { TokenService } from './token.service';
import { DevLoggerSmsProvider, OtpService, SMS_PROVIDER } from './otp.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RolesGuard } from './guards/roles.guard';
import { PermissionsGuard } from './guards/permissions.guard';
import { ResourceOwnershipGuard } from './guards/resource-ownership.guard';

@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    TokenService,
    OtpService,
    DevLoggerSmsProvider,
    {
      provide: SMS_PROVIDER,
      useExisting: DevLoggerSmsProvider,
    },
    JwtAuthGuard,
    RolesGuard,
    PermissionsGuard,
    ResourceOwnershipGuard,
  ],
  exports: [
    AuthService,
    TokenService,
    OtpService,
    SMS_PROVIDER,
    JwtAuthGuard,
    RolesGuard,
    PermissionsGuard,
    ResourceOwnershipGuard,
  ],
})
export class AuthModule {}
