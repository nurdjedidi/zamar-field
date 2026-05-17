import { createContext, useContext, useState } from 'react';

import type { DraftMedia } from '@/types/field';

type CaptureDraftContextValue = {
  draftMedia: DraftMedia[];
  addDraftMedia: (media: DraftMedia) => void;
  removeDraftMedia: (mediaId: string) => void;
  clearDraftMedia: () => void;
};

const CaptureDraftContext = createContext<CaptureDraftContextValue | null>(null);

export function CaptureDraftProvider({ children }: { children: React.ReactNode }) {
  const [draftMedia, setDraftMedia] = useState<DraftMedia[]>([]);

  return (
    <CaptureDraftContext.Provider
      value={{
        draftMedia,
        addDraftMedia: (media) => {
          setDraftMedia((current) => [media, ...current]);
        },
        removeDraftMedia: (mediaId) => {
          setDraftMedia((current) => current.filter((media) => media.id !== mediaId));
        },
        clearDraftMedia: () => {
          setDraftMedia([]);
        },
      }}>
      {children}
    </CaptureDraftContext.Provider>
  );
}

export function useCaptureDraft() {
  const context = useContext(CaptureDraftContext);
  if (!context) {
    throw new Error('useCaptureDraft must be used within CaptureDraftProvider');
  }

  return context;
}
