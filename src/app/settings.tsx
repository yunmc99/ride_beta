import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { pickPhoto, removePhoto } from '../profile/photo';
import { storage, type Profile } from '../storage';
import { Avatar } from '../ui/Avatar';
import { color } from '../ui/theme';
import { TopBar } from '../ui/TopBar';

export default function Settings() {
  const insets = useSafeAreaInsets();
  const [profile, setProfile] = useState<Profile>(() => storage.getProfile());
  const [failed, setFailed] = useState(false);

  // 고치는 즉시 저장한다. 저장 버튼을 깜빡할 일이 없다.
  const save = (next: Profile) => {
    storage.saveProfile(next);
    setProfile(next);
  };
  const changePhoto = async () => {
    try {
      const photo = await pickPhoto();
      if (!photo) return;
      const old = profile.photo;
      save({ ...profile, photo });
      if (old) removePhoto(old);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 40, paddingHorizontal: 24 }}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <TopBar title="Settings" />

      <Pressable
        onPress={changePhoto}
        accessibilityRole="button"
        accessibilityLabel="프로필 사진 바꾸기"
        style={styles.photo}
      >
        <Avatar profile={profile} size={148} />
        <Text style={styles.link}>{profile.photo ? '사진 바꾸기' : '사진 고르기'}</Text>
      </Pressable>
      {failed && <Text style={styles.error}>사진을 불러오지 못했어요. 다른 사진으로 다시 해 주세요.</Text>}
      {profile.photo && (
        <Pressable
          onPress={() => {
            removePhoto(profile.photo!);
            save({ ...profile, photo: null });
          }}
          accessibilityRole="button"
          hitSlop={10}
        >
          <Text style={styles.remove}>사진 지우기</Text>
        </Pressable>
      )}

      <Text style={styles.label}>이름</Text>
      <TextInput
        style={styles.input}
        value={profile.name}
        onChangeText={(name) => save({ ...profile, name })}
        placeholder="팀원에게 보일 이름"
        placeholderTextColor={color.inkSoft}
        maxLength={12}
        returnKeyType="done"
        accessibilityLabel="이름"
      />

      <Text style={styles.label}>아이디</Text>
      <TextInput
        style={styles.input}
        value={profile.handle}
        onChangeText={(text) => save({ ...profile, handle: text.toLowerCase().replace(/[^a-z0-9_]/g, '') })}
        placeholder="영어, 숫자, _"
        placeholderTextColor={color.inkSoft}
        maxLength={15}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="done"
        accessibilityLabel="아이디"
      />
      <Text style={styles.note}>아직은 이 휴대폰에만 저장돼요. 로그인이 추가되면 다른 사람과 겹치는지 확인합니다.</Text>

      <Text style={styles.label}>비밀번호</Text>
      <Text style={styles.later}>로그인이 추가되면 여기서 설정할 수 있어요.</Text>

      <Text style={styles.label}>팀 지도에서 보일 모습</Text>
      <View style={styles.preview}>
        <Avatar profile={profile} size={56} />
        <View style={styles.stem} />
        <Text style={styles.previewName}>{profile.name.trim() || '이름 없음'}</Text>
      </View>
      <Text style={styles.note}>팀 위치 공유가 추가되면 이 아이콘이 지도에서 내 위치로 표시됩니다.</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.snow },
  later: { fontSize: 16, lineHeight: 24, color: color.inkSoft },
  photo: { alignItems: 'center', gap: 12, marginTop: 16 },
  link: { fontSize: 17, fontWeight: '600', color: color.ink, textDecorationLine: 'underline' },
  remove: { fontSize: 15, color: color.inkSoft, textAlign: 'center', marginTop: 12 },
  error: { fontSize: 15, color: color.danger, textAlign: 'center', marginTop: 10 },
  label: { fontSize: 16, fontWeight: '700', color: color.ink, marginTop: 34, marginBottom: 8 },
  input: {
    height: 60,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: color.line,
    backgroundColor: color.white,
    paddingHorizontal: 18,
    fontSize: 20,
    fontWeight: '600',
    color: color.ink,
  },
  preview: {
    height: 170,
    borderRadius: 16,
    backgroundColor: color.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stem: { width: 3, height: 12, backgroundColor: color.run },
  previewName: { color: color.white, fontSize: 16, fontWeight: '700', marginTop: 6 },
  note: { fontSize: 14, lineHeight: 21, color: color.inkSoft, marginTop: 10 },
});
