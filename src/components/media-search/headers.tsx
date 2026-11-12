import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Pressable, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/themed';
import { useColors } from '@/components/theme-colors';
import { isReleaseFilterActive, isMediaFilterActive, isStatusFilterActive } from '@/lib/media-search';
import { browseTabFor, isSortActive } from '@/lib/media-sort';

import { useActiveTab, useMediaSearch } from './context';

// Tab headers with the title, filter and search buttons, and the animated
// search bar.

export function HeaderSearchButton() {
  const colors = useColors();
  const { openSearch } = useMediaSearch();

  return (
    <Pressable
      onPress={openSearch}
      onPressIn={openSearch}
      hitSlop={8}
      accessibilityLabel="Search"
      style={{
        width: 44,
        height: 44,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 4,
      }}>
      <Ionicons name="search" size={22} color={colors.text} />
    </Pressable>
  );
}

export function HeaderFilterButton() {
  const colors = useColors();
  const tab = useActiveTab();
  const { filter, feedFilter, sort, statusFilter, releaseFilter, genreFilter, dateRules, openFilter } =
    useMediaSearch();
  const active =
    tab === 'index'
      ? feedFilter.length > 0
      : isMediaFilterActive(filter) ||
        isSortActive(sort, browseTabFor(tab)) ||
        genreFilter.length > 0 ||
        dateRules.length > 0 ||
        isStatusFilterActive(statusFilter, tab === 'explore') ||
        isReleaseFilterActive(releaseFilter);

  return (
    <Pressable
      onPress={openFilter}
      onPressIn={openFilter}
      hitSlop={8}
      accessibilityLabel="Filter"
      style={{
        width: 44,
        height: 44,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Ionicons name={active ? 'funnel' : 'funnel-outline'} size={22} color={colors.text} />
    </Pressable>
  );
}

export function HeaderSearchBar({
  open,
  onHidden,
  autoFocus,
}: {
  open: boolean;
  onHidden: () => void;
  autoFocus: boolean;
}) {
  const colors = useColors();
  const tab = useActiveTab();
  const inputRef = useRef<TextInput>(null);
  const progress = useRef(new Animated.Value(0)).current;
  const { query, setQuery, closeSearch } = useMediaSearch();
  const placeholder = tab === 'settings' ? 'Search settings' : 'Search';

  useEffect(() => {
    if (open) {
      Animated.spring(progress, {
        toValue: 1,
        friction: 6.5,
        tension: 68,
        useNativeDriver: false,
      }).start();
      return;
    }

    inputRef.current?.blur();
    Animated.timing(progress, {
      toValue: 0,
      duration: 180,
      useNativeDriver: false,
    }).start(({ finished }) => {
      if (finished) {
        onHidden();
      }
    });
  }, [onHidden, open, progress]);

  useEffect(() => {
    if (!open || !autoFocus) {
      return;
    }

    const timeout = setTimeout(() => {
      inputRef.current?.focus();
    }, 80);

    return () => clearTimeout(timeout);
  }, [autoFocus, open]);

  return (
    <Animated.View
      pointerEvents={open ? 'auto' : 'none'}
      style={{
        flex: 1,
        justifyContent: 'center',
        paddingHorizontal: 16,
        opacity: progress,
      }}>
      <Animated.View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: colors.searchBarBackground,
          borderColor: colors.border,
          borderWidth: 1,
          borderRadius: 10,
          paddingLeft: 10,
          minHeight: 36,
          transform: [
            {
              translateX: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [28, 0],
              }),
            },
            {
              scale: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [0.9, 1],
              }),
            },
          ],
        }}>
        <Ionicons name="search" size={18} color={colors.placeholder} style={{ marginRight: 8 }} />
        <TextInput
          ref={inputRef}
          value={query}
          onChangeText={(text) => setQuery(text)}
          placeholder={placeholder}
          placeholderTextColor={colors.placeholder}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          underlineColorAndroid="transparent"
          style={{
            flex: 1,
            color: colors.text,
            fontSize: 17,
            paddingVertical: 6,
          }}
        />
        <Pressable
          onPress={closeSearch}
          onPressIn={closeSearch}
          hitSlop={8}
          style={{ paddingHorizontal: 12, paddingVertical: 6 }}>
          <Ionicons name="close" size={22} color={colors.text} />
        </Pressable>
      </Animated.View>
    </Animated.View>
  );
}

export function TabSearchHeader({
  title,
  showFilter = false,
  showSearch = true,
  extraAction,
  leftAction,
}: {
  title: string;
  showFilter?: boolean;
  showSearch?: boolean;
  // A 44pt header button shown before the filter/search buttons.
  extraAction?: ReactNode;
  // A 44pt header button on the left, e.g. Back on a pushed screen.
  leftAction?: ReactNode;
}) {
  const actionCount = (extraAction ? 1 : 0) + (showFilter ? 1 : 0) + (showSearch ? 1 : 0);
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const tab = useActiveTab();
  const { isSearching } = useMediaSearch();
  const [barVisible, setBarVisible] = useState(showSearch && isSearching);
  // A pushed screen with its own header (leftAction) is always the current one.
  const isCurrentTab =
    leftAction != null ||
    (title === 'Library' && tab === 'library') ||
    (title === 'Explore' && tab === 'explore') ||
    (title === 'Settings' && tab === 'settings');
  const showBar = showSearch && barVisible;

  useEffect(() => {
    if (showSearch && isSearching) {
      setBarVisible(true);
    }
  }, [isSearching, showSearch]);

  return (
    <View style={{ backgroundColor: colors.background, paddingTop: insets.top }}>
      <View style={{ height: 44, justifyContent: 'center' }}>
        {showBar ? (
          <HeaderSearchBar
            open={isSearching}
            autoFocus={isCurrentTab}
            onHidden={() => setBarVisible(false)}
          />
        ) : (
          <>
            <Text
              style={{
                textAlign: 'center',
                fontSize: 17,
                fontWeight: '600',
                marginHorizontal: actionCount >= 2 ? 96 : 52,
              }}>
              {title}
            </Text>
            {leftAction ? (
              <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, justifyContent: 'center' }}>
                {leftAction}
              </View>
            ) : null}
            <View
              style={{
                position: 'absolute',
                right: 0,
                top: 0,
                bottom: 0,
                flexDirection: 'row',
                alignItems: 'center',
              }}>
              {extraAction}
              {showFilter ? <HeaderFilterButton /> : null}
              {showSearch ? <HeaderSearchButton /> : null}
            </View>
          </>
        )}
      </View>
    </View>
  );
}

export function FeedHeader({ onFindPeople }: { onFindPeople: () => void }) {
  const colors = useColors();

  return (
    <TabSearchHeader
      title="Feed"
      showFilter
      showSearch={false}
      extraAction={
        <Pressable
          onPress={onFindPeople}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Find people"
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="person-add-outline" size={22} color={colors.text} />
        </Pressable>
      }
    />
  );
}

export function LibrarySearchHeader() {
  return <TabSearchHeader title="Library" showFilter />;
}

export function ExploreSearchHeader() {
  return <TabSearchHeader title="Explore" showFilter />;
}

export function SettingsSearchHeader() {
  return <TabSearchHeader title="Settings" />;
}
