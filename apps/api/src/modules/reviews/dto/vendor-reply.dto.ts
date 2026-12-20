import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class VendorReplyDto {
  @ApiProperty({
    maxLength: 1000,
    example: 'Thank you for your feedback! Glad you loved the fresh produce.',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  reply!: string;
}
