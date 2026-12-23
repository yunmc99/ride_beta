import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { RideEngine } from '../core/engine';
import { RESORTS } from '../core/resorts';
import type { Activity, RideStats } from '../core/types';
import { storage, type Ride } from '../storage';

export interface Live {
  stats: RideStats;
  activity: Activity;
  speed: number;
  resortName: string | null;
  /** 마지막 GPS 값을 받은 시각. 아직 없으면 null */
  lastFix: number | null;
  acc: number | null;
}

/** 값이 많이 쌓인 뒤에는 이 간격으로만 다시 분석해서 배터리를 아낀다 (ms) */
const SLOW_ANALYZE_MS = 3000;

/** 저장소에 쌓이는 GPS 값을 읽어 1초마다 화면을 갱신한다. 화면이 꺼져 있는 동안은 쉬고, 돌아오면 밀린 값을 따라잡는다. */
export function useLiveRide(ride: Ride | null) {
  const [live, setLive] = useState<Live | null>(null);
  const read = useRef<() => RideStats | null>(() => null);
  const id = ride?.id;

  useEffect(() => {
    if (id == null) return;
    const engine = new RideEngine(RESORTS);
    let rowId = 0;
    let stats: RideStats | null = null;
    let analyzedAt = 0;
    let lastFix: number | null = null;
    let acc: number | null = null;

    const update = (force: boolean) => {
      const next = storage.pointsAfter(id, rowId);
      rowId = next.rowId;
      for (const p of next.points) engine.push(p);
      const newest = next.points[next.points.length - 1];
      if (newest) {
        lastFix = newest.t;
        acc = newest.acc;
      }
      const due = engine.size < 3000 || Date.now() - analyzedAt >= SLOW_ANALYZE_MS;
      if (force || !stats || (newest && due)) {
        stats = engine.analyze();
        analyzedAt = Date.now();
      }
      return stats;
    };
    const tick = () => {
      if (AppState.currentState !== 'active') return;
      const s = update(false);
      setLive({
        stats: s,
        activity: engine.activity(s),
        speed: engine.currentSpeed,
        resortName: engine.resort?.name ?? null,
        lastFix,
        acc,
      });
    };
    read.current = () => update(true);
    tick();
    const timer = setInterval(tick, 1000);
    const sub = AppState.addEventListener('change', tick);
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [id]);

  /** 남은 값을 모두 읽고 기록을 끝낸다 */
  const finish = useCallback(() => {
    const stats = read.current();
    if (id != null && stats) storage.finishRide(id, Date.now(), stats);
  }, [id]);

  return { live, finish };
}
