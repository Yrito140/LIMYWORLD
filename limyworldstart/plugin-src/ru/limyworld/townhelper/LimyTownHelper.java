package ru.limyworld.townhelper;

import com.palmergames.bukkit.towny.TownyAPI;
import com.palmergames.bukkit.towny.object.Resident;
import com.palmergames.bukkit.towny.object.Town;
import net.luckperms.api.LuckPerms;
import net.luckperms.api.model.user.User;
import net.milkbowl.vault.economy.Economy;
import org.bukkit.Bukkit;
import org.bukkit.command.Command;
import org.bukkit.command.CommandExecutor;
import org.bukkit.command.CommandSender;
import org.bukkit.configuration.file.FileConfiguration;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.Listener;
import org.bukkit.event.entity.PlayerDeathEvent;
import org.bukkit.event.inventory.InventoryOpenEvent;
import org.bukkit.event.player.AsyncPlayerChatEvent;
import org.bukkit.event.player.PlayerCommandPreprocessEvent;
import org.bukkit.event.player.PlayerDropItemEvent;
import org.bukkit.event.player.PlayerInteractEvent;
import org.bukkit.event.player.PlayerJoinEvent;
import org.bukkit.event.player.PlayerMoveEvent;
import org.bukkit.event.player.PlayerQuitEvent;
import org.bukkit.plugin.RegisteredServiceProvider;
import org.bukkit.plugin.java.JavaPlugin;
import ru.limyworld.townhelper.gui.*;


import net.luckperms.api.model.group.Group;
import net.luckperms.api.node.NodeType;
import net.luckperms.api.node.types.InheritanceNode;

import java.util.Collections;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Plugin entry point and orchestrator. Responsibilities are intentionally narrow:
 *  - load configuration from config.yml (no secrets in source);
 *  - construct and own DatabaseManager, RedisPublisher and the three feature classes
 *    (AuthCommandExecutor, TownyMenuManager, StatsPublisher);
 *  - maintain shared in-memory player session state (auth status, join times, kills/deaths).
 *
 * The previous god class has been decomposed: feature logic now lives in dedicated
 * classes; this class only wires things together.
 */
public class LimyTownHelper extends JavaPlugin implements Listener {

    private DatabaseManager dbManager;
    private RedisPublisher redisPublisher;
    private RedisSubscriber redisSubscriber;
    private Economy economy;
    private LuckPerms luckPerms;

    private AuthCommandExecutor authExecutor;
    private StatsPublisher statsPublisher;

    private GuiManager guiManager;
    private Messages messages;
    private MainMenu mainMenu;
    private ProfileMenu profileMenu;
    private ShopMenu shopMenu;
    private EconomyMenu economyMenu;
    private WarpsMenu warpsMenu;
    private AdminMenu adminMenu;
    private DailyRewardsMenu dailyRewardsMenu;
    private TownyMenu townyMenu;
    private PartiesMenu partiesMenu;
    private SkinsMenu skinsMenu;
    private GSitMenu gSitMenu;
    private RanksMenu ranksMenu;
    private PunishMenu punishMenu;
    private ConfirmationMenu confirmationMenu;

    // Auth state — concurrent because async chat events may touch it.
    private final Set<UUID> unauthenticated = Collections.newSetFromMap(new ConcurrentHashMap<>());
    private final Set<UUID> pendingTwoFactor = Collections.newSetFromMap(new ConcurrentHashMap<>());

    // Session tracking for playtime / kill / death counters.
    private final Map<UUID, Long> joinTimes = new ConcurrentHashMap<>();
    private final Map<UUID, Integer> playerKills = new ConcurrentHashMap<>();
    private final Map<UUID, Integer> playerDeaths = new ConcurrentHashMap<>();

    @Override
    public void onEnable() {
        // Persist default config.yml if absent, then load.
        saveDefaultConfig();
        FileConfiguration cfg = getConfig();

        DatabaseManager.Config dbCfg = new DatabaseManager.Config(
                cfg.getString("database.url", "jdbc:postgresql://127.0.0.1:5432/limyworld"),
                cfg.getString("database.username", "postgres"),
                cfg.getString("database.password", ""),
                cfg.getString("database.driver", "org.postgresql.Driver"),
                cfg.getInt("database.max-pool-size", 10),
                cfg.getLong("database.connection-timeout-ms", 3000),
                cfg.getLong("database.idle-timeout-ms", 600000),
                cfg.getLong("database.max-lifetime-ms", 1800000),
                cfg.getString("sqlite.fallback-path", "plugins/limboauth/limboauth.db"),
                cfg.getInt("sqlite.max-pool-size", 5),
                cfg.getLong("sqlite.connection-timeout-ms", 3000)
        );

        RedisPublisher.Config redisCfg = new RedisPublisher.Config(
                cfg.getString("redis.host", "127.0.0.1"),
                cfg.getInt("redis.port", 6379),
                cfg.getString("redis.password", ""),
                cfg.getInt("redis.timeout-ms", 2000),
                cfg.getBoolean("redis.ssl", false),
                cfg.getInt("redis.pool.max-total", 5),
                cfg.getInt("redis.pool.max-idle", 2),
                cfg.getString("redis.channel", "limyworld:stats")
        );

        this.redisPublisher = new RedisPublisher(redisCfg);
        this.dbManager = new DatabaseManager(dbCfg, redisPublisher);
        if (!dbManager.isAvailable()) {
            getLogger().severe("DatabaseManager initialization failed! Disabling plugin to prevent silent data loss.");
            getServer().getPluginManager().disablePlugin(this);
            return;
        }
        
        // Start Redis Subscriber for deliveries
        this.redisSubscriber = new RedisSubscriber(this, redisCfg);
        this.redisSubscriber.start();

        setupEconomy();
        setupLuckPerms();

        this.authExecutor = new AuthCommandExecutor(this, dbManager, redisPublisher, unauthenticated, pendingTwoFactor);
        this.statsPublisher = new StatsPublisher(this, redisPublisher);

        // GUI framework
        this.messages = new Messages(this);
        this.guiManager = new GuiManager();
        ChatInputCollector chatInput = new ChatInputCollector(this);
        this.mainMenu = new MainMenu(this, messages);

        this.profileMenu = new ProfileMenu(this, messages, chatInput, mainMenu);
        this.shopMenu = new ShopMenu(this, messages, mainMenu);
        this.economyMenu = new EconomyMenu(this, messages, chatInput, mainMenu);
        this.warpsMenu = new WarpsMenu(this, messages, mainMenu);
        this.adminMenu = new AdminMenu(this, messages, chatInput, mainMenu);
        this.dailyRewardsMenu = new DailyRewardsMenu(this, messages, mainMenu);
        this.townyMenu = new TownyMenu(this, messages, chatInput, mainMenu);
        this.partiesMenu = new PartiesMenu(this, messages, chatInput, mainMenu);
        this.skinsMenu = new SkinsMenu(this, messages, chatInput, mainMenu);
        this.gSitMenu = new GSitMenu(this, messages, mainMenu);
        this.ranksMenu = new RanksMenu(this, messages, mainMenu);
        this.punishMenu = new PunishMenu(this, messages, mainMenu, chatInput);
        this.confirmationMenu = new ConfirmationMenu();

        mainMenu.setSubMenus(profileMenu, shopMenu, economyMenu, warpsMenu, adminMenu, dailyRewardsMenu, townyMenu, partiesMenu, skinsMenu, gSitMenu, ranksMenu);

        guiManager.register(mainMenu);
        guiManager.register(profileMenu);
        guiManager.register(shopMenu);
        guiManager.register(economyMenu);
        guiManager.register(warpsMenu);
        guiManager.register(adminMenu);
        guiManager.register("§8Выбор цели (Игроки)", adminMenu);
        guiManager.register(dailyRewardsMenu);
        guiManager.register(townyMenu);
        guiManager.register(townyMenu.getSettingsTitle(), townyMenu);
        guiManager.register(partiesMenu);
        guiManager.register(skinsMenu);
        guiManager.register(gSitMenu);
        guiManager.register(ranksMenu);
        guiManager.register(punishMenu);
        guiManager.register(confirmationMenu);

        if (getCommand("tmenu") != null) {
            getCommand("tmenu").setExecutor((sender, cmd, label, args) -> {
                if (sender instanceof Player) townyMenu.open((Player) sender);
                return true;
            });
        }
        if (getCommand("login") != null) {
            getCommand("login").setExecutor(authExecutor);
        }
        if (getCommand("register") != null) {
            getCommand("register").setExecutor(authExecutor);
        }
        if (getCommand("menu") != null) {
            getCommand("menu").setExecutor((sender, cmd, label, args) -> {
                if (!(sender instanceof Player)) {
                    sender.sendMessage("§cЭту команду может выполнять только игрок!");
                    return true;
                }
                Player player = (Player) sender;
                if (args.length > 0) {
                    String sub = args[0].toLowerCase();
                    if (sub.equals("profile") || sub.equals("p")) {
                        profileMenu.open(player);
                    } else if (sub.equals("shop") || sub.equals("s")) {
                        shopMenu.open(player);
                    } else if (sub.equals("economy") || sub.equals("e")) {
                        economyMenu.open(player);
                    } else if (sub.equals("warps") || sub.equals("w")) {
                        warpsMenu.open(player);
                    } else if (sub.equals("towny") || sub.equals("t") || sub.equals("tmenu")) {
                        townyMenu.open(player);
                    } else if (sub.equals("party") || sub.equals("pmenu") || sub.equals("pgui")) {
                        partiesMenu.open(player);
                    } else if (sub.equals("skin") || sub.equals("skins") || sub.equals("skinmenu")) {
                        skinsMenu.open(player);
                    } else if (sub.equals("pose") || sub.equals("poses") || sub.equals("gsit")) {
                        gSitMenu.open(player);
                    } else if (sub.equals("ranks") || sub.equals("vip") || sub.equals("ranksmenu")) {
                        ranksMenu.open(player);
                    } else if (sub.equals("daily") || sub.equals("d") || sub.equals("reward")) {
                        dailyRewardsMenu.open(player);
                    } else if (sub.equals("admin") || sub.equals("a")) {
                        if (player.hasPermission("limyworld.admin")) {
                            adminMenu.open(player);
                        } else {
                            player.sendMessage("§c" + messages.get("messages.no-permission"));
                        }
                    } else {
                        mainMenu.open(player);
                    }
                } else {
                    mainMenu.open(player);
                }
                return true;
            });
        }
        if (getCommand("daily") != null) {
            getCommand("daily").setExecutor((sender, cmd, label, args) -> {
                if (sender instanceof Player) dailyRewardsMenu.open((Player) sender);
                return true;
            });
        }
        // FIX: Register /2fa command executor — was missing, causing 2FA to be completely non-functional
        if (getCommand("2fa") != null) {
            getCommand("2fa").setExecutor(authExecutor);
        }
        if (getCommand("shop") != null) {
            getCommand("shop").setExecutor((sender, cmd, label, args) -> {
                if (sender instanceof Player) shopMenu.open((Player) sender);
                return true;
            });
        }
        if (getCommand("economy") != null) {
            getCommand("economy").setExecutor((sender, cmd, label, args) -> {
                if (sender instanceof Player) economyMenu.open((Player) sender);
                return true;
            });
        }
        if (getCommand("warps") != null) {
            getCommand("warps").setExecutor((sender, cmd, label, args) -> {
                if (sender instanceof Player) warpsMenu.open((Player) sender);
                return true;
            });
        }
        if (getCommand("profile") != null) {
            getCommand("profile").setExecutor((sender, cmd, label, args) -> {
                if (sender instanceof Player) profileMenu.open((Player) sender);
                return true;
            });
        }
        if (getCommand("pgui") != null) {
            getCommand("pgui").setExecutor((sender, cmd, label, args) -> {
                if (sender instanceof Player) partiesMenu.open((Player) sender);
                return true;
            });
        }
        if (getCommand("skinmenu") != null) {
            getCommand("skinmenu").setExecutor((sender, cmd, label, args) -> {
                if (sender instanceof Player) skinsMenu.open((Player) sender);
                return true;
            });
        }
        if (getCommand("pose") != null) {
            getCommand("pose").setExecutor((sender, cmd, label, args) -> {
                if (sender instanceof Player) gSitMenu.open((Player) sender);
                return true;
            });
        }
        if (getCommand("ranks") != null) {
            getCommand("ranks").setExecutor((sender, cmd, label, args) -> {
                if (sender instanceof Player) ranksMenu.open((Player) sender);
                return true;
            });
        }
        if (getCommand("punish") != null) {
            getCommand("punish").setExecutor((sender, cmd, label, args) -> {
                if (!(sender instanceof Player)) {
                    sender.sendMessage("§cЭту команду может выполнять только игрок!");
                    return true;
                }
                Player player = (Player) sender;
                if (!player.hasPermission("limyworld.staff")) {
                    player.sendMessage("§c" + messages.get("messages.no-permission"));
                    return true;
                }
                if (args.length < 1) {
                    player.sendMessage("§cИспользование: /punish <игрок>");
                    return true;
                }
                punishMenu.open(player, args[0]);
                return true;
            });
        }

        if (getCommand("admin") != null) {
            getCommand("admin").setExecutor((sender, cmd, label, args) -> {
                if (!(sender instanceof Player)) {
                    sender.sendMessage("§cЭту команду может выполнять только игрок!");
                    return true;
                }
                Player player = (Player) sender;
                if (player.hasPermission("limyworld.admin")) {
                    adminMenu.open(player);
                } else {
                    player.sendMessage("§c" + messages.get("messages.no-permission"));
                }
                return true;
            });
        }
        if (getCommand("glow") != null) {
            getCommand("glow").setExecutor((sender, cmd, label, args) -> {
                if (!(sender instanceof Player)) {
                    sender.sendMessage("§cЭту команду может выполнять только игрок!");
                    return true;
                }
                Player player = (Player) sender;
                if (player.hasPermission("limyworld.glow")) {
                    boolean current = player.isGlowing();
                    player.setGlowing(!current);
                    player.sendMessage(current ? "§8[§bGlow§8] §fСвечение §cвыключено§f." : "§8[§bGlow§8] §fСвечение §aвключено§f.");
                } else {
                    player.sendMessage("§c" + messages.get("messages.no-permission"));
                }
                return true;
            });
        }

        Bukkit.getPluginManager().registerEvents(this, this);
        Bukkit.getPluginManager().registerEvents(guiManager, this);
        Bukkit.getPluginManager().registerEvents(chatInput, this);

        // Apply clean chat gamerules to all worlds
        for (org.bukkit.World world : Bukkit.getWorlds()) {
            try {
                world.setGameRule(org.bukkit.GameRule.ANNOUNCE_ADVANCEMENTS, false);
                world.setGameRule(org.bukkit.GameRule.LOG_ADMIN_COMMANDS, false);
            } catch (Exception ignored) {}
        }

        long intervalTicks = cfg.getLong("stats.publish-interval-ticks", 100L);
        statsPublisher.schedule(intervalTicks);

        getLogger().info("LimyTownHelper enabled.");
    }

    @Override
    public void onDisable() {
        // FIX: Use async tasks for DB sync during shutdown to avoid blocking main thread
        for (Player player : Bukkit.getOnlinePlayers()) {
            if (!unauthenticated.contains(player.getUniqueId())) {
                final Player p = player;
                Bukkit.getScheduler().runTaskAsynchronously(this, () -> syncPlayerDataToDb(p));
            }
        }
        // Brief wait for async tasks to complete
        try { Thread.sleep(500); } catch (InterruptedException ignored) {}
        if (dbManager != null) dbManager.close();
        if (redisPublisher != null) redisPublisher.close();
        if (redisSubscriber != null) redisSubscriber.close();
        getLogger().info("LimyTownHelper disabled.");
    }

    // --- Service hookups ---

    private void setupEconomy() {
        if (getServer().getPluginManager().getPlugin("Vault") == null) return;
        RegisteredServiceProvider<Economy> rsp = getServer().getServicesManager().getRegistration(Economy.class);
        if (rsp != null) {
            economy = rsp.getProvider();
        }
    }

    private void setupLuckPerms() {
        RegisteredServiceProvider<LuckPerms> provider = getServer().getServicesManager().getRegistration(LuckPerms.class);
        if (provider != null) {
            luckPerms = provider.getProvider();
        }
    }

    public Economy getEconomy() {
        return economy;
    }

    public LuckPerms getLuckPerms() {
        return luckPerms;
    }

    public DatabaseManager getDbManager() {
        return dbManager;
    }

    public RedisPublisher getRedisPublisher() {
        return redisPublisher;
    }

    // --- Player session helpers used by listeners and onDisable ---

    public boolean isAuthenticated(UUID uuid) {
        return !unauthenticated.contains(uuid);
    }

    public void markAuthenticated(UUID uuid) {
        unauthenticated.remove(uuid);
    }

    public Map<UUID, Long> joinTimes() {
        return Collections.unmodifiableMap(joinTimes);
    }

    public Map<UUID, Integer> playerKills() {
        return Collections.unmodifiableMap(playerKills);
    }

    public Map<UUID, Integer> playerDeaths() {
        return Collections.unmodifiableMap(playerDeaths);
    }

    // --- Auth blockers ---

    @EventHandler(priority = EventPriority.LOWEST)
    public void onPlayerJoin(PlayerJoinEvent event) {
        event.setJoinMessage(null);
        Player player = event.getPlayer();
        UUID uuid = player.getUniqueId();

        try {
            player.getWorld().setGameRule(org.bukkit.GameRule.ANNOUNCE_ADVANCEMENTS, false);
            player.getWorld().setGameRule(org.bukkit.GameRule.LOG_ADMIN_COMMANDS, false);
        } catch (Exception ignored) {}

        if (dbManager.isPlayerBanned(uuid)) {
            player.kickPlayer("§cВаш аккаунт заблокирован на этом сервере!");
            event.setJoinMessage(null);
            return;
        }

        joinTimes.put(uuid, System.currentTimeMillis());
        playerKills.put(uuid, 0);
        playerDeaths.put(uuid, 0);

        DatabaseManager.PlayerStats stats = dbManager.loadPlayerData(player);
        if (stats == null) {
            // FIX: insert the row if missing (previously savePlayerData ran UPDATE on 0 rows)
            dbManager.insertPlayerIfAbsent(player);
            stats = dbManager.loadPlayerData(player);
        }

        boolean isStaff = false;
        if (player.hasPermission("limyworld.staff") || player.isOp()) {
            isStaff = true;
        } else if (luckPerms != null) {
            User user = luckPerms.getUserManager().getUser(uuid);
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
                getLogger().warning("Strict 2FA enforced for staff member " + player.getName() + " due to IP change (Current: " + playerIp + ", Last: " + lastIp + ")");
            }
        }

        if (stats != null && (stats.twoFactorEnabled || force2fa) && stats.telegramId != null) {
            unauthenticated.add(uuid);
            pendingTwoFactor.add(uuid);
            
            String code = dbManager.createOtp(player.getName(), "login");
            if (code != null) {
                String playerIp = player.getAddress() != null ? player.getAddress().getAddress().getHostAddress() : "0.0.0.0";
                com.google.gson.JsonObject json = new com.google.gson.JsonObject();
                json.addProperty("type", "2fa_request");
                json.addProperty("player", player.getName());
                json.addProperty("telegram_id", stats.telegramId);
                json.addProperty("ip", playerIp);
                json.addProperty("code", code);
                json.addProperty("last_ip", stats.loginIp != null ? stats.loginIp : "");
                redisPublisher.publishMessage("limyworld:bot_messages", json.toString());
            }
            
            player.sendMessage("§e[Безопасность] §fВам отправлен запрос подтверждения в Telegram. Подтвердите его в боте или введите: §a/2fa <код>");
            return;
        }

        // Since they passed LimboAuth on Velocity, they are authenticated.
        // We only apply loaded stats (Vault/LuckPerms) if necessary.
        if (stats != null) {
            applyLoadedStats(player, stats);
        }
    }

    @EventHandler
    public void onPlayerQuit(PlayerQuitEvent event) {
        event.setQuitMessage(null);
        Player player = event.getPlayer();
        UUID uuid = player.getUniqueId();
        if (!unauthenticated.contains(uuid)) {
            syncPlayerDataToDb(player);
        }
        unauthenticated.remove(uuid);
        joinTimes.remove(uuid);
        playerKills.remove(uuid);
        playerDeaths.remove(uuid);
    }

    @EventHandler
    public void onPlayerMove(PlayerMoveEvent event) {
        if (unauthenticated.contains(event.getPlayer().getUniqueId())) {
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
        if (unauthenticated.contains(event.getPlayer().getUniqueId())) {
            event.setCancelled(true);
            event.getPlayer().sendMessage("§cВы должны авторизоваться, чтобы писать в чат!");
        }
    }

    @EventHandler
    public void onPlayerCommand(PlayerCommandPreprocessEvent event) {
        if (unauthenticated.contains(event.getPlayer().getUniqueId())) {
            String message = event.getMessage().toLowerCase();
            // FIX: add /2fa to whitelist so 2FA users can complete authentication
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
        if (unauthenticated.contains(event.getPlayer().getUniqueId())) {
            event.setCancelled(true);
        }
    }

    @EventHandler
    public void onPlayerDropItem(PlayerDropItemEvent event) {
        if (unauthenticated.contains(event.getPlayer().getUniqueId())) {
            event.setCancelled(true);
        }
    }

    @EventHandler
    public void onPlayerInteract(PlayerInteractEvent event) {
        if (unauthenticated.contains(event.getPlayer().getUniqueId())) {
            event.setCancelled(true);
        }
    }

    @EventHandler
    public void onPlayerDeath(PlayerDeathEvent event) {
        event.setDeathMessage(null);
        Player victim = event.getEntity();
        UUID victimUuid = victim.getUniqueId();

        playerDeaths.merge(victimUuid, 1, Integer::sum);

        Player killer = victim.getKiller();
        if (killer != null) {
            playerKills.merge(killer.getUniqueId(), 1, Integer::sum);
        }
    }

    // --- Data sync ---

    private void syncPlayerDataToDb(Player player) {
        UUID uuid = player.getUniqueId();

        long joinTime = joinTimes.getOrDefault(uuid, System.currentTimeMillis());
        long playtimeDiffSeconds = (System.currentTimeMillis() - joinTime) / 1000;

        DatabaseManager.PlayerStats currentDbData = dbManager.loadPlayerData(player);
        long newPlaytime = playtimeDiffSeconds;
        int newKills = playerKills.getOrDefault(uuid, 0);
        int newDeaths = playerDeaths.getOrDefault(uuid, 0);

        if (currentDbData != null) {
            newPlaytime += currentDbData.playtime;
            newKills += currentDbData.kills;
            newDeaths += currentDbData.deaths;
        }

        String stateName = "";
        try {
            Resident resident = TownyAPI.getInstance().getResident(player);
            if (resident != null && resident.hasTown()) {
                Town town = resident.getTown();
                if (town.hasNation()) {
                    stateName = town.getNation().getName();
                } else {
                    stateName = town.getName();
                }
            }
        } catch (Exception ignored) {
            // Towny may be absent on some sub-servers; ignore.
        }

        double balance = economy != null
                ? economy.getBalance(player)
                : (currentDbData != null ? currentDbData.balance : 0.0);

        String rank = "player";
        if (luckPerms != null) {
            User user = luckPerms.getUserManager().getUser(player.getUniqueId());
            if (user != null) {
                rank = user.getPrimaryGroup();
            }
        }

        dbManager.savePlayerData(player, balance, rank, stateName, newPlaytime, newKills, newDeaths);
    }

    private void applyLoadedStats(Player player, DatabaseManager.PlayerStats stats) {
        if (economy != null) {
            double currentVault = economy.getBalance(player);
            double diff = stats.balance - currentVault;
            if (diff > 0) {
                economy.depositPlayer(player, diff);
            } else if (diff < 0) {
                economy.withdrawPlayer(player, -diff);
            }
        }

        // FIX: actually apply the rank from DB to the LuckPerms user.
        // Previously saveUser() was called on an unmodified user, doing nothing.
        if (luckPerms != null && stats.rank != null && !stats.rank.isEmpty()) {
            User user = luckPerms.getUserManager().getUser(player.getUniqueId());
            if (user != null) {
                String currentPrimary = user.getPrimaryGroup();
                if (currentPrimary == null || !currentPrimary.equalsIgnoreCase(stats.rank)) {
                    Group targetGroup = luckPerms.getGroupManager().getGroup(stats.rank);
                    if (targetGroup != null) {
                        // Remove existing inheritance nodes (other groups) then add the target group.
                        user.data().clear(NodeType.INHERITANCE::matches);
                        user.data().add(InheritanceNode.builder(targetGroup).build());
                        luckPerms.getUserManager().saveUser(user);
                    }
                }
            }
        }
    }

    public void executeBypassedCommand(Player player, String command) {
        player.setMetadata("menu_bypass", new org.bukkit.metadata.FixedMetadataValue(this, true));
        try {
            player.performCommand(command);
        } finally {
            player.removeMetadata("menu_bypass", this);
        }
    }

    @EventHandler(priority = EventPriority.HIGH)
    public void onPlayerCommandPreprocess(org.bukkit.event.player.PlayerCommandPreprocessEvent event) {
        Player player = event.getPlayer();
        String message = event.getMessage().trim();
        if (message.startsWith("/")) {
            message = message.substring(1);
        }
        String[] parts = message.split("\\s+");
        if (parts.length == 0) return;

        String command = parts[0].toLowerCase();

        if (player.hasMetadata("menu_bypass")) {
            return;
        }

        if (command.equals("shop") || command.equals("crates") || command.equals("donate") || command.equals("privileges")) {
            event.setCancelled(true);
            shopMenu.open(player);
        } else if (command.equals("economy") || command.equals("balance") || command.equals("money")) {
            event.setCancelled(true);
            economyMenu.open(player);
        } else if (command.equals("warps") || command.equals("warp") || command.equals("spawn")) {
            event.setCancelled(true);
            warpsMenu.open(player);
        } else if (command.equals("profile")) {
            event.setCancelled(true);
            profileMenu.open(player);
        } else if (command.equals("daily") || command.equals("reward") || command.equals("rewards") || command.equals("dailyrewards")) {
            event.setCancelled(true);
            dailyRewardsMenu.open(player);
        } else if (command.equals("tgui") || command.equals("tmenu") || command.equals("towny") || command.equals("tm")) {
            event.setCancelled(true);
            townyMenu.open(player);
        } else if (command.equals("pgui") || command.equals("party") || command.equals("partymenu") || command.equals("pm")) {
            event.setCancelled(true);
            partiesMenu.open(player);
        } else if (command.equals("skinmenu") || command.equals("skins") || command.equals("skinsmenu")) {
            event.setCancelled(true);
            skinsMenu.open(player);
        } else if (command.equals("pose") || command.equals("poses") || command.equals("gsit")) {
            event.setCancelled(true);
            gSitMenu.open(player);
        } else if (command.equals("ranks") || command.equals("vip") || command.equals("ranksmenu")) {
            event.setCancelled(true);
            ranksMenu.open(player);
        }
    }

    public AuthCommandExecutor getAuthExecutor() {
        return authExecutor;
    }

    public PunishMenu getPunishMenu() {
        return punishMenu;
    }

    public ConfirmationMenu getConfirmationMenu() {
        return confirmationMenu;
    }
}
