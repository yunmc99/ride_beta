import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { storage } from '../storage';

/*
 * 아이폰용 기록기. 안드로이드는 recorder.android.ts를 쓴다.
 * 화면이 꺼져 있을 때도 불리므로 화면 코드 밖(모듈 최상단)에서 등록해야 한다.
 */
const TASK = 'ride-location';

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
  if (error || !data) return;
  const ride = storage.activeRide();
  if (!ride) return;
  storage.addPoints(
    ride.id,
    data.locations.map(({ timestamp, coords }) => ({
      t: timestamp,
      lat: coords.latitude,
      lon: coords.longitude,
      alt: coords.altitude,
      acc: coords.accuracy,
      altAcc: coords.altitudeAccuracy,
      speed: coords.speed,
    })),
  );
});

export const startRecorder = () =>
  Location.startLocationUpdatesAsync(TASK, {
    accuracy: Location.Accuracy.Highest,
    distanceInterval: 0,
    activityType: Location.ActivityType.OtherNavigation,
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
  });

export async function stopRecorder(): Promise<void> {
  if (await isRecording()) await Location.stopLocationUpdatesAsync(TASK);
}

export const isRecording = () => Location.hasStartedLocationUpdatesAsync(TASK);
