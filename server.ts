import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { initDatabase, evaluateAndGenerateNotifications } from './server/db';
import { apiRouter } from './server/routes';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  const httpServer = http.createServer(app);
  const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
  const isProduction = process.env.NODE_ENV === 'production';
  const disableHmr = process.env.DISABLE_HMR === 'true';

  // Body parser for JSON
  app.use(express.json());

  // Initialize DB schemas, seed data & notifications
  console.log('[Server] Initializing database...');
  initDatabase();

  // Mount API endpoints
  app.use('/api', apiRouter);

  // Never let unmatched /api routes fall through to SPA HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Background cron-like scheduler for periodic expiry evaluation (every 10 minutes)
  setInterval(() => {
    try {
      evaluateAndGenerateNotifications();
    } catch (err) {
      console.error('[Scheduler] Error running expiry notifications:', err);
    }
  }, 10 * 60 * 1000);

  if (!isProduction) {
    // Clean up any previously registered dev service workers so stale Workbox caches
    // never serve HTML for JS modules or old chunk URLs.
    const swCleanupScript = `
self.addEventListener('install', () => { self.skipWaiting(); });
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.map((k) => caches.delete(k)));
    await self.registration.unregister();
  })());
});
`.trim();

    app.get(['/sw.js', '/dev-sw.js'], (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(swCleanupScript);
    });

    app.get('/registerSW.js', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send('');
    });

    // Prevent stale hashed bundle requests (e.g. /assets/index-XXXX.js) from receiving HTML
    app.get('/assets/*', (_req, res) => {
      res.status(404).type('text/plain').send('Asset not found');
    });

    // Development mode: Mount Vite dev server middleware attached to httpServer
    console.log('[Server] Mounting Vite dev server...');
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: !disableHmr,
        ws: { server: httpServer },
        watch: disableHmr ? null : {},
      },
      appType: 'spa',
    });

    app.use(vite.middlewares);
  } else {
    // Production mode: Serve built static files
    console.log('[Server] Serving production static files...');
    const distPath = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );

    app.get('*', (req, res) => {
      // Never return index.html for missing JS/CSS/asset files
      if (
        req.path.startsWith('/assets/') ||
        /\.(?:js|mjs|cjs|css|map|json|webmanifest|png|jpg|jpeg|svg|ico|woff2?)$/i.test(req.path)
      ) {
        return res.status(404).type('text/plain').send('Not found');
      }
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`[Server] Stock Management server is listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[Server] Fatal startup error:', err);
  process.exit(1);
});
