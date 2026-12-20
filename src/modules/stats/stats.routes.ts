import { Router } from 'express';
import { requireRole, verifyJWT } from '../../middlewares/auth.middleware.js';
import { getAdminStats } from './stats.controller.js';

const router = Router();

router.get('/dashboard', verifyJWT, requireRole('admin', 'volunteer'), getAdminStats);

export const statsRoutes = router;
