import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Card, Text } from 'react-native-paper';

export default function ModalScreen() {
  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <Card mode="contained" style={styles.card}>
        <Card.Content style={styles.content}>
          <Text variant="headlineSmall">Zamar Field</Text>
          <Text variant="bodyMedium" style={styles.text}>
            L’app est prête pour un usage offline-first avec stockage SQLite, caméra, GPS et
            intégration MapLibre côté build natif.
          </Text>
          <Text variant="bodyMedium" style={styles.text}>
            Pour voir la carte réelle, utilise un dev build Android ou iOS après `expo run:android`
            ou `expo run:ios`.
          </Text>
        </Card.Content>
      </Card>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 24,
  },
  container: {
    backgroundColor: '#060b16',
    flex: 1,
    padding: 20,
  },
  content: {
    gap: 12,
  },
  text: {
    color: '#93a3bf',
  },
});
