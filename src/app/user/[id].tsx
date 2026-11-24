import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, View } from 'react-native';

import { useAuth } from '@/components/auth-provider';
import { ProfileAvatar } from '@/components/profile-avatar';
import { BANNER_AVATAR_OVERLAP, BANNER_AVATAR_RING, ProfileBanner } from '@/components/profile-banner';
import { ProfileFavorites, resolveFavorites } from '@/components/profile-favorites';
import { ProfileStats } from '@/components/profile-stats';
import { ActivityRow, FollowButton, FollowCounts } from '@/components/social';
import { Screen, Text } from '@/components/themed';
import { useColors } from '@/components/theme-colors';
import {
  displayNameFor,
  getPublicProfile,
  joinedLabel,
  setFollowing,
  type PublicProfile,
} from '@/lib/social';
import { useActivityFeed } from '@/lib/use-activity-feed';
import { useProfileStats } from '@/lib/use-profile-stats';

export default function UserScreen() {
  const colors = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const isSelf = session?.user.id === id;
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [followBusy, setFollowBusy] = useState(false);
  const feed = useActivityFeed({ author: id });
  const { refresh } = feed;

  // Their library comes from the server (which hides it if you can't see their
  // activity); genres come from this device's catalog, so they may be partial.
  const { stats, library, catalog, reload: loadStats } = useProfileStats(id, isSelf);

  const load = useCallback(async () => {
    try {
      setProfile(await getPublicProfile(id));
      setError(null);
    } catch (loadError: unknown) {
      setError(loadError instanceof Error ? loadError.message : 'Failed to load profile');
    }
    await Promise.all([refresh(), loadStats()]);
  }, [id, refresh, loadStats]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function toggleFollow() {
    if (!profile) {
      return;
    }

    const following = !profile.isFollowing;
    setFollowBusy(true);
    try {
      await setFollowing(profile.userId, following);
      setProfile({
        ...profile,
        isFollowing: following,
        followerCount: Math.max(0, profile.followerCount + (following ? 1 : -1)),
      });
      setError(null);
      // What we're allowed to see just changed.
      await Promise.all([refresh(), loadStats()]);
    } catch (followError: unknown) {
      setError(followError instanceof Error ? followError.message : 'Failed to update follow');
    } finally {
      setFollowBusy(false);
    }
  }

  const title = profile ? displayNameFor(profile) : 'Profile';
  // Mirrors the server rule (RLS on activities): yours, people you follow, or public accounts.
  const canSeeActivity = isSelf || profile?.isFollowing === true || profile?.isPrivate === false;

  return (
    <Screen>
      <Stack.Screen options={{ title }} />
      <FlatList
        data={canSeeActivity ? feed.activities : []}
        keyExtractor={(activity) => String(activity.id)}
        renderItem={({ item }) => (
          <ActivityRow
            activity={item}
            onToggleLike={feed.toggleLike}
            onDelete={feed.removeActivity}
            showAuthor={false}
          />
        )}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16 }}
        refreshControl={
          <RefreshControl refreshing={feed.refreshing && feed.loaded} onRefresh={load} tintColor={colors.text} />
        }
        onEndReached={() => void feed.loadMore()}
        onEndReachedThreshold={0.5}
        ListHeaderComponent={
          <View>
            <View style={{ paddingVertical: 16, gap: 12, borderBottomWidth: 1, borderBottomColor: colors.border }}>
              {/* Shown like the avatar, even on private accounts. */}
              {profile?.bannerUrl ? <ProfileBanner uri={profile.bannerUrl} /> : null}
              {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}
              {!profile && !error ? <ActivityIndicator color={colors.text} /> : null}
              {profile ? (
                <>
                  <View
                    style={{
                      flexDirection: 'row',
                      // With a banner the picture rises into it; bottom-aligned,
                      // the name and Follow button stay below the banner.
                      alignItems: profile.bannerUrl ? 'flex-end' : 'center',
                      gap: 12,
                      marginTop: profile.bannerUrl ? -(12 + BANNER_AVATAR_OVERLAP) : 0,
                    }}>
                    <ProfileAvatar
                      uri={profile.avatarUrl}
                      size={64}
                      ring={profile.bannerUrl ? BANNER_AVATAR_RING : 0}
                    />
                    <View style={{ flex: 1, gap: 2 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Text style={{ fontSize: 18, fontWeight: '600', flexShrink: 1 }} numberOfLines={1}>
                          {profile.displayName ?? (profile.username ? `@${profile.username}` : 'No name yet')}
                        </Text>
                        {profile.isPrivate ? (
                          <Ionicons
                            name="lock-closed"
                            size={14}
                            color={colors.textMuted}
                            accessibilityLabel="Private account"
                          />
                        ) : null}
                      </View>
                      {profile.displayName && profile.username ? (
                        <Text style={{ color: colors.textMuted }}>@{profile.username}</Text>
                      ) : null}
                    </View>
                    {isSelf ? null : (
                      <FollowButton following={profile.isFollowing} busy={followBusy} onPress={toggleFollow} />
                    )}
                  </View>
                  {profile.description ? <Text>{profile.description}</Text> : null}
                  {joinedLabel(profile.joinedMonth) ? (
                    <Text style={{ color: colors.textMuted, fontSize: 13 }}>{joinedLabel(profile.joinedMonth)}</Text>
                  ) : null}
                  <FollowCounts
                    userId={profile.userId}
                    name={displayNameFor(profile)}
                    followerCount={profile.followerCount}
                    followingCount={profile.followingCount}
                  />
                  {canSeeActivity && stats ? (
                    <ProfileStats
                      stats={stats}
                      userId={id}
                      emptyText={isSelf ? undefined : 'Nothing in their library yet.'}
                    />
                  ) : null}
                  {canSeeActivity ? (
                    <ProfileFavorites
                      favorites={resolveFavorites(profile.favoriteItemIds, library)}
                      catalog={catalog}
                    />
                  ) : null}
                </>
              ) : null}
            </View>
            {profile && canSeeActivity ? (
              <Text variant="heading" accessibilityRole="header" style={{ paddingTop: 16 }}>
                Recent Activity
              </Text>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          profile ? (
            <Text style={{ color: colors.textMuted, paddingVertical: 16 }}>
              {canSeeActivity
                ? feed.loaded
                  ? 'No activity yet.'
                  : ''
                : `This account is private. Follow ${displayNameFor(profile)} to see their activity.`}
            </Text>
          ) : null
        }
        ListFooterComponent={
          feed.loadingMore ? <ActivityIndicator style={{ marginVertical: 16 }} color={colors.text} /> : null
        }
      />
    </Screen>
  );
}
