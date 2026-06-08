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
  const username = String(req.body.username || "").trim();
  const password = req.body.password;
  const validationError = validateCredentials(username, password);
  if (validationError) {
    return res.status(400).json({ message: validationError });
  }

  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    await db.run(
      "INSERT INTO users (username, password) VALUES (?, ?)",
      [username, hashedPassword]
    );
    res.status(201).json({ message: "회원가입이 완료되었습니다." });
  } catch (error) {
    if (error.message && error.message.includes("UNIQUE constraint failed")) {
      return res.status(400).json({ message: "이미 존재하는 아이디입니다." });
    }
    res.status(500).json({ message: "회원가입 중 오류가 발생했습니다." });
  }
});

router.post("/login", async (req, res) => {
  const username = String(req.body.username || "").trim();
  const password = req.body.password;
  const validationError = validateCredentials(username, password);
  if (validationError) {
    return res.status(400).json({ message: validationError });
  }

  try {
    const user = await db.get("SELECT * FROM users WHERE username = ?", [username]);
    if (!user) return res.status(401).json({ message: "아이디 또는 비밀번호가 잘못되었습니다." });

    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      return res.status(401).json({ message: "아이디 또는 비밀번호가 잘못되었습니다." });
    }

    const token = jwt.sign({ username: user.username }, config.JWT_SECRET, { expiresIn: "24h" });
    res.json({ token, username: user.username });
  } catch (error) {
    res.status(500).json({ message: "로그인 중 오류가 발생했습니다." });
  }
});

router.get("/me", authenticateToken, (req, res) => {
  res.json({ username: req.user.username });
});

module.exports = router;
