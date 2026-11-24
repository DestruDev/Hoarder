import { Image } from 'expo-image';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/themed';
import { useColors } from '@/components/theme-colors';
import { measureImage, PROFILE_PHOTOS, uploadProfilePhoto, type ProfilePhotoKind } from '@/lib/avatar';
import { clampOffset, clampZoom, coverScale, cropRect, type Size } from '@/lib/avatar-crop';

// Profile picture or banner crop: the photo behind a window (a circle for the
// picture, a wide 3:1 strip for the banner, picked by the `kind` param). Drag to
// move, pinch to zoom; the photo always covers the window. Choose crops exactly
// what's in the window (math in lib/avatar-crop.ts) and uploads it.
export default function CropAvatarScreen() {
  const colors = useColors();
  const router = useRouter();
  const safeArea = useSafeAreaInsets();
  // iOS shows this as a native full-screen modal outside the app's padded root
  // (app/_layout.tsx), so it pads for the notch itself; Android draws it inside.
  const insets = Platform.OS === 'ios' ? safeArea : { ...safeArea, left: 0, right: 0 };
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const params = useLocalSearchParams<{ uri: string; kind?: string }>();
  const uri = params.uri;
  const kind: ProfilePhotoKind = params.kind === 'banner' ? 'banner' : 'avatar';
  const banner = kind === 'banner';
  // The window fits the screen either way up: in landscape, height is the limit
  // (minus the top bar, the hint below and some breathing room).
  const availableWidth = windowWidth - insets.left - insets.right - 32;
  const availableHeight = windowHeight - insets.top - insets.bottom - 140;
  const side = Math.max(160, Math.min(availableWidth, availableHeight, 380));
  const aspect = PROFILE_PHOTOS[kind].width / PROFILE_PHOTOS[kind].height;
  const bannerWidth = Math.max(240, Math.min(availableWidth, availableHeight * aspect, 720));
  const viewport = useMemo(
    () =>
      banner
        ? { width: bannerWidth, height: Math.round(bannerWidth / aspect) }
        : { width: side, height: side },
    [aspect, banner, bannerWidth, side],
  );

  const [size, setSize] = useState<Size | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const zoom = useSharedValue(1);
  const savedZoom = useSharedValue(1);
  const offsetX = useSharedValue(0);
  const offsetY = useSharedValue(0);
  const savedX = useSharedValue(0);
  const savedY = useSharedValue(0);

  useEffect(() => {
    let cancelled = false;
    measureImage(uri)
      .then((measured) => {
        if (!cancelled) {
          setSize(measured);
        }
      })
      .catch((measureError: unknown) => {
        if (!cancelled) {
          setError(measureError instanceof Error ? measureError.message : "Couldn't open that photo.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [uri]);

  const gesture = useMemo(() => {
    const image = size ?? { width: 1, height: 1 };
    const pan = Gesture.Pan()
      .onStart(() => {
        savedX.value = offsetX.value;
        savedY.value = offsetY.value;
      })
      .onUpdate((event) => {
        const next = clampOffset(
          { x: savedX.value + event.translationX, y: savedY.value + event.translationY },
          image,
          viewport,
          zoom.value,
        );
        offsetX.value = next.x;
        offsetY.value = next.y;
      });
    const pinch = Gesture.Pinch()
      .onStart(() => {
        savedZoom.value = zoom.value;
      })
      .onUpdate((event) => {
        zoom.value = clampZoom(savedZoom.value * event.scale);
        // Zooming out can expose an edge; pull the photo back over the circle.
        const next = clampOffset({ x: offsetX.value, y: offsetY.value }, image, viewport, zoom.value);
        offsetX.value = next.x;
        offsetY.value = next.y;
      });
    return Gesture.Simultaneous(pan, pinch);
  }, [offsetX, offsetY, savedX, savedY, savedZoom, size, viewport, zoom]);

  const imageStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: offsetX.value }, { translateY: offsetY.value }, { scale: zoom.value }],
  }));

  async function choose() {
    if (!size || busy) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await uploadProfilePhoto(kind, uri, cropRect(size, viewport, zoom.value, { x: offsetX.value, y: offsetY.value }));
      router.back();
    } catch (uploadError: unknown) {
      setError(uploadError instanceof Error ? uploadError.message : `Failed to upload ${PROFILE_PHOTOS[kind].noun}`);
      setBusy(false);
    }
  }

  // At zoom 1 the photo exactly covers the window.
  const scale = size ? coverScale(size, viewport) : 1;
  const displayWidth = (size?.width ?? 0) * scale;
  const displayHeight = (size?.height ?? 0) * scale;
  // Huge border around a hole = dimmed everywhere but the window.
  const ring = 2000;
  const radius = banner ? 0 : viewport.width / 2;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.background }}>
      <Stack.Screen options={{ headerShown: false, title: 'Move and Scale' }} />
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingTop: insets.top + 8,
          paddingLeft: 16 + insets.left,
          paddingRight: 16 + insets.right,
          paddingBottom: 8,
          zIndex: 1,
          backgroundColor: colors.background,
        }}>
        <Pressable onPress={() => router.back()} disabled={busy} hitSlop={8} accessibilityRole="button">
          <Text style={{ fontSize: 16 }}>Cancel</Text>
        </Pressable>
        <Text style={{ fontSize: 17, fontWeight: '600' }}>Move and Scale</Text>
        <Pressable
          onPress={choose}
          disabled={!size || busy}
          hitSlop={8}
          accessibilityRole="button"
          style={{ minWidth: 56, alignItems: 'flex-end', opacity: !size ? 0.5 : 1 }}>
          {busy ? (
            <ActivityIndicator color={colors.text} />
          ) : (
            <Text style={{ fontSize: 16, fontWeight: '600', color: colors.accent }}>Choose</Text>
          )}
        </Pressable>
      </View>

      <GestureDetector gesture={gesture}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
          {size ? (
            <View style={{ width: viewport.width, height: viewport.height }}>
              <Animated.View
                style={[
                  {
                    position: 'absolute',
                    left: (viewport.width - displayWidth) / 2,
                    top: (viewport.height - displayHeight) / 2,
                    width: displayWidth,
                    height: displayHeight,
                  },
                  imageStyle,
                ]}>
                <Image source={{ uri }} style={{ width: '100%', height: '100%' }} contentFit="fill" />
              </Animated.View>
              <View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  left: -ring,
                  top: -ring,
                  width: viewport.width + ring * 2,
                  height: viewport.height + ring * 2,
                  borderRadius: banner ? 0 : radius + ring,
                  borderWidth: ring,
                  borderColor: colors.overlay,
                }}
              />
              <View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  inset: 0,
                  borderRadius: radius,
                  borderWidth: 1,
                  borderColor: colors.border,
                }}
              />
            </View>
          ) : error ? null : (
            <ActivityIndicator color={colors.text} />
          )}
        </View>
      </GestureDetector>

      <View style={{ paddingBottom: insets.bottom + 16, paddingHorizontal: 16, gap: 6, alignItems: 'center' }}>
        {error ? <Text style={{ color: colors.danger, textAlign: 'center' }}>{error}</Text> : null}
        <Text style={{ color: colors.textMuted }}>Drag to move · Pinch to zoom</Text>
      </View>
    </GestureHandlerRootView>
  );
}
