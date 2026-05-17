import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View, TouchableOpacity } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import {
  Button,
  Card,
  Chip,
  Snackbar,
  Text,
  TextInput,
} from 'react-native-paper';

import { MediaStrip } from '@/components/media-strip';
import { RecordCard } from '@/components/record-card';
import { ScreenShell } from '@/components/screen-shell';
import { useCaptureDraft } from '@/providers/capture-draft-provider';
import { useFieldData } from '@/providers/field-data-provider';
import { useMapSelection } from '@/providers/map-selection-provider';
import { ExportService } from '@/services/export-service';
import { LocationService } from '@/services/location-service';
import { OfflineAdminContextService } from '@/services/offline-admin-context-service';
import { OfflineOsmContextService } from '@/services/offline-osm-context-service';
import type { FieldAdminContext, FieldCategory, FieldMedia, GeoPoint, NearbyOsmContext } from '@/types/field';

const categoryOptions: { label: string; value: FieldCategory; icon: string; color: string }[] = [
  { label: 'Assessment', value: 'assessment', icon: 'clipboard-text-search-outline', color: '#67e8f9' },
  { label: 'Distribution', value: 'distribution', icon: 'package-variant-closed', color: '#fbbf24' },
  { label: 'Protection', value: 'protection', icon: 'shield-check-outline', color: '#f472b6' },
  { label: 'Health', value: 'health', icon: 'heart-pulse', color: '#4ade80' },
  { label: 'Logistics', value: 'logistics', icon: 'truck-delivery-outline', color: '#94a3b8' },
  { label: 'Other', value: 'other', icon: 'dots-horizontal-circle-outline', color: '#c084fc' },
];

export default function CollectScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const { records, getRecord, createRecord, updateRecord, removeRecord, isSaving, error } = useFieldData();
  const { draftMedia, removeDraftMedia, clearDraftMedia } = useCaptureDraft();
  const { selectRecord } = useMapSelection();
  const editingRecord = id ? getRecord(id) : null;
  const adminCoverage = OfflineAdminContextService.getCoverageSummary();

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<FieldCategory>('assessment');
  const [notes, setNotes] = useState('');
  const [location, setLocation] = useState<GeoPoint | null>(null);
  const [adminContext, setAdminContext] = useState<FieldAdminContext | null>(null);
  const [nearbyOsm, setNearbyOsm] = useState<NearbyOsmContext | null>(null);
  const [isNearbyLoading, setIsNearbyLoading] = useState(false);
  const [locationMessage, setLocationMessage] = useState('Location pending.');
  const [removedExistingMedia, setRemovedExistingMedia] = useState<FieldMedia[]>([]);
  const [snackbarVisible, setSnackbarVisible] = useState(false);

  useEffect(() => {
    if (editingRecord) {
      const resolvedAdminContext = editingRecord.location
        ? OfflineAdminContextService.resolve(editingRecord.location)
        : null;

      setTitle(editingRecord.title);
      setCategory(editingRecord.category);
      setNotes(editingRecord.notes);
      setLocation(editingRecord.location);
      setAdminContext(resolvedAdminContext);
      setLocationMessage(
        editingRecord.location
          ? 'Location already saved.'
          : 'No GPS position on this record.'
      );
      return;
    }

    setTitle('');
    setCategory('assessment');
    setNotes('');
    setAdminContext(null);
    setNearbyOsm(null);
    setRemovedExistingMedia([]);
    void hydrateLocation();
  }, [editingRecord]);

  useEffect(() => {
    if (error) {
      setSnackbarVisible(true);
    }
  }, [error]);

  useEffect(() => {
    let isMounted = true;

    async function loadNearbyContext() {
      if (!location || !adminContext) {
        setNearbyOsm(null);
        setIsNearbyLoading(false);
        return;
      }

      try {
        setIsNearbyLoading(true);
        const resolved = await OfflineOsmContextService.resolve(location);
        if (isMounted) {
          setNearbyOsm(resolved);
        }
      } catch {
        if (isMounted) {
          setNearbyOsm(null);
        }
      } finally {
        if (isMounted) {
          setIsNearbyLoading(false);
        }
      }
    }

    void loadNearbyContext();

    return () => {
      isMounted = false;
    };
  }, [location, adminContext]);

  async function hydrateLocation() {
    try {
      setLocationMessage('Retrieving GPS...');
      const nextLocation = await LocationService.getCurrentPosition();
      setLocation(nextLocation);
      setAdminContext(nextLocation ? OfflineAdminContextService.resolve(nextLocation) : null);
      setLocationMessage(
        nextLocation
          ? 'GPS fixed successfully.'
          : 'Low GPS signal or unavailable.'
      );
    } catch {
      setLocation(null);
      setAdminContext(null);
      setNearbyOsm(null);
      setLocationMessage('GPS reading error.');
    }
  }

  async function handleSave() {
    if (!title.trim()) {
      Alert.alert('Title required', 'Please give this collection point a name.');
      return;
    }

    const resolvedAdminContext = location ? OfflineAdminContextService.resolve(location) : null;

    if (editingRecord) {
      const updated = await updateRecord(
        editingRecord.id,
        {
          title: title.trim(),
          category,
          notes: notes.trim(),
          location,
          adminContext: resolvedAdminContext,
          status: 'ready',
        },
        {
          newMedia: draftMedia,
          removedMediaIds: removedExistingMedia.map((media) => media.id),
          removedMediaUris: removedExistingMedia.map((media) => media.uri),
        }
      );

      if (updated?.location) {
        selectRecord(updated.id, [updated.location.longitude, updated.location.latitude]);
      }
      clearDraftMedia();
      setRemovedExistingMedia([]);
      router.push('/');
      return;
    }

    const created = await createRecord({
      title: title.trim(),
      category,
      notes: notes.trim(),
      location,
      adminContext: resolvedAdminContext,
      status: 'ready',
      media: draftMedia,
    });

    if (created?.location) {
      selectRecord(created.id, [created.location.longitude, created.location.latitude]);
    }
    clearDraftMedia();
    router.push('/');
  }

  async function handleDeleteCurrent() {
    if (!editingRecord) {
      return;
    }

    Alert.alert('Delete', 'Do you want to delete this record?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await removeRecord(
            editingRecord.id,
            editingRecord.media.map((media) => media.uri)
          );
          clearDraftMedia();
          router.push('/');
        },
      },
    ]);
  }

  return (
    <ScreenShell
      title={editingRecord ? 'Edit' : 'Field Collect'}
      subtitle={editingRecord ? `Editing ${editingRecord.title}` : 'Data and media capture'}
      contentStyle={styles.content}>
      
      <Card mode="contained" style={styles.formCard}>
        <Card.Content style={styles.formContent}>
          <View style={styles.inputGroup}>
            <Text variant="labelMedium" style={styles.inputLabel}>POINT TITLE</Text>
            <TextInput
              mode="flat"
              value={title}
              onChangeText={setTitle}
              placeholder="Ex: Traditional Well"
              placeholderTextColor="rgba(255, 255, 255, 0.3)"
              style={styles.textInput}
              underlineColor="transparent"
              activeUnderlineColor="#67e8f9"
            />
          </View>

          <View style={styles.fieldBlock}>
            <Text variant="labelMedium" style={styles.inputLabel}>INTERVENTION CATEGORY</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryScroll}>
              {categoryOptions.map((option) => {
                const isSelected = category === option.value;
                return (
                  <TouchableOpacity
                    key={option.value}
                    activeOpacity={0.7}
                    onPress={() => setCategory(option.value)}
                    style={[
                      styles.categoryCard,
                      isSelected && { borderColor: option.color, backgroundColor: `${option.color}15` }
                    ]}>
                    <MaterialCommunityIcons 
                      name={option.icon as any} 
                      size={24} 
                      color={isSelected ? option.color : '#64748b'} 
                    />
                    <Text 
                      variant="labelSmall" 
                      style={[styles.categoryCardText, isSelected && { color: option.color }]}>
                      {option.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>

          <View style={styles.inputGroup}>
            <Text variant="labelMedium" style={styles.inputLabel}>FIELD OBSERVATIONS</Text>
            <TextInput
              mode="outlined"
              value={notes}
              onChangeText={setNotes}
              multiline
              numberOfLines={4}
              placeholder="Notes, status, observed needs..."
              placeholderTextColor="rgba(255, 255, 255, 0.3)"
              style={styles.textArea}
              outlineStyle={styles.textInputOutline}
              textColor="#ffffff"
            />
          </View>

          <View style={styles.locationBanner}>
            <View style={styles.gpsInfo}>
              <MaterialCommunityIcons 
                name={location ? "shield-check" : "shield-alert-outline"} 
                size={18} 
                color={location ? "#4ade80" : "#f87171"} 
              />
              <Text variant="labelSmall" style={styles.locationText}>
                {location 
                  ? `${location.latitude.toFixed(5)}, ${location.longitude.toFixed(5)}` 
                  : locationMessage}
              </Text>
            </View>
            <TouchableOpacity onPress={hydrateLocation} style={styles.refreshBtn}>
              <MaterialCommunityIcons name="refresh" size={16} color="#67e8f9" />
              <Text variant="labelSmall" style={styles.refreshText}>RE-FIX</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.contextBox}>
            <View style={styles.contextHeader}>
              <View style={styles.contextTitleRow}>
                <MaterialCommunityIcons name="layers-search-outline" size={18} color="#67e8f9" />
                <Text variant="labelMedium" style={styles.contextTitle}>LOCATION CONTEXT</Text>
              </View>
              <View style={styles.coverageBadge}>
                <Text style={styles.coverageText}>{adminCoverage.adm2Count} zones offline</Text>
              </View>
            </View>

            <View style={styles.contextDetails}>
              <View style={styles.osmRow}>
                <MaterialCommunityIcons name="crosshairs-gps" size={16} color="#67e8f9" />
                <Text variant="bodySmall" style={styles.osmText}>
                  GPS: <Text style={styles.osmValue}>
                    {location ? `${location.latitude.toFixed(5)}, ${location.longitude.toFixed(5)}` : 'Waiting...'}
                  </Text>
                </Text>
              </View>

              <View style={styles.osmRow}>
                <MaterialCommunityIcons name="map-marker-radius-outline" size={16} color="#94a3b8" />
                <Text variant="bodySmall" style={styles.osmText}>
                  Area: <Text style={styles.osmValue}>
                    {adminContext?.admin2Name ?? adminContext?.admin1Name ?? 'Unknown'}
                  </Text>
                </Text>
              </View>

              <View style={styles.osmRow}>
                <MaterialCommunityIcons name="home-group" size={16} color="#fbbf24" />
                <Text variant="bodySmall" style={styles.osmText}>
                  Village: <Text style={styles.osmValue}>
                    {isNearbyLoading ? 'Searching...' : nearbyOsm?.settlement ? `${nearbyOsm.settlement.name} (${nearbyOsm.settlement.distanceKm.toFixed(1)} km)` : 'No nearby village'}
                  </Text>
                </Text>
              </View>

              <View style={styles.osmRow}>
                <MaterialCommunityIcons name="water" size={16} color="#67e8f9" />
                <Text variant="bodySmall" style={styles.osmText}>
                  Water Point: <Text style={styles.osmValue}>
                    {isNearbyLoading ? 'Searching...' : nearbyOsm?.waterPoint ? `${nearbyOsm.waterPoint.name} (${nearbyOsm.waterPoint.distanceKm.toFixed(1)} km)` : 'No nearby water point'}
                  </Text>
                </Text>
              </View>

              <View style={styles.osmRow}>
                <MaterialCommunityIcons name="hospital-box-outline" size={16} color="#f472b6" />
                <Text variant="bodySmall" style={styles.osmText}>
                  Health: <Text style={styles.osmValue}>
                    {isNearbyLoading ? 'Searching...' : nearbyOsm?.healthFacility ? `${nearbyOsm.healthFacility.name} (${nearbyOsm.healthFacility.distanceKm.toFixed(1)} km)` : 'No nearby health facility'}
                  </Text>
                </Text>
              </View>
            </View>
          </View>

          <MediaStrip
            title="ATTACHED MEDIA"
            media={[...editingRecord?.media.filter(m => !removedExistingMedia.some(rm => rm.id === m.id)) || [], ...draftMedia]}
            onRemove={(id) => {
              const inDraft = draftMedia.find(m => m.id === id);
              if (inDraft) {
                removeDraftMedia(id);
              } else if (editingRecord) {
                const existing = editingRecord.media.find(m => m.id === id);
                if (existing) setRemovedExistingMedia(curr => [...curr, existing]);
              }
            }}
          />

          <View style={styles.mainActions}>
            <TouchableOpacity 
              activeOpacity={0.8}
              onPress={() => router.push('/camera')}
              style={styles.captureBtn}>
              <Text style={styles.captureBtnText}>CAPTURE PHOTO</Text>
            </TouchableOpacity>
            
            <TouchableOpacity 
              activeOpacity={0.8}
              disabled={isSaving}
              onPress={handleSave}
              style={[styles.saveBtn, isSaving && { opacity: 0.7 }]}>
              <Text style={styles.saveBtnText}>
                {isSaving ? '...' : editingRecord ? 'UPDATE RECORD' : 'SAVE RECORD'}
              </Text>
            </TouchableOpacity>
          </View>

          {editingRecord && (
            <TouchableOpacity onPress={handleDeleteCurrent} style={styles.deleteLink}>
              <Text style={styles.deleteLinkText}>Delete this record permanently</Text>
            </TouchableOpacity>
          )}
        </Card.Content>
      </Card>

      <View style={styles.recentSection}>
        <View style={styles.sectionHeader}>
          <Text variant="labelLarge" style={styles.sectionTitle}>RECENT HISTORY</Text>
          <TouchableOpacity 
            onPress={() => ExportService.exportRecordsToCsv(records)}
            style={styles.exportBtn}>
            <MaterialCommunityIcons name="file-excel-outline" size={16} color="#67e8f9" />
            <Text style={styles.exportBtnText}>EXPORT CSV</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.recentList}>
          {records.slice(0, 3).map((record) => (
            <RecordCard
              key={record.id}
              record={record}
              compact
              onEdit={() => router.push({ pathname: '/collect', params: { id: record.id } })}
            />
          ))}
        </View>
      </View>

      <Snackbar visible={snackbarVisible} onDismiss={() => setSnackbarVisible(false)} style={styles.snackbar}>
        {error ?? 'An error occurred.'}
      </Snackbar>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: 40,
  },
  formCard: {
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 32,
    borderWidth: 1,
    overflow: 'hidden',
  },
  formContent: {
    padding: 20,
    gap: 20,
  },
  inputGroup: {
    gap: 10,
  },
  inputLabel: {
    color: '#64748b',
    fontWeight: '900',
    letterSpacing: 1.5,
    marginLeft: 4,
    fontSize: 10,
  },
  textInput: {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderRadius: 16,
    color: '#ffffff',
    fontSize: 15,
    height: 56,
  },
  textArea: {
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    fontSize: 14,
    minHeight: 100,
  },
  textInputOutline: {
    borderColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 20,
  },
  fieldBlock: {
    gap: 12,
  },
  categoryScroll: {
    gap: 10,
    paddingRight: 20,
  },
  categoryCard: {
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 16,
    borderWidth: 1,
    height: 80,
    justifyContent: 'center',
    width: 90,
    gap: 6,
  },
  categoryCardText: {
    color: '#64748b',
    fontSize: 10,
    fontWeight: '700',
  },
  locationBanner: {
    alignItems: 'center',
    backgroundColor: 'rgba(103, 232, 249, 0.06)',
    borderRadius: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderColor: 'rgba(103, 232, 249, 0.1)',
    borderWidth: 1,
  },
  gpsInfo: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
    flex: 1,
  },
  locationText: {
    color: '#67e8f9',
    fontSize: 12,
    fontWeight: '700',
  },
  refreshBtn: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 4,
    backgroundColor: 'rgba(103, 232, 249, 0.15)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  refreshText: {
    color: '#67e8f9',
    fontWeight: '800',
    fontSize: 10,
  },
  contextBox: {
    backgroundColor: 'rgba(5, 10, 20, 0.4)',
    borderRadius: 24,
    overflow: 'hidden',
    padding: 18,
    gap: 14,
    borderColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
  },
  contextHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  contextTitleRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
  },
  contextTitle: {
    color: '#94a3b8',
    fontWeight: '900',
    fontSize: 11,
    letterSpacing: 1,
  },
  coverageBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  coverageText: {
    color: '#64748b',
    fontSize: 9,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  contextDetails: {
    gap: 10,
  },
  osmRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
  },
  osmText: {
    color: '#64748b',
    fontSize: 12,
  },
  osmValue: {
    color: '#cbd5e1',
    fontWeight: '700',
  },
  mainActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 10,
  },
  captureBtn: {
    alignItems: 'center',
    backgroundColor: 'rgba(103, 232, 249, 0.05)',
    borderColor: 'rgba(103, 232, 249, 0.2)',
    borderRadius: 20,
    borderWidth: 1,
    flex: 1,
    height: 60,
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 10,
  },
  captureBtnText: {
    color: '#67e8f9',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1,
  },
  saveBtn: {
    alignItems: 'center',
    backgroundColor: '#67e8f9',
    borderRadius: 20,
    flex: 1,
    height: 60,
    justifyContent: 'center',
    shadowColor: '#67e8f9',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
  },
  saveBtnText: {
    color: '#083344',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 1,
  },
  deleteLink: {
    alignItems: 'center',
    marginTop: 10,
  },
  deleteLinkText: {
    color: 'rgba(248, 113, 113, 0.6)',
    fontSize: 12,
    textDecorationLine: 'underline',
  },
  recentSection: {
    gap: 16,
    marginTop: 32,
  },
  sectionHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
    paddingRight: 8,
  },
  sectionTitle: {
    color: '#64748b',
    fontWeight: '900',
    letterSpacing: 1.5,
    marginLeft: 8,
    fontSize: 12,
  },
  exportBtn: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
    backgroundColor: 'rgba(103, 232, 249, 0.1)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    borderColor: 'rgba(103, 232, 249, 0.2)',
    borderWidth: 1,
  },
  exportBtnText: {
    color: '#67e8f9',
    fontSize: 10,
    fontWeight: '900',
  },
  recentList: {
    gap: 12,
  },
  snackbar: {
    backgroundColor: '#1e293b',
    borderRadius: 12,
  },
});
