import { toGpx } from '../core/gpx';
import type { GpsPoint } from '../core/types';

export async function shareGpx(name: string, startedAt: number, points: readonly GpsPoint[]) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([toGpx(name, points)], { type: 'application/gpx+xml' }));
  a.download = `ride-${new Date(startedAt).toISOString().slice(0, 10)}.gpx`;
  a.click();
  URL.revokeObjectURL(a.href);
}
