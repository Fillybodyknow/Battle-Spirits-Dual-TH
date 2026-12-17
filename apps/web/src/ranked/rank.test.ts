import { describe, expect, it } from 'vitest';
import { applyResult, carryOver, emptyRecord, MAJOR_START, RANKS, rankOf, seasonEnd, sameMajor, seasonKey, seasonOf, TOP } from './rank';

const at = (key: string, into = 0) => RANKS.find((r) => r.key === key)!.index * 100 + into;

describe('ranked/rank', () => {
  it('จับคู่ได้เฉพาะขั้นใหญ่เดียวกัน (Gold เจอ Gold IV–I · ไม่ข้ามไป Silver / Platinum)', () => {
    expect(sameMajor(1040, 920)).toBe(true); // Gold II · Gold IV
    expect(sameMajor(1040, 1199)).toBe(true); // Gold I
    expect(sameMajor(1040, 799)).toBe(false); // Silver I
    expect(sameMajor(1040, 1200)).toBe(false); // Platinum V
    expect(sameMajor(0, 399)).toBe(true); // Bronze IV · Bronze I
    expect(sameMajor(3200, 9999)).toBe(true); // Extra Supreme
    expect(sameMajor(3199, 3200)).toBe(false); // Supreme I · Extra Supreme
  });

  it('33 ขั้นเรียงตรงกับชื่อไฟล์เหรียญ', () => {
    expect(RANKS).toHaveLength(33);
    expect(RANKS.slice(0, 5).map((r) => r.key)).toEqual(['Bronze_IV', 'Bronze_III', 'Bronze_II', 'Bronze_I', 'Silver_IV']);
    expect(RANKS[12]!.key).toBe('Platinum_V');
    expect(RANKS[TOP]!.key).toBe('Extra_Supreme');
    expect(MAJOR_START).toEqual([0, 4, 8, 12, 17, 22, 27, 32]);
  });

  it('RP → ขั้น · Extra Supreme สะสมต่อ', () => {
    expect(rankOf(0)).toMatchObject({ key: 'Bronze_IV', into: 0, need: 100 });
    expect(rankOf(399)).toMatchObject({ key: 'Bronze_I', into: 99 });
    expect(rankOf(at('Gold_II', 40))).toMatchObject({ key: 'Gold_II', into: 40 });
    expect(rankOf(3200 + 777)).toMatchObject({ key: 'Extra_Supreme', into: 777, need: null });
  });

  it('RP ตามขั้นใหญ่ (ขั้นต้นขึ้นง่าย ขั้นท้ายขึ้นยาก) · ชนะติดเกมที่ 3 ขึ้นไป +5', () => {
    let r = emptyRecord();
    r = applyResult(r, true);
    r = applyResult(r, true);
    expect(r.pts).toBe(68); // Bronze +34 ×2
    r = applyResult(r, true);
    expect(r).toMatchObject({ pts: 107, w: 3, streak: 3, best: 107 }); // +34 +5 (ยัง Bronze III)
    r = applyResult(r, true);
    expect(r.pts).toBe(146);
    r = applyResult(r, false);
    expect(r).toMatchObject({ pts: 146, l: 1, streak: 0, best: 146 }); // Bronze แพ้ไม่เสีย
    // Silver +25 / −10
    expect(applyResult(emptyRecord(at('Silver_IV', 50)), true).pts).toBe(at('Silver_IV', 75));
    expect(applyResult(emptyRecord(at('Silver_III', 50)), false).pts).toBe(at('Silver_III', 40));
    // ขั้นท้าย: Supreme +12 / −22 · Extra Supreme +10 / −20
    expect(applyResult(emptyRecord(at('Supreme_III', 50)), true).pts).toBe(at('Supreme_III', 62));
    expect(applyResult(emptyRecord(at('Supreme_III', 50)), false).pts).toBe(at('Supreme_III', 28));
    expect(applyResult(emptyRecord(at('Extra_Supreme', 50)), true).pts).toBe(at('Extra_Supreme', 60));
  });

  it('Bronze แพ้ไม่เสีย · Gold แพ้ −15 · ตกระดับย่อยได้ · ไม่ตกขั้นใหญ่', () => {
    expect(applyResult(emptyRecord(350), false).pts).toBe(350);
    expect(applyResult(emptyRecord(at('Gold_III', 5)), false).pts).toBe(at('Gold_IV', 90));
  });

  it('กันตกขั้นใหญ่: ล่างสุดของขั้นใหญ่ค้างที่ 0', () => {
    expect(applyResult(emptyRecord(at('Gold_IV', 10)), false).pts).toBe(at('Gold_IV'));
    expect(applyResult(emptyRecord(at('Platinum_V')), false).pts).toBe(at('Platinum_V'));
    expect(applyResult(emptyRecord(at('Extra_Supreme', 5)), false).pts).toBe(at('Extra_Supreme'));
  });

  it('ข้ามซีซัน: ลด 1 ขั้นใหญ่ ระดับย่อยเดิม (RP ในระดับเริ่ม 0)', () => {
    expect(carryOver(at('Diamond_II', 60))).toBe(at('Platinum_II'));
    expect(carryOver(at('Platinum_V', 60))).toBe(at('Gold_IV'));
    expect(carryOver(at('Platinum_I'))).toBe(at('Gold_I'));
    expect(carryOver(at('Silver_III'))).toBe(at('Bronze_III'));
    expect(carryOver(at('Bronze_I', 99))).toBe(0);
    expect(carryOver(at('Extra_Supreme', 900))).toBe(at('Supreme_I'));
  });

  it('ซีซัน 2 เดือนตามเวลาไทย · เปิดก่อนปี 2027 = ซีซัน 1', () => {
    const th = (y: number, m: number, d: number, h = 0) => Date.UTC(y, m - 1, d, h) - 7 * 3600_000;
    expect(seasonOf(th(2026, 12, 17))).toBe(1);
    expect(seasonOf(th(2027, 2, 28, 23))).toBe(1);
    expect(seasonOf(th(2027, 3, 1))).toBe(2);
    expect(seasonOf(th(2028, 1, 1))).toBe(7);
    expect(seasonEnd(1)).toBe(th(2027, 3, 1));
    expect(seasonOf(seasonEnd(6) - 1)).toBe(6);
    expect(seasonOf(seasonEnd(6))).toBe(7);
    expect(seasonKey(7)).toBe('S007');
  });
});
