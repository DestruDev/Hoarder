import { Image } from 'expo-image';
import { useWindowDimensions, View } from 'react-native';

import { useColors } from '@/components/theme-colors';

// How far the profile picture rises into the banner's bottom edge, and the ring
// around it there.
export const BANNER_AVATAR_OVERLAP = 32;
export const BANNER_AVATAR_RING = 3;

// Wide photo across the top of a profile, edge to edge (it cancels the page's
// side and top padding). 3:1 like the crop, but capped in height so it doesn't
// take over the screen in landscape; there the photo is cropped to fit.
// Nothing shows without one. Yours is set in Edit Profile.
export function ProfileBanner({
  uri,
  pagePadding = 16,
}: {
  uri: string | null;
  // The page's padding, cancelled so the banner runs to the edges.
  pagePadding?: number;
}) {
  const colors = useColors();
  const { width } = useWindowDimensions();

  if (!uri) {
    return null;
  }

  return (
    <View
      style={{
        marginHorizontal: -pagePadding,
        marginTop: -pagePadding,
        height: Math.min(180, Math.round(width / 3)),
        backgroundColor: colors.surface,
      }}>
      <Image source={{ uri }} style={{ width: '100%', height: '100%' }} contentFit="cover" transition={150} />
    </View>
  );
}
