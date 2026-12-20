/**
 * ทดลองเปิดซองการ์ด (เฉพาะทดสอบ · เจ้าของโปรเจกต์กำหนด 2026-12-19: เห็นเฉพาะ dev server + ลิงก์ซ่อน `?packs=1`)
 * ซอง = กล่องตามรหัสที่พิมพ์บนการ์ด (BS31, BSC23 … · เจ้าของโปรเจกต์ 2026-12-19 "จัดตามกล่อง") ไม่ใช่ "ชุด:" ในเกม
 *   เฉพาะกล่องบูสเตอร์ BS / คอลเลกชัน BSC ที่มีการ์ดในเกมตั้งแต่ MIN_BOX_CARDS ใบ · Starter Deck (SD) / โปรโม (P, PX, CP, LM, PB) ไม่อยู่ในซอง
 * ฟังก์ชันล้วน: ไม่แตะ engine / บัญชี / เด็ค · สุ่มด้วยตัวสุ่มที่ส่งเข้ามา (หน้าเว็บใช้ crypto · เทสต์ใช้ seed)
 *
 * ซองจริงในหน้าทดลอง = `openMixedPack` (เจ้าของโปรเจกต์ 2026-12-19): 8 ใบ = 4 ใบจากชุดที่เลือก + 4 ใบจากทุกชุดรวมกัน (เดิม 10 ใบ · เจ้าของโปรเจกต์เปลี่ยนเป็น 8) (แต่ละส่วนใช้โครงด้านล่าง)
 * ส่วนละ `size` ใบ: ช่อง C × commons → ช่อง U × uncommons → ช่องหายาก 1 ใบ (R / M / X / XX ตาม `top`)
 * ชุดที่ไม่มีระดับนั้น = เลื่อนไประดับใกล้สุดที่มี (ต่ำกว่าก่อน แล้วสูงกว่า) · ในซองเดียวไม่ซ้ำใบ (ถ้าใบพอ)
 * ประกัน: ไม่ได้ X ขึ้นไปติดกัน `pity - 1` ซอง → ซองที่ `pity` ช่องหายากได้ X ขึ้นไปแน่ (นับแยกต่อชุด)
 */
import { rarityOf } from '@bs/cards';

export type PackRarity = 'C' | 'U' | 'R' | 'M' | 'X' | 'XX';
export const PACK_RARITIES: readonly PackRarity[] = ['C', 'U', 'R', 'M', 'X', 'XX'];
export type TopRarity = 'R' | 'M' | 'X' | 'XX';
export type Foil = 'white' | 'rainbow';

export type PackRates = {
  /** จำนวนใบต่อซอง */
  size: number;
  /** จำนวนช่อง U (ที่เหลือ = C · ช่องหายาก 1 ใบเสมอ) */
  uncommons: number;
  /** อัตราช่องหายาก (เปอร์เซ็นต์ · รวมไม่ต้องเท่า 100 = ปรับสัดส่วนให้เอง) */
  top: Record<TopRarity, number>;
  /** โอกาสเป็นฟอยต่อใบ (เปอร์เซ็นต์) */
  foilWhite: number;
  foilRainbow: number;
  /** ประกัน X ขึ้นไปทุก N ซอง (0 = ปิด) */
  pity: number;
};

export const DEFAULT_RATES: PackRates = {
  size: 4,
  uncommons: 1,
  top: { R: 70, M: 20, X: 9, XX: 1 },
  foilWhite: 8,
  foilRainbow: 2,
  pity: 10,
};

export type PackPool = {
  /** ชุดในเกม (BS01 …) หรือ ALL */
  set: string;
  byRarity: Record<PackRarity, string[]>;
  /** ภาพหน้าซอง: การ์ดระดับสูงสุดใบแรกของชุด */
  cover?: string;
  total: number;
};

export type PulledCard = {
  cardNo: string;
  rarity: PackRarity;
  foil?: Foil;
  /** ช่องที่ได้ (top = ช่องหายาก) */
  slot: 'C' | 'U' | 'top';
};

/** ชุดรวมทุกชุด */
export const ALL_SETS = 'ALL';

/** ระดับของการ์ดในซอง · โปรโม (P) / ไม่มีระดับ = ไม่อยู่ในซอง */
export function packRarity(raw: string | undefined): PackRarity | null {
  const r = rarityOf(raw);
  if (!r || r.code === 'P') return null;
  if (r.rank >= 6) return 'XX';
  return (['C', 'U', 'R', 'M', 'X'] as const)[r.rank - 1] ?? null;
}

/** กล่องของการ์ด = ต้นรหัสบนการ์ด (BS31-C003 → BS31) */
export const boxOf = (cardNo: string): string => cardNo.split('-')[0] ?? cardNo;
/** กล่องที่ขายเป็นซอง = Booster (BS…) และ Collection (BSC…) · Starter Deck (SD…) / โปรโมไม่มีซอง */
export const isPackSet = (box: string | undefined): box is string => !!box && /^BSC?\d+$/i.test(box);
/** กล่องที่มีการ์ดในเกมน้อยกว่านี้ไม่แสดงเป็นซอง (นำเข้าแค่บางใบ = สุ่มได้ใบเดิมซ้ำ) */
export const MIN_BOX_CARDS = 30;

const emptyByRarity = (): Record<PackRarity, string[]> => ({ C: [], U: [], R: [], M: [], X: [], XX: [] });

/** สร้างกองการ์ดของแต่ละกล่อง + ชุดรวม (ALL อยู่หน้าสุด แล้วเรียงตามรหัสกล่อง) · ALL = การ์ดทุกกล่อง BS/BSC (รวมกล่องที่ใบน้อย) */
export function buildPools(cards: readonly { cardNo: string; rarity?: string }[], minCards = MIN_BOX_CARDS): PackPool[] {
  const by = new Map<string, PackPool>();
  const all: PackPool = { set: ALL_SETS, byRarity: emptyByRarity(), total: 0 };
  for (const c of cards) {
    const box = boxOf(c.cardNo);
    if (!isPackSet(box)) continue;
    const r = packRarity(c.rarity);
    if (!r) continue;
    let p = by.get(box);
    if (!p) by.set(box, (p = { set: box, byRarity: emptyByRarity(), total: 0 }));
    p.byRarity[r].push(c.cardNo);
    p.total++;
    all.byRarity[r].push(c.cardNo);
    all.total++;
  }
  const sets = [...by.values()].filter((p) => p.total >= minCards).sort((a, b) => setOrder(a.set) - setOrder(b.set));
  for (const p of [all, ...sets]) p.cover = coverOf(p);
  return [all, ...sets];
}

/** BS01…BS30 แล้ว BSC01… */
function setOrder(set: string): number {
  const m = /^(BSC?)(\d+)$/i.exec(set);
  if (!m) return 1e6;
  return (m[1]!.toUpperCase() === 'BSC' ? 1000 : 0) + Number(m[2]);
}

function coverOf(p: PackPool): string | undefined {
  for (const r of ['X', 'XX', 'M', 'R', 'U', 'C'] as const) if (p.byRarity[r].length) return p.byRarity[r][0];
  return undefined;
}

/** ระดับใกล้สุดที่ชุดนี้มี (ต่ำกว่าก่อน แล้วสูงกว่า) */
function nearest(p: PackPool, want: PackRarity, min: PackRarity = 'C'): PackRarity | null {
  const i = PACK_RARITIES.indexOf(want);
  const lo = PACK_RARITIES.indexOf(min);
  for (let d = 0; d < PACK_RARITIES.length; d++) {
    for (const j of [i - d, i + d]) {
      if (j < lo || j >= PACK_RARITIES.length) continue;
      const r = PACK_RARITIES[j]!;
      if (p.byRarity[r].length) return r;
    }
  }
  return null;
}

export function rollTop(top: Record<TopRarity, number>, rand: () => number, minX = false): TopRarity {
  const keys: TopRarity[] = minX ? ['X', 'XX'] : ['R', 'M', 'X', 'XX'];
  const sum = keys.reduce((s, k) => s + Math.max(0, top[k] || 0), 0);
  if (sum <= 0) return minX ? 'X' : 'R';
  let x = rand() * sum;
  for (const k of keys) {
    x -= Math.max(0, top[k] || 0);
    if (x < 0) return k;
  }
  return keys[keys.length - 1]!;
}

function pickFrom(list: readonly string[], used: Set<string>, rand: () => number): string {
  const fresh = list.filter((c) => !used.has(c));
  const from = fresh.length ? fresh : list;
  return from[Math.floor(rand() * from.length)]!;
}

function rollFoil(rates: PackRates, rand: () => number): Foil | undefined {
  const x = rand() * 100;
  if (x < rates.foilRainbow) return 'rainbow';
  if (x < rates.foilRainbow + rates.foilWhite) return 'white';
  return undefined;
}

export type PityState = Record<string, number>;

/**
 * เปิด 1 ซอง · pity = จำนวนซองที่ไม่ได้ X ขึ้นไปติดกันต่อชุด (แก้ค่าใน object ที่ส่งมา)
 * คืนการ์ดเรียง: C → U → ช่องหายาก (หงายใบหายากสุดท้าย)
 */
export function openPack(pool: PackPool, rates: PackRates, rand: () => number, pity: PityState = {}, exclude?: ReadonlySet<string>): PulledCard[] {
  const size = Math.max(1, Math.floor(rates.size));
  const unc = Math.max(0, Math.min(size - 1, Math.floor(rates.uncommons)));
  const com = size - 1 - unc;
  const used = new Set<string>(exclude);
  const out: PulledCard[] = [];
  const pull = (want: PackRarity, slot: PulledCard['slot'], min?: PackRarity) => {
    const r = nearest(pool, want, min) ?? nearest(pool, want);
    if (!r) return;
    const cardNo = pickFrom(pool.byRarity[r], used, rand);
    used.add(cardNo);
    const foil = rollFoil(rates, rand);
    out.push({ cardNo, rarity: r, slot, ...(foil ? { foil } : {}) });
  };
  for (let i = 0; i < com; i++) pull('C', 'C');
  for (let i = 0; i < unc; i++) pull('U', 'U');
  const miss = pity[pool.set] ?? 0;
  const hasX = pool.byRarity.X.length + pool.byRarity.XX.length > 0;
  const forced = rates.pity > 0 && hasX && miss + 1 >= rates.pity;
  const top = rollTop(rates.top, rand, forced);
  pull(top, 'top', forced ? 'X' : 'R');
  const gotX = out.some((c) => c.rarity === 'X' || c.rarity === 'XX');
  pity[pool.set] = gotX ? 0 : miss + 1;
  return out;
}

export type MixedCard = PulledCard & { src: 'set' | 'all' };

/**
 * ซอง 8 ใบ (ส่วนละ size): ส่วนแรกจากชุดที่เลือก (ประกันนับที่ส่วนนี้) + ส่วนหลังจากทุกชุดรวมกัน (ไม่ซ้ำใบกับส่วนแรก)
 * ส่วนหลังได้ X ขึ้นไป = นับประกันของชุดนี้ใหม่ด้วย
 */
export function openMixedPack(pool: PackPool, all: PackPool, rates: PackRates, rand: () => number, pity: PityState = {}): MixedCard[] {
  const a: MixedCard[] = openPack(pool, rates, rand, pity).map((c) => ({ ...c, src: 'set' }));
  const b: MixedCard[] = openPack(all, rates, rand, {}, new Set(a.map((c) => c.cardNo))).map((c) => ({ ...c, src: 'all' }));
  if (b.some((c) => c.rarity === 'X' || c.rarity === 'XX')) pity[pool.set] = 0;
  return [...a, ...b];
}

/** ตัวสุ่มจาก crypto (หน้าเว็บ) */
export function cryptoRand(): number {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0]! / 2 ** 32;
}

/** อันดับระดับ (ใช้เรียงสรุป: หายากก่อน) */
export const rarityRank = (r: PackRarity): number => PACK_RARITIES.indexOf(r);

/** เปิดหน้าทดลองเปิดซองได้ไหม: dev server หรือ URL มี ?packs */
export function packLabEnabled(): boolean {
  if (import.meta.env?.DEV) return true;
  return typeof location !== 'undefined' && new URLSearchParams(location.search).has('packs');
}

/**
 * บทลุ้นของซอง (เจ้าของโปรเจกต์ 2026-12-20 · ภาพอ้างอิงใช้แค่จังหวะ): สุ่มตอนซื้อ ใช้ร่วมกันทั้งฉากเรียงซองและฉากเปิดซอง
 * ระดับ: 0 ธรรมดา · 1 ทอง (มี M) · 2 รุ้ง (มี X ขึ้นไป)
 * สีที่ใบ้ไม่เกินระดับจริงเสมอ (ไม่หลอกให้หวังแล้วผิดหวัง) แต่ซองดีอาจซ่อนระดับไว้แล้วค่อยเผยกลางเวที
 */
export type PackTier = 0 | 1 | 2;
export type PackShow = {
  tier: PackTier;
  /** ระดับที่เห็นตอนเรียงซอง */
  shown: PackTier;
  /** เผยทีละขั้นกลางเวที (ว่าง = เห็นระดับจริงตั้งแต่แรก) */
  upgrades: PackTier[];
  /** คอร์ 3 เม็ดที่พุ่งมาฝังวงเวท: สีตามระดับ 0 ฟ้า · 1 ทอง · 2 โซลคอร์แดง */
  bolts: PackTier[];
  /** ฉากแทรกภาพการ์ดเด่นของชุด (เฉพาะซองที่มี X ขึ้นไป) */
  cutin: boolean;
};
export function planPackShow(best: PackRarity, rand: () => number): PackShow {
  const rank = rarityRank(best);
  const tier: PackTier = rank >= rarityRank('X') ? 2 : rank >= rarityRank('M') ? 1 : 0;
  const a = rand();
  const shown: PackTier = tier === 2 ? (a < 0.35 ? 0 : a < 0.6 ? 1 : 2) : tier === 1 ? (a < 0.45 ? 0 : 1) : 0;
  const upgrades: PackTier[] = [];
  if (shown < tier) {
    // ธรรมดา → รุ้ง: บางครั้งผ่านทองก่อน (เผยสองขั้น)
    if (tier - shown === 2 && rand() < 0.45) upgrades.push(1);
    upgrades.push(tier);
  }
  const count = 3;
  const bolts: PackTier[] = Array.from({ length: count }, (_, i) => {
    const c = rand();
    // ใบ้หนักขึ้นที่เส้นสุดท้าย
    const hit = i === count - 1 ? 0.6 : 0.2;
    return c < hit ? tier : tier === 2 && c < hit + 0.2 ? 1 : 0;
  });
  return { tier, shown, upgrades, bolts, cutin: tier === 2 && rand() < (best === 'XX' ? 0.85 : 0.5) };
}
