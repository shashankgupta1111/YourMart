import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import Redis from 'ioredis';

function formatRedisError(err: unknown): string {
  if (err instanceof AggregateError && err.errors.length > 0) {
    return err.errors
      .map((inner) => {
        if (inner && typeof inner === 'object' && 'code' in inner) {
          return String((inner as { code?: unknown }).code);
        }
        return inner instanceof Error ? inner.message : String(inner);
      })
      .filter(Boolean)
      .join(', ');
  }
  if (err instanceof Error) {
    const code = (err as Error & { code?: string }).code;
    return err.message || code || err.name;
  }
  return String(err);
}

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client: Redis | null = null;
  private hasLoggedUnavailable = false;

  onModuleInit() {
    const configuredUrl = process.env.REDIS_URL?.trim();
    if (!configuredUrl && (process.env.VERCEL || process.env.NODE_ENV === 'production')) {
      this.logger.log(
        'REDIS_URL not configured in serverless/production environment; using in-memory fallback.',
      );
      return;
    }
    const redisUrl = configuredUrl || 'redis://localhost:6379';
    try {
      this.client = new Redis(redisUrl, {
        maxRetriesPerRequest: 2,
        connectTimeout: 3_000,
        retryStrategy: (times) => {
          if (process.env.NODE_ENV !== 'production' && times > 3) {
            return 60_000; // Check once per minute in local dev when Redis is offline
          }
          return Math.min(times * 500, 15_000);
        },
      });

      this.client.on('ready', () => {
        this.hasLoggedUnavailable = false;
        this.logger.log('Connected to Redis');
      });

      this.client.on('error', (err: unknown) => {
        if (!this.hasLoggedUnavailable) {
          this.hasLoggedUnavailable = true;
          this.logger.warn(
            `Redis unavailable (${formatRedisError(err)}); using in-memory fallback until Redis is reachable.`,
          );
        }
      });
    } catch (err: unknown) {
      this.logger.error('Failed to initialize Redis client', err);
    }
  }

  async onModuleDestroy() {
    if (this.client) {
      try {
        if (this.client.status === 'ready') {
          await this.client.quit();
        } else {
          this.client.disconnect();
        }
      } catch {
        this.client.disconnect();
      }
      this.logger.log('Disconnected from Redis');
    }
  }

  getClient(): Redis | null {
    return this.client;
  }

  async get(key: string): Promise<string | null> {
    if (!this.client) return null;
    return this.client.get(key);
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (!this.client) return;
    if (ttlSeconds) {
      await this.client.set(key, value, 'EX', ttlSeconds);
    } else {
      await this.client.set(key, value);
    }
  }

  async del(key: string): Promise<void> {
    if (!this.client) return;
    await this.client.del(key);
  }
}
