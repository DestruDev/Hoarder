import { Link, useRouter } from 'expo-router';
import { memo, useCallback, useMemo, useRef } from 'react';
import { Pressable } from 'react-native';

import { MediaPoster, MediaRow } from '@/components/media-cover';
import { hydrateSearchEntry } from '@/lib/catalog-sources/search';
import { saveCatalogEntry, type CollectionView, type NewCatalogItem } from '@/lib/db';
import { mediaTypeLabel } from '@/lib/status-labels';

// A row in Explore: a saved catalog row, or an online search result that gets saved
// to the catalog when opened.
export type ExploreItem = {
  key: string;
  media: NewCatalogItem;
  catalogId?: number;
};

export type RemoteOpener = {
  prefetch: (entry: ExploreItem) => Promise<number | null>;
  open: (entry: ExploreItem) => void;
};

export function sourceKey(media: NewCatalogItem): string | null {
  return media.source && media.externalId ? `${media.source}:${media.externalId}` : null;
}

// Saves a search result (with its full details) to the catalog and opens its page.
// The save starts on touch-down so it's usually done by the time the press ends.
export function useRemoteOpener(): RemoteOpener {
  const router = useRouter();
  const pending = useRef(new Map<string, Promise<number | null>>());
  const opening = useRef(false);

  const prefetch = useCallback((entry: ExploreItem) => {
    let saved = pending.current.get(entry.key);
    if (!saved) {
      saved = hydrateSearchEntry(entry.media)
        .then(saveCatalogEntry)
        .then((row) => row.id)
        .catch((reason: unknown) => {
          pending.current.delete(entry.key);
          console.warn('[Hoarder search] open failed:', reason);
          return null;
        });
      pending.current.set(entry.key, saved);
    }
    return saved;
  }, []);

  const open = useCallback(
    (entry: ExploreItem) => {
      if (opening.current) {
        return;
      }

      opening.current = true;
      prefetch(entry)
        .then((id) => {
          if (id != null) {
            router.push({ pathname: '/catalog/[id]', params: { id: String(id), title: entry.media.title } });
          }
        })
        .finally(() => {
          // Save fresh next time; a debug reset may have cleared the catalog meanwhile.
          pending.current.delete(entry.key);
          opening.current = false;
        });
    },
    [prefetch, router],
  );

  return useMemo(() => ({ prefetch, open }), [prefetch, open]);
}

export const ExploreEntry = memo(function ExploreEntry({
  entry,
  view,
  opener,
  posterWidth,
  posterHeight,
}: {
  entry: ExploreItem;
  view: CollectionView;
  opener: RemoteOpener;
  // Card view only; MediaPoster's default size when left out.
  posterWidth?: number;
  posterHeight?: number;
}) {
  const { media, catalogId } = entry;
  const content =
    view === 'list' ? (
      <MediaRow
        title={media.title}
        subtitle={mediaTypeLabel(media.mediaType, media.mangaOrigin)}
        coverImageUrl={media.coverImageUrl}
      />
    ) : (
      <MediaPoster title={media.title} coverImageUrl={media.coverImageUrl} width={posterWidth} height={posterHeight} />
    );

  if (catalogId == null) {
    return (
      <Pressable
        onPressIn={() => void opener.prefetch(entry)}
        onPress={() => opener.open(entry)}
        accessibilityRole="button"
        accessibilityLabel={media.title}>
        {content}
      </Pressable>
    );
  }

  return (
    <Link href={{ pathname: '/catalog/[id]', params: { id: String(catalogId), title: media.title } }} asChild>
      <Pressable>{content}</Pressable>
    </Link>
  );
});


