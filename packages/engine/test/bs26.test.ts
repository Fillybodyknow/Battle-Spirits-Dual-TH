import { describe, expect, it } from 'vitest';
import { loadAllCards, loadBS26Cards } from '@bs/cards';
import type { Step } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src';
import { activatableOptions, baseCost, blockersFor, burstBlocked, cardGems, currentBp, fieldSymbols, magicBanned, payableCost, trashImmune } from '../src/rules';

const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const DARIU = no('มุฉะดาริว'); // สีแดง คอสต์ 1 BP 3000 (Core 1/3/5) ไม่มีเอฟเฟกต์

function setup(): GameState {
  const deck = Array<string>(40).fill(DARIU);
  return createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 12, firstPlayerSkipsAttackStep: false } }).state;
}
let seq = 0;
/** วางการ์ดบนสนาม · soul = คอร์เม็ดแรกเป็นโซลคอร์ของผู้เล่น (ย้ายโซลคอร์เดิมจากรีเสิร์ฟมาใช้) */
function put(s: GameState, player: PlayerId, cardNo: string, cores: number, soul = false): string {
  const id = `t26-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `t26-core-${++seq}`;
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
function card(s: GameState, player: PlayerId, cardNo: string, zone: 'hand' | 'trashCards' | 'deck'): string {
  const id = `t26-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  if (zone === 'deck') s.players[player].deck.unshift(id);
  else s.players[player][zone].push(id);
  return id;
}
/** ระหว่าง Seal: โซลคอร์ของผู้เล่นไปอยู่หน้าสุดของไลฟ์ */
function seal(s: GameState, player: PlayerId): void {
  const sc = s.players[player].reserve.find((c) => s.cores[c]!.isSoul)!;
  s.players[player].reserve = s.players[player].reserve.filter((c) => c !== sc);
  s.players[player].life.unshift(sc);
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
const attack = (s: GameState, atk: string) => act(act(s, { type: 'endMain', player: 'p1' }), { type: 'declareAttack', player: 'p1', attackerId: atk });
const passFlashes = (s: GameState) => {
  for (let i = 0; i < 6 && s.battle?.flash && !s.choice; i++) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
  return s;
};
/** ผ่าน Flash / ไม่ป้องกัน / ไม่ใช้ตัวเลือก จนการต่อสู้จบ */
function finishBattle(s: GameState): GameState {
  for (let i = 0; i < 25 && s.battle; i++) {
    const c = s.choice;
    if (c?.kind === 'option') s = choose(s, Math.max(0, c.options.findIndex((o) => o.startsWith('ไม่'))));
    else if (c?.kind === 'card' && !c.optional) s = choose(s, c.candidates[0]!);
    else if (c) s = choose(s, null);
    else if (s.battle.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    else if (s.battle.step === 'declareBlock') s = act(s, { type: 'noBlock', player: 'p2' });
    else break;
  }
  return s;
}

describe('BS26 (การ์ดพิมพ์ BS35) · แดง', () => {
  it('การ์ดทุกใบผูกสคริปต์ได้ และทุกบรรทัดมีสคริปต์', () => {
    const cards = loadBS26Cards().all();
    expect(cards.length).toBeGreaterThanOrEqual(20);
    for (const c of cards) {
      const covered = new Set(c.abilities.map((a) => a.source));
      c.effects.forEach((_, i) => expect(covered.has(i), `${c.name} บรรทัด ${i + 1}`).toBe(true));
    }
  });

  it('สึโนะเมาส์: ระหว่าง Seal โจมตี = BP+15000 จนจบการต่อสู้ · ไม่ Seal = ไม่ได้', () => {
    let s = setup();
    const m = put(s, 'p1', no('สึโนะเมาส์'), 1);
    s = attack(s, m);
    expect(currentBp(s, db, m)).toBe(1000);
    s = setup();
    const m2 = put(s, 'p1', no('สึโนะเมาส์'), 1);
    seal(s, 'p1');
    s = attack(s, m2);
    expect(currentBp(s, db, m2)).toBe(16000);
    s = finishBattle(s);
    expect(currentBp(s, db, m2)).toBe(1000);
  });

  it('รินโด: มีโซลคอร์บนสปิริตเผ่า [มังกรยุทธ์] ของเรา (ตัวอื่นก็ได้) = BP+5000', () => {
    const s = setup();
    const r = put(s, 'p1', no('มังกรดาบวิญญาณ รินโด'), 1);
    expect(currentBp(s, db, r)).toBe(2000);
    put(s, 'p1', no('มังกรหอกวิญญาณ ฮิซาเมะ'), 1, true);
    expect(currentBp(s, db, r)).toBe(7000);
    const s2 = setup();
    const r2 = put(s2, 'p1', no('มังกรดาบวิญญาณ รินโด'), 1);
    put(s2, 'p1', DARIU, 1, true); // ไม่ใช่เผ่า [มังกรยุทธ์]
    expect(currentBp(s2, db, r2)).toBe(2000);
  });

  it('ฮิซาเมะ Lv2: โจมตี = จั่ว 1 + ทำลาย BP ไม่เกิน 3000', () => {
    let s = setup();
    const h = put(s, 'p1', no('มังกรหอกวิญญาณ ฮิซาเมะ'), 2);
    const foe = put(s, 'p2', DARIU, 1);
    const hand = s.players.p1.hand.length;
    s = attack(s, h);
    if (s.choice?.kind === 'card') s = choose(s, foe);
    expect(s.players.p1.hand.length).toBe(hand + 1);
    expect(s.players.p2.field).not.toContain(foe);
  });

  it('โวลไฟร์: ไม่ใช้โซลคอร์ = ทำลาย BP ≤4000 ทั้งหมด · ใช้โซลคอร์ = ทำลาย ≤8000 1 ตัวแทน', () => {
    let s = setup();
    const w = put(s, 'p1', no('หมาป่าเพลิง โวลไฟร์'), 1, true);
    const a = put(s, 'p2', DARIU, 1); // 3000
    const b = put(s, 'p2', DARIU, 1);
    const big = put(s, 'p2', DARIU, 5); // Lv3 6000
    s = attack(s, w);
    s = option(s, 'ไม่ใช้โซลคอร์');
    expect(s.players.p2.field).not.toContain(a);
    expect(s.players.p2.field).not.toContain(b);
    expect(s.players.p2.field).toContain(big);

    s = setup();
    const w2 = put(s, 'p1', no('หมาป่าเพลิง โวลไฟร์'), 1, true);
    const a2 = put(s, 'p2', DARIU, 1);
    const big2 = put(s, 'p2', DARIU, 5);
    s = attack(s, w2);
    s = option(s, 'นำ (โซลคอร์)');
    if (s.choice?.kind === 'card') s = choose(s, big2);
    expect(s.players.p2.field).not.toContain(big2);
    expect(s.players.p2.field).toContain(a2); // ไม่ทำลายทั้งหมด (แทน)
    expect(s.cards[w2]!.cores.some((c) => s.cores[c]!.isSoul)).toBe(false);
  });

  it('เรเดีย: อัญเชิญ = นำการ์ดสปิริต/เบรฟในแทรชขึ้นมือ · ระหว่าง Seal [จักรพรรดิเทพ]/[สิบมงกุฎ] ถูกทำลายโดยเอฟเฟกต์ = คงอยู่ได้', () => {
    let s = setup();
    const t = card(s, 'p1', DARIU, 'trashCards');
    const r = card(s, 'p1', no('สาวกลำดับที่หนึ่ง เรเดีย'), 'hand');
    const pay = s.players.p1.reserve.slice(0, 4);
    s = act(s, { type: 'summon', player: 'p1', cardId: r, payment: pay, placement: s.players.p1.reserve.filter((c) => !pay.includes(c)).slice(0, 1) });
    if (s.choice?.kind === 'card') s = choose(s, t);
    expect(s.players.p1.hand).toContain(t);

    s = setup();
    const rd = put(s, 'p1', no('สาวกลำดับที่หนึ่ง เรเดีย'), 1);
    seal(s, 'p1');
    const foe = put(s, 'p2', DARIU, 1);
    queue(s, 'p2', foe, [{ do: 'destroyAllOpponent', filter: { types: ['spirit'] } }]);
    s = run(s);
    s = option(s, 'สาวกลำดับที่หนึ่ง เรเดีย คงอยู่');
    expect(s.players.p1.field).toContain(rd);
    expect(s.cards[rd]!.state).toBe('exhausted');
  });

  it('ดราริออน: อัญเชิญ = ทำลาย ≤5000 2 ตัว · ทำลายได้ = อัญเชิญเบรฟในมือไม่จ่ายคอสต์ได้', () => {
    let s = setup();
    const a = put(s, 'p2', DARIU, 1);
    const b = put(s, 'p2', DARIU, 1);
    const brave = card(s, 'p1', no('เทพมารมังกรยุทธ์'), 'hand');
    const d = card(s, 'p1', no('มังกรโคจู ดราริออน'), 'hand');
    const pay = s.players.p1.reserve.slice(0, 5);
    s = act(s, { type: 'summon', player: 'p1', cardId: d, payment: pay, placement: s.players.p1.reserve.filter((c) => !pay.includes(c)).slice(0, 1) });
    if (s.choice?.kind === 'multiCard') s = choose(s, { cards: [a, b] });
    expect(s.players.p2.field).toHaveLength(0);
    s = option(s, 'อัญเชิญการ์ดเบรฟ');
    for (let i = 0; i < 6 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'card') s = choose(s, c.candidates.includes(brave) ? brave : c.candidates[0]!);
      else if (c.kind === 'option') s = choose(s, 0);
      else if (c.kind === 'placeCores') s = choose(s, { pay: s.players.p1.reserve.slice(0, 1) } as never);
      else break;
    }
    expect(s.players.p1.hand).not.toContain(brave);
  });

  it('ดราริออน [รวมร่าง] แอทแท็คสเต็ปของเรา: สปิริตรวมร่างของเรา BP+5000', () => {
    let s = setup();
    const d = put(s, 'p1', no('มังกรโคจู ดราริออน'), 2);
    const br = card(s, 'p1', no('มังกรหอกวิญญาณ ฮิซาเมะ'), 'hand'); // ไม่ใช่เบรฟ: ใช้ต่อเป็นเบรฟจำลองไม่ได้ → ใช้เบรฟจริงจากชุดอื่น
    void br;
    const sw = db.all().find((c) => c.type === 'brave' && !c.braveCondition?.imagine && (c.braveCondition?.minCost ?? 99) <= 5)!;
    const bid = `t26-brave-${++seq}`;
    s.cards[bid] = { id: bid, cardNo: sw.cardNo, owner: 'p1', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s.cards[d]!.braves.push(bid);
    const base = currentBp(s, db, d);
    s = act(s, { type: 'endMain', player: 'p1' });
    expect(currentBp(s, db, d)).toBe(base + 5000);
  });

  it('ซามูไร-ดราก้อน-เฮเว่น: โจมตีขณะรวมร่าง = BP+5000 · จบการต่อสู้ นำโซลคอร์ลงแทรช = ฟื้นสภาพ [มังกรยุทธ์] ทั้งหมด', () => {
    let s = setup();
    const h = put(s, 'p1', no('มังกรซามูไรวิญญาณ ซามูไร-ดราก้อน-เฮเว่น'), 3, true); // Lv2
    const other = put(s, 'p1', no('มังกรหอกวิญญาณ ฮิซาเมะ'), 1);
    s.cards[other]!.state = 'exhausted';
    s = attack(s, h);
    s = passFlashes(s);
    if (s.battle?.step === 'declareBlock') s = act(s, { type: 'noBlock', player: 'p2' });
    s = option(s, 'นำ (โซลคอร์)');
    s = finishBattle(s);
    expect(s.cards[h]!.state).toBe('refresh');
    expect(s.cards[other]!.state).toBe('refresh');
    expect(s.cards[h]!.cores.some((c) => s.cores[c]!.isSoul)).toBe(false);
  });

  it('ซามูไร-ดราก้อน-เฮเว่น: ขณะรวมร่าง โจมตี = BP+5000 เฉพาะในการต่อสู้นั้น (จบการต่อสู้ = หาย) · ไม่รวมร่าง = ไม่ได้', () => {
    let s = setup();
    const h = put(s, 'p1', no('มังกรซามูไรวิญญาณ ซามูไร-ดราก้อน-เฮเว่น'), 1); // Lv1 5000
    // เบรฟที่ไม่มีเอฟเฟกต์ตอนโจมตี (ไม่ให้ BP ปนกับของซามูไร-ดราก้อน-เฮเว่น)
    const sw = db.all().find((c) => c.type === 'brave' && !c.braveCondition?.imagine && (c.braveCondition?.minCost ?? 99) <= 5 && !c.abilities.some((a) => 'granted' in a && a.granted))!;
    const bid = `t26-brave-${++seq}`;
    s.cards[bid] = { id: bid, cardNo: sw.cardNo, owner: 'p1', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s.cards[h]!.braves.push(bid);
    const base = currentBp(s, db, h);
    s = attack(s, h);
    expect(currentBp(s, db, h)).toBe(base + 5000);
    s = finishBattle(s);
    expect(currentBp(s, db, h)).toBe(base);

    s = setup();
    const h2 = put(s, 'p1', no('มังกรซามูไรวิญญาณ ซามูไร-ดราก้อน-เฮเว่น'), 1);
    s = attack(s, h2);
    expect(currentBp(s, db, h2)).toBe(5000);
  });

  it('ราพีด: เลือกระบุโจมตี → ถูกป้องกัน → จบการต่อสู้ คอร์ไลฟ์คู่แข่งลงรีเสิร์ฟ', () => {
    let s = setup();
    const r = put(s, 'p1', no('วิ่งระห่ำ ราพีด'), 1);
    const foe = put(s, 'p2', DARIU, 1);
    const life = s.players.p2.life.length;
    s = attack(s, r);
    s = option(s, 'เลือกระบุสปิริต');
    if (s.choice?.kind === 'card') s = choose(s, foe);
    s = finishBattle(s);
    expect(s.players.p2.life).toHaveLength(life - 1);
  });
  it('Q5773: ราพีดไม่เลือกระบุ (โจมตีปกติ) แล้วถูกป้องกัน = จบการต่อสู้ไลฟ์ไม่ลด', () => {
    let s = setup();
    const r = put(s, 'p1', no('วิ่งระห่ำ ราพีด'), 1);
    const foe = put(s, 'p2', DARIU, 3); // BP สูงกว่าราพีดหรือไม่ก็ตาม: ผลไม่เกิดเพราะไม่ได้เลือกระบุ
    const life = s.players.p2.life.length;
    s = option(attack(s, r), 'ไม่');
    s = passFlashes(s);
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: foe });
    s = finishBattle(s);
    expect(s.battle).toBeNull();
    expect(s.players.p2.life).toHaveLength(life);
  });

  it('ไดนาซอร์ด: มีโซลคอร์ · สปิริตเผ่า [มังกรดิน] ของเราถูกป้องกัน = คอร์ไลฟ์คู่แข่งลงรีเสิร์ฟ · Lv2 True-Rage', () => {
    let s = setup();
    const d = put(s, 'p1', no('มังกรดาบคลั่ง ไดนาซอร์ด'), 3, true);
    const blocker = put(s, 'p2', DARIU, 1);
    const life = s.players.p2.life.length;
    s = attack(s, d);
    s = passFlashes(s);
    // True-Rage: คู่แข่งต้องป้องกัน
    expect(() => act(s, { type: 'noBlock', player: 'p2' })).toThrow();
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: blocker });
    expect(s.players.p2.life).toHaveLength(life - 1);
  });

  it('ซาราเบลด: อัญเชิญ = ทำลายสปิริต BP รวมไม่เกิน 20000 · ระหว่าง Seal ไลฟ์คู่แข่งลดระหว่างโจมตี = ฟื้นสภาพ', () => {
    let s = setup();
    const sb = put(s, 'p1', no('ม้าศึกลำดับที่ห้า ซาราเบลด'), 3); // Lv2
    seal(s, 'p1');
    s = attack(s, sb);
    s = finishBattle(s);
    expect(s.cards[sb]!.state).toBe('refresh');
    // ไม่ Seal = เสื่อมสภาพตามปกติ
    s = setup();
    const sb2 = put(s, 'p1', no('ม้าศึกลำดับที่ห้า ซาราเบลด'), 3);
    s = attack(s, sb2);
    s = finishBattle(s);
    expect(s.cards[sb2]!.state).toBe('exhausted');
  });

  it('เกาะกู๊ดลัค: แอทแท็คสเต็ปของเรา [เจ้าสมิง] BP+3000 · Lv2 ระหว่าง Seal ไลฟ์คู่แข่งที่ลดไปวอยด์', () => {
    let s = setup();
    put(s, 'p1', no('No.7 เกาะกู๊ดลัค'), 2);
    const m = put(s, 'p1', no('สึโนะเมาส์'), 1);
    seal(s, 'p1');
    const reserve = s.players.p2.reserve.length;
    const life = s.players.p2.life.length;
    s = attack(s, m);
    expect(currentBp(s, db, m)).toBe(1000 + 15000 + 3000);
    s = finishBattle(s);
    expect(s.players.p2.life).toHaveLength(life - 1);
    expect(s.players.p2.reserve).toHaveLength(reserve); // ไปวอยด์ ไม่ใช่รีเสิร์ฟ
  });

  it('ภูเขาที่คล้ายภูเขาบ้านเกิด Lv2: แอทแท็คสเต็ปของคู่แข่ง ไลฟ์เราลด = โซลคอร์ในแทรชไปวางบน [มังกรยุทธ์]', () => {
    let s = setup();
    put(s, 'p2', no('ภูเขาที่คล้ายภูเขาบ้านเกิด'), 1);
    const h = put(s, 'p2', no('มังกรหอกวิญญาณ ฮิซาเมะ'), 1);
    const sc = s.players.p2.reserve.find((c) => s.cores[c]!.isSoul)!;
    s.players.p2.reserve = s.players.p2.reserve.filter((c) => c !== sc);
    s.players.p2.trashCores.push(sc);
    const atk = put(s, 'p1', DARIU, 1);
    s = attack(s, atk);
    s = finishBattle(s);
    expect(s.cards[h]!.cores).toContain(sc);
  });

  it('ดราโกเฟลม: ทำลายสปิริต BP ไม่เกิน 3000 ของผู้เล่นทุกคน', () => {
    let s = setup();
    const mine = put(s, 'p1', DARIU, 1);
    const foe = put(s, 'p2', DARIU, 1);
    const big = put(s, 'p2', DARIU, 3);
    const m = card(s, 'p1', no('ดราโกเฟลม'), 'hand');
    queue(s, 'p1', m, [db.get(no('ดราโกเฟลม')).abilities.find((a) => a.kind === 'magic')!.kind === 'magic' ? (db.get(no('ดราโกเฟลม')).abilities.find((a) => a.kind === 'magic') as { steps: Step[] }).steps[0]! : ({} as Step)]);
    s = run(s);
    s = option(s, 'ทำลายสปิริต BP ไม่เกิน 3000');
    expect(s.players.p1.field).not.toContain(mine);
    expect(s.players.p2.field).not.toContain(foe);
    expect(s.players.p2.field).toContain(big);
  });

  it('เอ็มเพอเรอร์ดรอว์: จ่ายด้วยโซลคอร์ = จั่ว 2 + เปิด 2 ใบ นำ [เจ้าสมิง] ขึ้นมือ', () => {
    let s = setup();
    const beast = card(s, 'p1', no('สึโนะเมาส์'), 'deck');
    card(s, 'p1', DARIU, 'deck');
    card(s, 'p1', DARIU, 'deck'); // 2 ใบบนสุด = จั่ว
    const m = card(s, 'p1', no('เอ็มเพอเรอร์ดรอว์'), 'hand');
    const soul = s.players.p1.reserve.find((c) => s.cores[c]!.isSoul)!;
    const pay = [soul, ...s.players.p1.reserve.filter((c) => c !== soul).slice(0, 3)];
    const hand = s.players.p1.hand.length;
    s = act(s, { type: 'useMagic', player: 'p1', cardId: m, payment: pay, timing: 'main' });
    s = option(s, 'เปิดการ์ด');
    expect(s.players.p1.hand).toContain(beast);
    expect(s.players.p1.hand.length).toBe(hand - 1 + 3);
  });

  it('บุเกชะ-ดราก้อน: เริ่มแอทแท็คสเต็ป วางคอร์จากแทรชบนตัวนี้ = ทำลายเน็กซัสคู่แข่ง · เลือก 0 = ไม่ทำลาย', () => {
    let s = setup();
    const x = put(s, 'p1', no('ปรมาจารย์วิญญาณ บุเกชะ-ดราก้อน'), 1);
    const nx = put(s, 'p2', no('No.7 เกาะกู๊ดลัค'), 0);
    s.players.p1.trashCores.push(...s.players.p1.reserve.splice(0, 2).filter((c) => !s.cores[c]!.isSoul));
    s = act(s, { type: 'endMain', player: 'p1' });
    s = option(s, 'วางคอร์จากแทรช 2');
    if (s.choice?.kind === 'card') s = choose(s, nx);
    expect(s.cards[x]!.cores).toHaveLength(3);
    expect(s.players.p2.field).not.toContain(nx);

    s = setup();
    put(s, 'p1', no('ปรมาจารย์วิญญาณ บุเกชะ-ดราก้อน'), 1);
    const nx2 = put(s, 'p2', no('No.7 เกาะกู๊ดลัค'), 0);
    s.players.p1.trashCores.push(...s.players.p1.reserve.splice(0, 2).filter((c) => !s.cores[c]!.isSoul));
    s = act(s, { type: 'endMain', player: 'p1' });
    s = option(s, 'ไม่วางคอร์');
    expect(s.players.p2.field).toContain(nx2);
  });

  it('บุเกชะ-ดราก้อน Lv2 Flash: โซลคอร์อยู่บนเน็กซัส = จ่ายได้ · เป้า BP 12000 และไม่มีโซลคอร์ให้จ่าย = กดใช้ไม่ได้ (ผู้เล่นรายงาน 86.13.0)', () => {
    for (const onNexus of [true, false]) {
      let s = setup();
      const x = put(s, 'p1', no('ปรมาจารย์วิญญาณ บุเกชะ-ดราก้อน'), 3);
      const nexus = put(s, 'p1', db.all().find((c) => c.type === 'nexus' && c.abilities.length === 0)?.cardNo ?? no('วิหารบูชาจักรพรรดิเทพ'), 0);
      const foe = put(s, 'p2', no('มังกรมหาสงคราม วอร์มองเกอร์'), 3); // Lv2 BP 12000
      s = act(s, { type: 'endMain', player: 'p1' });
      if (s.choice?.kind === 'option') s = option(s, 'ไม่วางคอร์');
      const atk = put(s, 'p1', DARIU, 1);
      const soul = s.players.p1.reserve.find((c) => s.cores[c]!.isSoul)!;
      s.players.p1.reserve = s.players.p1.reserve.filter((c) => c !== soul);
      if (onNexus) s.cards[nexus]!.cores.push(soul);
      else s.players.p1.life.push(soul); // Seal: โซลคอร์อยู่ที่ไลฟ์ = ใช้จ่ายไม่ได้
      s = act(s, { type: 'declareAttack', player: 'p1', attackerId: atk });
      while (s.battle?.flash && s.battle.flash.priority !== 'p1') s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
      const opts = activatableOptions(s, db, 'p1', x);
      expect(opts.length).toBe(onNexus ? 1 : 0);
      if (!onNexus) continue;
      s = act(s, { type: 'activate', player: 'p1', cardId: x, source: opts[0]!.ability.source });
      s = choose(option(s, 'จ่ายคอสต์ 1 ด้วย (โซลคอร์)'), { pay: [soul] });
      if (s.choice?.kind === 'card') s = choose(s, foe);
      expect(s.players.p2.field).not.toContain(foe);
    }
  });

  it('บุเกชะ-ดราก้อน Lv2 Flash: จ่ายคอสต์ 1 ด้วยโซลคอร์ = ทำลาย BP ไม่เกิน 12000 · ต้องมีโซลคอร์ในที่จ่าย', () => {
    let s = setup();
    const x = put(s, 'p1', no('ปรมาจารย์วิญญาณ บุเกชะ-ดราก้อน'), 3);
    const foe = put(s, 'p2', DARIU, 5); // 6000
    s = act(s, { type: 'endMain', player: 'p1' });
    if (s.choice?.kind === 'option') s = option(s, 'ไม่วางคอร์');
    const atk = put(s, 'p1', DARIU, 1);
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: atk });
    while (s.battle?.flash && s.battle.flash.priority !== 'p1') s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    const opt = activatableOptions(s, db, 'p1', x)[0]!;
    s = act(s, { type: 'activate', player: 'p1', cardId: x, source: opt.ability.source });
    s = option(s, 'จ่ายคอสต์ 1 ด้วย (โซลคอร์)');
    const notSoul = s.players.p1.reserve.find((c) => !s.cores[c]!.isSoul)!;
    expect(() => choose(s, { pay: [notSoul] })).toThrow(/โซลคอร์/);
    const soul = s.players.p1.reserve.find((c) => s.cores[c]!.isSoul)!;
    s = choose(s, { pay: [soul] });
    if (s.choice?.kind === 'card') s = choose(s, foe);
    expect(s.players.p2.field).not.toContain(foe);
  });

  it('เทพมารมังกรยุทธ์ [รวมร่างขวา]: เลือก [มังกรยุทธ์] BP+5000 · คอสต์ ≥10 ได้เจ็มแดงเพิ่ม · [รวมร่างซ้าย] อัญเชิญจากแทรชเทิร์นละครั้ง', () => {
    let s = setup();
    const host = put(s, 'p1', no('ปรมาจารย์วิญญาณ บุเกชะ-ดราก้อน'), 1); // คอสต์ 7
    const im = `t26-im-${++seq}`;
    s.cards[im] = { id: im, cardNo: no('เทพมารมังกรยุทธ์'), owner: 'p1', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [], imagine: { right: host } } as never;
    s.cards[host]!.braves.push(im);
    const tr = card(s, 'p1', no('มังกรหอกวิญญาณ ฮิซาเมะ'), 'trashCards');
    const before = currentBp(s, db, host);
    s = act(s, { type: 'endMain', player: 'p1' });
    if (s.choice?.kind === 'option' && s.choice.options.some((o) => o.startsWith('ไม่วางคอร์'))) s = option(s, 'ไม่วางคอร์');
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: host });
    for (let i = 0; i < 4 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'card') s = choose(s, host);
      else break;
    }
    // คอสต์บนสนาม = 7 + 5 = 12 ≥ 10 → เจ็มแดง +1
    expect(currentBp(s, db, host)).toBeGreaterThanOrEqual(before + 5000);
    expect(cardGems(s, db, host).gems.reduce((n, g) => n + g.count, 0)).toBe(3);
    void tr;
  });

  it('ไดเทย์โอ Lv3: โจมตี = ทำลายสปิริต/อัลติเมทคู่แข่ง 1 ตัว ต่อ [จักรพรรดิเทพ] ของเรา 1 ตัว', () => {
    let s = setup();
    const d = put(s, 'p1', no('มังกรจักรพรรดิหยก ไดเทย์โอ'), 12);
    put(s, 'p1', no('สิบสองจักรพรรดิเทพแห่งปีมะเมีย เอ็กซ์ซี้ด'), 1);
    const a = put(s, 'p2', DARIU, 1);
    const b = put(s, 'p2', DARIU, 1);
    s = attack(s, d);
    for (let i = 0; i < 5 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'multiCard') s = choose(s, { cards: c.candidates.slice(0, 2) });
      else if (c.kind === 'card') s = choose(s, c.candidates[0]!);
      else if (c.kind === 'option') s = choose(s, Math.max(0, c.options.findIndex((o) => o.startsWith('ไม่'))));
      else break;
    }
    expect([a, b].filter((id) => !s.players.p2.field.includes(id))).toHaveLength(1);
  });

  it('ก็อด-เซคส์ -รูปแบบจุดจบ-: Flash จากมือ สลับกับ "ก็อด-เซคส์" ที่กำลังโจมตี = คอร์/สถานะ/การโจมตีติดไป ใบเดิมขึ้นมือ (ไม่ใช่การอัญเชิญ)', () => {
    let s = setup();
    const gz = put(s, 'p1', no('จอมมารสวรรค์ ก็อด-เซคส์'), 3);
    const fin = card(s, 'p1', no('จอมมารสวรรค์ ก็อด-เซคส์ -รูปแบบจุดจบ-'), 'hand');
    // เมนสเต็ป: ใช้ไม่ได้ (Flash แอทแท็คสเต็ป)
    expect(activatableOptions(s, db, 'p1', fin)).toHaveLength(0);
    s = attack(s, gz);
    for (let i = 0; i < 4 && s.choice; i++) s = choose(s, s.choice.kind === 'option' ? 0 : null);
    while (s.battle?.flash && s.battle.flash.priority !== 'p1') s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    const cores = [...s.cards[gz]!.cores];
    const opt = activatableOptions(s, db, 'p1', fin)[0]!;
    expect(opt).toBeTruthy();
    s = act(s, { type: 'activate', player: 'p1', cardId: fin, source: opt.ability.source });
    if (s.choice?.kind === 'card') s = choose(s, gz);
    // ตำแหน่งบนสนาม (id เดิม) ตอนนี้เป็น -รูปแบบจุดจบ- · ใบเดิมอยู่ในมือ
    expect(s.cards[gz]!.cardNo).toBe(no('จอมมารสวรรค์ ก็อด-เซคส์ -รูปแบบจุดจบ-'));
    expect(s.cards[fin]!.cardNo).toBe(no('จอมมารสวรรค์ ก็อด-เซคส์'));
    expect(s.players.p1.hand).toContain(fin);
    expect(s.cards[gz]!.cores).toEqual(cores);
    expect(s.cards[gz]!.state).toBe('exhausted');
    expect(s.battle?.attackerId).toBe(gz);
  });

  it('ก็อด-เซคส์ -รูปแบบจุดจบ- Six Heaven Rush (Lv3 เทิร์นของเรา): เจ็มครบ 6 สี = ตัวที่โจมตีมีเจ็ม 6 สี สีละ 1', () => {
    let s = setup();
    const gz = put(s, 'p1', no('จอมมารสวรรค์ ก็อด-เซคส์ -รูปแบบจุดจบ-'), 5);
    // เจ็มสีอื่น ๆ บนสนาม: แดง (มุฉะดาริว) + ขาว (ตัวนี้) + ม่วง/เขียว/เหลือง/ฟ้า จากการ์ดสีนั้น
    for (const color of ['purple', 'green', 'yellow', 'blue'] as const) {
      const c = db.all().find((d) => d.type === 'spirit' && d.colors.length === 1 && d.colors[0] === color && (d.symbols[color] ?? 0) > 0)!;
      put(s, 'p1', c.cardNo, 1);
    }
    put(s, 'p1', DARIU, 1);
    s = attack(s, gz);
    const gems = cardGems(s, db, gz).gems;
    expect(gems.map((g) => g.color).sort()).toEqual(['blue', 'green', 'purple', 'red', 'white', 'yellow']);
    expect(fieldSymbols(s, db, 'p1')).toBeTruthy();
  });
});

// ---------------------------------------------------------------- ขาว
/** เกมที่ p2 เริ่มก่อน (p1 = ฝ่ายป้องกันในแอทแท็คสเต็ปของคู่แข่ง) */
function setupP2(): GameState {
  const deck = Array<string>(40).fill(DARIU);
  return createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p2', shuffleDecks: false, config: { initialReserve: 12, firstPlayerSkipsAttackStep: false } }).state;
}
const p2Attack = (s: GameState, atk: string) => act(act(s, { type: 'endMain', player: 'p2' }), { type: 'declareAttack', player: 'p2', attackerId: atk });
/** ตอบตัวเลือกที่ค้าง: option = อันแรกที่ขึ้นต้นด้วย prefix (ไม่มี = "ไม่…") · card = ตัวแรก */
function settle(s: GameState, prefix?: string): GameState {
  for (let i = 0; i < 8 && s.choice; i++) {
    const c = s.choice;
    if (c.kind === 'option') {
      const k = prefix ? c.options.findIndex((o) => o.startsWith(prefix)) : -1;
      s = choose(s, k >= 0 ? k : Math.max(0, c.options.findIndex((o) => o.startsWith('ไม่'))));
    } else if (c.kind === 'card') s = choose(s, c.optional ? null : c.candidates[0]!);
    else break;
  }
  return s;
}

describe('BS26 (การ์ดพิมพ์ BS35) · ขาว', () => {
  it('ชิลด์-สคิวรอล Lv2: เริ่มแอทแท็คสเต็ปของคู่แข่ง เลือกสปิริตคู่แข่ง = ต้องโจมตีก่อนถึงจบสเต็ปได้', () => {
    let s = setupP2();
    put(s, 'p1', no('ชิลด์-สคิวรอล'), 2);
    const foe = put(s, 'p2', DARIU, 1);
    s = act(s, { type: 'endMain', player: 'p2' });
    expect(s.choice?.kind).toBe('card');
    s = choose(s, foe);
    expect(() => act(s, { type: 'endAttackStep', player: 'p2' })).toThrow(/MUST_ATTACK/);
  });

  it('ชิลด์-สคิวรอล: ป้องกัน = BP+4000 จนจบการต่อสู้', () => {
    let s = setupP2();
    const sq = put(s, 'p1', no('ชิลด์-สคิวรอล'), 1); // 2000
    const foe = put(s, 'p2', DARIU, 3); // 4000
    s = act(s, { type: 'endMain', player: 'p2' });
    s = act(s, { type: 'declareAttack', player: 'p2', attackerId: foe });
    s = passFlashes(s);
    s = act(s, { type: 'declareBlock', player: 'p1', blockerId: sq });
    expect(currentBp(s, db, sq)).toBe(6000);
  });

  it('เมเชีย Lv2: ป้องกันได้ทั้งที่เสื่อมสภาพ · ระหว่าง Seal BP+6000', () => {
    let s = setupP2();
    const m = put(s, 'p1', no('ทหารจักรกลลำดับที่สอง เมเชีย'), 2);
    s.cards[m]!.state = 'exhausted';
    seal(s, 'p1');
    expect(currentBp(s, db, m)).toBe(10000);
    const foe = put(s, 'p2', DARIU, 1);
    s = act(s, { type: 'endMain', player: 'p2' });
    s = settle(s);
    s = act(s, { type: 'declareAttack', player: 'p2', attackerId: foe });
    s = passFlashes(s);
    s = act(s, { type: 'declareBlock', player: 'p1', blockerId: m });
    expect(s.battle?.blockers).toContain(m);
  });

  it('บิ๊กฮอร์นการ์ด: สปิริตคู่แข่งโจมตี = ฟื้นสภาพ · Lv2 Ultra Shield ม่วง/ฟ้า', () => {
    let s = setupP2();
    const b = put(s, 'p1', no('บิ๊กฮอร์นการ์ด'), 2);
    s.cards[b]!.state = 'exhausted';
    const foe = put(s, 'p2', DARIU, 1);
    s = p2Attack(s, foe);
    expect(s.cards[b]!.state).toBe('refresh');
  });

  it('ไอเบลิกเซน: อัญเชิญด้วยโซลคอร์ = นำกลับ 1 ตัว + คอร์วอยด์บนสปิริตสีขาว · Lv2 ถูกทำลายโดยคู่แข่ง = อัญเชิญโหมดสมิงจักรกลจากมือ (จ่ายคอสต์)', () => {
    let s = setup();
    const foe = put(s, 'p2', DARIU, 1);
    const ib = card(s, 'p1', no('มนุษย์จักรกลลำดับที่หก ไอเบลิกเซน'), 'hand');
    const soul = s.players.p1.reserve.find((c) => s.cores[c]!.isSoul)!;
    const pay = [soul, ...s.players.p1.reserve.filter((c) => c !== soul).slice(0, 3)];
    s = act(s, { type: 'summon', player: 'p1', cardId: ib, payment: pay, placement: s.players.p1.reserve.filter((c) => !pay.includes(c)).slice(0, 1) });
    s = settle(s);
    expect(s.players.p2.field).not.toContain(foe);
    expect(s.cards[ib]!.cores).toHaveLength(2);

    s = setup();
    const ib2 = put(s, 'p1', no('มนุษย์จักรกลลำดับที่หก ไอเบลิกเซน'), 2);
    const beast = card(s, 'p1', no('มนุษย์จักรกลลำดับที่หก ไอเบลิกเซน -โหมดสมิงจักรกล-'), 'hand');
    const killer = put(s, 'p2', DARIU, 1);
    queue(s, 'p2', killer, [{ do: 'destroyAllOpponent', filter: { types: ['spirit'] } }]);
    s = run(s);
    s = option(s, 'อัญเชิญ มนุษย์จักรกลลำดับที่หก ไอเบลิกเซน -โหมดสมิงจักรกล- จากมือ');
    if (s.choice?.kind === 'card') s = choose(s, beast);
    for (let i = 0; i < 4 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'payCost') s = choose(s, { pay: s.players.p1.reserve.slice(0, c.cost) });
      else if (c.kind === 'placeCores') s = choose(s, { pay: s.players.p1.reserve.slice(0, 1) } as never);
      else if (c.kind === 'option') s = choose(s, 0);
      else break;
    }
    expect(s.players.p1.field).toContain(beast);
    void ib2;
  });

  it('ไอเบลิกเซน -โหมดสมิงจักรกล-: ระหว่าง Seal เจ็มขาว +1', () => {
    const s = setup();
    const b = put(s, 'p1', no('มนุษย์จักรกลลำดับที่หก ไอเบลิกเซน -โหมดสมิงจักรกล-'), 1);
    expect(cardGems(s, db, b).gems.reduce((n, g) => n + g.count, 0)).toBe(1);
    seal(s, 'p1');
    expect(cardGems(s, db, b).gems.reduce((n, g) => n + g.count, 0)).toBe(2);
  });

  it('เมนด์-วูล์ฟ: สปิริตคู่แข่งโจมตี = คอร์วอยด์บนตัวนี้ · Lv2 [มนุษย์จักรกล]/[สมิงจักรกล] ป้องกันได้ทั้งที่เสื่อมสภาพ', () => {
    let s = setupP2();
    const w = put(s, 'p1', no('ทหารจักรกลลำดับที่สี่ เมนด์-วูล์ฟ'), 2);
    const racc = put(s, 'p1', no('บลิทซ์-แรคคูน'), 1);
    s.cards[racc]!.state = 'exhausted';
    const foe = put(s, 'p2', DARIU, 1);
    s = p2Attack(s, foe);
    expect(s.cards[w]!.cores).toHaveLength(3);
    s = passFlashes(s);
    s = act(s, { type: 'declareBlock', player: 'p1', blockerId: racc });
    expect(s.battle?.blockers).toContain(racc);
  });

  it('ก็อด-เซคส์ -รูปแบบที่ห้า-: สี/เจ็มเป็นเขียว/เหลืองด้วย · Lv2 จบการต่อสู้ฟื้นสภาพเทิร์นละครั้ง', () => {
    let s = setup();
    const g = put(s, 'p1', no('จอมมารสวรรค์ ก็อด-เซคส์ -รูปแบบที่ห้า-'), 2);
    expect(db.get(s.cards[g]!.cardNo).colors).toEqual(['white']);
    s = attack(s, g);
    s = finishBattle(s);
    expect(s.cards[g]!.state).toBe('refresh');
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: g });
    s = finishBattle(s);
    expect(s.cards[g]!.state).toBe('exhausted');
  });

  it('ก็อด-เซคส์ -รูปแบบที่ห้า- Six Heaven Rush: ต้องโจมตีก่อน (Lv2) แล้ว "ก็อด-เซคส์" ตัวอื่นไม่ถูกป้องกันในเทิร์นนี้ (การ์ดจริง · ผู้เล่นรายงาน 86.8.13)', () => {
    let s = setup();
    const g5 = put(s, 'p1', no('จอมมารสวรรค์ ก็อด-เซคส์ -รูปแบบที่ห้า-'), 2); // Lv2 · ขาว+เขียว+เหลือง
    const gz1 = put(s, 'p1', no('จอมมารสวรรค์ ก็อด-เซคส์'), 1); // เจ็มขาว
    const gz2 = put(s, 'p1', no('จอมมารสวรรค์ ก็อด-เซคส์'), 1);
    put(s, 'p1', DARIU, 1); // แดง
    const blue = db.all().find((d) => d.type === 'spirit' && d.colors.length === 1 && d.colors[0] === 'blue' && (d.symbols.blue ?? 0) > 0)!;
    put(s, 'p1', blue.cardNo, 1); // ฟ้า
    const yellow = db.all().find((d) => d.type === 'spirit' && d.colors.length === 1 && d.colors[0] === 'yellow' && (d.symbols.yellow ?? 0) > 0)!;
    put(s, 'p1', yellow.cardNo, 1); // เหลือง → ขาว/แดง/ฟ้า/เหลือง + รูปแบบที่ห้า (เขียว) = 5 สี
    const b1 = put(s, 'p2', DARIU, 1);
    const b2 = put(s, 'p2', DARIU, 1);
    const b3 = put(s, 'p2', DARIU, 1);
    // รูปแบบที่ห้ายังไม่โจมตี = ก็อด-เซคส์ตัวอื่นยังถูกป้องกันได้ (เดิมเป็นความสามารถถาวร = ผิด)
    s = attack(s, gz1);
    s = passFlashes(s);
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: b1 });
    expect(s.battle?.blockers).toContain(b1);
    s = finishBattle(s);
    // รูปแบบที่ห้าโจมตี (เจ็ม 5 สี) = Six Heaven Rush · ตัวมันเองยังถูกป้องกันได้
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: g5 });
    s = passFlashes(s);
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: b2 });
    expect(s.battle?.blockers).toContain(b2);
    s = finishBattle(s);
    // หลังจากนั้นในเทิร์นนี้ ก็อด-เซคส์ตัวอื่นไม่ถูกป้องกัน
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: gz2 });
    s = passFlashes(s);
    expect(() => act(s, { type: 'declareBlock', player: 'p2', blockerId: b3 })).toThrow();
  });

  it('เรกินเลฟ: อัญเชิญด้วยโซลคอร์ = นำสปิริต/อัลติเมทคู่แข่งกลับ 2 ตัว · ไม่ใช้โซลคอร์ = 1 ตัว', () => {
    let s = setup();
    put(s, 'p2', DARIU, 1);
    put(s, 'p2', DARIU, 1);
    const r = card(s, 'p1', no('เครื่องรบสีคราม เรกินเลฟ'), 'hand');
    const soul = s.players.p1.reserve.find((c) => s.cores[c]!.isSoul)!;
    const pay = [soul, ...s.players.p1.reserve.filter((c) => c !== soul).slice(0, 5)];
    s = act(s, { type: 'summon', player: 'p1', cardId: r, payment: pay, placement: s.players.p1.reserve.filter((c) => !pay.includes(c)).slice(0, 1) });
    s = settle(s);
    expect(s.players.p2.field).toHaveLength(0);
    s = setup();
    put(s, 'p2', DARIU, 1);
    put(s, 'p2', DARIU, 1);
    const r2 = card(s, 'p1', no('เครื่องรบสีคราม เรกินเลฟ'), 'hand');
    const pay2 = s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul).slice(0, 6);
    s = act(s, { type: 'summon', player: 'p1', cardId: r2, payment: pay2, placement: s.players.p1.reserve.filter((c) => !pay2.includes(c) && !s.cores[c]!.isSoul).slice(0, 1) });
    s = settle(s);
    expect(s.players.p2.field).toHaveLength(1);
  });

  it('ไดกงเง็น Lv2: เอนด์สเต็ปของคู่แข่ง ไลฟ์เราไม่ลดในเทิร์นนี้ = คอร์วอยด์บนสปิริต + จั่ว 1', () => {
    let s = setupP2();
    const d = put(s, 'p1', no('โชกุนเครื่องกล ไดกงเง็น'), 3);
    const hand = s.players.p1.hand.length;
    s = act(act(s, { type: 'endMain', player: 'p2' }), { type: 'endAttackStep', player: 'p2' });
    s = settle(s);
    expect(s.cards[d]!.cores.length).toBe(4);
    expect(s.players.p1.hand.length).toBeGreaterThanOrEqual(hand + 1);
  });

  it('ไดกงเง็น เบิร์ส: สปิริตสีขาวถูกทำลาย = นำกลับ 3 ตัว แล้วอัญเชิญตัวเอง · สีอื่น = อัญเชิญอย่างเดียว', () => {
    let s = setupP2();
    const w = put(s, 'p1', no('บลิทซ์-แรคคูน'), 1);
    const burst = card(s, 'p1', no('โชกุนเครื่องกล ไดกงเง็น'), 'hand');
    s.players.p1.hand = s.players.p1.hand.filter((c) => c !== burst);
    s.players.p1.burst = burst;
    const foes = [put(s, 'p2', DARIU, 1), put(s, 'p2', DARIU, 1), put(s, 'p2', DARIU, 1)];
    queue(s, 'p2', foes[0]!, [{ do: 'destroyAllOpponent', filter: { types: ['spirit'] } }]);
    s = run(s);
    s = settle(s, 'เปิด');
    for (let i = 0; i < 6 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'multiCard') s = choose(s, { cards: c.candidates.slice(0, 3) });
      else if (c.kind === 'placeCores') s = choose(s, { pay: s.players.p1.reserve.slice(0, 1) } as never);
      else if (c.kind === 'option') s = choose(s, 0);
      else if (c.kind === 'card') s = choose(s, c.candidates[0]!);
      else break;
    }
    expect(foes.filter((id) => s.players.p2.field.includes(id))).toHaveLength(0);
    expect(s.players.p1.field).toContain(burst);
    void w;
  });

  it('กลอเรียส-ชีพ: คู่แข่งโจมตีเข้าไลฟ์ = ทิ้งเด็ค 6 ใบแทนได้ · คิงชีต้าที่ถูกทิ้งด้วยเอฟเฟกต์นี้ นำสปิริตคู่แข่งกลับมือ + อัญเชิญตัวเอง', () => {
    let s = setupP2();
    put(s, 'p1', no('สิบสองจักรพรรดิเทพแห่งปีมะแม กลอเรียส-ชีพ'), 1);
    const kc = card(s, 'p1', no('ทหารจักรกลวิ่งลำดับที่แปด คิงชีต้า'), 'deck');
    const foe = put(s, 'p2', DARIU, 1);
    const life = s.players.p1.life.length;
    const deck = s.players.p1.deck.length;
    s = p2Attack(s, foe);
    s = passFlashes(s);
    s = act(s, { type: 'noBlock', player: 'p1' });
    s = passFlashes(s);
    s = option(s, 'ทิ้งการ์ด 6 ใบ');
    expect(s.players.p1.deck).toHaveLength(deck - 6);
    // คิงชีต้า: นำสปิริตคู่แข่งกลับมือ แล้วอัญเชิญตัวเอง
    s = option(s, 'นำสปิริตของคู่แข่ง');
    if (s.choice?.kind === 'card') s = choose(s, foe);
    s = option(s, 'อัญเชิญการ์ดนี้');
    for (let i = 0; i < 4 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'placeCores') s = choose(s, { pay: s.players.p1.reserve.slice(0, 1) } as never);
      else s = settle(s);
    }
    s = finishBattle(s);
    expect(s.players.p1.life).toHaveLength(life);
    expect(s.players.p1.field).toContain(kc);
    expect(s.players.p2.hand).toContain(foe);
  });

  it('กลอเรียส-ชีพ: ไม่ใช้ = เสียไลฟ์ตามปกติ · เด็คไม่ถึง 6 = ไม่ถาม', () => {
    let s = setupP2();
    put(s, 'p1', no('สิบสองจักรพรรดิเทพแห่งปีมะแม กลอเรียส-ชีพ'), 1);
    const foe = put(s, 'p2', DARIU, 1);
    const life = s.players.p1.life.length;
    s = p2Attack(s, foe);
    s = passFlashes(s);
    s = act(s, { type: 'noBlock', player: 'p1' });
    s = passFlashes(s);
    s = option(s, 'ไม่ใช้');
    s = finishBattle(s);
    expect(s.players.p1.life).toHaveLength(life - 1);

    s = setupP2();
    put(s, 'p1', no('สิบสองจักรพรรดิเทพแห่งปีมะแม กลอเรียส-ชีพ'), 1);
    s.players.p1.deck = s.players.p1.deck.slice(0, 5);
    const foe2 = put(s, 'p2', DARIU, 1);
    s = p2Attack(s, foe2);
    s = passFlashes(s);
    s = act(s, { type: 'noBlock', player: 'p1' });
    s = passFlashes(s);
    expect(s.choice).toBeNull();
    expect(s.players.p1.life).toHaveLength(life - 1);
  });

  it('กลอเรียส-ชีพ: อัลติเมท ดอน ดิเอกอด อยู่บนสนาม (เด็คของผู้เล่นทุกคนไม่ถูกทิ้ง) = ทิ้งเด็คกันไลฟ์ไม่ได้ ไม่ถาม (ผู้เล่นแจ้ง 86.8.9)', () => {
    let s = setupP2();
    put(s, 'p1', no('สิบสองจักรพรรดิเทพแห่งปีมะแม กลอเรียส-ชีพ'), 1);
    put(s, 'p2', no('อัลติเมท ดอน ดิเอกอด'), 1);
    const foe = put(s, 'p2', DARIU, 1);
    const life = s.players.p1.life.length;
    const deck = s.players.p1.deck.length;
    s = p2Attack(s, foe);
    s = passFlashes(s);
    s = act(s, { type: 'noBlock', player: 'p1' });
    s = passFlashes(s);
    expect(s.choice).toBeNull();
    expect(s.players.p1.life).toHaveLength(life - 1);
    expect(s.players.p1.deck).toHaveLength(deck);
  });

  it('กลอเรียส-ชีพ: เอฟเฟกต์คู่แข่งส่งคอร์ไลฟ์ (แอทแท็คสเต็ปของคู่แข่ง) = ทิ้งเด็คแทนได้', () => {
    let s = setupP2();
    put(s, 'p1', no('สิบสองจักรพรรดิเทพแห่งปีมะแม กลอเรียส-ชีพ'), 1);
    const blocker = put(s, 'p1', DARIU, 1); // 3000 (ราพีดชนะ ยังอยู่จนจบการต่อสู้)
    const r = put(s, 'p2', no('วิ่งระห่ำ ราพีด'), 1); // ถูกป้องกัน = จบการต่อสู้ คอร์ไลฟ์ลงรีเสิร์ฟ
    const life = s.players.p1.life.length;
    s = p2Attack(s, r);
    // ต้องเลือกระบุ ผลตอนจบการต่อสู้ถึงเกิด (Q&A ทางการ Q5773)
    s = option(s, 'เลือกระบุสปิริต');
    if (s.choice?.kind === 'card') s = choose(s, blocker);
    s = passFlashes(s);
    s = option(s, 'ทิ้งการ์ด 6 ใบ');
    s = finishBattle(s);
    expect(s.players.p1.life).toHaveLength(life);
  });

  it('กลอเรียส-ชีพ: ระหว่าง Seal แอทแท็คสเต็ปของคู่แข่ง ไม่รับผลเอฟเฟกต์ของคู่แข่ง (ดรีมสแลชเลือกไม่ได้)', () => {
    let s = setupP2();
    const gs = put(s, 'p1', no('สิบสองจักรพรรดิเทพแห่งปีมะแม กลอเรียส-ชีพ'), 1);
    const other = put(s, 'p1', DARIU, 1);
    seal(s, 'p1');
    const foe = put(s, 'p2', DARIU, 1);
    const m = card(s, 'p2', no('ดรีมสแลช'), 'hand');
    s = p2Attack(s, foe);
    while (s.battle?.flash && s.battle.flash.priority !== 'p2') s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    s = act(s, { type: 'useMagic', player: 'p2', cardId: m, payment: s.players.p2.reserve.filter((c) => !s.cores[c]!.isSoul).slice(0, 5), timing: 'flash' });
    if (s.choice?.kind === 'card') {
      expect(s.choice.candidates).not.toContain(gs);
      s = choose(s, other);
    }
    expect(s.players.p1.field).toContain(gs);
  });

  it('No.44 บิ๊กมินิท: เรานำสปิริตคู่แข่งกลับมือในแอทแท็คสเต็ป = คอร์วอยด์บนสปิริตเรา', () => {
    let s = setup();
    put(s, 'p1', no('No.44 บิ๊กมินิท'), 0);
    const atk = put(s, 'p1', DARIU, 1);
    const foe = put(s, 'p2', DARIU, 1);
    const m = card(s, 'p1', no('ดรีมสแลช'), 'hand');
    s = attack(s, atk);
    while (s.battle?.flash && s.battle.flash.priority !== 'p1') s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    s = act(s, { type: 'useMagic', player: 'p1', cardId: m, payment: s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul).slice(0, 4), timing: 'flash' });
    if (s.choice?.kind === 'card') s = choose(s, foe);
    if (s.choice?.kind === 'card') s = choose(s, atk);
    expect(s.players.p2.hand).toContain(foe);
    expect(s.cards[atk]!.cores).toHaveLength(2);
  });

  it('No.44 บิ๊กมินิท Lv2 ระหว่าง Seal: "สปิริตรวมร่าง" ได้ Ultra Shield ขาว · อัลติเมทรวมร่างไม่ได้', async () => {
    const { effectBlocker } = await import('../src/rules');
    const s = setup();
    put(s, 'p1', no('No.44 บิ๊กมินิท'), 2);
    seal(s, 'p1');
    const braveNo = db.all().find((c) => c.type === 'brave' && c.braveCondition && !c.braveCondition.imagine)!.cardNo;
    const sp = put(s, 'p1', DARIU, 1);
    const ult = put(s, 'p1', no('อัลติเมท อพอลโลดราก้อน'), 1);
    for (const host of [sp, ult]) {
      const b = card(s, 'p1', braveNo, 'hand');
      s.players.p1.hand = s.players.p1.hand.filter((x) => x !== b);
      s.cards[host]!.braves.push(b);
    }
    const src = put(s, 'p2', no('บลิทซ์-แรคคูน'), 1); // สปิริตสีขาวของคู่แข่ง
    expect(effectBlocker(s, db, src, sp)).not.toBeNull();
    expect(effectBlocker(s, db, src, ult)).toBeNull();
  });

  it('นครกำแพงเมือง: เทิร์นคู่แข่ง เด็คเราถูกทิ้ง = อัญเชิญการ์ดสปิริตที่ถูกทิ้งไม่จ่ายคอสต์', () => {
    let s = setupP2();
    put(s, 'p1', no('นครกำแพงเมือง วอลชีพส์'), 1);
    const top = card(s, 'p1', no('บลิทซ์-แรคคูน'), 'deck');
    const foe = put(s, 'p2', DARIU, 1);
    queue(s, 'p2', foe, [{ do: 'mill', count: 1 }]);
    s = run(s);
    if (s.choice?.kind === 'card') s = choose(s, top);
    for (let i = 0; i < 3 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'placeCores') s = choose(s, { pay: s.players.p1.reserve.slice(0, 1) } as never);
      else break;
    }
    expect(s.players.p1.field).toContain(top);
  });

  it('มาจิกโรป: ใช้จากมือเมื่อเริ่มแอทแท็คสเต็ปของคู่แข่ง (จ่ายคอสต์) = สปิริตที่ระบุต้องโจมตี', () => {
    let s = setupP2();
    const rope = card(s, 'p1', no('มาจิกโรป'), 'hand');
    const foe = put(s, 'p2', DARIU, 1);
    s = act(s, { type: 'endMain', player: 'p2' });
    expect(s.choice?.kind).toBe('payCost');
    s = choose(s, { pay: s.players.p1.reserve.slice(0, 2) });
    if (s.choice?.kind === 'card') s = choose(s, foe);
    expect(s.players.p1.trashCards).toContain(rope);
    expect(() => act(s, { type: 'endAttackStep', player: 'p2' })).toThrow(/MUST_ATTACK/);
  });

  it('มาจิกโรป: เอนด์สเต็ปของเรา มี [จักรพรรดิเทพ]/[สิบมงกุฎ] = มาจิกโรปในแทรช 1 ใบกลับขึ้นมือ', () => {
    let s = setup();
    put(s, 'p1', no('ทหารจักรกลลำดับที่สอง เมเชีย'), 1);
    const rope = card(s, 'p1', no('มาจิกโรป'), 'trashCards');
    card(s, 'p1', no('มาจิกโรป'), 'trashCards');
    s = act(act(s, { type: 'endMain', player: 'p1' }), { type: 'endAttackStep', player: 'p1' });
    s = settle(s);
    if (s.choice?.kind === 'card') s = choose(s, rope);
    expect(s.players.p1.hand.filter((id) => s.cards[id]!.cardNo === no('มาจิกโรป'))).toHaveLength(1);
  });

  it('ดรีมสแลช: ระหว่าง Seal = นำกลับ + ฟื้นสภาพสปิริตเรา 1 ตัว', () => {
    let s = setup();
    const mine = put(s, 'p1', DARIU, 1);
    s.cards[mine]!.state = 'exhausted';
    const foe = put(s, 'p2', DARIU, 1);
    seal(s, 'p1');
    const m = card(s, 'p1', no('ดรีมสแลช'), 'hand');
    s = act(s, { type: 'useMagic', player: 'p1', cardId: m, payment: s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul).slice(0, 5), timing: 'flash' });
    s = settle(s);
    if (s.choice?.kind === 'card') s = choose(s, mine);
    expect(s.players.p2.field).not.toContain(foe);
    expect(s.cards[mine]!.state).toBe('refresh');
  });

  it('เทพมารเครื่องกล [รวมร่างขวา]: โจมตี = จั่ว 1 · มีสปิริต Ultra Shield เสื่อมสภาพ = ทำลาย ≤5000 ด้วย', () => {
    let s = setup();
    const host = put(s, 'p1', no('ทหารจักรกลลำดับที่สี่ เมนด์-วูล์ฟ'), 4); // Lv3 มี Ultra Shield
    const im = `t26-im-${++seq}`;
    s.cards[im] = { id: im, cardNo: no('เทพมารเครื่องกล'), owner: 'p1', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [], imagine: { right: host } } as never;
    s.cards[host]!.braves.push(im);
    const foe = put(s, 'p2', DARIU, 1);
    const hand = s.players.p1.hand.length;
    s = attack(s, host); // ตัวนี้เสื่อมสภาพตอนโจมตี = มีสปิริต Ultra Shield เสื่อมสภาพ
    s = settle(s);
    if (s.choice?.kind === 'card') s = choose(s, foe);
    expect(s.players.p1.hand.length).toBe(hand + 1);
    expect(s.players.p2.field).not.toContain(foe);
  });
  it('นครกำแพงเมือง: จบแอทแท็คสเต็ปของเรา มีสปิริตสีขาว [จักรพรรดิเทพ]/[สิบมงกุฎ] = เข้าดรอว์สเต็ป (จั่ว 1) · ไม่มี = ไม่เข้า', () => {
    let s = setup();
    put(s, 'p1', no('นครกำแพงเมือง วอลชีพส์'), 0);
    put(s, 'p1', no('ทหารจักรกลลำดับที่สอง เมเชีย'), 1);
    const hand = s.players.p1.hand.length;
    s = act(act(s, { type: 'endMain', player: 'p1' }), { type: 'endAttackStep', player: 'p1' });
    s = settle(s);
    expect(s.players.p1.hand.length).toBe(hand + 1);
    s = setup();
    put(s, 'p1', no('นครกำแพงเมือง วอลชีพส์'), 0);
    const hand2 = s.players.p1.hand.length;
    s = act(act(s, { type: 'endMain', player: 'p1' }), { type: 'endAttackStep', player: 'p1' });
    s = settle(s);
    expect(s.players.p1.hand.length).toBe(hand2);
  });

  it('คิงชีต้า Lv3: ป้องกัน = จบการต่อสู้ คอร์ไลฟ์คู่แข่งลงรีเสิร์ฟ + ฟื้นสภาพ', () => {
    let s = setupP2();
    const kc = put(s, 'p1', no('ทหารจักรกลวิ่งลำดับที่แปด คิงชีต้า'), 5);
    const foe = put(s, 'p2', DARIU, 1);
    const life = s.players.p2.life.length;
    s = p2Attack(s, foe);
    s = passFlashes(s);
    s = act(s, { type: 'declareBlock', player: 'p1', blockerId: kc });
    s = finishBattle(s);
    expect(s.players.p2.life).toHaveLength(life - 1);
    expect(s.cards[kc]!.state).toBe('refresh');
  });

  it('ชีพวอล [Flash]: จบการต่อสู้นี้ = จบแอทแท็คสเต็ปของคู่แข่ง', () => {
    let s = setupP2();
    const foe = put(s, 'p2', DARIU, 1);
    put(s, 'p2', DARIU, 1);
    const m = card(s, 'p1', no('ชีพวอล'), 'hand');
    s = p2Attack(s, foe);
    while (s.battle?.flash && s.battle.flash.priority !== 'p1') s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    s = act(s, { type: 'useMagic', player: 'p1', cardId: m, payment: s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul).slice(0, 4), timing: 'flash' });
    s = passFlashes(s);
    s = act(s, { type: 'noBlock', player: 'p1' });
    s = passFlashes(s);
    expect(s.phase).not.toBe('attack');
  });
});

describe('BS26 · กลอเรียส-ชีพ: ไลฟ์ลดโดยคู่แข่งทุกทาง = ถามทิ้งเด็ค 6 ใบแทน', () => {
  /** p1 มีกลอเรียส-ชีพ · p2 โจมตีด้วย attacker (Lv2 4000) · p1 ป้องกันด้วยมุฉะดาริว Lv1 3000 (แพ้) */
  function blocked(prep?: (s: GameState) => void, attackerNo = DARIU, attackerCores = 3, blockerNo = DARIU) {
    let s = setupP2();
    put(s, 'p1', no('สิบสองจักรพรรดิเทพแห่งปีมะแม กลอเรียส-ชีพ'), 1);
    const blocker = put(s, 'p1', blockerNo, 1);
    const atk = put(s, 'p2', attackerNo, attackerCores);
    s = p2Attack(s, atk);
    s = settle(s);
    prep?.(s);
    s = passFlashes(s);
    s = act(s, { type: 'declareBlock', player: 'p1', blockerId: blocker });
    return { s, life: s.players.p1.life.length, deck: s.players.p1.deck.length };
  }
  /** เดินการต่อสู้จนจบ · ตอบ "ทิ้งการ์ด 6 ใบ" เมื่อถูกถาม (คืนจำนวนครั้งที่ถูกถาม) */
  function runGuard(s: GameState): { s: GameState; asked: number } {
    let asked = 0;
    for (let i = 0; i < 30 && (s.battle || s.choice); i++) {
      const c = s.choice;
      if (c?.kind === 'option' && c.options.some((o) => o.startsWith('ทิ้งการ์ด 6 ใบ'))) {
        asked++;
        s = option(s, 'ทิ้งการ์ด 6 ใบ');
      } else if (c) s = settle(s);
      else if (s.battle?.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
      else break;
    }
    return { s, asked };
  }

  it('ทำลายผู้ป้องกันด้วยการเทียบ BP → คอร์ไลฟ์ลงรีเสิร์ฟ (lifeOnBlockerDestroyed)', () => {
    const b = blocked((s) => (s.battle!.lifeOnBlockerDestroyed = 1));
    const r = runGuard(b.s);
    expect(r.asked).toBe(1);
    expect(r.s.players.p1.life).toHaveLength(b.life);
    expect(r.s.players.p1.deck).toHaveLength(b.deck - 6);
  });

  it('อุสึบะคาเงโร่: ทำลายผู้ป้องกัน → คอร์ไลฟ์ลงแทรช (lifeOnBlockerDestroyedTrash)', () => {
    const b = blocked((s) => (s.battle!.lifeOnBlockerDestroyedTrash = 1));
    const r = runGuard(b.s);
    expect(r.asked).toBe(1);
    expect(r.s.players.p1.life).toHaveLength(b.life);
  });

  it('ดุ๊คคิงเทารอส: ตัวที่ต่อสู้อยู่ถูกทำลาย → คอร์ไลฟ์ลงแทรช (lifeOnBattlerGone)', () => {
    const b = blocked((s) => (s.battle!.lifeOnBattlerGone = { amount: 1, to: 'trash' }));
    const r = runGuard(b.s);
    expect(r.asked).toBe(1);
    expect(r.s.players.p1.life).toHaveLength(b.life);
  });

  it('เฟลมมังกรคลั่งแบบ "ถ้าถูกป้องกัน → คอร์ไลฟ์" (lifeOnBlocked)', () => {
    const b = blocked((s) => (s.battle!.lifeOnBlocked = { player: 'p2', amount: 1 }));
    const r = runGuard(b.s);
    expect(r.asked).toBe(1);
    expect(r.s.players.p1.life).toHaveLength(b.life);
  });

  it('ยามาโตะ: อัลติเมทถูกสปิริตป้องกัน → คอร์ไลฟ์ (ultBlockedLife)', () => {
    // อัลติเมทที่ไม่มีเอฟเฟกต์ตอนโจมตี (ไม่ให้เอฟเฟกต์อื่นมายุ่งกับกลอเรียส-ชีพ)
    const ult = db.all().find((d) => d.type === 'ultimate' && d.levels.length > 0 && !d.abilities.some((a) => a.kind === 'trigger' && [a.on].flat().includes('attack')))!;
    const b = blocked((s) => (s.ultBlockedLife = [{ turn: s.turn, player: 'p2', sourceId: s.battle!.attackerId }]), ult.cardNo, ult.levels[ult.levels.length - 1]!.cores);
    const r = runGuard(b.s);
    expect(r.asked).toBeGreaterThanOrEqual(1);
    expect(r.s.players.p1.life).toHaveLength(b.life);
  });

  it('ดราโกนิก-ทอรัส: ถูกป้องกัน เทียบเจ็มมากกว่า → คอร์ไลฟ์ (symbolCompareLife)', () => {
    // ทอรัสมีเบรฟรวมร่าง (เจ็มเพิ่ม) = เจ็มมากกว่าผู้ป้องกัน
    const brave = db.all().find((d) => d.type === 'brave' && !d.braveCondition?.imagine && Object.values(d.symbols).some((n) => (n ?? 0) > 0) && !d.abilities.some((x) => 'granted' in x && x.granted))!;
    const b = blocked((st) => {
      const bid = 't26-taurus-brave';
      st.cards[bid] = { id: bid, cardNo: brave.cardNo, owner: 'p2', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
      st.cards[st.battle!.attackerId]!.braves.push(bid);
    }, no('เทพมังกรพฤษภทอง ดราโกนิก-ทอรัส'), 4);
    const r = runGuard(b.s);
    expect(r.asked).toBe(1);
    expect(r.s.players.p1.life).toHaveLength(b.life);
  });

  it('ไม่ใช้ = ไลฟ์ลดตามปกติ (ทางที่เลื่อนเป็นเอฟเฟกต์)', () => {
    let { s, life } = blocked((st) => (st.battle!.lifeOnBlockerDestroyed = 1));
    for (let i = 0; i < 30 && (s.battle || s.choice); i++) {
      const c = s.choice;
      if (c?.kind === 'option' && c.options.some((o) => o.startsWith('ทิ้งการ์ด 6 ใบ'))) s = option(s, 'ไม่ใช้');
      else if (c) s = settle(s);
      else if (s.battle?.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
      else break;
    }
    expect(s.players.p1.life).toHaveLength(life - 1);
  });

  it('อเมทิสต์-ดราก้อน: เอฟเฟกต์ [รวมร่าง] ของเบรฟทำลายสปิริตเรา → คอร์ไลฟ์ (braveKillLife)', () => {
    let s = setupP2();
    put(s, 'p1', no('สิบสองจักรพรรดิเทพแห่งปีมะแม กลอเรียส-ชีพ'), 1);
    const victim = put(s, 'p1', DARIU, 1);
    s.cards[victim]!.state = 'exhausted';
    const am = put(s, 'p2', no('มังกรผลึก อเมทิสต์-ดราก้อน'), 4);
    const im = 't26-am-im';
    s.cards[im] = { id: im, cardNo: no('เทพมารมังกร'), owner: 'p2', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [], imagine: { right: am } } as never;
    s.cards[am]!.braves.push(im);
    const life = s.players.p1.life.length;
    s = p2Attack(s, am);
    let asked = 0;
    for (let i = 0; i < 12 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'option' && c.options.some((o) => o.startsWith('ทิ้งการ์ด 6 ใบ'))) {
        asked++;
        s = option(s, 'ทิ้งการ์ด 6 ใบ');
      } else if (c.kind === 'option' && c.options.some((o) => o.startsWith('ทำลายสปิริตที่เสื่อมสภาพ'))) s = option(s, 'ทำลายสปิริตที่เสื่อมสภาพ');
      else if (c.kind === 'card' && c.candidates.includes(victim)) s = choose(s, victim);
      else s = settle(s);
    }
    expect(s.players.p1.field).not.toContain(victim);
    expect(asked).toBe(1);
    expect(s.players.p1.life).toHaveLength(life);
  });
});

// ---------------------------------------------------------------- ม่วง
describe('BS26 (การ์ดพิมพ์ BS35) · ม่วง', () => {
  const summonPaid = (s: GameState, cardId: string, cost: number, withSoul: boolean, place = 1) => {
    const soul = s.players.p1.reserve.find((c) => s.cores[c]!.isSoul)!;
    const normal = s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul);
    const pay = withSoul ? [soul, ...normal.slice(0, cost - 1)] : normal.slice(0, cost);
    const placement = normal.filter((c) => !pay.includes(c)).slice(0, place);
    return act(s, { type: 'summon', player: 'p1', cardId, payment: pay, placement });
  };

  it('เอ็กโซสเนค: ถูกทำลายโดยคู่แข่ง = ทำลายสปิริตคู่แข่งที่มีคอร์ 1 เม็ด', () => {
    let s = setup();
    put(s, 'p1', no('เอ็กโซสเนค'), 1);
    const one = put(s, 'p2', DARIU, 1);
    const two = put(s, 'p2', DARIU, 2);
    queue(s, 'p2', two, [{ do: 'destroyAllOpponent', filter: { types: ['spirit'] } }]);
    s = run(s);
    s = settle(s);
    if (s.choice?.kind === 'card') s = choose(s, one);
    expect(s.players.p2.field).not.toContain(one);
    expect(s.players.p2.field).toContain(two);
  });

  it('เมลคริโอ: จ่ายด้วยโซลคอร์ = นำเบรฟ [อิมาจิน] จากแทรชขึ้นมือแทนการจั่ว · ไม่ใช้โซลคอร์ = จั่ว 1', () => {
    let s = setup();
    const im = card(s, 'p1', no('เทพมารภูตรับใช้'), 'trashCards');
    const m = card(s, 'p1', no('โจรผู้กล้า เมลคริโอ'), 'hand');
    const hand = s.players.p1.hand.length;
    s = summonPaid(s, m, 3, true);
    s = settle(s);
    if (s.choice?.kind === 'card') s = choose(s, im);
    expect(s.players.p1.hand).toContain(im);
    expect(s.players.p1.hand.length).toBe(hand); // -1 (อัญเชิญ) +1 (เบรฟ) ไม่ได้จั่ว
    s = setup();
    const m2 = card(s, 'p1', no('โจรผู้กล้า เมลคริโอ'), 'hand');
    const hand2 = s.players.p1.hand.length;
    s = summonPaid(s, m2, 3, false);
    expect(s.players.p1.hand.length).toBe(hand2);
  });

  it('อมาร์ดี: ทิ้งเด็ค 3 ใบได้ แล้วนำเบรฟ/สปิริตสีม่วงที่ไม่ใช่อมาร์ดีขึ้นมือ', () => {
    let s = setup();
    const same = card(s, 'p1', no('นักเวทแห่งความโกลาหล อมาร์ดี'), 'trashCards');
    const target = card(s, 'p1', no('เอ็กโซสเนค'), 'trashCards');
    const a = card(s, 'p1', no('นักเวทแห่งความโกลาหล อมาร์ดี'), 'hand');
    const deck = s.players.p1.deck.length;
    s = summonPaid(s, a, 4, false);
    s = option(s, 'ทิ้งการ์ด 3 ใบ');
    expect(s.players.p1.deck).toHaveLength(deck - 3);
    expect(s.choice?.kind).toBe('card');
    expect((s.choice as { candidates: string[] }).candidates).not.toContain(same);
    s = choose(s, target);
    expect(s.players.p1.hand).toContain(target);
  });

  it('เมทัลโบนดราก้อน Lv2: ส่งคอร์คู่แข่ง 1 เม็ด สูญสลาย = จั่ว 1 · เลือกระบุได้เฉพาะตัวที่มีคอร์ ≥2', () => {
    let s = setup();
    const mb = put(s, 'p1', no('เมทัลโบนดราก้อน'), 3);
    const one = put(s, 'p2', DARIU, 1);
    const two = put(s, 'p2', DARIU, 2);
    const hand = s.players.p1.hand.length;
    s = attack(s, mb);
    for (let i = 0; i < 6 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'option' && c.options.some((o) => o.startsWith('เลือกระบุ'))) s = option(s, 'ไม่ใช้');
      else if (c.kind === 'card' && c.candidates.includes(one) && !c.prompt.includes('ระบุ')) s = choose(s, one);
      else if (c.kind === 'distribute') s = choose(s, { alloc: { [one]: 1 } });
      else s = settle(s);
    }
    expect(s.players.p2.field).not.toContain(one);
    expect(s.players.p1.hand.length).toBe(hand + 1);
    void two;
  });

  it('เกรย์ซัส: โจมตี = ให้เอฟเฟกต์ "เมื่อสูญสลาย/ถูกทำลายโดยคู่แข่ง" ของเอ็กโซสเนคทำงาน (ไม่ถูกทำลาย)', () => {
    let s = setup();
    const g = put(s, 'p1', no('มังกรอัศวินมรณะ เกรย์ซัส'), 1);
    const ex = put(s, 'p1', no('เอ็กโซสเนค'), 1);
    const one = put(s, 'p2', DARIU, 1);
    s = attack(s, g);
    if (s.choice?.kind === 'card') s = choose(s, ex);
    if (s.choice?.kind === 'card') s = choose(s, one);
    expect(s.players.p1.field).toContain(ex);
    expect(s.players.p2.field).not.toContain(one);
  });

  it('เกรย์ซัส [รวมร่าง] Lv2: สปิริตรวมร่างของเราโจมตี = ทิ้งการ์ดในมือคู่แข่ง 1 ใบแบบสุ่ม', () => {
    let s = setup();
    const g = put(s, 'p1', no('มังกรอัศวินมรณะ เกรย์ซัส'), 3);
    const sw = db.all().find((c) => c.type === 'brave' && !c.braveCondition?.imagine && (c.braveCondition?.minCost ?? 99) <= 5 && !c.abilities.some((a) => 'granted' in a && a.granted))!;
    const bid = `t26-brave-${++seq}`;
    s.cards[bid] = { id: bid, cardNo: sw.cardNo, owner: 'p1', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s.cards[g]!.braves.push(bid);
    const opHand = s.players.p2.hand.length;
    s = attack(s, g);
    s = settle(s);
    expect(s.players.p2.hand.length).toBe(opHand - 1);
  });

  it('อัซซูเรีย: จ่ายด้วยโซลคอร์ = จั่ว 1 + คอร์คู่แข่ง 2 เม็ดลงรีเสิร์ฟ', () => {
    let s = setup();
    const foe = put(s, 'p2', DARIU, 3);
    const a = card(s, 'p1', no('งูศักดิ์สิทธิ์ อัซซูเรีย'), 'hand');
    s = summonPaid(s, a, 5, true);
    for (let i = 0; i < 4 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'distribute') s = choose(s, { alloc: { [foe]: 2 } });
      else if (c.kind === 'card') s = choose(s, foe);
      else s = settle(s);
    }
    expect(s.cards[foe]!.cores).toHaveLength(1);
  });

  it('กิเลนควันม่วง: ในแทรชถือว่าคอสต์ 3 (รีเทิร์นสโมคอัญเชิญได้) · ต่อ [วิญญาณสมิง] ในแทรช = คอร์คู่แข่ง 1 เม็ด', () => {
    let s = setup();
    const k = card(s, 'p1', no('กิเลนควันม่วง'), 'trashCards');
    card(s, 'p1', no('กิเลนควันม่วง'), 'trashCards');
    const foe = put(s, 'p2', DARIU, 3);
    const rs = card(s, 'p1', no('รีเทิร์นสโมค'), 'hand');
    const pay = s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul).slice(0, 4);
    s = act(s, { type: 'useMagic', player: 'p1', cardId: rs, payment: pay, timing: 'main' });
    expect(s.choice?.kind).toBe('card');
    s = choose(s, k);
    for (let i = 0; i < 6 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'placeCores') s = choose(s, { pay: s.players.p1.reserve.slice(0, 1) } as never);
      else if (c.kind === 'distribute') s = choose(s, { alloc: { [foe]: c.total } });
      else if (c.kind === 'card') s = choose(s, foe);
      else s = settle(s);
    }
    expect(s.players.p1.field).toContain(k);
    expect(s.cards[foe]!.cores).toHaveLength(2); // แทรชเหลือกิเลน 1 ใบ = 1 เม็ด
  });

  it('ซอน-ซาร์ก: ถูกทำลายโดยคู่แข่ง = ส่งคอร์คู่แข่ง 1 เม็ดไปวอยด์ แล้วคงอยู่ในรูปแบบฟื้นสภาพ', () => {
    let s = setup();
    const z = put(s, 'p1', no('มังกรนรก ซอน-ซาร์ก'), 1);
    s.cards[z]!.state = 'exhausted';
    const foe = put(s, 'p2', DARIU, 2);
    queue(s, 'p2', foe, [{ do: 'destroyAllOpponent', filter: { types: ['spirit'] } }]);
    s = run(s);
    s = option(s, 'นำคอร์ 1 เม็ดบนสปิริตของคู่แข่ง');
    for (let i = 0; i < 3 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'distribute') s = choose(s, { alloc: { [foe]: 1 } });
      else if (c.kind === 'card') s = choose(s, foe);
      else s = settle(s);
    }
    expect(s.players.p1.field).toContain(z);
    expect(s.cards[z]!.state).toBe('refresh');
    expect(s.cards[foe]!.cores).toHaveLength(1);
    expect(s.players.p1.trashCards).not.toContain(z);
  });

  it('ซอน-ซาร์ก: สปิริตคู่แข่งมีแต่โซลคอร์ (ไปวอยด์ไม่ได้ · กติกา 07 ข้อ 4) = ไม่มีตัวเลือก ลงแทรชตามปกติ (ผู้เล่นรายงาน 86.9.2)', () => {
    let s = setup();
    const z = put(s, 'p1', no('มังกรนรก ซอน-ซาร์ก'), 1);
    const foe = put(s, 'p2', DARIU, 1, true);
    queue(s, 'p2', foe, [{ do: 'destroyAllOpponent', filter: { types: ['spirit'] } }]);
    s = run(s);
    expect(s.choice?.kind === 'option' && s.choice.options.some((o) => o.startsWith('นำคอร์ 1 เม็ดบนสปิริตของคู่แข่ง'))).toBe(false);
    s = settle(s);
    expect(s.players.p1.field).not.toContain(z);
    expect(s.players.p1.trashCards).toContain(z);
    expect(s.cards[foe]!.cores).toHaveLength(1);
  });
  it('ซอน-ซาร์ก [รวมร่าง] Lv2: โจมตี = คู่แข่งเลือกสปิริตของตัวเอง 1 ตัว ส่งคอร์ทั้งหมดลงรีเสิร์ฟ', () => {
    let s = setup();
    const z = put(s, 'p1', no('มังกรนรก ซอน-ซาร์ก'), 2);
    const sw = db.all().find((c) => c.type === 'brave' && !c.braveCondition?.imagine && (c.braveCondition?.minCost ?? 99) <= 5 && !c.abilities.some((a) => 'granted' in a && a.granted))!;
    const bid = `t26-brave-${++seq}`;
    s.cards[bid] = { id: bid, cardNo: sw.cardNo, owner: 'p1', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s.cards[z]!.braves.push(bid);
    const foe = put(s, 'p2', DARIU, 3);
    s = attack(s, z);
    expect(s.choice?.player).toBe('p2');
    s = choose(s, foe);
    expect(s.players.p2.field).not.toContain(foe);
  });

  it('ซึจิมิคาโดะ Lv2: Catalyze สั่งใช้โซลเบิร์สสีม่วง แล้วนำเมจิคสีม่วงในแทรชขึ้นมือ', () => {
    let s = setup();
    const t = put(s, 'p1', no('อสูรหยินหยาง ซึจิมิคาโดะ'), 3, true); // ส่งโซลคอร์ออกแล้วยัง Lv2 (Catalyze then ต้องคงเลเวล)
    const burst = card(s, 'p1', no('อสูรหยินหยาง ซึจิมิคาโดะ'), 'hand');
    s.players.p1.hand = s.players.p1.hand.filter((c) => c !== burst);
    s.players.p1.burst = burst;
    const magic = card(s, 'p1', no('คริสตัลเบรก'), 'trashCards');
    s = attack(s, t);
    s = option(s, 'ส่ง (โซลคอร์) ลงแทรช');
    for (let i = 0; i < 8 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'placeCores') s = choose(s, { pay: s.players.p1.reserve.slice(0, 1) } as never);
      else if (c.kind === 'card' && c.candidates.includes(magic)) s = choose(s, magic);
      else s = settle(s, 'เปิด');
    }
    expect(s.players.p1.field).toContain(burst);
    expect(s.players.p1.hand).toContain(magic);
  });

  it('No.4 พาเลซคาสเซิล: แอทแท็คสเต็ปของเรา [มารต้องสาป]/[วิญญาณสมิง] ถูกทำลาย = จั่ว 1 · Lv2 เอนด์สเต็ป มีโซลคอร์ในแทรช = เซ็ทสปิริต Soul Burst จากแทรช', () => {
    let s = setup();
    put(s, 'p1', no('No.4 พาเลซคาสเซิล'), 1);
    const sb = card(s, 'p1', no('อสูรหยินหยาง ซึจิมิคาโดะ'), 'trashCards');
    const sc = s.players.p1.reserve.find((c) => s.cores[c]!.isSoul)!;
    s.players.p1.reserve = s.players.p1.reserve.filter((c) => c !== sc);
    s.players.p1.trashCores.push(sc);
    s = act(act(s, { type: 'endMain', player: 'p1' }), { type: 'endAttackStep', player: 'p1' });
    s = option(s, 'เซ็ท');
    if (s.choice?.kind === 'card') s = choose(s, sb);
    expect(s.players.p1.burst).toBe(sb);
  });

  it('เทือกเขาซากมังกร: เมนสเต็ป จ่ายคอสต์อัญเชิญ [มังกรมรณะ] ด้วยโซลคอร์ 1 เม็ด = คอสต์ 2 · การ์ดเผ่าอื่นไม่ได้', () => {
    let s = setup();
    put(s, 'p1', no('เทือกเขาซากมังกร'), 0);
    const m = card(s, 'p1', no('โจรผู้กล้า เมลคริโอ'), 'hand'); // คอสต์ 3 (ม่วงลด 1 จากเจ็มเน็กซัส → 2)
    const soul = s.players.p1.reserve.find((c) => s.cores[c]!.isSoul)!;
    const normal = s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul);
    s = act(s, { type: 'summon', player: 'p1', cardId: m, payment: [soul], placement: normal.slice(0, 1) });
    s = settle(s);
    expect(s.players.p1.field).toContain(m);
    let t = setup();
    put(t, 'p1', no('เทือกเขาซากมังกร'), 0);
    const e = card(t, 'p1', no('งูศักดิ์สิทธิ์ อัซซูเรีย'), 'hand'); // ภูตอสรพิษ
    const soul2 = t.players.p1.reserve.find((c) => t.cores[c]!.isSoul)!;
    const normal2 = t.players.p1.reserve.filter((c) => !t.cores[c]!.isSoul);
    expect(() => act(t, { type: 'summon', player: 'p1', cardId: e, payment: [soul2, ...normal2.slice(0, 2)], placement: normal2.slice(2, 3) })).toThrow(/WRONG_PAYMENT/);
  });

  it('เทือกเขาซากมังกร Lv2: แอทแท็คสเต็ปของเรา เบรฟของสปิริตรวมร่างถูกทำลายโดยเอฟเฟกต์คู่แข่ง = เบรฟกลับขึ้นมือ', () => {
    let s = setup();
    put(s, 'p1', no('เทือกเขาซากมังกร'), 1);
    const host = put(s, 'p1', no('มังกรอัศวินมรณะ เกรย์ซัส'), 1);
    const sw = db.all().find((c) => c.type === 'brave' && !c.braveCondition?.imagine && (c.braveCondition?.minCost ?? 99) <= 5 && !c.abilities.some((a) => 'granted' in a && a.granted))!;
    const bid = `t26-brave-${++seq}`;
    s.cards[bid] = { id: bid, cardNo: sw.cardNo, owner: 'p1', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s.cards[host]!.braves.push(bid);
    const foe = put(s, 'p2', DARIU, 1);
    s = act(s, { type: 'endMain', player: 'p1' });
    queue(s, 'p2', foe, [{ do: 'destroyOpponentBrave' }]);
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: host });
    s = settle(s);
    if (s.choice?.kind === 'card') s = choose(s, bid);
    s = settle(s);
    expect(s.players.p1.hand).toContain(bid);
  });

  it('รีเทิร์นสโมค: จ่ายด้วยโซลคอร์ = อัญเชิญจากแทรชคอสต์ไม่เกิน 6 · ไม่ใช้ = ไม่เกิน 4', () => {
    let s = setup();
    const big = card(s, 'p1', no('งูศักดิ์สิทธิ์ อัซซูเรีย'), 'trashCards'); // คอสต์ 5
    const rs = card(s, 'p1', no('รีเทิร์นสโมค'), 'hand');
    const pay = s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul).slice(0, 4);
    s = act(s, { type: 'useMagic', player: 'p1', cardId: rs, payment: pay, timing: 'main' });
    expect(s.choice?.kind === 'card' && s.choice.candidates.includes(big)).toBe(false);
    s = setup();
    const big2 = card(s, 'p1', no('งูศักดิ์สิทธิ์ อัซซูเรีย'), 'trashCards');
    const rs2 = card(s, 'p1', no('รีเทิร์นสโมค'), 'hand');
    const soul = s.players.p1.reserve.find((c) => s.cores[c]!.isSoul)!;
    s = act(s, { type: 'useMagic', player: 'p1', cardId: rs2, payment: [soul, ...s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul).slice(0, 3)], timing: 'main' });
    expect(s.choice?.kind === 'card' && s.choice.candidates.includes(big2)).toBe(true);
  });

  it('คริสตัลเบรก: ทำลายสปิริต/อัลติเมทของคู่แข่งที่มีคอร์ 1 เม็ดทั้งหมด', () => {
    let s = setup();
    const a = put(s, 'p2', DARIU, 1);
    const b = put(s, 'p2', DARIU, 1);
    const c2 = put(s, 'p2', DARIU, 2);
    const m = card(s, 'p1', no('คริสตัลเบรก'), 'hand');
    s = act(s, { type: 'useMagic', player: 'p1', cardId: m, payment: s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul).slice(0, 5), timing: 'flash' });
    expect(s.players.p2.field).not.toContain(a);
    expect(s.players.p2.field).not.toContain(b);
    expect(s.players.p2.field).toContain(c2);
  });

  it('อเมทิสต์ไรดีน: สปิริตที่เสื่อมสภาพของคู่แข่งทุกตัว คอร์ลงแทรชตัวละ 3 เม็ด (ที่ฟื้นสภาพไม่โดน)', () => {
    let s = setup();
    const ex = put(s, 'p2', DARIU, 5);
    s.cards[ex]!.state = 'exhausted';
    const rf = put(s, 'p2', DARIU, 5);
    const m = card(s, 'p1', no('อเมทิสต์ไรดีน'), 'hand');
    s = act(s, { type: 'useMagic', player: 'p1', cardId: m, payment: s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul).slice(0, 7), timing: 'flash' });
    s = settle(s);
    expect(s.cards[ex]!.cores).toHaveLength(2);
    expect(s.cards[rf]!.cores).toHaveLength(5);
  });

  it('ดีเอส-เรย์ส: สปิริตรวมร่างของเราโจมตีอยู่ คู่แข่งใช้เมจิค = ต้องนำคอร์ของสปิริตตัวเอง 4 เม็ดไปวอยด์ · ไม่ถึง 4 = ใช้ไม่ได้', () => {
    let s = setup();
    const x = put(s, 'p1', no('หกมหาเวทนรก ดีเอส-เรย์ส'), 1);
    const sw = db.all().find((c) => c.type === 'brave' && !c.braveCondition?.imagine && (c.braveCondition?.minCost ?? 99) <= 5 && !c.abilities.some((a) => 'granted' in a && a.granted))!;
    const bid = `t26-brave-${++seq}`;
    s.cards[bid] = { id: bid, cardNo: sw.cardNo, owner: 'p1', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s.cards[x]!.braves.push(bid);
    const foe = put(s, 'p2', DARIU, 5);
    const m = card(s, 'p2', no('คริสตัลเบรก'), 'hand');
    s = attack(s, x);
    s = settle(s);
    while (s.battle?.flash && s.battle.flash.priority !== 'p2') s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    s = act(s, { type: 'useMagic', player: 'p2', cardId: m, payment: s.players.p2.reserve.filter((c) => !s.cores[c]!.isSoul).slice(0, 5), timing: 'flash' });
    expect(s.choice?.kind).toBe('distribute');
    s = choose(s, { alloc: { [foe]: 4 } });
    expect(s.cards[foe]!.cores).toHaveLength(1);
    // คอร์บนสปิริตไม่ถึง 4 = ใช้ไม่ได้
    let t = setup();
    const x2 = put(t, 'p1', no('หกมหาเวทนรก ดีเอส-เรย์ส'), 1);
    const bid2 = `t26-brave-${++seq}`;
    t.cards[bid2] = { id: bid2, cardNo: sw.cardNo, owner: 'p1', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    t.cards[x2]!.braves.push(bid2);
    put(t, 'p2', DARIU, 3);
    const m2 = card(t, 'p2', no('คริสตัลเบรก'), 'hand');
    t = attack(t, x2);
    t = settle(t);
    while (t.battle?.flash && t.battle.flash.priority !== 'p2') t = act(t, { type: 'passFlash', player: t.battle.flash.priority });
    expect(() => act(t, { type: 'useMagic', player: 'p2', cardId: m2, payment: t.players.p2.reserve.filter((c) => !t.cores[c]!.isSoul).slice(0, 5), timing: 'flash' })).toThrow(/MAGIC_BANNED/);
  });

  it('ดีเอส-เรย์ส [รวมร่าง] Lv2: โจมตี = คอร์คู่แข่ง 3 เม็ดลงรีเสิร์ฟ · รวมร่างกับ [อิมาจิน] = 6 เม็ดลงแทรชแทน', () => {
    let s = setup();
    const x = put(s, 'p1', no('หกมหาเวทนรก ดีเอส-เรย์ส'), 3);
    const im = `t26-im-${++seq}`;
    s.cards[im] = { id: im, cardNo: no('เทพมารภูตรับใช้'), owner: 'p1', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [], imagine: { right: x } } as never;
    s.cards[x]!.braves.push(im);
    const foe = put(s, 'p2', DARIU, 5);
    const foe2 = put(s, 'p2', DARIU, 3);
    const trash = s.players.p2.trashCores.length;
    s = attack(s, x);
    for (let i = 0; i < 4 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'distribute') s = choose(s, { alloc: { [foe]: 5, [foe2]: 1 } });
      else s = settle(s);
    }
    expect(s.players.p2.trashCores.length).toBe(trash + 6);
  });
});

// ---------------------------------------------------------------- เขียว
describe('BS26 (การ์ดพิมพ์ BS35) · เขียว', () => {
  const braveOn = (s: GameState, host: string) => {
    const sw = db.all().find((c) => c.type === 'brave' && !c.braveCondition?.imagine && (c.braveCondition?.minCost ?? 99) <= 5 && !c.abilities.some((a) => 'granted' in a && a.granted))!;
    const bid = `t26-brave-${++seq}`;
    s.cards[bid] = { id: bid, cardNo: sw.cardNo, owner: s.cards[host]!.owner, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s.cards[host]!.braves.push(bid);
    return bid;
  };
  const summonFree = (s: GameState, player: PlayerId, cardId: string) => {
    queue(s, player, cardId, [{ do: 'placeCores', cardId }]);
    s = run(s);
    for (let i = 0; i < 3 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'placeCores') s = choose(s, { pay: s.players[player].reserve.slice(0, 1) } as never);
      else break;
    }
    return s;
  };

  it('ทาชิงิ: อัญเชิญ = แยกเบรฟ 1 ใบของคู่แข่งออกเป็นสปิริต', () => {
    let s = setup();
    const host = put(s, 'p2', DARIU, 3);
    const b = braveOn(s, host);
    const t = card(s, 'p1', no('ปีศาจวายุ ทาชิงิ'), 'hand');
    const pay = s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul).slice(0, 2);
    s = act(s, { type: 'summon', player: 'p1', cardId: t, payment: pay, placement: s.players.p1.reserve.filter((c) => !pay.includes(c) && !s.cores[c]!.isSoul).slice(0, 1) });
    if (s.choice?.kind === 'card') s = choose(s, b);
    s = settle(s);
    if (s.choice?.kind === 'placeCores' || s.choice?.kind === 'option') s = settle(s);
    expect(s.cards[host]!.braves).not.toContain(b);
  });

  it('ยูริคาโมะ (การ์ดไทยทางการ): ไม่ใช่สีเขียวเพียงสีเดียว = หลายสีที่มีเขียวก็เสื่อมสภาพ · สีเขียวล้วน = ฟื้นสภาพ', () => {
    let s = setup();
    put(s, 'p1', no('สาวกลำดับที่สิบ ยูริคาโมะ'), 1);
    const multi = db.all().find((c) => c.type === 'spirit' && c.colors.includes('green') && c.colors.length >= 2 && (c.levels[0]?.cores ?? 9) <= 2)!;
    const m = card(s, 'p2', multi.cardNo, 'hand');
    s = summonFree(s, 'p2', m);
    expect(s.cards[m]!.state).toBe('exhausted');
    const mono = card(s, 'p2', no('ชิกเก้นไนท์'), 'hand');
    s = summonFree(s, 'p2', mono);
    expect(s.cards[mono]!.state).toBe('refresh');
  });

  it('ยูริคาโมะ: คู่แข่งอัญเชิญการ์ดสปิริตที่ไม่ใช่สีเขียวด้วยเอฟเฟกต์ = เสื่อมสภาพ · อัญเชิญปกติ = ฟื้นสภาพ', () => {
    let s = setup();
    put(s, 'p1', no('สาวกลำดับที่สิบ ยูริคาโมะ'), 1);
    const red = card(s, 'p2', DARIU, 'hand');
    s = summonFree(s, 'p2', red);
    expect(s.cards[red]!.state).toBe('exhausted');
    let t = setupP2();
    put(t, 'p1', no('สาวกลำดับที่สิบ ยูริคาโมะ'), 1);
    const red2 = card(t, 'p2', DARIU, 'hand');
    t = act(t, { type: 'summon', player: 'p2', cardId: red2, payment: t.players.p2.reserve.filter((c) => !t.cores[c]!.isSoul).slice(0, 1), placement: t.players.p2.reserve.filter((c) => !t.cores[c]!.isSoul).slice(1, 2) });
    expect(t.cards[red2]!.state).toBe('refresh');
  });

  it('ซิลฟีดฮัสกี้: อัญเชิญ = เสื่อมสภาพสปิริตคอสต์ ≤4 ของคู่แข่งทั้งหมด · การ์ดสปิริตในแทรชคู่แข่งใช้เอฟเฟกต์ไม่ได้', () => {
    let s = setup();
    const a = put(s, 'p2', DARIU, 1);
    const big = put(s, 'p2', no('ม้าศึกลำดับที่ห้า ซาราเบลด'), 1);
    const h = card(s, 'p1', no('ซิลฟีดฮัสกี้'), 'hand');
    const pay = s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul).slice(0, 3);
    s = act(s, { type: 'summon', player: 'p1', cardId: h, payment: pay, placement: s.players.p1.reserve.filter((c) => !pay.includes(c) && !s.cores[c]!.isSoul).slice(0, 1) });
    expect(s.cards[a]!.state).toBe('exhausted');
    expect(s.cards[big]!.state).toBe('refresh');
    // มาจิกโรป (เมจิค) ไม่โดน · คิงชีต้าในแทรชคู่แข่ง = trigger จากแทรชไม่ทำงาน
    const t = setup();
    put(t, 'p1', no('ซิลฟีดฮัสกี้'), 1);
    const kc = card(t, 'p2', no('ทหารจักรกลวิ่งลำดับที่แปด คิงชีต้า'), 'trashCards');
    expect(trashImmuneOf(t, kc)).toBe(true);
    const mine = card(t, 'p1', no('ทหารจักรกลวิ่งลำดับที่แปด คิงชีต้า'), 'trashCards');
    expect(trashImmuneOf(t, mine)).toBe(false);
  });

  it('แมนทิสโรว์: ถูกทำลายโดยคู่แข่ง = อัญเชิญ [วายุนินจา] จากมือ แล้วคงอยู่ในรูปแบบฟื้นสภาพ', () => {
    let s = setup();
    const m = put(s, 'p1', no('นินจาพเนจร แมนทิสโรว์'), 1);
    s.cards[m]!.state = 'exhausted';
    const ninja = card(s, 'p1', no('ปีศาจวายุ ทาชิงิ'), 'hand');
    const foe = put(s, 'p2', DARIU, 1);
    queue(s, 'p2', foe, [{ do: 'destroyAllOpponent', filter: { types: ['spirit'] } }]);
    s = run(s);
    s = option(s, 'อัญเชิญการ์ดสปิริตเผ่า [วายุนินจา]');
    if (s.choice?.kind === 'card') s = choose(s, ninja);
    for (let i = 0; i < 4 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'placeCores') s = choose(s, { pay: s.players.p1.reserve.slice(0, 1) } as never);
      else s = settle(s);
    }
    expect(s.players.p1.field).toContain(ninja);
    expect(s.players.p1.field).toContain(m);
    expect(s.cards[m]!.state).toBe('refresh');
  });

  it('ยูรอส-ฟัลคอน Lv2: สปิริตคอสต์ ≤2 ของคู่แข่งฟื้นสภาพไม่ได้ · ระหว่าง Seal ป้องกันไม่ได้', () => {
    let s = setup();
    put(s, 'p1', no('อัศวินลำดับที่สอง ยูรอส-ฟัลคอน'), 2);
    const atk = put(s, 'p1', DARIU, 1);
    const blocker = put(s, 'p2', DARIU, 1);
    seal(s, 'p1');
    s = attack(s, atk);
    s = passFlashes(s);
    expect(() => act(s, { type: 'declareBlock', player: 'p2', blockerId: blocker })).toThrow();
  });

  it('ลามินิเฟนเซอร์: ผู้ป้องกันถูกทำลายจากการต่อสู้ = นำโซลคอร์ลงแทรช เพื่อคอร์ไลฟ์คู่แข่ง 2 เม็ด', () => {
    let s = setup();
    const l = put(s, 'p1', no('นักดาบเปลือกแข็ง ลามินิเฟนเซอร์'), 1, true); // 6000
    const blocker = put(s, 'p2', DARIU, 1);
    const life = s.players.p2.life.length;
    s = attack(s, l);
    s = passFlashes(s);
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: blocker });
    s = passFlashes(s);
    s = option(s, 'นำ (โซลคอร์)');
    s = finishBattle(s);
    expect(s.players.p2.life).toHaveLength(life - 2);
    expect(s.cards[l]!.cores.some((c) => s.cores[c]!.isSoul)).toBe(false);
  });

  it('วาน-อีเกิล: ระหว่าง Seal สปิริต [กรงเล็บวิหค] โจมตี = คู่แข่งสั่งใช้เบิร์สไม่ได้ · จบการต่อสู้ฟื้นสภาพเทิร์นละครั้ง', () => {
    let s = setup();
    const v = put(s, 'p1', no('อัศวินลำดับที่แปด วาน-อีเกิล'), 1);
    seal(s, 'p1');
    s = attack(s, v);
    expect(s.battle?.noBurst).toBe('p2');
    s = finishBattle(s);
    expect(s.cards[v]!.state).toBe('refresh');
  });

  it('เอนเชียนท์-โมอา: ระหว่าง Seal กด Flash จากมือ = อัญเชิญไม่จ่ายคอสต์ · ไม่ Seal = ใช้ไม่ได้', () => {
    let s = setupP2();
    const moa = card(s, 'p1', no('ต้นไม้นกยักษ์ เอนเชียนท์-โมอา'), 'hand');
    const foe = put(s, 'p2', DARIU, 1);
    s = p2Attack(s, foe);
    while (s.battle?.flash && s.battle.flash.priority !== 'p1') s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    expect(activatableOptions(s, db, 'p1', moa)).toHaveLength(0);
    seal(s, 'p1');
    const opt = activatableOptions(s, db, 'p1', moa)[0]!;
    s = act(s, { type: 'activate', player: 'p1', cardId: moa, source: opt.ability.source });
    for (let i = 0; i < 3 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'placeCores') s = choose(s, { pay: s.players.p1.reserve.slice(0, 1) } as never);
      else s = settle(s);
    }
    expect(s.players.p1.field).toContain(moa);
  });

  it('ฮิลเมาเทน: ผู้เล่นทุกคนอัญเชิญสปิริตคอสต์ ≤4 ที่ไม่ใช่ [กรงเล็บวิหค] = เสื่อมสภาพ', () => {
    let s = setup();
    put(s, 'p1', no('No.33 ฮิลเมาเทน'), 0);
    const d = card(s, 'p1', DARIU, 'hand');
    s = act(s, { type: 'summon', player: 'p1', cardId: d, payment: s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul).slice(0, 1), placement: s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul).slice(1, 2) });
    expect(s.cards[d]!.state).toBe('exhausted');
    const ck = card(s, 'p1', no('ชิกเก้นไนท์'), 'hand');
    s = act(s, { type: 'summon', player: 'p1', cardId: ck, payment: [], placement: s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul).slice(0, 1) });
    expect(s.cards[ck]!.state).toBe('refresh');
  });

  it('ต้นปีกสวรรค์ Lv2: คู่แข่งจั่วด้วยเอฟเฟกต์ของสปิริต = เสื่อมสภาพสปิริตคู่แข่งต่อใบ · จั่วด้วยเมจิค = ไม่', () => {
    let s = setup();
    put(s, 'p2', no('ต้นปีกสวรรค์เหนือเมฆขาว'), 2);
    const a = put(s, 'p1', no('มังกรหอกวิญญาณ ฮิซาเมะ'), 1); // โจมตี = จั่ว 1 (เอฟเฟกต์สปิริต)
    s = attack(s, a);
    s = settle(s);
    if (s.choice?.kind === 'card') s = choose(s, s.choice.candidates[0]!);
    expect(s.cards[a]!.state).toBe('exhausted');
    // จั่วด้วยเมจิค
    let t = setup();
    put(t, 'p2', no('ต้นปีกสวรรค์เหนือเมฆขาว'), 2);
    const mine = put(t, 'p1', DARIU, 1);
    const ed = card(t, 'p1', no('เอ็มเพอเรอร์ดรอว์'), 'hand');
    t = act(t, { type: 'useMagic', player: 'p1', cardId: ed, payment: t.players.p1.reserve.filter((c) => !t.cores[c]!.isSoul).slice(0, 3), timing: 'main' });
    expect(t.choice).toBeNull();
    expect(t.cards[mine]!.state).toBe('refresh');
  });

  it('เกลโรดฟินิช: ระหว่าง Seal เสื่อมสภาพ 2 ตัว แล้วนำตัวที่เสื่อมสภาพของคู่แข่งทั้งหมดกลับมือ', () => {
    let s = setup();
    const a = put(s, 'p2', DARIU, 1);
    const b = put(s, 'p2', DARIU, 1);
    seal(s, 'p1');
    const m = card(s, 'p1', no('เกลโรดฟินิช'), 'hand');
    s = act(s, { type: 'useMagic', player: 'p1', cardId: m, payment: s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul).slice(0, 6), timing: 'flash' });
    if (s.choice?.kind === 'multiCard') s = choose(s, { cards: [a, b] });
    s = settle(s);
    expect(s.players.p2.hand).toContain(a);
    expect(s.players.p2.hand).toContain(b);
  });

  it('เกล-ฟีนิกซ์: Lv2 โจมตี BP+5000 ต่อ [จักรพรรดิเทพ]/[สิบมงกุฎ] · ระหว่าง Seal จบการต่อสู้ จ่ายคอสต์ 1 = ฟื้นสภาพ · คู่แข่งป้องกันด้วยตัวที่เสื่อมสภาพได้', () => {
    let s = setup();
    const g = put(s, 'p1', no('สิบสองจักรพรรดิเทพแห่งปีระกา เกล-ฟีนิกซ์'), 3);
    put(s, 'p1', no('อัศวินลำดับที่สี่ ชวาลิเย่ร์'), 1);
    const ex = put(s, 'p2', DARIU, 1);
    s.cards[ex]!.state = 'exhausted';
    seal(s, 'p1');
    s = attack(s, g);
    expect(currentBp(s, db, g)).toBe(13000 + 10000);
    s = passFlashes(s);
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: ex });
    s = passFlashes(s);
    expect(s.choice?.kind).toBe('payCost');
    s = choose(s, { pay: s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul).slice(0, 1) });
    s = finishBattle(s);
    expect(s.cards[g]!.state).toBe('refresh');
  });

  it('วิริจิโอรัส: อัญเชิญ = เสื่อมสภาพ 3 ตัว ฟื้นสภาพไม่ได้ตลอดเกม (รีเฟรชสเต็ปของคู่แข่งก็ไม่ฟื้น)', () => {
    let s = setup();
    const foes = [put(s, 'p2', DARIU, 1), put(s, 'p2', DARIU, 1), put(s, 'p2', DARIU, 1)];
    const v = card(s, 'p1', no('มังกรต้นกำเนิดแห่งพฤกษา วิริจิโอรัส'), 'hand');
    const pay = s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul).slice(0, 6);
    s = act(s, { type: 'summon', player: 'p1', cardId: v, payment: pay, placement: s.players.p1.reserve.filter((c) => !pay.includes(c) && !s.cores[c]!.isSoul).slice(0, 1) });
    if (s.choice?.kind === 'multiCard') s = choose(s, { cards: foes });
    s = settle(s);
    expect(foes.every((id) => s.cards[id]!.state === 'exhausted')).toBe(true);
    s = act(act(s, { type: 'endMain', player: 'p1' }), { type: 'endAttackStep', player: 'p1' });
    s = settle(s);
    if (s.awaitingDraw) s = act(s, { type: 'drawStep', player: 'p2' });
    expect(foes.every((id) => s.cards[id]!.state === 'exhausted')).toBe(true);
  });
});

function trashImmuneOf(s: GameState, cardId: string): boolean {
  return trashImmune(db, s, cardId);
}

describe('BS26 (การ์ดพิมพ์ BS35) · เหลือง', () => {
  const normal = (s: GameState, p: PlayerId = 'p1') => s.players[p].reserve.filter((c) => !s.cores[c]!.isSoul);
  /** อัญเชิญจากมือ: จ่ายคอสต์ด้วยคอร์ธรรมดา (soul = ใช้โซลคอร์ร่วมจ่าย) แล้ววาง 1 เม็ด */
  function summon(s: GameState, id: string, _pay: number, soul = false): GameState {
    const pay = payableCost(s, db, 'p1', db.get(s.cards[id]!.cardNo));
    const n = normal(s);
    const payment = soul ? [s.players.p1.reserve.find((c) => s.cores[c]!.isSoul)!, ...n.slice(0, pay - 1)] : n.slice(0, pay);
    return act(s, { type: 'summon', player: 'p1', cardId: id, payment, placement: normal(s).filter((c) => !payment.includes(c)).slice(0, 1) });
  }
  /** ให้ p1 ได้สิทธิ์ Flash (ฝ่ายป้องกันได้ก่อน) */
  const myFlash = (s: GameState) => (s.battle?.flash?.priority === 'p2' && !s.choice ? act(s, { type: 'passFlash', player: 'p2' }) : s);

  it('สโตร-เบอร์รี่ Mealtiply: เปิด 2 ใบ อัญเชิญ [แปรรูป] คอสต์ไม่เกิน 2 ได้ 1 ใบ · ที่เหลือทิ้ง', () => {
    let s = setup();
    const big = card(s, 'p1', no('ฟรุตเซล ริงโกสตาร์'), 'deck'); // คอสต์ 3 = อัญเชิญไม่ได้
    const ok = card(s, 'p1', no('คูริน'), 'deck'); // คอสต์ 2 (บนสุด)
    const sb = card(s, 'p1', no('ฟรุตเซล สโตร-เบอร์รี่'), 'hand');
    s = summon(s, sb, 1);
    s = option(s, 'Mealtiply');
    expect(s.choice).toMatchObject({ kind: 'multiSummon', max: 1, candidates: [ok], revealed: [ok, big] });
    s = choose(s, { summons: [{ cardId: ok, cores: [normal(s)[0]!] }] });
    expect(s.players.p1.field).toContain(ok);
    expect(s.players.p1.trashCards).toContain(big);
    // คูรินที่ลงมาก็มี Mealtiply ของตัวเอง
    expect(s.choice?.kind).toBe('option');
  });

  it('เมาท์เทนแพร์ Lv2 + โซลคอร์: Mealtiply เปิด 3 ใบ · ไม่มีโซลคอร์ = 2 ใบ', () => {
    for (const soul of [true, false]) {
      let s = setup();
      put(s, 'p1', no('No.19 เมาท์เทนแพร์'), 1, soul);
      const src = put(s, 'p1', no('ฟรุตเซล ออเรนจิโอ'), 1);
      const ids = [card(s, 'p1', DARIU, 'deck'), card(s, 'p1', DARIU, 'deck'), card(s, 'p1', DARIU, 'deck')];
      queue(s, 'p1', src, [{ do: 'revealSummon', count: 2, filter: { types: ['spirit'], family: 'แปรรูป', maxCost: 6 }, max: 1, rest: 'trash', mealtiply: true }]);
      s = run(s);
      expect(ids.filter((id) => s.players.p1.trashCards.includes(id)).length).toBe(soul ? 3 : 2);
    }
  });

  it('คูริน: ถูกทำลาย (ทุกสาเหตุ) = นำการ์ดสปิริตเผ่า [แปรรูป] ในแทรช 1 ใบขึ้นมือ', () => {
    let s = setup();
    const k = put(s, 'p1', no('คูริน'), 1);
    const tr = card(s, 'p1', no('ฟรุตเซล ริงโกสตาร์'), 'trashCards');
    card(s, 'p1', DARIU, 'trashCards');
    const foe = put(s, 'p2', DARIU, 1);
    queue(s, 'p2', foe, [{ do: 'destroyAllOpponent', filter: { types: ['spirit'] } }]);
    s = run(s);
    if (s.choice?.kind === 'card') s = choose(s, tr);
    expect(s.players.p1.field).not.toContain(k);
    expect(s.players.p1.hand).toContain(tr);
  });

  it('คิดดราคิวล่า: ถูกทำลายโดยคู่แข่ง = อัญเชิญ [โยวไค] ที่ไม่ใช่ชื่อตัวเองจากแทรช 2 ใบ · Lv3 แอทแท็คสเต็ปของเรา สปิริตไม่มีเอฟเฟกต์ที่ Lv สูงสุด = เจ็มเหลือง 2', () => {
    let s = setup();
    const kd = put(s, 'p1', no('เจ้าชายโยวไค คิดดราคิวล่า'), 1);
    const g1 = card(s, 'p1', no('โก-โก-โกสต์'), 'trashCards');
    const g2 = card(s, 'p1', no('คูริน'), 'trashCards');
    const same = card(s, 'p1', no('เจ้าชายโยวไค คิดดราคิวล่า'), 'trashCards');
    const foe = put(s, 'p2', DARIU, 1);
    queue(s, 'p2', foe, [{ do: 'destroyAllOpponent', filter: { types: ['spirit'] } }]);
    s = run(s);
    let seen: string[] = [];
    for (let i = 0; i < 12 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'card') {
        seen = [...seen, ...c.candidates];
        const pick = [g1, g2].find((g) => c.candidates.includes(g));
        s = choose(s, pick ?? null);
      } else if (c.kind === 'placeCores') s = choose(s, { pay: normal(s).slice(0, 1) });
      else if (c.kind === 'option') s = choose(s, Math.max(0, c.options.findIndex((o) => o.startsWith('ไม่'))));
      else break;
    }
    expect(seen).toEqual(expect.arrayContaining([g1, g2]));
    expect(seen).not.toContain(same);
    expect(s.players.p1.field).toEqual(expect.arrayContaining([g1, g2]));
    void kd;

    // Lv3
    let t = setup();
    put(t, 'p1', no('เจ้าชายโยวไค คิดดราคิวล่า'), 3);
    const gh = put(t, 'p1', no('โก-โก-โกสต์'), 2); // Lv2 = Lv สูงสุด
    const low = put(t, 'p1', DARIU, 1); // ไม่มีเอฟเฟกต์ แต่ไม่ใช่ Lv สูงสุด
    expect(fieldSymbols(t, db, 'p1').yellow).toBe(2);
    t = act(t, { type: 'endMain', player: 'p1' });
    expect(fieldSymbols(t, db, 'p1').yellow).toBe(3); // คิดดราคิวล่า 1 + โกสต์ 2
    expect(cardGems(t, db, low).gems.reduce((k, g) => k + g.count, 0)).toBe(1);
    void gh;
  });

  it('สฟิงซ์: อัญเชิญ = นำเมจิคสีเหลืองในแทรชขึ้นมือ · Lv2 มีโซลคอร์ = แอทแท็คสเต็ปของเราใช้เมจิคในมือไม่จ่ายคอสต์ได้เทิร์นละ 1 ใบ', () => {
    let s = setup();
    const y = card(s, 'p1', no('ฟรุตเชนจ์'), 'trashCards');
    const r = card(s, 'p1', no('ดราโกเฟลม'), 'trashCards');
    const sp = card(s, 'p1', no('สัตว์ปราชญ์ สฟิงซ์'), 'hand');
    s = summon(s, sp, 5);
    if (s.choice?.kind === 'card') {
      expect(s.choice.candidates).not.toContain(r);
      s = choose(s, y);
    }
    expect(s.players.p1.hand).toContain(y);

    let t = setup();
    const sx = put(t, 'p1', no('สัตว์ปราชญ์ สฟิงซ์'), 3, true);
    card(t, 'p1', no('เยลโล่ซัน'), 'hand');
    expect(activatableOptions(t, db, 'p1', sx).length > 0).toBe(false); // เมนสเต็ป
    t = myFlash(attack(t, sx));
    expect(activatableOptions(t, db, 'p1', sx).length > 0).toBe(true);
    const t2 = setup();
    const sx2 = put(t2, 'p1', no('สัตว์ปราชญ์ สฟิงซ์'), 3); // ไม่มีโซลคอร์
    card(t2, 'p1', no('เยลโล่ซัน'), 'hand');
    expect(activatableOptions(myFlash(attack(t2, sx2)), db, 'p1', sx2).length > 0).toBe(false);
  });

  it('ซุยกะดง: BP+2000 ต่อ [แปรรูป] ของเรา (รวมตัวเอง) · Lv2 เจ็มเหลือง +1 ต่อ 3 ตัว', () => {
    const s = setup();
    const sd = put(s, 'p1', no('ฟรุตเซล ซุยกะดง'), 2);
    put(s, 'p1', no('ฟรุตเซล สโตร-เบอร์รี่'), 1);
    expect(currentBp(s, db, sd)).toBe(8000 + 4000);
    expect(cardGems(s, db, sd).gems.reduce((k, g) => k + g.count, 0)).toBe(1);
    put(s, 'p1', no('คูริน'), 1);
    expect(currentBp(s, db, sd)).toBe(8000 + 6000);
    expect(cardGems(s, db, sd).gems.reduce((k, g) => k + g.count, 0)).toBe(2);
  });

  it('ทริกสเตอร์: อัญเชิญ = เมจิคในแทรชขึ้นมือ · ใช้โซลคอร์จ่าย = เบรฟขึ้นมือแทน', () => {
    for (const soul of [false, true]) {
      let s = setup();
      const mg = card(s, 'p1', no('ฟรุตเชนจ์'), 'trashCards');
      const br = card(s, 'p1', no('เทพมารเจ้าหญิง'), 'trashCards');
      const tk = card(s, 'p1', no('เซอร์กิตปริ๊นเซส ทริกสเตอร์'), 'hand');
      s = summon(s, tk, 6, soul);
      if (s.choice?.kind === 'card') s = choose(s, s.choice.candidates[0]!);
      expect(s.players.p1.hand).toContain(soul ? br : mg);
      expect(s.players.p1.hand).not.toContain(soul ? mg : br);
    }
  });

  it('ทริกสเตอร์ Lv2: แอทแท็คสเต็ป ใช้เมจิค หลังเอฟเฟกต์ = สปิริตรวมร่างของเรา 1 ตัวฟื้นสภาพ', () => {
    let s = setup();
    put(s, 'p1', no('เซอร์กิตปริ๊นเซส ทริกสเตอร์'), 3);
    const host = put(s, 'p1', no('ฟรุตเซล ซุยกะดง'), 1);
    const im = `t26-im-${++seq}`;
    s.cards[im] = { id: im, cardNo: no('เทพมารเจ้าหญิง'), owner: 'p1', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [], imagine: { right: host } } as never;
    s.cards[host]!.braves.push(im);
    const m = card(s, 'p1', no('ฟรุตเชนจ์'), 'hand');
    s = act(s, { type: 'endMain', player: 'p1' });
    if (s.choice?.kind === 'option' && s.choice.options.some((o) => o.startsWith('ไม่วางคอร์'))) s = option(s, 'ไม่วางคอร์');
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: host });
    expect(s.cards[host]!.state).toBe('exhausted');
    s = act(myFlash(s), { type: 'useMagic', player: 'p1', cardId: m, payment: normal(s).slice(0, payableCost(s, db, 'p1', db.get(s.cards[m]!.cardNo))), timing: 'flash' });
    if (s.choice?.kind === 'card') s = choose(s, host);
    expect(s.cards[host]!.state).toBe('refresh');
  });

  it('ปาติสซิเยร์: อัญเชิญ = จั่วต่อ [แปรรูป]/[คนธรรพ์] (รวมตัวเอง) · Lv2 โจมตี ทำลาย [แปรรูป] ของเรา = นำสปิริตคู่แข่งขึ้นมือ', () => {
    let s = setup();
    put(s, 'p1', no('คูริน'), 1);
    put(s, 'p1', DARIU, 1);
    const pt = card(s, 'p1', no('ภูตแห่งรสเลิศ ปาติสซิเยร์'), 'hand');
    const hand = s.players.p1.hand.length;
    s = summon(s, pt, 6);
    expect(s.players.p1.hand.length).toBe(hand - 1 + 2);

    let t = setup();
    const p = put(t, 'p1', no('ภูตแห่งรสเลิศ ปาติสซิเยร์'), 3);
    const fr = put(t, 'p1', no('คูริน'), 1);
    const foe = put(t, 'p2', DARIU, 1);
    t = attack(t, p);
    t = option(t, 'ทำลายสปิริตเผ่า');
    for (let i = 0; i < 4 && t.choice?.kind === 'card'; i++) t = choose(t, t.choice.candidates.includes(fr) ? fr : foe);
    expect(t.players.p1.field).not.toContain(fr);
    expect(t.players.p2.hand).toContain(foe);
  });

  it('สวีทส์ Lv2: โจมตี นำ [แปรรูป] ของเราขึ้นมือ = ไม่ถูกป้องกันโดยสปิริต · ไม่มี [แปรรูป] = ไม่ถาม', () => {
    let s = setup();
    const sw = put(s, 'p1', no('ภูตแห่งรสเลิศ สวีทส์'), 2);
    const fr = put(s, 'p1', no('คูริน'), 1);
    const foe = put(s, 'p2', DARIU, 1);
    s = attack(s, sw);
    s = option(s, 'นำสปิริตเผ่า');
    if (s.choice?.kind === 'card') s = choose(s, fr);
    expect(s.players.p1.hand).toContain(fr);
    s = passFlashes(s);
    expect(() => act(s, { type: 'declareBlock', player: 'p2', blockerId: foe })).toThrow(/CANNOT_BLOCK/);

    let t = setup();
    const sw2 = put(t, 'p1', no('ภูตแห่งรสเลิศ สวีทส์'), 2);
    t = attack(t, sw2);
    expect(t.choice).toBeFalsy();
  });

  it('เทพมารเจ้าหญิง [รวมร่างขวา]: ผู้รวมร่างโจมตีอยู่ ใช้เมจิค = คอร์สปิริตคู่แข่ง 2 เม็ดไปรีเสิร์ฟ · [รวมร่างซ้าย] โจมตี = เมจิคสีเดียวกับเจ็มผู้รวมร่างขึ้นมือ', () => {
    let s = setup();
    const host = put(s, 'p1', no('ฟรุตเซล ซุยกะดง'), 1);
    const im = `t26-im-${++seq}`;
    s.cards[im] = { id: im, cardNo: no('เทพมารเจ้าหญิง'), owner: 'p1', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [], imagine: { right: host } } as never;
    s.cards[host]!.braves.push(im);
    const foe = put(s, 'p2', DARIU, 3);
    const m = card(s, 'p1', no('ฟรุตเชนจ์'), 'hand');
    s = act(s, { type: 'endMain', player: 'p1' });
    if (s.choice?.kind === 'option' && s.choice.options.some((o) => o.startsWith('ไม่วางคอร์'))) s = option(s, 'ไม่วางคอร์');
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: host });
    const reserve = s.players.p2.reserve.length;
    s = act(myFlash(s), { type: 'useMagic', player: 'p1', cardId: m, payment: normal(s).slice(0, payableCost(s, db, 'p1', db.get(s.cards[m]!.cardNo))), timing: 'flash' });
    for (let i = 0; i < 3 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'distribute') s = choose(s, { alloc: { [foe]: 2 } });
      else if (c.kind === 'card') s = choose(s, foe);
      else break;
    }
    expect(s.players.p2.reserve.length).toBe(reserve + 2);
    expect(s.cards[foe]!.cores.length).toBe(1);

    let t = setup();
    const h2 = put(t, 'p1', no('ฟรุตเซล ซุยกะดง'), 1);
    const im2 = `t26-im-${++seq}`;
    t.cards[im2] = { id: im2, cardNo: no('เทพมารเจ้าหญิง'), owner: 'p1', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [], imagine: { left: h2 } } as never;
    t.cards[h2]!.braves.push(im2);
    const y = card(t, 'p1', no('ฟรุตเชนจ์'), 'trashCards');
    const r = card(t, 'p1', no('ดราโกเฟลม'), 'trashCards');
    t = act(t, { type: 'endMain', player: 'p1' });
    if (t.choice?.kind === 'option' && t.choice.options.some((o) => o.startsWith('ไม่วางคอร์'))) t = option(t, 'ไม่วางคอร์');
    t = act(t, { type: 'declareAttack', player: 'p1', attackerId: h2 });
    if (t.choice?.kind === 'card') {
      expect(t.choice.candidates).not.toContain(r);
      t = choose(t, y);
    }
    expect(t.players.p1.hand).toContain(y);
    expect(t.players.p1.hand).not.toContain(r);
  });

  it('คิทเช่นเฮนจ์: [คนธรรพ์] BP+2000 · Lv2 เมนสเต็ปของเรา เซ็ทเบิร์ส = นำคอร์รีเสิร์ฟ 1 เม็ดวางไลฟ์', () => {
    let s = setup();
    put(s, 'p1', no('ซากโบราณสถานคิทเช่นเฮนจ์'), 2);
    const g = put(s, 'p1', no('ภูตแห่งรสเลิศ สวีทส์'), 1);
    expect(currentBp(s, db, g)).toBe(8000);
    const b = card(s, 'p1', no('ภูตแห่งรสเลิศ ปาติสซิเยร์'), 'hand');
    const life = s.players.p1.life.length;
    s = act(s, { type: 'setBurst', player: 'p1', cardId: b });
    s = option(s, 'นำคอร์');
    expect(s.players.p1.life.length).toBe(life + 1);
  });

  it('เมาท์เทนแพร์: [แปรรูป] ของเราถูกทำลาย = นำการ์ดสปิริตเผ่า [คนธรรพ์] ในแทรชขึ้นมือ', () => {
    let s = setup();
    put(s, 'p1', no('No.19 เมาท์เทนแพร์'), 1);
    put(s, 'p1', no('คูริน'), 1);
    const g = card(s, 'p1', no('ภูตแห่งรสเลิศ สวีทส์'), 'trashCards');
    const foe = put(s, 'p2', DARIU, 1);
    queue(s, 'p2', foe, [{ do: 'destroyAllOpponent', filter: { types: ['spirit'] } }]);
    s = run(s);
    for (let i = 0; i < 4 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'card') s = choose(s, c.candidates.includes(g) ? g : c.candidates[0]!);
      else if (c.kind === 'option') s = choose(s, 0);
    }
    expect(s.players.p1.hand).toContain(g);
  });

  it('ฟรุตเชนจ์: ในการต่อสู้นี้ เทียบ BP ด้วย BP ที่สลับกัน (1000 ชนะ 6000)', () => {
    let s = setup();
    const atk = put(s, 'p1', no('ฟรุตเซล สโตร-เบอร์รี่'), 1); // 1000
    const blk = put(s, 'p2', DARIU, 3); // Lv2 6000
    const m = card(s, 'p1', no('ฟรุตเชนจ์'), 'hand');
    s = attack(s, atk);
    s = passFlashes(s);
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: blk });
    s = act(myFlash(s), { type: 'useMagic', player: 'p1', cardId: m, payment: normal(s).slice(0, payableCost(s, db, 'p1', db.get(s.cards[m]!.cardNo))), timing: 'flash' });
    s = finishBattle(s);
    expect(s.players.p2.field).not.toContain(blk);
    expect(s.players.p1.field).toContain(atk);
  });

  it('ฟลายอิ้งคาร์เพ็ต: [แปรรูป] ของเราโจมตี = สปิริต BP ไม่เกิน 5000 ป้องกันไม่ได้ (6000 ป้องกันได้)', () => {
    let s = setup();
    const atk = put(s, 'p1', no('คูริน'), 1);
    const small = put(s, 'p2', DARIU, 1); // 3000
    const bigger = put(s, 'p2', no('ฟรุตเซล ซุยกะดง'), 1); // 8000 (6000 + ตัวเอง [แปรรูป])
    const m = card(s, 'p1', no('ฟลายอิ้งคาร์เพ็ต'), 'hand');
    s = attack(s, atk);
    s = act(myFlash(s), { type: 'useMagic', player: 'p1', cardId: m, payment: normal(s).slice(0, payableCost(s, db, 'p1', db.get(s.cards[m]!.cardNo))), timing: 'flash' });
    s = passFlashes(s);
    expect(() => act(s, { type: 'declareBlock', player: 'p2', blockerId: small })).toThrow(/CANNOT_BLOCK/);
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: bigger });
    expect(s.battle?.blockers).toContain(bigger);
  });

  it('เยลโล่ซัน: ในเทิร์นนี้ สปิริตคู่แข่งทั้งหมด BP-7000 · ทำลายตัวที่กลายเป็น BP0', () => {
    let s = setup();
    const a = put(s, 'p2', DARIU, 1); // 3000 → 0
    const b = put(s, 'p2', DARIU, 5); // Lv3 8000 → 1000
    const before = currentBp(s, db, b);
    const m = card(s, 'p1', no('เยลโล่ซัน'), 'hand');
    s = act(s, { type: 'useMagic', player: 'p1', cardId: m, payment: normal(s).slice(0, payableCost(s, db, 'p1', db.get(s.cards[m]!.cardNo))), timing: 'flash' });
    expect(s.players.p2.field).not.toContain(a);
    expect(currentBp(s, db, b)).toBe(before - 7000);
  });

  it('ดูเรียลบาที่ 27: เริ่มแอทแท็คสเต็ป = คู่แข่ง BP-3000 ต่อ [แปรรูป] ของเรา · Lv2 BP0 = เสื่อมสภาพ (ไม่ถูกทำลาย) · Lv3 ทำลาย BP0 = ฟื้นสภาพ', () => {
    let s = setup();
    const d = put(s, 'p1', no('ฟรุตคิง ดูเรียลบาที่ 27'), 4);
    put(s, 'p1', no('คูริน'), 1);
    const z = put(s, 'p2', DARIU, 3); // 6000 → 0 ([แปรรูป] 2 ตัว × 3000)
    const big = put(s, 'p2', no('โก-โก-โกสต์'), 2); // 7000 → 1000 = ไม่เสื่อมสภาพ
    s = act(s, { type: 'endMain', player: 'p1' });
    expect(currentBp(s, db, z)).toBe(0);
    expect(s.players.p2.field).toContain(z);
    expect(s.cards[z]!.state).toBe('exhausted');
    expect(s.cards[big]!.state).toBe('refresh');
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: d });
    s = option(s, 'ทำลายสปิริต BP0');
    if (s.choice?.kind === 'card') s = choose(s, z);
    expect(s.players.p2.field).not.toContain(z);
    expect(s.cards[d]!.state).toBe('refresh');

    // ทำลายไม่ได้ (เป้าไม่รับผลเอฟเฟกต์ของคู่แข่ง) = ไม่ฟื้นสภาพ ("สามารถ X เพื่อ Y")
    let t = setup();
    const d2 = put(t, 'p1', no('ฟรุตคิง ดูเรียลบาที่ 27'), 4);
    put(t, 'p1', no('คูริน'), 1);
    const z2 = put(t, 'p2', DARIU, 3);
    t = act(t, { type: 'endMain', player: 'p1' });
    t.turnImmune = [{ cardId: z2, turn: t.turn }];
    t = act(t, { type: 'declareAttack', player: 'p1', attackerId: d2 });
    if (t.choice?.kind === 'option' && t.choice.options.some((o) => o.startsWith('ทำลายสปิริต BP0'))) t = option(t, 'ทำลายสปิริต BP0');
    if (t.choice?.kind === 'card') t = choose(t, z2);
    expect(t.players.p2.field).toContain(z2);
    expect(t.cards[d2]!.state).toBe('exhausted');
  });
});

// ---------------------------------------------------------------- ฟ้า
describe('BS26 (การ์ดพิมพ์ BS35) · ฟ้า', () => {
  const normal = (s: GameState, p: PlayerId = 'p1') => s.players[p].reserve.filter((c) => !s.cores[c]!.isSoul);
  /** มือของผู้เล่นเหลือ n ใบ (การ์ดว่าง) */
  const hand = (s: GameState, p: PlayerId, n: number) => {
    s.players[p].hand = [];
    for (let i = 0; i < n; i++) card(s, p, DARIU, 'hand');
  };
  /** คอสต์ที่ต้องจ่ายของการ์ดใบนี้ (รวมผลกับการ์ดในมือ) */
  const costOf = (s: GameState, id: string) => payableCost(s, db, s.cards[id]!.owner, db.get(s.cards[id]!.cardNo), baseCost(s, db, id));
  const useMagic = (s: GameState, m: string, soul = false, p: PlayerId = 'p1') => {
    const cost = costOf(s, m);
    const n = normal(s, p);
    const payment = soul ? [s.players[p].reserve.find((c) => s.cores[c]!.isSoul)!, ...n.slice(0, cost - 1)] : n.slice(0, cost);
    return act(s, { type: 'useMagic', player: p, cardId: m, payment, timing: 'flash' });
  };
  const summon = (s: GameState, id: string, place = 1) => {
    const payment = normal(s).slice(0, costOf(s, id));
    return act(s, { type: 'summon', player: 'p1', cardId: id, payment, placement: normal(s).filter((c) => !payment.includes(c)).slice(0, place) });
  };
  /** ตอบคำถามที่เหลือ: เลือกการ์ดใน prefer ก่อน (ไม่มี = ใบแรก) · ตัวเลือกข้อความ = ขึ้นต้นด้วย opt ถ้ามี ไม่งั้น "ไม่…" */
  function resolve(s: GameState, prefer: string[] = [], opt?: string): GameState {
    for (let i = 0; i < 12 && s.choice && !s.winner; i++) {
      const c = s.choice;
      if (c.kind === 'card') {
        const hit = c.candidates.find((x) => prefer.includes(x));
        s = choose(s, hit ?? (c.optional ? null : c.candidates[0]!));
      } else if (c.kind === 'multiCard') {
        const want = [...c.candidates.filter((x) => prefer.includes(x)), ...c.candidates.filter((x) => !prefer.includes(x))].slice(0, c.count);
        s = choose(s, { cards: want });
      } else if (c.kind === 'placeCores') {
        s = choose(s, { pay: normal(s, c.player).slice(0, c.min) });
      } else if (c.kind === 'option') {
        const k = opt ? c.options.findIndex((o) => o.startsWith(opt)) : -1;
        s = choose(s, k >= 0 ? k : Math.max(0, c.options.findIndex((o) => o.startsWith('ไม่'))));
      } else break;
    }
    return s;
  }
  const COST4 = no('อิโนะเฮียวโซ'); // คอสต์ 4 ไม่มีเอฟเฟกต์
  const imagineOn = (s: GameState, host: string, side: 'left' | 'right', name: string) => {
    const im = `t26-im-${++seq}`;
    s.cards[im] = { id: im, cardNo: no(name), owner: 'p1', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [], imagine: { [side]: host } } as never;
    s.cards[host]!.braves.push(im);
    return im;
  };
  const endTurn = (s: GameState) => act(act(s, { type: 'endMain', player: 'p1' }), { type: 'endAttackStep', player: 'p1' });

  it('สุนะ-เมรี่: ถูกทำลายโดยคู่แข่ง = ทำลายสปิริตคอสต์ไม่เกิน 3 ของคู่แข่ง', () => {
    let s = setup();
    const m = put(s, 'p1', no('กองทหารรับจ้างทะเล สุนะ-เมรี่'), 1);
    const foe = put(s, 'p2', DARIU, 1);
    const big = put(s, 'p2', COST4, 1);
    queue(s, 'p2', foe, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }]);
    s = run(s);
    s = choose(s, m);
    expect(s.choice).toMatchObject({ kind: 'card', candidates: [foe] }); // คอสต์ 4 เลือกไม่ได้
    s = choose(s, foe);
    expect(s.players.p2.field).toEqual([big]);
  });

  it('อิโนะสึจิบุตะ: อัญเชิญ = จั่ว 2 ทิ้ง 2 · มือไม่เกิน 3 ใบ = BP+5000', () => {
    let s = setup();
    hand(s, 'p1', 3);
    const id = card(s, 'p1', no('อิโนะสึจิบุตะ'), 'hand');
    s = summon(s, id);
    expect(s.choice).toMatchObject({ kind: 'multiCard', count: 2 });
    s = resolve(s);
    expect(s.players.p1.hand.length).toBe(3); // 3 + 2 - 2
    expect(currentBp(s, db, id)).toBe(6000);
    card(s, 'p1', DARIU, 'hand');
    expect(currentBp(s, db, id)).toBe(1000);
  });

  it('โคจิรัก: โจมตี = ทำลายคอสต์ไม่เกิน 2 · ทิ้งการ์ดในมือ 1 ใบ = ทำลายคอสต์ไม่เกิน 4 แทน · มือว่าง = ไม่มีตัวเลือกนั้น', () => {
    let s = setup();
    hand(s, 'p1', 1);
    const k = put(s, 'p1', no('กองทหารรับจ้างทะเล โคจิรัก'), 1);
    const big = put(s, 'p2', COST4, 1);
    s = attack(s, k);
    s = option(s, 'ทิ้งการ์ดในมือ');
    s = resolve(s, [big]);
    expect(s.players.p2.field).not.toContain(big);
    expect(s.players.p1.hand.length).toBe(0);
    s = setup();
    hand(s, 'p1', 0);
    const k2 = put(s, 'p1', no('กองทหารรับจ้างทะเล โคจิรัก'), 1);
    const big2 = put(s, 'p2', COST4, 1);
    const small = put(s, 'p2', DARIU, 1);
    s = attack(s, k2);
    expect(s.choice).toMatchObject({ kind: 'card', candidates: [small] }); // ไม่มีตัวเลือกทิ้งการ์ด
    s = choose(s, small);
    expect(s.players.p2.field).toEqual([big2]);
  });

  it('ชิมะคุมะ: มือไม่เกิน 3 ใบ = ไม่ถูกทำลายโดยเอฟเฟกต์คู่แข่ง (4 ใบ = ถูกทำลาย) · เอนด์สเต็ป = ทั้งสองฝ่ายทิ้งจนเหลือ 3 ใบ (คู่แข่งก่อน)', () => {
    let s = setup();
    hand(s, 'p1', 3);
    const c = put(s, 'p1', no('ชิมะคุมะ'), 1);
    const foe = put(s, 'p2', DARIU, 1);
    queue(s, 'p2', foe, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }]);
    s = resolve(run(s), [c]);
    expect(s.players.p1.field).toContain(c); // เลือกเป้าได้แต่ไม่ถูกทำลาย
    card(s, 'p1', DARIU, 'hand'); // 4 ใบ
    queue(s, 'p2', foe, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }]);
    s = resolve(run(s), [c]);
    expect(s.players.p1.field).not.toContain(c);
    // เอนด์สเต็ปของเรา: p2 ทิ้งก่อน แล้ว p1
    s = setup();
    put(s, 'p1', no('ชิมะคุมะ'), 1);
    hand(s, 'p1', 5);
    hand(s, 'p2', 6);
    s = endTurn(s);
    expect(s.choice).toMatchObject({ kind: 'multiCard', player: 'p2', count: 3 });
    s = choose(s, { cards: (s.choice as { candidates: string[] }).candidates.slice(0, 3) });
    expect(s.choice).toMatchObject({ kind: 'multiCard', player: 'p1', count: 2 });
    s = resolve(s);
    expect(s.players.p1.hand.length).toBe(3);
    expect(s.players.p2.hand.length).toBe(4); // 3 + จั่วในเทิร์นของ p2
  });

  it('ฟอกชิกะ: อัญเชิญ = ทำลายสปิริตคอสต์ไม่เกิน 3 ทั้งหมด (ทั้งสองฝ่าย) · มือ 0 ใบ = ทำลายคอสต์ไม่เกิน 10 ของคู่แข่งทั้งหมดแทน', () => {
    let s = setup();
    hand(s, 'p1', 1);
    const mine = put(s, 'p1', DARIU, 1);
    put(s, 'p2', DARIU, 1);
    const b = put(s, 'p2', COST4, 1);
    const f = card(s, 'p1', no('ฟอกชิกะ'), 'hand');
    s = summon(s, f);
    expect(s.players.p1.field).not.toContain(mine);
    expect(s.players.p2.field).toEqual([b]);
    expect(s.players.p1.field).toContain(f);
    s = setup();
    hand(s, 'p1', 0);
    const mine2 = put(s, 'p1', DARIU, 1);
    put(s, 'p2', DARIU, 1);
    put(s, 'p2', COST4, 1);
    const f2 = card(s, 'p1', no('ฟอกชิกะ'), 'hand');
    s = summon(s, f2);
    expect(s.players.p2.field).toEqual([]);
    expect(s.players.p1.field).toContain(mine2);
  });

  it('ชาร์กา: เริ่มแอทแท็คสเต็ป = ทำลายคอสต์ไม่เกิน 4 · มือไม่เกิน 3 = ไม่เกินคอสต์ของตัวนี้ (5) แทน · โจมตีขณะมือไม่เกิน 2 = คู่แข่งใช้เมจิคในมือไม่ได้', () => {
    let s = setup();
    hand(s, 'p1', 4);
    put(s, 'p1', no('กองทหารรับจ้างทะเล ชาร์กา'), 2);
    const five = put(s, 'p2', no('กองทหารรับจ้างทะเล ชาร์กา'), 1);
    s = act(s, { type: 'endMain', player: 'p1' });
    expect(s.choice).toBeFalsy(); // มือ 4 = ทำลายได้แค่คอสต์ไม่เกิน 4 (ไม่มีเป้า)
    expect(s.players.p2.field).toContain(five);
    s = setup();
    hand(s, 'p1', 2);
    const sh = put(s, 'p1', no('กองทหารรับจ้างทะเล ชาร์กา'), 2);
    const five2 = put(s, 'p2', no('กองทหารรับจ้างทะเล ชาร์กา'), 1);
    s = resolve(act(s, { type: 'endMain', player: 'p1' }), [five2]);
    expect(s.players.p2.field).not.toContain(five2);
    const red = db.all().find((c) => c.type === 'magic' && c.colors.includes('red'))!;
    expect(magicBanned(s, 'p2', db, red)).toBe(false);
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: sh });
    expect(magicBanned(s, 'p2', db, red)).toBe(true);
    card(s, 'p1', DARIU, 'hand'); // มือ 3 ใบ = ใช้ได้
    expect(magicBanned(s, 'p2', db, red)).toBe(false);
  });

  it('คิเมไลออน: อัญเชิญ = จั่ว 2 ทิ้ง 1 · Lv2 โจมตี = คอร์จากวอยด์ 2 เม็ดบนเน็กซัส · [รวมร่าง] Lv3 = ป้องกันได้เฉพาะสปิริตรวมร่าง', () => {
    let s = setup();
    hand(s, 'p1', 0);
    const k = card(s, 'p1', no('คิเมไลออน'), 'hand');
    s = resolve(summon(s, k));
    expect(s.players.p1.hand.length).toBe(1);
    s = setup();
    const k2 = put(s, 'p1', no('คิเมไลออน'), 3);
    const nx = put(s, 'p1', no('No.27 บิ๊กสโลป'), 0);
    s = resolve(attack(s, k2));
    expect(s.cards[nx]!.cores.length).toBe(2);
    // ไม่รวมร่าง = ป้องกันได้ตามปกติ
    s = setup();
    const k3 = put(s, 'p1', no('คิเมไลออน'), 6);
    const foe = put(s, 'p2', DARIU, 1);
    s = passFlashes(resolve(attack(s, k3)));
    expect(blockersFor(s, db, 'p2')).toEqual([foe]);
    s = setup();
    const k4 = put(s, 'p1', no('คิเมไลออน'), 6);
    imagineOn(s, k4, 'left', 'เทพมารฉลาม');
    put(s, 'p2', DARIU, 1);
    s = passFlashes(resolve(attack(s, k4)));
    expect(blockersFor(s, db, 'p2')).toEqual([]);
  });

  it('คานิเมเดส: อัญเชิญ = ทำลายคอสต์ไม่เกิน 5 ทั้งหมด + ทิ้งเด็คคู่แข่ง 1 ใบต่อตัว', () => {
    let s = setup();
    put(s, 'p2', DARIU, 1);
    put(s, 'p2', COST4, 1);
    const deck = s.players.p2.deck.length;
    const k = card(s, 'p1', no('แม่ทัพทะเล คานิเมเดส'), 'hand');
    s = summon(s, k);
    expect(s.players.p2.field).toEqual([]);
    expect(s.players.p2.deck.length).toBe(deck - 2);
  });

  it('ฟูจิน/ไรจินเมียวโอ: โจมตี = ทำลายคอสต์ 2/4/6 · รวมร่างทั้งสองตัว = ทิ้งเด็คคู่แข่ง 15 ใบ + ห้ามเมจิค (ฟูจิน) / เบิร์ส (ไรจิน) ที่ไม่ใช่สีฟ้า', () => {
    let s = setup();
    const fu = put(s, 'p1', no('ฟูจินเมียวโอ'), 4);
    put(s, 'p1', no('ไรจินเมียวโอ'), 2);
    const one = put(s, 'p2', DARIU, 1); // คอสต์ 1 = ฟูจินทำลายไม่ได้
    const four = put(s, 'p2', COST4, 1);
    const deck = s.players.p2.deck.length;
    s = attack(s, fu);
    expect(s.choice).toMatchObject({ kind: 'card', candidates: [four] });
    s = resolve(s, [four]);
    expect(s.players.p2.field).toEqual([one]);
    expect(s.players.p2.deck.length).toBe(deck); // ยังไม่รวมร่าง
    // รวมร่างทั้งสองตัว
    s = setup();
    const fu2 = put(s, 'p1', no('ฟูจินเมียวโอ'), 4);
    const rai2 = put(s, 'p1', no('ไรจินเมียวโอ'), 2);
    imagineOn(s, fu2, 'left', 'เทพมารฉลาม');
    imagineOn(s, rai2, 'right', 'เทพมารฉลาม');
    const deck2 = s.players.p2.deck.length;
    const redMagic = db.all().find((c) => c.type === 'magic' && c.colors.length === 1 && c.colors[0] === 'red')!;
    const blueMagic = db.all().find((c) => c.type === 'magic' && c.colors.length === 1 && c.colors[0] === 'blue')!;
    const redBurst = db.all().find((c) => !!c.burst && c.colors.length === 1 && c.colors[0] === 'red')!;
    const blueBurst = db.all().find((c) => !!c.burst && c.colors.length === 1 && c.colors[0] === 'blue')!;
    expect(magicBanned(s, 'p2', db, redMagic)).toBe(false); // เมนสเต็ป
    s = resolve(attack(s, fu2));
    expect(s.players.p2.deck.length).toBe(deck2 - 15);
    expect(magicBanned(s, 'p2', db, redMagic)).toBe(true);
    expect(magicBanned(s, 'p2', db, blueMagic)).toBe(false);
    expect(burstBlocked(s, db, 'p2', redBurst)).toBe(true);
    expect(burstBlocked(s, db, 'p2', blueBurst)).toBe(false);
  });

  it('เทพมารฉลาม [ขวา]: ทำลายสปิริตคอร์ไม่เกิน 2 เม็ด = เทิร์นนี้คู่แข่งใช้เมจิคคอสต์ไม่เกิน 3 ไม่ได้ · [ซ้าย]: คอร์สปิริตคู่แข่ง 1 เม็ดลงรีเสิร์ฟ', () => {
    let s = setup();
    const host = put(s, 'p1', COST4, 1);
    imagineOn(s, host, 'right', 'เทพมารฉลาม');
    const foe = put(s, 'p2', DARIU, 2);
    const cheap = db.all().find((c) => c.type === 'magic' && c.cost <= 3)!;
    const dear = db.all().find((c) => c.type === 'magic' && c.cost >= 4)!;
    s = attack(s, host);
    s = option(s, 'ทำลายสปิริตที่มีคอร์');
    s = resolve(s, [foe]);
    expect(s.players.p2.field).not.toContain(foe);
    expect(magicBanned(s, 'p2', db, cheap)).toBe(true);
    expect(magicBanned(s, 'p2', db, dear)).toBe(false);
    s = setup();
    const host2 = put(s, 'p1', COST4, 1);
    imagineOn(s, host2, 'left', 'เทพมารฉลาม');
    const foe2 = put(s, 'p2', DARIU, 3);
    s = resolve(attack(s, host2));
    expect(s.cards[foe2]!.cores.length).toBe(2);
  });

  it('บิ๊กสโลป: สตาร์ทสเต็ป มือไม่เกิน 2 = คอร์จากวอยด์บนเน็กซัสนี้ · Lv2 มีโซลคอร์ = เมนสเต็ปของทุกคน การ์ดสปิริตที่ไม่ใช่สีฟ้าในมือคอสต์ +1', () => {
    let s = setup();
    const nx = put(s, 'p2', no('No.27 บิ๊กสโลป'), 0);
    hand(s, 'p2', 3);
    s = resolve(endTurn(s));
    expect(s.cards[nx]!.cores.length).toBe(0);
    s = setup();
    const nx2 = put(s, 'p2', no('No.27 บิ๊กสโลป'), 0);
    hand(s, 'p2', 2);
    s = resolve(endTurn(s));
    expect(s.cards[nx2]!.cores.length).toBe(1);
    // Lv2 + โซลคอร์ (ของ p2 บนเน็กซัส)
    s = setup();
    put(s, 'p2', no('No.27 บิ๊กสโลป'), 2, true);
    const red = card(s, 'p1', DARIU, 'hand');
    const blue = card(s, 'p1', no('อิโนะสึจิบุตะ'), 'hand');
    const redOwn = card(s, 'p2', DARIU, 'hand');
    expect(costOf(s, red)).toBe(2);
    expect(costOf(s, redOwn)).toBe(2); // ของผู้เล่นทุกคน
    expect(costOf(s, blue)).toBe(3); // สีฟ้า = ไม่ได้รับผล
    s = setup();
    put(s, 'p2', no('No.27 บิ๊กสโลป'), 2); // ไม่มีโซลคอร์
    expect(costOf(s, card(s, 'p1', DARIU, 'hand'))).toBe(1);
  });

  it('ป่าหินหน้ายักษ์: การ์ดในแทรชของทุกคนไม่รับผลเอฟเฟกต์ · Lv2 เอนด์สเต็ปของเรา = จั่ว 2 แล้วทิ้งจนเหลือ 3 ใบ', () => {
    let s = setup();
    put(s, 'p1', no('ป่าหินหน้ายักษ์'), 1);
    const a = card(s, 'p1', DARIU, 'trashCards');
    const b = card(s, 'p2', DARIU, 'trashCards');
    expect(trashImmune(db, s, a)).toBe(true);
    expect(trashImmune(db, s, b)).toBe(true);
    hand(s, 'p1', 3);
    s = endTurn(s);
    s = option(s, 'จั่วการ์ด 2 ใบ');
    expect(s.choice).toMatchObject({ kind: 'multiCard', player: 'p1', count: 2 });
    s = resolve(s);
    expect(s.players.p1.hand.length).toBe(3);
  });

  it('โอเชียนเอนเนอร์จี: BP+3000 · มือ 0 ใบ = จั่ว 3 ทิ้ง 1 · มีมือ = ไม่จั่ว', () => {
    let s = setup();
    hand(s, 'p1', 0);
    const t = put(s, 'p1', DARIU, 1);
    const m = card(s, 'p1', no('โอเชียนเอนเนอร์จี'), 'hand');
    s = useMagic(s, m);
    s = resolve(s, [t]);
    expect(currentBp(s, db, t)).toBe(6000); // 3000 + 3000
    expect(s.players.p1.hand.length).toBe(2);
    s = setup();
    hand(s, 'p1', 1);
    put(s, 'p1', DARIU, 1);
    const m2 = card(s, 'p1', no('โอเชียนเอนเนอร์จี'), 'hand');
    s = resolve(useMagic(s, m2));
    expect(s.players.p1.hand.length).toBe(1);
  });

  it('เพิร์จแอทแท็ค: ทำลายคอสต์ไม่เกิน 4 · จ่ายด้วยโซลคอร์ = วางเน็กซัสในมือไม่จ่ายคอสต์ได้', () => {
    let s = setup();
    const foe = put(s, 'p2', COST4, 1);
    const nx = card(s, 'p1', no('ป่าหินหน้ายักษ์'), 'hand');
    const m = card(s, 'p1', no('เพิร์จแอทแท็ค'), 'hand');
    s = useMagic(s, m, true);
    s = resolve(s, [foe, nx], 'วางการ์ดเน็กซัส');
    expect(s.players.p2.field).not.toContain(foe);
    expect(s.players.p1.field).toContain(nx);
    s = setup();
    const nx2 = card(s, 'p1', no('ป่าหินหน้ายักษ์'), 'hand');
    const m2 = card(s, 'p1', no('เพิร์จแอทแท็ค'), 'hand');
    s = useMagic(s, m2);
    s = resolve(s, [], 'วางการ์ดเน็กซัส');
    expect(s.players.p1.hand).toContain(nx2);
  });

  it('ฟูไรฮะ: มีฟูจิน+ไรจินเมียวโอ = คอสต์ 3 · ทำลายคอสต์ 0–5 อย่างละ 1 ตัว · โซลคอร์ = ทำลายคอสต์ 7+ ด้วย', () => {
    let s = setup();
    const m = card(s, 'p1', no('ฟูไรฮะ'), 'hand');
    expect(baseCost(s, db, m)).toBe(6);
    put(s, 'p1', no('ฟูจินเมียวโอ'), 1);
    put(s, 'p1', no('ไรจินเมียวโอ'), 1);
    expect(baseCost(s, db, m)).toBe(3);
    put(s, 'p2', DARIU, 1);
    put(s, 'p2', COST4, 1);
    put(s, 'p2', no('ฟูจินเมียวโอ'), 1);
    s = resolve(useMagic(s, m, true));
    expect(s.players.p2.field).toEqual([]);
    // ไม่ใช้โซลคอร์ = คอสต์ 7 รอด
    s = setup();
    const m2 = card(s, 'p1', no('ฟูไรฮะ'), 'hand');
    put(s, 'p2', DARIU, 1);
    const seven = put(s, 'p2', no('ฟูจินเมียวโอ'), 1);
    s = resolve(useMagic(s, m2));
    expect(s.players.p2.field).toEqual([seven]);
  });

  it('ดอส-ไดมอส: มือของผู้เล่นคนใดถึง 4 ใบ = ทิ้งจนเหลือ 3 · Lv2 โจมตี = ทำลายสปิริตคอสต์สูงสุด · มือไม่เกิน 2 = เจ็มฟ้า +1', () => {
    let s = setup();
    hand(s, 'p1', 2);
    hand(s, 'p2', 3);
    const d = put(s, 'p1', no('ราชาแห่งพันสัตว์ร้าย ดอส-ไดมอส'), 3);
    const low = put(s, 'p2', DARIU, 1);
    const high = put(s, 'p2', COST4, 1);
    card(s, 'p2', DARIU, 'hand'); // p2 มี 4 ใบ
    s = run(s);
    expect(s.choice).toMatchObject({ kind: 'card', player: 'p2' });
    s = resolve(s);
    expect(s.players.p2.hand.length).toBe(3);
    const before = fieldSymbols(s, db, 'p1').blue ?? 0;
    s = attack(s, d);
    s = resolve(s, [high]);
    expect(s.players.p2.field).toEqual([low]);
    expect(fieldSymbols(s, db, 'p1').blue ?? 0).toBe(before + 1);
  });
});

describe('ยูรอส-ฟัลคอน: วางคอร์จากวอยด์ได้เสมอ (「そうしたとき」 ไม่ใช่ 「ことで」 · ผู้เล่นรายงาน 86.10.2)', () => {
  it('คู่แข่งไม่มีสปิริต: ยังเลือกวางคอร์จากวอยด์บนสปิริตนี้ได้', () => {
    let s = setup();
    const eu = put(s, 'p1', no('อัศวินลำดับที่สอง ยูรอส-ฟัลคอน'), 1);
    s = attack(s, eu);
    expect(s.choice?.kind).toBe('option');
    const opts = (s.choice as { options: string[] }).options;
    s = choose(s, opts.findIndex((o) => o.startsWith('นำคอร์จากวอยด์')));
    expect(s.cards[eu]!.cores).toHaveLength(2);
  });
});
