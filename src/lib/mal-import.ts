import { ANILIST_ENDPOINT, IMPORT_MEDIA_FIELDS } from '@/lib/anilist-import';
import type { AnilistMedia } from '@/lib/catalog-sources/anilist';
import { isAbortError } from '@/lib/catalog-sources/http';
import type { ItemStatus } from '@/lib/db/types';
import { dateToIso, unixToIso, type ImportEntry } from '@/lib/list-import';

// Import a user's anime and manga lists from MyAnimeList by username (Settings →
// Account → Import from MyAnimeList). No login or API key: public MAL lists are
// read from the JSON that MAL's own list pages load (300 entries a page). MAL's
// list has no genres, synopses or AniList-style details, so each title is then
// looked up on AniList by its MAL id, and the result goes through the same
// planner as the AniList import (lib/list-import.ts).

const MAL_PAGE_SIZE = 300;
const ANILIST_BATCH = 50;

export type MalListEntry = {
  status?: number | null;
  score?: number | null;
  notes?: string | null;
  // Unix seconds; 0 when MAL doesn't know.
  created_at?: number | null;
  updated_at?: number | null;
  // In the user's chosen date format (see detectDateOrder); null when unset.
  start_date_string?: string | null;
  finish_date_string?: string | null;
  // Anime lists.
  anime_id?: number | null;
  is_rewatching?: number | boolean | null;
  num_watched_episodes?: number | null;
  // Manga lists.
  manga_id?: number | null;
  is_rereading?: number | boolean | null;
  num_read_chapters?: number | null;
};

export type MalLists = { anime: MalListEntry[]; manga: MalListEntry[] };

export type ImportProgress = (message: string) => void;

export function normalizeMalUsername(input: string): string {
  return input
    .trim()
    .replace(/^@+/, '')
    .replace(/^https?:\/\/(www\.)?myanimelist\.net\/(profile|animelist|mangalist)\//i, '')
    .replace(/[/?#].*$/, '');
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer);
      const error = new Error('Request aborted');
      error.name = 'AbortError';
      reject(error);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', abort);
      resolve();
    }, ms);
    if (signal?.aborted) {
      abort();
    } else {
      signal?.addEventListener('abort', abort, { once: true });
    }
  });
}

async function request(url: string, init: RequestInit, unreachable: string): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (error) {
    if (isAbortError(error)) {
      throw error;
    }
    throw new Error(unreachable);
  }
}

const MAL_UNREACHABLE = "Couldn't reach MyAnimeList. Check your connection and try again.";

// MAL answers 400 for an unknown user and for a private list alike; its profile
// page tells them apart (404 only when the user doesn't exist).
async function malListError(userName: string, signal?: AbortSignal): Promise<Error> {
  const profile = await request(
    `https://myanimelist.net/profile/${encodeURIComponent(userName)}`,
    { method: 'HEAD', signal },
    MAL_UNREACHABLE,
  ).catch((error: unknown) => (isAbortError(error) ? Promise.reject(error) : null));
  if (profile?.status === 404) {
    return new Error(`No MyAnimeList user named "${userName}".`);
  }
  return new Error(`${userName}'s MyAnimeList is private. Make your list public on MyAnimeList to import it.`);
}

async function fetchMalList(
  kind: 'anime' | 'manga',
  userName: string,
  signal: AbortSignal | undefined,
  onPage: (loaded: number) => void,
): Promise<MalListEntry[]> {
  const entries: MalListEntry[] = [];
  for (let offset = 0; ; offset += MAL_PAGE_SIZE) {
    // status=7 is every status.
    const response = await request(
      `https://myanimelist.net/${kind}list/${encodeURIComponent(userName)}/load.json?status=7&offset=${offset}`,
      { headers: { Accept: 'application/json' }, signal },
      MAL_UNREACHABLE,
    );
    if (response.status === 400 || response.status === 404) {
      throw await malListError(userName, signal);
    }
    if (response.status === 429 || response.status === 403) {
      throw new Error('MyAnimeList is busy right now. Try again in a minute.');
    }
    const page = response.ok ? ((await response.json().catch(() => null)) as MalListEntry[] | null) : null;
    if (!Array.isArray(page)) {
      throw new Error(`MyAnimeList couldn't load that list (error ${response.status}).`);
    }
    entries.push(...page);
    onPage(entries.length);
    if (page.length < MAL_PAGE_SIZE) {
      return entries;
    }
  }
}

export async function fetchMalLists(
  username: string,
  signal?: AbortSignal,
  onProgress?: ImportProgress,
): Promise<MalLists> {
  const userName = normalizeMalUsername(username);
  if (!userName) {
    throw new Error('Enter your MyAnimeList username.');
  }

  const report = (loaded: number) => onProgress?.(`Loading your MyAnimeList… ${loaded.toLocaleString()} titles`);
  const anime = await fetchMalList('anime', userName, signal, report);
  const manga = await fetchMalList('manga', userName, signal, (loaded) => report(anime.length + loaded));
  return { anime, manga };
}

type DateOrder = 'mdy' | 'dmy' | 'ymd';

// MAL writes list dates in the user's chosen format: MM-DD-YY (the default),
// DD-MM-YY, or YYYY-MM-DD. The format isn't in the data, so it's inferred from
// the whole list: a first number over 12 can only be a day.
export function detectDateOrder(dates: (string | null | undefined)[]): DateOrder {
  let dayFirst = false;
  for (const date of dates) {
    const [first] = date?.split('-') ?? [];
    if (!first) {
      continue;
    }
    if (first.length === 4) {
      return 'ymd';
    }
    if (Number(first) > 12) {
      dayFirst = true;
    }
  }
  return dayFirst ? 'dmy' : 'mdy';
}

export function parseMalDate(date: string | null | undefined, order: DateOrder, now = new Date()): string | null {
  const parts = date?.split('-').map(Number);
  if (!parts || parts.length !== 3 || parts.some((part) => !Number.isFinite(part))) {
    return null;
  }
  const [year, month, day] =
    order === 'ymd' ? parts : order === 'dmy' ? [parts[2], parts[1], parts[0]] : [parts[2], parts[0], parts[1]];
  // Two-digit years: this century unless that's in the future.
  const century = now.getUTCFullYear() % 100;
  const fullYear = year >= 100 ? year : year <= century ? 2000 + year : 1900 + year;
  return dateToIso(fullYear, month, day);
}

const STATUS_MAP: Record<number, ItemStatus> = {
  1: 'in_progress',
  2: 'completed',
  3: 'on_hold',
  4: 'dropped',
  6: 'planning',
};

export type MalMedia = AnilistMedia & { idMal?: number | null; isAdult?: boolean | null };

// Pure: MAL entries + AniList's details (by MAL id) → planner input.
export function malToImportEntries(
  lists: MalLists,
  anime: Map<number, MalMedia>,
  manga: Map<number, MalMedia>,
  now = new Date(),
): ImportEntry[] {
  const order = detectDateOrder(
    [...lists.anime, ...lists.manga].flatMap((entry) => [entry.start_date_string, entry.finish_date_string]),
  );

  function convert(entry: MalListEntry, kind: 'anime' | 'comic'): ImportEntry {
    const malId = kind === 'anime' ? entry.anime_id : entry.manga_id;
    const repeating = kind === 'anime' ? entry.is_rewatching : entry.is_rereading;
    const base = entry.status != null ? STATUS_MAP[entry.status] : undefined;
    return {
      kind,
      status: base && repeating && (base === 'in_progress' || base === 'completed') ? 'revisiting' : base ?? null,
      score: entry.score ?? null,
      progress: (kind === 'anime' ? entry.num_watched_episodes : entry.num_read_chapters) ?? null,
      notes: entry.notes ?? null,
      startDate: parseMalDate(entry.start_date_string, order, now),
      finishDate: parseMalDate(entry.finish_date_string, order, now),
      createdAt: unixToIso(entry.created_at),
      updatedAt: unixToIso(entry.updated_at),
      media: malId != null ? (kind === 'anime' ? anime : manga).get(malId) ?? null : null,
    };
  }

  return [
    ...lists.anime.map((entry) => convert(entry, 'anime')),
    ...lists.manga.map((entry) => convert(entry, 'comic')),
  ];
}

const LOOKUP_QUERY = `
query ($ids: [Int], $type: MediaType) {
  Page(perPage: ${ANILIST_BATCH}) {
    media(idMal_in: $ids, type: $type) { idMal ${IMPORT_MEDIA_FIELDS} }
  }
}
`;

// One AniList lookup of up to 50 MAL ids. AniList allows ~30 requests a minute;
// when it says to slow down, this waits as long as it asks and tries again.
async function lookupBatch(ids: number[], type: 'ANIME' | 'MANGA', signal?: AbortSignal): Promise<MalMedia[]> {
  for (let attempt = 0; ; attempt += 1) {
    const response = await request(
      ANILIST_ENDPOINT,
      {
        method: 'POST',
        signal,
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: LOOKUP_QUERY, variables: { ids, type } }),
      },
      "Couldn't reach AniList to look up your titles. Check your connection and try again.",
    );
    if (response.status === 429 && attempt < 4) {
      const retryAfter = Number(response.headers.get('Retry-After'));
      await sleep((Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter, 65) : 30) * 1000, signal);
      continue;
    }
    const payload = (await response.json().catch(() => null)) as {
      data?: { Page?: { media?: (MalMedia | null)[] | null } | null };
    } | null;
    if (!response.ok || !payload?.data) {
      throw new Error(`AniList couldn't look up your titles (error ${response.status}). Try again in a minute.`);
    }
    return (payload.data.Page?.media ?? []).filter((media): media is MalMedia => media != null);
  }
}

export async function lookupMalIds(
  lists: MalLists,
  signal?: AbortSignal,
  onProgress?: ImportProgress,
): Promise<{ anime: Map<number, MalMedia>; manga: Map<number, MalMedia> }> {
  const animeIds = [...new Set(lists.anime.map((entry) => entry.anime_id).filter((id): id is number => id != null))];
  const mangaIds = [...new Set(lists.manga.map((entry) => entry.manga_id).filter((id): id is number => id != null))];
  const total = animeIds.length + mangaIds.length;
  const result = { anime: new Map<number, MalMedia>(), manga: new Map<number, MalMedia>() };
  let done = 0;

  const batches: [number[], 'ANIME' | 'MANGA', Map<number, MalMedia>][] = [];
  for (let start = 0; start < animeIds.length; start += ANILIST_BATCH) {
    batches.push([animeIds.slice(start, start + ANILIST_BATCH), 'ANIME', result.anime]);
  }
  for (let start = 0; start < mangaIds.length; start += ANILIST_BATCH) {
    batches.push([mangaIds.slice(start, start + ANILIST_BATCH), 'MANGA', result.manga]);
  }

  for (const [ids, type, into] of batches) {
    onProgress?.(`Matching titles… ${done.toLocaleString()} of ${total.toLocaleString()}`);
    for (const media of await lookupBatch(ids, type, signal)) {
      if (media.idMal != null) {
        into.set(media.idMal, media);
      }
    }
    done += ids.length;
  }
  return result;
}
