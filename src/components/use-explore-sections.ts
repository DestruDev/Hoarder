import { useFocusEffect } from 'expo-router';
import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';

import { sourceKey, type ExploreItem } from '@/components/explore-entry';
import { useMediaQuery } from '@/components/media-search';
import {
  CATALOG_SECTION_LIMIT,
  CATALOG_SECTIONS,
  SEARCH_SECTIONS,
  type CatalogSection,
} from '@/lib/catalog-sections';
import { getCatalogItems, getItems, peekCatalogItems, type CatalogItem, type Item, type NewCatalogItem } from '@/lib/db';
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
import { mergeSectionEntries } from '@/lib/merge-sections';
import { useDataVersion } from '@/lib/sync';
import { useRemoteSearch } from '@/lib/use-remote-search';

export type ExploreSection = CatalogSection & { items: ExploreItem[] };

function inSection(section: CatalogSection, media: NewCatalogItem): boolean {
  if (!section.types.includes(media.mediaType)) {
    return false;
  }

  return !section.origin || (media.mangaOrigin ?? 'american') === section.origin;
}

// Explore's sections (chart rows, or local and online search results) for the
// search and filters of the nearest MediaSearchRoot. Shared by the Explore tab
// and its "See all" page.
export function useExploreSections() {
  const { query, browse } = useMediaQuery();
  const { filter, sort, statusFilter, releaseFilter, genreFilter, dateRules } = browse.explore;
  const deferredQuery = useDeferredValue(query);
  const [items, setItems] = useState<CatalogItem[] | null>(() => peekCatalogItems());
  const [libraryByKey, setLibraryByKey] = useState<Map<string, Item>>(() => new Map());
  const [error, setError] = useState<string | null>(null);
  const searching = deferredQuery.trim().length > 0;
  const remote = useRemoteSearch(deferredQuery, filter);

  // Library status reloads on every write, even while hidden behind a pushed
  // screen, so it's current before the back animation ends and focus fires.
  const dataVersion = useDataVersion();
  useEffect(() => {
    let cancelled = false;

    getItems()
      .then((libraryRows) => {
        if (!cancelled) {
          setLibraryByKey(new Map(libraryRows.map((row) => [catalogKey(row), row])));
        }
      })
      .catch((loadError: unknown) => {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : 'Failed to load catalog');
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
        .then((rows) => {
          if (!cancelled) {
            setItems(rows);
            setError(null);
          }
        })
        .catch((loadError: unknown) => {
          if (!cancelled) {
            setError(loadError instanceof Error ? loadError.message : 'Failed to load catalog');
          }
        });

      return () => {
        cancelled = true;
      };
    }, []),
  );

  const { sections, merged } = useMemo(() => {
    const libraryStatus = (media: NewCatalogItem) => libraryByKey.get(catalogKey(media))?.status;
    const passesFilters = (media: NewCatalogItem) =>
      matchesMediaTypeFilter(media, filter) &&
      matchesStatusFilter(libraryStatus(media), statusFilter) &&
      matchesReleaseFilter(media.releaseStatus, releaseFilter) &&
      matchesGenreFilter(media.genres, genreFilter) &&
      matchesDateRules(releaseDateOf(media), dateRules);

    // Without a search, only chart rows; titles saved from search or Related stay
    // findable but don't crowd the charts.
    const visibleItems = sortEntries(
      (items ?? []).filter(
        (item) =>
          (searching || item.featured) &&
          matchesMediaName(item.title, deferredQuery) &&
          passesFilters(item),
      ),
      sort,
      (item) => ({ title: item.title, catalog: item, library: libraryByKey.get(catalogKey(item)) }),
    );

    const localKeys = new Set<string>();
    for (const item of visibleItems) {
      localKeys.add(catalogKey(item));
      const id = sourceKey(item);
      if (id) {
        localKeys.add(id);
      }
    }

    // Online results go after local matches, in the order the APIs ranked them.
    const remoteItems = searching
      ? remote.items.filter((media) => {
          const id = sourceKey(media);
          return (
            !localKeys.has(catalogKey(media)) && !(id && localKeys.has(id)) && passesFilters(media)
          );
        })
      : [];

    const sections: ExploreSection[] = (searching ? SEARCH_SECTIONS : CATALOG_SECTIONS)
      .map((section) => ({
        ...section,
        items: [
          ...visibleItems
            .filter((item) => inSection(section, item))
            .slice(0, CATALOG_SECTION_LIMIT)
            .map((item): ExploreItem => ({ key: String(item.id), media: item, catalogId: item.id })),
          ...remoteItems
            .filter((media) => inSection(section, media))
            .map((media): ExploreItem => ({
              key: `remote:${sourceKey(media) ?? catalogKey(media)}`,
              media,
            })),
        ],
      }))
      .filter((section) => section.items.length > 0);

    // The same titles as one list across every type, in the active sort order.
    const merged = mergeSectionEntries(
      sections,
      visibleItems.map((item) => String(item.id)),
    );

    return { sections, merged };
  }, [
    deferredQuery,
    filter,
    genreFilter,
    items,
    libraryByKey,
    releaseFilter,
    remote.items,
    searching,
    sort,
    statusFilter,
    dateRules,
  ]);

  return { sections, merged, items, error, searching, remote };
}
