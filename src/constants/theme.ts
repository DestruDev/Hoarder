import { DarkTheme, DefaultTheme, type Theme } from '@react-navigation/native';

import type { ColorScheme, ThemeName } from '@/lib/db/types';

// Core tokens: build new screens from these. Every theme below fills in all of
// them for both dark and light mode.
const classicDark = {
  background: '#000000',
  surface: '#161616',
  text: '#ffffff',
  accent: '#4f8cff',
  // Text and icons drawn on an accent background (e.g. Follow buttons).
  onAccent: '#ffffff',
  border: '#333333',
  textMuted: '#aaaaaa',
  inputBackground: '#111111',
  searchBarBackground: '#2a2a2a',
  placeholder: '#888888',
  danger: '#ff4d4d',
  // Confirmation state, e.g. a button that just saved.
  success: '#2fa84f',
  overlay: 'rgba(0, 0, 0, 0.6)',
  // Badges drawn on top of cover art, so they stay the same in every theme.
  imageBadgeBackground: 'rgba(0, 0, 0, 0.55)',
  imageBadgeIcon: '#ffffff',
};

export type ThemeColors = typeof classicDark;

const IMAGE_BADGES = {
  imageBadgeBackground: classicDark.imageBadgeBackground,
  imageBadgeIcon: classicDark.imageBadgeIcon,
};

const classicLight: ThemeColors = {
  background: '#ffffff',
  surface: '#f2f2f5',
  text: '#111111',
  accent: '#2f6fe0',
  onAccent: '#ffffff',
  border: '#d4d4d8',
  textMuted: '#666666',
  inputBackground: '#f7f7f8',
  searchBarBackground: '#ececef',
  placeholder: '#8a8a8a',
  danger: '#d92d2d',
  success: '#23863d',
  overlay: 'rgba(0, 0, 0, 0.4)',
  ...IMAGE_BADGES,
};

// Deep navy with a periwinkle accent.
const midnight: Record<ColorScheme, ThemeColors> = {
  dark: {
    background: '#0b1020',
    surface: '#141b2e',
    text: '#e8ecf8',
    accent: '#6c8cff',
    onAccent: '#ffffff',
    border: '#26304a',
    textMuted: '#9aa6c4',
    inputBackground: '#0f1628',
    searchBarBackground: '#1c2540',
    placeholder: '#7380a3',
    danger: '#ff5c6c',
    success: '#3ccf7a',
    overlay: 'rgba(3, 6, 15, 0.65)',
    ...IMAGE_BADGES,
  },
  light: {
    background: '#f5f7fc',
    surface: '#e8edf8',
    text: '#121a2e',
    accent: '#3554d1',
    onAccent: '#ffffff',
    border: '#cdd5e8',
    textMuted: '#5a6685',
    inputBackground: '#eef2fa',
    searchBarBackground: '#e2e8f5',
    placeholder: '#8590ad',
    danger: '#d42f43',
    success: '#1f8f52',
    overlay: 'rgba(10, 16, 35, 0.4)',
    ...IMAGE_BADGES,
  },
};

// Green-gray with a leaf-green accent.
const forest: Record<ColorScheme, ThemeColors> = {
  dark: {
    background: '#0c120f',
    surface: '#151f19',
    text: '#e9f2ec',
    accent: '#4fbf7f',
    onAccent: '#06140c',
    border: '#263a2e',
    textMuted: '#9db3a5',
    inputBackground: '#101913',
    searchBarBackground: '#1c2a22',
    placeholder: '#75907f',
    danger: '#ff5f57',
    success: '#5fd18f',
    overlay: 'rgba(4, 8, 6, 0.65)',
    ...IMAGE_BADGES,
  },
  light: {
    background: '#f6f9f6',
    surface: '#e9f1eb',
    text: '#14211a',
    accent: '#2d8a57',
    onAccent: '#ffffff',
    border: '#cddcd2',
    textMuted: '#5b7064',
    inputBackground: '#eef4ef',
    searchBarBackground: '#e1ebe4',
    placeholder: '#87988d',
    danger: '#cf3a32',
    success: '#22804a',
    overlay: 'rgba(12, 24, 16, 0.4)',
    ...IMAGE_BADGES,
  },
};

// Plum-tinted neutrals with a cherry-blossom pink accent.
const sakura: Record<ColorScheme, ThemeColors> = {
  dark: {
    background: '#140d11',
    surface: '#21151b',
    text: '#f8eaf0',
    accent: '#ff7aa8',
    onAccent: '#2a0714',
    border: '#3a2530',
    textMuted: '#c3a3b2',
    inputBackground: '#1a1116',
    searchBarBackground: '#2b1b23',
    placeholder: '#9b7d8b',
    danger: '#ff5a5a',
    success: '#4ccf8a',
    overlay: 'rgba(10, 4, 7, 0.65)',
    ...IMAGE_BADGES,
  },
  light: {
    background: '#fff8fa',
    surface: '#fbe9f0',
    text: '#2a1520',
    accent: '#d6457a',
    onAccent: '#ffffff',
    border: '#f0cfdc',
    textMuted: '#8a6474',
    inputBackground: '#fdf0f5',
    searchBarBackground: '#f8e1ea',
    placeholder: '#b08f9d',
    danger: '#cc2f3b',
    success: '#24864a',
    overlay: 'rgba(40, 10, 24, 0.4)',
    ...IMAGE_BADGES,
  },
};

// Warm browns with an orange accent.
const ember: Record<ColorScheme, ThemeColors> = {
  dark: {
    background: '#130e0a',
    surface: '#201812',
    text: '#f7ece4',
    accent: '#ff8a3d',
    onAccent: '#2a1203',
    border: '#3a2b20',
    textMuted: '#bfa796',
    inputBackground: '#1a130e',
    searchBarBackground: '#2b2018',
    placeholder: '#977e6c',
    danger: '#ff5555',
    success: '#57c97f',
    overlay: 'rgba(10, 6, 3, 0.65)',
    ...IMAGE_BADGES,
  },
  light: {
    background: '#fffaf5',
    surface: '#f8ece1',
    text: '#2b1a0e',
    accent: '#d4621b',
    onAccent: '#ffffff',
    border: '#ecd7c5',
    textMuted: '#84695a',
    inputBackground: '#fcf3eb',
    searchBarBackground: '#f5e6d8',
    placeholder: '#ad9483',
    danger: '#c9302c',
    success: '#23864a',
    overlay: 'rgba(40, 20, 5, 0.4)',
    ...IMAGE_BADGES,
  },
};

// Violet-tinted neutrals with a purple accent.
const grape: Record<ColorScheme, ThemeColors> = {
  dark: {
    background: '#100c18',
    surface: '#1a1426',
    text: '#efeaf8',
    accent: '#a77bff',
    onAccent: '#1a0b33',
    border: '#2f2542',
    textMuted: '#ab9fc4',
    inputBackground: '#150f20',
    searchBarBackground: '#241c35',
    placeholder: '#8478a0',
    danger: '#ff5c70',
    success: '#4fcf8a',
    overlay: 'rgba(6, 3, 12, 0.65)',
    ...IMAGE_BADGES,
  },
  light: {
    background: '#faf8ff',
    surface: '#efe9fb',
    text: '#1d1430',
    accent: '#7044d6',
    onAccent: '#ffffff',
    border: '#dcd2f0',
    textMuted: '#6c6085',
    inputBackground: '#f4f0fc',
    searchBarBackground: '#ebe4f8',
    placeholder: '#9a8fb3',
    danger: '#cf2f45',
    success: '#23864a',
    overlay: 'rgba(20, 10, 40, 0.4)',
    ...IMAGE_BADGES,
  },
};

const THEME_PALETTES: Record<ThemeName, Record<ColorScheme, ThemeColors>> = {
  classic: { dark: classicDark, light: classicLight },
  midnight,
  forest,
  sakura,
  ember,
  grape,
};

export const THEME_LABELS: Record<ThemeName, string> = {
  classic: 'Classic',
  midnight: 'Midnight',
  forest: 'Forest',
  sakura: 'Sakura',
  ember: 'Ember',
  grape: 'Grape',
};

export function paletteFor(theme: ThemeName, scheme: ColorScheme): ThemeColors {
  return THEME_PALETTES[theme][scheme];
}

export function navigationThemeFor(theme: ThemeName, scheme: ColorScheme): Theme {
  const colors = paletteFor(theme, scheme);
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;

  return {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.text,
      background: colors.background,
      card: colors.background,
      text: colors.text,
      border: colors.border,
      notification: colors.text,
    },
  };
}
