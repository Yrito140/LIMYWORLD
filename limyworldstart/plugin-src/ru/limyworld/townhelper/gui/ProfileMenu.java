package ru.limyworld.townhelper.gui;

import com.password4j.Password;
import org.bukkit.Bukkit;
import org.bukkit.Material;
import org.bukkit.entity.Player;
import org.bukkit.event.inventory.InventoryClickEvent;
import org.bukkit.inventory.Inventory;
import org.bukkit.inventory.ItemStack;
import org.bukkit.inventory.meta.ItemMeta;
import org.bukkit.inventory.meta.SkullMeta;
import ru.limyworld.townhelper.DatabaseManager;
import ru.limyworld.townhelper.LimyTownHelper;

import java.security.SecureRandom;
import java.util.Arrays;
import java.util.Base64;

/**
 * Player profile and account settings menu.
 * Supports: password change, email, 2FA toggle, language/privacy/skin stubs.
 */
public class ProfileMenu implements GuiPage {

    private static final int SLOT_PASSWORD  = 10;
    private static final int SLOT_EMAIL     = 12;
    private static final int SLOT_2FA       = 14;
    private static final int SLOT_LANGUAGE  = 16;
    private static final int SLOT_PRIVACY   = 28;
    private static final int SLOT_SKIN      = 30;
    private static final int SLOT_BACK      = 49;

    private final LimyTownHelper plugin;
    private final Messages messages;
    private final ChatInputCollector chatInput;
    private final MainMenu mainMenu;
    private final String title;

    public ProfileMenu(LimyTownHelper plugin, Messages messages, ChatInputCollector chatInput, MainMenu mainMenu) {
        this.plugin = plugin;
        this.messages = messages;
        this.chatInput = chatInput;
        this.mainMenu = mainMenu;
        this.title = messages.get("profile.title");
    }

    @Override
    public String getTitle() {
        return title;
    }

    @Override
    public void open(Player player) {
        Inventory inv = Bukkit.createInventory(null, 54, title);

        ItemStack filler = createItem(Material.GRAY_STAINED_GLASS_PANE, " ", null);
        for (int i = 0; i < 54; i++) {
            inv.setItem(i, filler);
        }

        // Player head with info
        DatabaseManager dbm = plugin.getDbManager();
        String email = dbm.loadEmail(player.getName());
        String totpToken = dbm.loadTotpToken(player.getName());
        boolean has2fa = totpToken != null && !totpToken.isEmpty();

        ItemStack head = new ItemStack(Material.PLAYER_HEAD);
        SkullMeta headMeta = (SkullMeta) head.getItemMeta();
        if (headMeta != null) {
            headMeta.setOwningPlayer(player);
            headMeta.setDisplayName("§b§l" + player.getName());
            headMeta.setLore(Arrays.asList(
                    "§7Email: §f" + (email != null && !email.endsWith("@placeholder.local") ? email : "§cНе указан"),
                    "§72FA: " + (has2fa ? "§a✔ Включена" : "§c✘ Выключена")
            ));
            head.setItemMeta(headMeta);
        }
        inv.setItem(4, head);

        inv.setItem(SLOT_PASSWORD, createItem(Material.IRON_DOOR,
                messages.get("profile.password"), messages.get("profile.password-lore")));

        inv.setItem(SLOT_EMAIL, createItem(Material.PAPER,
                messages.get("profile.email"), messages.get("profile.email-lore")));

        inv.setItem(SLOT_2FA, createItem(has2fa ? Material.REDSTONE_TORCH : Material.SOUL_TORCH,
                messages.get("profile.2fa"),
                has2fa ? messages.get("profile.2fa-lore-on") : messages.get("profile.2fa-lore-off")));

        inv.setItem(SLOT_LANGUAGE, createItem(Material.BOOK,
                messages.get("profile.language"), messages.get("profile.language-lore")));

        inv.setItem(SLOT_PRIVACY, createItem(Material.SHIELD,
                messages.get("profile.privacy"), messages.get("profile.privacy-lore")));

        inv.setItem(SLOT_SKIN, createItem(Material.ARMOR_STAND,
                messages.get("profile.skin"), messages.get("profile.skin-lore")));

        inv.setItem(SLOT_BACK, createItem(Material.ARROW,
                messages.get("profile.back"), messages.get("profile.back-lore")));

        player.openInventory(inv);
    }

    @Override
    public void onClick(Player player, int slot, InventoryClickEvent event) {
        DatabaseManager dbm = plugin.getDbManager();

        switch (slot) {
            case SLOT_PASSWORD:
                handlePasswordChange(player, dbm);
                break;
            case SLOT_EMAIL:
                handleEmailChange(player, dbm);
                break;
            case SLOT_2FA:
                handle2faToggle(player, dbm);
                break;
            case SLOT_LANGUAGE:
            case SLOT_PRIVACY:
            case SLOT_SKIN:
                player.sendMessage("§8[§bLIMYWORLD§8] " + messages.get("messages.coming-soon"));
                break;
            case SLOT_BACK:
                mainMenu.open(player);
                break;
            default:
                break;
        }
    }

    private void handlePasswordChange(Player player, DatabaseManager dbm) {
        chatInput.awaitInput(player,
                "§e" + messages.get("profile.password-prompt"),
                input -> {
                    // Expect: <old> <new> <confirm>
                    String[] parts = input.split("\\s+");
                    if (parts.length < 3) {
                        player.sendMessage("§cИспользование: <старый_пароль> <новый_пароль> <повтор>");
                        return;
                    }
                    String oldPass = parts[0];
                    String newPass = parts[1];
                    String confirm = parts[2];

                    if (!newPass.equals(confirm)) {
                        player.sendMessage("§cНовые пароли не совпадают!");
                        return;
                    }
                    if (newPass.length() < 8) {
                        player.sendMessage("§cПароль должен быть не менее 8 символов!");
                        return;
                    }

                    // Verify old password async
                    Bukkit.getScheduler().runTaskAsynchronously(plugin, () -> {
                        String currentHash = dbm.loadPasswordHash(player.getName());
                        if (currentHash == null) {
                            Bukkit.getScheduler().runTask(plugin, () ->
                                    player.sendMessage("§cОшибка: пароль не найден в базе."));
                            return;
                        }

                        boolean matches;
                        try {
                            if (currentHash.startsWith("$2a$") || currentHash.startsWith("$2b$") || currentHash.startsWith("$2y$")) {
                                matches = Password.check(oldPass, currentHash).withBcrypt();
                            } else {
                                matches = Password.check(oldPass, currentHash).withArgon2();
                            }
                        } catch (Exception e) {
                            Bukkit.getScheduler().runTask(plugin, () ->
                                    player.sendMessage("§cОшибка проверки пароля."));
                            return;
                        }

                        if (!matches) {
                            Bukkit.getScheduler().runTask(plugin, () ->
                                    player.sendMessage("§cСтарый пароль неверный!"));
                            return;
                        }

                        String newHash = Password.hash(newPass).withArgon2().getResult();
                        dbm.updatePasswordHash(player.getName(), newHash);
                        Bukkit.getScheduler().runTask(plugin, () ->
                                player.sendMessage("§a" + messages.get("profile.password-success")));
                    });
                });
    }

    private void handleEmailChange(Player player, DatabaseManager dbm) {
        chatInput.awaitInput(player,
                "§e" + messages.get("profile.email-prompt"),
                input -> {
                    if (!input.matches("^[A-Za-z0-9._%-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$")) {
                        player.sendMessage("§cНеверный формат email!");
                        return;
                    }
                    Bukkit.getScheduler().runTaskAsynchronously(plugin, () -> {
                        dbm.updateEmail(player.getName(), input.toLowerCase());
                        Bukkit.getScheduler().runTask(plugin, () ->
                                player.sendMessage("§a" + messages.get("profile.email-success")));
                    });
                });
    }

    private void handle2faToggle(Player player, DatabaseManager dbm) {
        Bukkit.getScheduler().runTaskAsynchronously(plugin, () -> {
            String currentTotp = dbm.loadTotpToken(player.getName());
            boolean has2fa = currentTotp != null && !currentTotp.isEmpty();

            if (has2fa) {
                Bukkit.getScheduler().runTask(plugin, () -> {
                    chatInput.awaitInput(player, "§eВведите ваш текущий пароль для отключения 2FA:", password -> {
                        Bukkit.getScheduler().runTaskAsynchronously(plugin, () -> {
                            String currentHash = dbm.loadPasswordHash(player.getName());
                            if (currentHash == null) {
                                Bukkit.getScheduler().runTask(plugin, () ->
                                        player.sendMessage("§cОшибка: пароль не найден в базе."));
                                return;
                            }

                            boolean matches;
                            try {
                                if (currentHash.startsWith("$2a$") || currentHash.startsWith("$2b$") || currentHash.startsWith("$2y$")) {
                                    matches = Password.check(password, currentHash).withBcrypt();
                                } else {
                                    matches = Password.check(password, currentHash).withArgon2();
                                }
                            } catch (Exception e) {
                                Bukkit.getScheduler().runTask(plugin, () ->
                                        player.sendMessage("§cОшибка проверки пароля."));
                                return;
                            }

                            if (!matches) {
                                Bukkit.getScheduler().runTask(plugin, () ->
                                        player.sendMessage("§cНеверный пароль!"));
                                return;
                            }

                            dbm.updateTotpToken(player.getName(), null);
                            Bukkit.getScheduler().runTask(plugin, () -> {
                                player.sendMessage("§c" + messages.get("profile.2fa-disabled"));
                                open(player); // Refresh menu
                            });
                        });
                    });
                });
            } else {
                // Generate new TOTP secret
                byte[] secretBytes = new byte[20];
                new SecureRandom().nextBytes(secretBytes);
                String secret = Base64.getEncoder().withoutPadding().encodeToString(secretBytes)
                        .substring(0, 16).toUpperCase();
                dbm.updateTotpToken(player.getName(), secret);
                Bukkit.getScheduler().runTask(plugin, () -> {
                    player.sendMessage("§a" + messages.get("profile.2fa-enabled"));
                    player.sendMessage("§eВаш секретный ключ 2FA: §f§l" + secret);
                    player.sendMessage("§7Добавьте его в Google Authenticator или аналогичное приложение.");
                    open(player); // Refresh menu
                });
            }
        });
    }

    private ItemStack createItem(Material material, String name, String lore) {
        ItemStack item = new ItemStack(material);
        ItemMeta meta = item.getItemMeta();
        if (meta != null) {
            meta.setDisplayName(name);
            if (lore != null) {
                meta.setLore(Arrays.asList(lore.split("\n")));
            }
            item.setItemMeta(meta);
        }
        return item;
    }
}
