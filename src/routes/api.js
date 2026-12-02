const express = require("express");
const config = require("../config");
const state = require("../state");
const mqtt = require("../mqtt");
const authenticateToken = require("../middleware/auth");

const router = express.Router();

const clickRateLimits = new Map();
const CLICK_WINDOW_MS = 10 * 1000;
const MAX_CLICKS_PER_WINDOW = 5;

function checkClickRateLimit(username) {
  const now = Date.now();
  const entry = clickRateLimits.get(username);
  if (!entry || now - entry.windowStart > CLICK_WINDOW_MS) {
    if (clickRateLimits.size >= 1000) {
      const oldest = clickRateLimits.keys().next().value;
      if (oldest !== undefined) clickRateLimits.delete(oldest);
    }
    clickRateLimits.set(username, { count: 1, windowStart: now });
    return true;
  }
  if (entry.count >= MAX_CLICKS_PER_WINDOW) {
    return false;
  }
  entry.count += 1;
  return true;
}

function normalizeIp(ip) {
  if (!ip) return "unknown-client";
  return ip.replace("::ffff:", "");
}

router.post("/click", authenticateToken, async (req, res) => {
  if (!mqtt.isConnected()) {
    return res.status(503).json({ ok: false, message: "MQTT 브로커와 연결되지 않았습니다." });
  }

  const username = req.user.username;
  if (!checkClickRateLimit(username)) {
    return res.status(429).json({ ok: false, message: "클릭 요청이 너무 빠릅니다. 잠시 후 다시 시도하세요." });
  }

  const topic = `${username}${config.CONTROL_TOPIC_SUFFIX}`;
  const sourceIp = normalizeIp(req.ip);

  try {
    await mqtt.publish(topic, "O", { qos: 1 });
    const logEntry = state.addLog(username, sourceIp);
    state.broadcastState(username);
    res.json({ ok: true, message: "클릭 신호 전송 완료", logEntry });
  } catch (error) {
    res.status(500).json({ ok: false, message: "신호 전송 실패" });
  }
});

router.get("/state", authenticateToken, (req, res) => {
  res.json(state.getPublicState(req.user.username));
});

module.exports = router;
