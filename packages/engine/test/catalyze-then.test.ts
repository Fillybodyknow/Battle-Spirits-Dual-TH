import { expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src';

const db = loadAllCards();
const no = (n: string) => db.all().find((c) => c.name === n)!.cardNo;
const DARIU = no('มุฉะดาริว');
let seq = 0;
function put(s: GameState, p: PlayerId, cardNo: string, cores: number, soul = false): string {
  const id = `ct-${++seq}`;
  const cs = Array.from({ length: cores }, (_, i) => {
    const c = `ctc-${++seq}`;
    s.cores[c] = { id: c, owner: p, isSoul: soul && i === 0 };
    return c;
  });
  s.cards[id] = { id, cardNo, owner: p, state: 'refresh', cores: cs, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[p].field.push(id);
  return id;
}
function hand(s: GameState, p: PlayerId, cardNo: string): string {
  const id = `ct-${++seq}`;
  s.cards[id] = { id, cardNo, owner: p, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[p].hand.push(id);
  return id;
}

it('Catalyze "หลังจากเบิร์สนั้นถูกสั่งใช้" เกิดพร้อม trigger บอนโนจิเทมเพิล = เลือกลำดับได้ (ผู้เล่นรายงาน 86.3.1: เมียวโอสยบมาร)', () => {
  let s = createGame({ db, decks: { p1: Array(40).fill(DARIU), p2: Array(40).fill(DARIU) }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 12, firstPlayerSkipsAttackStep: false } }).state;
  s.players.p2.hand = [];
  const my = put(s, 'p1', no('เมียวโอสยบมาร'), 4, true);
  put(s, 'p1', no('บอนโนจิเทมเพิลที่ลุกไหม้'), 2);
  const b = hand(s, 'p1', 'BSC21-X04');
  s.players.p1.hand = s.players.p1.hand.filter((x) => x !== b);
  s.players.p1.burst = b;
  for (let i = 0; i < 3; i++) hand(s, 'p2', DARIU);
  for (let i = 0; i < 3; i++) put(s, 'p2', DARIU, 1);
  const act = (a: Action) => {
    const r = applyAction(s, a, db);
    if (!r.ok) throw new Error(r.error.message);
    s = r.state;
  };
  act({ type: 'endMain', player: 'p1' });
  act({ type: 'declareAttack', player: 'p1', attackerId: my });
  let asked = false;
  let discardOffered = false;
  for (let i = 0; i < 12 && s.choice; i++) {
    const c = s.choice;
    if (c.kind === 'order') {
      asked = true;
      // เน็กซัสก่อน (มือคู่แข่งเพิ่ม) แล้วค่อยท่อนหลังของเมียวโอ
      const nexusIdx = s.queue.findIndex((q) => db.get(s.cards[q.sourceId]!.cardNo).name === 'บอนโนจิเทมเพิลที่ลุกไหม้');
      act({ type: 'choose', player: c.player, pick: Math.max(0, nexusIdx) });
      continue;
    }
    if (c.kind === 'option' && c.options.some((o) => o.startsWith('ให้คู่แข่งทิ้งการ์ดในมือทั้งหมด'))) discardOffered = true;
    const pick = c.kind === 'option' ? 0 : c.kind === 'placeCores' ? { pay: s.players[c.player].reserve.slice(0, 1) } : c.kind === 'card' ? c.candidates[0]! : null;
    act({ type: 'choose', player: c.player, pick } as Action);
  }
  expect(asked).toBe(true);
  expect(discardOffered).toBe(true);
  expect(s.players.p2.hand.length).toBe(2);
});

it('เมียวโอสยบมาร: จ่ายโซลคอร์แล้วเหลือ Lv1 = ท่อน "หลังจากเบิร์สนั้นถูกสั่งใช้" ไม่ทำงาน (Q5720)', () => {
  let s = createGame({ db, decks: { p1: Array(40).fill(DARIU), p2: Array(40).fill(DARIU) }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 12, firstPlayerSkipsAttackStep: false } }).state;
  const my = put(s, 'p1', no('เมียวโอสยบมาร'), 2, true); // Lv2 → จ่ายโซลแล้ว Lv1
  const b = hand(s, 'p1', no('ไยมายากระชากวิญญาณ'));
  s.players.p1.hand = s.players.p1.hand.filter((x) => x !== b);
  s.players.p1.burst = b;
  for (let i = 0; i < 3; i++) hand(s, 'p2', DARIU);
  const act = (a: Action) => {
    const r = applyAction(s, a, db);
    if (!r.ok) throw new Error(r.error.message);
    s = r.state;
  };
  act({ type: 'endMain', player: 'p1' });
  act({ type: 'declareAttack', player: 'p1', attackerId: my });
  let discardOffered = false;
  for (let i = 0; i < 10 && s.choice; i++) {
    const c = s.choice;
    if (c.kind === 'option' && c.options.some((o) => o.startsWith('ให้คู่แข่งทิ้งการ์ดในมือทั้งหมด'))) discardOffered = true;
    act({ type: 'choose', player: c.player, pick: c.kind === 'option' ? 0 : c.kind === 'card' ? c.candidates[0]! : null } as Action);
  }
  expect(s.players.p2.hand.length).toBeGreaterThanOrEqual(5);
  expect(discardOffered).toBe(false);
});
