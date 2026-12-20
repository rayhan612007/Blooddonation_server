import { Router } from 'express';
import {
  requireActiveUser,
  requireRole,
  verifyJWT,
  verifyJWTAllowBlockedDonor,
} from '../../middlewares/auth.middleware.js';
import { asyncHandler } from '../../utils/async-handler.js';
import {
  createRequestHandler,
  deleteRequestHandler,
  getMyRequests,
  getPublicRequests,
  getRequestDetails,
  getScopedRequests,
  pledgeDonationHandler,
  updateRequestHandler,
  updateRequestStatusHandler,
} from './donationRequests.controller.js';

const router = Router();

router.get('/public', asyncHandler(getPublicRequests));
router.get('/my-requests', verifyJWT, asyncHandler(getMyRequests));
router.get('/', verifyJWT, asyncHandler(getScopedRequests));
router.post(
  '/',
  verifyJWT,
  requireActiveUser,
  requireRole('donor', 'admin'),
  asyncHandler(createRequestHandler)
);

router.get('/:id', verifyJWTAllowBlockedDonor, asyncHandler(getRequestDetails));
router.patch('/:id', verifyJWT, requireActiveUser, asyncHandler(updateRequestHandler));
router.post('/:id/donate', verifyJWTAllowBlockedDonor, asyncHandler(pledgeDonationHandler));
router.patch('/:id/donate', verifyJWTAllowBlockedDonor, asyncHandler(pledgeDonationHandler));
router.patch('/:id/status', verifyJWT, requireActiveUser, asyncHandler(updateRequestStatusHandler));
router.delete('/:id', verifyJWT, requireActiveUser, asyncHandler(deleteRequestHandler));

export const donationRequestsRoutes = router;
