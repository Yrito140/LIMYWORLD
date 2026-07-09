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
 * Warps and spawn teleportation menu.
 * Redesigned to 54 slots (6 rows), dark style.
 */
public class WarpsMenu implements GuiPage {

    private static final int SLOT_SPAWN  = 20;
    private static final int SLOT_SHOP   = 21;
    private static final int SLOT_ARENA  = 22;
    private static final int SLOT_FARM   = 23;
    private static final int SLOT_NETHER = 24;
    private static final int SLOT_END    = 30;
    private static final int SLOT_WILD   = 32;
    private static final int SLOT_BACK   = 45; // Bottom left corner

    private final LimyTownHelper plugin;
    private final Messages messages;
    private final MainMenu mainMenu;
    private final String title;

    public WarpsMenu(LimyTownHelper plugin, Messages messages, MainMenu mainMenu) {
        this.plugin = plugin;
        this.messages = messages;
        this.mainMenu = mainMenu;
        this.title = messages.get("warps.title");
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

        inv.setItem(SLOT_SPAWN, item(Material.RED_BED,
                messages.get("warps.spawn"), messages.get("warps.spawn-lore")));
        inv.setItem(SLOT_SHOP, item(Material.CHEST,
                messages.get("warps.shop-warp"), messages.get("warps.shop-warp-lore")));
        inv.setItem(SLOT_ARENA, item(Material.IRON_SWORD,
                messages.get("warps.arena"), messages.get("warps.arena-lore")));
        inv.setItem(SLOT_FARM, item(Material.WHEAT,
                messages.get("warps.farm"), messages.get("warps.farm-lore")));
        inv.setItem(SLOT_NETHER, item(Material.NETHERRACK,
                messages.get("warps.nether"), messages.get("warps.nether-lore")));
        inv.setItem(SLOT_END, item(Material.END_STONE,
                messages.get("warps.end"), messages.get("warps.end-lore")));
        inv.setItem(SLOT_WILD, item(Material.COMPASS,
                messages.get("warps.wild"), messages.get("warps.wild-lore")));

        inv.setItem(SLOT_BACK, item(Material.ARROW,
                messages.get("warps.back"), messages.get("warps.back-lore")));

        player.openInventory(inv);
    }

    @Override
    public void onClick(Player player, int slot, InventoryClickEvent event) {
        String cmd = null;
        switch (slot) {
            case SLOT_SPAWN:  cmd = "spawn"; break;
            case SLOT_SHOP:   cmd = "warp shop"; break;
            case SLOT_ARENA:  cmd = "warp arena"; break;
            case SLOT_FARM:   cmd = "warp farm"; break;
            case SLOT_NETHER: cmd = "warp nether"; break;
            case SLOT_END:    cmd = "warp end"; break;
            case SLOT_WILD:   cmd = "rtp"; break;
            case SLOT_BACK:
                mainMenu.open(player);
                return;
            default:
                return;
        }
        if (cmd != null) {
            player.closeInventory();
            plugin.executeBypassedCommand(player, cmd);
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
