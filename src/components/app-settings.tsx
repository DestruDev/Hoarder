import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { ColorsProvider } from '@/components/theme-colors';
import {
  DEFAULT_APP_SETTINGS,
  getAppSettings,
  saveAppSettings,
  type AppSettings,
  type CollectionView,
  type ColorScheme,
  type ItemStatus,
  type LibrarySize,
  type RatingSystem,
  type ThemeName,
} from '@/lib/db';
import { formatScore, formatScoreOutOfTen } from '@/lib/status-labels';
import { useSyncVersion } from '@/lib/sync';

type AppSettingsContextValue = AppSettings & {
  setRatingSystem: (ratingSystem: RatingSystem) => void;
  setLibraryView: (libraryView: CollectionView) => void;
  setLibrarySize: (librarySize: LibrarySize) => void;
  setExploreView: (exploreView: CollectionView) => void;
  setColorScheme: (colorScheme: ColorScheme) => void;
  setTheme: (theme: ThemeName) => void;
  setLibraryExpanded: (libraryExpanded: ItemStatus[]) => void;
  formatScore: (rating: number) => string;
  formatScoreOutOfTen: (rating: number) => string;
};

const AppSettingsContext = createContext<AppSettingsContextValue | null>(null);

export function AppSettingsProvider({ userId, children }: { userId: string | null; children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const syncVersion = useSyncVersion();
  useEffect(() => {
    if (!userId) {
      return;
    }

    let cancelled = false;

    getAppSettings()
      .then((loaded) => {
        if (!cancelled) {
          setSettings(loaded);
        }
      })
      .catch((error: unknown) => {
        console.error('[Hoarder] Failed to load settings:', error);
      });

    return () => {
      cancelled = true;
    };
  }, [syncVersion, userId]);

  const patchSettings = useCallback((patch: Partial<AppSettings>) => {
    const next = { ...settingsRef.current, ...patch };
    setSettings(next);
    if (!userId) {
      return;
    }
    saveAppSettings(next).catch((error: unknown) => {
      console.error('[Hoarder] Failed to save settings:', error);
    });
  }, [userId]);

  const value = useMemo<AppSettingsContextValue>(
    () => ({
      ...settings,
      setRatingSystem: (ratingSystem) => patchSettings({ ratingSystem }),
      setLibraryView: (libraryView) => patchSettings({ libraryView }),
      setLibrarySize: (librarySize) => patchSettings({ librarySize }),
      setExploreView: (exploreView) => patchSettings({ exploreView }),
      setColorScheme: (colorScheme) => patchSettings({ colorScheme }),
      setTheme: (theme) => patchSettings({ theme }),
      setLibraryExpanded: (libraryExpanded) => patchSettings({ libraryExpanded }),
      formatScore: (rating) => formatScore(rating, settings.ratingSystem),
      formatScoreOutOfTen: (rating) => formatScoreOutOfTen(rating, settings.ratingSystem),
    }),
    [patchSettings, settings],
  );

  return (
    <AppSettingsContext.Provider value={value}>
      <ColorsProvider theme={settings.theme} scheme={settings.colorScheme}>{children}</ColorsProvider>
    </AppSettingsContext.Provider>
  );
}

export function useAppSettings(): AppSettingsContextValue {
  const value = useContext(AppSettingsContext);
  if (!value) {
    throw new Error('useAppSettings must be used within AppSettingsProvider');
  }

  return value;
}
