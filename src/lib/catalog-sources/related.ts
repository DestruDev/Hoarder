import { getStoredRelatedMedia, saveRelatedMedia } from '@/lib/db/related-store';
import type { ComicOrigin, MediaType, NewCatalogItem } from '@/lib/db/types';

import { fetchAnilist, mapMedia, MEDIA_FIELDS, type AnilistMedia } from './anilist';
import { fetchWikidataRelated } from './wikidata';

export type RelatedMedia = {
  relation: string;
  entry: NewCatalogItem;
};

export type RelatedSource = {
  title: string;
  mediaType: MediaType;
  mangaOrigin?: ComicOrigin | null;
  season?: string | null;
};

const RELATION_ORDER = [
  'Prequel',
  'Parent story',
  'Base game',
  'Sequel',
  'Expansion',
  'Side story',
  'Spin-off',
  'Source',
  'Adaptation',
  'Alternative',
  'Summary',
  'Compilation',
  'Contains',
  'Same series',
  'Other',
];

const MAX_RELATED = 20;

// AniList: anime and Asian comics.

// CHARACTER is left out: a shared cameo doesn't make two titles related.
const ANILIST_RELATION_LABELS: Record<string, string> = {
  PREQUEL: 'Prequel',
  SEQUEL: 'Sequel',
  PARENT: 'Parent story',
  SIDE_STORY: 'Side story',
  SPIN_OFF: 'Spin-off',
  ADAPTATION: 'Adaptation',
  SOURCE: 'Source',
  ALTERNATIVE: 'Alternative',
  SUMMARY: 'Summary',
  COMPILATION: 'Compilation',
  CONTAINS: 'Contains',
  OTHER: 'Other',
};

const RELATIONS_QUERY = `
query ($search: String, $type: MediaType) {
  Media(search: $search, type: $type, isAdult: false) {
    relations {
      edges {
        relationType
        node {
          type
          isAdult
          ${MEDIA_FIELDS}
        }
      }
    }
  }
}
`;

type AnilistRelationNode = AnilistMedia & {
  type?: string | null;
  isAdult?: boolean | null;
};

type AnilistRelationsResponse = {
  data?: {
    Media?: {
      relations?: {
        edges?: ({
          relationType?: string | null;
          node?: AnilistRelationNode | null;
        } | null)[] | null;
      } | null;
    } | null;
  };
};

async function fetchAnilistRelated(source: RelatedSource): Promise<RelatedMedia[]> {
  const payload = await fetchAnilist<AnilistRelationsResponse>(RELATIONS_QUERY, {
    search: source.title,
    type: source.mediaType === 'anime' ? 'ANIME' : 'MANGA',
  });
  const related: RelatedMedia[] = [];

  for (const edge of payload.data?.Media?.relations?.edges ?? []) {
    const relation = edge?.relationType ? ANILIST_RELATION_LABELS[edge.relationType] : undefined;
    const node = edge?.node;
    if (!relation || !node || node.isAdult) {
      continue;
    }

    const entry = mapMedia(node, node.type === 'ANIME' ? 'anime' : 'comic');
    if (entry) {
      related.push({ relation, entry });
    }
  }

  return related;
}

// Public API.

function usesAnilist(source: RelatedSource): boolean {
  return (
    source.mediaType === 'anime' ||
    (source.mediaType === 'comic' && (source.mangaOrigin ?? 'american') !== 'american')
  );
}

function entryKey(entry: Pick<NewCatalogItem, 'title' | 'mediaType'>): string {
  return `${entry.mediaType}:${entry.title.trim().toLowerCase()}`;
}

function relationRank(relation: string): number {
  const index = RELATION_ORDER.indexOf(relation);
  return index === -1 ? RELATION_ORDER.length : index;
}

async function loadRelatedMedia(source: RelatedSource): Promise<RelatedMedia[]> {
  const related = usesAnilist(source)
    ? await fetchAnilistRelated(source)
    : await fetchWikidataRelated(source, MAX_RELATED);

  const seen = new Set([entryKey(source)]);
  const unique: RelatedMedia[] = [];
  for (const item of related) {
    const key = entryKey(item.entry);
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(item);
    }
  }

  return unique
    .sort(
      (a, b) =>
        relationRank(a.relation) - relationRank(b.relation) ||
        (a.entry.releaseDate ?? '9999').localeCompare(b.entry.releaseDate ?? '9999'),
    )
    .slice(0, MAX_RELATED);
}

// Lists are stored permanently once fetched; new entries added to a franchise later
// won't show up until the stored row is cleared (Debug screen).
async function storedOrFetched(source: RelatedSource, key: string): Promise<RelatedMedia[]> {
  const stored = await getStoredRelatedMedia(key).catch(() => undefined);
  if (stored) {
    try {
      return JSON.parse(stored) as RelatedMedia[];
    } catch {
      // Unreadable row: fetch again and overwrite it below.
    }
  }

  const related = await loadRelatedMedia(source);
  await saveRelatedMedia(key, JSON.stringify(related)).catch((reason: unknown) => {
    console.warn('[Hoarder related] save failed:', reason);
  });
  return related;
}

// In-memory layer on top, so repeat visits in a session skip the database too.
const relatedCache = new Map<string, Promise<RelatedMedia[]>>();

export function forgetRelatedMedia(): void {
  relatedCache.clear();
}

export function fetchRelatedMedia(source: RelatedSource): Promise<RelatedMedia[]> {
  const key = entryKey(source);
  let pending = relatedCache.get(key);

  if (!pending) {
    pending = storedOrFetched(source, key).catch((reason: unknown) => {
      // Let the next visit try again instead of caching the failure.
      relatedCache.delete(key);
      console.warn('[Hoarder related] lookup failed:', reason);
      return [];
    });
    relatedCache.set(key, pending);
  }

  return pending;
}
