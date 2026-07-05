package ru.limyworld.townhelper;

import org.bukkit.Bukkit;
import org.bukkit.entity.Player;
import org.bukkit.plugin.java.JavaPlugin;

/**
 * Periodically snapshots the set of currently online players and pushes the
 * JSON representation to Redis. Runs on the Bukkit async scheduler.
 */
public class StatsPublisher implements Runnable {

    private final JavaPlugin plugin;
    private final RedisPublisher redisPublisher;

    public StatsPublisher(JavaPlugin plugin, RedisPublisher redisPublisher) {
        this.plugin = plugin;
        this.redisPublisher = redisPublisher;
    }

    /**
     * Schedules this publisher on the async task timer.
     *
     * @param intervalTicks delay and period in Bukkit ticks (20 ticks = 1 second)
     */
    public void schedule(long intervalTicks) {
        Bukkit.getScheduler().runTaskTimerAsynchronously(plugin, this, intervalTicks, intervalTicks);
    }

    @Override
    public void run() {
        try {
            String json = buildOnlineStatsJson();
            redisPublisher.publishStats(json);
        } catch (Exception e) {
            plugin.getLogger().log(java.util.logging.Level.WARNING, "Failed to publish online stats: " + e.getMessage(), e);
        }
    }

    private String buildOnlineStatsJson() {
        com.google.gson.JsonObject obj = new com.google.gson.JsonObject();
        obj.addProperty("online", Bukkit.getOnlinePlayers().size());
        com.google.gson.JsonArray array = new com.google.gson.JsonArray();
        for (Player p : Bukkit.getOnlinePlayers()) {
            array.add(p.getName());
        }
        obj.add("players", array);
        return obj.toString();
    }
}
