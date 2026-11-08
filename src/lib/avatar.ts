import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import type { CropRect, Size } from '@/lib/avatar-crop';
import { getProfile, saveProfile } from '@/lib/db';
import { supabase } from '@/lib/supabase';

// Profile pictures: picked from the photo library or camera, cropped on our own
// crop screen (app/crop-avatar.tsx), shrunk to 512px JPEG, uploaded to the public `avatars` bucket as
// <uid>/avatar.jpg (supabase/migrations/20261108000002_avatars.sql), and saved
// as the profile's avatar_url, which syncs like any other profile field.

const BUCKET = 'avatars';
const SIZE = 512;

export type AvatarSource = 'library' | 'camera';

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

async function avatarPath(): Promise<string> {
  const { data } = await client().auth.getSession();
  const userId = data.session?.user.id;
  if (!userId) {
    throw new Error('Sign in to change your profile picture.');
  }
  return `${userId}/avatar.jpg`;
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

async function setProfileAvatar(avatarUrl: string | null): Promise<void> {
  const current = await getProfile();
  await saveProfile({ ...current, avatarUrl });
}

// The photo's size as the crop screen and the cropper see it (orientation applied).
export async function measureImage(localUri: string): Promise<Size> {
  const rendered = await ImageManipulator.manipulate(localUri).renderAsync();
  return { width: rendered.width, height: rendered.height };
}

// Crops the image to `crop` (a square, in the photo's pixels), uploads it as the
// signed-in user's avatar and saves it to the profile. Returns the new URL.
export async function uploadAvatar(localUri: string, crop: CropRect): Promise<string> {
  const rendered = await ImageManipulator.manipulate(localUri)
    .crop(crop)
    .resize({ width: SIZE, height: SIZE })
    .renderAsync();
  const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true });
  if (!saved.base64) {
    throw new Error("Couldn't read the picture.");
  }

  const path = await avatarPath();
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
  await setProfileAvatar(url);
  return url;
}

export async function removeAvatar(): Promise<void> {
  const path = await avatarPath();
  const { error } = await client().storage.from(BUCKET).remove([path]);
  if (error) {
    throw new Error(error.message || 'Failed to remove picture');
  }
  await setProfileAvatar(null);
}
