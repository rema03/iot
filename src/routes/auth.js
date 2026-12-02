const express = require("express");
const config = require("../config");
const authenticateToken = require("../middleware/auth");
const { verifyRequestToken, isAllowedHost } = authenticateToken;

const router = express.Router();

function getOriginUrl(req) {
  const fallback = `${req.protocol}://${req.get("host") || "localhost:3000"}`;
  const candidate = req.headers.origin;
  if (candidate) {
    try {
      const parsed = new URL(candidate);
      if ((parsed.protocol === "http:" || parsed.protocol === "https:") && isAllowedHost(parsed.hostname)) {
        return parsed.origin;
      }
    } catch {
      // ignore invalid origin
    }
  }

  const rawProto = String(req.headers["x-forwarded-proto"] || req.protocol || "http").split(",")[0].trim();
  const proto = rawProto === "https" ? "https" : "http";
  const rawHost = String(req.headers["x-forwarded-host"] || req.headers.host || "localhost:3000").split(",")[0].trim();
  try {
    const parsed = new URL(`${proto}://${rawHost}`);
    if (isAllowedHost(parsed.hostname)) {
      return parsed.origin;
    }
  } catch {
    // ignore invalid host
  }
  return fallback;
}

router.post("/signup", async (req, res) => {
  const origin = getOriginUrl(req);
  const redirectUrl = `${config.ACCOUNTS_URL}/signup?callbackUrl=${encodeURIComponent(origin + '/')}`;
  res.json({ redirectUrl });
});

router.post("/login", async (req, res) => {
  const origin = getOriginUrl(req);
  const redirectUrl = `${config.ACCOUNTS_URL}/login?callbackUrl=${encodeURIComponent(origin + '/')}`;
  res.json({ redirectUrl });
});

router.get("/me", authenticateToken, (req, res) => {
  res.json({
    username: req.user.username,
    name: req.user.name,
    email: req.user.email,
    role: req.user.role
  });
});

async function handleAuthStatus(req, res) {
  const result = await verifyRequestToken(req);
  if (result.status === 500) {
    return res.status(500).json({ message: result.error });
  }
  if (result.status !== 200) {
    return res.json({
      isAuthenticated: false,
      user: null,
      accountsUrl: config.ACCOUNTS_URL
    });
  }

  return res.json({
    isAuthenticated: true,
    user: {
      username: result.username,
      name: result.payload.name,
      email: result.payload.email,
      role: result.payload.role
    },
    accountsUrl: config.ACCOUNTS_URL
  });
}

// 클라이언트가 인증 여부 및 accounts URL을 안전하게 조회하는 엔드포인트
router.get("/status", handleAuthStatus);
router.get("/auth/status", handleAuthStatus);

module.exports = router;

