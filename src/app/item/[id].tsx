import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable } from 'react-native';

import { MediaDetail } from '@/components/media-detail';
import { Screen, Text } from '@/components/themed';
import { useColors } from '@/components/theme-colors';
import {
  findCatalogItemByTitleAndType,
  getItemById,
  type CatalogItem,
  type Item,
} from '@/lib/db';
import { useSyncVersion } from '@/lib/sync';

export default function ItemDetailScreen() {
  const router = useRouter();
  // The opener passes the title along so the header is right before the row loads.
  const {
    id,
    title: titleParam,
    fromSheet,
  } = useLocalSearchParams<{ id: string; title?: string; fromSheet?: string }>();
  const itemId = Number(id);
  const colors = useColors();
  // Opened from a sheet (Edit Profile's favorites): on iOS the page shows over
  // the sheet without the usual back button, so add one.
  const backButton =
    fromSheet === '1' ? (
      <Stack.Screen
        options={{
          headerBackVisible: false,
          headerLeft: () => (
            <Pressable
              onPress={() => router.back()}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Back"
              style={{ paddingRight: 8 }}>
              <Ionicons name="chevron-back" size={26} color={colors.text} />
            </Pressable>
          ),
        }}
      />
    ) : null;

  const [item, setItem] = useState<Item | undefined>();
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [coverImageUrl, setCoverImageUrl] = useState<string | null>(null);
  const [releaseStatus, setReleaseStatus] = useState<Item['releaseStatus']>(null);
  const [mangaOrigin, setMangaOrigin] = useState<Item['mangaOrigin']>(null);
  const [totalEpisodes, setTotalEpisodes] = useState<Item['totalEpisodes']>(null);
  const [totalPages, setTotalPages] = useState<Item['totalPages']>(null);
  const [totalChapters, setTotalChapters] = useState<Item['totalChapters']>(null);
  const [catalogInfo, setCatalogInfo] = useState<
    Pick<CatalogItem, 'globalRating' | 'season' | 'genres' | 'creator' | 'synopsis'>
  >({ globalRating: null, season: null, genres: null, creator: null, synopsis: null });

  const syncVersion = useSyncVersion();
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;

      if (!Number.isFinite(itemId)) {
        setError('Invalid item id');
        setLoaded(true);
        return;
      }

      getItemById(itemId)
        .then(async (row) => {
          if (cancelled) {
            return;
          }

          setItem(row);
          setError(null);

          if (row) {
            const catalogItem = await findCatalogItemByTitleAndType(row.title, row.mediaType);
            if (!cancelled) {
              setCoverImageUrl(row.coverImageUrl ?? catalogItem?.coverImageUrl ?? null);
              setReleaseStatus(catalogItem?.releaseStatus ?? row.releaseStatus ?? null);
              setMangaOrigin(row.mangaOrigin ?? catalogItem?.mangaOrigin ?? null);
              setTotalEpisodes(catalogItem?.totalEpisodes ?? row.totalEpisodes ?? null);
              setTotalPages(row.totalPages ?? catalogItem?.totalPages ?? null);
              setTotalChapters(row.totalChapters ?? catalogItem?.totalChapters ?? null);
              setCatalogInfo({
                globalRating: catalogItem?.globalRating ?? null,
                season: catalogItem?.season ?? null,
                genres: catalogItem?.genres ?? null,
                creator: catalogItem?.creator ?? null,
                synopsis: catalogItem?.synopsis ?? null,
              });
            }
          }
        })
        .catch((loadError: unknown) => {
          if (!cancelled) {
            setError(loadError instanceof Error ? loadError.message : 'Failed to load item');
          }
        })
        .finally(() => {
          if (!cancelled) {
            setLoaded(true);
          }
        });

      return () => {
        cancelled = true;
      };
    }, [itemId, syncVersion]),
  );

  if (error) {
    return (
      <Screen style={{ padding: 16 }}>
        <Stack.Screen options={{ title: titleParam ?? 'Item' }} />
        {backButton}
        <Text>{error}</Text>
      </Screen>
    );
  }

  if (!loaded) {
    return (
      <Screen style={{ padding: 16 }}>
        <Stack.Screen options={{ title: titleParam ?? 'Item' }} />
        {backButton}
        <Text>Loading...</Text>
      </Screen>
    );
  }

  if (!item) {
    return (
      <Screen style={{ padding: 16 }}>
        <Stack.Screen options={{ title: titleParam ?? 'Item' }} />
        {backButton}
        <Text>Item not found.</Text>
      </Screen>
    );
  }

  return (
    <>
      {backButton}
      <MediaDetail
        media={{
          title: item.title,
          mediaType: item.mediaType,
          coverImageUrl,
          releaseStatus,
          mangaOrigin,
          totalEpisodes,
          totalPages,
          totalChapters,
          ...catalogInfo,
        }}
        libraryItem={item}
        onLibraryItemChange={(next) => {
          setItem(next);
          if (next) {
            setCoverImageUrl(next.coverImageUrl ?? coverImageUrl);
            setMangaOrigin(next.mangaOrigin ?? mangaOrigin);
            setTotalPages(next.totalPages);
            setTotalChapters(next.totalChapters);
          }
        }}
        onRemoved={() => router.back()}
      />
    </>
  );
}
