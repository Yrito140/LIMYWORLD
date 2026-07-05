import { redis } from './redis';

interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  reset: number;
}

const memoryLimiter = new Map<string, { count: number; expiresAt: number }>();

function memoryRateLimit(key: string, limit: number, windowSeconds: number): RateLimitResult {
  const now = Math.floor(Date.now() / 1000);
  
  // Clean up expired records to prevent memory leak
  for (const [k, v] of memoryLimiter.entries()) {
    if (v.expiresAt <= now) {
      memoryLimiter.delete(k);
    }
  }

  const record = memoryLimiter.get(key);
  if (!record || record.expiresAt <= now) {
    const expiresAt = now + windowSeconds;
    memoryLimiter.set(key, { count: 1, expiresAt });
    return { success: true, limit, remaining: limit - 1, reset: expiresAt };
  }
  record.count += 1;
  const remaining = Math.max(0, limit - record.count);
  return {
    success: record.count <= limit,
    limit,
    remaining,
    reset: record.expiresAt,
  };
}

export async function rateLimit(
  key: string,
  limit: number,
  windowSeconds: number
): Promise<RateLimitResult> {
  const current = Math.floor(Date.now() / 1000);
  const reset = current + windowSeconds;
  const redisKey = `rate_limit:${key}`;

  // If Redis is disconnected and not even attempting connection, bypass immediately
  if (redis.status !== 'connecting' && redis.status !== 'connect' && redis.status !== 'ready') {
    return memoryRateLimit(key, limit, windowSeconds);
  }

  try {
    const multi = redis.multi();
    multi.incr(redisKey);
    multi.ttl(redisKey);
    const results = await multi.exec();

    if (!results) {
      console.warn('Redis rate limit transaction returned no results, falling back to memory.');
      return memoryRateLimit(key, limit, windowSeconds);
    }

    const count = results[0]?.[1] as number | undefined;
    const ttl = results[1]?.[1] as number | undefined;

    if (typeof count !== 'number') {
      console.warn('Redis rate limit counter missing from response, falling back to memory.');
      return memoryRateLimit(key, limit, windowSeconds);
    }

    if (count === 1) {
      await redis.expire(redisKey, windowSeconds).catch(() => {});
      return { success: true, limit, remaining: Math.max(0, limit - 1), reset };
    }

    const remaining = Math.max(0, limit - count);
    const actualReset = current + (typeof ttl === 'number' && ttl > 0 ? ttl : windowSeconds);

    return {
      success: count <= limit,
      limit,
      remaining,
      reset: actualReset,
    };
  } catch (error) {
    console.warn('Redis rate limit error, falling back to memory:', error);
    return memoryRateLimit(key, limit, windowSeconds);
  }
}
