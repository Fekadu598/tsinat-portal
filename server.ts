import 'dotenv/config';
import compression from 'compression';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { PORT } from './server/config.ts';
import { corsMiddleware } from './server/middleware.ts';
import { authRoutes } from './server/routes/authRoutes.ts';
import { fileRoutes } from './server/routes/fileRoutes.ts';
import { portalRoutes } from './server/routes/portalRoutes.ts';
import { publicRoutes } from './server/routes/publicRoutes.ts';
import { loadDatabase } from './server/store.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(corsMiddleware);
app.use(compression());
app.use(express.json({ limit: '15mb' }));

// Initialize persistent backend store on startup
loadDatabase();

// Dedicated self-hosted API routes
app.use('/api', publicRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/files', fileRoutes);
app.use('/api', portalRoutes);

// Guard unknown /api/* requests from falling through to SPA HTML
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'የተጠየቀው የአገልጋይ መስመር አልተገኘም።' });
});

async function startServer() {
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
            ['index.html', 'sw.js', 'registerSW.js', 'manifest.webmanifest'].includes(
              fileName
            )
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

void startServer();
