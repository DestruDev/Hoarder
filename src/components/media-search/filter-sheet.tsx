import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Easing,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/themed';
import { useColors } from '@/components/theme-colors';
import {
  DEFAULT_STATUS_FILTER,
  collectGenres,
  createDateRule,
  type DateRule,
  toggleGenreFilter,
  DEFAULT_MEDIA_FILTER,
  DEFAULT_RELEASE_FILTER,
  isReleaseFilterActive,
  RELEASE_FILTER_OPTIONS,
  toggleReleaseFilter,
  getMediaFilterOptions,
  getStatusFilterOptions,
  isMediaFilterActive,
  isStatusFilterActive,
  toggleMediaFilter,
  toggleStatusFilter,
} from '@/lib/media-search';
import { peekCatalogItems } from '@/lib/db/catalog-store';
import { createSavedFilter, deleteSavedFilter, getSavedFilters } from '@/lib/db/saved-filters-store';
import { SAVED_FILTER_LIMIT, type SavedFilter } from '@/lib/db/types';
import {
  browseTabFor,
  DEFAULT_SORTS,
  flipSortDirection,
  isSortActive,
  selectSort,
  SORT_OPTIONS,
  sortLabel,
  type SortKey,
} from '@/lib/media-sort';

import { useActiveTab, useMediaSearch } from './context';
import {
  DATE_FIELD_OPTIONS,
  DATE_FIELD_TITLES,
  type DateField,
  DateRuleCard,
  formatDateRule,
  setDateRuleField,
  WheelPickerModal,
} from './date-rules';
import {
  nextFilterName,
  parseFilters,
  SavedFilterOption,
  SaveFilterDialog,
  serializeFilters,
} from './saved-filters';
import { ResetButton, selectionSummary, SheetGrid, SheetOption, SheetSection, SortChip } from './sheet-parts';

// The Library/Explore filter sheet: sort, media type, status, release,
// genres, dates and saved filters.

export function MediaFilterSheet({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const sheetHeight = Math.round(windowHeight * 0.9);
  const {
    filter,
    setFilter,
    sort,
    setSort,
    statusFilter,
    setStatusFilter,
    releaseFilter,
    setReleaseFilter,
    genreFilter,
    setGenreFilter,
    dateRules,
    setDateRules,
    applyFilters,
  } = useMediaSearch();
  const genres = useMemo(() => (visible ? collectGenres(peekCatalogItems() ?? []) : []), [visible]);
  const tab = useActiveTab();
  const statusOptions = getStatusFilterOptions(tab === 'explore');
  const options = getMediaFilterOptions();
  const hasActiveFilters =
    isSortActive(sort, browseTabFor(tab)) ||
    isStatusFilterActive(statusFilter, tab === 'explore') ||
    isReleaseFilterActive(releaseFilter) ||
    isMediaFilterActive(filter) ||
    genreFilter.length > 0 ||
    dateRules.length > 0;

  const resetFilters = () => {
    setSort(DEFAULT_SORTS[browseTabFor(tab)]);
    setStatusFilter(DEFAULT_STATUS_FILTER);
    setReleaseFilter(DEFAULT_RELEASE_FILTER);
    setFilter(DEFAULT_MEDIA_FILTER);
    setGenreFilter([]);
    setDateRules([]);
  };
  const browseTab = browseTabFor(tab);
  const [savedFilters, setSavedFilters] = useState<SavedFilter[]>([]);
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const currentFiltersKey = serializeFilters({
    filter,
    sort,
    statusFilter,
    releaseFilter,
    genreFilter,
    dateRules,
  });
  const atSavedLimit = savedFilters.length >= SAVED_FILTER_LIMIT;

  useEffect(() => {
    if (!visible) {
      return;
    }

    let cancelled = false;
    getSavedFilters(browseTab)
      .then((rows) => {
        if (!cancelled) {
          setSavedFilters(rows);
        }
      })
      .catch((error: unknown) => {
        console.error('[Hoarder] Failed to load saved filters:', error);
      });

    return () => {
      cancelled = true;
    };
  }, [browseTab, visible]);

  const saveCurrentFilters = (name: string) => {
    setSaveDialogOpen(false);
    createSavedFilter(browseTab, name, currentFiltersKey)
      .then((created) => setSavedFilters((current) => [...current, created]))
      .catch((error: unknown) => {
        Alert.alert('Could not save filter', error instanceof Error ? error.message : undefined);
      });
  };

  const confirmDeleteSavedFilter = (saved: SavedFilter) => {
    Alert.alert(`Delete "${saved.name}"?`, undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          setSavedFilters((current) => current.filter((entry) => entry.id !== saved.id));
          deleteSavedFilter(saved.id).catch((error: unknown) => {
            console.error('[Hoarder] Failed to delete saved filter:', error);
          });
        },
      },
    ]);
  };

  const [sortPickerOpen, setSortPickerOpen] = useState(false);
  const [datePicker, setDatePicker] = useState<{ ruleId: string; field: DateField } | null>(null);
  const datePickerRule = datePicker
    ? (dateRules.find((rule) => rule.id === datePicker.ruleId) ?? null)
    : null;

  const updateDateRule = (next: DateRule) => {
    setDateRules(dateRules.map((rule) => (rule.id === next.id ? next : rule)));
  };

  const sheetScrollRef = useRef<ScrollView>(null);
  const scrollToEndOnResize = useRef(false);

  const addDateRule = () => {
    scrollToEndOnResize.current = true;
    setDateRules([...dateRules, createDateRule()]);
  };

  const translateY = useRef(new Animated.Value(windowHeight)).current;
  const currentY = useRef(windowHeight);
  const dragOrigin = useRef(0);
  const closing = useRef(false);
  const onCloseRef = useRef(onClose);
  const sheetHeightRef = useRef(sheetHeight);
  onCloseRef.current = onClose;
  sheetHeightRef.current = sheetHeight;

  const animateTo = useCallback(
    (toValue: number, velocity = 0, onEnd?: (finished: boolean) => void) => {
      Animated.spring(translateY, {
        toValue,
        velocity: velocity * 1000,
        tension: 72,
        friction: 11,
        overshootClamping: true,
        restDisplacementThreshold: 1,
        restSpeedThreshold: 1,
        useNativeDriver: false,
      }).start(({ finished }) => onEnd?.(finished));
    },
    [translateY],
  );

  const dismiss = useCallback(
    (velocity = 0) => {
      if (closing.current) {
        return;
      }

      closing.current = true;
      animateTo(sheetHeightRef.current, velocity, (finished) => {
        closing.current = false;
        if (finished) {
          onCloseRef.current();
        }
      });
    },
    [animateTo],
  );

  const dismissRef = useRef(dismiss);
  dismissRef.current = dismiss;

  useEffect(() => {
    if (!visible) {
      return;
    }

    closing.current = false;
    translateY.setValue(sheetHeightRef.current);
    Animated.timing(translateY, {
      toValue: 0,
      duration: 420,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [translateY, visible]);

  useEffect(() => {
    const listener = translateY.addListener(({ value }) => {
      currentY.current = value;
    });
    return () => translateY.removeListener(listener);
  }, [translateY]);

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) =>
        gesture.dy > 4 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
      onPanResponderGrant: () => {
        translateY.stopAnimation((value) => {
          dragOrigin.current = value;
          currentY.current = value;
        });
      },
      onPanResponderMove: (_, gesture) => {
        translateY.setValue(Math.max(0, dragOrigin.current + gesture.dy));
      },
      onPanResponderRelease: (_, gesture) => settle(gesture.vy),
      onPanResponderTerminate: (_, gesture) => settle(gesture.vy),
    }),
  ).current;

  function settle(velocityY: number) {
    translateY.stopAnimation((value) => {
      currentY.current = value;
      const projectedY = value + velocityY * 220;
      if (projectedY > sheetHeightRef.current / 2) {
        dismissRef.current(velocityY);
      } else {
        animateTo(0, velocityY);
      }
    });
  }

  return (
    <Modal supportedOrientations={['portrait', 'landscape']} visible={visible} transparent animationType="none" onRequestClose={() => dismiss()}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close filter"
          onPress={() => dismiss()}
          style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}>
          <Animated.View
            style={{
              flex: 1,
              backgroundColor: colors.overlay,
              opacity: translateY.interpolate({
                inputRange: [0, sheetHeight],
                outputRange: [1, 0],
                extrapolate: 'clamp',
              }),
            }}
          />
        </Pressable>
        <Animated.View style={{ transform: [{ translateY }] }}>
          <View
            style={{
              height: sheetHeight,
              backgroundColor: colors.background,
              borderColor: colors.border,
              borderWidth: 1,
              borderBottomWidth: 0,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              overflow: 'hidden',
            }}>
            <View {...panResponder.panHandlers} style={{ paddingTop: 8 }}>
              <View style={{ alignItems: 'center', paddingBottom: 8 }}>
                <View
                  style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: colors.border }}
                />
              </View>
              <View style={{ height: 48, justifyContent: 'center' }}>
                <Text
                  style={{ textAlign: 'center', fontSize: 17, fontWeight: '600', marginHorizontal: 120 }}>
                  Filter
                </Text>
                <Pressable
                  onPress={() => dismiss()}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Close filter"
                  style={{ position: 'absolute', left: 16, top: 0, bottom: 0, justifyContent: 'center' }}>
                  <Ionicons name="close" size={28} color={colors.text} />
                </Pressable>
                <View
                  style={{ position: 'absolute', right: 16, top: 0, bottom: 0, justifyContent: 'center' }}>
                  <ResetButton dimmed={!hasActiveFilters} onPress={resetFilters} />
                </View>
              </View>
            </View>
            <ScrollView
              ref={sheetScrollRef}
              onContentSizeChange={() => {
                if (scrollToEndOnResize.current) {
                  scrollToEndOnResize.current = false;
                  sheetScrollRef.current?.scrollToEnd({ animated: true });
                }
              }}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="interactive"
              automaticallyAdjustKeyboardInsets
              contentContainerStyle={{
                padding: 16,
                paddingLeft: 16 + insets.left,
                paddingRight: 16 + insets.right,
                gap: 10,
                paddingBottom: Math.max(insets.bottom, 16) + 16,
              }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ flex: 1, color: colors.textMuted, fontWeight: '600' }}>Sort</Text>
                <SortChip
                  icon={sort.direction === 'asc' ? 'arrow-up' : 'arrow-down'}
                  label={sort.direction === 'asc' ? 'Ascending' : 'Descending'}
                  accessibilityLabel="Switch sort direction"
                  onPress={() => setSort(flipSortDirection(sort))}
                />
                <SortChip
                  icon="chevron-down"
                  iconAfter
                  label={sortLabel(sort.key)}
                  accessibilityLabel="Choose sort"
                  onPress={() => setSortPickerOpen(true)}
                />
              </View>

              <SheetSection
                title="Saved Filters"
                summary={`${savedFilters.length} of ${SAVED_FILTER_LIMIT}`}>
                {savedFilters.length === 0 ? (
                  <Text style={{ color: colors.textMuted }}>
                    Save your current filters to switch back to them in one tap.
                  </Text>
                ) : (
                  <SheetGrid>
                    {savedFilters.map((saved) => (
                      <SavedFilterOption
                        key={saved.id}
                        name={saved.name}
                        selected={saved.filters === currentFiltersKey}
                        onPress={() => applyFilters(parseFilters(saved.filters, browseTab))}
                        onDelete={() => confirmDeleteSavedFilter(saved)}
                      />
                    ))}
                  </SheetGrid>
                )}
                <Pressable
                  onPress={() => setSaveDialogOpen(true)}
                  disabled={atSavedLimit}
                  accessibilityRole="button"
                  accessibilityLabel="Save current filters"
                  accessibilityState={{ disabled: atSavedLimit }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    borderColor: colors.border,
                    borderWidth: 1,
                    borderStyle: 'dashed',
                    borderRadius: 10,
                    paddingVertical: 12,
                    opacity: atSavedLimit ? 0.4 : 1,
                  }}>
                  <Ionicons name="bookmark-outline" size={18} color={colors.text} />
                  <Text>
                    {atSavedLimit
                      ? `Limit reached (${SAVED_FILTER_LIMIT} of ${SAVED_FILTER_LIMIT})`
                      : 'Save current filters'}
                  </Text>
                </Pressable>
              </SheetSection>

              <SheetSection
                title="Status"
                summary={selectionSummary(
                  statusOptions.filter((option) => statusFilter.includes(option.value)).length,
                  statusOptions.length,
                )}>
                <SheetGrid>
                  {statusOptions.map((option) => (
                    <SheetOption
                      key={option.value}
                      label={option.label}
                      selected={statusFilter.includes(option.value)}
                      onPress={() => setStatusFilter(toggleStatusFilter(statusFilter, option.value))}
                    />
                  ))}
                </SheetGrid>
              </SheetSection>

              <SheetSection
                title="Series Status"
                summary={selectionSummary(releaseFilter.length, RELEASE_FILTER_OPTIONS.length)}>
                <SheetGrid>
                  {RELEASE_FILTER_OPTIONS.map((option) => (
                    <SheetOption
                      key={option.value}
                      label={option.label}
                      selected={releaseFilter.includes(option.value)}
                      onPress={() => setReleaseFilter(toggleReleaseFilter(releaseFilter, option.value))}
                    />
                  ))}
                </SheetGrid>
              </SheetSection>

              <SheetSection
                title="Type"
                summary={selectionSummary(
                  options.filter((option) => filter.includes(option.value)).length,
                  options.length,
                )}>
                <SheetGrid>
                  {options.map((option) => (
                    <SheetOption
                      key={option.value}
                      label={option.label}
                      selected={filter.includes(option.value)}
                      onPress={() => setFilter(toggleMediaFilter(filter, option.value))}
                    />
                  ))}
                </SheetGrid>
              </SheetSection>

              <SheetSection
                title="Genre"
                summary={genreFilter.length === 0 ? 'Any' : `${genreFilter.length} selected`}>
                {genres.length === 0 ? (
                  <Text style={{ color: colors.textMuted }}>No genres available yet.</Text>
                ) : (
                  <SheetGrid>
                    <SheetOption
                      key="any"
                      label="Any"
                      selected={genreFilter.length === 0}
                      onPress={() => setGenreFilter([])}
                    />
                    {genres.map((genre) => (
                      <SheetOption
                        key={genre}
                        label={genre}
                        selected={genreFilter.includes(genre.toLowerCase())}
                        onPress={() => setGenreFilter(toggleGenreFilter(genreFilter, genre))}
                      />
                    ))}
                  </SheetGrid>
                )}
              </SheetSection>

              <SheetSection
                title="Release Date"
                summary={dateRules.length === 0 ? 'Any' : dateRules.map(formatDateRule).join(', ')}>
                {dateRules.map((rule) => (
                  <DateRuleCard
                    key={rule.id}
                    rule={rule}
                    onChange={updateDateRule}
                    onRemove={() => setDateRules(dateRules.filter((entry) => entry.id !== rule.id))}
                    onPick={(field) => setDatePicker({ ruleId: rule.id, field })}
                  />
                ))}
                <Pressable
                  onPress={addDateRule}
                  accessibilityRole="button"
                  accessibilityLabel="Add release date"
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    borderColor: colors.border,
                    borderWidth: 1,
                    borderStyle: 'dashed',
                    borderRadius: 10,
                    paddingVertical: 12,
                  }}>
                  <Ionicons name="add" size={18} color={colors.text} />
                  <Text>Add release date</Text>
                </Pressable>
              </SheetSection>
            </ScrollView>
          </View>
        </Animated.View>
        <WheelPickerModal
          title="Sort"
          visible={visible && sortPickerOpen}
          options={SORT_WHEEL_OPTIONS}
          value={sort.key}
          onChange={(key) => setSort(selectSort(sort, key))}
          onClose={() => setSortPickerOpen(false)}
        />
        <WheelPickerModal
          title={datePicker ? DATE_FIELD_TITLES[datePicker.field] : ''}
          visible={visible && datePickerRule != null}
          options={datePicker ? DATE_FIELD_OPTIONS[datePicker.field] : []}
          value={datePickerRule && datePicker ? datePickerRule[datePicker.field] : null}
          onChange={(value) => {
            if (datePickerRule && datePicker) {
              updateDateRule(setDateRuleField(datePickerRule, datePicker.field, value));
            }
          }}
          onClose={() => setDatePicker(null)}
        />
        <SaveFilterDialog
          visible={visible && saveDialogOpen}
          defaultName={nextFilterName(savedFilters)}
          onCancel={() => setSaveDialogOpen(false)}
          onSave={saveCurrentFilters}
        />
      </View>
    </Modal>
  );
}

const SORT_WHEEL_OPTIONS = SORT_OPTIONS.map((option) => ({
  value: option.key as SortKey,
  label: option.label,
  key: option.key,
}));
