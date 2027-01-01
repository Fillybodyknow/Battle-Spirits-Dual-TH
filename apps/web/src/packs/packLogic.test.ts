import { describe, expect, it } from 'vitest';
import { buildPools, DEFAULT_RATES, openMixedPack, openPack, packRarity, rateUp, realOdds, xxLeft, PACK_RARITIES, type PackPool, type PityState, planPackShow, planShows } from './packLogic';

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
    expect(p[0]!.total).toBe(59);
  });

  it('กองการ์ด: กล่องไม่รวมโปรโม / Starter · ชุดรวมมีทุกใบและอยู่หน้าสุด', () => {
    expect(packRarity('P')).toBe('R');
    expect(packRarity(undefined)).toBeNull();
    expect(pools[0]!.byRarity.R).toContain('BS01-P1');
    expect(pools[0]!.byRarity.C).toContain('SD01-1');
    expect(bs01.byRarity.R).not.toContain('BS01-P1');
    expect(packRarity('XV')).toBe('XX');
    expect(pools[0]!.set).toBe('ALL');
    expect(pools.map((p) => p.set)).toEqual(['ALL', 'BS01', 'BS13']);
    expect(bs01.total).toBe(48);
    expect(bs01.cover).toBe('BS01-X0');
  });

  it('ใบสุดท้ายการันตี Rare ขึ้นไป · ไม่ซ้ำใบ', () => {
    const rand = seeded(1);
    for (let i = 0; i < 500; i++) {
      const p = openPack(bs01, DEFAULT_RATES, rand, 'R');
      expect(p.map((c) => c.slot)).toEqual(['base', 'base', 'base', 'base', 'top']);
      expect(['R', 'M', 'X']).toContain(p[4]!.rarity);
      expect(new Set(p.map((c) => c.cardNo)).size).toBe(5);
    }
  });

  it('ตารางอัตรารวม 100 ทุกแบบ', () => {
    const sum = (o: object) => Object.values(o).reduce((a: number, b: number) => a + b, 0);
    expect(sum(DEFAULT_RATES.base)).toBeCloseTo(100);
    expect(sum(DEFAULT_RATES.outside)).toBeCloseTo(100);
    expect(sum(DEFAULT_RATES.last)).toBeCloseTo(100);
  });

  it('สุ่มได้ตรงกับอัตราที่แสดง (ระดับที่ไม่มีในชุดถูกรวมไประดับใกล้สุด)', () => {
    const rand = seeded(7);
    const n = 20000;
    const base: Record<string, number> = {};
    const top: Record<string, number> = {};
    for (let i = 0; i < n; i++)
      for (const c of openPack(bs01, DEFAULT_RATES, rand, 'R')) {
        const to = c.slot === 'top' ? top : base;
        to[c.rarity] = (to[c.rarity] ?? 0) + 1;
      }
    const shown = realOdds(bs01, DEFAULT_RATES.base);
    expect(shown.map((o) => o.rarity)).toEqual(['C', 'U', 'R', 'M', 'X']);
    expect(shown.at(-1)!.pct).toBeCloseTo(DEFAULT_RATES.base.X + DEFAULT_RATES.base.XX);
    for (const o of shown) expect(Math.abs((base[o.rarity]! / (n * 4)) * 100 - o.pct)).toBeLessThan(0.6);
    for (const o of realOdds(bs01, DEFAULT_RATES.last, 'R')) expect(Math.abs((top[o.rarity]! / n) * 100 - o.pct)).toBeLessThan(1);
  });

  it('ประกัน: ไม่ได้ X ขึ้นไปครบ 9 ซอง → ซองที่ 10 ได้จาก Box ที่เลือกแน่ · นับแยกต่อชุด', () => {
    const rand = seeded(3);
    const c = { C: 100, U: 0, R: 0, M: 0, X: 0, XX: 0 };
    const none = { ...DEFAULT_RATES, base: c, outside: c, last: { R: 100, M: 0, X: 0, XX: 0 } };
    const pity: PityState = {};
    for (let i = 1; i <= 50; i++) {
      const xs = openMixedPack(bs01, pools[0]!, none, rand, pity).filter((c) => c.rarity === 'X' || c.rarity === 'XX');
      expect(xs.map((c) => c.src)).toEqual(i % 10 === 0 ? ['set'] : []);
      expect(pity).toEqual({ BS01: i % 10 });
    }
  });

  it('ประกันนับเฉพาะ X ขึ้นไปจาก Box: ได้ X จากส่วนทุกชุดไม่เริ่มนับใหม่ · ทุก 10 ซองได้ X ของ Box แน่', () => {
    const rand = seeded(17);
    const c = { C: 100, U: 0, R: 0, M: 0, X: 0, XX: 0 };
    const r = { ...DEFAULT_RATES, base: c, outside: { ...c, C: 0, X: 100 }, last: { R: 100, M: 0, X: 0, XX: 0 } };
    const pity: PityState = {};
    for (let i = 1; i <= 30; i++) {
      const p = openMixedPack(bs01, pools[0]!, r, rand, pity);
      expect(p.some((x) => x.src === 'all' && x.rarity === 'X')).toBe(true);
      expect(p.some((x) => x.src === 'set' && x.rarity === 'X')).toBe(i % 10 === 0);
      expect(pity).toEqual({ BS01: i % 10 });
    }
  });

  it('ประกัน XX: ครบ 60 ซองได้ XX ของ Box แน่ · นับใหม่เมื่อได้ · ครบพร้อมประกัน X = ใบเดียว · กล่องไม่มี XX ไม่นับ', () => {
    const rand = seeded(5);
    const c = { C: 100, U: 0, R: 0, M: 0, X: 0, XX: 0 };
    const mix = { set: 'MIX', byRarity: { ...bs01.byRarity, XX: ['MIX-XX1', 'MIX-XX2'] }, total: 50 };
    const r = { ...DEFAULT_RATES, base: c, outside: { ...c, C: 0, XX: 100 }, last: { R: 99, M: 0, X: 1, XX: 0 } };
    const pity: PityState = {};
    for (let i = 1; i <= 180; i++) {
      const box = openMixedPack(mix, pools[0]!, r, rand, pity).filter((x) => x.src === 'set');
      expect(box.filter((x) => x.rarity === 'XX').map((x) => x.pity)).toEqual(i % 60 === 0 ? [true] : []);
      if (i % 60 === 0) expect(box.filter((x) => x.rarity === 'X')).toEqual([]);
      expect(pity['XX:MIX']).toBe(i % 60);
      expect(xxLeft(mix, r, pity)).toBe(60 - (i % 60));
    }
    expect(pity.MIX).toBe(0);
    expect(xxLeft(bs01, r, {})).toBeNull();
  });

  it('ใบที่ยังไม่มีออกบ่อยกว่าใบที่มีแล้ว 1.5 เท่า · อัตราระดับไม่เปลี่ยน', () => {
    const rand = seeded(23);
    const has = (no: string) => Number(no.slice(6)) % 2 === 0;
    let fresh = 0;
    let old = 0;
    let n = 0;
    for (let i = 0; i < 30000; i++)
      for (const x of openPack(bs01, { ...DEFAULT_RATES, size: 1 }, rand, undefined, undefined, has)) {
        n++;
        if (x.rarity === 'C') has(x.cardNo) ? old++ : fresh++;
      }
    expect(fresh / old).toBeGreaterThan(1.42);
    expect(fresh / old).toBeLessThan(1.58);
    expect(((fresh + old) / n) * 100).toBeCloseTo(DEFAULT_RATES.base.C, -0.5);
  });

  it('ชุดที่ไม่มีบางระดับ = ใช้ระดับใกล้สุด', () => {
    const p = openPack(bs13 as PackPool, DEFAULT_RATES, seeded(5), 'R');
    expect(p).toHaveLength(5);
    expect(p.every((c) => c.rarity === 'X' || c.rarity === 'XX')).toBe(true);
    expect(realOdds(bs13, DEFAULT_RATES.base).reduce((a, o) => a + o.pct, 0)).toBeCloseTo(100);
  });

  it('ซอง 10 ใบ: 5 ใบจากชุด + 5 ใบจากทุกชุด · ไม่ซ้ำใบ', () => {
    const rand = seeded(11);
    const all = pools[0]!;
    for (let i = 0; i < 300; i++) {
      const p = openMixedPack(bs01, all, DEFAULT_RATES, rand, {});
      expect(p).toHaveLength(10);
      expect(p.slice(0, 5).every((c) => c.src === 'set' && c.cardNo.startsWith('BS01'))).toBe(true);
      expect(p.slice(5).every((c) => c.src === 'all')).toBe(true);
      expect(new Set(p.map((c) => c.cardNo)).size).toBe(10);
    }
  });

  it('X ขึ้นไปได้หลายใบในซองเดียว ตรงกับที่คิดจากอัตรา', () => {
    const rand = seeded(21);
    const xs = Array.from({ length: 20000 }, () => openMixedPack(bs01, pools[0]!, DEFAULT_RATES, rand, {}).filter((c) => c.rarity === 'X' || c.rarity === 'XX').length);
    // ใบใน Box 4 + การันตี 1 + ใบจากทุกชุด 5: 1 − ไม่มีเลย − มีใบเดียว
    const [p, q, o] = [DEFAULT_RATES.base, DEFAULT_RATES.last, DEFAULT_RATES.outside].map((r) => (r.X + r.XX) / 100) as [number, number, number];
    const each = [p, p, p, p, q, o, o, o, o, o];
    const none = each.reduce((n, x) => n * (1 - x), 1);
    const two = 1 - none - each.reduce((n, x) => n + (none / (1 - x)) * x, 0);
    expect(xs.filter((n) => n >= 2).length / xs.length).toBeCloseTo(two, 2);
    expect(Math.max(...xs)).toBeGreaterThanOrEqual(3);
  });

  it('Rate Up: X ขึ้นไปของ Box ที่เลือกออกบ่อยกว่าใบจากทุกชุด · ชุดรวมไม่มี Rate Up', () => {
    const all = pools[0]!;
    const rand = seeded(31);
    const n = 20000;
    const hit = { set: 0, all: 0 };
    for (let i = 0; i < n; i++) for (const c of openMixedPack(bs01, all, DEFAULT_RATES, rand, {})) if (c.slot === 'base' && (c.rarity === 'X' || c.rarity === 'XX')) hit[c.src]++;
    const top = (r: { X: number; XX: number }) => r.X + r.XX;
    expect(Math.abs((hit.set / (n * 4)) * 100 - top(DEFAULT_RATES.base))).toBeLessThan(0.4);
    expect(Math.abs((hit.all / (n * 5)) * 100 - top(DEFAULT_RATES.outside))).toBeLessThan(0.3);
    expect(rateUp(bs01, all, DEFAULT_RATES)).toBeGreaterThan(3);
    expect(rateUp(all, all, DEFAULT_RATES)).toBe(1);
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
  it('ซื้อ 10 ซอง = เห็นซองรุ้งอย่างน้อย 1 ซองเสมอ (X ออกเองก่อนครบประกันก็ด้วย) · ซื้อซองเดียวยังซ่อนได้', () => {
    const rand = seeded(13);
    const pools = buildPools(cards, 0);
    const box = pools.find((p) => p.set === 'BS01')!;
    let single = 0;
    for (let i = 0; i < 3000; i++) {
      const pity: PityState = { BS01: i % DEFAULT_RATES.pity };
      const packs = Array.from({ length: 10 }, () => openMixedPack(box, pools[0]!, DEFAULT_RATES, rand, pity));
      const shows = planShows(packs, DEFAULT_RATES, rand);
      expect(shows.some((s, k) => s.shown === 2 && packs[k]!.some((c) => c.src === 'set' && (c.rarity === 'X' || c.rarity === 'XX')))).toBe(true);
      for (const s of shows) expect(s.shown).toBeLessThanOrEqual(s.tier);
      if (planShows([[{ rarity: 'X', src: 'set' }]], DEFAULT_RATES, rand)[0]!.shown < 2) single++;
    }
    expect(single).toBeGreaterThan(0);
  });
  it('ซองที่ประกันครบไม่ซ่อนระดับ', () => {
    const rand = seeded(11);
    for (let i = 0; i < 200; i++) expect(planPackShow('X', rand, true)).toMatchObject({ tier: 2, shown: 2, upgrades: [] });
    const pools = buildPools(cards, 0);
    const box = pools.find((p) => p.set === 'BS01')!;
    const sure = (miss: number) => openMixedPack(box, pools[0]!, DEFAULT_RATES, rand, { BS01: miss }).filter((c) => c.pity);
    expect(sure(0)).toEqual([]);
    const due = sure(DEFAULT_RATES.pity - 1);
    expect(due).toHaveLength(1);
    expect(['X', 'XX']).toContain(due[0]!.rarity);
  });
});
