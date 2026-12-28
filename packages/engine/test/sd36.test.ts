import { describe, expect, it } from 'vitest';
import { loadAllCards, loadSD36Cards } from '@bs/cards';
import type { Step } from '@bs/cards';
import { applyAction, createGame, payableCost, summonConditionOk, summonBanned, type Action, type GameState, type PlayerId } from '../src';

const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const DARIU = no('มุฉะดาริว'); // สีแดง คอสต์ 1 BP 3000 (Core 1/3/5) ไม่มีเอฟเฟกต์
const BRAM = 'สี่ขุนมารแห่งเพลิงนรก บรัม-ซันด์';

function setup(): GameState {
  const deck = Array<string>(40).fill(DARIU);
  return createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 12, firstPlayerSkipsAttackStep: false } }).state;
}
let seq = 0;
function put(s: GameState, player: PlayerId, cardNo: string, cores: number, soul = false): string {
  const id = `t36-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `t36-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: false };
    return coreId;
  });
  if (soul) {
    const sc = s.players[player].reserve.find((c) => s.cores[c]!.isSoul)!;
    s.players[player].reserve = s.players[player].reserve.filter((c) => c !== sc);
    coreIds[0] = sc;
  }
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function card(s: GameState, player: PlayerId, cardNo: string, zone: 'hand' | 'trashCards'): string {
  const id = `t36-card-${++seq}`;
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
const choose = (s: GameState, pick: Extract<Action, { type: 'choose' }>['pick']) => act(s, { type: 'choose', player: s.choice!.player, pick });
const option = (s: GameState, prefix: string) => {
  const c = s.choice!;
  if (c.kind !== 'option') throw new Error(`ไม่ใช่ตัวเลือก: ${c.kind} ${c.prompt}`);
  const i = c.options.findIndex((o) => o.startsWith(prefix));
  if (i < 0) throw new Error(`ไม่มีตัวเลือก "${prefix}": ${c.options.join(' | ')}`);
  return choose(s, i);
};
const queue = (s: GameState, controller: PlayerId, sourceId: string, steps: Step[]) => {
  s.queue = [...s.queue, { controller, sourceId, steps, paidWithSoul: false, trashWhenDone: false }];
};
const run = (s: GameState) => act(s, { type: 'moveCores', player: s.turnPlayer, moves: [] });
const normal = (s: GameState, p: PlayerId) => s.players[p].reserve.filter((c) => !s.cores[c]!.isSoul);

describe('SD36 (Starter Deck เทพผู้ชั่วร้าย · อัลติเมทสีแดง/เขียว)', () => {
  it('การ์ดทุกใบผูกสคริปต์ได้ และทุกบรรทัดมีสคริปต์ · ครบ 9 ใบ', () => {
    const cards = loadSD36Cards().all();
    expect(cards).toHaveLength(9);
    for (const c of cards) {
      const covered = new Set(c.abilities.map((a) => a.source));
      c.effects.forEach((_, i) => expect(covered.has(i), `${c.name} บรรทัด ${i + 1}`).toBe(true));
    }
  });

  it('ถูกห้ามอัญเชิญสปิริต (Soul Drive บรัม-ซันด์): เมจิคอัญเชิญจากแทรชแบบจ่ายคอสต์ เลือกการ์ดที่ถูกห้ามไม่ได้ ไม่เสียคอร์ (ผู้เล่นแจ้ง 86.8.9)', () => {
    let s = setup();
    const m = put(s, 'p2', DARIU, 0);
    const t = card(s, 'p2', no('ยักษ์นักสู้สวมเกราะ ราโชว'), 'trashCards');
    s.summonBans = [{ player: 'p2', turn: s.turn, maxCost: 99, types: ['spirit'], untilTurn: s.turn + 1 }];
    const reserve = s.players.p2.reserve.length;
    queue(s, 'p2', m, [{ do: 'summonFromTrash', filter: { types: ['spirit', 'brave'] } }]);
    s = run(s);
    expect(s.choice).toBeNull();
    expect(s.players.p2.trashCards).toContain(t);
    expect(s.players.p2.reserve).toHaveLength(reserve);
  });

  it('เงื่อนไขอัญเชิญ "ไลฟ์เราตั้งแต่ 2 ขึ้นไป"', () => {
    const s = setup();
    const b = card(s, 'p1', no('บาร์กอยล์'), 'hand');
    expect(summonConditionOk(s, db, b)).toBe(true);
    s.players.p1.trashCores.push(...s.players.p1.life.splice(0, s.players.p1.life.length - 1));
    expect(summonConditionOk(s, db, b)).toBe(false);
  });

  it('บรัม-ซันด์ Soul Drive: ทำลายสปิริตคู่แข่งทั้งหมด + คู่แข่งอัญเชิญการ์ดสปิริตไม่ได้ในเทิร์นถัดไป (หมดผลเทิร์นของเราถัดไป)', () => {
    let s = setup();
    const bram = put(s, 'p1', no(BRAM), 2, true); // Lv3
    const f1 = put(s, 'p2', DARIU, 1);
    const f2 = put(s, 'p2', DARIU, 3);
    s = act(act(s, { type: 'endMain', player: 'p1' }), { type: 'declareAttack', player: 'p1', attackerId: bram });
    s = option(s, 'Soul Drive');
    expect(s.players.p2.field).not.toContain(f1);
    expect(s.players.p2.field).not.toContain(f2);
    const def = db.get(DARIU);
    expect(summonBanned(s, db, 'p2', def)).toBe(true);
    const next = { ...s, turn: s.turn + 1 };
    expect(summonBanned(next, db, 'p2', def)).toBe(true);
    const after = { ...s, turn: s.turn + 2 };
    expect(summonBanned(after, db, 'p2', def)).toBe(false);
  });

  it('บรัม-ซันด์ Lv5: หลัง Soul Drive ของตัวเอง ให้ Soul Drive ของอัลติเมทเราอีก 1 อย่างทำงาน (เกมละครั้ง)', () => {
    let s = setup();
    const bram = put(s, 'p1', no(BRAM), 5, true); // Lv5 (เอาโซลคอร์ออกแล้วยังเหลือ 4 = Lv5)
    const dusk = put(s, 'p1', no('อัศวินมืด ดัสก์ดราก้อน'), 1);
    s.cards[dusk]!.state = 'exhausted';
    put(s, 'p2', DARIU, 1);
    s = act(act(s, { type: 'endMain', player: 'p1' }), { type: 'declareAttack', player: 'p1', attackerId: bram });
    s = option(s, 'Soul Drive');
    s = option(s, 'Soul Drive: อัศวินมืด'); // ตัวเลือก: บรัม-ซันด์เอง / ดัสก์ดราก้อน
    expect(s.cards[dusk]!.state).toBe('refresh');
    expect(s.usedOncePerGame).toContain('p1:sd36-bram');
  });

  it('บีทเทิลกอน: เมนสเต็ปของเรา นับเป็นสปิริตในเงื่อนไขอัญเชิญ (อัลติเมท ดรากซอรัส: สปิริตสีแดง 1 ตัว)', () => {
    const s = setup();
    const target = card(s, 'p1', no('อัลติเมท ดรากซอรัส'), 'hand');
    expect(summonConditionOk(s, db, target, { paidWithSoul: false })).toBe(false);
    put(s, 'p1', no('บีทเทิลกอน'), 1);
    expect(summonConditionOk(s, db, target, { paidWithSoul: false })).toBe(true);
  });

  it('อาณาเขตเทพผู้ชั่วร้าย Lv2: อัญเชิญอัลติเมทที่เงื่อนไขไม่ครบได้ โดยเสื่อมสภาพเน็กซัสนี้', () => {
    let s = setup();
    const nx = put(s, 'p1', no('อาณาเขตเทพผู้ชั่วร้าย'), 1);
    const bram = card(s, 'p1', no(BRAM), 'hand'); // ไลฟ์ 5 > 3 = เงื่อนไขไม่ครบ
    expect(summonConditionOk(s, db, bram, { exhaust: false })).toBe(false);
    expect(summonConditionOk(s, db, bram)).toBe(true);
    const res = normal(s, 'p1');
    s = act(s, { type: 'summon', player: 'p1', cardId: bram, payment: res.slice(0, payableCost(s, db, 'p1', db.get(no(BRAM)))), placement: res.slice(payableCost(s, db, 'p1', db.get(no(BRAM))), payableCost(s, db, 'p1', db.get(no(BRAM))) + 1) });
    expect(s.players.p1.field).toContain(bram);
    expect(s.cards[nx]!.state).toBe('exhausted');
  });

  it('อาณาเขตเทพผู้ชั่วร้าย: อัญเชิญด้วยเอฟเฟกต์ก็ใช้ได้ (เสื่อมสภาพเน็กซัสนี้)', () => {
    let s = setup();
    const nx = put(s, 'p1', no('อาณาเขตเทพผู้ชั่วร้าย'), 1);
    const src = put(s, 'p1', DARIU, 1);
    const bram = card(s, 'p1', no(BRAM), 'hand');
    queue(s, 'p1', src, [{ do: 'summonFromHandFree', filter: { types: ['ultimate'] } }]);
    s = run(s);
    for (let i = 0; i < 5 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'card') s = choose(s, bram);
      else if (c.kind === 'placeCores') s = choose(s, { pay: normal(s, 'p1').slice(0, 1) });
      else if (c.kind === 'option') s = choose(s, 0);
      else break;
    }
    expect(s.players.p1.field).toContain(bram);
    expect(s.cards[nx]!.state).toBe('exhausted');
  });

  it('คริเก็ตส์ Lv4: เทิร์นของเรา [เมื่อถูกอัญเชิญ] ของสปิริตแดง/เขียว ไม่ทำงานตอนอัญเชิญ แต่ทำงานตอนโจมตีแทน', () => {
    let s = setup();
    put(s, 'p1', no('นักบวชเทพผู้ชั่วร้าย คริเก็ตส์'), 3); // Lv4
    const res = normal(s, 'p1');
    // ดร็อปล็อป (SD35 สีเขียว): เมื่อถูกอัญเชิญ = วางคอร์จากวอยด์ที่รีเสิร์ฟ
    const drop = card(s, 'p1', no('สัตว์กระโดดลำดับที่สอง ดร็อปล็อป'), 'hand');
    s = act(s, { type: 'summon', player: 'p1', cardId: drop, payment: res.slice(0, 3), placement: res.slice(3, 4) });
    const reserve = s.players.p1.reserve.length;
    expect(s.choice).toBeNull();
    s = act(act(s, { type: 'endMain', player: 'p1' }), { type: 'declareAttack', player: 'p1', attackerId: drop });
    expect(s.players.p1.reserve.length).toBe(reserve + 1);
  });

  it('ดัสก์ดราก้อน Lv4: อัลติเมทสีแดง/เขียวของเราโจมตี = คู่แข่งสั่งใช้เบิร์สไม่ได้', () => {
    let s = setup();
    put(s, 'p1', no('อัศวินมืด ดัสก์ดราก้อน'), 3);
    const atk = put(s, 'p1', no('บาร์กอยล์'), 1);
    const burst = card(s, 'p2', no('ไดนาเบิร์สต์'), 'hand');
    s.players.p2.hand = s.players.p2.hand.filter((c) => c !== burst);
    s.players.p2.burst = burst;
    const life = s.players.p2.life.length;
    s = act(act(s, { type: 'endMain', player: 'p1' }), { type: 'declareAttack', player: 'p1', attackerId: atk });
    for (let i = 0; i < 10 && s.battle; i++) {
      const c = s.choice;
      if (c?.kind === 'option') s = choose(s, Math.max(0, c.options.findIndex((o) => o.startsWith('ไม่'))));
      else if (c) s = choose(s, null);
      else if (s.battle.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
      else if (s.battle.step === 'declareBlock') s = act(s, { type: 'noBlock', player: 'p2' });
      else break;
    }
    expect(s.players.p2.life).toHaveLength(life - 1);
    expect(s.players.p2.burst).toBe(burst);
  });

  it('เมทาริเฟล [Soul Burst]: "ทำลายสปิริตของคู่แข่ง BP รวมไม่เกิน 20000" ไม่รวมอัลติเมท (ผู้เล่นแจ้ง 86.8.9: บาร์กอยล์ถูกทำลาย)', () => {
    let s = setup();
    const spirit = put(s, 'p1', DARIU, 1);
    const ult = put(s, 'p1', no('บาร์กอยล์'), 1);
    const burst = card(s, 'p2', no('เคานต์เปลือกแข็ง เมทาริเฟล'), 'hand');
    s.players.p2.hand = s.players.p2.hand.filter((c) => c !== burst);
    s.players.p2.burst = burst;
    // โซลเบิร์ส: จ่ายด้วยโซลคอร์ = ต้องมีโซลคอร์ในรีเสิร์ฟ (ค่าเริ่มต้นมีอยู่แล้ว)
    queue(s, 'p1', spirit, [{ do: 'draw', count: 1 }]);
    s = run(s);
    const seen: string[][] = [];
    for (let i = 0; i < 20 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'option') s = choose(s, Math.max(0, c.options.findIndex((o) => o.startsWith('เปิด'))));
      else if (c.kind === 'card' || c.kind === 'multiCard') {
        seen.push([...c.candidates]);
        expect(c.prompt).not.toContain('อัลติเมท'); // คำถามต้องไม่ชวนให้เข้าใจว่าเลือกอัลติเมทได้ (86.16.4)
        s = choose(s, c.kind === 'card' ? c.candidates[0]! : { cards: [c.candidates[0]!] });
      } else break; // วางคอร์อัญเชิญเมทาริเฟล = ทำลายจบแล้ว
    }
    expect(seen.flat()).not.toContain(ult);
    expect(s.players.p1.field).toContain(ult);
    expect(s.players.p1.field).not.toContain(spirit);
  });

  it('เมทาริเฟล ที่ฮิกันสั่งใช้ด้วย Catalyze: เลือกอัลติเมทของคู่แข่งได้ด้วย (ผู้เล่นรายงาน 86.16.4)', () => {
    let s = setup();
    const higan = put(s, 'p1', no('มือปืนผู้ชี้นำ ฮิกัน'), 3, true);
    const spirit = put(s, 'p2', DARIU, 1);
    const ult = put(s, 'p2', no('อัลติเมท ซันเด-มิลเลียน'), 1);
    const burst = card(s, 'p1', no('เคานต์เปลือกแข็ง เมทาริเฟล'), 'hand');
    s.players.p1.hand = s.players.p1.hand.filter((c) => c !== burst);
    s.players.p1.burst = burst;
    s = act(s, { type: 'endMain', player: 'p1' });
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: higan });
    s = option(s, 'ส่ง (โซลคอร์) ลงแทรช');
    for (let i = 0; i < 5 && s.choice && s.choice.kind !== 'multiCard'; i++) s = s.choice.kind === 'card' ? choose(s, s.choice.candidates[0]!) : option(s, '');
    const c = s.choice!;
    if (c.kind !== 'multiCard') throw new Error(`ไม่ใช่การเลือกเป้า: ${c.kind} ${c.prompt}`);
    expect([...c.candidates].sort()).toEqual([spirit, ult].sort());
    expect(c.prompt).toContain('สปิริต/อัลติเมท');
    s = choose(s, { cards: [ult, spirit] });
    expect(s.players.p2.field).not.toContain(ult);
    expect(s.players.p2.field).not.toContain(spirit);
  });

  it('อีวิลดรอว์: จ่ายด้วยโซลคอร์ = จั่ว 2 + ทำลายสปิริต BP ไม่เกิน 4000', () => {
    let s = setup();
    const foe = put(s, 'p2', DARIU, 1);
    const ed = card(s, 'p1', no('อีวิลดรอว์'), 'hand');
    const hand = s.players.p1.hand.length;
    queue(s, 'p1', ed, [{ do: 'draw', count: 2 }, { do: 'when', if: { paidWithSoul: true }, steps: [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'], maxBp: 4000 } }] }]);
    s.queue[s.queue.length - 1]!.paidWithSoul = true;
    s = run(s);
    if (s.choice?.kind === 'card') s = choose(s, foe);
    expect(s.players.p1.hand.length).toBe(hand + 2);
    expect(s.players.p2.field).not.toContain(foe);
  });
});
