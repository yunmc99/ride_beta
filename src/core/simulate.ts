import { LocalPlane, type XY } from './geo';
import type { GpsPoint, Lift, Resort, Slope } from './types';

/*
 * 실제 슬로프·리프트 좌표 위를 달리는 가상 라이딩. 정답(실제 거리, 최고속력, 런 횟수)을 알고 있어서
 * 엔진의 오차를 잴 수 있다. 앱에서는 스키장에 가지 않고 화면을 확인하는 데모로도 쓴다.
 */

export interface Noise {
  /** 위치 오차 (m). 실제 GPS처럼 천천히 떠다니는 오차로 만든다 */
  pos: number;
  alt: number;
  /** 도플러 속도 오차 (m/s). null이면 속도를 못 재는 기기 */
  speed: number | null;
  /** 위치가 100~300m 튀는 확률 (값 1개당) */
  jump: number;
  /** 속도만 튀는 확률 (값 1개당) */
  speedSpike: number;
  /** 리프트에서 신호가 끊기는 시간 (초) */
  liftGap: number;
}

export const NOISE: Record<'good' | 'typical' | 'bad', Noise> = {
  good: { pos: 2.5, alt: 3, speed: 0.2, jump: 0, speedSpike: 0, liftGap: 0 },
  typical: { pos: 5, alt: 5, speed: 0.4, jump: 0.001, speedSpike: 0.001, liftGap: 20 },
  bad: { pos: 9, alt: 9, speed: 0.8, jump: 0.004, speedSpike: 0.004, liftGap: 60 },
};

export interface Truth {
  runs: number;
  lifts: number;
  runDistance: number;
  liftDistance: number;
  vertical: number;
  maxSpeed: number;
}

export type Step =
  | { do: 'lift'; lift: Lift; speed: number }
  | { do: 'liftDown'; lift: Lift; speed: number }
  | { do: 'run'; slope: Slope; cruise: number; top: number; stopSec: number }
  | { do: 'rest'; sec: number }
  | { do: 'drive'; km: number; speed: number };

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TICK = 0.2;

export function simulate(resort: Resort, steps: Step[], noise: Noise, seed = 1, startT = 0) {
  const rand = rng(seed);
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
  const plane = new LocalPlane(resort.bounds[1], resort.bounds[0]);
  const truth: Truth = { runs: 0, lifts: 0, runDistance: 0, liftDistance: 0, vertical: 0, maxSpeed: 0 };
  const points: GpsPoint[] = [];

  let time = 0;
  let pos: [number, number, number] = [0, 0, 0];
  let started = false;
  let nextSample = 0;
  let mute = 0;
  let ex = gauss() * noise.pos;
  let ey = gauss() * noise.pos;
  let ez = gauss() * noise.alt;

  const emit = (speed: number) => {
    if (time < nextSample) return;
    nextSample += 1;
    const drift = (e: number, sigma: number, tau: number) => {
      const k = Math.exp(-1 / tau);
      return e * k + gauss() * sigma * Math.sqrt(1 - k * k);
    };
    ex = drift(ex, noise.pos, 40);
    ey = drift(ey, noise.pos, 40);
    ez = drift(ez, noise.alt, 60);
    if (time < mute) return;
    let jx = 0;
    let jy = 0;
    if (rand() < noise.jump) {
      const r = 100 + rand() * 200;
      const th = rand() * 2 * Math.PI;
      jx = r * Math.cos(th);
      jy = r * Math.sin(th);
    }
    let v: number | null = null;
    if (noise.speed != null) {
      v = Math.max(0, speed + gauss() * noise.speed);
      if (rand() < noise.speedSpike) v += 15 + rand() * 25;
    }
    points.push({
      t: startT + Math.round(time * 1000),
      lat: plane.lat(pos[1] + ey + jy + (gauss() * noise.pos) / 6),
      lon: plane.lon(pos[0] + ex + jx + (gauss() * noise.pos) / 6),
      alt: pos[2] + ez + (gauss() * noise.alt) / 6,
      acc: Math.max(3, noise.pos * (1.1 + rand() * 0.8)),
      altAcc: Math.max(3, noise.alt * (1.1 + rand() * 0.6)),
      speed: v,
    });
  };

  const move = (to: [number, number, number]) => {
    const d = started ? Math.hypot(to[0] - pos[0], to[1] - pos[1], to[2] - pos[2]) : 0;
    pos = to;
    started = true;
    time += TICK;
    emit(d / TICK);
    return d;
  };
  const wait = (sec: number) => {
    for (let k = 0; k < sec / TICK; k++) move(pos);
  };
  const glide = (to: [number, number, number], speed: number) => {
    const from = pos;
    const n = Math.max(1, Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / (speed * TICK)));
    let d = 0;
    for (let k = 1; k <= n; k++) {
      const u = k / n;
      d += move([from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u, from[2] + (to[2] - from[2]) * u]);
    }
    return d;
  };

  for (const s of steps) {
    if (s.do === 'rest') {
      wait(s.sec);
    } else if (s.do === 'drive') {
      const n = Math.round((s.km * 1000) / (s.speed * TICK));
      const [x0, y0, z0] = pos;
      for (let k = 1; k <= n; k++) {
        const d = k * s.speed * TICK;
        move([x0 + d, y0 + d * 0.3, z0 - d * 0.03 + 25 * Math.sin(d / 700)]);
      }
    } else if (s.do === 'lift' || s.do === 'liftDown') {
      const path = track(s.lift.coords, plane);
      if (path.at(0)[2] > path.at(path.length)[2] !== (s.do === 'liftDown')) path.reverse();
      if (started) glide(path.at(0), 1.2);
      else move(path.at(0));
      wait(40);
      truth.lifts++;
      if (noise.liftGap > 0) mute = time + 30 + noise.liftGap;
      const muteFrom = time + 30;
      for (let d = 0; d < path.length; d += s.speed * TICK) {
        const m = mute;
        if (time < muteFrom) mute = 0;
        truth.liftDistance += move(path.at(d));
        mute = m;
      }
      wait(15);
    } else {
      const path = track(s.slope.coords, plane);
      if (path.at(0)[2] < path.at(path.length)[2]) path.reverse();
      truth.runs++;
      const z0 = pos[2];
      truth.runDistance += glide(path.at(0), 3);
      wait(10);
      const amp = 5;
      const wave = 45;
      const stopAt = s.stopSec > 0 ? path.length * 0.45 : Infinity;
      const sprint = path.length * 0.6;
      let stopped = false;
      let v = 0;
      let d = 0;
      const recent: number[] = [];
      while (d < path.length) {
        const ending = path.length - d < 40;
        const target = ending
          ? 3
          : d > sprint && d < sprint + s.top * 7
            ? s.top
            : s.cruise * (0.85 + 0.15 * Math.sin(d / 60));
        v += Math.max(-3 * TICK, Math.min(2 * TICK, target - v));
        const phase = (2 * Math.PI * d) / wave;
        const stretch = Math.hypot(1, ((amp * 2 * Math.PI) / wave) * Math.cos(phase));
        d += (v * TICK) / stretch;
        const [cx, cy, cz] = path.smooth(d);
        const [nx, ny] = path.normal(d);
        const off = amp * Math.sin((2 * Math.PI * d) / wave);
        const moved = move([cx + nx * off, cy + ny * off, cz]);
        truth.runDistance += moved;
        // 최고속력의 정답: 경사까지 포함한 실제 이동의 1초 평균 중 최댓값
        recent.push(moved);
        if (recent.length > 1 / TICK) recent.shift();
        if (recent.length === 1 / TICK) {
          truth.maxSpeed = Math.max(
            truth.maxSpeed,
            recent.reduce((a, b) => a + b, 0),
          );
        }
        if (!stopped && d > stopAt) {
          stopped = true;
          wait(s.stopSec);
          v = 0;
        }
      }
      truth.vertical += z0 - pos[2];
    }
  }
  return { points, truth };
}

/** 꺾은선을 거리로 따라갈 수 있게 한다 */
function track(coords: readonly (readonly [number, number, number])[], plane: LocalPlane) {
  let pts = coords.map(([lon, lat, z]) => [plane.x(lon), plane.y(lat), z] as [number, number, number]);
  let cum: number[] = [];
  const index = () => {
    cum = [0];
    for (let i = 1; i < pts.length; i++) {
      cum.push(cum[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]));
    }
  };
  index();
  const find = (d: number) => {
    let i = 1;
    while (i < pts.length - 1 && cum[i]! < d) i++;
    return i;
  };
  return {
    get length() {
      return cum[cum.length - 1]!;
    },
    reverse() {
      pts = pts.reverse();
      index();
    },
    at(d: number): [number, number, number] {
      const i = find(d);
      const span = cum[i]! - cum[i - 1]! || 1;
      const u = Math.max(0, Math.min(1, (d - cum[i - 1]!) / span));
      const a = pts[i - 1]!;
      const b = pts[i]!;
      return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
    },
    /** 모서리를 둥글린 위치. 사람은 한 점에서 꺾어 돌지 않는다 */
    smooth(d: number): [number, number, number] {
      const r = Math.min(20, d, Math.max(0, this.length - d));
      const p = [-1, -0.5, 0, 0.5, 1].map((k) => this.at(d + k * r));
      return [0, 1, 2].map((k) => p.reduce((sum, q) => sum + q[k]!, 0) / p.length) as [number, number, number];
    },
    /** 진행 방향의 왼쪽. 꺾인 점에서 갑자기 돌지 않도록 앞뒤 20m의 방향을 쓴다 */
    normal(d: number): XY {
      const a = this.smooth(Math.max(0, d - 20));
      const b = this.smooth(Math.min(this.length, d + 20));
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [-(b[1] - a[1]) / len, (b[0] - a[0]) / len];
    },
  };
}

/** 리프트에서 내려 바로 탈 수 있고, 끝나면 그 리프트로 돌아올 수 있는 (리프트, 슬로프) 짝을 찾는다 */
export function loops(resort: Resort): { lift: Lift; slope: Slope }[] {
  const plane = new LocalPlane(resort.bounds[1], resort.bounds[0]);
  const ends = (c: Lift['coords']) => {
    const a = c[0]!;
    const b = c[c.length - 1]!;
    return a[2] > b[2] ? { top: a, bottom: b } : { top: b, bottom: a };
  };
  const dist = (p: Lift['coords'][0], q: Lift['coords'][0]) =>
    Math.hypot(plane.x(p[0]) - plane.x(q[0]), plane.y(p[1]) - plane.y(q[1]));
  const out: { lift: Lift; slope: Slope }[] = [];
  for (const lift of resort.lifts) {
    const l = ends(lift.coords);
    if (l.top[2] - l.bottom[2] < 25) continue;
    for (const slope of resort.slopes) {
      if (slope.area) continue;
      const s = ends(slope.coords);
      const flatTop = Math.abs(s.top[2] - l.top[2]) < 25 && dist(s.top, l.top) < 200;
      const flatBottom = Math.abs(s.bottom[2] - l.bottom[2]) < 25 && dist(s.bottom, l.bottom) < 250;
      if (flatTop && flatBottom && s.top[2] - s.bottom[2] >= 25) out.push({ lift, slope });
    }
  }
  return out;
}

/** 하루치 계획: 리프트와 활강을 반복하고 가끔 쉰다. 다음 리프트는 내려온 곳 가까이에서 고른다. */
export function dayPlan(resort: Resort, runs: number, seed = 1): Step[] {
  const rand = rng(seed);
  const plane = new LocalPlane(resort.bounds[1], resort.bounds[0]);
  const options = loops(resort);
  const steps: Step[] = [];
  const low = (c: Lift['coords']) => (c[0]![2] < c[c.length - 1]![2] ? c[0]! : c[c.length - 1]!);
  let here: Lift['coords'][0] | null = null;
  for (let k = 0; k < runs && options.length; k++) {
    const close = options.filter(({ lift }) => {
      if (!here) return true;
      const p = low(lift.coords);
      return Math.hypot(plane.x(p[0]) - plane.x(here[0]), plane.y(p[1]) - plane.y(here[1])) < 260;
    });
    const { lift, slope } = close[Math.floor(rand() * close.length)]!;
    here = low(slope.coords);
    const cruise = 6 + rand() * 6;
    steps.push({ do: 'lift', lift, speed: lift.type === 'gondola' ? 5.5 : 2.3 + rand() * 1.7 });
    steps.push({ do: 'run', slope, cruise, top: cruise + 2 + rand() * 6, stopSec: rand() < 0.4 ? 25 : 0 });
    if (rand() < 0.2) steps.push({ do: 'rest', sec: 300 + rand() * 900 });
  }
  return steps;
}
