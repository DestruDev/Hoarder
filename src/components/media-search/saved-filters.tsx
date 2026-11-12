import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, Platform, View } from 'react-native';

import { Text, TextInput as ThemedTextInput } from '@/components/themed';
import { useColors } from '@/components/theme-colors';
import { createDateRule } from '@/lib/media-search';
import { type SavedFilter } from '@/lib/db/types';
import { type BrowseTab } from '@/lib/media-sort';

import { type BrowseFilters, defaultBrowseFilters } from './context';

// Saved filters: storing a filter set as JSON, and the rows and dialog for
// picking, deleting and naming them.

// Saved filters are stored without date-rule ids (regenerated on apply) and with sorted
// selections, so equal filters always serialize to the same string.
export function serializeFilters(filters: BrowseFilters): string {
  return JSON.stringify({
    filter: [...filters.filter].sort(),
    sort: { key: filters.sort.key, direction: filters.sort.direction },
    statusFilter: [...filters.statusFilter].sort(),
    releaseFilter: [...filters.releaseFilter].sort(),
    genreFilter: [...filters.genreFilter].sort(),
    dateRules: filters.dateRules.map(({ operator, year, month, day }) => ({ operator, year, month, day })),
  });
}

export function parseFilters(json: string, tab: BrowseTab): BrowseFilters {
  const fallback = defaultBrowseFilters(tab);
  try {
    const parsed = JSON.parse(json) as Partial<BrowseFilters>;
    return {
      filter: parsed.filter ?? fallback.filter,
      sort: parsed.sort ?? fallback.sort,
      statusFilter: parsed.statusFilter ?? fallback.statusFilter,
      releaseFilter: parsed.releaseFilter ?? fallback.releaseFilter,
      genreFilter: parsed.genreFilter ?? fallback.genreFilter,
      dateRules: (parsed.dateRules ?? []).map((rule) => ({ ...rule, id: createDateRule().id })),
    };
  } catch {
    return fallback;
  }
}

export function nextFilterName(saved: SavedFilter[]): string {
  const taken = new Set(saved.map((entry) => entry.name.trim().toLowerCase()));
  let index = 1;
  while (taken.has(`filter ${index}`)) {
    index += 1;
  }
  return `Filter ${index}`;
}

export function SavedFilterOption({
  name,
  selected,
  onPress,
  onDelete,
}: {
  name: string;
  selected: boolean;
  onPress: () => void;
  onDelete: () => void;
}) {
  const colors = useColors();

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Apply ${name}`}
      accessibilityState={{ selected }}
      style={{
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: selected ? colors.surface : colors.background,
        borderColor: selected ? colors.accent : colors.border,
        borderWidth: 1,
        borderRadius: 10,
        paddingLeft: 12,
        paddingRight: 8,
        paddingVertical: 12,
      }}>
      <Text style={{ flex: 1 }} numberOfLines={1}>
        {name}
      </Text>
      <Pressable
        onPress={onDelete}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={`Delete ${name}`}>
        <Ionicons name="close" size={18} color={colors.textMuted} />
      </Pressable>
    </Pressable>
  );
}

const FILTER_NAME_MAX_LENGTH = 30;

export function SaveFilterDialog({
  visible,
  defaultName,
  onCancel,
  onSave,
}: {
  visible: boolean;
  defaultName: string;
  onCancel: () => void;
  onSave: (name: string) => void;
}) {
  const colors = useColors();
  const [name, setName] = useState(defaultName);

  useEffect(() => {
    if (visible) {
      setName(defaultName);
    }
  }, [defaultName, visible]);

  const submit = () => onSave(name.trim() || defaultName);

  return (
    <Modal supportedOrientations={['portrait', 'landscape']} visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1, justifyContent: 'center', padding: 24 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cancel saving filter"
          onPress={onCancel}
          style={{
            position: 'absolute',
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            backgroundColor: colors.overlay,
          }}
        />
        <View
          style={{
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderWidth: 1,
            borderRadius: 16,
            padding: 16,
            gap: 14,
          }}>
          <Text style={{ fontSize: 17, fontWeight: '600' }}>Save filter</Text>
          <ThemedTextInput
            value={name}
            onChangeText={setName}
            placeholder={defaultName}
            maxLength={FILTER_NAME_MAX_LENGTH}
            autoFocus
            selectTextOnFocus
            returnKeyType="done"
            onSubmitEditing={submit}
            style={{ borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16 }}
          />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Pressable
              onPress={onCancel}
              accessibilityRole="button"
              style={{
                flex: 1,
                alignItems: 'center',
                borderColor: colors.border,
                borderWidth: 1,
                borderRadius: 10,
                paddingVertical: 12,
              }}>
              <Text>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={submit}
              accessibilityRole="button"
              style={{
                flex: 1,
                alignItems: 'center',
                backgroundColor: colors.accent,
                borderRadius: 10,
                paddingVertical: 12,
              }}>
              <Text style={{ color: colors.background, fontWeight: '600' }}>Save</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
