import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/app';

test('health responds with 503 when MongoDB is disconnected', async () => {
  const app = createApp({
    NODE_ENV: 'test',
    PORT: 5000,
    MONGODB_URI: 'mongodb://127.0.0.1/logtrack_unused',
    CLIENT_ORIGIN: 'http://localhost:5173',
    ADMIN_PASSWORD: randomUUID(),
    SESSION_SECRET: randomUUID(),
    TRUST_PROXY_HOPS: 0,
  });
  const { body } = await request(app).get('/api/health').expect(503);
  expect(body).toEqual({ success: false, message: 'Database unavailable' });
});
