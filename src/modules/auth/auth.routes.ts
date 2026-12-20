import express, { Router } from 'express';
import { z } from 'zod';
import {
  verifyJWT,
  verifyJWTAllowBlockedDonor,
} from '../../middlewares/auth.middleware.js';
import { validateRequest } from '../../middlewares/validate.middleware.js';
import {
  authMeHandler,
  issueJwtFromSession,
  loginHandler,
  logoutHandler,
  registerHandler,
} from './auth.controller.js';

const router = Router();

const bloodGroups = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
  name: z.string().min(2).max(100),
  image: z.string().url().optional().or(z.literal('')),
  avatar: z.string().url().optional().or(z.literal('')),
  bloodGroup: z.enum(bloodGroups).optional(),
  district: z.string().min(1).max(100).optional(),
  upazila: z.string().min(1).max(100).optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

router.post('/register', express.json(), validateRequest(registerSchema), registerHandler);
router.post('/login', express.json(), validateRequest(loginSchema), loginHandler);
router.post('/logout', verifyJWTAllowBlockedDonor, logoutHandler);
router.get('/me', verifyJWTAllowBlockedDonor, authMeHandler);
router.post('/jwt', express.json(), issueJwtFromSession);
router.post('/', express.json(), issueJwtFromSession);

export const authRoutes = router;
