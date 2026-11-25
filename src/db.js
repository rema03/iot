const sqlite3 = require("sqlite3").verbose();
const path = require("path");
const bcrypt = require("bcryptjs");
const config = require("./config");

const dbPath = path.isAbsolute(config.DB_PATH) 
  ? config.DB_PATH 
  : path.join(__dirname, "..", config.DB_PATH);

const db = new sqlite3.Database(dbPath);
db.run("PRAGMA journal_mode = WAL;");

const runSql = (sql, params = []) => new Promise((resolve, reject) => {
  db.run(sql, params, function(err) { (err ? reject(err) : resolve(this)); });
});

const allSql = (sql, params = []) => new Promise((resolve, reject) => {
  db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows)));
});

const getSql = (sql, params = []) => new Promise((resolve, reject) => {
  db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row)));
});

async function initDb() {
  await runSql(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT,
      password TEXT NOT NULL
    )
  `);

  const columns = await allSql("PRAGMA table_info(users)");
  if (columns && !columns.some(col => col.name === 'id')) {
    await runSql("ALTER TABLE users ADD COLUMN id TEXT");
  }

  try {
    await runSql("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username ON users(username)");
  } catch (err) {
    console.warn("Could not enforce unique username index on existing data:", err.message);
  }

  if (config.DEMO_ACCOUNT.enabled) {
    const { username, password } = config.DEMO_ACCOUNT;
    const row = await getSql("SELECT * FROM users WHERE username = ? OR id = ?", [username, username]);
    if (!row) {
      const hashedPassword = await bcrypt.hash(password, 10);
      await runSql("INSERT INTO users (id, username, password) VALUES (?, ?, ?)", [username, username, hashedPassword]);
      console.log(`Demo account created: ${username}`);
    }
  }
}

module.exports = {
  db,
  initDb,
  get: getSql,
  run: runSql,
};
