import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { CatalogItem, Item } from '@/lib/db/types';

const store = vi.hoisted(() => ({
  items: [] as Item[],
  catalog: [] as CatalogItem[],
  updates: [] as unknown[],
}));

vi.mock('react-native', () => ({ AppState: { addEventListener: () => ({ remove() {} }) } }));
vi.mock('@/lib/db/items', () => ({ getItems: async () => store.items }));
vi.mock('@/lib/db/catalog-store', () => ({
  getCatalogItems: async () => store.catalog,
  updateCatalogCounts: async (updates: unknown[]) => {
    store.updates.push(...updates);
    return updates.length;
  },
}));

const { airingWatchTargets, countUpdates, refreshAiringCounts } = await import('@/lib/airing-refresh');
const { countAiredEpisodes } = await import('@/lib/catalog-sources/tvmaze');
const { getCatalogVersion } = await import('@/lib/db/changes');

function item(overrides: Partial<Item>): Item {
  return { title: 'Show', mediaType: 'anime', status: 'in_progress', releaseStatus: null, ...overrides } as Item;
}

function row(overrides: Partial<CatalogItem>): CatalogItem {
  return {
    id: 1,
    title: 'Show',
    mediaType: 'anime',
    releaseStatus: 'releasing',
    totalEpisodes: 5,
    source: null,
    externalId: null,
    ...overrides,
  } as CatalogItem;
}

describe('countAiredEpisodes', () => {
  it('counts regular episodes that have aired', () => {
    const now = Date.parse('2026-11-24T00:00:00Z');
    expect(
      countAiredEpisodes(
        [
          { type: 'regular', airstamp: '2026-11-01T01:00:00+00:00' },
          { type: 'regular', airstamp: '2026-11-08T01:00:00+00:00' },
          { type: 'significant_special', airstamp: '2026-11-10T01:00:00+00:00' },
          { type: 'regular', airstamp: '2026-12-01T01:00:00+00:00' },
          { type: 'regular', airstamp: null },
        ],
        now,
      ),
    ).toBe(2);
  });
});

describe('airingWatchTargets', () => {
  it('picks airing shows that are in progress or revisiting', () => {
    const catalog = [
      row({ id: 1, title: 'Airing Anime' }),
      row({ id: 2, title: 'Airing TV', mediaType: 'tv' }),
      row({ id: 3, title: 'Finished', releaseStatus: 'released' }),
      row({ id: 4, title: 'Planned' }),
      row({ id: 5, title: 'Rewatch' }),
      row({ id: 6, title: 'Manga', mediaType: 'comic' }),
    ];
    const items = [
      item({ title: 'airing anime ' }),
      item({ title: 'Airing TV', mediaType: 'tv' }),
      item({ title: 'Finished' }),
      item({ title: 'Planned', status: 'planning' }),
      item({ title: 'Rewatch', status: 'revisiting' }),
      item({ title: 'Manga', mediaType: 'comic' }),
    ];
    expect(airingWatchTargets(items, catalog).map((target) => target.id)).toEqual([1, 2, 5]);
  });
});

describe('countUpdates', () => {
  it('keeps only rows that changed, and never clears a count', () => {
    const rows = [row({ id: 1 }), row({ id: 2 }), row({ id: 3 }), row({ id: 4 })];
    const fetched = new Map([
      [1, { totalEpisodes: 6, releaseStatus: 'releasing' as const }],
      [2, { totalEpisodes: 5, releaseStatus: 'releasing' as const }],
      [3, { totalEpisodes: null, releaseStatus: 'released' as const }],
    ]);
    expect(countUpdates(rows, fetched)).toEqual([
      { id: 1, totalEpisodes: 6, releaseStatus: 'releasing' },
      { id: 3, totalEpisodes: 5, releaseStatus: 'released' },
    ]);
  });
});

describe('refreshAiringCounts', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    store.updates = [];
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it('updates aired counts from AniList and TVMaze', async () => {
    store.catalog = [
      row({ id: 1, title: 'Frieren', source: 'anilist', externalId: '154587', totalEpisodes: 3 }),
      row({ id: 2, title: 'Severance', mediaType: 'tv', source: 'tvmaze', externalId: '44933', totalEpisodes: 19 }),
    ];
    store.items = [item({ title: 'Frieren' }), item({ title: 'Severance', mediaType: 'tv' })];

    fetchMock.mockImplementation(async (url: string) => {
      const body = url.includes('anilist')
        ? { data: { Page: { media: [{ id: 154587, status: 'RELEASING', episodes: null, nextAiringEpisode: { episode: 5 } }] } } }
        : {
            status: 'Running',
            _embedded: {
              episodes: [
                ...Array.from({ length: 12 }, () => ({ type: 'regular', airstamp: '2025-01-01T00:00:00Z' })),
                { type: 'regular', airstamp: '2099-01-01T00:00:00Z' },
              ],
            },
          };
      return new Response(JSON.stringify(body), { status: 200 });
    });

    const before = getCatalogVersion();
    await refreshAiringCounts({ force: true });

    expect(store.updates).toEqual([
      { id: 1, totalEpisodes: 4, releaseStatus: 'releasing' },
      { id: 2, totalEpisodes: 12, releaseStatus: 'releasing' },
    ]);
    expect(getCatalogVersion()).toBe(before + 1);
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/shows/44933?embed=episodes'))).toBe(true);
  });

  it('waits a few hours between automatic runs', async () => {
    store.items = [];
    await refreshAiringCounts({ force: true });
    fetchMock.mockClear();
    store.items = [item({ title: 'Frieren' })];
    await refreshAiringCounts();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
