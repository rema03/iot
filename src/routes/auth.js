const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const config = require("../config");
const db = require("../db");
const authenticateToken = require("../middleware/auth");

const router = express.Router();

function validateCredentials(username, password) {
  if (!username || !password) {
    return "아이디와 비밀번호를 입력해주세요.";
  }

  if (!/^[A-Za-z0-9_-]{3,32}$/.test(username)) {
    return "아이디는 영문, 숫자, 밑줄, 하이픈 3~32자만 사용할 수 있습니다.";
  }

  return null;
}

function getOriginUrl(req) {
  if (req.headers.origin) return req.headers.origin;
  const proto = req.headers["x-forwarded-proto"] || "http";
  const host = req.headers["x-forwarded-host"] || req.headers.host || "localhost:3000";
  return `${proto}://${host}`;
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

// 클라이언트가 인증 여부 및 accounts URL을 안전하게 조회하는 엔드포인트
router.get("/status", (req, res) => {
  const token = (req.cookies && req.cookies.jimin_token) || 
                (req.headers["authorization"] && req.headers["authorization"].split(" ")[1]);

  if (!token) {
    return res.json({
      isAuthenticated: false,
      user: null,
      accountsUrl: config.ACCOUNTS_URL
    });
  }

  jwt.verify(token, config.JWT_SECRET, (err, payload) => {
    if (err) {
      return res.json({
        isAuthenticated: false,
        user: null,
        accountsUrl: config.ACCOUNTS_URL
      });
    }

    const username = payload.username || payload.sub;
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
});

module.exports = router;

