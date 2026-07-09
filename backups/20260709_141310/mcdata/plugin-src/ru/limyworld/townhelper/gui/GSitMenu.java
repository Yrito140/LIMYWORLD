package ru.limyworld.townhelper.gui;

import org.bukkit.Material;
import org.bukkit.entity.Player;
import org.bukkit.event.inventory.InventoryClickEvent;
import org.bukkit.inventory.Inventory;
import org.bukkit.inventory.ItemStack;
import org.bukkit.inventory.meta.ItemMeta;
import ru.limyworld.townhelper.LimyTownHelper;

import java.util.Arrays;

/**
 * Animations and poses (GSit) menu.
 * Redesigned to 54 slots (6 rows), dark style.
 */
public class GSitMenu implements GuiPage {

    private final LimyTownHelper plugin;
    private final Messages messages;
    private final MainMenu mainMenu;
    private final String title = "§bАнимации и Позы (GSit)";

    private static final int SLOT_BACK = 45; // Bottom left corner

    public GSitMenu(LimyTownHelper plugin, Messages messages, MainMenu mainMenu) {
        this.plugin = plugin;
        this.messages = messages;
        this.mainMenu = mainMenu;
    }

    @Override
    public String getTitle() {
        return title;
    }

    @Override
    public void open(Player player) {
        Inventory inv = org.bukkit.Bukkit.createInventory(null, 54, title);

        ItemStack border = createItem(Material.BLACK_STAINED_GLASS_PANE, " ", null);
        ItemStack filler = createItem(Material.GRAY_STAINED_GLASS_PANE, " ", null);
        for (int i = 0; i < 54; i++) {
            int row = i / 9;
            int col = i % 9;
            if (row == 0 || row == 5 || col == 0 || col == 8) {
                inv.setItem(i, border);
            } else {
                inv.setItem(i, filler);
            }
        }

        // Poses (Row 2 slots 20-25)
        inv.setItem(20, createItem(Material.OAK_STAIRS, "§e§lПрисесть (/sit)", "§7Позволяет сесть в любом месте.\n§aНажмите, чтобы сесть"));
        inv.setItem(21, createItem(Material.WHITE_BED, "§f§lЛечь (/lay)", "§7Позволяет лечь на землю.\n§aНажмите, чтобы лечь"));
        inv.setItem(22, createItem(Material.LEATHER_BOOTS, "§6§lПолзти (/crawl)", "§7Позволяет ползать на животе.\n§aНажмите для ползания"));
        inv.setItem(23, createItem(Material.FEATHER, "§d§lКрутиться (/spin)", "§7Заставляет персонажа крутиться.\n§aНажмите для запуска"));
        inv.setItem(24, createItem(Material.SADDLE, "§b§lОседлать игрока", "§7Позволяет сидеть на плечах других.\n§fДля этого кликните ПКМ по игроку."));
        inv.setItem(25, createItem(Material.REDSTONE_TORCH, "§c§lПереключить клик-сидение", "§7Включить посадку при клике ПКМ по блокам.\n§aНажмите для переключения (/sit toggle)"));

        inv.setItem(SLOT_BACK, createItem(Material.ARROW, "§cНазад", "§7Вернуться в главное меню"));

        player.openInventory(inv);
    }

    @Override
    public void onClick(Player player, int slot, InventoryClickEvent event) {
        if (slot == SLOT_BACK) {
            mainMenu.open(player);
            return;
        }

        switch (slot) {
            case 20:
                player.closeInventory();
                player.performCommand("sit");
                break;
            case 21:
                player.closeInventory();
                player.performCommand("lay");
                break;
            case 22:
                player.closeInventory();
                player.performCommand("crawl");
                break;
            case 23:
                player.closeInventory();
                player.performCommand("spin");
                break;
            case 24:
                player.closeInventory();
                player.sendMessage("§b[GSit] §fЧтобы оседлать игрока, подойдите к нему и кликните по нему §aПравой Кнопкой Мыши (ПКМ)§f!");
                break;
            case 25:
                player.closeInventory();
                player.performCommand("sit toggle");
                break;
        }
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
