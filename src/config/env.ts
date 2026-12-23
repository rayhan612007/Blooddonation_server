import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  MONGODB_DB_NAME: z.string().min(1).default('bd_blood_donation'),
  BETTER_AUTH_URL: z.string().url(),
  CLIENT_URLS: z.string().min(1, 'CLIENT_URLS is required'),
  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().min(1).default('gemini-3.5-flash-lite'),
  SEED_ADMIN_EMAIL: z.string().email().optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
    .join('\n');
  throw new Error(`Invalid server environment configuration:\n${details}`);
}

const clientUrls = parsed.data.CLIENT_URLS.split(',')
  .map((url) => url.trim().replace(/\/+$/, ''))
  .filter(Boolean);

if (clientUrls.length === 0) {
  throw new Error('Invalid server environment configuration: CLIENT_URLS must include at least one URL');
}

for (const url of clientUrls) {
  new URL(url);
}

export const env = {
  ...parsed.data,
  clientUrls,
  clientOrigins: clientUrls.map((url) => new URL(url).origin),
  port: parsed.data.PORT,
  nodeEnv: parsed.data.NODE_ENV,
  clientUrl: clientUrls[0],
  mongodbUri: parsed.data.MONGODB_URI,
  mongodbDbName: parsed.data.MONGODB_DB_NAME,
  betterAuthUrl: parsed.data.BETTER_AUTH_URL.replace(/\/+$/, ''),
  stripeSecretKey: parsed.data.STRIPE_SECRET_KEY,
  stripeWebhookSecret: parsed.data.STRIPE_WEBHOOK_SECRET,
  geminiApiKey: parsed.data.GEMINI_API_KEY,
  geminiModel: parsed.data.GEMINI_MODEL,
} as const;
