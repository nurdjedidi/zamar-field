import { ScrollView, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { IconButton, Surface, Text } from 'react-native-paper';

import type { DraftMedia, FieldMedia } from '@/types/field';

type MediaLike = DraftMedia | FieldMedia;

type MediaStripProps = {
  title?: string;
  media: MediaLike[];
  onRemove?: (mediaId: string) => void;
  emptyText?: string;
};

export function MediaStrip({ title, media, onRemove, emptyText }: MediaStripProps) {
  function formatDuration(durationMs: number | null) {
    if (!durationMs) {
      return null;
    }

    const totalSeconds = Math.max(1, Math.round(durationMs / 1000));
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${String(seconds).padStart(2, '0')}`;
  }

  return (
    <View style={styles.wrapper}>
      {title ? <Text variant="titleSmall">{title}</Text> : null}

      {media.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
          {media.map((item) => (
            <Surface key={item.id} style={styles.card} elevation={1}>
              {item.type === 'photo' ? (
                <Image source={item.uri} style={styles.image} contentFit="cover" />
              ) : (
                <View style={styles.mediaFallback}>
                  <MaterialCommunityIcons
                    name={item.type === 'video' ? 'video-outline' : 'microphone-outline'}
                    size={26}
                    color="#9fefff"
                  />
                  <Text variant="labelMedium" style={styles.mediaFallbackLabel}>
                    {item.type === 'video' ? 'Video' : 'Audio'}
                  </Text>
                  {item.durationMs ? (
                    <Text variant="bodySmall" style={styles.durationText}>
                      {formatDuration(item.durationMs)}
                    </Text>
                  ) : null}
                </View>
              )}
              {onRemove ? (
                <IconButton
                  icon="close"
                  mode="contained"
                  containerColor="rgba(0, 0, 0, 0.4)"
                  iconColor="#fff"
                  size={14}
                  style={styles.closeButton}
                  onPress={() => onRemove(item.id)}
                />
              ) : null}
            </Surface>
          ))}
        </ScrollView>
      ) : emptyText ? (
        <Text variant="bodySmall" style={styles.emptyText}>
          {emptyText}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 18,
    height: 112,
    overflow: 'hidden',
    position: 'relative',
    width: 112,
  },
  closeButton: {
    position: 'absolute',
    right: 4,
    top: 4,
  },
  durationText: {
    color: '#8ea6c6',
  },
  emptyText: {
    color: '#8c99b2',
  },
  image: {
    flex: 1,
  },
  mediaFallback: {
    alignItems: 'center',
    backgroundColor: '#0c1424',
    flex: 1,
    gap: 6,
    justifyContent: 'center',
    padding: 10,
  },
  mediaFallbackLabel: {
    color: '#eef5ff',
  },
  row: {
    gap: 12,
    paddingVertical: 8,
  },
  wrapper: {
    gap: 8,
  },
});
