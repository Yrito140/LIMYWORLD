import { redis } from './redis';

interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  reset: number;
}

const memoryLimiter = new Map<string, { count: number; expiresAt: number }>();

// Constants for memory management
const MAX_MEMORY_ENTRIES = 10000;
const CLEANUP_INTERVAL_MS = 60000; // 1 minute

// Periodic cleanup to prevent memory leak even without requests
let cleanupInterval: ReturnType<typeof setInterval> | null = null;

function startPeriodicCleanup() {
  if (cleanupInterval) return;
  
  cleanupInterval = setInterval(() => {
    const now = Math.floor(Date.now() / 1000);
    let cleaned = 0;
    for (const [k, v] of memoryLimiter.entries()) {
      if (v.expiresAt <= now) {
        memoryLimiter.delete(k);
        cleaned++;
      }
    }
    // If we hit max entries, remove oldest 10% to prevent OOM
    if (memoryLimiter.size >= MAX_MEMORY_ENTRIES) {
      const entries = [...memoryLimiter.entries()]
        .sort((a, b) => a[1].expiresAt - b[1].expiresAt);
      const toRemove = Math.floor(entries.length * 0.1);
      for (let i = 0; i < toRemove; i++) {
        memoryLimiter.delete(entries[i][0]);
        cleaned++;
      }
    }
    if (cleaned > 0 && process.env.NODE_ENV !== 'production') {
      console.log(`[Rate Limiter] Cleaned ${cleaned} expired entries, current size: ${memoryLimiter.size}`);
    }
  }, CLEANUP_INTERVAL_MS);
  
  // Prevent the interval from keeping the process alive
  if (cleanupInterval.unref) {
    cleanupInterval.unref();
  }
}

// Start cleanup on module load
startPeriodicCleanup();

function memoryRateLimit(key: string, limit: number, windowSeconds: number): RateLimitResult {
  const now = Math.floor(Date.now() / 1000);
  
  // Quick cleanup of this key's expired record if exists
  const existing = memoryLimiter.get(key);
  if (existing && existing.expiresAt <= now) {
    memoryLimiter.delete(key);
  }

  const record = memoryLimiter.get(key);
  if (!record || record.expiresAt <= now) {
    const expiresAt = now + windowSeconds;
    // LRU eviction: if capacity is exceeded, evict the oldest inserted key
    if (memoryLimiter.size >= MAX_MEMORY_ENTRIES) {
      const oldestKey = memoryLimiter.keys().next().value;
      if (oldestKey !== undefined) {
        memoryLimiter.delete(oldestKey);
      }
    }
    memoryLimiter.set(key, { count: 1, expiresAt });
    return { success: true, limit, remaining: limit - 1, reset: expiresAt };
  }
  record.count += 1;
  // Move to the end of Map to update LRU insertion order
  memoryLimiter.delete(key);
  memoryLimiter.set(key, record);
  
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
    const script = `
      local current = redis.call('incr', KEYS[1])
      if current == 1 then
        redis.call('expire', KEYS[1], ARGV[1])
      end
      return {current, redis.call('ttl', KEYS[1])}
    `;

    const results = await redis.eval(script, 1, redisKey, windowSeconds) as [number, number] | null;

    if (!results || !Array.isArray(results)) {
      console.warn('Redis rate limit script returned no results, falling back to memory.');
      return memoryRateLimit(key, limit, windowSeconds);
    }

    const count = results[0];
    const ttl = results[1];

    if (typeof count !== 'number') {
      console.warn('Redis rate limit counter missing from response, falling back to memory.');
      return memoryRateLimit(key, limit, windowSeconds);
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
