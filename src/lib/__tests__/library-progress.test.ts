import { describe, expect, it } from 'vitest';

import type { Item } from '@/lib/db/types';
import { libraryProgress } from '@/lib/library-progress';

function item(overrides: Partial<Item>): Item {
  return {
    id: 1,
    title: 'Untitled',
    mediaType: 'anime',
    status: 'in_progress',
    rating: null,
    notes: null,
    coverImageUrl: null,
    releaseStatus: null,
    mangaOrigin: null,
    totalEpisodes: null,
    totalPages: null,
    totalChapters: null,
    currentEpisodes: null,
    currentPages: null,
    currentChapters: null,
    dateAdded: '2026-01-01T00:00:00.000Z',
    startDate: null,
    finishDate: null,
    updatedAt: null,
    ...overrides,
  };
}

describe('libraryProgress', () => {
  it('skips titles that are not being watched or read', () => {
    expect(libraryProgress(item({ status: 'completed', totalEpisodes: 12 }))).toBeNull();
    expect(libraryProgress(item({ mediaType: 'movie' }))).toBeNull();
    expect(libraryProgress(item({ mediaType: 'game' }))).toBeNull();
  });

  it('keeps the usual label and an empty bar before any progress', () => {
    const progress = libraryProgress(item({ totalEpisodes: 20 }));
    expect(progress).toMatchObject({ label: null, fraction: 0, current: 0, canIncrement: true });
  });

  it('shows "X / Y" and fills the bar once progress is logged', () => {
    const progress = libraryProgress(item({ currentEpisodes: 5, totalEpisodes: 10 }));
    expect(progress).toMatchObject({ label: '5 / 10 episodes', fraction: 0.5 });
  });

  it('stops + at the end of a finished title', () => {
    const progress = libraryProgress(item({ currentEpisodes: 10, totalEpisodes: 10 }));
    expect(progress?.canIncrement).toBe(false);
  });

  it('marks airing titles as aired and turns + off when caught up', () => {
    const progress = libraryProgress(item({ currentEpisodes: 1180 }), {
      releaseStatus: 'releasing',
      totalEpisodes: 1180,
      totalChapters: null,
      totalPages: null,
    });
    expect(progress).toMatchObject({
      label: '1180 / 1180 eps aired · Caught up',
      fraction: 1,
      canIncrement: false,
    });
  });

  it('prefers the catalog episode count, which tracks aired episodes', () => {
    const progress = libraryProgress(item({ currentEpisodes: 3, totalEpisodes: null }), {
      releaseStatus: 'releasing',
      totalEpisodes: 8,
      totalChapters: null,
      totalPages: null,
    });
    expect(progress?.label).toBe('3 / 8 eps aired');
  });

  it('shows chapters read without a bar when the total is unknown', () => {
    const progress = libraryProgress(
      item({ mediaType: 'comic', mangaOrigin: 'japanese', currentChapters: 27 }),
    );
    expect(progress).toMatchObject({
      field: 'currentChapters',
      label: '27 ch. read',
      fraction: null,
      canIncrement: true,
    });
  });

  it('marks ongoing titles without a total', () => {
    const progress = libraryProgress(
      item({ mediaType: 'comic', mangaOrigin: 'japanese', currentChapters: 27, releaseStatus: 'releasing' }),
    );
    expect(progress?.label).toBe('27 ch. read · Ongoing');
    expect(libraryProgress(item({ mediaType: 'book', currentPages: 40 }))?.label).toBe('40 pages read');
    expect(libraryProgress(item({ currentEpisodes: 1 }))?.label).toBe('1 ep watched');
  });

  it('tracks pages for books', () => {
    const progress = libraryProgress(item({ mediaType: 'book', currentPages: 1, totalPages: 1 }));
    expect(progress).toMatchObject({ field: 'currentPages', label: '1 / 1 page', unit: 'page' });
  });
});
