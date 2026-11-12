import Ionicons from '@expo/vector-icons/Ionicons';
import { Children, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, LayoutAnimation, Pressable, View } from 'react-native';

import { Text } from '@/components/themed';
import { useColors } from '@/components/theme-colors';

// Building blocks of the filter sheet: sections, options, grid and chips.

export function selectionSummary(selected: number, total: number): string {
  if (selected === total) {
    return 'All';
  }

  return selected === 0 ? 'None' : `${selected} of ${total}`;
}

export function SheetSection({
  title,
  summary,
  children,
}: {
  title: string;
  summary: string;
  children: ReactNode;
}) {
  const colors = useColors();
  const [collapsed, setCollapsed] = useState(false);
  const rotation = useRef(new Animated.Value(0)).current;

  function toggle() {
    const next = !collapsed;
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    Animated.timing(rotation, {
      toValue: next ? 1 : 0,
      duration: 200,
      useNativeDriver: true,
    }).start();
    setCollapsed(next);
  }

  return (
    <View style={{ gap: 10, marginTop: 14 }}>
      <Pressable
        onPress={toggle}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={`${collapsed ? 'Expand' : 'Collapse'} ${title}`}
        accessibilityState={{ expanded: !collapsed }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text style={{ flex: 1, color: colors.textMuted, fontWeight: '600' }}>{title}</Text>
        {collapsed ? <Text style={{ color: colors.textMuted }}>{summary}</Text> : null}
        <Animated.View
          style={{
            transform: [
              {
                rotate: rotation.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-90deg'] }),
              },
            ],
          }}>
          <Ionicons name="chevron-down" size={18} color={colors.textMuted} />
        </Animated.View>
      </Pressable>
      {collapsed ? null : children}
    </View>
  );
}

export function SheetOption({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const colors = useColors();
  return (
    <Pressable
      onPress={onPress}
      style={{
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: selected ? colors.searchBarBackground : colors.background,
        borderColor: selected ? colors.text : colors.border,
        borderWidth: 1,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 12,
      }}>
      <Text style={{ flex: 1 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
        {label}
      </Text>
      {selected ? <Ionicons name="checkmark" size={20} color={colors.text} /> : null}
    </Pressable>
  );
}

export function SheetGrid({ children }: { children: ReactNode }) {
  const items = Children.toArray(children);
  const rows: ReactNode[][] = [];

  for (let index = 0; index < items.length; index += 2) {
    rows.push(items.slice(index, index + 2));
  }

  return (
    <View style={{ gap: 10 }}>
      {rows.map((row, index) => (
        <View key={index} style={{ flexDirection: 'row', gap: 10 }}>
          {row}
          {row.length === 1 ? <View style={{ flex: 1 }} /> : null}
        </View>
      ))}
    </View>
  );
}

export function ResetButton({ dimmed, onPress }: { dimmed: boolean; onPress: () => void }) {
  const colors = useColors();
  const scale = useRef(new Animated.Value(1)).current;
  const spin = useRef(new Animated.Value(0)).current;

  function animateScale(toValue: number) {
    Animated.spring(scale, { toValue, friction: 5, tension: 300, useNativeDriver: true }).start();
  }

  function handlePress() {
    spin.setValue(0);
    Animated.timing(spin, {
      toValue: 1,
      duration: 450,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
    onPress();
  }

  return (
    <Pressable
      onPress={handlePress}
      onPressIn={() => animateScale(0.9)}
      onPressOut={() => animateScale(1)}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel="Reset filters">
      <Animated.View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          backgroundColor: colors.searchBarBackground,
          borderColor: colors.border,
          borderWidth: 1,
          borderRadius: 16,
          paddingHorizontal: 12,
          paddingVertical: 6,
          opacity: dimmed ? 0.4 : 1,
          transform: [{ scale }],
        }}>
        <Animated.View
          style={{
            transform: [
              { rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-360deg'] }) },
            ],
          }}>
          <Ionicons name="refresh" size={16} color={colors.text} />
        </Animated.View>
        <Text style={{ fontWeight: '600' }}>Reset</Text>
      </Animated.View>
    </Pressable>
  );
}

export function SortChip({
  icon,
  iconAfter = false,
  label,
  accessibilityLabel,
  onPress,
}: {
  icon: 'arrow-up' | 'arrow-down' | 'chevron-down';
  iconAfter?: boolean;
  label: string;
  accessibilityLabel: string;
  onPress: () => void;
}) {
  const colors = useColors();
  const iconNode = <Ionicons name={icon} size={16} color={colors.text} />;

  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: colors.searchBarBackground,
        borderColor: colors.border,
        borderWidth: 1,
        borderRadius: 16,
        paddingHorizontal: 12,
        paddingVertical: 6,
      }}>
      {iconAfter ? null : iconNode}
      <Text>{label}</Text>
      {iconAfter ? iconNode : null}
    </Pressable>
  );
}
