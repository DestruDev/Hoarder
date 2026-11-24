import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import type { CropRect, Size } from '@/lib/avatar-crop';
import { getProfile, saveProfile } from '@/lib/db';
import { supabase } from '@/lib/supabase';

// Profile pictures and banners: picked from the photo library or camera, cropped
// on our own crop screen (app/crop-avatar.tsx), shrunk to a JPEG, uploaded to the
// public `avatars` bucket as <uid>/avatar.jpg or <uid>/banner.jpg
// (supabase/migrations/20261108000002_avatars.sql), and saved as the profile's
// avatar_url or banner_url, which sync like any other profile field.

const BUCKET = 'avatars';

export type AvatarSource = 'library' | 'camera';
export type ProfilePhotoKind = 'avatar' | 'banner';

// Output size and where each kind lives. Banners are 3:1.
export const PROFILE_PHOTOS = {
  avatar: { file: 'avatar.jpg', width: 512, height: 512, field: 'avatarUrl', noun: 'profile picture' },
  banner: { file: 'banner.jpg', width: 1500, height: 500, field: 'bannerUrl', noun: 'banner' },
} as const;

// Returns the picked image's local uri, or null if cancelled.
export async function pickAvatarImage(source: AvatarSource): Promise<string | null> {
  // No allowsEditing: on iOS it swaps the modern photo picker for the old one,
  // which loads the whole library first (seconds). Cropping happens on our own
  // screen instead, the same on every device.
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    quality: 1,
  };

  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      throw new Error('Camera access is off. Turn it on in Settings to take a photo.');
    }
  }

  const result =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
  return result.canceled ? null : (result.assets[0]?.uri ?? null);
}

function client() {
  if (!supabase) {
    throw new Error('Profile pictures need Supabase. Add your project URL and key to .env.');
  }
  return supabase;
}

async function photoPath(kind: ProfilePhotoKind): Promise<string> {
  const { data } = await client().auth.getSession();
  const userId = data.session?.user.id;
  if (!userId) {
    throw new Error(`Sign in to change your ${PROFILE_PHOTOS[kind].noun}.`);
  }
  return `${userId}/${PROFILE_PHOTOS[kind].file}`;
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

async function setProfilePhoto(kind: ProfilePhotoKind, url: string | null): Promise<void> {
  const current = await getProfile();
  await saveProfile({ ...current, [PROFILE_PHOTOS[kind].field]: url });
}

// The photo's size as the crop screen and the cropper see it (orientation applied).
export async function measureImage(localUri: string): Promise<Size> {
  const rendered = await ImageManipulator.manipulate(localUri).renderAsync();
  return { width: rendered.width, height: rendered.height };
}

// Crops the image to `crop` (in the photo's pixels, already the kind's shape),
// uploads it as the signed-in user's avatar or banner and saves it to the
// profile. Returns the new URL.
export async function uploadProfilePhoto(kind: ProfilePhotoKind, localUri: string, crop: CropRect): Promise<string> {
  const { width, height } = PROFILE_PHOTOS[kind];
  const rendered = await ImageManipulator.manipulate(localUri)
    .crop(crop)
    .resize({ width, height })
    .renderAsync();
  const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true });
  if (!saved.base64) {
    throw new Error("Couldn't read the picture.");
  }

  const path = await photoPath(kind);
  const storage = client().storage.from(BUCKET);
  const { error } = await storage.upload(path, base64ToBytes(saved.base64), {
    contentType: 'image/jpeg',
    upsert: true,
  });
  if (error) {
    throw new Error(error.message || 'Failed to upload picture');
  }

  // Same path every time, so bust image caches with a version param.
  const url = `${storage.getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
  await setProfilePhoto(kind, url);
  return url;
}

export async function removeProfilePhoto(kind: ProfilePhotoKind): Promise<void> {
  const path = await photoPath(kind);
  const { error } = await client().storage.from(BUCKET).remove([path]);
  if (error) {
    throw new Error(error.message || `Failed to remove ${PROFILE_PHOTOS[kind].noun}`);
  }
  await setProfilePhoto(kind, null);
}
