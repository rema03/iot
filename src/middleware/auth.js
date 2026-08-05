const jwt = require("jsonwebtoken");
const config = require("../config");
const db = require("../db");

// SSO 자동 생성된 유저를 캐시하여 매 요청마다 DB 조회 방지
const knownUsers = new Set();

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

    // Auto-create local user record if needed (캐시 활용)
    if (req.user.username && !knownUsers.has(req.user.username)) {
      try {
        const existingUser = await db.get("SELECT * FROM users WHERE username = ?", [req.user.username]);
        if (!existingUser) {
          await db.run("INSERT INTO users (username, password) VALUES (?, ?)", [req.user.username, "sso-user-dummy"]);
        }
        knownUsers.add(req.user.username);
      } catch (e) {
        console.error("Error auto-creating user", e);
      }
    }

    next();
  });
};

module.exports = authenticateToken;
