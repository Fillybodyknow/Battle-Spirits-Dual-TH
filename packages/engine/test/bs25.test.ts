import { describe, expect, it } from 'vitest';
import { loadAllCards, loadBS25Cards, validateDeck } from '@bs/cards';
import { enqueue, runQueue } from '../src/effects';
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src';
import { costBlockBan, fieldSymbols, effectBlocked, effectsNegated, activatableOptions, baseCost, blockersFor, bounceImmuneSource, braveRoom, canAttackWith, cardLevel, conditionHolds, currentBp, effectBlocker, fieldCost, magicBanned, matchesFilter, payableCost, summonConditionOk, symbolOverrideOf } from '../src/rules';

const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const DARIU = no('มุฉะดาริว'); // สีแดง คอสต์ 1 BP 3000 (Core 1/3/5) ไม่มีเอฟเฟกต์

function setup(): GameState {
  const deck = Array<string>(40).fill(DARIU);
  return createGame({
    db,
    decks: { p1: deck, p2: deck },
    seed: 1,
    firstPlayer: 'p1',
    shuffleDecks: false,
    config: { initialReserve: 12, firstPlayerSkipsAttackStep: false },
  }).state;
}

let seq = 0;
function put(s: GameState, player: PlayerId, cardNo: string, cores: number, state: 'refresh' | 'exhausted' = 'refresh'): string {
  const id = `t25-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `t25-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: false };
    return coreId;
  });
  s.cards[id] = { id, cardNo, owner: player, state, cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function card(s: GameState, player: PlayerId, cardNo: string, zone: 'hand' | 'trashCards'): string {
  const id = `t25-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player][zone].push(id);
  return id;
}
/** เบรฟรวมร่างกับ host */
function brave(s: GameState, host: string, cardNo: string): string {
  const id = `t25-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: s.cards[host]!.owner, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.cards[host]!.braves.push(id);
  return id;
}
/** การ์ดใบบนสุดเด็คของ player */
function top(s: GameState, player: PlayerId, cardNo: string): string {
  const id = card(s, player, cardNo, 'hand');
  s.players[player].hand.pop();
  s.players[player].deck.unshift(id);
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
/** จ่ายคอสต์ที่ถามด้วยคอร์ในรีเสิร์ฟ */
const pay = (s: GameState) => {
  const c = s.choice!;
  const cost = c.kind === 'payCost' ? c.cost : 0;
  return choose(s, { pay: s.players[c.player].reserve.slice(0, cost) });
};
/** ตัวเลือกที่ข้อความขึ้นต้นด้วย prefix */
const option = (s: GameState, prefix: string) => {
  const c = s.choice!;
  if (c.kind !== 'option') throw new Error(`ไม่ใช่ตัวเลือก: ${c.kind} ${c.prompt}`);
  const i = c.options.findIndex((o) => o.startsWith(prefix));
  if (i < 0) throw new Error(`ไม่มีตัวเลือก "${prefix}": ${c.options.join(' | ')}`);
  return choose(s, i);
};
/** ตอบตัวเลือกที่ค้างด้วยตัวแรก (การ์ด = prefer ถ้ามี) */
function settle(s: GameState, prefer: string[] = []): GameState {
  for (let i = 0; i < 20 && s.choice; i++) {
    const c = s.choice;
    if (c.kind === 'card') s = choose(s, c.candidates.find((x) => prefer.includes(x)) ?? c.candidates[0]!);
    else if (c.kind === 'arrange') s = choose(s, { order: c.cardIds } as never);
    else if (c.kind === 'multiCard') s = choose(s, { cards: [...c.candidates.filter((x) => prefer.includes(x)), ...c.candidates.filter((x) => !prefer.includes(x))].slice(0, c.count) } as never);
    else if (c.kind === 'placeCores') s = choose(s, { pay: s.players[c.player].reserve.slice(0, 1) } as never);
    else if (c.kind === 'payCost') s = pay(s);
    else s = choose(s, 0);
  }
  return s;
}
const toAttack = (s: GameState) => act(s, { type: 'endMain', player: 'p1' });
const attack = (s: GameState, attackerId: string) => act(s, { type: 'declareAttack', player: 'p1', attackerId });
const passFlash = (s: GameState) => {
  let x = s;
  while (x.battle?.flash) x = settle(act(x, { type: 'passFlash', player: x.battle.flash.priority }));
  return x;
};

const SWORDWING = no('ปรมาจารย์ดาบเพลิง ริวแมน ซอร์ดวิง'); // อัลติเมท คอสต์ 3 · จอมดาบ/มนุษย์มังกร
const ARCTURUS = no('ดาบโล่ดวงดาว อาร์คทูรัส'); // เบรฟ คอสต์ 2 · รวมร่างคอสต์ 3+
const ALDEBARAN = no('ขวานดาวใหญ่ อัลเดบารัน'); // เบรฟ คอสต์ 3 · อัลติเมทคอสต์ 4+
const FORMULAR = no('ริวแมน เดอะ ฟอร์มูลาร์'); // อัลติเมท คอสต์ 8

describe('Booster Set 25 (BS30)', () => {
  it('การ์ดทุกใบผูกสคริปต์ได้ และทุกบรรทัดมีสคริปต์', () => {
    const cards = loadBS25Cards().all();
    expect(cards.length).toBeGreaterThanOrEqual(18);
    for (const c of cards) {
      const covered = new Set(c.abilities.map((a) => a.source));
      c.effects.forEach((_, i) => expect(covered.has(i), `${c.name} บรรทัด ${i + 1}`).toBe(true));
    }
  });

  it('เบิร์นนิ่งซอร์ด: จ่ายคอสต์อัญเชิญเบรฟในมือรวมร่างกับอัลติเมทเผ่า [จอมดาบ] โดยตรง แล้วฟื้นสภาพอัลติเมทนั้น', () => {
    let s = setup();
    s.phase = 'main';
    const ult = put(s, 'p1', SWORDWING, 1, 'exhausted');
    const arc = card(s, 'p1', ARCTURUS, 'hand');
    const magic = card(s, 'p1', no('เบิร์นนิ่งซอร์ด'), 'hand');
    const cost = payableCost(s, db, 'p1', db.get(no('เบิร์นนิ่งซอร์ด')));
    s = act(s, { type: 'useMagic', player: 'p1', cardId: magic, payment: s.players.p1.reserve.slice(0, cost), timing: 'flash' });
    s = choose(s, arc); // เลือกเบรฟ
    if (s.choice?.kind === 'card') s = choose(s, ult); // เลือกผู้รวมร่าง
    expect(s.choice?.kind).toBe('payCost');
    s = pay(s);
    s = settle(s);
    expect(s.cards[ult]!.braves).toContain(arc);
    expect(s.cards[ult]!.state).toBe('refresh');
  });

  it('เบิร์นนิ่งซอร์ด: ไม่จ่ายคอสต์ = ไม่อัญเชิญ และอัลติเมทไม่ฟื้นสภาพ', () => {
    let s = setup();
    s.phase = 'main';
    const ult = put(s, 'p1', SWORDWING, 1, 'exhausted');
    const arc = card(s, 'p1', ARCTURUS, 'hand');
    const magic = card(s, 'p1', no('เบิร์นนิ่งซอร์ด'), 'hand');
    const cost = payableCost(s, db, 'p1', db.get(no('เบิร์นนิ่งซอร์ด')));
    s = act(s, { type: 'useMagic', player: 'p1', cardId: magic, payment: s.players.p1.reserve.slice(0, cost), timing: 'flash' });
    s = choose(s, arc);
    if (s.choice?.kind === 'card') s = choose(s, ult);
    s = choose(s, null);
    expect(s.players.p1.hand).toContain(arc);
    expect(s.cards[ult]!.state).toBe('exhausted');
  });

  it('อาร์คทูรัส [รวมร่าง]: ผู้รวมร่างไม่กลับขึ้นมือ/เด็คโดยเอฟเฟกต์ของคู่แข่ง', () => {
    const s = setup();
    const ult = put(s, 'p1', SWORDWING, 1);
    expect(bounceImmuneSource(s, db, ult)).toBeNull();
    const arc = brave(s, ult, ARCTURUS);
    expect(bounceImmuneSource(s, db, ult)?.cardId).toBe(arc);
  });

  it('มังกรดาบเทพ ฟัลชิออน: อัลติเมทเผ่า [จอมดาบ] โจมตี = ทำลายอัลติเมทคู่แข่งที่ BP ไม่เกินอัลติเมทนั้น', () => {
    let s = setup();
    put(s, 'p1', no('มังกรดาบเทพ ฟัลชิออน'), 1);
    const ult = put(s, 'p1', SWORDWING, 1); // BP 4000
    const weak = put(s, 'p2', SWORDWING, 1); // BP 4000
    const strong = put(s, 'p2', FORMULAR, 1); // BP 15000
    s = settle(attack(toAttack(s), ult), [weak]);
    expect(s.players.p2.trashCards).toContain(weak);
    expect(s.players.p2.field).toContain(strong);
    expect(currentBp(s, db, ult)).toBeGreaterThanOrEqual(4000);
  });

  it('ริวแมน เดอะ ฟอร์มูลาร์: U Trigger ฮิต ทำลายอัลติเมท = ไลฟ์คู่แข่ง -1 · ไลฟ์เราไม่เกิน 3 = XU Trigger ทำลายสปิริตแล้วฟื้นสภาพ', () => {
    let s = setup();
    const f = put(s, 'p1', FORMULAR, 1);
    s.players.p1.life = s.players.p1.life.slice(0, 3);
    const oppUlt = put(s, 'p2', SWORDWING, 1);
    const oppSpirit = put(s, 'p2', DARIU, 1);
    const life = s.players.p2.life.length;
    s = settle(attack(toAttack(s), f), [oppUlt, oppSpirit]);
    expect(s.players.p2.trashCards).toContain(oppUlt);
    expect(s.players.p2.trashCards).toContain(oppSpirit);
    expect(s.players.p2.life.length).toBe(life - 1);
    expect(s.cards[f]!.state).toBe('refresh');
  });

  it('ราชินีสูงสุด อันทาร์ค Lv5: สปิริตเผ่า [นักวิจัย] ของเราโจมตี = ทำ U Trigger ของอันทาร์คได้', () => {
    let s = setup();
    const ant = put(s, 'p1', no('ราชินีสูงสุด อันทาร์ค'), 3); // Lv5
    const res = put(s, 'p1', no('นักวิจัย ออซซาเนีย'), 1);
    const target = put(s, 'p2', DARIU, 1);
    const cores = s.cards[ant]!.cores.length;
    s = attack(toAttack(s), res);
    s = option(s, 'ทำ U Trigger');
    s = settle(s, [target]);
    expect(s.players.p2.trashCards).toContain(target);
    expect(s.cards[ant]!.cores.length).toBe(cores + 1);
  });

  it('เทพดาบไร้เทียมทาน ริวแมน ก็อดซอร์ด [รวมร่าง]: ตีระบุอัลติเมท = BP+15000', () => {
    let s = setup();
    const god = put(s, 'p1', no('เทพดาบไร้เทียมทาน ริวแมน ก็อดซอร์ด'), 3); // Lv2
    brave(s, god, ARCTURUS);
    const oppUlt = put(s, 'p2', FORMULAR, 1);
    const bp = currentBp(s, db, god);
    expect(bp).toBeLessThan(15000); // ไม่มีโบนัส = แพ้ฟอร์มูลาร์ (BP 15000)
    s = settle(attack(toAttack(s), god), [oppUlt]);
    s = passFlash(settle(s, [oppUlt]));
    // ตีระบุฟอร์มูลาร์: BP+15000 ชนะการต่อสู้
    expect(s.players.p2.trashCards).toContain(oppUlt);
    expect(s.players.p1.field).toContain(god);
  });

  it('เทพดาบไร้เทียมทาน ริวแมน ก็อดซอร์ด: ถูกทำลายก่อนจบการต่อสู้ = ไม่อัญเชิญจากมือ · รอด = อัญเชิญได้ (Q5247 · ผู้เล่นรายงาน 86.3.1)', () => {
    for (const blocked of [true, false]) {
      let s = setup();
      const god = put(s, 'p1', no('เทพดาบไร้เทียมทาน ริวแมน ก็อดซอร์ด'), 1); // Lv1 BP 4000
      const inHand = card(s, 'p1', no('เทพดาบไร้เทียมทาน ริวแมน ก็อดซอร์ด'), 'hand');
      const blocker = put(s, 'p2', FORMULAR, 1); // BP 15000
      s = passFlash(settle(attack(toAttack(s), god)));
      s = blocked ? act(s, { type: 'declareBlock', player: 'p2', blockerId: blocker }) : act(s, { type: 'noBlock', player: 'p2' });
      s = passFlash(settle(s));
      s = settle(s, [inHand]);
      expect(s.players.p1.field.includes(god)).toBe(!blocked);
      expect(s.players.p1.field.includes(inHand)).toBe(!blocked);
    }
  });

  it('ขวานดาวใหญ่ อัลเดบารัน [รวมร่าง]: U Trigger ของอัลติเมทนี้ถูก Guard = ทำลายสปิริต/อัลติเมท BP ไม่เกิน 20000', () => {
    let s = setup();
    const ult = put(s, 'p1', no('ริวแมน ซอร์ดเบรกเกอร์'), 2); // Lv4 · คอสต์ 5 + เบรฟ 3 = 8
    brave(s, ult, ALDEBARAN);
    top(s, 'p2', FORMULAR); // คอสต์ 8 = Guard
    const target = put(s, 'p2', FORMULAR, 1);
    s = settle(attack(toAttack(s), ult), [target]);
    expect(s.players.p2.trashCards).toContain(target);
  });

  it('ทวีปพลิกผัน: คอร์สเต็ปของเรา วางคอร์จากวอยด์บนสปิริตเผ่า [นักวิจัย] 1 เม็ด', () => {
    let s = setup();
    s.phase = 'main';
    put(s, 'p1', no('ทวีปพลิกผัน'), 0);
    const res = put(s, 'p1', no('นักวิจัย ออซซาเนีย'), 1);
    s = act(toAttack(s), { type: 'endAttackStep', player: 'p1' });
    // เทิร์นคู่แข่ง
    s = settle(s);
    if (s.phase === 'draw' && s.turnPlayer === 'p2') s = act(s, { type: 'drawStep', player: 'p2' });
    s = act(s, { type: 'endMain', player: 'p2' });
    s = act(s, { type: 'endAttackStep', player: 'p2' });
    s = settle(s);
    expect(s.turnPlayer).toBe('p1');
    expect(s.cards[res]!.cores.length).toBe(2);
  });

  it('มังกรดาบเทพ ฟัลชิออน: อีเกิลเลน/โอเวอร์เลย์ในมือและในเด็คของเรา ถือว่ามีคอสต์ 4', () => {
    const s = setup();
    const inHand = card(s, 'p1', no('ปรมาจารย์ดาบใหญ่ อีเกิลเลน'), 'hand');
    const inDeck = top(s, 'p1', no('เทพประกายสูงสุด อัลติเมท โอเวอร์เลย์'));
    expect(matchesFilter(s, db, inDeck, { maxCost: 4 })).toBe(false);
    put(s, 'p1', no('มังกรดาบเทพ ฟัลชิออน'), 1);
    expect(baseCost(s, db, inHand)).toBe(4);
    expect(baseCost(s, db, inDeck)).toBe(4);
    expect(matchesFilter(s, db, inDeck, { maxCost: 4 })).toBe(true);
  });

  it('ราชินีสูงสุด อันทาร์ค: 《เงื่อนไขอัญเชิญ : ไม่มี》 อัญเชิญได้เสมอ', () => {
    const s = setup();
    const ant = card(s, 'p1', no('ราชินีสูงสุด อันทาร์ค'), 'hand');
    expect((db.get(no('ราชินีสูงสุด อันทาร์ค')).summonCondition as { text?: string }).text).toBe('ไม่มี');
    expect(summonConditionOk(s, db, ant)).toBe(true);
  });

  it('"ทำลายเบรฟของสปิริตรวมร่าง" ไม่รวมเบรฟของอัลติเมทรวมร่าง (รายงานผู้เล่น 83.0.0: โซดิแอคซอร์ด)', () => {
    let s = setup();
    s.phase = 'main';
    const oppUlt = put(s, 'p2', SWORDWING, 1);
    const onUlt = brave(s, oppUlt, ARCTURUS);
    const oppSpirit = put(s, 'p2', no('มังกรดาบเทพ ฟัลชิออน'), 1);
    const onSpirit = brave(s, oppSpirit, ARCTURUS);
    const zodiac = card(s, 'p1', no('ดาบดาราจักร โซดิแอคซอร์ด'), 'hand');
    const cost = payableCost(s, db, 'p1', db.get(no('ดาบดาราจักร โซดิแอคซอร์ด')));
    s = act(s, { type: 'summon', player: 'p1', cardId: zodiac, payment: s.players.p1.reserve.slice(0, cost), placement: s.players.p1.reserve.slice(cost, cost + 1) });
    s = settle(s, [onUlt]);
    expect(s.cards[oppUlt]!.braves).toContain(onUlt);
    expect(s.cards[oppSpirit]!.braves).not.toContain(onSpirit);
  });

  it('มังกรอสรพิษโลกจักรกล ยอร์มุนกันด์ Lv2: อัลติเมทของผู้เล่นทุกคน BP ของ Lv3/4/5 เป็น 1000 (BP+ อื่นยังบวก)', () => {
    const s = setup();
    const mine = put(s, 'p1', FORMULAR, 1); // Lv3 15000
    const theirs = put(s, 'p2', SWORDWING, 1); // Lv3 4000
    expect(currentBp(s, db, mine)).toBe(15000);
    put(s, 'p1', no('มังกรอสรพิษโลกจักรกล ยอร์มุนกันด์'), 2); // Lv2
    expect(currentBp(s, db, mine)).toBe(1000);
    expect(currentBp(s, db, theirs)).toBe(1000);
    brave(s, theirs, ARCTURUS); // ผู้รวมร่าง BP+3000
    expect(currentBp(s, db, theirs)).toBe(4000);
  });

  it('ยอร์มุนกันด์: โจมตี = นำสปิริต/อัลติเมทคู่แข่ง BP รวมไม่เกิน 5000 ขึ้นมือ แล้วฟื้นสภาพ [มังกรติดเกราะ] ต่อตัวที่กลับ', () => {
    let s = setup();
    const j = put(s, 'p1', no('มังกรอสรพิษโลกจักรกล ยอร์มุนกันด์'), 1);
    const ally = put(s, 'p1', no('บาซิแลนซ์'), 1, 'exhausted');
    const a = put(s, 'p2', DARIU, 1); // 3000
    s = settle(attack(toAttack(s), j), [a, ally]);
    expect(s.players.p2.hand).toContain(a);
    expect(s.cards[ally]!.state).toBe('refresh');
  });

  it('ยอร์มุนกันด์ Lv2: อัลติเมทคู่แข่ง (BP เหลือ 1000) เลือกนำกลับขึ้นมือได้ (รายงานผู้เล่น 86.0.0)', () => {
    let s = setup();
    const j = put(s, 'p1', no('มังกรอสรพิษโลกจักรกล ยอร์มุนกันด์'), 2); // Lv2
    const u1 = put(s, 'p2', no('อัลติเมท ลีน'), 1); // Lv3 → BP 1000
    const u2 = put(s, 'p2', no('อัลติเมท ลีน'), 1);
    s = settle(attack(toAttack(s), j), [u1, u2]);
    expect(s.players.p2.hand).toContain(u1);
    expect(s.players.p2.hand).toContain(u2);
  });

  it('เทพจักรกลแห่งรุ่งอรุณ เดลลิง [รวมร่าง]: U Trigger ฮิต = ในการต่อสู้นี้ เมจิคสีขาวในมือคอสต์ 1', () => {
    let s = setup();
    const d = put(s, 'p1', no('เทพจักรกลแห่งรุ่งอรุณ เดลลิง'), 2); // Lv4
    brave(s, d, ARCTURUS);
    const magic = card(s, 'p1', no('ฟิวจ์บลาสต์'), 'hand');
    expect(baseCost(s, db, magic)).toBe(3);
    s = settle(attack(toAttack(s), d));
    expect(s.battle).not.toBeNull();
    expect(baseCost(s, db, magic)).toBe(1);
    s = passFlash(s);
    s = settle(act(s, { type: 'noBlock', player: 'p2' }));
    expect(baseCost(s, db, magic)).toBe(3);
  });

  it('ป้อมปราการเกราะ ไทไมต์: Double U Trigger ตอนป้องกัน ฮิต 2 ครั้ง = BP+10000 และฟื้นสภาพ', () => {
    let s = setup();
    const atk = put(s, 'p1', DARIU, 1);
    const t = put(s, 'p2', no('ป้อมปราการเกราะ ไทไมต์'), 1, 'refresh'); // Lv3 5000
    s = passFlash(attack(toAttack(s), atk));
    s = settle(act(s, { type: 'declareBlock', player: 'p2', blockerId: t }));
    expect(s.players.p2.field).toContain(t);
    expect(s.cards[t]!.state).toBe('refresh');
  });

  it('กระบองสงครามดวงดาว อัลจีบา: ผู้รวมร่างที่เป็นสปิริต ต่อสู้กับอัลติเมท = BP+5000', () => {
    let s = setup();
    const sp = put(s, 'p1', no('บาซิแลนซ์'), 1); // คอสต์ 3 + เบรฟ 3 = 6
    brave(s, sp, no('กระบองสงครามดวงดาว อัลจีบา'));
    const ult = put(s, 'p2', FORMULAR, 1);
    const bp = currentBp(s, db, sp);
    s = passFlash(attack(toAttack(s), sp));
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: ult });
    expect(currentBp(s, db, sp)).toBe(bp + 5000);
  });

  it('ผู้รอดชีวิต สโนว์แรบบี้ Lv2: การ์ดเผ่า [สมิงจักรกล] ของเราถูกวางที่แทรชโดย U Trigger ของคู่แข่ง = นำขึ้นมือได้', () => {
    let s = setup();
    put(s, 'p1', no('ผู้รอดชีวิต สโนว์แรบบี้'), 3); // Lv2
    const fox = top(s, 'p1', no('ไวท์ฟ็อกซ์')); // คอสต์ 6 ≥ อัลติเมทคู่แข่ง = Guard
    s.turnPlayer = 'p2';
    const ult = put(s, 'p2', SWORDWING, 3); // Lv4 · รวมร่างเพื่อให้ U Trigger ทำงาน
    brave(s, ult, ARCTURUS);
    s.phase = 'attack';
    s = act(s, { type: 'declareAttack', player: 'p2', attackerId: ult });
    s = settle(s);
    expect(s.players.p1.hand).toContain(fox);
  });

  it('ยอร์มุนกันด์ Lv3: ไม่รับผลเอฟเฟกต์สปิริต/เมจิค · เบรฟ [รวมร่าง] = สปิริต (โดนกัน) แต่ "เมื่อเบรฟนี้ถูกอัญเชิญ" = เบรฟ (ไม่โดนกัน)', () => {
    const s = setup();
    const j = put(s, 'p1', no('มังกรอสรพิษโลกจักรกล ยอร์มุนกันด์'), 5); // Lv3
    const host = put(s, 'p2', no('มังกรดาบเทพ ฟัลชิออน'), 1); // สปิริต
    const b = brave(s, host, ARCTURUS);
    expect(effectBlocker(s, db, put(s, 'p2', SWORDWING, 1), j)).toBeNull(); // อัลติเมท: ไม่กัน
    expect(effectBlocker(s, db, host, j)).not.toBeNull();
    expect(effectBlocker(s, db, b, j)).not.toBeNull(); // [รวมร่าง]
    expect(effectBlocker(s, db, b, j, { asBrave: true })).toBeNull(); // เมื่อเบรฟนี้ถูกอัญเชิญ
  });

  it('ดรอว์สเต็ปเพิ่ม (รีดดิ้ง โอริกซ์) ใช้เอฟเฟกต์ก่อนจั่วด้วย: ทุ่งหญ้าเหล็กกล้าซิกซาร์ล "แทนการจั่ว" (รายงานผู้เล่น 83.0.0)', () => {
    let s = setup();
    s.phase = 'main';
    put(s, 'p1', no('รีดดิ้ง โอริกซ์'), 2); // Lv2
    put(s, 'p1', no('ทุ่งหญ้าเหล็กกล้าซิกซาร์ล'), 0);
    s = act(toAttack(s), { type: 'endAttackStep', player: 'p1' });
    expect(s.choice?.kind).toBe('option');
    const hand = s.players.p1.hand.length;
    s = option(s, 'แทนการจั่ว');
    s = settle(s);
    expect(s.players.p1.hand.length).toBe(hand + 1);
    expect(s.turnPlayer).toBe('p2');
  });

  it('โนวา-เรมแนนต์บนสนาม: สปิริตรวมร่างไม่ได้ (บอกชื่อต้นเหตุ ไม่ใช่ "มี Brave อยู่แล้ว") · อัลติเมทรวมร่างได้ (รายงานผู้เล่น 83.0.0)', () => {
    const s = setup();
    s.phase = 'main';
    put(s, 'p2', no('ดาร์คเวิร์ม โนวา-เรมแนนต์'), 1);
    const spirit = put(s, 'p1', no('มังกรดาบเทพ ฟัลชิออน'), 1);
    const ult = put(s, 'p1', SWORDWING, 1);
    const b = put(s, 'p1', ARCTURUS, 1); // เบรฟที่อยู่เดี่ยวบนสนาม
    const r = applyAction(s, { type: 'brave', player: 'p1', braveId: b, hostId: spirit }, db);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.message).toContain('โนวา-เรมแนนต์');
    const r2 = applyAction(s, { type: 'brave', player: 'p1', braveId: b, hostId: ult }, db);
    expect(r2.ok).toBe(true);
  });

  it('โบน-สเกาท์: ตอนอัญเชิญอัลติเมท นับเป็น 3 ตัวในเงื่อนไขอัญเชิญ (ซันเด-มิลเลียน: สปิริตสีม่วง 2 ตัว)', () => {
    const s = setup();
    const z = card(s, 'p1', no('อัลติเมท ซันเด-มิลเลียน'), 'hand');
    expect(summonConditionOk(s, db, z)).toBe(false);
    put(s, 'p1', no('โบน-สเกาท์'), 1);
    expect(summonConditionOk(s, db, z)).toBe(true);
  });

  it('อัลติเมท ซันเด-มิลเลียน: อัลติเมท [ผีอมตะ] โจมตี = คู่แข่งต้องทำลายสปิริต/อัลติเมทรวมร่างของตัวเองก่อนป้องกัน', () => {
    let s = setup();
    const z = put(s, 'p1', no('อัลติเมท ซันเด-มิลเลียน'), 1);
    const blocker = put(s, 'p2', DARIU, 1);
    s = passFlash(settle(attack(toAttack(s), z)));
    // ไม่มีการ์ดรวมร่าง = ป้องกันไม่ได้
    expect(applyAction(s, { type: 'declareBlock', player: 'p2', blockerId: blocker }, db).ok).toBe(false);

    let t = setup();
    const z2 = put(t, 'p1', no('อัลติเมท ซันเด-มิลเลียน'), 1);
    const b2 = put(t, 'p2', DARIU, 1);
    const host = put(t, 'p2', no('มังกรดาบเทพ ฟัลชิออน'), 1);
    brave(t, host, ARCTURUS);
    t = passFlash(settle(attack(toAttack(t), z2)));
    t = settle(act(t, { type: 'declareBlock', player: 'p2', blockerId: b2 }));
    expect(t.players.p2.trashCards).toContain(host);
  });

  it('อัลติเมท ซันเด-มิลเลียน: ตัวที่ทำลายเพื่อป้องกัน = ถูกทำลายโดยคู่แข่ง (วิแอร์เจ REVIVAL Lv2 นำ [จักรพรรดิเทพ] กลับขึ้นมือ · ผู้เล่นแจ้ง 86.8.11)', () => {
    let t = setup();
    const z = put(t, 'p1', no('อัลติเมท ซันเด-มิลเลียน'), 1);
    put(t, 'p2', no('เทพสงครามกันย์ วิแอร์เจ (REVIVAL)'), 2);
    const b = put(t, 'p2', DARIU, 1);
    const gem = put(t, 'p2', no('เทพแฝดจอมเวท เจมิไนซ์ (REVIVAL)'), 1); // [จักรพรรดิเทพ]
    brave(t, gem, ARCTURUS);
    t = passFlash(settle(attack(toAttack(t), z)));
    t = settle(act(t, { type: 'declareBlock', player: 'p2', blockerId: b }));
    expect(t.log.some((e) => e.type === 'destroyed' && e.cardId === gem)).toBe(true);
    expect(t.players.p2.hand).toContain(gem);
  });

  it('อัลติเมท ซันเด-มิลเลียน: รวมร่างตัวเดียวป้องกันโดยทำลายตัวเองไม่ได้ (Q&A ทางการ Q194072)', () => {
    let s = setup();
    const z = put(s, 'p1', no('อัลติเมท ซันเด-มิลเลียน'), 1);
    const host = put(s, 'p2', no('มังกรดาบเทพ ฟัลชิออน'), 1);
    brave(s, host, ARCTURUS);
    const plain = put(s, 'p2', DARIU, 1);
    s = passFlash(settle(attack(toAttack(s), z)));
    expect(applyAction(s, { type: 'declareBlock', player: 'p2', blockerId: host }, db).ok).toBe(false);
    // ตัวอื่นป้องกัน + ทำลายรวมร่างตัวนั้นได้ตามปกติ
    s = settle(act(s, { type: 'declareBlock', player: 'p2', blockerId: plain }));
    expect(s.players.p2.trashCards).toContain(host);
  });

  it('อัลติเมท ซันเด-มิลเลียน 2 ใบ: ต้องทำลายรวมร่าง 2 ตัวถึงป้องกันได้ (นับซ้อน · เจ้าของโปรเจกต์กำหนด)', () => {
    // รวมร่างตัวเดียว = ป้องกันไม่ได้
    let s = setup();
    const z = put(s, 'p1', no('อัลติเมท ซันเด-มิลเลียน'), 1);
    put(s, 'p1', no('อัลติเมท ซันเด-มิลเลียน'), 1);
    const host = put(s, 'p2', no('มังกรดาบเทพ ฟัลชิออน'), 1);
    brave(s, host, ARCTURUS);
    const plain = put(s, 'p2', DARIU, 1);
    s = passFlash(settle(attack(toAttack(s), z)));
    expect(s.battle?.blockTax?.destroyBraved).toBe(2);
    expect(applyAction(s, { type: 'declareBlock', player: 'p2', blockerId: plain }, db).ok).toBe(false);

    // รวมร่าง 2 ตัว = ป้องกันได้ ทำลายทั้งสองตัว
    let t = setup();
    const z2 = put(t, 'p1', no('อัลติเมท ซันเด-มิลเลียน'), 1);
    put(t, 'p1', no('อัลติเมท ซันเด-มิลเลียน'), 1);
    const h1 = put(t, 'p2', no('มังกรดาบเทพ ฟัลชิออน'), 1);
    brave(t, h1, ARCTURUS);
    const h2 = put(t, 'p2', no('มังกรดาบเทพ ฟัลชิออน'), 1);
    brave(t, h2, ARCTURUS);
    const b2 = put(t, 'p2', DARIU, 1);
    t = passFlash(settle(attack(toAttack(t), z2)));
    t = settle(act(t, { type: 'declareBlock', player: 'p2', blockerId: b2 }));
    expect(t.players.p2.trashCards).toEqual(expect.arrayContaining([h1, h2]));
    expect(t.players.p2.field).toContain(b2);
  });

  it('ดาบเทพดาวเสาร์ ซาเทิร์นสเลฟ: ใช้ U Trigger ของอัลติเมทอื่นเป็นของอัลติเมทนี้', () => {
    let s = setup();
    const ult = put(s, 'p1', no('ริวแมน ซอร์ดเบรกเกอร์'), 1); // Lv3: U Trigger ของตัวเองยังไม่ทำงาน
    brave(s, ult, no('ดาบเทพดาวเสาร์ ซาเทิร์นสเลฟ'));
    const other = put(s, 'p2', FORMULAR, 1); // U Trigger Lv3: ทำลายอัลติเมท BP ≤15000 → ไลฟ์ -1
    const target = put(s, 'p2', SWORDWING, 1);
    const life = s.players.p2.life.length;
    s = attack(toAttack(s), ult);
    expect(s.choice?.kind).toBe('card');
    s = choose(s, other); // ใช้ U Trigger ของฟอร์มูลาร์
    s = settle(s, [target]);
    expect(s.players.p2.trashCards).toContain(target);
    expect(s.players.p2.life.length).toBe(life - 1);
  });

  it('ดาร์คแมทเทอร์ (เบิร์ส): เลือกการ์ดสีม่วงในแทรชไม่เกิน 6 ใบ กลับไปไว้ใต้สุดเด็ค แล้วจั่ว 1', () => {
    let s = setup();
    const purples = [card(s, 'p1', no('โบน-สเกาท์'), 'trashCards'), card(s, 'p1', no('โบน-เบิร์ด'), 'trashCards')];
    const dm = card(s, 'p1', no('ดาร์คแมทเทอร์'), 'hand');
    s.players.p1.hand = s.players.p1.hand.filter((id) => id !== dm);
    s.players.p1.burst = dm;
    s.turnPlayer = 'p2';
    s.phase = 'main';
    s.queue.push({ controller: 'p1', sourceId: dm, steps: [...db.get(no('ดาร์คแมทเทอร์')).abilities.find((a) => a.kind === 'burst')!.steps], paidWithSoul: false, trashWhenDone: false });
    const hand = s.players.p1.hand.length;
    s = act(s, { type: 'endMain', player: 'p2' });
    expect(s.choice?.kind).toBe('multiCard');
    s = choose(s, { cards: purples } as never);
    s = option(s, 'นำ 2 ใบไปไว้ใต้สุดเด็ค');
    s = settle(s);
    expect(s.players.p1.deck.slice(-2).sort()).toEqual([...purples].sort());
    expect(s.players.p1.hand.length).toBe(hand + 1);
  });

  it('อัศวินตกสวรรค์ เบเลียลด์: สปิริตคู่แข่งที่มีการ์ดอยู่ใต้ถูกทำลาย = ไลฟ์คู่แข่ง -1 (การ์ดใต้ 3 ใบก็ -1 ไม่คูณ · ผู้เล่นรายงาน 86.7.6) · ไม่มีการ์ดใต้ = ไม่เกิด', () => {
    let s = setup();
    put(s, 'p1', no('อัศวินตกสวรรค์ เบเลียลด์'), 1);
    const a = put(s, 'p2', DARIU, 1);
    const b = put(s, 'p2', DARIU, 1);
    s.cards[a]!.under = [card(s, 'p2', DARIU, 'hand'), card(s, 'p2', DARIU, 'hand'), card(s, 'p2', DARIU, 'hand')];
    s.players.p2.hand.splice(-3, 3);
    s.phase = 'main';
    const life = s.players.p2.life.length;
    const flame = card(s, 'p1', no('เฟลมมีทิเออร์'), 'hand');
    const cost = payableCost(s, db, 'p1', db.get(no('เฟลมมีทิเออร์')));
    s = act(s, { type: 'useMagic', player: 'p1', cardId: flame, payment: s.players.p1.reserve.slice(0, cost), timing: 'flash' });
    s = option(s, 'ทำลายสปิริต');
    s = settle(s);
    expect(s.players.p2.trashCards).toContain(a);
    expect(s.players.p2.trashCards).toContain(b);
    expect(s.players.p2.life.length).toBe(life - 1);
  });

  it('อัศวินตกสวรรค์ เบเลียลด์: สปิริตคู่แข่งที่มีการ์ดอยู่ใต้ถูกทำลายแต่ "คงอยู่บนฟิลด์" (คัปปัปปะ มีโซลคอร์) = ถูกทำลายแล้ว → ไลฟ์คู่แข่ง -1 (ผู้เล่นรายงาน 86.7.6)', () => {
    let s = setup();
    put(s, 'p1', no('อัศวินตกสวรรค์ เบเลียลด์'), 1);
    const kappa = put(s, 'p2', no('คัปปัปปะ'), 1);
    const soul = s.players.p2.reserve.find((c) => s.cores[c]!.isSoul)!;
    s.players.p2.reserve = s.players.p2.reserve.filter((c) => c !== soul);
    s.cards[kappa]!.cores.push(soul);
    s.cards[kappa]!.under = [card(s, 'p2', DARIU, 'hand'), card(s, 'p2', DARIU, 'hand')];
    s.players.p2.hand.splice(-2, 2);
    s.phase = 'main';
    const life = s.players.p2.life.length;
    const flame = card(s, 'p1', no('เฟลมมีทิเออร์'), 'hand');
    const cost = payableCost(s, db, 'p1', db.get(no('เฟลมมีทิเออร์')));
    s = act(s, { type: 'useMagic', player: 'p1', cardId: flame, payment: s.players.p1.reserve.slice(0, cost), timing: 'flash' });
    s = option(s, 'ทำลายสปิริต');
    s = settle(s);
    expect(s.players.p2.field).toContain(kappa);
    expect(s.players.p2.life.length).toBe(life - 1);
  });

  it('นักทวนนรก ชูโทริ: ต่อ [เจ้านรก] 1 ตัว ส่งคอร์ 1 เม็ด — คอร์ทั้งหมดมาจากสปิริตคู่แข่งตัวเดียว (แบบเทพยักษ์บาซาระ)', () => {
    let s = setup();
    s.phase = 'main';
    put(s, 'p1', no('นักทวนนรก ชูโทริ'), 1); // [เจ้านรก] ตัวที่ 1
    const shu = card(s, 'p1', no('นักทวนนรก ชูโทริ'), 'hand');
    const a = put(s, 'p2', DARIU, 3);
    const b = put(s, 'p2', DARIU, 3);
    const cost = payableCost(s, db, 'p1', db.get(no('นักทวนนรก ชูโทริ')));
    s = act(s, { type: 'summon', player: 'p1', cardId: shu, payment: s.players.p1.reserve.slice(0, cost), placement: s.players.p1.reserve.slice(cost, cost + 1) });
    s = settle(s, [a]);
    expect(s.cards[a]!.cores.length).toBe(1); // 2 ตัว [เจ้านรก] = 2 เม็ด จากตัวเดียว
    expect(s.cards[b]!.cores.length).toBe(3);
  });

  // ---------------------------------------------------------------- เขียว
  it('อุบาตะแมน: เมนสเต็ป มีเจ็มฟ้า (ได้จากตัวเอง) = [เมื่อสปิริตนี้ถูกอัญเชิญ] ของผู้เล่นทุกคนไม่ทำงาน', () => {
    const run = (withUbata: boolean) => {
      let s = setup();
      s.phase = 'main';
      if (withUbata) put(s, 'p2', no('อุบาตะแมน'), 1);
      const bird = card(s, 'p1', no('โบน-เบิร์ด'), 'hand'); // เมื่อถูกอัญเชิญ: ทิ้งเด็ค 3 + จั่ว 1
      const hand = s.players.p1.hand.length;
      const cost = payableCost(s, db, 'p1', db.get(no('โบน-เบิร์ด')));
      s = act(s, { type: 'summon', player: 'p1', cardId: bird, payment: s.players.p1.reserve.slice(0, cost), placement: s.players.p1.reserve.slice(cost, cost + 1) });
      s = settle(s);
      return s.players.p1.hand.length - (hand - 1);
    };
    expect(run(false)).toBe(1);
    expect(run(true)).toBe(0);
  });

  it('โกมาดาระ: อัญเชิญ = คอร์จากวอยด์บนตัวเอง 1 · คู่แข่งเซ็ทเบิร์สอยู่ = สปิริตสีเขียวอีก 2 ตัวตัวละ 1', () => {
    const run = (burst: boolean) => {
      let s = setup();
      s.phase = 'main';
      const a = put(s, 'p1', no('ชิมะรีส'), 1);
      const b = put(s, 'p1', no('แมวเทพ ชิรอน'), 1); // (อุบาตะแมนบนสนาม = เอฟเฟกต์ตอนอัญเชิญไม่ทำงาน)
      if (burst) s.players.p2.burst = card(s, 'p2', DARIU, 'hand');
      if (burst) s.players.p2.hand.pop();
      const goma = card(s, 'p1', no('โกมาดาระ'), 'hand');
      const cost = payableCost(s, db, 'p1', db.get(no('โกมาดาระ')));
      s = act(s, { type: 'summon', player: 'p1', cardId: goma, payment: s.players.p1.reserve.slice(0, cost), placement: s.players.p1.reserve.slice(cost, cost + 1) });
      s = settle(s, [a, b]);
      return [s.cards[goma]!.cores.length, s.cards[a]!.cores.length, s.cards[b]!.cores.length];
    };
    expect(run(false)).toEqual([2, 1, 1]);
    expect(run(true)).toEqual([2, 2, 2]);
  });

  it('มนุษย์แมลงสมิง แม็กซิมัส: มีสปิริตสีฟ้าของเรา = การ์ดในมือถือว่ามีคอสต์ 3', () => {
    const s = setup();
    const max = card(s, 'p1', no('มนุษย์แมลงสมิง แม็กซิมัส'), 'hand');
    expect(baseCost(s, db, max)).toBe(8);
    put(s, 'p1', no('อุบาตะแมน'), 1); // สีเขียว: ไม่ใช่สปิริตสีฟ้า
    expect(baseCost(s, db, max)).toBe(8);
    put(s, 'p1', no('ยาริสควิด'), 1);
    expect(baseCost(s, db, max)).toBe(3);
  });

  it('ลีฟไบนด์: เสื่อมสภาพอัลติเมท = ฟื้นสภาพไม่ได้ในรีเฟรชสเต็ปถัดไป · สปิริต = ฟื้นสภาพตามปกติ', () => {
    const run = (target: string) => {
      let s = setup();
      s.phase = 'main';
      const t = put(s, 'p2', target, 3);
      const m = card(s, 'p1', no('ลีฟไบนด์'), 'hand');
      const cost = payableCost(s, db, 'p1', db.get(no('ลีฟไบนด์')));
      s = act(s, { type: 'useMagic', player: 'p1', cardId: m, payment: s.players.p1.reserve.slice(0, cost), timing: 'flash' });
      s = settle(s, [t]);
      expect(s.cards[t]!.state).toBe('exhausted');
      return (s.refreshLocks ?? []).includes(t);
    };
    expect(run(SWORDWING)).toBe(true);
    expect(run(DARIU)).toBe(false);
  });

  it('จักรพรรดิดาบแมลง แอคทีออน (ในมือ): เบรฟเผ่า [ดาบกระบี่] ของเราถูกอัญเชิญ = อัญเชิญได้ในฐานะคอสต์ 3', () => {
    let s = setup();
    s.phase = 'main';
    const act0 = card(s, 'p1', no('จักรพรรดิดาบแมลง แอคทีออน'), 'hand');
    const ben = card(s, 'p1', no('ง้าวขุนเขาดวงดาว เบเนทแนช'), 'hand');
    const cost = payableCost(s, db, 'p1', db.get(no('ง้าวขุนเขาดวงดาว เบเนทแนช')));
    s = act(s, { type: 'summon', player: 'p1', cardId: ben, payment: s.players.p1.reserve.slice(0, cost), placement: s.players.p1.reserve.slice(cost, cost + 1) });
    expect(s.choice?.kind).toBe('card');
    s = choose(s, act0);
    expect(s.choice?.kind === 'payCost' && s.choice.cost).toBe(3);
    s = settle(s);
    expect(s.players.p1.field).toContain(act0);
  });

  it('ดาบเทพดาวพฤหัส จูปิเตอร์เซเบอร์ [รวมร่าง]: อัลติเมทที่ไม่ได้รวมร่างของเรา คอสต์+2 BP+5000 และใช้เอฟเฟกต์ [รวมร่าง] ของตัวเองได้', () => {
    const s = setup();
    const host = put(s, 'p1', FORMULAR, 3);
    const other = put(s, 'p1', no('เบลดแพนเธอร์'), 3);
    const bp0 = currentBp(s, db, other);
    expect(fieldCost(s, db, other)).toBe(3);
    expect(conditionHolds(s, other, { selfBraved: true }, false, false, db)).toBe(false);
    brave(s, host, no('ดาบเทพดาวพฤหัส จูปิเตอร์เซเบอร์'));
    expect(fieldCost(s, db, other)).toBe(5);
    expect(currentBp(s, db, other)).toBe(bp0 + 5000);
    expect(conditionHolds(s, other, { selfBraved: true }, false, false, db)).toBe(true);
    // ผู้รวมร่าง: คอสต์ 8 + เบรฟถือว่าคอสต์ 2 (ไม่ได้ +2 เพราะรวมร่างอยู่)
    expect(fieldCost(s, db, host)).toBe(10);
  });

  it('จูปิเตอร์เซเบอร์ คอสต์+2 พ้น "คอสต์ไม่เกิน 4" ของเมียวโอดาบแดง (ผู้เล่นรายงาน 86.7.5: ชวาเลียนฮัสกี้ยังถูกปิดเอฟเฟกต์)', () => {
    const s = setup();
    put(s, 'p1', no('เมียวโอดาบแดง'), 1);
    const host = put(s, 'p2', FORMULAR, 3);
    const husky = put(s, 'p2', no('ชวาเลียนฮัสกี้'), 3); // อัลติเมทคอสต์ 4
    let x = toAttack(s);
    expect(effectsNegated(x, db, husky)).toBe(true);
    brave(s, host, no('ดาบเทพดาวพฤหัส จูปิเตอร์เซเบอร์'));
    expect(fieldCost(s, db, husky)).toBe(6);
    x = toAttack(s);
    expect(effectsNegated(x, db, husky)).toBe(false);
  });

  it('นีดเดิลไรด์: ในการต่อสู้นี้ [มนุษย์แมลง] BP+3000 · ต่อสู้กับอัลติเมทของคู่แข่ง = BP+10000', () => {
    const run = (blocker: string) => {
      let s = setup();
      s.phase = 'main';
      const atk = put(s, 'p1', no('อุบาตะแมน'), 1);
      const blk = put(s, 'p2', blocker, 3);
      const m = card(s, 'p1', no('นีดเดิลไรด์'), 'hand');
      s = toAttack(s);
      s = attack(s, atk);
      s = passFlash(s);
      s = act(s, { type: 'declareBlock', player: 'p2', blockerId: blk });
      while (s.battle?.flash && s.battle.flash.priority !== 'p1') s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
      const bp = currentBp(s, db, atk);
      const cost = payableCost(s, db, 'p1', db.get(no('นีดเดิลไรด์')));
      s = act(s, { type: 'useMagic', player: 'p1', cardId: m, payment: s.players.p1.reserve.slice(0, cost), timing: 'flash' });
      s = settle(s, [atk]);
      return currentBp(s, db, atk) - bp;
    };
    expect(run(DARIU)).toBe(3000);
    expect(run(SWORDWING)).toBe(10000);
  });

  // ---------------------------------------------------------------- เหลือง
  it('แม่มดผีเสื้อแดง โยนากุนิ: ต่อสปิริตสีเหลืองของเรา 1 ตัว อัลติเมทของคู่แข่งคอสต์ -1', () => {
    const s = setup();
    const ult = put(s, 'p2', FORMULAR, 3);
    expect(fieldCost(s, db, ult)).toBe(8);
    put(s, 'p1', no('แม่มดผีเสื้อแดง โยนากุนิ'), 1);
    expect(fieldCost(s, db, ult)).toBe(7);
    put(s, 'p1', no('นางฟ้า บอมเอล'), 1);
    expect(fieldCost(s, db, ult)).toBe(6);
  });

  it('มิโกะร่ายรำดาบ มาอิเอล Lv4: ต่อ [วิญญาณเทพ] ของเรา 1 ตัว (รวมตัวเอง) คอสต์ +1', () => {
    const s = setup();
    const mai = put(s, 'p1', no('มิโกะร่ายรำดาบ มาอิเอล'), 1); // Lv3
    expect(fieldCost(s, db, mai)).toBe(5);
    s.cards[mai]!.cores.push('t25-x1');
    s.cores['t25-x1'] = { id: 't25-x1', owner: 'p1', isSoul: false }; // Lv4
    expect(fieldCost(s, db, mai)).toBe(6);
    put(s, 'p1', no('นางฟ้า บอมเอล'), 1);
    expect(fieldCost(s, db, mai)).toBe(7);
  });

  it('เฟเธอร์ล็อค: ในเทิร์นนี้ อัลติเมทที่ไม่มีเผ่า [วิญญาณเทพ] ของผู้เล่นทุกคนโจมตี/ป้องกันไม่ได้', () => {
    let s = setup();
    s.phase = 'main';
    const mine = put(s, 'p1', SWORDWING, 3);
    const angel = put(s, 'p1', no('หัวหน้านางฟ้าปืนใหญ่ ไฟเอล'), 3);
    const theirs = put(s, 'p2', FORMULAR, 3);
    const m = card(s, 'p1', no('เฟเธอร์ล็อค'), 'hand');
    const cost = payableCost(s, db, 'p1', db.get(no('เฟเธอร์ล็อค')));
    s = act(s, { type: 'useMagic', player: 'p1', cardId: m, payment: s.players.p1.reserve.slice(0, cost), timing: 'flash' });
    s = settle(s);
    expect(canAttackWith(s, db, mine)).toBe(false);
    expect(canAttackWith(s, db, angel)).toBe(true);
    s = toAttack(s);
    s = settle(attack(s, angel));
    s = passFlash(s);
    expect(blockersFor(s, db, 'p2')).not.toContain(theirs);
  });

  it('เอเลเมนทัลเบิร์น: BP-10000 · ทำลายเฉพาะอัลติเมทที่กลายเป็น BP0 (สปิริต BP0 ยังอยู่)', () => {
    const run = (target: string) => {
      let s = setup();
      s.phase = 'main';
      const t = put(s, 'p2', target, 1);
      const m = card(s, 'p1', no('เอเลเมนทัลเบิร์น'), 'hand');
      const cost = payableCost(s, db, 'p1', db.get(no('เอเลเมนทัลเบิร์น')));
      s = act(s, { type: 'useMagic', player: 'p1', cardId: m, payment: s.players.p1.reserve.slice(0, cost), timing: 'flash' });
      s = settle(s, [t]);
      return s.players.p2.field.includes(t);
    };
    expect(run(DARIU)).toBe(true);
    expect(run(SWORDWING)).toBe(false);
  });

  it('ดาบดาวสวรรค์ เชดาร์ [รวมร่าง]: โจมตี = ในการต่อสู้นี้ ตัวที่มาป้องกัน BP-4000', () => {
    let s = setup();
    s.phase = 'main';
    const atk = put(s, 'p1', no('สัตว์เทพสมุทร เลเวียร์ด'), 1);
    brave(s, atk, no('ดาบดาวสวรรค์ เชดาร์'));
    const blk = put(s, 'p2', no('สัตว์เทพสมุทร เลเวียร์ด'), 1);
    const before = currentBp(s, db, blk);
    s = toAttack(s);
    s = settle(attack(s, atk));
    s = passFlash(s);
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: blk });
    expect(currentBp(s, db, blk)).toBe(before - 4000);
  });

  it('พัดพิณดวงดาว เวก้า [รวมร่าง]: ผู้รวมร่างถูกทำลายโดยคู่แข่ง = นำเวก้ากลับขึ้นมือ แล้วผู้รวมร่างอยู่ต่อแบบเสื่อมสภาพ', () => {
    let s = setup();
    s.phase = 'main';
    const atk = put(s, 'p1', no('สัตว์เทพสมุทร เลเวียร์ด'), 1); // BP 12000
    const blk = put(s, 'p2', DARIU, 1);
    const vega = brave(s, blk, no('พัดพิณดวงดาว เวก้า'));
    s = toAttack(s);
    s = settle(attack(s, atk));
    s = passFlash(s);
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: blk });
    while (s.battle?.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    s = settle(s);
    expect(s.players.p2.field).toContain(blk);
    expect(s.cards[blk]!.state).toBe('exhausted');
    expect(s.players.p2.hand).toContain(vega);
  });

  it('อัลติเมท อาวริเอล: รวมร่างกับเบรฟได้สีละ 1 ใบ (สีซ้ำ = ไม่ได้)', () => {
    const s = setup();
    const av = put(s, 'p1', no('อัลติเมท อาวริเอล'), 1); // Lv3
    brave(s, av, ARCTURUS); // แดง
    const red2 = card(s, 'p1', ALDEBARAN, 'hand');
    const yellow = card(s, 'p1', no('ดาบดาวสวรรค์ เชดาร์'), 'hand');
    expect(braveRoom(s, db, av, red2)).toBe(false);
    expect(braveRoom(s, db, av, yellow)).toBe(true);
  });

  it('ทวีปพลิกผัน: [นักวิจัย ×5] + [นักวิจัยนักร้อง อาร์เชีย] = สปิริตของเราทั้งหมด BP+10000 (นักวิจัย อาร์เชีย BS25 ไม่นับ)', () => {
    const s = setup();
    const nexus = put(s, 'p1', no('ทวีปพลิกผัน'), 1); // Lv2
    const others = ['นักวิจัย ออซซาเนีย', 'นักวิจัย ฟลิก', 'นักวิจัย ราเท็น', 'นักวิจัย เอวโร', 'นักวิจัย นอร์ด'].map((n) => put(s, 'p1', no(n), 1));
    const bp = currentBp(s, db, others[0]!);
    put(s, 'p1', no('นักวิจัย อาร์เชีย'), 1); // 調査員アーシア (BS25) คนละใบ
    expect(currentBp(s, db, others[0]!)).toBe(bp);
    put(s, 'p1', no('นักวิจัยนักร้อง อาร์เชีย'), 1);
    expect(currentBp(s, db, others[0]!)).toBe(bp + 10000);
    void nexus;
  });

  // ---------------------------------------------------------------- ฟ้า
  it('บิยาคี: [ร่างประกอบ]/[มนุษย์แมลง] ของเราถูกอัญเชิญ = ทำลายสปิริต/อัลติเมทคู่แข่งที่คอสต์เท่ากันพอดี', () => {
    let s = setup();
    s.phase = 'main';
    const same = put(s, 'p2', no('อุบาตะแมน'), 1); // คอสต์ 2
    const lower = put(s, 'p2', DARIU, 1); // คอสต์ 1
    put(s, 'p1', no('บิยาคี'), 1);
    const sum = card(s, 'p1', no('ผู้รอดชีวิต บีเบิร์ด'), 'hand'); // [ร่างประกอบ] คอสต์ 2
    const cost = payableCost(s, db, 'p1', db.get(no('ผู้รอดชีวิต บีเบิร์ด')));
    s = act(s, { type: 'summon', player: 'p1', cardId: sum, payment: s.players.p1.reserve.slice(0, cost), placement: s.players.p1.reserve.slice(cost, cost + 1) });
    expect(s.choice?.kind === 'card' && s.choice.candidates).toEqual([same]);
    s = settle(s);
    expect(s.players.p2.field).not.toContain(same);
    expect(s.players.p2.field).toContain(lower);
  });

  it('บิยาคี: บิยาคีตัวนี้เองถูกอัญเชิญ = ไม่ทำงาน (Q&A ทางการ Q5238 · รายงานผู้เล่น)', () => {
    let s = setup();
    s.phase = 'main';
    const same = put(s, 'p2', no('บิยาคี'), 1); // คอสต์ 3 เท่ากับบิยาคี
    const biy = card(s, 'p1', no('บิยาคี'), 'hand');
    const cost = payableCost(s, db, 'p1', db.get(no('บิยาคี')));
    s = act(s, { type: 'summon', player: 'p1', cardId: biy, payment: s.players.p1.reserve.slice(0, cost), placement: s.players.p1.reserve.slice(cost, cost + 1) });
    s = settle(s);
    expect(s.players.p1.field).toContain(biy);
    expect(s.players.p2.field).toContain(same);
  });

  it('อัทไลอา-ไฮดรา: [ร่างประกอบ] ของเราถูกทำลายโดยเอฟเฟกต์คู่แข่ง = สุ่มทิ้งมือคู่แข่ง 1 ใบ แล้วอยู่ต่อแบบเสื่อมสภาพ', () => {
    let s = setup();
    s.phase = 'main';
    put(s, 'p1', no('อัทไลอา-ไฮดรา'), 1);
    const biy = put(s, 'p1', no('บิยาคี'), 1);
    s.turnPlayer = 'p2';
    const magic = card(s, 'p2', no('อบิสซัลเคาน์เตอร์'), 'hand');
    card(s, 'p2', DARIU, 'hand');
    const hand = s.players.p2.hand.length;
    const cost = payableCost(s, db, 'p2', db.get(no('อบิสซัลเคาน์เตอร์')));
    s = act(s, { type: 'useMagic', player: 'p2', cardId: magic, payment: s.players.p2.reserve.slice(0, cost), timing: 'flash' });
    s = option(s, 'ทำลายสปิริต/อัลติเมทคอสต์ไม่เกิน 3');
    s = choose(s, biy);
    s = option(s, 'สุ่มทิ้งการ์ดในมือคู่แข่ง 1 ใบ');
    s = settle(s);
    expect(s.players.p1.field).toContain(biy);
    expect(s.cards[biy]!.state).toBe('exhausted');
    expect(s.players.p2.hand.length).toBe(hand - 2); // ใช้เมจิค 1 + ถูกสุ่มทิ้ง 1
  });

  it('อัทไลอา-ไฮดรา: มือคู่แข่งไม่รับผลเอฟเฟกต์ (สมบัติลับแห่งจักรวรรดิทะเล) = ทิ้งไม่ได้ จึงไม่เสนอให้อยู่ต่อ (รายงานผู้เล่น)', () => {
    let s = setup();
    s.phase = 'main';
    put(s, 'p1', no('อัทไลอา-ไฮดรา'), 1);
    const biy = put(s, 'p1', no('บิยาคี'), 1);
    put(s, 'p2', no('สมบัติลับแห่งจักรวรรดิทะเล'), 0);
    s.turnPlayer = 'p2';
    const magic = card(s, 'p2', no('อบิสซัลเคาน์เตอร์'), 'hand');
    card(s, 'p2', DARIU, 'hand');
    const cost = payableCost(s, db, 'p2', db.get(no('อบิสซัลเคาน์เตอร์')));
    s = act(s, { type: 'useMagic', player: 'p2', cardId: magic, payment: s.players.p2.reserve.slice(0, cost), timing: 'flash' });
    s = option(s, 'ทำลายสปิริต/อัลติเมทคอสต์ไม่เกิน 3');
    s = choose(s, biy);
    expect(s.choice?.kind === 'option' && s.choice.options.some((o) => o.includes('สุ่มทิ้ง'))).toBe(false);
    s = settle(s);
    expect(s.players.p1.field).not.toContain(biy);
  });

  it('ลูลุยเอะ-โกเล็ม Lv4: เจ็มของสปิริต [ร่างประกอบ] ของเรา = สีเดิม 2 เม็ด', () => {
    const s = setup();
    const biy = put(s, 'p1', no('บิยาคี'), 1);
    expect(symbolOverrideOf(s, db, biy)).toBe(null);
    put(s, 'p1', no('ลูลุยเอะ-โกเล็ม'), 3); // Lv4
    expect(symbolOverrideOf(s, db, biy)).toMatchObject({ color: 'blue', count: 2 });
  });

  it('กระบองกระดูกมังกร คาโนปุส [รวมร่าง]: โจมตี = ผู้รวมร่างเป็นเลเวลสูงสุดจนจบการต่อสู้', () => {
    let s = setup();
    s.phase = 'main';
    const host = put(s, 'p1', no('บิยาคี'), 1); // Lv1 (Lv2 ต้องใช้คอร์ 4)
    brave(s, host, no('กระบองกระดูกมังกร คาโนปุส'));
    expect(cardLevel(s, db, host)).toBe(1);
    s = toAttack(s);
    s = settle(attack(s, host));
    expect(cardLevel(s, db, host)).toBe(2);
  });

  it('คาโนปุส + ลีฟ-ซีดรา Lv4: โจมตีแล้วกลายเป็น Lv5 = [Lv5] "เมื่อโจมตี: คู่แข่งใช้เมจิคไม่ได้" ทำงานด้วย (คำตอบบันได · รายงานผู้เล่น 86.0.0)', () => {
    let s = setup();
    s.phase = 'main';
    const leaf = put(s, 'p1', no('อัลติเมท ลีฟ-ซีดรา'), 2); // Lv4
    brave(s, leaf, no('กระบองกระดูกมังกร คาโนปุส'));
    expect(cardLevel(s, db, leaf)).toBe(4);
    s = toAttack(s);
    s = settle(attack(s, leaf));
    expect(cardLevel(s, db, leaf)).toBe(5);
    expect(magicBanned(s, 'p2', db, db.get(no('อัลติเมทอีเรเซอร์')))).toBeTruthy();
    // U Trigger (Lv3–5) ทำงานครั้งเดียว ไม่ซ้ำตอนขึ้น Lv5
    expect(s.log.filter((e) => e.type === 'uTrigger' && e.cardId === leaf).length).toBeLessThanOrEqual(1);
  });

  it('อบิสชาร์ค: เอฟเฟกต์ Flash บนสนามกดใช้ในเมนสเต็ปของเราได้ (เหมือนเมจิค [Flash] · รายงานผู้เล่น 86.0.1) แต่ไม่ใช่เมนสเต็ปของคู่แข่ง', () => {
    let s = setup();
    s.phase = 'main';
    const shark = put(s, 'p1', no('สัตว์ทะเลต่างภพ อบิสชาร์ค'), 1);
    const target = put(s, 'p2', DARIU, 1); // คอสต์ 1
    expect(activatableOptions(s, db, 'p1', shark).length).toBe(1);
    s = settle(act(s, { type: 'activate', player: 'p1', cardId: shark, source: 0 }), [target]);
    expect(s.cards[shark]!.state).toBe('exhausted');
    expect(s.players.p2.trashCards).toContain(target);
    expect(s.phase).toBe('main');
    // เมนสเต็ปของคู่แข่ง: ใช้ไม่ได้
    const t = setup();
    t.phase = 'main';
    const s2 = put(t, 'p2', no('สัตว์ทะเลต่างภพ อบิสชาร์ค'), 1);
    expect(activatableOptions(t, db, 'p2', s2).length).toBe(0);
  });

  it('ลีฟ-ซีดรา Lv4 ไม่มีคาโนปุส: เอฟเฟกต์ Lv5 ไม่ทำงาน', () => {
    let s = setup();
    s.phase = 'main';
    const leaf = put(s, 'p1', no('อัลติเมท ลีฟ-ซีดรา'), 2); // Lv4
    s = toAttack(s);
    s = settle(attack(s, leaf));
    expect(magicBanned(s, 'p2', db, db.get(no('อัลติเมทอีเรเซอร์')))).toBeFalsy();
  });

  it('ลีฟ-ซีดรา Lv5 (Q&A ทางการ Q19423): โจมตี = คู่แข่งใช้ Trigger Counter ที่เป็นเมจิคตอบ U Trigger ไม่ได้ แม้ให้ U Trigger ทำงานก่อน', () => {
    let s = setup();
    s.phase = 'main';
    const leaf = put(s, 'p1', no('อัลติเมท ลีฟ-ซีดรา'), 9); // Lv5
    const counter = card(s, 'p2', no('อัลติเมทอีเรเซอร์'), 'hand');
    expect(magicBanned(s, 'p2', db, db.get(no('อัลติเมทอีเรเซอร์')))).toBeFalsy();
    s = attack(toAttack(s), leaf);
    // ระหว่างที่ประกาศโจมตี (ก่อนเอฟเฟกต์ใดทำงาน) ก็ห้ามแล้ว
    expect(magicBanned(s, 'p2', db, db.get(no('อัลติเมทอีเรเซอร์')))).toBeTruthy();
    s = settle(s);
    expect(s.players.p2.hand).toContain(counter);
    expect(s.log.some((e) => e.type === 'magicUsed' && e.cardId === counter)).toBe(false);
  });

  it('โจรสลัดอสนี คิด: ตัวกรองอัลติเมทคอสต์สูงสุดของคู่แข่ง', () => {
    const s = setup();
    const big = put(s, 'p2', FORMULAR, 3); // คอสต์ 8
    const small = put(s, 'p2', SWORDWING, 3); // คอสต์ 3
    expect(matchesFilter(s, db, big, { types: ['ultimate'], highestCost: true })).toBe(true);
    expect(matchesFilter(s, db, small, { types: ['ultimate'], highestCost: true })).toBe(false);
  });

  it('กรีดธันเดอร์ (Flash): ทำลายสปิริตของคู่แข่งคอสต์รวมไม่เกิน 5', () => {
    let s = setup();
    s.phase = 'main';
    const a = put(s, 'p2', no('บิยาคี'), 1); // 3
    const b = put(s, 'p2', no('อุบาตะแมน'), 1); // 2
    const c = put(s, 'p2', DARIU, 1); // 1
    const m = card(s, 'p1', no('กรีดธันเดอร์'), 'hand');
    const cost = payableCost(s, db, 'p1', db.get(no('กรีดธันเดอร์')));
    s = act(s, { type: 'useMagic', player: 'p1', cardId: m, payment: s.players.p1.reserve.slice(0, cost), timing: 'flash' });
    s = s.choice?.kind === 'multiCard' ? choose(s, { cards: [a, b] } as never) : settle(s, [a, b]);
    s = settle(s);
    const left = [a, b, c].filter((id) => s.players.p2.field.includes(id));
    const total = [a, b, c].filter((id) => !left.includes(id)).reduce((n, id) => n + db.get(s.cards[id]!.cardNo).cost, 0);
    expect(total).toBeLessThanOrEqual(5);
    expect(left.length).toBeLessThan(3);
  });
});

describe('รายงานผู้เล่น 86.0.1', () => {
  it('อพอลโลดราก้อน + เลโอเบรฟ: เลือกโจมตีไปที่สปิริตคู่แข่ง (ตัวนั้นป้องกัน = เสื่อมสภาพ) → ผู้รวมร่างฟื้นสภาพ', () => {
    let s = setup();
    s.phase = 'main';
    const apollo = put(s, 'p1', no('เทพอัศวินมังกรแสง ซาจิตโต้-อพอลโลดราก้อน'), 1); // Lv1
    brave(s, apollo, no('เกราะดาวสิงห์ เลโอเบรฟ'));
    const target = put(s, 'p2', DARIU, 1); // Lv1
    s = attack(toAttack(s), apollo);
    for (let i = 0; i < 6 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'option') s = choose(s, Math.max(0, c.options.findIndex((o) => o.startsWith('เลือกโจมตี'))));
      else if (c.kind === 'card') s = choose(s, target);
      else break;
    }
    expect(s.battle?.blockers).toContain(target);
    expect(s.cards[target]!.state).toBe('exhausted');
    s = settle(s);
    expect(s.cards[apollo]!.state).toBe('refresh');
  });
});

describe('รายงานผู้เล่น 86.0.0: No.38 เลิฟพรินเซส', () => {
  /** p2 มีทไวไลท์โกธิคสเตอ (แทนการจั่ว: นำเพลงขึ้นมือ) + เพลงในแทรช · p1 มี No.38 Lv2 (โซลคอร์?) → เข้าดรอว์สเต็ปของ p2 */
  function run(withSoul: boolean) {
    let s = setup();
    s.phase = 'main';
    const no38 = put(s, 'p1', no('No.38 เลิฟพรินเซส'), 2);
    if (withSoul) s.cores[s.cards[no38]!.cores[0]!]!.isSoul = true;
    put(s, 'p2', no('ทไวไลท์โกธิคสเตอแห่งคนึงหายามราตรี'), 0);
    card(s, 'p2', no('ฮีลลิ่งเมโลดี้'), 'trashCards');
    s = act(toAttack(s), { type: 'endAttackStep', player: 'p1' });
    for (let i = 0; i < 6 && s.choice && s.choice.player !== 'p2'; i++) s = choose(s, 0);
    return s;
  }
  it('No.38 มีโซลคอร์: เน็กซัสคู่แข่งที่ไม่มี "No." สูญเสียเอฟเฟกต์ → ทไวไลท์โกธิคสเตอไม่ถามแทนการจั่ว', () => {
    const s = run(true);
    const c = s.choice;
    expect(c && c.kind === 'option' && c.options.some((o) => o.startsWith('แทนการจั่ว'))).toBeFalsy();
  });
  it('No.38 ไม่มีโซลคอร์: ทไวไลท์โกธิคสเตอทำงานตามปกติ', () => {
    const s = run(false);
    const c = s.choice;
    expect(c?.kind === 'option' && c.options.some((o) => o.startsWith('แทนการจั่ว'))).toBe(true);
  });
});

describe('BS04 (BS31) บรรทัดที่เคยรอ "ยังไม่มีอัลติเมทในเกม"', () => {
  it('No.1 นอร์ธซีโรด Lv2 + โซลคอร์: ไลฟ์ไม่ได้รับความเสียหายจากอัลติเมท BP ไม่เกิน 20000 ของคู่แข่ง (เกินนั้น = เสียตามปกติ)', () => {
    const run = (cores: number) => {
      let s = setup();
      s.phase = 'main';
      const north = put(s, 'p2', no('No.1 นอร์ธซีโรด'), 2);
      s.cores[s.cards[north]!.cores[0]!]!.isSoul = true;
      const ult = put(s, 'p1', no('อัลติเมท ลีน'), cores); // 1 คอร์ = BP 11000 · 4 คอร์ = BP 21000
      const life = s.players.p2.life.length;
      s = settle(attack(toAttack(s), ult));
      s = passFlash(s);
      s = settle(act(s, { type: 'noBlock', player: 'p2' }));
      return life - s.players.p2.life.length;
    };
    expect(run(1)).toBe(0);
    expect(run(4)).toBeGreaterThan(0);
  });

  it('ขุนพลเครื่องกล เกียวเทน Lv2: เมื่อเริ่มแอทแท็คสเต็ปของคู่แข่ง ระบุอัลติเมทคู่แข่ง → ในเทิร์นนี้โจมตีไม่ได้', () => {
    let s = setup();
    s.phase = 'main';
    put(s, 'p2', no('ขุนพลเครื่องกล เกียวเทน'), 4);
    const ult = put(s, 'p1', no('อัลติเมท ลีน'), 1);
    s = toAttack(s);
    expect(s.choice?.player).toBe('p2');
    s = settle(s, [ult]);
    expect(canAttackWith(s, db, ult)).toBe(false);
  });
});

describe('BS05 (BS32) พยัคฆ์ควันม่วง', () => {
  it('ถูก U Trigger ของคู่แข่งทิ้งลงแทรช = อัญเชิญไม่จ่ายคอสต์ได้ (เดิมรองรับแค่เอฟเฟกต์ทิ้งเด็ค)', () => {
    let s = setup();
    s.phase = 'main';
    const ult = put(s, 'p1', no('อัลติเมท ลีน'), 1);
    const tiger = top(s, 'p2', no('พยัคฆ์ควันม่วง'));
    s = attack(toAttack(s), ult);
    for (let i = 0; i < 8 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'option') {
        const k = c.options.findIndex((o) => o.startsWith('อัญเชิญพยัคฆ์ควันม่วง'));
        s = choose(s, k >= 0 ? k : 0);
      } else s = settle(s);
    }
    expect(s.players.p2.field).toContain(tiger);
  });
});

describe('BS11 (BSC22) มังกรป้อมปราการ กีก้า', () => {
  it('Lv2 โจมตี: ย้ายโซลคอร์จากรีเสิร์ฟไปวางบนเน็กซัสของเราได้', () => {
    let s = setup();
    s.phase = 'main';
    const giga = put(s, 'p1', no('มังกรป้อมปราการ กีก้า'), 4);
    const nexus = put(s, 'p1', no('No.38 เลิฟพรินเซส'), 0);
    const soul = Object.values(s.cores).find((c) => c.owner === 'p1' && c.isSoul)!.id;
    if (!s.players.p1.reserve.includes(soul)) {
      for (const id of s.players.p1.field) s.cards[id]!.cores = s.cards[id]!.cores.filter((c) => c !== soul);
      s.players.p1.reserve.push(soul);
    }
    s = attack(toAttack(s), giga);
    for (let i = 0; i < 6 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'option') s = choose(s, Math.max(0, c.options.findIndex((o) => o.startsWith('ย้าย Soul Core จากรีเสิร์ฟ'))));
      else if (c.kind === 'card') s = choose(s, c.candidates.includes(nexus) ? nexus : c.candidates[0]!);
      else break;
    }
    expect(s.cards[nexus]!.cores).toContain(soul);
    expect(s.players.p1.reserve).not.toContain(soul);
  });
});

describe('การ์ดตกหล่นที่เพิ่ม (BSC22 ม่วง / P15 / BS32-CP)', () => {
  const summonFromHand = (s: GameState, name: string, place = 1, soul = false) => {
    const id = card(s, 'p1', no(name), 'hand');
    const cost = payableCost(s, db, 'p1', db.get(s.cards[id]!.cardNo), baseCost(s, db, id));
    const r = s.players.p1.reserve;
    const soulId = r.find((c) => s.cores[c]!.isSoul)!;
    const normal = r.filter((c) => c !== soulId);
    const payment = soul ? [soulId, ...normal.slice(0, cost - 1)] : normal.slice(0, cost);
    const placement = normal.filter((c) => !payment.includes(c)).slice(0, place);
    return { s: act(s, { type: 'summon', player: 'p1', cardId: id, payment, placement }), id };
  };

  it('ไบ-ไพธอน: โจมตี ส่งโซลคอร์ลงแทรช = จั่ว 2 ใบ', () => {
    let s = setup();
    s.phase = 'main';
    const bi = put(s, 'p1', no('ไบ-ไพธอน'), 1);
    s.cores[s.cards[bi]!.cores[0]!]!.isSoul = true;
    const hand = s.players.p1.hand.length;
    s = settle(attack(toAttack(s), bi));
    expect(s.players.p1.hand.length).toBe(hand + 2);
  });

  it('มังกรมายา เชย์รอน: อัญเชิญ = คอร์สปิริต/อัลติเมทคู่แข่งเหลือตัวละ 1 · Lv2 สปิริต [ภูตอสรพิษ] ไม่ถูกป้องกันโดยตัวที่มีคอร์ 1', () => {
    let s = setup();
    s.phase = 'main';
    const a = put(s, 'p2', DARIU, 3);
    const u = put(s, 'p2', no('อัลติเมท ลีน'), 3);
    let r = summonFromHand(s, 'มังกรมายา เชย์รอน', 3);
    s = settle(r.s);
    expect(s.cards[a]!.cores.length).toBe(1);
    expect(s.cards[u]!.cores.length).toBe(1);
    const bi = put(s, 'p1', no('ไบ-ไพธอน'), 1);
    s = toAttack(s);
    expect(blockersFor(s, db, 'p2').length).toBeGreaterThanOrEqual(0);
    s = settle(attack(s, bi));
    s = passFlash(s);
    expect(applyAction(s, { type: 'declareBlock', player: 'p2', blockerId: a }, db).ok).toBe(false);
    void r;
  });

  it('อัศวินวิญญาณ ไนท์ไรเดอร์: สปิริตม่วงของเราถูกคู่แข่งทำลาย = อัญเชิญจากมือไม่จ่ายคอสต์ได้', () => {
    let s = setup();
    s.phase = 'main';
    const knight = card(s, 'p1', no('อัศวินวิญญาณ ไนท์ไรเดอร์'), 'hand');
    const victim = put(s, 'p1', no('ไบ-ไพธอน'), 1);
    const killer = put(s, 'p2', no('อัลติเมท ลีน'), 3);
    s = attack(toAttack(s), victim);
    s = settle(s);
    s = passFlash(s);
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: killer });
    for (let i = 0; i < 8 && (s.choice || s.battle); i++) {
      const c = s.choice;
      if (c?.kind === 'option') s = choose(s, Math.max(0, c.options.findIndex((o) => o.startsWith('อัญเชิญ ไนท์ไรเดอร์'))));
      else if (c) s = settle(s);
      else s = passFlash(s);
    }
    expect(s.players.p1.trashCards).toContain(victim);
    expect(s.players.p1.field).toContain(knight);
  });

  it('เดดลี่บาลานซ์: คู่แข่งทำลายสปิริตตัวเอง 1 ตัว แล้วเราทำลายสปิริตของเรา 1 ตัว', () => {
    let s = setup();
    s.phase = 'main';
    const mine = put(s, 'p1', DARIU, 1);
    const theirs = put(s, 'p2', DARIU, 1);
    const magic = card(s, 'p1', no('เดดลี่บาลานซ์'), 'hand');
    const cost = payableCost(s, db, 'p1', db.get(s.cards[magic]!.cardNo), baseCost(s, db, magic));
    const normal = s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul);
    s = settle(act(s, { type: 'useMagic', player: 'p1', cardId: magic, payment: normal.slice(0, cost), timing: 'flash' }));
    expect(s.players.p2.trashCards).toContain(theirs);
    expect(s.players.p1.trashCards).toContain(mine);
  });

  it('เจ็ดขุนพลแดนปีศาจ เดสเปราโด: อัญเชิญ (จ่ายด้วยโซลคอร์) = คอร์ฝั่งคู่แข่งออกตัวละ 3 เม็ด ฝั่งเรา 1 เม็ด + คอร์จากวอยด์ต่อตัวที่สูญสลาย', () => {
    let s = setup();
    s.phase = 'main';
    const opp3 = put(s, 'p2', DARIU, 3);
    const opp5 = put(s, 'p2', DARIU, 5);
    const ally = put(s, 'p1', DARIU, 3);
    const r = summonFromHand(s, 'เจ็ดขุนพลแดนปีศาจ เดสเปราโด', 1, true);
    s = settle(r.s);
    expect(s.players.p2.trashCards).toContain(opp3); // 3 เม็ด → 0 = สูญสลาย
    expect(s.cards[opp5]!.cores.length).toBe(2);
    expect(s.cards[ally]!.cores.length).toBe(2);
    expect(s.cards[r.id]!.cores.length).toBe(2); // วาง 1 + วอยด์ 1 (opp3 สูญสลาย)
  });

  it('สมิงเกราะเขา ควาดรอน: จ่ายด้วยโซลคอร์ = ทำลายเบรฟของสปิริตรวมร่างคู่แข่ง · นักรบวิญญาณ ริวกะ: อัญเชิญ = นำการ์ด Soul Burst + [ผู้ปลุกกระตุ้น] ขึ้นมือ', () => {
    let s = setup();
    s.phase = 'main';
    const host = put(s, 'p2', no('ไบ-ไพธอน'), 1); // สปิริต (ข้อความ: เบรฟของสปิริตรวมร่าง)
    const br = brave(s, host, ARCTURUS);
    let r = summonFromHand(s, 'สมิงเกราะเขา ควาดรอน', 1, true);
    s = settle(r.s);
    expect(s.cards[host]!.braves).not.toContain(br);
    // ริวกะ
    let t = setup();
    t.phase = 'main';
    const sb = top(t, 'p1', no('นักรบวิญญาณ ริวกะ'));
    const kid = top(t, 'p1', no('ผู้ใช้ศาสตร์มายา ชิมอน')); // [ผู้ปลุกกระตุ้น]? ถ้าไม่ใช่ = ได้แค่ใบ Soul Burst
    r = summonFromHand(t, 'นักรบวิญญาณ ริวกะ', 1);
    t = settle(r.s, [sb, kid]);
    expect(t.players.p1.hand).toContain(sb);
  });
});

describe('BSC22 รีเทิร์นดรอว์', () => {
  it('ในแทรช: เริ่มแอทแท็คสเต็ปของเรา = กลับขึ้นมือ (ใบเดียวต่อเทิร์น)', () => {
    let s = setup();
    s.phase = 'main';
    const a = card(s, 'p1', no('รีเทิร์นดรอว์'), 'trashCards');
    const b = card(s, 'p1', no('รีเทิร์นดรอว์'), 'trashCards');
    s = settle(toAttack(s));
    const back = [a, b].filter((id) => s.players.p1.hand.includes(id));
    expect(back.length).toBe(1);
  });
});

describe('BSC22 อัศวินวิญญาณ ไนท์ไรเดอร์ Lv2', () => {
  it('โจมตี: ทำลายสปิริตของคู่แข่งในรูปแบบเสื่อมสภาพ (เลือกของเราไม่ได้) → ไม่ถูกป้องกันโดยสปิริตของคู่แข่ง', () => {
    let s = setup();
    s.phase = 'main';
    const nr = put(s, 'p1', no('อัศวินวิญญาณ ไนท์ไรเดอร์'), 3);
    const myTired = put(s, 'p1', DARIU, 1, 'exhausted');
    const oppTired = put(s, 'p2', DARIU, 1, 'exhausted');
    const oppBlocker = put(s, 'p2', DARIU, 1);
    s = attack(toAttack(s), nr);
    for (let i = 0; i < 6 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'option') s = choose(s, Math.max(0, c.options.findIndex((o) => o.startsWith('ทำลายสปิริตของคู่แข่ง'))));
      else if (c.kind === 'card') {
        expect(c.candidates).not.toContain(myTired);
        s = choose(s, oppTired);
      } else break;
    }
    expect(s.players.p2.trashCards).toContain(oppTired);
    expect(s.players.p1.field).toContain(myTired);
    s = passFlash(s);
    expect(applyAction(s, { type: 'declareBlock', player: 'p2', blockerId: oppBlocker }, db).ok).toBe(false);
  });
});

describe('การ์ดตกหล่น รอบ 2 (BS32/33/34-CP · P15 02–11)', () => {
  const summonFromHand = (s: GameState, name: string, place = 1, soul = false) => {
    const id = card(s, 'p1', no(name), 'hand');
    const cost = payableCost(s, db, 'p1', db.get(s.cards[id]!.cardNo), baseCost(s, db, id));
    const r = s.players.p1.reserve;
    const soulId = r.find((c) => s.cores[c]!.isSoul)!;
    const normal = r.filter((c) => c !== soulId);
    const payment = soul ? [soulId, ...normal.slice(0, cost - 1)] : normal.slice(0, cost);
    const placement = normal.filter((c) => !payment.includes(c)).slice(0, place);
    return { s: act(s, { type: 'summon', player: 'p1', cardId: id, payment, placement }), id };
  };
  /** เดินเกมจนไม่มีอะไรค้าง: ตัวเลือกที่ขึ้นต้นด้วย prefer ก่อน ไม่งั้นตัวที่ขึ้นต้นด้วย "ไม่" */
  const run = (s: GameState, prefer: string[] = [], blocks: Record<string, string[]> = {}) => {
    for (let i = 0; i < 40; i++) {
      const c = s.choice;
      if (c?.kind === 'option') {
        const p = c.options.findIndex((o) => prefer.some((x) => o.startsWith(x)));
        const no_ = c.options.findIndex((o) => o.startsWith('ไม่'));
        s = choose(s, p >= 0 ? p : no_ >= 0 ? no_ : 0);
      } else if (c) s = settle(s);
      else if (s.battle?.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
      else if (s.battle?.step === 'declareBlock' && blocks[s.battle.attackerId]?.length) {
        const b = blocks[s.battle.attackerId]!.shift()!;
        s = act(s, { type: 'declareBlock', player: 'p2', blockerId: b });
      } else if (s.battle?.step === 'declareBlock') {
        const r = applyAction(s, { type: 'declareBlock', player: 'p2', blockerId: null as never }, db);
        if (!r.ok) break;
        s = r.state;
      } else break;
    }
    return s;
  };

  it('ขุนพลกระตุ้น (BS34-XCP01 อิซานะ): อัญเชิญจ่ายโซลคอร์ = สั่งใช้โซลเบิร์สสีแดงทันที แล้วจั่ว 1 ใบ', () => {
    let s = setup();
    s.phase = 'main';
    const b = card(s, 'p1', no('กระสุนปราณแสงคู่'), 'hand');
    s.players.p1.hand.pop();
    s.players.p1.burst = b;
    const hand = s.players.p1.hand.length;
    const r = summonFromHand(s, 'ผู้ปลุกกระตุ้นเพลิงระเบิด อิซานะ', 1, true);
    s = run(r.s);
    expect(s.players.p1.burst).toBeFalsy();
    expect(s.players.p1.hand.length).toBe(hand + 3); // เบิร์ส จั่ว 2 + Catalyze จั่ว 1
  });

  it('ราชันน้ำแข็ง มิบร็อค-บารากัน Lv2: เริ่มแอทแท็คสเต็ปคู่แข่ง นำสปิริตเรา (คอสต์ 3) ขึ้นมือ = นำสปิริตคู่แข่งคอสต์รวมไม่เกิน 3 ขึ้นมือ', () => {
    let s = setup();
    const mib = put(s, 'p1', no('ราชันน้ำแข็ง มิบร็อค-บารากัน'), 3);
    const bi = put(s, 'p1', no('ไบ-ไพธอน'), 1); // คอสต์ 3
    const opp = [put(s, 'p2', DARIU, 1), put(s, 'p2', DARIU, 1), put(s, 'p2', DARIU, 1), put(s, 'p2', DARIU, 1)];
    s.turnPlayer = 'p2';
    s.phase = 'main';
    s = act(s, { type: 'endMain', player: 'p2' });
    s = option(s, 'นำสปิริตของเรา 1 ตัวกลับขึ้นมือ');
    s = choose(s, bi);
    expect(s.choice?.kind).toBe('multiCard');
    s = choose(s, { cards: opp.slice(0, 3) } as never);
    s = settle(s);
    expect(s.players.p1.hand).toContain(bi);
    expect(s.players.p1.field).toContain(mib);
    expect(opp.filter((id) => s.players.p2.hand.includes(id)).length).toBe(3);
  });

  it('มิบร็อค-บารากัน: ตัวที่นำกลับขึ้นมือมีเบรฟรวมร่าง = ขอบเขตรวมคอสต์เบรฟด้วย (3 + 2 = 5)', () => {
    let s = setup();
    put(s, 'p1', no('ราชันน้ำแข็ง มิบร็อค-บารากัน'), 3);
    const bi = put(s, 'p1', no('ไบ-ไพธอน'), 2); // คอสต์ 3
    brave(s, bi, ARCTURUS); // คอสต์ 2
    const opp = Array.from({ length: 6 }, () => put(s, 'p2', DARIU, 1));
    s.turnPlayer = 'p2';
    s.phase = 'main';
    s = act(s, { type: 'endMain', player: 'p2' });
    s = option(s, 'นำสปิริตของเรา 1 ตัวกลับขึ้นมือ');
    s = choose(s, bi);
    for (let i = 0; i < 6 && s.choice?.kind !== 'multiCard'; i++) s = settle(s);
    const c = s.choice!;
    expect(c.kind === 'multiCard' && c.budget?.max).toBe(5);
    s = choose(s, { cards: opp.slice(0, 5) } as never);
    s = settle(s);
    expect(opp.filter((id) => s.players.p2.hand.includes(id)).length).toBe(5);
  });

  it('สมิงกลไก โครพาร์ด Lv2: แอทแท็คสเต็ปคู่แข่ง [สมิงจักรกล] ชนะสปิริต = ไลฟ์คู่แข่ง -1 · ชนะอัลติเมท = ไม่เกิด', () => {
    const fight = (attackerNo: string, cores: number) => {
      let s = setup();
      const kp = put(s, 'p1', no('สมิงกลไก โครพาร์ด'), 3);
      s.cards[kp]!.turnBp = 30000;
      const atk = put(s, 'p2', attackerNo, cores);
      s.turnPlayer = 'p2';
      s.phase = 'main';
      s = act(s, { type: 'endMain', player: 'p2' });
      s = settle(s);
      s = act(s, { type: 'declareAttack', player: 'p2', attackerId: atk });
      for (let i = 0; i < 20; i++) {
        if (s.choice) s = settle(s);
        else if (s.battle?.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
        else if (s.battle?.step === 'declareBlock') s = act(s, { type: 'declareBlock', player: 'p1', blockerId: kp });
        else break;
      }
      expect(s.players.p2.trashCards).toContain(atk);
      return s.players.p2.life.length;
    };
    const life = setup().players.p2.life.length;
    expect(fight(DARIU, 1)).toBe(life - 1);
    expect(fight(SWORDWING, 1)).toBe(life);
  });

  it('นางฟ้าปืนใหญ่ คาน่อน (REVIVAL): ลิมิตในเด็คนับรวมกับใบเดิม (กฎทางการ: 同名カードとして扱う)', () => {
    const base = Array.from({ length: 40 }, () => ({ cardNo: DARIU, count: 1 }));
    const mix = (a: number, b: number) => [...base, { cardNo: no('นางฟ้าปืนใหญ่ คาน่อน'), count: a }, { cardNo: no('นางฟ้าปืนใหญ่ คาน่อน (REVIVAL)'), count: b }];
    const err = (a: number, b: number) =>
      validateDeck(mix(a, b), db)
        .errors.filter((e) => 'name' in e && e.name === 'นางฟ้าปืนใหญ่ คาน่อน')
        .map((e) => e.code);
    expect(err(2, 1)).not.toContain('TOO_MANY_COPIES');
    expect(err(2, 2)).toContain('TOO_MANY_COPIES');
    expect(err(0, 3)).not.toContain('TOO_MANY_COPIES');
    // ข้อมูลเดิม ต่างกันแค่ Soul Burst
    const rev = db.get(no('นางฟ้าปืนใหญ่ คาน่อน (REVIVAL)')).abilities.find((a) => a.kind === 'burst');
    expect(rev && rev.kind === 'burst' && rev.soul).toBe(true);
  });

  it('มังกรเซ็นโงคุ โซลดราก้อน-เมทสึ Lv2: Consecutive Blade ทำลายผู้ป้องกันจากการเทียบ BP = คอร์ไปวอยด์ (ไม่กลับรีเสิร์ฟ)', () => {
    let s = setup();
    s.phase = 'main';
    const sd = put(s, 'p1', no('มังกรเซ็นโงคุ โซลดราก้อน-เมทสึ'), 3);
    s.cores[s.cards[sd]!.cores[0]!]!.isSoul = true;
    const a = put(s, 'p2', DARIU, 2);
    const b = put(s, 'p2', DARIU, 2);
    const reserve = s.players.p2.reserve.length;
    s = attack(toAttack(s), sd);
    s = run(s, ['ส่ง Soul Core ลงแทรช'], { [sd]: [a, b] });
    expect(s.players.p2.trashCards).toEqual(expect.arrayContaining([a, b]));
    expect(s.players.p2.reserve.length).toBe(reserve);
  });

  it('ขุนศึกคืนชีพ (เบิร์ส): สปิริต [มังกรยุทธ์] ของเราถูกทำลายโดยคู่แข่ง = อัญเชิญตัวนั้นจากแทรชกลับมา', () => {
    let s = setup();
    s.phase = 'main';
    const hok = put(s, 'p1', no('มังกรฟ้าทมิฬ โฮคุชินดราก้อน'), 1);
    const killer = put(s, 'p2', no('อัลติเมท ลีน'), 3);
    const b = card(s, 'p1', no('ขุนศึกคืนชีพ'), 'hand');
    s.players.p1.hand.pop();
    s.players.p1.burst = b;
    s = attack(toAttack(s), hok);
    s = run(s, ['เปิด', 'ใช้ Burst', 'สั่งใช้'], { [hok]: [killer] });
    expect(s.players.p1.field).toContain(hok);
    expect(s.players.p1.trashCards).toContain(b);
  });

  it('ฤดูร้อน แตงโม และนักเล่นกล: ถูกคู่แข่งทำลายขณะมีโซลคอร์ = นำเมจิค 2 ใบจากแทรชขึ้นมือ', () => {
    let s = setup();
    s.phase = 'main';
    const tr = put(s, 'p1', no('ฤดูร้อน แตงโม และนักเล่นกล'), 1);
    s.cores[s.cards[tr]!.cores[0]!]!.isSoul = true;
    const m1 = card(s, 'p1', no('เดดลี่บาลานซ์'), 'trashCards');
    const m2 = card(s, 'p1', no('กระสุนปราณแสงคู่'), 'trashCards');
    const killer = put(s, 'p2', no('อัลติเมท ลีน'), 3);
    s = attack(toAttack(s), tr);
    s = run(s, [], { [tr]: [killer] });
    expect(s.players.p1.trashCards).toContain(tr);
    expect(s.players.p1.hand).toEqual(expect.arrayContaining([m1, m2]));
  });

  it('เทพราชาคลื่นขาว Lv2: โจมตี = ทำลายสปิริตคู่แข่งคอสต์ไม่เกิน 5 · กวางควันม่วง: ในแทรชคอสต์ 1', () => {
    let s = setup();
    s.phase = 'main';
    const w = put(s, 'p1', no('เทพราชาคลื่นขาว'), 4);
    const t = put(s, 'p2', no('ผู้ปลุกกระตุ้นเพลิงระเบิด อิซานะ'), 1); // คอสต์ 5
    s = attack(toAttack(s), w);
    s = settle(s, [t]);
    expect(s.players.p2.trashCards).toContain(t);
    const deer = card(s, 'p1', no('กวางควันม่วง'), 'trashCards');
    expect(baseCost(s, db, deer)).toBe(1);
  });
});

describe('การ์ดตกหล่น รอบ 3 (P15 12–25 · PX15)', () => {
  const summonFromHand = (s: GameState, name: string, place = 1, soul = false) => {
    const id = card(s, 'p1', no(name), 'hand');
    const cost = payableCost(s, db, 'p1', db.get(s.cards[id]!.cardNo), baseCost(s, db, id));
    const r = s.players.p1.reserve;
    const soulId = r.find((c) => s.cores[c]!.isSoul)!;
    const normal = r.filter((c) => c !== soulId);
    const payment = soul ? [soulId, ...normal.slice(0, cost - 1)] : normal.slice(0, cost);
    const placement = normal.filter((c) => !payment.includes(c)).slice(0, place);
    return { s: act(s, { type: 'summon', player: 'p1', cardId: id, payment, placement }), id };
  };
  const useMagic = (s: GameState, name: string, payment?: string[]) => {
    const id = card(s, 'p1', no(name), 'hand');
    const cost = payableCost(s, db, 'p1', db.get(s.cards[id]!.cardNo), baseCost(s, db, id));
    const normal = s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul);
    return act(s, { type: 'useMagic', player: 'p1', cardId: id, payment: payment ?? normal.slice(0, cost), timing: 'flash' });
  };

  it('ฮาโลวีน ฟูริน (ใช้เป็นเมจิค): สลับคอร์ทั้งหมดของสปิริตคู่แข่ง 2 ตัว', () => {
    let s = setup();
    s.phase = 'main';
    const a = put(s, 'p2', DARIU, 1);
    const b = put(s, 'p2', DARIU, 4);
    s = useMagic(s, 'ฮาโลวีน ฟูริน');
    s = choose(s, a);
    s = choose(s, b);
    s = settle(s);
    expect(s.cards[a]!.cores.length).toBe(4);
    expect(s.cards[b]!.cores.length).toBe(1);
  });

  it('สปิริตซานต้า: ส่งโซลคอร์ลงแทรช = ทั้งสองฝ่ายเปิดใบบนสุด การ์ดสปิริตอัญเชิญไม่จ่ายคอสต์ได้ (คู่แข่งก่อน)', () => {
    let s = setup();
    s.phase = 'main';
    const santa = put(s, 'p1', no('สปิริตซานต้า'), 2);
    s.cores[s.cards[santa]!.cores[0]!]!.isSoul = true;
    const f1 = s.players.p1.field.length;
    const f2 = s.players.p2.field.length;
    s = attack(toAttack(s), santa);
    s = option(s, 'ส่ง Soul Core ลงแทรช');
    for (let i = 0; i < 6 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'multiSummon') s = choose(s, { summons: [{ cardId: c.candidates[0]!, cores: s.players[c.player].reserve.filter((x) => !s.cores[x]!.isSoul).slice(0, 1) }] } as never);
      else s = settle(s);
    }
    expect(s.players.p2.field.length).toBe(f2 + 1);
    expect(s.players.p1.field.length).toBe(f1 + 1);
  });

  it('ซีคเวิร์ม-โนวา: ส่งคอร์ทั้งหมดของสปิริต "ซีคเวิร์ม" ลงแทรช = ไลฟ์เป็น 5', () => {
    let s = setup();
    s.phase = 'main';
    const sieg = put(s, 'p1', no('เซ็นโงคุ ซีคเวิร์ม'), 3);
    s.players.p1.trashCores.push(...s.players.p1.life.splice(0, 3));
    expect(s.players.p1.life.length).toBe(2);
    const r = summonFromHand(s, 'สุดยอดมังกรเซ็นโงคุ ซีค-วูม-โน-ว่า', 1);
    s = option(r.s, 'ส่งคอร์ทั้งหมดของสปิริต "ซีคเวิร์ม"');
    s = settle(s, [sieg]);
    expect(s.players.p1.trashCards).toContain(sieg);
    expect(s.players.p1.life.length).toBe(5);
  });

  it('นางกำนัล มิคาฟาร์: ใช้เมจิคโดยจ่ายคอสต์ทั้งหมดด้วยโซลคอร์ 1 เม็ด · ไม่มีมิคาฟาร์ = จ่ายแบบนั้นไม่ได้', () => {
    let s = setup();
    s.phase = 'main';
    const soul = s.players.p1.reserve.find((c) => s.cores[c]!.isSoul)!;
    const t = structuredClone(s);
    const id = card(t, 'p1', no('เดดลี่บาลานซ์'), 'hand');
    expect(applyAction(t, { type: 'useMagic', player: 'p1', cardId: id, payment: [soul], timing: 'flash' }, db).ok).toBe(false);
    put(s, 'p1', no('นางกำนัล มิคาฟาร์'), 1);
    put(s, 'p2', DARIU, 1);
    put(s, 'p1', DARIU, 1);
    const normal = s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul).length;
    s = settle(useMagic(s, 'เดดลี่บาลานซ์', [soul]));
    expect(s.players.p1.trashCores).toContain(soul);
    expect(s.players.p1.reserve.length).toBe(normal + 1); // + คอร์ของสปิริตเราที่เดดลี่บาลานซ์ทำลาย
  });

  it('จักรพรรดิเขี้ยวปลอม เกลเบโรด [รวมร่าง]: ส่งคอร์ไลฟ์ 1 เม็ดลงแทรช = ผู้รวมร่างฟื้นสภาพ (เบิร์สของเราไม่เปิด)', () => {
    let s = setup();
    s.phase = 'main';
    const host = put(s, 'p1', no('ผู้ปลุกกระตุ้นเพลิงระเบิด อิซานะ'), 1); // คอสต์ 5
    brave(s, host, no('จักรพรรดิเขี้ยวปลอม เกลเบโรด'));
    const b = card(s, 'p1', no('ราชันน้ำแข็ง มิบร็อค-บารากัน'), 'hand'); // Soul Burst หลังจากเราเสียไลฟ์
    s.players.p1.hand.pop();
    s.players.p1.burst = b;
    const life = s.players.p1.life.length;
    s = attack(toAttack(s), host);
    s = option(s, 'ส่งคอร์ไลฟ์ของเรา 1 เม็ดลงแทรช');
    expect(s.players.p1.life.length).toBe(life - 1);
    expect(s.cards[host]!.state).toBe('refresh');
    expect(s.players.p1.burst).toBe(b);
  });

  it('จักรพรรดิเซ็นโงคุ อเล็กซานเดอร์ Lv2: Assault เสื่อมสภาพเน็กซัสที่มีโซลคอร์ = คู่แข่งต้องส่งคอร์รีเสิร์ฟ 3 เม็ดลงแทรชถึงจะป้องกันได้', () => {
    const run = (soul: boolean) => {
      let s = setup();
      s.phase = 'main';
      const alex = put(s, 'p1', no('จักรพรรดิเซ็นโงคุ อเล็กซานเดอร์'), 2);
      const nx = put(s, 'p1', db.all().find((c) => c.type === 'nexus' && c.name === 'หุบเหวร้อยปราชญ์')!.cardNo, 1);
      if (soul) s.cores[s.cards[nx]!.cores[0]!]!.isSoul = true;
      s = attack(toAttack(s), alex);
      s = option(s, '[Assault: 4]');
      s = settle(s);
      expect(s.cards[alex]!.state).toBe('refresh');
      return s.battle?.blockTax?.reserveToTrash;
    };
    expect(run(true)).toBe(3);
    expect(run(false)).toBeUndefined();
  });

  it('ราชามังกรสิงห์ ลีออน-ฮาวล์: อัญเชิญ = ทำลายสปิริต BP ไม่เกิน 8000 ทั้งสองฝ่าย จั่วตามจำนวน · มินีส์: ต่อมินีส์ 1 ตัว สปิริตเราทั้งหมด BP+1000', () => {
    let s = setup();
    s.phase = 'main';
    const mine = put(s, 'p1', DARIU, 1);
    const o1 = put(s, 'p2', DARIU, 1);
    const o2 = put(s, 'p2', DARIU, 1);
    const hand = s.players.p1.hand.length;
    const r = summonFromHand(s, 'ราชามังกรสิงห์ ลีออน-ฮาวล์', 1);
    s = settle(r.s);
    expect(s.players.p1.trashCards).toContain(mine);
    expect(s.players.p2.trashCards).toEqual(expect.arrayContaining([o1, o2]));
    expect(s.players.p1.field).toContain(r.id);
    expect(s.players.p1.hand.length).toBe(hand + 3);
    let t = setup();
    const m1 = put(t, 'p1', no('มินีส์ งานกีฬาสี'), 1);
    put(t, 'p1', no('มินีส์ งานกีฬาสี'), 1);
    const d = put(t, 'p1', DARIU, 1);
    // แต่ละใบให้ +1000 ต่อมินีส์ 1 ตัว: 2 ใบ = ใบละ +2000 รวม +4000 (เอฟเฟกต์ซ้อนกัน)
    expect(currentBp(t, db, d)).toBe(3000 + 4000);
    expect(currentBp(t, db, m1)).toBe(2000 + 4000);
  });
});

describe('การ์ดตกหล่น P15 ที่ตามเก็บ (X13 / X15 / X21)', () => {
  it('อันทาร์ค ใบหน้าที่แท้จริง: สปิริต [นักวิจัย] ของเรา BP+5000 · Soul Drive = เปิด 20 ใบ อัญเชิญ [นักวิจัย] ไม่จ่ายคอสต์', () => {
    let s = setup();
    s.phase = 'main';
    const ant = put(s, 'p1', no('อันทาร์ค ใบหน้าที่แท้จริง'), 2);
    s.cores[s.cards[ant]!.cores[0]!]!.isSoul = true;
    const res = put(s, 'p1', no('นักวิจัย ฟลิก'), 1);
    const bp = db.get(no('นักวิจัย ฟลิก')).levels[0]!.bp ?? 0;
    expect(currentBp(s, db, res)).toBe(bp + 5000);
    const r1 = top(s, 'p1', no('นักวิจัย นอร์ด'));
    s = attack(toAttack(s), ant);
    s = option(s, 'Soul Drive');
    expect(s.choice?.kind).toBe('multiSummon');
    const c = s.choice!;
    s = choose(s, { summons: [{ cardId: r1, cores: s.players.p1.reserve.filter((x) => !s.cores[x]!.isSoul).slice(0, 1) }] } as never);
    s = settle(s);
    expect(c.kind === 'multiSummon' && c.candidates).toContain(r1);
    expect(s.players.p1.field).toContain(r1);
  });

  it('เซ็นริวคาคุ-คาเงโทระ: Soul Drive = นำสปิริตคอสต์ไม่เกิน 5 ของคู่แข่งขึ้นมือ และไม่ถูกป้องกัน', () => {
    let s = setup();
    s.phase = 'main';
    s.players.p1.trashCores.push(...s.players.p1.life.splice(0, 1)); // เงื่อนไขอัญเชิญ: ไลฟ์ไม่เกิน 4 (ไม่ได้ตรวจตอน put)
    const kt = put(s, 'p1', no('เซ็นริวคาคุ-คาเงโทระ'), 2);
    s.cores[s.cards[kt]!.cores[0]!]!.isSoul = true;
    const a = put(s, 'p2', DARIU, 1);
    const b = put(s, 'p2', DARIU, 1);
    s = attack(toAttack(s), kt);
    s = option(s, 'Soul Drive');
    s = settle(s, [a]);
    expect(s.players.p2.hand).toContain(a);
    s = passFlash(s);
    expect(applyAction(s, { type: 'declareBlock', player: 'p2', blockerId: b }, db).ok).toBe(false);
  });
});

describe('อเล็กซานเดอร์: ภาษีป้องกันจ่ายจากรีเสิร์ฟ', () => {
  const setupAlex = (oppReserve: number) => {
    let s = setup();
    s.phase = 'main';
    const alex = put(s, 'p1', no('จักรพรรดิเซ็นโงคุ อเล็กซานเดอร์'), 2);
    const nx = put(s, 'p1', db.all().find((c) => c.type === 'nexus' && c.name === 'หุบเหวร้อยปราชญ์')!.cardNo, 1);
    s.cores[s.cards[nx]!.cores[0]!]!.isSoul = true;
    const blocker = put(s, 'p2', DARIU, 1);
    s.players.p2.trashCores.push(...s.players.p2.reserve.splice(oppReserve));
    s = attack(toAttack(s), alex);
    s = option(s, '[Assault: 4]');
    s = passFlash(settle(s));
    return { s, blocker };
  };
  it('ป้องกัน = ส่งคอร์ในรีเสิร์ฟของคู่แข่ง 3 เม็ดลงแทรช (คอร์บนสนามไม่ถูกใช้)', () => {
    const { s, blocker } = setupAlex(5);
    const trash = s.players.p2.trashCores.length;
    const t = act(s, { type: 'declareBlock', player: 'p2', blockerId: blocker });
    expect(t.players.p2.reserve.length).toBe(2);
    expect(t.players.p2.trashCores.length).toBe(trash + 3);
    expect(t.cards[blocker]!.cores.length).toBe(1);
  });
  it('รีเสิร์ฟไม่ถึง 3 เม็ด = ป้องกันไม่ได้ (แม้มีคอร์บนสนาม)', () => {
    const { s, blocker } = setupAlex(2);
    expect(applyAction(s, { type: 'declareBlock', player: 'p2', blockerId: blocker }, db).ok).toBe(false);
  });
});

describe('การ์ดตกหล่น P14 รอบ A (ชุด BS23)', () => {
  /** เดินการต่อสู้จนจบ: blocks = ผู้ป้องกันของ p2 · prefer = ตัวเลือกที่ต้องการ */
  const fight = (s: GameState, blocker: string | null, prefer: string[] = []) => {
    for (let i = 0; i < 40; i++) {
      const c = s.choice;
      if (c?.kind === 'option') {
        const k = c.options.findIndex((o) => prefer.some((x) => o.startsWith(x)));
        const n = c.options.findIndex((o) => o.startsWith('ไม่') || o.startsWith('ให้ '));
        s = choose(s, k >= 0 ? k : n >= 0 ? n : 0);
      } else if (c) s = settle(s);
      else if (s.battle?.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
      else if (s.battle?.step === 'declareBlock') {
        s = blocker ? act(s, { type: 'declareBlock', player: 'p2', blockerId: blocker }) : act(s, { type: 'noBlock', player: 'p2' } as Action);
        blocker = null;
      } else break;
    }
    return s;
  };
  const summonFromHand = (s: GameState, name: string, place = 1) => {
    const id = card(s, 'p1', no(name), 'hand');
    const cost = payableCost(s, db, 'p1', db.get(s.cards[id]!.cardNo), baseCost(s, db, id));
    const normal = s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul);
    return { s: act(s, { type: 'summon', player: 'p1', cardId: id, payment: normal.slice(0, cost), placement: normal.slice(cost, cost + place) }), id };
  };

  it('เดธเดมอน: อัญเชิญ = สปิริตคอสต์ไม่เกิน 3 ของคู่แข่งทุกตัวคอร์ไปรีเสิร์ฟตัวละ 1 · มีอัลติเมทของเรา = ไปแทรชแทน', () => {
    for (const ult of [false, true]) {
      let s = setup();
      s.phase = 'main';
      if (ult) put(s, 'p1', SWORDWING, 1);
      const small = put(s, 'p2', DARIU, 3);
      const big = put(s, 'p2', no('เทพราชาคลื่นขาว'), 3); // คอสต์ 5
      const reserve = s.players.p2.reserve.length;
      const trash = s.players.p2.trashCores.length;
      s = settle(summonFromHand(s, 'เดธเดมอน').s);
      expect(s.cards[small]!.cores.length).toBe(2);
      expect(s.cards[big]!.cores.length).toBe(3);
      expect(s.players.p2.reserve.length).toBe(reserve + (ult ? 0 : 1));
      expect(s.players.p2.trashCores.length).toBe(trash + (ult ? 1 : 0));
    }
  });

  it('โรลเลอร์ โกเลม: มีอัลติเมทของเรา + สปิริตที่มี Crush ถูกคู่แข่งทำลาย = ทิ้งเด็คคู่แข่งเท่าคอสต์ของตัวนั้น', () => {
    let s = setup();
    s.phase = 'main';
    put(s, 'p1', SWORDWING, 1);
    put(s, 'p1', no('โรลเลอร์ โกเลม'), 1);
    const kid = put(s, 'p1', no('กุมารหมัดวารี'), 1); // คอสต์ 3 · Lv1 Crush 1
    const killer = put(s, 'p2', no('อัลติเมท ลีน'), 1);
    const deck = s.players.p2.deck.length;
    s = fight(attack(toAttack(s), kid), killer);
    expect(s.players.p1.trashCards).toContain(kid);
    expect(s.players.p2.deck.length).toBe(deck - 1 - 3);
    // โกเลมเองถูกคู่แข่งทำลาย = นับตัวเองด้วย (Crush 1 + คอสต์ 4)
    let t = setup();
    t.phase = 'main';
    put(t, 'p1', SWORDWING, 1);
    const golem = put(t, 'p1', no('โรลเลอร์ โกเลม'), 1);
    const k2 = put(t, 'p2', no('อัลติเมท ลีน'), 1);
    const d2 = t.players.p2.deck.length;
    t = fight(attack(toAttack(t), golem), k2);
    expect(t.players.p1.trashCards).toContain(golem);
    expect(t.players.p2.deck.length).toBe(d2 - 1 - 4);
  });

  it('ซีคฟรีด้า (มีโซลคอร์) ถูกคู่แข่งทำลายเอง = นับตัวเองเป็น "สปิริตทีม ไชนี่ฮาร์ท ของเรา" ได้ไลฟ์ 1 (เจ้าของโปรเจกต์กำหนด 86.3.1)', () => {
    let s = setup();
    s.phase = 'main';
    const sieg = put(s, 'p1', no('[เจ้าหญิงมังกรเซ็นโงคุ] ซีคฟรีด้า'), 3); // Lv2
    s.cores[s.cards[sieg]!.cores[0]!]!.isSoul = true;
    const killer = put(s, 'p2', no('อัลติเมท ลีน'), 1);
    const life = s.players.p1.life.length;
    s = fight(attack(toAttack(s), sieg), killer);
    expect(s.players.p1.trashCards).toContain(sieg);
    expect(s.players.p1.life.length).toBe(life + 1);
  });

  it('เฟิสต์สตาร์ดราก้อน: ถูกคู่แข่งทำลาย = อัญเชิญเบรฟ [วิญญาณดวงดาว] จากมือไม่จ่ายคอสต์ แล้วอยู่ต่อแบบเสื่อมสภาพ', () => {
    let s = setup();
    s.phase = 'main';
    const fs = put(s, 'p1', no('เฟิสต์สตาร์ดราก้อน'), 1);
    const br = card(s, 'p1', no('เกราะดาวโล่ ชิลด์แทงก์'), 'hand');
    const killer = put(s, 'p2', no('อัลติเมท ลีน'), 1);
    s = fight(attack(toAttack(s), fs), killer, ['อัญเชิญการ์ดเบรฟในมือไม่จ่ายคอสต์']);
    expect(s.players.p1.field).toContain(fs);
    expect(s.cards[fs]!.state).toBe('exhausted');
    expect(s.players.p1.hand).not.toContain(br);
  });

  it('กรีเฟีย-ดาร์ค On Stage: กลับใต้เด็คแทนการโจมตี อัญเชิญ "กรีเฟีย ดาร์ค" [สเตจสไตล์] + จั่ว 1 ใบ', () => {
    let s = setup();
    s.phase = 'main';
    const g = put(s, 'p1', no('กรีเฟีย-ดาร์ค'), 1);
    const stage = card(s, 'p1', no('[คุณหนูนักร้อง] กรีเฟีย ดาร์ค'), 'hand');
    s = toAttack(s);
    const src = db.get(s.cards[g]!.cardNo).abilities.find((a) => a.kind === 'onStage')!.source;
    const hand = s.players.p1.hand.length;
    s = settle(act(s, { type: 'onStage', player: 'p1', cardId: g, source: src } as Action));
    expect(s.players.p1.deck.at(-1)).toBe(g);
    expect(s.players.p1.field).toContain(stage);
    expect(s.players.p1.hand.length).toBe(hand); // อัญเชิญออก 1 + จั่ว 1
  });

  it('อัศวินโจรสลัด เบรนดัน Summon Thunder: จบการต่อสู้ ทำลายสปิริตนี้ = อัญเชิญสปิริตคอสต์ 5 เผ่าเดียวกันจากมือ', () => {
    let s = setup();
    s.phase = 'main';
    const b = put(s, 'p1', no('อัศวินโจรสลัด เบรนดัน'), 1);
    const next = card(s, 'p1', no('เทพราชาคลื่นขาว'), 'hand'); // คอสต์ 5 · วิญญาณนักรบ
    s = fight(attack(toAttack(s), b), null, ['Summon Bolt: ทำลายสปิริตนี้']);
    expect(s.players.p1.trashCards).toContain(b);
    expect(s.players.p1.field).toContain(next);
  });

  it('Summon Bolt ของร่างต้นที่รวมร่าง (รีเสิร์ฟว่าง): ถามเรื่องเบรฟก่อนวางคอร์ให้ตัวใหม่ เบรฟวางคอร์จากร่างต้นที่รอได้ · กติกา 04 ข้อ 2 (ผู้เล่นรายงาน: คุจาคุเมียวโอ + คาโนปุส)', () => {
    let s = setup();
    s.phase = 'main';
    const b = put(s, 'p1', no('อัศวินโจรสลัด เบรนดัน'), 3);
    const bv = brave(s, b, no('กระบองกระดูกมังกร คาโนปุส'));
    const next = card(s, 'p1', no('เทพราชาคลื่นขาว'), 'hand');
    s = toAttack(s);
    s.players.p1.reserve = [];
    const hostCores = [...s.cards[b]!.cores];
    s = attack(s, b);
    let askedBrave = false;
    let summonAskedAfterBrave = false;
    for (let i = 0; i < 40; i++) {
      const c = s.choice;
      if (c?.kind === 'option') {
        if (c.options.some((o) => o.startsWith('ให้เบรฟอยู่บนสนามต่อ'))) {
          askedBrave = true;
          s = option(s, 'ให้เบรฟอยู่บนสนามต่อ');
        } else {
          const k = c.options.findIndex((o) => o.startsWith('Summon Bolt: ทำลายสปิริตนี้'));
          const n = c.options.findIndex((o) => o.startsWith('ไม่'));
          s = choose(s, k >= 0 ? k : n >= 0 ? n : 0);
        }
      } else if (c?.kind === 'placeCores' && c.step.do === 'placeCores') {
        if (c.step.noSummon) s = choose(s, { pay: [hostCores[0]!] });
        else {
          summonAskedAfterBrave = askedBrave;
          s = choose(s, { pay: hostCores.slice(1) });
        }
      } else if (c?.kind === 'card') s = choose(s, c.candidates.includes(next) ? next : c.candidates[0]!);
      else if (c) s = choose(s, 0);
      else if (s.battle?.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
      else if (s.battle?.step === 'declareBlock') s = act(s, { type: 'noBlock', player: 'p2' } as Action);
      else break;
    }
    expect(askedBrave).toBe(true);
    expect(summonAskedAfterBrave).toBe(true);
    expect(s.players.p1.trashCards).toContain(b);
    expect(s.players.p1.field).toContain(bv);
    expect(s.cards[bv]!.cores).toEqual([hostCores[0]]);
    expect(s.players.p1.field).toContain(next);
    expect(s.cards[next]!.cores).toEqual(hostCores.slice(1));
  });

  it('เบทเรเยอร์-เดมอน Lv2: ถูกคู่แข่งทำให้สูญสลาย = ทิ้งการ์ดในมือ 1 ใบ นำคอร์วอยด์มาวาง อยู่ต่อแบบเสื่อมสภาพ', () => {
    let s = setup();
    const bt = put(s, 'p2', no('ผู้ทรยศ เบทเรเยอร์-เดมอน'), 2); // Lv2
    const h = card(s, 'p2', DARIU, 'hand');
    const hand = s.players.p2.hand.length;
    s.phase = 'main';
    // เอฟเฟกต์ของคู่แข่ง (p1) ส่งคอร์ 2 เม็ดออก = สูญสลายโดยคู่แข่ง
    s.queue.push({ controller: 'p1', sourceId: bt, steps: [{ do: 'removeOpponentCores', count: 2, oneTarget: true, filter: { types: ['spirit'] } }], paidWithSoul: false, trashWhenDone: false });
    s = act(s, { type: 'endMain', player: 'p1' });
    for (let i = 0; i < 6 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'option') s = option(s, 'ทิ้งการ์ดในมือ 1 ใบ');
      else if (c.kind === 'card' && c.player === 'p2') s = choose(s, h);
      else s = settle(s);
    }
    expect(s.players.p2.field).toContain(bt);
    expect(s.cards[bt]!.state).toBe('exhausted');
    expect(s.cards[bt]!.cores.length).toBe(1);
    expect(s.players.p2.hand.length).toBe(hand - 1);
    void h;
  });

  it('เบทเรเยอร์-เดมอน Lv3: แอทแท็คสเต็ปของเรา เมจิคที่เราใช้ถือว่าไร้สี (Ultra Shield ตามสีกันไม่ได้)', () => {
    let s = setup();
    const tank = put(s, 'p2', no('แทงค์ โมบิล เชอร์ชิล'), 1); // Ultra Shield : ม่วง
    const magic = card(s, 'p1', no('เดดลี่บาลานซ์'), 'hand'); // เมจิคสีม่วง
    s.phase = 'attack';
    expect(effectBlocked(s, db, magic, tank)).toBe(true);
    put(s, 'p1', no('ผู้ทรยศ เบทเรเยอร์-เดมอน'), 4);
    expect(effectBlocked(s, db, magic, tank)).toBe(false);
    s.phase = 'main';
    expect(effectBlocked(s, db, magic, tank)).toBe(true);
  });
});

describe('การ์ดตกหล่น P14 รอบ B (ชุด BS23)', () => {
  const summon = (s: GameState, cardNo: string) => {
    const id = card(s, 'p1', cardNo, 'hand');
    const cost = payableCost(s, db, 'p1', db.get(s.cards[id]!.cardNo), baseCost(s, db, id));
    const normal = s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul);
    return { r: applyAction(s, { type: 'summon', player: 'p1', cardId: id, payment: normal.slice(0, cost), placement: normal.slice(cost, cost + 1) }, db), id };
  };

  it('ดีว่านิรันดร์ โคโตเนะ: มีดีว่า 3 ตัว = คู่แข่งอัญเชิญสปิริต/อัลติเมทได้รวมไม่เกิน 3 ตัวต่อเทิร์น', () => {
    let s = setup();
    s.phase = 'main';
    put(s, 'p2', no('ดีว่านิรันดร์ โคโตเนะ'), 1);
    put(s, 'p2', no('ดีว่าแห่งเหล่าสัตว์ วอลทซ์'), 1);
    put(s, 'p2', no('ดีว่าแห่งเหล่าสัตว์ วอลทซ์'), 1);
    for (let i = 0; i < 3; i++) {
      const { r } = summon(s, DARIU);
      expect(r.ok).toBe(true);
      s = settle((r as { state: GameState }).state);
    }
    const { r } = summon(s, DARIU);
    expect(r.ok).toBe(false);
    // ดีว่าไม่ครบ 3 ตัว = ไม่จำกัด
    let t = setup();
    t.phase = 'main';
    put(t, 'p2', no('ดีว่านิรันดร์ โคโตเนะ'), 1);
    for (let i = 0; i < 4; i++) {
      const x = summon(t, DARIU);
      expect(x.r.ok).toBe(true);
      t = settle((x.r as { state: GameState }).state);
    }
  });

  it('นกวิญญาณทั้งสี่ โฮโอ Lv2: อัลติเมทสีเหลืองของเราไม่ถูกป้องกันโดยสปิริต Lv1/Lv3 (Lv2 ป้องกันได้)', () => {
    let s = setup();
    s.phase = 'main';
    put(s, 'p1', no('นกวิญญาณทั้งสี่ โฮโอ'), 3);
    const ult = put(s, 'p1', no('อัลติเมท อองจู'), 1);
    const lv1 = put(s, 'p2', DARIU, 1);
    const lv2 = put(s, 'p2', DARIU, 3);
    const lv3 = put(s, 'p2', DARIU, 5);
    s = settle(attack(toAttack(s), ult));
    expect(costBlockBan(s, db, ult, lv2)).toBeNull();
    expect(costBlockBan(s, db, ult, lv1)).not.toBeNull();
    expect(costBlockBan(s, db, ult, lv3)).not.toBeNull();
  });

  it('มาเลออน-ฮาวล์: เมนสเต็ปของเรา เสื่อมสภาพเน็กซัสนี้ = เลือกสี ได้เจ็มสีนั้น (ใช้ในแอทแท็คสเต็ปไม่ได้)', () => {
    let s = setup();
    s.phase = 'main';
    const nx = put(s, 'p1', no('มาเลออน-ฮาวล์'), 0);
    const opts = activatableOptions(s, db, 'p1', nx);
    expect(opts.length).toBe(1);
    const before = (fieldSymbols(s, db, 'p1').green ?? 0);
    s = act(s, { type: 'activate', player: 'p1', cardId: nx, source: opts[0]!.ability.source });
    s = option(s, 'เจ็มเขียว');
    expect(s.cards[nx]!.state).toBe('exhausted');
    expect((fieldSymbols(s, db, 'p1').green ?? 0)).toBe(before + 1);
    // "ในสเต็ปนี้": จบเมนสเต็ปแล้วเจ็มหาย
    s = toAttack(s);
    expect((fieldSymbols(s, db, 'p1').green ?? 0)).toBe(before);
    // แอทแท็คสเต็ป (Flash) ใช้ไม่ได้
    let t = setup();
    t.phase = 'main';
    const nx2 = put(t, 'p1', no('มาเลออน-ฮาวล์'), 0);
    const a = put(t, 'p1', DARIU, 1);
    t = settle(attack(toAttack(t), a));
    if (t.battle?.flash?.priority === 'p2') t = act(t, { type: 'passFlash', player: 'p2' });
    expect(t.battle?.flash?.priority).toBe('p1');
    expect(activatableOptions(t, db, 'p1', nx2).length).toBe(0);
  });

  it('นักรบสมิง ลากอส: สปิริต "นักรบสมิง" ของเราถูกคู่แข่งทำลายจากการต่อสู้ = เลือกอยู่ต่อแบบเสื่อมสภาพได้', () => {
    let s = setup();
    s.phase = 'main';
    put(s, 'p1', no('นักรบสมิง ลากอส'), 1);
    const oc = put(s, 'p1', no('นักรบสมิง โอเซล็อต'), 1);
    const killer = put(s, 'p2', no('อัลติเมท ลีน'), 3);
    s = attack(toAttack(s), oc);
    for (let i = 0; i < 30; i++) {
      const c = s.choice;
      if (c?.kind === 'option') {
        const k = c.options.findIndex((o) => o.startsWith('ใช้เอฟเฟกต์'));
        s = choose(s, k >= 0 ? k : 0);
      } else if (c) s = settle(s);
      else if (s.battle?.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
      else if (s.battle?.step === 'declareBlock') s = act(s, { type: 'declareBlock', player: 'p2', blockerId: killer });
      else break;
    }
    expect(s.players.p1.field).toContain(oc);
    expect(s.cards[oc]!.state).toBe('exhausted');
  });

  it('อัลติเมทรีเทิร์น (เบิร์ส): อัลติเมท [สุดยอดมังกร] ของเราถูกคู่แข่งทำลาย = อัญเชิญตัวนั้นกลับจากแทรช · สปิริตถูกทำลาย = ไม่เปิด', () => {
    let s = setup();
    s.phase = 'main';
    put(s, 'p1', SWORDWING, 1); // อัลติเมทอีกตัว (เงื่อนไขอัญเชิญ)
    const dr = put(s, 'p1', no('อัลติเมท ช็อคโกดรา'), 1);
    const killer = put(s, 'p2', no('อัลติเมท ลีน'), 3);
    const b = card(s, 'p1', no('อัลติเมทรีเทิร์น'), 'hand');
    s.players.p1.hand.pop();
    s.players.p1.burst = b;
    s = attack(toAttack(s), dr);
    for (let i = 0; i < 30; i++) {
      const c = s.choice;
      if (c?.kind === 'option') {
        const k = c.options.findIndex((o) => o.startsWith('เปิด'));
        const n = c.options.findIndex((o) => o.startsWith('ไม่'));
        s = choose(s, k >= 0 ? k : n >= 0 ? n : 0);
      } else if (c) s = settle(s);
      else if (s.battle?.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
      else if (s.battle?.step === 'declareBlock') s = act(s, { type: 'declareBlock', player: 'p2', blockerId: killer });
      else break;
    }
    expect(s.players.p1.field).toContain(dr);
    expect(s.players.p1.trashCards).toContain(b);
  });
});

describe('การ์ดตกหล่น รอบสุดท้าย (P14-X / PX14 / PX-X14)', () => {
  const fightP2 = (s: GameState, blocker: string | null) => {
    for (let i = 0; i < 40; i++) {
      const c = s.choice;
      if (c?.kind === 'option') {
        const k = c.options.findIndex((o) => o.startsWith('นำการ์ดในแทรช'));
        const n = c.options.findIndex((o) => o.startsWith('ไม่'));
        s = choose(s, k >= 0 ? k : n >= 0 ? n : 0);
      } else if (c) s = settle(s);
      else if (s.battle?.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
      else if (s.battle?.step === 'declareBlock') {
        s = blocker ? act(s, { type: 'declareBlock', player: 'p2', blockerId: blocker }) : act(s, { type: 'noBlock', player: 'p2' } as Action);
        blocker = null;
      } else break;
    }
    return s;
  };

  it('[ไอดอลคุณหนู] กรีเฟีย ดาร์ค (PX14-03 [お嬢様アイドル]): คนละชื่อกับ [คุณหนูนักร้อง] (BS26-U035 [歌姫令嬢]) = ลิมิตเด็คแยกกัน ใบละ 3', () => {
    const base = Array.from({ length: 40 }, () => ({ cardNo: DARIU, count: 1 }));
    const err = (a: number, b: number) =>
      validateDeck([...base, { cardNo: no('[คุณหนูนักร้อง] กรีเฟีย ดาร์ค'), count: a }, { cardNo: no('[ไอดอลคุณหนู] กรีเฟีย ดาร์ค'), count: b }], db)
        .errors.filter((e) => 'name' in e && (e.name as string).includes('กรีเฟีย ดาร์ค'))
        .map((e) => e.code);
    expect(err(3, 3)).toEqual([]);
    expect(err(3, 4)).toContain('TOO_MANY_COPIES');
  });

  it('จักรพรรดิมังกร ซีคฟรีด 30 Lv3: คอสต์รวมสปิริต/อัลติเมทของเราตั้งแต่ 30 = ทำลายอัลติเมท BP ไม่เกิน 30000', () => {
    for (const enough of [false, true]) {
      let s = setup();
      s.phase = 'main';
      const sg = put(s, 'p1', no('จักรพรรดิมังกร ซีคฟรีด 30'), 5); // คอสต์ 6
      if (enough) for (let i = 0; i < 4; i++) put(s, 'p1', no('อัลติเมท เอล-บลัด'), 1); // 7 × 4 = 28 → รวม 34
      const ult = put(s, 'p2', no('อัลติเมท ลีน'), 1);
      s = settle(attack(toAttack(s), sg), [ult]);
      expect(s.players.p2.trashCards.includes(ult)).toBe(enough);
    }
  });

  it('อัลติเมท กริฟฟี-โอวล์: U Trigger ฮิต = ผู้ป้องกัน Lv ไม่เกิน 4 ป้องกันไม่ได้ · ถูกคู่แข่งทำลาย = นำเมจิคเหลืองทั้งหมดในแทรชขึ้นมือ อยู่ต่อ', () => {
    let s = setup();
    s.phase = 'main';
    put(s, 'p1', no('นกวิญญาณทั้งสี่ โฮโอ'), 1); // สปิริตเหลือง (เงื่อนไขอัญเชิญไม่ได้ตรวจตอน put)
    const ow = put(s, 'p1', no('อัลติเมท กริฟฟี-โอวล์'), 3); // Lv4
    const lv1 = put(s, 'p2', DARIU, 1);
    s = settle(attack(toAttack(s), ow));
    expect(s.battle?.uTriggerHit).toBe(true); // ใบบนสุดเด็ค = มุฉะดาริว คอสต์ 1
    s = passFlash(s);
    expect(applyAction(s, { type: 'declareBlock', player: 'p2', blockerId: lv1 }, db).ok).toBe(false);
    // ถูกทำลายโดยคู่แข่ง
    let t = setup();
    t.phase = 'main';
    const ow2 = put(t, 'p1', no('อัลติเมท กริฟฟี-โอวล์'), 3);
    const m = card(t, 'p1', no('ซิสเตอร์สซินโดรม'), 'trashCards'); // เมจิคเหลือง
    t.queue.push({ controller: 'p2', sourceId: ow2, steps: [{ do: 'destroyChosenOpponent', filter: { types: ['ultimate'] } }], paidWithSoul: false, trashWhenDone: false });
    t = fightP2(act(t, { type: 'endMain', player: 'p1' }), null);
    expect(t.players.p1.field).toContain(ow2);
    expect(t.players.p1.hand).toContain(m);
  });

  it('อัลติเมท ฟง-นี้ด: อัญเชิญ = เสื่อมสภาพอัลติเมทของคู่แข่ง BP รวมไม่เกิน 20000', () => {
    let s = setup();
    s.phase = 'main';
    put(s, 'p1', no('ลีฟพิเจียน'), 1); // สปิริตเขียว
    const u1 = put(s, 'p2', no('อัลติเมท อองจู'), 1); // 8000
    const u2 = put(s, 'p2', no('อัลติเมท อองจู'), 1); // 8000
    const id = card(s, 'p1', no('อัลติเมท ฟง-นี้ด'), 'hand');
    const cost = payableCost(s, db, 'p1', db.get(s.cards[id]!.cardNo), baseCost(s, db, id));
    const normal = s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul);
    s = act(s, { type: 'summon', player: 'p1', cardId: id, payment: normal.slice(0, cost), placement: normal.slice(cost, cost + 1) });
    expect(s.choice?.kind).toBe('multiCard');
    s = choose(s, { cards: [u1, u2] } as never);
    s = settle(s);
    expect(s.cards[u1]!.state).toBe('exhausted');
    expect(s.cards[u2]!.state).toBe('exhausted');
  });

  it('[ไอดอลคุณหนู] กรีเฟีย ดาร์ค (PX14): โจมตี = เปิดใบบนสุด ดีว่า = วางนอกมือ · การ์ดอื่น = ขึ้นมือ', () => {
    let s = setup();
    s.phase = 'main';
    const g = put(s, 'p1', no('[ไอดอลคุณหนู] กรีเฟีย ดาร์ค'), 3);
    const topCard = s.players.p1.deck[0]!; // มุฉะดาริว (ไม่ใช่ดีว่า)
    s = settle(attack(toAttack(s), g));
    expect(s.players.p1.hand).toContain(topCard);
    expect(s.shownCards ?? []).not.toContain(topCard);
    let t = setup();
    t.phase = 'main';
    const g2 = put(t, 'p1', no('[ไอดอลคุณหนู] กรีเฟีย ดาร์ค'), 3);
    const diva = top(t, 'p1', no('ดีว่าแห่งเหล่าสัตว์ วอลทซ์'));
    t = settle(attack(toAttack(t), g2));
    expect(t.players.p1.hand).toContain(diva);
    expect(t.shownCards ?? []).toContain(diva);
    // log บอกว่าวางนอกมือ (ผู้เล่นรายงาน 86.7.3: เดิมขึ้นแค่ "นำขึ้นมือ")
    expect(t.log.some((e) => e.type === 'cardShown' && e.cardId === diva)).toBe(true);
    expect(s.log.some((e) => e.type === 'cardShown' && e.cardId === topCard)).toBe(false);
  });

  it('ผู้นำทางแห่งความมืด รูทิล (ในแทรช): สปิริตที่มี Rush ของเราถูกคู่แข่งทำลาย = กลับขึ้นมือ', () => {
    let s = setup();
    s.phase = 'main';
    const ru = card(s, 'p1', no('ผู้นำทางแห่งความมืด รูทิล'), 'trashCards');
    const lb = put(s, 'p1', no('ลีฟเบรเกอร์'), 1); // มี Rush
    const killer = put(s, 'p2', no('อัลติเมท ลีน'), 3);
    s = fightP2(attack(toAttack(s), lb), killer);
    expect(s.players.p1.trashCards).toContain(lb);
    expect(s.players.p1.hand).toContain(ru);
  });
});

describe('Flash แอทแท็คสเต็ป (ผู้เล่นรายงาน 86.3.1)', () => {
  it('เครื่องตรวจจับดาบกระบี่แห่งมังกรแดง: เมนสเต็ปกดไม่ได้ · แอทแท็คสเต็ปกดได้', () => {
    let s = setup();
    const nexus = put(s, 'p1', no('เครื่องตรวจจับดาบกระบี่แห่งมังกรแดง'), 1);
    const att = put(s, 'p1', DARIU, 1);
    expect(s.phase).toBe('main');
    expect(activatableOptions(s, db, 'p1', nexus)).toEqual([]);
    expect(applyAction(s, { type: 'activate', player: 'p1', cardId: nexus, source: 1 }, db).ok).toBe(false);
    s = attack(toAttack(s), att);
    if (s.battle!.flash!.priority !== 'p1') s = act(s, { type: 'passFlash', player: 'p2' });
    expect(activatableOptions(s, db, 'p1', nexus).map((o) => o.ability.source)).toEqual([1]);
  });
  it('"Flash แอทแท็คสเต็ปของเรา/ของคู่แข่ง" ติดป้ายจากข้อความการ์ด · Flash เฉย ๆ ไม่ติด', () => {
    const tagged = db.all().flatMap((c) => c.abilities.filter((a) => a.kind === 'activated' && a.attackStep).map((a) => (a as { attackStep: string }).attackStep));
    expect(new Set(tagged)).toEqual(new Set(['any', 'own', 'opp']));
  });
});

describe('เพนตันถูกทิ้งระหว่างทิ้งเด็ค = การทิ้งหยุดทันที (Q4808 · ผู้เล่นรายงาน 86.3.1)', () => {
  it('ทิ้ง 5 ใบ เพนตันเป็นใบที่ 2: ทิ้งแค่ 2 ใบ แล้วเด็คไม่ถูกทิ้งอีกในเทิร์นนี้', () => {
    let s = setup();
    s.phase = 'main';
    const penton = top(s, 'p2', no('อัศวินศักดิ์สิทธิ์ เพนตัน'));
    const first = top(s, 'p2', DARIU); // ใบบนสุด
    const deck = s.players.p2.deck.length;
    const ctx = { s, db, events: [] } as never;
    enqueue(ctx, { controller: 'p1', sourceId: s.players.p1.deck[0]!, steps: [{ do: 'mill', count: 5 } as never], paidWithSoul: false, trashWhenDone: false } as never);
    runQueue(ctx);
    s = settle(s);
    expect(s.players.p2.trashCards).toContain(first);
    expect(s.players.p2.trashCards.includes(penton) || s.players.p2.field.includes(penton)).toBe(true); // อัญเชิญได้
    expect(s.players.p2.deck.length).toBe(deck - 2);
  });
});
