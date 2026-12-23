import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { resumeTracking } from '../tracking';
import { MenuProvider } from '../ui/Menu';
import { color } from '../ui/theme';

export default function Layout() {
  useEffect(() => void resumeTracking(), []);

  return (
    <MenuProvider>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.snow } }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="ride" options={{ gestureEnabled: false, animation: 'fade' }} />
        <Stack.Screen name="rides/[id]" />
        <Stack.Screen name="activity" options={{ animation: 'fade' }} />
        <Stack.Screen name="friends" options={{ animation: 'fade' }} />
        <Stack.Screen name="settings" options={{ animation: 'fade' }} />
      </Stack>
    </MenuProvider>
  );
}
