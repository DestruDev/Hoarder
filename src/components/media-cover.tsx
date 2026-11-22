import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppSettings } from '@/components/app-settings';
import { Text } from '@/components/themed';
import { useColors } from '@/components/theme-colors';

const PLACEHOLDER_COVER = require('../../assets/images/cover-placeholder.png');
const POSTER_GAP = 12;
const POSTER_COLUMNS = 3;
const SCREEN_PADDING = 32;
const POSTER_ASPECT = 168 / 120;
const TITLE_LINE_HEIGHT = 18;

// Narrowest a grid poster gets before another column is added: 3 columns on a
// phone held upright, 5–6 sideways, so landscape posters don't balloon.
const MIN_POSTER_WIDTH = 110;

export function usePosterSize(minColumns = POSTER_COLUMNS) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const available = width - insets.left - insets.right - SCREEN_PADDING;
  const columns = Math.max(minColumns, Math.floor((available + POSTER_GAP) / (MIN_POSTER_WIDTH + POSTER_GAP)));
  const posterWidth = Math.floor((available - POSTER_GAP * (columns - 1)) / columns);

  return {
    posterWidth,
    posterHeight: posterWidth * POSTER_ASPECT,
    posterGap: POSTER_GAP,
  };
}

export function MediaCover({
  uri,
  width = 72,
  height = 100,
}: {
  uri?: string | null;
  width?: number;
  height?: number;
}) {
  const colors = useColors();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [uri]);

  return (
    <View
      style={{
        width,
        height,
        borderRadius: 8,
        overflow: 'hidden',
        backgroundColor: colors.searchBarBackground,
        borderWidth: 1,
        borderColor: colors.border,
      }}>
      <Image
        source={!failed && uri ? { uri } : PLACEHOLDER_COVER}
        style={{ width, height }}
        contentFit="cover"
        onError={() => setFailed(true)}
      />
    </View>
  );
}

export function MediaRow({
  title,
  subtitle,
  rating,
  coverImageUrl,
  progress,
}: {
  title: string;
  subtitle: string;
  rating?: number | null;
  coverImageUrl?: string | null;
  // 0..1 draws a progress bar under the subtitle; null/undefined draws none.
  progress?: number | null;
}) {
  const colors = useColors();
  const { formatScore } = useAppSettings();

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <MediaCover uri={coverImageUrl} width={72} height={100} />
      <View style={{ flex: 1 }}>
        <Text>{title}</Text>
        <Text style={{ color: colors.textMuted }}>{subtitle}</Text>
        {progress != null ? (
          <View
            style={{
              height: 4,
              borderRadius: 2,
              marginVertical: 6,
              backgroundColor: colors.border,
              overflow: 'hidden',
            }}>
            <View
              style={{
                width: `${Math.round(Math.min(1, Math.max(0, progress)) * 100)}%`,
                height: '100%',
                borderRadius: 2,
                backgroundColor: colors.accent,
              }}
            />
          </View>
        ) : null}
        {rating != null ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Ionicons name="star" size={12} color={colors.textMuted} />
            <Text style={{ color: colors.textMuted }}>{formatScore(rating)}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

export function MediaPoster({
  title,
  coverImageUrl,
  rating,
  width = 120,
  height = 168,
}: {
  title: string;
  coverImageUrl?: string | null;
  rating?: number | null;
  width?: number;
  height?: number;
}) {
  const colors = useColors();
  const { formatScore } = useAppSettings();

  return (
    <View style={{ width, gap: 8 }}>
      <MediaCover uri={coverImageUrl} width={width} height={height} />
      {/* Always reserve two lines so rows don't grow as longer titles render in. */}
      <Text numberOfLines={2} style={{ lineHeight: TITLE_LINE_HEIGHT, minHeight: TITLE_LINE_HEIGHT * 2 }}>
        {title}
      </Text>
      {rating != null ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Ionicons name="star" size={12} color={colors.textMuted} />
          <Text style={{ color: colors.textMuted }}>{formatScore(rating)}</Text>
        </View>
      ) : null}
    </View>
  );
}

export function MediaPosterGrid({ children }: { children: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: POSTER_GAP }}>
      {children}
    </View>
  );
}
