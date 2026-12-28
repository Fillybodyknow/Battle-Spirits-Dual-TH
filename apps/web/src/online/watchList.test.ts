import { describe, expect, it } from 'vitest';
import type { LobbyEntry } from './transport';
import { addWatcher, liveTables, MAX_WATCHERS, watchAllowed, watchEntries } from './watchList';

const reader = (data: Record<string, unknown>) => ({ readPath: async (p: string) => data[p] ?? null });
const game = (id: string, extra: Record<string, unknown> = {}) => ({
  [`rooms/${id}/names`]: { p1: 'Kaito', p2: 'Mina' },
  [`rooms/${id}/pings`]: { p1: { n: 1 } },
  ...extra,
});
const lobby = (over: Partial<LobbyEntry> = {}): LobbyEntry => ({ code: 'AAAAA', name: 'ห้อง A', comment: '', host: 'Kaito', createdAt: 1, version: 'v', count: 2, max: 6, watch: true, ...over });

describe('ชมการดวล', () => {
  it('แสดงเฉพาะโต๊ะที่กำลังดวล · ตัดเกมที่จบแล้วและเกมที่ไม่มีผู้เล่นต่ออยู่', async () => {
    const tr = reader({
      'rooms/AAAAA/tables': { 1: { game: 'g1' }, 2: { game: 'g2' }, 3: { game: 'g3' }, 4: { seats: { p1: 'x' } } },
      ...game('g1', { 'rooms/g1/live': { round: 1, turn: 4 }, 'rooms/g1/watchers': { a: 'A', b: 'B' }, 'rooms/g1/levels': { p2: 7 } }),
      ...game('g2', { 'rooms/g2/live': { round: 1, turn: 9, over: true } }),
      ...game('g3', { 'rooms/g3/pings': null }),
    });
    const list = await liveTables(tr, lobby());
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ game: 'g1', turn: 4, watchers: 2, p1: { name: 'Kaito' }, p2: { name: 'Mina', level: 7 } });
  });

  it('ห้องที่ไม่ให้คนนอกชม / Team Battle / คนละกติกา ไม่อยู่ในรายการ · ห้องที่อ่านไม่ได้ไม่ทำให้ทั้งรายการพัง', async () => {
    const data = { ...game('g1'), ...Object.fromEntries(['A', 'B', 'C', 'D'].map((c) => [`rooms/${c}/tables`, { 1: { game: 'g1' } }])) };
    const tr = { readPath: async (p: string) => (p.startsWith('rooms/BAD') ? Promise.reject(new Error('x')) : ((data as Record<string, unknown>)[p] ?? null)) };
    const list = await watchEntries(tr, [lobby({ code: 'A' }), lobby({ code: 'B', watch: undefined }), lobby({ code: 'C', team: true }), lobby({ code: 'D', version: 'old' }), lobby({ code: 'BAD' })], (v) => v === 'v');
    expect(list.map((e) => e.room)).toEqual(['A']);
  });

  it('ห้องจากเวอร์ชันเก่า (ไม่มีค่า watch) = ไม่อนุญาต', () => {
    const meta = { name: '', comment: '', listed: true, createdAt: 0, max: 6, tables: 3, version: 'v' };
    expect(watchAllowed(meta)).toBe(false);
    expect(watchAllowed({ ...meta, watch: true })).toBe(true);
    expect(watchAllowed({ ...meta, watch: true, team: true })).toBe(false);
    expect(watchAllowed(null)).toBe(false);
  });

  it('ผู้ชมเต็ม = เข้าไม่ได้ · คนที่ชมอยู่แล้วเข้าซ้ำได้', () => {
    const full = Object.fromEntries(Array.from({ length: MAX_WATCHERS }, (_, i) => [`u${i}`, 'x']));
    expect(addWatcher(null, 'me', 'Me')).toEqual({ me: 'Me' });
    expect(addWatcher(full, 'me', 'Me')).toBeUndefined();
    expect(addWatcher(full, 'u3', 'Me')?.u3).toBe('Me');
  });
});
