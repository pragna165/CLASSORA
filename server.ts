import 'dotenv/config';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { createApp } from './src/backend/http/createApp';
import { createLocalPersistentBackend } from './src/backend/localContainer';

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer(): Promise<void> {
  const ctx = await createLocalPersistentBackend({
    dataDir: process.env.CLASSORA_DATA_DIR,
    authSecret: process.env.CLASSORA_AUTH_SECRET,
  });

  const app = createApp(ctx);

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir, { index: false }));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  const server = http.createServer(app);

  let isShuttingDown = false;
  const shutdown = async (signal: string) => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    console.log(`[CLASSORA] Received ${signal}. Flushing local database and closing server...`);

    const forceExitTimer = setTimeout(() => {
      console.error('[CLASSORA] Forced shutdown after timeout.');
      process.exit(1);
    }, 8000);
    forceExitTimer.unref();

    try {
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
      await ctx.db.flush();
      clearTimeout(forceExitTimer);
      console.log('[CLASSORA] Graceful shutdown complete.');
      process.exit(0);
    } catch (err) {
      clearTimeout(forceExitTimer);
      console.error('[CLASSORA] Shutdown error:', err);
      process.exit(1);
    }
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  server.listen(PORT, HOST, () => {
    console.log(
      `[CLASSORA] Full-stack server running at http://${HOST}:${PORT} (${IS_PROD ? 'production' : 'development'} · Local JSON DB at ${ctx.db.dbFilePath})`
    );
  });
}

startServer().catch((err) => {
  console.error('[CLASSORA] Failed to start server:', err);
  process.exit(1);
});
