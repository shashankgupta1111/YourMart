import { ApiProperty } from '@nestjs/swagger';
import { IsArray, IsUUID } from 'class-validator';

export class AssignAdminRolesDto {
  @ApiProperty({
    example: ['550e8400-e29b-41d4-a716-446655440000'],
    description: 'List of Role UUIDs to assign to the admin user',
    type: [String],
  })
  @IsArray()
  @IsUUID('4', { each: true })
  roleIds!: string[];
}
