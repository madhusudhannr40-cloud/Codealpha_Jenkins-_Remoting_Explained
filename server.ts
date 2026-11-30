import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import { config } from './server/config/config.ts';
import { closeDb } from './server/db/database.ts';
import { runMigrations } from './server/db/migrations.ts';
import { errorHandler } from './server/middleware/errorHandler.ts';
import agentRoutes from './server/routes/agentRoutes.ts';
import buildRoutes from './server/routes/buildRoutes.ts';
import jobRoutes from './server/routes/jobRoutes.ts';
import systemRoutes from './server/routes/systemRoutes.ts';

dotenv.config();

export async function createServer() {
  // Initialize SQLite database and schema migrations
  runMigrations();

  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'jenkins-remoting-system',
      mode: 'SIMULATION',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/agents', agentRoutes);
  app.use('/api/jobs', jobRoutes);
  app.use('/api/builds', buildRoutes);
  app.use('/api', systemRoutes);

  // Unknown API route fallback
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Error handler for API routes
  app.use(errorHandler);

  // Mount Vite dev middleware in development or static dist in production
  const distPath = path.join(config.projectRoot, 'dist');
  const isProd = config.nodeEnv === 'production' && fs.existsSync(distPath);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  return app;
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);

if (isMainModule) {
  createServer()
    .then((app) => {
      const server = app.listen(config.port, '0.0.0.0', () => {
        console.log(`Jenkins Remoting System listening on http://localhost:${config.port}`);
      });

      const shutdown = () => {
        server.close(() => {
          closeDb();
          process.exit(0);
        });
      };
      process.on('SIGINT', shutdown);
      process.on('SIGTERM', shutdown);
    })
    .catch((err) => {
      console.error('Failed to start server:', err);
      process.exit(1);
    });
}
