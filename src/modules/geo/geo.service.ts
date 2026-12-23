import districtData from '../../data/districts.json' with { type: 'json' };
import upazilaData from '../../data/upazilas.json' with { type: 'json' };
import type { GeoDistrict, GeoUpazila } from '../../types/index.js';

const districts: GeoDistrict[] = Array.isArray(districtData)
  ? (districtData as unknown as GeoDistrict[])
  : [];
const upazilas: GeoUpazila[] = Array.isArray(upazilaData)
  ? (upazilaData as unknown as GeoUpazila[])
  : [];

function normalized(value: string | undefined): string {
  return (value ?? '').trim().toLowerCase();
}

export function listDistricts(search?: string): GeoDistrict[] {
  const term = normalized(search);
  if (!term) return districts;
  return districts.filter(
    (district) =>
      normalized(district.name).includes(term) || normalized(district.bnName).includes(term)
  );
}

export function listUpazilas(filters: {
  districtId?: string;
  districtName?: string;
}): GeoUpazila[] {
  if (filters.districtId) {
    return upazilas.filter((upazila) => upazila.districtId === filters.districtId);
  }

  if (filters.districtName) {
    const name = normalized(filters.districtName);
    const district = districts.find(
      (item) => normalized(item.name) === name || normalized(item.bnName) === name
    );
    if (!district) return [];
    return upazilas.filter((upazila) => upazila.districtId === district.id);
  }

  return upazilas;
}

export function listUpazilasByDistrictId(districtId: string): GeoUpazila[] {
  return upazilas.filter((upazila) => upazila.districtId === districtId);
}
