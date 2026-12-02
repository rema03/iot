const express = require("express");
const path = require("path");
const cookieParser = require("cookie-parser");
const config = require("./src/config");
const db = require("./src/db");
const mqtt = require("./src/mqtt");

const authRoutes = require("./src/routes/auth");
const apiRoutes = require("./src/routes/api");
const eventRoutes = require("./src/routes/events");

const app = express();

// Middleware
app.set("trust proxy", 1);
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  next();
});
app.use(express.json());
app.use(cookieParser());
app.use(express.static(path.join(__dirname, "public")));

// Routes
app.use("/api", authRoutes);
app.use("/api", apiRoutes);
app.use("/events", eventRoutes);

// Initialize and Start
async function startServer() {
  try {
    await db.initDb();
    mqtt.initMqtt();
    
    app.listen(config.PORT, () => {
      console.log(`IoT Clickbot dashboard server running on port ${config.PORT}`);
    });
  } catch (error) {
    console.error("서버 시작 실패:", error);
    process.exit(1);
  }
}

startServer();
