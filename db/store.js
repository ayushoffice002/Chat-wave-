// Simple JSON-file-backed data store. No native dependencies, so it
// installs and runs cleanly everywhere, including Termux.

const fs = require('fs');
const path = require('path');

const DATA_FILE = path.join(__dirname, '..', 'data.json');

let data = {
  users: [],
  conversations: [],
  conversationMembers: [],
  messages: [],
  nextUserId: 1,
  nextConversationId: 1,
  nextMessageId: 1,
};

function load() {
  if (fs.existsSync(DATA_FILE)) {
    try {
      const raw = fs.readFileSync(DATA_FILE, 'utf-8');
      data = JSON.parse(raw);
    } catch (err) {
      console.error('Failed to read data.json, starting with empty data:', err.message);
    }
  }
}

function save() {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

load();

// ===================== USERS =====================

function findUserByUsername(username) {
  return data.users.find((u) => u.username === username);
}

function getUserById(id) {
  return data.users.find((u) => u.id === id);
}

function createUser({ username, phone, password_hash }) {
  const user = {
    id: data.nextUserId++,
    username,
    phone: phone || null,
    password_hash,
    avatar: null,
    about: 'Hey there! I am using ChatWave',
    is_online: 0,
    last_seen: new Date().toISOString(),
    created_at: new Date().toISOString(),
  };
  data.users.push(user);
  save();
  return user;
}

function getAllUsersExcept(userId) {
  return data.users
    .filter((u) => u.id !== userId)
    .map((u) => ({
      id: u.id,
      username: u.username,
      phone: u.phone,
      avatar: u.avatar,
      about: u.about,
      is_online: u.is_online,
      last_seen: u.last_seen,
    }))
    .sort((a, b) => a.username.localeCompare(b.username));
}

function updateUser(userId, { about, avatar }) {
  const user = getUserById(userId);
  if (!user) return null;
  if (about !== undefined && about !== null) user.about = about;
  if (avatar !== undefined && avatar !== null) user.avatar = avatar;
  save();
  return user;
}

function setUserOnline(userId, online) {
  const user = getUserById(userId);
  if (!user) return;
  user.is_online = online ? 1 : 0;
  if (!online) user.last_seen = new Date().toISOString();
  save();
}

// ===================== CONVERSATIONS =====================

function findOneOnOneConversation(userId1, userId2) {
  return data.conversations.find((c) => {
    if (c.is_group) return false;
    const members = data.conversationMembers
      .filter((m) => m.conversation_id === c.id)
      .map((m) => m.user_id);
    return members.includes(userId1) && members.includes(userId2);
  });
}

function createConversation(userId1, userId2) {
  const conv = {
    id: data.nextConversationId++,
    is_group: 0,
    name: null,
    created_at: new Date().toISOString(),
  };
  data.conversations.push(conv);
  data.conversationMembers.push({ conversation_id: conv.id, user_id: userId1 });
  data.conversationMembers.push({ conversation_id: conv.id, user_id: userId2 });
  save();
  return conv.id;
}

function isMember(conversationId, userId) {
  return data.conversationMembers.some(
    (m) => m.conversation_id === conversationId && m.user_id === userId
  );
}

function getConversationMembers(conversationId) {
  return data.conversationMembers.filter((m) => m.conversation_id === conversationId);
}

function getConversationsForUser(userId) {
  const myConvIds = data.conversationMembers
    .filter((m) => m.user_id === userId)
    .map((m) => m.conversation_id);

  const result = [];

  myConvIds.forEach((convId) => {
    const conv = data.conversations.find((c) => c.id === convId);
    if (!conv || conv.is_group) return;

    const otherMember = data.conversationMembers.find(
      (m) => m.conversation_id === convId && m.user_id !== userId
    );
    if (!otherMember) return;

    const otherUser = getUserById(otherMember.user_id);
    if (!otherUser) return;

    const convMessages = data.messages
      .filter((m) => m.conversation_id === convId)
      .sort((a, b) => a.id - b.id);

    const lastMsg = convMessages[convMessages.length - 1];
    const unreadCount = convMessages.filter(
      (m) => m.sender_id !== userId && m.status !== 'read'
    ).length;

    result.push({
      conversation_id: convId,
      other_user_id: otherUser.id,
      other_username: otherUser.username,
      other_avatar: otherUser.avatar,
      other_is_online: otherUser.is_online,
      other_last_seen: otherUser.last_seen,
      last_message: lastMsg ? lastMsg.content : null,
      last_message_type: lastMsg ? lastMsg.type : null,
      last_message_at: lastMsg ? lastMsg.created_at : null,
      unread_count: unreadCount,
    });
  });

  result.sort((a, b) => {
    if (!a.last_message_at && !b.last_message_at) return 0;
    if (!a.last_message_at) return 1;
    if (!b.last_message_at) return -1;
    return new Date(b.last_message_at) - new Date(a.last_message_at);
  });

  return result;
}

// ===================== MESSAGES =====================

function addMessage({ conversation_id, sender_id, content, type }) {
  const message = {
    id: data.nextMessageId++,
    conversation_id,
    sender_id,
    content,
    type: type || 'text',
    status: 'sent',
    created_at: new Date().toISOString(),
  };
  data.messages.push(message);
  save();
  return message;
}

function getMessageById(id) {
  return data.messages.find((m) => m.id === id);
}

function getMessages(conversationId, { limit = 50, before = null } = {}) {
  let msgs = data.messages.filter((m) => m.conversation_id === conversationId);
  msgs.sort((a, b) => b.id - a.id); // newest first

  if (before) {
    msgs = msgs.filter((m) => m.id < before);
  }

  msgs = msgs.slice(0, limit);
  return msgs.reverse(); // oldest first
}

function markMessagesRead(conversationId, userId) {
  let changed = false;
  data.messages.forEach((m) => {
    if (m.conversation_id === conversationId && m.sender_id !== userId && m.status !== 'read') {
      m.status = 'read';
      changed = true;
    }
  });
  if (changed) save();
}

function updateMessageStatus(messageId, status) {
  const msg = getMessageById(messageId);
  if (msg) {
    msg.status = status;
    save();
  }
}

module.exports = {
  findUserByUsername,
  getUserById,
  createUser,
  getAllUsersExcept,
  updateUser,
  setUserOnline,
  findOneOnOneConversation,
  createConversation,
  isMember,
  getConversationMembers,
  getConversationsForUser,
  addMessage,
  getMessageById,
  getMessages,
  markMessagesRead,
  updateMessageStatus,
};
