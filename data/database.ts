import { type SQLiteDatabase } from 'expo-sqlite';

export const DATABASE_NAME = 'zamar-field.db';

export async function migrateDbIfNeeded(db: SQLiteDatabase) {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS field_records (
      id TEXT PRIMARY KEY NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      notes TEXT NOT NULL,
      latitude REAL,
      longitude REAL,
      accuracy REAL,
      admin_iso3 TEXT,
      admin0_name TEXT,
      admin1_name TEXT,
      admin2_name TEXT,
      admin_resolved_at TEXT,
      status TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS field_media (
      id TEXT PRIMARY KEY NOT NULL,
      record_id TEXT NOT NULL,
      type TEXT NOT NULL,
      uri TEXT NOT NULL,
      mime_type TEXT,
      width INTEGER,
      height INTEGER,
      duration_ms INTEGER,
      created_at TEXT NOT NULL,
      FOREIGN KEY(record_id) REFERENCES field_records(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS interview_drafts (
      id TEXT PRIMARY KEY NOT NULL,
      record_id TEXT,
      mode TEXT NOT NULL,
      transcript TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY(record_id) REFERENCES field_records(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );
  `);

  await db.execAsync(`
    ALTER TABLE field_records ADD COLUMN admin_iso3 TEXT;
  `).catch(() => {});
  await db.execAsync(`
    ALTER TABLE field_records ADD COLUMN admin0_name TEXT;
  `).catch(() => {});
  await db.execAsync(`
    ALTER TABLE field_records ADD COLUMN admin1_name TEXT;
  `).catch(() => {});
  await db.execAsync(`
    ALTER TABLE field_records ADD COLUMN admin2_name TEXT;
  `).catch(() => {});
  await db.execAsync(`
    ALTER TABLE field_records ADD COLUMN admin_resolved_at TEXT;
  `).catch(() => {});
}
