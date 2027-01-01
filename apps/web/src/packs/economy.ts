/**
 * ระบบซอง/คอลเลกชัน: กติกาและตัวเลขทั้งหมด (ใช้ร่วมกันหน้าเว็บ + เซิร์ฟเวอร์ apps/server/src/packs.ts · ฟังก์ชันล้วน)
 * เจ้าของโปรเจกต์เลือก 2027-01-01: Casual + Ranked ต้องใช้การ์ดที่มี · ห้องดวลเจ้าของห้องเลือก · บอท / SOLO ใช้ได้ทุกใบ
 * ไม่ขายด้วยเงินจริงเด็ดขาด (ลิขสิทธิ์ + การพนัน) · แก้ตัวเลขแล้วรัน `node scripts/pack-economy.ts` ดูว่ากี่วันได้เด็ค
 */
import { rarityOf, type DeckEntry, type Foil } from '@bs/cards';
import type { Daily, Login, Weekly } from './missions';
import { DEFAULT_RATES, type PackRates } from './packLogic';

/** จำนวนที่มี [ทั้งหมด, ฟอยขาว, ฟอยรุ้ง] (ฟอยนับรวมอยู่ในทั้งหมดแล้ว) */
export type Owned = readonly [n: number, white: number, rainbow: number];
export type Collection = Record<string, Owned>;
export const NONE: Owned = [0, 0, 0];

/** ใช้ได้ต่อรหัสการ์ด (ลิมิตในเด็ค) = สร้างเพิ่มได้ถึงเท่านี้ · เปิดซองได้เกินนี้ก็เก็บไว้ · การ์ดที่ใส่เด็คได้ไม่จำกัด (บูบูแมน) มีครบเท่านี้ = ใส่ได้ไม่จำกัด */
export const MAX_COPIES = 3;

export const PACK_PRICE = 100;
export const STRUCTURE_PRICE = 500;
export const RATES: PackRates = DEFAULT_RATES;
/** ผงแยกตามระดับการ์ด (เจ้าของโปรเจกต์กำหนด 2027-01-01) เรียงจากต่ำไปสูง */
export const LEVELS = ['C', 'U', 'R', 'M', 'X', 'XX'] as const;
export type Level = (typeof LEVELS)[number];
export type Dust = Record<Level, number>;
export type Finish = 'plain' | Foil;
/** สร้าง 1 ใบ = ผงระดับเดียวกับการ์ด (มีโอกาสได้ฟอยเท่ากับเปิดซอง) */
export const CRAFT = 300;
/** ย่อย 1 ใบ ได้ผงระดับเดียวกับการ์ด */
export const BACK: Record<Finish, number> = { plain: 100, white: 150, rainbow: 300 };
/** อัปเกรดผง: ระดับล่างเท่านี้ → ระดับถัดไป 1 */
export const UPGRADE = 5;
/** ระดับผงของการ์ด · โปรโม (P) / ไม่มีระดับพิมพ์บนการ์ด ใช้ผง R (ไม่อยู่ในซอง) */
export const dustKey = (rarity: string | undefined): Level => {
  const code = rarityOf(rarity)?.code ?? 'P';
  return LEVELS.find((l) => l === code) ?? (code === 'P' ? 'R' : 'XX');
};
export const noDust = (): Dust => ({ C: 0, U: 0, R: 0, M: 0, X: 0, XX: 0 });
export const nextLevel = (l: Level): Level | undefined => LEVELS[LEVELS.indexOf(l) + 1];

/** ของต้อนรับ (นอกจาก Starter Deck 01–04) */
export const WELCOME: { coins: number; dust: Dust; tickets: number } = { coins: 0, dust: { C: 1500, U: 900, R: 600, M: 300, X: 300, XX: 0 }, tickets: 30 };

/** เหรียญต่อเกมที่เซิร์ฟเวอร์ตัดสินผล */
export const GAME_COINS = { ranked: { win: 120, lose: 50 }, casual: { win: 100, lose: 40 }, duel: { win: 40, lose: 20 } };
/** จบก่อนเทิร์นนี้ = ไม่ได้ทั้งสองฝ่าย (กันยอมแพ้รัว ๆ) */
export const MIN_TURN = 3;
/** เพดานต่อวัน: ออนไลน์จับคู่ / ห้องดวล + บอท (ปั่นเองได้ จึงน้อยกว่า) */
export const DAILY_CAP = { online: 1500, side: 300 };
export const botCoins = (won: boolean, stars: number): number => {
  const s = Math.max(1, Math.min(6, Math.floor(stars) || 1));
  return won ? 15 + 5 * s : 5 + s;
};

/** รวมฟอยของรายการเด็คเป็นจำนวน */
export function tally(entries: readonly DeckEntry[]): Collection {
  const out: Record<string, [number, number, number]> = {};
  for (const e of entries) {
    const o = (out[e.cardNo] ??= [0, 0, 0]);
    o[0] += e.count;
    for (const f of (e.foils ?? []).slice(0, e.count)) if (f) o[f === 'white' ? 1 : 2] += 1;
  }
  return out;
}

/** ได้การ์ดหนึ่งใบ · มีเกิน 3 ก็เก็บไว้ (เจ้าของโปรเจกต์ 2027-01-01: ไม่ย่อยให้เอง ผู้เล่นเลือกย่อยเอง) */
export const addCard = ([n, w, r]: Owned, foil?: Foil): Owned => [n + 1, w + (foil === 'white' ? 1 : 0), r + (foil === 'rainbow' ? 1 : 0)];
/** ใบธรรมดาที่เกิน 3 (ปุ่มย่อยรวดเดียว · ไม่แตะใบฟอย) */
export const extras = (col: Collection): { cardNo: string; n: number }[] =>
  Object.entries(col).flatMap(([cardNo, o]) => {
    const n = Math.min(o[0] - MAX_COPIES, ownedFinish(o, 'plain'));
    return n > 0 ? [{ cardNo, n }] : [];
  });
/** จำนวนที่มีของแบบนั้น */
export const ownedFinish = ([n, w, r]: Owned, f: Finish): number => (f === 'white' ? w : f === 'rainbow' ? r : n - w - r);
/** เอาออก 1 ใบตามแบบที่เลือก (ไม่มีแบบนั้น = null) */
export const dropCard = (o: Owned, f: Finish): Owned | null => (ownedFinish(o, f) < 1 ? null : [o[0] - 1, o[1] - (f === 'white' ? 1 : 0), o[2] - (f === 'rainbow' ? 1 : 0)]);

/** การ์ดที่ยังขาดของเด็ค */
export function missing(col: Collection, entries: readonly DeckEntry[]): { cardNo: string; n: number }[] {
  return Object.entries(tally(entries)).flatMap(([cardNo, [need]]) => {
    const n = Math.min(need, MAX_COPIES) - (col[cardNo]?.[0] ?? 0);
    return n > 0 ? [{ cardNo, n }] : [];
  });
}

/** เด็คที่คู่แข่งเห็น: ฟอยเกินจำนวนที่มีจริง = แสดงเป็นใบธรรมดา */
export function realFoils(col: Collection, entries: readonly DeckEntry[]): DeckEntry[] {
  const used: Record<string, [number, number]> = {};
  return entries.map(({ foils, ...e }) => {
    if (!foils?.length) return e;
    const [, w, r] = col[e.cardNo] ?? NONE;
    const u = (used[e.cardNo] ??= [0, 0]);
    const kept = foils.map((f) => (f === 'white' && u[0] < w ? (u[0]++, f) : f === 'rainbow' && u[1] < r ? (u[1]++, f) : null));
    return kept.some(Boolean) ? { ...e, foils: kept } : e;
  });
}

/** สิ่งที่เซิร์ฟเวอร์ตอบทุกครั้ง */
export interface Wallet {
  coins: number;
  dust: Dust;
  /** ซองฟรีที่เหลือ */
  tickets: number;
  /** จำนวนซองที่ไม่ได้ X ขึ้นไปติดกันต่อชุด */
  pity: Record<string, number>;
  daily: Daily;
  weekly: Weekly;
  login: Login;
  /** Structure Deck ที่ซื้อแล้ว */
  bought: string[];
}
