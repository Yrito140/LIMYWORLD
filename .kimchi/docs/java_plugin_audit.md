# LIMYWORLD — LimyTownHelper Java Plugin Audit

**Scope audited**
- `/mnt/d/LIMYWORLD/limyworldstart/plugin-src/ru/limyworld/townhelper/*.java`
- `/mnt/d/LIMYWORLD/limyworldstart/plugin-src/ru/limyworld/townhelper/gui/*.java`
- `/mnt/d/LIMYWORLD/limyworldstart/plugin-src/plugin.yml`
- `/mnt/d/LIMYWORLD/limyworldstart/plugin-src/src/main/resources/config.yml`
- `/mnt/d/LIMYWORLD/limyworldstart/plugin-src/src/main/resources/lang/ru.yml`

**Verification performed**
- Static source review of every file listed above.
- `mvn compile` could not be executed because Maven (`mvn`) is not installed in the audit environment and no executable `mvnw` wrapper exists in the source tree. No unit/race tests are present in the tree.
- Cross-checked all call sites against declared constructors/methods.

---

## Findings

━━━━━━━━━━━━━━━━━━
SEVERITY: CRITICAL
CATEGORY: COMPILE / BUG
FILE: /mnt/d/LIMYWORLD/limyworldstart/plugin-src/ru/limyworld/townhelper/LimyTownHelper.java
CLASS: LimyTownHelper
METHOD: onEnable()
DESCRIPTION: `DatabaseManager.Config` is constructed with 11 arguments, but its only constructor requires 12 arguments (the `boolean failClosed` argument is missing).
ROOT CAUSE: The call omits `cfg.getBoolean("database.fail-closed", true)` and does not pass the `failClosed` value declared in `config.yml`.
EXPLOITABILITY: None directly — the plugin cannot compile or load.
IMPACT: The plugin JAR cannot be built; production deployment is impossible.
FIX: Pass `cfg.getBoolean("database.fail-closed", true)` as the final argument to `new DatabaseManager.Config(...)`.
CODE EXAMPLE:
```java
DatabaseManager.Config dbCfg = new DatabaseManager.Config(
    cfg.getString("database.url", "jdbc:postgresql://127.0.0.1:5432/limyworld"),
    cfg.getString("database.username", "postgres"),
    cfg.getString("database.password", ""),
    cfg.getString("database.driver", "org.postgresql.Driver"),
    cfg.getInt("database.max-pool-size", 10),
    cfg.getLong("database.connection-timeout-ms", 3000),
    cfg.getLong("database.idle-timeout-ms", 600000),
    cfg.getLong("database.max-lifetime-ms", 1800000),
    cfg.getString("sqlite.fallback-path", "plugins/limboauth/limboauth.db"),
    cfg.getInt("sqlite.max-pool-size", 5),
    cfg.getLong("sqlite.connection-timeout-ms", 3000),
    cfg.getBoolean("database.fail-closed", true)   // missing
);
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: CRITICAL
CATEGORY: COMPILE / BUG
FILE: /mnt/d/LIMYWORLD/limyworldstart/plugin-src/ru/limyworld/townhelper/LimyTownHelper.java
CLASS: LimyTownHelper
METHOD: syncPlayerDataToDb(Player)
DESCRIPTION: Calls `dbManager.savePlayerData(player, balance, rank, stateName, newPlaytime, newKills, newDeaths)` with 7 arguments, but the only matching method in `DatabaseManager` requires 9 arguments.
ROOT CAUSE: The `writeBalance` and `gameBalanceColumn` parameters are not provided.
EXPLOITABILITY: None directly — the plugin cannot compile or load.
IMPACT: The plugin JAR cannot be built; player data cannot be persisted on quit/disable.
FIX: Read `economy.save-game-balance-to-users-balance` and `economy.game-balance-column` from config and call the 9-argument overload:
```java
boolean writeBalance = getConfig().getBoolean("economy.save-game-balance-to-users-balance", false);
String gameBalanceColumn = getConfig().getString("economy.game-balance-column", null);
dbManager.savePlayerData(player, balance, rank, stateName, newPlaytime, newKills, newDeaths, writeBalance, gameBalanceColumn);
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: CRITICAL
CATEGORY: COMPILE / BUG
FILE: /mnt/d/LIMYWORLD/limyworldstart/plugin-src/ru/limyworld/townhelper/PlayerListener.java
CLASS: PlayerListener
METHOD: locked(Player) / onPlayerJoin(PlayerJoinEvent) / onPlayerQuit(PlayerQuitEvent)
DESCRIPTION: `PlayerListener` calls `plugin.isBackendLoginRequired()` and `plugin.clearLoginAttempts(uuid)`, but neither method exists in `LimyTownHelper`.
ROOT CAUSE: The backend-login toggle and brute-force tracking methods were never implemented, even though the config defines `auth.backend-login-required`, `auth.max-login-attempts` and `auth.lockout-seconds`.
EXPLOITABILITY: None directly — the plugin cannot compile or load.
IMPACT: Complete build failure; even if patched, the authentication mode cannot be controlled and brute-force protection is absent.
FIX: Add to `LimyTownHelper`:
```java
public boolean isBackendLoginRequired() {
    return getConfig().getBoolean("auth.backend-login-required", false);
}

private final Map<UUID, Integer> loginAttempts = new ConcurrentHashMap<>();

public void clearLoginAttempts(UUID uuid) {
    loginAttempts.remove(uuid);
}

public int incrementLoginAttempts(UUID uuid) {
    return loginAttempts.merge(uuid, 1, Integer::sum);
}
```
Then wire `max-login-attempts` / `lockout-seconds` into `AuthCommandExecutor`.
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: CRITICAL
CATEGORY: SECURITY
FILE: /mnt/d/LIMYWORLD/limyworldstart/plugin-src/ru/limyworld/townhelper/RedisSubscriber.java
CLASS: RedisSubscriber
METHOD: isAllowed(String) / handleMessage(String)
DESCRIPTION: The Redis delivery whitelist permits `give`, `lp`/`luckperms:` parent add/set for donor groups, and `broadcast`. An attacker who can publish to Redis can grant donor ranks, spawn restricted items, or broadcast server-wide messages.
ROOT CAUSE: Whitelist validates only the command verb (or a narrow LuckPerms regex); it assumes Redis is fully trusted. Default config ships `redis.password: "CHANGE_ME_REDIS_PASSWORD"`.
EXPLOITABILITY: High if Redis is reachable with weak/default credentials or if the website's publish path is compromised.
IMPACT: Privilege escalation, item spawning, economy abuse, phishing broadcasts.
FIX: Remove rank-changing and item-spawning commands from Redis-driven dispatch. Process deliveries through an internal queue that maps validated order IDs to pre-defined, audited actions; never dispatch arbitrary console commands from Redis.
CODE EXAMPLE:
```java
private static final Set<String> ALLOWED_COMMANDS = Collections.emptySet(); // no remote command dispatch
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: HIGH
CATEGORY: SECURITY / MC_INTEGRATION
FILE: /mnt/d/LIMYWORLD/limyworldstart/plugin-src/ru/limyworld/townhelper/LimyTownHelper.java
CLASS: LimyTownHelper
METHOD: applyLoadedStats(Player, DatabaseManager.PlayerStats)
DESCRIPTION: On every login, the plugin clears ALL LuckPerms inheritance nodes and replaces them with a single group read from the database. The `auth.protected-groups` list from `config.yml` is never consulted.
ROOT CAUSE: `user.data().clear(NodeType.INHERITANCE::matches)` removes every group, including donor/staff/temporary groups, before adding the DB rank.
EXPLOITABILITY: Medium — any player whose DB rank differs from their active groups loses all other groups on login.
IMPACT: Donor and staff ranks are silently stripped, causing support tickets and potential privilege loss (or privilege elevation if the DB rank is higher than expected).
FIX: Compare the DB rank to the current primary group and, if it must change, only modify groups that are NOT in `auth.protected-groups`. Never call `clear()` on inheritance nodes.
CODE EXAMPLE:
```java
List<String> protectedGroups = getConfig().getStringList("auth.protected-groups").stream()
    .map(String::toLowerCase).collect(Collectors.toList());
if (!protectedGroups.contains(stats.rank.toLowerCase())) {
    // only change if the DB rank is authoritative and not protected
}
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: HIGH
CATEGORY: SECURITY / ECONOMY
FILE: /mnt/d/LIMYWORLD/limyworldstart/plugin-src/ru/limyworld/townhelper/LimyTownHelper.java
CLASS: LimyTownHelper
METHOD: syncPlayerDataToDb(Player)
DESCRIPTION: The method always writes the Vault economy balance into the `users.balance` column, ignoring `economy.save-game-balance-to-users-balance: false` and `economy.game-balance-column`.
ROOT CAUSE: The missing 9-argument overload call (see compile finding) would have defaulted to writing to the donate balance column; even when fixed, the config values are not read here.
EXPLOITABILITY: High — every player quit/periodic save overwrites the website donate balance with in-game currency.
IMPACT: Economy desync, donation balance loss or inflation, chargebacks/duplication between web store and game economy.
FIX: Read the two economy config keys and pass them to `savePlayerData(...)`; use a separate `game_balance` column when `save-game-balance-to-users-balance` is false.
CODE EXAMPLE:
```java
boolean writeBalance = getConfig().getBoolean("economy.save-game-balance-to-users-balance", false);
String gameBalanceColumn = getConfig().getString("economy.game-balance-column", null);
dbManager.savePlayerData(player, balance, rank, stateName, newPlaytime, newKills, newDeaths, writeBalance, gameBalanceColumn);
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: HIGH
CATEGORY: BUG / DUPE
FILE: /mnt/d/LIMYWORLD/limyworldstart/plugin-src/ru/limyworld/townhelper/gui/DailyRewardsMenu.java
CLASS: DailyRewardsMenu
METHOD: onClick(Player, int, InventoryClickEvent)
DESCRIPTION: Daily reward claiming is not atomic. The code reads `last_reward_claim`, computes a new streak, and then calls `db.updateDailyReward(...)` without verifying the DB value has not changed.
ROOT CAUSE: `DatabaseManager.tryClaimDailyReward(...)` exists for atomic compare-and-set claiming but is never used.
EXPLOITABILITY: Medium — rapid double-clicks or simultaneous claims across clustered servers award the reward multiple times.
IMPACT: Item/currency duplication, broken daily economy.
FIX: Use the existing atomic method:
```java
if (db.tryClaimDailyReward(player.getName(), newStreak, now, lastClaim)) {
    Bukkit.getScheduler().runTask(plugin, () -> {
        giveReward(player, dayClicked);
        player.sendMessage("§a[Награды] ...");
        open(player);
    });
} else {
    player.sendMessage("§cНаграда уже получена.");
}
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: HIGH
CATEGORY: PERFORMANCE / THREAD_SAFETY
FILE: /mnt/d/LIMYWORLD/limyworldstart/plugin-src/ru/limyworld/townhelper/PlayerListener.java
CLASS: PlayerListener
METHOD: onPlayerJoin(PlayerJoinEvent) / onPlayerQuit(PlayerQuitEvent)
DESCRIPTION: Join and quit processing performs synchronous database queries/updates on the main server thread (`isPlayerBanned`, `loadPlayerData`, `insertPlayerIfAbsent`, `syncPlayerDataToDb`).
ROOT CAUSE: No async offloading is used for the I/O path.
EXPLOITABILITY: None for direct exploit, but creates a DoS surface during join/quit storms.
IMPACT: With 1k+ concurrent players the main thread stalls on every login/logout; visible lag spikes, watchdog kills on busy networks.
FIX: Run all read-only DB checks asynchronously and only touch Bukkit API on the main thread. Persist quit data asynchronously; the in-memory maps already hold the delta values.
CODE EXAMPLE:
```java
Bukkit.getScheduler().runTaskAsynchronously(plugin, () -> {
    boolean banned = plugin.getDbManager().isPlayerBanned(uuid);
    Bukkit.getScheduler().runTask(plugin, () -> { if (banned) player.kickPlayer(...); });
});
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: HIGH
CATEGORY: PERFORMANCE / MC_INTEGRATION
FILE: /mnt/d/LIMYWORLD/limyworldstart/plugin-src/ru/limyworld/townhelper/gui/AdminMenu.java
CLASS: AdminMenu
METHOD: clearHostiles() / clearDrops()
DESCRIPTION: `clearHostiles()` and `clearDrops()` iterate every entity in every world synchronously on the main thread.
ROOT CAUSE: Direct synchronous iteration with `world.getEntities()` and `entity.remove()`.
EXPLOITABILITY: None directly, but a malicious admin can freeze the server accidentally.
IMPACT: Server-wide lag/freezes on worlds with tens of thousands of entities.
FIX: Process entities in batched ticks, use `World#getEntitiesByClasses`, or schedule a repeating task that removes a limited number per tick.
CODE EXAMPLE:
```java
for (org.bukkit.entity.Entity e : world.getEntitiesByClasses(Monster.class)) {
    e.remove();
    if (++count % 100 == 0) break; // throttle per tick
}
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: MEDIUM
CATEGORY: SECURITY
FILE: /mnt/d/LIMYWORLD/limyworldstart/plugin-src/ru/limyworld/townhelper/AuthCommandExecutor.java
CLASS: AuthCommandExecutor
METHOD: handleLogin(...) / handleRegister(...)
DESCRIPTION: `auth.max-login-attempts` and `auth.lockout-seconds` from `config.yml` are never read or enforced.
ROOT CAUSE: The lockout tracking methods are missing and `AuthCommandExecutor` never checks attempt counts.
EXPLOITABILITY: High — passwords can be brute-forced via repeated `/login` attempts with no throttling.
IMPACT: Account takeover for any password that is not extremely strong.
FIX: Add per-UUID attempt counter with lockout expiry; kick/temporarily ban the player after the configured threshold.
CODE EXAMPLE:
```java
if (plugin.getLoginAttempts(uuid) >= maxAttempts) {
    player.kickPlayer("§cСлишком много попыток входа.");
    return true;
}
if (!matches) {
    plugin.incrementLoginAttempts(uuid);
}
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: MEDIUM
CATEGORY: BUG
FILE: /mnt/d/LIMYWORLD/limyworldstart/plugin-src/ru/limyworld/townhelper/gui/AdminMenu.java
CLASS: AdminMenu
METHOD: onClick(...) (SLOT_RELOAD handler)
DESCRIPTION: The in-game "reload config" button only calls `plugin.reloadConfig()`; it does not rebuild the `Messages` cache, so changes to `lang/ru.yml` are ignored until restart.
ROOT CAUSE: `Messages` loads the language file once in its constructor and is never recreated or reloaded.
EXPLOITABILITY: None for players, but administrators cannot update translations live.
IMPACT: Operational confusion and longer maintenance windows.
FIX: Add `Messages#reload()` and call it from the reload handler:
```java
plugin.reloadConfig();
plugin.getMessages().reload();
player.sendMessage("§a[Admin] Конфигурация и язык перезагружены.");
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: MEDIUM
CATEGORY: BUG
FILE: /mnt/d/LIMYWORLD/limyworldstart/plugin-src/ru/limyworld/townhelper/PlayerListener.java
CLASS: PlayerListener
METHOD: onPlayerQuit(PlayerQuitEvent)
DESCRIPTION: `syncPlayerDataToDb(player)` is called without a try/catch; a database failure during quit throws an exception into the event pipeline.
ROOT CAUSE: Unlike `onDisable()`, the quit listener does not wrap the sync call.
EXPLOITABILITY: Low — a database outage could leave partially-processed quit state or spam stack traces.
IMPACT: Potential data loss and log noise during DB failures.
FIX: Wrap the sync call in try/catch:
```java
try {
    plugin.syncPlayerDataToDb(player);
} catch (Exception e) {
    plugin.getLogger().severe("Failed to sync quit data for " + player.getName() + ": " + e.getMessage());
}
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: MEDIUM
CATEGORY: BUG
FILE: /mnt/d/LIMYWORLD/limyworldstart/plugin-src/ru/limyworld/townhelper/gui/DailyRewardsMenu.java
CLASS: DailyRewardsMenu
METHOD: giveReward(Player, int)
DESCRIPTION: Item rewards are added with `player.getInventory().addItem(...)` without checking the returned overflow map.
ROOT CAUSE: The method ignores the `HashMap<Integer, ItemStack>` returned by `addItem`.
EXPLOITABILITY: Low — full inventory causes items to be silently lost.
IMPACT: Player complaints, reward loss, support overhead.
FIX: Handle overflow:
```java
Map<Integer, ItemStack> leftover = player.getInventory().addItem(item);
if (!leftover.isEmpty()) {
    player.sendMessage("§cИнвентарь полон! Награда не поместилась.");
}
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: MEDIUM
CATEGORY: SECURITY / AUTH
FILE: /mnt/d/LIMYWORLD/limyworldstart/plugin-src/ru/limyworld/townhelper/RedisSubscriber.java
CLASS: RedisSubscriber
METHOD: handleAuthConfirmation(String)
DESCRIPTION: A Redis message can mark a pending 2FA session as approved. Anyone able to publish to `limyworld:auth_confirmations` can bypass 2FA for a session they have already triggered.
ROOT CAUSE: The channel is treated as authoritative without signing or replay protection.
EXPLOITABILITY: Medium if Redis or the bot publisher is compromised.
IMPACT: 2FA bypass for accounts where the attacker already knows the password.
FIX: Sign confirmation messages with a server-side secret, include a nonce tied to the login attempt, and reject stale replays.
CODE EXAMPLE:
```java
if (!verifyHmac(json.get("player").getAsString(), json.get("nonce").getAsString(), json.get("sig").getAsString())) {
    plugin.getLogger().warning("Rejected invalid 2FA confirmation");
    return;
}
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: MEDIUM
CATEGORY: BUG / CHAT
FILE: /mnt/d/LIMYWORLD/limyworldstart/plugin-src/ru/limyworld/townhelper/gui/ChatInputCollector.java
CLASS: ChatInputCollector
METHOD: onChat(AsyncPlayerChatEvent)
DESCRIPTION: The listener does not respect `event.isCancelled()` and operates at `EventPriority.LOWEST` without `ignoreCancelled=true`. If another listener at the same priority cancels the event, this handler may still consume the message.
ROOT CAUSE: Missing `ignoreCancelled = true` on the `@EventHandler` annotation.
EXPLOITABILITY: Low — primarily affects ordering edge cases.
IMPACT: Unexpected GUI input processing or chat bypass in corner cases.
FIX: Add `ignoreCancelled = true`:
```java
@EventHandler(priority = EventPriority.LOWEST, ignoreCancelled = true)
public void onChat(AsyncPlayerChatEvent event) { ... }
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: MEDIUM
CATEGORY: BUG
FILE: /mnt/d/LIMYWORLD/limyworldstart/plugin-src/ru/limyworld/townhelper/gui/AdminMenu.java
CLASS: AdminMenu
METHOD: handlePlayerListClick(Player, int, InventoryClickEvent)
DESCRIPTION: Target player names are parsed from the item display name by stripping the first two characters (`substring(2)`). If the prefix changes or the name contains extra formatting codes, the target name becomes corrupted.
ROOT CAUSE: Hard-coded color-code stripping instead of storing the UUID/name in item NBT or a separate map.
EXPLOITABILITY: Low — staff can select wrong targets.
IMPACT: Mistaken teleports, inventory inspections, punishments.
FIX: Store the target UUID/name in persistent item metadata or a `Map<UUID, UUID>` and retrieve it directly.
CODE EXAMPLE:
```java
meta.getPersistentDataContainer().set(new NamespacedKey(plugin, "target"), PersistentDataType.STRING, target.getUniqueId().toString());
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: MEDIUM
CATEGORY: SECURITY / COMMAND_INJECTION
FILE: /mnt/d/LIMYWORLD/limyworldstart/plugin-src/ru/limyworld/townhelper/gui/PunishMenu.java
CLASS: PunishMenu
METHOD: onClick(...) (slot 32 custom action)
DESCRIPTION: Staff can type an arbitrary punishment command that is executed as the player after `%target%` substitution, with only a basic regex check (`^(give|take|set)$` is applied only to economy sub-actions).
ROOT CAUSE: The custom input is fed directly into `player.performCommand(finalCmd)`.
EXPLOITABILITY: Low-to-Medium — limited to staff who already have `limyworld.staff`, but any permission the staff member holds (including dangerous ones) can be exercised accidentally or maliciously.
IMPACT: Privilege misuse, unintended commands.
FIX: Restrict custom punishments to a fixed set of templates (mute/ban/kick/warn) with validated duration/reason fields.
CODE EXAMPLE:
```java
if (!finalCmd.matches("^(mute|ban|kick|warn)\\s+" + Pattern.quote(targetName) + "\\s+.+")) {
    player.sendMessage("§cНедопустимый шаблон наказания.");
    return;
}
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: MEDIUM
CATEGORY: PERFORMANCE / MC_INTEGRATION
FILE: /mnt/d/LIMYWORLD/limyworldstart/plugin-src/ru/limyworld/townhelper/gui/AdminMenu.java
CLASS: AdminMenu
METHOD: onClick(...) (every logged action)
DESCRIPTION: `plugin.getDbManager().logAdminAction(...)` is invoked synchronously on the main thread for almost every admin GUI click.
ROOT CAUSE: The logging method opens a connection and executes an `INSERT` synchronously.
EXPLOITABILITY: None directly, but a slow/overloaded database stalls the main thread.
IMPACT: Noticeable lag for every moderation action at scale.
FIX: Queue admin logs in memory and flush asynchronously, or call `logAdminAction` inside `Bukkit.getScheduler().runTaskAsynchronously`.
CODE EXAMPLE:
```java
Bukkit.getScheduler().runTaskAsynchronously(plugin, () ->
    plugin.getDbManager().logAdminAction(player.getName(), "GAMEMODE", player.getName(), "Set survival")
);
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: MEDIUM
CATEGORY: BUG / MC_INTEGRATION
FILE: /mnt/d/LIMYWORLD/limyworldstart/plugin-src/ru/limyworld/townhelper/gui/TownyMenu.java
CLASS: TownyMenu
METHOD: handleMainMenuClick(...) / handleSettingsMenuClick(...)
DESCRIPTION: The Towny rank buttons assign `assistant` and `helper` ranks, but there is no validation that those ranks exist in Towny or that the player has permission to assign them. The GUI also calls `player.performCommand("t rank add ...")` which may fail silently.
ROOT CAUSE: No feedback loop checks the result of the Towny command.
EXPLOITABILITY: Low — mostly confusing UX.
IMPACT: Players believe ranks changed when they did not; support tickets.
FIX: Use the Towny API directly (`Resident#addTownRank`, `Town#addTownRank`) and report success/failure in chat.
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: LOW
CATEGORY: SECURITY
FILE: /mnt/d/LIMYWORLD/limyworldstart/plugin-src/ru/limyworld/townhelper/RedisSubscriber.java
CLASS: RedisSubscriber
METHOD: isAllowed(String)
DESCRIPTION: The `broadcast` / `essential:broadcast` / `essentials:broadcast` verbs accept arbitrary arguments, allowing a Redis attacker to send phishing/server-wide messages.
ROOT CAUSE: Only the command label is validated, not message content.
EXPLOITABILITY: Medium if Redis is compromised.
IMPACT: Social-engineering attacks, fake donation links.
FIX: Remove `broadcast` from the whitelist or validate messages against a strict allow-list.
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: LOW
CATEGORY: BUG
FILE: /mnt/d/LIMYWORLD/limyworldstart/plugin-src/ru/limyworld/townhelper/gui/Messages.java
CLASS: Messages
METHOD: constructor
DESCRIPTION: `MainMenu` uses a hard-coded title (`"§8Главное Меню"`) while `ru.yml` defines `menu.title`. Other menus also ignore many localization keys.
ROOT CAUSE: GUI titles and some labels are hard-coded in Java instead of using `messages.get(...)`.
EXPLOITABILITY: None.
IMPACT: Inconsistent localization, harder server customization.
FIX: Load all titles from `messages.get("menu.title")`, etc.
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: LOW
CATEGORY: BUG / MEMORY
FILE: /mnt/d/LIMYWORLD/limyworldstart/plugin-src/ru/limyworld/townhelper/gui/AdminMenu.java
CLASS: AdminMenu
METHOD: (field `targets`)
DESCRIPTION: The `targets` map is never cleaned when an admin disconnects; the entry persists until restart or until the admin clears the target.
ROOT CAUSE: No `PlayerQuitEvent` listener for admin target cleanup.
EXPLOITABILITY: None for abuse, but it leaks a small amount of memory per admin.
IMPACT: Long-running servers accumulate stale entries.
FIX: Add a quit listener or call `targets.remove(uuid)` when the admin quits.
CODE EXAMPLE:
```java
@EventHandler
public void onAdminQuit(PlayerQuitEvent e) {
    targets.remove(e.getPlayer().getUniqueId());
}
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: LOW
CATEGORY: BUG
FILE: /mnt/d/LIMYWORLD/limyworldstart/plugin-src/ru/limyworld/townhelper/PlayerListener.java
CLASS: PlayerListener
METHOD: onPlayerMove(PlayerMoveEvent)
DESCRIPTION: Movement freeze for unauthenticated players compares `double` values with `!=`. For tiny deltas this is usually fine, but the check also fires on yaw/pitch changes, causing unnecessary `setTo` calls.
ROOT CAUSE: Direct floating-point comparison plus broad trigger conditions.
EXPLOITABILITY: None.
IMPACT: Minor extra CPU per locked player movement.
FIX: Check block-position change only:
```java
if (from.getBlockX() != to.getBlockX() || from.getBlockY() != to.getBlockY() || from.getBlockZ() != to.getBlockZ()) {
    event.setTo(from);
}
```
━━━━━━━━━━━━━━━━━━

━━━━━━━━━━━━━━━━━━
SEVERITY: LOW
CATEGORY: CODE_QUALITY
FILE: /mnt/d/LIMYWORLD/limyworldstart/plugin-src/ru/limyworld/townhelper/DatabaseManager.java
CLASS: DatabaseManager
METHOD: multiple
DESCRIPTION: Most database methods call `e.printStackTrace()` instead of using a proper logger.
ROOT CAUSE: Development logging left in production code.
EXPLOITABILITY: None.
IMPACT: Logs go to stdout/stderr and are not controllable via Bukkit logging configuration.
FIX: Use `plugin.getLogger().log(Level.SEVERE, "...", e)` or SLF4J.
━━━━━━━━━━━━━━━━━━

---

## Scalability notes

- **100 players**: Synchronous DB on join/quit is already visible as small lag spikes; admin actions log synchronously and may cause occasional hiccups.
- **500–1k players**: Join/quit storms will produce sustained main-thread stalls. Entity-clear admin actions become dangerous. Redis stats publishing every 100 ticks is fine.
- **5k–50k players**: The current architecture cannot support this scale. Every login must be moved off the main thread; DB pool size (10) and Redis pool (5) are too small; per-player GUI menus created on every open/close are okay but the Towny API calls and Vault calls need caching/batching.

---

## Java plugin sub-score

**42 / 100**

The score is heavily penalized by multiple compile-blocking errors, missing authentication controls, economy overwrite logic, privilege-wiping rank synchronization, and synchronous I/O on the main thread. With the critical compile errors fixed, the score would still be limited by the security and scalability issues above.

---

## Top 10 critical/high issues

1. **Compile failure**: `DatabaseManager.Config` constructed with wrong argument count in `LimyTownHelper.onEnable()`.
2. **Compile failure**: `LimyTownHelper.syncPlayerDataToDb()` calls non-existent `savePlayerData` overload.
3. **Compile failure**: `PlayerListener` calls missing `isBackendLoginRequired()` and `clearLoginAttempts()` methods.
4. **Redis command whitelist allows privilege/item/broadcast abuse** if Redis credentials or publisher are compromised.
5. **LuckPerms rank sync wipes all groups** including donor/staff ranks; `auth.protected-groups` is ignored.
6. **Economy sync overwrites website donate balance** because `economy.save-game-balance-to-users-balance` and `game-balance-column` config values are ignored.
7. **Daily reward claiming is not atomic**; `tryClaimDailyReward` exists but is not used, enabling duplicate rewards.
8. **Synchronous DB I/O on join/quit** blocks the main thread and will not scale past a few hundred players.
9. **No brute-force protection** for `/login` despite `auth.max-login-attempts` and `auth.lockout-seconds` being configured.
10. **Admin entity-clear and admin-logging actions run synchronously** on the main thread and can freeze the server at scale.
