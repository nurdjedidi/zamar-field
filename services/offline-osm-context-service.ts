import { importDatabaseFromAssetAsync, openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

import type { GeoPoint, NearbyOsmContext, NearbyOsmFeature } from '@/types/field';

const OSM_CONTEXT_DATABASE_NAME = 'offline-osm-context-v1.db';
const OSM_CONTEXT_ASSET_ID = require('../assets/data/offline-osm-context.db');

type NearbyRow = {
  id: string;
  name: string;
  kind: string;
  latitude: number;
  longitude: number;
};

let databasePromise: Promise<SQLiteDatabase> | null = null;

function toRadians(value: number) {
  return (value * Math.PI) / 180;
}

function haversineDistanceKm(point: GeoPoint, candidate: Pick<NearbyRow, 'latitude' | 'longitude'>) {
  const lat1 = toRadians(point.latitude);
  const lon1 = toRadians(point.longitude);
  const lat2 = toRadians(candidate.latitude);
  const lon2 = toRadians(candidate.longitude);
  const dLat = lat2 - lat1;
  const dLon = lon2 - lon1;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function mapFeature(point: GeoPoint, row: NearbyRow | null): NearbyOsmFeature | null {
  if (!row) {
    return null;
  }

  return {
    id: row.id,
    name: row.name,
    kind: row.kind,
    latitude: row.latitude,
    longitude: row.longitude,
    distanceKm: haversineDistanceKm(point, row),
  };
}

async function getDatabaseAsync() {
  if (!databasePromise) {
    databasePromise = (async () => {
      await importDatabaseFromAssetAsync(OSM_CONTEXT_DATABASE_NAME, { assetId: OSM_CONTEXT_ASSET_ID });
      return openDatabaseAsync(OSM_CONTEXT_DATABASE_NAME);
    })();
  }

  return databasePromise;
}

async function findNearestFeature(
  db: SQLiteDatabase,
  tableName: 'settlements' | 'water_points' | 'health_facilities',
  point: GeoPoint
) {
  const radiiKm = [5, 10, 20, 40, 80, 160];
  const latitude = point.latitude;
  const longitude = point.longitude;
  const cosLatitude = Math.max(0.2, Math.cos(toRadians(latitude)));

  for (const radiusKm of radiiKm) {
    const latDelta = radiusKm / 111;
    const lonDelta = radiusKm / (111 * cosLatitude);
    const rows = await db.getAllAsync<NearbyRow>(
      `SELECT id, name, kind, latitude, longitude
       FROM ${tableName}
       WHERE latitude BETWEEN ? AND ?
         AND longitude BETWEEN ? AND ?
       ORDER BY ((latitude - ?) * (latitude - ?) + (longitude - ?) * (longitude - ?)) ASC
       LIMIT 50`,
      latitude - latDelta,
      latitude + latDelta,
      longitude - lonDelta,
      longitude + lonDelta,
      latitude,
      latitude,
      longitude,
      longitude
    );

    if (!rows.length) {
      continue;
    }

    return rows.reduce((best, row) => {
      if (!best) {
        return row;
      }

      return haversineDistanceKm(point, row) < haversineDistanceKm(point, best) ? row : best;
    }, null as NearbyRow | null);
  }

  return null;
}

export class OfflineOsmContextService {
  static async resolve(point: GeoPoint): Promise<NearbyOsmContext> {
    const db = await getDatabaseAsync();
    const [settlement, waterPoint, healthFacility] = await Promise.all([
      findNearestFeature(db, 'settlements', point),
      findNearestFeature(db, 'water_points', point),
      findNearestFeature(db, 'health_facilities', point),
    ]);

    return {
      settlement: mapFeature(point, settlement),
      waterPoint: mapFeature(point, waterPoint),
      healthFacility: mapFeature(point, healthFacility),
      resolvedAt: new Date().toISOString(),
    };
  }
}
