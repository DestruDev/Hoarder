import { Link } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';

import { MediaPoster } from '@/components/media-cover';
import { Text } from '@/components/themed';
import type { CatalogItem } from '@/lib/db';
import { catalogKey } from '@/lib/media-sort';
import type { ProfileLibraryRow } from '@/lib/use-profile-stats';

// Favorite ids → library rows, in the chosen order. Ids whose item was deleted
// (or that the viewer can't see) are dropped.
export function resolveFavorites(ids: string[], library: ProfileLibraryRow[]): ProfileLibraryRow[] {
  const bySyncId = new Map<string, ProfileLibraryRow>();
  for (const row of library) {
    if (row.syncId) {
      bySyncId.set(row.syncId, row);
    }
  }
  return ids.flatMap((id) => {
    const row = bySyncId.get(id);
    return row ? [row] : [];
  });
}

// Up to 3 posters under the profile header. Yours open the library item; someone
// else's open the title's catalog page when this device has it.
export function ProfileFavorites({
  favorites,
  catalog,
  horizontalPadding = 32,
}: {
  favorites: ProfileLibraryRow[];
  catalog: CatalogItem[];
  // Total horizontal padding around the row, to size the posters.
  horizontalPadding?: number;
}) {
  const { width: windowWidth } = useWindowDimensions();
  const catalogByKey = useMemo(() => new Map(catalog.map((row) => [catalogKey(row), row])), [catalog]);

  if (favorites.length === 0) {
    return null;
  }

  const gap = 12;
  // Capped so the three posters stay poster-sized in landscape.
  const posterWidth = Math.min(140, Math.floor((windowWidth - horizontalPadding - gap * 2) / 3));
  const posterHeight = Math.round(posterWidth * 1.4);

  return (
    <View style={{ gap: 8 }}>
      <Text variant="heading" accessibilityRole="header">
        Favorites
      </Text>
      <View style={{ flexDirection: 'row', gap }}>
        {favorites.map((row) => {
          const poster = (
            <MediaPoster
              title={row.title}
              coverImageUrl={row.coverImageUrl}
              width={posterWidth}
              height={posterHeight}
            />
          );
          const key = row.syncId ?? row.title;
          if ('id' in row) {
            return (
              <Link
                key={key}
                href={{ pathname: '/item/[id]', params: { id: String(row.id), title: row.title } }}
                asChild>
                <Pressable>{poster}</Pressable>
              </Link>
            );
          }
          const catalogRow = catalogByKey.get(catalogKey(row));
          return catalogRow ? (
            <Link
              key={key}
              href={{ pathname: '/catalog/[id]', params: { id: String(catalogRow.id), title: row.title } }}
              asChild>
              <Pressable>{poster}</Pressable>
            </Link>
          ) : (
            <View key={key}>{poster}</View>
          );
        })}
      </View>
    </View>
  );
}
