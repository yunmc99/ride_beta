import { describe, expect, test } from 'vitest';
import { analyzeRide, RideEngine } from '../src/core/engine';
import { findResort, RESORTS } from '../src/core/resorts';
import { dayPlan, loops, NOISE, simulate, type Step } from '../src/core/simulate';

const off = (got: number, want: number) => Math.abs(got - want) / want;
const high1 = findResort('high1')!;

describe.each(RESORTS.map((r) => [r.name, r] as const))('%s', (_, resort) => {
  test.each(['typical', 'bad'] as const)('하루 10런 (%s 신호)', (level) => {
    const { points, truth } = simulate(resort, dayPlan(resort, 10, 7), NOISE[level], 7);
    const s = analyzeRide(points, RESORTS);
    expect(s.resortId).toBe(resort.id);
    expect(s.runCount).toBe(truth.runs);
    expect(s.liftCount).toBe(truth.lifts);
    expect(off(s.runDistance, truth.runDistance)).toBeLessThan(level === 'typical' ? 0.05 : 0.15);
    expect(off(s.vertical, truth.vertical)).toBeLessThan(0.1);
    expect(Math.abs(s.maxSpeed - truth.maxSpeed) * 3.6).toBeLessThan(8);
  });
});

describe('예외 상황', () => {
  const day = dayPlan(high1, 4, 3).filter((s) => s.do !== 'rest');
  const run = (steps: Step[], noise = NOISE.typical, seed = 5) => {
    const sim = simulate(high1, steps, noise, seed);
    return { ...sim, stats: analyzeRide(sim.points, RESORTS) };
  };

  test('1시간 점심 휴식은 거리에 더해지지 않는다', () => {
    const without = run(day).stats;
    const { stats } = run([...day.slice(0, 4), { do: 'rest', sec: 3600 }, ...day.slice(4)]);
    expect(stats.runCount).toBe(4);
    expect(off(stats.runDistance, without.runDistance)).toBeLessThan(0.05);
  });

  test('끄는 걸 잊고 차로 집에 가도 최고속력과 거리는 그대로다', () => {
    const { stats, truth } = run([...day, { do: 'rest', sec: 900 }, { do: 'drive', km: 15, speed: 27 }]);
    expect(stats.runCount).toBe(4);
    expect(off(stats.runDistance, truth.runDistance)).toBeLessThan(0.05);
    expect(stats.maxSpeed * 3.6).toBeLessThan(truth.maxSpeed * 3.6 + 8);
  });

  test.each(RESORTS.map((r) => [r.name, r] as const))('%s: 쉬지 않고 바로 차를 타도 많이 섞이지 않는다', (_, r) => {
    const plan = dayPlan(r, 6, 3).filter((s) => s.do !== 'rest');
    const { points, truth } = simulate(
      r,
      [...plan, { do: 'rest', sec: 40 }, { do: 'drive', km: 10, speed: 20 }],
      NOISE.typical,
      5,
    );
    const stats = analyzeRide(points, RESORTS);
    expect(stats.runCount).toBe(truth.runs);
    expect(off(stats.runDistance, truth.runDistance)).toBeLessThan(0.05);
    expect((stats.maxSpeed - truth.maxSpeed) * 3.6).toBeLessThan(8);
  });

  test.each(RESORTS.map((r) => [r.name, r] as const))('%s: 고도가 없거나 늦게 잡혀도 센다', (_, r) => {
    const { points, truth } = simulate(r, dayPlan(r, 6, 3), NOISE.typical, 5);
    const hide = (until: number) => points.map((p, i) => (i < until ? { ...p, alt: null, altAcc: null } : p));
    for (const until of [600, points.length]) {
      const stats = analyzeRide(hide(until), RESORTS);
      expect(stats.runCount).toBe(truth.runs);
      expect(stats.liftCount).toBe(truth.lifts);
      expect(off(stats.runDistance, truth.runDistance)).toBeLessThan(0.05);
      expect(off(stats.vertical, truth.vertical)).toBeLessThan(0.1);
    }
  });

  test('곤돌라를 타고 내려온 것은 활강이 아니다', () => {
    const gondola = high1.lifts.find((l) => l.type === 'gondola')!;
    const { stats } = run([
      { do: 'lift', lift: gondola, speed: 5.5 },
      { do: 'rest', sec: 600 },
      { do: 'liftDown', lift: gondola, speed: 5.5 },
    ]);
    expect(stats.runCount).toBe(0);
    expect(stats.liftCount).toBe(2);
  });

  test('도플러 속도를 못 재는 폰에서도 동작한다', () => {
    const { stats, truth } = run(day, { ...NOISE.typical, speed: null });
    expect(stats.runCount).toBe(4);
    expect(off(stats.runDistance, truth.runDistance)).toBeLessThan(0.15);
  });

  test('활강 중 30초 끊겨도 런이 쪼개지지 않고, 끊긴 시간이 기록된다', () => {
    const { points } = simulate(high1, day, { ...NOISE.typical, liftGap: 0 }, 5);
    const whole = analyzeRide(points, RESORTS);
    const seg = whole.segments.find((s) => s.kind === 'run')!;
    const mid = (seg.startT + seg.endT) / 2;
    const cut = analyzeRide(
      points.filter((p) => Math.abs(p.t - mid) > 15_000),
      RESORTS,
    );
    expect(cut.runCount).toBe(whole.runCount);
    expect(cut.quality.gaps).toBe(1);
    expect(off(cut.runDistance, whole.runDistance)).toBeLessThan(0.1);
  });

  test('지도에 없는 스키장은 고도만으로 센다', () => {
    const { points, truth } = simulate(high1, day, NOISE.good, 5);
    const s = analyzeRide(points, []);
    expect(s.resortId).toBeNull();
    expect(s.runCount).toBe(truth.runs);
    expect(s.liftCount).toBe(truth.lifts);
  });

  test('실내에 가만히 두면 아무것도 기록되지 않는다', () => {
    const { points } = simulate(high1, [{ do: 'rest', sec: 7200 }], NOISE.bad, 9);
    const s = analyzeRide(points, RESORTS);
    expect(s.runDistance).toBe(0);
    expect(s.maxSpeed).toBe(0);
    expect(s.liftCount).toBe(0);
  });

  test('하루 동선은 끊기지 않고 이어지고, 집에 가는 길은 빠진다', () => {
    const { points } = run([...day, { do: 'rest', sec: 900 }, { do: 'drive', km: 15, speed: 27 }]);
    const e = new RideEngine(RESORTS);
    for (const p of points) e.push(p);
    const stats = e.analyze();
    const route = e.route(stats);
    for (let i = 1; i < route.length; i++) expect(route[i]!.path[0]).toEqual(route[i - 1]!.path.at(-1));
    expect(new Set(route.filter((r) => r.kind === 'run').map((r) => r.segment)).size).toBe(4);
    const lons = route.flatMap((r) => r.path.map((q) => q[1]));
    expect(Math.max(...lons)).toBeLessThan(high1.bounds[2] + 0.01);
  });

  test('값이 하나도 없어도 멈추지 않는다', () => {
    expect(analyzeRide([], RESORTS).runCount).toBe(0);
  });

  test('중간중간 분석해도 마지막 결과는 한 번에 분석한 것과 같다', () => {
    const { points, stats } = run(day);
    const live = new RideEngine(RESORTS);
    points.forEach((p, i) => {
      live.push(p);
      if (i % 60 === 0) live.analyze();
    });
    expect(live.analyze()).toEqual(stats);
  });

  test('하루치(8시간)를 한 번 분석하는 데 오래 걸리지 않는다', () => {
    const { points } = simulate(high1, dayPlan(high1, 40, 2), NOISE.typical, 2);
    const e = new RideEngine(RESORTS);
    for (const p of points) e.push(p);
    e.analyze();
    const t0 = performance.now();
    e.analyze();
    const ms = performance.now() - t0;
    console.log(`값 ${points.length}개, 재분석 ${ms.toFixed(0)}ms`);
    expect(ms).toBeLessThan(300);
  });
});

test('모든 스키장에서 가상 라이딩을 만들 수 있다', () => {
  for (const r of RESORTS) expect(loops(r).length, r.name).toBeGreaterThan(0);
});
