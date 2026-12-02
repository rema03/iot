require('dotenv').config();

const DEV_JWT_SECRET = 'dev-jwt-secret-change-in-production';
let warnedInsecureSecret = false;

function parseBoolean(value, fallback = false) {
  if (value === undefined) return fallback;
  return ["1", "true", "yes", "on"].includes(String(value).toLowerCase());
}

function getJwtSecret() {
  const secret = process.env.JWT_SECRET && process.env.JWT_SECRET.trim();
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('JWT_SECRET environment variable must be set in production.');
    }
    return DEV_JWT_SECRET;
  }
  if (process.env.NODE_ENV === 'production' && secret === DEV_JWT_SECRET && !warnedInsecureSecret) {
    warnedInsecureSecret = true;
    console.warn('[SECURITY] JWT_SECRET is using the development default in production.');
  }
  return secret;
}

module.exports = {
  PORT: process.env.PORT || 3000,
  MQTT_URL: process.env.MQTT_URL || "mqtt://localhost:1883",
  MQTT_USERNAME: process.env.MQTT_USERNAME || "",
  MQTT_PASSWORD: process.env.MQTT_PASSWORD || "",
  STATUS_TOPIC_SUFFIX: process.env.MQTT_STATUS_TOPIC_SUFFIX || "_IOT/STATUS",
  CONTROL_TOPIC_SUFFIX: process.env.MQTT_CONTROL_TOPIC_SUFFIX || "_IOT/CLICK",
  JWT_SECRET: process.env.JWT_SECRET,
  getJwtSecret,
  ACCOUNTS_URL: process.env.ACCOUNTS_URL || "http://accounts.localhost",
  ACCOUNTS_INTERNAL_URL: (process.env.ACCOUNTS_INTERNAL_URL || "").trim(),
  DB_PATH: process.env.DB_PATH || "./users.db",
  MAX_LOGS: parseInt(process.env.MAX_LOGS || "60", 10),
  TIME_ZONE: process.env.APP_TIME_ZONE || process.env.TZ || "Asia/Seoul",
  DEMO_ACCOUNT: {
    enabled: parseBoolean(process.env.ENABLE_DEMO, false),
    username: process.env.DEMO_USERNAME || "demo",
    password: process.env.DEMO_PASSWORD || "demo"
  }
};
