import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { clock, km, kmh, meters } from '../core/format';
import type { Segment } from '../core/types';
import { storage, type Ride } from '../storage';
import { stopTracking } from '../tracking';
import { useLiveRide } from '../tracking/useLiveRide';
import { HoldButton } from '../ui/HoldButton';
import { StartButton } from '../ui/StartButton';
import { Hero, Stat } from '../ui/Stat';
import { activityColor, activityLabel, color } from '../ui/theme';
import { TopBar } from '../ui/TopBar';

export default function RideScreen() {
  const insets = useSafeAreaInsets();
  const [ride, setRide] = useState(() => storage.activeRide());
  if (ride) return <LiveRide ride={ride} />;
  return (
    <View style={[styles.idle, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 20 }]}>
      <TopBar title="Ride" />
      <View style={styles.idleBody}>
        <StartButton active={false} onStarted={() => setRide(storage.activeRide())} />
        <Text style={styles.idleText}>리프트를 타기 전에 눌러 주세요. 화면을 꺼도 끝낼 때까지 기록해요.</Text>
      </View>
    </View>
  );
}

function LiveRide({ ride }: { ride: Ride }) {
  const insets = useSafeAreaInsets();
  const { live, finish } = useLiveRide(ride);
  if (!live) return null;
  const { stats, activity } = live;
  const runs = stats.segments.filter((s) => s.kind === 'run');
  const lastRun = runs[runs.length - 1];
  const onRun = activity === 'run';
  const best = runs.length > 1 && lastRun !== undefined && lastRun.maxSpeed >= stats.maxSpeed;

  const end = async () => {
    await stopTracking();
    finish();
    router.replace(`/rides/${ride.id}`);
  };

  return (
    <View style={[styles.screen, { backgroundColor: activityColor[activity], paddingTop: insets.top + 8 }]}>
      <ScrollView contentContainerStyle={styles.body}>
        <TopBar title={live.lastFix === null ? '위치 찾는 중' : activityLabel[activity]} />
        <Text style={styles.place}>{live.resortName ?? (live.lastFix === null ? '' : '스키장 밖')}</Text>

        <Hero label="총 이동거리" value={km(stats.free?.distance ?? stats.runDistance)} />

        {stats.free ? (
          <Text style={styles.free}>스키장 밖에서는 움직인 거리를 모두 셉니다.</Text>
        ) : (
          <Text style={styles.runCount}>{stats.runCount}번 내려옴</Text>
        )}

        {lastRun && (
          <View style={styles.lastRun}>
            <Text style={styles.lastRunTitle}>
              {onRun ? '이번 활강' : '방금 활강'}
              {lastRun.names.length > 0 && ` · ${lastRun.names.join(' → ')}`}
            </Text>
            <View style={styles.lastRunRow}>
              <Text style={styles.topSpeed}>
                {kmh(lastRun.maxSpeed)}
                <Text style={styles.topSpeedUnit}> km/h 최고</Text>
              </Text>
              {!onRun && best && <Text style={styles.best}>오늘 최고 기록!</Text>}
            </View>
            <Text style={styles.lastRunSub}>
              {km(lastRun.distance)} km · {clock(lastRun.endT - lastRun.startT)} · 평균 {kmh(averageSpeed(lastRun))}{' '}
              km/h
            </Text>
          </View>
        )}

        <View style={styles.grid}>
          <Stat label="시간" value={clock(Date.now() - ride.startedAt)} />
          <Stat label="지금 속력" value={kmh(live.speed)} unit="km/h" />
          <Stat label="오늘 최고속력" value={kmh(stats.free?.maxSpeed ?? stats.maxSpeed)} unit="km/h" />
          <Stat label="내려온 높이" value={meters(stats.vertical)} unit="m" />
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 16 }]}>
        <Text style={styles.signal}>{signal(live.lastFix, live.acc)}</Text>
        <HoldButton label="꾹 눌러서 끝내기" onDone={end} />
      </View>
    </View>
  );
}

const averageSpeed = (s: Segment) => (s.movingMs > 0 ? s.distance / (s.movingMs / 1000) : 0);

function signal(lastFix: number | null, acc: number | null): string {
  if (lastFix === null) return '하늘이 보이는 곳에 잠시 있어 주세요';
  const silent = Math.round((Date.now() - lastFix) / 1000);
  if (silent > 15) return `GPS 신호 없음 (${clock(silent * 1000)})`;
  return `GPS 오차 약 ${Math.round(acc ?? 0)}m`;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { paddingHorizontal: 24, paddingBottom: 24 },
  idle: { flex: 1, backgroundColor: color.snow, paddingHorizontal: 24 },
  idleBody: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  idleText: { fontSize: 17, lineHeight: 26, color: color.inkSoft, textAlign: 'center', marginTop: 28 },
  place: { fontSize: 16, color: color.ink, marginBottom: 16 },
  free: { fontSize: 16, color: color.ink, marginTop: 6 },
  runCount: { fontSize: 28, fontWeight: '800', color: color.ink, marginTop: 4 },
  lastRun: { backgroundColor: color.ink, borderRadius: 20, paddingHorizontal: 20, paddingVertical: 16, marginTop: 20 },
  lastRunTitle: { fontSize: 16, fontWeight: '600', color: color.white },
  lastRunRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap' },
  topSpeed: {
    fontSize: 60,
    lineHeight: 68,
    fontWeight: '900',
    letterSpacing: -2,
    color: color.run,
    fontVariant: ['tabular-nums'],
  },
  topSpeedUnit: { fontSize: 18, lineHeight: 24, letterSpacing: 0, fontWeight: '700' },
  best: { fontSize: 16, fontWeight: '800', color: color.lift },
  lastRunSub: { fontSize: 16, color: color.white, fontVariant: ['tabular-nums'] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 14 },
  footer: { paddingHorizontal: 24, paddingTop: 8 },
  signal: { fontSize: 15, color: color.ink, textAlign: 'center', marginBottom: 12 },
});
