import { launchImageLibraryAsync } from 'expo-image-picker';

export const photoUri = (photo: string) => photo;
export async function pickPhoto(): Promise<string | null> {
  const picked = await launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
  return picked.assets?.[0]?.uri ?? null;
}
export function removePhoto(_photo: string) {}
