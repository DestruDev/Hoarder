import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, type ComponentProps } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/themed';
import { useColors } from '@/components/theme-colors';
import type { AvatarSource } from '@/lib/avatar';

type IconName = ComponentProps<typeof Ionicons>['name'];

// Bottom menu for your avatar or banner: choose from photos, take one, or remove it. (A
// custom menu rather than Alert, which allows only three buttons on Android.)
//
// The chosen action runs only after the menu has finished closing: iOS silently
// refuses to present the photo picker or camera while another modal is still
// on screen or animating away.
export function AvatarMenu({
  visible,
  title = 'Profile Picture',
  hasAvatar,
  onPick,
  onRemove,
  onClose,
}: {
  visible: boolean;
  title?: string;
  // Whether there's a photo to remove.
  hasAvatar: boolean;
  onPick: (source: AvatarSource) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const pending = useRef<(() => void) | null>(null);
  const fallback = useRef<ReturnType<typeof setTimeout> | null>(null);

  function runPending() {
    if (fallback.current) {
      clearTimeout(fallback.current);
      fallback.current = null;
    }
    const action = pending.current;
    pending.current = null;
    action?.();
  }

  // Close first, act once the modal is gone (onDismiss), with a timer in case
  // onDismiss doesn't fire on this platform.
  function choose(action: () => void) {
    pending.current = action;
    onClose();
    fallback.current = setTimeout(runPending, 500);
  }

  useEffect(
    () => () => {
      if (fallback.current) {
        clearTimeout(fallback.current);
      }
    },
    [],
  );

  function Option({ icon, label, danger, onPress }: { icon: IconName; label: string; danger?: boolean; onPress: () => void }) {
    const color = danger ? colors.danger : colors.text;
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          paddingHorizontal: 16,
          paddingVertical: 14,
          backgroundColor: pressed ? colors.searchBarBackground : 'transparent',
        })}>
        <Ionicons name={icon} size={22} color={color} />
        <Text style={{ color, fontSize: 16 }}>{label}</Text>
      </Pressable>
    );
  }

  return (
    <Modal supportedOrientations={['portrait', 'landscape']} visible={visible} transparent animationType="fade" onRequestClose={onClose} onDismiss={runPending}>
      <Pressable
        onPress={onClose}
        accessibilityLabel="Close"
        style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' }}>
        {/* Swallow taps on the panel so they don't close the menu. */}
        <Pressable
          onPress={() => undefined}
          style={{
            backgroundColor: colors.surface,
            borderTopLeftRadius: 20,
            borderTopRightRadius: 20,
            paddingTop: 8,
            paddingBottom: insets.bottom + 8,
            paddingLeft: insets.left,
            paddingRight: insets.right,
          }}>
          <Text style={{ textAlign: 'center', fontWeight: '600', paddingVertical: 10 }}>{title}</Text>
          <View style={{ height: 1, backgroundColor: colors.border }} />
          <Option icon="images-outline" label="Choose from photos" onPress={() => choose(() => onPick('library'))} />
          <Option icon="camera-outline" label="Take photo" onPress={() => choose(() => onPick('camera'))} />
          {hasAvatar ? <Option icon="trash-outline" label="Remove photo" danger onPress={() => choose(onRemove)} /> : null}
          <Option icon="close" label="Cancel" onPress={onClose} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}
