import { File, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';
import { toGpx } from '../core/gpx';
import type { GpsPoint } from '../core/types';

export async function shareGpx(name: string, startedAt: number, points: readonly GpsPoint[]) {
  const file = new File(Paths.cache, `ride-${new Date(startedAt).toISOString().slice(0, 10)}.gpx`);
  file.create({ overwrite: true });
  await file.write(toGpx(name, points));
  await shareAsync(file.uri, { mimeType: 'application/gpx+xml', UTI: 'com.topografix.gpx' });
}
