import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src';
import { blockersFor } from '../src/rules';

/** รายงานผู้เล่นใน Forum 2026-12-20 (86.13.2) */
const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const DARIU = no('มุฉะดาริว');
let seq = 0;
const setup = () => createGame({ db, decks: { p1: Array<string>(40).fill(DARIU), p2: Array<string>(40).fill(DARIU) }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 12, firstPlayerSkipsAttackStep: false } }).state;
function put(s: GameState, owner: PlayerId, name: string, n: number): string {
  const id = `f20-${++seq}`;
  const cores = Array.from({ length: n }, () => {
    const c = `f20-core-${++seq}`;
    s.cores[c] = { id: c, owner, isSoul: false };
    return c;
  });
  s.cards[id] = { id, cardNo: no(name), owner, state: 'refresh', cores, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[owner].field.push(id);
  return id;
}
function card(s: GameState, owner: PlayerId, cardNo: string): string {
  const id = `f20-${++seq}`;
  s.cards[id] = { id, cardNo, owner, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  return id;
}
function act(s: GameState, a: Action): GameState {
  const r = applyAction(s, a, db);
  if (!r.ok) throw new Error(`${a.type}: ${r.error.message}`);
  return r.state;
}
const passFlash = (s: GameState) => {
  let t = s;
  for (let i = 0; i < 6 && t.battle?.flash && !t.choice; i++) t = act(t, { type: 'passFlash', player: t.battle.flash.priority });
  return t;
};

describe('เบิร์ส "หลังจาก [เมื่อ…นี้ถูกอัญเชิญ] ของคู่แข่งทำงาน": ชนิดการ์ดตามข้อความ (Q434)', () => {
  /** p1 อัญเชิญ cardNo (จ่ายเต็ม) แล้วเอฟเฟกต์ตอนอัญเชิญทำงาน · null = อัญเชิญไม่ได้ / เอฟเฟกต์ไม่ทำงาน · true = p2 ถูกถามเปิดเบิร์ส */
  const opens = (burst: string, cardNo: string): boolean | null => {
    let s = setup();
    s.players.p2.burst = card(s, 'p2', no(burst));
    const id = card(s, 'p1', cardNo);
    s.players.p1.hand.push(id);
    for (let i = 0; i < 12; i++) {
      const c = `f20-core-${++seq}`;
      s.cores[c] = { id: c, owner: 'p1', isSoul: false };
      s.players.p1.reserve.push(c);
    }
    const r = s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul);
    const cost = db.get(cardNo).cost;
    const first = applyAction(s, { type: 'summon', player: 'p1', cardId: id, payment: r.slice(0, cost), placement: r.slice(cost, cost + Math.max(1, db.get(cardNo).levels[0]!.cores)) }, db);
    if (!first.ok) return null;
    s = first.state;
    for (let i = 0; i < 8 && s.choice?.player === 'p1'; i++) {
      const c = s.choice;
      s = act(s, { type: 'choose', player: 'p1', pick: c.kind === 'multiCard' ? { cards: c.candidates.slice(0, c.count) } : c.kind === 'card' ? c.candidates[0]! : 0 });
    }
    if (!s.log.some((e) => e.type === 'effectResolving' && e.cardId === id)) return null;
    return s.choice?.kind === 'option' && s.choice.player === 'p2' && s.choice.options.includes('เปิด Burst');
  };
  /** การ์ดชนิดนี้ใบแรกที่อัญเชิญแล้วเอฟเฟกต์ "เมื่อ…นี้ถูกอัญเชิญ" (จั่ว) ทำงานได้จริง */
  const sample = (type: string) =>
    db.all().find((c) => c.type === type && !c.braveCondition?.imagine && c.cost <= 9 && c.abilities.some((a) => a.kind === 'trigger' && !a.granted && [a.on].flat().includes('summon') && a.steps[0]?.do === 'draw') && opens('จอมราชันเซ็นโงคุ กิวมอนจิ', c.cardNo) !== null)!;
  const spirit = sample('spirit');
  const brave = sample('brave');
  const ultimate = db.get(no('ผู้สำรวจลมนรก คาเงโร่-ซีคเกอร์')); // เงื่อนไขอัญเชิญ ไลฟ์ 2 ขึ้นไป
  const table: [string, boolean, boolean, boolean][] = [
    // เบิร์ส, สปิริต, เบรฟ, อัลติเมท
    ['เทพผู้พิทักษ์ วิชูเทน', true, false, false],
    ['เจย์ดีห้าชั้นแห่งบัวบาน', true, false, true],
    ['จอมราชันเซ็นโงคุ กิวมอนจิ', true, true, false],
  ];
  for (const [name, sp, br, ul] of table)
    it(name, () => {
      expect([spirit, brave, ultimate].map((c) => [c.type, opens(name, c.cardNo)])).toEqual([['spirit', sp], ['brave', br], ['ultimate', ul]]);
    });
});

describe('ชามีราม: ป้องกันต้องส่งคอร์ทั้งหมดของ "สปิริต" ตัวเอง 1 ตัว', () => {
  const run = (withSpirit: boolean) => {
    const s = setup();
    const c = put(s, 'p1', 'จอมเวทหกยมโลก ชามีราม', 3);
    const im = card(s, 'p1', no('เทพมารม่วง'));
    s.cards[im]!.imagine = { left: c };
    s.cards[c]!.braves.push(im);
    const ult = put(s, 'p2', 'อัลติเมท คาสเซิลโกเล็ม', 2);
    if (withSpirit) put(s, 'p2', 'มุฉะดาริว', 2);
    let t = act(act(s, { type: 'endMain', player: 'p1' }), { type: 'declareAttack', player: 'p1', attackerId: c });
    for (let i = 0; i < 6 && t.choice; i++) t = act(t, { type: 'choose', player: t.choice.player, pick: t.choice.kind === 'card' ? t.choice.candidates[0]! : 0 });
    return { s: passFlash(t), ult };
  };
  it('มีแต่อัลติเมท = จ่ายไม่ได้ ป้องกันไม่ได้', () => {
    expect(blockersFor(run(false).s, db, 'p2')).toEqual([]);
  });
  it('มีสปิริตให้จ่าย = อัลติเมทป้องกันได้', () => {
    const { s, ult } = run(true);
    expect(blockersFor(s, db, 'p2')).toContain(ult);
  });
});

describe('แอร์อีเรเซอร์: Accel คอสต์ 5 ลดเขียว 2 ขาว 2', () => {
  it('เจ็มเขียว 2 ขาว 2 = จ่าย 1', () => {
    const s = setup();
    const atk = put(s, 'p1', 'มุฉะดาริว', 1);
    const gem = (color: 'green' | 'white') => db.all().find((c) => c.type === 'nexus' && c.colors.length === 1 && c.colors[0] === color && c.symbols[color] === 1 && c.abilities.length === 0) ?? db.all().find((c) => c.type === 'spirit' && c.colors.length === 1 && c.colors[0] === color && c.symbols[color] === 1 && c.effects.length === 0)!;
    for (const c of ['green', 'green', 'white', 'white'] as const) put(s, 'p1', gem(c).name, 1);
    const air = card(s, 'p1', no('วิหคเร่งความเร็วลำดับที่สิบ แอร์อีเรเซอร์'));
    s.players.p1.hand.push(air);
    const magic = card(s, 'p2', no('โซลดรอว์'));
    s.players.p2.hand.push(magic);
    let t = act(act(s, { type: 'endMain', player: 'p1' }), { type: 'declareAttack', player: 'p1', attackerId: atk });
    t.queue = [{ controller: 'p1', sourceId: air, steps: [{ do: 'accelFromHand', cost: 5, reduction: { green: 2, white: 2 }, then: [] }], paidWithSoul: false, trashWhenDone: false }];
    t = act(t, { type: 'passFlash', player: t.battle!.flash!.priority });
    expect(t.choice).toMatchObject({ kind: 'payCost', cost: 1 });
  });
  it('สคริปต์กับข้อความการ์ดตรงกัน', () => {
    const def = db.get(no('วิหคเร่งความเร็วลำดับที่สิบ แอร์อีเรเซอร์'));
    expect((def.effects as { text: string }[])[0]!.text).toContain('คอสต์ 5 (ลดคอสต์ เขียว2, ขาว2)');
    expect(JSON.stringify(def.abilities)).toContain('"do":"accelFromHand","cost":5,"reduction":{"green":2,"white":2}');
  });
});
