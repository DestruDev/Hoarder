import {
  isChapteredMediaType,
  isPagedMediaType,
  isShowMediaType,
  type CatalogItem,
  type Item,
} from '@/lib/db/types';

export type ProgressField = 'currentEpisodes' | 'currentChapters' | 'currentPages';

export type LibraryProgress = {
  field: ProgressField;
  current: number;
  total: number | null;
  releasing: boolean;
  // 0..1 when the total is known, otherwise null (no bar).
  fraction: number | null;
  // Row text once some progress is logged; null means keep the usual label.
  label: string | null;
  // False once at the last episode, chapter or page (aired so far, if airing).
  canIncrement: boolean;
  // What one tap of + adds, for screen readers: "episode", "chapter", "page".
  unit: string;
};

// short: compact unit for "27 ch. read" and "5 / 8 eps aired" style labels.
// done: what finishing one is called. released: what a release is called.
const UNITS: Record<
  ProgressField,
  { singular: string; plural: string; short: [string, string]; done: string; released: string }
> = {
  currentEpisodes: { singular: 'episode', plural: 'episodes', short: ['ep', 'eps'], done: 'watched', released: 'aired' },
  currentChapters: { singular: 'chapter', plural: 'chapters', short: ['ch.', 'ch.'], done: 'read', released: 'released' },
  currentPages: { singular: 'page', plural: 'pages', short: ['page', 'pages'], done: 'read', released: 'released' },
};

// Progress for an in-progress or revisiting library row: the bar, the + button
// and "5 / 10 episodes" text. Null for titles without progress (movies, games)
// or in other statuses.
export function libraryProgress(
  item: Item,
  catalog?: Pick<CatalogItem, 'releaseStatus' | 'totalEpisodes' | 'totalChapters' | 'totalPages'> | null,
): LibraryProgress | null {
  if (item.status !== 'in_progress' && item.status !== 'revisiting') {
    return null;
  }

  let field: ProgressField;
  let total: number | null;
  // The catalog row is refreshed from search (aired-so-far counts for airing
  // anime), so it wins for episodes. Chapter and page totals may be typed in by
  // the user, so the library value wins there, as in the edit controls.
  if (isShowMediaType(item.mediaType)) {
    field = 'currentEpisodes';
    total = catalog?.totalEpisodes ?? item.totalEpisodes;
  } else if (isChapteredMediaType(item.mediaType, item.mangaOrigin)) {
    field = 'currentChapters';
    total = item.totalChapters ?? catalog?.totalChapters ?? null;
  } else if (isPagedMediaType(item.mediaType, item.mangaOrigin)) {
    field = 'currentPages';
    total = item.totalPages ?? catalog?.totalPages ?? null;
  } else {
    return null;
  }

  if (total != null && total <= 0) {
    total = null;
  }

  const current = Math.max(0, item[field] ?? 0);
  const releasing = (catalog?.releaseStatus ?? item.releaseStatus) === 'releasing';
  const units = UNITS[field];

  let label: string | null = null;
  if (current > 0) {
    if (total == null) {
      // No total: say what the number counts, and why there's no "/ total".
      const unit = units.short[current === 1 ? 0 : 1];
      label = `${current} ${unit} ${units.done}${releasing ? ' · Ongoing' : ''}`;
    } else if (releasing) {
      // The total is what's out so far, not the final count.
      const unit = units.short[total === 1 ? 0 : 1];
      label = `${current} / ${total} ${unit} ${units.released}${current >= total ? ' · Caught up' : ''}`;
    } else {
      label = `${current} / ${total} ${total === 1 ? units.singular : units.plural}`;
    }
  }

  return {
    field,
    current,
    total,
    releasing,
    fraction: total == null ? null : Math.min(1, current / total),
    label,
    // Stops at the total, including the aired count for airing titles (kept
    // current by the airing refresh, so a new episode re-enables it).
    canIncrement: total == null || current < total,
    unit: units.singular,
  };
}
