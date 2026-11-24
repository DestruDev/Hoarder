import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { type FeedFilter } from '@/lib/media-search';
import { browseTabFor, type BrowseTab } from '@/lib/media-sort';

import {
  ActiveTabOverride,
  type BrowseFilters,
  defaultBrowseFilters,
  isSearchTab,
  MediaQueryContext,
  MediaSearchContext,
  useActiveTab,
} from './context';
import { FeedFilterDropdown } from './feed-filter';
import { MediaFilterSheet } from './filter-sheet';

// Provides the search and filter state and renders the filter menu for the
// current tab.

export function MediaSearchRoot({
  children,
  tab: tabOverride,
  initialFilters,
  initialQuery,
}: {
  children: ReactNode;
  tab?: string;
  // Starting filters for this tab, e.g. a "See all" page opening on one type.
  // Read once on mount.
  initialFilters?: Partial<BrowseFilters>;
  // Starts with the search bar open on this text. Read once on mount.
  initialQuery?: string;
}) {
  const routeTab = useActiveTab();
  const tab = tabOverride ?? routeTab;
  const [isSearching, setIsSearching] = useState(() => Boolean(initialQuery?.trim()));
  const [query, setQuery] = useState(() => initialQuery?.trim() ?? '');
  const [feedFilter, setFeedFilter] = useState<FeedFilter>([]);
  const [browse, setBrowse] = useState<Record<BrowseTab, BrowseFilters>>(() => {
    const initial = {
      library: defaultBrowseFilters('library'),
      explore: defaultBrowseFilters('explore'),
    };
    const startTab = browseTabFor(tab);
    initial[startTab] = { ...initial[startTab], ...initialFilters };
    return initial;
  });
  const browseTab = browseTabFor(tab);
  const { filter, sort, statusFilter, releaseFilter, genreFilter, dateRules } = browse[browseTab];
  const [filterOpen, setFilterOpen] = useState(false);

  const setters = useMemo(() => {
    function setField<K extends keyof BrowseFilters>(key: K) {
      return (next: BrowseFilters[K]) =>
        setBrowse((current) => ({
          ...current,
          [browseTab]: { ...current[browseTab], [key]: next },
        }));
    }

    return {
      setFilter: setField('filter'),
      setSort: setField('sort'),
      setStatusFilter: setField('statusFilter'),
      setReleaseFilter: setField('releaseFilter'),
      setGenreFilter: setField('genreFilter'),
      setDateRules: setField('dateRules'),
      applyFilters: (next: BrowseFilters) =>
        setBrowse((current) => ({ ...current, [browseTab]: next })),
    };
  }, [browseTab]);

  const openSearch = useCallback(() => {
    setFilterOpen(false);
    setIsSearching(true);
  }, []);

  const closeSearch = useCallback(() => {
    setIsSearching(false);
    setQuery('');
  }, []);

  const openFilter = useCallback(() => {
    setFilterOpen(true);
  }, []);

  useEffect(() => {
    if (isSearchTab(tab)) {
      return;
    }

    if (isSearching) {
      setIsSearching(false);
      setQuery('');
    }
  }, [isSearching, tab]);

  useEffect(() => {
    setFilterOpen(false);
  }, [tab]);

  const value = useMemo(
    () => ({
      query,
      isSearching,
      openSearch,
      closeSearch,
      setQuery,
      feedFilter,
      setFeedFilter,
      filter,
      sort,
      statusFilter,
      releaseFilter,
      genreFilter,
      dateRules,
      ...setters,
      openFilter,
    }),
    [
      closeSearch,
      dateRules,
      feedFilter,
      filter,
      genreFilter,
      isSearching,
      openFilter,
      openSearch,
      query,
      releaseFilter,
      setters,
      sort,
      statusFilter,
    ],
  );
  const queryValue = useMemo(() => ({ query, feedFilter, browse }), [browse, feedFilter, query]);

  return (
    <ActiveTabOverride.Provider value={tabOverride ?? null}>
      <MediaSearchContext.Provider value={value}>
        <MediaQueryContext.Provider value={queryValue}>
          <View style={{ flex: 1 }}>
            {children}
            <HeaderFilterMenu visible={filterOpen} onClose={() => setFilterOpen(false)} />
          </View>
        </MediaQueryContext.Provider>
      </MediaSearchContext.Provider>
    </ActiveTabOverride.Provider>
  );
}

export function HeaderFilterMenu({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const tab = useActiveTab();

  return tab === 'index' ? (
    <FeedFilterDropdown visible={visible} onClose={onClose} />
  ) : (
    <MediaFilterSheet visible={visible} onClose={onClose} />
  );
}
