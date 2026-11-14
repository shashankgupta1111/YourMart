import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class RegisterVendorDto {
  @ApiProperty({ example: 'Sharma Kirana & General Store', description: 'Registered business/store trading name' })
  @IsNotEmpty({ message: 'Business name is required' })
  @IsString()
  @MinLength(3, { message: 'Business name must be at least 3 characters' })
  @MaxLength(255)
  businessName!: string;

  @ApiProperty({ example: 'Ramesh Sharma', description: 'Full legal name of the business proprietor/owner' })
  @IsNotEmpty({ message: 'Owner name is required' })
  @IsString()
  @MinLength(2, { message: 'Owner name must be at least 2 characters' })
  @MaxLength(255)
  ownerName!: string;

  @ApiPropertyOptional({ example: '27AAAAA0000A1Z5', description: '15-character GST Identification Number' })
  @IsOptional()
  @IsString()
  @Matches(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, {
    message: 'Please provide a valid 15-character GSTIN',
  })
  gstin?: string;

  @ApiPropertyOptional({ example: 'ABCDE1234F', description: '10-character Income Tax PAN' })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/, {
    message: 'Please provide a valid 10-character Permanent Account Number (PAN)',
  })
  pan?: string;
}
