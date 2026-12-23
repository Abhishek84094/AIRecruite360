import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const serverRoot = path.resolve(__dirname, '../..');

dotenv.config({ path: path.join(serverRoot, '.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  CLIENT_URL: z.string().url().default('http://localhost:5173'),
  MONGODB_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/airecruit360'),
  JWT_SECRET: z.string().optional(),
  JWT_EXPIRES_IN: z.string().min(1).default('1d'),
  GROQ_API_KEY: z.string().optional().default(''),
  GROQ_MODEL: z.string().optional().default('qwen/qwen3.8-27b'),
  UPLOAD_DIR: z.string().min(1).default('./uploads'),
  MAX_RESUME_SIZE_MB: z.coerce.number().positive().max(25).default(10),
  MAX_PROJECT_ZIP_SIZE_MB: z.coerce.number().positive().max(50).default(25),
  ALLOW_PUBLIC_REGISTRATION: z
    .string()
    .optional()
    .transform((v) => v !== 'false')
    .default('true'),
  COOKIE_SAME_SITE: z.enum(['auto', 'lax', 'none', 'strict']).optional().default('auto'),
  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.preprocess(
    (v) => (v === '' || v === undefined || v === null ? 587 : v),
    z.coerce.number().int().min(1).max(65535).default(587)
  ),
  SMTP_SECURE: z.string().optional().default(''),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASSWORD: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  SMTP_FROM: z.string().optional().default(''),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const data = parsed.data;

let jwtSecret = data.JWT_SECRET?.trim() || '';
if (!jwtSecret) {
  if (data.NODE_ENV === 'production') {
    console.error('JWT_SECRET must be set in production.');
    process.exit(1);
  }
  // Ephemeral fallback strictly for local dev / automated tests when .env is absent
  jwtSecret = crypto.randomBytes(48).toString('hex');
  if (data.NODE_ENV === 'development') {
    console.warn(
      '[env] JWT_SECRET is not set. Using an ephemeral secret for this session (sessions reset on restart). Set JWT_SECRET in server/.env.'
    );
  }
}

export const env = {
  nodeEnv: data.NODE_ENV,
  isProd: data.NODE_ENV === 'production',
  isTest: data.NODE_ENV === 'test',
  port: data.PORT,
  clientUrl: data.CLIENT_URL.replace(/\/$/, ''),
  mongodbUri: data.MONGODB_URI,
  jwtSecret,
  jwtExpiresIn: data.JWT_EXPIRES_IN,
  groqApiKey: data.GROQ_API_KEY.trim(),
  groqModel: data.GROQ_MODEL.trim() || 'qwen/qwen3.8-27b',
  uploadDir: path.isAbsolute(data.UPLOAD_DIR)
    ? data.UPLOAD_DIR
    : path.resolve(serverRoot, data.UPLOAD_DIR),
  maxResumeSizeBytes: Math.round(data.MAX_RESUME_SIZE_MB * 1024 * 1024),
  maxProjectZipSizeBytes: Math.round(data.MAX_PROJECT_ZIP_SIZE_MB * 1024 * 1024),
  maxResumeSizeMb: data.MAX_RESUME_SIZE_MB,
  maxProjectZipSizeMb: data.MAX_PROJECT_ZIP_SIZE_MB,
  allowPublicRegistration: data.ALLOW_PUBLIC_REGISTRATION,
  cookieSameSite: data.COOKIE_SAME_SITE,
  smtpHost: data.SMTP_HOST.trim(),
  smtpPort: data.SMTP_PORT,
  smtpSecure:
    data.SMTP_SECURE.trim() === 'true' ||
    (data.SMTP_SECURE.trim() === '' && data.SMTP_PORT === 465),
  smtpUser: data.SMTP_USER.trim(),
  smtpPassword: (data.SMTP_PASSWORD || data.SMTP_PASS || '').trim(),
  smtpFrom: data.SMTP_FROM.trim(),
  serverRoot,
};

export const AUTH_COOKIE_NAME = 'ar360_token';
