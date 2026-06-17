const express = require('express');
const store = require('../db/store');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

// ---------- Get or create a 1-on-1 conversation with another user ----------
router.post('/conversations/with/:userId', authMiddleware, (req, res) => {
  const myId = req.user.id;
  const otherId = parseInt(req.params.userId, 10);

  if (otherId === myId) {
    return res.status(400).json({ error: 'Cannot start a conversation with yourself' });
  }

  const otherUser = store.getUserById(otherId);
  if (!otherUser) {
    return res.status(404).json({ error: 'User not found' });
  }

  let conv = store.findOneOnOneConversation(myId, otherId);
  let conversationId;

  if (conv) {
    conversationId = conv.id;
    return res.json({ conversationId });
  }

  conversationId = store.createConversation(myId, otherId);
  res.status(201).json({ conversationId });
});

// ---------- List my conversations with last message + other user info ----------
router.get('/conversations', authMiddleware, (req, res) => {
  const conversations = store.getConversationsForUser(req.user.id);
  res.json({ conversations });
});

// ---------- Get messages for a conversation ----------
router.get('/conversations/:id/messages', authMiddleware, (req, res) => {
  const conversationId = parseInt(req.params.id, 10);
  const myId = req.user.id;

  if (!store.isMember(conversationId, myId)) {
    return res.status(403).json({ error: 'You are not part of this conversation' });
  }

  const limit = parseInt(req.query.limit, 10) || 50;
  const before = req.query.before ? parseInt(req.query.before, 10) : null;

  const messages = store.getMessages(conversationId, { limit, before });

  // Mark messages from the other user as read
  store.markMessagesRead(conversationId, myId);

  res.json({ messages });
});

module.exports = router;
