package ru.limyworld.townhelper;

import org.bukkit.Bukkit;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.Listener;
import org.bukkit.event.entity.PlayerDeathEvent;
import org.bukkit.event.inventory.InventoryOpenEvent;
import org.bukkit.event.player.*;
import net.luckperms.api.model.user.User;

import java.util.UUID;

public class PlayerListener implements Listener {
    private final LimyTownHelper plugin;

    public PlayerListener(LimyTownHelper plugin) {
        this.plugin = plugin;
    }

    @EventHandler(priority = EventPriority.LOWEST)
    public void onPlayerJoin(PlayerJoinEvent event) {
        event.setJoinMessage(null);
        Player player = event.getPlayer();
        UUID uuid = player.getUniqueId();

        try {
            player.getWorld().setGameRule(org.bukkit.GameRule.ANNOUNCE_ADVANCEMENTS, false);
            player.getWorld().setGameRule(org.bukkit.GameRule.LOG_ADMIN_COMMANDS, false);
        } catch (Exception ignored) {}

        if (plugin.getDbManager().isPlayerBanned(uuid)) {
            player.kickPlayer("§cВаш аккаунт заблокирован на этом сервере!");
            event.setJoinMessage(null);
            return;
        }

        plugin.joinTimes.put(uuid, System.currentTimeMillis());
        plugin.playerKills.put(uuid, 0);
        plugin.playerDeaths.put(uuid, 0);

        DatabaseManager.PlayerStats stats = plugin.getDbManager().loadPlayerData(player);
        if (stats == null) {
            plugin.getDbManager().insertPlayerIfAbsent(player);
            stats = plugin.getDbManager().loadPlayerData(player);
        }

        boolean isStaff = false;
        if (player.hasPermission("limyworld.staff") || player.isOp()) {
            isStaff = true;
        } else if (plugin.getLuckPerms() != null) {
            User user = plugin.getLuckPerms().getUserManager().getUser(uuid);
            if (user != null) {
                String grp = user.getPrimaryGroup().toLowerCase();
                if (grp.equals("helper") || grp.equals("moder") || grp.equals("gladmin") || grp.equals("owner")) {
                    isStaff = true;
                }
            }
        }

        boolean force2fa = false;
        if (isStaff && stats != null && stats.telegramId != null) {
            String playerIp = player.getAddress() != null ? player.getAddress().getAddress().getHostAddress() : "0.0.0.0";
            String lastIp = stats.loginIp;
            if (lastIp != null && !playerIp.equals(lastIp)) {
                force2fa = true;
                plugin.getLogger().warning("Strict 2FA enforced for staff member " + player.getName() + " due to IP change (Current: " + playerIp + ", Last: " + lastIp + ")");
            }
        }

        if (stats != null && (stats.twoFactorEnabled || force2fa) && stats.telegramId != null) {
            plugin.unauthenticated.add(uuid);
            plugin.pendingTwoFactor.add(uuid);
            
            String code = plugin.getDbManager().createOtp(player.getName(), "login");
            if (code != null) {
                String playerIp = player.getAddress() != null ? player.getAddress().getAddress().getHostAddress() : "0.0.0.0";
                com.google.gson.JsonObject json = new com.google.gson.JsonObject();
                json.addProperty("type", "2fa_request");
                json.addProperty("player", player.getName());
                json.addProperty("telegram_id", stats.telegramId);
                json.addProperty("ip", playerIp);
                json.addProperty("code", code);
                json.addProperty("last_ip", stats.loginIp != null ? stats.loginIp : "");
                plugin.getRedisPublisher().publishMessage("limyworld:bot_messages", json.toString());
            }
            
            player.sendMessage("§e[Безопасность] §fВам отправлен запрос подтверждения в Telegram. Подтвердите его в боте или введите: §a/2fa <код>");
            return;
        }

        if (stats != null) {
            plugin.applyLoadedStats(player, stats);
        }
    }

    @EventHandler
    public void onPlayerQuit(PlayerQuitEvent event) {
        event.setQuitMessage(null);
        Player player = event.getPlayer();
        UUID uuid = player.getUniqueId();
        if (!plugin.unauthenticated.contains(uuid)) {
            plugin.syncPlayerDataToDb(player);
        }
        plugin.unauthenticated.remove(uuid);
        plugin.joinTimes.remove(uuid);
        plugin.playerKills.remove(uuid);
        plugin.playerDeaths.remove(uuid);
    }

    @EventHandler
    public void onPlayerMove(PlayerMoveEvent event) {
        if (plugin.unauthenticated.contains(event.getPlayer().getUniqueId())) {
            if (event.getFrom().getX() != event.getTo().getX()
                    || event.getFrom().getY() != event.getTo().getY()
                    || event.getFrom().getZ() != event.getTo().getZ()
                    || event.getFrom().getYaw() != event.getTo().getYaw()
                    || event.getFrom().getPitch() != event.getTo().getPitch()) {
                event.setTo(event.getFrom());
            }
        }
    }

    @EventHandler
    public void onPlayerChat(AsyncPlayerChatEvent event) {
        if (plugin.unauthenticated.contains(event.getPlayer().getUniqueId())) {
            event.setCancelled(true);
            event.getPlayer().sendMessage("§cВы должны авторизоваться, чтобы писать в чат!");
        }
    }

    @EventHandler
    public void onPlayerCommand(PlayerCommandPreprocessEvent event) {
        if (plugin.unauthenticated.contains(event.getPlayer().getUniqueId())) {
            String message = event.getMessage().toLowerCase();
            if (!message.startsWith("/login") && !message.startsWith("/register")
                    && !message.startsWith("/l ") && !message.equals("/l")
                    && !message.startsWith("/reg") && !message.startsWith("/2fa")) {
                event.setCancelled(true);
                event.getPlayer().sendMessage("§cВы должны авторизоваться, чтобы использовать команды!");
            }
        }
    }

    @EventHandler
    public void onInventoryOpen(InventoryOpenEvent event) {
        if (plugin.unauthenticated.contains(event.getPlayer().getUniqueId())) {
            event.setCancelled(true);
        }
    }

    @EventHandler
    public void onPlayerDropItem(PlayerDropItemEvent event) {
        if (plugin.unauthenticated.contains(event.getPlayer().getUniqueId())) {
            event.setCancelled(true);
        }
    }

    @EventHandler
    public void onPlayerInteract(PlayerInteractEvent event) {
        if (plugin.unauthenticated.contains(event.getPlayer().getUniqueId())) {
            event.setCancelled(true);
        }
    }

    @EventHandler
    public void onPlayerDeath(PlayerDeathEvent event) {
        event.setDeathMessage(null);
        Player victim = event.getEntity();
        UUID victimUuid = victim.getUniqueId();

        plugin.playerDeaths.merge(victimUuid, 1, Integer::sum);

        Player killer = victim.getKiller();
        if (killer != null) {
            plugin.playerKills.merge(killer.getUniqueId(), 1, Integer::sum);
        }
    }
}
