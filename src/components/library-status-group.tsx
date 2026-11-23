import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Pressable, View } from 'react-native';

import { Text } from '@/components/themed';
import { useColors } from '@/components/theme-colors';

// Rows shown as soon as a section opens; the rest are added in batches after
// the open animation, so a 300+ title section opens instantly instead of
// building every row (and cover) before it can move.
const FIRST_BATCH = 24;
const BATCH = 40;

// A status section (In Progress, Completed, ...) that expands and collapses,
// used by your Library and by profile lists. Pass children as a function of
// `limit` to render rows progressively.
export function LibraryStatusGroup({
  title,
  count,
  open,
  canToggle,
  onToggle,
  children,
}: {
  title: string;
  count: number;
  open: boolean;
  canToggle: boolean;
  onToggle: () => void;
  children: ReactNode | ((limit: number) => ReactNode);
}) {
  const colors = useColors();
  const highlight = useRef(new Animated.Value(0)).current;
  // Start at the initial state so sections that mount open don't animate in.
  const progress = useRef(new Animated.Value(open ? 1 : 0)).current;
  const [shown, setShown] = useState(open);
  const [contentHeight, setContentHeight] = useState(0);
  const [limit, setLimit] = useState(FIRST_BATCH);

  useEffect(() => {
    // Collapsing drops back to the first batch right away: the header you just
    // tapped sits above those rows, so the ones removed are off screen, and the
    // close animation then only has to resize a short list instead of re-laying
    // out hundreds of rows every frame.
    if (!open) {
      setLimit(FIRST_BATCH);
      return;
    }
    if (!shown) {
      return;
    }
    if (limit >= count) {
      return;
    }
    // Wait out the open animation before the first batch, then one per frame.
    const timer = setTimeout(
      () => setLimit((current) => current + BATCH),
      limit === FIRST_BATCH ? 260 : 16,
    );
    return () => clearTimeout(timer);
  }, [count, limit, open, shown]);

  useEffect(() => {
    let cancelled = false;

    if (open) {
      setShown(true);
      if (contentHeight === 0) {
        return () => {
          cancelled = true;
        };
      }

      Animated.timing(progress, {
        toValue: 1,
        duration: 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start();
      return () => {
        cancelled = true;
      };
    }

    Animated.timing(progress, {
      toValue: 0,
      duration: 200,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: false,
    }).start(({ finished }) => {
      if (finished && !cancelled) {
        setShown(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [contentHeight, open, progress]);

  function flash() {
    if (!canToggle) {
      return;
    }

    highlight.stopAnimation();
    highlight.setValue(0);
    Animated.sequence([
      Animated.timing(highlight, {
        toValue: 1,
        duration: 50,
        useNativeDriver: true,
      }),
      Animated.timing(highlight, {
        toValue: 0,
        duration: 160,
        useNativeDriver: true,
      }),
    ]).start();
  }

  return (
    <View>
      <Pressable
        onPress={canToggle ? onToggle : undefined}
        onPressIn={flash}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: colors.searchBarBackground,
          borderColor: colors.border,
          borderWidth: 1,
          borderRadius: 10,
          paddingHorizontal: 14,
          paddingVertical: 12,
          overflow: 'hidden',
        }}>
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            backgroundColor: colors.text,
            opacity: highlight.interpolate({
              inputRange: [0, 1],
              outputRange: [0, 0.07],
            }),
          }}
        />
        <Text variant="headline" style={{ flex: 1 }}>
          {title}
        </Text>
        <Text variant="secondary" style={{ marginRight: 8 }}>
          {count}
        </Text>
        <Animated.View
          style={{
            transform: [
              {
                rotate: progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: ['0deg', '90deg'],
                }),
              },
            ],
          }}>
          <Ionicons name="chevron-forward" size={18} color={colors.text} />
        </Animated.View>
      </Pressable>

      {shown ? (
        <Animated.View
          style={{
            height: progress.interpolate({
              inputRange: [0, 1],
              outputRange: [0, Math.max(contentHeight, 1)],
            }),
            opacity: progress,
            overflow: 'hidden',
          }}>
          <View
            style={{ position: 'absolute', top: 0, right: 0, left: 0, paddingTop: 8 }}
            onLayout={(event) => {
              const nextHeight = Math.round(event.nativeEvent.layout.height);
              if (nextHeight > 0 && nextHeight !== contentHeight) {
                setContentHeight(nextHeight);
              }
            }}>
            {typeof children === 'function' ? children(limit) : children}
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}
