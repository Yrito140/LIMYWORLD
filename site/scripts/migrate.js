const sqlite3 = require('sqlite3').verbose();
const fs = require('fs');
const path = require('path');

const dbPath = path.resolve(__dirname, '../../limyworldstart/proxy/plugins/limboauth/limboauth.db');
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Failed to open SQLite database:', err);
    process.exit(1);
  }
});

const sqlPath = path.resolve(__dirname, '../../db/migrations/03_telegram_2fa_sqlite.sql');
const sql = fs.readFileSync(sqlPath, 'utf8');

db.exec(sql, (err) => {
  if (err) {
    console.error('Migration failed:', err);
  } else {
    console.log('SQLite migration applied successfully.');
  }
  db.close();
});
