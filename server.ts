import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { GeminiProfilePayload } from './src/types/analytics.ts';
import { verifyFirebaseBearerToken } from './server/firebaseAdmin.ts';
import { GeminiApiHttpError, generateAnalyticsAdvice } from './server/geminiAdvisor.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();

  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.post('/api/analyze', async (req, res) => {
    try {
      await verifyFirebaseBearerToken(req.headers.authorization);
    } catch (authErr) {
      const isMissing =
        authErr instanceof Error && authErr.message === 'MISSING_TOKEN';
      res.status(401).json({
        error: isMissing
          ? 'Authentication required. Please sign in with Google.'
          : 'Invalid or expired authentication token. Please sign in again.',
        code: isMissing ? 'UNAUTHENTICATED' : 'INVALID_TOKEN',
        retryable: false,
      });
      return;
    }

    const body = req.body as Partial<GeminiProfilePayload> | undefined;

    if (
      !body ||
      typeof body !== 'object' ||
      !Array.isArray(body.columns) ||
      body.columns.length === 0 ||
      typeof body.rowCount !== 'number' ||
      body.rowCount <= 0
    ) {
      res.status(400).json({
        error: 'Invalid dataset profile payload. Expected non-empty columns and rowCount > 0.',
        code: 'BAD_REQUEST',
        retryable: false,
      });
      return;
    }

    try {
      const recommendation = await generateAnalyticsAdvice(body as GeminiProfilePayload);
      res.json({ recommendation });
    } catch (err) {
      if (err instanceof GeminiApiHttpError) {
        res.status(err.statusCode).json({
          error: err.message,
          code: err.code,
          retryable: err.retryable,
        });
        return;
      }
      res.status(500).json({
        error: 'Unexpected server error while generating recommendations.',
        code: 'INTERNAL_ERROR',
        retryable: true,
      });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*all', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Production build not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
