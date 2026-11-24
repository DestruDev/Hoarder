import { describe, expect, it } from 'vitest';

import type { CatalogItem, Item } from '@/lib/db/types';
import { SORT_OPTIONS, sortEntries, type MediaSort } from '@/lib/media-sort';
import { mergeSectionEntries } from '@/lib/merge-sections';

type Row = { id: number; title: string; mediaType: 'tv' | 'anime'; globalRating: number; dateAdded?: string };

// Mixed TV and anime, with ratings, titles and add dates that interleave
// differently for each sort. #6 isn't in the library, so library sorts put it last.
const ROWS: Row[] = [
  { id: 1, title: 'Breaking Bad', mediaType: 'tv', globalRating: 9.5, dateAdded: '2026-03-01' },
  { id: 2, title: 'Frieren', mediaType: 'anime', globalRating: 9.3, dateAdded: '2026-05-01' },
  { id: 3, title: 'The Wire', mediaType: 'tv', globalRating: 9.1, dateAdded: '2026-01-01' },
  { id: 4, title: 'Akira', mediaType: 'anime', globalRating: 8.0, dateAdded: '2026-04-01' },
  { id: 5, title: 'Severance', mediaType: 'tv', globalRating: 8.7, dateAdded: '2026-06-01' },
  { id: 6, title: 'Monster', mediaType: 'anime', globalRating: 8.9 },
];

function catalog(row: Row): CatalogItem {
  return { id: row.id, title: row.title, mediaType: row.mediaType, globalRating: row.globalRating } as CatalogItem;
}

function library(row: Row): Item | null {
  return row.dateAdded ? ({ title: row.title, mediaType: row.mediaType, dateAdded: row.dateAdded } as Item) : null;
}

// What Explore does: sort everything once, then split into one section per type.
function exploreSections(sort: MediaSort) {
  const sorted = sortEntries(ROWS, sort, (row) => ({ title: row.title, catalog: catalog(row), library: library(row) }));
  const entry = (row: Row) => ({ key: String(row.id), catalogId: row.id });
  return {
    sorted,
    sections: [
      { items: sorted.filter((row) => row.mediaType === 'tv').map(entry) },
      { items: sorted.filter((row) => row.mediaType === 'anime').map(entry) },
    ],
  };
}

describe('mergeSectionEntries', () => {
  for (const { key } of SORT_OPTIONS) {
    for (const direction of ['asc', 'desc'] as const) {
      it(`interleaves types in ${key} ${direction} order`, () => {
        const { sorted, sections } = exploreSections({ key, direction });
        const merged = mergeSectionEntries(sections, sorted.map((row) => String(row.id)));
        expect(merged.map((entry) => entry.key)).toEqual(sorted.map((row) => String(row.id)));
      });
    }
  }

  it('mixes types by date added rather than grouping them', () => {
    const { sorted, sections } = exploreSections({ key: 'date_added', direction: 'desc' });
    const merged = mergeSectionEntries(sections, sorted.map((row) => String(row.id)));
    // Newest first: Severance (tv), Frieren (anime), Akira (anime), Breaking Bad (tv), The Wire (tv), Monster (not added).
    expect(merged.map((entry) => entry.key)).toEqual(['5', '2', '4', '1', '3', '6']);
  });

  it('puts online results after saved titles and drops duplicates', () => {
    const merged = mergeSectionEntries(
      [
        { items: [{ key: 'remote:a' }, { key: '2', catalogId: 2 }] },
        { items: [{ key: '1', catalogId: 1 }, { key: '2', catalogId: 2 }, { key: 'remote:b' }] },
      ],
      ['1', '2'],
    );
    expect(merged.map((entry) => entry.key)).toEqual(['1', '2', 'remote:a', 'remote:b']);
  });
});
