import { PropsWithChildren } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { PaperProvider } from 'react-native-paper';
import { SQLiteProvider } from 'expo-sqlite';

import { paperTheme } from '@/constants/theme';
import { DATABASE_NAME, migrateDbIfNeeded } from '@/data/database';
import { CaptureDraftProvider } from '@/providers/capture-draft-provider';
import { FieldDataProvider } from '@/providers/field-data-provider';
import { MapSelectionProvider } from '@/providers/map-selection-provider';
import { SettingsProvider } from '@/providers/settings-provider';

export function AppProviders({ children }: PropsWithChildren) {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <PaperProvider theme={paperTheme}>
          <SQLiteProvider databaseName={DATABASE_NAME} onInit={migrateDbIfNeeded}>
            <SettingsProvider>
              <FieldDataProvider>
                <CaptureDraftProvider>
                  <MapSelectionProvider>{children}</MapSelectionProvider>
                </CaptureDraftProvider>
              </FieldDataProvider>
            </SettingsProvider>
          </SQLiteProvider>
        </PaperProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
