import { analyzeRide } from '../core/engine';
import { findResort, RESORTS } from '../core/resorts';
import { dayPlan, NOISE, simulate } from '../core/simulate';
import { storage } from '../storage';

let timer: ReturnType<typeof setInterval> | null = null;

/** 스키장에 가지 않고 화면을 확인하기 위한 가상 라이딩. 80분 전에 시작해서 지금도 타는 중인 상태로 만든다. */
export function startDemoRide() {
  const startedAt = Date.now() - 80 * 60_000;
  const resort = findResort('high1')!;
  const ride = storage.startRide(startedAt);
  const { points } = simulate(resort, dayPlan(resort, 30, 4), NOISE.typical, 4, startedAt);
  let sent = 0;
  const feed = () => {
    if (storage.getRide(ride.id)?.endedAt !== null) return stopDemo();
    const until = points.findIndex((p) => p.t > Date.now());
    const end = until < 0 ? points.length : until;
    if (end > sent) storage.addPoints(ride.id, points.slice(sent, end));
    sent = end;
  };
  timer = setInterval(feed, 1000);
  feed();
}

export function stopDemo() {
  if (timer) clearInterval(timer);
  timer = null;
}

/** 지난 라이딩 몇 개를 채워 넣는다 */
export function addDemoHistory() {
  const day = 86_400_000;
  for (const [id, ago, runs, seed] of [
    ['yongpyong', 2, 14, 1],
    ['phoenix', 9, 11, 2],
    ['konjiam', 12, 7, 3],
  ] as const) {
    const start = new Date(Date.now() - ago * day).setHours(9, 12, 0, 0);
    const resort = findResort(id)!;
    const { points } = simulate(resort, dayPlan(resort, runs, seed), NOISE.typical, seed, start);
    const ride = storage.startRide(start);
    storage.addPoints(ride.id, points);
    storage.finishRide(ride.id, points[points.length - 1]!.t, analyzeRide(points, RESORTS));
  }
}
