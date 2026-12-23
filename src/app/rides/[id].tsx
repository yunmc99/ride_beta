import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RideEngine } from '../../core/engine';
import { clock, dateLabel, km, kmh, meters, timeLabel } from '../../core/format';
import { ATTRIBUTION, findResort, RESORTS } from '../../core/resorts';
import { storage } from '../../storage';
import { shareGpx } from '../../tracking/shareGpx';
import { Hero, Stat } from '../../ui/Stat';
import { color } from '../../ui/theme';
import { TrackMap, type TrackPart } from '../../ui/TrackMap';

const MAP_HEIGHT = 400;

/** 저장된 GPS 값에서 매번 다시 계산한다. 엔진이 좋아지면 지난 기록도 같이 정확해진다. */
function replay(id: number) {
  const ride = storage.getRide(id);
  if (!ride) return null;
  const { points } = storage.pointsAfter(id, 0);
  const engine = new RideEngine(RESORTS);
  for (const p of points) engine.push(p);
  const stats = engine.analyze();
  const parts: TrackPart[] = engine.route(stats);
  return { ride, points, stats, parts };
}

export default function RideDetail() {
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const insets = useSafeAreaInsets();
  const data = useMemo(() => replay(id), [id]);
  const [selected, setSelected] = useState<number | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!data) return router.replace('/');
    if (data.ride.endedAt !== null) storage.saveStats(id, data.stats);
  }, [data, id]);

  if (!data) return null;
  const { ride, stats, points } = data;
  const resort = findResort(stats.resortId);
  const place = resort?.name ?? '스키장 밖';
  const q = stats.quality;
  let runNo = 0;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ paddingBottom: insets.bottom + 40 }} ref={scroll}>
      <StatusBar style="light" />
      <View>
        <TrackMap
          resort={resort}
          parts={data.parts}
          selected={selected}
          height={MAP_HEIGHT + insets.top}
          top={insets.top + 30}
        />
        <Pressable
          onPress={() => router.dismissTo('/activity')}
          accessibilityRole="button"
          hitSlop={14}
          style={[styles.back, { top: insets.top + 10 }]}
        >
          <Text style={styles.backText}>‹ 내 기록</Text>
        </Pressable>
        <View style={styles.legend} pointerEvents="none">
          <Text style={[styles.legendText, { color: color.run }]}>활강</Text>
          {stats.liftCount > 0 && <Text style={[styles.legendText, { color: color.lift }]}>리프트</Text>}
        </View>
      </View>
      <View style={styles.body}>
        <Text style={styles.place}>{place}</Text>
        <Text style={styles.date}>
          {dateLabel(ride.startedAt)} {timeLabel(ride.startedAt)}
          {ride.endedAt ? ` ~ ${timeLabel(ride.endedAt)}` : ''}
        </Text>

        <View style={styles.hero}>
          <Hero label="총 이동거리" value={km(stats.free?.distance ?? stats.runDistance)} />
          {!stats.free && <Text style={styles.runCount}>{stats.runCount}번 내려옴</Text>}
        </View>

        <View style={styles.grid}>
          <Stat label="최고속력" value={kmh(stats.free?.maxSpeed ?? stats.maxSpeed)} unit="km/h" />
          <Stat label="활강 평균속력" value={kmh(stats.avgSpeed)} unit="km/h" />
          <Stat label="활강 시간" value={clock(stats.free?.movingMs ?? stats.runMs)} />
          <Stat label="전체 시간" value={clock((ride.endedAt ?? Date.now()) - ride.startedAt)} />
          <Stat label="내려온 높이" value={meters(stats.vertical)} unit="m" />
          <Stat label={`리프트 ${stats.liftCount}번`} value={km(stats.liftDistance, 1)} unit="km" />
        </View>

        {stats.segments.length > 0 && <Text style={styles.heading}>한 번씩 보기</Text>}
        {stats.segments.map((s, i) => {
          if (s.kind === 'lift') {
            return (
              <Text key={i} style={styles.lift}>
                리프트{s.names[0] ? ` ${s.names[0]}` : ''} · {clock(s.endT - s.startT)}
              </Text>
            );
          }
          runNo++;
          const on = selected === i;
          return (
            <Pressable
              key={i}
              style={[styles.run, on && styles.runOn]}
              onPress={() => {
                setSelected(on ? null : i);
                if (!on) scroll.current?.scrollTo({ y: 0 });
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
            >
              <Text style={styles.runNo}>{runNo}</Text>
              <View style={styles.runMain}>
                <Text style={styles.runName}>{s.names.join(' → ') || '슬로프 이름 없음'}</Text>
                <Text style={styles.runSub}>
                  {timeLabel(s.startT)} · {clock(s.endT - s.startT)} · 최고 {kmh(s.maxSpeed)} km/h
                </Text>
              </View>
              <Text style={styles.runDistance}>
                {km(s.distance)}
                <Text style={styles.runUnit}> km</Text>
              </Text>
            </Pressable>
          );
        })}

        <Text style={styles.heading}>기록 품질</Text>
        <Text style={styles.quality}>
          GPS 값 {meters(q.used)}개, 버린 값 {meters(q.rejected)}개{'\n'}
          보통 오차 {q.medianAcc === null ? '없음' : `약 ${Math.round(q.medianAcc)}m`}
          {'\n'}
          신호 끊김 {q.gaps}번{q.gaps > 0 ? ` (총 ${clock(q.gapMs)})` : ''}
        </Text>
        <Pressable
          style={styles.action}
          onPress={() => void shareGpx(`${place} ${dateLabel(ride.startedAt)}`, ride.startedAt, points)}
          accessibilityRole="button"
        >
          <Text style={styles.actionText}>GPX 파일로 내보내기</Text>
        </Pressable>
        <Pressable
          style={[styles.action, confirming && { backgroundColor: color.danger, borderColor: color.danger }]}
          onPress={() => {
            if (!confirming) return setConfirming(true);
            storage.deleteRide(id);
            router.dismissTo('/activity');
          }}
          accessibilityRole="button"
        >
          <Text style={[styles.actionText, { color: confirming ? color.white : color.danger }]}>
            {confirming ? '한 번 더 누르면 삭제됩니다' : '이 기록 삭제'}
          </Text>
        </Pressable>
        {resort && <Text style={styles.credit}>지도 {ATTRIBUTION}</Text>}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.snow },
  body: { paddingHorizontal: 24, paddingTop: 22 },
  back: { position: 'absolute', left: 24, paddingVertical: 8 },
  backText: { fontSize: 17, fontWeight: '600', color: color.white },
  legend: { position: 'absolute', right: 24, bottom: 14, flexDirection: 'row', gap: 14 },
  legendText: { fontSize: 15, fontWeight: '700' },
  place: { fontSize: 26, fontWeight: '800', color: color.ink },
  date: { fontSize: 16, color: color.inkSoft, marginTop: 4 },
  hero: { marginTop: 22 },
  runCount: { fontSize: 28, fontWeight: '800', color: color.ink, marginTop: 4 },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 22,
    marginBottom: 22,
    paddingTop: 12,
    borderTopWidth: 2,
    borderColor: color.ink,
  },
  credit: { fontSize: 12, color: color.inkSoft, marginTop: 24 },
  heading: { fontSize: 20, fontWeight: '800', color: color.ink, marginTop: 34, marginBottom: 10 },
  lift: { fontSize: 14, color: color.inkSoft, paddingVertical: 8, paddingLeft: 46 },
  run: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: color.white,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 14,
  },
  runOn: { backgroundColor: color.run },
  runNo: { width: 32, fontSize: 20, fontWeight: '800', color: color.ink, fontVariant: ['tabular-nums'] },
  runMain: { flex: 1, paddingRight: 10 },
  runName: { fontSize: 17, fontWeight: '700', color: color.ink },
  runSub: { fontSize: 14, color: color.ink, opacity: 0.75, marginTop: 3, fontVariant: ['tabular-nums'] },
  runDistance: { fontSize: 24, fontWeight: '800', color: color.ink, fontVariant: ['tabular-nums'] },
  runUnit: { fontSize: 14, fontWeight: '600' },
  quality: { fontSize: 16, lineHeight: 26, color: color.inkSoft, marginBottom: 18 },
  action: {
    height: 56,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: color.line,
    justifyContent: 'center',
    marginTop: 10,
  },
  actionText: { fontSize: 17, fontWeight: '700', textAlign: 'center', color: color.ink },
});
