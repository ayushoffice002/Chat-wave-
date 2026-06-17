require('dotenv').config();
const express = require('express');
const http = require('http');
const path = require('path');
const cors = require('cors');
const { Server } = require('socket.io');

const store = require('./db/store');
const { verifySocketToken } = require('./middleware/auth');

const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const messageRoutes = require('./routes/messages');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' },
});

const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api', messageRoutes);

// Fallback to index.html for any other route (SPA)
app.get('*', (req, res) => {
  if (req.path.startsWith('/api')) {
    return res.status(404).json({ error: 'Not found' });
  }
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ---------------- Socket.io ----------------

// Map of userId -> Set of socket ids (a user can have multiple tabs/devices)
const onlineUsers = new Map();

io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  const decoded = verifySocketToken(token);
  if (!decoded) {
    return next(new Error('Authentication error'));
  }
  socket.user = decoded; // { id, username }
  next();
});

io.on('connection', (socket) => {
  const userId = socket.user.id;

  // Track this socket for the user
  if (!onlineUsers.has(userId)) onlineUsers.set(userId, new Set());
  onlineUsers.get(userId).add(socket.id);
  store.setUserOnline(userId, true);

  // Join a personal room so we can emit directly to this user across devices
  socket.join(`user:${userId}`);

  // Notify others this user is online
  io.emit('presence', { userId, online: true });

  // ---------- Send message ----------
  socket.on('send_message', (data, callback) => {
    const { conversationId, content, type = 'text' } = data;

    if (!content || !content.toString().trim()) {
      if (callback) callback({ error: 'Message cannot be empty' });
      return;
    }

    if (!store.isMember(conversationId, userId)) {
      if (callback) callback({ error: 'Not a member of this conversation' });
      return;
    }

    const message = store.addMessage({
      conversation_id: conversationId,
      sender_id: userId,
      content: content.toString(),
      type,
    });

    const members = store.getConversationMembers(conversationId);

    // Emit to all members (including sender, for multi-device sync)
    members.forEach((m) => {
      io.to(`user:${m.user_id}`).emit('new_message', { conversationId, message });
    });

    // If recipient is online, mark as delivered
    const otherMember = members.find((m) => m.user_id !== userId);
    if (otherMember && onlineUsers.has(otherMember.user_id)) {
      store.updateMessageStatus(message.id, 'delivered');
      io.to(`user:${otherMember.user_id}`).emit('message_status', {
        conversationId,
        messageId: message.id,
        status: 'delivered',
      });
      io.to(`user:${userId}`).emit('message_status', {
        conversationId,
        messageId: message.id,
        status: 'delivered',
      });
    }

    if (callback) callback({ success: true, message });
  });

  // ---------- Mark messages as read ----------
  socket.on('mark_read', ({ conversationId }) => {
    if (!store.isMember(conversationId, userId)) return;

    store.markMessagesRead(conversationId, userId);

    const members = store.getConversationMembers(conversationId).filter((m) => m.user_id !== userId);
    members.forEach((m) => {
      io.to(`user:${m.user_id}`).emit('messages_read', { conversationId, readBy: userId });
    });
  });

  // ---------- Typing indicator ----------
  socket.on('typing', ({ conversationId, isTyping }) => {
    if (!store.isMember(conversationId, userId)) return;

    const members = store.getConversationMembers(conversationId).filter((m) => m.user_id !== userId);
    members.forEach((m) => {
      io.to(`user:${m.user_id}`).emit('typing', {
        conversationId,
        userId,
        isTyping: !!isTyping,
      });
    });
  });

  // ---------- Disconnect ----------
  socket.on('disconnect', () => {
    const sockets = onlineUsers.get(userId);
    if (sockets) {
      sockets.delete(socket.id);
      if (sockets.size === 0) {
        onlineUsers.delete(userId);
        store.setUserOnline(userId, false);
        io.emit('presence', { userId, online: false });
      }
    }
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`✅ Server running at http://localhost:${PORT}`);
});
