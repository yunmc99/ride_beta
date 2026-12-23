const M_PER_DEG_LAT = 111_320;

/** 위경도를 기준점에서의 미터 좌표로 바꾼다. 스키장 크기(수 km)에서는 평면으로 봐도 오차가 무시할 만하다. */
export class LocalPlane {
  private readonly kx: number;
  constructor(
    private readonly lat0: number,
    private readonly lon0: number,
  ) {
    this.kx = M_PER_DEG_LAT * Math.cos((lat0 * Math.PI) / 180);
  }
  x(lon: number) {
    return (lon - this.lon0) * this.kx;
  }
  y(lat: number) {
    return (lat - this.lat0) * M_PER_DEG_LAT;
  }
  lon(x: number) {
    return x / this.kx + this.lon0;
  }
  lat(y: number) {
    return y / M_PER_DEG_LAT + this.lat0;
  }
}

export type XY = readonly [number, number];

/** [서, 남, 동, 북] */
export type Box = [number, number, number, number];

export function boxOf(line: readonly XY[]): Box {
  const xs = line.map((p) => p[0]);
  const ys = line.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/** 상자에서 margin 안쪽인지. 비싼 거리 계산을 하기 전에 먼 것을 거른다 */
export const inBox = (x: number, y: number, [w, s, e, n]: Box, margin: number) =>
  x >= w - margin && x <= e + margin && y >= s - margin && y <= n + margin;

/** 꺾은선에서 가장 가까운 지점: 거리와, 그 지점이 시작점부터 몇 m인지 */
export function nearestOn(x: number, y: number, line: readonly XY[]): { dist: number; along: number } {
  // 하루에 수십만 번 불리므로 제곱 거리로 비교하고 제곱근은 꼭 필요할 때만 쓴다
  let best = Infinity;
  let along = 0;
  let walked = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]!;
    const b = line[i]!;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const px = x - a[0];
    const py = y - a[1];
    const len2 = dx * dx + dy * dy;
    const len = Math.sqrt(len2);
    let u = len2 === 0 ? 0 : (px * dx + py * dy) / len2;
    if (u < 0) u = 0;
    else if (u > 1) u = 1;
    const ex = px - u * dx;
    const ey = py - u * dy;
    const d2 = ex * ex + ey * ey;
    if (d2 < best) {
      best = d2;
      along = walked + u * len;
    }
    walked += len;
  }
  return { dist: Math.sqrt(best), along };
}

export const distToLine = (x: number, y: number, line: readonly XY[]) => nearestOn(x, y, line).dist;

export function inRing(x: number, y: number, ring: readonly XY[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!;
    const [xj, yj] = ring[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}
