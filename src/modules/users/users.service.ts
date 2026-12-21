import { ObjectId } from 'mongodb';
import { getDB } from '../../config/db.js';
import {
  AuthUser,
  UserRole,
  UserStatus,
  findUserByIdOrEmail,
  normalizeUserDoc,
} from '../../middlewares/auth.middleware.js';

function buildUserIdFilter(id: string): Record<string, unknown> {
  if (ObjectId.isValid(id)) {
    return { $or: [{ id }, { _id: new ObjectId(id) }] };
  }
  return { id };
}

export async function getUserProfile(userId: string, email: string): Promise<AuthUser | null> {
  const doc = await findUserByIdOrEmail(userId, email);
  return doc ? normalizeUserDoc(doc as Record<string, unknown>) : null;
}

export async function updateOwnProfile(
  userId: string,
  email: string,
  updates: {
    name?: string;
    image?: string;
    bloodGroup?: string;
    district?: string;
    upazila?: string;
  }
): Promise<AuthUser | null> {
  const db = getDB();
  const usersCollection = db.collection('users');

  const safeFields: Record<string, unknown> = { updatedAt: new Date() };
  if (updates.name !== undefined) safeFields.name = updates.name.trim();
  if (updates.image !== undefined) safeFields.image = updates.image.trim();
  if (updates.bloodGroup !== undefined) safeFields.bloodGroup = updates.bloodGroup;
  if (updates.district !== undefined) safeFields.district = updates.district;
  if (updates.upazila !== undefined) safeFields.upazila = updates.upazila;

  const filter = ObjectId.isValid(userId)
    ? { $or: [{ id: userId }, { _id: new ObjectId(userId) }, { email }] }
    : { $or: [{ id: userId }, { email }] };

  await usersCollection.updateOne(filter, { $set: safeFields });
  await db.collection('user').updateOne(filter, { $set: safeFields });
  return getUserProfile(userId, email);
}

export async function searchDonors(filters: {
  bloodGroup?: string;
  district?: string;
  upazila?: string;
}) {
  const db = getDB();
  const usersCollection = db.collection('users');

  const query: Record<string, unknown> = {
    status: { $ne: 'blocked' },
  };

  if (filters.bloodGroup) query.bloodGroup = filters.bloodGroup;
  if (filters.district) query.district = filters.district;
  if (filters.upazila) query.upazila = filters.upazila;

  const docs = await usersCollection
    .find(query)
    .sort({ createdAt: -1 })
    .toArray();
  const legacyDocs = await db.collection('user').find(query).sort({ createdAt: -1 }).toArray();

  const byId = new Map<string, Record<string, unknown>>();
  for (const doc of [...docs, ...legacyDocs]) {
    const normalized = normalizeUserDoc(doc as Record<string, unknown>);
    byId.set(normalized.id, doc as Record<string, unknown>);
  }

  return [...byId.values()].map((doc) => normalizeUserDoc(doc));
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function getAllUsersPaginated(params: {
  status?: string;
  role?: string;
  search?: string;
  page: number;
  limit: number;
}) {
  const db = getDB();
  const usersCollection = db.collection('users');

  const conditions: Record<string, unknown>[] = [];
  if (params.status === 'active') {
    conditions.push({ $or: [{ status: 'active' }, { status: { $exists: false } }] });
  } else if (params.status === 'blocked') {
    conditions.push({ status: 'blocked' });
  }

  if (params.role && ['donor', 'volunteer', 'admin'].includes(params.role)) {
    if (params.role === 'donor') {
      conditions.push({ $or: [{ role: 'donor' }, { role: { $exists: false } }] });
    } else {
      conditions.push({ role: params.role });
    }
  }

  if (params.search && params.search.trim()) {
    const regex = new RegExp(escapeRegex(params.search.trim()), 'i');
    conditions.push({ $or: [{ name: regex }, { email: regex }] });
  }

  const query =
    conditions.length === 0
      ? {}
      : conditions.length === 1
        ? conditions[0]
        : { $and: conditions };

  const skip = (params.page - 1) * params.limit;
  const [docs, total] = await Promise.all([
    usersCollection
      .find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(params.limit)
      .toArray(),
    usersCollection.countDocuments(query),
  ]);

  return {
    users: docs.map((doc) => normalizeUserDoc(doc as Record<string, unknown>)),
    total,
    page: params.page,
    limit: params.limit,
    totalPages: Math.max(1, Math.ceil(total / params.limit)),
  };
}

export async function updateUserStatusById(targetId: string, status: UserStatus) {
  const db = getDB();
  const usersCollection = db.collection('users');
  const filter = buildUserIdFilter(targetId);

  const result = await usersCollection.updateOne(filter, {
    $set: { status, updatedAt: new Date() },
  });

  if (result.matchedCount === 0) return null;
  const updated = await usersCollection.findOne(filter);
  return updated ? normalizeUserDoc(updated as Record<string, unknown>) : null;
}

export async function updateUserRoleById(targetId: string, role: UserRole) {
  const db = getDB();
  const usersCollection = db.collection('users');
  const filter = buildUserIdFilter(targetId);

  const result = await usersCollection.updateOne(filter, {
    $set: { role, updatedAt: new Date() },
  });

  if (result.matchedCount === 0) return null;
  const updated = await usersCollection.findOne(filter);
  return updated ? normalizeUserDoc(updated as Record<string, unknown>) : null;
}
