import 'dotenv/config';
import { parseArgs } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import { z } from 'zod';
import type { Json, LogLevel } from '../../shared/contracts';

interface Sample {
  level: LogLevel;
  message: string;
  metadata: Record<string, Json>;
}

const services: { variable: string; samples: Sample[] }[] = [
  {
    variable: 'AUTH_SERVICE_API_KEY',
    samples: [
      {
        level: 'INFO',
        message: 'User authentication successful',
        metadata: { endpoint: '/api/auth/login', statusCode: 200 },
      },
      {
        level: 'WARN',
        message: 'Invalid authentication token',
        metadata: { statusCode: 401, reason: 'expired' },
      },
      {
        level: 'INFO',
        message: 'Server started successfully',
        metadata: { port: 8081 },
      },
      {
        level: 'DEBUG',
        message: 'Session cache lookup completed',
        metadata: { responseTimeMs: 12 },
      },
    ],
  },
  {
    variable: 'USER_SERVICE_API_KEY',
    samples: [
      {
        level: 'INFO',
        message: 'User profile updated',
        metadata: { endpoint: '/api/profile', statusCode: 200 },
      },
      {
        level: 'DEBUG',
        message: 'Database query completed',
        metadata: { durationMs: 32 },
      },
      {
        level: 'WARN',
        message: 'API response time exceeded threshold',
        metadata: { responseTimeMs: 1100, thresholdMs: 800 },
      },
      {
        level: 'ERROR',
        message: 'Database connection failed',
        metadata: { operation: 'profile lookup', retryable: true },
      },
    ],
  },
  {
    variable: 'PAYMENT_SERVICE_API_KEY',
    samples: [
      {
        level: 'ERROR',
        message: 'Payment request timed out',
        metadata: { endpoint: '/api/payments', statusCode: 504 },
      },
      {
        level: 'INFO',
        message: 'Payment request completed',
        metadata: { statusCode: 202 },
      },
      {
        level: 'DEBUG',
        message: 'Payment status lookup completed',
        metadata: { durationMs: 48 },
      },
      {
        level: 'INFO',
        message: 'Server started successfully',
        metadata: { port: 8083 },
      },
    ],
  },
];

async function main() {
  const { values } = parseArgs({
    options: {
      count: { type: 'string' },
      interval: { type: 'string' },
      continuous: { type: 'boolean' },
      help: { type: 'boolean' },
    },
  });
  if (values.help) {
    console.log(
      'npm run generate:logs -- [--count 24] [--interval 300] [--continuous]',
    );
    return;
  }
  const config = z
    .object({
      count: z.coerce.number().int().min(1).max(100_000),
      interval: z.coerce.number().int().min(250).max(3_600_000),
      endpoint: z
        .url()
        .refine((value) =>
          ['http:', 'https:'].includes(new URL(value).protocol),
        ),
    })
    .safeParse({
      count: values.count ?? 24,
      interval: values.interval ?? 300,
      endpoint:
        process.env.LOGTRACK_API_URL ?? 'http://localhost:5000/api/logs',
    });
  if (!config.success)
    throw new Error(
      'Set a valid count, interval (250–3600000 ms), and HTTP(S) ingestion URL.',
    );
  const samples = services.flatMap(({ variable, samples }) => {
    const key = process.env[variable]?.trim();
    return key ? samples.map((sample) => ({ key, sample, variable })) : [];
  });
  if (!samples.length)
    throw new Error(
      'Set at least one sample service API key in the environment.',
    );

  const { count, interval, endpoint } = config.data;
  const stop = new AbortController();
  process.once('SIGINT', () => stop.abort());
  process.once('SIGTERM', () => stop.abort());
  let successful = 0;
  let failed = 0;
  for (
    let index = 0;
    !stop.signal.aborted && (values.continuous || index < count);
    index++
  ) {
    const { key, sample, variable } = samples[index % samples.length];
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': key },
        body: JSON.stringify(sample),
        redirect: 'error',
        signal: AbortSignal.any([stop.signal, AbortSignal.timeout(10_000)]),
      });
      await response.body?.cancel();
      if (response.status === 201) successful++;
      else {
        failed++;
        console.error(
          `${variable}: submission returned HTTP ${response.status}`,
        );
      }
    } catch {
      if (stop.signal.aborted) break;
      failed++;
      console.error(`${variable}: could not reach the ingestion endpoint`);
    }
    if (values.continuous || index + 1 < count) {
      try {
        await delay(interval, undefined, { signal: stop.signal });
      } catch (error) {
        if (!stop.signal.aborted) throw error;
      }
    }
  }
  console.log(
    `Log generation complete. Successful: ${successful}. Failed: ${failed}.`,
  );
  if (failed) process.exitCode = 1;
}

void main().catch(() => {
  console.error(
    'Check the generator options, ingestion URL and sample service key configuration. Use --help for options.',
  );
  process.exitCode = 1;
});
