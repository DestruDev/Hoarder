import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useNavigation, useRouter } from 'expo-router';
import { useCallback, useLayoutEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { useAuth } from '@/components/auth-provider';
import { ProfileAvatar } from '@/components/profile-avatar';
import { BANNER_AVATAR_OVERLAP, BANNER_AVATAR_RING, ProfileBanner } from '@/components/profile-banner';
import { ProfileFavorites, resolveFavorites } from '@/components/profile-favorites';
import { useProfilePhotoMenu } from '@/components/profile-photo-menu';
import { ProfileStats } from '@/components/profile-stats';
import { FollowCounts } from '@/components/social';
import { useSyncRefreshControl } from '@/components/sync-refresh-control';
import { ScreenScrollView, Text } from '@/components/themed';
import { useColors } from '@/components/theme-colors';
import { getProfile, type Profile } from '@/lib/db';
import { getPublicProfile, joinedLabel, type PublicProfile } from '@/lib/social';
import { useDataVersion, useSyncVersion } from '@/lib/sync';
import { useProfileStats } from '@/lib/use-profile-stats';

const emptyProfile: Profile = {
  name: null,
  description: null,
  avatarUrl: null,
  favoriteItemIds: [],
  bannerUrl: null,
};


export default function ProfileScreen() {
  const navigation = useNavigation();
  const router = useRouter();
  const colors = useColors();
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  // Online-only: username and follow counts live in Supabase, not SQLite.
  // Everything here is edited in the sheet behind the header's pen (edit-profile).
  const [social, setSocial] = useState<PublicProfile | null>(null);
  const [profile, setProfile] = useState<Profile>(emptyProfile);
  const [error, setError] = useState<string | null>(null);
  // The banner is changed in Edit Profile; the picture by tapping it here.
  const photoMenu = useProfilePhotoMenu(setError);
  const avatarBusy = photoMenu.busy === 'avatar';
  // With a banner, the picture rises into its bottom edge (ringed) and the text
  // beside it starts below the banner.
  const hasBanner = profile.bannerUrl != null;
  const ring = hasBanner ? BANNER_AVATAR_RING : 0;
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
  return (
    <ScreenScrollView
      refreshControl={refreshControl}
      // flexGrow fills the screen so pull-to-refresh works from anywhere.
      contentContainerStyle={{ padding: 16, gap: 12, flexGrow: 1 }}>
      <ProfileBanner uri={profile.bannerUrl} />
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'flex-start',
          gap: 12,
          // Cancels the page's 12pt gap, then overlaps.
          marginTop: hasBanner ? -(12 + BANNER_AVATAR_OVERLAP) : 0,
        }}>
        <Pressable
          onPress={() => photoMenu.open('avatar', profile.avatarUrl != null)}
          disabled={avatarBusy}
          accessibilityRole="button"
          accessibilityLabel="Change profile picture">
          <ProfileAvatar uri={profile.avatarUrl} size={72} ring={ring} />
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
                top: ring,
                left: ring,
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
        <View style={{ flex: 1, gap: 6, paddingTop: hasBanner ? BANNER_AVATAR_OVERLAP + 8 : 0 }}>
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

      {photoMenu.menu}
    </ScreenScrollView>
  );
}
