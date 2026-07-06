package ru.limyworld.townhelper.gui;

import net.milkbowl.vault.economy.Economy;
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
 * Economy menu: balance display + transfer via chat input.
 * Redesigned to 54 slots (6 rows), dark style.
 * Balance is rounded to integer, no player head is used (Gold Block instead).
 */
public class EconomyMenu implements GuiPage {

    private static final int SLOT_BALANCE  = 20;
    private static final int SLOT_TRANSFER = 22;
    private static final int SLOT_TOP      = 24;
    private static final int SLOT_BACK     = 45; // Bottom left corner

    private final LimyTownHelper plugin;
    private final Messages messages;
    private final ChatInputCollector chatInput;
    private final MainMenu mainMenu;
    private final String title;

    public EconomyMenu(LimyTownHelper plugin, Messages messages, ChatInputCollector chatInput, MainMenu mainMenu) {
        this.plugin = plugin;
        this.messages = messages;
        this.chatInput = chatInput;
        this.mainMenu = mainMenu;
        this.title = messages.get("economy.title");
    }

    @Override
    public String getTitle() {
        return title;
    }

    @Override
    public void open(Player player) {
        Inventory inv = Bukkit.createInventory(null, 54, title);

        ItemStack border = item(Material.BLACK_STAINED_GLASS_PANE, " ", null);
        ItemStack filler = item(Material.GRAY_STAINED_GLASS_PANE, " ", null);
        for (int i = 0; i < 54; i++) {
            int row = i / 9;
            int col = i % 9;
            if (row == 0 || row == 5 || col == 0 || col == 8) {
                inv.setItem(i, border);
            } else {
                inv.setItem(i, filler);
            }
        }

        Economy eco = plugin.getEconomy();
        double balance = eco != null ? eco.getBalance(player) : 0;
        long roundedBalance = Math.round(balance);

        // Gold Block instead of Player Head
        inv.setItem(SLOT_BALANCE, item(Material.GOLD_BLOCK,
                "§a§lВаш баланс",
                "§7Баланс: §b" + roundedBalance + " ₽"));

        inv.setItem(SLOT_TRANSFER, item(Material.GOLD_INGOT,
                messages.get("economy.transfer"), messages.get("economy.transfer-lore")));

        inv.setItem(SLOT_TOP, item(Material.GOLDEN_APPLE,
                messages.get("economy.top"), messages.get("economy.top-lore")));

        inv.setItem(SLOT_BACK, item(Material.ARROW,
                messages.get("economy.back"), messages.get("economy.back-lore")));

        player.openInventory(inv);
    }

    @Override
    public void onClick(Player player, int slot, InventoryClickEvent event) {
        switch (slot) {
            case SLOT_TRANSFER:
                chatInput.awaitInput(player,
                        "§e" + messages.get("economy.transfer-prompt"),
                        input -> {
                            String[] parts = input.trim().split("\\s+");
                            if (parts.length < 2) {
                                player.sendMessage("§cИспользование: <игрок> <сумма>");
                                return;
                            }
                            String target = parts[0];
                            if (!target.matches("^[A-Za-z0-9_]{3,16}$")) {
                                player.sendMessage("§cНекорректное имя игрока!");
                                return;
                            }
                            try {
                                double amount = Double.parseDouble(parts[1]);
                                if (amount <= 0 || Double.isNaN(amount) || Double.isInfinite(amount)) {
                                    player.sendMessage("§cСумма должна быть положительным числом!");
                                    return;
                                }
                            } catch (NumberFormatException e) {
                                player.sendMessage("§cСумма должна быть числом!");
                                return;
                            }
                            plugin.executeBypassedCommand(player, "pay " + target + " " + parts[1]);
                        });
                break;
            case SLOT_TOP:
                player.closeInventory();
                plugin.executeBypassedCommand(player, "baltop");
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
