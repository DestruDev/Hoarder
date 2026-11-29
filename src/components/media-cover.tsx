import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppSettings } from '@/components/app-settings';
import { Text } from '@/components/themed';
import { useColors } from '@/components/theme-colors';
import type { LibrarySize } from '@/lib/db';

const PLACEHOLDER_COVER = require('../../assets/images/cover-placeholder.png');
const POSTER_GAP = 12;
const POSTER_COLUMNS = 3;
const SCREEN_PADDING = 32;
const POSTER_ASPECT = 168 / 120;
const TITLE_LINE_HEIGHT = 18;
const SMALL_TITLE_LINE_HEIGHT = 15;

// Narrowest a grid poster gets before another column is added: 3 columns on a
// phone held upright, 5–6 sideways, so landscape posters don't balloon.
const MIN_POSTER_WIDTH = 110;

// Library entry sizes (Preferences → Library): list-row cover size, and the
// narrowest a grid poster gets with the fewest columns it starts at.
export const LIBRARY_SIZE_LAYOUT: Record<
  LibrarySize,
  { rowCover: { width: number; height: number }; posterMinWidth: number; posterColumns: number }
> = {
  large: { rowCover: { width: 72, height: 100 }, posterMinWidth: MIN_POSTER_WIDTH, posterColumns: POSTER_COLUMNS },
  medium: { rowCover: { width: 54, height: 76 }, posterMinWidth: 86, posterColumns: 4 },
  small: { rowCover: { width: 40, height: 56 }, posterMinWidth: 68, posterColumns: 5 },
};

export function usePosterSize(minColumns = POSTER_COLUMNS, minPosterWidth = MIN_POSTER_WIDTH) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const available = width - insets.left - insets.right - SCREEN_PADDING;
  const columns = Math.max(minColumns, Math.floor((available + POSTER_GAP) / (minPosterWidth + POSTER_GAP)));
  const posterWidth = Math.floor((available - POSTER_GAP * (columns - 1)) / columns);

  return {
    posterWidth,
    posterHeight: posterWidth * POSTER_ASPECT,
    posterGap: POSTER_GAP,
    columns,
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
  size = 'large',
}: {
  title: string;
  subtitle: string;
  rating?: number | null;
  coverImageUrl?: string | null;
  // Smaller covers and tighter text, so more rows fit (Library sizes).
  size?: LibrarySize;
  // 0..1 draws a progress bar under the subtitle; null/undefined draws none.
  progress?: number | null;
}) {
  const colors = useColors();
  const { formatScore } = useAppSettings();

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <MediaCover
        uri={coverImageUrl}
        width={LIBRARY_SIZE_LAYOUT[size].rowCover.width}
        height={LIBRARY_SIZE_LAYOUT[size].rowCover.height}
      />
      <View style={{ flex: 1 }}>
        <Text variant="itemTitle" numberOfLines={size === 'large' ? undefined : size === 'medium' ? 2 : 1}>
          {title}
        </Text>
        <Text variant="secondary">{subtitle}</Text>
        {progress != null ? (
          <View
            style={{
              height: 4,
              borderRadius: 2,
              marginVertical: size === 'small' ? 3 : 6,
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
            <Text variant="secondary">{formatScore(rating)}</Text>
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
  progress,
  small = false,
}: {
  title: string;
  coverImageUrl?: string | null;
  rating?: number | null;
  width?: number;
  height?: number;
  // Smaller title text, for narrow posters.
  small?: boolean;
  // 0..1 draws a progress bar along the cover's bottom edge; null/undefined draws none.
  progress?: number | null;
}) {
  const colors = useColors();
  const { formatScore } = useAppSettings();

  return (
    <View style={{ width, gap: 8 }}>
      <View style={{ width, height, borderRadius: 8, overflow: 'hidden' }}>
        <MediaCover uri={coverImageUrl} width={width} height={height} />
        {progress != null ? (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              height: 4,
              backgroundColor: colors.imageBadgeBackground,
            }}>
            <View
              style={{
                width: `${Math.round(Math.min(1, Math.max(0, progress)) * 100)}%`,
                height: '100%',
                backgroundColor: colors.accent,
              }}
            />
          </View>
        ) : null}
      </View>
      {/* Always reserve two lines so rows don't grow as longer titles render in. */}
      <Text
        numberOfLines={2}
        style={{
          lineHeight: small ? SMALL_TITLE_LINE_HEIGHT : TITLE_LINE_HEIGHT,
          minHeight: (small ? SMALL_TITLE_LINE_HEIGHT : TITLE_LINE_HEIGHT) * 2,
          ...(small ? { fontSize: 12 } : null),
        }}>
        {title}
      </Text>
      {rating != null ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Ionicons name="star" size={12} color={colors.textMuted} />
          <Text variant="secondary">{formatScore(rating)}</Text>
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
