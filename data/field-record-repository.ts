import { type SQLiteDatabase } from 'expo-sqlite';

import { createId } from '@/lib/ids';
import type {
  DraftMedia,
  FieldAdminContext,
  FieldCategory,
  FieldMedia,
  FieldRecord,
  FieldRecordInput,
  FieldRecordPatch,
  FieldRecordStatus,
  GeoPoint,
} from '@/types/field';

type FieldRecordRow = {
  id: string;
  created_at: string;
  updated_at: string;
  title: string;
  category: FieldCategory;
  notes: string;
  latitude: number | null;
  longitude: number | null;
  accuracy: number | null;
  admin_iso3: string | null;
  admin0_name: string | null;
  admin1_name: string | null;
  admin2_name: string | null;
  admin_resolved_at: string | null;
  status: FieldRecordStatus;
};

type FieldMediaRow = {
  id: string;
  record_id: string;
  type: FieldMedia['type'];
  uri: string;
  mime_type: string | null;
  width: number | null;
  height: number | null;
  duration_ms: number | null;
  created_at: string;
};

function mapLocation(row: Pick<FieldRecordRow, 'latitude' | 'longitude' | 'accuracy'>): GeoPoint | null {
  if (row.latitude == null || row.longitude == null) {
    return null;
  }

  return {
    latitude: row.latitude,
    longitude: row.longitude,
    accuracy: row.accuracy,
  };
}

function mapMedia(row: FieldMediaRow): FieldMedia {
  return {
    id: row.id,
    recordId: row.record_id,
    type: row.type,
    uri: row.uri,
    mimeType: row.mime_type,
    width: row.width,
    height: row.height,
    durationMs: row.duration_ms,
    createdAt: row.created_at,
  };
}

function mapAdminContext(
  row: Pick<
    FieldRecordRow,
    'admin_iso3' | 'admin0_name' | 'admin1_name' | 'admin2_name' | 'admin_resolved_at'
  >
): FieldAdminContext | null {
  if (!row.admin_iso3 && !row.admin0_name && !row.admin1_name && !row.admin2_name) {
    return null;
  }

  return {
    iso3: row.admin_iso3 ?? '',
    admin0Name: row.admin0_name,
    admin1Name: row.admin1_name,
    admin2Name: row.admin2_name,
    resolvedAt: row.admin_resolved_at ?? new Date(0).toISOString(),
  };
}

function mapRecord(row: FieldRecordRow, media: FieldMedia[]): FieldRecord {
  return {
    id: row.id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    title: row.title,
    category: row.category,
    notes: row.notes,
    status: row.status,
    location: mapLocation(row),
    adminContext: mapAdminContext(row),
    media,
  };
}

export class FieldRecordRepository {
  constructor(private db: SQLiteDatabase) {}

  async list() {
    const rows = await this.db.getAllAsync<FieldRecordRow>(
      'SELECT * FROM field_records ORDER BY updated_at DESC'
    );
    const mediaRows = await this.db.getAllAsync<FieldMediaRow>(
      'SELECT * FROM field_media ORDER BY created_at DESC'
    );

    return rows.map((row) =>
      mapRecord(
        row,
        mediaRows.filter((media) => media.record_id === row.id).map(mapMedia)
      )
    );
  }

  async getById(id: string) {
    const rows = await this.db.getAllAsync<FieldRecordRow>('SELECT * FROM field_records WHERE id = ?', id);
    if (!rows.length) {
      return null;
    }

    const mediaRows = await this.db.getAllAsync<FieldMediaRow>(
      'SELECT * FROM field_media WHERE record_id = ? ORDER BY created_at DESC',
      id
    );

    return mapRecord(rows[0], mediaRows.map(mapMedia));
  }

  async create(input: FieldRecordInput) {
    const now = new Date().toISOString();
    const id = createId('record');

    await this.db.runAsync(
      `INSERT INTO field_records (
        id, created_at, updated_at, title, category, notes, latitude, longitude, accuracy,
        admin_iso3, admin0_name, admin1_name, admin2_name, admin_resolved_at, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      now,
      now,
      input.title,
      input.category,
      input.notes,
      input.location?.latitude ?? null,
      input.location?.longitude ?? null,
      input.location?.accuracy ?? null,
      input.adminContext?.iso3 ?? null,
      input.adminContext?.admin0Name ?? null,
      input.adminContext?.admin1Name ?? null,
      input.adminContext?.admin2Name ?? null,
      input.adminContext?.resolvedAt ?? null,
      input.status ?? 'local-only'
    );

    for (const media of input.media ?? []) {
      await this.attachMedia(id, media);
    }

    return this.getById(id);
  }

  async update(id: string, patch: FieldRecordPatch) {
    const existing = await this.getById(id);
    if (!existing) {
      throw new Error('Record not found');
    }

    const nextLocation = patch.location === undefined ? existing.location : patch.location;
    const nextAdminContext = patch.adminContext === undefined ? existing.adminContext : patch.adminContext;
    const nextUpdatedAt = new Date().toISOString();

    await this.db.runAsync(
      `UPDATE field_records
       SET updated_at = ?, title = ?, category = ?, notes = ?, latitude = ?, longitude = ?, accuracy = ?,
           admin_iso3 = ?, admin0_name = ?, admin1_name = ?, admin2_name = ?, admin_resolved_at = ?, status = ?
       WHERE id = ?`,
      nextUpdatedAt,
      patch.title ?? existing.title,
      patch.category ?? existing.category,
      patch.notes ?? existing.notes,
      nextLocation?.latitude ?? null,
      nextLocation?.longitude ?? null,
      nextLocation?.accuracy ?? null,
      nextAdminContext?.iso3 ?? null,
      nextAdminContext?.admin0Name ?? null,
      nextAdminContext?.admin1Name ?? null,
      nextAdminContext?.admin2Name ?? null,
      nextAdminContext?.resolvedAt ?? null,
      patch.status ?? existing.status,
      id
    );

    return this.getById(id);
  }

  async remove(id: string) {
    await this.db.runAsync('DELETE FROM field_records WHERE id = ?', id);
  }

  async attachMedia(recordId: string, mediaInput: DraftMedia) {
    const mediaId = createId('media');
    await this.db.runAsync(
      `INSERT INTO field_media (
        id, record_id, type, uri, mime_type, width, height, duration_ms, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      mediaId,
      recordId,
      mediaInput.type,
      mediaInput.uri,
      mediaInput.mimeType,
      mediaInput.width,
      mediaInput.height,
      mediaInput.durationMs,
      mediaInput.createdAt
    );

    return mediaId;
  }

  async removeMedia(mediaId: string) {
    await this.db.runAsync('DELETE FROM field_media WHERE id = ?', mediaId);
  }
}
