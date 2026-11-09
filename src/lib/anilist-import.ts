import { mapMedia, MEDIA_FIELDS, type AnilistMedia } from '@/lib/catalog-sources/anilist';
import { isAbortError } from '@/lib/catalog-sources/http';
import {
  isChapteredMediaType,
  type ItemStatus,
  type NewCatalogItem,
  type NewItemInput,
} from '@/lib/db/types';
import { catalogKey } from '@/lib/media-sort';

// Import a user's anime and manga lists from AniList by username (Settings →
// Account → Import from AniList). AniList lists are public by default, so this
// needs no login or API key: one GraphQL request returns both lists with each
// entry's status, score, progress and dates.
//
// This file is the fetch + the pure planning step (tested); writing the rows is
// in lib/run-anilist-import.ts.

const ANILIST_ENDPOINT = 'https://graphql.anilist.co';

const LIST_FIELDS = `
  lists {
    entries {
      status
      score(format: POINT_10_DECIMAL)
      progress
      notes
      startedAt { year month day }
      completedAt { year month day }
      createdAt
      updatedAt
      media {
        ${MEDIA_FIELDS}
        isAdult
        studios(isMain: true) { nodes { name } }
      }
    }
  }
`;

const LISTS_QUERY = `
query ($userName: String) {
  anime: MediaListCollection(userName: $userName, type: ANIME) { ${LIST_FIELDS} }
  manga: MediaListCollection(userName: $userName, type: MANGA) { ${LIST_FIELDS} }
}
`;

type FuzzyDate = { year?: number | null; month?: number | null; day?: number | null } | null;

export type AnilistListEntry = {
  status?: string | null;
  score?: number | null;
  progress?: number | null;
  notes?: string | null;
  startedAt?: FuzzyDate;
  completedAt?: FuzzyDate;
  // Unix seconds.
  createdAt?: number | null;
  updatedAt?: number | null;
  media?: (AnilistMedia & { isAdult?: boolean | null }) | null;
};

type ListCollection = { lists?: ({ entries?: (AnilistListEntry | null)[] | null } | null)[] | null } | null;

export type AnilistLists = { anime: AnilistListEntry[]; manga: AnilistListEntry[] };

function flatten(collection: ListCollection | undefined): AnilistListEntry[] {
  return (collection?.lists ?? []).flatMap((list) =>
    (list?.entries ?? []).filter((entry): entry is AnilistListEntry => entry != null),
  );
}

export function normalizeAnilistUsername(input: string): string {
  return input.trim().replace(/^@+/, '').replace(/^https?:\/\/anilist\.co\/user\//i, '').replace(/\/.*$/, '');
}

export async function fetchAnilistLists(username: string, signal?: AbortSignal): Promise<AnilistLists> {
  const userName = normalizeAnilistUsername(username);
  if (!userName) {
    throw new Error('Enter your AniList username.');
  }

  // A plain fetch rather than fetchAnilist: AniList answers 404 for both unknown
  // and private users, and only the error body says which.
  let response: Response;
  try {
    response = await fetch(ANILIST_ENDPOINT, {
      method: 'POST',
      signal,
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: LISTS_QUERY, variables: { userName } }),
    });
  } catch (error) {
    if (isAbortError(error)) {
      throw error;
    }
    throw new Error("Couldn't reach AniList. Check your connection and try again.");
  }

  if (response.status === 429) {
    throw new Error('AniList is busy right now. Try again in a minute.');
  }

  const payload = (await response.json().catch(() => null)) as {
    data?: { anime?: ListCollection; manga?: ListCollection };
    errors?: { message?: string }[];
  } | null;
  const message = payload?.errors?.[0]?.message ?? '';
  if (/private user/i.test(message)) {
    throw new Error(`${userName}'s AniList profile is private. Make it public on AniList to import it.`);
  }
  if (/not found/i.test(message)) {
    throw new Error(`No AniList user named "${userName}".`);
  }
  if (!response.ok || !payload?.data) {
    throw new Error(message || `AniList couldn't load that list (error ${response.status}).`);
  }

  return { anime: flatten(payload.data.anime), manga: flatten(payload.data.manga) };
}

const STATUS_MAP: Record<string, ItemStatus> = {
  CURRENT: 'in_progress',
  REPEATING: 'revisiting',
  COMPLETED: 'completed',
  PAUSED: 'on_hold',
  DROPPED: 'dropped',
  PLANNING: 'planning',
};

function fuzzyToIso(date: FuzzyDate | undefined): string | null {
  if (!date?.year || !date.month || !date.day) {
    return null;
  }
  const iso = new Date(Date.UTC(date.year, date.month - 1, date.day));
  return Number.isNaN(iso.getTime()) ? null : iso.toISOString();
}

function unixToIso(seconds: number | null | undefined): string | null {
  return seconds && seconds > 0 ? new Date(seconds * 1000).toISOString() : null;
}

// AniList scores 0 means unscored; Hoarder scores run 1.0–10.0.
function mapScore(score: number | null | undefined): number | null {
  if (!score || score <= 0) {
    return null;
  }
  return Math.round(Math.min(10, Math.max(1, score)) * 10) / 10;
}

export type PlannedImport = {
  item: NewItemInput & { updatedAt: string };
  catalog: NewCatalogItem;
};

export type ImportPlan = {
  toAdd: PlannedImport[];
  // Already in your library (same type and title); left untouched.
  alreadyInLibrary: number;
  // Novels, music, adult titles, or entries AniList returned without a title.
  unsupported: number;
};

// Decides what to add. Titles already in the library are skipped, never
// overwritten, so running the import twice is harmless.
//
// Imports never show up in feeds. The server only posts activity for items
// whose updated_at is within the last 7 days (items_record_activity), so every
// imported row's updated_at is AniList's own "last updated" time capped to
// before that window. AniList often has no timestamps for older entries; those
// fall back to the finish or start date, then to the cap.
const FEED_WINDOW_MS = 8 * 24 * 60 * 60 * 1000;

export function planAnilistImport(
  lists: AnilistLists,
  existing: { title: string; mediaType: string }[],
  now: string = new Date().toISOString(),
): ImportPlan {
  const taken = new Set(existing.map(catalogKey));
  const quietBefore = new Date(Date.parse(now) - FEED_WINDOW_MS).toISOString();
  const toAdd: PlannedImport[] = [];
  let alreadyInLibrary = 0;
  let unsupported = 0;

  const sources: ['anime' | 'comic', AnilistListEntry[]][] = [
    ['anime', lists.anime],
    ['comic', lists.manga],
  ];

  for (const [mediaType, entries] of sources) {
    for (const entry of entries) {
      const status = entry.status ? STATUS_MAP[entry.status] : undefined;
      const catalog = entry.media && !entry.media.isAdult ? mapMedia(entry.media, mediaType) : null;
      if (!catalog || !status) {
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
      const dateAdded = unixToIso(entry.createdAt) ?? unixToIso(entry.updatedAt) ?? now;
      const startDate = fuzzyToIso(entry.startedAt);
      const finishDate = fuzzyToIso(entry.completedAt);
      const lastUpdated = unixToIso(entry.updatedAt) ?? unixToIso(entry.createdAt) ?? finishDate ?? startDate;
      // ISO strings compare chronologically.
      const updatedAt = lastUpdated && lastUpdated < quietBefore ? lastUpdated : quietBefore;
      toAdd.push({
        catalog,
        item: {
          title: catalog.title,
          mediaType: catalog.mediaType,
          status,
          rating: mapScore(entry.score),
          notes: entry.notes?.trim() || null,
          coverImageUrl: catalog.coverImageUrl ?? null,
          releaseStatus: catalog.releaseStatus ?? null,
          mangaOrigin: catalog.mangaOrigin ?? null,
          totalEpisodes: catalog.totalEpisodes ?? null,
          totalPages: null,
          totalChapters: catalog.totalChapters ?? null,
          currentEpisodes: mediaType === 'anime' ? progress : null,
          currentPages: null,
          // AniList counts manga progress in chapters; American comics are tracked
          // in pages here, so their progress isn't carried over.
          currentChapters:
            mediaType === 'comic' && isChapteredMediaType('comic', catalog.mangaOrigin) ? progress : null,
          dateAdded,
          startDate,
          finishDate,
          updatedAt,
        },
      });
    }
  }

  return { toAdd, alreadyInLibrary, unsupported };
}
