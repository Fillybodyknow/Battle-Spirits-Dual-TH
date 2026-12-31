import { describe, expect, it } from 'vitest';
import { ENGINE_VERSION as WEB_ENGINE } from '../../web/src/changelog';
import { AWAY_GAME_MS, AWAY_MS, DuelLobby } from '../src/duel';
import { ENGINE_VERSION } from '../src/engine-version';
import { ARRANGE_MS, GameRoom } from '../src/room';
import { ALL, deps, init, msgs } from './helpers';

const T0 = 1_800_000_000_000;
const who = (uid: string) => ({ uid, name: `ชื่อ${uid}` });
function lobby(meta: Record<string, unknown> = {}, people: string[] = ['a', 'b']): DuelLobby {
  const l = DuelLobby.create('ABCDE', who(people[0]!), { name: 'ห้อง', listed: true, max: 6, watch: true, ...meta }, 'sd01', T0);
  people.slice(1).forEach((u, i) => l.join(who(u), `sd0${i + 2}`, T0 + i + 1));
  people.forEach((u) => l.connected(u));
  return l;
}
const both = (l: DuelLobby) => {
  l.handle('a', { t: 'sit', table: '1', seat: 'p1' }, T0);
  l.handle('b', { t: 'sit', table: '1', seat: 'p2' }, T0);
  l.handle('a', { t: 'ready', on: true }, T0);
  return l.handle('b', { t: 'ready', on: true }, T0);
};

describe('ห้องดวลบนเซิร์ฟเวอร์', () => {
  it('เลขกติกาของเซิร์ฟเวอร์ตรงกับหน้าเว็บ', () => expect(ENGINE_VERSION).toBe(WEB_ENGINE));

  it('พร้อมครบ = เริ่มเกมด้วยเด็คและที่นั่งจริง · ไม่มีรหัสเด็คในข้อมูลที่ทุกคนเห็น', () => {
    const l = lobby({ clock: 300 });
    expect(both(l)).toMatchObject({ changed: true, start: '1' });
    const g = l.gameInit('1', 'ABCDE-XXXXX');
    expect(g).toMatchObject({ kind: 'duel', room: 'ABCDE', watch: true, clock: { bank: 300 }, seats: { p1: { uid: 'a', deck: 'sd01' }, p2: { uid: 'b', deck: 'sd02' } } });
    expect(GameRoom.create(g, deps(), T0).seatOf('b')).toBe('p2');
    expect(JSON.stringify(l.view())).not.toContain('sd0');
    l.started('1', 'G1');
    expect(l.games()).toHaveLength(1);
    // ระหว่างดวล: ลุก/ย้ายโต๊ะ/เปลี่ยนเด็คไม่ได้
    expect(l.handle('a', { t: 'stand' }, T0).changed).toBeUndefined();
    expect(l.handle('a', { t: 'sit', table: '2', seat: 'p1' }, T0).error).toBe('SEAT_TAKEN');
    expect(l.handle('a', { t: 'deck', deck: 'sd03' }, T0).error).toBe('DECK_LOCKED');
    // จบเกม: ไม่อยู่ในหน้าชม · คนแรกที่กดออก = โต๊ะว่าง (ยังนั่งที่เดิม)
    expect(l.gameOver('G1')).toBe(true);
    expect(l.games()).toHaveLength(0);
    l.handle('b', { t: 'left', game: 'G1' }, T0);
    expect(l.data.room.tables!['1']).toEqual({ seats: { p1: 'a', p2: 'b' }, ready: {} });
  });

  it('เด็คผิดกติกา = กดพร้อมไม่ได้ · ที่นั่งมีคน / โต๊ะที่ไม่มี = นั่งไม่ได้ · ห้องเต็ม = เข้าไม่ได้', () => {
    const l = lobby({ max: 2 });
    l.handle('a', { t: 'sit', table: '1', seat: 'p1' }, T0);
    expect(l.handle('b', { t: 'sit', table: '1', seat: 'p1' }, T0).error).toBe('SEAT_TAKEN');
    expect(l.handle('b', { t: 'sit', table: '9', seat: 'p1' }, T0).error).toBe('BAD_MESSAGE');
    expect(l.handle('b', { t: 'sit', table: '1', seat: 'p1b' }, T0).error).toBe('BAD_MESSAGE');
    l.handle('a', { t: 'deck', deck: 'c:xxx' }, T0);
    expect(l.handle('a', { t: 'ready', on: true }, T0).error).toBe('BAD_DECK');
    expect(() => l.join(who('c'), 'sd01', T0)).toThrow();
  });

  it('Team Battle 3 คน = 1VS2 (นั่งช่องที่สองคนเดียว = ผู้เล่นหลักของฝั่ง)', () => {
    const l = lobby({ team: true, max: 4 }, ['a', 'b', 'c']);
    l.handle('a', { t: 'sit', table: '1', seat: 'p1b' }, T0);
    l.handle('b', { t: 'sit', table: '1', seat: 'p2' }, T0);
    l.handle('c', { t: 'sit', table: '1', seat: 'p2b' }, T0);
    l.handle('a', { t: 'ready', on: true }, T0);
    l.handle('b', { t: 'ready', on: true }, T0);
    expect(l.handle('c', { t: 'ready', on: true }, T0).start).toBe('1');
    const g = l.gameInit('1', 'G');
    expect(Object.entries(g.seats).map(([k, v]) => `${k}:${v.uid}`)).toEqual(['p1:a', 'p2:b', 'p2b:c']);
    expect(g.watch).toBeUndefined();
  });

  it('หลุด = ยกเลิกพร้อมแต่เก็บที่ไว้ · หลุดนาน = ออก · อยู่ในเกมรอนานกว่า · ไม่เหลือใคร / เจ้าของออก = ปิดห้อง', () => {
    const l = lobby();
    l.handle('b', { t: 'sit', table: '1', seat: 'p2' }, T0);
    l.handle('b', { t: 'ready', on: true }, T0);
    l.disconnected('b', T0);
    expect(l.data.room.tables!['1']!.ready!.p2).toBeUndefined();
    expect(l.tick(T0 + AWAY_MS - 1).changed).toBe(false);
    l.connected('b');
    expect(l.nextDeadline()).toBeNull();
    both(l);
    l.started('1', 'G');
    l.disconnected('b', T0);
    expect(l.nextDeadline()).toBe(T0 + AWAY_GAME_MS);
    l.gameOver('G');
    expect(l.tick(T0 + AWAY_MS)).toEqual({ changed: true });
    expect(l.isMember('b')).toBe(false);
    expect(l.data.room.tables!['1']!.game).toBeUndefined();
    l.disconnected('a', T0);
    expect(l.tick(T0 + AWAY_MS)).toEqual({ closed: true });
    expect(lobby().handle('b', { t: 'leave' }, T0)).toEqual({ changed: true });
    expect(lobby().handle('a', { t: 'leave' }, T0)).toEqual({ closed: true });
  });

  it('แชต: ตัดความยาว ตัดอักขระควบคุม กันพิมพ์รัว เก็บ 100 ข้อความ', () => {
    const l = lobby();
    expect(l.handle('a', { t: 'chat', text: `  hi\n${'x'.repeat(300)}` }, T0).chat!.text).toBe(`hi ${'x'.repeat(197)}`);
    for (let i = 0; i < 4; i++) l.handle('a', { t: 'chat', text: 'y' }, T0);
    expect(l.handle('a', { t: 'chat', text: 'z' }, T0).error).toBe('TOO_FAST');
    for (let i = 0; i < 150; i++) l.handle('b', { t: 'chat', text: `${i}` }, T0 + i * 2000);
    expect(l.data.chat).toHaveLength(100);
  });

  it('ค่าห้องที่ส่งมาผิดถูกปรับให้อยู่ในขอบเขต', () => {
    const m = lobby({ max: 999, clock: 12345, name: '', team: false }).data.room.meta;
    expect(m).toMatchObject({ max: 20, tables: 10, name: 'ห้องของ ชื่อa' });
    expect(m.clock).toBeUndefined();
  });
});

describe('ห้องเกม: ออกจากเกม / เด็คหลังจบ', () => {
  it('ออกก่อนเริ่ม = ไม่นับผล · ออกระหว่างเล่น = แพ้ · เด็คของอีกฝ่ายเห็นหลังจบเท่านั้น · เห็นมือตัวเองก่อนเลือกผู้เริ่ม', () => {
    const room = GameRoom.create(init(), deps(), T0);
    const before = room.snapshot('p1', ALL);
    if (before.t !== 'snap') throw new Error();
    expect(before.decks).toEqual({ p1: 'sd01' });
    const hand = before.state!.players.p1.hand.map((id) => before.state!.cards[id]!.cardNo);
    expect(GameRoom.create(init(), deps(), T0).handle('p1', { t: 'leave' }, T0, ALL)[0]!.msg).toEqual({ t: 'status', status: 'void' });
    room.handle(room.data.coin, { t: 'first', first: 'p2' }, T0, ALL);
    expect(room.data.state!.players.p1.hand.map((id) => room.data.state!.cards[id]!.cardNo)).toEqual(hand);
    const out = room.handle('p2', { t: 'leave' }, T0, ALL);
    expect(room.data.state!.winner).toBe('p1');
    expect(msgs(out, 'p1', 'upd')[0]!.decks).toEqual({ p1: 'sd01', p2: 'sd03' });
    expect(room.snapshot('watch', ALL)).toMatchObject({ decks: { p1: 'sd01', p2: 'sd03' } });
  });

  it('ค้างหน้าต่างเรียงลำดับ 90 วิ แม้ยังแตะจอ = เรียงตามที่แสดงให้', () => {
    const room = GameRoom.create(init(), deps(), T0);
    room.handle(room.data.coin, { t: 'first', first: 'p1' }, T0, ALL);
    for (const p of [...room.data.state!.mulligan!]) room.handle(p, { t: 'act', id: 1, actions: [{ type: 'mulligan', player: p, redraw: false }] }, T0, ALL);
    const s = room.data.state!;
    const p = s.turnPlayer;
    const ids = s.players[p].deck.slice(0, 2);
    room.data.state = { ...s, choice: { kind: 'arrange', player: p, cardIds: ids, prompt: '' } as never, queue: [{ steps: [], controller: p, cardId: ids[0]! } as never] };
    room.data.waitSince = T0;
    room.data.activeAt[p] = T0 + ARRANGE_MS - 1000;
    expect(room.nextDeadline()).toBe(T0 + ARRANGE_MS);
    expect(room.tick(T0 + ARRANGE_MS - 1, ALL)).toEqual([]);
  });
});
