import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsString, IsUrl } from 'class-validator';

export class UploadDocumentDto {
  @ApiProperty({
    example: 'GSTIN_CERTIFICATE',
    enum: [
      'GSTIN_CERTIFICATE',
      'PAN_CARD',
      'FSSAI_LICENSE',
      'SHOP_ESTABLISHMENT_LICENSE',
      'DRUG_LICENSE',
      'BANK_PASSBOOK',
      'OTHER',
    ],
  })
  @IsNotEmpty()
  @IsIn([
    'GSTIN_CERTIFICATE',
    'PAN_CARD',
    'FSSAI_LICENSE',
    'SHOP_ESTABLISHMENT_LICENSE',
    'DRUG_LICENSE',
    'BANK_PASSBOOK',
    'OTHER',
  ])
  documentType!: string;

  @ApiProperty({ example: 'https://s3.yourmart.com/kyc/doc-123.pdf', description: 'Secure object storage URL' })
  @IsNotEmpty()
  @IsString()
  @IsUrl()
  fileUrl!: string;
}
