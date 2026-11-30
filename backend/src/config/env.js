import dotenv from 'dotenv';

dotenv.config();

const DEFAULT_DEV_SECRET = 'dev-only-picof-commerce-secret-change-in-prod';

if (process.env.NODE_ENV === 'production') {
  for (const key of ['DATABASE_URL', 'JWT_SECRET', 'CORS_ORIGIN']) {
    if (!process.env[key]) {
      throw new Error(`Missing required production environment variable: ${key}`);
    }
  }
  if (
    process.env.JWT_SECRET.length < 32 ||
    process.env.JWT_SECRET.includes('change-this') ||
    process.env.JWT_SECRET === DEFAULT_DEV_SECRET
  ) {
    throw new Error('JWT_SECRET must be a strong random string of at least 32 characters in production');
  }
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 4000),
  tz: process.env.TZ || 'Asia/Dhaka',
  databaseUrl: process.env.DATABASE_URL || '',
  jwtSecret: process.env.JWT_SECRET || DEFAULT_DEV_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
};
