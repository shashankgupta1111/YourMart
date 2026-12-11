import { UserRole } from './enums';
import { UserProfile } from './models';

export interface ApiMeta {
  timestamp: string;
  requestId?: string;
  page?: number;
  limit?: number;
  total?: number;
  totalPages?: number;
}

export interface ApiResponseEnvelope<T> {
  success: true;
  data: T;
  message?: string;
  meta?: ApiMeta;
}

export interface ApiErrorDetail {
  field?: string;
  issue: string;
}

export interface ApiErrorEnvelope {
  success: false;
  error: {
    code: string;
    message: string;
    details?: ApiErrorDetail[];
  };
  meta?: ApiMeta;
}

export type ApiResult<T> = ApiResponseEnvelope<T> | ApiErrorEnvelope;

export interface PaginationParams {
  page?: number;
  limit?: number;
  search?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export type MobileAccountType =
  | UserRole.CUSTOMER
  | UserRole.VENDOR
  | UserRole.DELIVERY_PARTNER;

export interface AuthSessionUser extends UserProfile {
  accountType?: UserRole;
  sessionId?: string;
  vendorId?: string;
  partnerId?: string;
  permissions?: string[];
}

export interface AuthTokenPayload {
  sub: string;
  phone: string;
  role: UserRole;
  accountType?: UserRole;
  sessionId?: string;
  subRoles?: string[];
  vendorId?: string;
  partnerId?: string;
  permissions?: string[];
  iat?: number;
  exp?: number;
}

export interface SendOtpRequest {
  phone: string;
  accountType?: MobileAccountType;
}

export interface SendOtpResponse {
  cooldownSeconds: number;
  devOtp?: string;
}

export interface VerifyOtpRequest {
  phone: string;
  otp: string;
  accountType?: MobileAccountType;
  deviceToken?: string;
  platform?: 'ios' | 'android' | 'web';
}

export interface AuthTokensResponse {
  accessToken: string;
  refreshToken: string;
  accountType?: UserRole;
  sessionId?: string;
}

export interface AuthSessionResponse extends AuthTokensResponse {
  user: AuthSessionUser;
}
