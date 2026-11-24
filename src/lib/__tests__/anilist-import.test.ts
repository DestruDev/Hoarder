import { describe, expect, it } from 'vitest';

import { normalizeAnilistUsername, planAnilistImport, type AnilistListEntry } from '@/lib/anilist-import';

const NOW = '2026-11-08T12:00:00.000Z';

function entry(overrides: Partial<AnilistListEntry> & { title?: string; country?: string; format?: string }): AnilistListEntry {
  const { title = 'Frieren', country = 'JP', format = 'TV', ...rest } = overrides;
  return {
    status: 'COMPLETED',
    score: 0,
    progress: 0,
    notes: null,
    startedAt: null,
    completedAt: null,
    createdAt: null,
    updatedAt: null,
    media: {
      id: 1,
      title: { english: title, romaji: null, native: null },
      format,
      status: 'FINISHED',
      countryOfOrigin: country,
      episodes: 28,
      chapters: 120,
      genres: ['Adventure', 'Fantasy'],
      coverImage: { large: 'https://example.com/cover.jpg' },
      isAdult: false,
    },
    ...rest,
  };
}

describe('planAnilistImport', () => {
  it('maps status, score, progress and dates', () => {
    const plan = planAnilistImport(
      {
        anime: [
          entry({
            status: 'CURRENT',
            score: 8.5,
            progress: 12,
            notes: '  rewatch later ',
            startedAt: { year: 2024, month: 1, day: 5 },
            createdAt: 1704412800, // 2024-01-05
            updatedAt: 1706745600, // 2024-02-01
          }),
        ],
        manga: [],
      },
      [],
      NOW,
    );

    expect(plan.toAdd).toHaveLength(1);
    const { item, catalog } = plan.toAdd[0];
    expect(item).toMatchObject({
      title: 'Frieren',
      mediaType: 'anime',
      status: 'in_progress',
      rating: 8.5,
      notes: 'rewatch later',
      totalEpisodes: 28,
      currentEpisodes: 12,
      currentChapters: null,
      startDate: '2024-01-05T00:00:00.000Z',
      finishDate: null,
      dateAdded: '2024-01-05T00:00:00.000Z',
      updatedAt: '2024-02-01T00:00:00.000Z',
    });
    expect(catalog.genres).toBe('Adventure, Fantasy');
  });

  it('maps every AniList status', () => {
    const statuses = ['CURRENT', 'REPEATING', 'COMPLETED', 'PAUSED', 'DROPPED', 'PLANNING'];
    const plan = planAnilistImport(
      { anime: statuses.map((status, index) => entry({ status, title: `Show ${index}` })), manga: [] },
      [],
      NOW,
    );
    expect(plan.toAdd.map((planned) => planned.item.status)).toEqual([
      'in_progress',
      'revisiting',
      'completed',
      'on_hold',
      'dropped',
      'planning',
    ]);
  });

  it('treats a 0 score as unscored and keeps scores within 0.1–10', () => {
    const plan = planAnilistImport(
      {
        anime: [
          entry({ title: 'A', score: 0 }),
          entry({ title: 'B', score: 0.5 }),
          entry({ title: 'D', score: 0.04 }),
          entry({ title: 'C', score: 10 }),
        ],
        manga: [],
      },
      [],
      NOW,
    );
    expect(plan.toAdd.map((planned) => planned.item.rating)).toEqual([null, 0.5, 0.1, 10]);
  });

  it('puts manga progress in chapters and splits comics by origin', () => {
    const plan = planAnilistImport(
      {
        anime: [],
        manga: [
          entry({ title: 'Berserk', format: 'MANGA', progress: 40 }),
          entry({ title: 'Solo Leveling', format: 'MANGA', country: 'KR', progress: 10 }),
        ],
      },
      [],
      NOW,
    );
    expect(plan.toAdd.map((planned) => [planned.item.mangaOrigin, planned.item.currentChapters])).toEqual([
      ['japanese', 40],
      ['south_korean', 10],
    ]);
    expect(plan.toAdd.every((planned) => planned.item.mediaType === 'comic')).toBe(true);
  });

  it('skips titles already in the library, and duplicates within the import', () => {
    const plan = planAnilistImport(
      { anime: [entry({ title: 'Frieren' }), entry({ title: 'Mob Psycho' }), entry({ title: 'mob psycho ' })], manga: [] },
      [{ title: ' frieren', mediaType: 'anime' }],
      NOW,
    );
    expect(plan.toAdd.map((planned) => planned.item.title)).toEqual(['Mob Psycho']);
    expect(plan.alreadyInLibrary).toBe(2);
  });

  it('counts novels, adult titles and unknown statuses as unsupported', () => {
    const adult = entry({ title: 'Adult' });
    adult.media = { ...adult.media, isAdult: true };
    const plan = planAnilistImport(
      {
        anime: [adult, entry({ title: 'Odd', status: 'SOMETHING_NEW' })],
        manga: [entry({ title: 'A Novel', format: 'NOVEL' })],
      },
      [],
      NOW,
    );
    expect(plan.toAdd).toHaveLength(0);
    expect(plan.unsupported).toBe(3);
  });

  it('keeps every imported row out of the 7-day feed window', () => {
    const plan = planAnilistImport(
      {
        anime: [
          entry({ title: 'No timestamps' }),
          entry({ title: 'Finished only', completedAt: { year: 2020, month: 3, day: 1 } }),
          entry({ title: 'Updated yesterday', updatedAt: Date.parse('2026-11-07T12:00:00Z') / 1000 }),
        ],
        manga: [],
      },
      [],
      NOW,
    );
    const quietBefore = '2026-10-31T12:00:00.000Z';
    expect(plan.toAdd.map((planned) => planned.item.updatedAt)).toEqual([
      quietBefore,
      '2020-03-01T00:00:00.000Z',
      quietBefore,
    ]);
    expect(plan.toAdd[0].item.dateAdded).toBe(NOW);
  });
});

describe('normalizeAnilistUsername', () => {
  it('accepts a bare name, @name or a profile link', () => {
    expect(normalizeAnilistUsername('  Josh ')).toBe('Josh');
    expect(normalizeAnilistUsername('@Josh')).toBe('Josh');
    expect(normalizeAnilistUsername('https://anilist.co/user/Josh/animelist')).toBe('Josh');
  });
});
