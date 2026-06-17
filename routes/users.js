const express = require('express');
const store = require('../db/store');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

// ---------- Get all users (contacts) except self ----------
router.get('/', authMiddleware, (req, res) => {
  const users = store.getAllUsersExcept(req.user.id);
  res.json({ users });
});

// ---------- Get current user's profile ----------
router.get('/me', authMiddleware, (req, res) => {
  const user = store.getUserById(req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found' });

  res.json({
    user: { id: user.id, username: user.username, phone: user.phone, avatar: user.avatar, about: user.about },
  });
});

// ---------- Update profile (about / avatar) ----------
router.put('/me', authMiddleware, (req, res) => {
  const { about, avatar } = req.body;
  const user = store.updateUser(req.user.id, { about, avatar });

  res.json({
    user: { id: user.id, username: user.username, phone: user.phone, avatar: user.avatar, about: user.about },
  });
});

module.exports = router;
