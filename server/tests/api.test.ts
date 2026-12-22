import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { createApp } from '../src/app';
import { connectDatabase } from '../src/config/db';
import type { Env } from '../src/config/env';
import { ApplicationModel } from '../src/models/Application';
import { LogModel } from '../src/models/Log';
import { hashApiKey, newApiKey } from '../src/services/apiKey';

const env: Env = {
  NODE_ENV: 'test',
  PORT: 5000,
  MONGODB_URI: 'mongodb://127.0.0.1/logtrack_unused',
  CLIENT_ORIGIN: 'http://localhost:5173',
  ADMIN_PASSWORD: randomUUID(),
  SESSION_SECRET: randomUUID(),
  TRUST_PROXY_HOPS: 0,
};
const app = createApp(env);
let memory: MongoMemoryServer | undefined;
const databaseName = `logtrack_test_${randomUUID().replaceAll('-', '')}`;
const sample = {
  level: 'ERROR' as const,
  message: 'Database [timeout].*',
  metadata: { statusCode: 500, nested: { retry: false } },
};

function login(server = request(app)) {
  return server
    .post('/api/auth/login')
    .set('Origin', env.CLIENT_ORIGIN)
    .send({ password: env.ADMIN_PASSWORD });
}

async function admin() {
  const agent = request.agent(createApp(env));
  await login(agent).expect(200);
  return agent;
}

async function register(
  agent: Awaited<ReturnType<typeof admin>>,
  name = 'auth-service',
) {
  const { body } = await agent
    .post('/api/applications')
    .set('Origin', env.CLIENT_ORIGIN)
    .send({ name })
    .expect(201);
  return {
    id: String(body.data.application.id),
    key: String(body.data.apiKey),
  };
}

function ingest(key?: string, body: object = sample) {
  const req = request(app).post('/api/logs');
  if (key !== undefined) req.set('x-api-key', key);
  return req.send(body);
}

beforeAll(async () => {
  if (process.env.TEST_MONGODB_URI) {
    // Override the URI database name so this suite owns every collection it touches.
    await connectDatabase(process.env.TEST_MONGODB_URI, databaseName);
  } else {
    memory = await MongoMemoryServer.create({
      instance: { dbName: databaseName },
    });
    await connectDatabase(memory.getUri(databaseName));
  }
}, 120_000);

beforeEach(async () => {
  await Promise.all([ApplicationModel.deleteMany(), LogModel.deleteMany()]);
});

afterAll(async () => {
  if (
    mongoose.connection.readyState === 1 &&
    mongoose.connection.name === databaseName
  ) {
    await mongoose.connection.dropDatabase();
  }
  await mongoose.disconnect();
  await memory?.stop();
});

describe('health and admin authentication', () => {
  test('reports a connected database', async () => {
    const { body } = await request(app).get('/api/health').expect(200);
    expect(body.data).toEqual({ server: 'up', database: 'connected' });
  });

  test('logs in, verifies a cookie and logs out', async () => {
    const agent = request.agent(app);
    const result = await login(agent).expect(200);
    expect(result.headers['set-cookie'][0]).toMatch(
      /HttpOnly; SameSite=Strict/,
    );
    expect(result.headers['set-cookie'][0]).toContain('Max-Age=1800');
    await agent.get('/api/auth/session').expect(200);
    await agent
      .post('/api/auth/logout')
      .set('Origin', env.CLIENT_ORIGIN)
      .expect(200);
    await agent.get('/api/auth/session').expect(401);
  });

  test.each([
    ['invalid password', { password: 'wrong' }, 401],
    ['missing password', {}, 400],
  ])('rejects %s', async (_label, body, status) => {
    await request(app)
      .post('/api/auth/login')
      .set('Origin', env.CLIENT_ORIGIN)
      .send(body)
      .expect(status);
  });

  test.each([
    '/api/applications',
    '/api/logs',
    '/api/stats/overview',
    '/api/auth/session',
  ])('protects %s', async (path) => {
    await request(app).get(path).expect(401);
  });

  test('rejects missing or foreign mutation origins', async () => {
    const agent = await admin();
    await agent.post('/api/applications').send({ name: 'blocked' }).expect(403);
    await agent
      .post('/api/auth/logout')
      .set('Origin', 'https://other.example')
      .expect(403);
  });

  test('rejects expired and invalid tokens', async () => {
    const expired = jwt.sign({}, env.SESSION_SECRET, {
      issuer: 'logtrack',
      audience: 'logtrack-dashboard',
      subject: 'admin',
      expiresIn: -1,
    });
    for (const value of ['invalid', expired]) {
      await request(app)
        .get('/api/auth/session')
        .set('Cookie', `logtrack_session=${value}`)
        .expect(401);
    }
  });

  test('rate limits login attempts', async () => {
    const server = request(createApp(env));
    for (let attempt = 0; attempt < 10; attempt++) {
      await server
        .post('/api/auth/login')
        .set('Origin', env.CLIENT_ORIGIN)
        .send({ password: 'wrong' })
        .expect(401);
    }
    const { body } = await login(server).expect(429);
    expect(body.success).toBe(false);
  });
});

describe('application management', () => {
  test('registers with a one-time key and stores only the hash', async () => {
    const agent = await admin();
    const { id, key } = await register(agent, '  auth-service  ');
    expect(key).toMatch(/^lt_[\w-]{43}$/);
    const record = await ApplicationModel.findById(id).select('+apiKeyHash');
    expect(record?.apiKeyHash).toBe(hashApiKey(key));
    expect(JSON.stringify(record)).not.toContain(key);
    const { body } = await agent.get('/api/applications').expect(200);
    expect(body.data).toMatchObject([
      { id, name: 'auth-service', isActive: true, logCount: 0 },
    ]);
    expect(JSON.stringify(body)).not.toMatch(/apiKey|apiKeyHash/);
    const details = await agent.get(`/api/applications/${id}`).expect(200);
    expect(JSON.stringify(details.body)).not.toMatch(/apiKey|apiKeyHash/);
  });

  test('rejects duplicate, missing and invalid names', async () => {
    const agent = await admin();
    await register(agent);
    for (const [body, status] of [
      [{ name: 'auth-service' }, 409],
      [{}, 400],
      [{ name: ' ' }, 400],
      [{ name: 'a'.repeat(81) }, 400],
    ] as const) {
      await agent
        .post('/api/applications')
        .set('Origin', env.CLIENT_ORIGIN)
        .send(body)
        .expect(status);
    }
  });

  test('edits, deactivates, reactivates and rotates a key', async () => {
    const agent = await admin();
    const { id, key } = await register(agent);
    const url = `/api/applications/${id}`;
    const updated = await agent
      .patch(url)
      .set('Origin', env.CLIENT_ORIGIN)
      .send({ name: 'identity', description: 'Test service' })
      .expect(200);
    expect(updated.body.data).toMatchObject({
      name: 'identity',
      description: 'Test service',
    });
    await agent
      .patch(`${url}/status`)
      .set('Origin', env.CLIENT_ORIGIN)
      .send({ isActive: false })
      .expect(200);
    await ingest(key).expect(403);
    await agent
      .patch(`${url}/status`)
      .set('Origin', env.CLIENT_ORIGIN)
      .send({ isActive: true })
      .expect(200);
    await ingest(key).expect(201);
    const rotated = await agent
      .post(`${url}/regenerate-key`)
      .set('Origin', env.CLIENT_ORIGIN)
      .expect(200);
    await ingest(key).expect(401);
    await ingest(rotated.body.data.apiKey).expect(201);
    const { body } = await agent.get(url).expect(200);
    expect(body.data.logCount).toBe(2);
  });

  test('requires deactivation before deletion and keeps historical logs', async () => {
    const agent = await admin();
    const { id, key } = await register(agent);
    const created = await ingest(key).expect(201);
    const url = `/api/applications/${id}`;
    await agent.delete(url).set('Origin', env.CLIENT_ORIGIN).expect(409);
    await agent
      .patch(`${url}/status`)
      .set('Origin', env.CLIENT_ORIGIN)
      .send({ isActive: false })
      .expect(200);
    await agent.delete(url).set('Origin', env.CLIENT_ORIGIN).expect(200);
    await agent.get(url).expect(404);
    await ingest(key).expect(401);
    const log = await agent
      .get(`/api/logs/${created.body.data.id}`)
      .expect(200);
    expect(log.body.data).toMatchObject({
      applicationId: id,
      applicationName: 'auth-service',
    });
  });

  test('rejects invalid and missing IDs', async () => {
    const agent = await admin();
    await agent.get('/api/applications/unknown').expect(400);
    await agent
      .get(`/api/applications/${new mongoose.Types.ObjectId()}`)
      .expect(404);
  });
});

describe('log ingestion', () => {
  test('uses the authenticated application and server time and persists metadata', async () => {
    const { id, key } = await register(await admin());
    const start = Date.now();
    const { body } = await ingest(key).expect(201);
    expect(Date.parse(body.data.timestamp)).toBeGreaterThanOrEqual(start);
    expect(Date.parse(body.data.timestamp)).toBeLessThanOrEqual(Date.now());
    const log = await LogModel.findById(body.data.id);
    expect(log?.applicationId.toString()).toBe(id);
    expect(log?.metadata).toEqual(sample.metadata);
    expect(log?.timestamp.toISOString()).toBe(body.data.timestamp);
  });

  test('rejects missing and invalid keys', async () => {
    await ingest().expect(401);
    await ingest(newApiKey()).expect(401);
  });

  test.each([
    ['missing message', { level: 'ERROR' }],
    ['blank message', { ...sample, message: ' ' }],
    ['invalid level', { ...sample, level: 'FATAL' }],
    ['oversized message', { ...sample, message: 'x'.repeat(2001) }],
    ['metadata array', { ...sample, metadata: [] }],
    ['oversized metadata', { ...sample, metadata: { text: 'x'.repeat(8200) } }],
    [
      'deep metadata',
      { ...sample, metadata: { a: { b: { c: { d: { e: { f: 1 } } } } } } },
    ],
    ['unsafe metadata property', { ...sample, metadata: { $update: true } }],
    [
      'spoofed application',
      { ...sample, applicationId: new mongoose.Types.ObjectId().toString() },
    ],
    ['client timestamp', { ...sample, timestamp: '2025-01-01T00:00:00Z' }],
  ])('rejects %s', async (_label, body) => {
    const { key } = await register(await admin());
    const response = await ingest(key, body).expect(400);
    expect(response.body.errors.length).toBeGreaterThan(0);
    expect(await LogModel.countDocuments()).toBe(0);
  });

  test('rejects oversized bodies, malformed JSON, and unsupported types', async () => {
    const { key } = await register(await admin());
    await ingest(key, {
      ...sample,
      metadata: { text: 'a'.repeat(17_000) },
    }).expect(413);
    await request(app)
      .post('/api/logs')
      .set('x-api-key', key)
      .type('json')
      .send('{')
      .expect(400);
    await request(app)
      .post('/api/logs')
      .set('x-api-key', key)
      .type('text')
      .send('plain text')
      .expect(415);
  });
});

describe('queries and analytics', () => {
  let agent: Awaited<ReturnType<typeof admin>>;
  let first: string;
  let recent: string;
  const now = Date.now();
  const daysAgo = (days: number) => new Date(now - days * 86_400_000);
  async function seed() {
    const a = await register(agent);
    const b = await register(agent, 'payments');
    first = a.id;
    const logs = await LogModel.create([
      {
        ...sample,
        applicationId: a.id,
        applicationName: 'auth-service',
        timestamp: daysAgo(0.1),
      },
      {
        level: 'INFO',
        message: 'Connection restored',
        applicationId: a.id,
        applicationName: 'auth-service',
        timestamp: daysAgo(0.2),
      },
      {
        level: 'WARN',
        message: 'Payment timeout',
        applicationId: b.id,
        applicationName: 'payments',
        timestamp: daysAgo(2),
      },
      {
        level: 'DEBUG',
        message: 'Started',
        applicationId: b.id,
        applicationName: 'payments',
        timestamp: daysAgo(10),
      },
    ]);
    recent = logs[0].id;
  }

  beforeEach(async () => {
    agent = await admin();
  });

  test('lists all logs and retrieves individual details', async () => {
    await seed();
    const { body } = await agent.get('/api/logs').expect(200);
    expect(body.pagination).toEqual({
      page: 1,
      limit: 20,
      total: 4,
      totalPages: 1,
    });
    expect(body.data[0].id).toBe(recent);
    const result = await agent.get(`/api/logs/${recent}`).expect(200);
    expect(result.body.data.metadata).toEqual(sample.metadata);
    await agent.get('/api/logs/no').expect(400);
    await agent.get(`/api/logs/${new mongoose.Types.ObjectId()}`).expect(404);
  });

  test.each([
    ['level=ERROR', 1],
    ['search=connection', 1],
    ['search=%5Btimeout%5D.%2A', 1],
    ['search=%5E', 0],
    ['level=INFO&search=restored', 1],
    ['level=DEBUG&search=restored', 0],
  ])('filters %s', async (query, count) => {
    await seed();
    const { body } = await agent.get(`/api/logs?${query}`).expect(200);
    expect(body.pagination.total).toBe(count);
  });

  test('filters by app and date, paginates and sorts stably', async () => {
    await seed();
    const filtered = await agent
      .get('/api/logs')
      .query({
        applicationId: first,
        startDate: daysAgo(0.15).toISOString(),
        endDate: new Date(now).toISOString(),
      })
      .expect(200);
    expect(filtered.body.data.map((log: { id: string }) => log.id)).toEqual([
      recent,
    ]);
    const second = await agent
      .get('/api/logs?sort=asc&page=2&limit=1')
      .expect(200);
    expect(second.body.data[0].level).toBe('WARN');
    expect(second.body.pagination.totalPages).toBe(4);
    const sameTime = new Date(now);
    const tied = await LogModel.create([
      {
        ...sample,
        applicationId: first,
        applicationName: 'auth-service',
        timestamp: sameTime,
      },
      {
        ...sample,
        applicationId: first,
        applicationName: 'auth-service',
        timestamp: sameTime,
      },
    ]);
    const tiedResults = await agent.get('/api/logs?limit=2').expect(200);
    expect(tiedResults.body.data.map((log: { id: string }) => log.id)).toEqual([
      tied[1].id,
      tied[0].id,
    ]);
  });

  test.each([
    'limit=101',
    'page=0',
    'page=1.5',
    'sort=latest',
    'level=FATAL',
    'applicationId=bad',
    'startDate=yesterday',
    'level=INFO&level=ERROR',
    'unexpected=true',
    'search%5B%24regex%5D=.',
    'startDate=2026-12-22T00:00:00Z&endDate=2026-12-21T00:00:00Z',
  ])('rejects invalid query %s', async (query) => {
    await agent.get(`/api/logs?${query}`).expect(400);
  });

  test('reports totals, severity, error rate, recent errors and time windows', async () => {
    await seed();
    const overview = await agent
      .get('/api/stats/overview?range=24h')
      .expect(200);
    expect(overview.body.data).toMatchObject({
      totalLogs: 2,
      totalApplications: 2,
      activeApplications: 2,
      errorRate: 50,
      severity: { DEBUG: 0, INFO: 1, WARN: 0, ERROR: 1 },
      recentErrors: [{ id: recent }],
    });
    const weekly = await agent.get('/api/stats/overview?range=7d').expect(200);
    expect(weekly.body.data.totalLogs).toBe(3);
    expect(weekly.body.data.errorRate).toBe(33.33);
    const monthly = await agent
      .get('/api/stats/overview?range=30d')
      .expect(200);
    expect(monthly.body.data.totalLogs).toBe(4);
    await agent.get('/api/stats/overview?range=90d').expect(400);
    const top = await agent.get('/api/stats/applications?range=7d').expect(200);
    expect(top.body.data).toMatchObject([
      { applicationId: first, name: 'auth-service', count: 2 },
      { name: 'payments', count: 1 },
    ]);
  });

  test('groups UTC buckets in order and fills gaps', async () => {
    await seed();
    const { body } = await agent
      .get('/api/stats/timeline?range=24h')
      .expect(200);
    const points: { timestamp: string; count: number }[] = body.data;
    expect(points.length).toBeGreaterThanOrEqual(24);
    expect(points.reduce((total, point) => total + point.count, 0)).toBe(2);
    expect(points.map((point) => point.timestamp)).toEqual(
      points.map((point) => point.timestamp).sort(),
    );
    expect(
      points.every((point) => point.timestamp.endsWith(':00:00.000Z')),
    ).toBe(true);
    const populated = points.find((point) => point.count > 0);
    expect(populated?.timestamp).toBe(
      new Date(
        Math.floor(daysAgo(0.2).getTime() / 3_600_000) * 3_600_000,
      ).toISOString(),
    );
    expect(points.some((point) => point.count === 0)).toBe(true);
  });

  test('handles empty collections', async () => {
    const overview = await agent.get('/api/stats/overview').expect(200);
    expect(overview.body.data).toEqual({
      totalLogs: 0,
      totalApplications: 0,
      activeApplications: 0,
      errorRate: 0,
      severity: { DEBUG: 0, INFO: 0, WARN: 0, ERROR: 0 },
      recentErrors: [],
    });
    const top = await agent.get('/api/stats/applications').expect(200);
    expect(top.body.data).toEqual([]);
    const list = await agent.get('/api/logs').expect(200);
    expect(list.body.data).toEqual([]);
  });
});

test('creates the unique, compound, and actual TTL indexes', async () => {
  const apps = await ApplicationModel.collection.indexes();
  expect(apps).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ key: { name: 1 }, unique: true }),
      expect.objectContaining({ key: { apiKeyHash: 1 }, unique: true }),
    ]),
  );
  const logs = await LogModel.collection.indexes();
  expect(logs).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        key: { applicationId: 1, timestamp: -1, _id: -1 },
      }),
      expect.objectContaining({ key: { level: 1, timestamp: -1, _id: -1 } }),
      expect.objectContaining({ key: { timestamp: -1, _id: -1 } }),
      expect.objectContaining({
        key: { timestamp: 1 },
        expireAfterSeconds: 2592000,
      }),
    ]),
  );
  const apiKeyHash = hashApiKey(newApiKey());
  await ApplicationModel.create({ name: 'alpha', apiKeyHash });
  await expect(
    ApplicationModel.create({
      name: 'alpha',
      apiKeyHash: hashApiKey(newApiKey()),
    }),
  ).rejects.toMatchObject({ code: 11000 });
  await expect(
    ApplicationModel.create({ name: 'beta', apiKeyHash }),
  ).rejects.toMatchObject({ code: 11000 });
});
