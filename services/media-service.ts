import { type CameraCapturedPicture, CameraView } from 'expo-camera';
import { Directory, File, Paths } from 'expo-file-system';

import { createId } from '@/lib/ids';
import type { DraftMedia } from '@/types/field';

async function ensureMediaDirectory() {
  const directory = new Directory(Paths.document, 'field-media');
  if (!directory.exists) {
    directory.create({ idempotent: true, intermediates: true });
  }

  return directory;
}

function inferMimeType(extension: string, fallback: string) {
  const normalized = extension.toLowerCase();
  if (normalized === 'png') {
    return 'image/png';
  }
  if (normalized === 'mp4' || normalized === 'mov') {
    return 'video/mp4';
  }
  if (normalized === 'm4a' || normalized === 'aac' || normalized === 'caf') {
    return 'audio/mp4';
  }

  return fallback;
}

async function persistFile(
  sourceUri: string,
  options: {
    type: DraftMedia['type'];
    mimeType: string;
    width?: number | null;
    height?: number | null;
    durationMs?: number | null;
  }
): Promise<DraftMedia> {
  const directory = await ensureMediaDirectory();
  const extension =
    sourceUri.split('.').pop() ||
    (options.type === 'photo' ? 'jpg' : options.type === 'video' ? 'mp4' : 'm4a');
  const targetFile = new File(directory, `${createId('capture')}.${extension}`);
  const sourceFile = new File(sourceUri);
  sourceFile.copy(targetFile);

  return {
    id: createId('draft_media'),
    type: options.type,
    uri: targetFile.uri,
    mimeType: inferMimeType(extension, options.mimeType),
    width: options.width ?? null,
    height: options.height ?? null,
    durationMs: options.durationMs ?? null,
    createdAt: new Date().toISOString(),
  };
}

async function persistCapture(capture: CameraCapturedPicture): Promise<DraftMedia> {
  return persistFile(capture.uri, {
    type: 'photo',
    mimeType: capture.format === 'png' ? 'image/png' : 'image/jpeg',
    width: capture.width ?? null,
    height: capture.height ?? null,
  });
}

export class MediaService {
  static async capturePhoto(cameraRef: CameraView | null) {
    if (!cameraRef) {
      throw new Error('Camera is not ready yet.');
    }

    const capture = await cameraRef.takePictureAsync({
      quality: 0.72,
    });

    return persistCapture(capture);
  }

  static async captureVideo(cameraRef: CameraView | null) {
    if (!cameraRef) {
      throw new Error('Camera is not ready yet.');
    }

    const capture = await cameraRef.recordAsync({
      maxDuration: 180,
    });

    if (!capture?.uri) {
      return null;
    }

    return persistFile(capture.uri, {
      type: 'video',
      mimeType: 'video/mp4',
    });
  }

  static async persistAudioRecording(uri: string, durationMs: number | null) {
    return persistFile(uri, {
      type: 'audio',
      mimeType: 'audio/mp4',
      durationMs,
    });
  }

  static async attachMedia(recordId: string, mediaInput: DraftMedia) {
    return {
      ...mediaInput,
      recordId,
    };
  }

  static async removeMedia(mediaUri: string) {
    const file = new File(mediaUri);
    if (file.exists) {
      file.delete();
    }
  }
}
