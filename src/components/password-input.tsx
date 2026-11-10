import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, View, type TextInputProps } from 'react-native';

import { TextInput } from '@/components/themed';
import { useColors } from '@/components/theme-colors';

// A password field with its own show/hide button. Each field toggles on its
// own, so revealing one doesn't reveal the others.
export function PasswordInput({ style, ...props }: Omit<TextInputProps, 'secureTextEntry'>) {
  const colors = useColors();
  const [visible, setVisible] = useState(false);

  return (
    <View style={{ justifyContent: 'center' }}>
      <TextInput
        {...props}
        secureTextEntry={!visible}
        autoCapitalize="none"
        autoCorrect={false}
        style={[{ paddingRight: 44 }, style]}
      />
      <Pressable
        onPress={() => setVisible((shown) => !shown)}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={visible ? 'Hide password' : 'Show password'}
        style={{
          position: 'absolute',
          right: 0,
          top: 0,
          bottom: 0,
          width: 44,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <Ionicons name={visible ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.textMuted} />
      </Pressable>
    </View>
  );
}
