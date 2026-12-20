import type { ObjectId } from 'mongodb';

export type UserRole = 'donor' | 'volunteer' | 'admin';
export type UserStatus = 'active' | 'blocked';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  image?: string;
  avatar?: string;
  role: UserRole;
  status: UserStatus;
  bloodGroup?: string;
  district?: string;
  upazila?: string;
}

export interface UserDocument {
  _id?: ObjectId;
  id?: string;
  email: string;
  name: string;
  avatar?: string;
  image?: string;
  bloodGroup?: string;
  district?: string;
  upazila?: string;
  role: UserRole;
  status: UserStatus;
  passwordHash?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface RefreshTokenDocument {
  _id?: unknown;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt?: Date | null;
  createdAt: Date;
}

export interface AccessTokenPayload {
  userId: string;
  email: string;
  role: UserRole;
}

export interface GeoDistrict {
  id: string;
  divisionId: string;
  name: string;
  bnName: string;
  lat: string;
  lon: string;
  url: string;
  bbsCode: string;
}

export interface GeoUpazila {
  id: string;
  districtId: string;
  name: string;
  bnName: string;
  url: string;
  bbsCode: string;
  lat: string;
  lon: string;
}
