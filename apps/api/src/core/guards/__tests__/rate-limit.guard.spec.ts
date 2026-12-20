import { ExecutionContext, HttpException, HttpStatus } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RateLimitGuard } from '../rate-limit.guard';
import { RedisService } from '../../redis/redis.service';

describe('RateLimitGuard', () => {
  const originalEnv = process.env.FORCE_RATE_LIMIT_IN_TEST;

  beforeEach(() => {
    process.env.FORCE_RATE_LIMIT_IN_TEST = 'true';
  });

  afterAll(() => {
    process.env.FORCE_RATE_LIMIT_IN_TEST = originalEnv;
  });

  function createContext(ip = '127.0.0.1'): {
    context: ExecutionContext;
    headers: Record<string, string>;
  } {
    const headers: Record<string, string> = {};
    const req = {
      ip,
      method: 'POST',
      path: '/api/v1/auth/send-otp',
      headers: {},
      route: { path: '/auth/send-otp' },
    };
    const res = {
      setHeader: (name: string, value: string) => {
        headers[name] = value;
      },
    };
    const context = {
      getType: () => 'http',
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => req,
        getResponse: () => res,
      }),
    } as unknown as ExecutionContext;
    return { context, headers };
  }

  it('blocks requests once IP exceeds configured limit', async () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue({
        limit: 2,
        ttlSeconds: 60,
        keyPrefix: 'test-otp',
      }),
    } as unknown as Reflector;
    const redis = { getClient: () => null } as unknown as RedisService;
    const guard = new RateLimitGuard(reflector, redis);

    const req1 = createContext('10.0.0.1');
    expect(await guard.canActivate(req1.context)).toBe(true);
    expect(req1.headers['X-RateLimit-Remaining']).toBe('1');

    const req2 = createContext('10.0.0.1');
    expect(await guard.canActivate(req2.context)).toBe(true);
    expect(req2.headers['X-RateLimit-Remaining']).toBe('0');

    const req3 = createContext('10.0.0.1');
    await expect(guard.canActivate(req3.context)).rejects.toThrow(HttpException);
    try {
      await guard.canActivate(req3.context);
    } catch (err) {
      expect((err as HttpException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
    }

    // Different IP is unaffected
    const otherIp = createContext('10.0.0.2');
    expect(await guard.canActivate(otherIp.context)).toBe(true);
  });
});
