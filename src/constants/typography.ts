import type { TextStyle } from 'react-native';

// The app's type scale. Use these through <Text variant="..."> instead of
// typing font sizes by hand, so screens stay consistent. Sizes still follow the
// phone's text size setting.
//
//   display    big standalone numbers and the sign-in title
//   heading    section headers on a screen: "Top TV", "Favorites", "Stats"
//   headline   sheet and modal titles, small group headers
//   itemTitle  a media title in a row, card or feed entry
//   body       regular text (also the default with no variant)
//   secondary  supporting text: counts, progress, dates, media type
//   caption    the smallest labels
export const TYPE = {
  display: { fontSize: 34, fontWeight: '700' },
  heading: { fontSize: 20, fontWeight: '700' },
  headline: { fontSize: 17, fontWeight: '600' },
  itemTitle: { fontSize: 15, fontWeight: '600' },
  body: { fontSize: 14 },
  secondary: { fontSize: 13 },
  caption: { fontSize: 12 },
} satisfies Record<string, TextStyle>;

export type TextVariant = keyof typeof TYPE;
