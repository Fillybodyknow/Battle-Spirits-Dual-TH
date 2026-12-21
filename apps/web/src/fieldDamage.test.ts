import { describe, expect, it } from 'vitest';
import type { GameState } from '@bs/engine';
import { fieldHits, MAX_HITS } from './fieldDamage';

type Ev = ['lost' | 'gained', number];
/** state จำลอง: ไลฟ์ตั้งต้น 5 + เหตุการณ์ไลฟ์ของ p1 */
function game(evs: Ev[], solo = false): GameState {
  const start = solo ? 10 : 5;
  const life = evs.reduce((n, [k, a]) => (k === 'lost' ? Math.max(0, n - a) : n + a), start);
  return {
    config: { initialLife: 5 },
    ...(solo ? { solo: 'p1' } : {}),
    log: evs.map(([k, amount]) => ({ type: k === 'lost' ? 'lifeLost' : 'lifeGained', player: 'p1', amount })),
    players: { p1: { life: Array.from({ length: life }, (_, i) => `c${i}`) }, p2: { life: ['a', 'b', 'c', 'd', 'e'] } },
  } as unknown as GameState;
}

describe('ความเสียหายของสนาม', () => {
  it('ยังไม่เสียไลฟ์ = ไม่พัง · เสียหลายดวงทีเดียว = พังหลายจุด · อีกฝั่งไม่พังด้วย', () => {
    expect(fieldHits(game([]), 'p1')).toHaveLength(0);
    expect(fieldHits(game([['lost', 2]]), 'p1')).toHaveLength(2);
    expect(fieldHits(game([['lost', 2]]), 'p2')).toHaveLength(0);
  });
  it('ได้ไลฟ์คืน = ความเสียหายเดิมคงอยู่ทุกจุด · เสียอีกครั้ง = พังเพิ่ม', () => {
    const before = fieldHits(game([['lost', 3]]), 'p1');
    expect(fieldHits(game([['lost', 3], ['gained', 3]]), 'p1')).toEqual(before);
    expect(fieldHits(game([['lost', 3], ['gained', 3], ['lost', 1]]), 'p1')).toHaveLength(4);
  });
  it('ไลฟ์เหลือน้อยกว่า = จุดที่โดนพังแรงกว่า', () => {
    const sev = fieldHits(game([['lost', 5]]), 'p1').map((h) => h.sev);
    for (let i = 1; i < sev.length; i++) expect(sev[i]!).toBeGreaterThan(sev[i - 1]!);
    expect(sev[4]).toBe(1);
    // ฟื้นไลฟ์แล้วโดนตอนไลฟ์ยังเยอะ = เบากว่าตอนใกล้หมด
    const healed = fieldHits(game([['lost', 4], ['gained', 4], ['lost', 1]]), 'p1');
    expect(healed[4]!.sev).toBeLessThan(healed[3]!.sev);
  });
  it('1VS2 ฝั่งคนเดียวเริ่มที่ 10 ไลฟ์ · โดนเกินจำนวนจุด = จุดเดิมพังหนักขึ้น', () => {
    expect(fieldHits(game([['lost', 1]], true), 'p1')[0]!.sev).toBeLessThan(fieldHits(game([['lost', 1]]), 'p1')[0]!.sev);
    const many: Ev[] = Array.from({ length: 14 }, (_, i) => (i % 2 ? ['gained', 1] : ['lost', 2]) as Ev);
    const h = fieldHits(game(many), 'p1');
    expect(h.length).toBeLessThanOrEqual(MAX_HITS);
    expect(h[0]!.sev).toBeGreaterThan(fieldHits(game([['lost', 1]]), 'p1')[0]!.sev);
  });
});
