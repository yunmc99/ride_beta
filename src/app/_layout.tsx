import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { color } from '../ui/theme';

export default function Layout() {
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
