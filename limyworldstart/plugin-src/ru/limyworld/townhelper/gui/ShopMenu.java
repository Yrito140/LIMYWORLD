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
 * Combined shop/crates/keys/privileges/donate menu.
 * Redesigned to 54 slots (6 rows), dark style.
 */
public class ShopMenu implements GuiPage {

    private static final int SLOT_SHOP       = 20;
    private static final int SLOT_CRATES     = 21;
    private static final int SLOT_KEYS       = 22;
    private static final int SLOT_PRIVILEGES = 23;
    private static final int SLOT_DONATE     = 24;
    private static final int SLOT_BACK       = 45; // Bottom left corner

    private final LimyTownHelper plugin;
    private final Messages messages;
    private final MainMenu mainMenu;
    private final String title;

    public ShopMenu(LimyTownHelper plugin, Messages messages, MainMenu mainMenu) {
        this.plugin = plugin;
        this.messages = messages;
        this.mainMenu = mainMenu;
        this.title = messages.get("shop.title");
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

        inv.setItem(SLOT_SHOP, item(Material.CHEST,
                messages.get("shop.shop"), messages.get("shop.shop-lore")));
        inv.setItem(SLOT_CRATES, item(Material.ENDER_CHEST,
                messages.get("shop.crates"), messages.get("shop.crates-lore")));
        inv.setItem(SLOT_KEYS, item(Material.TRIPWIRE_HOOK,
                messages.get("shop.keys"), messages.get("shop.keys-lore")));
        inv.setItem(SLOT_PRIVILEGES, item(Material.DIAMOND,
                messages.get("shop.privileges"), messages.get("shop.privileges-lore")));
        inv.setItem(SLOT_DONATE, item(Material.EMERALD,
                messages.get("shop.donate"), messages.get("shop.donate-lore")));

        inv.setItem(SLOT_BACK, item(Material.ARROW,
                messages.get("shop.back"), messages.get("shop.back-lore")));

        player.openInventory(inv);
    }

    @Override
    public void onClick(Player player, int slot, InventoryClickEvent event) {
        switch (slot) {
            case SLOT_SHOP:
                player.closeInventory();
                plugin.executeBypassedCommand(player, "shop");
                break;
            case SLOT_CRATES:
            case SLOT_KEYS:
                player.closeInventory();
                plugin.executeBypassedCommand(player, "crates");
                break;
            case SLOT_PRIVILEGES:
            case SLOT_DONATE:
                player.closeInventory();
                plugin.executeBypassedCommand(player, "donate");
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
