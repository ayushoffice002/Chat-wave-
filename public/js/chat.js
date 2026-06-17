// Main chat application: contacts, conversations, real-time messaging.

let socket = null;
let currentUser = null;
let activeConversationId = null;
let activeOtherUser = null;
let typingTimeout = null;
let usersById = {};

const conversationListEl = document.getElementById('conversation-list');
const contactListEl = document.getElementById('contact-list');
const messagesEl = document.getElementById('messages');
const chatEmptyEl = document.getElementById('chat-empty');
const chatActiveEl = document.getElementById('chat-active');
const chatNameEl = document.getElementById('chat-name');
const chatStatusEl = document.getElementById('chat-status');
const chatAvatarEl = document.getElementById('chat-avatar');
const typingIndicatorEl = document.getElementById('typing-indicator');
const messageForm = document.getElementById('message-form');
const messageInput = document.getElementById('message-input');
const contactSearchEl = document.getElementById('contact-search');
const chatWindowEl = document.querySelector('.chat-window');

// ===================== APP STARTUP =====================

async function startApp() {
  currentUser = getUser();

  document.getElementById('my-username').textContent = currentUser.username;
  document.getElementById('my-avatar').textContent = currentUser.username.charAt(0);

  document.getElementById('auth-screen').classList.add('hidden');
  document.getElementById('app-screen').classList.remove('hidden');

  connectSocket();
  await loadConversations();
  await loadContacts();
}

function connectSocket() {
  if (socket) socket.disconnect();

  socket = io({ auth: { token: getToken() } });
  window.cwSocket = socket;

  socket.on('connect_error', (err) => {
    console.error('Socket connection error:', err.message);
  });

  socket.on('new_message', ({ conversationId, message }) => {
    if (conversationId === activeConversationId) {
      appendMessage(message);
      scrollMessagesToBottom();
      if (message.sender_id !== currentUser.id) {
        socket.emit('mark_read', { conversationId });
      }
    }
    loadConversations();
  });

  socket.on('message_status', ({ conversationId, messageId, status }) => {
    if (conversationId === activeConversationId) {
      updateMessageStatus(messageId, status);
    }
  });

  socket.on('messages_read', ({ conversationId }) => {
    if (conversationId === activeConversationId) {
      markAllOutgoingAsRead();
    }
  });

  socket.on('presence', ({ userId, online }) => {
    if (usersById[userId]) usersById[userId].is_online = online ? 1 : 0;
    if (activeOtherUser && activeOtherUser.id === userId) {
      updateChatHeaderStatus(online);
    }
    loadConversations();
  });

  socket.on('typing', ({ conversationId, isTyping }) => {
    if (conversationId === activeConversationId) {
      typingIndicatorEl.classList.toggle('hidden', !isTyping);
    }
  });
}

// ===================== CONVERSATIONS & CONTACTS =====================

async function loadConversations() {
  const { conversations } = await apiRequest('/conversations');
  conversationListEl.innerHTML = '';

  conversations.forEach((conv) => {
    usersById[conv.other_user_id] = {
      id: conv.other_user_id,
      username: conv.other_username,
      is_online: conv.other_is_online,
    };

    const item = document.createElement('div');
    item.className = 'conv-item';
    if (conv.conversation_id === activeConversationId) item.classList.add('active');

    const preview = conv.last_message_type === 'text'
      ? (conv.last_message || '')
      : (conv.last_message ? '📎 Attachment' : '');

    item.innerHTML = `
      <div style="position:relative">
        <div class="avatar">${escapeHtml(conv.other_username.charAt(0))}</div>
        ${conv.other_is_online ? '<div class="online-dot"></div>' : ''}
      </div>
      <div class="item-info">
        <div class="item-name-row">
          <span class="item-name">${escapeHtml(conv.other_username)}</span>
          <span class="item-time">${conv.last_message_at ? formatTime(conv.last_message_at) : ''}</span>
        </div>
        <div class="item-preview">${escapeHtml(preview)}</div>
      </div>
      ${conv.unread_count > 0 ? `<div class="unread-badge">${conv.unread_count}</div>` : ''}
    `;

    item.addEventListener('click', () => {
      openConversation(conv.conversation_id, {
        id: conv.other_user_id,
        username: conv.other_username,
        is_online: conv.other_is_online,
      });
    });

    conversationListEl.appendChild(item);
  });
}

async function loadContacts() {
  const { users } = await apiRequest('/users');
  renderContacts(users);
}

function renderContacts(users) {
  contactListEl.innerHTML = '';

  users.forEach((user) => {
    usersById[user.id] = user;

    const item = document.createElement('div');
    item.className = 'contact-item';
    item.innerHTML = `
      <div style="position:relative">
        <div class="avatar">${escapeHtml(user.username.charAt(0))}</div>
        ${user.is_online ? '<div class="online-dot"></div>' : ''}
      </div>
      <div class="item-info">
        <div class="item-name">${escapeHtml(user.username)}</div>
        <div class="item-preview">${escapeHtml(user.about || '')}</div>
      </div>
    `;

    item.addEventListener('click', async () => {
      const { conversationId } = await apiRequest(`/conversations/with/${user.id}`, { method: 'POST' });
      openConversation(conversationId, user);
      loadConversations();
    });

    contactListEl.appendChild(item);
  });
}

contactSearchEl.addEventListener('input', () => {
  const query = contactSearchEl.value.trim().toLowerCase();
  document.querySelectorAll('.contact-item').forEach((el) => {
    const name = el.querySelector('.item-name').textContent.toLowerCase();
    el.style.display = name.includes(query) ? '' : 'none';
  });
});

// ===================== ACTIVE CONVERSATION =====================

async function openConversation(conversationId, otherUser) {
  activeConversationId = conversationId;
  activeOtherUser = otherUser;

  chatEmptyEl.classList.add('hidden');
  chatActiveEl.classList.remove('hidden');
  chatWindowEl.classList.add('open');

  chatNameEl.textContent = otherUser.username;
  chatAvatarEl.textContent = otherUser.username.charAt(0).toUpperCase();
  updateChatHeaderStatus(!!otherUser.is_online);

  document.querySelectorAll('.conv-item').forEach((el) => el.classList.remove('active'));

  messagesEl.innerHTML = '';
  typingIndicatorEl.classList.add('hidden');

  const { messages } = await apiRequest(`/conversations/${conversationId}/messages`);
  messages.forEach(appendMessage);
  scrollMessagesToBottom();

  if (socket) socket.emit('mark_read', { conversationId });
  loadConversations();
}

function updateChatHeaderStatus(isOnline) {
  chatStatusEl.textContent = isOnline ? 'online' : 'offline';
}

// ===================== MESSAGES =====================

function appendMessage(message) {
  const isOut = message.sender_id === currentUser.id;

  const wrapper = document.createElement('div');
  wrapper.className = `msg ${isOut ? 'out' : 'in'}`;
  wrapper.dataset.id = message.id;

  const content = document.createElement('div');
  content.textContent = message.content;

  const meta = document.createElement('div');
  meta.className = 'msg-meta';
  meta.innerHTML = `<span>${formatTime(message.created_at)}</span>`;

  if (isOut) {
    const tick = document.createElement('span');
    tick.className = `tick ${message.status === 'read' ? 'read' : ''}`;
    tick.textContent = message.status === 'sent' ? '✓' : '✓✓';
    meta.appendChild(tick);
  }

  wrapper.appendChild(content);
  wrapper.appendChild(meta);
  messagesEl.appendChild(wrapper);
}

function updateMessageStatus(messageId, status) {
  const el = messagesEl.querySelector(`.msg[data-id="${messageId}"]`);
  if (!el) return;
  const tick = el.querySelector('.tick');
  if (!tick) return;
  tick.textContent = status === 'sent' ? '✓' : '✓✓';
  tick.classList.toggle('read', status === 'read');
}

function markAllOutgoingAsRead() {
  messagesEl.querySelectorAll('.msg.out .tick').forEach((tick) => {
    tick.textContent = '✓✓';
    tick.classList.add('read');
  });
}

function scrollMessagesToBottom() {
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

// ===================== SEND MESSAGE =====================

messageForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const content = messageInput.value.trim();
  if (!content || !activeConversationId) return;

  socket.emit('send_message', { conversationId: activeConversationId, content }, (res) => {
    if (res && res.error) {
      console.error(res.error);
    }
  });

  messageInput.value = '';
  socket.emit('typing', { conversationId: activeConversationId, isTyping: false });
});

// ===================== TYPING INDICATOR =====================

messageInput.addEventListener('input', () => {
  if (!activeConversationId) return;

  socket.emit('typing', { conversationId: activeConversationId, isTyping: true });

  clearTimeout(typingTimeout);
  typingTimeout = setTimeout(() => {
    socket.emit('typing', { conversationId: activeConversationId, isTyping: false });
  }, 1500);
});

// ===================== MOBILE: back button =====================

document.querySelector('.chat-header').addEventListener('click', (e) => {
  if (window.innerWidth <= 768 && e.target === e.currentTarget) {
    chatWindowEl.classList.remove('open');
  }
});

// ===================== HELPERS =====================

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str ?? '';
  return div.innerHTML;
}

function formatTime(dateStr) {
  const date = new Date(dateStr);
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
