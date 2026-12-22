'use strict';

const { z } = require('zod');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DEMO_SUPER_USER_MODE: z.enum(['true', 'false']).default('false'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DB_HOST: z.string().min(1).default('localhost'),
  DB_PORT: z.coerce.number().int().min(1).max(65535).default(3306),
  DB_NAME: z.literal('blood_bank').default('blood_bank'),
  DB_USER: z.string().min(1),
  DB_PASSWORD: z.string(),
  DB_CONNECTION_LIMIT: z.coerce.number().int().min(1).max(100).default(10),
  DB_CONNECT_TIMEOUT: z.coerce.number().int().positive().default(10000),
  DB_ALLOW_PUBLIC_KEY_RETRIEVAL: z.enum(['true','false']).default('false'),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_ACCESS_TTL: z.string().default('15m'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30),
  CORS_ORIGINS: z.string().default('http://localhost:3000'),
  TRUST_PROXY: z.enum(['true', 'false']).default('false')
});

function loadEnv(source = process.env) {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => issue.path.join('.') + ': ' + issue.message).join('; ');
    throw new Error('Invalid environment configuration: ' + details);
  }
  const allowPublicKeyRetrieval = parsed.data.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === 'true';
  const demoSuperUserMode = parsed.data.DEMO_SUPER_USER_MODE === 'true';
  if (demoSuperUserMode && parsed.data.NODE_ENV === 'production') {
    throw new Error('DEMO_SUPER_USER_MODE=true is forbidden when NODE_ENV=production.');
  }
  if (allowPublicKeyRetrieval && !['localhost','127.0.0.1','::1'].includes(parsed.data.DB_HOST.toLowerCase())) {
    throw new Error('DB_ALLOW_PUBLIC_KEY_RETRIEVAL=true is permitted only for a loopback MySQL host.');
  }
  return Object.freeze({
    ...parsed.data,
    allowPublicKeyRetrieval,
    demoSuperUserMode,
    corsOrigins: parsed.data.CORS_ORIGINS.split(',').map((value) => value.trim()).filter(Boolean),
    trustProxy: parsed.data.TRUST_PROXY === 'true'
  });
}

const env = loadEnv();

module.exports = { env, loadEnv };
