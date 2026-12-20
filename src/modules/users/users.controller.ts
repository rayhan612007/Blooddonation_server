import { Request, Response } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest } from '../../middlewares/auth.middleware.js';
import {
  getAllUsersPaginated,
  getUserProfile,
  searchDonors,
  updateOwnProfile,
  updateUserRoleById,
  updateUserStatusById,
} from './users.service.js';

const updateProfileSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  image: z.string().url().optional().or(z.literal('')),
  bloodGroup: z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']).optional(),
  district: z.string().min(1).optional(),
  upazila: z.string().min(1).optional(),
});

const statusSchema = z.object({
  status: z.enum(['active', 'blocked']),
});

const roleSchema = z.object({
  role: z.enum(['donor', 'volunteer', 'admin']),
});

export async function getMe(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, message: 'Unauthorized' });
    return;
  }

  const user = await getUserProfile(req.user.id, req.user.email);
  res.status(200).json({ success: true, data: user });
}

export async function updateMe(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, message: 'Unauthorized' });
    return;
  }

  const parsed = updateProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: 'Invalid profile data',
      errors: parsed.error.flatten(),
    });
    return;
  }

  const updated = await updateOwnProfile(req.user.id, req.user.email, parsed.data);
  if (!updated) {
    res.status(404).json({ success: false, message: 'User not found' });
    return;
  }

  res.status(200).json({ success: true, data: updated });
}

export async function getPublicDonors(req: Request, res: Response): Promise<void> {
  const bloodGroup = typeof req.query.bloodGroup === 'string' ? req.query.bloodGroup : undefined;
  const district = typeof req.query.district === 'string' ? req.query.district : undefined;
  const upazila = typeof req.query.upazila === 'string' ? req.query.upazila : undefined;

  const donors = await searchDonors({ bloodGroup, district, upazila });
  res.status(200).json({ success: true, data: donors });
}

export async function listUsers(req: AuthenticatedRequest, res: Response): Promise<void> {
  const status = typeof req.query.status === 'string' ? req.query.status : undefined;
  const role = typeof req.query.role === 'string' ? req.query.role : undefined;
  const search = typeof req.query.search === 'string' ? req.query.search : undefined;
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));

  const result = await getAllUsersPaginated({ status, role, search, page, limit });
  res.status(200).json({ success: true, data: result });
}

export async function changeUserStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
  const parsed = statusSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: 'Invalid status' });
    return;
  }

  const targetId = String(req.params.id);
  if (req.user && req.user.id === targetId && parsed.data.status === 'blocked') {
    res.status(400).json({ success: false, message: 'Admin cannot block their own account' });
    return;
  }

  const updated = await updateUserStatusById(targetId, parsed.data.status);
  if (!updated) {
    res.status(404).json({ success: false, message: 'User not found' });
    return;
  }

  res.status(200).json({ success: true, data: updated });
}

export async function changeUserRole(req: AuthenticatedRequest, res: Response): Promise<void> {
  const parsed = roleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: 'Invalid role' });
    return;
  }

  const targetId = String(req.params.id);
  const updated = await updateUserRoleById(targetId, parsed.data.role);
  if (!updated) {
    res.status(404).json({ success: false, message: 'User not found' });
    return;
  }

  res.status(200).json({ success: true, data: updated });
}
