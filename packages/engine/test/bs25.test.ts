import { describe, expect, it } from 'vitest';
import { loadAllCards, loadBS25Cards } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src';
import { baseCost, bounceImmuneSource, currentBp, effectBlocker, matchesFilter, payableCost, summonConditionOk } from '../src/rules';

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
});
