import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsString, MinLength } from 'class-validator';

export class AdminLoginDto {
  @ApiProperty({ example: 'admin@yourmart.com', description: 'Admin account email address' })
  @IsEmail()
  @IsNotEmpty()
  email!: string;

  @ApiProperty({ example: 'Admin@YourMart2026!', description: 'Admin account password' })
  @IsString()
  @MinLength(8)
  @IsNotEmpty()
  password!: string;
}
