import { describe, expect, it } from 'vitest';

import type { CatalogItem } from '@/lib/db/types';
import {
  catalogKey,
  flipSortDirection,
  isSortActive,
  selectSort,
  sortEntries,
  type MediaSort,
  type SortableEntry,
} from '@/lib/media-sort';

type Library = NonNullable<SortableEntry['library']>;

function library(overrides: Partial<Library>): Library {
  return {
    title: 'Untitled',
    mediaType: 'anime',
    status: 'in_progress',
    rating: null,
    coverImageUrl: null,
    releaseStatus: null,
    mangaOrigin: null,
    totalEpisodes: null,
    totalPages: null,
    totalChapters: null,
    currentEpisodes: null,
    currentPages: null,
    currentChapters: null,
    dateAdded: '2025-01-01T00:00:00.000Z',
    startDate: null,
    finishDate: null,
    updatedAt: null,
    ...overrides,
  } as Library;
}

function entry(title: string, overrides: Partial<Library> = {}, catalog?: Partial<CatalogItem>): SortableEntry {
  return {
    title,
    library: library({ title, ...overrides }),
    catalog: catalog ? ({ title, mediaType: 'anime', ...catalog } as CatalogItem) : null,
  };
}

function titles(entries: SortableEntry[], sort: MediaSort): string[] {
  return sortEntries(entries, sort, (value) => value).map((value) => value.title);
}

describe('sortEntries', () => {
  it('sorts alphabetically, ignoring case, in either direction', () => {
    const entries = [entry('banana'), entry('Apple'), entry('cherry')];
    expect(titles(entries, { key: 'alphabetical', direction: 'asc' })).toEqual(['Apple', 'banana', 'cherry']);
    expect(titles(entries, { key: 'alphabetical', direction: 'desc' })).toEqual(['cherry', 'banana', 'Apple']);
  });

  it('puts unscored titles last whichever way scores are sorted', () => {
    const entries = [entry('Unscored'), entry('Low', { rating: 6 }), entry('High', { rating: 9.5 })];
    expect(titles(entries, { key: 'rating', direction: 'desc' })).toEqual(['High', 'Low', 'Unscored']);
    expect(titles(entries, { key: 'rating', direction: 'asc' })).toEqual(['Low', 'High', 'Unscored']);
  });

  it('keeps the original order for ties', () => {
    const entries = [entry('First', { rating: 8 }), entry('Second', { rating: 8 }), entry('Third', { rating: 8 })];
    expect(titles(entries, { key: 'rating', direction: 'desc' })).toEqual(['First', 'Second', 'Third']);
  });

  it('orders ties by title when asked, mixing media types', () => {
    // Added in type batches (newest first), as an import would.
    const entries = [
      entry('Severance', { mediaType: 'tv', rating: 9 }),
      entry('Breaking Bad', { mediaType: 'tv', rating: 9 }),
      entry('Frieren', { rating: 9 }),
      entry('Akira', { rating: 9 }),
      entry('Monster', { rating: 10 }),
      entry('Zeta'),
      entry('Alpha'),
    ];
    const sorted = sortEntries(entries, { key: 'rating', direction: 'desc' }, (value) => value, { tieBreak: 'title' });
    expect(sorted.map((value) => value.title)).toEqual([
      'Monster',
      'Akira',
      'Breaking Bad',
      'Frieren',
      'Severance',
      'Alpha',
      'Zeta',
    ]);
  });

  it('sorts by date added and falls back to date added for last updated', () => {
    const entries = [
      entry('Old', { dateAdded: '2020-01-01T00:00:00.000Z' }),
      entry('New', { dateAdded: '2024-01-01T00:00:00.000Z' }),
      entry('Touched', { dateAdded: '2019-01-01T00:00:00.000Z', updatedAt: '2025-06-01T00:00:00.000Z' }),
    ];
    expect(titles(entries, { key: 'date_added', direction: 'desc' })).toEqual(['New', 'Old', 'Touched']);
    expect(titles(entries, { key: 'last_updated', direction: 'desc' })).toEqual(['Touched', 'New', 'Old']);
  });

  it('sorts by release date, using the season when there is no exact date', () => {
    const entries = [
      entry('Fall 2023', {}, { season: 'Fall 2023' }),
      entry('March 2023', {}, { releaseDate: '2023-03-15' }),
      entry('Unknown'),
      entry('Winter 2024', {}, { season: 'Winter 2024' }),
    ];
    expect(titles(entries, { key: 'release_date', direction: 'asc' })).toEqual([
      'March 2023',
      'Fall 2023',
      'Winter 2024',
      'Unknown',
    ]);
  });

  it('sorts by amount completed, counting completed titles as 100%', () => {
    const entries = [
      entry('Half', { totalEpisodes: 24, currentEpisodes: 12 }),
      entry('Done', { status: 'completed', totalEpisodes: 12 }),
      entry('Started', { totalEpisodes: 100, currentEpisodes: 5 }),
      entry('Manga', { mediaType: 'comic', mangaOrigin: 'japanese', totalChapters: 10, currentChapters: 9 }),
    ];
    expect(titles(entries, { key: 'amount_completed', direction: 'desc' })).toEqual([
      'Done',
      'Manga',
      'Half',
      'Started',
    ]);
  });

  it('sorts Explore by global rating', () => {
    const entries = [
      entry('Okay', {}, { globalRating: 7.1 }),
      entry('Great', {}, { globalRating: 9.0 }),
      entry('Unrated', {}, {}),
    ];
    expect(titles(entries, { key: 'global_rating', direction: 'desc' })).toEqual(['Great', 'Okay', 'Unrated']);
  });
});

describe('sort menu helpers', () => {
  it('picks a sensible direction when switching sorts and keeps it when re-picked', () => {
    const current: MediaSort = { key: 'alphabetical', direction: 'asc' };
    expect(selectSort(current, 'rating')).toEqual({ key: 'rating', direction: 'desc' });
    expect(selectSort(current, 'alphabetical')).toBe(current);
    expect(flipSortDirection(current)).toEqual({ key: 'alphabetical', direction: 'desc' });
  });

  it('only marks a sort active when it differs from the tab default', () => {
    expect(isSortActive({ key: 'alphabetical', direction: 'asc' }, 'library')).toBe(false);
    expect(isSortActive({ key: 'rating', direction: 'desc' }, 'library')).toBe(true);
    expect(isSortActive({ key: 'global_rating', direction: 'desc' }, 'explore')).toBe(false);
  });

  it('matches titles across library and catalog regardless of case and spacing', () => {
    expect(catalogKey({ title: '  Frieren ', mediaType: 'anime' })).toBe(catalogKey({ title: 'frieren', mediaType: 'anime' }));
    expect(catalogKey({ title: 'Dune', mediaType: 'book' })).not.toBe(catalogKey({ title: 'Dune', mediaType: 'movie' }));
  });
});
