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
 * Donate privileges shop.
 * Redesigned to 54 slots (6 rows), dark style.
 * Clicking opens a confirmation menu asking to get website link.
 */
public class RanksMenu implements GuiPage {

    private final LimyTownHelper plugin;
    private final Messages messages;
    private final MainMenu mainMenu;
    private final String title = "§6Донат Привилегии";

    private static final int SLOT_BACK = 45; // Bottom left corner

    public RanksMenu(LimyTownHelper plugin, Messages messages, MainMenu mainMenu) {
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

        // Ranks (Row 2 slots 20-23)
        inv.setItem(20, createItem(Material.GOLDEN_APPLE, "§e§lПривилегия VIP",
                "§7Донат-ранг VIP\n\n§fВозможности:\n§e- Доступ к /fly\n§e- Киты /kit vip\n§e- До 3 точек дома\n\n§aНажмите для покупки!"));

        inv.setItem(21, createItem(Material.DIAMOND, "§b§lПривилегия Premium",
                "§7Донат-ранг Premium\n\n§fВозможности:\n§b- Все права VIP\n§b- Доступ к /heal и /feed\n§b- До 5 точек дома\n\n§aНажмите для покупки!"));

        inv.setItem(22, createItem(Material.NETHERITE_INGOT, "§d§lПривилегия Creative",
                "§7Донат-ранг Creative\n\n§fВозможности:\n§d- Все права Premium\n§d- Доступ к полету и креатив-командам\n§d- До 10 точек дома\n\n§aНажмите для покупки!"));

        inv.setItem(23, createItem(Material.BEACON, "§c§lПривилегия Admin",
                "§7Донат-ранг Admin\n\n§fВозможности:\n§c- Все права Creative\n§c- Админ-команды наказания (/tempban)\n§c- Иммунитет к кику\n\n§aНажмите для покупки!"));

        inv.setItem(SLOT_BACK, createItem(Material.ARROW, "§cНазад", "§7Вернуться в главное меню"));

        player.openInventory(inv);
    }

    @Override
    public void onClick(Player player, int slot, InventoryClickEvent event) {
        if (slot == SLOT_BACK) {
            mainMenu.open(player);
            return;
        }

        if (slot >= 20 && slot <= 23) {
            plugin.getConfirmationMenu().open(player, "Получить ссылку на покупку доната на сайте?",
                    () -> {
                        player.sendMessage("§8[§bLIMYWORLD§8] §fПриобрести донат можно на нашем сайте: §e§nhttps://limyworld.ru");
                    },
                    () -> open(player)
            );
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
