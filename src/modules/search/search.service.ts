import { getUsersCollection } from '../../config/db.js';
import { normalizeUserDoc } from '../../middlewares/auth.middleware.js';

export async function searchActiveDonors(params: {
  bloodGroup?: string;
  district?: string;
  upazila?: string;
  page: number;
  limit: number;
}) {
  const usersCollection = getUsersCollection();

  const conditions: Record<string, unknown>[] = [
    { $or: [{ status: 'active' }, { status: { $exists: false } }] },
    { $or: [{ role: { $in: ['donor', 'volunteer', 'admin'] } }, { role: { $exists: false } }] },
  ];

  if (params.bloodGroup) conditions.push({ bloodGroup: params.bloodGroup });
  if (params.district) conditions.push({ district: params.district });
  if (params.upazila) conditions.push({ upazila: params.upazila });

  const query = conditions.length === 1 ? conditions[0] : { $and: conditions };
  const skip = (params.page - 1) * params.limit;

  const [docs, total] = await Promise.all([
    usersCollection
      .find(query, { projection: { passwordHash: 0 } })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(params.limit)
      .toArray(),
    usersCollection.countDocuments(query),
  ]);

  return {
    donors: docs.map((doc) => normalizeUserDoc(doc as Record<string, unknown>)),
    total,
    page: params.page,
    limit: params.limit,
    totalPages: Math.max(1, Math.ceil(total / params.limit)),
  };
}
