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

// Generous timeouts for slow/mobile networks; quick failures retry immediately,
// slow responses are never aborted early just to start a second identical wait.
const READ_TIMEOUT_MS = 20000;
const WRITE_TIMEOUT_MS = 45000;
const FILE_TIMEOUT_MS = 45000;
const FAST_RETRY_WINDOW_MS = 3500;
const inflightReads = new Map<string, Promise<unknown>>();

export function clearApiReadCache(): void {
  inflightReads.clear();
}

/**
 * Direct browser-openable URL for /api/files/*. Mobile browsers and native PDF
 * viewers do not send Authorization headers on navigation, so the session token
 * is appended to the URL (validated by attachOptionalAuth with identical checks).
 */
export function buildAuthorizedFileUrl(fileUrl: string): string {
  if (!fileUrl.startsWith('/api/files/')) return fileUrl;
  const direct = `${API_BASE}${fileUrl}`;
  if (!authToken) return direct;
  const separator = direct.includes('?') ? '&' : '?';
  return `${direct}${separator}token=${encodeURIComponent(authToken)}`;
}

function fetchWithTimeout(
  input: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  if (init.signal) {
    if (init.signal.aborted) controller.abort();
    else init.signal.addEventListener('abort', onAbort, { once: true });
  }
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(input, { ...init, signal: controller.signal }).finally(() => {
    clearTimeout(timer);
    init.signal?.removeEventListener('abort', onAbort);
  });
}

export function apiFetch<T>(
  path: string,
  options: RequestInit & { fresh?: boolean } = {}
): Promise<T> {
  const { fresh, ...fetchOptions } = options;
  const isMutation = Boolean(fetchOptions.method && fetchOptions.method !== 'GET');
  // Dedupe concurrent identical GETs (multiple effects often refresh workspace at once).
  // Mutations and explicit fresh reads bypass dedupe so post-action refreshes never reuse stale in-flight data.
  const dedupeKey = !isMutation && !fresh && !fetchOptions.signal
    ? `${authToken || ''}|${API_BASE}|${path}`
    : '';
  if (dedupeKey && inflightReads.has(dedupeKey)) {
    return inflightReads.get(dedupeKey) as Promise<T>;
  }
  const run = async (): Promise<T> => {
    const headers = new Headers(fetchOptions.headers || {});
    if (!headers.has('Content-Type') && fetchOptions.body !== undefined) {
      headers.set('Content-Type', 'application/json');
    }
    if (authToken) {
      headers.set('Authorization', `Bearer ${authToken}`);
    }

    // If a split deployment's external API is unreachable (DNS/TLS/network),
    // fall back to same-origin /api so login never breaks due to env config.
    const bases = API_BASE ? [API_BASE, ''] : [''];
    let res: Response | null = null;
    let networkFailed = false;

    for (let baseIndex = 0; baseIndex < bases.length; baseIndex++) {
      const baseUrl = `${bases[baseIndex]}${path.startsWith('/') ? path : `/${path}`}`;
      const maxAttempts = isMutation ? 1 : 2;
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const startedAt = Date.now();
        try {
          // Re-read the token each attempt so a concurrent login is never overwritten.
          if (authToken) headers.set('Authorization', `Bearer ${authToken}`);
          res = await fetchWithTimeout(
            baseUrl,
            {
              ...fetchOptions,
              headers,
              credentials: 'include',
              // Never serve stale workspace/public/document lists from the HTTP cache.
              cache: fetchOptions.cache ?? (isMutation ? 'no-store' : 'no-store'),
            },
            isMutation ? WRITE_TIMEOUT_MS : READ_TIMEOUT_MS
          );
          networkFailed = false;
          if (attempt === 0 && isRetryableStatus(res.status)) {
            await wait(200);
            continue;
          }
          break;
        } catch (err) {
          networkFailed = true;
          const wasFastFailure = Date.now() - startedAt < FAST_RETRY_WINDOW_MS;
          if (attempt === 0 && !isMutation && wasFastFailure) {
            await wait(200);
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
  };
  if (!dedupeKey) return run();
  const promise = run();
  inflightReads.set(dedupeKey, promise);
  void promise.finally(() => {
    if (inflightReads.get(dedupeKey) === promise) inflightReads.delete(dedupeKey);
  });
  return promise;
}

// In-memory Blob cache for immutable /api/files/:id payloads. Unlike blob URLs,
// Blob objects never need revocation and are safe to share across concurrent
// viewers. Scoped to the current auth token so users never share private files.
const BLOB_CACHE_LIMIT = 20;
const BLOB_CACHE_TTL_MS = 5 * 60 * 1000;
const fileBlobCache = new Map<string, { blob: Blob; at: number }>();
const inflightFileBlobs = new Map<string, Promise<Blob>>();

export function fetchAuthorizedFileBlob(fileUrl: string): Promise<Blob> {
  if (!fileUrl.startsWith('/api/files/')) {
    // data:, blob:, or public https: URL — no Authorization header needed/allowed.
    return fetchWithTimeout(fileUrl, { credentials: 'omit' }, FILE_TIMEOUT_MS).then(
      async (res) => {
        if (!res.ok) throw new ApiError('ፋይሉን ማውረድ አልተቻለም።', res.status);
        return res.blob();
      }
    );
  }

  const key = `${authToken || ''}|${fileUrl}`;
  const cached = fileBlobCache.get(key);
  if (cached && Date.now() - cached.at < BLOB_CACHE_TTL_MS) {
    return Promise.resolve(cached.blob);
  }
  if (inflightFileBlobs.has(key)) {
    return inflightFileBlobs.get(key)!;
  }

  const run = (async (): Promise<Blob> => {
    const headers = new Headers();
    if (authToken) headers.set('Authorization', `Bearer ${authToken}`);

    let res: Response | null = null;
    const bases = API_BASE ? [API_BASE, ''] : [''];
    for (let baseIndex = 0; baseIndex < bases.length; baseIndex++) {
      const base = bases[baseIndex];
      for (let attempt = 0; attempt < 2; attempt++) {
        const startedAt = Date.now();
        try {
          const candidate = await fetchWithTimeout(
            `${base}${fileUrl}`,
            {
              headers,
              credentials: 'include',
              // Bearer-authenticated requests are private and ETag-revalidated by
              // the browser HTTP cache; do not force a full network refetch.
              cache: 'default',
            },
            FILE_TIMEOUT_MS
          );
          if (candidate.ok || !base || candidate.status < 500) {
            res = candidate;
            break;
          }
          if (attempt === 0) await wait(200);
        } catch (err) {
          if (!base || attempt === 1 || Date.now() - startedAt >= FAST_RETRY_WINDOW_MS) {
            if (baseIndex + 1 < bases.length) break;
            throw new ApiError('ፋይሉን ማውረድ አልተቻለም።', undefined, 'NETWORK_ERROR');
          }
        }
      }
      if (res) break;
    }
    if (!res || !res.ok) {
      throw new ApiError('ፋይሉን ማውረድ አልተቻለም።', res?.status);
    }
    const rawBlob = await res.blob();
    const mime = (res.headers.get('content-type') || rawBlob.type || '').split(';')[0].trim();
    const blob = rawBlob.type === mime ? rawBlob : new Blob([rawBlob], { type: mime });

    fileBlobCache.set(key, { blob, at: Date.now() });
    while (fileBlobCache.size > BLOB_CACHE_LIMIT) {
      const oldestKey = fileBlobCache.keys().next().value;
      if (oldestKey === undefined) break;
      fileBlobCache.delete(oldestKey);
    }
    return blob;
  })();

  inflightFileBlobs.set(key, run);
  void run.finally(() => {
    if (inflightFileBlobs.get(key) === run) inflightFileBlobs.delete(key);
  }).catch(() => undefined);
  return run;
}

/**
 * Returns a fresh object URL owned by the caller (caller must revoke it).
 * Reuses the deduped in-memory Blob so repeated previews never re-download.
 */
export async function fetchAuthorizedFileBlobUrl(fileUrl: string): Promise<string> {
  if (!fileUrl.startsWith('/api/files/')) {
    return fileUrl;
  }
  const blob = await fetchAuthorizedFileBlob(fileUrl);
  return URL.createObjectURL(blob);
}

function appendDownloadFlag(url: string): string {
  return `${url}${url.includes('?') ? '&' : '?'}download=1`;
}

/**
 * Mobile-safe document download. Uses a direct authorized URL with download=1
 * (server responds Content-Disposition: attachment, supports byte ranges and
 * streams straight to the device's Downloads app without buffering in memory).
 */
export async function downloadAuthorizedFile(
  fileUrl: string,
  fileName: string
): Promise<boolean> {
  if (!fileUrl || !fileUrl.trim()) return false;
  const trimmed = fileUrl.trim();

  if (trimmed.startsWith('/api/files/')) {
    const directUrl = appendDownloadFlag(buildAuthorizedFileUrl(trimmed));
    let crossOrigin = false;
    try {
      crossOrigin = new URL(directUrl, window.location.href).origin !== window.location.origin;
    } catch {
      crossOrigin = false;
    }

    if (!crossOrigin) {
      triggerFileDownload(directUrl, fileName);
      return true;
    }

    try {
      const blob = await fetchAuthorizedFileBlob(trimmed);
      const blobUrl = URL.createObjectURL(blob);
      triggerFileDownload(blobUrl, fileName);
      // Allow slow mobile download managers plenty of time before revoking.
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
      return true;
    } catch {
      triggerFileDownload(directUrl, fileName);
      return true;
    }
  }

  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    triggerFileDownload(trimmed, fileName);
    return true;
  }

  triggerFileDownload(buildAuthorizedFileUrl(trimmed), fileName);
  return true;
}

function triggerFileDownload(url: string, fileName: string): void {
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = 'noopener noreferrer';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}
