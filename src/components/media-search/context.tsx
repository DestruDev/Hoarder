import { useSegments } from 'expo-router';
import { createContext, useContext } from 'react';

import {
  DEFAULT_STATUS_FILTER,
  type DateRule,
  DEFAULT_MEDIA_FILTER,
  DEFAULT_RELEASE_FILTER,
  type FeedFilter,
  type MediaBrowseFilter,
  type StatusFilterValue,
} from '@/lib/media-search';
import { type ReleaseStatus } from '@/lib/db/types';
import { DEFAULT_SORTS, type BrowseTab, type MediaSort } from '@/lib/media-sort';

// Search and filter state shared by the tab headers, the filter UI and the
// screens that read the current query.

type MediaSearchContextValue = {
  query: string;
  isSearching: boolean;
  openSearch: () => void;
  closeSearch: () => void;
  setQuery: (query: string) => void;
  filter: MediaBrowseFilter;
  setFilter: (filter: MediaBrowseFilter) => void;
  feedFilter: FeedFilter;
  setFeedFilter: (filter: FeedFilter) => void;
  sort: MediaSort;
  setSort: (sort: MediaSort) => void;
  statusFilter: StatusFilterValue[];
  setStatusFilter: (filter: StatusFilterValue[]) => void;
  releaseFilter: ReleaseStatus[];
  setReleaseFilter: (filter: ReleaseStatus[]) => void;
  genreFilter: string[];
  setGenreFilter: (filter: string[]) => void;
  dateRules: DateRule[];
  setDateRules: (rules: DateRule[]) => void;
  applyFilters: (filters: BrowseFilters) => void;
  openFilter: () => void;
};

export type BrowseFilters = {
  filter: MediaBrowseFilter;
  sort: MediaSort;
  statusFilter: StatusFilterValue[];
  releaseFilter: ReleaseStatus[];
  genreFilter: string[];
  dateRules: DateRule[];
};

export function defaultBrowseFilters(tab: BrowseTab): BrowseFilters {
  return {
    filter: DEFAULT_MEDIA_FILTER,
    sort: DEFAULT_SORTS[tab],
    statusFilter: DEFAULT_STATUS_FILTER,
    releaseFilter: DEFAULT_RELEASE_FILTER,
    genreFilter: [],
    dateRules: [],
  };
}

type MediaQueryContextValue = Pick<MediaSearchContextValue, 'query' | 'feedFilter'> & {
  browse: Record<BrowseTab, BrowseFilters>;
};

export const MediaSearchContext = createContext<MediaSearchContextValue | null>(null);
export const MediaQueryContext = createContext<MediaQueryContextValue | null>(null);

export function useMediaSearch() {
  const value = useContext(MediaSearchContext);
  if (!value) {
    throw new Error('useMediaSearch must be used within MediaSearchRoot');
  }
  return value;
}

export function useMediaQuery() {
  const value = useContext(MediaQueryContext);
  if (!value) {
    throw new Error('useMediaQuery must be used within MediaSearchRoot');
  }
  return value;
}

// Lets a screen outside the tabs (e.g. someone else's list) reuse the search and
// filter UI as if it were that tab. Set by MediaSearchRoot's `tab` prop.
export const ActiveTabOverride = createContext<string | null>(null);

export function useActiveTab(): string {
  const override = useContext(ActiveTabOverride);
  const segments = useSegments();
  if (override) {
    return override;
  }
  // Typed routes narrow segments per route; any route can render this header.
  const tabsIndex = (segments as string[]).indexOf('(tabs)');
  if (tabsIndex >= 0) {
    return segments[tabsIndex + 1] ?? 'index';
  }

  return segments[0] ?? 'index';
}

export function isSearchTab(tab: string) {
  return tab === 'library' || tab === 'explore' || tab === 'settings';
}
