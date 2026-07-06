package ru.limyworld.townhelper;

import redis.clients.jedis.Jedis;
import redis.clients.jedis.JedisPool;
import redis.clients.jedis.JedisPoolConfig;

/**
 * Publishes real-time stats to a Redis Pub/Sub channel.
 * All connection settings are injected via {@link Config} (built from config.yml).
 */
public class RedisPublisher {

    /**
     * Immutable configuration bag.
     */
    public static final class Config {
        public final String host;
        public final int port;
        public final String password;
        public final int timeoutMs;
        public final boolean ssl;
        public final int maxTotal;
        public final int maxIdle;
        public final String channel;

        public Config(String host, int port, String password, int timeoutMs, boolean ssl,
                      int maxTotal, int maxIdle, String channel) {
            this.host = host;
            this.port = port;
            this.password = password;
            this.timeoutMs = timeoutMs;
            this.ssl = ssl;
            this.maxTotal = maxTotal;
            this.maxIdle = maxIdle;
            this.channel = channel;
        }
    }

    private final Config config;
    private JedisPool pool;
    private boolean redisAvailable = true;

    public RedisPublisher(Config config) {
        this.config = config;
        try {
            JedisPoolConfig poolConfig = new JedisPoolConfig();
            poolConfig.setMaxTotal(config.maxTotal);
            poolConfig.setMaxIdle(config.maxIdle);

            // JedisPool signature: (poolConfig, host, port, timeout, password, ssl)
            this.pool = new JedisPool(
                    poolConfig,
                    config.host,
                    config.port,
                    config.timeoutMs,
                    config.password,
                    config.ssl
            );
            // Ping test to verify connection
            try (Jedis jedis = pool.getResource()) {
                jedis.ping();
            }
            System.out.println("[LimyTownHelper] Redis pool initialized and pinged successfully (ssl=" + config.ssl + ").");
        } catch (Exception e) {
            this.redisAvailable = false;
            System.err.println("[LimyTownHelper] Failed to initialize Redis Jedis pool: " + e.getMessage());
        }
    }

    public Jedis getResource() {
        if (pool == null || pool.isClosed()) return null;
        try {
            return pool.getResource();
        } catch (Exception e) {
            return null;
        }
    }

    public void close() {
        if (pool != null && !pool.isClosed()) {
            pool.close();
        }
    }

    /**
     * Publishes a message to the configured stats channel.
     */
    public void publishStats(String jsonStats) {
        publishMessage(config.channel, jsonStats);
    }

    /**
     * Publishes a message to an arbitrary channel.
     */
    public void publishMessage(String channel, String message) {
        if (pool == null) return;
        try (Jedis jedis = pool.getResource()) {
            jedis.publish(channel, message);
            if (!redisAvailable) {
                redisAvailable = true;
                System.out.println("[LimyTownHelper] Redis connection restored.");
            }
        } catch (Exception e) {
            if (redisAvailable) {
                redisAvailable = false;
                System.err.println("[LimyTownHelper] Redis publish error: " + e.getMessage() + " (Future log messages will be throttled until connection is restored)");
            }
        }
    }
}
