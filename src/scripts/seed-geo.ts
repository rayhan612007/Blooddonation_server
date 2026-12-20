import { existsSync, readFileSync, writeFileSync } from 'fs';
import path from 'path';
import type { GeoDistrict, GeoUpazila } from '../types/index.js';

type RawRow = Record<string, unknown>;

function readJsonFile(filePath: string): unknown {
  if (!existsSync(filePath)) return null;
  try {
    return JSON.parse(readFileSync(filePath, 'utf8')) as unknown;
  } catch {
    return null;
  }
}

function extractRows(raw: unknown, tableName: string): RawRow[] {
  if (!Array.isArray(raw)) return [];

  const table = raw.find(
    (item): item is RawRow =>
      Boolean(item) &&
      typeof item === 'object' &&
      (item as RawRow).type === 'table' &&
      (item as RawRow).name === tableName
  );

  if (table && Array.isArray(table.data)) {
    return table.data.filter((row): row is RawRow => Boolean(row) && typeof row === 'object');
  }

  return raw.filter((row): row is RawRow => Boolean(row) && typeof row === 'object');
}

function text(row: RawRow, key: string): string {
  const value = row[key];
  return typeof value === 'string' ? value.trim() : value === undefined || value === null ? '' : String(value).trim();
}

function normalizeDistricts(rows: RawRow[]): GeoDistrict[] {
  return rows
    .filter((row) => text(row, 'id') && text(row, 'name'))
    .map((row) => ({
      id: text(row, 'id'),
      divisionId: text(row, 'division_id'),
      name: text(row, 'name'),
      bnName: text(row, 'bn_name'),
      lat: text(row, 'lat'),
      lon: text(row, 'lon'),
      url: text(row, 'url'),
      bbsCode: text(row, 'bbs_code'),
    }));
}

function normalizeUpazilas(rows: RawRow[]): GeoUpazila[] {
  return rows
    .filter((row) => text(row, 'id') && text(row, 'district_id') && text(row, 'name'))
    .map((row) => ({
      id: text(row, 'id'),
      districtId: text(row, 'district_id'),
      name: text(row, 'name'),
      bnName: text(row, 'bn_name'),
      url: text(row, 'url'),
      bbsCode: text(row, 'bbs_code'),
      lat: text(row, 'lat'),
      lon: text(row, 'lon'),
    }));
}

function writeNormalized(filePath: string, value: unknown): void {
  writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

const dataDir = path.resolve(process.cwd(), 'src', 'data');
const sourceDir = path.resolve(process.cwd(), '..', 'client', 'src', 'data');
const districtsPath = path.join(dataDir, 'districts.json');
const upazilasPath = path.join(dataDir, 'upazilas.json');

const rawDistricts = readJsonFile(path.join(sourceDir, 'districts.json'));
const rawUpazilas = readJsonFile(path.join(sourceDir, 'upazilas.json'));

if (rawDistricts !== null && rawUpazilas !== null) {
  const districts = normalizeDistricts(extractRows(rawDistricts, 'districts'));
  const upazilas = normalizeUpazilas(extractRows(rawUpazilas, 'upazilas'));
  writeNormalized(districtsPath, districts);
  writeNormalized(upazilasPath, upazilas);
  console.log(`Seeded ${districts.length} districts and ${upazilas.length} upazilas.`);
} else {
  console.log('Source geo data not found; existing normalized files were kept.');
}
