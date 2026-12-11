import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export enum UploadPurpose {
  KYC_DOCUMENT = 'KYC_DOCUMENT',
  PRODUCT_IMAGE = 'PRODUCT_IMAGE',
  SHOP_IMAGE = 'SHOP_IMAGE',
}

export class RequestUploadUrlDto {
  @ApiProperty({
    enum: UploadPurpose,
    example: UploadPurpose.PRODUCT_IMAGE,
    description: 'Upload category determining MIME allowlist, max file size, and S3 key prefix',
  })
  @IsEnum(UploadPurpose)
  purpose!: UploadPurpose;

  @ApiProperty({
    example: 'image/jpeg',
    description: 'MIME type of the file to upload',
  })
  @IsString()
  @IsNotEmpty()
  mimeType!: string;

  @ApiProperty({
    example: 524288,
    description: 'Exact file size in bytes (validated against FILE_UPLOAD_LIMITS)',
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  sizeBytes!: number;

  @ApiPropertyOptional({
    example: 'gst-certificate.pdf',
    description: 'Optional original filename for audit/metadata reference',
  })
  @IsOptional()
  @IsString()
  @MaxLength(180)
  fileName?: string;
}
