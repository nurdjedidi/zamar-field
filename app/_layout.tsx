import { ThemeProvider } from '@react-navigation/native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import 'react-native-reanimated';

import { Onboarding } from '@/components/onboarding';
import { navigationTheme } from '@/constants/theme';
import { AppProviders } from '@/providers/app-providers';
import { useSettings } from '@/providers/settings-provider';

export const unstable_settings = {
  anchor: '(tabs)',
};

function RootContent() {
  const { isReady, hasSeenOnboarding, setHasSeenOnboarding } = useSettings();

  if (!isReady) return null;

  if (!hasSeenOnboarding) {
    return <Onboarding onComplete={() => setHasSeenOnboarding(true)} />;
  }

  return (
    <Stack screenOptions={{ contentStyle: { backgroundColor: navigationTheme.colors.background } }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="modal" options={{ presentation: 'modal', title: 'Zamar Field' }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <AppProviders>
      <ThemeProvider value={navigationTheme}>
        <RootContent />
        <StatusBar style="light" />
      </ThemeProvider>
    </AppProviders>
  );
}
