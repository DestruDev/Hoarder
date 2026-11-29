export const MEDIA_TYPES = [
  'book',
  'movie',
  'tv',
  'anime',
  'comic',
  'game',
  'other',
] as const;

export type MediaType = (typeof MEDIA_TYPES)[number];

export const ITEM_STATUSES = [
  'in_progress',
  'revisiting',
  'completed',
  'on_hold',
  'dropped',
  'planning',
] as const;

export type ItemStatus = (typeof ITEM_STATUSES)[number];

export const RELEASE_STATUSES = ['releasing', 'upcoming', 'released', 'cancelled'] as const;

export type ReleaseStatus = (typeof RELEASE_STATUSES)[number];

export const SHOW_MEDIA_TYPES = ['tv', 'anime'] as const;

export function isShowMediaType(mediaType: MediaType): boolean {
  return mediaType === 'tv' || mediaType === 'anime';
}

export const COMIC_ORIGINS = ['japanese', 'south_korean', 'chinese', 'american'] as const;

export type ComicOrigin = (typeof COMIC_ORIGINS)[number];

export function isComicMediaType(mediaType: MediaType): boolean {
  return mediaType === 'comic';
}

export function isPagedMediaType(
  mediaType: MediaType,
  mangaOrigin?: ComicOrigin | null,
): boolean {
  if (mediaType === 'book') {
    return true;
  }

  return mediaType === 'comic' && (mangaOrigin ?? 'american') === 'american';
}

export function isChapteredMediaType(
  mediaType: MediaType,
  mangaOrigin?: ComicOrigin | null,
): boolean {
  if (mediaType !== 'comic') {
    return false;
  }

  const origin = mangaOrigin ?? 'american';
  return origin === 'japanese' || origin === 'south_korean' || origin === 'chinese';
}

export type Item = {
  id: number;
  // Shared id across devices (null only for rows that predate sync).
  syncId?: string | null;
  title: string;
  mediaType: MediaType;
  status: ItemStatus;
  rating: number | null;
  notes: string | null;
  coverImageUrl: string | null;
  releaseStatus: ReleaseStatus | null;
  mangaOrigin: ComicOrigin | null;
  totalEpisodes: number | null;
  totalPages: number | null;
  totalChapters: number | null;
  currentEpisodes: number | null;
  currentPages: number | null;
  currentChapters: number | null;
  dateAdded: string;
  startDate: string | null;
  finishDate: string | null;
  updatedAt: string | null;
};

export type NewItemInput = Omit<Item, 'id' | 'dateAdded' | 'startDate' | 'updatedAt'> & {
  dateAdded?: string;
  startDate?: string | null;
};

export type ItemFilters = {
  mediaType?: MediaType;
  status?: ItemStatus;
};

export type Profile = {
  name: string | null;
  description: string | null;
  avatarUrl: string | null;
  // Item sync_ids, in display order, at most PROFILE_FAVORITE_LIMIT.
  favoriteItemIds: string[];
  bannerUrl: string | null;
};

export const PROFILE_FAVORITE_LIMIT = 5;

export function parseFavoriteIds(value: string | null | undefined): string[] {
  const ids = (value ?? '').split(',').map((id) => id.trim()).filter(Boolean);
  return [...new Set(ids)].slice(0, PROFILE_FAVORITE_LIMIT);
}

export const RATING_SYSTEMS = ['decimal', 'whole'] as const;

export type RatingSystem = (typeof RATING_SYSTEMS)[number];

export const COLLECTION_VIEWS = ['list', 'card'] as const;

export type CollectionView = (typeof COLLECTION_VIEWS)[number];

// How big Library rows (list view) and posters (card view) are; smaller fits more.
export const LIBRARY_SIZES = ['large', 'medium', 'small'] as const;

export type LibrarySize = (typeof LIBRARY_SIZES)[number];

export const COLOR_SCHEMES = ['dark', 'light'] as const;

export type ColorScheme = (typeof COLOR_SCHEMES)[number];

// Color palettes in Preferences → Appearance; each has a dark and a light version.
export const THEMES = ['classic', 'midnight', 'forest', 'sakura', 'ember', 'grape'] as const;

export type ThemeName = (typeof THEMES)[number];

export type AppSettings = {
  ratingSystem: RatingSystem;
  libraryView: CollectionView;
  librarySize: LibrarySize;
  exploreView: CollectionView;
  colorScheme: ColorScheme;
  theme: ThemeName;
  libraryExpanded: ItemStatus[];
};

export type SavedFilterTab = 'library' | 'explore';

export const SAVED_FILTER_LIMIT = 5;

export type SavedFilter = {
  id: number;
  tab: SavedFilterTab;
  name: string;
  filters: string;
  createdAt: string;
};

export type CatalogItem = {
  id: number;
  title: string;
  mediaType: MediaType;
  coverImageUrl: string | null;
  releaseStatus: ReleaseStatus | null;
  mangaOrigin: ComicOrigin | null;
  totalEpisodes: number | null;
  totalPages: number | null;
  totalChapters: number | null;
  globalRating: number | null;
  season: string | null;
  genres: string | null;
  creator: string | null;
  synopsis: string | null;
  releaseDate: string | null;
  source: string | null;
  externalId: string | null;
  featured: boolean;
};

export type NewCatalogItem = Pick<CatalogItem, 'title' | 'mediaType' | 'coverImageUrl'> &
  Partial<Omit<CatalogItem, 'id' | 'title' | 'mediaType' | 'coverImageUrl'>>;
