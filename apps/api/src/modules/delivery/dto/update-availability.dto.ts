import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsNotEmpty, IsNumber, IsOptional, Max, Min } from 'class-validator';

export class UpdateAvailabilityDto {
  @ApiProperty({ example: true, description: 'Whether driver is online and accepting order dispatches' })
  @IsNotEmpty()
  @IsBoolean()
  isOnline!: boolean;

  @ApiPropertyOptional({ example: 12.9716, description: 'Current latitude' })
  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @ApiPropertyOptional({ example: 77.5946, description: 'Current longitude' })
  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;
}
