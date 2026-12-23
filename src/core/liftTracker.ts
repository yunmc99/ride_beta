import { inBox, nearestOn, type Box, type XY } from './geo';

/*
 * 리프트 줄 하나를 지켜보다가, 줄 가까이에서 한 방향으로 꾸준히 이동한 구간을 탑승으로 찾는다.
 * 고도를 쓰지 않으므로 GPS 고도가 흔들려도 결과가 바뀌지 않는다.
 */

export interface LiftShape {
  name: string | null;
  /** 매달려 내려올 수도 있는 종류인지 */
  gondola: boolean;
  /** 아래 → 위 순서 */
  line: XY[];
  /** 줄의 점마다 땅 높이 (m) */
  heights: number[];
  box: Box;
  length: number;
}

export interface LiftRide {
  lift: LiftShape;
  down: boolean;
  from: number;
  to: number;
  /** 줄을 따라 이동한 거리 (m) */
  progress: number;
  /** 줄에서 떨어져 있던 평균 거리 (m) */
  offset: number;
}

/** 줄에서 이만큼 안에 있으면 가까이 있는 것으로 본다 (m) */
const NEAR = 35;
/** 이만큼 뒤로 가면 탑승이 끝난 것으로 본다 (m) */
const BACKSLIDE = 40;
/** 줄에서 벗어나도 이 시간까지는 GPS 오차로 보고 기다린다 (ms) */
const PATIENCE = 45_000;

export class LiftTracker {
  private from = -1;
  private to = -1;
  private s0 = 0;
  private s1 = 0;
  private lastNear = 0;
  private offsetSum = 0;
  private offsetCount = 0;
  readonly done: LiftRide[] = [];

  constructor(
    private readonly lift: LiftShape,
    private readonly down: boolean,
    private readonly t: readonly number[],
  ) {}

  push(i: number, x: number, y: number): void {
    const spot = inBox(x, y, this.lift.box, NEAR) ? nearestOn(x, y, this.lift.line) : null;
    if (!spot || spot.dist > NEAR) {
      if (this.from >= 0 && this.t[i]! - this.lastNear > PATIENCE) this.close();
      return;
    }
    const { dist: d, along } = spot;
    const at = this.down ? this.lift.length - along : along;
    if (this.from >= 0 && at < this.s1 - BACKSLIDE) this.close();
    if (this.from < 0 || (at <= this.s0 + 8 && this.s1 - this.s0 < BACKSLIDE)) {
      // 승강장에서 기다리는 동안은 출발 시점을 계속 뒤로 미룬다
      this.s0 = this.from < 0 ? at : Math.min(this.s0, at);
      this.s1 = Math.max(at, this.s0);
      this.from = i;
      this.to = i;
      this.offsetSum = 0;
      this.offsetCount = 0;
    } else if (at > this.s1 + 1) {
      this.s1 = at;
      this.to = i;
    }
    this.lastNear = this.t[i]!;
    this.offsetSum += d;
    this.offsetCount++;
  }

  /** 아직 끝나지 않은 탑승도 포함해서 돌려준다 */
  rides(): LiftRide[] {
    const open = this.current();
    return open ? [...this.done, open] : this.done;
  }

  private close() {
    const ride = this.current();
    if (ride) this.done.push(ride);
    this.from = -1;
  }

  private current(): LiftRide | null {
    if (this.from < 0) return null;
    const progress = this.s1 - this.s0;
    const len = this.lift.length;
    const need = this.down ? len * 0.8 : Math.max(50, Math.min(len * 0.5, 150));
    const sec = (this.t[this.to]! - this.t[this.from]!) / 1000;
    if (progress < need || progress / sec > 10) return null;
    return {
      lift: this.lift,
      down: this.down,
      from: this.from,
      to: this.to,
      progress,
      offset: this.offsetSum / this.offsetCount,
    };
  }
}

/** 나란한 리프트가 둘 다 잡히면, 더 길게 따라간 쪽을, 비슷하면 줄에 더 가까운 쪽을 고른다 */
export function pickRides(all: LiftRide[]): LiftRide[] {
  const score = (r: LiftRide) => r.progress - r.offset * 10;
  const chosen: LiftRide[] = [];
  for (const r of [...all].sort((a, b) => score(b) - score(a))) {
    if (chosen.every((c) => r.from >= c.to || r.to <= c.from)) chosen.push(r);
  }
  return chosen.sort((a, b) => a.from - b.from);
}
