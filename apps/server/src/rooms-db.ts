/** รายการห้องดวล / โต๊ะที่กำลังเล่นใน D1 (ค้นข้ามห้องได้โดยไม่ต้องปลุก Durable Object ของแต่ละห้อง) */
import type { LobbyEntry } from '../../web/src/online/transport';
import type { WatchEntry } from '../../web/src/online/watchList';
import type { D1 } from './http';
import type { DuelLobby } from './duel';

/** แถวที่ไม่ขยับนานเท่านี้ = ไม่แสดง (ห้องที่ยังมีคนอยู่ปรับปรุงแถวของตัวเองเป็นระยะ) */
const FRESH_MS = 12 * 3600_000;
const LIST_MAX = 100;

export async function saveRoom(db: D1, l: DuelLobby, now: number): Promise<void> {
  const { listed, watch } = l.data.room.meta;
  await db
    .prepare('INSERT INTO duel_rooms (code, listed, watch, entry, games, updated) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (code) DO UPDATE SET entry = excluded.entry, games = excluded.games, updated = excluded.updated')
    .bind(l.data.code, listed ? 1 : 0, watch ? 1 : 0, JSON.stringify(l.entry()), JSON.stringify(watch ? l.games() : []), now)
    .run();
}
export async function dropRoom(db: D1, code: string, now: number): Promise<void> {
  await db.batch([db.prepare('DELETE FROM duel_rooms WHERE code = ? OR updated < ?').bind(code, now - FRESH_MS), db.prepare('DELETE FROM live_games WHERE updated < ?').bind(now - FRESH_MS)]);
}
export async function saveLive(db: D1, game: string, turn: number, watchers: number, now: number): Promise<void> {
  await db.prepare('INSERT INTO live_games (game, turn, watchers, updated) VALUES (?, ?, ?, ?) ON CONFLICT (game) DO UPDATE SET turn = excluded.turn, watchers = excluded.watchers, updated = excluded.updated').bind(game, turn, watchers, now).run();
}
export async function dropLive(db: D1, game: string): Promise<void> {
  await db.prepare('DELETE FROM live_games WHERE game = ?').bind(game).run();
}

export async function listRooms(db: D1, now: number): Promise<LobbyEntry[]> {
  const r = await db.prepare('SELECT entry FROM duel_rooms WHERE listed = 1 AND updated > ? ORDER BY updated DESC LIMIT ?').bind(now - FRESH_MS, LIST_MAX).all<{ entry: string }>();
  return r.results.map((x) => JSON.parse(x.entry) as LobbyEntry).sort((a, b) => b.createdAt - a.createdAt);
}

/** โต๊ะที่เข้าชมได้ · code = เฉพาะห้องนี้ (null = ไม่พบห้อง, 'closed' = ไม่ให้คนนอกชม) */
export async function listWatch(db: D1, now: number, code?: string): Promise<WatchEntry[] | null | 'closed'> {
  const rows = code
    ? (await db.prepare('SELECT watch, games FROM duel_rooms WHERE code = ?').bind(code).all<{ watch: number; games: string }>()).results
    : (await db.prepare("SELECT watch, games FROM duel_rooms WHERE watch = 1 AND listed = 1 AND games <> '[]' AND updated > ? ORDER BY updated DESC LIMIT ?").bind(now - FRESH_MS, LIST_MAX).all<{ watch: number; games: string }>()).results;
  if (code && !rows[0]) return null;
  if (code && !rows[0]!.watch) return 'closed';
  const games = rows.flatMap((r) => JSON.parse(r.games) as WatchEntry[]).slice(0, LIST_MAX);
  if (!games.length) return [];
  const live = await db.prepare(`SELECT game, turn, watchers FROM live_games WHERE game IN (${games.map(() => '?').join(',')})`).bind(...games.map((g) => g.game)).all<{ game: string; turn: number; watchers: number }>();
  const by = new Map(live.results.map((x) => [x.game, x]));
  return games.map((g) => ({ ...g, turn: by.get(g.game)?.turn ?? 1, watchers: by.get(g.game)?.watchers ?? 0 }));
}
