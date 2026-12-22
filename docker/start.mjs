import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

function loadCredential(filename) {
  const path = `/var/lib/logtrack/${filename}`;
  try {
    return readFileSync(path, 'utf8').trim();
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const credential = randomBytes(32).toString('hex');
    writeFileSync(path, `${credential}\n`, { flag: 'wx', mode: 0o600 });
    return credential;
  }
}

process.env.ADMIN_PASSWORD ??= loadCredential('admin-password');
process.env.SESSION_SECRET ??= loadCredential('session-secret');

await import('./dist/server/src/server.js');
