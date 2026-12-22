import { Collection, CreateIndexesOptions, Db, Document, IndexSpecification, MongoClient } from 'mongodb';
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

function sameIndexKeys(a: Document, b: IndexSpecification): boolean {
  const entriesA = Object.entries(a);
  const entriesB = Object.entries(b as Document);
  return (
    entriesA.length === entriesB.length &&
    entriesA.every(
      ([key, direction], index) =>
        entriesB[index][0] === key && String(entriesB[index][1]) === String(direction)
    )
  );
}

async function ensureIndex(
  collection: Collection<Document>,
  keys: IndexSpecification,
  options: CreateIndexesOptions
): Promise<void> {
  const desiredName = options.name;
  let existing: Document[] = [];
  try {
    existing = await collection.indexes();
  } catch (error) {
    if ((error as { code?: number }).code !== 26) throw error;
  }

  const conflicting = existing.find(
    (index) => sameIndexKeys(index.key, keys) && index.name !== desiredName
  );
  if (conflicting && typeof conflicting.name === 'string') {
    await collection.dropIndex(conflicting.name);
  }

  if (conflicting || !existing.some((index) => index.name === desiredName)) {
    try {
      await collection.createIndex(keys, options);
    } catch (error) {
      if ((error as { code?: number }).code !== 85) throw error;
      const current = await collection.indexes();
      const legacy = current.find(
        (index) => sameIndexKeys(index.key, keys) && index.name !== desiredName
      );
      if (!legacy || typeof legacy.name !== 'string') throw error;
      await collection.dropIndex(legacy.name);
      await collection.createIndex(keys, options);
    }
  }
}

export async function ensureIndexes(): Promise<void> {
  const database = getDB();
  const definitions: Array<{
    collection: Collection<Document>;
    keys: IndexSpecification;
    options: CreateIndexesOptions;
  }> = [
    {
      collection: database.collection('users'),
      keys: { email: 1 },
      options: { unique: true, name: 'uniq_users_email' },
    },
    {
      collection: database.collection('users'),
      keys: { role: 1, status: 1 },
      options: { name: 'idx_users_role_status' },
    },
    {
      collection: database.collection('refreshTokens'),
      keys: { tokenHash: 1 },
      options: { unique: true, name: 'uniq_refresh_token_hash' },
    },
    {
      collection: database.collection('refreshTokens'),
      keys: { userId: 1 },
      options: { name: 'idx_refresh_tokens_user' },
    },
    {
      collection: database.collection('refreshTokens'),
      keys: { expiresAt: 1 },
      options: { expireAfterSeconds: 0, name: 'ttl_refresh_tokens' },
    },
    {
      collection: database.collection('donationRequests'),
      keys: { status: 1, createdAt: -1 },
      options: { name: 'idx_donation_status_created' },
    },
    {
      collection: database.collection('donationRequests'),
      keys: { requesterId: 1, createdAt: -1 },
      options: { name: 'idx_donation_requester_id' },
    },
    {
      collection: database.collection('donationRequests'),
      keys: { requesterEmail: 1, createdAt: -1 },
      options: { name: 'idx_donation_requester_email' },
    },
    {
      collection: database.collection('donationRequests'),
      keys: { status: 1, bloodGroup: 1, recipientDistrict: 1 },
      options: { name: 'idx_donation_public_filters' },
    },
    {
      collection: database.collection('fundings'),
      keys: { stripeSessionId: 1 },
      options: { sparse: true, name: 'idx_fundings_session' },
    },
    {
      collection: database.collection('fundings'),
      keys: { paymentIntentId: 1 },
      options: { sparse: true, name: 'idx_fundings_pi' },
    },
    {
      collection: database.collection('fundings'),
      keys: { status: 1, createdAt: -1 },
      options: { name: 'idx_fundings_status_created' },
    },
  ];

  for (const { collection, keys, options } of definitions) {
    await ensureIndex(collection, keys, options);
  }
}

async function migrateLegacyUserCollection(): Promise<void> {
  const database = getDB();
  const legacy = database.collection('user');
  const users = database.collection('users');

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
