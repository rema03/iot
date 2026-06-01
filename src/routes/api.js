const express = require("express");
const config = require("../config");
const state = require("../state");
const mqtt = require("../mqtt");
const authenticateToken = require("../middleware/auth");

const router = express.Router();

function normalizeIp(ip) {
  if (!ip) return "unknown-client";
  return ip.replace("::ffff:", "");
}

router.post("/click", authenticateToken, async (req, res) => {
  if (!mqtt.isConnected()) {
    return res.status(503).json({ ok: false, message: "MQTT 브로커와 연결되지 않았습니다." });
  }

  const username = req.user.username;
  const topic = `${username}${config.CONTROL_TOPIC_SUFFIX}`;
  const sourceIp = normalizeIp(req.ip);

  try {
    await mqtt.publish(topic, "O", { qos: 1 });
    const logEntry = state.addLog(username, sourceIp);
    state.broadcastState();
    res.json({ ok: true, message: "클릭 신호 전송 완료", logEntry });
  } catch (error) {
    res.status(500).json({ ok: false, message: "신호 전송 실패" });
  }
});

router.get("/state", authenticateToken, (req, res) => {
  res.json(state.getPublicState(req.user.username));
});

module.exports = router;
