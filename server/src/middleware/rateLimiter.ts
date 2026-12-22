import { rateLimit } from 'express-rate-limit';
import { fail } from '../http';

export function requestLimit(limit: number, windowMs: number, message: string) {
  return rateLimit({
    limit,
    windowMs,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, res) => fail(res, 429, message),
  });
}
