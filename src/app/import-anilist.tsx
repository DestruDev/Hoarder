import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Pressable, View } from 'react-native';

import { ScreenScrollView, Text, TextInput } from '@/components/themed';
import { useColors } from '@/components/theme-colors';
import { normalizeAnilistUsername } from '@/lib/anilist-import';
import { runAnilistImport, type AnilistImportResult } from '@/lib/run-anilist-import';

// Settings → Account → Import from AniList.
export default function ImportAnilistScreen() {
  const colors = useColors();
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<AnilistImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  // Leaving the screen cancels the download (rows already being written finish).
  useEffect(() => () => abort.current?.abort(), []);

  const canImport = normalizeAnilistUsername(username).length > 0 && !running;

  async function handleImport() {
    if (!canImport) {
      return;
    }
    Keyboard.dismiss();
    setRunning(true);
    setError(null);
    setResult(null);
    abort.current = new AbortController();
    try {
      setResult(await runAnilistImport(username, abort.current.signal));
    } catch (importError: unknown) {
      if (!(importError instanceof Error && importError.name === 'AbortError')) {
        setError(importError instanceof Error ? importError.message : 'Import failed.');
      }
    } finally {
      setRunning(false);
    }
  }

  return (
    <ScreenScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 10 }}>
      <Text style={{ color: colors.textMuted }}>
        Adds your AniList anime and manga to your library, with your statuses, scores, progress and dates.
      </Text>
      <View style={{ gap: 4, marginBottom: 6 }}>
        <Bullet text="Titles already in your library are left as they are, so importing again is safe." />
        <Bullet text="Your list must be public on AniList. No AniList login needed." />
        <Bullet text="Imported titles never show up in feeds." />
      </View>

      <Text style={{ color: colors.textMuted }}>AniList username</Text>
      <TextInput
        value={username}
        onChangeText={(text) => {
          setUsername(text);
          setError(null);
        }}
        placeholder="username or anilist.co/user/… link"
        autoCapitalize="none"
        autoCorrect={false}
        editable={!running}
        returnKeyType="go"
        onSubmitEditing={handleImport}
      />

      <Pressable
        onPress={handleImport}
        disabled={!canImport}
        accessibilityRole="button"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          paddingVertical: 14,
          borderRadius: 10,
          backgroundColor: colors.accent,
          opacity: canImport ? 1 : 0.5,
          marginTop: 4,
        }}>
        {running ? <ActivityIndicator color={colors.onAccent} /> : null}
        <Text style={{ color: colors.onAccent, fontWeight: '600' }}>{running ? 'Importing…' : 'Import'}</Text>
      </Pressable>

      {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}

      {result ? (
        <View style={{ padding: 12, borderRadius: 10, backgroundColor: colors.surface, gap: 6, marginTop: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Ionicons name="checkmark-circle" size={20} color={colors.success} />
            <Text style={{ fontWeight: '600' }}>
              {result.added === 0
                ? 'Nothing new to add'
                : `Added ${result.added} ${result.added === 1 ? 'title' : 'titles'}`}
            </Text>
          </View>
          <Text style={{ color: colors.textMuted }}>
            {result.found} on AniList · {result.alreadyInLibrary} already in your library
            {result.unsupported > 0 ? ` · ${result.unsupported} skipped (novels, adult or unsupported)` : ''}
          </Text>
          {result.added > 0 ? (
            <Pressable onPress={() => router.navigate('/library')} accessibilityRole="button" style={{ marginTop: 4 }}>
              <Text style={{ color: colors.accent, fontWeight: '600' }}>Open Library</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </ScreenScrollView>
  );
}

function Bullet({ text }: { text: string }) {
  const colors = useColors();
  return (
    <View style={{ flexDirection: 'row', gap: 6 }}>
      <Text style={{ color: colors.textMuted }}>•</Text>
      <Text style={{ color: colors.textMuted, flex: 1, fontSize: 13 }}>{text}</Text>
    </View>
  );
}
