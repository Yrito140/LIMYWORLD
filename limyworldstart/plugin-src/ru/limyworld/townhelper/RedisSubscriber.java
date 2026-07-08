package ru.limyworld.townhelper;

import com.google.gson.Gson;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import org.bukkit.Bukkit;
import org.bukkit.entity.Player;
import org.bukkit.plugin.java.JavaPlugin;
import redis.clients.jedis.Jedis;
import redis.clients.jedis.JedisPubSub;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.logging.Level;

/**
 * Subscribes to a Redis channel for product deliveries from the website.
 */
public class RedisSubscriber {

    private final JavaPlugin plugin;
    private final RedisPublisher.Config config;
    private Thread subscriberThread;
    private JedisPubSub pubSub;

    private static final Gson GSON = new Gson();

    // FIX: whitelist of command verbs allowed to be dispatched via Redis deliveries.
    // This prevents RCE where an attacker who can publish to the channel could run
    // arbitrary console commands (op, stop, deop, etc.). Only delivery-related
    // verbs are permitted.
    private static final Set<String> ALLOWED_COMMANDS = new HashSet<>(Arrays.asList(
            "give", "minecraft:give", "lp", "luckperms:", "broadcast", "essential:broadcast", "essentials:broadcast"
    ));

    public RedisSubscriber(JavaPlugin plugin, RedisPublisher.Config config) {
        this.plugin = plugin;
        this.config = config;
    }

    public void start() {
        subscriberThread = new Thread(() -> {
            while (!Thread.currentThread().isInterrupted()) {
                try (Jedis jedis = new Jedis(config.host, config.port, config.timeoutMs, config.ssl)) {
                    if (config.password != null && !config.password.isEmpty()) {
                        jedis.auth(config.password);
                    }

                    pubSub = new JedisPubSub() {
                        @Override
                        public void onMessage(String channel, String message) {
                            if ("limyworld:auth_confirmations".equals(channel)) {
                                handleAuthConfirmation(message);
                            } else {
                                handleMessage(message);
                            }
                        }
                    };

                    plugin.getLogger().info("Subscribed to Redis channels: limyworld:deliveries, limyworld:auth_confirmations");
                    jedis.subscribe(pubSub, "limyworld:deliveries", "limyworld:auth_confirmations");

                } catch (Exception e) {
                    if (!Thread.currentThread().isInterrupted()) {
                        plugin.getLogger().log(Level.WARNING, "Redis Subscriber disconnected. Reconnecting in 5s...", e);
                        try {
                            Thread.sleep(5000);
                        } catch (InterruptedException ie) {
                            Thread.currentThread().interrupt();
                        }
                    }
                }
            }
        }, "LimyTownHelper-RedisSubscriber");
        subscriberThread.start();
    }

    public void close() {
        try {
            if (pubSub != null && pubSub.isSubscribed()) {
                pubSub.unsubscribe();
            }
        } catch (Exception ignored) {
            // unsubscribe can throw if the underlying connection is already closed
        }
        if (subscriberThread != null) {
            subscriberThread.interrupt();
            try {
                subscriberThread.join(2000);
            } catch (InterruptedException ignored) {
                Thread.currentThread().interrupt();
            }
        }
    }

    private void handleMessage(String message) {
        try {
            JsonObject json = GSON.fromJson(message, JsonObject.class);
            if (json.has("commands") && json.get("commands").isJsonArray()) {
                JsonArray commands = json.getAsJsonArray("commands");

                for (JsonElement cmdElement : commands) {
                    String command = cmdElement.getAsString();
                    // FIX: enforce a whitelist so only delivery-related commands can be dispatched.
                    if (!isAllowed(command)) {
                        plugin.getLogger().warning("Blocked disallowed delivery command: " + command);
                        continue;
                    }
                    // Dispatch commands synchronously on the main thread
                    Bukkit.getScheduler().runTask(plugin, () -> {
                        try {
                            Bukkit.dispatchCommand(Bukkit.getConsoleSender(), command);
                            // plugin.getLogger().info("Executed delivery command: " + command);
                        } catch (Exception e) {
                            plugin.getLogger().log(Level.WARNING, "Failed to execute delivery command: " + command, e);
                        }
                    });
                }
            }
        } catch (Exception e) {
            plugin.getLogger().log(Level.SEVERE, "Failed to parse delivery message: " + message, e);
        }
    }

    private void handleAuthConfirmation(String message) {
        try {
            JsonObject json = GSON.fromJson(message, JsonObject.class);
            if (json.has("player") && json.has("status")) {
                String player = json.get("player").getAsString();
                String status = json.get("status").getAsString();
                
                Bukkit.getScheduler().runTask(plugin, () -> {
                    Player p = Bukkit.getPlayerExact(player);
                    if (p != null) {
                        LimyTownHelper limyPlugin = (LimyTownHelper) plugin;
                        if ("approved".equals(status)) {
                            limyPlugin.getAuthExecutor().confirm2FAExternally(p);
                        } else if ("denied".equals(status)) {
                            p.kickPlayer("§cВход отклонен через Telegram.");
                        }
                    }
                });
            }
        } catch (Exception e) {
            plugin.getLogger().log(Level.SEVERE, "Failed to parse auth confirmation: " + message, e);
        }
    }

    /**
     * Returns true if the command's verb is on the delivery whitelist.
     * Compares only the leading command label (before the first space).
     */
    private static boolean isAllowed(String command) {
        if (command == null || command.isEmpty()) return false;
        String trimmed = command.trim();
        String label = trimmed.contains(" ") ? trimmed.substring(0, trimmed.indexOf(' ')) : trimmed;
        String lower = label.toLowerCase(Locale.ROOT);
        // exact match OR the command is a namespaced variant of an allowed verb
        for (String allowed : ALLOWED_COMMANDS) {
            if (allowed.endsWith(":")) {
                if (lower.startsWith(allowed)) return true;
            } else {
                if (lower.equals(allowed)) return true;
            }
        }
        return false;
    }
}
