import crypto from 'node:crypto';
import dotenv from 'dotenv';

dotenv.config();

const FORBIDDEN_SECRET_PATTERNS = [
  'change-this',
  'replace-with',
  'dev-only-picof-commerce-secret',
];

export function loadEnv(rawEnv = process.env) {
  const nodeEnv = rawEnv.NODE_ENV || 'development';
  const isTest = nodeEnv === 'test';

  if (!isTest) {
    const requiredKeys = ['DATABASE_URL', 'JWT_SECRET'];
    if (nodeEnv !== 'development') {
      requiredKeys.push('CORS_ORIGIN');
    }

    for (const key of requiredKeys) {
      if (!rawEnv[key] || !String(rawEnv[key]).trim()) {
        throw new Error(`Missing required environment variable (${nodeEnv}): ${key}`);
      }
    }

    const secret = String(rawEnv.JWT_SECRET).trim();
    const secretLower = secret.toLowerCase();
    if (
      secret.length < 32 ||
      FORBIDDEN_SECRET_PATTERNS.some((pattern) => secretLower.includes(pattern))
    ) {
      throw new Error(
        `JWT_SECRET must be a strong random string of at least 32 characters in ${nodeEnv}`
      );
    }
  }

  // Never fall back to a hardcoded static secret; in test mode without JWT_SECRET use an ephemeral random key
  const jwtSecret =
    rawEnv.JWT_SECRET && String(rawEnv.JWT_SECRET).trim()
      ? String(rawEnv.JWT_SECRET).trim()
      : crypto.randomBytes(32).toString('hex');

  return {
    nodeEnv,
    port: Number(rawEnv.PORT || 4000),
    tz: rawEnv.TZ || 'Asia/Dhaka',
    databaseUrl: rawEnv.DATABASE_URL || '',
    jwtSecret,
    jwtExpiresIn: rawEnv.JWT_EXPIRES_IN || '7d',
    corsOrigins: (rawEnv.CORS_ORIGIN || 'http://localhost:5173')
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean),
  };
}

export const env = loadEnv(process.env);
