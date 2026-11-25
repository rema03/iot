const express = require("express");
const jwt = require("jsonwebtoken");
const config = require("../config");
const state = require("../state");

const router = express.Router();

router.get("/", (req, res) => {
  const token = (req.cookies && req.cookies.jimin_token) ||
                (req.headers["authorization"] && req.headers["authorization"].split(" ")[1]);
  if (!token) return res.status(401).end();

  let secret;
  try {
    secret = config.getJwtSecret();
  } catch {
    return res.status(500).end();
  }

  jwt.verify(token, secret, { algorithms: ["HS256"] }, (err, payload) => {
    if (err) return res.status(403).end();

    const username = (typeof payload.username === "string" && /^[A-Za-z0-9_-]{3,32}$/.test(payload.username))
      ? payload.username
      : String(payload.sub || "").replace(/[^A-Za-z0-9_-]/g, "") || "user";

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders();

    // Send initial state
    res.write(`data: ${JSON.stringify(state.getPublicState(username))}\n\n`);
    state.addSseClient(res, username);

    const keepAlive = setInterval(() => {
      if (res.writableEnded || res.destroyed) {
        clearInterval(keepAlive);
        state.removeSseClient(res);
        return;
      }
      res.write("event: ping\ndata: {}\n\n");
    }, 25000);

    req.on("close", () => {
      clearInterval(keepAlive);
      state.removeSseClient(res);
      res.end();
    });
  });
});

module.exports = router;
