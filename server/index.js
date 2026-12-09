import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { attachAuth } from './auth.js';
import { getDb } from './db.js';
import { createAdminRouter } from './routes/admin.js';
import { createAuthRouter } from './routes/auth.js';
import { createCompanyRouter } from './routes/company.js';
import { createJobsRouter } from './routes/jobs.js';
import { createStudentRouter } from './routes/student.js';

export function createApp(db = getDb()) {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));
  app.use(attachAuth(db));

  app.get('/api/health', async (_req, res) => {
    await db.ensureReady();
    res.json({ ok: true, db: db.kind });
  });

  app.use('/api/auth', createAuthRouter(db));
  app.use('/api/student', createStudentRouter(db));
  app.use('/api/jobs', createJobsRouter(db));
  app.use('/api/company', createCompanyRouter(db));
  app.use('/api/admin', createAdminRouter(db));

  if (!process.env.VERCEL) {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get(/^\/(?!api).*/, (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.use((err, _req, res, _next) => {
    console.error('Unhandled API error:', err);
    res.status(500).json({ error: err?.message || 'Internal server error.' });
  });

  return app;
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  const port = Number(process.env.PORT) || 3000;
  const app = createApp();
  app.listen(port, () => {
    console.log(`TalentBridge server running on http://localhost:${port}`);
  });
}
