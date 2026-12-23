import { NextFunction, Request, Response } from 'express';
import { ObjectId } from 'mongodb';
import { getDB, getUsersCollection } from '../config/db.js';
import { env } from '../config/env.js';
import type { AuthUser, UserRole, UserStatus } from '../types/index.js';

export type { AuthUser, UserRole, UserStatus } from '../types/index.js';

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

type JoseModule = typeof import('jose');

let josePromise: Promise<JoseModule> | null = null;
let jwks: ReturnType<JoseModule['createRemoteJWKSet']> | null = null;

async function getJose(): Promise<JoseModule> {
  josePromise ??= (new Function('specifier', 'return import(specifier)') as (specifier: string) => Promise<JoseModule>)('jose');
  return josePromise;
}

async function getJwks() {
  if (!jwks) {
    const { createRemoteJWKSet } = await getJose();
    jwks = createRemoteJWKSet(new URL(`${env.betterAuthUrl}/api/auth/jwks`));
  }
  return jwks;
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
  return null;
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

  let payload: import('jose').JWTPayload;
  try {
    const { jwtVerify, errors } = await getJose();
    const verified = await jwtVerify(token, await getJwks(), {
      issuer: env.betterAuthUrl,
      audience: env.betterAuthUrl,
    });
    payload = verified.payload;
  } catch (error) {
    const { errors } = await getJose();
    if (!(error instanceof errors.JOSEError)) {
      next(error);
      return;
    }
    res.status(401).json({ success: false, message: 'Unauthorized: Invalid or expired token' });
    return;
  }

  const userId =
    typeof payload.sub === 'string'
      ? payload.sub
      : typeof payload.id === 'string'
        ? payload.id
        : '';
  if (!userId) {
    res.status(401).json({ success: false, message: 'Unauthorized: Invalid token subject' });
    return;
  }

  const email = typeof payload.email === 'string' ? payload.email : undefined;
  const userDoc = await findUserByIdOrEmail(userId, email);
  if (!userDoc) {
    res.status(401).json({ success: false, message: 'Unauthorized: User not found' });
    return;
  }

  const user = normalizeUserDoc(userDoc as Record<string, unknown>);
  if (user.status === 'blocked' && !(allowBlockedDonor && user.role === 'donor')) {
    res.status(403).json({
      success: false,
      message: 'Your account is blocked. Please contact an administrator.',
    });
    return;
  }

  req.user = user;
  next();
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
