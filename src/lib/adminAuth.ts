import { API_BASE_URL } from './api';

let adminCsrfToken = '';
let refreshPromise: Promise<string> | null = null;

export function setAdminCsrfToken(token: unknown) {
  adminCsrfToken = typeof token === 'string' ? token : '';
}

export function getAdminCsrfToken() {
  return adminCsrfToken;
}

export function clearAdminAuth() {
  adminCsrfToken = '';
  userCsrfToken = '';
  refreshPromise = null;
}

export async function refreshAdminCsrfToken(force = false): Promise<string> {
  if (adminCsrfToken && !force) return adminCsrfToken;
  if (refreshPromise) return refreshPromise;
  refreshPromise = fetch(`${API_BASE_URL}/api/admin/session`, { credentials: 'include', cache: 'no-store' })
    .then(async (response) => {
      if (!response.ok) {
        adminCsrfToken = '';
        return '';
      }
      const payload = await response.json().catch(() => ({})) as { csrfToken?: unknown };
      adminCsrfToken = typeof payload.csrfToken === 'string' ? payload.csrfToken : '';
      return adminCsrfToken;
    })
    .finally(() => { refreshPromise = null; });
  return refreshPromise;
}

export async function adminFetch(url: string, options: RequestInit = {}) {
  let token = getAdminCsrfToken();
  if (!token && options.method && options.method.toUpperCase() !== 'GET') {
    token = await refreshAdminCsrfToken();
  }
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body !== undefined) headers.set('Content-Type', 'application/json');
  if (token) headers.set('X-CSRF-Token', token);
  const response = await fetch(url, { ...options, credentials: 'include', headers });
  if (response.status === 401) {
    clearAdminAuth();
    window.dispatchEvent(new Event('ziyotech-admin-session-expired'));
  }
  return response;
}

let userCsrfToken = '';

export function setUserCsrfToken(token: unknown) {
  userCsrfToken = typeof token === 'string' ? token : '';
}

export function getUserCsrfToken() {
  return userCsrfToken;
}

export async function refreshUserCsrfToken(): Promise<string> {
  if (userCsrfToken) return userCsrfToken;
  const response = await fetch(`${API_BASE_URL}/api/auth/me`, { credentials: 'include', cache: 'no-store' });
  if (!response.ok) { userCsrfToken = ''; return ''; }
  const payload = await response.json().catch(() => ({})) as { csrfToken?: unknown };
  userCsrfToken = typeof payload.csrfToken === 'string' ? payload.csrfToken : '';
  return userCsrfToken;
}
