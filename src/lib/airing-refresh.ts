import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import {
  episodeCount,
  fetchAnilist,
  mapReleaseStatus as anilistStatus,
  type AnilistMedia,
} from '@/lib/catalog-sources/anilist';
import { fetchJson, mapInBatches } from '@/lib/catalog-sources/http';
import { countAiredEpisodes, type TvmazeShow } from '@/lib/catalog-sources/tvmaze';
import { getCatalogVersion, notifyCatalogWrite, onCatalogWrite } from '@/lib/db/changes';
import { getCatalogItems, updateCatalogCounts, type CatalogCountUpdate } from '@/lib/db/catalog-store';
import { getItems } from '@/lib/db/items';
import type { CatalogItem, Item, ReleaseStatus } from '@/lib/db/types';
import { catalogKey } from '@/lib/media-sort';

// Keeps aired episode counts current for airing shows you're watching, so
// "5 / 8 eps aired · Caught up" doesn't go stale after a new episode drops.
// Runs when the app opens and when it returns to the foreground, at most once
// every few hours.

const REFRESH_INTERVAL_MS = 3 * 60 * 60 * 1000;
const ANILIST_PAGE_SIZE = 50;

const ANILIST_COUNTS_QUERY = `
query ($ids: [Int], $perPage: Int) {
  Page(perPage: $perPage) {
    media(id_in: $ids, type: ANIME) {
      id
      status
      episodes
      nextAiringEpisode {
        episode
      }
    }
  }
}
`;

export type FetchedCounts = { totalEpisodes: number | null; releaseStatus: ReleaseStatus | null };

// Catalog rows for airing TV and anime that are In Progress or Revisiting.
export function airingWatchTargets(items: Item[], catalog: CatalogItem[]): CatalogItem[] {
  const byKey = new Map(catalog.map((row) => [catalogKey(row), row]));
  const targets = new Map<number, CatalogItem>();
  for (const item of items) {
    if (item.status !== 'in_progress' && item.status !== 'revisiting') {
      continue;
    }
    if (item.mediaType !== 'tv' && item.mediaType !== 'anime') {
      continue;
    }
    const row = byKey.get(catalogKey(item));
    if (row && (row.releaseStatus ?? item.releaseStatus) === 'releasing') {
      targets.set(row.id, row);
    }
  }
  return [...targets.values()];
}

// Only rows whose count or status actually moved. A failed or empty lookup
// keeps what's there rather than wiping the count.
export function countUpdates(rows: CatalogItem[], fetched: Map<number, FetchedCounts>): CatalogCountUpdate[] {
  const updates: CatalogCountUpdate[] = [];
  for (const row of rows) {
    const next = fetched.get(row.id);
    if (!next) {
      continue;
    }
    const totalEpisodes = next.totalEpisodes ?? row.totalEpisodes;
    const releaseStatus = next.releaseStatus ?? row.releaseStatus;
    if (totalEpisodes !== row.totalEpisodes || releaseStatus !== row.releaseStatus) {
      updates.push({ id: row.id, totalEpisodes, releaseStatus });
    }
  }
  return updates;
}

type AnilistCountsResponse = { data?: { Page?: { media?: (AnilistMedia | null)[] | null } | null } | null };

async function fetchAnilistCounts(rows: CatalogItem[], into: Map<number, FetchedCounts>): Promise<void> {
  const rowByExternalId = new Map(rows.map((row) => [Number(row.externalId), row]));
  const ids = [...rowByExternalId.keys()].filter(Number.isFinite);

  for (let index = 0; index < ids.length; index += ANILIST_PAGE_SIZE) {
    const chunk = ids.slice(index, index + ANILIST_PAGE_SIZE);
    try {
      const payload = await fetchAnilist<AnilistCountsResponse>(ANILIST_COUNTS_QUERY, {
        ids: chunk,
        perPage: ANILIST_PAGE_SIZE,
      });
      for (const media of payload.data?.Page?.media ?? []) {
        const row = media?.id != null ? rowByExternalId.get(media.id) : undefined;
        if (media && row) {
          into.set(row.id, { totalEpisodes: episodeCount(media), releaseStatus: anilistStatus(media.status) });
        }
      }
    } catch (reason) {
      console.warn('[Hoarder airing] AniList refresh failed:', reason);
    }
  }
}

function tvmazeStatus(status: string | null | undefined): ReleaseStatus | null {
  switch (status) {
    case 'Ended':
      return 'released';
    case 'Running':
    case 'To Be Determined':
      return 'releasing';
    default:
      return null;
  }
}

// One request per show. Older rows have no TVMaze id, so those are looked up by
// title, the same way the catalog found them in the first place.
async function fetchTvmazeCounts(rows: CatalogItem[], into: Map<number, FetchedCounts>): Promise<void> {
  await mapInBatches(rows, 3, async (row) => {
    const url =
      row.source === 'tvmaze' && row.externalId
        ? `https://api.tvmaze.com/shows/${encodeURIComponent(row.externalId)}?embed=episodes`
        : `https://api.tvmaze.com/singlesearch/shows?q=${encodeURIComponent(row.title)}&embed=episodes`;
    try {
      const show = (await fetchJson(url)) as TvmazeShow;
      const episodes = show._embedded?.episodes;
      into.set(row.id, {
        totalEpisodes: episodes?.length ? countAiredEpisodes(episodes) || null : null,
        releaseStatus: tvmazeStatus(show.status),
      });
    } catch (reason) {
      console.warn(`[Hoarder airing] TVMaze refresh failed for ${row.title}:`, reason);
    }
    return null;
  });
}

let lastRun = 0;
let running: Promise<void> | null = null;

export function refreshAiringCounts({ force = false } = {}): Promise<void> {
  if (running) {
    return running;
  }
  if (!force && Date.now() - lastRun < REFRESH_INTERVAL_MS) {
    return Promise.resolve();
  }
  lastRun = Date.now();

  running = (async () => {
    try {
      const [items, catalog] = await Promise.all([getItems(), getCatalogItems()]);
      const targets = airingWatchTargets(items, catalog);
      if (targets.length === 0) {
        return;
      }

      const fetched = new Map<number, FetchedCounts>();
      await Promise.all([
        fetchAnilistCounts(
          targets.filter((row) => row.source === 'anilist' && row.externalId),
          fetched,
        ),
        fetchTvmazeCounts(
          targets.filter((row) => row.mediaType === 'tv'),
          fetched,
        ),
      ]);

      // Compare against fresh rows, in case one was saved meanwhile (opening its page).
      const fresh = new Map((await getCatalogItems()).map((row) => [row.id, row]));
      const current = targets.map((row) => fresh.get(row.id)).filter((row): row is CatalogItem => row != null);
      if ((await updateCatalogCounts(countUpdates(current, fetched))) > 0) {
        notifyCatalogWrite();
      }
    } catch (reason) {
      console.warn('[Hoarder airing] Refresh failed:', reason);
    } finally {
      running = null;
    }
  })();
  return running;
}

// Refreshes now and whenever the app returns to the foreground. Returns a cleanup.
export function startAiringRefresh(): () => void {
  void refreshAiringCounts();
  const subscription = AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      void refreshAiringCounts();
    }
  });
  return () => subscription.remove();
}

// Changes when a background refresh updates catalog rows; screens that show
// catalog counts reload on it.
export function useCatalogVersion(): number {
  return useSyncExternalStore(onCatalogWrite, getCatalogVersion);
}
