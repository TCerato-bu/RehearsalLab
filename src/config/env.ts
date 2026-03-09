function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

function optional(name: string, fallback: string): string {
  return process.env[name] || fallback;
}

export const env = {
  NODE_ENV: optional('NODE_ENV', 'development'),
  DATABASE_URL: required('DATABASE_URL'),
  REDIS_URL: process.env.REDIS_URL || process.env.REDISCLOUD_URL || (() => { throw new Error('Missing required environment variable: REDIS_URL or REDISCLOUD_URL'); })(),
  SESSION_SECRET: required('SESSION_SECRET'),

  BUCKETEER_AWS_ACCESS_KEY_ID: optional('BUCKETEER_AWS_ACCESS_KEY_ID', ''),
  BUCKETEER_AWS_SECRET_ACCESS_KEY: optional('BUCKETEER_AWS_SECRET_ACCESS_KEY', ''),
  BUCKETEER_AWS_REGION: optional('BUCKETEER_AWS_REGION', 'us-east-1'),
  BUCKETEER_BUCKET_NAME: optional('BUCKETEER_BUCKET_NAME', ''),

  SMTP_HOST: optional('SMTP_HOST', ''),
  SMTP_PORT: parseInt(optional('SMTP_PORT', '587'), 10),
  SMTP_USER: optional('SMTP_USER', ''),
  SMTP_PASS: optional('SMTP_PASS', ''),
  EMAIL_FROM: optional('EMAIL_FROM', 'noreply@rehearsal-lab.app'),

  ANTHROPIC_API_KEY: optional('ANTHROPIC_API_KEY', ''),

  APP_URL: optional('APP_URL', 'http://localhost:3000'),
  PORT: parseInt(optional('PORT', '3000'), 10),

  PLAYWRIGHT_TIMEOUT_MS: parseInt(optional('PLAYWRIGHT_TIMEOUT_MS', '1800000'), 10),
};
