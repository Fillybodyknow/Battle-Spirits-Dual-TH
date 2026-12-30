// เคสจาก Forum 2026-12-30 (ค่ำ): 1587845950494478348 ฮอร์เน็ตส์ · 1587841749441839217 แมนทิสโรว์ · 1587814184546996308 ดราฟติงคอล · 1587828020528422958 สกอร์-สเปียร์
import { describe, expect, it } from 'vitest';
import { loadAllCards, type Step } from '@bs/cards';
import { applyAction, baseCost, createGame, currentBp, payableCost, type Action, type GameState, type PlayerId } from '../src';

const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const DARIU = no('มุฉะดาริว');

let seq = 0;
function setup(): GameState {
  const deck = Array<string>(40).fill(DARIU);
  return structuredClone(createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 12, firstPlayerSkipsAttackStep: false } }).state);
}
function add(s: GameState, player: PlayerId, cardNo: string, zone: 'field' | 'hand' | 'trashCards', cores = 0): string {
  const id = `f30c-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const c = `f30c-core-${++seq}`;
    s.cores[c] = { id: c, owner: player, isSoul: false };
    return c;
  });
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player][zone].push(id);
  return id;
}
function act(s: GameState, action: Action): GameState {
  const r = applyAction(s, action, db);
  if (!r.ok) throw new Error(`${action.type}: ${r.error.code} ${r.error.message}`);
  return r.state;
}
const pay = (s: GameState, id: string) => {
  const def = db.get(s.cards[id]!.cardNo);
  const n = payableCost(s, db, 'p1', def, baseCost(s, db, id));
  return { payment: s.players.p1.reserve.slice(0, n), placement: s.players.p1.reserve.slice(n, n + 1) };
};
const run = (s: GameState) => act(s, { type: 'moveCores', player: s.turnPlayer, moves: [] });

describe('ฮอร์เน็ตส์ผู้ใช้หอก + เบิร์สดรอว์', () => {
  const quickIn = (cardNo: string) => {
    let s = setup();
    add(s, 'p1', no('คานิคอง'), 'field', 1); // เจ็มฟ้า
    const atk = add(s, 'p1', DARIU, 'field', 1);
    const b = add(s, 'p2', no('เบิร์สดรอว์'), 'hand');
    s.players.p2.hand = s.players.p2.hand.filter((x) => x !== b);
    s.players.p2.burst = b;
    const h = add(s, 'p1', cardNo, 'hand');
    s = act(s, { type: 'endMain', player: 'p1' });
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: atk });
    while (s.battle?.flash?.priority === 'p2') s = act(s, { type: 'passFlash', player: 'p2' });
    s = act(s, { type: 'summon', player: 'p1', cardId: h, ...pay(s, h) });
    for (let i = 0; i < 6 && s.choice?.kind === 'card'; i++) s = act(s, { type: 'choose', player: s.choice.player, pick: s.choice.candidates[0]! });
    return s;
  };
  it('「…で召喚されたとき」 ไม่มีป้าย 【召喚時】 = เบิร์ส "หลังจาก [เมื่อถูกอัญเชิญ] ทำงาน" เปิดไม่ได้', () => {
    const s = quickIn(no('ฮอร์เน็ตส์ผู้ใช้หอก'));
    expect(s.log.some((e) => e.type === 'cardDrawn' && e.player === 'p1')).toBe(true);
    expect(s.choice).toBeNull();
  });
  it('Q12098: กลอเรียส-แรคคูนอัญเชิญจากมือ (ต้องจากนอกมือถึงทำงาน) = เปิดไม่ได้', () => {
    let s = setup();
    const b = add(s, 'p2', no('เบิร์สดรอว์'), 'hand');
    s.players.p2.hand = s.players.p2.hand.filter((x) => x !== b);
    s.players.p2.burst = b;
    const h = add(s, 'p1', no('จักรกลปีมะแมลำดับที่สี่ กลอเรียส-แรคคูน'), 'hand');
    add(s, 'p1', no('เทพมารนินจา'), 'hand');
    s = act(s, { type: 'summon', player: 'p1', cardId: h, ...pay(s, h) });
    expect(s.choice).toBeNull();
  });
  it('เทียบ: การ์ด Quick ที่มีป้าย 【召喚時】 (SD22-005) = เปิดได้', () => {
    const s = quickIn(db.all().find((c) => /^SD22-[A-Z]+005$/.test(c.cardNo))!.cardNo);
    expect(s.choice?.player).toBe('p2');
    expect(s.choice?.kind).toBe('option');
  });
});

describe('"การ์ดสปิริต" ในมือไม่รวมการ์ดเบรฟ (แมนทิสโรว์)', () => {
  const killMantis = (inHand: string) => {
    const s = setup();
    const m = add(s, 'p1', no('นินจาพเนจร แมนทิสโรว์'), 'field', 1);
    const h = add(s, 'p1', no(inHand), 'hand');
    const src = add(s, 'p2', DARIU, 'field', 1);
    s.queue.push({ controller: 'p2', sourceId: src, steps: [{ do: 'destroyAllOpponent', filter: { types: ['spirit'] } } as Step], paidWithSoul: false, trashWhenDone: false });
    return { s: run(s), m, h };
  };
  it('มีแต่เบรฟ [วายุนินจา] = อัญเชิญไม่ได้ ลงแทรช', () => {
    const { s, m, h } = killMantis('เทพมารนินจา');
    expect(s.choice).toBeNull();
    expect(s.players.p1.trashCards).toContain(m);
    expect(s.players.p1.hand).toContain(h);
  });
  it('มีสปิริต [วายุนินจา] = ยังถามตามปกติ', () => {
    expect(killMantis('นินจาพเนจร แมนทิสโรว์').s.choice?.kind).toBe('option');
  });
});

describe('ดราฟติงคอล: "เมื่อสปิริตที่อัญเชิญด้วยเอฟเฟกต์นี้มีคอสต์ 2/3"', () => {
  it('ไม่มีคอร์วาง = ไม่ได้อัญเชิญ → ไม่นำสปิริตคู่แข่งกลับมือ', () => {
    let s = setup();
    const t = add(s, 'p1', no('สิบสองจักรพรรดิเทพแห่งปีชวด เมาชู'), 'trashCards');
    const foe = add(s, 'p2', DARIU, 'field', 1);
    const d = add(s, 'p1', no('ดราฟติงคอล'), 'hand');
    s.players.p1.trashCores = [...(s.players.p1.trashCores ?? []), ...s.players.p1.reserve];
    s.players.p1.reserve = [];
    const ab = db.get(no('ดราฟติงคอล')).abilities.find((a) => a.kind === 'magic')!;
    s.queue.push({ controller: 'p1', sourceId: d, steps: structuredClone((ab as { steps: Step[] }).steps), paidWithSoul: false, trashWhenDone: false });
    s = run(s);
    for (let i = 0; i < 6 && s.choice; i++) {
      const c = s.choice;
      s = act(s, c.kind === 'option' ? { type: 'choose', player: c.player, pick: 0 } : c.kind === 'card' ? { type: 'choose', player: c.player, pick: c.candidates[0]! } : ({ type: 'choose', player: c.player, pick: { cores: [] } } as never));
    }
    expect(s.players.p1.field).not.toContain(t);
    expect(s.players.p2.field).toContain(foe);
  });
});

describe('สกอร์-สเปียร์ (REVIVAL) ออกจากสนามระหว่างอิมาจินโจมตี (Q6212)', () => {
  it('การโจมตีดำเนินต่อ แต่ BP กลับเป็นของเบรฟเดิม', () => {
    let s = setup();
    const spear = add(s, 'p1', no('อัศวินเทพพิจิก สกอร์-สเปียร์ (REVIVAL)'), 'field', 1);
    const im = add(s, 'p1', no('สุดยอด-เทพมารอัคคี'), 'field', 1);
    s = act(s, { type: 'endMain', player: 'p1' });
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: im });
    expect(currentBp(s, db, im)).toBe(20000);
    s = structuredClone(s);
    s.players.p1.field = s.players.p1.field.filter((x) => x !== spear);
    s.players.p1.hand.push(spear);
    expect(currentBp(s, db, im)).toBe(5000);
    while (s.battle?.flash && s.players.p2.life.length === 5) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    s = act(s, { type: 'noBlock', player: 'p2' });
    expect(s.players.p2.life.length).toBe(4);
  });
});
