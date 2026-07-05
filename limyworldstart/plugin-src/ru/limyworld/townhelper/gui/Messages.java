package ru.limyworld.townhelper.gui;

import org.bukkit.configuration.file.FileConfiguration;
import org.bukkit.configuration.file.YamlConfiguration;
import org.bukkit.plugin.java.JavaPlugin;

import java.io.File;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

/**
 * Loads and caches localised strings from lang/ru.yml.
 */
public class Messages {

    private final Map<String, String> cache = new HashMap<>();

    public Messages(JavaPlugin plugin) {
        // Save default if missing
        File langDir = new File(plugin.getDataFolder(), "lang");
        File ruFile = new File(langDir, "ru.yml");
        if (!ruFile.exists()) {
            plugin.saveResource("lang/ru.yml", false);
        }

        // Load from data folder (allows user overrides)
        FileConfiguration cfg = YamlConfiguration.loadConfiguration(ruFile);

        // Merge defaults from jar
        try (InputStream defaultStream = plugin.getResource("lang/ru.yml")) {
            if (defaultStream != null) {
                cfg.setDefaults(YamlConfiguration.loadConfiguration(
                        new InputStreamReader(defaultStream, StandardCharsets.UTF_8)));
            }
        } catch (Exception e) {
            plugin.getLogger().warning("Failed to load default lang/ru.yml from jar: " + e.getMessage());
        }

        for (String key : cfg.getKeys(true)) {
            if (!cfg.isConfigurationSection(key)) {
                cache.put(key, cfg.getString(key, key));
            }
        }
    }

    /** Get a localised string, falling back to the key itself. */
    public String get(String key) {
        return cache.getOrDefault(key, key);
    }
}
