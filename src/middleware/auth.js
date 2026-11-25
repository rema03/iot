const jwt = require("jsonwebtoken");
const config = require("../config");
const db = require("../db");

// SSO 자동 생성된 유저를 캐시 (sub -> username 매핑)하여 매 요청마다 DB 조회 방지
const knownUsers = new Map();
const VALID_TOPIC_USERNAME = /^[A-Za-z0-9_-]{3,32}$/;

function resolveSafeUsername(payload) {
  if (typeof payload.username === "string" && VALID_TOPIC_USERNAME.test(payload.username)) {
    return payload.username;
  }
  const fallback = String(payload.sub || "").replace(/[^A-Za-z0-9_-]/g, "");
  return fallback || "user";
}

const authenticateToken = (req, res, next) => {
  const token = (req.cookies && req.cookies.jimin_token) ||
                (req.headers["authorization"] && req.headers["authorization"].split(" ")[1]);

  if (!token) return res.status(401).json({ message: "인증이 필요합니다." });

  let secret;
  try {
    secret = config.getJwtSecret();
  } catch (err) {
    console.error("JWT config error:", err.message);
    return res.status(500).json({ message: "서버 인증 설정 오류입니다." });
  }

  jwt.verify(token, secret, { algorithms: ["HS256"] }, async (err, payload) => {
    if (err) return res.status(403).json({ message: "유효하지 않은 토큰입니다." });

    req.user = payload;
    const userId = String(payload.sub || "").trim();
    const currentUsername = resolveSafeUsername(payload);
    req.user.username = currentUsername;

    if (userId) {
      const cachedUsername = knownUsers.get(userId);
      if (cachedUsername === undefined || cachedUsername !== currentUsername) {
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
          knownUsers.set(userId, currentUsername);
        } catch (e) {
          console.error("Error auto-creating or syncing user", e);
        }
      }
    }

    next();
  });
};

module.exports = authenticateToken;
