import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { PermissionsAndroid, Platform } from 'react-native';
import type { GpsPoint } from '../core/types';
import { storage } from '../storage';

const TASK = 'ride-location';

// 화면이 꺼져 있을 때도 불리므로 화면 코드 밖(모듈 최상단)에서 등록해야 한다.
TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
  if (error || !data) return;
  const ride = storage.activeRide();
  if (ride) storage.addPoints(ride.id, data.locations.map(toPoint));
});

function toPoint({ timestamp, coords }: Location.LocationObject): GpsPoint {
  return {
    t: timestamp,
    lat: coords.latitude,
    lon: coords.longitude,
    alt: coords.altitude,
    acc: coords.accuracy,
    altAcc: coords.altitudeAccuracy,
    speed: coords.speed,
  };
}

export type StartResult = 'ok' | 'denied' | 'approximate' | 'off';

/** 위치 권한을 확인하고 기록을 시작한다. 앱을 보고 있을 때만 부를 수 있다. */
export async function startTracking(): Promise<StartResult> {
  if (!(await Location.hasServicesEnabledAsync())) return 'off';
  const perm = await Location.requestForegroundPermissionsAsync();
  if (!perm.granted) return 'denied';
  if (perm.ios?.accuracy === 'reduced' || perm.android?.accuracy === 'coarse') return 'approximate';
  if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
    // 거절해도 기록은 된다. "기록 중" 알림만 보이지 않는다.
    await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
  }
  await Location.startLocationUpdatesAsync(TASK, {
    accuracy: Location.Accuracy.Highest,
    timeInterval: 1000,
    distanceInterval: 0,
    activityType: Location.ActivityType.OtherNavigation,
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: '라이딩 기록 중',
      notificationBody: '화면을 꺼도 계속 기록됩니다.',
      notificationColor: '#0A1722',
      killServiceOnDestroy: false,
    },
  });
  return 'ok';
}

export async function stopTracking(): Promise<void> {
  if (await Location.hasStartedLocationUpdatesAsync(TASK)) await Location.stopLocationUpdatesAsync(TASK);
}

export const isTracking = () => Location.hasStartedLocationUpdatesAsync(TASK);
