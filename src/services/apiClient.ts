// Same-origin by default: works identically on localhost (Vite proxy / Express
// server) and on Vercel (rewrites /api/* to the serverless Express handler).
// VITE_API_BASE_URL is honored when it points at the current site (custom domain)
// or when VITE_USE_EXTERNAL_API=1 explicitly opts into a split frontend/backend.
// Otherwise a stale/unattached custom domain in .env must never break login.
function currentOrigin(): string {
  try {
    return window.location.origin;
  } catch {
    return '';
  }
}

function resolveApiBase(): string {
  const raw = String(import.meta.env.VITE_API_BASE_URL || '').trim();
  if (!raw) return '';
  let base = raw.replace(/\/+$/, '');
  // Paths passed to apiFetch already begin with /api, so avoid /api/api/...
  base = base.replace(/\/api$/, '');
  // Never emit a hardcoded localhost URL from a production build.
  if (
    import.meta.env.PROD &&
    /^https?:\/\/(localhost|127\.0\.0\.1)(?::\d+)?/i.test(base)
  ) {
    return '';
  }

  let baseOrigin = '';
  try {
    baseOrigin = new URL(base).origin;
  } catch {
    return '';
  }

  // Same-origin (including the configured custom domain once DNS is attached):
  // use relative /api paths so cookies/CORS are never an issue.
  if (currentOrigin() && baseOrigin === currentOrigin()) return '';

  const useExternalApi =
    String(import.meta.env.VITE_USE_EXTERNAL_API || '').trim() === '1';
  if (!useExternalApi) return '';
  return base;
}

const API_BASE = resolveApiBase();

const AUTH_TOKEN_STORAGE_KEY = 'tsinat_portal_auth_token_v1';
const AUTH_ACCOUNT_STORAGE_KEY = 'tsinat_portal_auth_account_v1';

const CONNECTION_ERROR = 'እባክዎ የአገልጋዩን ግንኙነት ይፈትሹ።';
const SERVER_UNAVAILABLE_ERROR =
  'አገልጋዩ ጊዜያዊ ሆኖ ምላሽ አልሰጠም። እባክዎ በኋላ እንደገና ይሞክሩ።';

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
  code?: string;
  diagnostics?: string;

  constructor(
    message: string,
    status?: number,
    code?: string,
    diagnostics?: string
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.diagnostics = diagnostics;
  }
}

function parseResponseBody(text: string): {
  parsed: Record<string, unknown> | null;
  invalidJson: boolean;
} {
  if (!text) return { parsed: null, invalidJson: false };
  try {
    return { parsed: JSON.parse(text) as Record<string, unknown>, invalidJson: false };
  } catch {
    return { parsed: null, invalidJson: true };
  }
}

function isRetryableStatus(status: number): boolean {
  return status === 502 || status === 503 || status === 504;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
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

  const isMutation = Boolean(options.method && options.method !== 'GET');
  // If a split deployment's external API is unreachable (DNS/TLS/network),
  // fall back to same-origin /api so login never breaks due to env config.
  const bases = API_BASE ? [API_BASE, ''] : [''];
  let res: Response | null = null;
  let networkFailed = false;

  for (let baseIndex = 0; baseIndex < bases.length; baseIndex++) {
    const baseUrl = `${bases[baseIndex]}${path.startsWith('/') ? path : `/${path}`}`;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        // Re-read the token each attempt so a concurrent login is never overwritten.
        if (authToken) headers.set('Authorization', `Bearer ${authToken}`);
        res = await fetch(baseUrl, {
          ...options,
          headers,
          credentials: 'include',
        });
        networkFailed = false;
        if (attempt === 0 && isRetryableStatus(res.status)) {
          await wait(250);
          continue;
        }
        break;
      } catch (err) {
        networkFailed = true;
        if (attempt === 0 && !isMutation) {
          await wait(250);
          continue;
        }
        if (baseIndex + 1 < bases.length) {
          console.warn('[apiClient] external API unreachable, trying same-origin', baseUrl, err);
          break;
        }
        console.warn('[apiClient] network failure', baseUrl, err);
        throw new ApiError(CONNECTION_ERROR, undefined, 'NETWORK_ERROR');
      }
    }
    if (!networkFailed) break;
  }

  if (!res || networkFailed) {
    throw new ApiError(CONNECTION_ERROR, undefined, 'NETWORK_ERROR');
  }

  const text = await res.text();
  const { parsed, invalidJson } = parseResponseBody(text);
  const diagnostics =
    typeof parsed?.diagnostics === 'string' ? parsed.diagnostics : undefined;
  const code = typeof parsed?.code === 'string' ? parsed.code : undefined;

  // An HTML/plain-text error page means the request did not reach the Express API
  // (e.g. wrong base URL, proxy rewrite miss, or serverless crash).
  if (invalidJson) {
    console.warn('[apiClient] non-JSON API response', res.status, buildApiUrl(path), text.slice(0, 160));
    throw new ApiError(
      res.status >= 500 ? SERVER_UNAVAILABLE_ERROR : CONNECTION_ERROR,
      res.status,
      'INVALID_API_RESPONSE',
      text.slice(0, 200)
    );
  }

  if (!res.ok) {
    const errMsg =
      (typeof parsed?.error === 'string' && parsed.error) ||
      (res.status === 401
        ? 'ይህን ተግባር ለማከናወን እባክዎ በመለያዎ ይግቡ።'
        : res.status >= 500
          ? SERVER_UNAVAILABLE_ERROR
          : CONNECTION_ERROR);
    throw new ApiError(errMsg, res.status, code, diagnostics);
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
  let res: Response | null = null;
  const bases = API_BASE ? [API_BASE, ''] : [''];
  for (const base of bases) {
    try {
      const candidate = await fetch(`${base}${fileUrl}`, {
        headers,
        credentials: 'include',
      });
      if (candidate.ok || !base || candidate.status < 500) {
        res = candidate;
        break;
      }
    } catch (err) {
      if (!base) throw err;
    }
  }
  if (!res || !res.ok) {
    throw new ApiError('ፋይሉን ማውረድ አልተቻለም።', res?.status);
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}
