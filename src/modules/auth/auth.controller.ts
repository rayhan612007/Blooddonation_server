import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../../middlewares/auth.middleware.js';
import { getUserProfile } from '../users/users.service.js';
import {
  clearAuthCookies,
  issueAuthTokens,
  loginWithPassword,
  registerWithPassword,
  RegisterInput,
  revokeRefreshToken,
  setAuthCookies,
} from './auth.service.js';
import { REFRESH_COOKIE_NAME } from '../../middlewares/auth.middleware.js';

export async function registerHandler(req: Request, res: Response): Promise<void> {
  const input = req.validated as RegisterInput;
  const user = await registerWithPassword(input);
  const tokens = await issueAuthTokens(user);
  setAuthCookies(res, tokens.accessToken, tokens.refreshToken);

  res.status(201).json({
    success: true,
    data: { user, accessToken: tokens.accessToken, tokenType: 'Bearer' },
  });
}

export async function loginHandler(req: Request, res: Response): Promise<void> {
  const input = req.validated as { email: string; password: string };
  const user = await loginWithPassword(input.email, input.password);
  const tokens = await issueAuthTokens(user);
  setAuthCookies(res, tokens.accessToken, tokens.refreshToken);

  res.status(200).json({
    success: true,
    data: { user, accessToken: tokens.accessToken, tokenType: 'Bearer' },
  });
}

export async function logoutHandler(req: AuthenticatedRequest, res: Response): Promise<void> {
  const cookies = req.cookies as Record<string, string | undefined> | undefined;
  await revokeRefreshToken(cookies?.[REFRESH_COOKIE_NAME]);
  clearAuthCookies(res);
  res.status(200).json({ success: true, data: { message: 'Logged out successfully' } });
}

export async function authMeHandler(req: AuthenticatedRequest, res: Response): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, message: 'Unauthorized' });
    return;
  }

  const user = await getUserProfile(req.user.id, req.user.email);
  res.status(200).json({ success: true, data: user });
}


