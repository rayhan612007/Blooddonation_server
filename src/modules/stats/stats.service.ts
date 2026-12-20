import { getDB, getDonationRequestsCollection } from '../../config/db.js';
import { AuthUser } from '../../middlewares/auth.middleware.js';
import { listRequestsPaginated } from '../donationRequests/donationRequests.service.js';

export async function getDashboardStats() {
  const db = getDB();

  const [totalUsers, totalDonationRequests, fundingAgg, statusAgg, allRequests] =
    await Promise.all([
      db.collection('users').countDocuments({}),
      getDonationRequestsCollection().countDocuments({}),
      db
        .collection('fundings')
        .aggregate([
          {
            $match: {
              $or: [
                { status: 'succeeded' },
                { status: 'completed' },
                { status: { $exists: false } },
              ],
            },
          },
          { $group: { _id: null, totalAmount: { $sum: '$amount' } } },
        ])
        .toArray(),
      getDonationRequestsCollection()
        .aggregate([
          {
            $group: {
              _id: { $ifNull: ['$status', '$donationStatus'] },
              count: { $sum: 1 },
            },
          },
        ])
        .toArray(),
      getDonationRequestsCollection()
        .find({}, { projection: { createdAt: 1, bloodGroup: 1, status: 1, donationStatus: 1 } })
        .sort({ createdAt: 1 })
        .toArray(),
    ]);

  const totalFunding = fundingAgg[0]?.totalAmount ? Number(fundingAgg[0].totalAmount) : 0;

  const statusBreakdown: Record<string, number> = {
    pending: 0,
    inprogress: 0,
    done: 0,
    canceled: 0,
  };
  for (const row of statusAgg) {
    if (row._id && typeof row._id === 'string') {
      statusBreakdown[row._id] = Number(row.count || 0);
    }
  }

  const now = new Date();
  const dailyMap = new Map<string, number>();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    dailyMap.set(key, 0);
  }

  const weeklyMap = new Map<string, number>();
  for (let i = 5; i >= 0; i--) {
    weeklyMap.set(`W-${i === 0 ? 'Current' : i}`, 0);
  }

  const monthlyMap = new Map<string, number>();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    monthlyMap.set(key, 0);
  }

  for (const reqDoc of allRequests) {
    const created =
      reqDoc.createdAt instanceof Date ? reqDoc.createdAt : new Date(reqDoc.createdAt);
    if (Number.isNaN(created.getTime())) continue;

    const dayKey = created.toISOString().slice(0, 10);
    if (dailyMap.has(dayKey)) {
      dailyMap.set(dayKey, (dailyMap.get(dayKey) || 0) + 1);
    }

    const diffDays = Math.floor((now.getTime() - created.getTime()) / (1000 * 60 * 60 * 24));
    const weekIdx = Math.floor(diffDays / 7);
    if (weekIdx >= 0 && weekIdx <= 5) {
      const wKey = `W-${weekIdx === 0 ? 'Current' : weekIdx}`;
      weeklyMap.set(wKey, (weeklyMap.get(wKey) || 0) + 1);
    }

    const monthKey = `${created.getFullYear()}-${String(created.getMonth() + 1).padStart(2, '0')}`;
    if (monthlyMap.has(monthKey)) {
      monthlyMap.set(monthKey, (monthlyMap.get(monthKey) || 0) + 1);
    }
  }

  return {
    totalUsers,
    totalFunding,
    totalDonationRequests,
    statusBreakdown,
    charts: {
      daily: Array.from(dailyMap.entries()).map(([label, requests]) => ({ label, requests })),
      weekly: Array.from(weeklyMap.entries()).map(([label, requests]) => ({ label, requests })),
      monthly: Array.from(monthlyMap.entries()).map(([label, requests]) => ({ label, requests })),
    },
  };
}

export async function getDonorDashboardStats(user: AuthUser) {
  const collection = getDonationRequestsCollection();
  const ownerFilter = {
    $or: [{ requesterId: user.id }, { requesterEmail: user.email }],
  };

  const [statusAgg, recentResult] = await Promise.all([
    collection
      .aggregate([
        { $match: ownerFilter },
        {
          $group: {
            _id: { $ifNull: ['$status', '$donationStatus'] },
            count: { $sum: 1 },
          },
        },
      ])
      .toArray(),
    listRequestsPaginated({
      requesterId: user.id,
      requesterEmail: user.email,
      page: 1,
      limit: 3,
    }),
  ]);

  const statusBreakdown: Record<string, number> = {
    pending: 0,
    inprogress: 0,
    done: 0,
    canceled: 0,
  };
  for (const row of statusAgg) {
    if (row._id && typeof row._id === 'string') {
      statusBreakdown[row._id] = Number(row.count || 0);
    }
  }

  return {
    totalRequests: recentResult.total,
    statusBreakdown,
    recentRequests: recentResult.requests,
  };
}
