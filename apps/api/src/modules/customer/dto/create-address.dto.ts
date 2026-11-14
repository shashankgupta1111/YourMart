import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export enum AddressLabel {
  HOME = 'Home',
  WORK = 'Work',
  OTHER = 'Other',
}

export class CreateAddressDto {
  @ApiPropertyOptional({ enum: AddressLabel, example: AddressLabel.HOME, default: AddressLabel.HOME })
  @IsOptional()
  @IsEnum(AddressLabel)
  label?: AddressLabel = AddressLabel.HOME;

  @ApiProperty({ example: 'Flat 402, Tower B, Greenfield Heights' })
  @IsNotEmpty({ message: 'Street address is required' })
  @IsString()
  @MinLength(3)
  @MaxLength(255)
  street!: string;

  @ApiPropertyOptional({ example: 'Near Cyber City Metro Station' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  landmark?: string;

  @ApiProperty({ example: 'Gurugram' })
  @IsNotEmpty()
  @IsString()
  @MaxLength(100)
  city!: string;

  @ApiProperty({ example: 'Haryana' })
  @IsNotEmpty()
  @IsString()
  @MaxLength(100)
  state!: string;

  @ApiProperty({ example: '122002', description: '6-digit Indian Postal PIN Code' })
  @IsNotEmpty()
  @IsString()
  @Matches(/^\d{6}$/, { message: 'Postal PIN code must be exactly 6 digits' })
  postalCode!: string;

  @ApiProperty({ example: 28.4595, description: 'Pin-drop latitude' })
  @IsNotEmpty()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude!: number;

  @ApiProperty({ example: 77.0266, description: 'Pin-drop longitude' })
  @IsNotEmpty()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude!: number;

  @ApiPropertyOptional({ example: true, default: false })
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean = false;
}

export class UpdateAddressDto {
  @ApiPropertyOptional({ enum: AddressLabel, example: AddressLabel.WORK })
  @IsOptional()
  @IsEnum(AddressLabel)
  label?: AddressLabel;

  @ApiPropertyOptional({ example: 'Flat 402, Tower B' })
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(255)
  street?: string;

  @ApiPropertyOptional({ example: 'Near Metro Station' })
  @IsOptional()
  @IsString()
  landmark?: string;

  @ApiPropertyOptional({ example: 'Gurugram' })
  @IsOptional()
  @IsString()
  city?: string;

  @ApiPropertyOptional({ example: 'Haryana' })
  @IsOptional()
  @IsString()
  state?: string;

  @ApiPropertyOptional({ example: '122002' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{6}$/, { message: 'PIN code must be 6 digits' })
  postalCode?: string;

  @ApiPropertyOptional({ example: 28.4595 })
  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @ApiPropertyOptional({ example: 77.0266 })
  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}
