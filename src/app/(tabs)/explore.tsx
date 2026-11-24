import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { memo, type ReactNode } from 'react';
import { FlatList, Pressable, SectionList, View } from 'react-native';

import { useAppSettings } from '@/components/app-settings';
import { ExploreEntry, useRemoteOpener, type RemoteOpener } from '@/components/explore-entry';
import { ExploreSearchHeader, useMediaQuery } from '@/components/media-search';
import { useSyncRefreshControl } from '@/components/sync-refresh-control';
import { Screen, Text } from '@/components/themed';
import { useColors } from '@/components/theme-colors';
import { useExploreSections, type ExploreSection } from '@/components/use-explore-sections';

export default function ExploreScreen() {
  const colors = useColors();
  const { exploreView } = useAppSettings();
  const opener = useRemoteOpener();
  const refreshControl = useSyncRefreshControl();
  const { sections, items, error, searching, remote } = useExploreSections();

  let searchStatus: ReactNode = null;
  if (searching && remote.loading) {
    searchStatus = <Text style={{ color: colors.textMuted, marginTop: 16 }}>Searching online…</Text>;
  } else if (searching && remote.failed.length > 0) {
    searchStatus = (
      <Text style={{ color: colors.textMuted, marginTop: 16 }}>
        {`Couldn't reach ${remote.failed.join(', ')}. Some results may be missing.`}
      </Text>
    );
  }

  const emptyState = (
    <View style={{ gap: 8 }}>
      {error ? <Text>{error}</Text> : null}
      <Text>
        {items == null
          ? 'Loading…'
          : searching && remote.loading
            ? 'Searching…'
            : items.length === 0 && !searching
              ? 'No catalog titles yet.'
              : 'No matching titles.'}
      </Text>
    </View>
  );

  const footer = sections.length > 0 ? searchStatus : null;

  return (
    <Screen>
      <ExploreSearchHeader />
      {exploreView === 'list' ? (
        <SectionList
          sections={sections.map((section) => ({ ...section, data: section.items }))}
          keyExtractor={(entry) => entry.key}
          renderItem={({ item }) => <ExploreEntry entry={item} view="list" opener={opener} />}
          renderSectionHeader={({ section }) => (
            <SectionTitle title={section.title} first={section.id === sections[0]?.id} />
          )}
          ItemSeparatorComponent={RowSeparator}
          ListEmptyComponent={emptyState}
          ListFooterComponent={footer}
          stickySectionHeadersEnabled={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={refreshControl}
          initialNumToRender={8}
          windowSize={7}
          style={{ flex: 1, backgroundColor: colors.background }}
          contentContainerStyle={{ padding: 16, flexGrow: 1 }}
        />
      ) : (
        <FlatList
          data={sections}
          keyExtractor={(section) => section.id}
          renderItem={({ item: section }) => <PosterSection section={section} opener={opener} />}
          ItemSeparatorComponent={SectionSeparator}
          ListEmptyComponent={emptyState}
          ListFooterComponent={footer}
          keyboardShouldPersistTaps="handled"
          refreshControl={refreshControl}
          initialNumToRender={4}
          windowSize={5}
          style={{ flex: 1, backgroundColor: colors.background }}
          contentContainerStyle={{ padding: 16, flexGrow: 1 }}
        />
      )}
    </Screen>
  );
}

const POSTER_STRIDE = 120 + 12;

function SectionTitle({ title, first }: { title: string; first: boolean }) {
  return (
    <Text variant="heading" accessibilityRole="header" style={{ marginTop: first ? 0 : 20, marginBottom: 10 }}>
      {title}
    </Text>
  );
}

function RowSeparator() {
  return <View style={{ height: 8 }} />;
}

function SectionSeparator() {
  return <View style={{ height: 20 }} />;
}

function PosterSeparator() {
  return <View style={{ width: 12 }} />;
}

const PosterSection = memo(function PosterSection({
  section,
  opener,
}: {
  section: ExploreSection;
  opener: RemoteOpener;
}) {
  const router = useRouter();
  const colors = useColors();
  const { query, browse } = useMediaQuery();

  // The page starts from what Explore shows now: same search, sort and filters,
  // with the type narrowed to this section.
  function seeAll() {
    router.push({
      pathname: '/section/[id]',
      params: { id: section.id, q: query, filters: JSON.stringify(browse.explore) },
    });
  }

  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text variant="heading" accessibilityRole="header" style={{ flexShrink: 1 }}>
          {section.title}
        </Text>
        {/* Only worth it once the row scrolls past what fits on screen. */}
        {section.items.length > 3 ? (
          <Pressable
            onPress={seeAll}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`See all ${section.title}`}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
            <Text variant="secondary">See all</Text>
            <Ionicons name="chevron-forward" size={14} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>
      <FlatList
        horizontal
        data={section.items}
        keyExtractor={(entry) => entry.key}
        renderItem={({ item }) => <ExploreEntry entry={item} view="card" opener={opener} />}
        ItemSeparatorComponent={PosterSeparator}
        getItemLayout={(_, index) => ({ length: POSTER_STRIDE, offset: POSTER_STRIDE * index, index })}
        showsHorizontalScrollIndicator={false}
        initialNumToRender={4}
        maxToRenderPerBatch={6}
        windowSize={3}
        contentContainerStyle={{ paddingRight: 4 }}
      />
    </View>
  );
});
