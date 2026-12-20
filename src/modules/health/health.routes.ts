import { Router } from 'express';
import { asyncHandler } from '../../utils/async-handler.js';
import { getHealth } from './health.controller.js';

const router = Router();

router.get('/', asyncHandler(getHealth));

export const healthRoutes = router;
