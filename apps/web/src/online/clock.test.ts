import { describe, expect, it } from 'vitest';
import type { Action } from '@bs/engine';
import { clockLeft, clockMin, formatClock, newTally, spentOf, tallyClock } from './clock';
import { CASUAL_CLOCK } from './transport';

const cfg = CASUAL_CLOCK; // 450 วิ · +30 · เพดานเทิร์น 300 วิ
const act = (player: 'p1' | 'p2', t?: number): Action => ({ type: 'passFlash', player, ...(t !== undefined ? { _t: t } : {}) }) as unknown as Action;

describe('นาฬิกาจับเวลา (online/clock.ts)', () => {
  it('เวลาที่ใช้ = ผลรวม _t ของ action ของฝ่ายนั้น · เวลาของเจ้าของเทิร์นนับเพดานเทิร์นด้วย · คู่แข่งตอบ Flash ไม่นับเพดานเทิร์น', () => {
    let t = newTally();
    t = tallyClock(t, cfg, act('p1', 10_000), { turn: 1, turnPlayer: 'p1' }, 1);
    t = tallyClock(t, cfg, act('p2', 4_000), { turn: 1, turnPlayer: 'p1' }, 1);
    expect(t.used).toEqual({ p1: 10_000, p2: 4_000 });
    expect(t.turnUsed).toBe(10_000);
    expect(clockLeft(cfg, t, 'p1', 'p1')).toEqual({ bank: 440_000, turn: 290_000 });
    expect(clockLeft(cfg, t, 'p2', 'p1')).toEqual({ bank: 446_000, turn: null });
  });

  it('จบเทิร์นของตัวเอง = ได้ +30 วิ และเพดานเทิร์นเริ่มนับใหม่ (คู่แข่งไม่ได้เพิ่ม)', () => {
    let t = newTally();
    t = tallyClock(t, cfg, act('p1', 50_000), { turn: 1, turnPlayer: 'p1' }, 2);
    expect(t.used).toEqual({ p1: 20_000, p2: 0 });
    expect(t.turnUsed).toBe(0);
  });

  it('เกินเพดานเทิร์น 300 วิ = หมดเวลา แม้เวลารวมยังเหลือ · extra = เวลาที่กำลังเดิน', () => {
    let t = newTally();
    t = tallyClock(t, cfg, act('p1', 290_000), { turn: 1, turnPlayer: 'p1' }, 1);
    expect(clockMin(cfg, t, 'p1', 'p1')).toBe(10_000);
    expect(clockMin(cfg, t, 'p1', 'p1', 10_000)).toBe(0);
  });

  it('action ที่ไม่มี _t / ค่าเพี้ยน = 0 · ค่าติดลบ = 0', () => {
    expect(spentOf(act('p1'))).toBe(0);
    expect(spentOf(act('p1', -5))).toBe(0);
    expect(spentOf({ type: 'passFlash', player: 'p1', _t: 'x' } as unknown as Action)).toBe(0);
  });

  it('แสดงผล m:ss', () => {
    expect(formatClock(450_000)).toBe('7:30');
    expect(formatClock(9_100)).toBe('0:10');
    expect(formatClock(-3)).toBe('0:00');
  });
});
