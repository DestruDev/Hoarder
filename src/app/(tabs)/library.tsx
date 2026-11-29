import Ionicons from '@expo/vector-icons/Ionicons';
import { Link, useFocusEffect } from 'expo-router';
import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { useAppSettings } from '@/components/app-settings';
import { LibraryStatusGroup } from '@/components/library-status-group';
import {
  LIBRARY_SIZE_LAYOUT,
  MediaPoster,
  MediaPosterGrid,
  MediaRow,
  usePosterSize,
} from '@/components/media-cover';
import { LibrarySearchHeader, useMediaQuery } from '@/components/media-search';
import { NotesModal } from '@/components/notes-modal';
import { useSyncRefreshControl } from '@/components/sync-refresh-control';
import { Screen, ScreenScrollView, Text } from '@/components/themed';
import { useColors } from '@/components/theme-colors';
import {
  getCatalogItems,
  getItems,
  ITEM_STATUSES,
  peekCatalogItems,
  updateItem,
  type CatalogItem,
  type Item,
  type ItemStatus,
  type LibrarySize,
} from '@/lib/db';
import {
  matchesGenreFilter,
  matchesMediaName,
  matchesMediaTypeFilter,
  matchesReleaseFilter,
  matchesStatusFilter,
  matchesDateRules,
  releaseDateOf,
} from '@/lib/media-search';
import { libraryProgress, type LibraryProgress } from '@/lib/library-progress';
import { catalogKey, sortEntries } from '@/lib/media-sort';
import { libraryCountLabel, STATUS_LABELS } from '@/lib/status-labels';
import { refreshAiringCounts, useCatalogVersion } from '@/lib/airing-refresh';
import { useDataVersion } from '@/lib/sync';

function indexCatalog(rows: CatalogItem[]): Map<string, CatalogItem> {
  return new Map(rows.map((row) => [catalogKey(row), row]));
}

function sameRow(a: Item, b: Item): boolean {
  const keys = Object.keys(a) as (keyof Item)[];
  return keys.length === Object.keys(b).length && keys.every((key) => Object.is(a[key], b[key]));
}

// A reload after a write returns fresh objects for every row. Keep the previous
// object for rows that didn't change, so their memoized rows don't redraw, and
// keep the whole list when nothing changed at all.
function reuseUnchanged(previous: Item[], next: Item[]): Item[] {
  const byId = new Map(previous.map((row) => [row.id, row]));
  let changed = previous.length !== next.length;
  const merged = next.map((row, index) => {
    const old = byId.get(row.id);
    if (old && sameRow(old, row)) {
      if (previous[index] !== old) {
        changed = true;
      }
      return old;
    }
    changed = true;
    return row;
  });
  return changed ? merged : previous;
}

export default function LibraryScreen() {
  const { query, browse } = useMediaQuery();
  const { filter, sort, statusFilter, releaseFilter, genreFilter, dateRules } = browse.library;
  const { libraryView, librarySize, libraryExpanded } = useAppSettings();
  const sizeLayout = LIBRARY_SIZE_LAYOUT[librarySize];
  const { posterWidth, posterHeight } = usePosterSize(sizeLayout.posterColumns, sizeLayout.posterMinWidth);
  const [items, setItems] = useState<Item[]>([]);
  const [catalogByKey, setCatalogByKey] = useState<Map<string, CatalogItem>>(() =>
    indexCatalog(peekCatalogItems() ?? []),
  );
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Partial<Record<ItemStatus, boolean>>>({});
  const [notesItem, setNotesItem] = useState<Item | null>(null);

  // Reload on every write, even while hidden behind a pushed screen. Focus fires
  // only after the back animation ends, so reloading then shows stale rows first.
  const dataVersion = useDataVersion();
  // Pulling to refresh also re-checks aired episode counts right away.
  const refreshAiring = useCallback(() => refreshAiringCounts({ force: true }), []);
  const refreshControl = useSyncRefreshControl(refreshAiring);
  // Bumped when a background refresh updates aired counts.
  const catalogVersion = useCatalogVersion();
  useEffect(() => {
    let cancelled = false;

    getItems()
      .then((rows) => {
        if (!cancelled) {
          setItems((current) => reuseUnchanged(current, rows));
          setError(null);
        }
      })
      .catch((loadError: unknown) => {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : 'Failed to load items');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [dataVersion]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;

      getCatalogItems()
        .then((catalogRows) => {
          if (!cancelled) {
            setCatalogByKey(indexCatalog(catalogRows));
          }
        })
        .catch((loadError: unknown) => {
          if (!cancelled) {
            setError(loadError instanceof Error ? loadError.message : 'Failed to load items');
          }
        });

      return () => {
        cancelled = true;
      };
      // catalogVersion: reload while focused when aired counts are refreshed.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [catalogVersion]),
  );

  // Re-filtered and re-sorted only when the items or the filters change, not on
  // every render (opening notes, toggling a section).
  const visibleItems = useMemo(
    () =>
      items.filter(
        (item) =>
          matchesMediaName(item.title, query) &&
          matchesMediaTypeFilter(item, filter) &&
          matchesStatusFilter(item.status, statusFilter) &&
          matchesReleaseFilter(
            catalogByKey.get(catalogKey(item))?.releaseStatus ?? item.releaseStatus,
            releaseFilter,
          ) &&
          matchesGenreFilter(catalogByKey.get(catalogKey(item))?.genres, genreFilter) &&
          matchesDateRules(releaseDateOf(catalogByKey.get(catalogKey(item)) ?? {}), dateRules),
      ),
    [items, catalogByKey, query, filter, statusFilter, releaseFilter, genreFilter, dateRules],
  );
  const isSearching = query.trim().length > 0;

  const groups = useMemo(() => {
    const sortedItems = sortEntries(visibleItems, sort, (item) => ({
      title: item.title,
      library: item,
      catalog: catalogByKey.get(catalogKey(item)),
    }), { tieBreak: 'title' });
    return ITEM_STATUSES.map((status) => ({
      status,
      items: sortedItems.filter((item) => item.status === status),
    })).filter((group) => group.items.length > 0);
  }, [visibleItems, sort, catalogByKey]);

  // Sections start from the user's default; taps override it for this session.
  function isExpanded(status: ItemStatus) {
    return expanded[status] ?? libraryExpanded.includes(status);
  }

  function toggleStatus(status: ItemStatus) {
    setExpanded((current) => ({
      ...current,
      [status]: !isExpanded(status),
    }));
  }

  // Optimistic: the row updates right away, so quick repeated taps each add one.
  // Only the tapped row redraws; the others keep their objects and are memoized.
  const incrementProgress = useCallback(async (item: Item, progress: LibraryProgress) => {
    const next = progress.current + 1;
    setItems((current) =>
      current.map((row) => (row.id === item.id ? { ...row, [progress.field]: next } : row)),
    );
    try {
      await updateItem(item.id, { [progress.field]: next });
    } catch (saveError: unknown) {
      setError(saveError instanceof Error ? saveError.message : 'Failed to save progress');
    }
  }, []);

  const openNotes = useCallback((item: Item) => setNotesItem(item), []);

  function renderItem(item: Item) {
    return libraryView === 'card' ? (
      <LibraryPoster
        key={item.id}
        item={item}
        catalog={catalogByKey.get(catalogKey(item))}
        width={posterWidth}
        height={posterHeight}
        size={librarySize}
        onIncrement={incrementProgress}
        onOpenNotes={openNotes}
      />
    ) : (
      <LibraryRow
        key={item.id}
        item={item}
        catalog={catalogByKey.get(catalogKey(item))}
        size={librarySize}
        onIncrement={incrementProgress}
        onOpenNotes={openNotes}
      />
    );
  }

  return (
    <Screen>
      <LibrarySearchHeader />
      <ScreenScrollView
        keyboardShouldPersistTaps="handled"
        refreshControl={refreshControl}
        contentContainerStyle={{
          padding: 16,
          gap: 12,
          // Fill the screen even when the list is short, so pull-to-refresh
          // works from anywhere, not just over the content.
          flexGrow: 1,
          ...(items.length === 0 ? { justifyContent: 'center' } : null),
        }}>
      {error ? <Text>{error}</Text> : null}

      {items.length === 0 ? (
        <Text style={{ textAlign: 'center' }}>
          Nothing&apos;s in your library currently! Try adding entries from the explore tab!
        </Text>
      ) : visibleItems.length === 0 ? (
        <Text>No matching titles.</Text>
      ) : (
        groups.map((group) => (
          <LibraryStatusGroup
            key={group.status}
            title={STATUS_LABELS[group.status]}
            count={group.items.length}
            open={isSearching || isExpanded(group.status)}
            canToggle={!isSearching}
            onToggle={() => toggleStatus(group.status)}>
            {(limit) =>
              libraryView === 'card' ? (
                <MediaPosterGrid>{group.items.slice(0, limit).map(renderItem)}</MediaPosterGrid>
              ) : (
                group.items.slice(0, limit).map(renderItem)
              )
            }
          </LibraryStatusGroup>
        ))
      )}

      <NotesModal
        visible={notesItem != null}
        title={notesItem?.title ?? ''}
        notes={notesItem?.notes ?? ''}
        onClose={() => setNotesItem(null)}
        onSave={async (notes) => {
          if (!notesItem) {
            return;
          }

          const saved = await updateItem(notesItem.id, { notes: notes || null });
          if (!saved) {
            throw new Error('Failed to save notes');
          }

          setItems((current) => current.map((item) => (item.id === saved.id ? saved : item)));
          setNotesItem(saved.notes?.trim() ? saved : null);
        }}
      />
      </ScreenScrollView>
    </Screen>
  );
}

function NotesButton({
  item,
  onOpenNotes,
  onPoster = false,
}: {
  item: Item;
  onOpenNotes: (item: Item) => void;
  onPoster?: boolean;
}) {
  const colors = useColors();
  if (!item.notes?.trim()) {
    return null;
  }

  return (
    <Pressable
      onPress={() => onOpenNotes(item)}
      hitSlop={8}
      style={
        onPoster
          ? {
              position: 'absolute',
              top: 8,
              right: 4,
              padding: 6,
              borderRadius: 999,
              backgroundColor: colors.imageBadgeBackground,
            }
          : { padding: 8 }
      }
      accessibilityRole="button"
      accessibilityLabel="Open notes">
      <Ionicons
        name="chatbubble-outline"
        size={onPoster ? 16 : 18}
        color={onPoster ? colors.imageBadgeIcon : colors.textMuted}
      />
    </Pressable>
  );
}

// Poster-grid cell. In-progress titles get a progress bar along the cover (when
// there's a total) and a + badge in its bottom-right corner, which sits outside
// the link so tapping it doesn't open the page. Memoized, so it redraws only
// when its own item changes.
const POSTER_PLUS_SIZE: Record<LibrarySize, number> = { large: 28, medium: 24, small: 22 };
const POSTER_COUNT_FONT_SIZE: Record<LibrarySize, number> = { large: 13, medium: 12, small: 11 };

const LibraryPoster = memo(function LibraryPoster({
  item,
  catalog,
  width,
  height,
  size,
  onIncrement,
  onOpenNotes,
}: {
  item: Item;
  catalog: CatalogItem | undefined;
  width: number;
  height: number;
  size: LibrarySize;
  onIncrement: (item: Item, progress: LibraryProgress) => void;
  onOpenNotes: (item: Item) => void;
}) {
  const colors = useColors();
  const progress = libraryProgress(item, catalog);
  const plusSize = POSTER_PLUS_SIZE[size];
  return (
    <View style={{ width }}>
      <Link href={{ pathname: '/item/[id]', params: { id: String(item.id), title: item.title } }} asChild>
        <Pressable>
          <MediaPoster
            title={item.title}
            coverImageUrl={item.coverImageUrl}
            rating={item.rating}
            width={width}
            height={height}
            progress={progress?.fraction}
            small={size === 'small'}
          />
        </Pressable>
      </Link>
      <NotesButton item={item} onOpenNotes={onOpenNotes} onPoster />
      {progress ? (
        // Progress count in the bottom-left corner, level with the + badge:
        // "5/12" on Large posters; just "5" on narrower ones, where the bar
        // already shows how far along it is.
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: height - plusSize - 10,
            left: 6,
            maxWidth: width - plusSize - 18,
            height: plusSize,
            paddingHorizontal: size === 'small' ? 6 : 8,
            borderRadius: plusSize / 2,
            justifyContent: 'center',
            backgroundColor: colors.imageBadgeBackground,
          }}>
          <Text
            numberOfLines={1}
            style={{
              color: colors.imageBadgeIcon,
              fontSize: POSTER_COUNT_FONT_SIZE[size],
              fontWeight: '600',
            }}>
            {progress.total != null && size === 'large'
              ? `${progress.current}/${progress.total}`
              : `${progress.current}`}
          </Text>
        </View>
      ) : null}
      {progress ? (
        <Pressable
          onPress={() => onIncrement(item, progress)}
          disabled={!progress.canIncrement}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={`Add one ${progress.unit}`}
          accessibilityState={{ disabled: !progress.canIncrement }}
          style={({ pressed }) => ({
            position: 'absolute',
            // Just above the progress bar on the cover's bottom edge.
            top: height - plusSize - 10,
            right: 6,
            width: plusSize,
            height: plusSize,
            borderRadius: plusSize / 2,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.imageBadgeBackground,
            opacity: !progress.canIncrement ? 0.4 : pressed ? 0.7 : 1,
          })}>
          <Ionicons name="add" size={plusSize - 10} color={colors.imageBadgeIcon} />
        </Pressable>
      ) : null}
    </View>
  );
});

// List row with progress and the + button. Memoized, so tapping + on one row
// redraws only that row.
const LibraryRow = memo(function LibraryRow({
  item,
  catalog,
  size,
  onIncrement,
  onOpenNotes,
}: {
  item: Item;
  catalog: CatalogItem | undefined;
  size: LibrarySize;
  onIncrement: (item: Item, progress: LibraryProgress) => void;
  onOpenNotes: (item: Item) => void;
}) {
  const colors = useColors();
  const progress = libraryProgress(item, catalog);
  const subtitle =
    progress?.label ??
    libraryCountLabel(item.mediaType, {
      mangaOrigin: item.mangaOrigin,
      // No progress logged yet reads as the total ("20 episodes"), not "0 / 20".
      currentEpisodes: progress ? null : item.currentEpisodes,
      totalEpisodes: progress?.field === 'currentEpisodes' ? progress.total : item.totalEpisodes,
      currentPages: progress ? null : item.currentPages,
      totalPages: progress?.field === 'currentPages' ? progress.total : item.totalPages,
      currentChapters: progress ? null : item.currentChapters,
      totalChapters: progress?.field === 'currentChapters' ? progress.total : item.totalChapters,
      completed: item.status === 'completed',
    });

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 4,
        paddingVertical: 2,
        gap: 4,
      }}>
      <Link href={{ pathname: '/item/[id]', params: { id: String(item.id), title: item.title } }} asChild>
        <Pressable style={{ flex: 1 }}>
          <MediaRow
            title={item.title}
            subtitle={subtitle}
            rating={item.rating}
            coverImageUrl={item.coverImageUrl}
            progress={progress ? (progress.fraction ?? null) : undefined}
            size={size}
          />
        </Pressable>
      </Link>
      <NotesButton item={item} onOpenNotes={onOpenNotes} />
      {progress ? (
        <Pressable
          onPress={() => onIncrement(item, progress)}
          disabled={!progress.canIncrement}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={`Add one ${progress.unit}`}
          accessibilityState={{ disabled: !progress.canIncrement }}
          style={({ pressed }) => ({
            width: 32,
            height: 32,
            borderRadius: 16,
            borderWidth: 1,
            borderColor: colors.border,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: pressed ? colors.surface : 'transparent',
            opacity: progress.canIncrement ? 1 : 0.35,
          })}>
          <Ionicons name="add" size={20} color={colors.text} />
        </Pressable>
      ) : null}
    </View>
  );
});
