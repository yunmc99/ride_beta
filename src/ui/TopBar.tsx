import { StyleSheet, Text, View } from 'react-native';
import { MenuButton } from './Menu';
import { color } from './theme';

/** 메인 화면들의 맨 위 줄: 왼쪽에 제목, 오른쪽에 메뉴 버튼 */
export function TopBar({ title }: { title: string }) {
  return (
    <View style={styles.bar}>
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      <MenuButton />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 24, fontWeight: '800', color: color.ink },
});
