import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { FlatList, View } from 'react-native';

import { ExploreEntry, useRemoteOpener } from '@/components/explore-entry';
import { usePosterSize } from '@/components/media-cover';
import { MediaSearchRoot, useMediaQuery, useMediaSearch, type BrowseFilters } from '@/components/media-search';
import { ActiveTabOverride, MediaSearchContext } from '@/components/media-search/context';
import { HeaderFilterButton, HeaderSearchBar, HeaderSearchButton } from '@/components/media-search/headers';
import { useSyncRefreshControl } from '@/components/sync-refresh-control';
import { Screen, Text } from '@/components/themed';
import { useExploreSections } from '@/components/use-explore-sections';
import { CATALOG_SECTIONS, SEARCH_SECTIONS, type CatalogSection } from '@/lib/catalog-sections';
import { comicFilterValue, type MediaFilterValue } from '@/lib/media-search';

function findSection(id: string | undefined): CatalogSection | undefined {
  return CATALOG_SECTIONS.find((section) => section.id === id) ?? SEARCH_SECTIONS.find((section) => section.id === id);
}

// The media type filter value that matches a section: "tv", "comic:japanese"…
function filterValueFor(section: CatalogSection): MediaFilterValue {
  const type = section.types[0];
  return type === 'comic' ? comicFilterValue(section.origin ?? 'american') : type;
}

function parseFilters(raw: string | undefined): Partial<BrowseFilters> {
  if (!raw) {
    return {};
  }
  try {
    return JSON.parse(raw) as Partial<BrowseFilters>;
  } catch {
    return {};
  }
}

// "See all" for an Explore section: Explore as a grid of covers, with its own
// search and filters. It opens with Explore's search and filters, narrowed to
// the section's type ("Top TV" → TV only), and changing them here leaves the
// Explore tab alone.
export default function SectionScreen() {
  const params = useLocalSearchParams<{ id: string; q?: string; filters?: string }>();
  const section = findSection(params.id);
  // Read once; MediaSearchRoot only uses these on mount anyway.
  const [initialFilters] = useState(() => ({
    ...parseFilters(params.filters),
    ...(section ? { filter: [filterValueFor(section)] } : null),
  }));
  return (
    <MediaSearchRoot tab="explore" initialFilters={initialFilters} initialQuery={params.q}>
      <SectionGrid />
    </MediaSearchRoot>
  );
}

function SectionGrid() {
  const { browse } = useMediaQuery();
  const search = useMediaSearch();
  // Kept mounted after search closes so the bar can animate away.
  const [barVisible, setBarVisible] = useState(search.isSearching);
  useEffect(() => {
    if (search.isSearching) {
      setBarVisible(true);
    }
  }, [search.isSearching]);
  const { posterWidth, posterHeight, posterGap, columns } = usePosterSize();
  const opener = useRemoteOpener();
  const refreshControl = useSyncRefreshControl();
  // One list across types, in sort order, so adding a type in the filter mixes
  // its titles in rather than appending them.
  const { merged: entries, items, error, searching, remote } = useExploreSections();

  // Named after the section while the filter is a single type, else "Explore".
  const filter = browse.explore.filter;
  const single =
    filter.length === 1
      ? (searching ? SEARCH_SECTIONS : CATALOG_SECTIONS).find((section) => filterValueFor(section) === filter[0])
      : undefined;
  const title = single?.title ?? 'Explore';

  // A normal native header (back button, title, filter and search on the
  // right) rather than a hidden one with our own header like the tabs use. On
  // iOS, going back and forth between a hidden-header screen and title pages
  // left the title page's back button stuck. The header renders outside this
  // screen's search state, so pass that state through.
  const screenOptions = useMemo(
    () => ({
      title,
      headerRight: () => (
        <ActiveTabOverride.Provider value="explore">
          <MediaSearchContext.Provider value={search}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <HeaderFilterButton />
              <HeaderSearchButton />
            </View>
          </MediaSearchContext.Provider>
        </ActiveTabOverride.Provider>
      ),
    }),
    [search, title],
  );

  let status: ReactNode = null;
  if (searching && remote.loading) {
    status = <Text variant="secondary" style={{ marginTop: 16 }}>Searching online…</Text>;
  } else if (searching && remote.failed.length > 0) {
    status = (
      <Text variant="secondary" style={{ marginTop: 16 }}>
        {`Couldn't reach ${remote.failed.join(', ')}. Some results may be missing.`}
      </Text>
    );
  }

  return (
    <Screen>
      <Stack.Screen options={screenOptions} />
      {barVisible ? (
        <View style={{ height: 44 }}>
          <HeaderSearchBar
            open={search.isSearching}
            autoFocus
            onHidden={() => setBarVisible(false)}
          />
        </View>
      ) : null}
      <FlatList
        // A new column count needs a fresh list (rotating the phone).
        key={columns}
        data={entries}
        keyExtractor={(entry) => entry.key}
        numColumns={columns}
        renderItem={({ item }) => (
          <View style={{ width: posterWidth }}>
            <ExploreEntry
              entry={item}
              view="card"
              opener={opener}
              posterWidth={posterWidth}
              posterHeight={posterHeight}
            />
          </View>
        )}
        columnWrapperStyle={columns > 1 ? { gap: posterGap } : undefined}
        contentContainerStyle={{ padding: 16, gap: posterGap, flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={refreshControl}
        initialNumToRender={12}
        windowSize={7}
        ListFooterComponent={entries.length > 0 ? status : null}
        ListEmptyComponent={
          <View style={{ gap: 8 }}>
            {error ? <Text>{error}</Text> : null}
            <Text>
              {items == null ? 'Loading…' : searching && remote.loading ? 'Searching…' : 'No matching titles.'}
            </Text>
          </View>
        }
      />
    </Screen>
  );
}
