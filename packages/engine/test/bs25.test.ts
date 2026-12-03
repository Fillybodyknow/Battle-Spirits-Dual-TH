import { describe, expect, it } from 'vitest';
import { loadAllCards, loadBS25Cards } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src';
import { activatableOptions, baseCost, blockersFor, bounceImmuneSource, braveRoom, canAttackWith, cardLevel, conditionHolds, currentBp, effectBlocker, fieldCost, matchesFilter, payableCost, summonConditionOk, symbolOverrideOf } from '../src/rules';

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
/** เบรฟร่วมร่างกับ host */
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
const ARCTURUS = no('ดาบโล่ดวงดาว อาร์คทูรัส'); // เบรฟ คอสต์ 2 · ร่วมร่างคอสต์ 3+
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

  it('เบิร์นนิ่งซอร์ด: จ่ายคอสต์อัญเชิญเบรฟในมือร่วมร่างกับอัลติเมทเผ่า [จอมดาบ] โดยตรง แล้วฟื้นสภาพอัลติเมทนั้น', () => {
    let s = setup();
    s.phase = 'main';
    const ult = put(s, 'p1', SWORDWING, 1, 'exhausted');
    const arc = card(s, 'p1', ARCTURUS, 'hand');
    const magic = card(s, 'p1', no('เบิร์นนิ่งซอร์ด'), 'hand');
    const cost = payableCost(s, db, 'p1', db.get(no('เบิร์นนิ่งซอร์ด')));
    s = act(s, { type: 'useMagic', player: 'p1', cardId: magic, payment: s.players.p1.reserve.slice(0, cost), timing: 'flash' });
    s = choose(s, arc); // เลือกเบรฟ
    if (s.choice?.kind === 'card') s = choose(s, ult); // เลือกผู้ร่วมร่าง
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

  it('อาร์คทูรัส [ร่วมร่าง]: ผู้ร่วมร่างไม่กลับขึ้นมือ/เด็คโดยเอฟเฟกต์ของคู่แข่ง', () => {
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

  it('เทพดาบไร้เทียมทาน ริวแมน ก็อดซอร์ด [ร่วมร่าง]: ตีระบุอัลติเมท = BP+15000', () => {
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

  it('ขวานดาวใหญ่ อัลเดบารัน [ร่วมร่าง]: U Trigger ของอัลติเมทนี้ถูก Guard = ทำลายสปิริต/อัลติเมท BP ไม่เกิน 20000', () => {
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

  it('"ทำลายเบรฟของสปิริตร่วมร่าง" ไม่รวมเบรฟของอัลติเมทร่วมร่าง (รายงานผู้เล่น 83.0.0: โซดิแอคซอร์ด)', () => {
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
    brave(s, theirs, ARCTURUS); // ผู้ร่วมร่าง BP+3000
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

  it('เทพจักรกลแห่งรุ่งอรุณ เดลลิง [ร่วมร่าง]: U Trigger ฮิต = ในการต่อสู้นี้ เมจิคสีขาวในมือคอสต์ 1', () => {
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

  it('กระบองสงครามดวงดาว อัลจีบา: ผู้ร่วมร่างที่เป็นสปิริต ต่อสู้กับอัลติเมท = BP+5000', () => {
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
    const ult = put(s, 'p2', SWORDWING, 3); // Lv4 · ร่วมร่างเพื่อให้ U Trigger ทำงาน
    brave(s, ult, ARCTURUS);
    s.phase = 'attack';
    s = act(s, { type: 'declareAttack', player: 'p2', attackerId: ult });
    s = settle(s);
    expect(s.players.p1.hand).toContain(fox);
  });

  it('ยอร์มุนกันด์ Lv3: ไม่รับผลเอฟเฟกต์สปิริต/เมจิค · เบรฟ [ร่วมร่าง] = สปิริต (โดนกัน) แต่ "เมื่อเบรฟนี้ถูกอัญเชิญ" = เบรฟ (ไม่โดนกัน)', () => {
    const s = setup();
    const j = put(s, 'p1', no('มังกรอสรพิษโลกจักรกล ยอร์มุนกันด์'), 5); // Lv3
    const host = put(s, 'p2', no('มังกรดาบเทพ ฟัลชิออน'), 1); // สปิริต
    const b = brave(s, host, ARCTURUS);
    expect(effectBlocker(s, db, put(s, 'p2', SWORDWING, 1), j)).toBeNull(); // อัลติเมท: ไม่กัน
    expect(effectBlocker(s, db, host, j)).not.toBeNull();
    expect(effectBlocker(s, db, b, j)).not.toBeNull(); // [ร่วมร่าง]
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

  it('โนวา-เรมแนนต์บนสนาม: สปิริตร่วมร่างไม่ได้ (บอกชื่อต้นเหตุ ไม่ใช่ "มี Brave อยู่แล้ว") · อัลติเมทร่วมร่างได้ (รายงานผู้เล่น 83.0.0)', () => {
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

  it('อัลติเมท ซันเด-มิลเลียน: อัลติเมท [ผีอมตะ] โจมตี = คู่แข่งต้องทำลายสปิริต/อัลติเมทร่วมร่างของตัวเองก่อนป้องกัน', () => {
    let s = setup();
    const z = put(s, 'p1', no('อัลติเมท ซันเด-มิลเลียน'), 1);
    const blocker = put(s, 'p2', DARIU, 1);
    s = passFlash(settle(attack(toAttack(s), z)));
    // ไม่มีการ์ดร่วมร่าง = ป้องกันไม่ได้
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

  it('อัศวินตกสวรรค์ เบเลียลด์: สปิริตคู่แข่งที่มีการ์ดอยู่ใต้ถูกทำลาย = ไลฟ์คู่แข่ง -1 · ไม่มีการ์ดใต้ = ไม่เกิด', () => {
    let s = setup();
    put(s, 'p1', no('อัศวินตกสวรรค์ เบเลียลด์'), 1);
    const a = put(s, 'p2', DARIU, 1);
    const b = put(s, 'p2', DARIU, 1);
    s.cards[a]!.under = [card(s, 'p2', DARIU, 'hand')];
    s.players.p2.hand.pop();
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

  it('ดาบเทพดาวพฤหัส จูปิเตอร์เซเบอร์ [ร่วมร่าง]: อัลติเมทที่ไม่ได้ร่วมร่างของเรา คอสต์+2 BP+5000 และใช้เอฟเฟกต์ [ร่วมร่าง] ของตัวเองได้', () => {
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
    // ผู้ร่วมร่าง: คอสต์ 8 + เบรฟถือว่าคอสต์ 2 (ไม่ได้ +2 เพราะร่วมร่างอยู่)
    expect(fieldCost(s, db, host)).toBe(10);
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

  it('ดาบดาวสวรรค์ เชดาร์ [ร่วมร่าง]: โจมตี = ในการต่อสู้นี้ ตัวที่มาป้องกัน BP-4000', () => {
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

  it('พัดพิณดวงดาว เวก้า [ร่วมร่าง]: ผู้ร่วมร่างถูกทำลายโดยคู่แข่ง = นำเวก้ากลับขึ้นมือ แล้วผู้ร่วมร่างอยู่ต่อแบบเสื่อมสภาพ', () => {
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

  it('อัลติเมท อาวริเอล: ร่วมร่างกับเบรฟได้สีละ 1 ใบ (สีซ้ำ = ไม่ได้)', () => {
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

  it('ลูลุยเอะ-โกเล็ม Lv4: เจ็มของสปิริต [ร่างประกอบ] ของเรา = สีเดิม 2 เม็ด', () => {
    const s = setup();
    const biy = put(s, 'p1', no('บิยาคี'), 1);
    expect(symbolOverrideOf(s, db, biy)).toBe(null);
    put(s, 'p1', no('ลูลุยเอะ-โกเล็ม'), 3); // Lv4
    expect(symbolOverrideOf(s, db, biy)).toMatchObject({ color: 'blue', count: 2 });
  });

  it('กระบองกระดูกมังกร คาโนปุส [ร่วมร่าง]: โจมตี = ผู้ร่วมร่างเป็นเลเวลสูงสุดจนจบการต่อสู้', () => {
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
    expect(s.battle?.magicBan?.player).toBe('p2');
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
    expect(s.battle?.magicBan).toBeUndefined();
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
  it('อพอลโลดราก้อน + เลโอเบรฟ: เลือกโจมตีไปที่สปิริตคู่แข่ง (ตัวนั้นป้องกัน = เสื่อมสภาพ) → ผู้ร่วมร่างฟื้นสภาพ', () => {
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
