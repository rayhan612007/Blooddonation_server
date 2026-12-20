import { Router } from 'express';
import { z } from 'zod';
import { validateRequest } from '../../middlewares/validate.middleware.js';
import {
  getDistrictUpazilas,
  getDistricts,
  getUpazilas,
} from './geo.controller.js';

const router = Router();

const districtQuerySchema = z.object({
  search: z.string().trim().min(1).optional(),
});

const upazilaQuerySchema = z.object({
  districtId: z.string().trim().min(1).optional(),
  districtName: z.string().trim().min(1).optional(),
});

const districtParamsSchema = z.object({
  id: z.string().trim().min(1),
});

router.get('/districts', validateRequest(districtQuerySchema, 'query'), getDistricts);
router.get('/upazilas', validateRequest(upazilaQuerySchema, 'query'), getUpazilas);
router.get(
  '/districts/:id/upazilas',
  validateRequest(districtParamsSchema, 'params'),
  getDistrictUpazilas
);

export const geoRoutes = router;
