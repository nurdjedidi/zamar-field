import { PropsWithChildren } from 'react';
import { ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from 'react-native-paper';

import { Colors } from '@/constants/theme';

type ScreenShellProps = PropsWithChildren<{
  title: string;
  subtitle: string;
  scrollable?: boolean;
  contentStyle?: ViewStyle;
}>;

export function ScreenShell({
  title,
  subtitle,
  children,
  scrollable = true,
  contentStyle,
}: ScreenShellProps) {
  const content = <View style={[styles.content, contentStyle]}>{children}</View>;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <Text variant="headlineMedium">{title}</Text>
        <Text variant="bodyMedium" style={styles.subtitle}>
          {subtitle}
        </Text>
      </View>

      {scrollable ? (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}>
          {content}
        </ScrollView>
      ) : (
        content
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: {
    flex: 1,
    gap: 18,
    paddingBottom: 28,
    paddingHorizontal: 20,
  },
  header: {
    gap: 8,
    paddingBottom: 18,
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  safeArea: {
    backgroundColor: '#060b16',
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 32,
  },
  subtitle: {
    color: '#91a0bb',
  },
});
