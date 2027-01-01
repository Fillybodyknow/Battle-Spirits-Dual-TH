/**
 * มุมมองของผู้เล่นแต่ละคนสำหรับเซิร์ฟเวอร์ห้องเกม: ส่งเฉพาะสิ่งที่คนนั้นมองเห็นได้จริง
 *  - เด็คทุกกอง + มือ/เบิร์สของคู่แข่ง: รหัสการ์ดถูกแทนด้วยการ์ดคว่ำ (CLONE_CARD_NO แบบเดียวกับ botView)
 *  - เด็คเรียงตาม id (ไม่บอกลำดับจริง: การ์ดที่เคยเห็นแล้วสับกลับเข้าเด็คจะได้ตามหาไม่ได้)
 *  - rng ถูกตัดออก (เดาการสับ/สุ่มไม่ได้)
 *  - ชื่อการ์ดในมือคู่แข่งที่โผล่ในข้อความตัวเลือกถูกปิด
 * การ์ดที่เปิดให้เห็นแล้วและยังอยู่ในมือ = ยังเห็นต่อ (known: เซิร์ฟเวอร์เก็บต่อผู้ชม)
 */
import { CLONE_CARD_NO, type CardDatabase } from '@bs/cards';
import { allZones } from './seats';
import type { CardInstance, GameEvent, GameState, PendingChoice, PlayerId } from './types';

/** ผู้ชม = ฝั่งของผู้เล่น (2VS2: ทั้งทีมเห็นมือกันได้) · null = ผู้ชมการดวล (ไม่เห็นมือใครเลย) */
export type Viewer = PlayerId | null;

const SIDES = ['p1', 'p2'] as const;
const HIDDEN_NAME = 'การ์ดที่ยังไม่เปิดเผย';

/** การ์ดที่ผู้ชมมองไม่เห็นตามโซน (ยังไม่หักใบที่เคยเปิดให้เห็น) */
function hiddenByZone(s: GameState, viewer: Viewer): { deck: Set<string>; hand: Set<string>; burst: Set<string> } {
  const out = { deck: new Set<string>(), hand: new Set<string>(), burst: new Set<string>() };
  const shown = new Set(s.shownCards ?? []);
  for (const p of SIDES) {
    for (const z of allZones(s, p)) {
      z.deck.forEach((id) => out.deck.add(id));
      if (p === viewer) continue;
      z.hand.forEach((id) => !shown.has(id) && out.hand.add(id));
      if (z.burst) out.burst.add(z.burst);
    }
  }
  return out;
}

/** การ์ดที่ผู้เลือกเห็นหน้าได้จากคำถามที่ถามเขาอยู่ (ค้นเด็ค / ดูมือคู่แข่ง · เลือกแบบคว่ำหน้า = ไม่เห็น) */
function seenByChoice(c: PendingChoice | null, viewer: Viewer): string[] {
  if (!c || c.player !== viewer) return [];
  if (c.kind === 'card') return c.blind ? [] : [...c.candidates, ...(c.revealed ?? [])];
  if (c.kind === 'multiSummon') return [...c.revealed, ...c.candidates];
  if (c.kind === 'arrange') return c.cardIds;
  if (c.kind === 'multiCard') return c.candidates;
  if (c.kind === 'placeCores') return [c.cardId];
  return [];
}

/**
 * การ์ดในโซนปิดที่ผู้ชมรู้หน้าแล้ว หลัง action หนึ่งครั้ง
 *  - เพิ่งถูกเปิด (cardsRevealed / cardShown) หรือเพิ่งถูกใช้จากมือ (accelUsed / effectResolving) = รู้ · มาจากที่เปิดเผย (สนาม/แทรช) เข้ามือ = รู้ · รู้อยู่แล้วและยังอยู่ในมือ = รู้ต่อ
 *  - เซ็ทเบิร์สจากมือ = ไม่รู้ว่าใบไหน · อยู่ในเด็ค = รู้เฉพาะตอนที่เปิดอยู่
 */
export function knownAfter(prev: GameState | null, known: readonly string[], next: GameState, events: readonly GameEvent[], viewer: Viewer): string[] {
  const now = hiddenByZone(next, viewer);
  const pub = new Set<string>();
  for (const e of events) {
    if (e.type === 'cardsRevealed') e.cardIds.forEach((id) => pub.add(id));
    // ใช้จากมือโดยการ์ดยังอยู่ในมือ (Accel / เอฟเฟกต์จากมือ): engine ประกาศเมื่อเลือกใช้จริงแล้วเท่านั้น = เปิดเผย
    else if (e.type === 'cardShown' || e.type === 'accelUsed' || e.type === 'effectResolving') pub.add(e.cardId);
  }
  const was = prev ? hiddenByZone(prev, viewer) : null;
  const knew = new Set(known);
  const visibleBefore = (id: string) => !!was && !!prev!.cards[id] && ((!was.deck.has(id) && !was.hand.has(id) && !was.burst.has(id)) || knew.has(id));
  const out: string[] = [];
  for (const id of now.hand) if (pub.has(id) || visibleBefore(id)) out.push(id);
  for (const id of now.burst) if (pub.has(id) || (visibleBefore(id) && !was!.hand.has(id))) out.push(id);
  for (const id of now.deck) if (pub.has(id)) out.push(id);
  return out;
}

/** การ์ดที่ผู้ชมมองไม่เห็นจริง ๆ ตอนนี้ */
function hiddenNow(s: GameState, viewer: Viewer, known: readonly string[]): Set<string> {
  const z = hiddenByZone(s, viewer);
  const hidden = new Set([...z.deck, ...z.hand, ...z.burst]);
  for (const id of known) hidden.delete(id);
  for (const id of seenByChoice(s.choice, viewer)) hidden.delete(id);
  return hidden;
}

/** ปิดชื่อการ์ดในมือ/เบิร์สของคู่แข่งในข้อความ (ชื่อที่ผู้ชมเห็นอยู่แล้วจากใบอื่นไม่ต้องปิด) */
function scrubber(s: GameState, db: CardDatabase, viewer: Viewer, hidden: Set<string>): <T>(v: T) => T {
  const names = new Set<string>();
  for (const p of SIDES) {
    if (p === viewer) continue;
    for (const z of allZones(s, p)) for (const id of [...z.hand, ...(z.burst ? [z.burst] : [])]) if (hidden.has(id)) names.add(db.get(s.cards[id]!.cardNo).name);
  }
  if (names.size) for (const c of Object.values(s.cards)) if (!hidden.has(c.id)) names.delete(db.get(c.cardNo).name);
  const list = [...names].sort((a, b) => b.length - a.length);
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') return list.reduce((t, n) => t.split(n).join(HIDDEN_NAME), v);
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  return (v) => (list.length ? (walk(v) as typeof v) : v);
}

/** state ที่ส่งให้ผู้ชมคนนี้ (log ว่าง: ส่งแยกด้วย redactEvents) · ไม่แก้ state เดิม */
export function redactState(s: GameState, db: CardDatabase, viewer: Viewer, known: readonly string[]): GameState {
  const hidden = hiddenNow(s, viewer, known);
  const scrub = scrubber(s, db, viewer, hidden);
  const cards: Record<string, CardInstance> = {};
  for (const [id, card] of Object.entries(s.cards)) {
    let c = card;
    if (hidden.has(id)) {
      c = { ...card, cardNo: CLONE_CARD_NO };
      delete c.realCardNo;
      delete c.foil;
    } else if (card.realCardNo && card.owner !== viewer) {
      c = { ...card };
      delete c.realCardNo;
      delete c.foil;
    }
    cards[id] = c;
  }
  const players = { ...s.players };
  for (const p of SIDES) {
    const pl = players[p];
    players[p] = { ...pl, deck: [...pl.deck].sort(), ...(pl.partner ? { partner: { ...pl.partner, deck: [...pl.partner.deck].sort() } } : {}) };
  }
  let choice = s.choice;
  if (choice && choice.player !== viewer) {
    // คำถามของคนอื่น: ค่าต่อใบ (คอสต์/BP) ของการ์ดที่มองไม่เห็นบอกใบ้ได้ว่าเป็นการ์ดอะไร
    if (choice.kind === 'multiCard' && choice.budget) choice = { ...choice, budget: { ...choice.budget, values: Object.fromEntries(Object.entries(choice.budget.values).filter(([id]) => !hidden.has(id))) } };
    choice = scrub(choice);
  }
  return { ...s, rng: 0, log: [], cards, players, choice, queue: scrub(s.queue), ...(s.declaredBursts ? { declaredBursts: scrub(s.declaredBursts) } : {}) };
}

/** event ที่ส่งให้ผู้ชม: มีแต่ id การ์ด (หน้าการ์ดดูจาก state ที่ปิดแล้ว) เหลือข้อความตัวเลือกที่ต้องปิดชื่อ */
export function redactEvents(events: readonly GameEvent[], s: GameState, db: CardDatabase, viewer: Viewer, known: readonly string[]): GameEvent[] {
  if (!events.some((e) => e.type === 'optionChosen')) return [...events];
  const scrub = scrubber(s, db, viewer, hiddenNow(s, viewer, known));
  return events.map((e) => (e.type === 'optionChosen' && e.player !== viewer ? scrub(e) : e));
}
