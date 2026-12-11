import { HttpException, BadRequestException } from '@nestjs/common';
import { UserRole } from '@yourmart/shared-types';
import { OtpService, SmsProvider } from '../otp.service';
import { RedisService } from '../../../core/redis/redis.service';

describe('OtpService', () => {
  let service: OtpService;
  let mockRedis: { getClient: jest.Mock };
  let mockSmsProvider: jest.Mocked<SmsProvider>;
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv, NODE_ENV: 'test' };
    delete process.env.ALLOW_TEST_OTP;

    mockRedis = {
      getClient: jest.fn().mockReturnValue(null), // Uses in-memory storage for clean isolated tests
    };
    mockSmsProvider = {
      sendOtpSms: jest.fn().mockResolvedValue({ delivered: true, provider: 'mock-sms' }),
    };

    service = new OtpService(mockRedis as unknown as RedisService, mockSmsProvider);
  });

  afterEach(() => {
    process.env = originalEnv;
    jest.restoreAllMocks();
  });

  describe('sendOtp', () => {
    it('should generate an OTP, dispatch via SmsProvider, and return cooldown duration', async () => {
      const result = await service.sendOtp('9876543210', UserRole.CUSTOMER);
      expect(result).toHaveProperty('cooldownSeconds');
      expect(result.cooldownSeconds).toBe(60);
      expect(result.devOtp).toMatch(/^\d{6}$/);
      expect(mockSmsProvider.sendOtpSms).toHaveBeenCalledWith(
        '9876543210',
        result.devOtp,
        UserRole.CUSTOMER,
      );
    });

    it('should reject immediate resend with 429 Too Many Requests for same phone and accountType', async () => {
      await service.sendOtp('9876543210', UserRole.CUSTOMER);
      await expect(service.sendOtp('9876543210', UserRole.CUSTOMER)).rejects.toThrow(
        HttpException,
      );
    });

    it('should isolate cooldown and OTP state across CUSTOMER, VENDOR, and DELIVERY_PARTNER for same phone', async () => {
      const customerRes = await service.sendOtp('9876543210', UserRole.CUSTOMER);
      const vendorRes = await service.sendOtp('9876543210', UserRole.VENDOR);
      const deliveryRes = await service.sendOtp('9876543210', UserRole.DELIVERY_PARTNER);

      expect(customerRes.devOtp).toMatch(/^\d{6}$/);
      expect(vendorRes.devOtp).toMatch(/^\d{6}$/);
      expect(deliveryRes.devOtp).toMatch(/^\d{6}$/);

      // Customer OTP must NOT verify Vendor session
      await expect(
        service.verifyOtp('9876543210', customerRes.devOtp ?? '', UserRole.VENDOR),
      ).rejects.toThrow(BadRequestException);

      // Each role verifies cleanly with its own OTP
      await expect(
        service.verifyOtp('9876543210', customerRes.devOtp ?? '', UserRole.CUSTOMER),
      ).resolves.toBe(true);
      await expect(
        service.verifyOtp('9876543210', vendorRes.devOtp ?? '', UserRole.VENDOR),
      ).resolves.toBe(true);
      await expect(
        service.verifyOtp('9876543210', deliveryRes.devOtp ?? '', UserRole.DELIVERY_PARTNER),
      ).resolves.toBe(true);
    });

    it('should reject ADMIN accountType on mobile OTP endpoints', async () => {
      await expect(service.sendOtp('9876543210', UserRole.ADMIN)).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.verifyOtp('9876543210', '123456', UserRole.ADMIN)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should allow immediate resend for test numbers 9999999999/98/97 in test env with 000000', async () => {
      await service.sendOtp('9999999999');
      const resend = await service.sendOtp('9999999999');
      expect(resend.devOtp).toBe('000000');

      const vendorRes = await service.sendOtp('+919999999998', UserRole.VENDOR);
      expect(vendorRes.devOtp).toBe('000000');

      const deliveryRes = await service.sendOtp('+919999999997', UserRole.DELIVERY_PARTNER);
      expect(deliveryRes.devOtp).toBe('000000');
    });
  });

  describe('verifyOtp & production bypass hardening', () => {
    it('should verify correct OTP successfully', async () => {
      const sent = await service.sendOtp('9876543210');
      const verified = await service.verifyOtp('9876543210', sent.devOtp ?? '');
      expect(verified).toBe(true);
    });

    it('should reject incorrect OTP with BadRequestException and reduce attempts', async () => {
      await service.sendOtp('9876543210');
      await expect(service.verifyOtp('9876543210', '000000')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should isolate failed attempt lockouts by accountType for the same phone', async () => {
      await service.sendOtp('9876543210', UserRole.CUSTOMER);
      const vendorOtp = await service.sendOtp('9876543210', UserRole.VENDOR);

      for (let i = 0; i < 5; i += 1) {
        await expect(
          service.verifyOtp('9876543210', '000000', UserRole.CUSTOMER),
        ).rejects.toThrow(BadRequestException);
      }

      // 6th attempt locks CUSTOMER
      await expect(
        service.verifyOtp('9876543210', '000000', UserRole.CUSTOMER),
      ).rejects.toThrow(HttpException);

      // VENDOR remains unaffected
      await expect(
        service.verifyOtp('9876543210', vendorOtp.devOtp ?? '', UserRole.VENDOR),
      ).resolves.toBe(true);
    });

    it('should expire localAttemptsStore entries after 15-minute TTL', async () => {
      let currentTime = 1_700_000_000_000;
      jest.spyOn(Date, 'now').mockImplementation(() => currentTime);

      const sent = await service.sendOtp('9876543210', UserRole.CUSTOMER);
      for (let i = 0; i < 5; i += 1) {
        await expect(
          service.verifyOtp('9876543210', '000000', UserRole.CUSTOMER),
        ).rejects.toThrow(BadRequestException);
      }
      await expect(
        service.verifyOtp('9876543210', '000000', UserRole.CUSTOMER),
      ).rejects.toThrow(HttpException);

      // Advance 15 minutes + 1s (and re-send fresh OTP after cooldown)
      currentTime += 15 * 60 * 1000 + 1000;
      const refreshed = await service.sendOtp('9876543210', UserRole.CUSTOMER);
      await expect(
        service.verifyOtp('9876543210', refreshed.devOtp ?? sent.devOtp ?? '', UserRole.CUSTOMER),
      ).resolves.toBe(true);
    });

    it('should verify QA test bypass numbers 9999999999/98/97 with 000000 in test env', async () => {
      expect(await service.verifyOtp('9999999999', '000000', UserRole.CUSTOMER)).toBe(true);
      expect(await service.verifyOtp('+919999999998', '000000', UserRole.VENDOR)).toBe(true);
      expect(
        await service.verifyOtp('+919999999997', '000000', UserRole.DELIVERY_PARTNER),
      ).toBe(true);
      expect(await service.verifyOtp('9999999999', '123456', UserRole.CUSTOMER)).toBe(true);
    });

    it('should REJECT test bypass 9999999999/123456 in production even if ALLOW_TEST_OTP=true', async () => {
      process.env.NODE_ENV = 'production';
      process.env.ALLOW_TEST_OTP = 'true';

      const sendResult = await service.sendOtp('9999999999', UserRole.CUSTOMER);
      expect(sendResult.devOtp).toBeUndefined();

      await expect(
        service.verifyOtp('9999999999', '123456', UserRole.CUSTOMER),
      ).rejects.toThrow(BadRequestException);
    });

    it('should REJECT test bypass 9999999999/123456 in development unless ALLOW_TEST_OTP=true', async () => {
      process.env.NODE_ENV = 'development';
      delete process.env.ALLOW_TEST_OTP;

      await expect(
        service.verifyOtp('9999999999', '123456', UserRole.CUSTOMER),
      ).rejects.toThrow(BadRequestException);

      process.env.ALLOW_TEST_OTP = 'true';
      await expect(
        service.verifyOtp('9999999999', '123456', UserRole.CUSTOMER),
      ).resolves.toBe(true);
    });
  });
});
