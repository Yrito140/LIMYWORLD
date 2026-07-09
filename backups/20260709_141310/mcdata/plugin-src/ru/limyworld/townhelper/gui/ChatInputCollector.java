package ru.limyworld.townhelper.gui;

import org.bukkit.Bukkit;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.HandlerList;
import org.bukkit.event.Listener;
import org.bukkit.event.player.AsyncPlayerChatEvent;
import org.bukkit.event.player.PlayerQuitEvent;
import org.bukkit.plugin.java.JavaPlugin;

import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Consumer;

/**
 * Collects a single chat message from a player and passes it to a callback.
 * The chat event is cancelled so other plugins/players don't see the input.
 * Automatically times out after 30 seconds.
 */
public class ChatInputCollector implements Listener {

    private final JavaPlugin plugin;
    private final Map<UUID, PendingInput> pending = new ConcurrentHashMap<>();

    public ChatInputCollector(JavaPlugin plugin) {
        this.plugin = plugin;
    }

    /**
     * Prompt the player and wait for their next chat message.
     *
     * @param player   the player to collect input from
     * @param prompt   message shown to the player
     * @param callback receives the player's message on the main thread
     */
    public void awaitInput(Player player, String prompt, Consumer<String> callback) {
        UUID uuid = player.getUniqueId();
        // Cancel any existing pending input
        PendingInput old = pending.remove(uuid);
        if (old != null && old.timeoutTask != -1) {
            Bukkit.getScheduler().cancelTask(old.timeoutTask);
        }

        player.closeInventory();
        player.sendMessage(prompt);
        player.sendMessage("§7(Напишите в чат или §cотмена§7 для отмены)");

        int timeoutTask = Bukkit.getScheduler().runTaskLater(plugin, () -> {
            PendingInput removed = pending.remove(uuid);
            if (removed != null) {
                Player p = Bukkit.getPlayer(uuid);
                if (p != null) {
                    p.sendMessage("§cВремя ожидания ввода истекло.");
                }
            }
        }, 30 * 20L).getTaskId(); // 30 seconds

        pending.put(uuid, new PendingInput(callback, timeoutTask));
    }

    @EventHandler(priority = EventPriority.LOWEST)
    public void onChat(AsyncPlayerChatEvent event) {
        UUID uuid = event.getPlayer().getUniqueId();
        PendingInput input = pending.remove(uuid);
        if (input == null) return;

        event.setCancelled(true);
        if (input.timeoutTask != -1) {
            Bukkit.getScheduler().cancelTask(input.timeoutTask);
        }

        String message = event.getMessage().trim();
        if (message.equalsIgnoreCase("отмена") || message.equalsIgnoreCase("cancel")) {
            event.getPlayer().sendMessage("§eДействие отменено.");
            return;
        }

        // Run callback on main thread
        Bukkit.getScheduler().runTask(plugin, () -> {
            try {
                input.callback.accept(message);
            } catch (Exception e) {
                plugin.getLogger().log(java.util.logging.Level.SEVERE, "Error executing chat input callback", e);
            }
        });
    }

    @EventHandler
    public void onQuit(PlayerQuitEvent event) {
        PendingInput removed = pending.remove(event.getPlayer().getUniqueId());
        if (removed != null && removed.timeoutTask != -1) {
            Bukkit.getScheduler().cancelTask(removed.timeoutTask);
        }
    }

    public boolean hasPending(UUID uuid) {
        return pending.containsKey(uuid);
    }

    private static class PendingInput {
        final Consumer<String> callback;
        final int timeoutTask;

        PendingInput(Consumer<String> callback, int timeoutTask) {
            this.callback = callback;
            this.timeoutTask = timeoutTask;
        }
    }
}
