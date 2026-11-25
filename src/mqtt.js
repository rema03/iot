const mqtt = require("mqtt");
const config = require("./config");
const state = require("./state");

let mqttClient = null;

function normalizeClickbotStatus(payload) {
  const value = payload.toString().trim().toUpperCase();
  if (["O", "ACTIVE", "PRESS", "PRESSED", "CLICK", "CLICKING", "1"].includes(value)) {
    return "ACTIVE";
  }
  if (["I", "IDLE", "READY", "RELEASE", "RELEASED", "0"].includes(value)) {
    return "IDLE";
  }
  return null;
}

function usernameFromStatusTopic(topic) {
  if (!topic.endsWith(config.STATUS_TOPIC_SUFFIX)) return null;
  const username = topic.slice(0, -config.STATUS_TOPIC_SUFFIX.length);
  if (!/^[A-Za-z0-9_-]+$/.test(username)) return null;
  return username;
}

function initMqtt() {
  const options = { reconnectPeriod: 3000 };
  if (config.MQTT_USERNAME) {
    options.username = config.MQTT_USERNAME;
    options.password = config.MQTT_PASSWORD;
  }

  mqttClient = mqtt.connect(config.MQTT_URL, options);

  mqttClient.on("connect", () => {
    state.updateMqttStatus(true);
    // 사용자명이 토픽 레벨이 아니라 prefix라 MQTT + wildcard를 쓸 수 없다.
    // demo_IOT/STATUS 형태를 유지하기 위해 전체 구독 후 suffix로 필터링한다.
    const subscribeTopic = "#";
    mqttClient.subscribe(subscribeTopic, (err) => {
      if (err) console.error("MQTT 구독 실패:", err.message);
      else console.log(`구독 중: ${subscribeTopic}`);
    });
    console.log(`MQTT 브로커 연결됨: ${config.MQTT_URL}`);
  });

  mqttClient.on("close", () => {
    state.updateMqttStatus(false);
  });

  mqttClient.on("message", (topic, message) => {
    // STATUS 토픽 suffix가 아닌 메시지는 즉시 무시 (불필요한 파싱 방지)
    if (!topic.endsWith(config.STATUS_TOPIC_SUFFIX)) return;

    const username = usernameFromStatusTopic(topic);
    const normalized = normalizeClickbotStatus(message);
    if (username && normalized) {
      state.updateClickbotStatus(username, normalized, message.toString());
    }
  });

  return mqttClient;
}

function publish(topic, message, options = { qos: 1 }) {
  return new Promise((resolve, reject) => {
    if (!mqttClient || !mqttClient.connected) {
      return reject(new Error("MQTT 클라이언트가 연결되지 않았습니다."));
    }
    mqttClient.publish(topic, message, options, (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
}

function isConnected() {
  return mqttClient && mqttClient.connected;
}

module.exports = {
  initMqtt,
  publish,
  isConnected,
  normalizeClickbotStatus,
  usernameFromStatusTopic
};
