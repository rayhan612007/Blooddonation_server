import { Router } from 'express';
import { requireActiveUser, verifyJWT } from '../../middlewares/auth.middleware.js';
import { asyncHandler } from '../../utils/async-handler.js';
import {
  confirmFundingHandler,
  confirmSessionHandler,
  createCheckoutSessionHandler,
  createPaymentIntentHandler,
  getFundings,
  getFundingSummaryHandler,
} from './funding.controller.js';

const router = Router();

router.get('/', verifyJWT, asyncHandler(getFundings));
router.get('/summary', verifyJWT, asyncHandler(getFundingSummaryHandler));
router.post('/create-payment-intent', verifyJWT, requireActiveUser, asyncHandler(createPaymentIntentHandler));
router.post('/create-checkout-session', verifyJWT, requireActiveUser, asyncHandler(createCheckoutSessionHandler));
router.post('/confirm', verifyJWT, requireActiveUser, asyncHandler(confirmFundingHandler));
router.post('/confirm-session', verifyJWT, requireActiveUser, asyncHandler(confirmSessionHandler));

export const fundingRoutes = router;
