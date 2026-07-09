package ru.limyworld.townhelper.gui;

import com.palmergames.bukkit.towny.TownyAPI;
import com.palmergames.bukkit.towny.object.Resident;
import com.palmergames.bukkit.towny.object.Town;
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
 * Towny Advanced integration menu.
 * Redesigned to 54 slots (6 rows), dark style.
 */
public class TownyMenu implements GuiPage {

    private final LimyTownHelper plugin;
    private final Messages messages;
    private final MainMenu mainMenu;
    private final ChatInputCollector chatInput;
    private final String title = "§9Управление Городом";
    private final String settingsTitle = "§cНастройки Города";

    public TownyMenu(LimyTownHelper plugin, Messages messages, ChatInputCollector chatInput, MainMenu mainMenu) {
        this.plugin = plugin;
        this.messages = messages;
        this.chatInput = chatInput;
        this.mainMenu = mainMenu;
    }

    @Override
    public String getTitle() {
        return title;
    }

    public String getSettingsTitle() {
        return settingsTitle;
    }

    @Override
    public void open(Player player) {
        if (Bukkit.getPluginManager().getPlugin("Towny") == null) {
            player.sendMessage("§cДля работы меню необходим плагин Towny!");
            return;
        }

        Resident resident = TownyAPI.getInstance().getResident(player);
        if (resident == null || !resident.hasTown()) {
            openNoTownMenu(player);
            return;
        }

        Town town = TownyAPI.getInstance().getResidentTownOrNull(resident);
        openTownMainMenu(player, town);
    }

    private void openNoTownMenu(Player player) {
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

        inv.setItem(20, createItem(Material.GOLD_BLOCK, "§a§lСоздать город",
                "§7Нажмите для создания собственного города!\n§fСтоимость: §e/t new <название>\n§f(Задайте команду в чате)"));
        inv.setItem(24, createItem(Material.PAPER, "§e§lСписок городов",
                "§7Просмотреть все существующие города.\n§aНажмите для отображения списка"));
        inv.setItem(45, createItem(Material.ARROW, "§cНазад", "§7Вернуться в главное меню"));

        player.openInventory(inv);
    }

    private void openTownMainMenu(Player player, Town town) {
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

        inv.setItem(20, createItem(Material.BEACON, "§b§lТелепорт в город", "§7Переместиться на спавн города.\n§aНажмите для телепортации"));
        inv.setItem(21, createItem(Material.GOLD_INGOT, "§e§lКазна города",
                "§7Баланс: §a" + Math.round(town.getAccount().getHoldingBalance()) + " ₽" +
                "\n\n§aЛКМ: Внести средства в казну\n§cПКМ: Снять средства из казны"));
        inv.setItem(22, createItem(Material.WRITABLE_BOOK, "§6§lУправление жителями",
                "§7Управление жителями города.\n\n§aЛКМ: Пригласить нового жителя\n§cПКМ: Выгнать жителя"));
        inv.setItem(23, createItem(Material.COMPARATOR, "§c§lНастройки города", "§7Управление PvP, взрывами и мобами.\n§aНажмите для настройки"));
        inv.setItem(24, createItem(Material.GOLDEN_HELMET, "§e§lЗвания жителей",
                "§7Управление правами жителей.\n\n§aЛКМ: Назначить помощником\n§cПКМ: Назначить казначеем"));
        inv.setItem(25, createItem(Material.BARRIER, "§c§lПокинуть город", "§cВыйти из состава города.\n§7Потребуется подтверждение."));

        inv.setItem(45, createItem(Material.ARROW, "§cНазад", "§7Вернуться в главное меню"));

        player.openInventory(inv);
    }

    public void openSettingsMenu(Player player, Town town) {
        Inventory inv = Bukkit.createInventory(null, 54, settingsTitle);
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

        inv.setItem(20, createItem(Material.DIAMOND_SWORD, "§cPvP режим", "§7Статус: " + (town.isPVP() ? "§aВключен" : "§cВыключен") + "\n§eНажмите для переключения"));
        inv.setItem(21, createItem(Material.FLINT_AND_STEEL, "§6Распространение огня", "§7Статус: " + (town.isFire() ? "§aВключено" : "§cВыключено") + "\n§eНажмите для переключения"));
        inv.setItem(22, createItem(Material.TNT, "§cВзрывы", "§7Статус: " + (town.isExplosion() ? "§aВключены" : "§cВыключены") + "\n§eНажмите для переключения"));
        inv.setItem(23, createItem(Material.SPAWNER, "§aСпавн мобов", "§7Статус: " + (town.hasMobs() ? "§aВключен" : "§cВыключен") + "\n§eНажмите для переключения"));
        inv.setItem(24, createItem(Material.OAK_DOOR, "§bПубличность города", "§7Статус: " + (town.isPublic() ? "§aОткрытый" : "§cЗакрытый") + "\n§eНажмите для переключения (свободный вход)"));
        inv.setItem(25, createItem(Material.PAPER, "§eУстановить налоги", "§7Текущий налог: §e" + Math.round(town.getTaxes()) + " ₽\n§aНажмите, чтобы задать налог"));

        inv.setItem(45, createItem(Material.ARROW, "§cНазад", "§7Вернуться к меню города"));

        player.openInventory(inv);
    }

    @Override
    public void onClick(Player player, int slot, InventoryClickEvent event) {
        String inventoryTitle = event.getView().getTitle();

        if (inventoryTitle.equals(title)) {
            handleMainMenuClick(player, slot, event);
        } else if (inventoryTitle.equals(settingsTitle)) {
            handleSettingsMenuClick(player, slot, event);
        }
    }

    private void handleMainMenuClick(Player player, int slot, InventoryClickEvent event) {
        if (slot == 45) {
            mainMenu.open(player);
            return;
        }

        Resident resident = TownyAPI.getInstance().getResident(player);
        if (resident == null) return;

        if (!resident.hasTown()) {
            if (slot == 20) {
                player.closeInventory();
                player.sendMessage("§e[Towny] §fИспользуйте команду: §a/t new <название> §fдля создания города.");
            } else if (slot == 24) {
                player.closeInventory();
                player.performCommand("t list");
            }
            return;
        }

        Town town = TownyAPI.getInstance().getResidentTownOrNull(resident);
        switch (slot) {
            case 20:
                player.closeInventory();
                player.performCommand("t spawn");
                break;
            case 21:
                if (event.isLeftClick()) {
                    chatInput.awaitInput(player, "§e[Towny] Введите сумму для внесения в казну города:", amountStr -> {
                        try {
                            double amount = Double.parseDouble(amountStr);
                            player.performCommand("t deposit " + amount);
                        } catch (NumberFormatException e) {
                            player.sendMessage("§cНеверный формат суммы.");
                        }
                    });
                } else {
                    chatInput.awaitInput(player, "§e[Towny] Введите сумму для снятия из казны города:", amountStr -> {
                        try {
                            double amount = Double.parseDouble(amountStr);
                            player.performCommand("t withdraw " + amount);
                        } catch (NumberFormatException e) {
                            player.sendMessage("§cНеверный формат суммы.");
                        }
                    });
                }
                break;
            case 22:
                if (event.isLeftClick()) {
                    chatInput.awaitInput(player, "§e[Towny] Введите никнейм игрока для приглашения в город:", nickname -> {
                        player.performCommand("t add " + nickname);
                    });
                } else {
                    chatInput.awaitInput(player, "§e[Towny] Введите никнейм жителя для исключения из города:", nickname -> {
                        player.performCommand("t kick " + nickname);
                    });
                }
                break;
            case 23:
                openSettingsMenu(player, town);
                break;
            case 24:
                if (event.isLeftClick()) {
                    chatInput.awaitInput(player, "§e[Towny] Введите никнейм жителя для назначения Помощником:", nickname -> {
                        player.performCommand("t rank add " + nickname + " assistant");
                    });
                } else {
                    chatInput.awaitInput(player, "§e[Towny] Введите никнейм жителя для назначения Казначеем:", nickname -> {
                        player.performCommand("t rank add " + nickname + " helper");
                    });
                }
                break;
            case 25:
                plugin.getConfirmationMenu().open(player, "Вы действительно хотите покинуть город?",
                        () -> {
                            player.performCommand("t leave");
                        },
                        () -> open(player)
                );
                break;
        }
    }

    private void handleSettingsMenuClick(Player player, int slot, InventoryClickEvent event) {
        Resident resident = TownyAPI.getInstance().getResident(player);
        if (resident == null || !resident.hasTown()) {
            player.closeInventory();
            return;
        }

        Town town = TownyAPI.getInstance().getResidentTownOrNull(resident);
        if (slot == 45) {
            open(player);
            return;
        }

        boolean toggled = false;
        switch (slot) {
            case 20:
                player.performCommand("t toggle pvp");
                toggled = true;
                break;
            case 21:
                player.performCommand("t toggle fire");
                toggled = true;
                break;
            case 22:
                player.performCommand("t toggle explosion");
                toggled = true;
                break;
            case 23:
                player.performCommand("t toggle mobs");
                toggled = true;
                break;
            case 24:
                player.performCommand("t toggle public");
                toggled = true;
                break;
            case 25:
                chatInput.awaitInput(player, "§e[Towny] Введите сумму ежедневного налога для жителей города:", taxStr -> {
                    try {
                        double tax = Double.parseDouble(taxStr);
                        player.performCommand("t set taxes " + tax);
                    } catch (NumberFormatException e) {
                        player.sendMessage("§cНеверный формат налога.");
                    }
                });
                break;
        }

        if (toggled) {
            Bukkit.getScheduler().runTaskLater(plugin, () -> {
                if (player.getOpenInventory().getTitle().equals(settingsTitle)) {
                    openSettingsMenu(player, town);
                }
            }, 2L);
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
