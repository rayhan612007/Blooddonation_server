import bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'crypto';
import { CookieOptions, Response } from 'express';
import { ObjectId } from 'mongodb';
import { getRefreshTokensCollection, getUsersCollection } from '../../config/db.js';
import { env } from '../../config/env.js';
import {
  ACCESS_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  normalizeUserDoc,
  signAppJWT,
} from '../../middlewares/auth.middleware.js';
import type { AuthUser, UserDocument } from '../../types/index.js';
import { BadRequestError, HttpError, UnauthorizedError } from '../../utils/http-error.js';

const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface RegisterInput {
  email: string;
  password: string;
  name: string;
  image?: string;
  avatar?: string;
  bloodGroup?: string;
  district?: string;
  upazila?: string;
}

function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function baseCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
  };
}

export function setAuthCookies(
  res: Response,
  accessToken: string,
  refreshToken: string
): void {
  res.cookie(ACCESS_COOKIE_NAME, accessToken, {
    ...baseCookieOptions(),
    path: '/',
    maxAge: REFRESH_TOKEN_TTL_MS,
  });
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    ...baseCookieOptions(),
    path: '/api/auth',
    maxAge: REFRESH_TOKEN_TTL_MS,
  });
}

export function clearAuthCookies(res: Response): void {
  res.clearCookie(ACCESS_COOKIE_NAME, { ...baseCookieOptions(), path: '/' });
  res.clearCookie(REFRESH_COOKIE_NAME, { ...baseCookieOptions(), path: '/api/auth' });
}

export async function createRefreshToken(userId: string): Promise<string> {
  const token = randomBytes(32).toString('hex');
  await getRefreshTokensCollection().insertOne({
    userId,
    tokenHash: hashRefreshToken(token),
    expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
    revokedAt: null,
    createdAt: new Date(),
  });
  return token;
}

export async function revokeRefreshToken(token?: string | null): Promise<void> {
  if (!token) return;
  await getRefreshTokensCollection().updateOne(
    { tokenHash: hashRefreshToken(token), revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );
}

export async function issueAuthTokens(user: AuthUser): Promise<{
  accessToken: string;
  refreshToken: string;
}> {
  const accessToken = signAppJWT({
    userId: user.id,
    email: user.email,
    role: user.role,
  });
  const refreshToken = await createRefreshToken(user.id);
  return { accessToken, refreshToken };
}

export async function registerWithPassword(input: RegisterInput): Promise<AuthUser> {
  const users = getUsersCollection();
  const email = input.email.trim().toLowerCase();

  const existing = await users.findOne({ email });
  if (existing) {
    throw new HttpError(409, 'An account with this email already exists');
  }

  const now = new Date();
  const passwordHash = await bcrypt.hash(input.password, 12);
  const avatar = input.avatar ?? input.image;

  const doc: UserDocument = {
    email,
    name: input.name.trim(),
    avatar,
    image: avatar,
    bloodGroup: input.bloodGroup,
    district: input.district?.trim(),
    upazila: input.upazila?.trim(),
    role: 'donor',
    status: 'active',
    passwordHash,
    createdAt: now,
    updatedAt: now,
  };

  const result = await users.insertOne(doc);
  doc._id = result.insertedId;
  return normalizeUserDoc(doc as unknown as Record<string, unknown>);
}

export async function loginWithPassword(email: string, password: string): Promise<AuthUser> {
  const userDoc = await getUsersCollection().findOne({ email: email.trim().toLowerCase() });
  if (!userDoc) {
    throw new UnauthorizedError('Invalid email or password');
  }

  const user = normalizeUserDoc(userDoc as unknown as Record<string, unknown>);
  const passwordHash = userDoc.passwordHash;
  if (typeof passwordHash !== 'string' || !passwordHash) {
    throw new BadRequestError('Password login is not enabled for this account');
  }

  const matches = await bcrypt.compare(password, passwordHash);
  if (!matches) {
    throw new UnauthorizedError('Invalid email or password');
  }

  if (user.status === 'blocked' && user.role !== 'donor') {
    throw new HttpError(403, 'Your account is blocked. Please contact an administrator.');
  }

  return user;
}

export function userIdFromDocId(id: unknown): string {
  if (id && ObjectId.isValid(String(id))) return String(id);
  return String(id ?? '');
}
