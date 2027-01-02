import './server/env.ts';
import compression from 'compression';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { PORT } from './server/config.ts';
import {
  apiErrorHandler,
  corsMiddleware,
  ensureStoreMiddleware,
  securityHeadersMiddleware,
} from './server/middleware.ts';
import { authRoutes } from './server/routes/authRoutes.ts';
import { fileRoutes } from './server/routes/fileRoutes.ts';
import { portalRoutes } from './server/routes/portalRoutes.ts';
import { publicRoutes } from './server/routes/publicRoutes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const app = express();

app.disable('x-powered-by');
// Only Vercel's proxy is trusted for forwarded client/IP/proto headers.
app.set('trust proxy', process.env.VERCEL === '1' ? 1 : false);
app.use(securityHeadersMiddleware);
app.use(corsMiddleware);
// Never compress or transform binary file responses: byte-range requests, PDF
// viewers and byte-identical downloads require exact Content-Length / raw bytes.
app.use(
  compression({
    threshold: 512,
    filter: (req, res) =>
      !req.path.startsWith('/api/files') && compression.filter(req, res),
  })
);

const RAW_FILE_UPLOAD_MIMES = new Set([
  'application/octet-stream',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/zip',
  'text/plain',
  'text/csv',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

app.use(
  '/api/files',
  express.raw({
    type: (req) => {
      const ct = String(req.headers['content-type'] || '')
        .split(';')[0]
        .trim()
        .toLowerCase();
      return RAW_FILE_UPLOAD_MIMES.has(ct);
    },
    limit: '100mb',
  })
);
app.use(express.json({ limit: '15mb' }));

// Malformed JSON should return a structured API error, not Express's HTML page.
app.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (
    err &&
    typeof err === 'object' &&
    (err as any).type === 'entity.too.large' &&
    req.path.startsWith('/api/files')
  ) {
    res.status(400).json({ error: 'File must be between 1 byte and 10 MB.' });
    return;
  }
  if (
    err instanceof SyntaxError &&
    'body' in (err as object) &&
    req.path.startsWith('/api')
  ) {
    res.status(400).json({ error: 'Invalid JSON payload.', code: 'INVALID_JSON' });
    return;
  }
  next(err);
});

// Ensure DB/store is ready (important for Vercel serverless + local server).
// /api/health handles its own store check so it can report clear diagnostics.
app.use('/api', (req, res, next) => {
  if (req.path === '/health') {
    next();
    return;
  }
  void ensureStoreMiddleware(req, res, next);
});

// Dynamic workspace/public responses must never be served from a stale browser/CDN cache.
app.use('/api', (req, res, next) => {
  if (
    req.method === 'GET' &&
    (req.path === '/workspace' ||
      req.path === '/public' ||
      req.path === '/auth/directory')
  ) {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    res.setHeader('Pragma', 'no-cache');
  }
  next();
});

// Dedicated self-hosted API routes
app.use('/api', publicRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/files', fileRoutes);
app.use('/api', portalRoutes);

// Guard unknown /api/* requests from falling through to SPA HTML
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API route not found.', code: 'NOT_FOUND' });
});

// Express 4 does not catch rejected promises from async route handlers. Wrap
// every async layer so DB/network errors always reach apiErrorHandler.
function wrapAsyncLayer(layer: any): void {
  if (layer?.handle?.stack) {
    for (const nested of layer.handle.stack) wrapAsyncLayer(nested);
  }
  if (layer?.route?.stack) {
    for (const routeLayer of layer.route.stack) wrapAsyncLayer(routeLayer);
  }
  if (typeof layer?.handle === 'function' && layer.handle.constructor?.name === 'AsyncFunction') {
    const original = layer.handle;
    layer.handle = function (req: any, res: any, next: any) {
      Promise.resolve(original(req, res, next)).catch(next);
    };
  }
}

if ((app as any)._router?.stack) {
  for (const layer of (app as any)._router.stack) wrapAsyncLayer(layer);
}

app.use(apiErrorHandler);

export async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        etag: true,
        lastModified: true,
        setHeaders: (res, filePath) => {
          const fileName = path.basename(filePath);
          const isHashedAsset =
            path.dirname(filePath) === path.join(distDir, 'assets');
          if (isHashedAsset) {
            res.setHeader(
              'Cache-Control',
              'public, max-age=31536000, immutable'
            );
          } else if (
            [
              'index.html',
              'sw.js',
              'registerSW.js',
              'manifest.json',
              'manifest.webmanifest',
              'favicon.ico',
              'favicon-16x16.png',
              'favicon-32x32.png',
              'apple-touch-icon.png',
              'pwa-192x192.png',
              'pwa-512x512.png',
              'pwa-maskable-512x512.png',
              'logo-prosperity.png',
            ].includes(fileName)
          ) {
            res.setHeader('Cache-Control', 'no-cache');
          } else {
            res.setHeader('Cache-Control', 'public, max-age=86400');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Application build not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Tsinat Hibret Woreda 12 backend & portal listening on port ${PORT}`);
  });
}

// Only auto-listen when executed directly (tsx server.ts / npm run dev|start).
// Importing `app` from tests or the Vercel serverless handler must not open a port.
const isDirectExecution = Boolean(
  process.argv[1] && path.resolve(process.argv[1]) === __filename
);
if (isDirectExecution && process.env.VERCEL !== '1') {
  void startServer();
}
