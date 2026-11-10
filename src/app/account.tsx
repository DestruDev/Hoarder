import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, Switch, View } from 'react-native';

import { useAuth } from '@/components/auth-provider';
import { ScreenScrollView, Text } from '@/components/themed';
import { useColors } from '@/components/theme-colors';
import { getPublicProfile, setAccountPrivate } from '@/lib/social';

// Settings → Account: username and privacy. The username is edited in the
// profile editor (Profile → pen); this row links there.
// Accounts start with a random handle (user_xxxxxxxx) and can change it there.
export default function AccountScreen() {
  const colors = useColors();
  const router = useRouter();
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const [current, setCurrent] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPrivate, setIsPrivate] = useState(true);
  const [privacyBusy, setPrivacyBusy] = useState(false);
  const [privacyError, setPrivacyError] = useState<string | null>(null);

  // On focus, so the handle is current after coming back from the profile editor.
  useFocusEffect(
    useCallback(() => {
        if (!userId) {
          return;
        }

        let cancelled = false;
        getPublicProfile(userId)
          .then((profile) => {
            if (!cancelled) {
              setCurrent(profile.username);
              setIsPrivate(profile.isPrivate);
              setError(null);
            }
          })
          .catch((loadError: unknown) => {
            if (!cancelled) {
              setError(loadError instanceof Error ? loadError.message : 'Failed to load username');
            }
          })
          .finally(() => {
            if (!cancelled) {
              setLoaded(true);
            }
          });

        return () => {
          cancelled = true;
        };
    }, [userId]),
  );

  // Saves as soon as it's flipped; flips back if the save fails.
  async function handlePrivacyChange(next: boolean) {
    setIsPrivate(next);
    setPrivacyBusy(true);
    setPrivacyError(null);
    try {
      await setAccountPrivate(next);
    } catch (privacyFailure: unknown) {
      setIsPrivate(!next);
      setPrivacyError(privacyFailure instanceof Error ? privacyFailure.message : 'Failed to update privacy');
    } finally {
      setPrivacyBusy(false);
    }
  }

  if (!loaded) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}>
        <ActivityIndicator size="large" color={colors.text} />
      </View>
    );
  }

  return (
    <ScreenScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 8 }}>
      <Text accessibilityRole="header" style={{ fontSize: 17, fontWeight: '600' }}>
        Username
      </Text>
      <Pressable
        onPress={() => router.push('/edit-profile')}
        accessibilityRole="button"
        accessibilityLabel="Change username in the profile editor"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderWidth: 1,
          borderRadius: 10,
          paddingHorizontal: 14,
          paddingVertical: 12,
        }}>
        <Text style={{ flex: 1 }}>{current ? `@${current}` : 'Set a username'}</Text>
        <Text style={{ color: colors.textMuted }}>Edit profile</Text>
        <Ionicons name="chevron-forward" size={18} color={colors.placeholder} />
      </Pressable>
      <Text style={{ color: colors.textMuted, fontSize: 12 }}>
        How people find and follow you. Change it in your profile editor.
      </Text>
      {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}

      <Text accessibilityRole="header" style={{ fontSize: 17, fontWeight: '600', marginTop: 24 }}>
        Password
      </Text>
      <Pressable
        onPress={() => router.push('/change-password')}
        accessibilityRole="button"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderWidth: 1,
          borderRadius: 10,
          paddingHorizontal: 14,
          paddingVertical: 12,
        }}>
        <Ionicons name="key-outline" size={20} color={colors.text} />
        <Text style={{ flex: 1 }}>Change password</Text>
        <Ionicons name="chevron-forward" size={18} color={colors.placeholder} />
      </Pressable>

      <Text accessibilityRole="header" style={{ fontSize: 17, fontWeight: '600', marginTop: 24 }}>
        Privacy
      </Text>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderWidth: 1,
          borderRadius: 10,
          paddingHorizontal: 14,
          paddingVertical: 10,
        }}>
        <Text style={{ flex: 1 }}>Private account</Text>
        <Switch
          value={isPrivate}
          onValueChange={handlePrivacyChange}
          disabled={privacyBusy}
          accessibilityLabel="Private account"
          trackColor={{ false: colors.border, true: colors.accent }}
          ios_backgroundColor={colors.border}
        />
      </View>
      <Text style={{ color: colors.textMuted, fontSize: 12 }}>
        {isPrivate
          ? 'Only people who follow you can see your activity.'
          : 'Anyone signed in can see your activity on your profile, without following you.'}
      </Text>
      {privacyError ? <Text style={{ color: colors.danger }}>{privacyError}</Text> : null}

      <Text accessibilityRole="header" style={{ fontSize: 17, fontWeight: '600', marginTop: 24 }}>
        Import
      </Text>
      <View style={{ gap: 8 }}>
        {(
          [
            ['anilist', 'Import from AniList'],
            ['mal', 'Import from MyAnimeList'],
          ] as const
        ).map(([source, label]) => (
          <Pressable
            key={source}
            onPress={() => router.push({ pathname: '/import/[source]', params: { source } })}
            accessibilityRole="button"
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderWidth: 1,
              borderRadius: 10,
              paddingHorizontal: 14,
              paddingVertical: 12,
            }}>
            <Ionicons name="download-outline" size={20} color={colors.text} />
            <Text style={{ flex: 1 }}>{label}</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.placeholder} />
          </Pressable>
        ))}
      </View>
      <Text style={{ color: colors.textMuted, fontSize: 12 }}>
        Bring in your anime and manga lists with their statuses, scores and progress.
      </Text>
    </ScreenScrollView>
  );
}
