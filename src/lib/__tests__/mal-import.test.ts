import { describe, expect, it } from 'vitest';

import { planImport } from '@/lib/list-import';
import {
  detectDateOrder,
  malToImportEntries,
  normalizeMalUsername,
  parseMalDate,
  type MalListEntry,
  type MalMedia,
} from '@/lib/mal-import';

const NOW = new Date('2026-11-08T12:00:00.000Z');

function media(idMal: number, title: string, format = 'TV'): MalMedia {
  return {
    id: idMal + 1000,
    idMal,
    title: { english: title, romaji: null, native: null },
    format,
    status: 'FINISHED',
    countryOfOrigin: 'JP',
    episodes: 24,
    chapters: 100,
    genres: ['Drama'],
    coverImage: { large: 'https://example.com/cover.jpg' },
    isAdult: false,
  };
}

function anime(overrides: Partial<MalListEntry>): MalListEntry {
  return {
    status: 2,
    score: 0,
    notes: '',
    created_at: 0,
    updated_at: 0,
    start_date_string: null,
    finish_date_string: null,
    anime_id: 1,
    is_rewatching: 0,
    num_watched_episodes: 0,
    ...overrides,
  };
}

describe('MAL dates', () => {
  it('reads the default MM-DD-YY format', () => {
    expect(detectDateOrder(['09-21-03', '01-05-24'])).toBe('mdy');
    expect(parseMalDate('09-21-03', 'mdy', NOW)).toBe('2003-09-21T00:00:00.000Z');
  });

  it('spots DD-MM-YY and YYYY-MM-DD lists', () => {
    expect(detectDateOrder(['05-01-24', '21-09-03'])).toBe('dmy');
    expect(parseMalDate('21-09-03', 'dmy', NOW)).toBe('2003-09-21T00:00:00.000Z');
    expect(detectDateOrder([null, '2024-01-05'])).toBe('ymd');
    expect(parseMalDate('2024-01-05', 'ymd', NOW)).toBe('2024-01-05T00:00:00.000Z');
  });

  it('puts two-digit years in the right century and drops partial dates', () => {
    expect(parseMalDate('10-20-99', 'mdy', NOW)).toBe('1999-10-20T00:00:00.000Z');
    expect(parseMalDate('10-20-26', 'mdy', NOW)).toBe('2026-10-20T00:00:00.000Z');
    expect(parseMalDate('10-00-24', 'mdy', NOW)).toBeNull();
    expect(parseMalDate(null, 'mdy', NOW)).toBeNull();
  });
});

describe('malToImportEntries', () => {
  it('maps statuses, rewatching, progress and AniList details', () => {
    const entries = malToImportEntries(
      {
        anime: [
          anime({ anime_id: 1, status: 1, score: 9, num_watched_episodes: 12, start_date_string: '01-05-24' }),
          anime({ anime_id: 2, status: 2, is_rewatching: 1 }),
          anime({ anime_id: 3, status: 3 }),
          anime({ anime_id: 4, status: 4 }),
          anime({ anime_id: 5, status: 6 }),
          anime({ anime_id: 6, status: 5 }),
        ],
        manga: [{ manga_id: 7, status: 1, num_read_chapters: 40, is_rereading: 0, created_at: 1704412800 }],
      },
      new Map([1, 2, 3, 4, 5, 6].map((id) => [id, media(id, `Show ${id}`)])),
      new Map([[7, media(7, 'Berserk', 'MANGA')]]),
      NOW,
    );

    expect(entries.map((entry) => entry.status)).toEqual([
      'in_progress',
      'revisiting',
      'on_hold',
      'dropped',
      'planning',
      null,
      'in_progress',
    ]);
    expect(entries[0]).toMatchObject({ kind: 'anime', score: 9, progress: 12, startDate: '2024-01-05T00:00:00.000Z' });
    expect(entries[6]).toMatchObject({ kind: 'comic', progress: 40, createdAt: '2024-01-05T00:00:00.000Z' });
  });

  it('skips titles AniList has no match for', () => {
    const entries = malToImportEntries(
      { anime: [anime({ anime_id: 1 }), anime({ anime_id: 99 })], manga: [] },
      new Map([[1, media(1, 'Frieren')]]),
      new Map(),
      NOW,
    );
    const plan = planImport(entries, [], NOW.toISOString());
    expect(plan.toAdd.map((planned) => planned.item.title)).toEqual(['Frieren']);
    expect(plan.unsupported).toBe(1);
  });
});

describe('normalizeMalUsername', () => {
  it('accepts a bare name, @name or a MAL link', () => {
    expect(normalizeMalUsername(' Xinil ')).toBe('Xinil');
    expect(normalizeMalUsername('@Xinil')).toBe('Xinil');
    expect(normalizeMalUsername('https://myanimelist.net/profile/Xinil')).toBe('Xinil');
    expect(normalizeMalUsername('https://myanimelist.net/animelist/Xinil?status=2')).toBe('Xinil');
  });
});
