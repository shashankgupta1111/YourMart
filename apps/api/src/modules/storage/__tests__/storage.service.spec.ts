import { BadRequestException } from '@nestjs/common';
import { FILE_UPLOAD_LIMITS } from '@yourmart/shared-constants';
import { StorageService } from '../storage.service';
import { UploadPurpose } from '../dto/request-upload-url.dto';

describe('StorageService', () => {
  let service: StorageService;

  beforeEach(() => {
    process.env.S3_ENDPOINT = 'http://localhost:9000';
    process.env.S3_REGION = 'us-east-1';
    process.env.S3_BUCKET_NAME = 'yourmart-assets';
    process.env.S3_ACCESS_KEY_ID = 'minioadmin';
    process.env.S3_SECRET_ACCESS_KEY = 'minioadmin_pwd';
    process.env.S3_PRESIGN_EXPIRES_SECONDS = '900';
    service = new StorageService();
  });

  it('generates a valid SigV4 presigned PUT URL for KYC_DOCUMENT PDF within 10MB', () => {
    const fixedDate = new Date('2026-12-11T12:00:00.000Z');
    const result = service.generatePresignedUploadUrl(
      'user-123',
      {
        purpose: UploadPurpose.KYC_DOCUMENT,
        mimeType: 'application/pdf',
        sizeBytes: 2 * 1024 * 1024,
        fileName: 'gst.pdf',
      },
      fixedDate,
    );

    expect(result.method).toBe('PUT');
    expect(result.bucket).toBe('yourmart-assets');
    expect(result.objectKey).toMatch(/^kyc-documents\/user-123\/[0-9a-f-]+\.pdf$/);
    expect(result.publicUrl).toBe(`http://localhost:9000/yourmart-assets/${result.objectKey}`);
    expect(result.headers).toEqual({ 'Content-Type': 'application/pdf' });
    expect(result.expiresInSeconds).toBe(900);

    const parsed = new URL(result.uploadUrl);
    expect(parsed.origin).toBe('http://localhost:9000');
    expect(parsed.pathname).toBe(`/yourmart-assets/${result.objectKey}`);
    expect(parsed.searchParams.get('X-Amz-Algorithm')).toBe('AWS4-HMAC-SHA256');
    expect(parsed.searchParams.get('X-Amz-Credential')).toBe(
      'minioadmin/20261211/us-east-1/s3/aws4_request',
    );
    expect(parsed.searchParams.get('X-Amz-Date')).toBe('20261211T120000Z');
    expect(parsed.searchParams.get('X-Amz-Expires')).toBe('900');
    expect(parsed.searchParams.get('X-Amz-SignedHeaders')).toBe('content-type;host');
    expect(parsed.searchParams.get('X-Amz-Signature')).toMatch(/^[0-9a-f]{64}$/);
  });

  it('generates a scoped object key for PRODUCT_IMAGE WebP within 5MB', () => {
    const result = service.generatePresignedUploadUrl('vendor-user-1', {
      purpose: UploadPurpose.PRODUCT_IMAGE,
      mimeType: 'image/webp',
      sizeBytes: 1024 * 1024,
    });

    expect(result.objectKey).toMatch(/^product-images\/vendor-user-1\/[0-9a-f-]+\.webp$/);
    expect(result.headers).toEqual({ 'Content-Type': 'image/webp' });
  });

  it('generates a scoped object key for SHOP_IMAGE PNG within 5MB', () => {
    const result = service.generatePresignedUploadUrl('vendor-user-2', {
      purpose: UploadPurpose.SHOP_IMAGE,
      mimeType: 'image/png',
      sizeBytes: 512 * 1024,
    });

    expect(result.objectKey).toMatch(/^shop-images\/vendor-user-2\/[0-9a-f-]+\.png$/);
  });

  it('rejects PDF upload for PRODUCT_IMAGE', () => {
    expect(() =>
      service.generatePresignedUploadUrl('user-1', {
        purpose: UploadPurpose.PRODUCT_IMAGE,
        mimeType: 'application/pdf',
        sizeBytes: 1024,
      }),
    ).toThrow(BadRequestException);
  });

  it('rejects WebP upload for KYC_DOCUMENT', () => {
    expect(() =>
      service.generatePresignedUploadUrl('user-1', {
        purpose: UploadPurpose.KYC_DOCUMENT,
        mimeType: 'image/webp',
        sizeBytes: 1024,
      }),
    ).toThrow(BadRequestException);
  });

  it('rejects executable or arbitrary MIME types', () => {
    expect(() =>
      service.generatePresignedUploadUrl('user-1', {
        purpose: UploadPurpose.KYC_DOCUMENT,
        mimeType: 'application/x-msdownload',
        sizeBytes: 1024,
      }),
    ).toThrow(BadRequestException);
  });

  it('rejects files exceeding 10MB for KYC_DOCUMENT', () => {
    expect(() =>
      service.generatePresignedUploadUrl('user-1', {
        purpose: UploadPurpose.KYC_DOCUMENT,
        mimeType: 'application/pdf',
        sizeBytes: FILE_UPLOAD_LIMITS.KYC_DOCUMENT_MAX_BYTES + 1,
      }),
    ).toThrow(BadRequestException);
  });

  it('rejects files exceeding 5MB for PRODUCT_IMAGE and SHOP_IMAGE', () => {
    expect(() =>
      service.generatePresignedUploadUrl('user-1', {
        purpose: UploadPurpose.PRODUCT_IMAGE,
        mimeType: 'image/jpeg',
        sizeBytes: FILE_UPLOAD_LIMITS.PRODUCT_IMAGE_MAX_BYTES + 1,
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      service.generatePresignedUploadUrl('user-1', {
        purpose: UploadPurpose.SHOP_IMAGE,
        mimeType: 'image/png',
        sizeBytes: FILE_UPLOAD_LIMITS.PRODUCT_IMAGE_MAX_BYTES + 1,
      }),
    ).toThrow(BadRequestException);
  });
});
