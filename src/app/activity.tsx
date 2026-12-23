import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { dateLabel, km } from '../core/format';
import { findResort } from '../core/resorts';
import { distanceOf, storage, type Ride } from '../storage';
import { color } from '../ui/theme';
import { TopBar } from '../ui/TopBar';

/** 날짜별 지난 라이딩 */
export default function Activity() {
  const insets = useSafeAreaInsets();
  const [rides, setRides] = useState<Ride[]>([]);
  useFocusEffect(useCallback(() => setRides(storage.finishedRides()), []));

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 8 }]}>
      <TopBar title="Activity" />
      <FlatList
        data={rides}
        keyExtractor={(r) => String(r.id)}
        contentContainerStyle={{ paddingTop: 12, paddingBottom: insets.bottom + 24 }}
        ListEmptyComponent={
          <Text style={styles.empty}>아직 기록이 없어요. 라이딩을 끝내면 여기에 날짜별로 쌓여요.</Text>
        }
        renderItem={({ item }) => (
          <Pressable
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            onPress={() => router.push(`/rides/${item.id}`)}
            accessibilityRole="button"
          >
            <View style={styles.rowMain}>
              <Text style={styles.place}>{findResort(item.stats?.resortId ?? null)?.name ?? '스키장 밖'}</Text>
              <Text style={styles.date}>
                {dateLabel(item.startedAt)}
                {item.stats?.free ? '' : ` · ${item.stats?.runCount ?? 0}번`}
              </Text>
            </View>
            <Text style={styles.distance}>
              {km(distanceOf(item.stats))}
              <Text style={styles.unit}> km</Text>
            </Text>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.snow, paddingHorizontal: 24 },
  empty: { fontSize: 17, lineHeight: 26, color: color.inkSoft },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 18,
    borderBottomWidth: 1,
    borderColor: color.line,
  },
  pressed: { opacity: 0.5 },
  rowMain: { flex: 1, paddingRight: 12 },
  place: { fontSize: 18, fontWeight: '700', color: color.ink },
  date: { fontSize: 15, color: color.inkSoft, marginTop: 3 },
  distance: { fontSize: 28, fontWeight: '800', color: color.ink, fontVariant: ['tabular-nums'] },
  unit: { fontSize: 15, fontWeight: '600' },
});
