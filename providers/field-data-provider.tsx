import { createContext, useContext, useEffect, useState } from 'react';
import { useSQLiteContext } from 'expo-sqlite';

import { FieldRecordRepository } from '@/data/field-record-repository';
import { MediaService } from '@/services/media-service';
import type { DraftMedia, FieldRecord, FieldRecordInput, FieldRecordPatch } from '@/types/field';

type FieldDataContextValue = {
  isReady: boolean;
  isSaving: boolean;
  records: FieldRecord[];
  error: string | null;
  refreshRecords: () => Promise<void>;
  getRecord: (id: string) => FieldRecord | null;
  createRecord: (input: FieldRecordInput) => Promise<FieldRecord | null>;
  updateRecord: (
    id: string,
    patch: FieldRecordPatch,
    options?: {
      newMedia?: DraftMedia[];
      removedMediaIds?: string[];
      removedMediaUris?: string[];
    }
  ) => Promise<FieldRecord | null>;
  removeRecord: (id: string, mediaUris?: string[]) => Promise<void>;
};

const FieldDataContext = createContext<FieldDataContextValue | null>(null);

export function FieldDataProvider({ children }: { children: React.ReactNode }) {
  const db = useSQLiteContext();
  const [records, setRecords] = useState<FieldRecord[]>([]);
  const [isReady, setIsReady] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const repository = new FieldRecordRepository(db);

  async function refreshRecords() {
    try {
      const nextRecords = await repository.list();
      setRecords(nextRecords);
      setError(null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load field records.');
    } finally {
      setIsReady(true);
    }
  }

  useEffect(() => {
    refreshRecords();
  }, []);

  async function createRecord(input: FieldRecordInput) {
    setIsSaving(true);

    try {
      const record = await repository.create(input);
      await refreshRecords();
      setError(null);
      return record;
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save record.');
      return null;
    } finally {
      setIsSaving(false);
    }
  }

  async function updateRecord(
    id: string,
    patch: FieldRecordPatch,
    options?: {
      newMedia?: DraftMedia[];
      removedMediaIds?: string[];
      removedMediaUris?: string[];
    }
  ) {
    setIsSaving(true);

    try {
      await repository.update(id, patch);

      for (const mediaId of options?.removedMediaIds ?? []) {
        await repository.removeMedia(mediaId);
      }

      for (const mediaUri of options?.removedMediaUris ?? []) {
        await MediaService.removeMedia(mediaUri);
      }

      for (const media of options?.newMedia ?? []) {
        await repository.attachMedia(id, media);
      }

      const record = await repository.getById(id);
      await refreshRecords();
      setError(null);
      return record;
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to update record.');
      return null;
    } finally {
      setIsSaving(false);
    }
  }

  async function removeRecord(id: string, mediaUris: string[] = []) {
    setIsSaving(true);

    try {
      for (const mediaUri of mediaUris) {
        await MediaService.removeMedia(mediaUri);
      }

      await repository.remove(id);
      await refreshRecords();
      setError(null);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to delete record.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <FieldDataContext.Provider
      value={{
        isReady,
        isSaving,
        records,
        error,
        refreshRecords,
        getRecord: (id) => records.find((record) => record.id === id) ?? null,
        createRecord,
        updateRecord,
        removeRecord,
      }}>
      {children}
    </FieldDataContext.Provider>
  );
}

export function useFieldData() {
  const context = useContext(FieldDataContext);
  if (!context) {
    throw new Error('useFieldData must be used within FieldDataProvider');
  }

  return context;
}
