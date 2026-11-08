import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { useAppSettings } from '@/components/app-settings';
import { Text } from '@/components/themed';
import { useColors } from '@/components/theme-colors';
import { STAT_GROUP_LABELS, type ProfileStats as Stats } from '@/lib/profile-stats';

export type StatDetailKind = 'types' | 'score' | 'genres';

// Plain grouping instead of toLocaleString, which depends on the JS engine's Intl.
export function formatCount(value: number): string {
  return String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function Tile({ label, value, onPress }: { label: string; value: string; onPress: () => void }) {
  const colors = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}. Show details`}
      style={({ pressed }) => ({
        flexGrow: 1,
        flexBasis: '45%',
        padding: 10,
        borderRadius: 10,
        backgroundColor: colors.background,
        opacity: pressed ? 0.6 : 1,
        gap: 2,
      })}>
      <Text style={{ fontSize: 18, fontWeight: '700' }} numberOfLines={1}>
        {value}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
        <Text style={{ color: colors.textMuted, fontSize: 12, flexShrink: 1 }} numberOfLines={1}>
          {label}
        </Text>
        <Ionicons name="chevron-forward" size={12} color={colors.textMuted} />
      </View>
    </Pressable>
  );
}

// Shared by every profile and kept while the app is open, so collapsing it once
// sticks when you move between profiles.
let rememberedCollapsed = false;

function StatsHeader({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const colors = useColors();
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="button"
      accessibilityState={{ expanded: !collapsed }}
      accessibilityLabel={collapsed ? 'Show stats' : 'Hide stats'}
      hitSlop={8}
      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Text style={{ fontWeight: '700' }}>Stats</Text>
      <Ionicons name={collapsed ? 'chevron-down' : 'chevron-up'} size={18} color={colors.textMuted} />
    </Pressable>
  );
}

// The profile's stats card. Total titles opens the user's list (list/[id]); the
// other tiles open stats/[kind] for the same user (userId undefined = you).
export function ProfileStats({
  stats,
  userId,
  emptyText = 'Add something to your library to see stats.',
}: {
  stats: Stats;
  userId?: string;
  emptyText?: string;
}) {
  const colors = useColors();
  const router = useRouter();
  const { formatScore } = useAppSettings();
  const [collapsed, setCollapsed] = useState(rememberedCollapsed);

  function toggle() {
    rememberedCollapsed = !collapsed;
    setCollapsed(rememberedCollapsed);
  }

  // Your own card (Profile tab) jumps to the Library tab; someone else's opens
  // their list.
  function openList() {
    if (!userId) {
      router.navigate('/library');
      return;
    }
    router.push({ pathname: '/list/[id]', params: { id: userId } });
  }

  function open(kind: StatDetailKind) {
    router.push({ pathname: '/stats/[kind]', params: userId ? { kind, user: userId } : { kind } });
  }

  if (collapsed || stats.total === 0) {
    return (
      <View style={{ padding: 12, borderRadius: 10, backgroundColor: colors.surface, gap: 4 }}>
        <StatsHeader collapsed={collapsed} onToggle={toggle} />
        {collapsed ? null : <Text style={{ color: colors.textMuted }}>{emptyText}</Text>}
      </View>
    );
  }

  return (
    <View style={{ padding: 12, borderRadius: 10, backgroundColor: colors.surface, gap: 12 }}>
      <StatsHeader collapsed={collapsed} onToggle={toggle} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Tile label="Total titles" value={formatCount(stats.total)} onPress={openList} />
        <Tile
          label="Most hoarded"
          value={stats.mostHoarded ? STAT_GROUP_LABELS[stats.mostHoarded.group] : '—'}
          onPress={() => open('types')}
        />
        <Tile
          label="Mean score"
          value={stats.meanScore != null ? formatScore(stats.meanScore) : '—'}
          onPress={() => open('score')}
        />
        <Tile
          label="Favorite genre"
          value={stats.favoriteGenres[0]?.genre ?? '—'}
          onPress={() => open('genres')}
        />
      </View>
    </View>
  );
}
