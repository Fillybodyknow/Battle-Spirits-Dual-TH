import { loadAllCards } from '@bs/cards';
import { describe, expect, it } from 'vitest';
import { BURN_FINISHER_CARDS, burnFinisherOf, FINISHER_BLAST, FINISHER_CARDS, FINISHER_MS, finisherOf, MAGNA_HOLD, MAGNA_MS, PIERCE_MS, SAGITTO_MS, STAR_MS } from './finishers';

describe('ท่าปิดเกมเฉพาะใบ', () => {
  it('ชื่อการ์ดทุกใบมีอยู่จริง (เปลี่ยนชื่อการ์ดแล้วลืมแก้ = ท่าหายเงียบ ๆ)', () => {
    const names = new Set(loadAllCards().all().map((c) => c.name));
    expect([...FINISHER_CARDS, ...BURN_FINISHER_CARDS].filter((n) => !names.has(n))).toEqual([]);
  });

  it('ทุกท่ามีเวลาและโทนระเบิดครบ · จังหวะในฉากเรียงกัน', () => {
    for (const n of FINISHER_CARDS) {
      const id = finisherOf(n)!;
      expect(FINISHER_MS[id].end).toBeGreaterThan(FINISHER_MS[id].hit);
      expect(FINISHER_BLAST[id]).toBeDefined();
    }
    for (const n of BURN_FINISHER_CARDS) expect(FINISHER_BLAST[burnFinisherOf(n)!]).toBeDefined();
    const star = [STAR_MS.plant, ...STAR_MS.cores, ...STAR_MS.pulses, STAR_MS.hush, STAR_MS.release, STAR_MS.hit, STAR_MS.hit + MAGNA_HOLD, FINISHER_MS.magnaStar.end];
    expect(star).toEqual([...star].sort((a, b) => a - b));
    const { seals, shatter, raise, freeze, pulses, hush, release, hit } = MAGNA_MS;
    const order = [...seals, shatter, raise, freeze, ...pulses, hush, release, hit, hit + MAGNA_HOLD, FINISHER_MS.magna.end];
    expect(order).toEqual([...order].sort((a, b) => a - b));
    const { lines, rise, bow, draw, pulls, pierce, burst, relaunch } = PIERCE_MS;
    const shot = [lines, rise, bow, draw, ...pulls, PIERCE_MS.freeze, PIERCE_MS.release, pierce, burst, relaunch, PIERCE_MS.hit, FINISHER_MS.sagittoPierce.end];
    expect(shot).toEqual([...shot].sort((a, b) => a - b));
    expect(SAGITTO_MS.release).toBeLessThan(SAGITTO_MS.hit);
  });
});
