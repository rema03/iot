const express = require("express");
const state = require("../state");
const { verifyRequestToken } = require("../middleware/auth");

const router = express.Router();

router.get("/", async (req, res) => {
  const result = await verifyRequestToken(req);
  if (result.status !== 200) {
    return res.status(result.status).end();
  }

  const username = result.username;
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

module.exports = router;
