import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color } from '../ui/theme';
import { TopBar } from '../ui/TopBar';

export default function Friends() {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, { paddingTop: insets.top + 8 }]}>
      <TopBar title="Friends" />
      <Text style={styles.text}>아직 준비 중이에요. 친구와 팀을 만들고 서로 위치를 보는 기능이 여기에 들어갑니다.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.snow, paddingHorizontal: 24 },
  text: { fontSize: 17, lineHeight: 26, color: color.inkSoft, marginTop: 12 },
});
