import { Image } from 'expo-image';
import { Stack } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';

import { useAppSettings } from '@/components/app-settings';
import { formatDateLabel } from '@/components/date-picker';
import { FollowedStatuses } from '@/components/followed-statuses';
import { ItemActionsMenu } from '@/components/item-actions-menu';
import { LibraryStatusControl } from '@/components/library-status-control';
import { MediaCover } from '@/components/media-cover';
import { RelatedMediaSection } from '@/components/related-media';
import { ScreenScrollView, Text } from '@/components/themed';
import { useColors } from '@/components/theme-colors';
import {
  isChapteredMediaType,
  isPagedMediaType,
  isShowMediaType,
  type CatalogItem,
  type Item,
} from '@/lib/db';
import { libraryProgress } from '@/lib/library-progress';
import { creatorLabel, mediaTypeLabel, releaseStatusLabel } from '@/lib/status-labels';

export type MediaDetails = Pick<
  CatalogItem,
  | 'title'
  | 'mediaType'
  | 'coverImageUrl'
  | 'releaseStatus'
  | 'mangaOrigin'
  | 'totalEpisodes'
  | 'totalPages'
  | 'totalChapters'
  | 'globalRating'
  | 'season'
  | 'genres'
  | 'creator'
  | 'synopsis'
>;

const PAGE_PADDING = 16;
// Long synopses start collapsed to this many lines, with More / Less.
const SYNOPSIS_LINES = 4;
const SYNOPSIS_COLLAPSE_LENGTH = 220;

// A title's page (from the library or the catalog): the cover beside the title
// and key facts, over a blurred copy of the cover; then your status / progress /
// score buttons, your dates and notes, genres, the synopsis, a details grid,
// where people you follow are with it, and Related.
export function MediaDetail({
  media,
  libraryItem,
  onLibraryItemChange,
  onRemoved,
}: {
  media: MediaDetails;
  libraryItem?: Item;
  onLibraryItemChange: (item: Item | undefined) => void;
  onRemoved: () => void;
}) {
  const { width } = useWindowDimensions();
  const { formatScoreOutOfTen } = useAppSettings();
  const totalEpisodes = media.totalEpisodes ?? libraryItem?.totalEpisodes;
  const totalPages = libraryItem?.totalPages ?? media.totalPages;
  const totalChapters = libraryItem?.totalChapters ?? media.totalChapters;

  const details: { label: string; value: string }[] = [];
  const addDetail = (label: string, value: string | number | null | undefined) => {
    if (value != null && value !== '') {
      details.push({ label, value: String(value) });
    }
  };
  addDetail('Type', mediaTypeLabel(media.mediaType, media.mangaOrigin));
  addDetail('Status', media.releaseStatus ? releaseStatusLabel(media.releaseStatus, media.mediaType) : null);
  if (isShowMediaType(media.mediaType)) {
    addDetail(
      'Episodes',
      totalEpisodes != null ? `${totalEpisodes}${media.releaseStatus === 'releasing' ? ' aired' : ''}` : null,
    );
  }
  if (isChapteredMediaType(media.mediaType, media.mangaOrigin)) {
    addDetail('Chapters', totalChapters);
  }
  if (isPagedMediaType(media.mediaType, media.mangaOrigin)) {
    addDetail('Pages', totalPages);
  }
  addDetail('Season', media.season);
  addDetail('Global rating', media.globalRating != null ? `★ ${formatScoreOutOfTen(media.globalRating)}` : null);

  return (
    <ScreenScrollView contentContainerStyle={{ padding: PAGE_PADDING, gap: 14 }}>
      <Stack.Screen
        options={{
          title: media.title,
          // The full title is on the page, so the header just names it.
          headerTitle: () => (
            <Text
              numberOfLines={1}
              style={{ maxWidth: width - 160, fontSize: 17, fontWeight: '600', textAlign: 'center' }}>
              {media.title}
            </Text>
          ),
          headerRight: libraryItem
            ? () => (
                <ItemActionsMenu
                  item={libraryItem}
                  onRemoved={() => {
                    onLibraryItemChange(undefined);
                    onRemoved();
                  }}
                />
              )
            : () => null,
        }}
      />
      <MediaHeader media={media} />
      <LibraryStatusControl media={media} libraryItem={libraryItem} onLibraryItemChange={onLibraryItemChange} />
      {libraryItem ? <YourProgress item={libraryItem} media={media} /> : null}
      <GenreChips genres={media.genres} />
      <Synopsis text={media.synopsis} />
      <DetailsGrid details={details} />
      <FollowedStatuses media={media} />
      <RelatedMediaSection media={media} />
    </ScreenScrollView>
  );
}

// Cover, title and creator over the faded backdrop, which runs to the
// screen edges and up under the header.
function MediaHeader({ media }: { media: MediaDetails }) {
  return (
    <View
      style={{
        marginHorizontal: -PAGE_PADDING,
        marginTop: -PAGE_PADDING,
        paddingHorizontal: PAGE_PADDING,
        paddingTop: PAGE_PADDING + 8,
        paddingBottom: 4,
      }}>
      <Backdrop uri={media.coverImageUrl} />
      <View style={{ flexDirection: 'row', gap: 14 }}>
        <MediaCover uri={media.coverImageUrl} width={116} height={166} />
        <View style={{ flex: 1, gap: 6, justifyContent: 'center' }}>
          <Text variant="heading" numberOfLines={5}>
            {media.title}
          </Text>
          <HeaderFacts media={media} />
        </View>
      </View>
    </View>
  );
}

// The creator (studio, author, network…) under the title.
function HeaderFacts({ media }: { media: MediaDetails }) {
  return media.creator ? (
    <Text variant="secondary" numberOfLines={2}>
      {`${creatorLabel(media.mediaType)}: ${media.creator}`}
    </Text>
  ) : null;
}

// The cover, blurred and stretched to fill the parent, fading into the page
// toward the bottom so text on top stays readable in light and dark themes.
// (Stacked strips rather than a gradient view, which would need a native module.)
function Backdrop({ uri }: { uri: string | null }) {
  const colors = useColors();
  // Enough strips that the steps between them don't show as bands.
  const strips = 40;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', inset: 0, overflow: 'hidden', backgroundColor: colors.surface }}>
      {uri ? (
        <Image source={{ uri }} style={{ position: 'absolute', inset: 0 }} contentFit="cover" blurRadius={30} />
      ) : null}
      <View style={{ position: 'absolute', inset: 0 }}>
        {Array.from({ length: strips }, (_, index) => {
          const t = index / (strips - 1);
          return (
            <View key={index} style={{ flex: 1, backgroundColor: colors.background, opacity: 0.45 + 0.55 * t * t }} />
          );
        })}
      </View>
    </View>
  );
}

// Your side of it, when it's in your library: progress bar (in progress or
// revisiting), start / finish dates and notes. Hidden when there's none of it.
function YourProgress({ item, media }: { item: Item; media: MediaDetails }) {
  const colors = useColors();
  const progress = libraryProgress(item, media);
  const started = item.startDate ? formatDateLabel(item.startDate) : null;
  const finished = item.finishDate ? formatDateLabel(item.finishDate) : null;
  const notes = item.notes?.trim();
  const showBar = progress != null && progress.fraction != null;

  if (!showBar && !progress?.label && !started && !finished && !notes) {
    return null;
  }

  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderWidth: 1,
        borderRadius: 12,
        padding: 12,
        gap: 8,
      }}>
      {progress?.label ? <Text variant="itemTitle">{progress.label}</Text> : null}
      {showBar ? (
        <View style={{ height: 4, borderRadius: 2, backgroundColor: colors.border, overflow: 'hidden' }}>
          <View
            style={{ width: `${Math.round((progress.fraction ?? 0) * 100)}%`, height: '100%', backgroundColor: colors.accent }}
          />
        </View>
      ) : null}
      {started || finished ? (
        <View style={{ flexDirection: 'row', gap: 16 }}>
          {started ? <Fact label="Started" value={started} /> : null}
          {finished ? <Fact label="Finished" value={finished} /> : null}
        </View>
      ) : null}
      {notes ? <Text variant="secondary">{notes}</Text> : null}
    </View>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ gap: 2 }}>
      <Text variant="caption" style={{ textTransform: 'uppercase', letterSpacing: 0.5 }}>
        {label}
      </Text>
      <Text>{value}</Text>
    </View>
  );
}

function GenreChips({ genres }: { genres: string | null }) {
  const colors = useColors();
  const names = (genres ?? '')
    .split(',')
    .map((genre) => genre.trim())
    .filter(Boolean);
  if (names.length === 0) {
    return null;
  }

  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {names.map((name) => (
        <View
          key={name}
          style={{
            paddingHorizontal: 10,
            paddingVertical: 4,
            borderRadius: 999,
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.border,
          }}>
          <Text variant="caption" style={{ color: colors.text }}>
            {name}
          </Text>
        </View>
      ))}
    </View>
  );
}

function Synopsis({ text }: { text: string | null }) {
  const colors = useColors();
  const [expanded, setExpanded] = useState(false);
  if (!text) {
    return null;
  }

  const collapsible = text.length > SYNOPSIS_COLLAPSE_LENGTH;
  return (
    <View style={{ gap: 4 }}>
      <Text
        numberOfLines={collapsible && !expanded ? SYNOPSIS_LINES : undefined}
        style={{ color: colors.textMuted, lineHeight: 20 }}>
        {text}
      </Text>
      {collapsible ? (
        <Pressable onPress={() => setExpanded((shown) => !shown)} hitSlop={8} accessibilityRole="button">
          <Text variant="secondary" style={{ color: colors.text, fontWeight: '600' }}>
            {expanded ? 'Less' : 'More'}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

// Label-over-value cells, two per row. Missing values are left out.
function DetailsGrid({ details }: { details: { label: string; value: string }[] }): ReactNode {
  if (details.length === 0) {
    return null;
  }

  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 12 }}>
      {details.map((detail) => (
        <View key={detail.label} style={{ width: '50%', paddingRight: 8 }}>
          <Fact label={detail.label} value={detail.value} />
        </View>
      ))}
    </View>
  );
}
