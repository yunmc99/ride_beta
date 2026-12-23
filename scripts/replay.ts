// 앱에서 내보낸 GPX를 엔진에 다시 넣어 결과를 본다: npx tsx scripts/replay.ts ride.gpx
import { readFileSync } from 'node:fs';
import { analyzeRide } from '../src/core/engine';
import { clock, km, kmh, timeLabel } from '../src/core/format';
import { fromGpx } from '../src/core/gpx';
import { findResort, RESORTS } from '../src/core/resorts';

const s = analyzeRide(fromGpx(readFileSync(process.argv[2]!, 'utf8')), RESORTS);
console.log(
  `${findResort(s.resortId)?.name ?? '스키장 밖'}: ${km(s.runDistance)}km, ${s.runCount}번, 최고 ${kmh(s.maxSpeed)}km/h`,
);
for (const g of s.segments) {
  console.log(
    `${timeLabel(g.startT)} ${g.kind === 'run' ? '활강  ' : '리프트'} ${km(g.distance)}km ${g.vertical.toFixed(0)}m ${clock(g.endT - g.startT)} 최고 ${kmh(g.maxSpeed)}km/h ${g.names.join(', ')}`,
  );
}
if (s.free) console.log(`활강 없음. 움직인 거리 ${km(s.free.distance)}km`);
console.log('신호:', s.quality);
