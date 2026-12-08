import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import { applyAction, createGame, payableCost, type Action, type GameState } from '../src';
import { enqueue, runQueue } from '../src/effects';

/**
 * Q&A ทางการ Q372 (อัปเดต 2024/10/31): เบรฟที่ร่วมร่างระหว่างการโจมตี (หลังประกาศโจมตี/ป้องกัน)
 * "[ร่วมร่าง] เมื่อสปิริตนี้โจมตี" ที่ผลเกิดทันที (ทำลาย จั่ว) ไม่ทำงาน · ที่เกิดผลจังหวะอื่น / มีผลตลอดการต่อสู้ ทำงาน
 * (ผู้เล่นรายงาน 86.7.1: มิคาซึกิ / อุสึบะคาเงโร่)
 */
const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const DARIU = no('มุฉะดาริว');
/** สปิริตคอสต์ 5+ ไม่มีเอฟเฟกต์ Lv1 ใช้คอร์ 1 (ร่วมร่างกับดาบได้) */
const BIG = db.all().find((c) => c.type === 'spirit' && c.cost >= 5 && c.effects.length === 0 && c.levels[0]?.cores === 1)!.cardNo;
const KAGERO = 'ดาบมารแมลงดำ อุสึบะคาเงโร่';

function setup(): GameState {
  const deck = Array<string>(40).fill(DARIU);
  return createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 12, firstPlayerSkipsAttackStep: false } }).state;
}
let seq = 0;
function put(s: GameState, cardNo: string, cores: number, player: 'p1' | 'p2' = 'p1'): string {
  const id = `q372-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const c = `q372-core-${++seq}`;
    s.cores[c] = { id: c, owner: player, isSoul: false };
    return c;
  });
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function act(s: GameState, a: Action): GameState {
  const r = applyAction(s, a, db);
  if (!r.ok) throw new Error(`${a.type}: ${r.error.message}`);
  let x = r.state;
  while (x.choice?.kind === 'order') x = act(x, { type: 'choose', player: x.choice.player, pick: 0 });
  return x;
}
/** ประกาศโจมตีด้วย host แล้ว p1 Flash Quick อัญเชิญเบรฟจากมือมาร่วมร่าง (หลังประกาศโจมตี) */
function attackThenQuickBrave(braveName: string): { s: GameState; host: string; brave: string } {
  let s = setup();
  const host = put(s, BIG, 1);
  const brave = `q372-brave-${++seq}`;
  s.cards[brave] = { id: brave, cardNo: no(braveName), owner: 'p1', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players.p1.hand.push(brave);
  s = act(act(s, { type: 'endMain', player: 'p1' }), { type: 'declareAttack', player: 'p1', attackerId: host });
  if (s.battle?.flash?.priority === 'p2') s = act(s, { type: 'passFlash', player: 'p2' });
  const cost = payableCost(s, db, 'p1', db.get(no(braveName)));
  const res = s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul);
  s = act(s, { type: 'summon', player: 'p1', cardId: brave, payment: res.slice(0, cost), placement: [], braveOnto: host });
  return { s, host, brave };
}

describe('Q372: เบรฟที่ร่วมร่างหลังประกาศโจมตี', () => {
  it('อุสึบะคาเงโร่ Flash ลงมาร่วมร่าง: "คู่แข่งสั่งใช้เบิร์สไม่ได้" ในการต่อสู้นี้ทำงาน · "ทำลายผู้ป้องกัน → ไลฟ์ลงแทรช" ทำงาน (ตัดสินผล)', () => {
    const { s, host, brave } = attackThenQuickBrave(KAGERO);
    expect(s.cards[host]!.braves).toContain(brave);
    expect(s.battle?.noBurst).toBe('p2');
    expect(s.battle?.lifeOnBlockerDestroyedTrash).toBe(1);
  });

  it('มิคาซึกิ (จบการต่อสู้ เซ็ทเบิร์ส → ฟื้นสภาพ) ร่วมร่างทีหลัง: ทำงานตอนจบการต่อสู้', () => {
    let s = setup();
    const host = put(s, BIG, 1);
    s = act(act(s, { type: 'endMain', player: 'p1' }), { type: 'declareAttack', player: 'p1', attackerId: host });
    // เบรฟมาร่วมร่างหลังประกาศโจมตี (เหมือน Catalyze) แล้วมีเอฟเฟกต์ในคิวทำงาน (คิวว่าง → checkLateBraves)
    const mk = `q372-mk-${++seq}`;
    s.cards[mk] = { id: mk, cardNo: no('ดาบชีพอัสนี มิคาซึกิ'), owner: 'p1', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s.cards[host]!.braves.push(mk);
    // เหมือนเบรฟถูก Catalyze มาร่วมร่างระหว่างเอฟเฟกต์: เอฟเฟกต์นั้นจบ (คิวว่าง) → checkLateBraves
    const ctx = { s, db, events: [] } as never;
    enqueue(ctx, { controller: 'p1', sourceId: host, steps: [{ do: 'draw', count: 1 }], paidWithSoul: false, trashWhenDone: false });
    runQueue(ctx);
    expect(s.battle?.endEffects.some((e) => e.sourceId === mk)).toBe(true);
  });

  it('เบรฟที่ "เมื่อโจมตี" ผลเกิดทันที (คราวน์-โซลาร์: ฟื้นสภาพสปิริต) ร่วมร่างทีหลัง: ไม่ทำงาน', () => {
    let s = setup();
    const host = put(s, BIG, 1);
    const other = put(s, DARIU, 1);
    s.cards[other]!.state = 'exhausted';
    s = act(act(s, { type: 'endMain', player: 'p1' }), { type: 'declareAttack', player: 'p1', attackerId: host });
    const cs = `q372-cs-${++seq}`;
    s.cards[cs] = { id: cs, cardNo: no('ดาบแสงแห่งนภา คราวน์-โซลาร์'), owner: 'p1', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s.cards[host]!.braves.push(cs);
    const ctx = { s, db, events: [] } as never;
    enqueue(ctx, { controller: 'p1', sourceId: host, steps: [{ do: 'draw', count: 1 }], paidWithSoul: false, trashWhenDone: false });
    runQueue(ctx);
    expect(s.choice).toBeNull();
    expect(s.cards[other]!.state).toBe('exhausted');
  });
});

describe('เบรฟที่อัญเชิญมาร่วมร่างทันที กับ "เมื่อเบรฟ…ของเราถูกอัญเชิญ"', () => {
  it('อัญเชิญดาบปีกวายุ โควจิกิริ มาร่วมร่างโดยตรง: แอคทีออนในมือทำงาน (ผู้เล่นรายงาน 86.7.3) · "เมื่อสปิริต…ถูกอัญเชิญ" ไม่ทำงาน', () => {
    let s = setup();
    const host = put(s, BIG, 1);
    const brave = `q372-kj-${++seq}`;
    s.cards[brave] = { id: brave, cardNo: no('ดาบปีกวายุ โควจิกิริ'), owner: 'p1', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    const acteon = `q372-ac-${++seq}`;
    s.cards[acteon] = { id: acteon, cardNo: no('จักรพรรดิดาบแมลง แอคทีออน'), owner: 'p1', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s.players.p1.hand.push(brave, acteon);
    const cost = payableCost(s, db, 'p1', db.get(no('ดาบปีกวายุ โควจิกิริ')));
    const res = s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul);
    s = act(s, { type: 'summon', player: 'p1', cardId: brave, payment: res.slice(0, cost), placement: [], braveOnto: host });
    expect(s.cards[host]!.braves).toContain(brave);
    expect(s.choice?.sourceId).toBe(acteon);
  });
});
