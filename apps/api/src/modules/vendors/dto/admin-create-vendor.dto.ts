import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class AdminCreateVendorDto {
  @ApiProperty({ example: '9876543210', description: 'Vendor mobile number (10-digit or +91 format)' })
  @IsString()
  @Matches(/^(\+91)?[6-9]\d{9}$/, {
    message: 'phone must be a valid 10-digit Indian mobile number (optional +91 prefix)',
  })
  phone!: string;

  @ApiProperty({ example: 'Sharma Fresh Mart LLP', description: 'Registered business or shop group name' })
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  businessName!: string;

  @ApiProperty({ example: 'Rajesh Sharma', description: 'Owner full name' })
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  ownerName!: string;

  @ApiPropertyOptional({ example: 'rajesh@sharmafresh.in', description: 'Optional business email' })
  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  email?: string;

  @ApiPropertyOptional({ example: '29ABCDE1234F1Z5', description: 'Optional GSTIN' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  gstin?: string;

  @ApiPropertyOptional({ example: 'ABCDE1234F', description: 'Optional PAN' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  pan?: string;
}
