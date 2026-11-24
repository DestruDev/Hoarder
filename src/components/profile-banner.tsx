import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Modal, Pressable, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useColors } from '@/components/theme-colors';

// How far the profile picture rises into the banner's bottom edge, and the ring
// around it there.
export const BANNER_AVATAR_OVERLAP = 32;
export const BANNER_AVATAR_RING = 3;

// Wide photo across the top of a profile, edge to edge (it cancels the page's
// side and top padding). 3:1 like the crop, but capped in height so it doesn't
// take over the screen in landscape; there the photo is cropped to fit.
// Tapping it shows the whole photo full screen. Nothing shows without one.
// Yours is set in Edit Profile.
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
  const [viewing, setViewing] = useState(false);

  if (!uri) {
    return null;
  }

  return (
    <>
      <Pressable
        onPress={() => setViewing(true)}
        accessibilityRole="imagebutton"
        accessibilityLabel="View banner"
        style={{
          marginHorizontal: -pagePadding,
          marginTop: -pagePadding,
          height: Math.min(180, Math.round(width / 3)),
          backgroundColor: colors.surface,
        }}>
        <Image source={{ uri }} style={{ width: '100%', height: '100%' }} contentFit="cover" transition={150} />
      </Pressable>
      <BannerViewer uri={uri} visible={viewing} onClose={() => setViewing(false)} />
    </>
  );
}

// The whole banner, fitted to the screen over a dimmed backdrop. Tap anywhere
// (or back on Android) to close.
function BannerViewer({ uri, visible, onClose }: { uri: string; visible: boolean; onClose: () => void }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      supportedOrientations={['portrait', 'landscape']}
      onRequestClose={onClose}>
      <Pressable
        onPress={onClose}
        accessibilityLabel="Close banner"
        style={{ flex: 1, backgroundColor: colors.background, justifyContent: 'center' }}>
        <View
          style={{
            flex: 1,
            marginTop: insets.top,
            marginBottom: insets.bottom,
            marginLeft: insets.left,
            marginRight: insets.right,
          }}>
          <Image source={{ uri }} style={{ flex: 1 }} contentFit="contain" />
        </View>
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: insets.top + 8,
            right: insets.right + 12,
            width: 34,
            height: 34,
            borderRadius: 17,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.surface,
          }}>
          <Ionicons name="close" size={20} color={colors.text} />
        </View>
      </Pressable>
    </Modal>
  );
}
