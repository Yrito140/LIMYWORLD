package ru.limyworld.townhelper.gui;

import org.bukkit.Bukkit;
import org.bukkit.Material;
import org.bukkit.World;
import org.bukkit.entity.Entity;
import org.bukkit.entity.Player;
import org.bukkit.event.inventory.InventoryClickEvent;
import org.bukkit.inventory.Inventory;
import org.bukkit.inventory.ItemStack;
import org.bukkit.inventory.meta.ItemMeta;
import org.bukkit.scheduler.BukkitRunnable;
import ru.limyworld.townhelper.LimyTownHelper;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Redesigned Admin Menu (54 slots, dark theme) with target player management,
 * gamesmode switches, vanish, god, CoreProtect inspector, world control (mobs/drops),
 * weather/time settings, admin kits, and database logging.
 */
public class AdminMenu implements GuiPage {

    private static final int SLOT_SURVIVAL   = 10;
    private static final int SLOT_CREATIVE   = 11;
    private static final int SLOT_SPECTATOR  = 12;
    private static final int SLOT_VANISH     = 13;
    private static final int SLOT_GOD        = 14;
    private static final int SLOT_CO_I       = 15;
    private static final int SLOT_KIT_ADMIN  = 16;

    private static final int SLOT_MOB_CLEAR  = 20;
    private static final int SLOT_DROP_CLEAR = 21;
    private static final int SLOT_WEATHER_SUN = 22;
    private static final int SLOT_WEATHER_RAIN = 23;
    private static final int SLOT_TIME_DAY   = 24;
    private static final int SLOT_TIME_NIGHT = 25;

    private static final int SLOT_RELOAD     = 29;

    private static final int SLOT_TARGET_SELECT = 31;
    private static final int SLOT_TARGET_TELEPORT = 33;
    private static final int SLOT_TARGET_INV     = 34;
    private static final int SLOT_TARGET_ENDER   = 35;
    private static final int SLOT_TARGET_PUNISH  = 38;
    private static final int SLOT_TARGET_MONEY   = 39;
    private static final int SLOT_TARGET_CLEAR   = 40;

    private static final int SLOT_BACK       = 45;

    private final LimyTownHelper plugin;
    private final Messages messages;
    private final ChatInputCollector chatInput;
    private final MainMenu mainMenu;
    private final String title;

    // Track the target player selected by each administrator
    private final Map<UUID, String> targets = new ConcurrentHashMap<>();

    public AdminMenu(LimyTownHelper plugin, Messages messages, ChatInputCollector chatInput, MainMenu mainMenu) {
        this.plugin = plugin;
        this.messages = messages;
        this.chatInput = chatInput;
        this.mainMenu = mainMenu;
        this.title = "§8Панель Администратора";
    }

    @Override
    public String getTitle() {
        return title;
    }

    @Override
    public void open(Player player) {
        if (!player.hasPermission("limyworld.admin")) {
            player.sendMessage("§c" + messages.get("messages.no-permission"));
            return;
        }

        Inventory inv = Bukkit.createInventory(null, 54, title);

        // Borders and internal fillers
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

        // Action items (centered rows)
        inv.setItem(SLOT_SURVIVAL, item(Material.SHIELD, "§a§lРежим Выживания", "§7Перейти в режим выживания.\n§7Устанавливает /gamemode survival."));
        inv.setItem(SLOT_CREATIVE, item(Material.GOLDEN_AXE, "§a§lРежим Креатива", "§7Перейти в творческий режим.\n§7Устанавливает /gamemode creative."));
        inv.setItem(SLOT_SPECTATOR, item(Material.ENDER_EYE, "§a§lРежим Наблюдателя", "§7Перейти в режим спектатора.\n§7Устанавливает /gamemode spectator."));
        inv.setItem(SLOT_VANISH, item(Material.PHANTOM_MEMBRANE, "§a§lРежим Невидимки", "§7Переключить невидимость.\n§7Запускает команду /vanish."));
        inv.setItem(SLOT_GOD, item(Material.GOLDEN_APPLE, "§a§lРежим Бога (God)", "§7Переключить бессмертие.\n§7Запускает команду /god."));
        inv.setItem(SLOT_CO_I, item(Material.SPYGLASS, "§a§lИнспектор CoreProtect", "§7Включить инспекцию блоков.\n§7Запускает команду /co i."));
        inv.setItem(SLOT_KIT_ADMIN, item(Material.NETHERITE_CHESTPLATE, "§a§lВыдать Админ-Кит", "§7Получить комплект предметов.\n§7Запускает команду /kit admin."));

        inv.setItem(SLOT_MOB_CLEAR, item(Material.ROTTEN_FLESH, "§c§lОчистить монстров", "§7Удалить всех враждебных мобов.\n§cТребуется подтверждение."));
        inv.setItem(SLOT_DROP_CLEAR, item(Material.HOPPER, "§c§lОчистить дроп", "§7Удалить все предметы с земли.\n§cТребуется подтверждение."));
        inv.setItem(SLOT_WEATHER_SUN, item(Material.SUNFLOWER, "§a§lЯсная погода", "§7Установить ясную погоду.\n§7Влияет на текущий мир."));
        inv.setItem(SLOT_WEATHER_RAIN, item(Material.WATER_BUCKET, "§a§lДождливая погода", "§7Установить дождь.\n§7Влияет на текущий мир."));
        inv.setItem(SLOT_TIME_DAY, item(Material.CLOCK, "§a§lУстановить День", "§7Установить время на утро.\n§7Влияет на текущий мир."));
        inv.setItem(SLOT_TIME_NIGHT, item(Material.COAL, "§a§lУстановить Ночь", "§7Установить время на ночь.\n§7Влияет на текущий мир."));

        inv.setItem(SLOT_RELOAD, item(Material.COMMAND_BLOCK, "§c§lПерезагрузить плагин", "§7Перезагрузить файлы конфигурации.\n§7Обновляет кэш настроек."));

        // Target Specific Actions
        String targetName = targets.get(player.getUniqueId());
        if (targetName == null) {
            inv.setItem(SLOT_TARGET_SELECT, item(Material.NAME_TAG, "§b§lВыбрать цель", "§7Выберите игрока для применения\n§7административных функций."));
        } else {
            inv.setItem(SLOT_TARGET_SELECT, item(Material.NAME_TAG, "§a§lЦель: §e§l" + targetName, "§7Игрок выбран в качестве цели.\n§cНажмите, чтобы сбросить цель."));
            inv.setItem(SLOT_TARGET_TELEPORT, item(Material.FEATHER, "§a§lТелепортироваться", "§7Переместиться к игроку §e" + targetName + "§7."));
            inv.setItem(SLOT_TARGET_INV, item(Material.CHEST, "§a§lИнвентарь игрока", "§7Открыть инвентарь игрока §e" + targetName + "§7."));
            inv.setItem(SLOT_TARGET_ENDER, item(Material.ENDER_CHEST, "§a§lЭндер-сундук", "§7Открыть эндер-сундук игрока §e" + targetName + "§7."));
            inv.setItem(SLOT_TARGET_PUNISH, item(Material.BARRIER, "§c§lНаказать игрока", "§7Открыть панель наказаний для\n§7игрока §e" + targetName + "§7."));
            inv.setItem(SLOT_TARGET_MONEY, item(Material.EMERALD, "§a§lУправление балансом", "§7Выдать или забрать монеты у\n§7игрока §e" + targetName + "§7."));
            inv.setItem(SLOT_TARGET_CLEAR, item(Material.SHEARS, "§c§lСбросить цель", "§7Очистить выбранную цель."));
        }

        // Back button on border (slot 45)
        inv.setItem(SLOT_BACK, item(Material.ARROW, "§cНазад", "§7Вернуться в главное меню"));

        player.openInventory(inv);
    }

    @Override
    public void onClick(Player player, int slot, InventoryClickEvent event) {
        if (!player.hasPermission("limyworld.admin")) {
            player.closeInventory();
            return;
        }

        String invTitle = event.getView().getTitle();
        if (invTitle.equals("§8Выбор цели (Игроки)")) {
            handlePlayerListClick(player, slot, event);
            return;
        }

        UUID adminUuid = player.getUniqueId();
        String targetName = targets.get(adminUuid);

        switch (slot) {
            case SLOT_SURVIVAL:
                player.setGameMode(org.bukkit.GameMode.SURVIVAL);
                player.sendMessage("§a[Admin] §fРежим игры изменен на §eВыживание§f.");
                logAdminAsync(player.getName(), "GAMEMODE", player.getName(), "Set gamemode survival");
                break;
            case SLOT_CREATIVE:
                player.setGameMode(org.bukkit.GameMode.CREATIVE);
                player.sendMessage("§a[Admin] §fРежим игры изменен на §eТворческий§f.");
                logAdminAsync(player.getName(), "GAMEMODE", player.getName(), "Set gamemode creative");
                break;
            case SLOT_SPECTATOR:
                player.setGameMode(org.bukkit.GameMode.SPECTATOR);
                player.sendMessage("§a[Admin] §fРежим игры изменен на §eНаблюдатель§f.");
                logAdminAsync(player.getName(), "GAMEMODE", player.getName(), "Set gamemode spectator");
                break;
            case SLOT_VANISH:
                player.performCommand("vanish");
                logAdminAsync(player.getName(), "VANISH", player.getName(), "Toggled vanish");
                break;
            case SLOT_GOD:
                player.performCommand("god");
                logAdminAsync(player.getName(), "GOD", player.getName(), "Toggled god mode");
                break;
            case SLOT_CO_I:
                player.performCommand("co i");
                break;
            case SLOT_KIT_ADMIN:
                player.performCommand("kit admin");
                logAdminAsync(player.getName(), "KIT", player.getName(), "Claimed admin kit");
                break;

            case SLOT_MOB_CLEAR:
                plugin.getConfirmationMenu().open(player, "Удалить всех враждебных мобов в мирах?",
                        () -> {
                            clearHostiles();
                            logAdminAsync(player.getName(), "CLEAR_MOBS", null, "Cleared hostile mobs");
                            open(player);
                        },
                        () -> open(player)
                );
                break;
            case SLOT_DROP_CLEAR:
                plugin.getConfirmationMenu().open(player, "Удалить все лежащие на земле предметы?",
                        () -> {
                            clearDrops();
                            logAdminAsync(player.getName(), "CLEAR_DROPS", null, "Cleared ground drops");
                            open(player);
                        },
                        () -> open(player)
                );
                break;
            case SLOT_WEATHER_SUN:
                player.getWorld().setStorm(false);
                player.sendMessage("§a[Admin] §fУстановлена ясная погода в мире §e" + player.getWorld().getName());
                logAdminAsync(player.getName(), "WEATHER", null, "Set weather clear in " + player.getWorld().getName());
                break;
            case SLOT_WEATHER_RAIN:
                player.getWorld().setStorm(true);
                player.sendMessage("§a[Admin] §fУстановлена дождливая погода в мире §e" + player.getWorld().getName());
                logAdminAsync(player.getName(), "WEATHER", null, "Set weather storm in " + player.getWorld().getName());
                break;
            case SLOT_TIME_DAY:
                player.getWorld().setTime(1000);
                player.sendMessage("§a[Admin] §fУстановлено время День в мире §e" + player.getWorld().getName());
                logAdminAsync(player.getName(), "TIME", null, "Set time day in " + player.getWorld().getName());
                break;
            case SLOT_TIME_NIGHT:
                player.getWorld().setTime(13000);
                player.sendMessage("§a[Admin] §fУстановлено время Ночь в мире §e" + player.getWorld().getName());
                logAdminAsync(player.getName(), "TIME", null, "Set time night in " + player.getWorld().getName());
                break;

            case SLOT_RELOAD:
                plugin.getConfirmationMenu().open(player, "Перезагрузить конфигурацию плагина?",
                        () -> {
                            plugin.reloadConfig();
                            player.sendMessage("§a[Admin] Конфигурация успешно перезагружена.");
                            logAdminAsync(player.getName(), "RELOAD", null, "Reloaded plugin configuration");
                            open(player);
                        },
                        () -> open(player)
                );
                break;

            case SLOT_TARGET_SELECT:
                if (targetName == null) {
                    openPlayerListMenu(player);
                } else {
                    targets.remove(adminUuid);
                    open(player);
                }
                break;
            case SLOT_TARGET_TELEPORT:
                if (targetName != null) {
                    Player target = Bukkit.getPlayer(targetName);
                    if (target != null) {
                        player.teleport(target);
                        player.sendMessage("§a[Admin] §fВы телепортировались к §e" + targetName);
                        logAdminAsync(player.getName(), "TELEPORT", targetName, "Teleported to player");
                    } else {
                        player.sendMessage("§cИгрок оффлайн.");
                    }
                }
                break;
            case SLOT_TARGET_INV:
                if (targetName != null) {
                    player.closeInventory();
                    player.performCommand("openinv " + targetName);
                    logAdminAsync(player.getName(), "OPENINV", targetName, "Opened player inventory");
                }
                break;
            case SLOT_TARGET_ENDER:
                if (targetName != null) {
                    player.closeInventory();
                    player.performCommand("openender " + targetName);
                    logAdminAsync(player.getName(), "OPENENDER", targetName, "Opened player ender chest");
                }
                break;
            case SLOT_TARGET_PUNISH:
                if (targetName != null) {
                    plugin.getPunishMenu().open(player, targetName);
                }
                break;
            case SLOT_TARGET_MONEY:
                if (targetName != null) {
                    player.closeInventory();
                    chatInput.awaitInput(player, "§e[Admin] Введите операцию и сумму (например, §agive 1000§e или §atake 500§e):",
                            input -> {
                                String[] parts = input.trim().split("\\s+");
                                if (parts.length < 2) {
                                    player.sendMessage("§cИспользование: <give|take|set> <сумма>");
                                    return;
                                }
                                String action = parts[0].toLowerCase();
                                String amountStr = parts[1];
                                if (!action.matches("^(give|take|set)$")) {
                                    player.sendMessage("§cНекорректная операция! Используйте: give, take или set");
                                    return;
                                }
                                double amount;
                                try {
                                    amount = Double.parseDouble(amountStr);
                                    if (amount < 0 || Double.isNaN(amount) || Double.isInfinite(amount)) {
                                        player.sendMessage("§cНекорректная сумма.");
                                        return;
                                    }
                                } catch (NumberFormatException e) {
                                    player.sendMessage("§cСумма должна быть числом.");
                                    return;
                                }

                                String cmd = "eco " + action + " " + targetName + " " + Math.round(amount);
                                Bukkit.dispatchCommand(Bukkit.getConsoleSender(), cmd);
                                player.sendMessage("§a[Admin] Выполнено: §f" + cmd);
                                logAdminAsync(player.getName(), "ECONOMY", targetName, action.toUpperCase() + " " + Math.round(amount) + " coins");
                            }
                    );
                }
                break;
            case SLOT_TARGET_CLEAR:
                targets.remove(adminUuid);
                open(player);
                break;

            case SLOT_BACK:
                mainMenu.open(player);
                break;
        }
    }

    public void openPlayerListMenu(Player player) {
        Inventory inv = Bukkit.createInventory(null, 54, "§8Выбор цели (Игроки)");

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

        int[] slots = {
                10, 11, 12, 13, 14, 15, 16,
                19, 20, 21, 22, 23, 24, 25,
                28, 29, 30, 31, 32, 33, 34,
                37, 38, 39, 40, 41, 42, 43
        };

        int idx = 0;
        for (Player online : Bukkit.getOnlinePlayers()) {
            if (idx >= slots.length) break;
            inv.setItem(slots[idx++], item(Material.PAPER, "§a" + online.getName(), "§7Нажмите для выбора цели."));
        }

        inv.setItem(45, item(Material.ARROW, "§cНазад", "§7Вернуться в админ меню"));
        player.openInventory(inv);
    }

    private void handlePlayerListClick(Player player, int slot, InventoryClickEvent event) {
        if (slot == 45) {
            open(player);
            return;
        }
        ItemStack item = event.getCurrentItem();
        if (item == null || item.getType() != Material.PAPER) return;

        String name = item.getItemMeta().getDisplayName().substring(2); // strip §a
        targets.put(player.getUniqueId(), name);
        player.sendMessage("§a[Admin] §fВы выбрали цель: §e" + name);
        open(player);
    }

    private void clearHostiles() {
        clearEntitiesByClass("враждебных мобов", org.bukkit.entity.Monster.class);
    }

    private void clearDrops() {
        clearEntitiesByClass("лежащих предметов", org.bukkit.entity.Item.class);
    }

    private void clearEntitiesByClass(String label, Class<? extends Entity>... classes) {
        List<Entity> toRemove = new ArrayList<>();
        for (World world : Bukkit.getWorlds()) {
            for (Class<? extends Entity> clazz : classes) {
                toRemove.addAll(world.getEntitiesByClass(clazz));
            }
        }
        final int total = toRemove.size();
        new BukkitRunnable() {
            int index = 0;
            @Override
            public void run() {
                int count = 0;
                while (index < toRemove.size() && count < 100) {
                    toRemove.get(index++).remove();
                    count++;
                }
                if (index >= toRemove.size()) {
                    cancel();
                    for (Player online : Bukkit.getOnlinePlayers()) {
                        if (online.hasPermission("limyworld.admin")) {
                            online.sendMessage("§8[§bAdmin§8] §fУспешно удалено §e" + total + " §f" + label + " во всех мирах.");
                        }
                    }
                }
            }
        }.runTaskTimer(plugin, 0L, 1L);
    }

    private void logAdminAsync(String admin, String action, String target, String details) {
        Bukkit.getScheduler().runTaskAsynchronously(plugin, () -> {
            try {
                plugin.getDbManager().logAdminAction(admin, action, target, details);
            } catch (Exception e) {
                plugin.getLogger().warning("Failed to log admin action " + action + " by " + admin + ": " + e.getMessage());
            }
        });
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
