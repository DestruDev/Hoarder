import { mapMedia, type AnilistMedia } from '@/lib/catalog-sources/anilist';
import {
  isChapteredMediaType,
  type ItemStatus,
  type NewCatalogItem,
  type NewItemInput,
} from '@/lib/db/types';
import { catalogKey } from '@/lib/media-sort';

// The shared half of the list imports (Settings → Account → Import). Each source
// (lib/anilist-import.ts, lib/mal-import.ts) turns its list into ImportEntry
// rows, with title details from AniList; this decides what to add.

export type ImportEntry = {
  kind: 'anime' | 'comic';
  // null when the source used a status Hoarder doesn't have.
  status: ItemStatus | null;
  // 0–10; 0 or null means unscored.
  score: number | null;
  // Episodes for anime, chapters for manga.
  progress: number | null;
  notes: string | null;
  // ISO timestamps.
  startDate: string | null;
  finishDate: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  // AniList's details for the title; null when it couldn't be matched.
  media: (AnilistMedia & { isAdult?: boolean | null }) | null;
};

export type PlannedImport = {
  item: NewItemInput & { updatedAt: string };
  catalog: NewCatalogItem;
};

export type ImportPlan = {
  toAdd: PlannedImport[];
  // Already in your library (same type and title); left untouched.
  alreadyInLibrary: number;
  // Novels, music, adult titles, unknown statuses, or titles AniList couldn't match.
  unsupported: number;
};

export function unixToIso(seconds: number | null | undefined): string | null {
  return seconds && seconds > 0 ? new Date(seconds * 1000).toISOString() : null;
}

export function dateToIso(year: number | null | undefined, month: number | null | undefined, day: number | null | undefined): string | null {
  if (!year || !month || !day || month > 12 || day > 31) {
    return null;
  }
  const iso = new Date(Date.UTC(year, month - 1, day));
  return Number.isNaN(iso.getTime()) || iso.getUTCDate() !== day ? null : iso.toISOString();
}

// Hoarder scores run 0.1–10.0.
function mapScore(score: number | null | undefined): number | null {
  if (!score || score <= 0) {
    return null;
  }
  return Math.round(Math.min(10, Math.max(0.1, score)) * 10) / 10;
}

// Imports never show up in feeds. The server only posts activity for items
// whose updated_at is within the last 7 days (items_record_activity), so every
// imported row's updated_at is the source's own "last updated" time capped to
// before that window. Entries without timestamps fall back to the finish or
// start date, then to the cap.
const FEED_WINDOW_MS = 8 * 24 * 60 * 60 * 1000;

// Titles already in the library are skipped, never overwritten, so running an
// import twice is harmless. `now` is a parameter for tests.
export function planImport(
  entries: ImportEntry[],
  existing: { title: string; mediaType: string }[],
  now: string = new Date().toISOString(),
): ImportPlan {
  const taken = new Set(existing.map(catalogKey));
  const quietBefore = new Date(Date.parse(now) - FEED_WINDOW_MS).toISOString();
  const toAdd: PlannedImport[] = [];
  let alreadyInLibrary = 0;
  let unsupported = 0;

  for (const entry of entries) {
    const catalog = entry.media && !entry.media.isAdult ? mapMedia(entry.media, entry.kind) : null;
    if (!catalog || !entry.status) {
      unsupported += 1;
      continue;
    }

    const key = catalogKey(catalog);
    if (taken.has(key)) {
      alreadyInLibrary += 1;
      continue;
    }
    // The same title can't be added twice from one import either.
    taken.add(key);

    const progress = entry.progress != null && entry.progress > 0 ? entry.progress : null;
    const dateAdded = entry.createdAt ?? entry.updatedAt ?? now;
    const lastUpdated = entry.updatedAt ?? entry.createdAt ?? entry.finishDate ?? entry.startDate;
    // ISO strings compare chronologically.
    const updatedAt = lastUpdated && lastUpdated < quietBefore ? lastUpdated : quietBefore;

    toAdd.push({
      catalog,
      item: {
        title: catalog.title,
        mediaType: catalog.mediaType,
        status: entry.status,
        rating: mapScore(entry.score),
        notes: entry.notes?.trim() || null,
        coverImageUrl: catalog.coverImageUrl ?? null,
        releaseStatus: catalog.releaseStatus ?? null,
        mangaOrigin: catalog.mangaOrigin ?? null,
        totalEpisodes: catalog.totalEpisodes ?? null,
        totalPages: null,
        totalChapters: catalog.totalChapters ?? null,
        currentEpisodes: entry.kind === 'anime' ? progress : null,
        currentPages: null,
        // Sources count manga progress in chapters; American comics are tracked
        // in pages here, so their progress isn't carried over.
        currentChapters:
          entry.kind === 'comic' && isChapteredMediaType('comic', catalog.mangaOrigin) ? progress : null,
        dateAdded,
        startDate: entry.startDate,
        finishDate: entry.finishDate,
        updatedAt,
      },
    });
  }

  return { toAdd, alreadyInLibrary, unsupported };
}
