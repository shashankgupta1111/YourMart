import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { UserRole } from '@yourmart/shared-types';

export class UserSummaryDto {
  @ApiProperty({ example: '8f7a6b5c-4d3e-2f1a-0b9c-8d7e6f5a4b3c' })
  id!: string;

  @ApiProperty({ example: '9876543210' })
  phone!: string;

  @ApiProperty({ example: 'Rahul Sharma', nullable: true })
  name!: string | null;

  @ApiProperty({ example: 'rahul@example.com', nullable: true })
  email!: string | null;

  @ApiProperty({ enum: UserRole, example: UserRole.CUSTOMER })
  role!: UserRole;

  @ApiPropertyOptional({ enum: UserRole, example: UserRole.CUSTOMER })
  accountType?: UserRole;

  @ApiPropertyOptional({ example: '7b5e4d3c-2b1a-4f9e-8d7c-6b5a4f3e2d1c' })
  sessionId?: string;

  @ApiProperty({ example: ['SUPER_ADMIN'], required: false })
  subRoles?: string[];

  @ApiProperty({ example: 'vendor-uuid-here', required: false })
  vendorId?: string;

  @ApiProperty({ example: 'partner-uuid-here', required: false })
  partnerId?: string;

  @ApiProperty({ example: ['vendor.verify', 'shop.edit'], required: false })
  permissions?: string[];

  @ApiProperty({ example: true })
  isActive!: boolean;

  @ApiProperty({ example: '2026-11-14T11:00:00.000Z' })
  createdAt!: string;
}

export class AuthResponseDto {
  @ApiProperty({
    description: 'Short-lived JWT access token (15 minutes validity)',
    example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
  })
  accessToken!: string;

  @ApiProperty({
    description: 'Rotating refresh token (7 days validity)',
    example: '9c8b7a6f5e4d3c2b1a...',
  })
  refreshToken!: string;

  @ApiProperty({
    description: 'Workspace account type bound to this session',
    enum: UserRole,
    example: UserRole.CUSTOMER,
  })
  accountType!: UserRole;

  @ApiPropertyOptional({
    description: 'Unique refresh session identifier bound to the JWT',
    example: '7b5e4d3c-2b1a-4f9e-8d7c-6b5a4f3e2d1c',
  })
  sessionId?: string;

  @ApiProperty({
    description: 'Authenticated user profile details',
    type: UserSummaryDto,
  })
  user!: UserSummaryDto;
}
