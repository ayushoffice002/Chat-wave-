// Small wrapper around fetch that attaches the JWT token automatically.

const API_BASE = '/api';

function getToken() {
  return localStorage.getItem('cw_token');
}

function setToken(token) {
  localStorage.setItem('cw_token', token);
}

function clearToken() {
  localStorage.removeItem('cw_token');
  localStorage.removeItem('cw_user');
}

function getUser() {
  const raw = localStorage.getItem('cw_user');
  return raw ? JSON.parse(raw) : null;
}

function setUser(user) {
  localStorage.setItem('cw_user', JSON.stringify(user));
}

async function apiRequest(path, { method = 'GET', body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const token = getToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(data.error || 'Request failed');
  }

  return data;
}
