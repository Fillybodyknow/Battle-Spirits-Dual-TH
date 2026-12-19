import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import { botDecide, botWantsMulligan, createGame } from '../src';
import { act, actFails, setup } from './helpers';

const db = loadAllCards();

// กติกาเอเทอร์นัล Ver.17.0 (ใช้ตั้งแต่ 2026-04-11) 「初期手札の引き直しの導入」: หลังตัดสินผู้เริ่มก่อน/หลัง รีมือได้คนละ 1 ครั้ง (ผู้เริ่มก่อน → ผู้เริ่มหลัง)
describe('รีมือ (config.mulligan)', () => {
  const mk = () => setup({ config: { mulligan: true }, p1: ['SMP-001', 'SMP-002', 'SMP-003', 'SMP-004'] });

  it('ยังไม่เริ่มเทิร์นแรกจนกว่าทั้งสองคนตัดสินใจ · ผู้เริ่มก่อนตัดสินใจก่อน', () => {
    let s = mk();
    expect(s.mulligan).toEqual(['p1', 'p2']);
    expect(s.log.some((e) => e.type === 'turnStarted')).toBe(false);
    actFails(s, { type: 'mulligan', player: 'p2', redraw: false }, 'NOT_YOUR_TURN');
    actFails(s, { type: 'endMain', player: 'p1' }, 'MULLIGAN_PENDING');
    s = act(s, { type: 'mulligan', player: 'p1', redraw: false });
    expect(s.mulligan).toEqual(['p2']);
    s = act(s, { type: 'mulligan', player: 'p2', redraw: false });
    expect(s.mulligan).toBeUndefined();
    expect(s.turn).toBe(1);
    expect(s.phase).toBe('main');
    actFails(s, { type: 'mulligan', player: 'p1', redraw: true }, 'NO_MULLIGAN');
  });

  it('รีมือ = คืนมือทั้งหมดเข้าเด็ค สับ แล้วจั่วใหม่ 4 ใบ (การ์ดรวมเท่าเดิม)', () => {
    let s = mk();
    const before = [...s.players.p1.hand, ...s.players.p1.deck].sort();
    // สับด้วย seed ในเกม: ลองหลาย seed จนมือใหม่ต่างจากเดิม (ยืนยันว่ามีการสับจริง)
    let changed = false;
    for (let seed = 1; seed < 20 && !changed; seed++) {
      const t = { ...mk(), rng: seed };
      const r = act(t, { type: 'mulligan', player: 'p1', redraw: true });
      expect(r.players.p1.hand).toHaveLength(4);
      expect([...r.players.p1.hand, ...r.players.p1.deck].sort()).toEqual(before);
      if (r.players.p1.hand.some((id) => !t.players.p1.hand.includes(id))) changed = true;
    }
    expect(changed).toBe(true);
    s = act(s, { type: 'mulligan', player: 'p1', redraw: true });
    expect(s.log.some((e) => e.type === 'mulliganDecided' && e.player === 'p1' && e.redraw)).toBe(true);
    // รีได้ครั้งเดียว: ตาต่อไปเป็นของ p2
    actFails(s, { type: 'mulligan', player: 'p1', redraw: true }, 'NOT_YOUR_TURN');
  });

  it('ไม่เปิด config = เริ่มเทิร์นแรกทันทีเหมือนเดิม', () => {
    const s = setup();
    expect(s.mulligan).toBeUndefined();
    expect(s.turn).toBe(1);
  });

  it('บอทตัดสินใจรีมือได้ (actorOf = คนที่ต้องตัดสินใจ)', () => {
    const any = db.all().find((c) => c.type === 'spirit')!.cardNo;
    const s = createGame({ db, decks: { p1: Array(40).fill(any), p2: Array(40).fill(any) }, seed: 7, firstPlayer: 'p2', config: { mulligan: true } }).state;
    const d = botDecide(s, db, 'p2');
    expect(d?.action).toMatchObject({ type: 'mulligan', player: 'p2', redraw: botWantsMulligan(s, db, 'p2') });
    expect(botDecide(s, db, 'p1')).toBeNull();
  });
});
