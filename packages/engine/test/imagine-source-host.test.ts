import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src';

const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const BLIZZARD = no('นักดาบเกราะ บลิซซาร์ด'); // ขาว
const GRIZZ = no('สัตว์ดีเดือดลำดับที่สิบ กริซแครช'); // ฟ้า คอสต์ 7
const BOAR = no('สัตว์ดีเดือดลำดับที่แปด คาร์เนจ-เรดโบร์'); // ฟ้า คอสต์ 4
const HEADBUTT = no('เทพมารโขกหัว'); // ขาว [ซ้าย] นำคอสต์ 7+ ขึ้นมือ
const ILLUSION = no('เทพมารมายา'); // [ขวา] Shield เขียว/ขาว/เหลือง · [ซ้าย] Shield แดง/ม่วง/ฟ้า

let seq = 0;
function put(s: GameState, owner: PlayerId, cardNo: string, cores: number): string {
  const id = `ih-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const c = `ih-core-${++seq}`;
    s.cores[c] = { id: c, owner, isSoul: false };
    return c;
  });
  s.cards[id] = { id, cardNo, owner, state: 'refresh', cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[owner].field.push(id);
  return id;
}
function link(s: GameState, owner: PlayerId, cardNo: string, right: string, left: string): string {
  const id = `ih-${++seq}`;
  s.cards[id] = { id, cardNo, owner, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [], imagine: { right, left } };
  s.cards[right]!.braves.push(id);
  s.cards[left]!.braves.push(id);
  return id;
}
function act(s: GameState, a: Action): GameState {
  const r = applyAction(s, a, db);
  if (!r.ok) throw new Error(`${a.type}: ${r.error.message}`);
  return r.state;
}
/** โจมตีด้วยผู้รวมร่างฝั่งซ้ายของเทพมารโขกหัว แล้วใช้ "นำคอสต์ 7+ ขึ้นมือ" · คืนตัวที่ถูกนำขึ้นมือ */
function bounce(left: string, right: string) {
  const deck = Array<string>(40).fill(no('มุฉะดาริว'));
  let s = createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { firstPlayerSkipsAttackStep: false } }).state;
  const r = put(s, 'p1', right, 2); // อยู่ก่อนบนสนาม = ตัวแรกที่หาเจอ
  const l = put(s, 'p1', left, 1);
  link(s, 'p1', HEADBUTT, r, l);
  const grizz = put(s, 'p2', GRIZZ, 1);
  const boar = put(s, 'p2', BOAR, 1);
  link(s, 'p2', ILLUSION, boar, grizz);
  s = act(act(s, { type: 'endMain', player: 'p1' }), { type: 'declareAttack', player: 'p1', attackerId: l });
  for (let i = 0; i < 12 && s.choice; i++) {
    const c = s.choice;
    const pick = c.kind === 'option' ? Math.max(0, c.options.findIndex((o) => o.startsWith('นำสปิริต'))) : c.kind === 'order' ? 0 : c.kind === 'card' ? c.candidates[0]! : null;
    if (pick === null) throw new Error(`คำถามที่ไม่คาด: ${c.kind}`);
    s = act(s, { type: 'choose', player: c.player, pick });
  }
  return [grizz, boar].filter((id) => s.players.p2.hand.includes(id)).map((id) => s.cards[id]!.cardNo);
}

describe('อิมาจินเบรฟ: สีของต้นเหตุ = ผู้รวมร่างที่เอฟเฟกต์เป็นของมัน ไม่ใช่อีกฝั่ง', () => {
  it('บลิซซาร์ด (ขาว) โจมตี โดยอีกฝั่งเป็นสปิริตสีฟ้า: ตัวที่มี Shield แดง/ม่วง/ฟ้า ถูกนำขึ้นมือได้', () => {
    expect(bounce(BLIZZARD, GRIZZ)).toEqual([GRIZZ]);
  });
  it('ผู้โจมตีสีฟ้า (รวมสีขาวของเบรฟ) โดยอีกฝั่งเป็นสีขาว: Shield ทั้งสองฝั่งยังกันได้', () => {
    expect(bounce(GRIZZ, BLIZZARD)).toEqual([]);
  });
});
