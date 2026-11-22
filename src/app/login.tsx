import { Image } from 'expo-image';
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/components/auth-provider';
import { PasswordInput } from '@/components/password-input';
import { Screen, Text, TextInput } from '@/components/themed';
import { useColors } from '@/components/theme-colors';
import { MIN_PASSWORD_LENGTH } from '@/constants/auth';
import { isSupabaseConfigured } from '@/lib/supabase';

const LOGO = require('../../assets/images/splash-icon.png');

// reset_request: enter email, get a code. reset_verify: code + new password.
type Mode = 'sign_in' | 'sign_up' | 'reset_request' | 'reset_verify';

const SUBTITLES: Record<Mode, string> = {
  sign_in: 'Sign in to continue.',
  sign_up: 'Create an account.',
  reset_request: "Enter your account's email and we'll send you a code to reset your password.",
  reset_verify: 'Enter the code from the email and choose a new password.',
};

const SUBMIT_LABELS: Record<Mode, string> = {
  sign_in: 'Sign in',
  sign_up: 'Create account',
  reset_request: 'Send code',
  reset_verify: 'Change password',
};

export default function LoginScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { signIn, signUp, sendPasswordResetCode, verifyPasswordResetCode, setNewPassword, cancelPasswordReset } =
    useAuth();
  const [mode, setMode] = useState<Mode>('sign_in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [code, setCode] = useState('');
  // The reset code was accepted; only the new password is left to save.
  const [codeVerified, setCodeVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const hasEmail = email.trim().length > 0;
  const canSubmit =
    !busy &&
    (mode === 'reset_request'
      ? hasEmail
      : mode === 'reset_verify'
        ? (codeVerified || code.trim().length >= 6) && password.length >= MIN_PASSWORD_LENGTH && confirmPassword.length > 0
        : hasEmail && password.length >= MIN_PASSWORD_LENGTH && (mode !== 'sign_up' || confirmPassword.length > 0));
  // Choosing a password (sign-up or reset) asks for it twice.
  const choosingPassword = mode === 'sign_up' || mode === 'reset_verify';
  const passwordsDiffer = choosingPassword && confirmPassword.length > 0 && confirmPassword !== password;
  const resetting = mode === 'reset_request' || mode === 'reset_verify';

  async function handleSubmit() {
    if (!canSubmit) {
      return;
    }
    if (choosingPassword && confirmPassword !== password) {
      setError("Passwords don't match.");
      return;
    }

    setBusy(true);
    setError(null);
    setNotice(null);

    if (mode === 'reset_request') {
      const sendError = await sendPasswordResetCode(email);
      if (sendError) {
        setError(sendError);
      } else {
        // Supabase doesn't say whether the email has an account, so neither do we.
        setNotice(`If ${email.trim()} has an account, a code is on its way. It can take a minute.`);
        setPassword('');
        setConfirmPassword('');
        setCode('');
        setCodeVerified(false);
        setMode('reset_verify');
      }
    } else if (mode === 'reset_verify') {
      let resetError: string | null = null;
      if (!codeVerified) {
        resetError = await verifyPasswordResetCode(email, code);
        if (!resetError) {
          setCodeVerified(true);
        }
      }
      // Success signs you in and leaves this screen.
      if (!resetError) {
        resetError = await setNewPassword(password);
      }
      setError(resetError);
    } else if (mode === 'sign_in') {
      setError(await signIn(email, password));
    } else {
      const result = await signUp(email, password);
      setError(result.error);
      if (result.needsConfirmation) {
        setNotice('Check your email to confirm your account, then sign in.');
        setMode('sign_in');
      }
    }

    setBusy(false);
  }

  function goTo(next: Mode) {
    if (resetting && next === 'sign_in') {
      void cancelPasswordReset();
    }
    setMode(next);
    setPassword('');
    setConfirmPassword('');
    setCode('');
    setCodeVerified(false);
    setError(null);
    setNotice(null);
  }

  return (
    <Screen>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{
          flex: 1,
          justifyContent: 'center',
          paddingHorizontal: 24,
          paddingTop: insets.top,
          paddingBottom: insets.bottom,
          gap: 14,
        }}>
        <View style={{ gap: 6, marginBottom: 12 }}>
          {/* The image has some padding around the crate; pull it left so the
              crate lines up with the title. */}
          <Image source={LOGO} style={{ width: 80, height: 80, marginLeft: -9 }} />
          <Text style={{ fontSize: 34, fontWeight: '700' }}>Hoarder</Text>
          <Text style={{ color: colors.textMuted }}>
            {SUBTITLES[mode]}
          </Text>
        </View>

        {!isSupabaseConfigured ? (
          <Text style={{ color: colors.danger }}>
            Login is not configured. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_KEY to .env
            and restart Expo.
          </Text>
        ) : null}

        {mode !== 'reset_verify' ? (
        <TextInput
          value={email}
          onChangeText={setEmail}
          placeholder="Email"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
          returnKeyType={mode === 'reset_request' ? 'send' : 'next'}
          onSubmitEditing={mode === 'reset_request' ? handleSubmit : undefined}
        />
        ) : null}
        {mode === 'reset_verify' && !codeVerified ? (
          <TextInput
            value={code}
            onChangeText={(text) => setCode(text.replace(/\D/g, ''))}
            placeholder="Code from the email"
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            maxLength={10}
          />
        ) : null}
        {mode !== 'reset_request' ? (
          <PasswordInput
            value={password}
            onChangeText={setPassword}
            placeholder={`${mode === 'reset_verify' ? 'New password' : 'Password'} (${MIN_PASSWORD_LENGTH}+ characters)`}
            autoComplete={mode === 'sign_in' ? 'current-password' : 'new-password'}
            textContentType={mode === 'sign_in' ? 'password' : 'newPassword'}
            returnKeyType={choosingPassword ? 'next' : 'go'}
            onSubmitEditing={choosingPassword ? undefined : handleSubmit}
          />
        ) : null}
        {choosingPassword ? (
          <PasswordInput
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            placeholder="Confirm password"
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="go"
            onSubmitEditing={handleSubmit}
            style={passwordsDiffer ? { borderColor: colors.danger } : undefined}
          />
        ) : null}
        {passwordsDiffer ? (
          <Text style={{ color: colors.danger, marginTop: -6, fontSize: 13 }}>Passwords don&apos;t match.</Text>
        ) : choosingPassword ? (
          // Supabase's minimum_password_length (supabase/config.toml and the dashboard).
          <Text
            style={{
              color: password.length > 0 && password.length < MIN_PASSWORD_LENGTH ? colors.danger : colors.textMuted,
              marginTop: -6,
              fontSize: 13,
            }}>
            Passwords need at least {MIN_PASSWORD_LENGTH} characters.
          </Text>
        ) : null}

        {mode === 'sign_in' ? (
          <Pressable
            onPress={() => goTo('reset_request')}
            accessibilityRole="button"
            hitSlop={8}
            style={{ alignSelf: 'flex-end', marginTop: -4 }}>
            <Text style={{ color: colors.textMuted }}>Forgot password?</Text>
          </Pressable>
        ) : null}

        {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}
        {notice ? <Text style={{ color: colors.textMuted }}>{notice}</Text> : null}

        <Pressable
          onPress={handleSubmit}
          disabled={!canSubmit}
          accessibilityRole="button"
          style={{
            backgroundColor: colors.text,
            borderRadius: 12,
            paddingVertical: 14,
            alignItems: 'center',
            opacity: canSubmit ? 1 : 0.4,
          }}>
          {busy ? (
            <ActivityIndicator color={colors.background} />
          ) : (
            <Text style={{ color: colors.background, fontSize: 16, fontWeight: '600' }}>
              {SUBMIT_LABELS[mode]}
            </Text>
          )}
        </Pressable>

        {mode === 'reset_verify' && !codeVerified ? (
          <Pressable
            onPress={() => goTo('reset_request')}
            accessibilityRole="button"
            style={{ alignItems: 'center', padding: 4 }}>
            <Text style={{ color: colors.textMuted }}>Didn&apos;t get it? Send a new code</Text>
          </Pressable>
        ) : null}

        <Pressable
          onPress={() => goTo(mode === 'sign_in' ? 'sign_up' : 'sign_in')}
          accessibilityRole="button"
          style={{ alignItems: 'center', padding: 8 }}>
          <Text style={{ color: colors.textMuted }}>
            {mode === 'sign_in'
              ? "Don't have an account? Sign up"
              : resetting
                ? 'Back to sign in'
                : 'Already have an account? Sign in'}
          </Text>
        </Pressable>
      </KeyboardAvoidingView>
    </Screen>
  );
}
