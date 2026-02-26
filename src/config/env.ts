import 'dotenv/config';

interface Env {
  PORT: number;
  NODE_ENV: string;
  DB_HOST: string;
  DB_PORT: number;
  DB_NAME: string;
  DB_USER: string;
  DB_PASSWORD: string;
  DB_SSL: boolean;
  GEMINI_API_KEY: string;
  AWS_REGION: string;
  AWS_ACCESS_KEY_ID: string;
  AWS_SECRET_ACCESS_KEY: string;
  S3_BUCKET: string;
  SQS_QUEUE_URL: string;
  EC2_PUBLIC_IP?: string;
}

function requireEnv(key: string): string {
  const value = process.env[key];
  if (!value) {
    throw new Error(`Missing env var: ${key}`);
  }
  return value;
}

function requireEnvAsNumber(key: string): number {
  const value = requireEnv(key);
  const parsed = Number(value);
  if (isNaN(parsed)) {
    throw new Error(`Env var ${key} must be a number, got: "${value}"`);
  }
  return parsed;
}

function requireEnvAsBoolean(key: string): boolean {
  const value = requireEnv(key).toLowerCase();
  if (value === 'true') return true;
  if (value === 'false') return false;
  throw new Error(`Env var ${key} must be "true" or "false", got: "${value}"`);
}

export const env: Env = {
  PORT: Number(process.env.PORT) || 3000,
  NODE_ENV: process.env.NODE_ENV || 'development',
  DB_HOST: requireEnv('DB_HOST'),
  DB_PORT: requireEnvAsNumber('DB_PORT'),
  DB_NAME: requireEnv('DB_NAME'),
  DB_USER: requireEnv('DB_USER'),
  DB_PASSWORD: requireEnv('DB_PASSWORD'),
  DB_SSL: requireEnvAsBoolean('DB_SSL'),
  GEMINI_API_KEY: requireEnv('GEMINI_API_KEY'),
  AWS_REGION: requireEnv('AWS_REGION'),
  AWS_ACCESS_KEY_ID: requireEnv('AWS_ACCESS_KEY_ID'),
  AWS_SECRET_ACCESS_KEY: requireEnv('AWS_SECRET_ACCESS_KEY'),
  S3_BUCKET: requireEnv('S3_BUCKET'),
  SQS_QUEUE_URL: requireEnv('SQS_QUEUE_URL'),
  EC2_PUBLIC_IP: process.env.EC2_PUBLIC_IP ?? '', 
};
