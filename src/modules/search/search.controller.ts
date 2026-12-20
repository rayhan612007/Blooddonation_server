import { Request, Response } from 'express';
import { searchActiveDonors } from './search.service.js';

export async function searchDonorsHandler(req: Request, res: Response): Promise<void> {
  const bloodGroup =
    typeof req.query.bloodGroup === 'string' && req.query.bloodGroup
      ? req.query.bloodGroup
      : undefined;
  const district =
    typeof req.query.district === 'string' && req.query.district
      ? req.query.district
      : undefined;
  const upazila =
    typeof req.query.upazila === 'string' && req.query.upazila
      ? req.query.upazila
      : undefined;
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 12));

  const result = await searchActiveDonors({
    bloodGroup,
    district,
    upazila,
    page,
    limit,
  });

  res.status(200).json({ success: true, data: result });
}
