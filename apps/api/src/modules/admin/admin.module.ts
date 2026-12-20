import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller';
import { AdminAuthController } from './admin-auth.controller';
import { AppVersionController } from './app-version.controller';
import { AdminService } from './admin.service';
import { AdminAuthService } from './admin-auth.service';
import { AppVersionService } from './app-version.service';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [AuthModule],
  controllers: [AdminController, AdminAuthController, AppVersionController],
  providers: [AdminService, AdminAuthService, AppVersionService],
  exports: [AdminService, AdminAuthService, AppVersionService],
})
export class AdminModule {}
