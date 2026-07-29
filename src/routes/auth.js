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

router.post("/signup", async (req, res) => {
  const redirectUrl = `${config.ACCOUNTS_URL}/signup?callbackUrl=${encodeURIComponent(req.headers.origin || 'http://localhost:3000')}`;
  res.json({ redirectUrl });
});

router.post("/login", async (req, res) => {
  const redirectUrl = `${config.ACCOUNTS_URL}/login?callbackUrl=${encodeURIComponent(req.headers.origin || 'http://localhost:3000')}`;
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

router.get("/status", authenticateToken, (req, res) => {
  res.json({
    isAuthenticated: true,
    user: {
      username: req.user.username,
      name: req.user.name,
      email: req.user.email,
      role: req.user.role
    },
    accountsUrl: config.ACCOUNTS_URL
  });
});

module.exports = router;
