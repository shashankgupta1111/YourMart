import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../auth/decorators/current-user.decorator';
import { NotificationsService } from './notifications.service';
import { ListNotificationsQueryDto } from './dto';

@ApiTags('Notifications')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @ApiOperation({ summary: 'List paginated notifications for the active account' })
  @ApiResponse({ status: 200, description: 'Paginated notifications list' })
  async listNotifications(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListNotificationsQueryDto,
  ) {
    const accountType = user.accountType ?? user.role;
    return this.notificationsService.listNotifications(
      user.sub,
      accountType,
      query,
    );
  }

  @Get('unread-count')
  @ApiOperation({ summary: 'Get unread notification count for the active account' })
  @ApiResponse({ status: 200, description: 'Unread notification count' })
  async getUnreadCount(@CurrentUser() user: AuthenticatedUser) {
    const accountType = user.accountType ?? user.role;
    return this.notificationsService.getUnreadCount(user.sub, accountType);
  }

  @Patch('read-all')
  @ApiOperation({ summary: 'Mark all unread notifications as read for the active account' })
  @ApiResponse({ status: 200, description: 'All unread notifications marked as read' })
  async markAllAsRead(@CurrentUser() user: AuthenticatedUser) {
    const accountType = user.accountType ?? user.role;
    return this.notificationsService.markAllAsRead(user.sub, accountType);
  }

  @Patch(':id/read')
  @ApiOperation({ summary: 'Mark a single notification as read' })
  @ApiParam({ name: 'id', description: 'Notification UUID' })
  @ApiResponse({ status: 200, description: 'Notification marked as read' })
  @ApiResponse({ status: 403, description: 'Forbidden — notification owned by another account' })
  @ApiResponse({ status: 404, description: 'Notification not found' })
  async markAsRead(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) notificationId: string,
  ) {
    const accountType = user.accountType ?? user.role;
    return this.notificationsService.markAsRead(
      notificationId,
      user.sub,
      accountType,
    );
  }
}
