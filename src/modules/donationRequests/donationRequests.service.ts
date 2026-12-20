import { ObjectId } from 'mongodb';
import { getDonationRequestsCollection } from '../../config/db.js';
import { AuthUser } from '../../middlewares/auth.middleware.js';

export type DonationStatus = 'pending' | 'inprogress' | 'done' | 'canceled';

export interface DonorInfo {
  name: string;
  email: string;
}

export interface DonationRequestDTO {
  id: string;
  requesterId: string;
  requesterName: string;
  requesterEmail: string;
  recipientName: string;
  recipientDistrict: string;
  recipientUpazila: string;
  hospitalName: string;
  fullAddress: string;
  bloodGroup: string;
  donationDate: string;
  donationTime: string;
  requestMessage: string;
  status: DonationStatus;
  donorInfo: DonorInfo | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface CreateDonationRequestInput {
  recipientName: string;
  recipientDistrict: string;
  recipientUpazila: string;
  hospitalName: string;
  fullAddress: string;
  bloodGroup: string;
  donationDate: string;
  donationTime: string;
  requestMessage: string;
}

const VALID_STATUSES: DonationStatus[] = ['pending', 'inprogress', 'done', 'canceled'];

function resolveStatus(doc: Record<string, unknown>): DonationStatus {
  const candidate = doc.status ?? doc.donationStatus;
  if (typeof candidate === 'string' && VALID_STATUSES.includes(candidate as DonationStatus)) {
    return candidate as DonationStatus;
  }
  return 'pending';
}

function resolveDonorInfo(doc: Record<string, unknown>): DonorInfo | null {
  if (
    doc.donorInfo &&
    typeof doc.donorInfo === 'object' &&
    'name' in doc.donorInfo &&
    'email' in doc.donorInfo
  ) {
    const info = doc.donorInfo as { name?: unknown; email?: unknown };
    const name = typeof info.name === 'string' ? info.name.trim() : '';
    const email = typeof info.email === 'string' ? info.email.trim() : '';
    if (name && email) {
      return { name, email };
    }
  }

  if (typeof doc.donorName === 'string' && typeof doc.donorEmail === 'string') {
    const name = doc.donorName.trim();
    const email = doc.donorEmail.trim();
    if (name && email) {
      return { name, email };
    }
  }

  return null;
}

function formatRequestDoc(doc: Record<string, unknown>): DonationRequestDTO {
  return {
    id: String(doc._id),
    requesterId: String(doc.requesterId ?? ''),
    requesterName: String(doc.requesterName ?? ''),
    requesterEmail: String(doc.requesterEmail ?? ''),
    recipientName: String(doc.recipientName ?? ''),
    recipientDistrict: String(doc.recipientDistrict ?? ''),
    recipientUpazila: String(doc.recipientUpazila ?? ''),
    hospitalName: String(doc.hospitalName ?? ''),
    fullAddress: String(doc.fullAddress ?? ''),
    bloodGroup: String(doc.bloodGroup ?? ''),
    donationDate: String(doc.donationDate ?? ''),
    donationTime: String(doc.donationTime ?? ''),
    requestMessage: String(doc.requestMessage ?? ''),
    status: resolveStatus(doc),
    donorInfo: resolveDonorInfo(doc),
    createdAt: (doc.createdAt as Date | string) ?? new Date(),
    updatedAt: (doc.updatedAt as Date | string) ?? new Date(),
  };
}

function buildStatusFilter(status: DonationStatus): Record<string, unknown> {
  return {
    $or: [
      { status },
      { status: { $exists: false }, donationStatus: status },
    ],
  };
}

export async function createDonationRequest(
  user: AuthUser,
  input: CreateDonationRequestInput
): Promise<DonationRequestDTO> {
  const collection = getDonationRequestsCollection();
  const now = new Date();
  const doc = {
    requesterId: user.id,
    requesterName: user.name,
    requesterEmail: user.email,
    recipientName: input.recipientName.trim(),
    recipientDistrict: input.recipientDistrict.trim(),
    recipientUpazila: input.recipientUpazila.trim(),
    hospitalName: input.hospitalName.trim(),
    fullAddress: input.fullAddress.trim(),
    bloodGroup: input.bloodGroup,
    donationDate: input.donationDate.trim(),
    donationTime: input.donationTime.trim(),
    requestMessage: input.requestMessage.trim(),
    status: 'pending' as DonationStatus,
    donorInfo: null as DonorInfo | null,
    createdAt: now,
    updatedAt: now,
  };

  const result = await collection.insertOne(doc);
  return formatRequestDoc({ ...doc, _id: result.insertedId });
}

export async function listPublicPendingRequests(params: {
  page: number;
  limit: number;
  bloodGroup?: string;
  district?: string;
  upazila?: string;
}) {
  const collection = getDonationRequestsCollection();
  const conditions: Record<string, unknown>[] = [buildStatusFilter('pending')];

  if (params.bloodGroup) {
    conditions.push({ bloodGroup: params.bloodGroup });
  }
  if (params.district) {
    conditions.push({ recipientDistrict: params.district });
  }
  if (params.upazila) {
    conditions.push({ recipientUpazila: params.upazila });
  }

  const query = conditions.length === 1 ? conditions[0] : { $and: conditions };
  const skip = (params.page - 1) * params.limit;

  const [docs, total] = await Promise.all([
    collection
      .find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(params.limit)
      .toArray(),
    collection.countDocuments(query),
  ]);

  return {
    requests: docs.map((d) => formatRequestDoc(d as Record<string, unknown>)),
    total,
    page: params.page,
    limit: params.limit,
    totalPages: Math.max(1, Math.ceil(total / params.limit)),
  };
}

export async function listRequestsPaginated(params: {
  requesterId?: string;
  requesterEmail?: string;
  status?: string;
  page: number;
  limit: number;
}) {
  const collection = getDonationRequestsCollection();
  const conditions: Record<string, unknown>[] = [];

  if (params.requesterId || params.requesterEmail) {
    const ownerOr: Record<string, unknown>[] = [];
    if (params.requesterId) ownerOr.push({ requesterId: params.requesterId });
    if (params.requesterEmail) ownerOr.push({ requesterEmail: params.requesterEmail });
    conditions.push(ownerOr.length === 1 ? ownerOr[0] : { $or: ownerOr });
  }

  if (params.status && VALID_STATUSES.includes(params.status as DonationStatus)) {
    conditions.push(buildStatusFilter(params.status as DonationStatus));
  }

  const query =
    conditions.length === 0
      ? {}
      : conditions.length === 1
        ? conditions[0]
        : { $and: conditions };

  const skip = (params.page - 1) * params.limit;
  const [docs, total] = await Promise.all([
    collection
      .find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(params.limit)
      .toArray(),
    collection.countDocuments(query),
  ]);

  return {
    requests: docs.map((d) => formatRequestDoc(d as Record<string, unknown>)),
    total,
    page: params.page,
    limit: params.limit,
    totalPages: Math.max(1, Math.ceil(total / params.limit)),
  };
}

export async function getDonationRequestById(id: string): Promise<DonationRequestDTO | null> {
  if (!ObjectId.isValid(id)) return null;
  const doc = await getDonationRequestsCollection().findOne({ _id: new ObjectId(id) });
  return doc ? formatRequestDoc(doc as Record<string, unknown>) : null;
}

export async function updateDonationRequestById(
  id: string,
  updates: Partial<CreateDonationRequestInput>
): Promise<DonationRequestDTO | null> {
  if (!ObjectId.isValid(id)) return null;
  const safeUpdates: Record<string, unknown> = { updatedAt: new Date() };

  if (updates.recipientName !== undefined) safeUpdates.recipientName = updates.recipientName.trim();
  if (updates.recipientDistrict !== undefined) {
    safeUpdates.recipientDistrict = updates.recipientDistrict.trim();
  }
  if (updates.recipientUpazila !== undefined) {
    safeUpdates.recipientUpazila = updates.recipientUpazila.trim();
  }
  if (updates.hospitalName !== undefined) safeUpdates.hospitalName = updates.hospitalName.trim();
  if (updates.fullAddress !== undefined) safeUpdates.fullAddress = updates.fullAddress.trim();
  if (updates.bloodGroup !== undefined) safeUpdates.bloodGroup = updates.bloodGroup;
  if (updates.donationDate !== undefined) safeUpdates.donationDate = updates.donationDate.trim();
  if (updates.donationTime !== undefined) safeUpdates.donationTime = updates.donationTime.trim();
  if (updates.requestMessage !== undefined) {
    safeUpdates.requestMessage = updates.requestMessage.trim();
  }

  const updated = await getDonationRequestsCollection().findOneAndUpdate(
    { _id: new ObjectId(id) },
    { $set: safeUpdates },
    { returnDocument: 'after' }
  );

  return updated ? formatRequestDoc(updated as Record<string, unknown>) : null;
}

export async function pledgeDonationById(
  id: string,
  donor: AuthUser
): Promise<{ data?: DonationRequestDTO; error?: string; status?: number }> {
  if (!ObjectId.isValid(id)) {
    return { error: 'Invalid donation request ID', status: 400 };
  }

  const collection = getDonationRequestsCollection();
  const objectId = new ObjectId(id);
  const existingRequest = await collection.findOne({ _id: objectId });
  if (!existingRequest) {
    return { error: 'Donation request not found', status: 404 };
  }

  const requesterId = String(existingRequest.requesterId ?? '');
  const requesterEmail = String(existingRequest.requesterEmail ?? '').trim().toLowerCase();
  if (
    (requesterId && requesterId === donor.id) ||
    (requesterEmail && requesterEmail === donor.email.trim().toLowerCase())
  ) {
    return {
      error: 'You cannot donate to your own donation request',
      status: 403,
    };
  }

  // Atomic conditional update prevents double-accept race conditions on pending requests
  const updatedDoc = await collection.findOneAndUpdate(
    {
      _id: objectId,
      ...buildStatusFilter('pending'),
    },
    {
      $set: {
        status: 'inprogress' as DonationStatus,
        donorInfo: {
          name: donor.name,
          email: donor.email,
        },
        updatedAt: new Date(),
      },
      $unset: {
        donationStatus: '',
        donorId: '',
        donorName: '',
        donorEmail: '',
      },
    },
    { returnDocument: 'after' }
  );

  if (!updatedDoc) {
    const existing = await collection.findOne({ _id: objectId });
    if (!existing) {
      return { error: 'Donation request not found', status: 404 };
    }
    return {
      error: 'This donation request has already been accepted or is no longer pending',
      status: 409,
    };
  }

  return { data: formatRequestDoc(updatedDoc as Record<string, unknown>) };
}

export async function updateDonationStatusById(
  id: string,
  newStatus: DonationStatus
): Promise<DonationRequestDTO | null> {
  if (!ObjectId.isValid(id)) return null;

  const setFields: Record<string, unknown> = {
    status: newStatus,
    updatedAt: new Date(),
  };
  if (newStatus === 'pending') {
    setFields.donorInfo = null;
  }

  const updatedDoc = await getDonationRequestsCollection().findOneAndUpdate(
    { _id: new ObjectId(id) },
    {
      $set: setFields,
      $unset: {
        donationStatus: '',
      },
    },
    { returnDocument: 'after' }
  );

  return updatedDoc ? formatRequestDoc(updatedDoc as Record<string, unknown>) : null;
}

export async function deleteDonationRequestById(id: string): Promise<boolean> {
  if (!ObjectId.isValid(id)) return false;
  const result = await getDonationRequestsCollection().deleteOne({ _id: new ObjectId(id) });
  return result.deletedCount > 0;
}
