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
