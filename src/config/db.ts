import { Collection, Db, Document, MongoClient } from 'mongodb';
import { env } from './env.js';

let client: MongoClient | null = null;
let db: Db | null = null;
let connectionPromise: Promise<Db> | null = null;

export function getUsersCollection(): Collection<Document> {
  return getDB().collection('users');
}

export function getRefreshTokensCollection(): Collection<Document> {
  return getDB().collection('refreshTokens');
}

export function getDonationRequestsCollection(): Collection<Document> {
  return getDB().collection('donationRequests');
}

export function getFundingsCollection(): Collection<Document> {
  return getDB().collection('fundings');
}

export async function ensureIndexes(): Promise<void> {
  const database = getDB();

  await Promise.all([
    database
      .collection('users')
      .createIndex({ email: 1 }, { unique: true, name: 'uniq_users_email' }),
    database
      .collection('users')
      .createIndex({ role: 1, status: 1 }, { name: 'idx_users_role_status' }),
    database
      .collection('refreshTokens')
      .createIndex({ tokenHash: 1 }, { unique: true, name: 'uniq_refresh_token_hash' }),
    database
      .collection('refreshTokens')
      .createIndex({ userId: 1 }, { name: 'idx_refresh_tokens_user' }),
    database
      .collection('refreshTokens')
      .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: 'ttl_refresh_tokens' }),
    database
      .collection('donationRequests')
      .createIndex({ status: 1, createdAt: -1 }, { name: 'idx_donation_status_created' }),
    database
      .collection('donationRequests')
      .createIndex({ requesterId: 1, createdAt: -1 }, { name: 'idx_donation_requester_id' }),
    database
      .collection('donationRequests')
      .createIndex({ requesterEmail: 1, createdAt: -1 }, { name: 'idx_donation_requester_email' }),
    database
      .collection('donationRequests')
      .createIndex(
        { status: 1, bloodGroup: 1, recipientDistrict: 1 },
        { name: 'idx_donation_public_filters' }
      ),
    database
      .collection('fundings')
      .createIndex({ stripeSessionId: 1 }, { sparse: true, name: 'idx_fundings_session' }),
    database
      .collection('fundings')
      .createIndex({ paymentIntentId: 1 }, { sparse: true, name: 'idx_fundings_pi' }),
    database
      .collection('fundings')
      .createIndex({ status: 1, createdAt: -1 }, { name: 'idx_fundings_status_created' }),
  ]);
}

async function migrateLegacyUserCollection(): Promise<void> {
  const database = getDB();
  const legacy = database.collection('user');
  const users = database.collection('users');

  if ((await users.countDocuments({}, { limit: 1 })) > 0) return;

  const legacyDocs = await legacy.find({}).toArray();
  if (legacyDocs.length === 0) return;

  await users.bulkWrite(
    legacyDocs.map((doc) => ({
      updateOne: {
        filter: { email: doc.email },
        update: { $setOnInsert: doc },
        upsert: true,
      },
    }))
  );
}

export async function connectDB(): Promise<Db> {
  if (db) return db;
  if (connectionPromise) return connectionPromise;

  connectionPromise = (async () => {
    client = new MongoClient(env.mongodbUri);
    await client.connect();
    db = client.db(env.mongodbDbName);
    await migrateLegacyUserCollection();
    await ensureIndexes();
    return db;
  })();

  try {
    return await connectionPromise;
  } finally {
    connectionPromise = null;
  }
}

export function getDB(): Db {
  if (!db) {
    throw new Error('Database has not been initialized. Call connectDB() first.');
  }
  return db;
}

export function getMongoClient(): MongoClient {
  if (!client) {
    throw new Error('MongoClient has not been initialized. Call connectDB() first.');
  }
  return client;
}

export function isDBConnected(): boolean {
  return Boolean(db && client);
}

export async function closeDB(): Promise<void> {
  if (client) {
    await client.close();
  }
  client = null;
  db = null;
  connectionPromise = null;
}
