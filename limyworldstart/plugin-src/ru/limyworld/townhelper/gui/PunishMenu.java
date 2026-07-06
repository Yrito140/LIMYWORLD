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
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Moderator GUI for penalizing players (bans, mutes, kicks).
 * Redesigned to 54 slots (6 rows), dark style.
 * Includes staff click confirmation.
 */
public class PunishMenu implements GuiPage {

    private final LimyTownHelper plugin;
    private final Messages messages;
    private final MainMenu mainMenu;
    private final ChatInputCollector chatInput;
    private final String title = "§cПанель Наказаний";

    private static final int SLOT_BACK = 45; // Bottom left corner

    // Map to track the target player for each moderator operating the menu
    private final Map<UUID, String> targets = new ConcurrentHashMap<>();

    public PunishMenu(LimyTownHelper plugin, Messages messages, MainMenu mainMenu, ChatInputCollector chatInput) {
        this.plugin = plugin;
        this.messages = messages;
        this.mainMenu = mainMenu;
        this.chatInput = chatInput;
    }

    @Override
    public String getTitle() {
        return title;
    }

    public void open(Player player, String targetName) {
        targets.put(player.getUniqueId(), targetName);
        open(player);
    }

    @Override
    public void open(Player player) {
        String targetName = targets.get(player.getUniqueId());
        if (targetName == null) {
            player.sendMessage("§cОшибка: Целевой игрок не выбран.");
            player.closeInventory();
            return;
        }

        Inventory inv = Bukkit.createInventory(null, 54, title);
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

        // Header info card (slot 20)
        inv.setItem(20, createItem(Material.PAPER, "§e§lИнформация о цели",
                "§7Игрок: §c" + targetName + "\n\n§7Выберите один из вариантов наказания ниже."));

        // Mute templates (slots 21-23)
        inv.setItem(21, createItem(Material.FEATHER, "§eМут: §a1 час",
                "§7Причина: §fФлуд / Спам / Капс\n\n§eНажмите для применения"));
        inv.setItem(22, createItem(Material.STRING, "§eМут: §624 часа",
                "§7Причина: §fОскорбление игроков / Мат\n\n§eНажмите для применения"));
        inv.setItem(23, createItem(Material.BOOK, "§eМут: §c7 дней",
                "§7Причина: §fНеадекватное поведение\n\n§eНажмите для применения"));

        // Kick template (slot 24)
        inv.setItem(24, createItem(Material.LEATHER_BOOTS, "§cКикнуть игрока",
                "§7Причина: §fНарушение правил сервера\n\n§eНажмите для применения"));

        // Ban templates (slots 29-31)
        inv.setItem(29, createItem(Material.STONE_SWORD, "§4Бан: §a1 день",
                "§7Причина: §fГриферство / Вредительство\n\n§eНажмите для применения"));
        inv.setItem(30, createItem(Material.IRON_SWORD, "§4Бан: §67 дней",
                "§7Причина: §fСерьезное нарушение правил\n\n§eНажмите для применения"));
        inv.setItem(31, createItem(Material.NETHERITE_SWORD, "§4Бан: §cНавсегда",
                "§7Причина: §fИспользование читов / Обход\n\n§eНажмите для применения"));

        // Custom action (slot 32)
        inv.setItem(32, createItem(Material.ANVIL, "§eСвое наказание",
                "§7Ввод причины и параметров вручную в чат.\n\n§eНажмите для ввода"));

        // Back button on border (slot 45)
        inv.setItem(SLOT_BACK, createItem(Material.ARROW, "§cНазад", "§7Вернуться в главное меню"));

        player.openInventory(inv);
    }

    @Override
    public void onClick(Player player, int slot, InventoryClickEvent event) {
        String targetName = targets.get(player.getUniqueId());
        if (targetName == null) {
            player.closeInventory();
            return;
        }

        if (slot == SLOT_BACK) {
            player.closeInventory();
            mainMenu.open(player);
            return;
        }

        String command = null;
        switch (slot) {
            case 21:
                command = "mute " + targetName + " 1h Флуд / спам / капс";
                break;
            case 22:
                command = "mute " + targetName + " 24h Оскорбление игроков / маты";
                break;
            case 23:
                command = "mute " + targetName + " 7d Неадекватное поведение / оскорбления";
                break;
            case 24:
                command = "kick " + targetName + " Нарушение правил сервера";
                break;
            case 29:
                command = "ban " + targetName + " 1d Временная блокировка: Гриферство";
                break;
            case 30:
                command = "ban " + targetName + " 7d Временная блокировка: Серьезное нарушение";
                break;
            case 31:
                command = "ban " + targetName + " Использование читов / Обход наказаний";
                break;
            case 32:
                player.closeInventory();
                chatInput.awaitInput(player, "§e[Наказания] Введите команду наказания (например: §amute 12h Спам§e):", input -> {
                    String finalCmd = input.replace("%target%", targetName);
                    plugin.getConfirmationMenu().open(player, "Применить команду: " + finalCmd + "?",
                            () -> {
                                player.performCommand(finalCmd);
                            },
                            () -> open(player)
                    );
                });
                return;
        }

        if (command != null) {
            final String finalCommand = command;
            plugin.getConfirmationMenu().open(player, "Вы уверены, что хотите наказать " + targetName + "?",
                    () -> {
                        player.closeInventory();
                        player.performCommand(finalCommand);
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
