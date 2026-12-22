import type { RequestHandler } from 'express';
import type { Env } from '../config/env';
import { AppError } from '../http';
import { verifySession } from '../services/auth.service';

export const sessionCookie = 'logtrack_session';

export function requireAdmin(env: Env): RequestHandler {
  return (req, _res, next) => {
    const token: unknown = req.cookies[sessionCookie];
    if (
      typeof token !== 'string' ||
      !verifySession(token, env.SESSION_SECRET)
    ) {
      throw new AppError(401, 'Sign in to continue');
    }
    next();
  };
}

export function requireTrustedOrigin(env: Env): RequestHandler {
  return (req, _res, next) => {
    if (
      !['GET', 'HEAD', 'OPTIONS'].includes(req.method) &&
      req.get('origin') !== env.CLIENT_ORIGIN
    ) {
      throw new AppError(403, 'Request origin is not allowed');
    }
    next();
  };
}
