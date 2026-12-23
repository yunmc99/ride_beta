import type { GpsPoint } from './types';

/*
 * GPX는 운동 앱들이 공통으로 읽는 경로 파일이다. 다른 앱 기록과 겹쳐 볼 수 있고,
 * 엔진을 고칠 때 실제 라이딩을 그대로 다시 넣어볼 수 있도록 오차와 속도도 함께 적는다.
 */

export function toGpx(name: string, points: readonly GpsPoint[]): string {
  const body = points.map((p) => {
    const ext = [
      p.acc != null && `<rb:acc>${p.acc.toFixed(1)}</rb:acc>`,
      p.altAcc != null && `<rb:altAcc>${p.altAcc.toFixed(1)}</rb:altAcc>`,
      p.speed != null && `<rb:speed>${p.speed.toFixed(2)}</rb:speed>`,
    ].filter(Boolean);
    return (
      `<trkpt lat="${p.lat.toFixed(7)}" lon="${p.lon.toFixed(7)}">` +
      (p.alt != null ? `<ele>${p.alt.toFixed(1)}</ele>` : '') +
      `<time>${new Date(p.t).toISOString()}</time><extensions>${ext.join('')}</extensions></trkpt>`
    );
  });
  const safe = name.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="ride_beta" xmlns="http://www.topografix.com/GPX/1/1" xmlns:rb="https://github.com/yunmc99/ride_beta">',
    `<trk><name>${safe}</name><trkseg>`,
    ...body,
    '</trkseg></trk></gpx>',
  ].join('\n');
}

export function fromGpx(xml: string): GpsPoint[] {
  const num = (s: string, tag: string) => {
    const m = s.match(new RegExp(`<${tag}>([^<]+)</${tag}>`));
    return m ? Number(m[1]) : null;
  };
  return [...xml.matchAll(/<trkpt lat="([^"]+)" lon="([^"]+)">(.*?)<\/trkpt>/gs)].map(([, lat, lon, rest]) => ({
    t: Date.parse(rest!.match(/<time>([^<]+)</)![1]!),
    lat: Number(lat),
    lon: Number(lon),
    alt: num(rest!, 'ele'),
    // 다른 앱이 만든 파일에는 오차가 없으므로 보통 값으로 둔다
    acc: num(rest!, 'rb:acc') ?? 8,
    altAcc: num(rest!, 'rb:altAcc'),
    speed: num(rest!, 'rb:speed'),
  }));
}
