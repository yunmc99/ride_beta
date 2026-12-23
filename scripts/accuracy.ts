// 가상 라이딩으로 엔진 오차를 재서 표로 보여준다: npx tsx scripts/accuracy.ts
import { analyzeRide } from '../src/core/engine';
import { RESORTS } from '../src/core/resorts';
import { dayPlan, loops, NOISE, simulate } from '../src/core/simulate';

const pct = (a: number, b: number) => ((a - b) / b) * 100;
for (const level of ['good', 'typical', 'bad'] as const) {
  console.log(`\n== ${level}`);
  const all = { dist: [] as number[], vert: [] as number[], max: [] as number[], runs: 0, days: 0 };
  for (const r of RESORTS) {
    if (!loops(r).length) {
      console.log(`${r.id}: 짝 없음`);
      continue;
    }
    const e = { dist: [] as number[], vert: [] as number[], max: [] as number[], bad: [] as string[] };
    for (let seed = 1; seed <= 6; seed++) {
      const { points, truth } = simulate(r, dayPlan(r, 10, seed), NOISE[level], seed);
      const s = analyzeRide(points, RESORTS);
      e.dist.push(pct(s.runDistance, truth.runDistance));
      e.vert.push(pct(s.vertical, truth.vertical));
      e.max.push((s.maxSpeed - truth.maxSpeed) * 3.6);
      if (s.runCount !== truth.runs || s.liftCount !== truth.lifts || s.resortId !== r.id)
        e.bad.push(`#${seed} ${s.resortId} run ${s.runCount}/${truth.runs} lift ${s.liftCount}/${truth.lifts}`);
      else all.runs++;
      all.days++;
    }
    const f = (a: number[]) => `${Math.min(...a).toFixed(1)}~${Math.max(...a).toFixed(1)}`;
    console.log(
      `${r.id.padEnd(11)} 거리 ${f(e.dist)}%  고도 ${f(e.vert)}%  최고속력 ${f(e.max)}km/h  ${e.bad.join('; ')}`,
    );
    all.dist.push(...e.dist);
    all.vert.push(...e.vert);
    all.max.push(...e.max);
  }
  const mean = (a: number[]) => (a.reduce((x, y) => x + Math.abs(y), 0) / a.length).toFixed(1);
  console.log(
    `-- 평균 |오차| 거리 ${mean(all.dist)}% 고도 ${mean(all.vert)}% 최고속력 ${mean(all.max)}km/h, 횟수 일치 ${all.runs}/${all.days}일`,
  );
}
