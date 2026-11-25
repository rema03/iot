const crypto = require("crypto");
const config = require("./config");

const dashboardState = {
  mqttConnected: false,
  devices: {},
  logs: [],
};

const sseClients = new Map();

function formatServerTimestamp(date) {
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: config.TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(date);
}

function getDeviceState(username) {
  return dashboardState.devices[username] || {
    clickbotStatus: "UNKNOWN",
    lastStatusAt: null,
    lastStatusDisplay: null,
    lastStatusRaw: null,
  };
}

function getPublicState(username) {
  const deviceState = getDeviceState(username);
  const logs = username
    ? dashboardState.logs.filter((log) => log.actor === username)
    : dashboardState.logs;

  return {
    mqttConnected: dashboardState.mqttConnected,
    ...deviceState,
    logs,
    serverTimezone: config.TIME_ZONE,
    controlTopicSuffix: config.CONTROL_TOPIC_SUFFIX,
    statusTopicSuffix: config.STATUS_TOPIC_SUFFIX
  };
}

function addLog(actor, sourceIp) {
  const now = new Date();
  const logEntry = {
    id: crypto.randomUUID(),
    actor,
    action: "CLICK",
    sourceIp,
    timestamp: now.toISOString(),
    displayTime: formatServerTimestamp(now),
  };

  dashboardState.logs.push(logEntry);
  if (dashboardState.logs.length > config.MAX_LOGS) {
    dashboardState.logs = dashboardState.logs.slice(-config.MAX_LOGS);
  }
  return logEntry;
}

function updateMqttStatus(connected) {
  dashboardState.mqttConnected = connected;
  broadcastState();
}

function updateClickbotStatus(username, status, rawPayload) {
  const now = new Date();
  dashboardState.devices[username] = {
    clickbotStatus: status,
    lastStatusAt: now.toISOString(),
    lastStatusDisplay: formatServerTimestamp(now),
    lastStatusRaw: rawPayload,
  };
  broadcastState();
}

function broadcastState() {
  for (const [client, username] of sseClients) {
    if (client.writableEnded || client.destroyed) {
      sseClients.delete(client);
      continue;
    }
    try {
      const payload = `data: ${JSON.stringify(getPublicState(username))}\n\n`;
      client.write(payload);
    } catch {
      sseClients.delete(client);
    }
  }
}

function addSseClient(res, username) {
  sseClients.set(res, username);
}

function removeSseClient(res) {
  sseClients.delete(res);
}

module.exports = {
  dashboardState,
  getPublicState,
  addLog,
  updateMqttStatus,
  updateClickbotStatus,
  broadcastState,
  addSseClient,
  removeSseClient,
  formatServerTimestamp
};
