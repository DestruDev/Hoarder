import Ionicons from '@expo/vector-icons/Ionicons';
import { Link, Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { useAuth } from '@/components/auth-provider';
import { LibraryStatusGroup } from '@/components/library-status-group';
import { MediaRow } from '@/components/media-cover';
import { MediaSearchRoot, TabSearchHeader, useMediaQuery } from '@/components/media-search';
import { formatCount } from '@/components/profile-stats';
import { Screen, ScreenScrollView, Text } from '@/components/themed';
import { useColors } from '@/components/theme-colors';
import { ITEM_STATUSES, type CatalogItem, type ItemStatus } from '@/lib/db';
import {
  matchesDateRules,
  matchesGenreFilter,
  matchesMediaName,
  matchesMediaTypeFilter,
  matchesReleaseFilter,
  matchesStatusFilter,
  releaseDateOf,
} from '@/lib/media-search';
import { catalogKey, sortEntries } from '@/lib/media-sort';
import { libraryCountLabel, STATUS_LABELS } from '@/lib/status-labels';
import { useProfileStats, type ProfileLibraryRow } from '@/lib/use-profile-stats';

// Profile → Total titles: a user's whole list (yours or theirs) with the same
// search, sort and filters as Library. It gets its own search/filter state, so
// it doesn't change your Library's.
export default function ProfileListScreen() {
  return (
    <MediaSearchRoot tab="library">
      <Stack.Screen options={{ headerShown: false, title: 'Library' }} />
      <ProfileList />
    </MediaSearchRoot>
  );
}

// Your rows open the library item; someone else's open the title's catalog page
// when this device has it.
function ListRow({ row, catalog }: { row: ProfileLibraryRow; catalog: CatalogItem | undefined }) {
  const content = (
    <MediaRow
      title={row.title}
      subtitle={libraryCountLabel(row.mediaType, {
        mangaOrigin: row.mangaOrigin,
        currentEpisodes: row.currentEpisodes,
        totalEpisodes: row.totalEpisodes,
        currentPages: row.currentPages,
        totalPages: row.totalPages,
        currentChapters: row.currentChapters,
        totalChapters: row.totalChapters,
        completed: row.status === 'completed',
      })}
      rating={row.rating}
      coverImageUrl={row.coverImageUrl}
    />
  );

  if ('id' in row) {
    return (
      <Link href={{ pathname: '/item/[id]', params: { id: String(row.id), title: row.title } }} asChild>
        <Pressable>{content}</Pressable>
      </Link>
    );
  }

  if (catalog) {
    return (
      <Link href={{ pathname: '/catalog/[id]', params: { id: String(catalog.id), title: row.title } }} asChild>
        <Pressable>{content}</Pressable>
      </Link>
    );
  }

  return content;
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  const colors = useColors();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
      <Text>{label}</Text>
      <Text style={{ color: colors.textMuted }}>{value}</Text>
    </View>
  );
}

function ProfileList() {
  const colors = useColors();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const isSelf = id === session?.user.id;
  const { stats, library, catalog, error } = useProfileStats(id, isSelf);
  const { query, browse } = useMediaQuery();
  const { filter, sort, statusFilter, releaseFilter, genreFilter, dateRules } = browse.library;
  // Everything starts open; taps collapse sections for as long as the screen is open.
  const [collapsed, setCollapsed] = useState<Partial<Record<ItemStatus, boolean>>>({});

  const catalogByKey = useMemo(() => new Map(catalog.map((row) => [catalogKey(row), row])), [catalog]);
  const isSearching = query.trim().length > 0;

  const groups = useMemo(() => {
    const visible = library.filter((row) => {
      const catalogRow = catalogByKey.get(catalogKey(row));
      return (
        matchesMediaName(row.title, query) &&
        matchesMediaTypeFilter(row, filter) &&
        matchesStatusFilter(row.status, statusFilter) &&
        matchesReleaseFilter(catalogRow?.releaseStatus ?? row.releaseStatus, releaseFilter) &&
        matchesGenreFilter(catalogRow?.genres, genreFilter) &&
        matchesDateRules(releaseDateOf(catalogRow ?? {}), dateRules)
      );
    });
    const sorted = sortEntries(visible, sort, (row) => ({
      title: row.title,
      library: row,
      catalog: catalogByKey.get(catalogKey(row)),
    }), { tieBreak: 'title' });
    return ITEM_STATUSES.map((status) => ({
      status,
      rows: sorted.filter((row) => row.status === status),
    })).filter((group) => group.rows.length > 0);
  }, [catalogByKey, dateRules, filter, genreFilter, library, query, releaseFilter, sort, statusFilter]);

  const back = (
    <Pressable
      onPress={() => router.back()}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel="Back"
      style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: 4 }}>
      <Ionicons name="chevron-back" size={26} color={colors.text} />
    </Pressable>
  );

  return (
    <Screen>
      <TabSearchHeader title="Library" showFilter leftAction={back} />
      <ScreenScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 32 }}>
        {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}
        {!stats && !error ? <ActivityIndicator style={{ marginTop: 32 }} color={colors.text} /> : null}
        {stats ? (
          <>
            <View style={{ padding: 12, borderRadius: 10, backgroundColor: colors.surface, gap: 8 }}>
              <SummaryRow label="Total titles" value={formatCount(stats.total)} />
              <SummaryRow label="Episodes watched" value={formatCount(stats.episodesWatched)} />
              <SummaryRow label="Chapters read" value={formatCount(stats.chaptersRead)} />
              <SummaryRow label="Pages read" value={formatCount(stats.pagesRead)} />
              <SummaryRow label="Games played" value={formatCount(stats.gamesPlayed)} />
            </View>
            {library.length === 0 ? (
              <Text style={{ color: colors.textMuted, textAlign: 'center', marginTop: 16 }}>
                {isSelf ? 'Nothing in your library yet.' : 'Nothing in their library yet.'}
              </Text>
            ) : groups.length === 0 ? (
              <Text style={{ color: colors.textMuted }}>No matching titles.</Text>
            ) : (
              groups.map((group) => (
                <LibraryStatusGroup
                  key={group.status}
                  title={STATUS_LABELS[group.status]}
                  count={group.rows.length}
                  open={isSearching || !collapsed[group.status]}
                  canToggle={!isSearching}
                  onToggle={() =>
                    setCollapsed((current) => ({ ...current, [group.status]: !current[group.status] }))
                  }>
                  {(limit) => group.rows.slice(0, limit).map((row) => (
                    <ListRow
                      key={'id' in row ? `local:${row.id}` : row.syncId}
                      row={row}
                      catalog={catalogByKey.get(catalogKey(row))}
                    />
                  ))}
                </LibraryStatusGroup>
              ))
            )}
          </>
        ) : null}
      </ScreenScrollView>
    </Screen>
  );
}
