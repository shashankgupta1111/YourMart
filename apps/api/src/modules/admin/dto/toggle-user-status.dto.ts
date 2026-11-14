import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsNotEmpty } from 'class-validator';

export class ToggleUserStatusDto {
  @ApiProperty({ example: true, description: 'User account active state' })
  @IsNotEmpty()
  @IsBoolean()
  isActive!: boolean;
}
