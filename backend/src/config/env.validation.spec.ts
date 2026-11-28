import { envValidationSchema } from './env.validation';

const validEnv = {
  DATABASE_URL: 'mysql://user:password@127.0.0.1:3306/superandes',
  JWT_SECRET: 'x'.repeat(32),
};

describe('envValidationSchema', () => {
  it('coerces numeric settings and applies MVP defaults', () => {
    const result = envValidationSchema.parse({
      ...validEnv,
      BACKEND_PORT: '3001',
      JWT_EXPIRE_MINUTES: '60',
    });

    expect(result.BACKEND_PORT).toBe(3001);
    expect(result.JWT_EXPIRE_MINUTES).toBe(60);
    expect(result.NODE_ENV).toBe('development');
    expect(result.CORS_ORIGINS).toBe('http://localhost:3000');
  });

  it('rejects a JWT secret shorter than 32 characters', () => {
    const result = envValidationSchema.safeParse({
      ...validEnv,
      JWT_SECRET: 'x'.repeat(31),
    });
    expect(result.success).toBe(false);
  });

  it('accepts only MySQL or MariaDB database URLs', () => {
    expect(
      envValidationSchema.safeParse({
        ...validEnv,
        DATABASE_URL: 'postgresql://localhost/db',
      }).success,
    ).toBe(false);
    expect(
      envValidationSchema.safeParse({
        ...validEnv,
        DATABASE_URL: 'mariadb://localhost/db',
      }).success,
    ).toBe(true);
  });

  it('rejects ports outside the valid TCP range', () => {
    expect(
      envValidationSchema.safeParse({ ...validEnv, BACKEND_PORT: '70000' })
        .success,
    ).toBe(false);
  });
});
