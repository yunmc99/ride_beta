import { StyleSheet, Text, View } from 'react-native';
import { color } from './theme';

/** 이름표가 붙은 숫자 하나 */
export function Stat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <View style={styles.box} accessible accessibilityLabel={`${label} ${value}${unit ?? ''}`}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value} numberOfLines={1} adjustsFontSizeToFit>
        {value}
        {unit ? <Text style={styles.unit}> {unit}</Text> : null}
      </Text>
    </View>
  );
}

/** 화면에서 가장 큰 숫자: 총 이동거리 */
export function Hero({ value, label, size = 104 }: { value: string; label: string; size?: number }) {
  return (
    <View accessible accessibilityLabel={`${label} ${value}킬로미터`}>
      <Text style={styles.heroLabel}>{label}</Text>
      <Text style={[styles.hero, { fontSize: size, lineHeight: size * 1.08 }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
        <Text style={{ fontSize: size * 0.3, lineHeight: size * 0.36, letterSpacing: 0 }}> km</Text>
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: '50%', paddingVertical: 10, paddingRight: 12 },
  label: { fontSize: 15, color: color.ink, opacity: 0.75, marginBottom: 2 },
  value: { fontSize: 32, fontWeight: '700', color: color.ink, fontVariant: ['tabular-nums'] },
  unit: { fontSize: 17, fontWeight: '600' },
  heroLabel: { fontSize: 18, fontWeight: '600', color: color.ink },
  hero: { fontWeight: '900', color: color.ink, letterSpacing: -3, fontVariant: ['tabular-nums'] },
});
