import { Stack, useLocalSearchParams } from 'expo-router';
import type { ReactNode } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { useAppSettings } from '@/components/app-settings';
import { useAuth } from '@/components/auth-provider';
import { formatCount, type StatDetailKind } from '@/components/profile-stats';
import { ScreenScrollView, Text } from '@/components/themed';
import { useColors } from '@/components/theme-colors';
import { STAT_GROUP_LABELS, type ProfileStats } from '@/lib/profile-stats';
import { useProfileStats } from '@/lib/use-profile-stats';

const TITLES: Record<StatDetailKind, string> = {
  types: 'Most Hoarded',
  score: 'Mean Score',
  genres: 'Favorite Genres',
};

function plural(count: number, singular: string, many: string): string {
  return `${formatCount(count)} ${count === 1 ? singular : many}`;
}

// A big number with its label, like the profile tiles.
function Headline({ value, label }: { value: string; label: string }) {
  const colors = useColors();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 12, gap: 2 }}>
      <Text style={{ fontSize: 34, fontWeight: '700' }}>{value}</Text>
      <Text style={{ color: colors.textMuted }}>{label}</Text>
    </View>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const colors = useColors();
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: colors.textMuted, fontSize: 12 }}>{title}</Text>
      <View style={{ padding: 12, borderRadius: 10, backgroundColor: colors.surface, gap: 10 }}>{children}</View>
    </View>
  );
}

// Label on the left, value on the right, optional bar underneath (share of max).
function Row({ label, value, share }: { label: string; value: string; share?: number }) {
  const colors = useColors();
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        <Text style={{ flexShrink: 1 }} numberOfLines={1}>
          {label}
        </Text>
        <Text style={{ color: colors.textMuted }}>{value}</Text>
      </View>
      {share != null ? (
        <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.background, overflow: 'hidden' }}>
          <View
            style={{
              width: `${Math.round(Math.max(0, Math.min(1, share)) * 100)}%`,
              height: '100%',
              borderRadius: 3,
              backgroundColor: colors.accent,
            }}
          />
        </View>
      ) : null}
    </View>
  );
}

function TypesDetail({ stats }: { stats: ProfileStats }) {
  const groups = [...stats.groups].sort((left, right) => right.count - left.count);
  const max = Math.max(1, ...groups.map((group) => group.count));
  return (
    <>
      <Headline
        value={stats.mostHoarded ? STAT_GROUP_LABELS[stats.mostHoarded.group] : '—'}
        label={stats.mostHoarded ? plural(stats.mostHoarded.count, 'title', 'titles') : 'Nothing yet'}
      />
      <Section title="By type">
        {groups.map((group) => {
          const share = stats.total > 0 ? Math.round((group.count / stats.total) * 100) : 0;
          const progress =
            group.progress && group.progress.amount > 0
              ? ` · ${formatCount(group.progress.amount)} ${group.progress.unit}`
              : '';
          return (
            <Row
              key={group.group}
              label={STAT_GROUP_LABELS[group.group]}
              value={`${formatCount(group.count)} (${share}%)${progress}`}
              share={group.count / max}
            />
          );
        })}
      </Section>
    </>
  );
}

function ScoreDetail({ stats }: { stats: ProfileStats }) {
  const colors = useColors();
  const { formatScore, formatScoreOutOfTen } = useAppSettings();
  const maxBucket = Math.max(1, ...stats.scoreDistribution);
  const ratedGroups = stats.groups
    .filter((group) => group.meanScore != null)
    .sort((left, right) => (right.meanScore ?? 0) - (left.meanScore ?? 0));

  if (stats.ratedCount === 0) {
    return (
      <>
        <Headline value="—" label="No scores yet" />
        <Text style={{ color: colors.textMuted, textAlign: 'center' }}>
          Scores you give titles will show up here.
        </Text>
      </>
    );
  }

  return (
    <>
      <Headline
        value={formatScore(stats.meanScore ?? 0)}
        label={`from ${plural(stats.ratedCount, 'scored title', 'scored titles')} of ${formatCount(stats.total)}`}
      />
      <Section title="Score distribution">
        {stats.scoreDistribution
          .map((count, index) => ({ score: index + 1, count }))
          .reverse()
          .map(({ score, count }) => (
            <Row key={score} label={String(score)} value={formatCount(count)} share={count / maxBucket} />
          ))}
      </Section>
      <Section title="By type">
        {ratedGroups.map((group) => (
          <Row
            key={group.group}
            label={STAT_GROUP_LABELS[group.group]}
            value={`${formatScore(group.meanScore ?? 0)} · ${plural(group.ratedCount, 'score', 'scores')}`}
            share={(group.meanScore ?? 0) / 10}
          />
        ))}
      </Section>
      <Section title="Highest scored">
        {stats.topRated.map((title, index) => (
          <Row
            key={`${title.title}:${index}`}
            label={`${title.title} (${STAT_GROUP_LABELS[title.group]})`}
            value={formatScoreOutOfTen(title.rating)}
          />
        ))}
      </Section>
      {stats.lowestRated.length > 0 ? (
        <Section title="Lowest scored">
          {stats.lowestRated.map((title, index) => (
            <Row
              key={`${title.title}:${index}`}
              label={`${title.title} (${STAT_GROUP_LABELS[title.group]})`}
              value={formatScoreOutOfTen(title.rating)}
            />
          ))}
        </Section>
      ) : null}
    </>
  );
}

function GenresDetail({ stats }: { stats: ProfileStats }) {
  const colors = useColors();
  const max = Math.max(1, ...stats.favoriteGenres.map((genre) => genre.count));
  return (
    <>
      <Headline
        value={stats.favoriteGenres[0]?.genre ?? '—'}
        label={
          stats.favoriteGenres[0]
            ? plural(stats.favoriteGenres[0].count, 'title', 'titles')
            : 'No genre info yet'
        }
      />
      {stats.favoriteGenres.length > 0 ? (
        <Section title="Top genres">
          {stats.favoriteGenres.map(({ genre, count }) => (
            <Row key={genre} label={genre} value={formatCount(count)} share={count / max} />
          ))}
        </Section>
      ) : null}
      <Text style={{ color: colors.textMuted, fontSize: 12 }}>
        Counts titles you&apos;ve started, finished or put on hold, not planned or dropped ones.
        {stats.genreMatched < stats.genreEligible
          ? ` Based on ${stats.genreMatched} of ${stats.genreEligible} titles; the rest have no genre info on this device yet.`
          : ''}
      </Text>
    </>
  );
}

export default function StatDetailScreen() {
  const colors = useColors();
  const { kind: rawKind, user } = useLocalSearchParams<{ kind: string; user?: string }>();
  const kind: StatDetailKind = rawKind in TITLES ? (rawKind as StatDetailKind) : 'types';
  const { session } = useAuth();
  const isSelf = !user || user === session?.user.id;
  const { stats, error } = useProfileStats(user ?? session?.user.id ?? null, isSelf);

  return (
    <ScreenScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 32 }}>
      <Stack.Screen options={{ title: TITLES[kind] }} />
      {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}
      {!stats && !error ? <ActivityIndicator style={{ marginTop: 32 }} color={colors.text} /> : null}
      {stats ? (
        kind === 'types' ? (
          <TypesDetail stats={stats} />
        ) : kind === 'score' ? (
          <ScoreDetail stats={stats} />
        ) : (
          <GenresDetail stats={stats} />
        )
      ) : null}
    </ScreenScrollView>
  );
}
