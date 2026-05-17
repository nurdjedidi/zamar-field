import * as Location from 'expo-location';

import type { GeoPoint } from '@/types/field';

const DEBUG_MOCK_LOCATION: GeoPoint | null = null;

export class LocationService {
  static async requestPermission() {
    if (DEBUG_MOCK_LOCATION) return true;
    const permission = await Location.requestForegroundPermissionsAsync();
    return permission.granted;
  }

  static async getCurrentPosition(): Promise<GeoPoint | null> {
    if (DEBUG_MOCK_LOCATION) {
      return DEBUG_MOCK_LOCATION;
    }
    const granted = await this.requestPermission();
    if (!granted) {
      return null;
    }

    const lastKnown = await Location.getLastKnownPositionAsync();
    if (lastKnown?.coords) {
      return {
        latitude: lastKnown.coords.latitude,
        longitude: lastKnown.coords.longitude,
        accuracy: lastKnown.coords.accuracy ?? null,
      };
    }

    const position = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });

    return {
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
      accuracy: position.coords.accuracy ?? null,
    };
  }
}
