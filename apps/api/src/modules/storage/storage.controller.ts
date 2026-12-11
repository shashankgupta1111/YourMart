import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ResourceOwnershipGuard } from '../auth/guards/resource-ownership.guard';
import { RequestUploadUrlDto } from './dto/request-upload-url.dto';
import { PresignedUploadResult, StorageService } from './storage.service';

@ApiTags('Object Storage & Media Uploads')
@Controller('storage')
@UseGuards(JwtAuthGuard, ResourceOwnershipGuard)
@ApiBearerAuth()
export class StorageController {
  constructor(private readonly storageService: StorageService) {}

  @Post('presign-upload')
  @ApiOperation({
    summary: 'Generate an AWS Signature V4 presigned PUT URL for S3/MinIO file upload',
  })
  @ApiResponse({
    status: 201,
    description: 'Presigned PUT URL, object key, and required upload headers',
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid MIME type or file exceeds FILE_UPLOAD_LIMITS',
  })
  @ApiResponse({
    status: 401,
    description: 'Authentication required',
  })
  presignUpload(
    @CurrentUser('sub') userId: string,
    @Body() dto: RequestUploadUrlDto,
  ): PresignedUploadResult {
    return this.storageService.generatePresignedUploadUrl(userId, dto);
  }
}
