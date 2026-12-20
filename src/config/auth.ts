import { betterAuth } from 'better-auth';
import { mongodbAdapter } from 'better-auth/adapters/mongodb';
import { bearer } from 'better-auth/plugins';
import { getDB, getMongoClient } from './db.js';
import { env } from './env.js';

let authInstance: ReturnType<typeof createBetterAuth> | null = null;

function createBetterAuth() {
  const db = getDB();
  const client = getMongoClient();

  return betterAuth({
    database: mongodbAdapter(db, { client, usePlural: true }),
    secret: env.betterAuthSecret,
    baseURL: env.betterAuthUrl,
    trustedOrigins: env.clientUrls,
    emailAndPassword: {
      enabled: true,
      autoSignIn: true,
    },
    user: {
      additionalFields: {
        role: {
          type: 'string',
          defaultValue: 'donor',
          input: false,
        },
        status: {
          type: 'string',
          defaultValue: 'active',
          input: false,
        },
        bloodGroup: {
          type: 'string',
          required: false,
          input: true,
        },
        district: {
          type: 'string',
          required: false,
          input: true,
        },
        upazila: {
          type: 'string',
          required: false,
          input: true,
        },
      },
    },
    plugins: [bearer()],
  });
}

export function getAuth() {
  if (!authInstance) {
    authInstance = createBetterAuth();
  }
  return authInstance;
}
