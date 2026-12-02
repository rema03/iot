const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const config = require("../config");
const db = require("../db");

// SSO 자동 생성된 유저를 캐시 (sub -> username 매핑, 크기 상한 적용)
const knownUsers = new Map();
const MAX_KNOWN_USERS = 2000;
const VALID_TOPIC_USERNAME = /^[A-Za-z0-9_-]{3,32}$/;

const TOKEN_VERIFY_CACHE_TTL_MS = 15 * 1000;
const verifiedTokenCache = new Map();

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

function isAllowedStateChangeOrigin(req) {
  const fetchSite = req.headers["sec-fetch-site"];
  if (fetchSite && !["same-origin", "same-site", "none"].includes(fetchSite)) {
    return false;
  }
  const origin = req.headers.origin;
  if (origin) {
    try {
      return isAllowedHost(new URL(origin).hostname);
    } catch {
      return false;
    }
  }
  const referer = req.headers.referer;
  if (referer) {
    try {
      return isAllowedHost(new URL(referer).hostname);
    } catch {
      return false;
    }
  }
  return true;
}

function extractToken(req) {
  if (req.cookies && req.cookies.jimin_token) {
    return { token: req.cookies.jimin_token, usedCookieAuth: true };
  }
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    return { token: authHeader.substring(7).trim(), usedCookieAuth: false };
  }
  return { token: null, usedCookieAuth: false };
}

function resolveSafeUsername(payload) {
  if (typeof payload.username === "string" && VALID_TOPIC_USERNAME.test(payload.username)) {
    return payload.username;
  }
  const fallback = String(payload.sub || "").replace(/[^A-Za-z0-9_-]/g, "");
  return fallback || null;
}

async function verifyWithAccountsService(token) {
  if (!config.ACCOUNTS_INTERNAL_URL) return true;

  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  const now = Date.now();
  const cached = verifiedTokenCache.get(tokenHash);
  if (cached && cached.expiresAt > now) {
    return cached.valid;
  }

  try {
    const res = await fetch(`${config.ACCOUNTS_INTERNAL_URL}/api/auth/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
      signal: AbortSignal.timeout(1500),
    });
    const valid = res.ok;
    if (verifiedTokenCache.size >= 1000) {
      const oldest = verifiedTokenCache.keys().next().value;
      if (oldest !== undefined) verifiedTokenCache.delete(oldest);
    }
    verifiedTokenCache.set(tokenHash, { valid, expiresAt: now + TOKEN_VERIFY_CACHE_TTL_MS });
    return valid;
  } catch {
    return true;
  }
}

async function verifyRequestToken(req) {
  const { token, usedCookieAuth } = extractToken(req);
  if (!token) return { status: 401, error: "인증이 필요합니다.", usedCookieAuth };

  let secret;
  try {
    secret = config.getJwtSecret();
  } catch (err) {
    console.error("JWT config error:", err.message);
    return { status: 500, error: "서버 인증 설정 오류입니다.", usedCookieAuth };
  }

  let payload;
  try {
    payload = jwt.verify(token, secret, { algorithms: ["HS256"] });
  } catch {
    return { status: 401, error: "유효하지 않은 토큰입니다.", usedCookieAuth };
  }

  const stillActive = await verifyWithAccountsService(token);
  if (!stillActive) {
    return { status: 401, error: "세션이 만료되었습니다.", usedCookieAuth };
  }

  const username = resolveSafeUsername(payload);
  if (!username) {
    return { status: 401, error: "유효한 사용자 식별자가 없습니다.", usedCookieAuth };
  }

  return { status: 200, payload, username, usedCookieAuth };
}

async function syncUserRecord(userId, currentUsername) {
  if (!userId) return;
  const cachedUsername = knownUsers.get(userId);
  if (cachedUsername === currentUsername) return;

  try {
    const userById = await db.get("SELECT * FROM users WHERE id = ?", [userId]);
    const conflictingByUsername = await db.get(
      "SELECT * FROM users WHERE username = ? AND id != ?",
      [currentUsername, userId]
    );

    if (conflictingByUsername) {
      await db.run(
        "UPDATE users SET username = ? WHERE id = ?",
        [`${conflictingByUsername.username}_${Date.now()}`, conflictingByUsername.id]
      );
    }

    if (!userById) {
      await db.run(
        "INSERT INTO users (id, username, password) VALUES (?, ?, ?)",
        [userId, currentUsername, "sso-user-dummy"]
      );
    } else if (userById.username !== currentUsername) {
      await db.run(
        "UPDATE users SET username = ? WHERE id = ?",
        [currentUsername, userId]
      );
    }

    if (knownUsers.size >= MAX_KNOWN_USERS) {
      const oldest = knownUsers.keys().next().value;
      if (oldest !== undefined) knownUsers.delete(oldest);
    }
    knownUsers.set(userId, currentUsername);
  } catch (e) {
    console.error("Error auto-creating or syncing user", e);
  }
}

const authenticateToken = async (req, res, next) => {
  const result = await verifyRequestToken(req);
  if (result.status !== 200) {
    return res.status(result.status).json({ message: result.error });
  }

  if (result.usedCookieAuth && !["GET", "HEAD", "OPTIONS"].includes(req.method) && !isAllowedStateChangeOrigin(req)) {
    return res.status(403).json({ message: "허용되지 않은 요청 출처입니다." });
  }

  req.user = { ...result.payload, username: result.username };
  const userId = String(result.payload.sub || "").trim();
  await syncUserRecord(userId, result.username);

  next();
};

module.exports = authenticateToken;
module.exports.verifyRequestToken = verifyRequestToken;
module.exports.isAllowedHost = isAllowedHost;
