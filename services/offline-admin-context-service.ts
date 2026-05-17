import type { FieldAdminContext, GeoPoint } from '@/types/field';

type LiteArea = {
  shapeId: string;
  name: string;
  iso3: string;
  shapeType: 'ADM0' | 'ADM1' | 'ADM2';
  adminLevel: number;
  bbox: [number, number, number, number];
  center: [number, number];
};

type LiteDataset = {
  version: number;
  generatedFrom: string;
  layers: {
    adm0: LiteArea[];
    adm1: LiteArea[];
    adm2: LiteArea[];
  };
};

const ADMIN_CONTEXT_DATA = require('../assets/data/admin-context-lite.json') as LiteDataset;

function bboxContains(area: LiteArea, point: GeoPoint) {
  const [minX, minY, maxX, maxY] = area.bbox;
  return (
    point.longitude >= minX &&
    point.longitude <= maxX &&
    point.latitude >= minY &&
    point.latitude <= maxY
  );
}

function squaredDistance(area: LiteArea, point: GeoPoint) {
  const [centerX, centerY] = area.center;
  const dx = centerX - point.longitude;
  const dy = centerY - point.latitude;
  return dx * dx + dy * dy;
}

function pickBestArea(areas: LiteArea[], point: GeoPoint) {
  const containing = areas.filter((area) => bboxContains(area, point));
  if (!containing.length) {
    return null;
  }

  return containing.reduce((best, area) => {
    if (!best) {
      return area;
    }

    return squaredDistance(area, point) < squaredDistance(best, point) ? area : best;
  }, null as LiteArea | null);
}

function getHaversineDistance(p1: GeoPoint, center: [number, number]): number {
  const R = 6371; // Radius of the Earth in km
  const dLat = ((center[1] - p1.latitude) * Math.PI) / 180;
  const dLon = ((center[0] - p1.longitude) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((p1.latitude * Math.PI) / 180) *
      Math.cos((center[1] * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export class OfflineAdminContextService {
  static resolve(point: GeoPoint): FieldAdminContext | null {
    const adm0 = pickBestArea(ADMIN_CONTEXT_DATA.layers.adm0, point);
    if (!adm0) {
      return null;
    }

    const adm1 = pickBestArea(
      ADMIN_CONTEXT_DATA.layers.adm1.filter((area) => area.iso3 === adm0.iso3),
      point
    );
    const adm2 = pickBestArea(
      ADMIN_CONTEXT_DATA.layers.adm2.filter((area) => area.iso3 === adm0.iso3),
      point
    );

    return {
      iso3: adm0.iso3,
      admin0Name: adm0.name,
      admin1Name: adm1?.name ?? null,
      admin2Name: adm2?.name ?? null,
      admin0Distance: getHaversineDistance(point, adm0.center),
      admin1Distance: adm1 ? getHaversineDistance(point, adm1.center) : null,
      admin2Distance: adm2 ? getHaversineDistance(point, adm2.center) : null,
      resolvedAt: new Date().toISOString(),
    };
  }

  static getCoverageSummary() {
    return {
      adm0Count: ADMIN_CONTEXT_DATA.layers.adm0.length,
      adm1Count: ADMIN_CONTEXT_DATA.layers.adm1.length,
      adm2Count: ADMIN_CONTEXT_DATA.layers.adm2.length,
    };
  }
}
