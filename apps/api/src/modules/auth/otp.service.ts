import {
  Injectable,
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

@Injectable()
export class OtpService {
  private readonly logger = new Logger(OtpService.name);

  // In-memory fallback if Redis is unavailable in local dev without docker
  private localOtpStore = new Map<string, { otp: string; expiresAt: number }>();
  private localCooldownStore = new Map<string, number>();
  private localAttemptsStore = new Map<string, number>();

  constructor(private readonly redis: RedisService) {}

  /**
   * Send 6-digit OTP to mobile phone with cooldown and rate-limit safeguards
   */
  async sendOtp(phone: string): Promise<{ cooldownSeconds: number; devOtp?: string }> {
    const isTestNumber = phone === '9999999999';
    const isDev = process.env.NODE_ENV !== 'production';

    // 1. Check Resend Cooldown
    const cooldownKey = `auth:otp_cooldown:${phone}`;
    const isInCooldown = await this.checkCooldown(cooldownKey);
    if (isInCooldown && !isTestNumber) {
      throw new HttpException(
        'Please wait before requesting another OTP',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // 2. Generate cryptographically secure 6-digit code
    const otp = isTestNumber ? '123456' : crypto.randomInt(100000, 999999).toString();

    // 3. Store OTP in Redis (or in-memory fallback)
    const otpKey = `auth:otp:${phone}`;
    const attemptsKey = `auth:otp_attempts:${phone}`;

    await this.setWithTtl(otpKey, otp, OTP_EXPIRY_SECONDS);
    await this.setWithTtl(cooldownKey, '1', OTP_RESEND_COOLDOWN_SECONDS);
    await this.deleteKey(attemptsKey); // Reset failed attempts counter

    this.logger.log(`[OTP DISPATCH] Mobile: ${phone.slice(0, 3)}****${phone.slice(7)} | Code: ${isDev ? otp : '******'}`);

    return {
      cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
      devOtp: isDev ? otp : undefined,
    };
  }

  /**
   * Verify mobile OTP with attempt count tracking
   */
  async verifyOtp(phone: string, inputOtp: string): Promise<boolean> {
    // 1. Test bypass for QA/automated testing
    if (phone === '9999999999' && inputOtp === '123456') {
      return true;
    }

    const otpKey = `auth:otp:${phone}`;
    const attemptsKey = `auth:otp_attempts:${phone}`;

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
      throw new BadRequestException('OTP has expired or was not requested. Please request a new OTP.');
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
  // Helper storage operations with Redis / in-memory fallback
  // ---------------------------------------------------------------------------
  private async checkCooldown(key: string): Promise<boolean> {
    const redisClient = this.redis.getClient();
    if (redisClient && redisClient.status === 'ready') {
      const val = await this.redis.get(key);
      return val !== null;
    }
    const exp = this.localCooldownStore.get(key);
    return exp ? Date.now() < exp : false;
  }

  private async setWithTtl(key: string, value: string, ttlSeconds: number): Promise<void> {
    const redisClient = this.redis.getClient();
    if (redisClient && redisClient.status === 'ready') {
      await this.redis.set(key, value, ttlSeconds);
      return;
    }
    this.localOtpStore.set(key, { otp: value, expiresAt: Date.now() + ttlSeconds * 1000 });
    if (key.includes('cooldown')) {
      this.localCooldownStore.set(key, Date.now() + ttlSeconds * 1000);
    }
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
    return this.localAttemptsStore.get(key) || 0;
  }

  private async incrementAttempts(key: string): Promise<void> {
    const redisClient = this.redis.getClient();
    if (redisClient && redisClient.status === 'ready') {
      const client = redisClient;
      await client.incr(key);
      await client.expire(key, 900); // 15 mins
      return;
    }
    const current = this.localAttemptsStore.get(key) || 0;
    this.localAttemptsStore.set(key, current + 1);
  }
}
