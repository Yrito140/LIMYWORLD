package ru.limyworld.townhelper;

import com.google.gson.JsonObject;
import com.password4j.Password;
import net.luckperms.api.LuckPerms;
import net.luckperms.api.model.group.Group;
import net.luckperms.api.model.user.User;
import net.luckperms.api.node.NodeType;
import net.luckperms.api.node.types.InheritanceNode;
import net.milkbowl.vault.economy.Economy;
import org.bukkit.command.Command;
import org.bukkit.command.CommandExecutor;
import org.bukkit.command.CommandSender;
import org.bukkit.entity.Player;

import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.logging.Level;

/**
 * Handles /login, /register, and /2fa.
 */
public class AuthCommandExecutor implements CommandExecutor {

    private final LimyTownHelper plugin;
    private final DatabaseManager dbManager;
    private final RedisPublisher redisPublisher;
    private final Set<UUID> unauthenticated;
    private final Set<UUID> pendingTwoFactor;

    public AuthCommandExecutor(LimyTownHelper plugin, DatabaseManager dbManager, RedisPublisher redisPublisher, Set<UUID> unauthenticated, Set<UUID> pendingTwoFactor) {
        this.plugin = plugin;
        this.dbManager = dbManager;
        this.redisPublisher = redisPublisher;
        this.unauthenticated = unauthenticated;
        this.pendingTwoFactor = pendingTwoFactor;
    }

    @Override
    public boolean onCommand(CommandSender sender, Command cmd, String label, String[] args) {
        if (!(sender instanceof Player)) {
            sender.sendMessage("§cЭту команду может выполнять только игрок!");
            return true;
        }

        Player player = (Player) sender;
        UUID uuid = player.getUniqueId();

        if (cmd.getName().equalsIgnoreCase("2fa")) {
            return handle2FA(player, uuid, args);
        }

        if (!unauthenticated.contains(uuid)) {
            player.sendMessage("§cВы уже авторизованы!");
            return true;
        }

        if (cmd.getName().equalsIgnoreCase("register")) {
            return handleRegister(player, uuid, args);
        }
        if (cmd.getName().equalsIgnoreCase("login")) {
            return handleLogin(player, uuid, args);
        }
        return false;
    }

    private boolean handle2FA(Player player, UUID uuid, String[] args) {
        if (!pendingTwoFactor.contains(uuid)) {
            player.sendMessage("§cВам не нужно вводить код 2FA.");
            return true;
        }

        if (args.length < 1) {
            player.sendMessage("§cИспользование: /2fa <код>");
            return true;
        }

        String code = args[0];
        boolean valid = dbManager.validateOtp(player.getName(), code, "login");

        if (!valid) {
            player.sendMessage("§cНеверный код 2FA или срок его действия истёк.");
            return true;
        }

        pendingTwoFactor.remove(uuid);
        unauthenticated.remove(uuid);
        player.sendMessage("§aДвухфакторная аутентификация пройдена! Вы успешно вошли в игру.");

        long now = System.currentTimeMillis();
        String playerIp = player.getAddress() != null ? player.getAddress().getAddress().getHostAddress() : "0.0.0.0";
        dbManager.recordLogin(player.getName(), playerIp, now);

        DatabaseManager.PlayerStats stats = dbManager.loadPlayerData(player);
        if (stats != null) {
            applyLoadedStats(player, stats);
        }
        return true;
    }

    private boolean handleRegister(Player player, UUID uuid, String[] args) {
        if (args.length < 2) {
            player.sendMessage("§cИспользование: /register <пароль> <повтор>");
            return true;
        }

        String password = args[0];
        String confirm = args[1];

        if (!password.equals(confirm)) {
            player.sendMessage("§cВведенные пароли не совпадают!");
            return true;
        }
        if (password.length() < 8) {
            player.sendMessage("§cПароль должен быть не менее 8 символов!");
            return true;
        }

        DatabaseManager.PlayerStats existing = dbManager.loadPlayerData(player);
        if (existing != null) {
            player.sendMessage("§cВаш никнейм уже зарегистрирован! Пожалуйста, войдите.");
            return true;
        }

        // FIX: insert the row when missing instead of running UPDATE on 0 rows.
        dbManager.insertPlayerIfAbsent(player);

        String hashed = Password.hash(password).withArgon2().getResult();
        long now = System.currentTimeMillis();
        String playerIp = player.getAddress() != null ? player.getAddress().getAddress().getHostAddress() : "0.0.0.0";
        dbManager.storePasswordHash(player, hashed, now, playerIp);

        unauthenticated.remove(uuid);
        player.sendMessage("§aВы успешно зарегистрировались и вошли в игру!");
        return true;
    }

    private boolean handleLogin(Player player, UUID uuid, String[] args) {
        if (args.length < 1) {
            player.sendMessage("§cИспользование: /login <пароль>");
            return true;
        }

        String password = args[0];

        int maxAttempts = plugin.getConfig().getInt("auth.max-login-attempts", 5);
        long lockoutSeconds = plugin.getConfig().getLong("auth.lockout-seconds", 300);
        if (plugin.getLoginAttempts(uuid) >= maxAttempts) {
            player.kickPlayer("§cСлишком много попыток входа. Попробуйте через " + lockoutSeconds + " секунд.");
            return true;
        }

        DatabaseManager.PlayerStats stats = dbManager.loadPlayerData(player);
        if (stats == null) {
            player.sendMessage("§cВы не зарегистрированы! Используйте /register");
            return true;
        }

        String dbHash = dbManager.loadPasswordHash(player.getName());
        if (dbHash == null || dbHash.isEmpty()) {
            player.sendMessage("§cПароль для вашего аккаунта не задан. Обратитесь к администратору.");
            return true;
        }

        boolean matches;
        try {
            if (dbHash.startsWith("$2a$") || dbHash.startsWith("$2b$") || dbHash.startsWith("$2y$")) {
                matches = Password.check(password, dbHash).withBcrypt();
            } else {
                matches = Password.check(password, dbHash).withArgon2();
            }
        } catch (Exception e) {
            player.sendMessage("§cОшибка проверки пароля. Попробуйте еще раз.");
            // FIX: log without leaking the password; previously e.printStackTrace() was fine but
            // we ensure the password arg is never logged anywhere.
            plugin.getLogger().log(Level.WARNING, "Password verification error for " + player.getName(), e);
            return true;
        }

        if (!matches) {
            plugin.incrementLoginAttempts(uuid);
            player.sendMessage("§cНеверный пароль!");
            return true;
        }

        boolean force2fa = false;
        if (isStaff(player) && stats.telegramId != null) {
            String playerIp = player.getAddress() != null ? player.getAddress().getAddress().getHostAddress() : "0.0.0.0";
            String lastIp = stats.loginIp;
            if (lastIp != null && !playerIp.equals(lastIp)) {
                force2fa = true;
                plugin.getLogger().warning("Strict 2FA enforced for staff member " + player.getName() + " due to IP change (Current: " + playerIp + ", Last: " + lastIp + ")");
            }
        }

        if ((stats.twoFactorEnabled || force2fa) && stats.telegramId != null) {
            String code = dbManager.createOtp(player.getName(), "login");
            if (code != null) {
                String playerIp = player.getAddress() != null ? player.getAddress().getAddress().getHostAddress() : "0.0.0.0";
                JsonObject json = new JsonObject();
                json.addProperty("type", "2fa_request");
                json.addProperty("player", player.getName());
                json.addProperty("telegram_id", stats.telegramId);
                json.addProperty("ip", playerIp);
                json.addProperty("code", code);
                json.addProperty("last_ip", stats.loginIp != null ? stats.loginIp : "");
                redisPublisher.publishMessage("limyworld:bot_messages", json.toString());
            }

            pendingTwoFactor.add(uuid);
            player.sendMessage("§e[Безопасность] §fВам отправлен запрос подтверждения в Telegram. Подтвердите его в боте или введите: §a/2fa <код>");
            return true;
        }

        plugin.clearLoginAttempts(uuid);
        unauthenticated.remove(uuid);
        player.sendMessage("§aВы успешно вошли в игру!");

        long now = System.currentTimeMillis();
        String playerIp = player.getAddress() != null ? player.getAddress().getAddress().getHostAddress() : "0.0.0.0";
        dbManager.recordLogin(player.getName(), playerIp, now);

        applyLoadedStats(player, stats);
        return true;
    }

    private void applyLoadedStats(Player player, DatabaseManager.PlayerStats stats) {
        Economy economy = plugin.getEconomy();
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
        // Stage 4 fix: preserve protected groups (donor/staff/temporary). Never wipe them,
        // and only remove the current primary group's inheritance when it is not protected.
        LuckPerms luckPerms = plugin.getLuckPerms();
        if (luckPerms != null && stats.rank != null && !stats.rank.isEmpty()) {
            User user = luckPerms.getUserManager().getUser(player.getUniqueId());
            if (user != null) {
                String currentPrimary = user.getPrimaryGroup();
                if (currentPrimary == null || !currentPrimary.equalsIgnoreCase(stats.rank)) {
                    Set<String> protectedGroups = plugin.getProtectedGroups();
                    String rankLower = stats.rank.toLowerCase(Locale.ROOT);
                    // Never override protected ranks from the database.
                    if (protectedGroups.contains(rankLower)) {
                        plugin.getLogger().info("Skipping rank sync for " + player.getName() +
                            " because DB rank '" + stats.rank + "' is protected.");
                    } else {
                        Group targetGroup = luckPerms.getGroupManager().getGroup(stats.rank);
                        if (targetGroup != null) {
                            // Remove only the old primary inheritance if it is not protected.
                            if (currentPrimary != null && !protectedGroups.contains(currentPrimary.toLowerCase(Locale.ROOT))) {
                                Group currentGroup = luckPerms.getGroupManager().getGroup(currentPrimary);
                                if (currentGroup != null) {
                                    user.data().remove(InheritanceNode.builder(currentGroup).build());
                                }
                            }
                            user.data().add(InheritanceNode.builder(targetGroup).build());
                            luckPerms.getUserManager().saveUser(user);
                        }
                    }
                }
            }
        }
    }

    public void confirm2FAExternally(Player player) {
        UUID uuid = player.getUniqueId();
        if (!pendingTwoFactor.contains(uuid)) {
            return;
        }
        
        pendingTwoFactor.remove(uuid);
        unauthenticated.remove(uuid);
        
        player.sendMessage("§aДвухфакторная аутентификация подтверждена через Telegram! Вы успешно вошли в игру.");
        player.playSound(player.getLocation(), org.bukkit.Sound.ENTITY_PLAYER_LEVELUP, 1.0f, 1.0f);
        
        long now = System.currentTimeMillis();
        String playerIp = player.getAddress() != null ? player.getAddress().getAddress().getHostAddress() : "0.0.0.0";
        dbManager.recordLogin(player.getName(), playerIp, now);

        DatabaseManager.PlayerStats stats = dbManager.loadPlayerData(player);
        if (stats != null) {
            applyLoadedStats(player, stats);
        }
    }

    private boolean isStaff(Player player) {
        if (player.hasPermission("limyworld.staff") || player.isOp()) {
            return true;
        }
        if (plugin.getLuckPerms() != null) {
            User user = plugin.getLuckPerms().getUserManager().getUser(player.getUniqueId());
            if (user != null) {
                String grp = user.getPrimaryGroup().toLowerCase();
                if (grp.equals("helper") || grp.equals("moder") || grp.equals("gladmin") || grp.equals("owner")) {
                    return true;
                }
            }
        }
        return false;
    }
}
