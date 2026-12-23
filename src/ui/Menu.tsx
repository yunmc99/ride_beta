import { router, usePathname } from 'expo-router';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  BackHandler,
  Keyboard,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type GestureResponderEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { storage, type Profile } from '../storage';
import { Avatar } from './Avatar';
import { color } from './theme';

const ITEMS = [
  { label: 'Home', path: '/' },
  { label: 'Ride', path: '/ride' },
  { label: 'Activity', path: '/activity' },
  { label: 'Friends', path: '/friends' },
] as const;
const SETTINGS = { label: 'Settings', path: '/settings' } as const;
type Path = (typeof ITEMS)[number]['path'] | typeof SETTINGS.path;

const native = Platform.OS !== 'web';
const OpenMenu = createContext<() => void>(() => {});

/** 오른쪽에서 열리는 메뉴. 앱 전체를 감싸서 어느 화면에서든 같은 메뉴가 그 화면 위를 덮는다 */
export function MenuProvider({ children }: { children: ReactNode }) {
  // 열 때마다 프로필을 새로 읽는다. null이면 닫힌 상태
  const [profile, setProfile] = useState<Profile | null>(null);
  const open = useMemo(
    () => () => {
      Keyboard.dismiss();
      setProfile(storage.getProfile());
    },
    [],
  );
  return (
    <OpenMenu.Provider value={open}>
      <View style={styles.root}>
        <View
          style={styles.root}
          aria-hidden={profile !== null}
          importantForAccessibility={profile ? 'no-hide-descendants' : 'auto'}
        >
          {children}
        </View>
        {profile && <Drawer profile={profile} onClosed={() => setProfile(null)} />}
      </View>
    </OpenMenu.Provider>
  );
}

/** 화면 오른쪽 위의 메뉴 버튼 */
export function MenuButton() {
  const open = useContext(OpenMenu);
  return (
    <Pressable
      onPress={open}
      accessibilityRole="button"
      accessibilityLabel="메뉴 열기"
      hitSlop={8}
      style={styles.button}
    >
      <View style={styles.bar} />
      <View style={styles.bar} />
      <View style={styles.bar} />
    </Pressable>
  );
}

function Drawer({ profile, onClosed }: { profile: Profile; onClosed: () => void }) {
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const width = Math.min(320, useWindowDimensions().width * 0.78);
  /** 0이면 다 열린 것, width면 다 닫힌 것 */
  const x = useRef(new Animated.Value(width)).current;
  const closing = useRef(false);

  const settle = (to: number, done?: () => void) =>
    Animated.timing(x, { toValue: to, duration: 220, useNativeDriver: native }).start(done);
  const close = () => {
    if (closing.current) return;
    closing.current = true;
    settle(width, onClosed);
  };

  useEffect(() => {
    settle(0);
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => back.remove();
    // 열릴 때 한 번만
  }, []);

  const pan = useMemo(() => {
    // 폰이 버벅이면 움직임이 몇 개만 전달된다. 그래도 맞게 재도록 처음 손을 댄 자리에서부터 직접 잰다
    let startX = 0;
    const moved = (e: GestureResponderEvent) => e.nativeEvent.pageX - startX;
    const release = (dx: number, vx: number) => (dx > width * 0.3 || vx > 0.5 ? close() : settle(0));
    return PanResponder.create({
      onStartShouldSetPanResponderCapture: (e) => {
        startX = e.nativeEvent.pageX;
        return false;
      },
      // 오른쪽으로 끌 때만 가로챈다. 그냥 누르는 것은 메뉴 항목으로 간다
      onMoveShouldSetPanResponderCapture: (_, g) => !closing.current && g.dx > 8 && g.dx > Math.abs(g.dy),
      onPanResponderMove: (e) => x.setValue(Math.min(width, Math.max(0, moved(e)))),
      onPanResponderRelease: (e, g) => release(moved(e), g.vx),
      onPanResponderTerminate: () => release(0, 0),
    });
  }, [width]);

  const go = (path: Path) => {
    close();
    if (path === pathname) return;
    if (path === '/') router.dismissTo('/');
    else if (pathname === '/') router.push(path);
    else router.replace(path);
  };
  const item = ({ label, path }: { label: string; path: Path }) => {
    const here = path === pathname;
    return (
      <Pressable
        key={path}
        onPress={() => go(path)}
        accessibilityRole="button"
        accessibilityState={{ selected: here }}
        style={({ pressed }) => [styles.item, (here || pressed) && styles.itemOn]}
      >
        <Text style={styles.itemText}>{label}</Text>
      </Pressable>
    );
  };

  return (
    <View style={styles.cover} {...pan.panHandlers} accessibilityViewIsModal>
      <Animated.View
        style={[styles.dim, { opacity: x.interpolate({ inputRange: [0, width], outputRange: [0.5, 0] }) }]}
      />
      <Pressable style={styles.cover} onPress={close} accessibilityRole="button" accessibilityLabel="메뉴 닫기" />
      <Animated.View style={[styles.panel, { width, transform: [{ translateX: x }] }]}>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingTop: insets.top + 28, paddingBottom: insets.bottom + 20 }]}
        >
          <Pressable
            onPress={() => go('/settings')}
            accessibilityRole="button"
            accessibilityLabel="내 프로필"
            style={styles.me}
          >
            <Avatar profile={profile} size={88} />
            <Text style={styles.name}>{profile.name.trim() || '이름을 정해 주세요'}</Text>
            {profile.handle !== '' && <Text style={styles.handle}>@{profile.handle}</Text>}
          </Pressable>
          {ITEMS.map(item)}
          <View style={styles.gap} />
          {item(SETTINGS)}
        </ScrollView>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  cover: StyleSheet.absoluteFill,
  dim: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: '#000' },
  panel: { position: 'absolute', top: 0, bottom: 0, right: 0, backgroundColor: color.white },
  content: { flexGrow: 1, paddingHorizontal: 16 },
  me: { paddingHorizontal: 12, marginBottom: 28, alignItems: 'flex-start' },
  name: { fontSize: 22, fontWeight: '800', color: color.ink, marginTop: 14 },
  handle: { fontSize: 16, color: color.inkSoft, marginTop: 2 },
  item: { minHeight: 58, borderRadius: 14, paddingHorizontal: 12, justifyContent: 'center' },
  itemOn: { backgroundColor: color.snow },
  itemText: { fontSize: 24, fontWeight: '700', color: color.ink },
  gap: { flex: 1, minHeight: 32 },
  button: { width: 48, height: 48, alignItems: 'flex-end', justifyContent: 'center', gap: 6 },
  bar: { width: 28, height: 3, borderRadius: 2, backgroundColor: color.ink },
});
