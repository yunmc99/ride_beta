import { File, Paths } from 'expo-file-system';
import { launchImageLibraryAsync } from 'expo-image-picker';

// 앱을 업데이트하면 저장 폴더의 주소가 바뀔 수 있어서, 주소가 아니라 파일 이름만 저장한다.
export const photoUri = (photo: string) => new File(Paths.document, photo).uri;

/** 앨범에서 정사각형으로 잘라 고른다. 취소하면 null */
export async function pickPhoto(): Promise<string | null> {
  const picked = await launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.7,
  });
  const asset = picked.assets?.[0];
  if (!asset) return null;
  const name = `profile-${Date.now()}.jpg`;
  await new File(asset.uri).copy(new File(Paths.document, name));
  return name;
}

export function removePhoto(photo: string) {
  const file = new File(Paths.document, photo);
  if (file.exists) file.delete();
}
