const crypto = require("crypto");
const config = require("./config");

const MAX_TRACKED_ACTORS = 500;
const MAX_TRACKED_DEVICES = 1000;

const dashboardState = {
  mqttConnected: false,
  devices: new Map(),
  logsByActor: new Map(),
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
  return dashboardState.devices.get(username) || {
    clickbotStatus: "UNKNOWN",
    lastStatusAt: null,
    lastStatusDisplay: null,
    lastStatusRaw: null,
  };
}

function getPublicState(username) {
  const deviceState = getDeviceState(username);
  const logs = username ? (dashboardState.logsByActor.get(username) || []) : [];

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

  let actorLogs = dashboardState.logsByActor.get(actor);
  if (!actorLogs) {
    if (dashboardState.logsByActor.size >= MAX_TRACKED_ACTORS) {
      const oldest = dashboardState.logsByActor.keys().next().value;
      if (oldest !== undefined) dashboardState.logsByActor.delete(oldest);
    }
    actorLogs = [];
    dashboardState.logsByActor.set(actor, actorLogs);
  }

  actorLogs.push(logEntry);
  if (actorLogs.length > config.MAX_LOGS) {
    dashboardState.logsByActor.set(actor, actorLogs.slice(-config.MAX_LOGS));
  }
  return logEntry;
}

function updateMqttStatus(connected) {
  dashboardState.mqttConnected = connected;
  broadcastState();
}

function updateClickbotStatus(username, status, rawPayload) {
  const now = new Date();
  if (!dashboardState.devices.has(username) && dashboardState.devices.size >= MAX_TRACKED_DEVICES) {
    const oldest = dashboardState.devices.keys().next().value;
    if (oldest !== undefined) dashboardState.devices.delete(oldest);
  }
  dashboardState.devices.set(username, {
    clickbotStatus: status,
    lastStatusAt: now.toISOString(),
    lastStatusDisplay: formatServerTimestamp(now),
    lastStatusRaw: rawPayload,
  });
  broadcastState(username);
}

function broadcastState(targetUsername) {
  for (const [client, username] of sseClients) {
    if (targetUsername && username !== targetUsername) {
      continue;
    }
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
