import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class RegisterPartnerDto {
  @ApiProperty({ example: 'BIKE', description: 'Vehicle type: BIKE, SCOOTER, CYCLE, VAN' })
  @IsNotEmpty()
  @IsString()
  @MaxLength(50)
  vehicleType!: string;

  @ApiPropertyOptional({ example: 'KA01AB1234', description: 'Vehicle registration number' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  vehicleNumber?: string;
}
