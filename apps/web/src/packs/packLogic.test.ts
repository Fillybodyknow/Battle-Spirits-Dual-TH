import { describe, expect, it } from 'vitest';
import { buildPools, DEFAULT_RATES, openMixedPack, openPack, packRarity, PACK_RARITIES, type PackPool, type PityState, planPackShow } from './packLogic';

/** mulberry32 (เทสต์ต้องได้ผลเดิมทุกครั้ง) */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const cards = [
  ...Array.from({ length: 20 }, (_, i) => ({ cardNo: `BS01-C${i}`, set: 'BS01', rarity: 'C' })),
  ...Array.from({ length: 10 }, (_, i) => ({ cardNo: `BS01-U${i}`, set: 'BS01', rarity: 'U' })),
  ...Array.from({ length: 8 }, (_, i) => ({ cardNo: `BS01-R${i}`, set: 'BS01', rarity: 'R' })),
  ...Array.from({ length: 5 }, (_, i) => ({ cardNo: `BS01-M${i}`, set: 'BS01', rarity: 'M' })),
  ...Array.from({ length: 5 }, (_, i) => ({ cardNo: `BS01-X${i}`, set: 'BS01', rarity: 'X' })),
  { cardNo: 'BS01-P1', set: 'BS01', rarity: 'P' },
  { cardNo: 'SD01-1', set: 'SD01', rarity: 'C' },
  // ชุดที่ไม่มี U / C (เลื่อนไประดับใกล้สุด)
  ...Array.from({ length: 6 }, (_, i) => ({ cardNo: `BS13-X${i}`, set: 'BS13', rarity: 'X' })),
  ...Array.from({ length: 3 }, (_, i) => ({ cardNo: `BS13-XX${i}`, set: 'BS13', rarity: 'XX' })),
];

describe('ทดลองเปิดซอง', () => {
  const pools = buildPools(cards, 0);
  const bs01 = pools.find((p) => p.set === 'BS01')!;
  const bs13 = pools.find((p) => p.set === 'BS13')!;

  it('กล่องที่ใบน้อยกว่าเกณฑ์ไม่แสดง (แต่ยังอยู่ในชุดรวม)', () => {
    const p = buildPools(cards);
    expect(p.map((x) => x.set)).toEqual(['ALL', 'BS01']);
    expect(p[0]!.total).toBe(57);
  });

  it('กองการ์ด: ไม่รวมโปรโม / Starter · ชุดรวมอยู่หน้าสุด', () => {
    expect(packRarity('P')).toBeNull();
    expect(packRarity('XV')).toBe('XX');
    expect(pools[0]!.set).toBe('ALL');
    expect(pools.map((p) => p.set)).toEqual(['ALL', 'BS01', 'BS13']);
    expect(bs01.total).toBe(48);
    expect(bs01.cover).toBe('BS01-X0');
  });

  it('ส่วนละ 4 ใบ: C 2 → U 1 → ช่องหายาก · ไม่ซ้ำใบ', () => {
    const rand = seeded(1);
    for (let i = 0; i < 200; i++) {
      const p = openPack(bs01, { ...DEFAULT_RATES, pity: 0 }, rand);
      expect(p.map((c) => c.slot)).toEqual(['C', 'C', 'U', 'top']);
      expect(p.slice(0, 2).every((c) => c.rarity === 'C')).toBe(true);
      expect(['R', 'M', 'X']).toContain(p[3]!.rarity);
      expect(new Set(p.map((c) => c.cardNo)).size).toBe(4);
    }
  });

  it('อัตราช่องหายากใกล้ค่าที่ตั้ง (XX ไม่มีในชุด = ไป X)', () => {
    const rand = seeded(7);
    const n = 20000;
    const c: Record<string, number> = {};
    for (let i = 0; i < n; i++) {
      const top = openPack(bs01, { ...DEFAULT_RATES, pity: 0 }, rand).at(-1)!;
      c[top.rarity] = (c[top.rarity] ?? 0) + 1;
    }
    expect(c.R! / n).toBeCloseTo(0.7, 1);
    expect(c.M! / n).toBeCloseTo(0.2, 1);
    expect(c.X! / n).toBeCloseTo(0.1, 1);
  });

  it('ประกัน: ไม่ได้ X ขึ้นไปเกิน pity ซองไม่ได้', () => {
    const rand = seeded(3);
    const pity: PityState = {};
    let miss = 0;
    for (let i = 0; i < 2000; i++) {
      const p = openPack(bs01, { ...DEFAULT_RATES, top: { R: 100, M: 0, X: 0, XX: 0 } }, rand, pity);
      if (p.some((c) => c.rarity === 'X')) miss = 0;
      else miss++;
      expect(miss).toBeLessThan(10);
    }
  });

  it('ชุดที่ไม่มีบางระดับ = ใช้ระดับใกล้สุด', () => {
    const p = openPack(bs13 as PackPool, DEFAULT_RATES, seeded(5));
    expect(p).toHaveLength(4);
    expect(p.every((c) => c.rarity === 'X' || c.rarity === 'XX')).toBe(true);
  });

  it('ซอง 8 ใบ: 4 ใบจากชุด + 4 ใบจากทุกชุด · ไม่ซ้ำใบ', () => {
    const rand = seeded(11);
    const all = pools[0]!;
    for (let i = 0; i < 300; i++) {
      const p = openMixedPack(bs01, all, DEFAULT_RATES, rand, {});
      expect(p).toHaveLength(8);
      expect(p.slice(0, 4).every((c) => c.src === 'set' && c.cardNo.startsWith('BS01'))).toBe(true);
      expect(p.slice(4).every((c) => c.src === 'all')).toBe(true);
      expect(new Set(p.map((c) => c.cardNo)).size).toBe(8);
    }
  });
});

describe('planPackShow: บทลุ้น', () => {
  it('สีที่ใบ้ไม่เกินระดับจริง · เผยแล้วจบที่ระดับจริงเสมอ · ฉากแทรกเฉพาะ X ขึ้นไป', () => {
    const rand = seeded(7);
    let cut = 0;
    let hidden = 0;
    for (const best of PACK_RARITIES) {
      for (let i = 0; i < 400; i++) {
        const p = planPackShow(best, rand);
        expect(p.tier).toBe(best === 'X' || best === 'XX' ? 2 : best === 'M' ? 1 : 0);
        expect(p.shown).toBeLessThanOrEqual(p.tier);
        expect(p.upgrades.at(-1) ?? p.shown).toBe(p.tier);
        for (const b of p.bolts) expect(b).toBeLessThanOrEqual(p.tier);
        if (p.cutin) cut++;
        if (p.cutin) expect(p.tier).toBe(2);
        if (p.upgrades.length) hidden++;
      }
    }
    expect(cut).toBeGreaterThan(0);
    expect(hidden).toBeGreaterThan(0);
  });
});
