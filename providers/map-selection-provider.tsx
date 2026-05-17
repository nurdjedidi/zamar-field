import { createContext, useContext, useState } from 'react';

type FocusedCoordinates = [number, number] | null;

type MapSelectionState = {
  selectedRecordId: string | null;
  focusedCoordinates: FocusedCoordinates;
  isDetailPanelOpen: boolean;
};

type MapSelectionContextValue = MapSelectionState & {
  selectRecord: (recordId: string, coordinates: FocusedCoordinates) => void;
  clearSelection: () => void;
};

const MapSelectionContext = createContext<MapSelectionContextValue | null>(null);

export function MapSelectionProvider({ children }: { children: React.ReactNode }) {
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);
  const [focusedCoordinates, setFocusedCoordinates] = useState<FocusedCoordinates>(null);
  const [isDetailPanelOpen, setIsDetailPanelOpen] = useState(false);

  return (
    <MapSelectionContext.Provider
      value={{
        selectedRecordId,
        focusedCoordinates,
        isDetailPanelOpen,
        selectRecord: (recordId, coordinates) => {
          setSelectedRecordId(recordId);
          setFocusedCoordinates(coordinates);
          setIsDetailPanelOpen(true);
        },
        clearSelection: () => {
          setSelectedRecordId(null);
          setFocusedCoordinates(null);
          setIsDetailPanelOpen(false);
        },
      }}>
      {children}
    </MapSelectionContext.Provider>
  );
}

export function useMapSelection() {
  const context = useContext(MapSelectionContext);
  if (!context) {
    throw new Error('useMapSelection must be used within MapSelectionProvider');
  }

  return context;
}
