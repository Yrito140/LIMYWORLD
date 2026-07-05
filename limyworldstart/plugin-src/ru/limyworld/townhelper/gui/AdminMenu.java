package ru.limyworld.townhelper.gui;

import org.bukkit.Bukkit;
import org.bukkit.Material;
import org.bukkit.entity.Player;
import org.bukkit.event.inventory.InventoryClickEvent;
import org.bukkit.inventory.Inventory;
import org.bukkit.inventory.ItemStack;
import org.bukkit.inventory.meta.ItemMeta;
import ru.limyworld.townhelper.LimyTownHelper;

import java.util.Arrays;

/**
 * Admin panel menu. Requires limyworld.admin permission.
 */
public class AdminMenu implements GuiPage {

    private static final int SLOT_BAN      = 10;
    private static final int SLOT_UNBAN    = 12;
    private static final int SLOT_LOGS     = 14;
    private static final int SLOT_RELOAD   = 16;
    private static final int SLOT_GAMEMODE = 28;
    private static final int SLOT_BACK     = 49;

    private final LimyTownHelper plugin;
    private final Messages messages;
    private final ChatInputCollector chatInput;
    private final MainMenu mainMenu;
    private final String title;

    public AdminMenu(LimyTownHelper plugin, Messages messages, ChatInputCollector chatInput, MainMenu mainMenu) {
        this.plugin = plugin;
        this.messages = messages;
        this.chatInput = chatInput;
        this.mainMenu = mainMenu;
        this.title = messages.get("admin.title");
    }

    @Override
    public String getTitle() {
        return title;
    }

    @Override
    public void open(Player player) {
        if (!player.hasPermission("limyworld.admin")) {
            player.sendMessage("§c" + messages.get("messages.no-permission"));
            return;
        }

        Inventory inv = Bukkit.createInventory(null, 54, title);
        ItemStack filler = item(Material.RED_STAINED_GLASS_PANE, " ", null);
        for (int i = 0; i < 54; i++) inv.setItem(i, filler);

        inv.setItem(SLOT_BAN, item(Material.BARRIER,
                messages.get("admin.ban"), messages.get("admin.ban-lore")));
        inv.setItem(SLOT_UNBAN, item(Material.LIME_DYE,
                messages.get("admin.unban"), messages.get("admin.unban-lore")));
        inv.setItem(SLOT_LOGS, item(Material.WRITABLE_BOOK,
                messages.get("admin.logs"), messages.get("admin.logs-lore")));
        inv.setItem(SLOT_RELOAD, item(Material.COMMAND_BLOCK,
                messages.get("admin.reload"), messages.get("admin.reload-lore")));
        inv.setItem(SLOT_GAMEMODE, item(Material.GOLDEN_APPLE,
                messages.get("admin.gamemode"), messages.get("admin.gamemode-lore")));
        inv.setItem(SLOT_BACK, item(Material.ARROW,
                messages.get("admin.back"), messages.get("admin.back-lore")));

        player.openInventory(inv);
    }

    @Override
    public void onClick(Player player, int slot, InventoryClickEvent event) {
        if (!player.hasPermission("limyworld.admin")) {
            player.closeInventory();
            return;
        }

        switch (slot) {
            case SLOT_BAN:
                chatInput.awaitInput(player,
                        "§e" + messages.get("admin.ban-prompt"),
                        input -> {
                            if (!player.hasPermission("limyworld.admin")) {
                                player.sendMessage("§cНедостаточно прав!");
                                return;
                            }
                            String[] parts = input.trim().split("\\s+", 2);
                            if (parts.length < 2) {
                                player.sendMessage("§cИспользование: <игрок> <причина>");
                                return;
                            }
                            String target = parts[0];
                            String reason = parts[1];
                            if (!target.matches("^[A-Za-z0-9_]{3,16}$")) {
                                player.sendMessage("§cНекорректное имя игрока!");
                                return;
                            }
                            // Sanitize reason to avoid command injection (no newlines/control chars)
                            reason = reason.replaceAll("[\\r\\n]", " ");
                            player.performCommand("ban " + target + " " + reason);
                        });
                break;
            case SLOT_UNBAN:
                chatInput.awaitInput(player,
                        "§e" + messages.get("admin.unban-prompt"),
                        input -> {
                            if (!player.hasPermission("limyworld.admin")) {
                                player.sendMessage("§cНедостаточно прав!");
                                return;
                            }
                            String target = input.trim();
                            if (!target.matches("^[A-Za-z0-9_]{3,16}$")) {
                                player.sendMessage("§cНекорректное имя игрока!");
                                return;
                            }
                            player.performCommand("unban " + target);
                        });
                break;
            case SLOT_LOGS:
                player.closeInventory();
                player.performCommand("co l");
                break;
            case SLOT_RELOAD:
                player.closeInventory();
                plugin.reloadConfig();
                player.sendMessage("§a" + messages.get("admin.reload-success"));
                break;
            case SLOT_GAMEMODE:
                chatInput.awaitInput(player,
                        "§e" + messages.get("admin.gamemode-prompt"),
                        input -> {
                            if (!player.hasPermission("limyworld.admin")) {
                                player.sendMessage("§cНедостаточно прав!");
                                return;
                            }
                            String gm = input.trim().toLowerCase();
                            if (!gm.matches("^(survival|creative|adventure|spectator|0|1|2|3)$")) {
                                player.sendMessage("§cНекорректный режим игры!");
                                return;
                            }
                            player.performCommand("gamemode " + gm);
                        });
                break;
            case SLOT_BACK:
                mainMenu.open(player);
                break;
            default:
                break;
        }
    }

    private ItemStack item(Material m, String name, String lore) {
        ItemStack is = new ItemStack(m);
        ItemMeta meta = is.getItemMeta();
        if (meta != null) {
            meta.setDisplayName(name);
            if (lore != null) meta.setLore(Arrays.asList(lore.split("\n")));
            is.setItemMeta(meta);
        }
        return is;
    }
}
