import { Controller, Get, HttpCode, HttpStatus, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/decorators/public.decorator';
import { AppVersionService } from './app-version.service';

@ApiTags('Mobile App Version')
@Controller('app-version')
export class AppVersionController {
  constructor(private readonly appVersionService: AppVersionService) {}

  @Public()
  @Get('check')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Check whether the mobile app requires a force update or soft update',
  })
  @ApiQuery({ name: 'platform', required: true, enum: ['android', 'ios'] })
  @ApiQuery({ name: 'currentVersion', required: true, example: '1.0.0' })
  @ApiResponse({ status: 200, description: 'Mobile app update evaluation result' })
  async checkUpdate(
    @Query('platform') platform: string,
    @Query('currentVersion') currentVersion: string,
  ) {
    return await this.appVersionService.checkMobileUpdate(
      platform || 'android',
      currentVersion || '1.0.0',
    );
  }
}
