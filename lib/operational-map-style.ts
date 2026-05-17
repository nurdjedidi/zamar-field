import type { StyleSpecification } from '@maplibre/maplibre-react-native';

export type MapMode = 'operational' | 'satellite';

export function createOperationalMapStyle(_mode?: MapMode) {
  return {
    version: 8,
    name: 'Zamar Field Operational Map',
    sources: {
      satelliteBase: {
        attribution:
          'Esri, Maxar, Earthstar Geographics, and the GIS User Community',
        tileSize: 256,
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        ],
        type: 'raster',
      },
      satelliteReference: {
        attribution:
          'Esri, HERE, Garmin, FAO, NOAA, USGS, OpenStreetMap contributors, GIS User Community',
        tileSize: 256,
        tiles: [
          'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
        ],
        type: 'raster',
      },
    },
    layers: [
      {
        id: 'background',
        type: 'background',
        paint: {
          'background-color': '#0f1723',
        },
      },
      {
        id: 'satellite-base',
        type: 'raster',
        source: 'satelliteBase',
        minzoom: 0,
        maxzoom: 22,
        paint: {
          'raster-opacity': 1,
        },
      },
      {
        id: 'satellite-reference',
        type: 'raster',
        source: 'satelliteReference',
        minzoom: 0,
        maxzoom: 22,
        paint: {
          'raster-opacity': 1,
        },
      },
    ],
  } satisfies StyleSpecification;
}
