import { Buffer } from 'node:buffer';
import { z } from 'zod';
import { logLevels, type Json } from '../../../shared/contracts';
import { objectId } from './applications';

const json: z.ZodType<Json> = z.lazy(() =>
  z.union([
    z.null(),
    z.boolean(),
    z.number(),
    z.string(),
    z.array(json),
    z.record(z.string(), json),
  ]),
);

function boundedMetadata(input: unknown) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return false;
  const pending: { value: unknown; depth: number }[] = [
    { value: input, depth: 0 },
  ];
  let nodes = 0;
  while (pending.length) {
    const item = pending.pop();
    if (!item || ++nodes > 250 || item.depth > 5) return false;
    if (item.value && typeof item.value === 'object') {
      for (const [key, value] of Object.entries(item.value)) {
        if (
          key.length > 100 ||
          key.includes('.') ||
          key.startsWith('$') ||
          ['__proto__', 'prototype', 'constructor'].includes(key)
        )
          return false;
        pending.push({ value, depth: item.depth + 1 });
      }
    }
  }
  return Buffer.byteLength(JSON.stringify(input), 'utf8') <= 8192;
}

export const ingestInput = z.strictObject({
  level: z.enum(logLevels),
  message: z.string().trim().min(1, 'Message is required').max(2000),
  metadata: z
    .unknown()
    .refine(boundedMetadata, 'Metadata must be a bounded JSON object')
    .pipe(z.record(z.string(), json))
    .optional(),
});

const numericQuery = (max: number, fallback: number) =>
  z
    .string()
    .regex(/^[1-9]\d*$/)
    .transform(Number)
    .pipe(z.number().int().max(max))
    .optional()
    .transform((value) => value ?? fallback);
const isoDate = z.iso
  .datetime({ offset: true })
  .transform((value) => new Date(value));

export const logQuery = z
  .strictObject({
    applicationId: objectId.optional(),
    level: z.enum(logLevels).optional(),
    search: z.string().trim().min(1).max(200).optional(),
    startDate: isoDate.optional(),
    endDate: isoDate.optional(),
    sort: z.enum(['asc', 'desc']).default('desc'),
    page: numericQuery(1_000_000, 1),
    limit: numericQuery(100, 20),
  })
  .refine(
    ({ startDate, endDate }) => !startDate || !endDate || startDate <= endDate,
    {
      path: ['endDate'],
      message: 'End date must be at or after the start date',
    },
  );
