// เคสจาก Forum 2026-12-23 (86.13.5)
import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src';
import { hasUltraShield, matchesFilter } from '../src/rules';

const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const DARIU = no('มุฉะดาริว');

function setup(): GameState {
  const deck = Array<string>(40).fill(DARIU);
  return createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 12, firstPlayerSkipsAttackStep: false } }).state;
}
let seq = 0;
function put(s: GameState, player: PlayerId, cardNo: string, cores: number): string {
  const id = `fc-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `fc-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: false };
    return coreId;
  });
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function act(s: GameState, action: Action): GameState {
  const r = applyAction(s, action, db);
  if (!r.ok) throw new Error(`${action.type}: ${r.error.code} ${r.error.message}`);
  return r.state;
}
/** ประกาศโจมตีแล้วเล่นการต่อสู้จนจบ (ไม่มีใครใช้ Flash · คู่แข่งไม่ป้องกัน) */
function attack(s: GameState, attackerId: string): GameState {
  s = act(s, { type: 'declareAttack', player: 'p1', attackerId });
  for (let i = 0; i < 30 && s.battle; i++) {
    if (s.choice) s = act(s, { type: 'choose', player: s.choice.player, pick: null });
    else if (s.battle.step === 'declareBlock') s = act(s, { type: 'noBlock', player: 'p2' });
    else {
      const r = applyAction(s, { type: 'passFlash', player: 'p2' }, db);
      s = r.ok ? r.state : act(s, { type: 'passFlash', player: 'p1' });
    }
  }
  return s;
}

describe('Forum 2026-12-23', () => {
  it('"เมื่อเป็นการโจมตีครั้งแรกในเทิร์น ฟื้นสภาพ" ทำงานแค่การโจมตีครั้งแรก (การ์ดที่ฟื้นสภาพแล้วโจมตีซ้ำไม่ฟื้นสภาพอีก)', () => {
    let s = setup();
    // SD35 ร็อคเก็ต-เร็กกิส Lv2: เมื่อสปิริตนี้โจมตี ถ้าเป็นการโจมตีครั้งแรกในเทิร์น ฟื้นสภาพ (เงื่อนไขเดียวกับทวินเฮด-คอลลี่)
    const rocket = put(s, 'p1', no('สัตว์กระโดดลำดับที่สี่ ร็อคเก็ต-เร็กกิส'), 3);
    s = act(s, { type: 'endMain', player: 'p1' });
    s = attack(s, rocket);
    expect(s.cards[rocket]!.state).toBe('refresh');
    s = attack(s, rocket);
    expect(s.cards[rocket]!.state).toBe('exhausted');
    expect(s.attackedThisTurn?.ids).toHaveLength(2);
  });
  it('วอลชีพส์ Lv2: การ์ดที่ถูกทิ้งจากเด็คในเทิร์นคู่แข่ง อัญเชิญได้เฉพาะ "การ์ดสปิริต" (การ์ดเบรฟ เช่น เทพมารขาว อัญเชิญไม่ได้)', () => {
    let s = setup();
    put(s, 'p2', no('นครกำแพงเมือง วอลชีพส์'), 1);
    const src = put(s, 'p1', DARIU, 1);
    // บนสุดเด็คของ p2 = เทพมารขาว (เบรฟ) 3 ใบ
    const ids = [0, 1, 2].map(() => {
      const id = `fc-card-${++seq}`;
      s.cards[id] = { id, cardNo: no('เทพมารขาว'), owner: 'p2', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
      s.players.p2.deck.unshift(id);
      return id;
    });
    s.queue.push({ controller: 'p1', sourceId: src, steps: [{ do: 'mill', count: 3 }], paidWithSoul: false, trashWhenDone: false });
    s = act(s, { type: 'moveCores', player: 'p1', moves: [] });
    for (let i = 0; i < 5 && s.choice; i++) s = act(s, { type: 'choose', player: s.choice.player, pick: s.choice.kind === 'option' ? 0 : null });
    expect(ids.every((id) => !s.players.p2.field.includes(id))).toBe(true);
    expect(s.players.p2.trashCards).toEqual(expect.arrayContaining(ids));
  });
});

describe('Forum 2026-12-23 (รอบเย็น)', () => {
  it('เบรฟที่อยู่เดี่ยวบนสนามนับเป็นสปิริต (ตัวกรอง types spirit) · เบรฟในมือไม่นับ', () => {
    const s = setup();
    const phoenix = no('มังกรปืนใหญ่วิหคเพลิง ฟีนิกซ์-แคนนอน (REVIVAL)');
    const onField = put(s, 'p2', phoenix, 0);
    expect(matchesFilter(s, db, onField, { types: ['spirit'], maxBp: 4000 })).toBe(true);
    const inHand = 'fc-hand-brave';
    s.cards[inHand] = { id: inHand, cardNo: phoenix, owner: 'p2', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s.players.p2.hand.push(inHand);
    expect(matchesFilter(s, db, inHand, { types: ['spirit'] })).toBe(false);
  });
  it('แมมโม-อีจิส Lv3 มี Ultra Shield (เทพมารเครื่องกลฝั่งขวาทำลายได้เมื่อมันเสื่อมสภาพ)', () => {
    const s = setup();
    const id = put(s, 'p1', no('เทพรวมร่างจักรกลลำดับที่หก แมมโม-อีจิส'), 4);
    expect(hasUltraShield(s, db, id)).toBe(true);
  });
});
