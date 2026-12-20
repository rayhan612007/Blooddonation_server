import { Router } from 'express';
import { asyncHandler } from '../../utils/async-handler.js';
import { searchDonorsHandler } from './search.controller.js';

const router = Router();

router.get('/search', asyncHandler(searchDonorsHandler));

export const searchRoutes = router;
