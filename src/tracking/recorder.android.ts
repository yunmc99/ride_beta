import { BackgroundSessionState, Location, LocationProfile, type PositionWatchHandle } from 'expo-location/next';
import { storage } from '../storage';

/*
 * 안드로이드용 기록기. "라이딩 기록 중" 알림을 띄워 앱이 살아 있게 하고, GPS 값을 직접 받아 바로 저장한다.
 *
 * 아이폰처럼 startLocationUpdatesAsync를 쓰면 안 된다. 그 함수는 값 하나마다 작업 예약(JobScheduler)을
 * 거치는데, 안드로이드 16부터는 여기에 시간 제한이 걸리고 밀린 값은 버려진다.
 */
let watch: PositionWatchHandle | null = null;

export async function startRecorder(): Promise<void> {
  await keepAlive();
  watch ??= Location.watchPosition({
    profile: LocationProfile.AUTOMOTIVE_NAVIGATION, // 가장 정확하게, 1초마다
    onPosition: (p) => {
      const ride = storage.activeRide();
      if (!ride) return;
      storage.addPoints(ride.id, [
        {
          t: p.timestamp,
          lat: p.coordinates.latitude,
          lon: p.coordinates.longitude,
          alt: p.altitude,
          acc: p.horizontalAccuracy,
          altAcc: p.verticalAccuracy,
          speed: p.speed,
        },
      ]);
    },
    onError: (e) => console.warn('GPS 오류', e.code, e.message),
  });
}

async function keepAlive() {
  try {
    await Location.ensureBackgroundSessionStarted({
      notificationTitle: '라이딩 기록 중',
      notificationBody: '화면을 꺼도 계속 기록됩니다.',
      notificationColor: 0x0a1722,
    });
  } catch (e) {
    // 느린 폰은 4초 안에 시작을 확인하지 못해 오류가 날 수 있다. 실제로 켜지는지 조금 더 기다린다.
    const state = () => Location.getBackgroundSessionStatus().state;
    for (let i = 0; i < 30 && state() === BackgroundSessionState.PENDING; i++) {
      await new Promise((done) => setTimeout(done, 500));
    }
    if (state() !== BackgroundSessionState.PROMOTED) throw e;
  }
}

export async function stopRecorder(): Promise<void> {
  watch?.dispose();
  watch = null;
  await Location.stopBackgroundSession();
}

export const isRecording = async () => watch !== null;
