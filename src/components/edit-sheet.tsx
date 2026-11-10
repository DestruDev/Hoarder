import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack, useNavigation, useRouter } from 'expo-router';
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, type ReactNode } from 'react';
import { Animated, Easing, Keyboard, PanResponder, Platform, Pressable, useWindowDimensions, View } from 'react-native';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/themed';
import { useColors } from '@/components/theme-colors';

export type EditSheetHandle = {
  // Slides the sheet away, then runs afterClose (default: router.back()).
  dismiss: (afterClose?: () => void) => void;
  snapBack: () => void;
};

type EditSheetProps = {
  title?: string;
  closeLabel?: string;
  // The ✓ button. The screen decides when to dismiss (via the handle).
  onSave: () => void;
  saveDisabled: boolean;
  // Dragged down past halfway. Return true to let the sheet close, false to snap
  // it back (e.g. the form has an error to show).
  onDragDismiss: () => boolean;
  children: ReactNode;
};

// Bottom sheet used by the edit screens (route options: transparentModal, no
// header). Drags down to close; the backdrop dims with the sheet's position.
export const EditSheet = forwardRef<EditSheetHandle, EditSheetProps>(function EditSheet(
  { title = 'Edit', closeLabel = 'Close edit', onSave, saveDisabled, onDragDismiss, children },
  ref,
) {
  const colors = useColors();
  const router = useRouter();
  const navigation = useNavigation();
  const { height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const closing = useRef(false);
  const translateY = useRef(new Animated.Value(windowHeight)).current;
  const currentY = useRef(windowHeight);
  const dragOrigin = useRef(0);
  const dragVelocity = useRef(0);
  const sheetHeight = Math.round(windowHeight * 0.9);

  const animateSheetTo = useCallback(
    (toValue: number, onEnd?: (finished: boolean) => void) => {
      const velocity = dragVelocity.current;
      dragVelocity.current = 0;
      Animated.spring(translateY, {
        toValue,
        velocity: velocity * 1000,
        tension: 72,
        friction: 11,
        overshootClamping: true,
        restDisplacementThreshold: 1,
        restSpeedThreshold: 1,
        useNativeDriver: false,
      }).start(({ finished }) => {
        onEnd?.(finished);
      });
    },
    [translateY],
  );

  const dismiss = useCallback(
    (afterClose?: () => void) => {
      if (closing.current) {
        return;
      }

      closing.current = true;
      requestAnimationFrame(() => {
        Keyboard.dismiss();
      });
      animateSheetTo(windowHeight, (finished) => {
        if (finished && afterClose) {
          afterClose();
        } else if (finished) {
          router.back();
        } else {
          closing.current = false;
        }
      });
    },
    [animateSheetTo, router, windowHeight],
  );

  const snapBack = useCallback(() => {
    animateSheetTo(0);
  }, [animateSheetTo]);

  useImperativeHandle(ref, () => ({ dismiss, snapBack }), [dismiss, snapBack]);

  // The pan responder is created once, so it reads the latest callbacks via refs.
  const latest = useRef({ snapBack, dismiss, onDragDismiss, sheetHeight });
  latest.current = { snapBack, dismiss, onDragDismiss, sheetHeight };

  function settleFromDrag(velocityY: number) {
    dragVelocity.current = velocityY;
    const projectedY = currentY.current + velocityY * 220;
    const { snapBack: back, dismiss: close, onDragDismiss: shouldClose, sheetHeight: height } = latest.current;
    if (projectedY > height / 2 && shouldClose()) {
      close();
    } else {
      back();
    }
  }

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) =>
        gesture.dy > 4 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
      onPanResponderGrant: () => {
        translateY.stopAnimation((value) => {
          dragOrigin.current = value;
          currentY.current = value;
        });
      },
      onPanResponderMove: (_, gesture) => {
        translateY.setValue(Math.max(0, dragOrigin.current + gesture.dy));
      },
      onPanResponderRelease: (_, gesture) => {
        translateY.stopAnimation((value) => {
          currentY.current = value;
          settleFromDrag(gesture.vy);
        });
      },
      onPanResponderTerminate: (_, gesture) => {
        translateY.stopAnimation((value) => {
          currentY.current = value;
          settleFromDrag(gesture.vy);
        });
      },
    }),
  ).current;

  useEffect(() => {
    const listener = translateY.addListener(({ value }) => {
      currentY.current = value;
    });

    return () => {
      translateY.removeListener(listener);
    };
  }, [translateY]);

  useEffect(() => {
    Animated.timing(translateY, {
      toValue: 0,
      duration: 420,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [translateY]);

  // Back button / gesture: slide out first, then leave.
  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', (event) => {
      if (closing.current) {
        return;
      }

      event.preventDefault();
      dismiss(() => navigation.dispatch(event.data.action));
    });

    return unsubscribe;
  }, [dismiss, navigation]);

  return (
    <View style={{ flex: 1, justifyContent: 'flex-end' }}>
      <Stack.Screen
        options={{
          title,
          presentation: 'transparentModal',
          animation: 'none',
          headerShown: false,
          contentStyle: { backgroundColor: 'transparent' },
        }}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={closeLabel}
        onPress={() => dismiss()}
        style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}>
        <Animated.View
          style={{
            flex: 1,
            backgroundColor: colors.overlay,
            opacity: translateY.interpolate({
              inputRange: [0, sheetHeight],
              outputRange: [1, 0],
              extrapolate: 'clamp',
            }),
          }}
        />
      </Pressable>
      <Animated.View style={{ transform: [{ translateY }] }}>
        <View
          style={{
            height: sheetHeight,
            backgroundColor: colors.background,
            borderColor: colors.border,
            borderWidth: 1,
            borderBottomWidth: 0,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            overflow: 'hidden',
            // Landscape: keep content clear of the notch. iOS shows this sheet as a
            // native modal outside the app's padded root (app/_layout.tsx);
            // Android draws it inside, already padded.
            paddingLeft: Platform.OS === 'ios' ? insets.left : 0,
            paddingRight: Platform.OS === 'ios' ? insets.right : 0,
          }}>
          <View {...panResponder.panHandlers}>
            <EditHeader title={title} onSave={onSave} disabled={saveDisabled} />
          </View>
          {children}
        </View>
      </Animated.View>
    </View>
  );
});

function EditHeader({
  title,
  onSave,
  disabled,
}: {
  title: string;
  onSave: () => void;
  disabled: boolean;
}) {
  const colors = useColors();
  const scale = useRef(new Animated.Value(1)).current;
  const popping = useRef(false);

  function handlePress() {
    if (disabled || popping.current) {
      return;
    }

    popping.current = true;
    Animated.sequence([
      Animated.timing(scale, {
        toValue: 1.22,
        duration: 90,
        useNativeDriver: true,
      }),
      Animated.spring(scale, {
        toValue: 1,
        friction: 5,
        tension: 160,
        useNativeDriver: true,
      }),
    ]).start(() => {
      popping.current = false;
    });
    onSave();
  }

  return (
    <View style={{ backgroundColor: colors.background, paddingTop: 8 }}>
      <View
        style={{
          alignItems: 'center',
          paddingBottom: 8,
        }}>
        <View
          style={{
            width: 36,
            height: 4,
            borderRadius: 2,
            backgroundColor: colors.border,
          }}
        />
      </View>
      <View style={{ height: 48, justifyContent: 'center' }}>
        <Text
          style={{
            textAlign: 'center',
            fontSize: 17,
            fontWeight: '600',
            marginHorizontal: 56,
          }}>
          {title}
        </Text>
        <Pressable
          onPress={handlePress}
          disabled={disabled}
          hitSlop={8}
          accessibilityLabel="Save"
          style={{
            position: 'absolute',
            right: 16,
            top: 0,
            bottom: 0,
            justifyContent: 'center',
          }}>
          <Animated.View
            style={{
              width: 40,
              height: 40,
              borderRadius: 20,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colors.text,
              opacity: disabled ? 0.5 : 1,
              transform: [{ scale }],
            }}>
            <Ionicons name="checkmark" size={26} color={colors.background} />
          </Animated.View>
        </Pressable>
      </View>
    </View>
  );
}
