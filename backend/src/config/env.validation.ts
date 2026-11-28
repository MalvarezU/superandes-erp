import { z } from 'zod';

export const envValidationSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  DATABASE_URL: z.url().refine((value) => {
    const protocol = new URL(value).protocol;
    return protocol === 'mysql:' || protocol === 'mariadb:';
  }, 'DATABASE_URL must use mysql:// or mariadb://'),
  JWT_SECRET: z
    .string()
    .min(32, 'JWT_SECRET must contain at least 32 characters'),
  JWT_EXPIRE_MINUTES: z.coerce.number().int().min(1).max(1440).default(60),
  BACKEND_PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  CORS_ORIGINS: z.string().min(1).default('http://localhost:3000'),
  SEED_RANDOM: z.coerce.number().int().nonnegative().default(42),
  ALLOW_PRODUCTION_SEED: z.enum(['true', 'false']).optional(),
});

export type ValidatedEnv = z.infer<typeof envValidationSchema>;
