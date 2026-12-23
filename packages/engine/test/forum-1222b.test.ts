// เคสจาก Forum 2026-12-22 รอบเย็น (86.13.4)
import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import { applyAction, baseCost, createGame, matchesFilter, type Action, type GameState, type PlayerId } from '../src';

const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const DARIU = no('มุฉะดาริว');

function setup(): GameState {
  const deck = Array<string>(40).fill(DARIU);
  return createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 12, firstPlayerSkipsAttackStep: false } }).state;
}
let seq = 0;
function put(s: GameState, player: PlayerId, cardNo: string, cores: number, soul = 0): string {
  const id = `fb-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, (_, i) => {
    const coreId = `fb-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: i < soul };
    return coreId;
  });
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function hand(s: GameState, player: PlayerId, cardNo: string): string {
  const id = `fb-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].hand.push(id);
  return id;
}
function act(s: GameState, action: Action): GameState {
  const r = applyAction(s, action, db);
  if (!r.ok) throw new Error(`${action.type}: ${r.error.code} ${r.error.message}`);
  return r.state;
}
/** ทำเอฟเฟกต์ในคิวให้จบ (action จัดคอร์เปล่า = ไล่คิว) */
const drain = (s: GameState) => act(s, { type: 'moveCores', player: s.turnPlayer, moves: [] });

describe('Forum 2026-12-22 (รอบเย็น)', () => {
  it('อิลลูชันมิเรอร์: ผลฮิตที่ "คู่แข่ง" กลายเป็น "เรา" ทำให้ไลฟ์ของเจ้าของอัลติเมทหมด = เจ้าของอัลติเมทแพ้', () => {
    let s = setup();
    const src = put(s, 'p1', DARIU, 1);
    // เอฟเฟกต์ของ p1 ที่ถูกมิเรอร์: "นำคอร์จากไลฟ์คู่แข่ง" = ไลฟ์ของ p1 เอง
    s.queue.push({ controller: 'p1', sourceId: src, steps: [{ do: 'opponentLifeToReserve', count: 5 }], paidWithSoul: false, trashWhenDone: false, mirrored: true });
    s = drain(s);
    expect(s.players.p1.life).toHaveLength(0);
    expect(s.winner).toBe('p2');
  });

  it('คิชูด็อก: คู่แข่งให้เราทิ้งมือแล้วจั่ว 2 ใบ (เมียวโอสยบมาร Catalyze) = สนามและมือของฝ่ายที่ใช้เอฟเฟกต์ไปใต้สุดเด็ค', () => {
    let s = setup();
    put(s, 'p1', no('สุนัขเครื่องกล คิชูด็อก'), 1);
    const myo = put(s, 'p2', no('เมียวโอสยบมาร'), 2);
    const oppHand = hand(s, 'p2', DARIU);
    s.queue.push({ controller: 'p2', sourceId: myo, steps: [{ do: 'opponentDiscardHandDraw', draw: 2 }], paidWithSoul: false, trashWhenDone: false });
    s = drain(s);
    expect(s.players.p2.field).not.toContain(myo);
    expect(s.players.p2.hand).not.toContain(oppHand);
    expect(s.players.p2.deck).toEqual(expect.arrayContaining([myo, oppHand]));
    expect(s.players.p2.hand).toHaveLength(0);
  });

  it('จักกลิงกาเรียน: ระหว่าง Seal การ์ดที่วางแสดงนอกมือก็ถือว่ามีคอสต์ 2', () => {
    const s = setup();
    const jug = hand(s, 'p1', no('ตัวตลกลำดับที่เก้า จักกลิงกาเรียน'));
    s.shownCards = [...(s.shownCards ?? []), jug];
    expect(baseCost(s, db, jug)).toBe(8);
    s.cores[s.players.p1.life[0]!]!.isSoul = true; // Seal
    expect(baseCost(s, db, jug)).toBe(2);
  });

  it('ควีน เมดูค: สปิริตที่ได้ [รวมร่าง] Curse จากอาร์เมอร์ดฮาร์เลย์ นับเป็น "สปิริตที่มี Curse"', () => {
    const s = setup();
    const host = put(s, 'p2', DARIU, 1);
    const curse = { types: ['spirit' as const], textIncludes: ['Curse'], textAtLevel: true as const };
    expect(matchesFilter(s, db, host, curse)).toBe(false);
    const harley = `fb-card-${++seq}`;
    s.cards[harley] = { id: harley, cardNo: no('อาร์เมอร์ดฮาร์เลย์'), owner: 'p2', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s.cards[host]!.braves.push(harley);
    expect(matchesFilter(s, db, host, curse)).toBe(true);
  });
});
