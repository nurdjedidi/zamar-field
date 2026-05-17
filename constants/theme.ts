import { DarkTheme as NavigationDarkTheme, type Theme } from '@react-navigation/native';
import { MD3DarkTheme, configureFonts, type MD3Theme } from 'react-native-paper';
import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#f6f8ff',
    background: '#060b16',
    surface: '#10182a',
    surfaceVariant: '#16233b',
    tint: '#67e8f9',
    accent: '#8ab4ff',
    icon: '#8ea3c6',
    tabIconDefault: '#567090',
    tabIconSelected: '#67e8f9',
    border: '#20304d',
    danger: '#ff8a80',
    success: '#5ce1a5',
  },
  dark: {
    text: '#f6f8ff',
    background: '#060b16',
    surface: '#10182a',
    surfaceVariant: '#16233b',
    tint: '#67e8f9',
    accent: '#8ab4ff',
    icon: '#8ea3c6',
    tabIconDefault: '#567090',
    tabIconSelected: '#67e8f9',
    border: '#20304d',
    danger: '#ff8a80',
    success: '#5ce1a5',
  },
};

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'sans-serif',
    serif: 'serif',
    rounded: 'sans-serif-medium',
    mono: 'monospace',
  },
  web: {
    sans: "'Avenir Next', 'Segoe UI', sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded: "'Trebuchet MS', 'Segoe UI', sans-serif",
    mono: "'SFMono-Regular', Consolas, monospace",
  },
});

export const paperTheme: MD3Theme = {
  ...MD3DarkTheme,
  colors: {
    ...MD3DarkTheme.colors,
    primary: Colors.dark.tint,
    onPrimary: '#021018',
    secondary: Colors.dark.accent,
    background: Colors.dark.background,
    surface: Colors.dark.surface,
    surfaceVariant: Colors.dark.surfaceVariant,
    outline: Colors.dark.border,
    error: Colors.dark.danger,
    onSurface: Colors.dark.text,
    onSurfaceVariant: '#91a0bb',
  },
  fonts: configureFonts({
    config: {
      displayLarge: { fontFamily: Fonts.rounded, letterSpacing: -0.6 },
      displayMedium: { fontFamily: Fonts.rounded, letterSpacing: -0.4 },
      displaySmall: { fontFamily: Fonts.rounded },
      headlineLarge: { fontFamily: Fonts.rounded },
      headlineMedium: { fontFamily: Fonts.rounded },
      headlineSmall: { fontFamily: Fonts.rounded },
      titleLarge: { fontFamily: Fonts.sans },
      titleMedium: { fontFamily: Fonts.sans },
      titleSmall: { fontFamily: Fonts.sans },
      bodyLarge: { fontFamily: Fonts.sans },
      bodyMedium: { fontFamily: Fonts.sans },
      bodySmall: { fontFamily: Fonts.sans },
      labelLarge: { fontFamily: Fonts.sans },
      labelMedium: { fontFamily: Fonts.sans },
      labelSmall: { fontFamily: Fonts.sans },
    },
  }),
};

export const navigationTheme: Theme = {
  ...NavigationDarkTheme,
  colors: {
    ...NavigationDarkTheme.colors,
    primary: Colors.dark.tint,
    background: Colors.dark.background,
    card: Colors.dark.surface,
    text: Colors.dark.text,
    border: Colors.dark.border,
    notification: Colors.dark.accent,
  },
};
