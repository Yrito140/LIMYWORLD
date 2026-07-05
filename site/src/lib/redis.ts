import Redis from 'ioredis';

const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';

// Main Redis client
export const redis = new Redis(redisUrl, {
  maxRetriesPerRequest: 1,
  connectTimeout: 2000,
  enableReadyCheck: true,
  lazyConnect: true,
});

redis.on('connect', () => {
  console.log('Connected to Redis server.');
});

let lastRedisError = 0;
redis.on('error', (err) => {
  const now = Date.now();
  if (now - lastRedisError > 60000) {
    lastRedisError = now;
    console.error('Redis Error:', err.message || err);
  }
});

// Helper for pub/sub (which needs a dedicated client connection)
export function createRedisClient() {
  return new Redis(redisUrl, {
    maxRetriesPerRequest: null,
  });
}
