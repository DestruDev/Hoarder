import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { View } from 'react-native';

import { useColors } from '@/components/theme-colors';

type ProfileAvatarProps = {
  uri: string | null;
  size?: number;
  // A ring of the page's background around the picture, this thick, to set it
  // off where it overlaps a banner. Adds to the size.
  ring?: number;
};

export function ProfileAvatar({ uri, size = 32, ring = 0 }: ProfileAvatarProps) {
  const colors = useColors();

  const picture = (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.border,
      }}>
      {uri ? (
        <Image source={{ uri }} style={{ width: size, height: size }} />
      ) : (
        <Ionicons name="person" size={size * 0.6} color={colors.text} />
      )}
    </View>
  );

  if (ring <= 0) {
    return picture;
  }
  return (
    <View style={{ padding: ring, borderRadius: size / 2 + ring, backgroundColor: colors.background }}>
      {picture}
    </View>
  );
}
