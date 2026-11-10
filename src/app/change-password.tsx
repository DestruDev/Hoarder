import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, Pressable } from 'react-native';

import { useAuth } from '@/components/auth-provider';
import { PasswordInput } from '@/components/password-input';
import { ScreenScrollView, Text } from '@/components/themed';
import { useColors } from '@/components/theme-colors';

// Supabase's minimum_password_length (supabase/config.toml and the dashboard).
const MIN_PASSWORD_LENGTH = 6;

// Settings → Account → Change password.
export default function ChangePasswordScreen() {
  const colors = useColors();
  const router = useRouter();
  const { changePassword } = useAuth();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const tooShort = next.length > 0 && next.length < MIN_PASSWORD_LENGTH;
  const mismatch = confirm.length > 0 && confirm !== next;
  const canSave =
    !busy && current.length > 0 && next.length >= MIN_PASSWORD_LENGTH && confirm.length > 0 && !mismatch;

  async function handleSave() {
    if (!canSave) {
      return;
    }
    Keyboard.dismiss();
    setBusy(true);
    setError(null);
    const saveError = await changePassword(current, next);
    setBusy(false);
    if (saveError) {
      setError(saveError);
      return;
    }
    Alert.alert('Password changed', 'Use your new password the next time you sign in.');
    router.back();
  }

  return (
    <ScreenScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 10 }}>
      <Text style={{ color: colors.textMuted }}>Current password</Text>
      <PasswordInput
        value={current}
        onChangeText={(text) => {
          setCurrent(text);
          setError(null);
        }}
        editable={!busy}
        placeholder="Current password"
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="next"
      />

      <Text style={{ color: colors.textMuted, marginTop: 8 }}>New password</Text>
      <PasswordInput
        value={next}
        onChangeText={(text) => {
          setNext(text);
          setError(null);
        }}
        editable={!busy}
        placeholder="New password"
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="next"
      />
      <PasswordInput
        value={confirm}
        onChangeText={(text) => {
          setConfirm(text);
          setError(null);
        }}
        editable={!busy}
        placeholder="Confirm new password"
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="done"
        onSubmitEditing={handleSave}
        style={mismatch ? { borderColor: colors.danger } : undefined}
      />
      {mismatch ? (
        <Text style={{ color: colors.danger, fontSize: 13 }}>Passwords don&apos;t match.</Text>
      ) : (
        <Text style={{ color: tooShort ? colors.danger : colors.textMuted, fontSize: 13 }}>
          Passwords need at least {MIN_PASSWORD_LENGTH} characters.
        </Text>
      )}

      {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}

      <Pressable
        onPress={handleSave}
        disabled={!canSave}
        accessibilityRole="button"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          paddingVertical: 14,
          borderRadius: 10,
          backgroundColor: colors.accent,
          opacity: canSave ? 1 : 0.5,
          marginTop: 8,
        }}>
        {busy ? <ActivityIndicator color={colors.onAccent} /> : null}
        <Text style={{ color: colors.onAccent, fontWeight: '600' }}>{busy ? 'Saving…' : 'Change password'}</Text>
      </Pressable>

      <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 4 }}>
        Forgot your current password? Sign out and use &quot;Forgot password?&quot; on the sign-in screen.
      </Text>
    </ScreenScrollView>
  );
}
