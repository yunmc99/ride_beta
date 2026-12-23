import type { GpsPoint } from '../core/types';
import type { Profile, Ride, Storage } from './types';

export { distanceOf, type Profile, type Ride } from './types';

// 웹은 화면 미리보기용이라 메모리에만 둔다. 새로고침하면 사라진다.
const rides = new Map<number, Ride>();
const points = new Map<number, GpsPoint[]>();
let profile: Profile = { name: '', handle: '', photo: null };

export const storage: Storage = {
  getProfile: () => profile,
  saveProfile(next) {
    profile = next;
  },
  startRide(startedAt) {
    const ride: Ride = { id: rides.size + 1, startedAt, endedAt: null, stats: null };
    rides.set(ride.id, ride);
    points.set(ride.id, []);
    return ride;
  },
  finishRide(id, endedAt, stats) {
    rides.set(id, { ...rides.get(id)!, endedAt, stats });
  },
  saveStats(id, stats) {
    rides.set(id, { ...rides.get(id)!, stats });
  },
  activeRide: () => [...rides.values()].find((r) => r.endedAt === null) ?? null,
  finishedRides: () => [...rides.values()].filter((r) => r.endedAt !== null).sort((a, b) => b.startedAt - a.startedAt),
  getRide: (id) => rides.get(id) ?? null,
  deleteRide(id) {
    rides.delete(id);
    points.delete(id);
  },
  addPoints: (id, added) => void points.get(id)?.push(...added),
  pointsAfter: (id, rowId) => {
    const all = points.get(id) ?? [];
    return { points: all.slice(rowId), rowId: all.length };
  },
};
