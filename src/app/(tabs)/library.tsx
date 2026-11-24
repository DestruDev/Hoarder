import Ionicons from '@expo/vector-icons/Ionicons';
import { Link, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { useAppSettings } from '@/components/app-settings';
import { LibraryStatusGroup } from '@/components/library-status-group';
import { MediaPoster, MediaPosterGrid, MediaRow, usePosterSize } from '@/components/media-cover';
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

export default function LibraryScreen() {
  const colors = useColors();
  const { query, browse } = useMediaQuery();
  const { filter, sort, statusFilter, releaseFilter, genreFilter, dateRules } = browse.library;
  const { libraryView, libraryExpanded } = useAppSettings();
  const { posterWidth, posterHeight } = usePosterSize();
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
          setItems(rows);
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

  const visibleItems = items.filter(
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
  );
  const isSearching = query.trim().length > 0;

  const sortedItems = sortEntries(visibleItems, sort, (item) => ({
    title: item.title,
    library: item,
    catalog: catalogByKey.get(catalogKey(item)),
  }));

  const groups = ITEM_STATUSES.map((status) => ({
    status,
    items: sortedItems.filter((item) => item.status === status),
  })).filter((group) => group.items.length > 0);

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
  async function incrementProgress(item: Item, progress: LibraryProgress) {
    const next = progress.current + 1;
    setItems((current) =>
      current.map((row) => (row.id === item.id ? { ...row, [progress.field]: next } : row)),
    );
    try {
      await updateItem(item.id, { [progress.field]: next });
    } catch (saveError: unknown) {
      setError(saveError instanceof Error ? saveError.message : 'Failed to save progress');
    }
  }

  function renderItem(item: Item) {
    const notesButton = item.notes?.trim() ? (
      <Pressable
        onPress={() => setNotesItem(item)}
        hitSlop={8}
        style={
          libraryView === 'card'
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
          size={libraryView === 'card' ? 16 : 18}
          color={libraryView === 'card' ? colors.imageBadgeIcon : colors.textMuted}
        />
      </Pressable>
    ) : null;

    if (libraryView === 'card') {
      return (
        <View key={item.id} style={{ width: posterWidth }}>
          <Link href={{ pathname: '/item/[id]', params: { id: String(item.id), title: item.title } }} asChild>
            <Pressable>
              <MediaPoster
                title={item.title}
                coverImageUrl={item.coverImageUrl}
                rating={item.rating}
                width={posterWidth}
                height={posterHeight}
              />
            </Pressable>
          </Link>
          {notesButton}
        </View>
      );
    }

    const progress = libraryProgress(item, catalogByKey.get(catalogKey(item)));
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
        key={item.id}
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
            />
          </Pressable>
        </Link>
        {notesButton}
        {progress ? (
          <Pressable
            onPress={() => void incrementProgress(item, progress)}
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
