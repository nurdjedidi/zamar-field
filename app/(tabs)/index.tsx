import { Alert, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, FAB, Surface, Text } from 'react-native-paper';

import { FieldMap } from '@/components/field-map';
import { RecordCard } from '@/components/record-card';
import { Colors } from '@/constants/theme';
import { useFieldData } from '@/providers/field-data-provider';
import { useMapSelection } from '@/providers/map-selection-provider';
import type { FieldRecord } from '@/types/field';

export default function MapScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { records, getRecord, removeRecord } = useFieldData();
  const { selectedRecordId, focusedCoordinates, isDetailPanelOpen, selectRecord, clearSelection } =
    useMapSelection();
  const selectedRecord = selectedRecordId ? getRecord(selectedRecordId) : null;
  const panelBottom = 104 + Math.max(insets.bottom, 10);

  async function confirmDelete(record: FieldRecord) {
    Alert.alert('Delete Record', 'This will permanently remove the record and its local media.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await removeRecord(
            record.id,
            record.media.map((media) => media.uri)
          );
          clearSelection();
        },
      },
    ]);
  }

  return (
    <View style={styles.screen}>
      <FieldMap
        style={StyleSheet.absoluteFill}
        records={records}
        selectedRecordId={selectedRecordId}
        focusedCoordinates={focusedCoordinates}
        onSelectRecord={(record) => {
          if (!record.location) {
            return;
          }

          selectRecord(record.id, [record.location.longitude, record.location.latitude]);
        }}
      />

      <View style={[styles.topOverlay, { paddingTop: insets.top + 12 }]}>
        <Surface style={styles.headerPill} elevation={0}>
          <Text variant="titleMedium" style={styles.headerTitle}>
            Zamar Field
          </Text>
        </Surface>
      </View>

      {isDetailPanelOpen && selectedRecord && (
        <Surface style={[styles.detailPanel, { bottom: panelBottom }]} elevation={0}>
          <View style={styles.detailHeader}>
            <View style={styles.detailTitleWrap}>
              <Text variant="labelLarge" style={styles.detailKicker}>
                Selected point
              </Text>
              <Text variant="titleLarge" style={{ color: '#ffffff' }}>Field detail</Text>
            </View>
            <Button compact onPress={clearSelection}>
              Close
            </Button>
          </View>

          <RecordCard
            record={selectedRecord}
            onEdit={() => router.push({ pathname: '/collect', params: { id: selectedRecord.id } })}
            onDelete={confirmDelete}
          />
        </Surface>
      )}

      {!isDetailPanelOpen ? (
        <FAB
          icon="plus"
          style={styles.fab}
          onPress={() => router.push('/collect')}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  detailHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  detailKicker: {
    color: '#67e8f9',
    fontWeight: '900',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  detailPanel: {
    backgroundColor: 'rgba(9, 15, 28, 0.92)',
    borderColor: 'rgba(103, 232, 249, 0.15)',
    borderRadius: 32,
    borderWidth: 1,
    left: 12,
    padding: 20,
    position: 'absolute',
    right: 12,
  },
  detailTitleWrap: {
    gap: 4,
  },
  fab: {
    bottom: 24,
    backgroundColor: '#67e8f9',
    position: 'absolute',
    right: 16,
    borderRadius: 18,
  },
  headerPill: {
    backgroundColor: 'rgba(5, 8, 14, 0.85)',
    borderColor: 'rgba(103, 232, 249, 0.2)',
    borderRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  headerTitle: {
    color: '#67e8f9',
    fontWeight: '900',
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  screen: {
    backgroundColor: '#04070d',
    flex: 1,
  },
  topOverlay: {
    alignItems: 'center',
    left: 0,
    position: 'absolute',
    right: 0,
    zIndex: 10,
  },
});
