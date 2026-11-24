import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { ActionSheetIOS, Platform } from 'react-native';

import { useAppSettings } from '@/components/app-settings';
import { AvatarMenu } from '@/components/avatar-menu';
import {
  pickAvatarImage,
  PROFILE_PHOTOS,
  removeProfilePhoto,
  type AvatarSource,
  type ProfilePhotoKind,
} from '@/lib/avatar';

const TITLES: Record<ProfilePhotoKind, string> = { avatar: 'Profile Picture', banner: 'Banner' };

// Choose from photos / take photo / remove, for the profile picture (Profile
// tab) or the banner (Edit Profile). Picking opens the crop screen, which
// uploads; removing deletes the file and clears the profile field. Screens
// reload the profile on the data version, so they pick up either change.
//
// iOS uses the native action sheet, whose callback runs only once it's fully
// gone: the photo picker silently fails to open if any modal is still on
// screen, and a React Native Modal can't reliably report when it's gone.
// Android uses our own menu (`menu`, to render somewhere on the screen).
export function useProfilePhotoMenu(onError: (message: string | null) => void): {
  open: (kind: ProfilePhotoKind, hasPhoto: boolean) => void;
  // The photo being removed, for a spinner.
  busy: ProfilePhotoKind | null;
  menu: ReactNode;
} {
  const router = useRouter();
  const { colorScheme } = useAppSettings();
  const [menuOpen, setMenuOpen] = useState(false);
  // Kept after closing, so the menu's title doesn't change while it fades out.
  const [menuKind, setMenuKind] = useState<ProfilePhotoKind>('avatar');
  const [menuHasPhoto, setMenuHasPhoto] = useState(false);
  const [busy, setBusy] = useState<ProfilePhotoKind | null>(null);

  async function change(kind: ProfilePhotoKind, source: AvatarSource) {
    try {
      const uri = await pickAvatarImage(source);
      if (uri) {
        onError(null);
        router.push({ pathname: '/crop-avatar', params: { uri, kind } });
      }
    } catch (pickError: unknown) {
      onError(pickError instanceof Error ? pickError.message : `Failed to change ${PROFILE_PHOTOS[kind].noun}`);
    }
  }

  async function remove(kind: ProfilePhotoKind) {
    setBusy(kind);
    try {
      await removeProfilePhoto(kind);
      onError(null);
    } catch (removeError: unknown) {
      onError(removeError instanceof Error ? removeError.message : `Failed to remove ${PROFILE_PHOTOS[kind].noun}`);
    } finally {
      setBusy(null);
    }
  }

  function open(kind: ProfilePhotoKind, hasPhoto: boolean) {
    if (Platform.OS !== 'ios') {
      setMenuKind(kind);
      setMenuHasPhoto(hasPhoto);
      setMenuOpen(true);
      return;
    }

    const options = ['Choose from Photos', 'Take Photo', ...(hasPhoto ? ['Remove Photo'] : []), 'Cancel'];
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title: TITLES[kind],
        options,
        cancelButtonIndex: options.length - 1,
        destructiveButtonIndex: hasPhoto ? 2 : undefined,
        userInterfaceStyle: colorScheme,
      },
      (index) => {
        if (index === 0) {
          void change(kind, 'library');
        } else if (index === 1) {
          void change(kind, 'camera');
        } else if (hasPhoto && index === 2) {
          void remove(kind);
        }
      },
    );
  }

  const menu = (
    <AvatarMenu
      visible={menuOpen}
      title={TITLES[menuKind]}
      hasAvatar={menuHasPhoto}
      onClose={() => setMenuOpen(false)}
      // The menu closes itself before calling these.
      onPick={(source) => void change(menuKind, source)}
      onRemove={() => void remove(menuKind)}
    />
  );

  return { open, busy, menu };
}
