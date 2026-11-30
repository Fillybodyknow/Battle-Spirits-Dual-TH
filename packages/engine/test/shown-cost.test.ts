import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import { createGame, type GameState, type PlayerId } from '../src';
import { baseCost } from '../src/rules';

const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;

function setup(): GameState {
  const deck = Array<string>(40).fill(no('มุฉะดาริว'));
  const s = createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p1', shuffleDecks: false }).state;
  s.phase = 'main';
  s.turnPlayer = 'p1';
  return s;
}
let seq = 0;
function put(s: GameState, p: PlayerId, cardNo: string, cores: number): string {
  const id = `sc-${++seq}`;
  const cs = Array.from({ length: cores }, () => { const c = `sc-core-${++seq}`; s.cores[c] = { id: c, owner: p, isSoul: false }; return c; });
  s.cards[id] = { id, cardNo, owner: p, state: 'refresh', cores: cs, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[p].field.push(id);
  return id;
}
function hand(s: GameState, p: PlayerId, cardNo: string, shown = false): string {
  const id = `sc-${++seq}`;
  s.cards[id] = { id, cardNo, owner: p, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[p].hand.push(id);
  if (shown) s.shownCards = [...(s.shownCards ?? []), id];
  return id;
}

describe('คอสต์ของการ์ดนอกมือ (กติกา 14 ข้อ 1)', () => {
  it('SD27 พิกซิสลิซาร์ด Lv2: การ์ดสปิริตเผ่า [ดาราจักร] ในมือ/ที่วางแสดงนอกมือ ถือว่ามีคอสต์ 5', () => {
    const s = setup();
    put(s, 'p1', no('พิกซิสลิซาร์ด'), 2);
    const inHand = hand(s, 'p1', no('เทพจักรพรรดิราชันอสรพิษ แอสเคลปิโอซ'));
    const shown = hand(s, 'p1', no('เทพมังกรจักรกลสิงห์ สไตรค์เวิร์ม-เลโอ'), true);
    expect(baseCost(s, db, inHand)).toBe(5);
    expect(baseCost(s, db, shown)).toBe(5);
  });
  it('มหาดาราจักรเปล่งประกาย (ในมือเท่านั้น): การ์ดนอกมือไม่รับผล', () => {
    const s = setup();
    put(s, 'p1', no('มหาดาราจักรเปล่งประกาย'), 0);
    const inHand = hand(s, 'p1', no('เทพจักรพรรดิราชันอสรพิษ แอสเคลปิโอซ'));
    const shown = hand(s, 'p1', no('เทพมังกรจักรกลสิงห์ สไตรค์เวิร์ม-เลโอ'), true);
    expect(baseCost(s, db, inHand)).toBe(5);
    expect(baseCost(s, db, shown)).toBe(8);
  });
});
