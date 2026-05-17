import { Asset } from 'expo-asset';
import { Directory, File, Paths } from 'expo-file-system';

const OFFLINE_TILES_DIRECTORY = new Directory(Paths.document, 'offline-tiles');

const TILE_ARCHIVES = {
  admin: {
    assetId: require('../assets/tiles/africa-admin.pmtiles'),
    bundledFilename: 'africa-admin.pmtiles',
    cachedFilename: 'africa-admin-v20260516.pmtiles',
  },
  operational: {
    assetId: require('../assets/tiles/africa-ops.pmtiles'),
    bundledFilename: 'africa-ops.pmtiles',
    cachedFilename: 'africa-ops-v20260516.pmtiles',
  },
} as const;

export type OfflineTilesArchiveName = keyof typeof TILE_ARCHIVES;

async function ensureOfflineTilesDirectory() {
  if (!OFFLINE_TILES_DIRECTORY.exists) {
    OFFLINE_TILES_DIRECTORY.create({ idempotent: true, intermediates: true });
  }

  return OFFLINE_TILES_DIRECTORY;
}

export async function ensureOfflineTilesArchiveUri(archiveName: OfflineTilesArchiveName) {
  const archive = TILE_ARCHIVES[archiveName];
  const asset = Asset.fromModule(archive.assetId);

  if (!asset.localUri) {
    await asset.downloadAsync();
  }

  const sourceUri = asset.localUri ?? asset.uri;
  if (!sourceUri) {
    throw new Error(`Bundled offline archive could not be resolved for ${archiveName}.`);
  }

  const directory = await ensureOfflineTilesDirectory();
  const targetFile = new File(directory, archive.cachedFilename);
  const sourceFile = new File(sourceUri);

  if (!targetFile.exists || targetFile.size !== sourceFile.size) {
    if (targetFile.exists) {
      targetFile.delete();
    }

    sourceFile.copy(targetFile);
  }

  return targetFile.uri;
}

export function getBundledOfflineTilesManifest() {
  return {
    admin: {
      archiveName: 'admin',
      bundledFilename: TILE_ARCHIVES.admin.bundledFilename,
    },
    operational: {
      archiveName: 'operational',
      bundledFilename: TILE_ARCHIVES.operational.bundledFilename,
    },
  } as const;
}
