package ru.limyworld.townhelper.gui;

import org.bukkit.Bukkit;
import org.bukkit.Material;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.Listener;
import org.bukkit.event.inventory.InventoryClickEvent;
import org.bukkit.event.inventory.InventoryCloseEvent;
import org.bukkit.inventory.Inventory;
import org.bukkit.inventory.ItemStack;
import org.bukkit.inventory.meta.ItemMeta;

import java.util.Arrays;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

public class ConfirmationMenu implements GuiPage, Listener {

    private final String title = "§8Подтверждение действия";
    private final Map<UUID, Runnable> onConfirm = new ConcurrentHashMap<>();
    private final Map<UUID, Runnable> onCancel = new ConcurrentHashMap<>();

    public void open(Player player, String actionDescription, Runnable confirmCallback, Runnable cancelCallback) {
        onConfirm.put(player.getUniqueId(), confirmCallback);
        onCancel.put(player.getUniqueId(), cancelCallback);

        Inventory inv = Bukkit.createInventory(null, 54, title);

        // Borders and fillers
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

        // Action description
        inv.setItem(22, createItem(Material.PAPER, "§e§lПодтвердите действие", "§f" + actionDescription));

        // Confirm (Green Wool)
        inv.setItem(20, createItem(Material.GREEN_WOOL, "§a§lПОДТВЕРДИТЬ", "§7Нажмите для подтверждения действия."));

        // Cancel (Red Wool)
        inv.setItem(24, createItem(Material.RED_WOOL, "§c§lОТМЕНИТЬ", "§7Нажмите для отмены."));

        player.openInventory(inv);
    }

    @Override
    public String getTitle() {
        return title;
    }

    @Override
    public void open(Player player) {
        // Not used directly, must use the parameterized open method.
    }

    @Override
    public void onClick(Player player, int slot, InventoryClickEvent event) {
        UUID uuid = player.getUniqueId();
        if (slot == 20) {
            Runnable run = onConfirm.remove(uuid);
            onCancel.remove(uuid);
            player.closeInventory();
            if (run != null) run.run();
        } else if (slot == 24) {
            Runnable run = onCancel.remove(uuid);
            onConfirm.remove(uuid);
            player.closeInventory();
            if (run != null) run.run();
        }
    }

    /**
     * Clean up callbacks when the confirmation inventory is closed without
     * clicking Confirm or Cancel (e.g. Escape key, disconnect, plugin call).
     * Prevents memory leak from orphaned Runnable references.
     */
    @EventHandler
    public void onInventoryClose(InventoryCloseEvent event) {
        if (!(event.getPlayer() instanceof Player)) return;
        if (!title.equals(event.getView().getTitle())) return;
        UUID uuid = event.getPlayer().getUniqueId();
        onConfirm.remove(uuid);
        onCancel.remove(uuid);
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
