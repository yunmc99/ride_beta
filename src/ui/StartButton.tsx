import { useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { storage } from '../storage';
import { startTracking, type StartResult } from '../tracking';
import { color } from './theme';

type Problem = Exclude<StartResult, 'ok'>;
const PROBLEM: Record<Problem, string> = {
  denied: '위치 권한이 꺼져 있어 기록할 수 없어요. 설정에서 위치를 "앱을 사용하는 동안"으로 바꿔 주세요.',
  approximate: '대략적인 위치만 허용되어 있어요. 설정에서 "정확한 위치"를 켜 주세요.',
  failed: '기록을 시작하지 못했어요. 앱을 껐다 켠 뒤 다시 눌러 주세요.',
  off: '휴대폰의 위치 서비스가 꺼져 있어요. 켠 다음 다시 시작해 주세요.',
};

/** 화면 가운데의 큰 동그란 버튼. 기록 중이면 라이딩 화면으로 돌아가는 버튼이 된다 */
export function StartButton({ active, onStarted }: { active: boolean; onStarted: () => void }) {
  const [problem, setProblem] = useState<Problem | null>(null);
  const [busy, setBusy] = useState(false);

  const press = async () => {
    if (busy) return;
    if (!active) {
      setBusy(true);
      const result = await startTracking().finally(() => setBusy(false));
      if (result !== 'ok') return setProblem(result);
      storage.startRide(Date.now());
    }
    setProblem(null);
    onStarted();
  };

  return (
    <View style={styles.box}>
      <Pressable
        onPress={press}
        accessibilityRole="button"
        accessibilityLabel={active ? '기록 중인 라이딩 보기' : '라이딩 시작'}
        accessibilityState={{ busy }}
        style={({ pressed }) => [styles.circle, active && styles.active, (pressed || busy) && styles.pressed]}
      >
        <Text style={[styles.text, active && styles.activeText]}>{active ? '기록 중' : 'START'}</Text>
        {active && <Text style={styles.sub}>눌러서 보기</Text>}
      </Pressable>
      {problem && (
        <View style={styles.problem}>
          <Text style={styles.problemText}>{PROBLEM[problem]}</Text>
          {problem !== 'off' && Platform.OS !== 'web' && (
            <Pressable onPress={() => Linking.openSettings()} accessibilityRole="button" hitSlop={12}>
              <Text style={styles.link}>설정 열기</Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center' },
  circle: {
    width: 208,
    height: 208,
    borderRadius: 104,
    backgroundColor: color.run,
    alignItems: 'center',
    justifyContent: 'center',
  },
  active: { backgroundColor: color.ink },
  pressed: { opacity: 0.8 },
  text: { fontSize: 42, fontWeight: '900', color: color.ink },
  activeText: { color: color.run, fontSize: 36 },
  sub: { fontSize: 17, fontWeight: '600', color: color.white, marginTop: 4 },
  problem: { marginTop: 20, gap: 8, alignItems: 'center' },
  problemText: { fontSize: 16, lineHeight: 24, color: color.danger, textAlign: 'center' },
  link: { fontSize: 16, fontWeight: '600', color: color.ink, textDecorationLine: 'underline' },
});
