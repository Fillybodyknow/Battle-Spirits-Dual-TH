import type { CardDatabase } from './database';
import { BANLIST, deckName } from './banlist';

/** ฟอยของการ์ดแต่ละใบ: ฟอยขาว หรือ ฟอยรุ้ง (ไม่มี = การ์ดปกติ) */
export type Foil = 'white' | 'rainbow';

export interface DeckEntry {
  cardNo: string;
  count: number;
  /** ฟอยของแต่ละใบตามลำดับ (ยาวไม่เกิน count) เช่น ['rainbow'] = ใบแรกเป็นฟอยรุ้ง ที่เหลือปกติ */
  foils?: (Foil | null)[];
}

export interface DeckRules {
  minCards: number;
  maxCopiesPerName: number;
  /**
   * ประกาศ Banned/Restricted: ชื่อการ์ด → จำนวนสูงสุดที่ใส่ได้ (0 = แบน)
   * เป็นข้อมูลที่แก้ได้ ไม่ฝังในโค้ด (หมวด 5)
   */
  restricted: Record<string, number>;
}

export const DEFAULT_DECK_RULES: DeckRules = {
  minCards: 40,
  maxCopiesPerName: 3,
  // Banlist ปัจจุบัน (banlist.ts) · บังคับทุกโหมด
  restricted: BANLIST.cards,
};

export type DeckError =
  | { code: 'UNKNOWN_CARD'; cardNo: string }
  | { code: 'INVALID_COUNT'; cardNo: string; count: number }
  | { code: 'TOO_FEW_CARDS'; total: number; min: number }
  | { code: 'TOO_MANY_COPIES'; name: string; count: number; max: number }
  | { code: 'RESTRICTED'; name: string; count: number; max: number };

export interface DeckValidation {
  valid: boolean;
  total: number;
  errors: DeckError[];
}

/** ชื่อการ์ดที่ใส่ในเด็คได้กี่ใบก็ได้ (ability unlimitedCopies · คาเมจูจิ แห่งสี่เกราะสวรรค์) */
const unlimitedCache = new WeakMap<CardDatabase, Set<string>>();
/** จำนวนใบสูงสุดของการ์ด unlimitedCopies ที่ระบุเพดาน (บูบูแมน 20 ใบ) · ไม่มีในนี้ = ไม่จำกัด */
const capCache = new WeakMap<CardDatabase, Map<string, number>>();
export function unlimitedCap(db: CardDatabase, name: string): number {
  let map = capCache.get(db);
  if (!map) {
    map = new Map();
    for (const c of db.all()) for (const a of c.abilities) if (a.kind === 'unlimitedCopies' && a.max !== undefined) map.set(deckName(c.name), a.max);
    capCache.set(db, map);
  }
  return map.get(deckName(name)) ?? Infinity;
}

export function unlimitedNames(db: CardDatabase): Set<string> {
  let set = unlimitedCache.get(db);
  if (!set) {
    set = new Set(db.all().filter((c) => c.abilities.some((a) => a.kind === 'unlimitedCopies')).map((c) => deckName(c.name)));
    unlimitedCache.set(db, set);
  }
  return set;
}

/** ตรวจเด็คตามหมวด 5: ขั้นต่ำ 40 ใบ, ชื่อเดียวกันไม่เกิน 3 ใบ, รายการ Banned/Restricted */
export function validateDeck(
  entries: DeckEntry[],
  db: CardDatabase,
  rules: DeckRules = DEFAULT_DECK_RULES,
): DeckValidation {
  const errors: DeckError[] = [];
  const copiesByName = new Map<string, number>();
  let total = 0;

  for (const { cardNo, count } of entries) {
    if (!Number.isInteger(count) || count < 1) {
      errors.push({ code: 'INVALID_COUNT', cardNo, count });
      continue;
    }
    const card = db.find(cardNo);
    if (!card) {
      errors.push({ code: 'UNKNOWN_CARD', cardNo });
      continue;
    }
    total += count;
    // นับตามชื่อ: การ์ดชื่อเดียวกันต่าง cardNo (เช่นพิมพ์ซ้ำ) และใบ REVIVAL กับใบเดิม นับรวมกัน
    const name = deckName(card.name);
    copiesByName.set(name, (copiesByName.get(name) ?? 0) + count);
  }

  if (total < rules.minCards) {
    errors.push({ code: 'TOO_FEW_CARDS', total, min: rules.minCards });
  }
  for (const [name, count] of copiesByName) {
    const restrictedMax = rules.restricted[name];
    if (restrictedMax !== undefined && count > restrictedMax) {
      errors.push({ code: 'RESTRICTED', name, count, max: restrictedMax });
    } else if (unlimitedNames(db).has(name) ? count > unlimitedCap(db, name) : count > rules.maxCopiesPerName) {
      errors.push({ code: 'TOO_MANY_COPIES', name, count, max: unlimitedNames(db).has(name) ? unlimitedCap(db, name) : rules.maxCopiesPerName });
    }
  }

  return { valid: errors.length === 0, total, errors };
}

/** แปลง DeckEntry[] เป็นรายการ cardNo ทีละใบ (ใช้ส่งเข้า engine) */
export function expandDeck(entries: DeckEntry[]): string[] {
  return entries.flatMap(({ cardNo, count }) => Array<string>(count).fill(cardNo));
}

/**
 * แบบเดียวกับ expandDeck แต่ใบที่เป็นฟอยมีป้ายต่อท้าย ("BS39-X01~r") · createGame แยกป้ายออกเก็บที่ CardInstance.foil (หน้าตาอย่างเดียว)
 * จำนวนและลำดับเท่ากับ expandDeck ทุกใบ = การสับเหมือนกันไม่ว่าจะมีฟอยหรือไม่
 */
export function expandFoilDeck(entries: readonly DeckEntry[]): string[] {
  return entries.flatMap(({ cardNo, count, foils }) =>
    Array.from({ length: count }, (_, i) => (foils?.[i] === 'rainbow' ? `${cardNo}~r` : foils?.[i] === 'white' ? `${cardNo}~w` : cardNo)),
  );
}

/** แยกรหัสการ์ดกับฟอยจากรายการของ expandFoilDeck */
export function splitFoil(token: string): { cardNo: string; foil?: Foil } {
  const i = token.indexOf('~');
  if (i < 0) return { cardNo: token };
  return { cardNo: token.slice(0, i), foil: token.slice(i + 1) === 'r' ? 'rainbow' : 'white' };
}
