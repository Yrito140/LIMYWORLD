package ru.limyworld.townhelper;

import org.bukkit.Bukkit;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.Listener;
import org.bukkit.event.block.BlockBreakEvent;
import org.bukkit.event.block.BlockPlaceEvent;
import org.bukkit.event.entity.EntityDamageByEntityEvent;
import org.bukkit.event.entity.EntityDamageEvent;
import org.bukkit.event.entity.EntityPickupItemEvent;
import org.bukkit.event.entity.FoodLevelChangeEvent;
import org.bukkit.event.entity.PlayerDeathEvent;
import org.bukkit.event.inventory.InventoryClickEvent;
import org.bukkit.event.inventory.InventoryDragEvent;
import org.bukkit.event.inventory.InventoryOpenEvent;
import org.bukkit.event.player.*;

import java.util.UUID;

public class PlayerListener implements Listener {
    private final LimyTownHelper plugin;

    public PlayerListener(LimyTownHelper plugin) {
        this.plugin = plugin;
    }

    private boolean locked(Player player) {
        return plugin.isBackendLoginRequired() && plugin.unauthenticated.contains(player.getUniqueId());
    }

    @EventHandler(priority = EventPriority.LOWEST)
    public void onPlayerJoin(PlayerJoinEvent event) {
        event.setJoinMessage(null);
        Player player = event.getPlayer();
        UUID uuid = player.getUniqueId();

        plugin.joinTimes.put(uuid, System.currentTimeMillis());
        plugin.playerKills.put(uuid, 0);
        plugin.playerDeaths.put(uuid, 0);

        Bukkit.getScheduler().runTaskAsynchronously(plugin, () -> {
            boolean banned = plugin.getDbManager().isPlayerBanned(uuid);
            if (banned) {
                Bukkit.getScheduler().runTask(plugin, () ->
                    player.kickPlayer("§cВаш аккаунт заблокирован на этом сервере!")
                );
                return;
            }

            DatabaseManager.PlayerStats stats = plugin.getDbManager().loadPlayerData(player);
            if (stats == null) {
                plugin.getDbManager().insertPlayerIfAbsent(player);
            }

            boolean backendLogin = plugin.isBackendLoginRequired();
            String dbHash = backendLogin ? plugin.getDbManager().loadPasswordHash(player.getName()) : null;

            Bukkit.getScheduler().runTask(plugin, () -> {
                if (!backendLogin) {
                    // LimboAuth on Velocity already authenticated the player.
                    plugin.unauthenticated.remove(uuid);
                    plugin.pendingTwoFactor.remove(uuid);
                } else {
                    plugin.unauthenticated.add(uuid);
                    if (dbHash != null && !dbHash.isEmpty()) {
                        player.sendMessage("§cПожалуйста, авторизуйтесь с помощью: §a/login <пароль>");
                    } else {
                        player.sendMessage("§cПожалуйста, зарегистрируйтесь с помощью: §a/register <пароль> <повтор>");
                    }
                }
            });
        });
    }

    @EventHandler
    public void onPlayerQuit(PlayerQuitEvent event) {
        event.setQuitMessage(null);
        Player player = event.getPlayer();
        UUID uuid = player.getUniqueId();
        if (!plugin.unauthenticated.contains(uuid)) {
            Bukkit.getScheduler().runTaskAsynchronously(plugin, () -> {
                try {
                    plugin.syncPlayerDataToDb(player);
                } catch (Exception e) {
                    plugin.getLogger().severe("Failed to sync quit data for " + player.getName() + ": " + e.getMessage());
                } finally {
                    Bukkit.getScheduler().runTask(plugin, () -> cleanupSession(uuid));
                }
            });
        } else {
            cleanupSession(uuid);
        }
    }

    private void cleanupSession(UUID uuid) {
        plugin.unauthenticated.remove(uuid);
        plugin.pendingTwoFactor.remove(uuid);
        plugin.joinTimes.remove(uuid);
        plugin.playerKills.remove(uuid);
        plugin.playerDeaths.remove(uuid);
        plugin.clearLoginAttempts(uuid);
    }

    @EventHandler(priority = EventPriority.LOWEST, ignoreCancelled = true)
    public void onPlayerMove(PlayerMoveEvent event) {
        if (!locked(event.getPlayer())) return;
        if (event.getFrom().getX() != event.getTo().getX()
                || event.getFrom().getY() != event.getTo().getY()
                || event.getFrom().getZ() != event.getTo().getZ()
                || event.getFrom().getYaw() != event.getTo().getYaw()
                || event.getFrom().getPitch() != event.getTo().getPitch()) {
            event.setTo(event.getFrom());
        }
    }

    @EventHandler(priority = EventPriority.LOWEST, ignoreCancelled = true)
    public void onPlayerChat(AsyncPlayerChatEvent event) {
        if (locked(event.getPlayer())) {
            event.setCancelled(true);
            event.getPlayer().sendMessage("§cВы должны авторизоваться, чтобы писать в чат!");
        }
    }

    @EventHandler(priority = EventPriority.LOWEST, ignoreCancelled = true)
    public void onPlayerCommand(PlayerCommandPreprocessEvent event) {
        if (!locked(event.getPlayer())) return;
        String message = event.getMessage().toLowerCase();
        String[] parts = message.split("\\s+", 2);
        String cmd = parts[0];
        if (!cmd.equals("/login") && !cmd.equals("/register")
                && !cmd.equals("/l") && !cmd.equals("/reg") && !cmd.equals("/2fa")) {
            event.setCancelled(true);
            event.getPlayer().sendMessage("§cВы должны авторизоваться, чтобы использовать команды!");
        }
    }

    @EventHandler(priority = EventPriority.LOWEST, ignoreCancelled = true)
    public void onInventoryOpen(InventoryOpenEvent event) {
        if (event.getPlayer() instanceof Player && locked((Player) event.getPlayer())) {
            event.setCancelled(true);
        }
    }

    @EventHandler(priority = EventPriority.LOWEST, ignoreCancelled = true)
    public void onInventoryClick(InventoryClickEvent event) {
        if (event.getWhoClicked() instanceof Player && locked((Player) event.getWhoClicked())) {
            event.setCancelled(true);
        }
    }

    @EventHandler(priority = EventPriority.LOWEST, ignoreCancelled = true)
    public void onInventoryDrag(InventoryDragEvent event) {
        if (event.getWhoClicked() instanceof Player && locked((Player) event.getWhoClicked())) {
            event.setCancelled(true);
        }
    }

    @EventHandler(priority = EventPriority.LOWEST, ignoreCancelled = true)
    public void onPlayerDropItem(PlayerDropItemEvent event) {
        if (locked(event.getPlayer())) {
            event.setCancelled(true);
        }
    }

    @EventHandler(priority = EventPriority.LOWEST, ignoreCancelled = true)
    public void onPlayerInteract(PlayerInteractEvent event) {
        if (locked(event.getPlayer())) {
            event.setCancelled(true);
        }
    }

    @EventHandler(priority = EventPriority.LOWEST, ignoreCancelled = true)
    public void onPlayerInteractEntity(PlayerInteractEntityEvent event) {
        if (locked(event.getPlayer())) {
            event.setCancelled(true);
        }
    }

    @EventHandler(priority = EventPriority.LOWEST, ignoreCancelled = true)
    public void onBlockBreak(BlockBreakEvent event) {
        if (locked(event.getPlayer())) {
            event.setCancelled(true);
        }
    }

    @EventHandler(priority = EventPriority.LOWEST, ignoreCancelled = true)
    public void onBlockPlace(BlockPlaceEvent event) {
        if (locked(event.getPlayer())) {
            event.setCancelled(true);
        }
    }

    @EventHandler(priority = EventPriority.LOWEST, ignoreCancelled = true)
    public void onEntityDamage(EntityDamageEvent event) {
        if (event.getEntity() instanceof Player && locked((Player) event.getEntity())) {
            event.setCancelled(true);
        }
    }

    @EventHandler(priority = EventPriority.LOWEST, ignoreCancelled = true)
    public void onEntityDamageByEntity(EntityDamageByEntityEvent event) {
        if (event.getDamager() instanceof Player && locked((Player) event.getDamager())) {
            event.setCancelled(true);
        }
        if (event.getEntity() instanceof Player && locked((Player) event.getEntity())) {
            event.setCancelled(true);
        }
    }

    @EventHandler(priority = EventPriority.LOWEST, ignoreCancelled = true)
    public void onPickup(EntityPickupItemEvent event) {
        if (event.getEntity() instanceof Player && locked((Player) event.getEntity())) {
            event.setCancelled(true);
        }
    }

    @EventHandler(priority = EventPriority.LOWEST, ignoreCancelled = true)
    public void onFoodChange(FoodLevelChangeEvent event) {
        if (event.getEntity() instanceof Player && locked((Player) event.getEntity())) {
            event.setCancelled(true);
        }
    }

    @EventHandler(priority = EventPriority.LOWEST, ignoreCancelled = true)
    public void onBucketEmpty(PlayerBucketEmptyEvent event) {
        if (locked(event.getPlayer())) {
            event.setCancelled(true);
        }
    }

    @EventHandler(priority = EventPriority.LOWEST, ignoreCancelled = true)
    public void onBucketFill(PlayerBucketFillEvent event) {
        if (locked(event.getPlayer())) {
            event.setCancelled(true);
        }
    }

    @EventHandler(priority = EventPriority.LOWEST, ignoreCancelled = true)
    public void onSwapHand(PlayerSwapHandItemsEvent event) {
        if (locked(event.getPlayer())) {
            event.setCancelled(true);
        }
    }

    @EventHandler(priority = EventPriority.LOWEST, ignoreCancelled = true)
    public void onItemConsume(PlayerItemConsumeEvent event) {
        if (locked(event.getPlayer())) {
            event.setCancelled(true);
        }
    }

    @EventHandler(priority = EventPriority.LOWEST, ignoreCancelled = true)
    public void onPortal(PlayerPortalEvent event) {
        if (locked(event.getPlayer())) {
            event.setCancelled(true);
        }
    }

    @EventHandler(priority = EventPriority.LOWEST, ignoreCancelled = true)
    public void onTeleport(PlayerTeleportEvent event) {
        if (locked(event.getPlayer()) && event.getCause() != PlayerTeleportEvent.TeleportCause.PLUGIN
                && event.getCause() != PlayerTeleportEvent.TeleportCause.UNKNOWN) {
            // Allow plugin teleports (spawn freeze), block player-driven portals etc.
            if (event.getCause() == PlayerTeleportEvent.TeleportCause.ENDER_PEARL
                    || event.getCause() == PlayerTeleportEvent.TeleportCause.NETHER_PORTAL
                    || event.getCause() == PlayerTeleportEvent.TeleportCause.END_PORTAL
                    || event.getCause() == PlayerTeleportEvent.TeleportCause.COMMAND) {
                event.setCancelled(true);
            }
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
