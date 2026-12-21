const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

const AUTH_TOKEN_STORAGE_KEY = 'tsinat_portal_auth_token_v1';
const AUTH_ACCOUNT_STORAGE_KEY = 'tsinat_portal_auth_account_v1';

function readStoredAuthToken(): string | null {
  try {
    const value = window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
    return value && value.trim() ? value : null;
  } catch {
    return null;
  }
}

let authToken: string | null = readStoredAuthToken();

export function setAuthToken(token: string | null): void {
  authToken = token;
  try {
    if (token) {
      window.localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
      window.localStorage.removeItem(AUTH_ACCOUNT_STORAGE_KEY);
    }
  } catch {
    // ignore storage failure
  }
}

export function getAuthToken(): string | null {
  return authToken;
}

export function readStoredAuthAccount<T>(): T | null {
  try {
    const raw = window.localStorage.getItem(AUTH_ACCOUNT_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function setStoredAuthAccount(account: unknown | null): void {
  try {
    if (account) {
      window.localStorage.setItem(AUTH_ACCOUNT_STORAGE_KEY, JSON.stringify(account));
    } else {
      window.localStorage.removeItem(AUTH_ACCOUNT_STORAGE_KEY);
    }
  } catch {
    // ignore storage failure
  }
}

export function buildApiUrl(path: string): string {
  if (path.startsWith('http://') || path.startsWith('https://')) {
    return path;
  }
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE}${cleanPath}`;
}

export class ApiError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }

  let res: Response;
  try {
    res = await fetch(buildApiUrl(path), {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError('????? ?? ????? ???? ???????');
  }

  const text = await res.text();
  let parsed: Record<string, unknown> | null = null;
  let invalidJson = false;
  try {
    parsed = text ? (JSON.parse(text) as Record<string, unknown>) : null;
  } catch {
    invalidJson = Boolean(text);
  }

  const connectionError = '????? ?? ????? ???? ???????';
  if (res.ok && invalidJson) {
    throw new ApiError(connectionError, res.status);
  }

  if (!res.ok) {
    const errMsg =
      (parsed && typeof parsed.error === 'string' && parsed.error) ||
      (res.status === 401 ? '????? ??? ????? ???? ????? ????' : connectionError);
    throw new ApiError(errMsg, res.status);
  }

  return (parsed ?? {}) as T;
}

export async function fetchAuthorizedFileBlobUrl(fileUrl: string): Promise<string> {
  if (!fileUrl.startsWith('/api/files/')) {
    return fileUrl;
  }
  const headers = new Headers();
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }
  const res = await fetch(buildApiUrl(fileUrl), { headers });
  if (!res.ok) {
    throw new Error('ፋይሉን ማውረድ አልተቻለም።');
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}
