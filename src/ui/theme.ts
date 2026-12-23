import type { Activity } from '../core/types';

export const color = {
  ink: '#0A1722',
  inkSoft: '#4A5C6A',
  snow: '#F3F6F8',
  line: '#D5DDE3',
  run: '#FFB000',
  lift: '#9AD4FF',
  danger: '#B3261E',
  white: '#FFFFFF',
};

/** 라이딩 화면의 배경색. 멀리서 색만 봐도 상태를 알 수 있게 한다 */
export const activityColor: Record<Activity, string> = {
  run: color.run,
  lift: color.lift,
  rest: color.snow,
  move: color.snow,
};
export const activityLabel: Record<Activity, string> = {
  run: '활강 중',
  lift: '리프트 타는 중',
  rest: '쉬는 중',
  move: '이동 중',
};
