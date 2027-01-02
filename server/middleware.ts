import type { NextFunction, Request, Response } from 'express';
import { ALLOWED_ORIGINS } from './config.ts';
import { isSupervisorRole, verifySessionToken } from './security.ts';
import { ensureStoreReady } from './store.ts';
import type { ServerAccountRecord } from './types.ts';

export interface AuthenticatedRequest extends Request {
  account?: ServerAccountRecord;
}

function isLocalDevOrigin(originUrl: URL): boolean {
  return (
    (originUrl.hostname === 'localhost' || originUrl.hostname === '127.0.0.1') &&
    process.env.NODE_ENV !== 'production' &&
    process.env.VERCEL !== '1'
  );
}

function getForwardedHosts(req: Request): string[] {
  // Only Vercel's edge proxy is trusted to set X-Forwarded-Host. On local/self-
  // hosted servers that header is client-controlled, so trusting it would let
  // any origin bypass same-origin CORS checks by spoofing it.
  const forwardedHosts =
    process.env.VERCEL === '1' && typeof req.headers['x-forwarded-host'] === 'string'
      ? [req.headers['x-forwarded-host'] as string]
      : [];
  const raw = [...forwardedHosts, req.headers.host]
    .flatMap((value) => (typeof value === 'string' ? [value] : []))
    .join(',');
  return raw
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
}

export function securityHeadersMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (req.path.startsWith('/api')) {
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  }
  if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
}

function isSameHostOrigin(originUrl: URL, req: Request): boolean {
  const hosts = getForwardedHosts(req);
  const originHost = originUrl.host.toLowerCase();
  const originHostname = originUrl.hostname.toLowerCase();
  return hosts.some(
    (h) =>
      h === originHost ||
      h === originHostname ||
      h === `${originHostname}:${originUrl.port || (originUrl.protocol === 'https:' ? '443' : '80')}`
  );
}

export function corsMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  // Origin-specific CORS headers must never be cached/reused across origins on
  // Vercel's edge CDN, or a request from one origin can receive another's headers.
  if (req.path.startsWith('/api')) {
    res.setHeader('Vary', 'Origin');
    res.setHeader('Cache-Control', 'private, no-store');
  }

  const origin = req.headers.origin;
  let isAllowedOrigin = false;

  if (origin) {
    try {
      const originUrl = new URL(origin);
      isAllowedOrigin =
        isSameHostOrigin(originUrl, req) ||
        ALLOWED_ORIGINS.includes(origin) ||
        isLocalDevOrigin(originUrl);
    } catch {
      isAllowedOrigin = false;
    }
  }

  if (origin && !isAllowedOrigin && req.path.startsWith('/api')) {
    res.status(403).json({
      error: 'Unauthorized origin. Configure ALLOWED_ORIGINS for cross-origin access.',
      code: 'ORIGIN_NOT_ALLOWED',
    });
    return;
  }

  if (isAllowedOrigin && origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
    res.setHeader(
      'Access-Control-Allow-Methods',
      'GET,POST,PUT,PATCH,DELETE,OPTIONS,HEAD'
    );
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type,Authorization,X-Requested-With,X-Upload-File-Name,X-Upload-Mime-Type,Range'
    );
    res.setHeader(
      'Access-Control-Expose-Headers',
      'Content-Disposition,Content-Length,Content-Range,Accept-Ranges,ETag'
    );
  }

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
}

export async function attachOptionalAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    // Mobile browsers and native PDF viewers cannot attach Authorization headers
    // to direct links, so allow a short-lived session token in the query string
    // for file GET requests (same verification, same access checks downstream).
    const authHeader = req.headers.authorization;
    const allowQueryToken =
      req.baseUrl === '/api/files' &&
      (req.method === 'GET' || req.method === 'HEAD');
    const queryToken =
      allowQueryToken && typeof req.query.token === 'string'
        ? req.query.token.trim()
        : '';
    const token = authHeader?.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : queryToken;
    if (token) {
      const payload = verifySessionToken(token);
      if (payload) {
        const db = await ensureStoreReady();
        const acc = db.accounts.find((a) => a.id === payload.sub);
        // Reject tokens from a revoked session generation (logout / password change).
        if (acc && (acc.sessionVersion ?? 0) === payload.sv) {
          req.account = acc;
        }
      }
    }
    next();
  } catch (err) {
    next(err);
  }
}

export function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  void attachOptionalAuth(req, res, (err?: any) => {
    if (err) { next(err); return; }
    if (!req.account) {
      res.status(401).json({ error: 'Authentication required.', code: 'AUTH_REQUIRED' });
      return;
    }
    next();
  });
}

export function requireSupervisor(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  requireAuth(req, res, (err?: any) => {
    if (err) { next(err); return; }
    if (!req.account || !isSupervisorRole(req.account)) {
      res.status(403).json({ error: 'Supervisor access required.', code: 'SUPERVISOR_REQUIRED' });
      return;
    }
    next();
  });
}

export async function ensureStoreMiddleware(
  _req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await ensureStoreReady();
    next();
  } catch (err) {
    next(err);
  }
}

// Structured JSON error responses for /api/* so the frontend never mistakes a
// server/database failure for an unreachable server or an invalid JSON payload.
export function apiErrorHandler(
  err: unknown,
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (res.headersSent) return;
  if (!req.path.startsWith('/api')) {
    next(err);
    return;
  }
  const message = err instanceof Error ? err.message : String(err || 'Unknown server error');
  const code =
    typeof err === 'object' && err !== null && 'code' in err && typeof (err as any).code === 'string'
      ? (err as any).code
      : /POSTGRES_URL|DATABASE_URL/.test(message)
        ? 'DATABASE_NOT_CONFIGURED'
        : /SESSION_SECRET/.test(message)
          ? 'SESSION_SECRET_MISSING'
          : /ECONNRESET|ETIMEDOUT|connection terminated|Connection terminated|pool_timeout|57P01/i.test(message)
            ? 'DATABASE_UNAVAILABLE'
            : 'INTERNAL_SERVER_ERROR';

  const redactedUrl = req.originalUrl.replace(
    /([?&]token=)[^&]*/gi,
    '$1[REDACTED]'
  );
  console.error(`[api-error] ${req.method} ${redactedUrl} (${code}):`, message);

  // Never echo raw error messages to clients: DB/connection errors can contain
  // credentials, hostnames or stack details. Keep diagnostics in server logs only.
  res.status(code === 'DATABASE_UNAVAILABLE' || code === 'DATABASE_NOT_CONFIGURED' ? 503 : 500).json({
    error: 'የአገልጋዩ የውሂብ ግንኙነት አልተሳካም። እባክዎ በኋላ እንደገና ይሞክሩ።',
    code,
  });
}
