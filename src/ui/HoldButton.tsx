import { useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text } from 'react-native';
import { color } from './theme';

const HOLD_MS = 1200;

/** 꾹 눌러야 동작하는 버튼. 주머니나 장갑에 스쳐서 기록이 끝나는 일을 막는다. */
export function HoldButton({ label, onDone }: { label: string; onDone: () => void }) {
  const progress = useRef(new Animated.Value(0)).current;
  const to = (value: number, duration: number) =>
    Animated.timing(progress, { toValue: value, duration, useNativeDriver: false });

  return (
    <Pressable
      style={styles.button}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={onDone}
      onPressIn={() => to(1, HOLD_MS).start(({ finished }) => finished && onDone())}
      onPressOut={() => {
        progress.stopAnimation();
        to(0, 150).start();
      }}
    >
      <Animated.View
        style={[styles.fill, { width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]}
      />
      <Text style={styles.text}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { height: 76, borderRadius: 20, backgroundColor: color.ink, justifyContent: 'center', overflow: 'hidden' },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: color.danger },
  text: { color: color.white, fontSize: 21, fontWeight: '700', textAlign: 'center' },
});
