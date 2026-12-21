import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { RedisService } from '../redis/redis.service';

export const RATE_LIMIT_META_KEY = 'ym:rate_limit';

export interface RateLimitOptions {
  limit: number;
  ttlSeconds: number;
  keyPrefix?: string;
}

export const RateLimit = (options: RateLimitOptions) =>
  SetMetadata(RATE_LIMIT_META_KEY, options);

const DEFAULT_RATE_LIMIT: RateLimitOptions = {
  limit: 120,
  ttlSeconds: 60,
  keyPrefix: 'global',
};

interface MemoryBucket {
  count: number;
  resetAt: number;
}

const RATE_LIMIT_LUA_SCRIPT = `
local current = redis.call('INCR', KEYS[1])
if current == 1 then
  redis.call('EXPIRE', KEYS[1], tonumber(ARGV[1]))
  return {current, tonumber(ARGV[1])}
end
local ttl = redis.call('TTL', KEYS[1])
if ttl < 0 then
  redis.call('EXPIRE', KEYS[1], tonumber(ARGV[1]))
  ttl = tonumber(ARGV[1])
end
return {current, ttl}
`;

@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly memoryBuckets = new Map<string, MemoryBucket>();

  constructor(
    private readonly reflector: Reflector,
    private readonly redis: RedisService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (
      process.env.NODE_ENV === 'test' &&
      process.env.FORCE_RATE_LIMIT_IN_TEST !== 'true'
    ) {
      return true;
    }

    if (context.getType() !== 'http') {
      return true;
    }

    const req = context.switchToHttp().getRequest<Request>();
    const res = context.switchToHttp().getResponse<Response>();

    const options =
      this.reflector.getAllAndOverride<RateLimitOptions>(RATE_LIMIT_META_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? DEFAULT_RATE_LIMIT;

    const ip = this.extractClientIp(req);
    const scope = options.keyPrefix || `${req.method}:${req.route?.path ?? req.path}`;
    const key = `ym:rl:${scope}:${ip}`;

    const { count, ttlRemaining } = await this.incrementCounter(
      key,
      options.ttlSeconds,
    );

    const remaining = Math.max(0, options.limit - count);
    if (res && typeof res.setHeader === 'function') {
      res.setHeader('X-RateLimit-Limit', String(options.limit));
      res.setHeader('X-RateLimit-Remaining', String(remaining));
    }

    if (count > options.limit) {
      if (res && typeof res.setHeader === 'function') {
        res.setHeader('Retry-After', String(Math.max(1, ttlRemaining)));
      }
      throw new HttpException(
        {
          code: 'TOO_MANY_REQUESTS',
          message: `Too many requests. Please try again in ${Math.max(1, ttlRemaining)} seconds.`,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return true;
  }

  private extractClientIp(req: Request): string {
    const forwarded = req.headers['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.trim().length > 0) {
      return forwarded.split(',')[0]?.trim() || 'unknown';
    }
    if (Array.isArray(forwarded) && forwarded.length > 0) {
      return forwarded[0]?.trim() || 'unknown';
    }
    return req.ip || req.socket?.remoteAddress || 'unknown';
  }

  private async incrementCounter(
    key: string,
    ttlSeconds: number,
  ): Promise<{ count: number; ttlRemaining: number }> {
    const client = this.redis.getClient();
    if (client && client.status === 'ready') {
      try {
        // Atomic 1-round-trip Lua script (halves Upstash Redis latency & commands per request)
        const result = (await client.eval(
          RATE_LIMIT_LUA_SCRIPT,
          1,
          key,
          String(ttlSeconds),
        )) as [number, number];
        const count = Number(result?.[0] ?? 1);
        const ttl = Number(result?.[1] ?? ttlSeconds);
        return {
          count,
          ttlRemaining: ttl > 0 ? ttl : ttlSeconds,
        };
      } catch {
        // Fall through to in-memory counter if Redis fails mid-request
      }
    }

    const now = Date.now();
    // Bounded lazy sweep prevents unbounded Map growth when Redis is offline
    if (this.memoryBuckets.size > 5_000) {
      for (const [bucketKey, bucket] of this.memoryBuckets) {
        if (now >= bucket.resetAt) {
          this.memoryBuckets.delete(bucketKey);
        }
      }
      if (this.memoryBuckets.size > 10_000) {
        this.memoryBuckets.clear();
      }
    }

    const existing = this.memoryBuckets.get(key);
    if (!existing || now >= existing.resetAt) {
      this.memoryBuckets.set(key, {
        count: 1,
        resetAt: now + ttlSeconds * 1000,
      });
      return { count: 1, ttlRemaining: ttlSeconds };
    }

    existing.count += 1;
    const ttlRemaining = Math.ceil((existing.resetAt - now) / 1000);
    return { count: existing.count, ttlRemaining };
  }
}
