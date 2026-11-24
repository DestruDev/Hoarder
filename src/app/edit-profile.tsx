import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Keyboard, Modal, Pressable, View } from 'react-native';

import { useAuth } from '@/components/auth-provider';
import { EditSheet, type EditSheetHandle } from '@/components/edit-sheet';
import { MediaCover, MediaRow } from '@/components/media-cover';
import { useProfilePhotoMenu } from '@/components/profile-photo-menu';
import { ScreenScrollView, Text, TextInput } from '@/components/themed';
import { useColors } from '@/components/theme-colors';
import { getItems, getProfile, PROFILE_FAVORITE_LIMIT, saveProfile, type Item } from '@/lib/db';
import { matchesMediaName } from '@/lib/media-search';
import { mediaTypeLabel } from '@/lib/status-labels';
import {
  getPublicProfile,
  normalizeUsername,
  saveUsername,
  USERNAME_PATTERN,
  USERNAME_RULES,
} from '@/lib/social';
import { useDataVersion } from '@/lib/sync';

// Profile → pen: banner, name, username, bio and favorites, in the same sheet as
// the media editor. The picture changes by tapping it on the Profile tab. The
// banner uploads as soon as it's cropped (it doesn't wait for ✓). Name, bio and
// favorites are local and synced; the username lives only in Supabase, so it
// needs a connection to load and save.
export default function EditProfileScreen() {
  const colors = useColors();
  const router = useRouter();
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const sheetRef = useRef<EditSheetHandle>(null);

  const [loaded, setLoaded] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [library, setLibrary] = useState<Item[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  // null until the current username loads; stays null if it can't (offline).
  const [currentUsername, setCurrentUsername] = useState<string | null>(null);
  const [username, setUsername] = useState('');
  const [usernameNote, setUsernameNote] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bannerUrl, setBannerUrl] = useState<string | null>(null);
  const photoMenu = useProfilePhotoMenu(setError);

  // The banner saves on its own (crop screen, or removing it), which bumps the
  // data version; re-read just the banner so typed edits stay.
  const dataVersion = useDataVersion();
  useEffect(() => {
    let cancelled = false;
    getProfile()
      .then((row) => {
        if (!cancelled) {
          setBannerUrl(row.bannerUrl);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [dataVersion]);

  useEffect(() => {
    let cancelled = false;

    Promise.all([getProfile(), getItems()])
      .then(([row, items]) => {
        if (!cancelled) {
          setName(row.name ?? '');
          setDescription(row.description ?? '');
          setFavoriteIds(row.favoriteItemIds);
          setLibrary(items);
        }
      })
      .catch((loadError: unknown) => {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : 'Failed to load profile');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoaded(true);
        }
      });

    if (userId) {
      getPublicProfile(userId)
        .then((profile) => {
          if (!cancelled) {
            setCurrentUsername(profile.username ?? '');
            setUsername(profile.username ?? '');
          }
        })
        .catch(() => {
          if (!cancelled) {
            setUsernameNote("Couldn't load your username. Connect to the internet to change it.");
          }
        });
    }

    return () => {
      cancelled = true;
    };
  }, [userId]);

  // Chosen favorites still in the library, in order (removed items drop out).
  const favorites = useMemo(() => {
    const bySyncId = new Map<string, Item>();
    for (const item of library) {
      if (item.syncId) {
        bySyncId.set(item.syncId, item);
      }
    }
    return favoriteIds.flatMap((id) => {
      const item = bySyncId.get(id);
      return item ? [item] : [];
    });
  }, [favoriteIds, library]);

  // Re-reads the stored profile so the picture and banner (saved on their own,
  // or synced from another device) are kept as they are now.
  async function profileInput() {
    return {
      ...(await getProfile()),
      name,
      description,
      favoriteItemIds: favorites.flatMap((item) => (item.syncId ? [item.syncId] : [])),
    };
  }

  const usernameChanged = currentUsername != null && normalizeUsername(username) !== currentUsername;

  async function persist() {
    await saveProfile(await profileInput());
    if (usernameChanged) {
      try {
        const claimed = await saveUsername(username);
        setCurrentUsername(claimed);
        setUsername(claimed);
      } catch (usernameError: unknown) {
        // Put the field back to the username you still have, so the sheet can
        // close (nothing left unsaved) and the error says what you kept.
        setUsername(currentUsername ?? '');
        const reason = usernameError instanceof Error ? usernameError.message : 'Failed to change username.';
        throw new Error(currentUsername ? `${reason} You're still @${currentUsername}.` : reason);
      }
    }
  }

  async function handleSave() {
    if (saving) {
      return;
    }

    setSaving(true);
    setError(null);
    Keyboard.dismiss();
    try {
      await persist();
      sheetRef.current?.dismiss();
    } catch (saveError: unknown) {
      setError(saveError instanceof Error ? saveError.message : 'Failed to save profile');
      setSaving(false);
      sheetRef.current?.snapBack();
    }
  }

  // Dragging closed saves too. A new username can be rejected by the server (taken),
  // so in that case stay open and save as if ✓ was tapped, to show any error.
  function handleDragDismiss(): boolean {
    if (usernameChanged) {
      if (!USERNAME_PATTERN.test(normalizeUsername(username))) {
        // Same as a taken name: revert so the next close goes through.
        setUsername(currentUsername ?? '');
        setError(`Usernames are ${USERNAME_RULES}.${currentUsername ? ` You're still @${currentUsername}.` : ''}`);
        return false;
      }
      void handleSave();
      return false;
    }

    void profileInput().then(saveProfile).catch((saveError: unknown) => {
      console.error('[Hoarder] Failed to save profile on dismiss:', saveError);
    });
    return true;
  }

  return (
    <EditSheet
      ref={sheetRef}
      title="Edit Profile"
      closeLabel="Close profile editor"
      onSave={handleSave}
      saveDisabled={!loaded || saving}
      onDragDismiss={handleDragDismiss}>
      {!loaded ? (
        <Text style={{ padding: 16 }}>Loading...</Text>
      ) : (
        <ScreenScrollView
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          automaticallyAdjustKeyboardInsets
          contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 120 }}>
          <Text style={{ color: colors.textMuted }}>Banner</Text>
          {bannerUrl ? (
            <Pressable
              onPress={() => photoMenu.open('banner', true)}
              disabled={photoMenu.busy === 'banner'}
              accessibilityRole="button"
              accessibilityLabel="Change banner"
              style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
              <Image
                source={{ uri: bannerUrl }}
                style={{ width: '100%', aspectRatio: 3, borderRadius: 10, backgroundColor: colors.surface }}
                contentFit="cover"
                transition={150}
              />
              <View
                style={{
                  position: 'absolute',
                  right: 8,
                  bottom: 8,
                  width: 28,
                  height: 28,
                  borderRadius: 14,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: colors.surface,
                  borderWidth: 2,
                  borderColor: colors.background,
                }}>
                <Ionicons name="camera" size={13} color={colors.text} />
              </View>
              {photoMenu.busy === 'banner' ? (
                <View
                  style={{
                    position: 'absolute',
                    inset: 0,
                    borderRadius: 10,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: colors.overlay,
                  }}>
                  <ActivityIndicator color={colors.text} />
                </View>
              ) : null}
            </Pressable>
          ) : (
            <Pressable
              onPress={() => photoMenu.open('banner', false)}
              accessibilityRole="button"
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                paddingVertical: 12,
                borderRadius: 10,
                borderWidth: 1,
                borderStyle: 'dashed',
                borderColor: colors.border,
              }}>
              <Ionicons name="image-outline" size={18} color={colors.text} />
              <Text>Add banner</Text>
            </Pressable>
          )}

          <Text style={{ color: colors.textMuted, marginTop: 6 }}>Name</Text>
          <TextInput value={name} onChangeText={setName} placeholder="Profile name" autoCapitalize="words" />

          <Text style={{ color: colors.textMuted, marginTop: 6 }}>Username</Text>
          <View style={{ justifyContent: 'center' }}>
            <TextInput
              value={username}
              onChangeText={(text) => {
                setUsername(text);
                setError(null);
              }}
              placeholder="username"
              accessibilityLabel="Username"
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={21}
              editable={currentUsername != null}
              style={{ paddingLeft: 26 }}
            />
            {/* After the input so it draws on top of the input's background. */}
            <Text
              pointerEvents="none"
              style={{ position: 'absolute', left: 10, color: colors.textMuted }}
              accessibilityElementsHidden
              importantForAccessibility="no">
              @
            </Text>
          </View>
          <Text style={{ color: colors.textMuted, fontSize: 12 }}>
            {usernameNote ?? `How people find and follow you. ${USERNAME_RULES}`}
          </Text>

          <Text style={{ color: colors.textMuted, marginTop: 6 }}>Bio</Text>
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="Tell people about yourself (optional)"
            multiline
            style={{ minHeight: 96, textAlignVertical: 'top' }}
          />

          <Text style={{ color: colors.textMuted, marginTop: 6 }}>
            Favorites ({favorites.length}/{PROFILE_FAVORITE_LIMIT})
          </Text>
          {favorites.map((item, index) => (
            <View
              key={item.syncId ?? item.id}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                padding: 8,
                borderRadius: 10,
                backgroundColor: colors.surface,
              }}>
              <Text style={{ color: colors.textMuted, width: 16, textAlign: 'center' }}>{index + 1}</Text>
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: '/item/[id]',
                    params: { id: String(item.id), title: item.title, fromSheet: '1' },
                  })
                }
                accessibilityRole="link"
                accessibilityLabel={`Open ${item.title}`}
                style={({ pressed }) => ({
                  flex: 1,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  opacity: pressed ? 0.6 : 1,
                })}>
                <MediaCover uri={item.coverImageUrl} width={36} height={50} />
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1}>{item.title}</Text>
                  <Text style={{ color: colors.textMuted, fontSize: 12 }}>
                    {mediaTypeLabel(item.mediaType, item.mangaOrigin)}
                  </Text>
                </View>
              </Pressable>
              <Pressable
                onPress={() => setFavoriteIds((ids) => ids.filter((id) => id !== item.syncId))}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={`Remove ${item.title} from favorites`}
                style={{ padding: 4 }}>
                <Ionicons name="close" size={20} color={colors.textMuted} />
              </Pressable>
            </View>
          ))}
          {favorites.length < PROFILE_FAVORITE_LIMIT ? (
            <Pressable
              onPress={() => setPickerOpen(true)}
              accessibilityRole="button"
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                paddingVertical: 12,
                borderRadius: 10,
                borderWidth: 1,
                borderStyle: 'dashed',
                borderColor: colors.border,
              }}>
              <Ionicons name="add" size={18} color={colors.text} />
              <Text>Add favorite</Text>
            </Pressable>
          ) : null}
          <Text style={{ color: colors.textMuted, fontSize: 12 }}>
            Shown on your profile, in this order, to anyone who can see your library.
          </Text>

          {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}
        </ScreenScrollView>
      )}
      <FavoritePicker
        visible={pickerOpen}
        library={library}
        excluded={favoriteIds}
        onClose={() => setPickerOpen(false)}
        onPick={(item) => {
          const syncId = item.syncId;
          if (syncId) {
            setFavoriteIds((ids) => [...ids, syncId].slice(0, PROFILE_FAVORITE_LIMIT));
          }
          setPickerOpen(false);
        }}
      />
      {photoMenu.menu}
    </EditSheet>
  );
}

// Your library, searchable; tap a title to add it to your favorites.
function FavoritePicker({
  visible,
  library,
  excluded,
  onClose,
  onPick,
}: {
  visible: boolean;
  library: Item[];
  excluded: string[];
  onClose: () => void;
  onPick: (item: Item) => void;
}) {
  const colors = useColors();
  const [query, setQuery] = useState('');
  const choices = library.filter(
    (item) => item.syncId && !excluded.includes(item.syncId) && matchesMediaName(item.title, query),
  );

  function close() {
    setQuery('');
    onClose();
  }

  return (
    <Modal supportedOrientations={['portrait', 'landscape']} visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, gap: 12 }}>
          <Text style={{ flex: 1, fontSize: 17, fontWeight: '600' }}>Add favorite</Text>
          <Pressable onPress={close} hitSlop={8} accessibilityRole="button" accessibilityLabel="Close">
            <Ionicons name="close" size={24} color={colors.text} />
          </Pressable>
        </View>
        <View style={{ padding: 16 }}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search your library"
            autoCorrect={false}
            returnKeyType="search"
          />
        </View>
        <FlatList
          data={choices}
          keyExtractor={(item) => String(item.id)}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32, gap: 12 }}
          ListEmptyComponent={
            <Text style={{ color: colors.textMuted }}>
              {library.length === 0 ? 'Add titles to your library first.' : 'No matching titles.'}
            </Text>
          }
          renderItem={({ item }) => (
            <Pressable
              onPress={() => {
                setQuery('');
                onPick(item);
              }}
              accessibilityRole="button">
              <MediaRow
                title={item.title}
                subtitle={mediaTypeLabel(item.mediaType, item.mangaOrigin)}
                rating={item.rating}
                coverImageUrl={item.coverImageUrl}
              />
            </Pressable>
          )}
        />
      </View>
    </Modal>
  );
}
