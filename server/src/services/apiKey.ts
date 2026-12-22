import { createHash, randomBytes } from 'node:crypto';

export function newApiKey() {
  return `lt_${randomBytes(32).toString('base64url')}`;
}

export function hashApiKey(key: string) {
  return createHash('sha256').update(key).digest('hex');
}
