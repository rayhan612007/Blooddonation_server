import { Request, Response } from 'express';
import { fromNodeHeaders } from 'better-auth/node';
import { getAuth } from '../../config/auth.js';
import {
  REFRESH_COOKIE_NAME,
  findUserByIdOrEmail,
  normalizeUserDoc,
  signAppJWT,
} from '../../middlewares/auth.middleware.js';
import { AuthenticatedRequest } from '../../middlewares/auth.middleware.js';
import { getUserProfile } from '../users/users.service.js';
import {
  clearAuthCookies,
  issueAuthTokens,
  loginWithPassword,
  revokeRefreshToken,
  registerWithPassword,
  setAuthCookies,
  RegisterInput,
} from './auth.service.js';

export async function registerHandler(req: Request, res: Response): Promise<void> {
  const input = req.validated as RegisterInput;
  const user = await registerWithPassword(input);
  const tokens = await issueAuthTokens(user);
  setAuthCookies(res, tokens.accessToken, tokens.refreshToken);

  res.status(201).json({
    success: true,
    data: { user, accessToken: tokens.accessToken },
  });
}

export async function loginHandler(req: Request, res: Response): Promise<void> {
  const input = req.validated as { email: string; password: string };
  const user = await loginWithPassword(input.email, input.password);
  const tokens = await issueAuthTokens(user);
  setAuthCookies(res, tokens.accessToken, tokens.refreshToken);

  res.status(200).json({
    success: true,
    data: { user, accessToken: tokens.accessToken },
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

export async function issueJwtFromSession(req: Request, res: Response): Promise<void> {
  try {
    const auth = getAuth();
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    if (!session || !session.user) {
      res.status(401).json({
        success: false,
        message: 'No active BetterAuth session found',
      });
      return;
    }

    const userDoc = await findUserByIdOrEmail(session.user.id, session.user.email);
    if (!userDoc) {
      res.status(404).json({
        success: false,
        message: 'User record not found in database',
      });
      return;
    }

    const user = normalizeUserDoc(userDoc as unknown as Record<string, unknown>);
    if (user.status === 'blocked' && user.role !== 'donor') {
      res.status(403).json({
        success: false,
        message: 'Your account is blocked. Please contact an administrator.',
      });
      return;
    }

    const token = signAppJWT({
      userId: user.id,
      email: user.email,
      role: user.role,
    });

    res.status(200).json({
      success: true,
      data: { accessToken: token, token, user },
    });
  } catch (error) {
    console.error('issueJwtFromSession error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to issue JWT token',
    });
  }
}
