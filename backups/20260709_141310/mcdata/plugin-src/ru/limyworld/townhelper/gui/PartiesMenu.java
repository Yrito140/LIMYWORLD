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
 * Party management menu.
 * Redesigned to 54 slots (6 rows), dark style.
 * Uses standard items (no player heads).
 */
public class PartiesMenu implements GuiPage {

    private final LimyTownHelper plugin;
    private final Messages messages;
    private final MainMenu mainMenu;
    private final ChatInputCollector chatInput;
    private final String title = "§aУправление Группой (Party)";

    private static final int SLOT_BACK = 45; // Bottom left corner

    public PartiesMenu(LimyTownHelper plugin, Messages messages, ChatInputCollector chatInput, MainMenu mainMenu) {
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

        inv.setItem(20, createItem(Material.FIREWORK_STAR, "§a§lСоздать группу", "§7Создать новую пати-группу.\n§aНажмите для выполнения /party create"));
        inv.setItem(21, createItem(Material.NAME_TAG, "§e§lПригласить друга", "§7Пригласить игрока в пати.\n§aНажмите для ввода ника"));
        inv.setItem(22, createItem(Material.IRON_BOOTS, "§c§lВыйти из группы", "§7Покинуть текущую группу.\n§aНажмите для выполнения /party leave"));
        inv.setItem(23, createItem(Material.PAPER, "§b§lЧат группы", "§7Переключить канал чата на пати.\n§aНажмите для выполнения /party chat"));
        inv.setItem(24, createItem(Material.TNT, "§c§lРаспустить группу", "§7Полностью удалить пати (только лидер).\n§aНажмите для выполнения /party disband"));
        inv.setItem(25, createItem(Material.WRITTEN_BOOK, "§6§lИсключить игрока", "§7Удалить участника из пати.\n§aНажмите для ввода ника"));
        inv.setItem(26, createItem(Material.ENCHANTED_BOOK, "§e§lПринять приглашение", "§7Вступить в группу, если вас пригласили.\n§aНажмите для выполнения /party accept"));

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
                player.performCommand("party create");
                break;
            case 21:
                chatInput.awaitInput(player, "§e[Party] Введите никнейм игрока для приглашения:", nickname -> {
                    player.performCommand("party invite " + nickname);
                });
                break;
            case 22:
                player.closeInventory();
                player.performCommand("party leave");
                break;
            case 23:
                player.closeInventory();
                player.performCommand("party chat");
                break;
            case 24:
                plugin.getConfirmationMenu().open(player, "Вы действительно хотите распустить группу?",
                        () -> {
                            player.performCommand("party disband");
                        },
                        () -> open(player)
                );
                break;
            case 25:
                chatInput.awaitInput(player, "§e[Party] Введите никнейм игрока для исключения:", nickname -> {
                    player.performCommand("party kick " + nickname);
                });
                break;
            case 26:
                player.closeInventory();
                player.performCommand("party accept");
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
