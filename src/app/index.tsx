import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { km, seasonOf } from '../core/format';
import { distanceOf, storage, type Ride } from '../storage';
import { addDemoHistory, startDemoRide } from '../tracking/demo';
import { StartButton } from '../ui/StartButton';
import { Hero } from '../ui/Stat';
import { color } from '../ui/theme';
import { TopBar } from '../ui/TopBar';

const DEMO = __DEV__ || Platform.OS === 'web' || process.env.EXPO_PUBLIC_DEMO === '1';

export default function Home() {
  const insets = useSafeAreaInsets();
  const [rides, setRides] = useState<Ride[]>([]);
  const [active, setActive] = useState(false);

  const load = useCallback(() => {
    setRides(storage.finishedRides());
    setActive(storage.activeRide() !== null);
  }, []);
  useFocusEffect(load);

  const season = seasonOf(Date.now());
  const mine = rides.filter((r) => seasonOf(r.startedAt) === season && !r.stats?.free);
  const total = mine.reduce((sum, r) => sum + distanceOf(r.stats), 0);
  const runs = mine.reduce((sum, r) => sum + (r.stats?.runCount ?? 0), 0);
  const days = new Set(mine.map((r) => new Date(r.startedAt).toDateString())).size;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 20 }]}
    >
      <TopBar title="Ride Beta" />
      <View style={styles.season}>
        <Hero label={`${season} 시즌 총 이동거리`} value={km(total, 1)} size={72} />
        <Text style={styles.sub}>
          {days}일 동안 {runs}번 내려왔어요
        </Text>
      </View>

      <View style={styles.center}>
        <StartButton active={active} onStarted={() => router.push('/ride')} />
      </View>

      {DEMO && !active && (
        <View style={styles.demo}>
          <Pressable
            onPress={() => {
              startDemoRide();
              router.push('/ride');
            }}
            hitSlop={8}
          >
            <Text style={styles.link}>데모 라이딩</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              addDemoHistory();
              load();
            }}
            hitSlop={8}
          >
            <Text style={styles.link}>데모 기록 채우기</Text>
          </Pressable>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.snow },
  content: { flexGrow: 1, paddingHorizontal: 24 },
  season: { marginTop: 16 },
  sub: { fontSize: 17, color: color.inkSoft, marginTop: 4 },
  center: { flex: 1, justifyContent: 'center', paddingVertical: 32 },
  link: { fontSize: 16, fontWeight: '600', color: color.ink, textDecorationLine: 'underline' },
  demo: { flexDirection: 'row', justifyContent: 'center', gap: 28 },
});
