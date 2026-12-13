/**
 * FSMVÜ Sosyal Ağ — API İstemcisi
 * Salih'in Express.js API rotalarıyla (/api/...) haberleşmeyi sağlar.
 */

import { serverText } from '../i18n/serverText';
import { getLang } from '../i18n';

const API_BASE = '/api';

function getAuthHeader() {
  const token = localStorage.getItem('token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function apiRequest(endpoint, options = {}) {
  const res = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'x-dil': getLang(),
      ...getAuthHeader(),
      ...(options.headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // Sunucu metni Türkçe; seçili dile çevrilir (i18n/serverText.js)
    const errorMsg = serverText(data.mesaj || data.error || 'İşlem sırasında bir hata oluştu.');
    const err = new Error(errorMsg);
    err.status = res.status;
    err.kod = data.kod;
    throw err;
  }
  return data;
}

// Kimlik Doğrulama Servisleri
export const authApi = {
  login: (email, password) =>
    apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  register: (payload) =>
    apiRequest('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  verify: (token) => apiRequest(`/auth/verify/${token}`),
};

// Projeler
export const projectsApi = {
  getAll: (params = '') => apiRequest(`/projects${params ? `?${params}` : ''}`),
  getById: (id) => apiRequest(`/projects/${id}`),
  create: (projectData) =>
    apiRequest('/projects', {
      method: 'POST',
      body: JSON.stringify(projectData),
    }),
  apply: (projectId, note) =>
    apiRequest(`/projects/${projectId}/apply`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    }),
};

// Etkinlikler
export const eventsApi = {
  getAll: (clubId = null) =>
    apiRequest(`/events${clubId ? `?club_id=${clubId}` : ''}`),
  create: (eventData) =>
    apiRequest('/events', {
      method: 'POST',
      body: JSON.stringify(eventData),
    }),
};

// Duyurular & Gönderiler
export const postsApi = {
  getAll: (page = 1) => apiRequest(`/posts?page=${page}`),
  create: (content) =>
    apiRequest('/posts', {
      method: 'POST',
      body: JSON.stringify({ content }),
    }),
  like: (postId) =>
    apiRequest(`/posts/${postId}/like`, { method: 'POST' }),
};

// Lookups (Fakülteler, Bölümler, Beceriler)
export const lookupApi = {
  getDepartments: () => apiRequest('/lookup/departments'),
  getSkills: () => apiRequest('/lookup/skills'),
};
