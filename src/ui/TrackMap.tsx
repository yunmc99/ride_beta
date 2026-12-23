import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { LocalPlane } from '../core/geo';
import type { Coord, Resort } from '../core/types';
import { color } from './theme';

export interface TrackPart {
  kind: 'run' | 'lift' | 'move';
  /** 활강이면 목록에서의 순서 */
  segment: number | null;
  /** [위도, 경도]. 앞 구간의 끝점에서 시작해서 끊기지 않고 이어진다 */
  path: [number, number][];
}

const PAD = 34;
const DRAW_MS = 3200;
/** 지도에 보이는 최소 범위 (m) */
const MIN_SPAN = 250;
const AnimatedPath = Animated.createAnimatedComponent(Path);
const tint = { run: color.run, lift: color.lift, move: '#8FA1AE' };

/** 하루 동안 움직인 길 전체. 열면 처음부터 끝까지 선이 그려지고, 누르면 다시 그린다. */
export function TrackMap({
  resort,
  parts,
  selected,
  height,
  top,
}: {
  resort: Resort | null;
  parts: TrackPart[];
  selected: number | null;
  height: number;
  /** 위쪽에 비워 둘 높이 (상태바와 뒤로 가기 버튼) */
  top: number;
}) {
  const [width, setWidth] = useState(0);
  const progress = useRef(new Animated.Value(0)).current;

  const map = useMemo(() => {
    if (!width) return null;
    const flip = (coords: Coord[]) => coords.map((c): [number, number] => [c[1], c[0]]);
    // 러닝 앱처럼 내가 움직인 범위에 맞춰 확대한다. 주변 슬로프는 화면 밖으로 잘려도 된다.
    const all = parts.flatMap((p) => p.path);
    if (!all.length) return null;
    const plane = new LocalPlane(all[0]![0], all[0]![1]);
    let [minX, maxX, minY, maxY] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const [lat, lon] of all) {
      minX = Math.min(minX, plane.x(lon));
      maxX = Math.max(maxX, plane.x(lon));
      minY = Math.min(minY, plane.y(lat));
      maxY = Math.max(maxY, plane.y(lat));
    }
    // 아주 짧게 움직였을 때 GPS 흔들림까지 확대되지 않도록 최소 범위를 둔다
    const growX = Math.max(0, MIN_SPAN - (maxX - minX)) / 2;
    const growY = Math.max(0, MIN_SPAN - (maxY - minY)) / 2;
    [minX, maxX, minY, maxY] = [minX - growX, maxX + growX, minY - growY, maxY + growY];
    const room = height - top - PAD * 2;
    const scale = Math.min((width - PAD * 2) / (maxX - minX || 1), room / (maxY - minY || 1));
    const ox = (width - (maxX - minX) * scale) / 2;
    const oy = top + PAD + (room - (maxY - minY) * scale) / 2;
    const at = ([lat, lon]: [number, number]) =>
      [ox + (plane.x(lon) - minX) * scale, oy + (maxY - plane.y(lat)) * scale] as const;
    const d = (pts: [number, number][], close = false) => {
      let out = '';
      for (const p of pts) {
        const [x, y] = at(p);
        out += `${out ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
      }
      return out + (close ? 'Z' : '');
    };
    const lengths = parts.map((p) => {
      let len = 0;
      for (let i = 1; i < p.path.length; i++) {
        const [ax, ay] = at(p.path[i - 1]!);
        const [bx, by] = at(p.path[i]!);
        len += Math.hypot(bx - ax, by - ay);
      }
      return len;
    });
    const total = lengths.reduce((a, b) => a + b, 0) || 1;
    let walked = 0;
    return {
      slopeWidth: Math.max(8, Math.min(30, 45 * scale)),
      slopes: (resort?.slopes ?? []).map((s) => ({
        d: d(flip(s.coords), s.area),
        area: s.area,
      })),
      lifts: (resort?.lifts ?? []).map((l) => d(flip(l.coords))),
      parts: parts.map((p, i) => {
        const start = walked / total;
        walked += lengths[i]!;
        return { ...p, d: d(p.path), length: Math.ceil(lengths[i]!) + 1, start, end: walked / total };
      }),
      first: parts[0]?.path[0] ? at(parts[0].path[0]) : null,
      last: parts.length ? at(parts[parts.length - 1]!.path.at(-1)!) : null,
    };
  }, [width, resort, parts, height, top]);

  const draw = () => {
    progress.setValue(0);
    Animated.timing(progress, {
      toValue: 1,
      duration: DRAW_MS,
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: false,
    }).start();
  };
  const ready = map !== null;
  useEffect(() => {
    if (!ready) return;
    void AccessibilityInfo.isReduceMotionEnabled().then((still) => (still ? progress.setValue(1) : draw()));
    return () => progress.stopAnimation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  return (
    <Pressable
      style={[styles.box, { height }]}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      onPress={draw}
      accessibilityRole="button"
      accessibilityLabel="오늘 움직인 길 지도. 누르면 처음부터 다시 그립니다."
    >
      {map && (
        <Svg width={width} height={height}>
          {map.slopes.map((s, i) => (
            <Path
              key={`s${i}`}
              d={s.d}
              stroke={s.area ? 'none' : '#FFFFFF'}
              strokeOpacity={0.13}
              strokeWidth={map.slopeWidth}
              fill={s.area ? '#FFFFFF' : 'none'}
              fillOpacity={0.13}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
          {map.lifts.map((l, i) => (
            <Path
              key={`l${i}`}
              d={l}
              stroke="#FFFFFF"
              strokeOpacity={0.3}
              strokeWidth={1}
              strokeDasharray="3 4"
              fill="none"
            />
          ))}
          {map.parts.map((p, i) => (
            <AnimatedPath
              key={`p${i}`}
              d={p.d}
              stroke={tint[p.kind]}
              strokeWidth={p.kind === 'run' ? 3 : 2}
              strokeOpacity={selected === null || selected === p.segment ? 1 : 0.18}
              strokeLinejoin="round"
              fill="none"
              strokeDasharray={`${p.length} ${p.length}`}
              strokeDashoffset={progress.interpolate({
                inputRange: [p.start, Math.max(p.end, p.start + 1e-6)],
                outputRange: [p.length, 0],
                extrapolate: 'clamp',
              })}
            />
          ))}
          {map.first && (
            <Circle cx={map.first[0]} cy={map.first[1]} r={5} fill={color.ink} stroke={color.white} strokeWidth={2.5} />
          )}
          {map.last && <Circle cx={map.last[0]} cy={map.last[1]} r={6} fill={color.white} />}
        </Svg>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { backgroundColor: color.ink, overflow: 'hidden' },
});
