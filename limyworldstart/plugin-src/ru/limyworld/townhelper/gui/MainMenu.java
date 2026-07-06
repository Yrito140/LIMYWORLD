package ru.limyworld.townhelper.gui;

import org.bukkit.Bukkit;
import org.bukkit.Material;
import org.bukkit.entity.Player;
import org.bukkit.event.inventory.InventoryClickEvent;
import org.bukkit.inventory.Inventory;
import org.bukkit.inventory.ItemStack;
import org.bukkit.inventory.meta.ItemMeta;
import org.bukkit.plugin.java.JavaPlugin;

import java.util.Arrays;

/**
 * The server-wide main menu opened via /menu.
 * Redesigned to 54 slots (6 rows), dark style.
 */
public class MainMenu implements GuiPage {

    private final JavaPlugin plugin;
    private final Messages messages;
    private final String title;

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

    // Slot assignments (54 slots)
    private static final int SLOT_PROFILE    = 20;
    private static final int SLOT_TOWNY      = 22;
    private static final int SLOT_SHOP       = 24;
    private static final int SLOT_WARPS      = 30;
    private static final int SLOT_ADMIN      = 32;
    private static final int SLOT_CLOSE      = 45; // Bottom left corner for consistency

    public MainMenu(JavaPlugin plugin, Messages messages) {
        this.plugin = plugin;
        this.messages = messages;
        this.title = "§8Главное Меню";
    }

    public void setSubMenus(ProfileMenu profileMenu, ShopMenu shopMenu,
                            EconomyMenu economyMenu, WarpsMenu warpsMenu, AdminMenu adminMenu,
                            DailyRewardsMenu dailyRewardsMenu, TownyMenu townyMenu,
                            PartiesMenu partiesMenu, SkinsMenu skinsMenu,
                            GSitMenu gSitMenu, RanksMenu ranksMenu) {
        this.profileMenu = profileMenu;
        this.shopMenu = shopMenu;
        this.economyMenu = economyMenu;
        this.warpsMenu = warpsMenu;
        this.adminMenu = adminMenu;
        this.dailyRewardsMenu = dailyRewardsMenu;
        this.townyMenu = townyMenu;
        this.partiesMenu = partiesMenu;
        this.skinsMenu = skinsMenu;
        this.gSitMenu = gSitMenu;
        this.ranksMenu = ranksMenu;
    }

    @Override
    public String getTitle() {
        return title;
    }

    @Override
    public void open(Player player) {
        Inventory inv = Bukkit.createInventory(null, 54, title);

        ItemStack border = createItem(Material.BLACK_STAINED_GLASS_PANE, " ", null);
        ItemStack internalFiller = createItem(Material.GRAY_STAINED_GLASS_PANE, " ", null);
        for (int i = 0; i < 54; i++) {
            int row = i / 9;
            int col = i % 9;
            if (row == 0 || row == 5 || col == 0 || col == 8) {
                inv.setItem(i, border);
            } else {
                inv.setItem(i, internalFiller);
            }
        }

        inv.setItem(SLOT_PROFILE, createItem(Material.COMPASS,
                "§a§lПрофиль",
                "§7Просмотр вашей статистики\n§7и управление аккаунтом.\n§eНажмите для открытия"));

        inv.setItem(SLOT_TOWNY, createItem(Material.GRASS_BLOCK,
                "§b§lГород",
                "§7Управление вашим городом\n§7и нацией.\n§eНажмите для открытия"));

        inv.setItem(SLOT_SHOP, createItem(Material.DIAMOND,
                "§a§lДонат",
                "§7Просмотр и покупка\n§7привилегий сервера.\n§eНажмите для открытия"));

        inv.setItem(SLOT_WARPS, createItem(Material.ENDER_PEARL,
                "§b§lТелепортация",
                "§7Быстрое перемещение\n§7на спавн и варпы.\n§eНажмите для открытия"));

        // Admin — only visible to players with permission
        if (player.hasPermission("limyworld.admin")) {
            inv.setItem(SLOT_ADMIN, createItem(Material.COMMAND_BLOCK,
                    "§c§lАдмин Панель",
                    "§7Управление сервером.\n§eНажмите для открытия"));
        }

        inv.setItem(SLOT_CLOSE, createItem(Material.BARRIER,
                "§cЗакрыть",
                "§7Закрыть игровое меню"));

        player.openInventory(inv);
    }

    @Override
    public void onClick(Player player, int slot, InventoryClickEvent event) {
        switch (slot) {
            case SLOT_PROFILE:
                if (profileMenu != null) profileMenu.open(player);
                break;
            case SLOT_TOWNY:
                if (townyMenu != null) townyMenu.open(player);
                break;
            case SLOT_SHOP:
                if (ranksMenu != null) ranksMenu.open(player);
                break;
            case SLOT_WARPS:
                if (warpsMenu != null) warpsMenu.open(player);
                break;
            case SLOT_ADMIN:
                if (!player.hasPermission("limyworld.admin")) {
                    player.sendMessage(messages.get("messages.no-permission"));
                    return;
                }
                if (adminMenu != null) adminMenu.open(player);
                break;
            case SLOT_CLOSE:
                player.closeInventory();
                break;
            default:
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
