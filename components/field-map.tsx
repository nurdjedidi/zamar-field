import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Card, IconButton, Text } from 'react-native-paper';

import type { CameraRef } from '@maplibre/maplibre-react-native';

import { createOperationalMapStyle } from '@/lib/operational-map-style';
import { LocationService } from '@/services/location-service';
import type { FieldRecord } from '@/types/field';


type FieldMapProps = {
  records: FieldRecord[];
  selectedRecordId: string | null;
  focusedCoordinates: [number, number] | null;
  onSelectRecord: (record: FieldRecord) => void;
  style?: StyleProp<ViewStyle>;
};

type MapMode = 'satellite' | 'operational';

function isNativeMapAvailable() {
  return Platform.OS !== 'web' && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;
}

export function FieldMap({
  records,
  selectedRecordId,
  focusedCoordinates,
  onSelectRecord,
  style,
}: FieldMapProps) {
  const insets = useSafeAreaInsets();
  const cameraRef = useRef<CameraRef | null>(null);
  const hasAppliedInitialView = useRef(false);
  const [mapReady, setMapReady] = useState(false);
  const [mapMode, setMapMode] = useState<MapMode>('satellite');
  const [initialCenter, setInitialCenter] = useState<[number, number]>([2.3522, 48.8566]);
  const [initialZoom, setInitialZoom] = useState(11.5);

  useEffect(() => {
    if (!focusedCoordinates || !cameraRef.current) {
      return;
    }

    cameraRef.current.easeTo({
      center: focusedCoordinates,
      zoom: 13,
      duration: 700,
    });
  }, [focusedCoordinates]);

  useEffect(() => {
    if (focusedCoordinates || !cameraRef.current || !mapReady || hasAppliedInitialView.current) {
      return;
    }

    cameraRef.current.easeTo({
      center: initialCenter,
      zoom: initialZoom,
      duration: 350,
    });
    hasAppliedInitialView.current = true;
  }, [focusedCoordinates, initialCenter, initialZoom, mapReady]);

  useEffect(() => {
    let isMounted = true;

    async function primeInitialView() {
      try {
        const point = await LocationService.getCurrentPosition();
        if (!isMounted || !point) {
          return;
        }

        const nextCenter: [number, number] = [point.longitude, point.latitude];
        setInitialCenter(nextCenter);
        setInitialZoom(12.5);

        if (cameraRef.current && !focusedCoordinates) {
          cameraRef.current.easeTo({
            center: nextCenter,
            zoom: 12.5,
            duration: 450,
          });
          hasAppliedInitialView.current = true;
        }
      } catch {
        // Keep the Paris-centered fallback when device location is unavailable.
      }
    }

    void primeInitialView();

    return () => {
      isMounted = false;
    };
  }, [focusedCoordinates]);

  if (!isNativeMapAvailable()) {
    return (
      <Card mode="contained" style={[styles.fallbackCard, style]}>
        <Card.Content style={styles.fallbackContent}>
          <View style={styles.fallbackGlow} />
          <View style={styles.fallbackTopRow}>
            <MaterialCommunityIcons name="map-legend" size={28} color="#86f0ff" />
            <Text variant="titleMedium">Carte immersive disponible en build natif</Text>
          </View>

          <IconButton
            icon={mapMode === 'operational' ? 'layers-outline' : 'map-outline'}
            mode="contained"
            containerColor="rgba(134, 240, 255, 0.15)"
            iconColor="#86f0ff"
            size={24}
            style={styles.fallbackToggle}
            onPress={() => setMapMode((prev) => (prev === 'operational' ? 'satellite' : 'operational'))}
          />

          <Text variant="bodyMedium" style={styles.fallbackText}>
            Expo Go et le web utilisent un fallback. En build Android/iOS, la carte reste volontairement
            simple et laisse tes fiches terrain au premier plan.
          </Text>
          <View style={styles.fallbackGrid}>
            {records.slice(0, 6).map((record) => (
              <View
                key={record.id}
                style={[styles.fallbackPill, record.id === selectedRecordId ? styles.fallbackPillActive : null]}>
                <Text
                  variant="labelMedium"
                  style={record.id === selectedRecordId ? styles.fallbackPillActiveText : styles.fallbackPillText}>
                  {record.title}
                </Text>
              </View>
            ))}
          </View>
        </Card.Content>
      </Card>
    );
  }

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const MapLibre = require('@maplibre/maplibre-react-native');
  const mapStyle = createOperationalMapStyle();

  return (
    <View style={[styles.nativeMapShell, style]}>
      <MapLibre.Map
        style={StyleSheet.absoluteFill}
        mapStyle={mapStyle}
        onDidFinishLoadingMap={() => setMapReady(true)}
        compass
        compassPosition={{ top: 18, right: 18 }}
        scaleBar={false}
        logo={false}
        attribution={false}>
        <MapLibre.Camera
          ref={cameraRef}
          initialViewState={{
            center: focusedCoordinates ?? initialCenter,
            zoom: focusedCoordinates ? 13 : initialZoom,
          }}
        />

        {records
          .filter((record) => record.location)
          .map((record) => (
            <MapLibre.Marker
              key={record.id}
              id={record.id}
              lngLat={[record.location!.longitude, record.location!.latitude]}
              anchor="bottom"
              onPress={() => onSelectRecord(record)}>
              <View style={styles.markerWrap}>
                <View
                  style={[
                    styles.markerHalo,
                    record.id === selectedRecordId ? styles.markerHaloSelected : null,
                  ]}
                />
                <View
                  style={[
                    styles.marker,
                    record.id === selectedRecordId ? styles.markerSelected : null,
                  ]}
                />
              </View>
            </MapLibre.Marker>
          ))}
      </MapLibre.Map>

      <TouchableOpacity
        style={[styles.layerToggle, { bottom: 90 }]}
        onPress={() => setMapMode((prev) => (prev === 'operational' ? 'satellite' : 'operational'))}
        activeOpacity={0.7}>
        <View style={styles.layerToggleInner}>
          <MaterialCommunityIcons
            name={mapMode === 'operational' ? 'layers-outline' : 'map-outline'}
            size={22}
            color="#86f0ff"
          />
        </View>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  fallbackCard: {
    backgroundColor: '#050912',
    borderRadius: 34,
    minHeight: 480,
    overflow: 'hidden',
  },
  fallbackContent: {
    flex: 1,
    gap: 14,
    justifyContent: 'flex-end',
    minHeight: 480,
    padding: 24,
  },
  fallbackGlow: {
    backgroundColor: 'rgba(62, 128, 255, 0.18)',
    borderRadius: 240,
    height: 280,
    position: 'absolute',
    right: -32,
    top: -24,
    width: 280,
  },
  fallbackGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 10,
  },
  fallbackPill: {
    backgroundColor: 'rgba(13, 24, 43, 0.82)',
    borderColor: 'rgba(112, 138, 185, 0.28)',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  fallbackPillActive: {
    backgroundColor: '#86f0ff',
    borderColor: '#86f0ff',
  },
  fallbackPillActiveText: {
    color: '#041019',
  },
  fallbackPillText: {
    color: '#a8b4cd',
  },
  fallbackText: {
    color: '#9aa8c4',
    maxWidth: 420,
  },
  fallbackTopRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
  },
  marker: {
    backgroundColor: '#86f0ff',
    borderColor: '#020611',
    borderRadius: 11,
    borderWidth: 3,
    height: 22,
    width: 22,
  },
  markerHalo: {
    backgroundColor: 'rgba(134, 240, 255, 0.2)',
    borderRadius: 20,
    height: 36,
    position: 'absolute',
    width: 36,
  },
  markerHaloSelected: {
    backgroundColor: 'rgba(255, 212, 96, 0.28)',
    transform: [{ scale: 1.12 }],
  },
  markerSelected: {
    backgroundColor: '#ffd460',
    transform: [{ scale: 1.1 }],
  },
  markerWrap: {
    alignItems: 'center',
    height: 36,
    justifyContent: 'center',
    width: 36,
  },
  nativeMapShell: {
    backgroundColor: '#04070d',
    overflow: 'hidden',
  },
  layerToggle: {
    position: 'absolute',
    right: 16,
    zIndex: 10,
  },
  fallbackToggle: {
    alignSelf: 'flex-start',
    marginVertical: 8,
  },
  layerToggleInner: {
    alignItems: 'center',
    backgroundColor: 'rgba(13, 24, 43, 0.9)',
    borderColor: 'rgba(134, 240, 255, 0.3)',
    borderRadius: 14,
    borderWidth: 1,
    height: 48,
    justifyContent: 'center',
    width: 48,
  },
});
