package ru.limyworld.townhelper.gui;

import org.bukkit.entity.Player;
import org.bukkit.event.inventory.InventoryClickEvent;

/**
 * Contract for every inventory-based GUI page.
 */
public interface GuiPage {

    /** Unique title used both as inventory title and as lookup key in GuiManager. */
    String getTitle();

    /** Build and display the inventory to the player. */
    void open(Player player);

    /** Handle a click inside this GUI. Slot is the raw slot index. */
    void onClick(Player player, int slot, InventoryClickEvent event);
}
