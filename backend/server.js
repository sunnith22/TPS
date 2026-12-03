import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import cors from 'cors';
import express from 'express';
import { getEnvConfig, ROOT_DIR } from './config/env.js';
import { initDatabase } from './db/initSchema.js';
import { closePool, query as defaultQuery, withTransaction as defaultWithTransaction } from './db/pool.js';
import { createAttendanceRouter } from './routes/attendanceRoutes.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createDashboardRouter } from './routes/dashboardRoutes.js';
import { createEmployeeRouter } from './routes/employeeRoutes.js';
import { createNominationCertRouter } from './routes/nominationCertRoutes.js';
import { createSyncRouter } from './routes/syncRoutes.js';
import { createTrainingRouter } from './routes/trainingRoutes.js';
import { fetchAndSyncFromApi, resolveUnknownEmployeeFromApi, syncEmployeesData } from './services/empSync.js';
import { fetchAndSyncKaizensFromApi } from './services/kaizenSync.js';
import { startSyncScheduler } from './services/syncScheduler.js';

/**
 * Constructs and configures the Express application without side effects so tests can inject mocks.
 */
export function createApp(deps = {}) {
  const cfg = getEnvConfig();
  const queryFn = deps.queryFn || defaultQuery;
  const withTransactionFn = deps.withTransactionFn || defaultWithTransaction;
  const uploadDir = deps.uploadDir || cfg.uploadDir;
  const distDir = deps.distDir || path.join(ROOT_DIR, 'frontend', 'dist');

  fs.mkdirSync(path.join(uploadDir, 'avatars'), { recursive: true });

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ extended: true, limit: '50mb' }));

  // Serve uploaded avatars and step evidence
  app.use('/static/uploads', express.static(uploadDir));

  // Health probe
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: cfg.appName,
      port: cfg.port,
      postgres_host: cfg.pgHost,
      postgres_db: cfg.pgDb,
    });
  });

  // Mount REST API routers under /api
  app.use('/api', createAuthRouter({
    queryFn,
    withTransactionFn,
    resolveUnknownFn: deps.resolveUnknownFn || resolveUnknownEmployeeFromApi,
  }));
  app.use('/api', createSyncRouter({
    queryFn,
    withTransactionFn,
    fetchEmpSyncFn: deps.fetchEmpSyncFn || fetchAndSyncFromApi,
    syncEmpDataFn: deps.syncEmpDataFn || syncEmployeesData,
    fetchKaizenSyncFn: deps.fetchKaizenSyncFn || fetchAndSyncKaizensFromApi,
  }));
  app.use('/api', createDashboardRouter({ queryFn }));
  app.use('/api', createEmployeeRouter({ queryFn, withTransactionFn, uploadDir }));
  app.use('/api', createTrainingRouter({ queryFn, withTransactionFn }));
  app.use('/api', createAttendanceRouter({ queryFn, withTransactionFn }));
  app.use('/api', createNominationCertRouter({ queryFn, withTransactionFn }));

  // Serve built React SPA if frontend/dist exists
  if (fs.existsSync(path.join(distDir, 'index.html'))) {
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/static/uploads/')) {
        return next();
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    app.get('/', (_req, res) => {
      res.json({
        message: 'TIEI TPS Express API is running. Start Vite dev server or build frontend/dist.',
        api_base: '/api',
      });
    });
  }

  // Centralized error handler
  app.use((err, _req, res, _next) => {
    console.error('[EXPRESS ERROR]', err);
    const status = err.statusCode || 500;
    res.status(status).json({
      success: false,
      error: err.message || 'Internal Server Error',
    });
  });

  return app;
}

async function startServer() {
  const cfg = getEnvConfig();
  await initDatabase();

  const app = createApp();
  const server = app.listen(cfg.port, cfg.host, () => {
    console.log(`TIEI TPS Express API listening on http://${cfg.host}:${cfg.port}`);
  });

  startSyncScheduler({ runStartupSync: true });

  const shutdown = async () => {
    await closePool();
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  startServer().catch((err) => {
    console.error(`[SERVER STARTUP FAILED] ${err.message}`);
    process.exit(1);
  });
}
