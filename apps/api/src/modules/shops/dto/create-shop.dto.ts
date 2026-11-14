import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateShopDto {
  @ApiProperty({ example: 'Sharma Kirana - Sector 14', description: 'Store branch/shop name' })
  @IsNotEmpty({ message: 'Shop name is required' })
  @IsString()
  @MinLength(3)
  @MaxLength(255)
  name!: string;

  @ApiProperty({ example: 'uuid-category-here', description: 'Vendor category UUID' })
  @IsNotEmpty()
  @IsUUID()
  categoryId!: string;

  @ApiPropertyOptional({ example: 'Fresh groceries, dairy, and daily essentials delivered in 30 mins' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiPropertyOptional({ example: 'https://cdn.yourmart.com/logos/shop-1.png' })
  @IsOptional()
  @IsString()
  logoUrl?: string;

  @ApiPropertyOptional({ example: 'https://cdn.yourmart.com/covers/shop-1.jpg' })
  @IsOptional()
  @IsString()
  coverImageUrl?: string;

  @ApiProperty({ example: 'Shop No. 12, Main Market, Sector 14' })
  @IsNotEmpty()
  @IsString()
  @MaxLength(255)
  street!: string;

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

  @ApiProperty({ example: '122001' })
  @IsNotEmpty()
  @IsString()
  @MaxLength(20)
  postalCode!: string;

  @ApiProperty({ example: 28.4595, description: 'Latitude coordinate' })
  @IsNotEmpty()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude!: number;

  @ApiProperty({ example: 77.0266, description: 'Longitude coordinate' })
  @IsNotEmpty()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude!: number;

  @ApiPropertyOptional({ example: 5.0, default: 5.0, description: 'Delivery radius in kilometers' })
  @IsOptional()
  @IsNumber()
  @Min(0.5)
  @Max(30)
  deliveryRadiusKm?: number;

  @ApiPropertyOptional({ example: 100.0, default: 0.0, description: 'Minimum order amount in ₹' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  minOrderAmount?: number;
}
