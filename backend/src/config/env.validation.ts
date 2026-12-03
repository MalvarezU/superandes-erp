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
  LLM_PROVIDER: z.string().min(1).default('deepseek'),
  LLM_BASE_URL: z.string().url().default('https://api.deepseek.com'),
  LLM_API_KEY: z.string().optional(),
  LLM_MODEL: z.string().min(1).default('deepseek-chat'),
  AI_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((value) => value === 'true'),
  AI_DAILY_BUDGET_USD: z.coerce.number().nonnegative().default(5),
  PAYPAL_CLIENT_ID: z.string().optional(),
  PAYPAL_CLIENT_SECRET: z.string().optional(),
  PAYPAL_API_BASE: z
    .string()
    .url()
    .default('https://api-m.sandbox.paypal.com'),
  PAYPAL_RETURN_URL: z.string().url().optional(),
  PAYPAL_CANCEL_URL: z.string().url().optional(),
  FRONTEND_URL: z.string().url().default('http://localhost:3000'),
});


export type ValidatedEnv = z.infer<typeof envValidationSchema>;
