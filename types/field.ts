export type FieldRecordStatus = 'draft' | 'ready' | 'local-only';
export type FieldMediaType = 'photo' | 'video' | 'audio';
export type FieldCategory =
  | 'assessment'
  | 'distribution'
  | 'protection'
  | 'health'
  | 'logistics'
  | 'other';

export interface GeoPoint {
  latitude: number;
  longitude: number;
  accuracy: number | null;
}

export interface FieldAdminContext {
  iso3: string;
  admin0Name: string | null;
  admin1Name: string | null;
  admin2Name: string | null;
  admin0Distance?: number | null;
  admin1Distance?: number | null;
  admin2Distance?: number | null;
  resolvedAt: string;
}

export interface NearbyOsmFeature {
  id: string;
  name: string;
  kind: string;
  latitude: number;
  longitude: number;
  distanceKm: number;
}

export interface NearbyOsmContext {
  settlement: NearbyOsmFeature | null;
  waterPoint: NearbyOsmFeature | null;
  healthFacility: NearbyOsmFeature | null;
  resolvedAt: string;
}

export interface FieldMedia {
  id: string;
  recordId: string;
  type: FieldMediaType;
  uri: string;
  mimeType: string | null;
  width: number | null;
  height: number | null;
  durationMs: number | null;
  createdAt: string;
}

export interface DraftMedia {
  id: string;
  type: FieldMediaType;
  uri: string;
  mimeType: string | null;
  width: number | null;
  height: number | null;
  durationMs: number | null;
  createdAt: string;
}

export interface FieldRecord {
  id: string;
  createdAt: string;
  updatedAt: string;
  title: string;
  category: FieldCategory;
  notes: string;
  status: FieldRecordStatus;
  location: GeoPoint | null;
  adminContext: FieldAdminContext | null;
  media: FieldMedia[];
}

export interface InterviewDraft {
  id: string;
  recordId: string | null;
  mode: 'audio' | 'audio-video';
  transcript: string | null;
  createdAt: string;
}

export interface FieldRecordInput {
  title: string;
  category: FieldCategory;
  notes: string;
  status?: FieldRecordStatus;
  location: GeoPoint | null;
  adminContext?: FieldAdminContext | null;
  media?: DraftMedia[];
}

export interface FieldRecordPatch {
  title?: string;
  category?: FieldCategory;
  notes?: string;
  status?: FieldRecordStatus;
  location?: GeoPoint | null;
  adminContext?: FieldAdminContext | null;
}
