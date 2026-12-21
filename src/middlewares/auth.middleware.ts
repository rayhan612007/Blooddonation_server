import { NextFunction, Request, Response } from 'express';
import jwt, { SignOptions } from 'jsonwebtoken';
import { createHash } from 'crypto';
import { ObjectId } from 'mongodb';
import { getDB, getUsersCollection } from '../config/db.js';
import { env } from '../config/env.js';
import type { AccessTokenPayload, AuthUser, UserRole, UserStatus } from '../types/index.js';

export type { AuthUser, UserRole, UserStatus } from '../types/index.js';

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

export const ACCESS_COOKIE_NAME = 'accessToken';
export const REFRESH_COOKIE_NAME = 'refreshToken';

export function signAppJWT(payload: AccessTokenPayload): string {
  const options: SignOptions = {
    expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'],
  };
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, options);
}

export async function findUserByIdOrEmail(userId?: string, email?: string) {
  const queries: Record<string, unknown>[] = [];
  if (userId) {
    queries.push({ id: userId });
    if (ObjectId.isValid(userId)) {
      queries.push({ _id: new ObjectId(userId) });
    }
  }
  if (email) {
    queries.push({ email });
  }

  if (queries.length === 0) return null;
  const filter = { $or: queries };
  const appUser = await getUsersCollection().findOne(filter);
  if (appUser) return appUser;
  return getDB().collection('user').findOne(filter);
}

export function normalizeUserDoc(doc: Record<string, unknown>): AuthUser {
  const rawId = doc.id ?? (doc._id ? String(doc._id) : '');
  const roleVal = doc.role === 'admin' || doc.role === 'volunteer' ? doc.role : 'donor';
  const statusVal: UserStatus = doc.status === 'blocked' ? 'blocked' : 'active';
  const image = typeof doc.image === 'string' ? doc.image : undefined;
  const avatar = typeof doc.avatar === 'string' ? doc.avatar : undefined;

  return {
    id: String(rawId),
    email: String(doc.email ?? ''),
    name: String(doc.name ?? ''),
    image: image ?? avatar,
    avatar: avatar ?? image,
    role: roleVal,
    status: statusVal,
    bloodGroup: typeof doc.bloodGroup === 'string' ? doc.bloodGroup : undefined,
    district: typeof doc.district === 'string' ? doc.district : undefined,
    upazila: typeof doc.upazila === 'string' ? doc.upazila : undefined,
  };
}

function extractAccessToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }

  const cookies = req.cookies as Record<string, string | undefined> | undefined;
  const cookieToken = cookies?.[ACCESS_COOKIE_NAME];
  return cookieToken || null;
}

async function authenticateJWT(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
  allowBlockedDonor = false
): Promise<void> {
  const token = extractAccessToken(req);
  if (!token) {
    res.status(401).json({ success: false, message: 'Unauthorized: Missing token' });
    return;
  }

  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
    const userDoc = await findUserByIdOrEmail(decoded.userId, decoded.email);
    if (userDoc) {
      const user = normalizeUserDoc(userDoc as Record<string, unknown>);
      if (
        user.status === 'blocked' &&
        !(allowBlockedDonor && user.role === 'donor')
      ) {
        res.status(403).json({
          success: false,
          message: 'Your account is blocked. Please contact an administrator.',
        });
        return;
      }
      req.user = user;
      next();
      return;
    }
  } catch {
    // Fall through to Better Auth session verification below.
  }

  try {
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const database = getDB();
    const sessionDoc = await database.collection('session').findOne({
      $or: [
        { token },
        { token: tokenHash },
        { sessionToken: token },
        { sessionToken: tokenHash },
      ],
    });

    if (!sessionDoc) {
      res.status(401).json({ success: false, message: 'Unauthorized: Invalid or expired token' });
      return;
    }

    const expiresAt =
      sessionDoc.expiresAt instanceof Date
        ? sessionDoc.expiresAt
        : typeof sessionDoc.expiresAt === 'string'
          ? new Date(sessionDoc.expiresAt)
          : null;
    if (expiresAt && expiresAt.getTime() <= Date.now()) {
      res.status(401).json({ success: false, message: 'Unauthorized: Invalid or expired token' });
      return;
    }

    const sessionUserId =
      typeof sessionDoc.userId === 'string'
        ? sessionDoc.userId
        : sessionDoc.userId
          ? String(sessionDoc.userId)
          : '';
    if (!sessionUserId) {
      res.status(401).json({ success: false, message: 'Unauthorized: Invalid session' });
      return;
    }

    const userDoc = await findUserByIdOrEmail(sessionUserId);
    if (!userDoc) {
      res.status(401).json({ success: false, message: 'Unauthorized: User not found' });
      return;
    }

    const user = normalizeUserDoc(userDoc as Record<string, unknown>);
    if (
      user.status === 'blocked' &&
      !(allowBlockedDonor && user.role === 'donor')
    ) {
      res.status(403).json({
        success: false,
        message: 'Your account is blocked. Please contact an administrator.',
      });
      return;
    }

    req.user = user;
    next();
  } catch {
    res.status(401).json({ success: false, message: 'Unauthorized: Invalid or expired token' });
  }
}

export function verifyJWT(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  return authenticateJWT(req, res, next);
}

export function verifyJWTAllowBlockedDonor(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  return authenticateJWT(req, res, next, true);
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized' });
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({ success: false, message: 'Forbidden: Insufficient permissions' });
      return;
    }

    next();
  };
}

export async function requireActiveUser(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, message: 'Unauthorized' });
    return;
  }

  const freshDoc = await findUserByIdOrEmail(req.user.id, req.user.email);
  if (!freshDoc) {
    res.status(401).json({ success: false, message: 'Unauthorized: User not found' });
    return;
  }

  const freshUser = normalizeUserDoc(freshDoc as Record<string, unknown>);
  req.user = freshUser;

  if (freshUser.status === 'blocked') {
    res.status(403).json({
      success: false,
      message: 'Your account is blocked. Blocked users cannot perform this action.',
    });
    return;
  }

  next();
}
