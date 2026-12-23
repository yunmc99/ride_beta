import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { dateLabel, km, seasonOf } from '../core/format';
import { findResort } from '../core/resorts';
import type { RideStats } from '../core/types';
import { storage, type Ride } from '../storage';
import { startTracking, type StartResult } from '../tracking';
import { addDemoHistory, startDemoRide } from '../tracking/demo';
import { Avatar } from '../ui/Avatar';
import { Hero } from '../ui/Stat';
import { color } from '../ui/theme';

const DEMO = __DEV__ || Platform.OS === 'web' || process.env.EXPO_PUBLIC_DEMO === '1';

const PROBLEM: Record<Exclude<StartResult, 'ok'>, string> = {
  denied: '위치 권한이 꺼져 있어 기록할 수 없어요. 설정에서 위치를 "앱을 사용하는 동안"으로 바꿔 주세요.',
  approximate: '대략적인 위치만 허용되어 있어요. 설정에서 "정확한 위치"를 켜 주세요.',
  failed: '기록을 시작하지 못했어요. 앱을 껐다 켠 뒤 다시 눌러 주세요.',
  off: '휴대폰의 위치 서비스가 꺼져 있어요. 켠 다음 다시 시작해 주세요.',
};

const distanceOf = (s: RideStats | null) => (s ? (s.free?.distance ?? s.runDistance) : 0);

export default function Home() {
  const insets = useSafeAreaInsets();
  const [rides, setRides] = useState<Ride[]>([]);
  const [problem, setProblem] = useState<Exclude<StartResult, 'ok'> | null>(null);
  const [active, setActive] = useState(false);
  const [profile, setProfile] = useState(() => storage.getProfile());

  const load = useCallback(() => {
    setRides(storage.finishedRides());
    setActive(storage.activeRide() !== null);
    setProfile(storage.getProfile());
  }, []);
  useFocusEffect(load);

  const start = async () => {
    if (!active) {
      const result = await startTracking();
      if (result !== 'ok') return setProblem(result);
      storage.startRide(Date.now());
    }
    setProblem(null);
    router.push('/ride');
  };

  const season = seasonOf(Date.now());
  const mine = rides.filter((r) => seasonOf(r.startedAt) === season && !r.stats?.free);
  const total = mine.reduce((sum, r) => sum + distanceOf(r.stats), 0);
  const runs = mine.reduce((sum, r) => sum + (r.stats?.runCount ?? 0), 0);
  const days = new Set(mine.map((r) => new Date(r.startedAt).toDateString())).size;

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <FlatList
        data={rides}
        keyExtractor={(r) => String(r.id)}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={styles.header}>
            <Pressable
              onPress={() => router.push('/profile')}
              accessibilityRole="button"
              accessibilityLabel="내 프로필"
              hitSlop={10}
              style={styles.me}
            >
              <Avatar profile={profile} size={48} />
              <Text style={styles.name}>{profile.name.trim() || '프로필 만들기'}</Text>
            </Pressable>
            <Hero label={`${season} 시즌 총 이동거리`} value={km(total, 1)} size={88} />
            <Text style={styles.sub}>
              {days}일 동안 {runs}번 내려왔어요
            </Text>
          </View>
        }
        ListEmptyComponent={
          <Text style={styles.empty}>아직 기록이 없어요. 리프트를 타기 전에 아래 버튼을 눌러 주세요.</Text>
        }
        renderItem={({ item }) => (
          <Pressable
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            onPress={() => router.push(`/rides/${item.id}`)}
            accessibilityRole="button"
          >
            <View style={styles.rowMain}>
              <Text style={styles.place}>{findResort(item.stats?.resortId ?? null)?.name ?? '스키장 밖'}</Text>
              <Text style={styles.date}>
                {dateLabel(item.startedAt)}
                {item.stats?.free ? '' : ` · ${item.stats?.runCount ?? 0}번`}
              </Text>
            </View>
            <Text style={styles.distance}>
              {km(distanceOf(item.stats))}
              <Text style={styles.unit}> km</Text>
            </Text>
          </Pressable>
        )}
      />

      <View style={[styles.footer, { paddingBottom: insets.bottom + 16 }]}>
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
        <Pressable
          style={({ pressed }) => [styles.start, pressed && { opacity: 0.8 }]}
          onPress={start}
          accessibilityRole="button"
        >
          <Text style={styles.startText}>{active ? '기록 중인 라이딩 보기' : '라이딩 시작'}</Text>
        </Pressable>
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
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.snow },
  list: { paddingHorizontal: 24, paddingBottom: 24 },
  header: { paddingTop: 16, paddingBottom: 28 },
  me: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 28, alignSelf: 'flex-start' },
  name: { fontSize: 18, fontWeight: '700', color: color.ink },
  sub: { fontSize: 17, color: color.inkSoft, marginTop: 4 },
  empty: { fontSize: 17, lineHeight: 26, color: color.inkSoft },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 18, borderTopWidth: 1, borderColor: color.line },
  pressed: { opacity: 0.5 },
  rowMain: { flex: 1, paddingRight: 12 },
  place: { fontSize: 18, fontWeight: '700', color: color.ink },
  date: { fontSize: 15, color: color.inkSoft, marginTop: 3 },
  distance: { fontSize: 28, fontWeight: '800', color: color.ink, fontVariant: ['tabular-nums'] },
  unit: { fontSize: 15, fontWeight: '600' },
  footer: { paddingHorizontal: 24, paddingTop: 12 },
  start: { height: 76, borderRadius: 20, backgroundColor: color.run, justifyContent: 'center' },
  startText: { fontSize: 24, fontWeight: '800', color: color.ink, textAlign: 'center' },
  problem: { marginBottom: 14, gap: 8 },
  problemText: { fontSize: 16, lineHeight: 24, color: color.danger },
  link: { fontSize: 16, fontWeight: '600', color: color.ink, textDecorationLine: 'underline' },
  demo: { flexDirection: 'row', justifyContent: 'center', gap: 28, marginTop: 16 },
});
