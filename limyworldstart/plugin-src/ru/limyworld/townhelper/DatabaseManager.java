package ru.limyworld.townhelper;

import com.google.gson.Gson;
import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;
import org.bukkit.entity.Player;
import redis.clients.jedis.Jedis;

import java.io.File;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.UUID;

/**
 * Owns the JDBC connection pool and all SQL queries used by the plugin.
 * Configuration is injected via constructor; no credentials are hard-coded.
 */
public class DatabaseManager {

    /**
     * Immutable configuration bag. Built by the main plugin class from config.yml.
     */
    public static final class Config {
        public final String jdbcUrl;
        public final String username;
        public final String password;
        public final String driver;
        public final int maxPoolSize;
        public final long connectionTimeoutMs;
        public final long idleTimeoutMs;
        public final long maxLifetimeMs;

        public final String sqlitePath;
        public final int sqliteMaxPoolSize;
        public final long sqliteConnectionTimeoutMs;
        public final boolean failClosed;

        public Config(String jdbcUrl, String username, String password, String driver,
                      int maxPoolSize, long connectionTimeoutMs, long idleTimeoutMs, long maxLifetimeMs,
                      String sqlitePath, int sqliteMaxPoolSize, long sqliteConnectionTimeoutMs,
                      boolean failClosed) {
            this.jdbcUrl = jdbcUrl;
            this.username = username;
            this.password = password;
            this.driver = driver;
            this.maxPoolSize = maxPoolSize;
            this.connectionTimeoutMs = connectionTimeoutMs;
            this.idleTimeoutMs = idleTimeoutMs;
            this.maxLifetimeMs = maxLifetimeMs;
            this.sqlitePath = sqlitePath;
            this.sqliteMaxPoolSize = sqliteMaxPoolSize;
            this.sqliteConnectionTimeoutMs = sqliteConnectionTimeoutMs;
            this.failClosed = failClosed;
        }
    }

    private final Config config;
    private HikariDataSource dataSource;
    private RedisPublisher redisPublisher;
    private static final Gson GSON = new Gson();
    private boolean adminLogsTableCreated = false;

    public DatabaseManager(Config config) {
        this(config, null);
    }

    public DatabaseManager(Config config, RedisPublisher redisPublisher) {
        this.config = config;
        this.redisPublisher = redisPublisher;
        try {
            HikariConfig hikari = new HikariConfig();
            hikari.setJdbcUrl(config.jdbcUrl);
            hikari.setUsername(config.username);
            hikari.setPassword(config.password);
            hikari.setDriverClassName(config.driver);
            hikari.setMaximumPoolSize(config.maxPoolSize);
            hikari.setConnectionTimeout(config.connectionTimeoutMs);
            hikari.setIdleTimeout(config.idleTimeoutMs);
            hikari.setMaxLifetime(config.maxLifetimeMs);

            this.dataSource = new HikariDataSource(hikari);

            // Test connection
            try (Connection conn = dataSource.getConnection()) {
                System.out.println("[LimyTownHelper] Successfully connected to primary database.");
            }
        } catch (Exception e) {
            System.err.println("[LimyTownHelper] Primary database connection failed: " + e.getMessage());
            if (this.dataSource != null) {
                this.dataSource.close();
                this.dataSource = null;
            }
            if (config.failClosed) {
                System.err.println("[LimyTownHelper] fail-closed=true — SQLite fallback disabled. Plugin will not start.");
                return;
            }
            System.err.println("[LimyTownHelper] Falling back to SQLite (fail-closed=false).");
            initSqliteFallback();
        }
    }

    private void initSqliteFallback() {
        try {
            String resolvedPath = resolveSqlitePath(config.sqlitePath);
            // Ensure parent directory exists so the SQLite driver can create the file.
            File dbFile = new File(resolvedPath);
            File parent = dbFile.getAbsoluteFile().getParentFile();
            if (parent != null && !parent.exists() && !parent.mkdirs()) {
                System.err.println("[LimyTownHelper] Could not create SQLite parent directory: " + parent);
            }

            HikariConfig hikari = new HikariConfig();
            hikari.setJdbcUrl("jdbc:sqlite:" + resolvedPath);
            hikari.setDriverClassName("org.sqlite.JDBC");
            hikari.setMaximumPoolSize(config.sqliteMaxPoolSize);
            hikari.setConnectionTimeout(config.sqliteConnectionTimeoutMs);

            this.dataSource = new HikariDataSource(hikari);
            System.out.println("[LimyTownHelper] SQLite fallback database initialized at " + resolvedPath);
        } catch (Exception ex) {
            System.err.println("[LimyTownHelper] SQLite fallback initialization failed: " + ex.getMessage());
        }
    }

    private static String resolveSqlitePath(String configuredPath) {
        if (configuredPath == null || configuredPath.isEmpty()) {
            return "plugins/limboauth/limboauth.db";
        }
        File f = new File(configuredPath);
        // Absolute paths are used as-is; relative paths are resolved against the
        // server working directory (the directory containing the server JAR).
        return f.isAbsolute() ? configuredPath : new File(configuredPath).getPath();
    }

    public boolean isAvailable() {
        return dataSource != null && !dataSource.isClosed();
    }

    private String getCacheKey(String nickname) {
        return "limyworld:cache:player:" + nickname.toLowerCase();
    }

    public void invalidateCache(String nickname) {
        if (redisPublisher == null) return;
        try (Jedis jedis = redisPublisher.getResource()) {
            if (jedis != null) {
                jedis.del(getCacheKey(nickname));
            }
        } catch (Exception e) {
            // ignore
        }
    }

    public void close() {
        if (dataSource != null && !dataSource.isClosed()) {
            dataSource.close();
        }
    }

    public Connection getConnection() throws SQLException {
        if (dataSource == null) {
            throw new SQLException("DatabaseManager is not initialized.");
        }
        return dataSource.getConnection();
    }

    /**
     * Checks if a player is banned. Supports both SQLite and PostgreSQL.
     */
    public boolean isPlayerBanned(UUID uuid) {
        // Use TRUE literal, which is supported by both PostgreSQL and SQLite (>= 3.23).
        String query = "SELECT b.id FROM bans b JOIN users u ON b.user_id = u.id WHERE u.uuid = ? AND b.is_active = TRUE AND (b.expires_at IS NULL OR b.expires_at > CURRENT_TIMESTAMP)";

        try (Connection conn = getConnection();
             PreparedStatement ps = conn.prepareStatement(query)) {
            ps.setString(1, uuid.toString());
            try (ResultSet rs = ps.executeQuery()) {
                return rs.next();
            }
        } catch (SQLException e) {
            e.printStackTrace();
        }
        return false;
    }

    /**
     * Load player statistics from database.
     */
    public PlayerStats loadPlayerData(Player player, String gameBalanceColumn) {
        String nickname = player.getName();
        String cacheKey = getCacheKey(nickname);
        if (redisPublisher != null) {
            try (Jedis jedis = redisPublisher.getResource()) {
                if (jedis != null) {
                    String cached = jedis.get(cacheKey);
                    if (cached != null) {
                        return GSON.fromJson(cached, PlayerStats.class);
                    }
                }
            } catch (Exception e) {
                // fallback to database
            }
        }

        String balCol = (gameBalanceColumn != null && !gameBalanceColumn.isEmpty())
                ? sanitizeColumn(gameBalanceColumn)
                : "balance";
        String query = "SELECT " + balCol + ", rank, state, playtime, kills, deaths, login_ip, login_date, telegram_id, two_factor_enabled FROM users WHERE LOWER(nickname) = LOWER(?)";
        try (Connection conn = getConnection();
             PreparedStatement ps = conn.prepareStatement(query)) {
            ps.setString(1, nickname);
            try (ResultSet rs = ps.executeQuery()) {
                if (rs.next()) {
                    Long tgId = rs.getObject("telegram_id") != null ? rs.getObject("telegram_id") instanceof Number ? ((Number) rs.getObject("telegram_id")).longValue() : null : null;
                    boolean tfe = rs.getBoolean("two_factor_enabled");
                    PlayerStats stats = new PlayerStats(
                            rs.getDouble(balCol),
                            rs.getString("rank"),
                            rs.getString("state"),
                            rs.getLong("playtime"),
                            rs.getInt("kills"),
                            rs.getInt("deaths"),
                            rs.getString("login_ip"),
                            rs.getObject("login_date") != null ? rs.getLong("login_date") : null,
                            tgId,
                            tfe
                    );

                    if (redisPublisher != null) {
                        try (Jedis jedis = redisPublisher.getResource()) {
                            if (jedis != null) {
                                jedis.setex(cacheKey, 300, GSON.toJson(stats));
                            }
                        } catch (Exception e) {
                            // ignore
                        }
                    }
                    return stats;
                }
            }
        } catch (SQLException e) {
            e.printStackTrace();
        }
        return null;
    }

    /**
     * Persists play session stats. When {@code writeBalance} is false, site donate balance
     * is left untouched and game balance is written to {@code gameBalanceColumn} if present.
     */
    public void savePlayerData(Player player, double balance, String rank, String state,
                               long playtime, int kills, int deaths,
                               boolean writeBalance, String gameBalanceColumn) {
        String query;
        if (writeBalance) {
            query = "UPDATE users SET balance = ?, rank = ?, state = ?, playtime = ?, kills = ?, deaths = ?, uuid = ? WHERE LOWER(nickname) = LOWER(?)";
        } else if (gameBalanceColumn != null && !gameBalanceColumn.isEmpty()) {
            // game_balance is separate from website donate balance
            query = "UPDATE users SET " + sanitizeColumn(gameBalanceColumn) + " = ?, rank = ?, state = ?, playtime = ?, kills = ?, deaths = ?, uuid = ? WHERE LOWER(nickname) = LOWER(?)";
        } else {
            query = "UPDATE users SET rank = ?, state = ?, playtime = ?, kills = ?, deaths = ?, uuid = ? WHERE LOWER(nickname) = LOWER(?)";
        }

        try (Connection conn = getConnection();
             PreparedStatement ps = conn.prepareStatement(query)) {
            int i = 1;
            if (writeBalance || (gameBalanceColumn != null && !gameBalanceColumn.isEmpty())) {
                ps.setDouble(i++, balance);
            }
            ps.setString(i++, rank);
            ps.setString(i++, state);
            ps.setLong(i++, playtime);
            ps.setInt(i++, kills);
            ps.setInt(i++, deaths);
            ps.setString(i++, player.getUniqueId().toString());
            ps.setString(i, player.getName());
            ps.executeUpdate();
            invalidateCache(player.getName());
        } catch (SQLException e) {
            // Column may be missing before migration 06 — retry without game_balance.
            if (!writeBalance && gameBalanceColumn != null) {
                savePlayerData(player, balance, rank, state, playtime, kills, deaths, false, null);
                return;
            }
            e.printStackTrace();
        }
    }

    /** Only allow simple identifier column names to avoid SQL injection via config. */
    private static String sanitizeColumn(String name) {
        if (name == null || !name.matches("^[a-zA-Z_][a-zA-Z0-9_]*$")) {
            throw new IllegalArgumentException("Invalid column name: " + name);
        }
        return name;
    }

    public void insertPlayerIfAbsent(Player player) {
        String query;
        boolean isSqlite = false;
        try (Connection conn = getConnection()) {
            String dbProduct = conn.getMetaData().getDatabaseProductName().toLowerCase();
            isSqlite = dbProduct.contains("sqlite");
        } catch (SQLException e) {
            // fallback
        }

        if (isSqlite) {
            query = "INSERT OR IGNORE INTO users (nickname, uuid, password_hash, balance, rank, state, playtime, kills, deaths) "
                  + "VALUES (?, ?, '', 0.0, 'player', '', 0, 0, 0)";
        } else {
            query = "INSERT INTO users (nickname, uuid, password_hash, balance, rank, state, playtime, kills, deaths) "
                  + "VALUES (?, ?, '', 0.0, 'player', '', 0, 0, 0) "
                  + "ON CONFLICT (nickname) DO NOTHING";
        }

        try (Connection conn = getConnection();
             PreparedStatement ps = conn.prepareStatement(query)) {
            ps.setString(1, player.getName());
            ps.setString(2, player.getUniqueId().toString());
            ps.executeUpdate();
        } catch (SQLException e) {
            e.printStackTrace();
        }
    }


    /**
     * Stores the bcrypt/argon2 hash for a player. Used by /register.
     */
    public void storePasswordHash(Player player, String hash, long regDateMs, String registrationIp) {
        // Do NOT set email_verified — in-game registration must not bypass website email verification.
        String query = "UPDATE users SET password_hash = ?, reg_date = ?, registration_ip = ? WHERE LOWER(nickname) = LOWER(?)";
        try (Connection conn = getConnection();
             PreparedStatement ps = conn.prepareStatement(query)) {
            ps.setString(1, hash);
            ps.setLong(2, regDateMs);
            ps.setString(3, registrationIp);
            ps.setString(4, player.getName());
            ps.executeUpdate();
            invalidateCache(player.getName());
        } catch (SQLException e) {
            e.printStackTrace();
        }
    }

    /**
     * Returns the stored password hash for a player or null if not present.
     */
    public String loadPasswordHash(String nickname) {
        String query = "SELECT password_hash FROM users WHERE LOWER(nickname) = LOWER(?)";
        try (Connection conn = getConnection();
             PreparedStatement ps = conn.prepareStatement(query)) {
            ps.setString(1, nickname);
            try (ResultSet rs = ps.executeQuery()) {
                if (rs.next()) {
                    return rs.getString("password_hash");
                }
            }
        } catch (SQLException e) {
            e.printStackTrace();
        }
        return null;
    }

    /**
     * Records the most recent successful /login. Used for analytics, NOT for SSO bypass.
     */
    public void recordLogin(String nickname, String playerIp, long loginDateMs) {
        String query = "UPDATE users SET login_ip = ?, login_date = ? WHERE LOWER(nickname) = LOWER(?)";
        try (Connection conn = getConnection();
             PreparedStatement ps = conn.prepareStatement(query)) {
            ps.setString(1, playerIp);
            ps.setLong(2, loginDateMs);
            ps.setString(3, nickname);
            ps.executeUpdate();
            invalidateCache(nickname);
        } catch (SQLException e) {
            e.printStackTrace();
        }
    }

    /**
     * Updates the password hash for a player (used by in-game /changepassword).
     */
    public void updatePasswordHash(String nickname, String newHash) {
        String query = "UPDATE users SET password_hash = ? WHERE LOWER(nickname) = LOWER(?)";
        try (Connection conn = getConnection();
             PreparedStatement ps = conn.prepareStatement(query)) {
            ps.setString(1, newHash);
            ps.setString(2, nickname);
            ps.executeUpdate();
            invalidateCache(nickname);
        } catch (SQLException e) {
            e.printStackTrace();
        }
    }

    public void updatePlayerRank(String nickname, String rank) {
        String query = "UPDATE users SET rank = ? WHERE LOWER(nickname) = LOWER(?)";
        try (Connection conn = getConnection();
             PreparedStatement ps = conn.prepareStatement(query)) {
            ps.setString(1, rank);
            ps.setString(2, nickname);
            ps.executeUpdate();
            invalidateCache(nickname);
        } catch (SQLException e) {
            e.printStackTrace();
        }
    }

    /**
     * Returns the email address for a player, or null.
     */
    public String loadEmail(String nickname) {
        String query = "SELECT email FROM users WHERE LOWER(nickname) = LOWER(?)";
        try (Connection conn = getConnection();
             PreparedStatement ps = conn.prepareStatement(query)) {
            ps.setString(1, nickname);
            try (ResultSet rs = ps.executeQuery()) {
                if (rs.next()) {
                    return rs.getString("email");
                }
            }
        } catch (SQLException e) {
            e.printStackTrace();
        }
        return null;
    }

    /**
     * Sets or updates the email for a player.
     */
    public void updateEmail(String nickname, String email) {
        String query = "UPDATE users SET email = ? WHERE LOWER(nickname) = LOWER(?)";
        try (Connection conn = getConnection();
             PreparedStatement ps = conn.prepareStatement(query)) {
            ps.setString(1, email);
            ps.setString(2, nickname);
            ps.executeUpdate();
            invalidateCache(nickname);
        } catch (SQLException e) {
            e.printStackTrace();
        }
    }

    /**
     * Returns the TOTP secret for a player, or null if 2FA is not enabled.
     */
    public String loadTotpToken(String nickname) {
        String query = "SELECT totp_token FROM users WHERE LOWER(nickname) = LOWER(?)";
        try (Connection conn = getConnection();
             PreparedStatement ps = conn.prepareStatement(query)) {
            ps.setString(1, nickname);
            try (ResultSet rs = ps.executeQuery()) {
                if (rs.next()) {
                    return rs.getString("totp_token");
                }
            }
        } catch (SQLException e) {
            e.printStackTrace();
        }
        return null;
    }

    /**
     * Sets or clears the TOTP secret for a player. Pass null to disable 2FA.
     */
    public void updateTotpToken(String nickname, String token) {
        String query = "UPDATE users SET totp_token = ? WHERE LOWER(nickname) = LOWER(?)";
        try (Connection conn = getConnection();
             PreparedStatement ps = conn.prepareStatement(query)) {
            if (token == null) {
                ps.setNull(1, java.sql.Types.VARCHAR);
            } else {
                ps.setString(1, token);
            }
            ps.setString(2, nickname);
            ps.executeUpdate();
            invalidateCache(nickname);
        } catch (SQLException e) {
            e.printStackTrace();
        }
    }

    /**
     * Generates and stores a 2FA OTP for a player.
     * @return the generated 6-digit code
     */
    /**
     * Creates a 2FA OTP. Stores SHA-256 hash in DB; returns plaintext code for delivery only.
     */
    public String createOtp(String nickname, String action) {
        String queryUserId = "SELECT id FROM users WHERE LOWER(nickname) = LOWER(?)";
        String insertOtp = "INSERT INTO telegram_otp_codes (user_id, code, action, expires_at) VALUES (?, ?, ?, ?)";

        try (Connection conn = getConnection();
             PreparedStatement psId = conn.prepareStatement(queryUserId)) {
            psId.setString(1, nickname);
            try (ResultSet rs = psId.executeQuery()) {
                if (rs.next()) {
                    int userId = rs.getInt("id");
                    String code = String.format("%06d", new java.security.SecureRandom().nextInt(1000000));
                    String codeHash = sha256Hex(code);
                    try (PreparedStatement psInsert = conn.prepareStatement(insertOtp)) {
                        psInsert.setInt(1, userId);
                        psInsert.setString(2, codeHash);
                        psInsert.setString(3, action);
                        psInsert.setTimestamp(4, new java.sql.Timestamp(System.currentTimeMillis() + 5 * 60 * 1000));
                        psInsert.executeUpdate();
                        return code;
                    }
                }
            }
        } catch (SQLException e) {
            e.printStackTrace();
        }
        return null;
    }

    /**
     * Validates a 2FA OTP. Accepts SHA-256 stored hashes; also accepts legacy plaintext rows
     * for one migration window.
     */
    public boolean validateOtp(String nickname, String code, String action) {
        String query = "SELECT o.id, o.code FROM telegram_otp_codes o JOIN users u ON o.user_id = u.id " +
                       "WHERE LOWER(u.nickname) = LOWER(?) AND o.action = ? AND o.expires_at > ?";
        String deleteQuery = "DELETE FROM telegram_otp_codes WHERE id = ?";
        String codeHash = sha256Hex(code);

        try (Connection conn = getConnection();
             PreparedStatement ps = conn.prepareStatement(query)) {
            ps.setString(1, nickname);
            ps.setString(2, action);
            ps.setTimestamp(3, new java.sql.Timestamp(System.currentTimeMillis()));
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) {
                    String stored = rs.getString("code");
                    boolean match = codeHash.equalsIgnoreCase(stored) || code.equals(stored);
                    if (!match) continue;
                    int otpId = rs.getInt("id");
                    try (PreparedStatement psDel = conn.prepareStatement(deleteQuery)) {
                        psDel.setInt(1, otpId);
                        psDel.executeUpdate();
                    }
                    return true;
                }
            }
        } catch (SQLException e) {
            e.printStackTrace();
        }
        return false;
    }

    private static String sha256Hex(String input) {
        try {
            java.security.MessageDigest md = java.security.MessageDigest.getInstance("SHA-256");
            byte[] dig = md.digest(input.getBytes(java.nio.charset.StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(dig.length * 2);
            for (byte b : dig) {
                sb.append(String.format("%02x", b));
            }
            return sb.toString();
        } catch (java.security.NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 not available", e);
        }
    }

    public int getDailyStreak(String nickname) {
        String query = "SELECT daily_streak FROM users WHERE LOWER(nickname) = LOWER(?)";
        try (Connection conn = getConnection();
             PreparedStatement ps = conn.prepareStatement(query)) {
            ps.setString(1, nickname);
            try (ResultSet rs = ps.executeQuery()) {
                if (rs.next()) {
                    return rs.getInt("daily_streak");
                }
            }
        } catch (SQLException e) {
            e.printStackTrace();
        }
        return 0;
    }

    public long getLastRewardClaim(String nickname) {
        String query = "SELECT last_reward_claim FROM users WHERE LOWER(nickname) = LOWER(?)";
        try (Connection conn = getConnection();
             PreparedStatement ps = conn.prepareStatement(query)) {
            ps.setString(1, nickname);
            try (ResultSet rs = ps.executeQuery()) {
                if (rs.next()) {
                    return rs.getLong("last_reward_claim");
                }
            }
        } catch (SQLException e) {
            e.printStackTrace();
        }
        return 0;
    }

    public void updateDailyReward(String nickname, int newStreak, long claimTime) {
        String query = "UPDATE users SET daily_streak = ?, last_reward_claim = ? WHERE LOWER(nickname) = LOWER(?)";
        try (Connection conn = getConnection();
             PreparedStatement ps = conn.prepareStatement(query)) {
            ps.setInt(1, newStreak);
            ps.setLong(2, claimTime);
            ps.setString(3, nickname);
            ps.executeUpdate();
            invalidateCache(nickname);
        } catch (SQLException e) {
            e.printStackTrace();
        }
    }

    /**
     * Atomic claim: succeeds only if last_reward_claim still equals expectedLastClaim.
     * Prevents double-claim races from concurrent clicks/servers.
     *
     * @return true if this caller won the claim
     */
    public boolean tryClaimDailyReward(String nickname, int newStreak, long claimTime, long expectedLastClaim) {
        String query = "UPDATE users SET daily_streak = ?, last_reward_claim = ? "
                + "WHERE LOWER(nickname) = LOWER(?) AND COALESCE(last_reward_claim, 0) = ?";
        try (Connection conn = getConnection();
             PreparedStatement ps = conn.prepareStatement(query)) {
            ps.setInt(1, newStreak);
            ps.setLong(2, claimTime);
            ps.setString(3, nickname);
            ps.setLong(4, expectedLastClaim);
            int updated = ps.executeUpdate();
            if (updated > 0) {
                invalidateCache(nickname);
                return true;
            }
            return false;
        } catch (SQLException e) {
            e.printStackTrace();
            return false;
        }
    }

    public void logAdminAction(String admin, String action, String target, String details) {
        ensureAdminLogsTable();
        
        String insertQuery = "INSERT INTO admin_logs (admin, action, target, details) VALUES (?, ?, ?, ?)";
        try (Connection conn = getConnection();
             PreparedStatement psInsert = conn.prepareStatement(insertQuery)) {
            psInsert.setString(1, admin);
            psInsert.setString(2, action);
            psInsert.setString(3, target != null ? target : "");
            psInsert.setString(4, details != null ? details : "");
            psInsert.executeUpdate();
        } catch (SQLException e) {
            e.printStackTrace();
        }
    }

    private void ensureAdminLogsTable() {
        if (adminLogsTableCreated) return;
        
        String createTableQuery = "CREATE TABLE IF NOT EXISTS admin_logs (" +
                "timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP, " +
                "admin VARCHAR(64), " +
                "action VARCHAR(64), " +
                "target VARCHAR(64), " +
                "details VARCHAR(255)" +
                ")";
        try (Connection conn = getConnection();
             PreparedStatement psCreate = conn.prepareStatement(createTableQuery)) {
            psCreate.executeUpdate();
            adminLogsTableCreated = true;
        } catch (SQLException e) {
            e.printStackTrace();
        }
    }

    public static class PlayerStats {
        public final double balance;
        public final String rank;
        public final String state;
        public final long playtime;
        public final int kills;
        public final int deaths;
        public final String loginIp;
        public final Long loginDate;
        public final Long telegramId;
        public final boolean twoFactorEnabled;

        public PlayerStats(double balance, String rank, String state, long playtime, int kills, int deaths, String loginIp, Long loginDate, Long telegramId, boolean twoFactorEnabled) {
            this.balance = balance;
            this.rank = rank;
            this.state = state;
            this.playtime = playtime;
            this.kills = kills;
            this.deaths = deaths;
            this.loginIp = loginIp;
            this.loginDate = loginDate;
            this.telegramId = telegramId;
            this.twoFactorEnabled = twoFactorEnabled;
        }
    }
}
