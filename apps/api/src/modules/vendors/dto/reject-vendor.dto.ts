import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class RejectVendorDto {
  @ApiProperty({
    example: 'GSTIN certificate is blurry and illegible. Please re-upload a clear scanned copy.',
    description: 'Mandatory human-readable rejection explanation for the vendor',
  })
  @IsNotEmpty({ message: 'Rejection reason is required' })
  @IsString()
  @MinLength(5, { message: 'Rejection reason must be at least 5 characters' })
  @MaxLength(500)
  reason!: string;
}
