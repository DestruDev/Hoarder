import { describe, expect, it } from 'vitest';

import type { Item } from '@/lib/db/types';
import { computeProfileStats } from '@/lib/profile-stats';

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

describe('computeProfileStats', () => {
  it('returns empty stats for an empty library', () => {
    const stats = computeProfileStats([], []);
    expect(stats.total).toBe(0);
    expect(stats.groups).toEqual([]);
    expect(stats.mostHoarded).toBeNull();
    expect(stats.meanScore).toBeNull();
    expect(stats.favoriteGenres).toEqual([]);
  });

  it('counts per type and splits comics by origin', () => {
    const stats = computeProfileStats(
      [
        item({ mediaType: 'anime' }),
        item({ mediaType: 'anime' }),
        item({ mediaType: 'comic', mangaOrigin: 'japanese' }),
        item({ mediaType: 'comic', mangaOrigin: 'south_korean' }),
        item({ mediaType: 'comic', mangaOrigin: null }),
        item({ mediaType: 'book' }),
      ],
      [],
    );
    expect(stats.total).toBe(6);
    expect(stats.groups.map((group) => [group.group, group.count])).toEqual([
      ['anime', 2],
      ['manga', 1],
      ['manhwa', 1],
      ['comic', 1],
      ['book', 1],
    ]);
  });

  it('counts completed titles in full and ignores planned progress', () => {
    const stats = computeProfileStats(
      [
        item({ mediaType: 'anime', status: 'completed', currentEpisodes: 3, totalEpisodes: 12 }),
        item({ mediaType: 'tv', status: 'in_progress', currentEpisodes: 5, totalEpisodes: 10 }),
        item({ mediaType: 'anime', status: 'planning', currentEpisodes: 4, totalEpisodes: 24 }),
        item({ mediaType: 'comic', mangaOrigin: 'japanese', status: 'dropped', currentChapters: 40 }),
        item({ mediaType: 'book', status: 'completed', totalPages: 300 }),
        item({ mediaType: 'comic', mangaOrigin: 'american', currentPages: 22 }),
      ],
      [],
    );
    expect(stats.episodesWatched).toBe(17);
    expect(stats.chaptersRead).toBe(40);
    expect(stats.pagesRead).toBe(322);
    expect(stats.groups.find((group) => group.group === 'anime')?.progress).toEqual({
      unit: 'episodes',
      amount: 12,
    });
    expect(stats.groups.find((group) => group.group === 'movie')).toBeUndefined();
  });

  it('averages only rated titles, overall and per type', () => {
    const stats = computeProfileStats(
      [
        item({ mediaType: 'anime', rating: 8 }),
        item({ mediaType: 'anime', rating: 9 }),
        item({ mediaType: 'anime', rating: null }),
        item({ mediaType: 'game', rating: 4 }),
      ],
      [],
    );
    expect(stats.ratedCount).toBe(3);
    expect(stats.meanScore).toBe(7);
    expect(stats.groups.find((group) => group.group === 'anime')?.meanScore).toBe(8.5);
    expect(stats.groups.find((group) => group.group === 'game')?.meanScore).toBe(4);
  });

  it('buckets scores by whole number and lists the top rated titles', () => {
    const stats = computeProfileStats(
      [
        item({ title: 'A', rating: 10 }),
        item({ title: 'B', rating: 9.9 }),
        item({ title: 'C', rating: 9 }),
        item({ title: 'D', rating: 8.5, mediaType: 'game' }),
        item({ title: 'E', rating: 1 }),
        item({ title: 'F', rating: null }),
      ],
      [],
      { topRatedLimit: 3 },
    );
    expect(stats.scoreDistribution).toEqual([1, 0, 0, 0, 0, 0, 0, 1, 2, 1]);
    expect(stats.topRated).toEqual([
      { title: 'A', group: 'anime', rating: 10 },
      { title: 'B', group: 'anime', rating: 9.9 },
      { title: 'C', group: 'anime', rating: 9 },
    ]);
    // Lowest first, without repeating the top three.
    expect(stats.lowestRated).toEqual([
      { title: 'E', group: 'anime', rating: 1 },
      { title: 'D', group: 'game', rating: 8.5 },
    ]);
  });

  it('counts titles per status', () => {
    const stats = computeProfileStats(
      [item({ status: 'completed' }), item({ status: 'completed' }), item({ status: 'planning' })],
      [],
    );
    expect(stats.statusCounts.completed).toBe(2);
    expect(stats.statusCounts.planning).toBe(1);
    expect(stats.statusCounts.dropped).toBe(0);
  });

  it('counts games played, leaving out planned ones', () => {
    const stats = computeProfileStats(
      [
        item({ mediaType: 'game', status: 'completed' }),
        item({ mediaType: 'game', status: 'dropped' }),
        item({ mediaType: 'game', status: 'planning' }),
        item({ mediaType: 'anime', status: 'completed' }),
      ],
      [],
    );
    expect(stats.gamesPlayed).toBe(2);
  });

  it('picks the biggest type as most hoarded, ties going to the first listed', () => {
    const bigger = computeProfileStats(
      [item({ mediaType: 'game' }), item({ mediaType: 'game' }), item({ mediaType: 'anime' })],
      [],
    );
    expect(bigger.mostHoarded?.group).toBe('game');

    const tied = computeProfileStats([item({ mediaType: 'game' }), item({ mediaType: 'anime' })], []);
    expect(tied.mostHoarded?.group).toBe('anime');
  });

  it('ranks genres from matching catalog rows, skipping planned and dropped titles', () => {
    const stats = computeProfileStats(
      [
        item({ title: 'Frieren', mediaType: 'anime', status: 'completed' }),
        item({ title: '  frieren ', mediaType: 'anime', status: 'in_progress' }),
        item({ title: 'Berserk', mediaType: 'comic', mangaOrigin: 'japanese' }),
        item({ title: 'Planned', mediaType: 'anime', status: 'planning' }),
        item({ title: 'Dropped', mediaType: 'anime', status: 'dropped' }),
        item({ title: 'Unknown', mediaType: 'anime' }),
      ],
      [
        { title: 'Frieren', mediaType: 'anime', genres: 'Adventure, Fantasy, Drama' },
        { title: 'Berserk', mediaType: 'comic', genres: 'Action, fantasy, Drama, Drama' },
        { title: 'Planned', mediaType: 'anime', genres: 'Romance' },
        { title: 'Dropped', mediaType: 'anime', genres: 'Romance' },
        // Same title, different type: must not match the anime.
        { title: 'Unknown', mediaType: 'book', genres: 'Horror' },
      ],
      { genreLimit: 3 },
    );
    expect(stats.favoriteGenres).toEqual([
      { genre: 'Drama', count: 3 },
      { genre: 'Fantasy', count: 3 },
      { genre: 'Adventure', count: 2 },
    ]);
    expect(stats.genreEligible).toBe(4);
    expect(stats.genreMatched).toBe(3);
  });
});
