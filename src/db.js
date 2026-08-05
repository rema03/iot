const sqlite3 = require("sqlite3").verbose();
const path = require("path");
const bcrypt = require("bcryptjs");
const config = require("./config");

const dbPath = path.isAbsolute(config.DB_PATH) 
  ? config.DB_PATH 
  : path.join(__dirname, "..", config.DB_PATH);

const db = new sqlite3.Database(dbPath);
db.run("PRAGMA journal_mode = WAL;");

function initDb() {
  return new Promise((resolve, reject) => {
    db.serialize(() => {
      db.run(`
        CREATE TABLE IF NOT EXISTS users (
          username TEXT PRIMARY KEY,
          password TEXT NOT NULL
        )
      `, (err) => {
        if (err) return reject(err);
      });

      if (config.DEMO_ACCOUNT.enabled) {
        const { username, password } = config.DEMO_ACCOUNT;
        db.get("SELECT * FROM users WHERE username = ?", [username], async (err, row) => {
          if (err) return resolve(); // Resolve even on error to let server start
          if (!row) {
            try {
              const hashedPassword = await bcrypt.hash(password, 10);
              db.run("INSERT INTO users (username, password) VALUES (?, ?)", [username, hashedPassword], (err) => {
                if (err) console.error("Failed to create demo account:", err);
                else console.log(`Demo account created: ${username} / ${password}`);
                resolve();
              });
            } catch (hashErr) {
              console.error("Demo password hashing failed:", hashErr);
              resolve();
            }
          } else {
            resolve();
          }
        });
      } else {
        resolve();
      }
    });
  });
}

module.exports = {
  db,
  initDb,
  get: (sql, params) => new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row)));
  }),
  run: (sql, params) => new Promise((resolve, reject) => {
    db.run(sql, params, function(err) { (err ? reject(err) : resolve(this)); });
  }),
};
