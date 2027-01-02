import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import { dustKey } from './economy';
import { packRarity } from './packLogic';

describe('ระดับของการ์ดโปรโม', () => {
  const promo = loadAllCards()
    .all()
    .filter((c) => /^(PX\d*|X13)-/.test(c.cardNo));
  it('PX / X13 = X-Rare ตามเว็บทางการ: สร้าง/ย่อยด้วย Dust X และออกซองเป็น X', () => {
    expect(promo.length).toBe(47);
    for (const c of promo) expect([c.cardNo, dustKey(c.rarity), packRarity(c.rarity)]).toEqual([c.cardNo, 'X', 'X']);
  });
});
