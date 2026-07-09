package ru.limyworld.townhelper.gui;

import org.bukkit.Bukkit;
import org.bukkit.Material;
import org.bukkit.Sound;
import org.bukkit.entity.Player;
import org.bukkit.event.inventory.InventoryClickEvent;
import org.bukkit.inventory.Inventory;
import org.bukkit.inventory.ItemStack;
import org.bukkit.inventory.meta.ItemMeta;
import net.milkbowl.vault.economy.Economy;
import ru.limyworld.townhelper.LimyTownHelper;
import ru.limyworld.townhelper.DatabaseManager;

import java.util.Arrays;
import java.util.concurrent.TimeUnit;

/**
 * Daily rewards menu: 7 days login calendar.
 * Redesigned to 54 slots (6 rows), dark style.
 */
public class DailyRewardsMenu implements GuiPage {

    private final LimyTownHelper plugin;
    private final Messages messages;
    private final MainMenu mainMenu;
    private final String title = "§6Ежедневные Награды";

    private static final int SLOT_BACK = 45; // Bottom left corner

    public DailyRewardsMenu(LimyTownHelper plugin, Messages messages, MainMenu mainMenu) {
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

        DatabaseManager db = plugin.getDbManager();
        int streak = db.getDailyStreak(player.getName());
        long lastClaim = db.getLastRewardClaim(player.getName());
        long now = System.currentTimeMillis();
        long elapsed = now - lastClaim;

        boolean claimable = false;
        int nextDay = 1;

        if (lastClaim == 0) {
            claimable = true;
            nextDay = 1;
        } else if (elapsed >= 48 * 3600 * 1000L) {
            claimable = true;
            nextDay = 1; // Streak reset
        } else if (elapsed >= 24 * 3600 * 1000L) {
            claimable = true;
            nextDay = streak + 1;
            if (nextDay > 7) nextDay = 1;
        } else {
            claimable = false;
            nextDay = streak + 1;
            if (nextDay > 7) nextDay = 1;
        }

        // Render 7 days calendar centered in Row 2 (slots 19 to 25)
        for (int day = 1; day <= 7; day++) {
            int slot = 18 + day; // Slots 19 to 25
            Material mat;
            String statusTitle;
            String lore;

            if (day < nextDay) {
                mat = Material.GREEN_DYE;
                statusTitle = "§7День " + day + " §a[Получено]";
                lore = "§fВы уже получили награду за этот день.";
            } else if (day == nextDay) {
                if (claimable) {
                    mat = Material.GOLD_INGOT;
                    statusTitle = "§e§lДень " + day + " §a§l[НАЖМИТЕ ДЛЯ ПОЛУЧЕНИЯ]";
                    lore = getRewardLore(day) + "\n\n§aНажмите, чтобы забрать награду!";
                } else {
                    mat = Material.CLOCK;
                    statusTitle = "§6День " + day + " §e[Ожидание]";
                    long msLeft = (24 * 3600 * 1000L) - elapsed;
                    String timeStr = formatTime(msLeft);
                    lore = getRewardLore(day) + "\n\n§cДоступно через: §e" + timeStr;
                }
            } else {
                mat = Material.CHARCOAL;
                statusTitle = "§8День " + day + " §c[Заблокировано]";
                lore = getRewardLore(day) + "\n\n§7Станет доступно после предыдущих дней.";
            }

            inv.setItem(slot, createItem(mat, statusTitle, lore));
        }

        inv.setItem(SLOT_BACK, createItem(Material.ARROW, "§cНазад", "§7Вернуться в главное меню"));

        player.openInventory(inv);
    }

    @Override
    public void onClick(Player player, int slot, InventoryClickEvent event) {
        if (slot == SLOT_BACK) {
            mainMenu.open(player);
            return;
        }

        int dayClicked = slot - 18; // Slots 19-25 map to Day 1-7
        if (dayClicked < 1 || dayClicked > 7) return;

        // Perform database queries asynchronously to avoid blocking the main server thread
        Bukkit.getScheduler().runTaskAsynchronously(plugin, () -> {
            DatabaseManager db = plugin.getDbManager();
            int streak = db.getDailyStreak(player.getName());
            long lastClaim = db.getLastRewardClaim(player.getName());
            long now = System.currentTimeMillis();
            long elapsed = now - lastClaim;

            boolean claimable = false;
            int nextDay = 1;

            if (lastClaim == 0) {
                claimable = true;
                nextDay = 1;
            } else if (elapsed >= 48 * 3600 * 1000L) {
                claimable = true;
                nextDay = 1;
            } else if (elapsed >= 24 * 3600 * 1000L) {
                claimable = true;
                nextDay = streak + 1;
                if (nextDay > 7) nextDay = 1;
            } else {
                claimable = false;
                nextDay = streak + 1;
                if (nextDay > 7) nextDay = 1;
            }

            if (dayClicked != nextDay) {
                Bukkit.getScheduler().runTask(plugin, () -> {
                    player.sendMessage("§cВы не можете получить награду за этот день!");
                    player.playSound(player.getLocation(), Sound.ENTITY_VILLAGER_NO, 1.0f, 1.0f);
                });
                return;
            }

            if (!claimable) {
                long msLeft = (24 * 3600 * 1000L) - elapsed;
                Bukkit.getScheduler().runTask(plugin, () -> {
                    player.sendMessage("§cСледующая награда будет доступна через " + formatTime(msLeft));
                    player.playSound(player.getLocation(), Sound.ENTITY_VILLAGER_NO, 1.0f, 1.0f);
                });
                return;
            }

            int newStreak = (elapsed >= 48 * 3600 * 1000L || lastClaim == 0) ? 1 : (streak + 1);
            if (newStreak > 7) newStreak = 1;
            db.updateDailyReward(player.getName(), newStreak, now);

            // Give rewards and update user interface on main thread
            Bukkit.getScheduler().runTask(plugin, () -> {
                giveReward(player, dayClicked);
                player.playSound(player.getLocation(), Sound.ENTITY_PLAYER_LEVELUP, 1.0f, 1.2f);
                player.sendMessage("§a[Награды] §fВы успешно забрали награду за §6День " + dayClicked + "§f!");
                open(player);
            });
        });
    }

    private void giveReward(Player player, int day) {
        Economy econ = plugin.getEconomy();
        double balanceReward = 0;
        switch (day) {
            case 1:
                balanceReward = 100;
                break;
            case 2:
                balanceReward = 250;
                break;
            case 3:
                balanceReward = 500;
                player.getInventory().addItem(new ItemStack(Material.GOLDEN_APPLE, 5));
                break;
            case 4:
                balanceReward = 750;
                break;
            case 5:
                balanceReward = 1000;
                player.getInventory().addItem(new ItemStack(Material.DIAMOND, 1));
                break;
            case 6:
                balanceReward = 1500;
                player.getInventory().addItem(new ItemStack(Material.NETHERITE_SCRAP, 1));
                break;
            case 7:
                balanceReward = 3000;
                player.getInventory().addItem(new ItemStack(Material.DIAMOND_BLOCK, 1));
                player.getInventory().addItem(new ItemStack(Material.NETHERITE_INGOT, 1));
                break;
        }

        if (econ != null && balanceReward > 0) {
            econ.depositPlayer(player, balanceReward);
            player.sendMessage("§a+ " + balanceReward + " монеток на ваш баланс.");
        }
    }

    private String getRewardLore(int day) {
        switch (day) {
            case 1:  return "§7Награда: §6100 монет";
            case 2:  return "§7Награда: §6250 монет";
            case 3:  return "§7Награда: §6500 монет\n§7Дополнительно: §e5 Золотых яблок";
            case 4:  return "§7Награда: §6750 монет";
            case 5:  return "§7Награда: §61000 монет\n§7Дополнительно: §b1 Алмаз";
            case 6:  return "§7Награда: §61500 монет\n§7Дополнительно: §c1 Обломок незерита";
            case 7:  return "§7Награда: §63000 монет\n§7Дополнительно: §b1 Алмазный блок, 1 Незеритовый слиток";
            default: return "";
        }
    }

    private String formatTime(long ms) {
        long hours = TimeUnit.MILLISECONDS.toHours(ms);
        long minutes = TimeUnit.MILLISECONDS.toMinutes(ms) - TimeUnit.HOURS.toMinutes(hours);
        long seconds = TimeUnit.MILLISECONDS.toSeconds(ms) - TimeUnit.MINUTES.toSeconds(TimeUnit.MILLISECONDS.toMinutes(ms));
        return String.format("%02d:%02d:%02d", hours, minutes, seconds);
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
