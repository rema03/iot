const express = require("express");
const jwt = require("jsonwebtoken");
const config = require("../config");
const state = require("../state");

const router = express.Router();

router.get("/", (req, res) => {
  const token = (req.cookies && req.cookies.jimin_token) || req.query.token;
  if (!token) return res.status(401).end();

  jwt.verify(token, config.JWT_SECRET, (err, payload) => {
    if (err) return res.status(403).end();
    
    const user = payload;
    if (!user.username && user.sub) user.username = user.username || user.sub;

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders();

    // Send initial state
    res.write(`data: ${JSON.stringify(state.getPublicState(user.username))}\n\n`);
    state.addSseClient(res, user.username);

    const keepAlive = setInterval(() => {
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
