import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useNavigation, useRouter } from 'expo-router';
import { useCallback, useLayoutEffect, useState } from 'react';
import { ActionSheetIOS, ActivityIndicator, Platform, Pressable, View } from 'react-native';

import { useAppSettings } from '@/components/app-settings';
import { useAuth } from '@/components/auth-provider';
import { AvatarMenu } from '@/components/avatar-menu';
import { ProfileAvatar } from '@/components/profile-avatar';
import { ProfileFavorites, resolveFavorites } from '@/components/profile-favorites';
import { ProfileStats } from '@/components/profile-stats';
import { FollowCounts } from '@/components/social';
import { useSyncRefreshControl } from '@/components/sync-refresh-control';
import { ScreenScrollView, Text } from '@/components/themed';
import { useColors } from '@/components/theme-colors';
import { pickAvatarImage, removeAvatar, type AvatarSource } from '@/lib/avatar';
import { getProfile, type Profile } from '@/lib/db';
import { getPublicProfile, joinedLabel, type PublicProfile } from '@/lib/social';
import { useDataVersion, useSyncVersion } from '@/lib/sync';
import { useProfileStats } from '@/lib/use-profile-stats';

const emptyProfile: Profile = {
  name: null,
  description: null,
  avatarUrl: null,
  favoriteItemIds: [],
};

export default function ProfileScreen() {
  const navigation = useNavigation();
  const router = useRouter();
  const colors = useColors();
  const { colorScheme } = useAppSettings();
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  // Online-only: username and follow counts live in Supabase, not SQLite.
  // Everything here is edited in the sheet behind the header's pen (edit-profile).
  const [social, setSocial] = useState<PublicProfile | null>(null);
  const [profile, setProfile] = useState<Profile>(emptyProfile);
  const [error, setError] = useState<string | null>(null);
  const [avatarMenuOpen, setAvatarMenuOpen] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  // Local SQLite; recomputed on every write or sync, like Library.
  const { stats, library, catalog } = useProfileStats(userId, true);
  const dataVersion = useDataVersion();

  const handle = social?.username ? `@${social.username}` : null;
  // The session already knows when you signed up, so this shows offline too.
  const joined = joinedLabel(social?.joinedMonth ?? session?.user.created_at);

  // Pull to refresh: sync (which reloads the local profile if it changed), then
  // refetch the server-only parts: handle and follower counts.
  const refreshSocial = useCallback(async () => {
    if (userId) {
      setSocial(await getPublicProfile(userId).catch(() => null));
    }
  }, [userId]);
  const refreshControl = useSyncRefreshControl(refreshSocial);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerTitle: profile.name ?? handle ?? 'Profile',
      headerLeft: undefined,
      headerRight: () => (
        <Pressable
          onPress={() => router.push('/edit-profile')}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Edit profile"
          style={{ paddingHorizontal: 16 }}>
          <Ionicons name="pencil" size={20} color={colors.text} />
        </Pressable>
      ),
    });
  }, [navigation, router, colors.text, profile.name, handle]);

  const syncVersion = useSyncVersion();
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;

      getProfile()
        .then((row) => {
          if (cancelled) {
            return;
          }

          setProfile(row);
          setError(null);
        })
        .catch((loadError: unknown) => {
          if (!cancelled) {
            setError(loadError instanceof Error ? loadError.message : 'Failed to load profile');
          }
        });

      if (userId) {
        getPublicProfile(userId)
          .then((row) => {
            if (!cancelled) {
              setSocial(row);
            }
          })
          .catch(() => undefined);
      }

      return () => {
        cancelled = true;
      };
    }, [syncVersion, dataVersion, userId]),
  );

  // iOS: the native action sheet, whose callback runs only once it's fully gone.
  // The photo picker silently fails to open if any modal is still on screen, and
  // a React Native Modal can't reliably report when it's gone. Android: our menu.
  function openAvatarMenu() {
    if (Platform.OS !== 'ios') {
      setAvatarMenuOpen(true);
      return;
    }

    const hasAvatar = profile.avatarUrl != null;
    const options = ['Choose from Photos', 'Take Photo', ...(hasAvatar ? ['Remove Photo'] : []), 'Cancel'];
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title: 'Profile Picture',
        options,
        cancelButtonIndex: options.length - 1,
        destructiveButtonIndex: hasAvatar ? 2 : undefined,
        userInterfaceStyle: colorScheme,
      },
      (index) => {
        if (index === 0) {
          void changeAvatar('library');
        } else if (index === 1) {
          void changeAvatar('camera');
        } else if (hasAvatar && index === 2) {
          void deleteAvatar();
        }
      },
    );
  }

  async function changeAvatar(source: AvatarSource) {
    try {
      const uri = await pickAvatarImage(source);
      if (uri) {
        // The crop screen uploads; this tab reloads the profile when it's back.
        setError(null);
        router.push({ pathname: '/crop-avatar', params: { uri } });
      }
    } catch (avatarError: unknown) {
      setError(avatarError instanceof Error ? avatarError.message : 'Failed to change profile picture');
    }
  }

  async function deleteAvatar() {
    setAvatarBusy(true);
    try {
      await removeAvatar();
      setProfile((current) => ({ ...current, avatarUrl: null }));
      setError(null);
    } catch (avatarError: unknown) {
      setError(avatarError instanceof Error ? avatarError.message : 'Failed to remove profile picture');
    } finally {
      setAvatarBusy(false);
    }
  }

  return (
    <ScreenScrollView
      refreshControl={refreshControl}
      // flexGrow fills the screen so pull-to-refresh works from anywhere.
      contentContainerStyle={{ padding: 16, gap: 12, flexGrow: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
        <Pressable
          onPress={openAvatarMenu}
          disabled={avatarBusy}
          accessibilityRole="button"
          accessibilityLabel="Change profile picture">
          <ProfileAvatar uri={profile.avatarUrl} size={72} />
          <View
            style={{
              position: 'absolute',
              right: -2,
              bottom: -2,
              width: 26,
              height: 26,
              borderRadius: 13,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colors.surface,
              borderWidth: 2,
              borderColor: colors.background,
            }}>
            <Ionicons name="camera" size={13} color={colors.text} />
          </View>
          {avatarBusy ? (
            <View
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: 72,
                height: 72,
                borderRadius: 36,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: colors.overlay,
              }}>
              <ActivityIndicator color={colors.text} />
            </View>
          ) : null}
        </Pressable>
        <View style={{ flex: 1, gap: 6 }}>
          {handle ? <Text style={{ color: colors.textMuted }}>{handle}</Text> : null}
          {profile.description ? <Text>{profile.description}</Text> : null}
          {joined ? <Text style={{ color: colors.textMuted, fontSize: 13 }}>{joined}</Text> : null}
          {social ? (
            <FollowCounts
              userId={social.userId}
              name={profile.name ?? handle ?? 'You'}
              followerCount={social.followerCount}
              followingCount={social.followingCount}
            />
          ) : null}
        </View>
      </View>

      {stats ? <ProfileStats stats={stats} /> : null}

      <ProfileFavorites favorites={resolveFavorites(profile.favoriteItemIds, library)} catalog={catalog} />

      {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}

      <AvatarMenu
        visible={avatarMenuOpen}
        hasAvatar={profile.avatarUrl != null}
        onClose={() => setAvatarMenuOpen(false)}
        // The menu closes itself before calling these.
        onPick={(source) => void changeAvatar(source)}
        onRemove={() => void deleteAvatar()}
      />
    </ScreenScrollView>
  );
}
