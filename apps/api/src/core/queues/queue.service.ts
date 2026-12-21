import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import type Redis from 'ioredis';
import { RedisService } from '../redis/redis.service';

export const QUEUE_NAMES = {
  STOCK_RESERVATIONS: 'stock-reservations',
  ORDER_TIMEOUTS: 'order-timeouts',
  NOTIFICATIONS: 'notifications',
  DELIVERY_DISPATCH: 'delivery-dispatch',
} as const;

export type QueueName = (typeof QUEUE_NAMES)[keyof typeof QUEUE_NAMES] | string;

export interface EnqueueJobOptions {
  delayMs?: number;
  maxAttempts?: number;
  backoffMs?: number;
}

export interface QueuedJob<T = Record<string, unknown>> {
  id: string;
  queue: string;
  payload: T;
  runAt: number;
  createdAt: number;
  attempts: number;
  maxAttempts: number;
  backoffMs: number;
  lastError?: string;
}

export type JobProcessor<T = Record<string, unknown>> = (
  job: QueuedJob<T>,
) => Promise<unknown>;

const DEFAULT_MAX_ATTEMPTS = 3;
const DEFAULT_BACKOFF_MS = 2_000;
const DEFAULT_POLL_INTERVAL_MS = 1_000;
const BATCH_SIZE = 25;

@Injectable()
export class QueueService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(QueueService.name);
  private readonly processors = new Map<string, JobProcessor<unknown>>();
  private readonly memoryQueues = new Map<string, Map<string, QueuedJob<unknown>>>();
  private readonly memoryDlq = new Map<string, Map<string, QueuedJob<unknown>>>();
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private isPolling = false;

  constructor(@Optional() private readonly redisService?: RedisService) {}

  onModuleInit(): void {
    if (process.env.NODE_ENV === 'test' || process.env.VERCEL) {
      return;
    }
    this.startPolling();
  }

  onModuleDestroy(): void {
    this.stopPolling();
  }

  startPolling(intervalMs = DEFAULT_POLL_INTERVAL_MS): void {
    if (this.pollTimer) {
      return;
    }
    const safeInterval = Math.max(100, intervalMs);
    this.pollTimer = setInterval(() => {
      if (this.isPolling) {
        return;
      }
      this.isPolling = true;
      void this.processDueJobs()
        .catch((err: unknown) => {
          const message = err instanceof Error ? err.message : String(err);
          this.logger.warn(`Queue poll cycle failed: ${message}`);
        })
        .finally(() => {
          this.isPolling = false;
        });
    }, safeInterval);
    if (typeof this.pollTimer.unref === 'function') {
      this.pollTimer.unref();
    }
  }

  stopPolling(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  registerProcessor<T>(queue: QueueName, handler: JobProcessor<T>): void {
    this.processors.set(queue, handler as JobProcessor<unknown>);
    this.logger.log(`Registered queue processor for "${queue}"`);
  }

  async enqueue<T>(
    queue: QueueName,
    jobId: string,
    payload: T,
    options?: EnqueueJobOptions,
  ): Promise<QueuedJob<T>> {
    const now = Date.now();
    const delayMs = Math.max(0, options?.delayMs ?? 0);
    const job: QueuedJob<T> = {
      id: jobId,
      queue,
      payload,
      runAt: now + delayMs,
      createdAt: now,
      attempts: 0,
      maxAttempts: Math.max(1, options?.maxAttempts ?? DEFAULT_MAX_ATTEMPTS),
      backoffMs: Math.max(50, options?.backoffMs ?? DEFAULT_BACKOFF_MS),
    };

    const redis = this.getReadyRedis();
    if (redis) {
      try {
        await redis
          .multi()
          .hset(this.jobsKey(queue), jobId, JSON.stringify(job))
          .zadd(this.delayedKey(queue), job.runAt, jobId)
          .exec();
        return job;
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        this.logger.warn(
          `Redis enqueue failed for ${queue}:${jobId}, falling back to in-memory queue: ${message}`,
        );
      }
    }

    this.getMemoryQueue(queue).set(jobId, job as QueuedJob<unknown>);
    return job;
  }

  async removeJob(queue: QueueName, jobId: string): Promise<boolean> {
    let removed = false;

    const redis = this.getReadyRedis();
    if (redis) {
      try {
        const results = await redis
          .multi()
          .zrem(this.delayedKey(queue), jobId)
          .hdel(this.jobsKey(queue), jobId)
          .exec();
        if (results) {
          const zremCount = Number(results[0]?.[1] ?? 0);
          const hdelCount = Number(results[1]?.[1] ?? 0);
          if (zremCount > 0 || hdelCount > 0) {
            removed = true;
          }
        }
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        this.logger.warn(
          `Redis removeJob failed for ${queue}:${jobId}: ${message}`,
        );
      }
    }

    const memQueue = this.memoryQueues.get(queue);
    if (memQueue?.delete(jobId)) {
      removed = true;
    }

    return removed;
  }

  async getJob<T = Record<string, unknown>>(
    queue: QueueName,
    jobId: string,
  ): Promise<QueuedJob<T> | null> {
    const redis = this.getReadyRedis();
    if (redis) {
      try {
        const raw = await redis.hget(this.jobsKey(queue), jobId);
        if (raw) {
          return JSON.parse(raw) as QueuedJob<T>;
        }
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        this.logger.warn(`Redis getJob failed for ${queue}:${jobId}: ${message}`);
      }
    }

    const memJob = this.memoryQueues.get(queue)?.get(jobId);
    return (memJob as QueuedJob<T> | undefined) ?? null;
  }

  async getPendingCount(queue: QueueName): Promise<number> {
    const redis = this.getReadyRedis();
    if (redis) {
      try {
        const count = await redis.zcard(this.delayedKey(queue));
        return count + (this.memoryQueues.get(queue)?.size ?? 0);
      } catch {
        // fall through to memory count
      }
    }
    return this.memoryQueues.get(queue)?.size ?? 0;
  }

  async getDeadLetterJobs(queue: QueueName): Promise<QueuedJob<unknown>[]> {
    const results: QueuedJob<unknown>[] = [];
    const redis = this.getReadyRedis();
    if (redis) {
      try {
        const entries = await redis.hvals(this.dlqKey(queue));
        for (const raw of entries) {
          results.push(JSON.parse(raw) as QueuedJob<unknown>);
        }
      } catch {
        // ignore and include in-memory dlq
      }
    }
    const mem = this.memoryDlq.get(queue);
    if (mem) {
      for (const job of mem.values()) {
        results.push(job);
      }
    }
    return results;
  }

  /**
   * Claim and execute all due jobs for one queue or all registered queues.
   * Returns the number of jobs processed (succeeded or failed).
   */
  async processDueJobs(
    targetQueue?: QueueName,
    nowMs = Date.now(),
  ): Promise<number> {
    const queues = targetQueue
      ? [targetQueue]
      : Array.from(this.processors.keys());

    let processedCount = 0;

    for (const queue of queues) {
      const processor = this.processors.get(queue);
      if (!processor) {
        continue;
      }

      const dueJobs = await this.claimDueJobs(queue, nowMs);
      for (const job of dueJobs) {
        processedCount += 1;
        await this.executeJob(queue, job, processor, nowMs);
      }
    }

    return processedCount;
  }

  private async claimDueJobs(
    queue: string,
    nowMs: number,
  ): Promise<QueuedJob<unknown>[]> {
    const claimed: QueuedJob<unknown>[] = [];

    const redis = this.getReadyRedis();
    if (redis) {
      try {
        const dueIds = await redis.zrangebyscore(
          this.delayedKey(queue),
          '-inf',
          nowMs,
          'LIMIT',
          0,
          BATCH_SIZE,
        );

        for (const jobId of dueIds) {
          // Atomic claim: only the worker that removes the ID from the sorted set executes it
          const removed = await redis.zrem(this.delayedKey(queue), jobId);
          if (removed !== 1) {
            continue;
          }
          const raw = await redis.hget(this.jobsKey(queue), jobId);
          if (!raw) {
            continue;
          }
          claimed.push(JSON.parse(raw) as QueuedJob<unknown>);
        }
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        this.logger.warn(
          `Redis claimDueJobs failed for "${queue}", checking in-memory fallback: ${message}`,
        );
      }
    }

    const memQueue = this.memoryQueues.get(queue);
    if (memQueue) {
      for (const [jobId, job] of Array.from(memQueue.entries())) {
        if (job.runAt <= nowMs) {
          memQueue.delete(jobId);
          claimed.push(job);
          if (claimed.length >= BATCH_SIZE) {
            break;
          }
        }
      }
    }

    return claimed;
  }

  private async executeJob(
    queue: string,
    job: QueuedJob<unknown>,
    processor: JobProcessor<unknown>,
    nowMs: number,
  ): Promise<void> {
    const attempt = job.attempts + 1;
    const runningJob: QueuedJob<unknown> = {
      ...job,
      attempts: attempt,
    };

    try {
      await processor(runningJob);
      await this.markCompleted(queue, runningJob.id);
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      runningJob.lastError = errorMessage;

      if (attempt < runningJob.maxAttempts) {
        const retryDelayMs =
          runningJob.backoffMs * Math.pow(2, attempt - 1);
        runningJob.runAt = nowMs + retryDelayMs;
        this.logger.warn(
          `Job ${queue}:${runningJob.id} failed (attempt ${attempt}/${runningJob.maxAttempts}): ${errorMessage}. Retrying in ${retryDelayMs}ms`,
        );
        await this.requeueJob(queue, runningJob);
      } else {
        this.logger.error(
          `Job ${queue}:${runningJob.id} exhausted ${runningJob.maxAttempts} attempts: ${errorMessage}. Moving to DLQ.`,
        );
        await this.moveToDlq(queue, runningJob);
      }
    }
  }

  private async markCompleted(queue: string, jobId: string): Promise<void> {
    const redis = this.getReadyRedis();
    if (redis) {
      try {
        await redis.hdel(this.jobsKey(queue), jobId);
      } catch {
        // ignore cleanup error
      }
    }
    this.memoryQueues.get(queue)?.delete(jobId);
  }

  private async requeueJob(
    queue: string,
    job: QueuedJob<unknown>,
  ): Promise<void> {
    const redis = this.getReadyRedis();
    if (redis) {
      try {
        await redis
          .multi()
          .hset(this.jobsKey(queue), job.id, JSON.stringify(job))
          .zadd(this.delayedKey(queue), job.runAt, job.id)
          .exec();
        return;
      } catch {
        // fall back to in-memory
      }
    }
    this.getMemoryQueue(queue).set(job.id, job);
  }

  private async moveToDlq(
    queue: string,
    job: QueuedJob<unknown>,
  ): Promise<void> {
    const redis = this.getReadyRedis();
    if (redis) {
      try {
        await redis
          .multi()
          .hdel(this.jobsKey(queue), job.id)
          .hset(this.dlqKey(queue), job.id, JSON.stringify(job))
          .exec();
        return;
      } catch {
        // fall back to in-memory
      }
    }
    let dlq = this.memoryDlq.get(queue);
    if (!dlq) {
      dlq = new Map<string, QueuedJob<unknown>>();
      this.memoryDlq.set(queue, dlq);
    }
    dlq.set(job.id, job);
  }

  private getReadyRedis(): Redis | null {
    const client = this.redisService?.getClient() ?? null;
    if (!client) {
      return null;
    }
    if (client.status && client.status !== 'ready') {
      return null;
    }
    return client;
  }

  private getMemoryQueue(queue: string): Map<string, QueuedJob<unknown>> {
    let store = this.memoryQueues.get(queue);
    if (!store) {
      store = new Map<string, QueuedJob<unknown>>();
      this.memoryQueues.set(queue, store);
    }
    return store;
  }

  private delayedKey(queue: string): string {
    return `ym:queue:${queue}:delayed`;
  }

  private jobsKey(queue: string): string {
    return `ym:queue:${queue}:jobs`;
  }

  private dlqKey(queue: string): string {
    return `ym:queue:${queue}:dlq`;
  }
}
