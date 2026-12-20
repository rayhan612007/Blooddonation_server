import { Request, Response } from 'express';
import { ObjectId } from 'mongodb';
import { z } from 'zod';
import { AuthenticatedRequest } from '../../middlewares/auth.middleware.js';
import {
  createDonationRequest,
  deleteDonationRequestById,
  DonationStatus,
  getDonationRequestById,
  listPublicPendingRequests,
  listRequestsPaginated,
  pledgeDonationById,
  updateDonationRequestById,
  updateDonationStatusById,
} from './donationRequests.service.js';

const bloodGroupEnum = z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']);
const statusEnum = z.enum(['pending', 'inprogress', 'done', 'canceled']);

const createSchema = z.object({
  recipientName: z.string().trim().min(2).max(120),
  recipientDistrict: z.string().trim().min(1).max(100),
  recipientUpazila: z.string().trim().min(1).max(100),
  hospitalName: z.string().trim().min(2).max(200),
  fullAddress: z.string().trim().min(3).max(300),
  bloodGroup: bloodGroupEnum,
  donationDate: z.string().trim().min(1).max(40),
  donationTime: z.string().trim().min(1).max(40),
  requestMessage: z.string().trim().min(3).max(2000),
});

const updateSchema = createSchema.partial();

const statusSchema = z
  .object({
    status: statusEnum.optional(),
    donationStatus: statusEnum.optional(),
  })
  .refine((data) => Boolean(data.status || data.donationStatus), {
    message: 'A valid status is required',
  });

function isRequestOwner(
  existing: { requesterId: string; requesterEmail: string },
  user: { id: string; email: string }
): boolean {
  return (
    (Boolean(existing.requesterId) && existing.requesterId === user.id) ||
    existing.requesterEmail.toLowerCase() === user.email.toLowerCase()
  );
}

export async function getPublicRequests(req: Request, res: Response): Promise<void> {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 12));
  const bloodGroup = typeof req.query.bloodGroup === 'string' && req.query.bloodGroup ? req.query.bloodGroup : undefined;
  const district = typeof req.query.district === 'string' && req.query.district ? req.query.district : undefined;
  const upazila = typeof req.query.upazila === 'string' && req.query.upazila ? req.query.upazila : undefined;

  const result = await listPublicPendingRequests({
    page,
    limit,
    bloodGroup,
    district,
    upazila,
  });
  res.status(200).json({ success: true, data: result });
}

export async function createRequestHandler(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, message: 'Unauthorized' });
    return;
  }

  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: parsed.error.flatten(),
    });
    return;
  }

  const created = await createDonationRequest(req.user, parsed.data);
  res.status(201).json({ success: true, data: created });
}

export async function getMyRequests(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, message: 'Unauthorized' });
    return;
  }

  const status = typeof req.query.status === 'string' ? req.query.status : undefined;
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));

  const result = await listRequestsPaginated({
    requesterId: req.user.id,
    requesterEmail: req.user.email,
    status,
    page,
    limit,
  });

  res.status(200).json({ success: true, data: result });
}

export async function getScopedRequests(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, message: 'Unauthorized' });
    return;
  }

  const status = typeof req.query.status === 'string' ? req.query.status : undefined;
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));

  const isPrivileged = req.user.role === 'admin' || req.user.role === 'volunteer';
  const result = await listRequestsPaginated({
    ...(isPrivileged
      ? {}
      : { requesterId: req.user.id, requesterEmail: req.user.email }),
    status,
    page,
    limit,
  });

  res.status(200).json({ success: true, data: result });
}

export async function getRequestDetails(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const id = String(req.params.id);
  if (!ObjectId.isValid(id)) {
    res.status(400).json({ success: false, message: 'Invalid donation request ID' });
    return;
  }

  const item = await getDonationRequestById(id);
  if (!item) {
    res.status(404).json({ success: false, message: 'Donation request not found' });
    return;
  }
  res.status(200).json({ success: true, data: item });
}

export async function updateRequestHandler(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, message: 'Unauthorized' });
    return;
  }

  const id = String(req.params.id);
  if (!ObjectId.isValid(id)) {
    res.status(400).json({ success: false, message: 'Invalid donation request ID' });
    return;
  }

  const existing = await getDonationRequestById(id);
  if (!existing) {
    res.status(404).json({ success: false, message: 'Donation request not found' });
    return;
  }

  const isAdmin = req.user.role === 'admin';
  const isOwner = req.user.role === 'donor' && isRequestOwner(existing, req.user);
  if (!isAdmin && !isOwner) {
    res.status(403).json({
      success: false,
      message: 'Forbidden: Only the requester or an admin can edit this request',
    });
    return;
  }

  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: 'Invalid update data',
      errors: parsed.error.flatten(),
    });
    return;
  }

  const updated = await updateDonationRequestById(id, parsed.data);
  res.status(200).json({ success: true, data: updated });
}

export async function pledgeDonationHandler(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, message: 'Unauthorized' });
    return;
  }

  const result = await pledgeDonationById(String(req.params.id), req.user);
  if (result.error) {
    res.status(result.status || 400).json({ success: false, message: result.error });
    return;
  }

  res.status(200).json({ success: true, data: result.data });
}

export async function updateRequestStatusHandler(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, message: 'Unauthorized' });
    return;
  }

  const id = String(req.params.id);
  if (!ObjectId.isValid(id)) {
    res.status(400).json({ success: false, message: 'Invalid donation request ID' });
    return;
  }

  const parsed = statusSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: 'Invalid donation status' });
    return;
  }

  const nextStatus = (parsed.data.status || parsed.data.donationStatus) as DonationStatus;

  const existing = await getDonationRequestById(id);
  if (!existing) {
    res.status(404).json({ success: false, message: 'Donation request not found' });
    return;
  }

  const isPrivileged = req.user.role === 'admin' || req.user.role === 'volunteer';
  const isOwner = isRequestOwner(existing, req.user);

  if (!isPrivileged) {
    if (!isOwner) {
      res.status(403).json({ success: false, message: 'Forbidden' });
      return;
    }

    if (existing.status === 'done' || existing.status === 'canceled') {
      res.status(400).json({
        success: false,
        message: 'Completed or canceled donation requests cannot be reverted',
      });
      return;
    }

    if (
      existing.status !== 'inprogress' ||
      !['done', 'canceled'].includes(nextStatus)
    ) {
      res.status(400).json({
        success: false,
        message: 'Donors can only mark inprogress requests as done or canceled',
      });
      return;
    }
  } else {
    // Admin/Volunteer status transitions: prevent reverting terminal statuses by non-admin if desired,
    // while allowing valid lifecycle updates; reject moving directly to inprogress without donorInfo unless already inprogress
    if (
      req.user.role === 'volunteer' &&
      (existing.status === 'done' || existing.status === 'canceled') &&
      nextStatus !== existing.status
    ) {
      res.status(400).json({
        success: false,
        message: 'Completed or canceled requests cannot be reverted',
      });
      return;
    }
  }

  const updated = await updateDonationStatusById(id, nextStatus);
  res.status(200).json({ success: true, data: updated });
}

export async function deleteRequestHandler(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, message: 'Unauthorized' });
    return;
  }

  const id = String(req.params.id);
  if (!ObjectId.isValid(id)) {
    res.status(400).json({ success: false, message: 'Invalid donation request ID' });
    return;
  }

  const existing = await getDonationRequestById(id);
  if (!existing) {
    res.status(404).json({ success: false, message: 'Donation request not found' });
    return;
  }

  const isAdmin = req.user.role === 'admin';
  const isOwner = req.user.role === 'donor' && isRequestOwner(existing, req.user);
  if (!isAdmin && !isOwner) {
    res.status(403).json({
      success: false,
      message: 'Forbidden: Only the requester or an admin can delete this request',
    });
    return;
  }

  await deleteDonationRequestById(id);
  res.status(200).json({ success: true, message: 'Donation request deleted' });
}
