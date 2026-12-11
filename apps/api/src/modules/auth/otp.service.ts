import {
  Injectable,
  Inject,
  Optional,
  BadRequestException,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { RedisService } from '../../core/redis/redis.service';
import {
  OTP_EXPIRY_SECONDS,
  OTP_RESEND_COOLDOWN_SECONDS,
  OTP_MAX_ATTEMPTS,
} from '@yourmart/shared-constants';
import { UserRole } from '@yourmart/shared-types';

export const SMS_PROVIDER = 'SMS_PROVIDER';
const OTP_ATTEMPTS_TTL_SECONDS = 15 * 60; // 15 minutes
const TEST_BYPASS_PHONES = new Set<string>([
  '9999999999',
  '+919999999999',
  '9999999998',
  '+919999999998',
  '9999999997',
  '+919999999997',
]);
const TEST_BYPASS_OTP = '000000';
const TEST_BYPASS_ACCEPTED_OTPS = new Set<string>(['000000', '123456']);
const ALLOWED_OTP_ROLES = new Set<UserRole>([
  UserRole.CUSTOMER,
  UserRole.VENDOR,
  UserRole.DELIVERY_PARTNER,
]);

export interface SmsDispatchResult {
  delivered: boolean;
  provider: string;
  messageId?: string;
}

export interface SmsProvider {
  sendOtpSms(
    phone: string,
    otp: string,
    accountType: UserRole,
  ): Promise<SmsDispatchResult>;
}

@Injectable()
export class DevLoggerSmsProvider implements SmsProvider {
  private readonly logger = new Logger(DevLoggerSmsProvider.name);

  async sendOtpSms(
    phone: string,
    otp: string,
    accountType: UserRole,
  ): Promise<SmsDispatchResult> {
    const maskedPhone = `${phone.slice(0, 3)}****${phone.slice(7)}`;
    const isProd = process.env.NODE_ENV === 'production';

    if (isProd) {
      this.logger.warn(
        `[SMS GATEWAY NOT CONFIGURED] Skipping raw OTP log in production for ${accountType} ${maskedPhone}`,
      );
      return { delivered: false, provider: 'dev-logger-disabled-in-prod' };
    }

    this.logger.log(
      `[OTP DISPATCH] Account: ${accountType} | Mobile: ${maskedPhone} | Code: ${otp}`,
    );
    return {
      delivered: true,
      provider: 'dev-logger',
      messageId: `dev_${Date.now()}`,
    };
  }
}

interface LocalOtpEntry {
  otp: string;
  expiresAt: number;
}

interface LocalAttemptEntry {
  count: number;
  expiresAt: number;
}

@Injectable()
export class OtpService {
  private readonly logger = new Logger(OtpService.name);
  private readonly defaultSmsProvider = new DevLoggerSmsProvider();

  // In-memory fallback if Redis is unavailable in local dev without docker
  private localOtpStore = new Map<string, LocalOtpEntry>();
  private localCooldownStore = new Map<string, number>();
  private localAttemptsStore = new Map<string, LocalAttemptEntry>();

  constructor(
    private readonly redis: RedisService,
    @Optional() @Inject(SMS_PROVIDER) private readonly smsProvider?: SmsProvider,
  ) {}

  private isTestOtpAllowed(): boolean {
    return (
      process.env.NODE_ENV === 'test' ||
      (process.env.NODE_ENV !== 'production' && process.env.ALLOW_TEST_OTP === 'true')
    );
  }

  private assertMobileAccountType(accountType: UserRole): void {
    if (!ALLOWED_OTP_ROLES.has(accountType)) {
      throw new BadRequestException(
        'Mobile OTP authentication is only supported for CUSTOMER, VENDOR, and DELIVERY_PARTNER accounts.',
      );
    }
  }

  private buildKeys(phone: string, accountType: UserRole) {
    return {
      otpKey: `auth:otp:${accountType}:${phone}`,
      cooldownKey: `auth:otp_cooldown:${accountType}:${phone}`,
      attemptsKey: `auth:otp_attempts:${accountType}:${phone}`,
    };
  }

  /**
   * Send 6-digit OTP to mobile phone scoped by accountType with cooldown and rate-limit safeguards
   */
  async sendOtp(
    phone: string,
    accountType: UserRole = UserRole.CUSTOMER,
  ): Promise<{ cooldownSeconds: number; devOtp?: string }> {
    this.assertMobileAccountType(accountType);

    const isProd = process.env.NODE_ENV === 'production';
    const isTestBypassNumber = this.isTestOtpAllowed() && TEST_BYPASS_PHONES.has(phone);
    const { otpKey, cooldownKey, attemptsKey } = this.buildKeys(phone, accountType);

    // 1. Check Resend Cooldown
    const isInCooldown = await this.checkCooldown(cooldownKey);
    if (isInCooldown && !isTestBypassNumber) {
      throw new HttpException(
        'Please wait before requesting another OTP',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // 2. Generate cryptographically secure 6-digit code
    const otp = isTestBypassNumber
      ? TEST_BYPASS_OTP
      : crypto.randomInt(100000, 999999).toString();

    // 3. Store OTP in Redis (or TTL-enforced in-memory fallback)
    await this.setWithTtl(otpKey, otp, OTP_EXPIRY_SECONDS);
    await this.setCooldownWithTtl(cooldownKey, OTP_RESEND_COOLDOWN_SECONDS);
    await this.deleteKey(attemptsKey); // Reset failed attempts counter

    // 4. Dispatch via configured SMS provider abstraction
    const provider = this.smsProvider ?? this.defaultSmsProvider;
    await provider.sendOtpSms(phone, otp, accountType);

    return {
      cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
      devOtp: isProd ? undefined : otp,
    };
  }

  /**
   * Verify mobile OTP scoped by accountType with attempt count tracking
   */
  async verifyOtp(
    phone: string,
    inputOtp: string,
    accountType: UserRole = UserRole.CUSTOMER,
  ): Promise<boolean> {
    this.assertMobileAccountType(accountType);

    // 1. Strictly gated test bypass for QA/automated testing (never allowed in production)
    if (
      this.isTestOtpAllowed() &&
      TEST_BYPASS_PHONES.has(phone) &&
      TEST_BYPASS_ACCEPTED_OTPS.has(inputOtp)
    ) {
      return true;
    }

    const { otpKey, attemptsKey } = this.buildKeys(phone, accountType);

    // 2. Check failed attempts count
    const attempts = await this.getAttempts(attemptsKey);
    if (attempts >= OTP_MAX_ATTEMPTS) {
      throw new HttpException(
        'Too many invalid OTP attempts. Please wait 15 minutes before requesting a new code.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // 3. Fetch stored OTP
    const storedOtp = await this.getValue(otpKey);
    if (!storedOtp) {
      throw new BadRequestException(
        'OTP has expired or was not requested. Please request a new OTP.',
      );
    }

    // 4. Constant-time comparison to prevent timing attacks
    const isMatch =
      inputOtp.length === storedOtp.length &&
      crypto.timingSafeEqual(Buffer.from(inputOtp), Buffer.from(storedOtp));

    if (!isMatch) {
      await this.incrementAttempts(attemptsKey);
      const remainingAttempts = OTP_MAX_ATTEMPTS - (attempts + 1);
      throw new BadRequestException(
        `Invalid OTP. ${remainingAttempts > 0 ? `${remainingAttempts} attempt(s) remaining.` : 'Account temporarily locked.'}`,
      );
    }

    // 5. Clean up OTP once verified successfully
    await this.deleteKey(otpKey);
    await this.deleteKey(attemptsKey);

    return true;
  }

  // ---------------------------------------------------------------------------
  // Helper storage operations with Redis / TTL-cleaned in-memory fallback
  // ---------------------------------------------------------------------------
  private pruneExpiredLocalEntries(): void {
    const now = Date.now();
    for (const [k, entry] of this.localOtpStore.entries()) {
      if (now > entry.expiresAt) {
        this.localOtpStore.delete(k);
      }
    }
    for (const [k, exp] of this.localCooldownStore.entries()) {
      if (now >= exp) {
        this.localCooldownStore.delete(k);
      }
    }
    for (const [k, entry] of this.localAttemptsStore.entries()) {
      if (now > entry.expiresAt) {
        this.localAttemptsStore.delete(k);
      }
    }
  }

  private async checkCooldown(key: string): Promise<boolean> {
    const redisClient = this.redis.getClient();
    if (redisClient && redisClient.status === 'ready') {
      const val = await this.redis.get(key);
      return val !== null;
    }
    const exp = this.localCooldownStore.get(key);
    if (!exp) return false;
    if (Date.now() >= exp) {
      this.localCooldownStore.delete(key);
      return false;
    }
    return true;
  }

  private async setCooldownWithTtl(key: string, ttlSeconds: number): Promise<void> {
    const redisClient = this.redis.getClient();
    if (redisClient && redisClient.status === 'ready') {
      await this.redis.set(key, '1', ttlSeconds);
      return;
    }
    this.pruneExpiredLocalEntries();
    this.localCooldownStore.set(key, Date.now() + ttlSeconds * 1000);
  }

  private async setWithTtl(key: string, value: string, ttlSeconds: number): Promise<void> {
    const redisClient = this.redis.getClient();
    if (redisClient && redisClient.status === 'ready') {
      await this.redis.set(key, value, ttlSeconds);
      return;
    }
    this.pruneExpiredLocalEntries();
    this.localOtpStore.set(key, { otp: value, expiresAt: Date.now() + ttlSeconds * 1000 });
  }

  private async getValue(key: string): Promise<string | null> {
    const redisClient = this.redis.getClient();
    if (redisClient && redisClient.status === 'ready') {
      return await this.redis.get(key);
    }
    const item = this.localOtpStore.get(key);
    if (!item) return null;
    if (Date.now() > item.expiresAt) {
      this.localOtpStore.delete(key);
      return null;
    }
    return item.otp;
  }

  private async deleteKey(key: string): Promise<void> {
    const redisClient = this.redis.getClient();
    if (redisClient && redisClient.status === 'ready') {
      await this.redis.del(key);
      return;
    }
    this.localOtpStore.delete(key);
    this.localCooldownStore.delete(key);
    this.localAttemptsStore.delete(key);
  }

  private async getAttempts(key: string): Promise<number> {
    const redisClient = this.redis.getClient();
    if (redisClient && redisClient.status === 'ready') {
      const val = await this.redis.get(key);
      return val ? parseInt(val, 10) : 0;
    }
    const entry = this.localAttemptsStore.get(key);
    if (!entry) return 0;
    if (Date.now() > entry.expiresAt) {
      this.localAttemptsStore.delete(key);
      return 0;
    }
    return entry.count;
  }

  private async incrementAttempts(key: string): Promise<void> {
    const redisClient = this.redis.getClient();
    if (redisClient && redisClient.status === 'ready') {
      await redisClient.incr(key);
      await redisClient.expire(key, OTP_ATTEMPTS_TTL_SECONDS);
      return;
    }
    this.pruneExpiredLocalEntries();
    const now = Date.now();
    const existing = this.localAttemptsStore.get(key);
    if (!existing || now > existing.expiresAt) {
      this.localAttemptsStore.set(key, {
        count: 1,
        expiresAt: now + OTP_ATTEMPTS_TTL_SECONDS * 1000,
      });
      return;
    }
    this.localAttemptsStore.set(key, {
      count: existing.count + 1,
      expiresAt: existing.expiresAt,
    });
  }
}
