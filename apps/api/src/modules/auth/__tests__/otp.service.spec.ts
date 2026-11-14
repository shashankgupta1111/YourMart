import { HttpException, BadRequestException } from '@nestjs/common';
import { OtpService } from '../otp.service';

describe('OtpService', () => {
  let service: OtpService;
  let mockRedis: any;

  beforeEach(() => {
    mockRedis = {
      getClient: jest.fn().mockReturnValue(null), // Uses in-memory storage for clean isolated tests
    };

    service = new OtpService(mockRedis);
  });

  describe('sendOtp', () => {
    it('should generate an OTP and return cooldown duration', async () => {
      const result = await service.sendOtp('9876543210');
      expect(result).toHaveProperty('cooldownSeconds');
      expect(result.cooldownSeconds).toBe(60);
      expect(result.devOtp).toMatch(/^\d{6}$/);
    });

    it('should reject immediate resend with 429 Too Many Requests while in cooldown', async () => {
      await service.sendOtp('9876543210');
      await expect(service.sendOtp('9876543210')).rejects.toThrow(HttpException);
    });

    it('should allow immediate resend for test number 9999999999', async () => {
      await service.sendOtp('9999999999');
      const resend = await service.sendOtp('9999999999');
      expect(resend.devOtp).toBe('123456');
    });
  });

  describe('verifyOtp', () => {
    it('should verify correct OTP successfully', async () => {
      const sent = await service.sendOtp('9876543210');
      const verified = await service.verifyOtp('9876543210', sent.devOtp!);
      expect(verified).toBe(true);
    });

    it('should reject incorrect OTP with BadRequestException and reduce attempts', async () => {
      await service.sendOtp('9876543210');
      await expect(service.verifyOtp('9876543210', '000000')).rejects.toThrow(BadRequestException);
    });

    it('should verify QA test bypass number 9999999999 with 123456', async () => {
      const verified = await service.verifyOtp('9999999999', '123456');
      expect(verified).toBe(true);
    });
  });
});
