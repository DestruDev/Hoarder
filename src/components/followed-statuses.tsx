import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { useAppSettings } from '@/components/app-settings';
import { ProfileAvatar } from '@/components/profile-avatar';
import { Text } from '@/components/themed';
import { useColors } from '@/components/theme-colors';
import { ITEM_STATUSES, type ComicOrigin, type Item, type MediaType, type ReleaseStatus } from '@/lib/db';
import { libraryProgress } from '@/lib/library-progress';
import { displayNameFor, getFollowedTitleStatuses, type FollowedTitleStatus } from '@/lib/social';
import { STATUS_LABELS } from '@/lib/status-labels';

type TitleInfo = {
  title: string;
  mediaType: MediaType;
  mangaOrigin: ComicOrigin | null;
  releaseStatus: ReleaseStatus | null;
  totalEpisodes: number | null;
  totalPages: number | null;
  totalChapters: number | null;
};

// "Completed · ★ 8/10", "In Progress · 5 / 12 eps", "Plan to Start".
function statusLine(
  entry: FollowedTitleStatus,
  media: TitleInfo,
  formatScoreOutOfTen: (rating: number) => string,
): string {
  const parts = [STATUS_LABELS[entry.status]];
  // Same wording as your own Library rows; the title's totals win for episodes.
  const progress = libraryProgress(
    {
      ...entry,
      title: media.title,
      mediaType: media.mediaType,
      mangaOrigin: media.mangaOrigin,
      releaseStatus: media.releaseStatus,
    } as unknown as Item,
    media,
  );
  if (progress?.label) {
    parts.push(progress.label);
  }
  if (entry.rating != null) {
    parts.push(`★ ${formatScoreOutOfTen(entry.rating)}`);
  }
  return parts.join(' · ');
}

// On a title's page: everyone you follow who has it in their library, with
// their status, progress and score. Grouped by status (In Progress first, like
// the Library), newest update first within each. Hidden when nobody you follow
// has it, or offline.
export function FollowedStatuses({ media }: { media: TitleInfo }) {
  const colors = useColors();
  const { formatScoreOutOfTen } = useAppSettings();
  const [entries, setEntries] = useState<FollowedTitleStatus[]>([]);

  useEffect(() => {
    let cancelled = false;
    getFollowedTitleStatuses(media.title, media.mediaType)
      .then((rows) => {
        if (!cancelled) {
          const order = new Map<string, number>(ITEM_STATUSES.map((status, index) => [status, index]));
          setEntries(
            [...rows].sort((a, b) => (order.get(a.status) ?? 99) - (order.get(b.status) ?? 99)),
          );
        }
      })
      .catch(() => {
        if (!cancelled) {
          setEntries([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [media.title, media.mediaType]);

  if (entries.length === 0) {
    return null;
  }

  return (
    <View style={{ gap: 4 }}>
      <Text variant="heading" accessibilityRole="header">
        Following
      </Text>
      {entries.map((entry) => (
        <Link key={entry.userId} href={{ pathname: '/user/[id]', params: { id: entry.userId } }} asChild>
          {/* Layout lives on the inner View: Link asChild drops a Pressable's
              style when it's a function, which stacked the avatar above the name. */}
          <Pressable accessibilityRole="link">
            {({ pressed }) => (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                  paddingVertical: 8,
                  opacity: pressed ? 0.6 : 1,
                }}>
                <ProfileAvatar uri={entry.avatarUrl} size={36} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="itemTitle" numberOfLines={1}>
                    {displayNameFor(entry)}
                  </Text>
                  <Text variant="secondary" numberOfLines={1} style={{ color: colors.textMuted }}>
                    {statusLine(entry, media, formatScoreOutOfTen)}
                  </Text>
                </View>
              </View>
            )}
          </Pressable>
        </Link>
      ))}
    </View>
  );
}
