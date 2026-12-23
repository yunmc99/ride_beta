export const km = (m: number, digits = 2) => (m / 1000).toFixed(digits);
export const kmh = (ms: number) => (ms * 3.6).toFixed(0);
export const meters = (m: number) => Math.round(m).toLocaleString('ko-KR');

/** 3:07 또는 1:23:45 */
export function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const two = (n: number) => String(n).padStart(2, '0');
  const h = Math.floor(s / 3600);
  const m = Math.floor(s / 60) % 60;
  return h > 0 ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}

const DAYS = '일월화수목금토';
export function dateLabel(t: number): string {
  const d = new Date(t);
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${DAYS[d.getDay()]})`;
}
export function timeLabel(t: number): string {
  const d = new Date(t);
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** 스키 시즌은 해를 넘기므로 7월을 경계로 나눈다: 26/27 */
export function seasonOf(t: number): string {
  const d = new Date(t);
  const y = d.getMonth() >= 6 ? d.getFullYear() : d.getFullYear() - 1;
  return `${String(y % 100).padStart(2, '0')}/${String((y + 1) % 100).padStart(2, '0')}`;
}
