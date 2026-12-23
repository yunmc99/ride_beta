import * as Location from 'expo-location';
import { PermissionsAndroid, Platform } from 'react-native';
import { storage } from '../storage';
import { isRecording, startRecorder, stopRecorder } from './recorder';

export type StartResult = 'ok' | 'denied' | 'approximate' | 'off' | 'failed';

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
  try {
    await startRecorder();
    return 'ok';
  } catch (e) {
    console.warn('기록을 시작하지 못함', e);
    return 'failed';
  }
}

export const stopTracking = stopRecorder;

/** 기록 중에 앱이 꺼졌다 켜진 경우 이어서 기록한다 */
export async function resumeTracking(): Promise<void> {
  if (storage.activeRide() && !(await isRecording())) await startTracking();
}
