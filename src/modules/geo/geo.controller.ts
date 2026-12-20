import { Request, Response } from 'express';
import {
  listDistricts,
  listUpazilas,
  listUpazilasByDistrictId,
} from './geo.service.js';

export function getDistricts(req: Request, res: Response): void {
  const query = req.validated as { search?: string } | undefined;
  res.status(200).json({ success: true, data: listDistricts(query?.search) });
}

export function getUpazilas(req: Request, res: Response): void {
  const query = req.validated as { districtId?: string; districtName?: string } | undefined;
  res.status(200).json({
    success: true,
    data: listUpazilas({ districtId: query?.districtId, districtName: query?.districtName }),
  });
}

export function getDistrictUpazilas(req: Request, res: Response): void {
  const params = req.validated as { id: string };
  res.status(200).json({ success: true, data: listUpazilasByDistrictId(params.id) });
}
