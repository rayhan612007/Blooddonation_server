import { Response } from 'express';
import { AuthenticatedRequest } from '../../middlewares/auth.middleware.js';
import { getDashboardStats, getDonorDashboardStats } from '../stats/stats.service.js';

export async function getRoleScopedDashboardStats(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, message: 'Unauthorized' });
    return;
  }

  if (req.user.role === 'admin' || req.user.role === 'volunteer') {
    const stats = await getDashboardStats();
    res.status(200).json({ success: true, data: stats });
    return;
  }

  const donorStats = await getDonorDashboardStats(req.user);
  res.status(200).json({ success: true, data: donorStats });
}
