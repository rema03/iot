const express = require("express");
const jwt = require("jsonwebtoken");
const config = require("../config");
const authenticateToken = require("../middleware/auth");

const router = express.Router();

function isAllowedHost(hostname) {
  const host = String(hostname || "").toLowerCase();
  return (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host.endsWith(".localhost") ||
    host === "jimindev.com" ||
    host.endsWith(".jimindev.com")
  );
}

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

function handleAuthStatus(req, res) {
  const token = (req.cookies && req.cookies.jimin_token) ||
                (req.headers["authorization"] && req.headers["authorization"].split(" ")[1]);

  if (!token) {
    return res.json({
      isAuthenticated: false,
      user: null,
      accountsUrl: config.ACCOUNTS_URL
    });
  }

  let secret;
  try {
    secret = config.getJwtSecret();
  } catch {
    return res.status(500).json({ message: "서버 인증 설정 오류입니다." });
  }

  jwt.verify(token, secret, { algorithms: ["HS256"] }, (err, payload) => {
    if (err) {
      return res.json({
        isAuthenticated: false,
        user: null,
        accountsUrl: config.ACCOUNTS_URL
      });
    }

    const username = (typeof payload.username === "string" && /^[A-Za-z0-9_-]{3,32}$/.test(payload.username))
      ? payload.username
      : String(payload.sub || "").replace(/[^A-Za-z0-9_-]/g, "");
    return res.json({
      isAuthenticated: true,
      user: {
        username,
        name: payload.name,
        email: payload.email,
        role: payload.role
      },
      accountsUrl: config.ACCOUNTS_URL
    });
  });
}

// 클라이언트가 인증 여부 및 accounts URL을 안전하게 조회하는 엔드포인트
router.get("/status", handleAuthStatus);
router.get("/auth/status", handleAuthStatus);

module.exports = router;

