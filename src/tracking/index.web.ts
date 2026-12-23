// 웹에는 백그라운드 위치 추적이 없다. 화면 확인은 데모 라이딩으로 한다.
export type StartResult = 'ok' | 'denied' | 'approximate' | 'off' | 'failed';
export const startTracking = async (): Promise<StartResult> => 'off';
export const stopTracking = async () => {};
export const resumeTracking = async () => {};
