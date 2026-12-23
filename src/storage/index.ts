import { openDatabaseSync } from 'expo-sqlite';
import type { GpsPoint } from '../core/types';
import type { Profile, Ride, Storage } from './types';

export { distanceOf, type Profile, type Ride } from './types';

// GPS 값은 받는 즉시 여기에 쌓인다. 앱이 꺼져도 기록이 남고, 화면은 이 값을 읽어서 계산한다.
const db = openDatabaseSync('rides.db');
db.execSync(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS rides (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    started_at INTEGER NOT NULL,
    ended_at INTEGER,
    stats TEXT
  );
  CREATE TABLE IF NOT EXISTS points (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ride_id INTEGER NOT NULL REFERENCES rides(id) ON DELETE CASCADE,
    t INTEGER NOT NULL,
    lat REAL NOT NULL,
    lon REAL NOT NULL,
    alt REAL,
    acc REAL,
    alt_acc REAL,
    speed REAL,
    UNIQUE (ride_id, t)
  );
  CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`);

interface RideRow {
  id: number;
  started_at: number;
  ended_at: number | null;
  stats: string | null;
}
const toRide = (r: RideRow): Ride => ({
  id: r.id,
  startedAt: r.started_at,
  endedAt: r.ended_at,
  stats: r.stats ? JSON.parse(r.stats) : null,
});

export const storage: Storage = {
  getProfile() {
    const row = db.getFirstSync<{ value: string }>("SELECT value FROM settings WHERE key = 'profile'");
    return { name: '', handle: '', photo: null, ...(row && (JSON.parse(row.value) as Partial<Profile>)) };
  },
  saveProfile(profile) {
    db.runSync("INSERT OR REPLACE INTO settings (key, value) VALUES ('profile', ?)", JSON.stringify(profile));
  },
  startRide(startedAt) {
    const { lastInsertRowId } = db.runSync('INSERT INTO rides (started_at) VALUES (?)', startedAt);
    return { id: lastInsertRowId, startedAt, endedAt: null, stats: null };
  },
  finishRide(id, endedAt, stats) {
    db.runSync('UPDATE rides SET ended_at = ?, stats = ? WHERE id = ?', endedAt, JSON.stringify(stats), id);
  },
  saveStats(id, stats) {
    db.runSync('UPDATE rides SET stats = ? WHERE id = ?', JSON.stringify(stats), id);
  },
  activeRide() {
    const row = db.getFirstSync<RideRow>('SELECT * FROM rides WHERE ended_at IS NULL ORDER BY id DESC LIMIT 1');
    return row ? toRide(row) : null;
  },
  finishedRides() {
    return db
      .getAllSync<RideRow>('SELECT * FROM rides WHERE ended_at IS NOT NULL ORDER BY started_at DESC')
      .map(toRide);
  },
  getRide(id) {
    const row = db.getFirstSync<RideRow>('SELECT * FROM rides WHERE id = ?', id);
    return row ? toRide(row) : null;
  },
  deleteRide(id) {
    db.runSync('DELETE FROM rides WHERE id = ?', id);
  },
  addPoints(rideId, points) {
    const insert = db.prepareSync(
      'INSERT OR IGNORE INTO points (ride_id, t, lat, lon, alt, acc, alt_acc, speed) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    );
    try {
      db.withTransactionSync(() => {
        for (const p of points) {
          insert.executeSync(rideId, Math.round(p.t), p.lat, p.lon, p.alt, p.acc, p.altAcc, p.speed);
        }
      });
    } finally {
      insert.finalizeSync();
    }
  },
  pointsAfter(rideId, rowId) {
    const rows = db.getAllSync<GpsPoint & { id: number }>(
      'SELECT id, t, lat, lon, alt, acc, alt_acc AS altAcc, speed FROM points WHERE ride_id = ? AND id > ? ORDER BY id',
      rideId,
      rowId,
    );
    return { points: rows, rowId: rows[rows.length - 1]?.id ?? rowId };
  },
};
