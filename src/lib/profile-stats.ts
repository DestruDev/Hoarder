import {
  isChapteredMediaType,
  isPagedMediaType,
  isShowMediaType,
  ITEM_STATUSES,
  type CatalogItem,
  type Item,
  type ItemStatus,
} from '@/lib/db/types';
import { parseGenres } from '@/lib/media-search';
import { catalogKey } from '@/lib/media-sort';

// Comics split by origin, since "42 Manga" means more than "42 Comic".
export const STAT_GROUPS = [
  'anime',
  'tv',
  'movie',
  'manga',
  'manhwa',
  'manhua',
  'comic',
  'book',
  'game',
  'other',
] as const;

export type StatGroup = (typeof STAT_GROUPS)[number];

export const STAT_GROUP_LABELS: Record<StatGroup, string> = {
  anime: 'Anime',
  tv: 'TV',
  movie: 'Movies',
  manga: 'Manga',
  manhwa: 'Manhwa',
  manhua: 'Manhua',
  comic: 'Comics',
  book: 'Books',
  game: 'Games',
  other: 'Other',
};

export type ProgressUnit = 'episodes' | 'chapters' | 'pages';

export type GroupStats = {
  group: StatGroup;
  count: number;
  // Episodes watched, chapters read or pages read; null for types without progress.
  progress: { unit: ProgressUnit; amount: number } | null;
  meanScore: number | null;
  ratedCount: number;
};

export type GenreCount = { genre: string; count: number };

export type RatedTitle = { title: string; group: StatGroup; rating: number };

export type ProfileStats = {
  total: number;
  groups: GroupStats[];
  mostHoarded: GroupStats | null;
  meanScore: number | null;
  ratedCount: number;
  // Rated titles per whole score: index 0 is 1.0–1.9, … index 9 is 10.
  scoreDistribution: number[];
  topRated: RatedTitle[];
  // Lowest first; never repeats a title already in topRated.
  lowestRated: RatedTitle[];
  statusCounts: Record<ItemStatus, number>;
  episodesWatched: number;
  chaptersRead: number;
  pagesRead: number;
  // Games with any status but Plan to Start.
  gamesPlayed: number;
  favoriteGenres: GenreCount[];
  // Titles that count toward genres, and how many of them had genre data locally.
  genreEligible: number;
  genreMatched: number;
};

// Planned and dropped titles don't say much about taste.
const GENRE_SKIPPED_STATUSES: ItemStatus[] = ['planning', 'dropped'];

type StatItem = Pick<
  Item,
  | 'title'
  | 'mediaType'
  | 'status'
  | 'rating'
  | 'mangaOrigin'
  | 'totalEpisodes'
  | 'totalPages'
  | 'totalChapters'
  | 'currentEpisodes'
  | 'currentPages'
  | 'currentChapters'
>;

export function statGroupOf(item: Pick<Item, 'mediaType' | 'mangaOrigin'>): StatGroup {
  if (item.mediaType !== 'comic') {
    return item.mediaType;
  }
  switch (item.mangaOrigin) {
    case 'japanese':
      return 'manga';
    case 'south_korean':
      return 'manhwa';
    case 'chinese':
      return 'manhua';
    default:
      return 'comic';
  }
}

function progressUnitOf(item: Pick<Item, 'mediaType' | 'mangaOrigin'>): ProgressUnit | null {
  if (isShowMediaType(item.mediaType)) {
    return 'episodes';
  }
  if (isChapteredMediaType(item.mediaType, item.mangaOrigin)) {
    return 'chapters';
  }
  if (isPagedMediaType(item.mediaType, item.mangaOrigin)) {
    return 'pages';
  }
  return null;
}

// Same rule as the library's progress label: a completed title counts in full.
function progressAmount(current: number | null, total: number | null, status: ItemStatus): number {
  if (status === 'planning') {
    return 0;
  }
  const amount = status === 'completed' && total != null ? total : current;
  return amount != null && amount > 0 ? amount : 0;
}

function itemProgress(item: StatItem): { unit: ProgressUnit; amount: number } | null {
  const unit = progressUnitOf(item);
  switch (unit) {
    case 'episodes':
      return { unit, amount: progressAmount(item.currentEpisodes, item.totalEpisodes, item.status) };
    case 'chapters':
      return { unit, amount: progressAmount(item.currentChapters, item.totalChapters, item.status) };
    case 'pages':
      return { unit, amount: progressAmount(item.currentPages, item.totalPages, item.status) };
    default:
      return null;
  }
}

function rankRated(rated: RatedTitle[], limit: number): { topRated: RatedTitle[]; lowestRated: RatedTitle[] } {
  const best = [...rated].sort((left, right) => right.rating - left.rating || left.title.localeCompare(right.title));
  const topRated = best.slice(0, limit);
  // The rest, lowest first, so a short list doesn't show the same titles twice.
  const lowestRated = best.slice(limit).reverse().slice(0, limit);
  return { topRated, lowestRated };
}

function mean(values: number[]): number | null {
  return values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function computeProfileStats(
  items: StatItem[],
  catalog: Pick<CatalogItem, 'title' | 'mediaType' | 'genres'>[],
  { genreLimit = 10, topRatedLimit = 5 }: { genreLimit?: number; topRatedLimit?: number } = {},
): ProfileStats {
  const byGroup = new Map<StatGroup, { count: number; progress: GroupStats['progress']; ratings: number[] }>();
  const ratings: number[] = [];
  const totals: Record<ProgressUnit, number> = { episodes: 0, chapters: 0, pages: 0 };
  let gamesPlayed = 0;
  const scoreDistribution = Array.from({ length: 10 }, () => 0);
  const rated: RatedTitle[] = [];
  const statusCounts = Object.fromEntries(ITEM_STATUSES.map((status) => [status, 0])) as Record<
    ItemStatus,
    number
  >;

  const genresByKey = new Map<string, string[]>();
  for (const row of catalog) {
    const genres = parseGenres(row.genres);
    if (genres.length > 0) {
      genresByKey.set(catalogKey(row), genres);
    }
  }
  // Keyed by lowercase so "Action" and "action" from different sources merge; shows
  // whichever spelling came first.
  const genreCounts = new Map<string, GenreCount>();
  let genreEligible = 0;
  let genreMatched = 0;

  for (const item of items) {
    const group = statGroupOf(item);
    const entry = byGroup.get(group) ?? { count: 0, progress: null, ratings: [] };
    entry.count += 1;

    const progress = itemProgress(item);
    if (progress) {
      entry.progress = {
        unit: progress.unit,
        amount: (entry.progress?.amount ?? 0) + progress.amount,
      };
      totals[progress.unit] += progress.amount;
    }

    statusCounts[item.status] = (statusCounts[item.status] ?? 0) + 1;
    if (item.mediaType === 'game' && item.status !== 'planning') {
      gamesPlayed += 1;
    }

    if (item.rating != null) {
      entry.ratings.push(item.rating);
      ratings.push(item.rating);
      const bucket = Math.min(10, Math.max(1, Math.floor(item.rating)));
      scoreDistribution[bucket - 1] += 1;
      rated.push({ title: item.title.trim(), group, rating: item.rating });
    }
    byGroup.set(group, entry);

    if (!GENRE_SKIPPED_STATUSES.includes(item.status)) {
      genreEligible += 1;
      const genres = genresByKey.get(catalogKey(item));
      if (genres) {
        genreMatched += 1;
        for (const genre of new Set(genres)) {
          const key = genre.toLowerCase();
          const current = genreCounts.get(key) ?? { genre, count: 0 };
          current.count += 1;
          genreCounts.set(key, current);
        }
      }
    }
  }

  const groups: GroupStats[] = STAT_GROUPS.flatMap((group) => {
    const entry = byGroup.get(group);
    return entry
      ? [
          {
            group,
            count: entry.count,
            progress: entry.progress,
            meanScore: mean(entry.ratings),
            ratedCount: entry.ratings.length,
          },
        ]
      : [];
  });

  // Ties go to the type listed first in STAT_GROUPS.
  const mostHoarded = groups.reduce<GroupStats | null>(
    (best, group) => (best == null || group.count > best.count ? group : best),
    null,
  );

  const favoriteGenres = [...genreCounts.values()]
    .sort((left, right) => right.count - left.count || left.genre.localeCompare(right.genre))
    .slice(0, genreLimit);

  return {
    total: items.length,
    groups,
    mostHoarded,
    meanScore: mean(ratings),
    ratedCount: ratings.length,
    scoreDistribution,
    ...rankRated(rated, topRatedLimit),
    statusCounts,
    episodesWatched: totals.episodes,
    chaptersRead: totals.chapters,
    pagesRead: totals.pages,
    gamesPlayed,
    favoriteGenres,
    genreEligible,
    genreMatched,
  };
}
