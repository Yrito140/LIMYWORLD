package ru.limyworld.townhelper.gui;

import org.bukkit.Sound;
import org.bukkit.event.EventHandler;
import org.bukkit.event.Listener;
import org.bukkit.event.inventory.InventoryClickEvent;
import org.bukkit.event.inventory.InventoryDragEvent;
import org.bukkit.entity.Player;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Central click router for all GuiPage-based inventories.
 * Pages register themselves by title; clicks are delegated automatically.
 */
public class GuiManager implements Listener {

    private final Map<String, GuiPage> pages = new ConcurrentHashMap<>();

    public void register(GuiPage page) {
        pages.put(page.getTitle(), page);
    }

    public void register(String customTitle, GuiPage page) {
        pages.put(customTitle, page);
    }

    @EventHandler
    public void onInventoryClick(InventoryClickEvent event) {
        String title = event.getView().getTitle();
        GuiPage page = pages.get(title);
        if (page == null) return;

        event.setCancelled(true);
        if (!(event.getWhoClicked() instanceof Player)) return;
        if (event.getCurrentItem() == null) return;

        Player player = (Player) event.getWhoClicked();
        try {
            player.playSound(player.getLocation(), Sound.UI_BUTTON_CLICK, 0.6f, 1.0f);
        } catch (Exception ignored) {}
        page.onClick(player, event.getRawSlot(), event);
    }

    @EventHandler
    public void onInventoryDrag(InventoryDragEvent event) {
        String title = event.getView().getTitle();
        if (pages.containsKey(title)) {
            event.setCancelled(true);
        }
    }
}
