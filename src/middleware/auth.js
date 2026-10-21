const jwt = require("jsonwebtoken");
const config = require("../config");
const db = require("../db");

// SSO 자동 생성된 유저를 캐시 (sub -> username 매핑)하여 매 요청마다 DB 조회 방지
const knownUsers = new Map();

const authenticateToken = (req, res, next) => {
  const token = (req.cookies && req.cookies.jimin_token) || 
                (req.headers["authorization"] && req.headers["authorization"].split(" ")[1]);

  if (!token) return res.status(401).json({ message: "인증이 필요합니다." });

  jwt.verify(token, config.JWT_SECRET, async (err, payload) => {
    if (err) return res.status(403).json({ message: "유효하지 않은 토큰입니다." });
    
    // Map JWT payload to req.user, ensuring username is mapped properly
    req.user = payload;
    if (!req.user.username && req.user.sub) {
      req.user.username = req.user.sub;
    }

    const userId = req.user.sub || req.user.username;
    const currentUsername = req.user.username || req.user.sub;

    // 고유 ID(sub)를 기준으로 로컬 DB 유저를 생성·동기화 및 캐싱
    if (userId) {
      const cachedUsername = knownUsers.get(userId);
      if (cachedUsername === undefined) {
        try {
          const existingUser = await db.get(
            "SELECT * FROM users WHERE id = ? OR username = ?", 
            [userId, currentUsername]
          );
          if (!existingUser) {
            await db.run(
              "INSERT INTO users (id, username, password) VALUES (?, ?, ?)", 
              [userId, currentUsername, "sso-user-dummy"]
            );
          } else {
            // accounts에서 아이디 변경 등으로 불일치 시 sub(id) 및 username 동기화
            if (existingUser.id !== userId || existingUser.username !== currentUsername) {
              await db.run(
                "UPDATE users SET id = ?, username = ? WHERE id = ? OR username = ?", 
                [userId, currentUsername, userId, currentUsername]
              );
            }
          }
          knownUsers.set(userId, currentUsername);
        } catch (e) {
          console.error("Error auto-creating or syncing user", e);
        }
      } else if (cachedUsername !== currentUsername) {
        // 캐시된 유저의 아이디가 accounts에서 변경된 경우 DB 및 캐시 갱신
        try {
          await db.run(
            "UPDATE users SET username = ? WHERE id = ?", 
            [currentUsername, userId]
          );
          knownUsers.set(userId, currentUsername);
        } catch (e) {
          console.error("Error updating username for user", e);
        }
      }
    }

    next();
  });
};

module.exports = authenticateToken;
