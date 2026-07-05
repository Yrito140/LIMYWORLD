package ru.limyworld.townhelper.gui;

import org.bukkit.Bukkit;
import org.bukkit.Material;
import org.bukkit.entity.Player;
import org.bukkit.event.inventory.InventoryClickEvent;
import org.bukkit.inventory.Inventory;
import org.bukkit.inventory.ItemStack;
import org.bukkit.inventory.meta.ItemMeta;
import org.bukkit.inventory.meta.SkullMeta;
import org.bukkit.plugin.java.JavaPlugin;

import java.util.Arrays;
import java.util.List;

/**
 * The server-wide main menu opened via /menu.
 * Buttons are stubs that will be wired to sub-menus in later phases.
 */
public class MainMenu implements GuiPage {

    private final JavaPlugin plugin;
    private final Messages messages;
    private final String title;

    // Sub-menus set after construction (circular dependency with MainMenu)
    private ProfileMenu profileMenu;
    private ShopMenu shopMenu;
    private EconomyMenu economyMenu;
    private WarpsMenu warpsMenu;
    private AdminMenu adminMenu;

    // Slot assignments (6-row = 54 slots)
    private static final int SLOT_PROFILE    = 10;
    private static final int SLOT_SHOP       = 12;
    private static final int SLOT_CRATES     = 14;
    private static final int SLOT_PRIVILEGES = 16;
    private static final int SLOT_TOWNY      = 28;
    private static final int SLOT_ECONOMY    = 30;
    private static final int SLOT_WARPS      = 32;
    private static final int SLOT_SECURITY   = 34;
    private static final int SLOT_ADMIN      = 40;
    private static final int SLOT_CLOSE      = 49;

    public MainMenu(JavaPlugin plugin, Messages messages) {
        this.plugin = plugin;
        this.messages = messages;
        this.title = messages.get("menu.title");
    }

    /** Called after all sub-menus are constructed to break the circular dependency. */
    public void setSubMenus(ProfileMenu profileMenu, ShopMenu shopMenu,
                            EconomyMenu economyMenu, WarpsMenu warpsMenu, AdminMenu adminMenu) {
        this.profileMenu = profileMenu;
        this.shopMenu = shopMenu;
        this.economyMenu = economyMenu;
        this.warpsMenu = warpsMenu;
        this.adminMenu = adminMenu;
    }

    @Override
    public String getTitle() {
        return title;
    }

    @Override
    public void open(Player player) {
        Inventory inv = Bukkit.createInventory(null, 54, title);

        // Glass pane border
        ItemStack filler = createItem(Material.BLACK_STAINED_GLASS_PANE, " ", null);
        for (int i = 0; i < 54; i++) {
            inv.setItem(i, filler);
        }

        // Content slots
        inv.setItem(SLOT_PROFILE, createSkull(player,
                messages.get("menu.profile"),
                messages.get("menu.profile-lore")));

        inv.setItem(SLOT_SHOP, createItem(Material.CHEST,
                messages.get("menu.shop"),
                messages.get("menu.shop-lore")));

        inv.setItem(SLOT_CRATES, createItem(Material.TRIPWIRE_HOOK,
                messages.get("menu.crates"),
                messages.get("menu.crates-lore")));

        inv.setItem(SLOT_PRIVILEGES, createItem(Material.DIAMOND,
                messages.get("menu.privileges"),
                messages.get("menu.privileges-lore")));

        inv.setItem(SLOT_TOWNY, createItem(Material.GRASS_BLOCK,
                messages.get("menu.towny"),
                messages.get("menu.towny-lore")));

        inv.setItem(SLOT_ECONOMY, createItem(Material.GOLD_INGOT,
                messages.get("menu.economy"),
                messages.get("menu.economy-lore")));

        inv.setItem(SLOT_WARPS, createItem(Material.ENDER_PEARL,
                messages.get("menu.warps"),
                messages.get("menu.warps-lore")));

        inv.setItem(SLOT_SECURITY, createItem(Material.SHIELD,
                "§eБезопасность (2FA)",
                "§fЗащитите свой аккаунт!\n§fНажмите для привязки Telegram"));

        // Admin — only visible to players with permission
        if (player.hasPermission("limyworld.admin")) {
            inv.setItem(SLOT_ADMIN, createItem(Material.COMMAND_BLOCK,
                    messages.get("menu.admin"),
                    messages.get("menu.admin-lore")));
        }

        inv.setItem(SLOT_CLOSE, createItem(Material.BARRIER,
                messages.get("menu.close"),
                messages.get("menu.close-lore")));

        player.openInventory(inv);
    }

    @Override
    public void onClick(Player player, int slot, InventoryClickEvent event) {
        switch (slot) {
            case SLOT_PROFILE:
                if (profileMenu != null) profileMenu.open(player);
                break;
            case SLOT_SHOP:
            case SLOT_CRATES:
            case SLOT_PRIVILEGES:
                if (shopMenu != null) shopMenu.open(player);
                break;
            case SLOT_SECURITY:
                player.closeInventory();
                player.sendMessage("§e[Безопасность] §fЧтобы привязать аккаунт к Telegram, перейдите в бота §b@limyworld_bot§f и введите команду: §a/start");
                player.sendMessage("§fВаш ID для привязки: §b" + player.getUniqueId().toString());
                break;
            case SLOT_TOWNY:
                player.closeInventory();
                player.performCommand("tmenu");
                break;
            case SLOT_ECONOMY:
                if (economyMenu != null) economyMenu.open(player);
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

    // --- Item builders ---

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

    private ItemStack createSkull(Player player, String name, String lore) {
        ItemStack skull = new ItemStack(Material.PLAYER_HEAD);
        SkullMeta meta = (SkullMeta) skull.getItemMeta();
        if (meta != null) {
            meta.setOwningPlayer(player);
            meta.setDisplayName(name);
            if (lore != null) {
                meta.setLore(Arrays.asList(lore.split("\n")));
            }
            skull.setItemMeta(meta);
        }
        return skull;
    }
}
