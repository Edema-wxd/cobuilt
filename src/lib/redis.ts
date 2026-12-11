import Redis from 'ioredis';
import { env, isProduction, isTest } from './env';
import { logger } from './logger';

/**
 * Redis connection shared by the cache, rate limiter and queue producers.
 *
 * Redis is a performance dependency, not a correctness one: every caller
 * degrades gracefully when it is down (cache misses through to PostgreSQL,
 * the rate limiter fails closed on a per-route basis). So the client never
 * throws on connection failure — it reports unavailability instead.
 */

declare global {
  var __cobuiltRedis: Redis | undefined;
}

function createClient(): Redis {
  const client = new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: 2,
    enableOfflineQueue: false,
    // Without this, every module import would open a socket — including in
    // unit tests that never touch Redis.
    lazyConnect: true,
    retryStrategy: (attempt) => Math.min(attempt * 200, 5_000),
  });

  client.on('error', (err) => {
    logger.warn('Redis error', { error: err.message });
  });

  if (!isTest) {
    client.connect().catch((err: Error) => {
      logger.warn('Redis initial connection failed; continuing degraded', {
        error: err.message,
      });
    });
  }

  return client;
}

export const redis: Redis = globalThis.__cobuiltRedis ?? createClient();
if (!isProduction) globalThis.__cobuiltRedis = redis;

export function isRedisReady(): boolean {
  return redis.status === 'ready';
}

/** How long the health check waits for a connection still being opened. */
export const READY_WAIT_MS = 1_000;

/**
 * Resolves true once the client is ready, false if it is not within
 * `timeoutMs`. A serverless instance opens its connection when it starts, so
 * the first request it serves can arrive while the socket is still connecting;
 * without this wait the health check reported such a cold start as Redis down.
 */
export function waitUntilReady(client: Redis, timeoutMs: number): Promise<boolean> {
  if (client.status === 'ready') return Promise.resolve(true);
  // 'wait' never connects on its own (lazyConnect, tests); 'end' is closed for good.
  if (client.status === 'wait' || client.status === 'end') return Promise.resolve(false);
  return new Promise((resolve) => {
    const done = (ready: boolean) => {
      clearTimeout(timer);
      client.off('ready', onReady);
      client.off('end', onEnd);
      resolve(ready);
    };
    const onReady = () => done(true);
    const onEnd = () => done(false);
    const timer = setTimeout(() => done(false), timeoutMs);
    client.once('ready', onReady);
    client.once('end', onEnd);
  });
}

export async function checkRedis(client: Redis = redis): Promise<boolean> {
  if (!(await waitUntilReady(client, READY_WAIT_MS))) return false;
  try {
    return (await client.ping()) === 'PONG';
  } catch {
    return false;
  }
}
