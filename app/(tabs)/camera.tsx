import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import {
  CameraView,
  useCameraPermissions,
  useMicrophonePermissions,
  type CameraView as CameraViewRef,
} from 'expo-camera';
import { useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Card, SegmentedButtons, Surface, Text } from 'react-native-paper';

import { MediaStrip } from '@/components/media-strip';
import { useCaptureDraft } from '@/providers/capture-draft-provider';
import { MediaService } from '@/services/media-service';

type CaptureMode = 'photo' | 'video' | 'audio';

export default function CameraScreen() {
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [microphonePermission, requestMicrophonePermission] = useMicrophonePermissions();
  const [captureMode, setCaptureMode] = useState<CaptureMode>('photo');
  const [facing, setFacing] = useState<'front' | 'back'>('back');
  const [flash, setFlash] = useState<'off' | 'on'>('off');
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const cameraRef = useRef<CameraViewRef | null>(null);
  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const audioRecorderState = useAudioRecorderState(audioRecorder, 250);
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { draftMedia, addDraftMedia, removeDraftMedia, clearDraftMedia } = useCaptureDraft();

  useEffect(() => {
    if (Platform.OS === 'web') {
      return;
    }

    setAudioModeAsync({
      playsInSilentMode: true,
      allowsRecording: true,
    }).catch(() => undefined);
  }, []);

  const modeOptions = useMemo(
    () => [
      { value: 'photo', label: 'Photo', icon: 'image-outline' },
      { value: 'video', label: 'Video', icon: 'video-outline' },
      { value: 'audio', label: 'Audio', icon: 'microphone-outline' },
    ],
    []
  );

  function formatElapsed(durationMs: number) {
    const totalSeconds = Math.max(0, Math.round(durationMs / 1000));
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${String(seconds).padStart(2, '0')}`;
  }

  async function ensureAudioPermission() {
    const permission = await requestRecordingPermissionsAsync();
    if (!permission.granted) {
      throw new Error('Microphone permission is required.');
    }
  }

  async function handlePhotoCapture() {
    try {
      setErrorMessage(null);
      setIsProcessing(true);
      const media = await MediaService.capturePhoto(cameraRef.current);
      addDraftMedia(media);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Photo capture failed.');
    } finally {
      setIsProcessing(false);
    }
  }

  async function handleVideoToggle() {
    if (isProcessing) {
      cameraRef.current?.stopRecording();
      return;
    }

    try {
      setErrorMessage(null);
      setIsProcessing(true);
      const media = await MediaService.captureVideo(cameraRef.current);
      if (media) {
        addDraftMedia(media);
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Video capture failed.');
    } finally {
      setIsProcessing(false);
    }
  }

  async function handleAudioToggle() {
    try {
      setErrorMessage(null);

      if (audioRecorderState.isRecording) {
        await audioRecorder.stop();
        if (audioRecorder.uri) {
          const media = await MediaService.persistAudioRecording(
            audioRecorder.uri,
            audioRecorderState.durationMillis ?? null
          );
          addDraftMedia(media);
        }
        return;
      }

      await ensureAudioPermission();
      await audioRecorder.prepareToRecordAsync();
      audioRecorder.record();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Audio recording failed.');
    }
  }

  function renderPermissionCard() {
    const needsCamera = captureMode !== 'audio';
    const needsMicrophone = captureMode !== 'photo';

    if (needsCamera && !cameraPermission?.granted) {
      return (
        <Card mode="contained" style={styles.permissionCard}>
          <Card.Content style={styles.permissionContent}>
            <MaterialCommunityIcons name="camera-off-outline" size={30} color="#9fefff" />
            <Text variant="titleMedium">Camera permission required</Text>
            <Text variant="bodyMedium" style={styles.permissionText}>
              Enable camera access to capture photos or videos full screen.
            </Text>
            <Button mode="contained" onPress={requestCameraPermission}>
              Allow camera
            </Button>
          </Card.Content>
        </Card>
      );
    }

    if (needsMicrophone && !microphonePermission?.granted) {
      return (
        <Card mode="contained" style={styles.permissionCard}>
          <Card.Content style={styles.permissionContent}>
            <MaterialCommunityIcons name="microphone-off" size={30} color="#9fefff" />
            <Text variant="titleMedium">Microphone permission required</Text>
            <Text variant="bodyMedium" style={styles.permissionText}>
              Enable microphone access for video sound or standalone voice notes.
            </Text>
            <Button mode="contained" onPress={requestMicrophonePermission}>
              Allow microphone
            </Button>
          </Card.Content>
        </Card>
      );
    }

    return null;
  }

  function renderAudioStage() {
    return (
      <View style={styles.audioStage}>
        <View style={styles.audioGlowLarge} />
        <View style={styles.audioGlowSmall} />
        <Surface style={styles.audioCard} elevation={0}>
          <Text variant="labelLarge" style={styles.audioKicker}>
            Voice recorder
          </Text>
          <Text variant="headlineMedium">
            {audioRecorderState.isRecording ? formatElapsed(audioRecorderState.durationMillis) : 'Ready'}
          </Text>
          <Text variant="bodyMedium" style={styles.audioHint}>
            Record a standalone voice memo without opening the camera preview.
          </Text>
        </Surface>
      </View>
    );
  }

  if (Platform.OS === 'web') {
    return (
      <View style={styles.webFallback}>
        <Card mode="contained" style={styles.permissionCard}>
          <Card.Content style={styles.permissionContent}>
            <MaterialCommunityIcons name="cellphone-off" size={28} color="#9fefff" />
            <Text variant="titleMedium">Native media capture needs mobile</Text>
            <Text variant="bodyMedium" style={styles.permissionText}>
              Photo, video, and audio recording are intended for Android or iOS builds.
            </Text>
          </Card.Content>
        </Card>
        <MediaStrip title="Draft media" media={draftMedia} onRemove={removeDraftMedia} />
      </View>
    );
  }

  const permissionCard = renderPermissionCard();
  const showCameraPreview = captureMode !== 'audio' && !permissionCard;

  return (
    <View style={styles.screen}>
      {showCameraPreview ? (
        <CameraView
          ref={cameraRef}
          facing={facing}
          flash={flash}
          mode={captureMode === 'video' ? 'video' : 'picture'}
          mute={captureMode === 'photo'}
          style={StyleSheet.absoluteFill}
        />
      ) : captureMode === 'audio' ? (
        renderAudioStage()
      ) : (
        <View style={styles.cameraBackdrop} />
      )}

      <View style={styles.scrim} />

      <SafeAreaView style={StyleSheet.absoluteFill} edges={['top', 'bottom']}>
        <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
          <Pressable
            style={styles.iconChip}
            onPress={() => setFacing((current) => (current === 'back' ? 'front' : 'back'))}>
            <MaterialCommunityIcons name="camera-flip-outline" size={20} color="#eef5ff" />
          </Pressable>

          <Surface style={styles.modeSurface} elevation={0}>
            <SegmentedButtons
              value={captureMode}
              onValueChange={(value) => setCaptureMode(value as CaptureMode)}
              buttons={modeOptions}
              density="small"
              style={styles.segmentedInner}
            />
          </Surface>

          <Pressable
            style={styles.iconChip}
            onPress={() => setFlash((current) => (current === 'off' ? 'on' : 'off'))}>
            <MaterialCommunityIcons
              name={flash === 'on' ? 'flash' : 'flash-off'}
              size={20}
              color="#eef5ff"
            />
          </Pressable>
        </View>

        <View style={styles.flexSpacer} />

        <View style={styles.bottomSheetWrap}>
          {permissionCard ? <View style={styles.permissionWrap}>{permissionCard}</View> : null}

          {errorMessage ? (
            <Surface style={styles.errorBanner} elevation={0}>
              <Text variant="bodyMedium">{errorMessage}</Text>
            </Surface>
          ) : null}

          {draftMedia.length > 0 && (
            <View style={styles.minimalStrip}>
              <MediaStrip media={draftMedia} onRemove={removeDraftMedia} />
            </View>
          )}

          <Surface style={styles.controlsSurface} elevation={0}>
            {captureMode === 'photo' ? (
              <View style={styles.controlRow}>
                <View style={styles.controlSide}>
                  <Button mode="text" onPress={clearDraftMedia} labelStyle={styles.sideButtonLabel}>
                    Reset
                  </Button>
                </View>
                <View style={styles.controlCenter}>
                  <Pressable
                    style={({ pressed }) => [
                      styles.shutterOuter,
                      pressed ? styles.shutterOuterPressed : null,
                    ]}
                    disabled={isProcessing}
                    onPress={handlePhotoCapture}>
                    <View style={styles.shutterInner} />
                  </Pressable>
                </View>
                <View style={styles.controlSide}>
                  <Button
                    mode="text"
                    onPress={() => router.push('/collect')}
                    labelStyle={styles.sideButtonLabel}>
                    Use now
                  </Button>
                </View>
              </View>
            ) : null}

            {captureMode === 'video' ? (
              <View style={styles.controlRow}>
                <View style={styles.controlSide}>
                  <Button mode="text" onPress={clearDraftMedia} labelStyle={styles.sideButtonLabel}>
                    Reset
                  </Button>
                </View>
                <View style={styles.controlCenter}>
                  <Pressable
                    style={({ pressed }) => [
                      styles.recordOuter,
                      isProcessing ? styles.recordOuterActive : null,
                      pressed ? styles.shutterOuterPressed : null,
                    ]}
                    onPress={handleVideoToggle}>
                    <View style={isProcessing ? styles.recordInnerStop : styles.recordInner} />
                  </Pressable>
                </View>
                <View style={styles.controlSide}>
                  <Text variant="labelLarge" style={styles.statusText}>
                    {isProcessing ? 'Recording' : 'Standby'}
                  </Text>
                </View>
              </View>
            ) : null}

            {captureMode === 'audio' ? (
              <View style={styles.controlRow}>
                <View style={styles.controlSide}>
                  <Button mode="text" onPress={clearDraftMedia} labelStyle={styles.sideButtonLabel}>
                    Reset
                  </Button>
                </View>
                <View style={styles.controlCenter}>
                  <Pressable
                    style={({ pressed }) => [
                      styles.audioAction,
                      audioRecorderState.isRecording ? styles.audioActionActive : null,
                      pressed ? styles.shutterOuterPressed : null,
                    ]}
                    onPress={handleAudioToggle}>
                    <MaterialCommunityIcons
                      name={audioRecorderState.isRecording ? 'stop' : 'microphone'}
                      size={28}
                      color={audioRecorderState.isRecording ? '#041019' : '#eef5ff'}
                    />
                  </Pressable>
                </View>
                <View style={styles.controlSide}>
                  <Text variant="labelLarge" style={styles.statusText}>
                    {audioRecorderState.isRecording ? formatElapsed(audioRecorderState.durationMillis) : 'Voice'}
                  </Text>
                </View>
              </View>
            ) : null}
          </Surface>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  audioAction: {
    alignItems: 'center',
    backgroundColor: '#101a2d',
    borderColor: '#3c4b66',
    borderRadius: 999,
    borderWidth: 1,
    height: 76,
    justifyContent: 'center',
    width: 76,
  },
  audioActionActive: {
    backgroundColor: '#86f0ff',
    borderColor: '#86f0ff',
  },
  audioCard: {
    backgroundColor: 'rgba(8, 14, 26, 0.78)',
    borderColor: 'rgba(115, 145, 194, 0.14)',
    borderRadius: 28,
    borderWidth: 1,
    gap: 10,
    maxWidth: 360,
    padding: 24,
  },
  audioGlowLarge: {
    backgroundColor: 'rgba(90, 202, 255, 0.15)',
    borderRadius: 240,
    height: 280,
    position: 'absolute',
    right: -40,
    top: 48,
    width: 280,
  },
  audioGlowSmall: {
    backgroundColor: 'rgba(134, 240, 255, 0.12)',
    borderRadius: 160,
    height: 180,
    left: -50,
    position: 'absolute',
    top: 220,
    width: 180,
  },
  audioHint: {
    color: '#9fb0cc',
  },
  audioKicker: {
    color: '#86f0ff',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  audioStage: {
    alignItems: 'center',
    backgroundColor: '#050913',
    flex: 1,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  bottomSheetWrap: {
    gap: 12,
    paddingHorizontal: 14,
    paddingTop: 14,
  },
  cameraBackdrop: {
    backgroundColor: '#050913',
    flex: 1,
  },
  controlRow: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  controlSide: {
    flex: 1,
  },
  controlCenter: {
    alignItems: 'center',
    flex: 1.5,
  },
  sideButtonLabel: {
    fontSize: 12,
  },
  controlsSurface: {
    backgroundColor: 'rgba(7, 11, 20, 0.94)',
    borderColor: 'rgba(126, 147, 182, 0.12)',
    borderRadius: 26,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  minimalStrip: {
    paddingBottom: 4,
  },
  errorBanner: {
    backgroundColor: 'rgba(89, 21, 24, 0.92)',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  flexSpacer: {
    flex: 1,
  },
  iconChip: {
    alignItems: 'center',
    backgroundColor: 'rgba(8, 14, 26, 0.82)',
    borderColor: 'rgba(126, 147, 182, 0.18)',
    borderRadius: 999,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  modeSurface: {
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    borderRadius: 22,
    flex: 1,
    marginHorizontal: 10,
    padding: 2,
  },
  segmentedInner: {
    backgroundColor: 'transparent',
  },
  permissionCard: {
    borderRadius: 24,
  },
  permissionContent: {
    gap: 12,
  },
  permissionText: {
    color: '#93a3bf',
  },
  permissionWrap: {
    paddingBottom: 4,
  },
  recordInner: {
    backgroundColor: '#ff6b6b',
    borderRadius: 999,
    height: 28,
    width: 28,
  },
  recordInnerStop: {
    backgroundColor: '#ff6b6b',
    borderRadius: 8,
    height: 26,
    width: 26,
  },
  recordOuter: {
    alignItems: 'center',
    borderColor: '#fff2',
    borderRadius: 999,
    borderWidth: 4,
    height: 84,
    justifyContent: 'center',
    width: 84,
  },
  recordOuterActive: {
    borderColor: '#ff6b6b',
  },
  screen: {
    backgroundColor: '#050913',
    flex: 1,
  },
  scrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(2, 6, 13, 0.18)',
  },
  shutterInner: {
    backgroundColor: '#ffffff',
    borderRadius: 999,
    height: 60,
    width: 60,
  },
  shutterOuter: {
    alignItems: 'center',
    borderColor: '#ffffff',
    borderRadius: 999,
    borderWidth: 4,
    height: 84,
    justifyContent: 'center',
    width: 84,
  },
  shutterOuterPressed: {
    opacity: 0.88,
    transform: [{ scale: 0.98 }],
  },
  statusText: {
    color: '#dce7ff',
    minWidth: 64,
    textAlign: 'right',
  },
  topBar: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
  },
  webFallback: {
    backgroundColor: '#050913',
    flex: 1,
    gap: 16,
    padding: 20,
  },
});
