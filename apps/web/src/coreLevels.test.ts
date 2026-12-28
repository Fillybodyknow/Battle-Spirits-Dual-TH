import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import { applyAction, cardLevel, createGame, currentBp, type GameState } from '@bs/engine';
import { levelNeeds, previewMoves, setCoresMoves, soulMoves, type CoreMove } from './coreLevels';

const db = loadAllCards();
const DARIU = db.all().find((c) => c.name === 'มุฉะดาริว')!.cardNo; // Lv 1/3/5
let seq = 0;

function game(reserve: number): GameState {
  const deck = Array<string>(40).fill(DARIU);
  const s = createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p1', shuffleDecks: false }).state;
  s.phase = 'main';
  s.players.p1.reserve = [];
  for (let i = 0; i < reserve; i++) s.players.p1.reserve.push(core(s));
  return s;
}
function core(s: GameState, isSoul = false): string {
  const id = `c${++seq}`;
  s.cores[id] = { id, owner: 'p1', isSoul };
  return id;
}
function put(s: GameState, cores: number, soul = false): string {
  const id = s.players.p1.deck.pop()!;
  s.cards[id]!.cores = Array.from({ length: cores }, (_, i) => core(s, soul && i === 0));
  s.players.p1.field.push(id);
  return id;
}
/** ย้ายจริงด้วย engine: รายการที่คิดให้ต้องผ่านกติกา และตรงกับตัวเลขที่โชว์ */
function apply(s: GameState, moves: CoreMove[] | null): GameState {
  const r = applyAction(s, { type: 'moveCores', player: 'p1', moves: moves! }, db);
  if (!r.ok) throw new Error(JSON.stringify(r));
  return r.state;
}

describe('ปรับ Lv โดยไม่ลากคอร์', () => {
  it('เพิ่ม/ลด Lv ใช้คอร์พอดี และเลขที่โชว์ตรงกับ engine', () => {
    let s = game(6);
    const id = put(s, 1);
    expect(levelNeeds(s, db, id)).toEqual([1, 3, 5].map((need, i) => ({ level: i + 1, need })));
    const up = setCoresMoves(s, db, id, 5)!;
    const shown = previewMoves(s, db, id, up);
    s = apply(s, up);
    expect(shown).toEqual({ level: cardLevel(s, db, id), bp: currentBp(s, db, id) });
    expect(shown.level).toBe(3);
    expect(s.players.p1.reserve).toHaveLength(2);
    s = apply(s, setCoresMoves(s, db, id, 1));
    expect(s.cards[id]!.cores).toHaveLength(1);
    expect(s.players.p1.reserve).toHaveLength(6);
  });

  it('คอร์ไม่พอ / ต่ำกว่า Lv1 = ทำไม่ได้ · ปุ่ม Lv ไม่ใช้และไม่ถอดโซลคอร์', () => {
    const s = game(1);
    const id = put(s, 3, true);
    expect(setCoresMoves(s, db, id, 5)).toBeNull();
    expect(setCoresMoves(s, db, id, 0)).toBeNull();
    const after = apply(s, setCoresMoves(s, db, id, 1));
    expect(after.cards[id]!.cores.map((c) => after.cores[c]!.isSoul)).toEqual([true]);
    s.players.p1.reserve = [core(s, true)];
    s.cards[id]!.cores = [core(s)];
    expect(setCoresMoves(s, db, id, 2)).toBeNull();
  });

  it('โซลคอร์: วางจากรีเสิร์ฟ · เม็ดสุดท้ายสลับกับคอร์ธรรมดา ไม่มีให้สลับ = ทำไม่ได้', () => {
    let s = game(1);
    const id = put(s, 1, true);
    expect(soulMoves(s, db, id).on).toBe(true);
    s = apply(s, soulMoves(s, db, id).moves);
    expect(s.players.p1.field).toContain(id);
    expect(s.cards[id]!.cores).toHaveLength(1);
    s = apply(s, soulMoves(s, db, id).moves);
    expect(s.cards[id]!.cores).toHaveLength(2);
    const bare = game(0);
    const last = put(bare, 1, true);
    expect(soulMoves(bare, db, last)).toEqual({ on: true, moves: null });
  });

  it('โซลคอร์อยู่บนการ์ดอื่น: ย้ายมา และใบเดิมไม่สูญสลาย', () => {
    let s = game(1);
    const a = put(s, 1, true);
    const b = put(s, 1);
    s = apply(s, soulMoves(s, db, b).moves);
    expect(s.players.p1.field).toEqual(expect.arrayContaining([a, b]));
    expect(s.cards[b]!.cores).toHaveLength(2);
    expect(s.cards[a]!.cores).toHaveLength(1);
  });
});
