import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Card, IconButton, Text } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import ViewShot, { captureRef } from 'react-native-view-shot';

import { ExportService } from '@/services/export-service';
import { OfflineAdminContextService } from '@/services/offline-admin-context-service';
import { OfflineOsmContextService } from '@/services/offline-osm-context-service';
import type { FieldRecord } from '@/types/field';
import type { NearbyOsmContext } from '@/types/field';

type RecordCardProps = {
  record: FieldRecord;
  onEdit?: (record: FieldRecord) => void;
  onDelete?: (record: FieldRecord) => void;
  compact?: boolean;
};

const categoryColors: Record<string, string> = {
  assessment: '#67e8f9',
  distribution: '#fbbf24',
  protection: '#f472b6',
  health: '#4ade80',
  logistics: '#94a3b8',
  other: '#c084fc',
};

export function RecordCard({ record, onEdit, onDelete, compact = false }: RecordCardProps) {
  const viewShotRef = useRef<ViewShot>(null);
  const categoryColor = categoryColors[record.category] || '#94a3b8';
  const [nearbyOsm, setNearbyOsm] = useState<NearbyOsmContext | null>(null);
  const [adminLabel, setAdminLabel] = useState<string | null>(null);
  const [isSharing, setIsSharing] = useState(false);

  useEffect(() => {
    let isMounted = true;

    async function loadContext() {
      if (!record.location) {
        setAdminLabel(null);
        setNearbyOsm(null);
        return;
      }

      const adminContext = record.adminContext ?? OfflineAdminContextService.resolve(record.location);
      if (isMounted) {
        setAdminLabel(adminContext?.admin2Name ?? adminContext?.admin1Name ?? adminContext?.admin0Name ?? null);
      }

      if (!adminContext) {
        if (isMounted) {
          setNearbyOsm(null);
        }
        return;
      }

      try {
        const context = await OfflineOsmContextService.resolve(record.location);
        if (isMounted) {
          setNearbyOsm(context);
        }
      } catch {
        if (isMounted) {
          setNearbyOsm(null);
        }
      }
    }

    void loadContext();

    return () => {
      isMounted = false;
    };
  }, [record.adminContext, record.location]);

  const handleShareImage = async () => {
    try {
      setIsSharing(true);
      const uri = await captureRef(viewShotRef, {
        format: 'png',
        quality: 0.9,
      });
      await ExportService.shareImage(uri, record.title);
    } catch (error) {
      console.error('Failed to capture and share record card:', error);
    } finally {
      setIsSharing(false);
    }
  };

  return (
    <ViewShot ref={viewShotRef} options={{ format: 'png', quality: 0.9 }}>
      <Card mode="contained" style={[styles.card, compact && styles.compactCard]}>
        <Card.Content style={styles.content}>
          <View style={styles.headerRow}>
            <View style={styles.titleColumn}>
              <View style={styles.categoryRow}>
                <View style={[styles.categoryDot, { backgroundColor: categoryColor }]} />
                <Text variant="labelSmall" style={[styles.categoryText, { color: categoryColor }]}>
                  {record.category.toUpperCase()}
                </Text>
              </View>
              <Text variant="titleMedium" style={styles.title}>{record.title}</Text>
            </View>
            <View style={styles.statusBadge}>
              <Text variant="labelSmall" style={styles.statusText}>{record.status}</Text>
            </View>
          </View>

          <Text variant="bodyMedium" style={styles.notes} numberOfLines={compact ? 1 : 3}>
            {record.notes || 'No observations recorded...'}
          </Text>

          <View style={styles.metaRow}>
            <View style={styles.metaItem}>
              <MaterialCommunityIcons name="map-marker-outline" size={14} color="#64748b" />
              <Text variant="bodySmall" style={styles.metaText}>
                {record.location
                  ? `${record.location.latitude.toFixed(4)}, ${record.location.longitude.toFixed(4)}`
                  : 'No GPS'}
              </Text>
            </View>
            <View style={styles.metaItem}>
              <MaterialCommunityIcons name="image-multiple-outline" size={14} color="#64748b" />
              <Text variant="bodySmall" style={styles.metaText}>{record.media.length}</Text>
            </View>
            <View style={styles.metaItem}>
              <MaterialCommunityIcons name="clock-outline" size={14} color="#64748b" />
              <Text variant="bodySmall" style={styles.metaText}>
                {new Date(record.updatedAt).toLocaleDateString()}
              </Text>
            </View>
          </View>

          {adminLabel ? (
            <Text variant="bodySmall" style={styles.contextText} numberOfLines={1}>
              Area: <Text style={styles.contextValue}>{adminLabel}</Text>
            </Text>
          ) : null}

          {nearbyOsm?.settlement ? (
            <Text variant="bodySmall" style={styles.contextText} numberOfLines={1}>
              Village: <Text style={styles.contextValue}>
                {nearbyOsm.settlement.name} ({nearbyOsm.settlement.distanceKm.toFixed(1)} km)
              </Text>
            </Text>
          ) : null}

          {!compact && nearbyOsm?.waterPoint ? (
            <Text variant="bodySmall" style={styles.contextText} numberOfLines={1}>
              Water: <Text style={styles.contextValue}>
                {nearbyOsm.waterPoint.name} ({nearbyOsm.waterPoint.distanceKm.toFixed(1)} km)
              </Text>
            </Text>
          ) : null}

          {!compact && nearbyOsm?.healthFacility ? (
            <Text variant="bodySmall" style={styles.contextText} numberOfLines={1}>
              Health: <Text style={styles.contextValue}>
                {nearbyOsm.healthFacility.name} ({nearbyOsm.healthFacility.distanceKm.toFixed(1)} km)
              </Text>
            </Text>
          ) : null}

          {(onEdit || onDelete) && (
            <View style={styles.actions}>
              <IconButton
                icon="share-variant-outline"
                mode="contained-tonal"
                containerColor="rgba(103, 232, 249, 0.12)"
                iconColor="#67e8f9"
                size={20}
                style={styles.shareBtn}
                onPress={handleShareImage}
                loading={isSharing}
              />
              {onEdit ? (
                <Button 
                  mode="contained-tonal" 
                  compact 
                  onPress={() => onEdit(record)}
                  style={styles.actionBtn}
                  labelStyle={styles.actionLabel}>
                  Edit
                </Button>
              ) : null}
              {onDelete ? (
                <Button 
                  mode="text" 
                  compact 
                  textColor="rgba(255, 180, 171, 0.7)" 
                  onPress={() => onDelete(record)}
                  style={styles.deleteBtn}
                  labelStyle={styles.actionLabel}>
                  Delete
                </Button>
              ) : null}
            </View>
          )}
        </Card.Content>
      </Card>
    </ViewShot>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 24,
    borderWidth: 1,
    overflow: 'hidden',
  },
  compactCard: {
    borderRadius: 20,
  },
  content: {
    padding: 16,
    gap: 12,
  },
  contextText: {
    color: '#94a3b8',
  },
  contextValue: {
    color: '#e2e8f0',
    fontWeight: '700',
  },
  headerRow: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  titleColumn: {
    flex: 1,
    gap: 2,
  },
  categoryRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
    marginBottom: 2,
  },
  categoryDot: {
    borderRadius: 3,
    height: 6,
    width: 6,
  },
  categoryText: {
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  title: {
    color: '#ffffff',
    fontWeight: '700',
  },
  statusBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  statusText: {
    color: '#94a3b8',
    fontSize: 10,
    textTransform: 'uppercase',
  },
  notes: {
    color: '#cbd5e1',
    lineHeight: 20,
  },
  metaRow: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
    marginTop: 4,
  },
  metaItem: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 5,
  },
  metaText: {
    color: '#64748b',
    fontSize: 11,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  actionBtn: {
    backgroundColor: 'rgba(103, 232, 249, 0.12)',
    borderRadius: 12,
    flex: 1,
  },
  shareBtn: {
    borderRadius: 12,
    margin: 0,
  },
  deleteBtn: {
    borderRadius: 12,
  },
  actionLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
});
