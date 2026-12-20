import { Router } from 'express';
import { verifyJWT } from '../../middlewares/auth.middleware.js';
import { getMe, updateMe } from '../users/users.controller.js';

const router = Router();

router.get('/me', verifyJWT, getMe);
router.patch('/me', verifyJWT, updateMe);

export const profileRoutes = router;
