import { cardLevel, coreLocked, currentBp, isSpiritCard, levelCostBoost, levelDef, locateCore, type CoreTarget, type GameState } from '@bs/engine';
import type { CardDatabase } from '@bs/cards';

/**
 * ปรับ Lv ของการ์ดบนสนามโดยไม่ต้องลากคอร์ (เมนู LevelMenu · จอสัมผัส)
 * ฟังก์ชันล้วน: คืนรายการย้ายคอร์ให้ store จัดเป็นภาพร่าง (ยืนยัน/ยกเลิกเหมือนการลาก)
 */
export interface CoreMove {
  coreId: string;
  to: CoreTarget;
}

/** คอร์ที่ต้องมีของแต่ละเลเวล (รวมคอสต์เลเวลที่ถูกเพิ่ม/ลดด้วยเอฟเฟกต์) */
export function levelNeeds(s: GameState, db: CardDatabase, cardId: string): { level: number; need: number }[] {
  const boost = levelCostBoost(s, db, cardId);
  return levelDef(s, db, cardId).levels.map((l) => ({ level: l.level, need: Math.max(0, l.cores + boost) }));
}

/** คอร์น้อยสุดที่ไม่สูญสลาย */
export const minNeed = (s: GameState, db: CardDatabase, cardId: string): number => levelNeeds(s, db, cardId)[0]?.need ?? 0;

const RESERVE: CoreTarget = { area: 'reserve' };
const isSoul = (s: GameState, id: string) => !!s.cores[id]?.isSoul;
/** คอร์ธรรมดาในรีเสิร์ฟของเจ้าของการ์ด */
const spare = (s: GameState, cardId: string) => {
  const owner = s.cards[cardId]!.owner;
  return s.players[owner].reserve.filter((id) => !isSoul(s, id) && s.cores[id]!.owner === owner);
};

/** ทำให้การ์ดมีคอร์ n เม็ด (คอร์ธรรมดากับรีเสิร์ฟเท่านั้น โซลคอร์ไม่ขยับ) · ทำไม่ได้ = null */
export function setCoresMoves(s: GameState, db: CardDatabase, cardId: string, n: number): CoreMove[] | null {
  const cores = s.cards[cardId]!.cores;
  if (n < minNeed(s, db, cardId)) return null;
  if (n > cores.length) {
    const from = spare(s, cardId);
    const more = n - cores.length;
    if (from.length < more || coreLocked(s, db, cardId)) return null;
    return from.slice(0, more).map((coreId) => ({ coreId, to: { cardId } }));
  }
  const normal = cores.filter((id) => !isSoul(s, id));
  const less = cores.length - n;
  if (normal.length < less) return null;
  return normal.slice(normal.length - less).map((coreId) => ({ coreId, to: RESERVE }));
}

/** วาง/เอาโซลคอร์ออก: การ์ดที่จะเหลือคอร์ไม่พอ Lv1 ได้คอร์ธรรมดาจากรีเสิร์ฟแทน · ทำไม่ได้ = null */
export function soulMoves(s: GameState, db: CardDatabase, cardId: string): { on: boolean; moves: CoreMove[] | null } {
  const card = s.cards[cardId]!;
  const mine = card.cores.find((id) => isSoul(s, id));
  /** คอร์มาเติมการ์ดที่เสียโซลคอร์ (ไม่ต้องเติม = []) · เติมไม่ได้ = null */
  const refill = (id: string): CoreMove[] | null => {
    if (s.cards[id]!.cores.length - 1 >= minNeed(s, db, id)) return [];
    const extra = spare(s, cardId)[0];
    return extra && !coreLocked(s, db, id) ? [{ coreId: extra, to: { cardId: id } }] : null;
  };
  if (mine) {
    const fill = refill(cardId);
    return { on: true, moves: fill && [...fill, { coreId: mine, to: RESERVE }] };
  }
  if (coreLocked(s, db, cardId)) return { on: false, moves: null };
  const p = s.players[card.owner];
  const free = p.reserve.find((id) => isSoul(s, id));
  if (free) return { on: false, moves: [{ coreId: free, to: { cardId } }] };
  // อยู่บนการ์ดอื่นของเรา (2VS2: ของที่นั่งเดียวกัน)
  const host = p.field.find((id) => (s.cards[id]!.seat ?? 0) === (card.seat ?? 0) && s.cards[id]!.cores.some((c) => isSoul(s, c)));
  if (!host) return { on: false, moves: null };
  const soul = s.cards[host]!.cores.find((c) => isSoul(s, c))!;
  const fill = refill(host);
  return { on: false, moves: fill && [...fill, { coreId: soul, to: { cardId } }] };
}

/** BP / Lv หลังย้าย (คำนวณให้ดูบนปุ่ม · ไม่แก้ state เดิม) */
export function previewMoves(s: GameState, db: CardDatabase, cardId: string, moves: CoreMove[]): { level: number; bp?: number } {
  const cards = { ...s.cards };
  const owner = s.cards[cardId]!.owner;
  let reserve = s.players[owner].reserve;
  for (const { coreId, to } of moves) {
    const from = locateCore(s, coreId);
    if (from?.area === 'card') cards[from.cardId] = { ...cards[from.cardId]!, cores: cards[from.cardId]!.cores.filter((c) => c !== coreId) };
    else reserve = reserve.filter((c) => c !== coreId);
    if ('cardId' in to) cards[to.cardId] = { ...cards[to.cardId]!, cores: [...cards[to.cardId]!.cores, coreId] };
    else reserve = [...reserve, coreId];
  }
  const next: GameState = { ...s, cards, players: { ...s.players, [owner]: { ...s.players[owner], reserve } } };
  const level = cardLevel(next, db, cardId);
  return isSpiritCard(next, db, cardId) ? { level, bp: currentBp(next, db, cardId) } : { level };
}
