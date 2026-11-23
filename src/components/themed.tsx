import type { Ref } from 'react';

import {
  ScrollView,
  Text as RNText,
  TextInput as RNTextInput,
  View,
  type ScrollViewProps,
  type TextInputProps,
  type TextProps,
  type ViewProps,
} from 'react-native';

import { useColors } from '@/components/theme-colors';
import { TYPE, type TextVariant } from '@/constants/typography';

export function Screen({ style, ...props }: ViewProps) {
  const colors = useColors();
  return <View style={[{ flex: 1, backgroundColor: colors.background }, style]} {...props} />;
}

// variant picks a style from the type scale; secondary and caption text is
// muted by default. An explicit style still wins.
export function Text({ style, variant, ...props }: TextProps & { variant?: TextVariant }) {
  const colors = useColors();
  const muted = variant === 'secondary' || variant === 'caption';
  return (
    <RNText
      style={[{ color: muted ? colors.textMuted : colors.text }, variant ? TYPE[variant] : null, style]}
      {...props}
    />
  );
}

export function TextInput({ style, placeholderTextColor, ...props }: TextInputProps) {
  const colors = useColors();
  return (
    <RNTextInput
      placeholderTextColor={placeholderTextColor ?? colors.placeholder}
      style={[
        {
          color: colors.text,
          backgroundColor: colors.inputBackground,
          borderColor: colors.border,
          borderWidth: 1,
          padding: 8,
        },
        style,
      ]}
      {...props}
    />
  );
}

export function ScreenScrollView({
  style,
  contentContainerStyle,
  ref,
  ...props
}: ScrollViewProps & { ref?: Ref<ScrollView> }) {
  const colors = useColors();
  return (
    <ScrollView
      ref={ref}
      style={[{ flex: 1, backgroundColor: colors.background }, style]}
      contentContainerStyle={contentContainerStyle}
      {...props}
    />
  );
}
