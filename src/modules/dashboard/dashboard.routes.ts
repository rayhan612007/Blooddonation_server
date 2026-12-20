import { Router } from 'express';
import { verifyJWT } from '../../middlewares/auth.middleware.js';
import { asyncHandler } from '../../utils/async-handler.js';
import { getRoleScopedDashboardStats } from './dashboard.controller.js';

const router = Router();

router.get('/stats', verifyJWT, asyncHandler(getRoleScopedDashboardStats));

export const dashboardRoutes = router;
