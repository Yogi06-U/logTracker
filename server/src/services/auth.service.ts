import { createHash, timingSafeEqual } from 'node:crypto';
import jwt from 'jsonwebtoken';

export const sessionLifetime = 30 * 60;
const tokenOptions = { issuer: 'logtrack', audience: 'logtrack-dashboard' };

export function passwordMatches(password: string, expected: string) {
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(password), digest(expected));
}

export function createSession(secret: string) {
  return jwt.sign({}, secret, {
    ...tokenOptions,
    algorithm: 'HS256',
    subject: 'admin',
    expiresIn: sessionLifetime,
  });
}

export function verifySession(token: string, secret: string) {
  try {
    const claims = jwt.verify(token, secret, {
      ...tokenOptions,
      algorithms: ['HS256'],
      subject: 'admin',
    });
    return typeof claims === 'object' && typeof claims.exp === 'number';
  } catch {
    return false;
  }
}
