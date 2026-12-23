// 한국 스키장의 슬로프·리프트 좌표를 OpenSkiMap(OpenStreetMap 기반)에서 받아
// src/data/resorts.json 으로 만든다.
//
//   node scripts/build-resorts.mjs              인터넷에서 받기 (약 1GB를 흘려보내며 한국 것만 남김)
//   node scripts/build-resorts.mjs extract.json 이미 받아둔 { runs, lifts } 파일 사용
import { readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';

const BASE = 'https://tiles.openskimap.org/geojson';

// match: OpenSkiMap 스키장 이름에 들어 있는 글자
const RESORTS = [
  { id: 'yongpyong', name: '모나용평', region: '강원 평창', match: '용평' },
  { id: 'phoenix', name: '휘닉스 스노우파크', region: '강원 평창', match: '휘닉스' },
  { id: 'alpensia', name: '알펜시아', region: '강원 평창', match: '알펜시아' },
  { id: 'high1', name: '하이원리조트', region: '강원 정선', match: '하이원' },
  { id: 'o2', name: '오투리조트', region: '강원 태백', match: '오투' },
  { id: 'wellihilli', name: '웰리힐리파크', region: '강원 횡성', match: '웰리힐리' },
  { id: 'vivaldi', name: '비발디파크', region: '강원 홍천', match: '비발디' },
  { id: 'elysian', name: '엘리시안 강촌', region: '강원 춘천', match: '엘리시안' },
  { id: 'oakvalley', name: '오크밸리', region: '강원 원주', match: '오크힐스' },
  { id: 'konjiam', name: '곤지암리조트', region: '경기 광주', match: '곤지암' },
  { id: 'jisan', name: '지산 포레스트 리조트', region: '경기 이천', match: '지산' },
  { id: 'muju', name: '무주 덕유산리조트', region: '전북 무주', match: '무주' },
  { id: 'edenvalley', name: '에덴밸리리조트', region: '경남 양산', match: '에덴' },
];

const LEVEL = {
  novice: '초급',
  easy: '초급',
  intermediate: '중급',
  advanced: '상급',
  expert: '최상급',
};

async function download(name) {
  const res = await fetch(`${BASE}/${name}.geojson`);
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  const out = [];
  for await (const line of createInterface({ input: Readable.fromWeb(res.body) })) {
    if (!line.includes('"KR"')) continue;
    out.push(JSON.parse(line.trim().replace(/,$/, '')));
  }
  return out;
}

const areaNames = (f) => (f.properties.skiAreas ?? []).map((a) => a.properties.name ?? '');

// "도도(초급), Dodo" -> { name: '도도', level: '초급' }
function parseName(raw) {
  if (!raw) return { name: null, level: null };
  const parts = raw.split(',').map((s) => s.trim());
  let name = parts.find((s) => /[가-힣]/.test(s)) ?? parts[0];
  const level = name.match(/(최상급|상급|중급|초급|고급)/)?.[1] ?? null;
  name = name.replace(/\s*\((최상급|상급|중급|초급|고급|강습)\)\s*/, '').trim();
  return { name, level: level === '고급' ? '상급' : level };
}

// 좌표는 소수 6자리(약 0.1m), 고도는 0.1m 까지만 남긴다.
const slim = (coords) =>
  coords.map(([lon, lat, ele]) => [+lon.toFixed(6), +lat.toFixed(6), ele == null ? null : +ele.toFixed(1)]);

const cached = process.argv[2] ? JSON.parse(readFileSync(process.argv[2], 'utf8')) : null;
const [runs, lifts] = cached ? [cached.runs, cached.lifts] : await Promise.all([download('runs'), download('lifts')]);

const resorts = RESORTS.map(({ match, ...info }) => {
  const mine = (f) => areaNames(f).some((n) => n.includes(match)) && f.properties.status === 'operating';
  const slopes = runs
    .filter((f) => mine(f) && (f.properties.uses ?? []).includes('downhill'))
    .map((f) => {
      const { name, level } = parseName(f.properties.name);
      const area = f.geometry.type === 'Polygon';
      return {
        id: f.properties.id.slice(0, 10),
        name,
        level: LEVEL[f.properties.difficulty] ?? level,
        area,
        coords: slim(area ? f.geometry.coordinates[0] : f.geometry.coordinates),
      };
    });
  const liftList = lifts.filter(mine).map((f) => ({
    id: f.properties.id.slice(0, 10),
    name: parseName(f.properties.name).name,
    type: f.properties.liftType,
    coords: slim(f.geometry.coordinates),
  }));
  const all = [...slopes, ...liftList].flatMap((x) => x.coords);
  const lons = all.map((c) => c[0]);
  const lats = all.map((c) => c[1]);
  return {
    ...info,
    bounds: [Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)],
    slopes,
    lifts: liftList,
  };
});

const out = {
  attribution: '© OpenStreetMap contributors (ODbL), OpenSkiMap.org',
  resorts,
};
writeFileSync(new URL('../src/data/resorts.json', import.meta.url), JSON.stringify(out));
for (const r of resorts) {
  const unnamed = r.slopes.filter((s) => !s.name).length;
  const noLevel = r.slopes.filter((s) => !s.level).length;
  console.log(
    `${r.name}: 슬로프 ${r.slopes.length} (이름 없음 ${unnamed}, 난이도 없음 ${noLevel}), 리프트 ${r.lifts.length}`,
  );
}
