import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Env } from './config/env';
import { errorHandler, fail, send } from './http';
import { authRoutes } from './routes/auth';
import { statsRoutes } from './routes/stats';
import { logRoutes } from './routes/logs';
import { applicationRoutes } from './routes/applications';

export function createApp(env: Env) {
  const app = express();
  const httpsOrigin = env.CLIENT_ORIGIN.startsWith('https://');
  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY_HOPS);
  app.use(
    helmet({
      strictTransportSecurity: httpsOrigin ? undefined : false,
      contentSecurityPolicy: {
        directives: {
          'style-src': ["'self'", "'unsafe-inline'"],
          'upgrade-insecure-requests': httpsOrigin ? [] : null,
        },
      },
    }),
  );
  app.use('/api', cors({ origin: env.CLIENT_ORIGIN, credentials: true }));
  app.use('/api', cookieParser());
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.get('/api/health', (_req, res) => {
    const connected = mongoose.connection.readyState === 1;
    if (!connected) return fail(res, 503, 'Database unavailable');
    send(res, { server: 'up', database: 'connected' });
  });
  app.use('/api/auth', authRoutes(env));
  app.use('/api/applications', applicationRoutes(env));
  app.use('/api/logs', logRoutes(env));
  app.use('/api/stats', statsRoutes(env));
  app.use('/api', (_req, res) => fail(res, 404, 'Endpoint not found'));

  if (env.NODE_ENV === 'production') {
    const client = resolve(process.cwd(), '../client/dist');
    if (existsSync(resolve(client, 'index.html'))) {
      app.use(express.static(client));
      app.get('/{*path}', (_req, res, next) => {
        res.sendFile(resolve(client, 'index.html'), (error) => {
          if (error) next(error);
        });
      });
    }
  }
  app.use(errorHandler);
  return app;
}
