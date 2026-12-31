import { beforeEach, describe, expect, it } from 'vitest';
import { REPEAT_AFTER } from '../../web/src/online/recentOpponents';
import { carryOver, seasonEnd, seasonOf } from '../../web/src/ranked/rank';
import { playerId } from '../../web/src/account/playerId';
import { handleFriends, onlineCount, PRESENCE_RENEW, setPresence } from '../src/friends';
import { findPairs, nextTry, type Waiting } from '../src/queue';
import { handleRanked, rankRecord, saveRanked, type RankedGame } from '../src/ranked';
import { GameRoom } from '../src/room';
import { ALL, deps, init, msgs, step } from './helpers';
import { fakeD1 } from './d1';

const T0 = Date.UTC(2027, 0, 10);
const w = (uid: string, at = 0, o: Partial<Waiting> = {}): Waiting => ({ uid, at, pts: 0, recent: [], ...o });
const ids = (p: [Waiting, Waiting][]) => p.map(([a, b]) => `${a.uid}-${b.uid}`);

describe('จับคู่', () => {
  it('คนรอนานสุดได้คู่ก่อน · คนเหลือเศษรอต่อ · uid เดียวกันไม่เจอตัวเอง', () => {
    expect(ids(findPairs([w('c', 3), w('a', 1), w('b', 2)], 'casual', 5))).toEqual(['a-b']);
    expect(ids(findPairs([w('a', 1), w('a', 2)], 'casual', 5))).toEqual([]);
    expect(ids(findPairs([w('a', 1), w('b', 2), w('c', 3), w('d', 4)], 'casual', 5))).toEqual(['a-b', 'c-d']);
  });
  it('แรงก์: ขั้นใหญ่เดียวกันเท่านั้น · ระดับใกล้กันก่อน (Casual ไม่สนแรงก์)', () => {
    const gold = (uid: string, at: number, pts: number) => w(uid, at, { pts });
    expect(ids(findPairs([gold('a', 1, 0), gold('b', 2, 850)], 'ranked', 5))).toEqual([]);
    expect(ids(findPairs([gold('a', 1, 0), gold('b', 2, 850)], 'casual', 5))).toEqual(['a-b']);
    expect(ids(findPairs([gold('a', 1, 810), gold('b', 2, 1150), gold('c', 3, 820)], 'ranked', 5))).toEqual(['a-c']);
  });
  it('เพิ่งเจอกัน: รอคนอื่นก่อน · รอนานพอแล้วเจอคนเดิมได้ และปลุกมาลองใหม่ตรงเวลา', () => {
    const list = [w('a', 0, { recent: ['b'] }), w('b', 1000)];
    expect(findPairs(list, 'casual', 2000)).toEqual([]);
    expect(ids(findPairs([...list, w('c', 1500)], 'casual', 2000))).toEqual(['a-c']);
    const at = nextTry(list, 'casual', 2000)!;
    expect(at).toBe(REPEAT_AFTER.casual);
    expect(ids(findPairs(list, 'casual', at))).toEqual(['a-b']);
    expect(nextTry([w('a')], 'casual', 0)).toBeNull();
  });
});

let db: ReturnType<typeof fakeD1>;
beforeEach(() => {
  db = fakeD1();
  for (const u of ['a', 'b', 'c']) db.raw.prepare('INSERT INTO users (id, created_at, name) VALUES (?, 1, ?)').run(u, `ชื่อ ${u}`);
});
const game = (o: Partial<RankedGame> = {}): RankedGame => ({ game: 'g1', season: 1, p1: 'a', p2: 'b', decks: { p1: ['X-1', 'X-1'], p2: ['Y-1'] }, win: 'p1', first: 'p2', turn: 7, reason: 'life', engine: 1, ...o });

describe('แรงก์', () => {
  it('บันทึก RP ทั้งสองคนครั้งเดียว · ส่งซ้ำได้ผลเดิม ไม่นับเพิ่ม', async () => {
    const r = await saveRanked(db, game(), T0);
    expect([r.p1.after.pts, r.p1.after.w, r.p2.after.pts, r.p2.after.l]).toEqual([34, 1, 0, 1]);
    expect(await saveRanked(db, game({ win: 'p2' }), T0 + 1)).toEqual(r);
    expect(await rankRecord(db, 1, 'a')).toEqual(r.p1.after);
    expect(db.raw.prepare('SELECT deck_a, deck_b, major FROM ranked_games').get()).toMatchObject({ deck_a: 'X-1:2', deck_b: 'Y-1:1', major: 0 });
  });
  it('ฐานข้อมูลล้มกลางคัน = ไม่มีใครได้/เสีย RP แล้วลองใหม่ได้', async () => {
    await expect(saveRanked(db, game({ p2: 'ไม่มีบัญชีนี้' }), T0)).rejects.toThrow();
    expect((await rankRecord(db, 1, 'a')).w).toBe(0);
    expect((await saveRanked(db, game(), T0)).p1.after.w).toBe(1);
  });
  it('ซีซันใหม่ต่อจากซีซันก่อน · ตารางอันดับเรียงตาม RP · ซีซันอนาคตขอไม่ได้', async () => {
    db.raw.prepare('INSERT INTO ranks VALUES (1, ?, 1250, 40, 10, 0, 1300, 1)').run('a');
    expect((await rankRecord(db, 2, 'a')).pts).toBe(carryOver(1250));
    const now = seasonEnd(1) + 1000;
    expect(seasonOf(now)).toBe(2);
    await saveRanked(db, game({ season: 2, win: 'p2', p2: 'c' }), now);
    await saveRanked(db, game({ game: 'g2', season: 2, p1: 'b', p2: 'c' }), now);
    const get = async (p: string) => (await handleRanked(db, new URL(`https://x${p}`), 'a', now)).json() as Promise<{ season: number; me: { pts: number } | null; rows: { uid: string; name: string }[] }>;
    expect((await get('/ranked/top')).rows.map((r) => r.uid)).toEqual(['a', 'c', 'b']);
    expect((await get('/ranked/top')).rows[0]!.name).toBe('ชื่อ a');
    expect(await get('/ranked/me')).toMatchObject({ season: 2, me: { l: 1 } });
    expect((await get('/ranked/me?season=1')).me!.pts).toBe(1250);
    expect((await handleRanked(db, new URL('https://x/ranked/top?season=3'), 'a', now)).status).toBe(400);
  });
});

describe('ห้องเกม Casual / Ranked', () => {
  const room = (kind: 'casual' | 'ranked' | 'duel') => GameRoom.create(init({ kind, season: 1 }), deps(), T0);
  it('แรงก์: ออกก่อนเริ่ม = แพ้ · Casual = ไม่นับผล', () => {
    const r = room('ranked');
    const out = r.handle('p1', { t: 'leave' }, T0, ALL);
    expect(r.data).toMatchObject({ status: 'over', unsaved: 0 });
    expect(r.winner()).toBe('p2');
    expect(msgs(out, 'p2', 'upd')[0]!.status).toBe('over');
    const c = room('casual');
    c.handle('p1', { t: 'leave' }, T0, ALL);
    expect(c.data.status).toBe('void');
  });
  it('ข้อมูลเล่นซ้ำส่งเฉพาะผู้เล่นหลังจบเกม (มีลำดับเด็คของทั้งสองฝ่าย)', () => {
    const r = room('casual');
    r.handle(r.data.coin, { t: 'first', first: 'p1' }, T0, ALL);
    for (let i = 0; i < 4; i++) for (const o of step(r, T0)) expect('replay' in o.msg).toBe(false);
    expect('replay' in r.snapshot('p1', ALL)).toBe(false);
    const out = r.handle('p1', { t: 'leave' }, T0, ALL);
    const rep = msgs(out, 'p2', 'upd')[0]!.replay!;
    expect(rep.actions).toHaveLength(r.data.actions.length);
    expect(rep.lists.p1).toHaveLength(40);
    expect(msgs(out, 'watch', 'upd')[0]!.replay).toBeUndefined();
    expect('replay' in r.snapshot('watch', ALL)).toBe(false);
    expect('replay' in r.snapshot('p1', ALL)).toBe(true);
    const d = room('duel');
    d.handle(d.data.coin, { t: 'first', first: 'p1' }, T0, ALL);
    expect(msgs(d.handle('p1', { t: 'leave' }, T0, ALL), 'p2', 'upd')[0]!.replay).toBeUndefined();
  });
});

describe('เพื่อน', () => {
  let poked: string[];
  const call = async (me: string, method: 'GET' | 'POST', path: string, body?: object, now = T0) => {
    poked = [];
    const res = await handleFriends(db, new Request(`https://x${path}`, { method, ...(body ? { body: JSON.stringify(body) } : {}) }), path, me, now, {
      roomOf: async (code, uid) => (code === 'ROOM1' && uid === 'a' ? { name: 'ห้อง', team: false } : null),
      poke: async (u) => void poked.push(u),
    });
    return { status: res.status, ...((await res.json()) as Record<string, unknown>) } as Record<string, unknown> & { status: number };
  };
  const names = async (me: string, k: 'friends' | 'requests' | 'invites', now = T0) => ((await call(me, 'GET', '/friends', undefined, now))[k] as { uid: string }[]).map((x) => x.uid);

  it('ขอด้วย Player ID → รับ → เป็นเพื่อนทั้งสองฝ่าย → ลบ', async () => {
    expect((await call('a', 'POST', '/friends/request', { id: playerId('b') })).error).toBe('NO_PLAYER');
    await call('b', 'GET', '/friends');
    expect(await call('a', 'POST', '/friends/request', { id: playerId('b') })).toMatchObject({ ok: true, name: 'ชื่อ b' });
    expect(poked).toEqual(['b']);
    expect(await names('b', 'requests')).toEqual(['a']);
    expect((await call('a', 'POST', '/friends/accept', { uid: 'b' })).error).toBe('NO_REQUEST');
    await call('b', 'POST', '/friends/accept', { uid: 'a' });
    expect([await names('a', 'friends'), await names('b', 'friends'), await names('b', 'requests')]).toEqual([['b'], ['a'], []]);
    expect((await call('a', 'POST', '/friends/request', { uid: 'b' })).error).toBe('ALREADY_FRIENDS');
    await call('a', 'POST', '/friends/remove', { uid: 'b' });
    expect([await names('a', 'friends'), await names('b', 'friends')]).toEqual([[], []]);
  });
  it('ขอสวนกัน = เป็นเพื่อนเลย · ขอตัวเอง / คนที่ไม่มี = ไม่ได้ · ปฏิเสธ', async () => {
    await call('a', 'POST', '/friends/request', { uid: 'b' });
    expect(await call('b', 'POST', '/friends/request', { uid: 'a' })).toMatchObject({ friend: true });
    expect((await call('a', 'POST', '/friends/request', { uid: 'a' })).error).toBe('SELF');
    expect((await call('a', 'POST', '/friends/request', { uid: 'zz' })).error).toBe('NO_PLAYER');
    await call('c', 'POST', '/friends/request', { uid: 'a' });
    await call('a', 'POST', '/friends/decline', { uid: 'c' });
    expect(await names('a', 'requests')).toEqual([]);
  });
  it('ชวนเข้าห้อง: เฉพาะเพื่อน และผู้ชวนต้องอยู่ในห้องนั้น · หมดอายุ 10 นาที', async () => {
    expect((await call('a', 'POST', '/friends/invite', { uid: 'b', room: 'ROOM1' })).error).toBe('NOT_FRIENDS');
    await call('a', 'POST', '/friends/request', { uid: 'b' });
    await call('b', 'POST', '/friends/accept', { uid: 'a' });
    expect((await call('b', 'POST', '/friends/invite', { uid: 'a', room: 'ROOM1' })).error).toBe('NOT_MEMBER');
    expect(await call('a', 'POST', '/friends/invite', { uid: 'b', room: 'ROOM1' })).toMatchObject({ ok: true });
    expect((await call('b', 'GET', '/friends')).invites).toMatchObject([{ uid: 'a', room: 'ROOM1', roomName: 'ห้อง', team: false }]);
    expect(await names('b', 'invites', T0 + 11 * 60_000)).toEqual([]);
    await call('b', 'POST', '/friends/uninvite', { uid: 'a' });
    expect(await names('b', 'invites')).toEqual([]);
  });
  it('สถานะ: เห็นเฉพาะเพื่อน · ไม่ต่ออายุ = ออฟไลน์ · นับคนออนไลน์', async () => {
    await call('a', 'POST', '/friends/request', { uid: 'b' });
    await call('b', 'POST', '/friends/accept', { uid: 'a' });
    await setPresence(db, 'b', 'game', T0);
    await setPresence(db, 'c', 'online', T0);
    expect((await call('a', 'GET', '/friends/presence')).presence).toEqual({ b: { state: 'game', at: T0 } });
    expect((await call('a', 'GET', '/friends/presence', undefined, T0 + 2 * PRESENCE_RENEW)).presence).toEqual({});
    expect(await onlineCount(db, T0)).toBe(2);
    await setPresence(db, 'c', null, T0);
    expect(await onlineCount(db, T0 + 61_000)).toBe(1);
  });
});
