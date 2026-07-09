package ru.limyworld.townhelper;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import org.bukkit.Bukkit;
import org.bukkit.entity.Player;
import org.bukkit.plugin.java.JavaPlugin;

/**
 * Periodically snapshots online players and pushes JSON to Redis.
 * Snapshot is taken on the main thread (Bukkit API is not thread-safe);
 * Redis publish runs async.
 */
public class StatsPublisher implements Runnable {

    private final JavaPlugin plugin;
    private final RedisPublisher redisPublisher;

    public StatsPublisher(JavaPlugin plugin, RedisPublisher redisPublisher) {
        this.plugin = plugin;
        this.redisPublisher = redisPublisher;
    }

    /**
     * @param intervalTicks delay and period in Bukkit ticks (20 ticks = 1 second)
     */
    public void schedule(long intervalTicks) {
        Bukkit.getScheduler().runTaskTimer(plugin, this, intervalTicks, intervalTicks);
    }

    @Override
    public void run() {
        try {
            final String json = buildOnlineStatsJson();
            Bukkit.getScheduler().runTaskAsynchronously(plugin, () -> {
                try {
                    redisPublisher.publishStats(json);
                } catch (Exception e) {
                    plugin.getLogger().log(java.util.logging.Level.WARNING,
                            "Failed to publish online stats: " + e.getMessage(), e);
                }
            });
        } catch (Exception e) {
            plugin.getLogger().log(java.util.logging.Level.WARNING,
                    "Failed to build online stats: " + e.getMessage(), e);
        }
    }

    private String buildOnlineStatsJson() {
        JsonObject obj = new JsonObject();
        obj.addProperty("online", Bukkit.getOnlinePlayers().size());
        JsonArray array = new JsonArray();
        for (Player p : Bukkit.getOnlinePlayers()) {
            array.add(p.getName());
        }
        obj.add("players", array);
        return obj.toString();
    }
}
