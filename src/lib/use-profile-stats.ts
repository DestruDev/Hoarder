import { useCallback, useEffect, useState } from 'react';

import { getCatalogItems, getItems, type CatalogItem, type Item } from '@/lib/db';
import { computeProfileStats, type ProfileStats } from '@/lib/profile-stats';
import { getUserLibrary, type LibraryEntry } from '@/lib/social';
import { useDataVersion } from '@/lib/sync';

// A library row: your own (local Item, has an id to open) or someone else's.
export type ProfileLibraryRow = Item | LibraryEntry;

type Loaded = { stats: ProfileStats; library: ProfileLibraryRow[]; catalog: CatalogItem[] };

// Your own stats come from local SQLite (offline, and refreshed on every write or
// sync). Someone else's come from get_user_library, which returns nothing if you
// can't see their activity. Genres always come from this device's catalog.
export function useProfileStats(userId: string | null, isSelf: boolean) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const dataVersion = useDataVersion();

  const reload = useCallback(async () => {
    try {
      const [library, catalog] = await Promise.all([
        isSelf ? getItems() : userId ? getUserLibrary(userId) : Promise.resolve([]),
        getCatalogItems(),
      ]);
      setLoaded({ stats: computeProfileStats(library, catalog), library, catalog });
      setError(null);
    } catch (loadError: unknown) {
      setError(loadError instanceof Error ? loadError.message : 'Failed to load stats');
    }
  }, [isSelf, userId]);

  useEffect(() => {
    void reload();
    // Your own library changes locally; refetch when it does.
  }, [reload, isSelf ? dataVersion : 0]); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    stats: loaded?.stats ?? null,
    library: loaded?.library ?? [],
    catalog: loaded?.catalog ?? [],
    error,
    reload,
  };
}
