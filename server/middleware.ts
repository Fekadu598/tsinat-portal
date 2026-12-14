import type { NextFunction, Request, Response } from 'express';
import { ALLOWED_ORIGINS } from './config.ts';
import { isSupervisorRole, verifySessionToken } from './security.ts';
import { loadDatabase } from './store.ts';
import type { ServerAccountRecord } from './types.ts';

export interface AuthenticatedRequest extends Request {
  account?: ServerAccountRecord;
}

export function corsMiddleware(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const origin = req.headers.origin;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const isSameHost =
    origin &&
    host &&
    (origin === `https://${host}` || origin === `http://${host}`);

  const isAllowedOrigin =
    origin && (isSameHost || ALLOWED_ORIGINS.includes(origin));

  if (origin && !isAllowedOrigin && req.path.startsWith('/api')) {
    res.status(403).json({
      error: 'ይህ የመዳረሻ ምንጭ በአገልጋዩ ቅንብር አልተፈቀደም።',
    });
    return;
  }

  if (isAllowedOrigin && origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader(
      'Access-Control-Allow-Methods',
      'GET,POST,PUT,PATCH,DELETE,OPTIONS'
    );
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type,Authorization,X-Requested-With'
    );
  }

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
}

export function attachOptionalAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const payload = verifySessionToken(token);
    if (payload) {
      const db = loadDatabase();
      const acc = db.accounts.find((a) => a.id === payload.sub);
      if (acc) {
        req.account = acc;
      }
    }
  }
  next();
}

export function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  attachOptionalAuth(req, res, () => {
    if (!req.account) {
      res.status(401).json({
        error: 'ይህን ተግባር ለማከናወን እባክዎ መጀመሪያ በመለያዎ ይግቡ።',
      });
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
  requireAuth(req, res, () => {
    if (!req.account || !isSupervisorRole(req.account)) {
      res.status(403).json({
        error: 'ይህ ፈቃድ ለሕብረቱ ዋና ሰብሳቢ እና ምክትል ሰብሳቢ ብቻ የተወሰነ ነው።',
      });
      return;
    }
    next();
  });
}
