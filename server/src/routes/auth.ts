import express, { type CookieOptions } from 'express';
import { z } from 'zod';
import type { Env } from '../config/env';
import { AppError, send } from '../http';
import {
  requireAdmin,
  requireTrustedOrigin,
  sessionCookie,
} from '../middleware/adminAuth';
import { requestLimit } from '../middleware/rateLimiter';
import {
  createSession,
  passwordMatches,
  sessionLifetime,
} from '../services/auth.service';

const credentials = z.strictObject({ password: z.string().min(1).max(256) });

export function authRoutes(env: Env) {
  const router = express.Router();
  const cookie: CookieOptions = {
    httpOnly: true,
    sameSite: 'strict',
    secure: env.CLIENT_ORIGIN.startsWith('https://'),
    path: '/api',
  };
  router.use(requireTrustedOrigin(env));
  router.post(
    '/login',
    requestLimit(10, 15 * 60_000, 'Too many login attempts'),
    express.json({ limit: '16kb' }),
    (req, res) => {
      const { password } = credentials.parse(req.body);
      if (!passwordMatches(password, env.ADMIN_PASSWORD))
        throw new AppError(401, 'Invalid password');
      res.cookie(sessionCookie, createSession(env.SESSION_SECRET), {
        ...cookie,
        maxAge: sessionLifetime * 1000,
      });
      send(res, { authenticated: true }, 'Signed in');
    },
  );
  router.post('/logout', (_req, res) => {
    res.clearCookie(sessionCookie, cookie);
    send(res, { authenticated: false }, 'Signed out');
  });
  router.get('/session', requireAdmin(env), (_req, res) =>
    send(res, { authenticated: true }),
  );
  return router;
}
