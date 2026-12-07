import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import { applyAction, canAttackWith, createGame, currentBp, payableCost, type Action, type GameState, type PlayerId } from '../src';
import { blockersFor, fieldCost } from '../src/rules';

/** SD34 + อิมาจินเบรฟ (กติกา 17 · docs/rules/17-imajin.md) */
const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const DARIU = no('มุฉะดาริว'); // แดง คอสต์ 1 BP 3000 ไม่มีเอฟเฟกต์
const CLAW = no('เดธคลอว์ดราก้อน'); // ม่วง คอสต์ 4 BP 7000 ไม่มีเอฟเฟกต์
const IMAJIN = no('เทพมารมังกร');

function setup(): GameState {
  const deck = Array<string>(40).fill(DARIU);
  return createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 12, firstPlayerSkipsAttackStep: false } }).state;
}
let seq = 0;
function put(s: GameState, player: PlayerId, cardNo: string, cores: number): string {
  const id = `t34-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const c = `t34-core-${++seq}`;
    s.cores[c] = { id: c, owner: player, isSoul: false };
    return c;
  });
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function card(s: GameState, player: PlayerId, cardNo: string, zone: 'hand' | 'trashCards'): string {
  const id = `t34-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player][zone].push(id);
  return id;
}
function act(s: GameState, action: Action): GameState {
  const r = applyAction(s, action, db);
  if (!r.ok) throw new Error(`${action.type}: ${r.error.code} ${r.error.message}`);
  let next = r.state;
  while (next.choice?.kind === 'order') next = act(next, { type: 'choose', player: next.choice.player, pick: 0 });
  return next;
}
const tryAct = (s: GameState, action: Action) => applyAction(s, action, db);
const choose = (s: GameState, pick: Extract<Action, { type: 'choose' }>['pick']) => act(s, { type: 'choose', player: s.choice!.player, pick });
const passAll = (s: GameState) => {
  let x = s;
  while (x.battle?.flash) x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
  return x;
};
const reserveFree = (s: GameState, p: PlayerId) => s.players[p].reserve.filter((c) => !s.cores[c]!.isSoul);

/** อัญเชิญเทพมารมังกรจากมือมาร่วมร่างฝั่ง side กับ host */
function summonOnto(s: GameState, host: string, side?: 'right' | 'left'): { s: GameState; im: string } {
  const im = card(s, 'p1', IMAJIN, 'hand');
  const cost = payableCost(s, db, 'p1', db.get(IMAJIN));
  s = act(s, { type: 'summon', player: 'p1', cardId: im, payment: reserveFree(s, 'p1').slice(0, cost), placement: [], braveOnto: host, ...(side ? { braveSide: side } : {}) });
  return { s, im };
}

describe('SD34 อิมาจินเบรฟ (กติกา 17)', () => {
  it('อัญเชิญมาร่วมร่างฝั่งขวา แล้วนำไปร่วมร่างฝั่งซ้ายกับอีกตัวในเมนสเต็ป: ทั้งสองตัวได้ BP+ / สี / คอสต์ · อิมาจินไม่อยู่ในสนามเป็นสปิริต', () => {
    let s = setup();
    const a = put(s, 'p1', CLAW, 1);
    const b = put(s, 'p1', CLAW, 1);
    let im: string;
    ({ s, im } = summonOnto(s, a, 'right'));
    expect(s.cards[a]!.braves).toEqual([im]);
    expect(s.cards[im]!.imagine).toEqual({ right: a });
    expect(s.players.p1.field).not.toContain(im);
    s = act(s, { type: 'brave', player: 'p1', braveId: im, hostId: b, side: 'left' });
    expect(s.cards[im]!.imagine).toEqual({ right: a, left: b });
    expect(s.cards[b]!.braves).toEqual([im]);
    for (const h of [a, b]) {
      expect(currentBp(s, db, h)).toBe(7000 + 4000);
      expect(fieldCost(s, db, h)).toBe(4 + 5);
    }
  });

  it('อัญเชิญมาร่วมร่างโดยตรงได้ทีละตัว · ฝั่งที่มีผู้ร่วมร่างแล้วใช้ซ้ำไม่ได้ · สปิริตตัวเดียวร่วมร่างได้ฝั่งเดียว', () => {
    let s = setup();
    const a = put(s, 'p1', CLAW, 1);
    const b = put(s, 'p1', CLAW, 1);
    let im: string;
    ({ s, im } = summonOnto(s, a, 'right'));
    expect(tryAct(s, { type: 'brave', player: 'p1', braveId: im, hostId: a, side: 'left' }).ok).toBe(false);
    // ย้ายฝั่งขวาไปตัว b ได้ (a หลุด)
    s = act(s, { type: 'brave', player: 'p1', braveId: im, hostId: b, side: 'right' });
    expect(s.cards[a]!.braves).toEqual([]);
    expect(s.cards[im]!.imagine).toEqual({ right: b });
  });

  it('สปิริตที่ร่วมร่างกับอิมาจิน ร่วมร่างกับเบรฟใบอื่นไม่ได้', () => {
    let s = setup();
    const a = put(s, 'p1', CLAW, 1);
    ({ s } = summonOnto(s, a, 'right'));
    const other = put(s, 'p1', no('ดาบมารแมลงดำ อุสึบะคาเงโร่'), 1);
    expect(tryAct(s, { type: 'brave', player: 'p1', braveId: other, hostId: a }).ok).toBe(false);
  });

  it('โจมตีด้วยตัวขวา = [ร่วมร่างขวา] (ทำลายสปิริตที่เสื่อมสภาพ → วางคอร์จากวอยด์) · ตัวซ้าย = [ร่วมร่างซ้าย] (เสื่อมสภาพ → จั่ว) · อิมาจินไม่เสื่อมสภาพ', () => {
    let s = setup();
    const a = put(s, 'p1', CLAW, 1);
    const b = put(s, 'p1', CLAW, 1);
    const tired = put(s, 'p2', DARIU, 1);
    s.cards[tired]!.state = 'exhausted';
    const fresh = put(s, 'p2', DARIU, 1);
    let im: string;
    ({ s, im } = summonOnto(s, a, 'right'));
    s = act(s, { type: 'brave', player: 'p1', braveId: im, hostId: b, side: 'left' });
    s = act(s, { type: 'endMain', player: 'p1' });
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: a });
    // ตัวขวา: "สามารถทำลายสปิริตที่เสื่อมสภาพ เพื่อ..." (「〜することで」 = สามารถ) → เลือกทำ → เลือกเป้า (ไม่มีให้เลือกตัวที่ฟื้นสภาพ)
    expect(s.choice?.kind).toBe('option');
    s = choose(s, 0);
    expect(s.choice?.kind).toBe('card');
    if (s.choice?.kind === 'card') expect(s.choice.candidates).toEqual([tired]);
    s = choose(s, tired);
    expect(s.players.p2.field).not.toContain(tired);
    expect(s.cards[a]!.cores.length).toBe(2);
    expect(s.cards[im]!.state).toBe('refresh');
    // จบการต่อสู้ (ไม่ป้องกัน)
    s = passAll(s);
    s = passAll(act(s, { type: 'noBlock', player: 'p2' }));
    expect(s.battle).toBeNull();
    const hand = s.players.p1.hand.length;
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: b });
    expect(s.choice?.kind).toBe('option');
    s = choose(s, 0);
    if (s.choice?.kind === 'card') s = choose(s, fresh);
    expect(s.cards[fresh]!.state).toBe('exhausted');
    expect(s.players.p1.hand.length).toBe(hand + 1);
  });

  it('ร่างต้นฝั่งหนึ่งออกจากสนาม = อิมาจินยังร่วมร่างอีกฝั่ง (Q6) · ตัวสุดท้ายออก = เลือกให้อยู่บนสนามในรูปแบบสปิริต (คอร์ 0) แต่โจมตี/ป้องกัน/ถูกเสื่อมสภาพไม่ได้', () => {
    let s = setup();
    const a = put(s, 'p1', CLAW, 1);
    const b = put(s, 'p1', CLAW, 1);
    let im: string;
    ({ s, im } = summonOnto(s, a, 'right'));
    s = act(s, { type: 'brave', player: 'p1', braveId: im, hostId: b, side: 'left' });
    s.queue = [{ controller: 'p2', sourceId: put(s, 'p2', DARIU, 1), steps: [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }], paidWithSoul: false, trashWhenDone: false }];
    s = act(s, { type: 'moveCores', player: 'p1', moves: [] });
    if (s.choice?.kind === 'card') s = choose(s, b);
    expect(s.cards[im]!.imagine).toEqual({ right: a });
    expect(s.cards[a]!.braves).toEqual([im]);
    expect(s.choice).toBeNull();
    s.queue = [{ controller: 'p2', sourceId: s.players.p2.field[0]!, steps: [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }], paidWithSoul: false, trashWhenDone: false }];
    s = act(s, { type: 'moveCores', player: 'p1', moves: [] });
    if (s.choice?.kind === 'card') s = choose(s, a);
    // braveFate: ให้อยู่บนสนามต่อ
    expect(s.choice?.kind).toBe('option');
    s = choose(s, 0);
    if (s.choice?.kind === 'placeCores') s = choose(s, { pay: [] });
    expect(s.players.p1.field).toContain(im);
    expect(s.cards[im]!.imagine).toBeUndefined();
    expect(canAttackWith(s, db, im)).toBe(false);
  });

  it('อิมาจินในรูปแบบสปิริตป้องกันไม่ได้ และไม่ถูกเลือกเป็นเป้าเสื่อมสภาพ', () => {
    let s = setup();
    const im = put(s, 'p2', IMAJIN, 0);
    put(s, 'p2', DARIU, 1);
    const atk = put(s, 'p1', CLAW, 1);
    s = act(s, { type: 'endMain', player: 'p1' });
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: atk });
    expect(blockersFor(s, db, 'p2')).not.toContain(im);
    s.queue = [{ controller: 'p1', sourceId: atk, steps: [{ do: 'exhaustOpponent', count: 1 }], paidWithSoul: false, trashWhenDone: false }];
    const r = applyAction(s, { type: 'passFlash', player: s.battle!.flash!.priority }, db);
    const st = r.ok ? r.state : s;
    if (st.choice?.kind === 'card') expect(st.choice.candidates).not.toContain(im);
  });
});

describe('SD34 การ์ดอื่น', () => {
  it('อเมทิสต์-ดราก้อน: อัญเชิญเบรฟอิมาจินจากแทรชไม่จ่ายคอสต์ → จั่ว 2', () => {
    let s = setup();
    card(s, 'p1', IMAJIN, 'trashCards');
    const dragon = card(s, 'p1', no('มังกรผลึก อเมทิสต์-ดราก้อน'), 'hand');
    const cost = payableCost(s, db, 'p1', db.get(no('มังกรผลึก อเมทิสต์-ดราก้อน')));
    const res = reserveFree(s, 'p1');
    s = act(s, { type: 'summon', player: 'p1', cardId: dragon, payment: res.slice(0, cost), placement: res.slice(cost, cost + 1) });
    const hand = s.players.p1.hand.length;
    expect(s.choice?.kind).toBe('option');
    s = choose(s, 0);
    for (let i = 0; i < 5 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'card' || c.kind === 'multiCard') s = choose(s, c.kind === 'card' ? c.candidates[0]! : ({ cards: c.candidates.slice(0, 1) } as never));
      else if (c.kind === 'option') s = choose(s, 0);
      else if (c.kind === 'placeCores') s = choose(s, { pay: [] });
      else break;
    }
    expect(s.players.p1.hand.length).toBe(hand + 2);
  });

  it('บาสคาร์ล Lv2 โจมตี: คู่แข่งไม่มีสปิริตที่มีคอร์ 2 เม็ด = ป้องกันไม่ได้', () => {
    let s = setup();
    const bas = put(s, 'p1', no('จักรพรรดิมังกรมรณะ บาสคาร์ล'), 2);
    put(s, 'p2', DARIU, 1);
    s = act(s, { type: 'endMain', player: 'p1' });
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: bas });
    expect(blockersFor(s, db, 'p2')).toEqual([]);
  });

  it('นักมวยอสรพิษ จากี้ ถูกทำลายโดยคู่แข่ง: ส่งคอร์ 3 เม็ดจากสปิริตคู่แข่ง 1 ตัวลงรีเสิร์ฟ · พระราชวังอเมทิสต์ Lv2 = จากี้กลับขึ้นมือ', () => {
    let s = setup();
    const jag = put(s, 'p1', no('นักมวยอสรพิษ จากี้'), 1);
    put(s, 'p1', no('พระราชวังโบราณแห่งอเมทิสต์'), 2);
    const big = put(s, 'p2', DARIU, 4);
    s.queue = [{ controller: 'p2', sourceId: big, steps: [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }], paidWithSoul: false, trashWhenDone: false }];
    s = act(s, { type: 'moveCores', player: 'p1', moves: [] });
    for (let i = 0; i < 6 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'card') s = choose(s, c.candidates.includes(jag) ? jag : c.candidates.includes(big) ? big : c.candidates[0]!);
      else if (c.kind === 'distribute') s = choose(s, { alloc: { [big]: 3 } } as never);
      else s = choose(s, 0);
    }
    expect(s.cards[big]!.cores.length).toBe(1);
    expect(s.players.p1.hand).toContain(jag);
  });
});
