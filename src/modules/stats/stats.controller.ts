import { Response } from 'express';
import { AuthenticatedRequest } from '../../middlewares/auth.middleware.js';
import { getDashboardStats } from './stats.service.js';

export async function getAdminStats(
  _req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  try {
    const stats = await getDashboardStats();
    res.status(200).json({ success: true, data: stats });
  } catch (error) {
    console.error('getAdminStats error:', error);
    res.status(500).json({ success: false, message: 'Failed to load dashboard stats' });
  }
}
