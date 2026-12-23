import { expect, test } from 'vitest';
import { analyzeRide } from '../src/core/engine';
import { fromGpx, toGpx } from '../src/core/gpx';
import { findResort, RESORTS } from '../src/core/resorts';
import { dayPlan, NOISE, simulate } from '../src/core/simulate';

test('GPX로 내보냈다가 다시 읽어도 기록이 같다', () => {
  const resort = findResort('phoenix')!;
  const start = Date.UTC(2026, 11, 23, 0, 0, 0);
  const { points } = simulate(resort, dayPlan(resort, 3, 1), NOISE.typical, 1, start);
  const back = fromGpx(toGpx('휘닉스 & <친구들>', points));
  expect(back.length).toBe(points.length);
  const a = analyzeRide(points, RESORTS);
  const b = analyzeRide(back, RESORTS);
  expect(b.runCount).toBe(a.runCount);
  expect(b.runDistance).toBeCloseTo(a.runDistance, -1);
  expect(b.maxSpeed).toBeCloseTo(a.maxSpeed, 1);
});
