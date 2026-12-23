/** 폰이 준 GPS 값 한 개. 단위: 시각 ms, 거리 m, 속도 m/s */
export interface GpsPoint {
  t: number;
  lat: number;
  lon: number;
  alt: number | null;
  /** 수평 오차 반경 */
  acc: number | null;
  altAcc: number | null;
  /** GPS 칩이 도플러 효과로 직접 잰 속도. 못 재면 null 또는 음수 */
  speed: number | null;
}

export type Level = '초급' | '중급' | '상급' | '최상급';

/** [경도, 위도, 고도] */
export type Coord = [number, number, number];

export interface Slope {
  id: string;
  name: string | null;
  level: Level | null;
  /** true면 coords가 중심선이 아니라 슬로프 외곽선 */
  area: boolean;
  coords: Coord[];
}

export interface Lift {
  id: string;
  name: string | null;
  type: string;
  coords: Coord[];
}

export interface Resort {
  id: string;
  name: string;
  region: string;
  /** [서, 남, 동, 북] */
  bounds: [number, number, number, number];
  slopes: Slope[];
  lifts: Lift[];
}

export interface Segment {
  kind: 'run' | 'lift';
  startT: number;
  endT: number;
  /** m */
  distance: number;
  /** 활강은 내려온 높이, 리프트는 올라간 높이 (m) */
  vertical: number;
  /** 실제로 움직인 시간 (ms) */
  movingMs: number;
  /** m/s. 리프트는 0 */
  maxSpeed: number;
  /** 탄 슬로프 이름들 또는 리프트 이름 */
  names: string[];
  /** 엔진 샘플 배열에서의 범위 */
  from: number;
  to: number;
}

export interface Quality {
  /** 쓴 GPS 값 개수 */
  used: number;
  /** 버린 GPS 값 개수 */
  rejected: number;
  /** 수평 오차의 중앙값 (m) */
  medianAcc: number | null;
  /** 15초 넘게 신호가 없던 횟수와 총 시간 */
  gaps: number;
  gapMs: number;
}

/** 지금 무엇을 하고 있는지 */
export type Activity = 'run' | 'lift' | 'rest' | 'move';

export interface RideStats {
  resortId: string | null;
  runCount: number;
  liftCount: number;
  /** 활강 거리 합계 (m) */
  runDistance: number;
  liftDistance: number;
  /** 내려온 높이 합계 (m) */
  vertical: number;
  /** m/s */
  maxSpeed: number;
  /** 활강 중 평균속력, m/s */
  avgSpeed: number;
  runMs: number;
  liftMs: number;
  segments: Segment[];
  /** 스키장도 아니고 활강도 없을 때(동네 테스트 등): 움직인 거리를 모두 센 값 */
  free: { distance: number; movingMs: number; maxSpeed: number } | null;
  quality: Quality;
}
