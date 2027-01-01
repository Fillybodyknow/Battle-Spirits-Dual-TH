/**
 * ทดลองเปิดซองการ์ด (เฉพาะทดสอบ · เจ้าของโปรเจกต์กำหนด 2026-12-19: เห็นเฉพาะ dev server + ลิงก์ซ่อน `?packs=1`)
 * ซอง = กล่องตามรหัสที่พิมพ์บนการ์ด (BS31, BSC23 … · เจ้าของโปรเจกต์ 2026-12-19 "จัดตามกล่อง") ไม่ใช่ "ชุด:" ในเกม
 *   เฉพาะกล่องบูสเตอร์ BS / คอลเลกชัน BSC ที่มีการ์ดในเกมตั้งแต่ MIN_BOX_CARDS ใบ · Starter Deck (SD) / โปรโม (P, PX, CP, LM, PB) ไม่อยู่ในซอง
 * ฟังก์ชันล้วน: ไม่แตะ engine / บัญชี / เด็ค · สุ่มด้วยตัวสุ่มที่ส่งเข้ามา (หน้าเว็บใช้ crypto · เทสต์ใช้ seed)
 *
 * ซองจริงในหน้าทดลอง = `openMixedPack` (เจ้าของโปรเจกต์ 2026-12-19): 10 ใบ = 5 ใบจากชุดที่เลือก + 5 ใบจากทุกชุดรวมกัน (เคยเป็น 8 · เจ้าของโปรเจกต์เปลี่ยนเป็น 10 เมื่อ 2027-01-01) (แต่ละส่วนใช้โครงด้านล่าง)
 * อัตราออก (เจ้าของโปรเจกต์ส่งภาพอ้างอิง 2027-01-01): ทุกใบสุ่มระดับเองทีละใบตาม `base` · ใบสุดท้ายของส่วน Box = ใบการันตี Rare ขึ้นไป ตาม `last`
 * ชุดที่ไม่มีระดับนั้น = เลื่อนไประดับใกล้สุดที่มี (ต่ำกว่าก่อน แล้วสูงกว่า) · ในซองเดียวไม่ซ้ำใบ (ถ้าใบพอ)
 * ประกัน: ไม่ได้ X ขึ้นไปติดกัน `pity - 1` ซอง → ใบการันตีของซองที่ `pity` เป็น X ขึ้นไปแน่ (นับแยกต่อชุด)
 */
import { rarityOf } from '@bs/cards';

export type PackRarity = 'C' | 'U' | 'R' | 'M' | 'X' | 'XX';
export const PACK_RARITIES: readonly PackRarity[] = ['C', 'U', 'R', 'M', 'X', 'XX'];
export type TopRarity = 'R' | 'M' | 'X' | 'XX';
export type Foil = 'white' | 'rainbow';

export type PackRates = {
  /** จำนวนใบต่อส่วน (Box / ทุกชุด) */
  size: number;
  /** อัตราของใบทั่วไปทุกใบ (เปอร์เซ็นต์ · รวมไม่ต้องเท่า 100 = ปรับสัดส่วนให้เอง) */
  base: Record<PackRarity, number>;
  /** อัตราของใบการันตี Rare ขึ้นไป (ซองละ 1 ใบ จาก Box ที่เลือก) */
  last: Record<TopRarity, number>;
  /** โอกาสเป็นฟอยต่อใบ (เปอร์เซ็นต์) */
  foilWhite: number;
  foilRainbow: number;
  /** ประกัน X ขึ้นไปทุก N ซอง (0 = ปิด) */
  pity: number;
};

export const DEFAULT_RATES: PackRates = {
  size: 5,
  base: { C: 61.6, U: 22.6, R: 9.25, M: 3.75, X: 2.55, XX: 0.25 },
  last: { R: 81.5, M: 14.25, X: 3.9, XX: 0.35 },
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
  /** top = ใบการันตี Rare ขึ้นไป */
  slot: 'base' | 'top';
  /** ใบการันตีที่เป็น X ขึ้นไปเพราะประกันครบ */
  pity?: true;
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

/**
 * อัตราจริงของกองนี้ (รวมเป็น 100 · ระดับที่ไม่มีถูกย้ายไประดับใกล้สุดแล้ว) · min = ระดับต่ำสุดที่การันตี
 * ใช้ทั้งตอนสุ่มและตอนแสดงหน้าอัตราออก = ตัวเลขที่ผู้เล่นเห็นตรงกับที่สุ่มเสมอ
 */
export function realOdds(pool: PackPool, odds: Partial<Record<PackRarity, number>>, min: PackRarity = 'C'): { rarity: PackRarity; pct: number }[] {
  const from = PACK_RARITIES.slice(PACK_RARITIES.indexOf(min));
  const sum = from.reduce((n, k) => n + Math.max(0, odds[k] || 0), 0);
  const out = new Map<PackRarity, number>();
  for (const k of from) {
    const pct = sum > 0 ? (Math.max(0, odds[k] || 0) / sum) * 100 : k === min ? 100 : 0;
    const r = pct > 0 ? (nearest(pool, k, min) ?? nearest(pool, k)) : null;
    if (r) out.set(r, (out.get(r) ?? 0) + pct);
  }
  return PACK_RARITIES.filter((r) => out.has(r)).map((rarity) => ({ rarity, pct: out.get(rarity)! }));
}

function rollOdds(odds: { rarity: PackRarity; pct: number }[], rand: () => number): PackRarity | null {
  let x = rand() * 100;
  for (const o of odds) if ((x -= o.pct) < 0) return o.rarity;
  return odds.at(-1)?.rarity ?? null;
}

function pickFrom(list: readonly string[], used: Set<string>, rand: () => number): string {
  const fresh = list.filter((c) => !used.has(c));
  const from = fresh.length ? fresh : list;
  return from[Math.floor(rand() * from.length)]!;
}

export function rollFoil(rates: PackRates, rand: () => number): Foil | undefined {
  const x = rand() * 100;
  if (x < rates.foilRainbow) return 'rainbow';
  if (x < rates.foilRainbow + rates.foilWhite) return 'white';
  return undefined;
}

export type PityState = Record<string, number>;

export const isTopX = (r: PackRarity): boolean => r === 'X' || r === 'XX';

/** สุ่ม size ใบจากกองเดียว · sure = ใบสุดท้ายการันตี (R = Rare ขึ้นไป · X = ประกันครบ) */
export function openPack(pool: PackPool, rates: PackRates, rand: () => number, sure?: 'R' | 'X', exclude?: ReadonlySet<string>): PulledCard[] {
  const size = Math.max(1, Math.floor(rates.size));
  const used = new Set<string>(exclude);
  const base = realOdds(pool, rates.base);
  const last = sure && realOdds(pool, rates.last, sure);
  const out: PulledCard[] = [];
  for (let i = 0; i < size; i++) {
    const top = last && i === size - 1;
    const rarity = rollOdds(top ? last : base, rand);
    if (!rarity) break;
    const cardNo = pickFrom(pool.byRarity[rarity], used, rand);
    used.add(cardNo);
    const foil = rollFoil(rates, rand);
    out.push({ cardNo, rarity, slot: top ? 'top' : 'base', ...(foil ? { foil } : {}) });
  }
  return out;
}

export type MixedCard = PulledCard & { src: 'set' | 'all' };

/**
 * ซอง 10 ใบ (ส่วนละ size): ส่วนแรกจากชุดที่เลือก (มีใบการันตี) + ส่วนหลังจากทุกชุดรวมกัน (ไม่ซ้ำใบกับส่วนแรก)
 * pity = จำนวนซองที่ไม่ได้ X ขึ้นไปติดกันต่อชุด (แก้ค่าใน object ที่ส่งมา) · ได้ X ขึ้นไปใบไหนในซองก็นับใหม่
 * แต่ละส่วนเรียงระดับต่ำ → สูง (หงายใบหายากสุดท้าย)
 */
export function openMixedPack(pool: PackPool, all: PackPool, rates: PackRates, rand: () => number, pity: PityState = {}): MixedCard[] {
  const miss = pity[pool.set] ?? 0;
  const hasX = pool.byRarity.X.length + pool.byRarity.XX.length > 0;
  const due = hasX && rates.pity > 0 && miss + 1 >= rates.pity;
  const up = (a: PulledCard, b: PulledCard) => rarityRank(a.rarity) - rarityRank(b.rarity);
  const a = openPack(pool, rates, rand, due ? 'X' : 'R')
    .map((c): PulledCard => (due && c.slot === 'top' ? { ...c, pity: true } : c))
    .sort(up);
  const b = openPack(all, rates, rand, undefined, new Set(a.map((c) => c.cardNo))).sort(up);
  pity[pool.set] = [...a, ...b].some((c) => isTopX(c.rarity)) ? 0 : miss + 1;
  return [...a.map((c): MixedCard => ({ ...c, src: 'set' })), ...b.map((c): MixedCard => ({ ...c, src: 'all' }))];
}

/** ตัวสุ่มจาก crypto (หน้าเว็บ) */
export function cryptoRand(): number {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0]! / 2 ** 32;
}

/** อันดับระดับ (ใช้เรียงสรุป: หายากก่อน) */
export const rarityRank = (r: PackRarity): number => PACK_RARITIES.indexOf(r);

/**
 * บทลุ้นของซอง (เจ้าของโปรเจกต์ 2026-12-20 · ภาพอ้างอิงใช้แค่จังหวะ): สุ่มตอนซื้อ ใช้ร่วมกันทั้งฉากเรียงซองและฉากเปิดซอง
 * ระดับ: 0 ธรรมดา · 1 ทอง (มี M) · 2 รุ้ง (มี X ขึ้นไป)
 * สีที่ใบ้ไม่เกินระดับจริงเสมอ (ไม่หลอกให้หวังแล้วผิดหวัง) แต่ซองดีอาจซ่อนระดับไว้แล้วค่อยเผยกลางเวที
 * sure = ซองที่ประกันครบ: เห็นระดับจริงตั้งแต่แรก ไม่ซ่อน (เจ้าของโปรเจกต์ 2027-01-01)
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
export function planPackShow(best: PackRarity, rand: () => number, sure = false): PackShow {
  const rank = rarityRank(best);
  const tier: PackTier = rank >= rarityRank('X') ? 2 : rank >= rarityRank('M') ? 1 : 0;
  const a = rand();
  const shown: PackTier = sure ? tier : tier === 2 ? (a < 0.35 ? 0 : a < 0.6 ? 1 : 2) : tier === 1 ? (a < 0.45 ? 0 : 1) : 0;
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
