import { Image, StyleSheet, Text, View } from 'react-native';
import { photoUri } from '../profile/photo';
import type { Profile } from '../storage';
import { color } from './theme';

/** 동그란 프로필 사진. 팀 지도에서 내 위치 아이콘으로도 쓴다 */
export function Avatar({ profile, size }: { profile: Profile; size: number }) {
  const ring = Math.max(2, Math.round(size / 18));
  return (
    <View style={[styles.circle, { width: size, height: size, borderRadius: size / 2, borderWidth: ring }]}>
      {profile.photo ? (
        <Image source={{ uri: photoUri(profile.photo) }} style={styles.photo} accessibilityIgnoresInvertColors />
      ) : (
        <Text style={[styles.initial, { fontSize: size * 0.42 }]}>{profile.name.trim()[0] ?? '나'}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    backgroundColor: color.ink,
    borderColor: color.run,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photo: { width: '100%', height: '100%' },
  initial: { color: color.white, fontWeight: '800' },
});
