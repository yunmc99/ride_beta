import type { GpsPoint, RideStats } from '../core/types';

export interface Ride {
  id: number;
  startedAt: number;
  /** 기록 중이면 null */
  endedAt: number | null;
  stats: RideStats | null;
}

export interface Profile {
  name: string;
  /** 사진 파일 이름(웹에서는 주소). 화면에 쓸 때는 photoUri()로 바꾼다 */
  photo: string | null;
}

export interface Storage {
  getProfile(): Profile;
  saveProfile(profile: Profile): void;
  startRide(startedAt: number): Ride;
  finishRide(id: number, endedAt: number, stats: RideStats): void;
  saveStats(id: number, stats: RideStats): void;
  activeRide(): Ride | null;
  finishedRides(): Ride[];
  getRide(id: number): Ride | null;
  deleteRide(id: number): void;
  addPoints(rideId: number, points: readonly GpsPoint[]): void;
  /** rowId보다 나중에 저장된 값들. 처음부터 읽으려면 0 */
  pointsAfter(rideId: number, rowId: number): { points: GpsPoint[]; rowId: number };
}
