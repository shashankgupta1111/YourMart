import { BadRequestException, Injectable, InternalServerErrorException } from '@nestjs/common';
import { createHash, createHmac, randomUUID } from 'crypto';
import { FILE_UPLOAD_LIMITS } from '@yourmart/shared-constants';
import { RequestUploadUrlDto, UploadPurpose } from './dto/request-upload-url.dto';

export interface PresignedUploadResult {
  uploadUrl: string;
  publicUrl: string;
  objectKey: string;
  bucket: string;
  method: 'PUT';
  headers: Record<string, string>;
  expiresInSeconds: number;
}

const PURPOSE_CONFIG: Record<
  UploadPurpose,
  {
    prefix: string;
    maxBytes: number;
    allowedMimeTypes: readonly string[];
  }
> = {
  [UploadPurpose.KYC_DOCUMENT]: {
    prefix: 'kyc-documents',
    maxBytes: FILE_UPLOAD_LIMITS.KYC_DOCUMENT_MAX_BYTES,
    allowedMimeTypes: FILE_UPLOAD_LIMITS.ALLOWED_DOCUMENT_MIME_TYPES,
  },
  [UploadPurpose.PRODUCT_IMAGE]: {
    prefix: 'product-images',
    maxBytes: FILE_UPLOAD_LIMITS.PRODUCT_IMAGE_MAX_BYTES,
    allowedMimeTypes: FILE_UPLOAD_LIMITS.ALLOWED_IMAGE_MIME_TYPES,
  },
  [UploadPurpose.SHOP_IMAGE]: {
    prefix: 'shop-images',
    maxBytes: FILE_UPLOAD_LIMITS.PRODUCT_IMAGE_MAX_BYTES,
    allowedMimeTypes: FILE_UPLOAD_LIMITS.ALLOWED_IMAGE_MIME_TYPES,
  },
};

const MIME_TO_EXT: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

@Injectable()
export class StorageService {
  private readonly endpoint: string;
  private readonly region: string;
  private readonly bucket: string;
  private readonly accessKeyId: string;
  private readonly secretAccessKey: string;
  private readonly expiresInSeconds: number;

  constructor() {
    const isProd = process.env.NODE_ENV === 'production';

    this.endpoint = (process.env.S3_ENDPOINT || 'http://localhost:9000').replace(/\/+$/, '');
    this.region = process.env.S3_REGION || 'us-east-1';
    this.bucket = process.env.S3_BUCKET_NAME || 'yourmart-assets';
    this.accessKeyId = process.env.S3_ACCESS_KEY_ID || (isProd ? '' : 'minioadmin');
    this.secretAccessKey = process.env.S3_SECRET_ACCESS_KEY || (isProd ? '' : 'minioadmin_pwd');

    const rawExpiry = Number(process.env.S3_PRESIGN_EXPIRES_SECONDS || 900);
    this.expiresInSeconds = Math.min(Math.max(Number.isFinite(rawExpiry) ? rawExpiry : 900, 60), 3600);
  }

  /**
   * Validate file metadata against FILE_UPLOAD_LIMITS and generate an AWS Signature V4
   * presigned PUT URL compatible with both AWS S3 and MinIO.
   */
  generatePresignedUploadUrl(
    userId: string,
    dto: RequestUploadUrlDto,
    now: Date = new Date(),
  ): PresignedUploadResult {
    if (!this.accessKeyId || !this.secretAccessKey) {
      throw new InternalServerErrorException('Object storage credentials are not configured.');
    }

    const policy = PURPOSE_CONFIG[dto.purpose];
    if (!policy) {
      throw new BadRequestException(`Unsupported upload purpose: ${String(dto.purpose)}`);
    }

    const normalizedMime = dto.mimeType.trim().toLowerCase();
    if (!policy.allowedMimeTypes.includes(normalizedMime)) {
      throw new BadRequestException(
        `MIME type "${dto.mimeType}" is not allowed for ${dto.purpose}. Allowed: ${policy.allowedMimeTypes.join(', ')}`,
      );
    }

    if (!Number.isInteger(dto.sizeBytes) || dto.sizeBytes <= 0) {
      throw new BadRequestException('File sizeBytes must be a positive integer.');
    }

    if (dto.sizeBytes > policy.maxBytes) {
      const maxMb = (policy.maxBytes / (1024 * 1024)).toFixed(0);
      throw new BadRequestException(
        `File size (${dto.sizeBytes} bytes) exceeds the ${maxMb}MB limit for ${dto.purpose}.`,
      );
    }

    const safeUserSegment = userId.replace(/[^a-zA-Z0-9_-]/g, '');
    const extension = MIME_TO_EXT[normalizedMime] || 'bin';
    const objectKey = `${policy.prefix}/${safeUserSegment}/${randomUUID()}.${extension}`;

    const uploadUrl = this.signPutUrl(objectKey, normalizedMime, now);
    const publicUrl = `${this.endpoint}/${this.encodeUriSegment(this.bucket)}/${this.encodeObjectKey(objectKey)}`;

    return {
      uploadUrl,
      publicUrl,
      objectKey,
      bucket: this.bucket,
      method: 'PUT',
      headers: {
        'Content-Type': normalizedMime,
      },
      expiresInSeconds: this.expiresInSeconds,
    };
  }

  private signPutUrl(objectKey: string, contentType: string, now: Date): string {
    const parsedEndpoint = new URL(this.endpoint);
    const host = parsedEndpoint.host;
    const basePath = parsedEndpoint.pathname.replace(/\/+$/, '');
    const canonicalUri = `${basePath}/${this.encodeUriSegment(this.bucket)}/${this.encodeObjectKey(objectKey)}`;

    const amzDate = this.formatAmzDate(now);
    const dateStamp = amzDate.slice(0, 8);
    const credentialScope = `${dateStamp}/${this.region}/s3/aws4_request`;
    const credential = `${this.accessKeyId}/${credentialScope}`;
    const signedHeaders = 'content-type;host';

    const queryParams: Array<[string, string]> = [
      ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
      ['X-Amz-Credential', credential],
      ['X-Amz-Date', amzDate],
      ['X-Amz-Expires', String(this.expiresInSeconds)],
      ['X-Amz-SignedHeaders', signedHeaders],
    ];

    const canonicalQueryString = queryParams
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([k, v]) => `${this.rfc3986Encode(k)}=${this.rfc3986Encode(v)}`)
      .join('&');

    const canonicalHeaders = `content-type:${contentType}\nhost:${host}\n`;
    const payloadHash = 'UNSIGNED-PAYLOAD';

    const canonicalRequest = [
      'PUT',
      canonicalUri,
      canonicalQueryString,
      canonicalHeaders,
      signedHeaders,
      payloadHash,
    ].join('\n');

    const stringToSign = [
      'AWS4-HMAC-SHA256',
      amzDate,
      credentialScope,
      this.sha256Hex(canonicalRequest),
    ].join('\n');

    const signingKey = this.deriveSigningKey(dateStamp);
    const signature = createHmac('sha256', signingKey).update(stringToSign, 'utf8').digest('hex');

    return `${parsedEndpoint.origin}${canonicalUri}?${canonicalQueryString}&X-Amz-Signature=${signature}`;
  }

  private deriveSigningKey(dateStamp: string): Buffer {
    const kDate = createHmac('sha256', `AWS4${this.secretAccessKey}`).update(dateStamp, 'utf8').digest();
    const kRegion = createHmac('sha256', kDate).update(this.region, 'utf8').digest();
    const kService = createHmac('sha256', kRegion).update('s3', 'utf8').digest();
    return createHmac('sha256', kService).update('aws4_request', 'utf8').digest();
  }

  private sha256Hex(value: string): string {
    return createHash('sha256').update(value, 'utf8').digest('hex');
  }

  private formatAmzDate(date: Date): string {
    return date.toISOString().replace(/[:-]|\.\d{3}/g, '');
  }

  private encodeObjectKey(objectKey: string): string {
    return objectKey
      .split('/')
      .map((segment) => this.encodeUriSegment(segment))
      .join('/');
  }

  private encodeUriSegment(segment: string): string {
    return this.rfc3986Encode(segment);
  }

  private rfc3986Encode(value: string): string {
    return encodeURIComponent(value).replace(
      /[!'()*]/g,
      (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
    );
  }
}
