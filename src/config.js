require('dotenv').config();

function parseBoolean(value, fallback = false) {
  if (value === undefined) return fallback;
  return ["1", "true", "yes", "on"].includes(String(value).toLowerCase());
}

module.exports = {
  PORT: process.env.PORT || 3000,
  MQTT_URL: process.env.MQTT_URL || "mqtt://localhost:1883",
  STATUS_TOPIC_SUFFIX: process.env.MQTT_STATUS_TOPIC_SUFFIX || "_IOT/STATUS",
  CONTROL_TOPIC_SUFFIX: process.env.MQTT_CONTROL_TOPIC_SUFFIX || "_IOT/CLICK",
  JWT_SECRET: process.env.JWT_SECRET,
  ACCOUNTS_URL: process.env.ACCOUNTS_URL || "http://accounts.localhost",
  DB_PATH: process.env.DB_PATH || "./users.db",
  MAX_LOGS: parseInt(process.env.MAX_LOGS || "60", 10),
  TIME_ZONE: process.env.APP_TIME_ZONE || process.env.TZ || "Asia/Seoul",
  DEMO_ACCOUNT: {
    enabled: parseBoolean(process.env.ENABLE_DEMO, true),
    username: process.env.DEMO_USERNAME || "demo",
    password: process.env.DEMO_PASSWORD || "demo"
  }
};
