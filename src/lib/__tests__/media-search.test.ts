import { describe, expect, it } from 'vitest';

import {
  collectGenres,
  DEFAULT_MEDIA_FILTER,
  DEFAULT_RELEASE_FILTER,
  DEFAULT_STATUS_FILTER,
  feedScopeFor,
  isMediaFilterActive,
  isStatusFilterActive,
  matchesDateRules,
  matchesGenreFilter,
  matchesMediaName,
  matchesMediaTypeFilter,
  matchesReleaseFilter,
  matchesStatusFilter,
  releaseDateOf,
  toggleFeedFilter,
  toggleGenreFilter,
  toggleMediaFilter,
  toggleStatusFilter,
  type DateRule,
} from '@/lib/media-search';

function rule(operator: DateRule['operator'], year: number, month: number | null = null, day: number | null = null): DateRule {
  return { id: 'test', operator, year, month, day };
}

describe('search', () => {
  it('matches part of a title, ignoring case and surrounding spaces', () => {
    expect(matchesMediaName("Frieren: Beyond Journey's End", '  frieren ')).toBe(true);
    expect(matchesMediaName('Berserk', 'frieren')).toBe(false);
  });

  it('matches everything when the search is empty', () => {
    expect(matchesMediaName('Anything', '')).toBe(true);
    expect(matchesMediaName(null, '   ')).toBe(true);
  });
});

describe('media type filter', () => {
  it('shows every type by default and filters once one is turned off', () => {
    expect(isMediaFilterActive(DEFAULT_MEDIA_FILTER)).toBe(false);
    const noAnime = toggleMediaFilter(DEFAULT_MEDIA_FILTER, 'anime');
    expect(isMediaFilterActive(noAnime)).toBe(true);
    expect(matchesMediaTypeFilter({ mediaType: 'anime' }, noAnime)).toBe(false);
    expect(matchesMediaTypeFilter({ mediaType: 'movie' }, noAnime)).toBe(true);
  });

  it('filters comics by origin, treating unknown origin as American', () => {
    const mangaOnly = ['comic:japanese' as const];
    expect(matchesMediaTypeFilter({ mediaType: 'comic', mangaOrigin: 'japanese' }, mangaOnly)).toBe(true);
    expect(matchesMediaTypeFilter({ mediaType: 'comic', mangaOrigin: 'south_korean' }, mangaOnly)).toBe(false);
    expect(matchesMediaTypeFilter({ mediaType: 'comic', mangaOrigin: null }, ['comic:american'])).toBe(true);
  });
});

describe('status filter', () => {
  it('shows only the statuses left on', () => {
    const completedOnly = DEFAULT_STATUS_FILTER.filter((status) => status === 'completed');
    expect(matchesStatusFilter('completed', completedOnly)).toBe(true);
    expect(matchesStatusFilter('dropped', completedOnly)).toBe(false);
    expect(isStatusFilterActive(completedOnly)).toBe(true);
  });

  it('treats titles not in your library as their own status', () => {
    const withoutNone = toggleStatusFilter(DEFAULT_STATUS_FILTER, 'none');
    expect(matchesStatusFilter(null, DEFAULT_STATUS_FILTER)).toBe(true);
    expect(matchesStatusFilter(null, withoutNone)).toBe(false);
    // Library has no "Not in Library" option, so leaving it off isn't a filter there.
    expect(isStatusFilterActive(withoutNone, false)).toBe(false);
  });
});

describe('release filter', () => {
  it('keeps titles with no release status unless the filter is narrowed', () => {
    expect(matchesReleaseFilter(null, DEFAULT_RELEASE_FILTER)).toBe(true);
    const releasedOnly = DEFAULT_RELEASE_FILTER.filter((status) => status === 'released');
    expect(matchesReleaseFilter(null, releasedOnly)).toBe(false);
    expect(matchesReleaseFilter('released', releasedOnly)).toBe(true);
  });
});

describe('genre filter', () => {
  it('collects unique genres, sorted, ignoring case', () => {
    expect(collectGenres([{ genres: 'Drama, Action' }, { genres: 'action, Comedy' }, { genres: null }])).toEqual([
      'Action',
      'Comedy',
      'Drama',
    ]);
  });

  it('matches a title that has any selected genre', () => {
    const filter = toggleGenreFilter([], 'Romance');
    expect(matchesGenreFilter('Comedy, Romance', filter)).toBe(true);
    expect(matchesGenreFilter('Horror', filter)).toBe(false);
    expect(matchesGenreFilter('Horror', [])).toBe(true);
    expect(toggleGenreFilter(filter, 'romance')).toEqual([]);
  });
});

describe('release date rules', () => {
  it('compares only as precisely as both dates allow', () => {
    expect(matchesDateRules('2023-03-15', [rule('=', 2023)])).toBe(true);
    expect(matchesDateRules('2023-03-15', [rule('=', 2023, 4)])).toBe(false);
    expect(matchesDateRules('2023', [rule('=', 2023, 4)])).toBe(true);
  });

  it('supports before, after and ranges', () => {
    expect(matchesDateRules('2019-06-01', [rule('>', 2020)])).toBe(false);
    expect(matchesDateRules('2021-06-01', [rule('>', 2020)])).toBe(true);
    const range = [rule('≥', 2020), rule('<', 2023)];
    expect(matchesDateRules('2022-12-31', range)).toBe(true);
    expect(matchesDateRules('2023-01-01', range)).toBe(false);
  });

  it('drops undated titles only when there are rules', () => {
    expect(matchesDateRules(null, [])).toBe(true);
    expect(matchesDateRules(null, [rule('≥', 2020)])).toBe(false);
  });

  it('uses the season year when there is no release date', () => {
    expect(releaseDateOf({ releaseDate: '2024-01-05', season: 'Fall 2023' })).toBe('2024-01-05');
    expect(releaseDateOf({ season: 'Fall 2023' })).toBe('2023');
    expect(releaseDateOf({})).toBeNull();
  });
});

describe('feed filter', () => {
  it('maps the chips to a server query, where both chips mean All', () => {
    expect(feedScopeFor([])).toBe('all');
    expect(feedScopeFor(toggleFeedFilter([], 'your'))).toBe('your');
    expect(feedScopeFor(['your', 'following'])).toBe('all');
    expect(toggleFeedFilter(['your'], 'all')).toEqual([]);
  });
});
