package ru.limyworld.townhelper.gui;

import org.bukkit.Material;
import org.bukkit.entity.Player;
import org.bukkit.event.inventory.InventoryClickEvent;
import org.bukkit.inventory.Inventory;
import org.bukkit.inventory.ItemStack;
import org.bukkit.inventory.meta.ItemMeta;
import ru.limyworld.townhelper.LimyTownHelper;

import java.util.Arrays;
import java.util.Random;

/**
 * Skin management menu.
 * Redesigned to 54 slots (6 rows), dark style.
 * Uses standard items (no player heads) for skins gallery.
 */
public class SkinsMenu implements GuiPage {

    private final LimyTownHelper plugin;
    private final Messages messages;
    private final MainMenu mainMenu;
    private final ChatInputCollector chatInput;
    private final String title = "§dСмена Скина (Skins)";
    private final Random random = new Random();

    private final String[] randomSkins = {
            "Notch", "Herobrine", "Dream", "Technoblade", "Grian", "MumboJumbo", "Steve", "Alex", "Jeb_", "Dinnerbone"
    };

    private static final int SLOT_BACK = 45; // Bottom left corner

    public SkinsMenu(LimyTownHelper plugin, Messages messages, ChatInputCollector chatInput, MainMenu mainMenu) {
        this.plugin = plugin;
        this.messages = messages;
        this.chatInput = chatInput;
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

        // Main controls (Row 2)
        inv.setItem(20, createItem(Material.NAME_TAG, "§e§lУстановить скин по нику", "§7Установить скин любого игрока.\n§aНажмите, чтобы ввести ник в чат"));
        inv.setItem(21, createItem(Material.COMPASS, "§b§lСлучайный скин", "§7Установить случайный скин из списка.\n§aНажмите для выбора"));
        inv.setItem(22, createItem(Material.BARRIER, "§c§lСбросить скин", "§7Вернуть ваш стандартный скин.\n§aНажмите для сброса"));
        inv.setItem(23, createItem(Material.CLOCK, "§a§lОбновить скин", "§7Обновить текущий скин в кэше.\n§aНажмите для обновления"));

        // Predefined skins gallery (Row 3, using Helmets instead of Player Heads)
        inv.setItem(29, createItem(Material.LEATHER_HELMET, "§6Скин: Notch", "§7Создатель Minecraft.\n§aНажмите для выбора"));
        inv.setItem(30, createItem(Material.CHAINMAIL_HELMET, "§cСкин: Herobrine", "§7Мистический персонаж.\n§aНажмите для выбора"));
        inv.setItem(31, createItem(Material.IRON_HELMET, "§aСкин: Dream", "§7Популярный спидраннер.\n§aНажмите для выбора"));
        inv.setItem(32, createItem(Material.GOLDEN_HELMET, "§dСкин: Technoblade", "§7Легенда PvP.\n§aНажмите для выбора"));
        inv.setItem(33, createItem(Material.DIAMOND_HELMET, "§bСкин: Dinnerbone", "§7Перевернутый скин.\n§aНажмите для выбора"));
        inv.setItem(34, createItem(Material.NETHERITE_HELMET, "§eСкин: Jeb_", "§7Ведущий разработчик.\n§aНажмите для выбора"));

        // Back button on border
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
                chatInput.awaitInput(player, "§e[Skins] Введите никнейм скина, который вы хотите установить:", nickname -> {
                    if (nickname == null || !nickname.matches("^[a-zA-Z0-9_]{3,16}$")) {
                        player.sendMessage("§cОшибка: Некорректный формат никнейма! Никнейм должен состоять из 3-16 буквенно-цифровых символов или подчеркивания.");
                        return;
                    }
                    player.performCommand("skin " + nickname);
                });
                break;
            case 21:
                String randomNick = randomSkins[random.nextInt(randomSkins.length)];
                player.closeInventory();
                player.performCommand("skin " + randomNick);
                player.sendMessage("§a[Skins] §fВам установлен случайный скин: §e" + randomNick);
                break;
            case 22:
                player.closeInventory();
                player.performCommand("skin clear");
                player.sendMessage("§a[Skins] §fВаш скин был успешно сброшен.");
                break;
            case 23:
                player.closeInventory();
                player.performCommand("skin update");
                player.sendMessage("§a[Skins] §fВаш скин был успешно обновлен.");
                break;
            // Predefined skins
            case 29:
                player.closeInventory();
                player.performCommand("skin Notch");
                break;
            case 30:
                player.closeInventory();
                player.performCommand("skin Herobrine");
                break;
            case 31:
                player.closeInventory();
                player.performCommand("skin Dream");
                break;
            case 32:
                player.closeInventory();
                player.performCommand("skin Technoblade");
                break;
            case 33:
                player.closeInventory();
                player.performCommand("skin Dinnerbone");
                break;
            case 34:
                player.closeInventory();
                player.performCommand("skin Jeb_");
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
