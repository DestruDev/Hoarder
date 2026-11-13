import { createContext, useContext, type ReactNode } from 'react';

import { paletteFor, type ThemeColors } from '@/constants/theme';
import type { ColorScheme, ThemeName } from '@/lib/db/types';

// Screens outside AppSettingsProvider (startup loading) fall back to Classic dark.
const ColorsContext = createContext<ThemeColors>(paletteFor('classic', 'dark'));

export function ColorsProvider({
  theme,
  scheme,
  children,
}: {
  theme: ThemeName;
  scheme: ColorScheme;
  children: ReactNode;
}) {
  return <ColorsContext.Provider value={paletteFor(theme, scheme)}>{children}</ColorsContext.Provider>;
}

export function useColors(): ThemeColors {
  return useContext(ColorsContext);
}
