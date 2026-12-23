import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { resumeTracking } from '../tracking';
import { color } from '../ui/theme';

export default function Layout() {
  useEffect(() => void resumeTracking(), []);

  return (
    <>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.snow } }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="ride" options={{ gestureEnabled: false, animation: 'fade' }} />
        <Stack.Screen name="rides/[id]" />
        <Stack.Screen name="profile" />
      </Stack>
    </>
  );
}
