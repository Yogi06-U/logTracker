import { z } from 'zod';

function isHttpLoopback(origin: string) {
  const { protocol, hostname } = new URL(origin);
  return (
    protocol === 'http:' &&
    ['localhost', '127.0.0.1', '[::1]'].includes(hostname)
  );
}

const schema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'test', 'production'])
      .default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(5000),
    MONGODB_URI: z.string().regex(/^mongodb(?:\+srv)?:\/\//),
    CLIENT_ORIGIN: z.url().refine((value) => {
      const url = new URL(value);
      return ['https:', 'http:'].includes(url.protocol) && url.origin === value;
    }),
    ALLOW_HTTP_LOOPBACK: z.stringbool().optional(),
    ADMIN_PASSWORD: z.string().min(12).max(256),
    SESSION_SECRET: z.string().min(32),
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV !== 'production') return;
    if (
      !env.CLIENT_ORIGIN.startsWith('https://') &&
      !(
        env.ALLOW_HTTP_LOOPBACK &&
        z.url().safeParse(env.CLIENT_ORIGIN).success &&
        isHttpLoopback(env.CLIENT_ORIGIN)
      )
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['CLIENT_ORIGIN'],
        message:
          'Production requires HTTPS unless HTTP loopback access is enabled',
      });
    }
    for (const field of ['ADMIN_PASSWORD', 'SESSION_SECRET'] as const) {
      if (env[field].startsWith('replace-with-')) {
        ctx.addIssue({
          code: 'custom',
          path: [field],
          message: 'Replace the example credential',
        });
      }
    }
  });

export type Env = z.infer<typeof schema>;

export function loadEnv(): Env {
  const result = schema.safeParse(process.env);
  if (!result.success) {
    const fields = result.error.issues.map((issue) => issue.path.join('.'));
    throw new Error(
      `Invalid environment configuration for ${fields.join(', ')}`,
    );
  }
  return result.data;
}
