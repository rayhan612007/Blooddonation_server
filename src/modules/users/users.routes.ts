import { Router } from 'express';
import { requireRole, verifyJWT } from '../../middlewares/auth.middleware.js';
import {
  changeUserRole,
  changeUserStatus,
  listUsers,
} from './users.controller.js';

const router = Router();

router.use(verifyJWT, requireRole('admin'));

router.get('/', listUsers);
router.patch('/:id/status', changeUserStatus);
router.patch('/:id/role', changeUserRole);

export const usersRoutes = router;
