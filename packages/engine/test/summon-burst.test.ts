import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import { applyAction, createGame, type GameEvent, type GameState } from '../src';
import { payableCost } from '../src/rules';

/** เบิร์ส "หลังจาก [เมื่อสปิริต/เบรฟนี้ถูกอัญเชิญ] ของคู่แข่งทำงาน" (คุจาคุเมียวโอ) · กติกา 06 Q7 / กฎทางการ 9-1-2 + Q411 */
const db = loadAllCards();
const no = (n: string) => db.all().find((c) => c.name === n)!.cardNo;
const KUJAKU = no('คุจาคุเมียวโอ');
const HINOKO = no('มังกรไฟน้อย ฮิโนโกะ'); // เมื่อถูกอัญเชิญ: "สามารถ" เปิด 4 ใบ หาอัลติเมท

/** p2 เซ็ทคุจาคุ · p1 อัญเชิญฮิโนโกะ แล้วเลือกใช้ / ไม่ใช้เอฟเฟกต์ → คืนว่า p2 ได้ถามเปิดเบิร์สไหม */
function summonAndAsk(use: boolean): boolean {
  const deck = Array<string>(40).fill(no('มุฉะดาริว'));
  const s = createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 12 } }).state;
  const mk = (id: string, p: 'p1' | 'p2', cardNo: string) => (s.cards[id] = { id, cardNo, owner: p, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] });
  mk('K', 'p2', KUJAKU);
  s.players.p2.burst = 'K';
  mk('S', 'p1', HINOKO);
  s.players.p1.hand.push('S');
  const cost = payableCost(s, db, 'p1', db.get(HINOKO));
  const r = applyAction(s, { type: 'summon', player: 'p1', cardId: 'S', payment: s.players.p1.reserve.slice(0, cost), placement: s.players.p1.reserve.slice(cost, cost + 1) }, db);
  if (!r.ok) throw new Error(r.error.code);
  let x: GameState = r.state;
  for (let i = 0; i < 10 && x.choice; i++) {
    const c = x.choice;
    if (c.player === 'p2') return c.kind === 'option' && c.options.includes('เปิด Burst');
    const pick = c.kind === 'option' ? (use ? 0 : c.options.length - 1) : c.kind === 'card' ? c.candidates[0]! : 0;
    const rr = applyAction(x, { type: 'choose', player: c.player, pick }, db);
    if (!rr.ok) throw new Error(rr.error.code);
    x = rr.state;
  }
  return false;
}

describe('คุจาคุเมียวโอ: หลังจาก [เมื่อสปิริตนี้ถูกอัญเชิญ] ของคู่แข่งทำงาน', () => {
  it('คู่แข่งเลือกใช้เอฟเฟกต์ "สามารถ" → ถามเปิดเบิร์ส', () => {
    expect(summonAndAsk(true)).toBe(true);
  });
  it('คู่แข่งเลือก "ไม่ใช้" → เอฟเฟกต์ไม่ได้ทำงาน = เปิดเบิร์สไม่ได้', () => {
    expect(summonAndAsk(false)).toBe(false);
  });
});

describe('เอฟเฟกต์ "สามารถ…" ตอนอัญเชิญ: ประกาศทำงาน (แอนิเมชัน) หลังเลือกใช้เท่านั้น (กฎ 9-1-2)', () => {
  function resolving(use: boolean): { before: boolean; after: boolean } {
    const deck = Array<string>(40).fill(no('มุฉะดาริว'));
    const s = createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 12 } }).state;
    s.cards.S = { id: 'S', cardNo: HINOKO, owner: 'p1', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s.players.p1.hand.push('S');
    const cost = payableCost(s, db, 'p1', db.get(HINOKO));
    const r = applyAction(s, { type: 'summon', player: 'p1', cardId: 'S', payment: s.players.p1.reserve.slice(0, cost), placement: s.players.p1.reserve.slice(cost, cost + 1) }, db);
    if (!r.ok) throw new Error(r.error.code);
    const isAnn = (e: GameEvent) => e.type === 'effectResolving' && e.cardId === 'S';
    const before = r.events.some(isAnn);
    const c = r.state.choice!;
    if (c.kind !== 'option') throw new Error(c.kind);
    const rr = applyAction(r.state, { type: 'choose', player: 'p1', pick: use ? 0 : c.options.length - 1 }, db);
    if (!rr.ok) throw new Error(rr.error.code);
    return { before, after: rr.events.some(isAnn) };
  }
  it('ยังไม่เลือก: ไม่ประกาศ · เลือกใช้: ประกาศ', () => {
    expect(resolving(true)).toEqual({ before: false, after: true });
  });
  it('เลือกไม่ใช้: ไม่ประกาศเลย', () => {
    expect(resolving(false)).toEqual({ before: false, after: false });
  });
});
