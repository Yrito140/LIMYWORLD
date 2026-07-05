package ru.limyworld.townhelper;

import com.palmergames.bukkit.towny.TownyAPI;
import com.palmergames.bukkit.towny.object.Resident;
import com.palmergames.bukkit.towny.object.Town;
import org.bukkit.Bukkit;
import org.bukkit.Material;
import org.bukkit.command.Command;
import org.bukkit.command.CommandExecutor;
import org.bukkit.command.CommandSender;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.Listener;
import org.bukkit.event.inventory.InventoryClickEvent;
import org.bukkit.inventory.Inventory;
import org.bukkit.inventory.ItemStack;
import org.bukkit.inventory.meta.ItemMeta;
import org.bukkit.plugin.java.JavaPlugin;

import java.util.ArrayList;
import java.util.List;

/**
 * Owns the /tmenu command and all Towny inventory GUI interaction handlers.
 */
public class TownyMenuManager implements CommandExecutor, Listener {

    private static final String MAIN_TITLE = "§9§lLIMYWORLD §8| §6§lГлавное меню";
    private static final String SETTINGS_TITLE = "§9§lLIMYWORLD §8| §c§lНастройки";

    private final JavaPlugin plugin;

    public TownyMenuManager(JavaPlugin plugin) {
        this.plugin = plugin;
    }

    @Override
    public boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
        if (!command.getName().equalsIgnoreCase("tmenu")) {
            return false;
        }
        if (!(sender instanceof Player)) {
            sender.sendMessage("§cЭту команду может выполнять только игрок!");
            return true;
        }

        Player player = (Player) sender;

        if (Bukkit.getPluginManager().getPlugin("Towny") == null) {
            player.sendMessage("§8[§bLIMYWORLD§8] §cДля работы плагина необходим Towny! Переместись в /server survival");
            return true;
        }

        openTownyMenuSafe(player);
        return true;
    }

    private void openTownyMenuSafe(Player player) {
        try {
            Resident resident = TownyAPI.getInstance().getResident(player);
            if (resident == null || !resident.hasTown()) {
                player.sendMessage("§8[§bLIMYWORLD§8] §cТы не состоишь в городе!");
                return;
            }

            Town town = resident.getTown();
            openTownMenu(player, town);
        } catch (Exception e) {
            player.sendMessage("§8[§bLIMYWORLD§8] §cОшибка получения данных о городе!");
            e.printStackTrace();
        }
    }

    private void openTownMenu(Player player, Town town) {
        Inventory inventory = Bukkit.createInventory(null, 27, MAIN_TITLE);

        inventory.setItem(10, createItem(Material.BEACON, "§b§lТелепорт в город", loreOf("§7Мгновенно переместиться домой.")));

        boolean hasUpkeep = town.hasUpkeep();
        List<String> balanceLore = new ArrayList<>();
        balanceLore.add("§7Баланс города: §a" + town.getAccount().getHoldingFormattedBalance());
        balanceLore.add("§7Налог: §e" + (town.hasUpkeep() ? "§c§lНеизвестно" : "§aНет"));
        Material balanceMat = hasUpkeep ? Material.GOLD_NUGGET : Material.GOLD_INGOT;
        inventory.setItem(12, createItem(balanceMat, "§e§lБаланс города", balanceLore));

        boolean pvp = town.isPVP();
        List<String> pvpLore = new ArrayList<>();
        pvpLore.add(pvp ? "§a§lВключен" : "§c§lВыключен");
        pvpLore.add("§7Нажми, чтобы переключить.");
        inventory.setItem(14, createItem(pvp ? Material.DIAMOND_SWORD : Material.STICK, "§e§lPvP в городе", pvpLore));

        boolean open = town.isOpen();
        List<String> openLore = new ArrayList<>();
        openLore.add(open ? "§a§lОткрытый" : "§c§lЗакрытый");
        openLore.add("§7Нажми, чтобы переключить.");
        Material openMat = open ? Material.IRON_DOOR : Material.OAK_DOOR;
        inventory.setItem(16, createItem(openMat, "§e§lВход в город", openLore));

        inventory.setItem(22, createItem(Material.ARROW, "§a§lНазад", loreOf("§7Вернуться к настройкам города.")));

        player.openInventory(inventory);
    }

    private void openSettingsMenu(Player player, Town town) {
        Inventory inventory = Bukkit.createInventory(null, 27, SETTINGS_TITLE);

        inventory.setItem(10, createItem(Material.DIAMOND_SWORD, "§e§lPvP", loreOf("§7Переключить PvP в городе.")));
        inventory.setItem(11, createItem(Material.FLINT_AND_STEEL, "§e§lОгонь", loreOf("§7Переключить распространение огня.")));
        inventory.setItem(12, createItem(Material.TNT, "§e§lВзрывы", loreOf("§7Переключить взрывы в городе.")));
        inventory.setItem(13, createItem(Material.ZOMBIE_HEAD, "§e§lМобы", loreOf("§7Переключить спавн мобов.")));
        inventory.setItem(14, createItem(Material.OAK_DOOR, "§e§lПубличный", loreOf("§7Разрешить/запретить вступление без приглашения.")));
        inventory.setItem(15, createItem(Material.EMERALD, "§e§lОткрытый", loreOf("§7Открыть/закрыть город.")));
        inventory.setItem(16, createItem(Material.PAPER, "§e§lНалоговый %", loreOf("§7Переключить процентный налог.")));
        inventory.setItem(22, createItem(Material.ARROW, "§a§lНазад", loreOf("§7Вернуться в главное меню.")));

        player.openInventory(inventory);
    }

    private static List<String> loreOf(String... lines) {
        List<String> lore = new ArrayList<>(lines.length);
        for (String line : lines) {
            lore.add(line);
        }
        return lore;
    }

    private ItemStack createItem(Material material, String name, List<String> lore) {
        ItemStack item = new ItemStack(material);
        ItemMeta meta = item.getItemMeta();
        if (meta != null) {
            meta.setDisplayName(name);
            if (lore != null) {
                meta.setLore(lore);
            }
            item.setItemMeta(meta);
        }
        return item;
    }

    @EventHandler
    public void onInventoryClick(InventoryClickEvent event) {
        String title = event.getView().getTitle();

        if (title.equals(MAIN_TITLE)) {
            event.setCancelled(true);
            if (!(event.getWhoClicked() instanceof Player)) {
                return;
            }
            Player player = (Player) event.getWhoClicked();
            int slot = event.getRawSlot();

            Resident resident = TownyAPI.getInstance().getResident(player);
            if (resident == null || !resident.hasTown()) {
                player.closeInventory();
                return;
            }

            Town town;
            try {
                town = resident.getTown();
            } catch (Exception e) {
                player.closeInventory();
                return;
            }

            if (slot == 10) {
                player.closeInventory();
                player.performCommand("t spawn");
            } else if (slot == 12) {
                player.closeInventory();
                player.sendMessage("§8[§bLIMYWORLD§8] §eЧтобы пополнить баланс города, используй §a/t deposit <сумма>");
            } else if (slot == 14) {
                player.performCommand("t toggle pvp");
                final Town finalTown = town;
                Bukkit.getScheduler().runTaskLater(plugin, () -> {
                    if (player.getOpenInventory().getTitle().equals(MAIN_TITLE)) {
                        openTownMenu(player, finalTown);
                    }
                }, 1L);
            } else if (slot == 16) {
                openSettingsMenu(player, town);
            }
        } else if (title.equals(SETTINGS_TITLE)) {
            event.setCancelled(true);
            if (!(event.getWhoClicked() instanceof Player)) {
                return;
            }
            Player player = (Player) event.getWhoClicked();
            int slot = event.getRawSlot();

            Resident resident = TownyAPI.getInstance().getResident(player);
            if (resident == null || !resident.hasTown()) {
                player.closeInventory();
                return;
            }

            Town town;
            try {
                town = resident.getTown();
            } catch (Exception e) {
                player.closeInventory();
                return;
            }

            boolean toggled = false;
            switch (slot) {
                case 10: player.performCommand("t toggle pvp"); toggled = true; break;
                case 11: player.performCommand("t toggle fire"); toggled = true; break;
                case 12: player.performCommand("t toggle explosion"); toggled = true; break;
                case 13: player.performCommand("t toggle mobs"); toggled = true; break;
                case 14: player.performCommand("t toggle public"); toggled = true; break;
                case 15: player.performCommand("t toggle open"); toggled = true; break;
                case 16: player.performCommand("t toggle taxpercent"); toggled = true; break;
                case 22: openTownMenu(player, town); return;
                default: break;
            }

            if (toggled) {
                final Town finalTown = town;
                Bukkit.getScheduler().runTaskLater(plugin, () -> {
                    if (player.getOpenInventory().getTitle().equals(SETTINGS_TITLE)) {
                        openSettingsMenu(player, finalTown);
                    }
                }, 1L);
            }
        }
    }
}
