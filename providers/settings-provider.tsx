import { createContext, useContext, useEffect, useState } from 'react';
import { useSQLiteContext } from 'expo-sqlite';

import { SettingsRepository } from '@/data/settings-repository';

type SettingsContextValue = {
  isReady: boolean;
  hasSeenOnboarding: boolean;
  setHasSeenOnboarding: (value: boolean) => Promise<void>;
};

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const db = useSQLiteContext();
  const [hasSeenOnboarding, setHasSeenOnboardingState] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const repository = new SettingsRepository(db);

  useEffect(() => {
    async function loadSettings() {
      try {
        const value = await repository.get('hasSeenOnboarding', false);
        setHasSeenOnboardingState(value);
      } finally {
        setIsReady(true);
      }
    }
    loadSettings();
  }, []);

  async function setHasSeenOnboarding(value: boolean) {
    setHasSeenOnboardingState(value);
    await repository.set('hasSeenOnboarding', value);
  }

  return (
    <SettingsContext.Provider value={{ isReady, hasSeenOnboarding, setHasSeenOnboarding }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const context = useContext(SettingsContext);
  if (!context) {
    throw new Error('useSettings must be used within SettingsProvider');
  }
  return context;
}
