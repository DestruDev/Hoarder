import { MEDIA_FIELDS, type AnilistMedia } from '@/lib/catalog-sources/anilist';
import { isAbortError } from '@/lib/catalog-sources/http';
import type { ItemStatus } from '@/lib/db/types';
import { dateToIso, planImport, unixToIso, type ImportEntry, type ImportPlan } from '@/lib/list-import';

// Import a user's anime and manga lists from AniList by username (Settings →
// Account → Import from AniList). AniList lists are public by default, so this
// needs no login or API key: one GraphQL request returns both lists with each
// entry's status, score, progress and dates.
//
// The planning step shared with the MyAnimeList import is lib/list-import.ts;
// writing the rows is lib/run-list-import.ts.

export const ANILIST_ENDPOINT = 'https://graphql.anilist.co';

// Title details saved with each imported entry (MAL import uses them too).
export const IMPORT_MEDIA_FIELDS = `
  ${MEDIA_FIELDS}
  isAdult
  studios(isMain: true) { nodes { name } }
`;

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
      media { ${IMPORT_MEDIA_FIELDS} }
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

function toImportEntry(entry: AnilistListEntry, kind: 'anime' | 'comic'): ImportEntry {
  return {
    kind,
    status: (entry.status && STATUS_MAP[entry.status]) || null,
    score: entry.score ?? null,
    progress: entry.progress ?? null,
    notes: entry.notes ?? null,
    startDate: dateToIso(entry.startedAt?.year, entry.startedAt?.month, entry.startedAt?.day),
    finishDate: dateToIso(entry.completedAt?.year, entry.completedAt?.month, entry.completedAt?.day),
    createdAt: unixToIso(entry.createdAt),
    updatedAt: unixToIso(entry.updatedAt),
    media: entry.media ?? null,
  };
}

export function planAnilistImport(
  lists: AnilistLists,
  existing: { title: string; mediaType: string }[],
  now?: string,
): ImportPlan {
  return planImport(
    [
      ...lists.anime.map((entry) => toImportEntry(entry, 'anime')),
      ...lists.manga.map((entry) => toImportEntry(entry, 'comic')),
    ],
    existing,
    now,
  );
}
