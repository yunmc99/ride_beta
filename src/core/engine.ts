import { boxOf, distToLine, inBox, inRing, LocalPlane, median, nearestOn, type Box, type XY } from './geo';
import { LiftTracker, pickRides, type LiftRide, type LiftShape } from './liftTracker';
import type { Activity, Coord, GpsPoint, Quality, Resort, RideStats, Segment } from './types';

/*
 * GPS 값들을 받아 활강/리프트를 나누고 거리와 속력을 계산한다.
 *
 *  1. 거르기   오차가 크거나 순간이동한 값을 버린다.
 *  2. 다듬기   위치는 칼만 필터(Kalman filter), 고도는 앞뒤 이동평균으로 흔들림을 줄인다.
 *  3. 나누기   리프트 줄을 따라 올라간 구간을 먼저 찾고, 리프트와 리프트 사이의 내리막을 활강으로 본다.
 *              지도에 없는 리프트와 스키장 정보가 없는 곳은 고도 변화만으로 나눈다.
 *  4. 재기     거리는 도플러 속도를 시간으로 적분한다. 위치 차이를 더하는 것보다 흔들림에 강하다.
 *
 * 화면과 저장소를 모르는 순수한 코드라서, 같은 GPS 값을 다시 넣으면 항상 같은 결과가 나온다.
 */

/** 이보다 오차 반경이 큰 값은 버린다 (m) */
const MAX_ACC = 35;
/** 사람이 낼 수 없는 속도 (m/s, 약 160km/h) */
const IMPOSSIBLE_SPEED = 45;
/** 이만큼 연속으로 "순간이동"이면 새 위치가 맞다고 보고 받아들인다 */
const REANCHOR_AFTER = 5;
/** 앞뒤 몇 초 평균이 이보다 느리면 서 있는 것으로 본다 (m/s). 걷기는 보통 1.2 이상이다 */
const STILL_SPEED = 0.7;
/** 이보다 빠르면 미끄러지는 중으로 본다 (m/s) */
const GLIDE_SPEED = 2;
/** 스키장을 떠나기 전, 이만큼 활강하지 않았으면 장비를 벗은 것으로 본다 (ms) */
const PACK_MS = 30_000;
/** 활강과 리프트 사이에 이만큼 멀리 갔다 왔으면 차를 탄 것으로 본다 (m) */
const FAR = 1_000;
/** 슬로프·리프트에서 이만큼 멀어지면 스키장을 떠난 것으로 본다 (m) */
const AWAY = 300;
/** 고도 이동평균의 앞뒤 폭 (ms) */
const ALT_HALF_WINDOW = 7_000;
/** 고도가 이만큼 되돌아와야 방향이 바뀐 것으로 본다 (m) */
const REVERSAL = 9;
/** 신호 끊김으로 세는 기준 (ms) */
const GAP_MS = 15_000;
/** 스키장으로 인정하는, 가장 가까운 슬로프·리프트까지의 거리 (m) */
const RESORT_RADIUS = 1_000;

interface Shape {
  name: string | null;
  area: boolean;
  line: XY[];
  /** 줄의 점마다 땅 높이 (m) */
  heights: number[];
  box: Box;
}

interface Leg {
  from: number;
  to: number;
  lift: LiftShape | null;
}

interface Site {
  resort: Resort;
  lifts: LiftShape[];
  slopes: Shape[];
  trackers: LiftTracker[];
}

export class RideEngine {
  // 받아들인 값들. 하루 수만 개라서 객체 대신 배열로 둔다.
  readonly t: number[] = [];
  readonly x: number[] = [];
  readonly y: number[] = [];
  readonly speed: number[] = [];
  private readonly rawAlt: number[] = [];
  private readonly altWeight: number[] = [];
  private readonly step: number[] = [];
  private readonly alt: number[] = [];
  /** 앞뒤 3개 값까지 평균 낸 속력 */
  private readonly calm: number[] = [];
  /** 수평 오차를 1m 단위로 센 것 */
  private readonly accCounts = new Array<number>(MAX_ACC + 1).fill(0);
  private altDone = 0;
  /** 마지막 고도를 어디서 얻었는지. 아직 없으면 null */
  private altFrom: 'gps' | 'map' | null = null;
  private gpsAltSeen = false;
  /** 이 폰의 고도와 지도 고도의 차이 (m) */
  private altShift = 0;
  private trackDone = 0;

  private plane: LocalPlane | null = null;
  private site: Site | null = null;
  private rejected = 0;
  private jumps = 0;
  private gaps = 0;
  private gapMs = 0;

  // 칼만 필터 상태: 축별 속도와, 두 축이 공유하는 오차 공분산
  private vx = 0;
  private vy = 0;
  private p00 = 0;
  private p01 = 0;
  private p11 = 0;

  /** 더 바뀌지 않는 구간의 계산 결과. 하루 종일 기록해도 매번 처음부터 다시 재지 않게 한다 */
  private readonly measured = new Map<string, Segment>();
  private readonly lengths = new Map<string, number>();
  private readonly awayLegs = new Map<string, boolean>();

  constructor(private readonly resorts: readonly Resort[]) {}

  get size() {
    return this.t.length;
  }
  get resort(): Resort | null {
    return this.site?.resort ?? null;
  }
  get currentSpeed() {
    return this.speed[this.size - 1] ?? 0;
  }
  toLatLon(i: number): [number, number] {
    return [this.plane!.lat(this.y[i]!), this.plane!.lon(this.x[i]!)];
  }

  /**
   * 하루 동안 움직인 길을 활강, 리프트, 그 밖의 이동으로 나눠 차례대로 돌려준다.
   * 쉬는 동안의 흔들림은 8m 간격으로 솎아서 없애고, 스키장을 떠난 뒤의 길은 뺀다.
   */
  route(stats: RideStats): { kind: 'run' | 'lift' | 'move'; segment: number | null; path: [number, number][] }[] {
    const out: ReturnType<RideEngine['route']> = [];
    let kept = -1;
    let k = 0;
    for (let i = 0; i < this.size; i++) {
      while (k < stats.segments.length && stats.segments[k]!.to < i) k++;
      const seg = stats.segments[k];
      const inside = seg !== undefined && i >= seg.from;
      if (kept >= 0 && Math.hypot(this.x[i]! - this.x[kept]!, this.y[i]! - this.y[kept]!) < 8) continue;
      if (this.site && !inside && nearest(this.x[i]!, this.y[i]!, this.site) > AWAY) continue;
      const kind = inside ? seg.kind : stats.free ? 'run' : 'move';
      const segment = inside ? k : null;
      let part = out[out.length - 1];
      if (!part || part.kind !== kind || part.segment !== segment) {
        part = { kind, segment, path: kept >= 0 ? [this.toLatLon(kept)] : [] };
        out.push(part);
      }
      part.path.push(this.toLatLon(i));
      kept = i;
    }
    return out;
  }

  push(p: GpsPoint): void {
    if (p.acc == null || p.acc > MAX_ACC || p.acc < 0) {
      this.rejected++;
      return;
    }
    const n = this.size;
    if (n === 0) {
      this.plane = new LocalPlane(p.lat, p.lon);
      this.accept(p, 0, 0, 0, 0);
      this.resetFilter(p.acc);
      this.findSite();
      return;
    }

    const dt = (p.t - this.t[n - 1]!) / 1000;
    if (dt <= 0) return; // 같은 값이 두 번 오는 기기가 있다
    const mx = this.plane!.x(p.lon);
    const my = this.plane!.y(p.lat);
    const px = this.x[n - 1]!;
    const py = this.y[n - 1]!;
    const jump = Math.hypot(mx - px, my - py);

    if (Math.max(0, jump - p.acc) / dt > IMPOSSIBLE_SPEED && ++this.jumps < REANCHOR_AFTER) {
      this.rejected++;
      return;
    }
    const reanchor = this.jumps >= REANCHOR_AFTER;
    this.jumps = 0;

    if (dt * 1000 > GAP_MS) {
      this.gaps++;
      this.gapMs += dt * 1000;
    }

    if (reanchor || dt > 8) {
      // 오래 끊겼다 돌아오면 필터를 새로 시작하고, 그 사이는 직선으로 잇는다.
      this.resetFilter(p.acc);
      this.accept(p, mx, my, reanchor ? 0 : jump, this.doppler(p, jump / dt) ?? jump / dt);
    } else {
      const [fx, fy] = this.filter(mx, my, p.acc, dt, px, py);
      const filteredSpeed = Math.hypot(this.vx, this.vy);
      const v = this.doppler(p, filteredSpeed) ?? filteredSpeed;
      this.accept(p, fx, fy, ((v + this.speed[n - 1]!) / 2) * dt, v);
    }
    if (!this.site && this.size % 10 === 0) this.findSite();
  }

  /** 지금까지의 기록을 분석한다. 라이딩 중에도 끝난 뒤에도 같은 함수를 쓴다. */
  analyze(): RideStats {
    this.smooth();
    const segments = this.segment();
    const runs = segments.filter((s) => s.kind === 'run');
    const lifts = segments.filter((s) => s.kind === 'lift');
    const sum = (list: Segment[], f: (s: Segment) => number) => list.reduce((a, s) => a + f(s), 0);
    const runDistance = sum(runs, (s) => s.distance);
    const runMs = sum(runs, (s) => s.movingMs);
    const quality: Quality = {
      used: this.size,
      rejected: this.rejected,
      medianAcc: this.medianAcc(),
      gaps: this.gaps,
      gapMs: this.gapMs,
    };
    return {
      resortId: this.site?.resort.id ?? null,
      runCount: runs.length,
      liftCount: lifts.length,
      runDistance,
      liftDistance: sum(lifts, (s) => s.distance),
      vertical: sum(runs, (s) => s.vertical),
      maxSpeed: Math.max(0, ...runs.map((s) => s.maxSpeed)),
      avgSpeed: runMs > 0 ? runDistance / (runMs / 1000) : 0,
      runMs,
      liftMs: sum(lifts, (s) => s.endT - s.startT),
      segments,
      free: this.site || runs.length || this.size < 2 ? null : this.freeMovement(),
      quality,
    };
  }

  /** 마지막 분석 결과를 바탕으로 지금 상태를 고른다 */
  activity(stats: RideStats): Activity {
    const n = this.size;
    if (n === 0) return 'rest';
    const last = stats.segments[stats.segments.length - 1];
    if (last && this.t[n - 1]! - last.endT < 12_000) return last.kind;
    return this.calm[n - 1]! < STILL_SPEED ? 'rest' : 'move';
  }

  // ---- 1·2. 거르기와 다듬기 ----

  private accept(p: GpsPoint, x: number, y: number, step: number, speed: number) {
    this.t.push(p.t);
    this.x.push(x);
    this.y.push(y);
    this.step.push(step);
    this.speed.push(speed);
    this.acceptAlt(p, x, y);
    this.accCounts[Math.round(p.acc!)]!++;
  }

  /** 폰이 고도를 못 주면 가장 가까운 슬로프나 리프트의 땅 높이로 대신한다 */
  private acceptAlt(p: GpsPoint, x: number, y: number) {
    const n = this.rawAlt.length;
    if (p.alt != null && Number.isFinite(p.alt)) {
      // 폰의 고도와 지도의 고도는 기준이 달라서, 처음 받은 순간 앞서 쓴 값들을 폰 기준으로 옮긴다
      if (!this.gpsAltSeen && n > 0) this.rebaseAlt(this.altFrom ? p.alt - this.rawAlt[n - 1]! : 0, p.alt);
      this.gpsAltSeen = true;
      this.altFrom = 'gps';
      this.rawAlt.push(p.alt);
      this.altWeight.push(1 / Math.max(p.altAcc != null && p.altAcc > 0 ? p.altAcc : 10, 3) ** 2);
      return;
    }
    const ground = this.site && groundAt(x, y, this.site);
    if (ground == null) {
      this.rawAlt.push(this.rawAlt[n - 1] ?? 0);
      this.altWeight.push(0);
      return;
    }
    if (this.altFrom === 'gps') {
      const before = groundAt(this.x[n - 1]!, this.y[n - 1]!, this.site!);
      if (before != null) this.altShift = this.rawAlt[n - 1]! - before;
    } else if (this.altFrom === null) {
      this.rebaseAlt(0, ground);
    }
    this.altFrom = 'map';
    this.rawAlt.push(ground + this.altShift);
    this.altWeight.push(1 / 15 ** 2);
  }

  /** 지금까지의 고도를 옮기고 다시 계산하게 한다. 고도가 한 번도 없었던 앞부분은 fill로 채운다 */
  private rebaseAlt(shift: number, fill: number) {
    for (let i = 0; i < this.rawAlt.length; i++) {
      if (this.altFrom === null) this.rawAlt[i] = fill;
      else this.rawAlt[i]! += shift;
      if (this.altFrom === null) this.altWeight[i] = 1e-9;
    }
    this.altDone = 0;
    this.measured.clear();
  }

  /** 도플러 속도가 믿을 만하면 돌려주고, 아니면 null */
  private doppler(p: GpsPoint, expected: number): number | null {
    const v = p.speed;
    if (v == null || v < 0 || v > IMPOSSIBLE_SPEED) return null;
    if (v === 0 && expected > 2) return null; // 속도를 못 재면 0을 주는 기기가 있다
    if (v > expected * 2 + 8) return null; // 위치는 그대로인데 속도만 튄 값
    return v;
  }

  private resetFilter(acc: number) {
    this.vx = 0;
    this.vy = 0;
    this.p00 = acc * acc;
    this.p01 = 0;
    this.p11 = 100;
  }

  private filter(mx: number, my: number, acc: number, dt: number, px: number, py: number): XY {
    const q = 9; // 가속도 분산 (3 m/s²)²
    const p00 = this.p00 + dt * (2 * this.p01 + dt * this.p11) + (q * dt ** 4) / 4;
    const p01 = this.p01 + dt * this.p11 + (q * dt ** 3) / 2;
    const p11 = this.p11 + q * dt * dt;
    const r = Math.max(acc, 3) ** 2;
    const k0 = p00 / (p00 + r);
    const k1 = p01 / (p00 + r);
    const predX = px + this.vx * dt;
    const predY = py + this.vy * dt;
    const ex = mx - predX;
    const ey = my - predY;
    this.vx += k1 * ex;
    this.vy += k1 * ey;
    this.p00 = (1 - k0) * p00;
    this.p01 = (1 - k0) * p01;
    this.p11 = p11 - k1 * p01;
    return [predX + k0 * ex, predY + k0 * ey];
  }

  /** 새로 들어온 구간만 이어서 계산한다. 마지막 몇 초는 뒤쪽 값이 더 오면 다시 계산된다. */
  private smooth() {
    const n = this.size;
    for (let i = Math.max(0, this.calm.length - 3); i < n; i++) {
      let v = 0;
      const a = Math.max(0, i - 3);
      const b = Math.min(n - 1, i + 3);
      for (let j = a; j <= b; j++) v += this.speed[j]!;
      this.calm[i] = v / (b - a + 1);
    }
    let lo = this.altDone;
    for (let i = this.altDone; i < n; i++) {
      while (lo > 0 && this.t[i]! - this.t[lo - 1]! <= ALT_HALF_WINDOW) lo--;
      while (this.t[i]! - this.t[lo]! > ALT_HALF_WINDOW) lo++;
      let w = 0;
      let s = 0;
      for (let j = lo; j < n && this.t[j]! - this.t[i]! <= ALT_HALF_WINDOW; j++) {
        w += this.altWeight[j]!;
        s += this.altWeight[j]! * this.rawAlt[j]!;
      }
      this.alt[i] = w > 0 ? s / w : (this.alt[i - 1] ?? 0);
    }
    while (this.altDone < n && this.t[n - 1]! - this.t[this.altDone]! > ALT_HALF_WINDOW) this.altDone++;
  }

  // ---- 3. 나누기 ----

  /** 고도가 꺾이는 지점들. 이웃한 두 지점 사이가 오르막 또는 내리막 하나가 된다. */
  private pivots(): number[] {
    const n = this.size;
    if (n === 0) return [];
    const alt = this.alt;
    const out = [0];
    let hi = 0;
    let lo = 0;
    let dir = 0;
    for (let i = 1; i < n; i++) {
      if (alt[i]! > alt[hi]!) hi = i;
      if (alt[i]! < alt[lo]!) lo = i;
      if (dir >= 0 && alt[i]! < alt[hi]! - REVERSAL) {
        if (hi > 0) out.push(hi);
        dir = -1;
        lo = i;
      } else if (dir <= 0 && alt[i]! > alt[lo]! + REVERSAL) {
        if (lo > 0) out.push(lo);
        dir = 1;
        hi = i;
      }
    }
    if (out[out.length - 1] !== n - 1) out.push(n - 1);
    return out;
  }

  private segment(): Segment[] {
    const n = this.size;
    if (n < 2) return [];
    const pv = this.pivots();
    const lifts: Leg[] = this.mappedLifts();
    const gaps = () => {
      const edges = [0, ...lifts.flatMap((l) => [l.from, l.to]), n - 1];
      const out: [number, number][] = [];
      for (let k = 0; k < edges.length; k += 2) if (edges[k + 1]! > edges[k]!) out.push([edges[k]!, edges[k + 1]!]);
      return out;
    };
    for (const [from, to] of gaps()) lifts.push(...this.unmappedLifts(pv, from, to));
    lifts.sort((a, b) => a.from - b.from);

    const out = lifts.map((l) => this.measure('lift', l.from, l.to, () => (l.lift?.name ? [l.lift.name] : [])));
    for (const [from, to] of gaps()) {
      const range = this.findRun(pv, from, to);
      if (range) out.push(this.measure('run', range[0], range[1], () => this.slopeNames(range[0], range[1])));
    }
    return out.sort((a, b) => a.startT - b.startT);
  }

  /** 지도에 있는 리프트 탑승 */
  private mappedLifts(): Leg[] {
    if (!this.site) return [];
    for (; this.trackDone < this.size; this.trackDone++) {
      const i = this.trackDone;
      for (const tr of this.site.trackers) tr.push(i, this.x[i]!, this.y[i]!);
    }
    const rides = this.site.trackers.flatMap((tr) => tr.rides());
    const picked = pickRides(rides.filter((r) => !r.down || (r.offset < 15 && this.isSteady(r.from, r.to))));
    return picked.map((r, k) => this.widen(r, picked[k - 1]?.to ?? 0, picked[k + 1]?.from ?? this.size - 1));
  }

  /**
   * 탑승 구간의 앞뒤를 실제 승차·하차 지점까지 넓힌다. 줄의 양 끝에서는 위치 오차 때문에 진행이 잘 안 보여서,
   * 그대로 두면 리프트로 이동한 몇십 m가 활강 거리로 샌다. 줄의 실제 길이를 알고 있으니 그 길이까지만 넓힌다.
   */
  private widen(r: LiftRide, min: number, max: number): Leg {
    let { from, to } = r;
    let room = r.progress > r.lift.length * 0.8 ? r.lift.length - this.pathLength(from, to) : 0;
    const riding = (i: number) => this.speed[i]! > 1 && this.speed[i]! < 9;
    // 앞쪽: 출발 전에는 줄을 서느라 멈춰 있으므로, 멈춘 곳까지 되돌아간다
    for (let back = 0; from > min && riding(from - 1) && back < 60; from--) {
      back += this.step[from]!;
      room -= this.step[from]!;
    }
    // 뒤쪽: 내리면 바로 미끄러져 나가므로 남은 길이만큼만 간다
    for (; to < max && riding(to + 1) && room > 0; to++) room -= this.step[to + 1]!;
    return { from, to, lift: r.lift };
  }

  /** 지도에 없는 리프트: 충분히 높이, 곧게 올라간 구간 */
  private unmappedLifts(pv: number[], from: number, to: number): Leg[] {
    const out: Leg[] = [];
    for (const [p, q] of within(pv, from, to)) {
      const dAlt = this.alt[q]! - this.alt[p]!;
      if (dAlt < (this.site ? 40 : 20) || this.awayFromSite(p, q)) continue;
      let a = p;
      let b = q;
      for (let i = p; i < q; i++) if (this.alt[i]! <= this.alt[p]! + 3) a = i;
      for (let i = q; i > a; i--) if (this.alt[i]! >= this.alt[q]! - 3) b = i;
      const path = this.pathLength(a, b);
      const straight = Math.hypot(this.x[b]! - this.x[a]!, this.y[b]! - this.y[a]!) / path;
      if (path >= 100 && straight > 0.8) out.push({ from: a, to: b, lift: null });
    }
    return out;
  }

  /** 두 리프트 사이의 활강 한 번. 중간의 짧은 오르막이나 휴식은 끊지 않는다. */
  private findRun(pv: number[], from: number, end: number): [number, number] | null {
    const to = this.beforeLeaving(from, end, end === this.size - 1 ? AWAY : FAR);
    const last = end === this.size - 1 || to < end;
    const down = within(pv, from, to).filter(
      ([p, q]) => this.alt[p]! - this.alt[q]! >= 12 && this.pathLength(p, q) >= 80 && !this.awayFromSite(p, q),
    );
    if (!down.length) return null;
    // 리프트에서 내린 직후의 평지는 활강에 넣고, 하루의 첫 리프트 전과 마지막 활강 뒤는 넣지 않는다
    const a = from === 0 ? down[0]![0] : from;
    const b = last ? down[down.length - 1]![1] : to;
    return this.trim(a, b);
  }

  /** 앞뒤로 서 있거나 걷는 부분을 잘라낸다. 바로 옆 리프트의 속도가 섞이지 않게 구간 안쪽 값만 본다. */
  private trim(from: number, to: number): [number, number] | null {
    const gliding = (i: number, dir: 1 | -1) => {
      let v = 0;
      let k = 0;
      for (; k < 7 && i + k * dir >= from && i + k * dir <= to; k++) v += this.speed[i + k * dir]!;
      return this.speed[i]! > GLIDE_SPEED && v / k > GLIDE_SPEED;
    };
    let a = from;
    while (a < to && !gliding(a, 1)) a++;
    let b = to;
    while (b > a && !gliding(b, -1)) b--;
    return b > a ? [a, b] : null;
  }

  /**
   * 스키장을 떠났다면, 떠나기 전에 마지막으로 활강을 멈춘 때(장비를 벗고 차에 싣는 동안)까지만 남긴다.
   * 멈춘 적이 없으면 마지막으로 슬로프에 있던 때까지 남긴다.
   */
  private beforeLeaving(from: number, to: number, limit: number): number {
    if (!this.site) return to;
    const hop = 5;
    let i = from;
    while (i <= to && nearest(this.x[i]!, this.y[i]!, this.site) <= limit) i += hop;
    if (i > to) return to;
    let end = -1;
    let slow = -1;
    for (let j = from; j <= i; j++) {
      if (this.calm[j]! >= GLIDE_SPEED) slow = -1;
      else if (slow < 0) slow = j;
      else if (this.t[j]! - this.t[slow]! >= PACK_MS) end = slow;
    }
    if (end >= 0) return end;
    while (i > from && nearest(this.x[i]!, this.y[i]!, this.site) > 40) i--;
    return i;
  }

  /** i번째 값까지 실제로 이동한 거리. 서 있을 때의 흔들림은 0으로 본다 */
  private moved(i: number): number {
    const sec = (this.t[i]! - this.t[i - 1]!) / 1000;
    const speed = sec > 8 ? this.step[i]! / sec : this.calm[i]!;
    return speed < STILL_SPEED ? 0 : this.step[i]!;
  }

  // ---- 4. 재기 ----

  private measure(kind: 'run' | 'lift', from: number, to: number, names: () => string[]): Segment {
    const key = `${kind}${from}-${to}`;
    const known = this.measured.get(key);
    if (known) return known;
    let distance = 0;
    let movingMs = 0;
    // 경사면의 실제 길이: 15초 단위로 수평 이동과 고도 변화를 합친다
    let flat = 0;
    let chunk = from;
    for (let i = from + 1; i <= to; i++) {
      const d = this.moved(i);
      flat += d;
      if (d > 0) movingMs += this.t[i]! - this.t[i - 1]!;
      if (i === to || this.t[i]! - this.t[chunk]! >= 15_000) {
        const dz = this.alt[i]! - this.alt[chunk]!;
        distance += flat > Math.abs(dz) ? Math.hypot(flat, dz) : flat;
        flat = 0;
        chunk = i;
      }
    }
    const segment: Segment = {
      kind,
      startT: this.t[from]!,
      endT: this.t[to]!,
      distance,
      vertical: Math.abs(this.alt[to]! - this.alt[from]!),
      movingMs,
      maxSpeed: kind === 'run' ? this.topSpeed(from, to) : 0,
      names: names(),
      from,
      to,
    };
    if (this.isFinal(to)) this.measured.set(key, segment);
    return segment;
  }

  /** 뒤에 값이 더 와도 이 지점까지의 고도와 속력 평균이 바뀌지 않는지 */
  private isFinal(i: number) {
    return i < this.altDone && i < this.size - 4;
  }

  private medianAcc(): number | null {
    let seen = 0;
    for (let a = 0; a < this.accCounts.length; a++) {
      seen += this.accCounts[a]!;
      if (seen * 2 >= this.size && seen > 0) return a;
    }
    return null;
  }

  private freeMovement() {
    const all = this.measure('run', 0, this.size - 1, () => []);
    return { distance: all.distance, movingMs: all.movingMs, maxSpeed: all.maxSpeed };
  }

  /** 순간적으로 튄 값이 최고속력이 되지 않도록, 연속 5개 값의 중앙값 중 가장 큰 것을 쓴다 */
  private topSpeed(from: number, to: number): number {
    let best = 0;
    for (let i = from + 2; i <= to - 2; i++) {
      if (this.t[i + 2]! - this.t[i - 2]! > 10_000) continue;
      const m = median(this.speed.slice(i - 2, i + 3))!;
      if (m > best) best = m;
    }
    return best;
  }

  private pathLength(from: number, to: number) {
    const key = `${from}-${to}`;
    let d = this.lengths.get(key);
    if (d !== undefined) return d;
    d = 0;
    for (let i = from + 1; i <= to; i++) d += this.moved(i);
    if (this.isFinal(to)) this.lengths.set(key, d);
    return d;
  }

  // ---- 스키장 대조 ----

  private findSite() {
    const i = this.size - 1;
    const [lat, lon] = this.toLatLon(i);
    let best: Site | null = null;
    let bestDist = RESORT_RADIUS;
    for (const resort of this.resorts) {
      const [w, s, e, n] = resort.bounds;
      if (lon < w - 0.02 || lon > e + 0.02 || lat < s - 0.02 || lat > n + 0.02) continue;
      const site = this.project(resort);
      const d = nearest(this.x[i]!, this.y[i]!, site);
      if (d < bestDist) {
        best = site;
        bestDist = d;
      }
    }
    this.site = best;
  }

  private project(resort: Resort): Site {
    const plane = this.plane!;
    const line = (coords: Coord[]): XY[] => coords.map(([lon, lat]) => [plane.x(lon), plane.y(lat)]);
    const lifts = resort.lifts.map((l): LiftShape => {
      const up = l.coords[0]![2] <= l.coords[l.coords.length - 1]![2] ? l.coords : [...l.coords].reverse();
      const xy = line(up);
      let length = 0;
      for (let i = 1; i < xy.length; i++) length += Math.hypot(xy[i]![0] - xy[i - 1]![0], xy[i]![1] - xy[i - 1]![1]);
      return {
        name: l.name,
        gondola: l.type === 'gondola' || l.type === 'cable_car',
        line: xy,
        heights: up.map((c) => c[2]),
        box: boxOf(xy),
        length,
      };
    });
    return {
      resort,
      lifts,
      slopes: resort.slopes.map((s) => {
        const xy = line(s.coords);
        return { name: s.name, area: s.area, line: xy, heights: s.coords.map((c) => c[2]), box: boxOf(xy) };
      }),
      trackers: lifts.flatMap((l) => [
        new LiftTracker(l, false, this.t),
        ...(l.gondola ? [new LiftTracker(l, true, this.t)] : []),
      ]),
    };
  }

  /** 스키장을 벗어난 구간(집에 가는 차 안 등)인지 */
  private awayFromSite(from: number, to: number): boolean {
    if (!this.site) return false;
    const key = `${from}-${to}`;
    const known = this.awayLegs.get(key);
    if (known !== undefined) return known;
    let away = 0;
    let total = 0;
    const hop = Math.max(1, Math.floor((to - from) / 40));
    for (let i = from; i <= to; i += hop) {
      total++;
      if (nearest(this.x[i]!, this.y[i]!, this.site) > AWAY) away++;
    }
    const result = away / total > 0.5;
    this.awayLegs.set(key, result);
    return result;
  }

  /** 곤돌라처럼 속도가 일정한지 */
  private isSteady(from: number, to: number): boolean {
    const v: number[] = [];
    for (let i = from; i <= to; i++) if (this.speed[i]! > 1) v.push(this.speed[i]!);
    if (v.length < 5) return false;
    const mid = median(v)!;
    const spread = median(v.map((s) => Math.abs(s - mid)))!;
    return mid < 8 && spread < 0.6;
  }

  private slopeNames(from: number, to: number): string[] {
    if (!this.site) return [];
    const meters = new Map<string, number>();
    let total = 0;
    for (let i = from; i < to; i += 3) {
      let d = 0;
      for (let j = i + 1; j <= Math.min(i + 3, to); j++) d += this.moved(j);
      total += d;
      let name: string | null = null;
      let best = 45;
      for (const s of this.site.slopes) {
        if (!inBox(this.x[i]!, this.y[i]!, s.box, best)) continue;
        const near = s.area && inRing(this.x[i]!, this.y[i]!, s.line) ? 0 : distToLine(this.x[i]!, this.y[i]!, s.line);
        if (near < best) {
          best = near;
          name = s.name;
        }
      }
      if (name) meters.set(name, (meters.get(name) ?? 0) + d);
    }
    return [...meters].filter(([, m]) => m >= total * 0.2 || m >= 300).map(([n]) => n);
  }
}

/** 고도가 꺾이는 지점들을 from~to 범위로 잘라 [시작, 끝] 구간들로 만든다 */
function within(pv: number[], from: number, to: number): [number, number][] {
  const cut = [from, ...pv.filter((p) => p > from && p < to), to];
  return cut.slice(1).map((q, k) => [cut[k]!, q]);
}

function nearest(x: number, y: number, site: Site): number {
  let best = Infinity;
  for (const s of [...site.lifts, ...site.slopes]) {
    if (inBox(x, y, s.box, best)) best = Math.min(best, distToLine(x, y, s.line));
  }
  return best;
}

/** 가장 가까운 슬로프나 리프트의 땅 높이. 근처에 아무것도 없으면 null */
function groundAt(x: number, y: number, site: Site): number | null {
  let best = AWAY;
  let height: number | null = null;
  for (const s of [...site.lifts, ...site.slopes]) {
    if (!inBox(x, y, s.box, best)) continue;
    const { dist, along } = nearestOn(x, y, s.line);
    if (dist >= best) continue;
    best = dist;
    let i = 1;
    let walked = 0;
    let len = 0;
    for (; i < s.line.length; i++) {
      len = Math.hypot(s.line[i]![0] - s.line[i - 1]![0], s.line[i]![1] - s.line[i - 1]![1]);
      if (walked + len >= along || i === s.line.length - 1) break;
      walked += len;
    }
    const u = len > 0 ? Math.min(1, (along - walked) / len) : 0;
    height = s.heights[i - 1]! + (s.heights[i]! - s.heights[i - 1]!) * u;
  }
  return height;
}

export function analyzeRide(points: Iterable<GpsPoint>, resorts: readonly Resort[]): RideStats {
  const engine = new RideEngine(resorts);
  for (const p of points) engine.push(p);
  return engine.analyze();
}
