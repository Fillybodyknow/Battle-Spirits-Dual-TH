import { describe, expect, it } from 'vitest';
import { loadAllCards, loadBS24Cards } from '@bs/cards';
import { applyAction, createGame, opponentOf, type Action, type GameState, type PlayerId } from '../src';
import { braveFits, currentBp, extraSymbols, noRefreshSource, payableCost, baseCost } from '../src/rules';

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
function put(s: GameState, player: PlayerId, cardNo: string, cores: number): string {
  const id = `t24-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `t24-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: false };
    return coreId;
  });
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function card(s: GameState, player: PlayerId, cardNo: string, zone: 'hand' | 'trashCards'): string {
  const id = `t24-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player][zone].push(id);
  return id;
}
/** เบรฟรวมร่างกับ host */
function brave(s: GameState, host: string, cardNo: string): string {
  const id = `t24-card-${++seq}`;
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
    else if (c.kind === 'multiSummon') s = choose(s, { summons: [{ cardId: c.candidates.find((x) => prefer.includes(x)) ?? c.candidates[0]!, cores: s.players[c.player].reserve.slice(0, 1) }] } as never);
    else s = choose(s, 0);
  }
  return s;
}
const toAttack = (s: GameState) => act(s, { type: 'endMain', player: 'p1' });
const attack = (s: GameState, attackerId: string) => act(s, { type: 'declareAttack', player: 'p1', attackerId });
/** โจมตี แล้วเลือกให้เอฟเฟกต์ที่ตรง first ทำงานก่อน (ที่เหลือตามลำดับ) */
function attackFirst(s: GameState, attackerId: string, first: (e: { sourceId: string; source: number | null }) => boolean): GameState {
  const r = applyAction(s, { type: 'declareAttack', player: 'p1', attackerId }, db);
  if (!r.ok) throw new Error(r.error.message);
  let x = r.state;
  if (x.choice?.kind === 'order') {
    const i = x.choice.effects.findIndex(first);
    x = act(x, { type: 'choose', player: x.choice.player, pick: Math.max(0, i) });
  }
  return x;
}
const passFlash = (s: GameState) => {
  let x = s;
  while (x.battle?.flash) x = settle(act(x, { type: 'passFlash', player: x.battle.flash.priority }));
  return x;
};

describe('Booster Set 24 (BS29 แดง)', () => {
  it('การ์ดทุกใบผูกสคริปต์ได้ และทุกบรรทัดมีสคริปต์ (ยกเว้นที่ทำเอง)', () => {
    const manual = new Set<string>();
    const cards = loadBS24Cards().all();
    expect(cards.length).toBeGreaterThanOrEqual(15);
    for (const c of cards) {
      const covered = new Set(c.abilities.map((a) => a.source));
      c.effects.forEach((_, i) => expect(covered.has(i) || manual.has(`${c.name}:${i}`), `${c.name} บรรทัด ${i + 1}`).toBe(true));
    }
  });

  it('แบร์ดอีเกิล: โจมตีจั่ว 1 · ไม่ถูกป้องกัน เลือกจั่วอีก 1 แทนการลดไลฟ์คู่แข่ง', () => {
    let s = setup();
    const eagle = put(s, 'p1', no('แบร์ดอีเกิล'), 1);
    const hand = s.players.p1.hand.length;
    s = settle(attack(toAttack(s), eagle));
    expect(s.players.p1.hand.length).toBe(hand + 1);
    s = passFlash(s);
    s = act(s, { type: 'noBlock', player: 'p2' });
    s = option(s, 'จั่วการ์ด 1 ใบแทน');
    s = passFlash(s);
    expect(s.players.p2.life.length).toBe(5);
    expect(s.players.p1.hand.length).toBe(hand + 2);
  });

  it('เมกิโด-ดราก้อน: อัญเชิญ = ทำลายอัลติเมทคู่แข่ง BP รวมไม่เกิน 13000 แล้ววางคอร์จากแทรชต่อตัวที่ทำลาย', () => {
    let s = setup();
    const u1 = put(s, 'p2', no('นักดาบมังกร ริวแมน มาสเตอร์เอดจ์'), 1); // Lv3 5000
    const u2 = put(s, 'p2', no('นักดาบมังกร ริวแมน มาสเตอร์เอดจ์'), 2); // Lv4 7000
    s.players.p1.trashCores.push('t24-tc1', 't24-tc2', 't24-tc3');
    for (const c of ['t24-tc1', 't24-tc2', 't24-tc3']) s.cores[c] = { id: c, owner: 'p1', isSoul: false };
    const megido = card(s, 'p1', no('เมกิโด-ดราก้อน'), 'hand');
    s = act(s, { type: 'summon', player: 'p1', cardId: megido, payment: s.players.p1.reserve.slice(0, 7), placement: s.players.p1.reserve.slice(7, 8) });
    s = choose(s, { cards: [u1, u2] });
    s = settle(s);
    expect(s.players.p2.field).not.toContain(u1);
    expect(s.players.p2.field).not.toContain(u2);
    expect(s.cards[megido]!.cores.length).toBe(1 + 2);
    expect(s.players.p1.trashCores.length).toBe(3 + 7 - 2); // คอร์ที่จ่ายคอสต์ลงแทรช 7 · ย้ายมาวาง 2
  });

  it('แกครักซ์: อัลติเมทรวมร่างโจมตี เลือกไม่ใช้ U Trigger = BP+7000 และไม่เปิดเด็คคู่แข่ง', () => {
    let s = setup();
    const ult = put(s, 'p1', no('อัลติเมท ดาร์ก-ไทรันโนซอรัส'), 1); // Lv3 11000
    brave(s, ult, no('หอกอัศวินดวงดาว แกครักซ์'));
    const deck = s.players.p2.deck.length;
    s = attackFirst(toAttack(s), ult, (e) => e.sourceId !== ult || e.source === null);
    s = settle(s);
    if (s.choice?.kind === 'option') s = option(s, 'ไม่ใช้ U Trigger');
    s = settle(s);
    expect(s.players.p2.deck.length).toBe(deck);
    expect(currentBp(s, db, ult)).toBe(11000 + 3000 + 7000);
  });

  it('ศิลาดาบเจาะปฐพี: เบรฟไม่มีเจ็ม (รวมร่างอยู่) 1 ใบ = เน็กซัสได้เจ็มแดง +1', () => {
    const s = setup();
    const nexus = put(s, 'p1', no('ศิลาดาบเจาะปฐพี'), 0);
    const host = put(s, 'p1', DARIU, 3);
    expect(extraSymbols(s, db, nexus).red ?? 0).toBe(0);
    brave(s, host, no('หอกอัศวินดวงดาว แกครักซ์'));
    expect(extraSymbols(s, db, nexus).red).toBe(1);
  });

  it('เบอร์ซิคาร่า: รวมร่างกับเบรฟ [ดาบกระบี่] โดยไม่สนเงื่อนไข (มาร์สบริงเกอร์ = อัลติเมทคอสต์ 6+)', () => {
    const s = setup();
    const host = put(s, 'p1', no('นักดาบเลือดร้อน ริวแมน เบอร์ซิคาร่า'), 1);
    const other = put(s, 'p1', no('แบร์ดอีเกิล'), 1);
    const mars = db.get(no('ดาบเทพดาวอังคาร มาร์สบริงเกอร์'));
    expect(braveFits(mars, db.get(s.cards[host]!.cardNo), { state: s, db, hostId: host })).toBe(true);
    expect(braveFits(mars, db.get(s.cards[other]!.cardNo), { state: s, db, hostId: other })).toBe(false);
  });

  it('โมโนนิคัส Lv2: อัลติเมทที่รวมร่างกับเบรฟสีแดงโจมตี = คู่แข่งต้องป้องกัน', () => {
    let s = setup();
    put(s, 'p1', no('โมโนนิคัส'), 3);
    const ult = put(s, 'p1', no('อัลติเมท ดาร์ก-ไทรันโนซอรัส'), 1);
    brave(s, ult, no('หอกอัศวินดวงดาว แกครักซ์'));
    put(s, 'p2', DARIU, 1);
    s = settle(attack(toAttack(s), ult));
    expect(s.battle?.mustBlock).toBe(true);
  });

  it('อัลติเมท ดาร์ก-ไทรันโนซอรัส [รวมร่าง]: สปิริตเผ่ามังกรดินโจมตี = ใช้ U Trigger ของอัลติเมทนี้ได้', () => {
    let s = setup();
    const ult = put(s, 'p1', no('อัลติเมท ดาร์ก-ไทรันโนซอรัส'), 3); // Lv4
    brave(s, ult, no('หอกอัศวินดวงดาว แกครักซ์'));
    const mono = put(s, 'p1', no('โมโนนิคัส'), 1);
    const target = put(s, 'p2', DARIU, 1);
    const deck = s.players.p2.deck.length;
    s = attack(toAttack(s), mono);
    s = settle(s, [target]);
    expect(s.players.p2.deck.length).toBe(deck - 1);
    expect(s.players.p2.field).not.toContain(target); // มุฉะดาริว คอสต์ 1 < 7 = ฮิต
  });
  it('อัลติเมท โอเวอร์เลย์: U Trigger ฮิต = ทำลายสปิริตคู่แข่งต่อเบรฟที่รวมร่าง · ริวแมน ลุคซ์ Lv2 ทำให้เล็งอัลติเมทได้', () => {
    let s = setup();
    const ult = put(s, 'p1', no('เทพประกายสูงสุด อัลติเมท โอเวอร์เลย์'), 3); // Lv4
    brave(s, ult, no('หอกอัศวินดวงดาว แกครักซ์'));
    brave(s, ult, no('ดาบเทพดาวอังคาร มาร์สบริงเกอร์'));
    const luxe = put(s, 'p1', no('ริวแมน ลุคซ์'), 3); // Lv2
    const oppUlt = put(s, 'p2', no('นักดาบมังกร ริวแมน มาสเตอร์เอดจ์'), 1);
    const oppSp = put(s, 'p2', DARIU, 1);
    s = toAttack(s);
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: ult });
    for (let i = 0; i < 12 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'order') s = choose(s, 0);
      else if (c.kind === 'option') s = choose(s, c.options.findIndex((o) => o.startsWith('ไม่')));
      else if (c.kind === 'multiCard') s = choose(s, { cards: [oppUlt, oppSp] } as never);
      else s = settle(s, [oppUlt, oppSp]);
    }
    expect(s.players.p2.field).not.toContain(oppUlt);
    expect(s.players.p2.field).not.toContain(oppSp);
    // ทำลายอัลติเมทได้เพราะริวแมน ลุคซ์ = ป้ายเอฟเฟกต์ถาวรของลุคซ์ (ผู้เล่นสับสน 86.7.4)
    expect(s.log.some((e) => e.type === 'staticApplied' && e.cardId === luxe)).toBe(true);
  });

  it('อัลติเมท โอเวอร์เลย์ + ริวแมน ลุคซ์ Lv2: เลือกทำลายแต่สปิริต = ไม่ขึ้นป้ายของลุคซ์', () => {
    let s = setup();
    const ult = put(s, 'p1', no('เทพประกายสูงสุด อัลติเมท โอเวอร์เลย์'), 3);
    brave(s, ult, no('หอกอัศวินดวงดาว แกครักซ์'));
    const luxe = put(s, 'p1', no('ริวแมน ลุคซ์'), 3);
    put(s, 'p2', no('นักดาบมังกร ริวแมน มาสเตอร์เอดจ์'), 1);
    const oppSp = put(s, 'p2', DARIU, 1);
    s = toAttack(s);
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: ult });
    for (let i = 0; i < 12 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'order') s = choose(s, 0);
      else if (c.kind === 'option') s = choose(s, c.options.findIndex((o) => o.startsWith('ไม่')));
      else if (c.kind === 'card') s = choose(s, oppSp);
      else s = settle(s, [oppSp]);
    }
    expect(s.players.p2.field).not.toContain(oppSp);
    expect(s.log.some((e) => e.type === 'staticApplied' && e.cardId === luxe)).toBe(false);
  });
  it('อัลติเมท โอเวอร์เลย์ Giant Draw Blade: อัญเชิญเบรฟ [ดาบกระบี่] จากมือ 2 ใบ รวมร่างกับอัลติเมทนี้', () => {
    let s = setup();
    put(s, 'p1', no('แบร์ดอีเกิล'), 1); // เงื่อนไขอัญเชิญ: สปิริตสีแดง
    const ult = card(s, 'p1', no('เทพประกายสูงสุด อัลติเมท โอเวอร์เลย์'), 'hand');
    const b1 = card(s, 'p1', no('หอกอัศวินดวงดาว แกครักซ์'), 'hand');
    const b2 = card(s, 'p1', no('ดาบเทพดาวอังคาร มาร์สบริงเกอร์'), 'hand');
    s = act(s, { type: 'summon', player: 'p1', cardId: ult, payment: s.players.p1.reserve.slice(0, 8), placement: s.players.p1.reserve.slice(8, 9) });
    for (let i = 0; i < 8 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'card') s = choose(s, c.candidates.includes(b1) ? b1 : c.candidates.includes(b2) ? b2 : c.candidates[0]!);
      else s = settle(s);
    }
    expect(s.cards[ult]!.braves.sort()).toEqual([b1, b2].sort());
  });

  it('มาร์สบริงเกอร์: U Trigger ฮิตการ์ดคอสต์ไม่เกิน 4 = เลือกแทนผลฮิต → จบเทิร์นฟื้นสภาพอัลติเมท แล้วแอทแท็คสเต็ปอีกครั้ง', () => {
    let s = setup();
    const ult = put(s, 'p1', no('อัลติเมท ดาร์ก-ไทรันโนซอรัส'), 1); // คอสต์ 7
    brave(s, ult, no('ดาบเทพดาวอังคาร มาร์สบริงเกอร์'));
    const target = put(s, 'p2', DARIU, 1);
    s = toAttack(s);
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: ult });
    s = option(s, 'มาร์สบริงเกอร์');
    s = settle(s);
    expect(s.players.p2.field).toContain(target); // ไม่ทำผลฮิต (ทำลาย)
    s = passFlash(s);
    s = act(s, { type: 'noBlock', player: 'p2' });
    s = settle(passFlash(s));
    expect(s.cards[ult]!.state).toBe('exhausted');
    s = settle(act(s, { type: 'endAttackStep', player: 'p1' }));
    for (let i = 0; i < 6 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'option') s = option(s, 'ทำแอทแท็คสเต็ป');
      else s = settle(s, [ult]);
    }
    expect(s.turnPlayer).toBe('p1');
    expect(s.phase).toBe('attack');
    expect(s.cards[ult]!.state).toBe('refresh');
    // จบแอทแท็คสเต็ปรอบสอง = ส่งเทิร์นตามปกติ (ใช้ได้เทิร์นละครั้ง)
    s = settle(act(s, { type: 'endAttackStep', player: 'p1' }));
    expect(s.turnPlayer).toBe('p2');
  });
});

describe('Booster Set 24 (BS29 ขาว)', () => {
  it('ซิกูร์ด Lv2: Flash ขณะโจมตี นำเบรฟ [ดาบกระบี่] ที่ยืนเดี่ยวบนฟิลด์มารวมร่าง แล้วฟื้นสภาพ', () => {
    let s = setup();
    const sig = put(s, 'p1', no('นักดาบวีรชน ซิกูร์ด'), 2);
    const lone = put(s, 'p1', no('หอกอัศวินดวงดาว แกครักซ์'), 1);
    s = settle(attack(toAttack(s), sig));
    expect(s.cards[sig]!.state).toBe('exhausted');
    const src = db.get(s.cards[sig]!.cardNo).abilities.find((a) => a.kind === 'activated')!.source;
    if (s.battle?.flash?.priority === 'p2') s = act(s, { type: 'passFlash', player: 'p2' });
    s = act(s, { type: 'activate', player: 'p1', cardId: sig, source: src });
    s = settle(s, [lone]);
    expect(s.cards[sig]!.braves).toContain(lone);
    expect(s.players.p1.field).not.toContain(lone);
    expect(s.cards[sig]!.state).toBe('refresh');
  });

  it('เรกูลัส: อัลติเมทที่รวมร่างถูกสปิริตไม่รวมร่างของคู่แข่งทำลาย = คงอยู่แบบเสื่อมสภาพ (เทิร์นละครั้ง)', () => {
    let s = setup();
    const ult = put(s, 'p1', no('จักรกลศึกนักดาบ เฟรย์'), 1); // 4000
    brave(s, ult, no('โล่เกราะสิงห์ เรกูลัส')); // +1000 = 5000
    const big = put(s, 'p2', no('อัลติเมท ดาร์ก-ไทรันโนซอรัส'), 1); // อัลติเมทไม่รวมร่าง 11000
    s.turnPlayer = 'p2';
    s.phase = 'main';
    s = act(s, { type: 'endMain', player: 'p2' });
    s = settle(act(s, { type: 'declareAttack', player: 'p2', attackerId: big }));
    s = passFlash(s);
    s = settle(act(s, { type: 'declareBlock', player: 'p1', blockerId: ult }));
    for (let i = 0; i < 10 && (s.battle?.flash || s.choice); i++) {
      if (s.choice?.kind === 'option') s = choose(s, s.choice.options.findIndex((o) => !o.startsWith('ไม่')));
      else if (s.choice) s = settle(s);
      else s = passFlash(s);
    }
    expect(s.players.p1.field).toContain(ult);
    expect(s.cards[ult]!.state).toBe('exhausted');
  });

  it('ซิลลิมาไนต์ Lv4: แอทแท็คสเต็ปของคู่แข่ง สปิริตเจ็ม 1 เม็ดโจมตีไม่ทำให้ไลฟ์ลด', () => {
    let s = setup();
    put(s, 'p1', no('อัลติเมท ซิลลิมาไนต์'), 3);
    const atk = put(s, 'p2', DARIU, 1);
    s.turnPlayer = 'p2';
    s.phase = 'main';
    s = act(s, { type: 'endMain', player: 'p2' });
    s = settle(act(s, { type: 'declareAttack', player: 'p2', attackerId: atk }));
    s = passFlash(s);
    s = act(s, { type: 'noBlock', player: 'p1' });
    s = settle(passFlash(s));
    expect(s.players.p1.life.length).toBe(5);
  });

  it('เด็คเมาน์เทน: เมนสเต็ป สัญลักษณ์ลดคอสต์ที่ไม่ใช่ขาว/ฟ้า ของการ์ดคอสต์ไม่เกิน 3 ถือว่าไม่มี', () => {
    const s = setup();
    put(s, 'p1', DARIU, 1); // เจ็มแดง 1
    const mono = db.get(no('โมโนนิคัส')); // คอสต์ 3 ลด แดง2 เขียว1
    s.phase = 'main';
    expect(payableCost(s, db, 'p1', mono)).toBe(2);
    put(s, 'p2', no('เด็คเมาน์เทน'), 0);
    expect(payableCost(s, db, 'p1', mono)).toBe(3);
  });

  it('ไดเมนชันชิลด์ (เบิร์ส): ไลฟ์ลดจากสปิริตไม่รวมร่าง → จ่ายคอสต์ใช้ Flash = ทำลายผู้โจมตีนั้น และจบแอทแท็คสเต็ปเมื่อจบการต่อสู้', () => {
    let s = setup();
    const ds = card(s, 'p1', no('ไดเมนชันชิลด์'), 'hand');
    s.players.p1.hand.pop();
    s.players.p1.burst = ds;
    const atk = put(s, 'p2', DARIU, 1);
    s.turnPlayer = 'p2';
    s.phase = 'main';
    s = act(s, { type: 'endMain', player: 'p2' });
    s = settle(act(s, { type: 'declareAttack', player: 'p2', attackerId: atk }));
    s = passFlash(s);
    s = act(s, { type: 'noBlock', player: 'p1' });
    s = passFlash(s);
    for (let i = 0; i < 10 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'option') s = choose(s, c.options.findIndex((o) => !o.startsWith('ไม่')));
      else s = settle(s);
    }
    expect(s.players.p2.field).not.toContain(atk);
    expect(s.turnPlayer === 'p1' || s.phase !== 'attack').toBe(true);
  });

  it('อัลติเมท กริฟฟอน [รวมร่าง]: U Trigger ทำงานเพิ่มตามจำนวนเจ็มม่วงของเรา', () => {
    let s = setup();
    const ult = put(s, 'p1', no('อัลติเมท กริฟฟอน'), 2); // Lv4
    brave(s, ult, no('โล่เกราะสิงห์ เรกูลัส'));
    put(s, 'p1', no('ซีฮอร์ส แทงเกอร์'), 2); // Lv2 เจ็มขาวถือว่าม่วงด้วย = เจ็มม่วง 1
    put(s, 'p2', DARIU, 3);
    const deck = s.players.p2.deck.length;
    s = attack(toAttack(s), ult);
    for (let i = 0; i < 12 && s.choice; i++) s = settle(s);
    expect(deck - s.players.p2.deck.length).toBe(2);
  });

  it('อัลติเมท กริฟฟอน [รวมร่าง]: U Trigger ที่เพิ่มทำทีละครั้ง เอฟเฟกต์ที่เกิดจากครั้งก่อน (ไฮเปอร์โนวา-ดราก้อน) ทำจบก่อนครั้งถัดไป (Q193592 / Q193622)', () => {
    let s = setup();
    const ult = put(s, 'p1', no('อัลติเมท กริฟฟอน'), 2); // Lv4
    brave(s, ult, no('โล่เกราะสิงห์ เรกูลัส'));
    put(s, 'p1', no('ซีฮอร์ส แทงเกอร์'), 2); // เจ็มม่วง 1
    const hn = put(s, 'p1', no('ไฮเปอร์โนวา-ดราก้อน'), 1);
    put(s, 'p2', DARIU, 3);
    // ใบบนสุดเด็คคู่แข่งคอสต์ต่ำ = ฮิต
    top(s, 'p2', DARIU);
    top(s, 'p2', DARIU);
    const from = s.log.length;
    s = attack(toAttack(s), ult);
    for (let i = 0; i < 20 && s.choice; i++) s = settle(s);
    const ev = s.log.slice(from).map((e) => (e.type === 'milled' ? 'U' : e.type === 'effectResolving' && e.cardId === hn ? 'H' : '')).filter(Boolean);
    // U Trigger ฮิต → ไฮเปอร์โนวาทำงาน → U Trigger ครั้งถัดไป (ไม่ใช่ U U H H)
    expect(ev.slice(0, 3)).toEqual(['U', 'H', 'U']);
  });

  it('ฟ็อกซ์เซเบอร์: ถูกวางที่แทรชโดย U Trigger ของคู่แข่ง = Guard แล้วขึ้นมือ', () => {
    let s = setup();
    const ult = put(s, 'p1', no('อัลติเมท ดาร์ก-ไทรันโนซอรัส'), 1);
    const target = put(s, 'p2', DARIU, 1);
    const fox = top(s, 'p2', no('ฟ็อกซ์เซเบอร์'));
    s = attack(toAttack(s), ult);
    s = settle(s, [target]);
    expect(s.players.p2.field).toContain(target);
    expect(s.players.p2.hand).toContain(fox);
  });
});

describe('Booster Set 24 (BS29 ม่วง)', () => {
  /** p2 เป็นเจ้าของเทิร์น อยู่ในแอทแท็คสเต็ป แล้วประกาศโจมตี */
  const p2Attack = (s0: GameState, attackerId: string) => {
    let s = s0;
    s.turnPlayer = 'p2';
    s.phase = 'main';
    s = act(s, { type: 'endMain', player: 'p2' });
    return settle(act(s, { type: 'declareAttack', player: 'p2', attackerId }));
  };

  it('เคียวอสรพิษพิษ อัลฟาร์ด: อัลติเมทที่รวมร่างโจมตีแล้วแพ้เทียบ BP ฝ่ายเดียว = ทำลายผู้ป้องกัน', () => {
    let s = setup();
    const ult = put(s, 'p1', no('จักรกลศึกนักดาบ เฟรย์'), 1); // 4000 + 1000
    brave(s, ult, no('เคียวอสรพิษพิษ อัลฟาร์ด'));
    const big = put(s, 'p2', no('หกจักรพรรดิยักษ์ โบน-เซนทอรัส'), 1); // 10000
    s = settle(attack(toAttack(s), ult));
    s = passFlash(s);
    s = settle(act(s, { type: 'declareBlock', player: 'p2', blockerId: big }));
    s = settle(passFlash(s));
    expect(s.players.p1.field).not.toContain(ult);
    expect(s.players.p2.field).not.toContain(big);
  });

  it('กอธิค-กราฟ [รวมร่าง]: ถูกทำลายโดยคู่แข่ง ทิ้งการ์ดม่วง 2 ใบ = คงอยู่แบบฟื้นสภาพ', () => {
    let s = setup();
    const g = put(s, 'p1', no('กอธิค-กราฟ'), 3); // Lv2 8000
    brave(s, g, no('หอกอัศวินดวงดาว แกครักซ์')); // +3000
    card(s, 'p1', no('อัศวินตกสวรรค์ ซิน'), 'hand');
    card(s, 'p1', no('อัศวินตกสวรรค์ มามอน'), 'hand');
    const big = put(s, 'p2', no('หกจักรพรรดิยักษ์ ดิพโพลด็อกซ์'), 4); // Lv2 20000
    s = p2Attack(s, big);
    s = passFlash(s);
    s = act(s, { type: 'declareBlock', player: 'p1', blockerId: g });
    for (let i = 0; i < 10 && (s.battle?.flash || s.choice); i++) {
      if (s.choice?.kind === 'multiCard') s = choose(s, { cards: s.choice.candidates.slice(0, 2) } as never);
      else if (s.choice?.kind === 'option') s = choose(s, s.choice.options.findIndex((o) => !o.startsWith('ไม่')));
      else if (s.choice) s = settle(s);
      else s = passFlash(s);
    }
    expect(s.players.p1.field).toContain(g);
    expect(s.cards[g]!.state).toBe('refresh');
  });

  it('ป่าเสียบหอก: Poison Blade วางการ์ดใต้สปิริตคู่แข่ง = จั่ว 1 (เทิร์นละครั้ง) · Lv2 ตัวที่มีการ์ดใต้ฟื้นสภาพไม่ได้', () => {
    let s = setup();
    put(s, 'p1', no('ป่าเสียบหอก'), 1); // Lv2
    const sat = put(s, 'p1', no('เทพอัศวินตกสวรรค์ แซทเทิร์น'), 1);
    const foe = put(s, 'p2', DARIU, 1);
    const hand = s.players.p1.hand.length;
    s = attack(toAttack(s), sat);
    for (let i = 0; i < 10 && s.choice; i++) s = settle(s, [foe]);
    expect(s.cards[foe]!.under?.length).toBe(2);
    expect(s.players.p1.hand.length).toBe(hand + 1);
    // ใช้ไปแล้วในเทิร์นนี้: ไม่ขึ้น "ทำงาน" อีก (รายงานผู้เล่น 83.0.0: เห็นเหมือนทำงานหลายครั้ง)
    const forest = s.players.p1.field.find((id) => s.cards[id]!.cardNo === no('ป่าเสียบหอก'))!;
    expect(s.log.filter((e) => e.type === 'abilityTriggered' && e.cardId === forest)).toHaveLength(1);
    s.cards[foe]!.state = 'exhausted';
    expect(noRefreshSource(s, db, foe, true)).toBeTruthy();
  });

  it('เกราะดาวจักรพรรดิอสรพิษ เบรฟพิออซ: อัญเชิญแล้วนำคอร์ไลฟ์ 2 เม็ดไปแทรช = ทำลายสปิริต/อัลติเมทคู่แข่ง 2 ตัว', () => {
    let s = setup();
    const a = put(s, 'p2', DARIU, 1);
    const b = put(s, 'p2', DARIU, 1);
    const piose = card(s, 'p1', no('เกราะดาวจักรพรรดิอสรพิษ เบรฟพิออซ'), 'hand');
    s = act(s, { type: 'summon', player: 'p1', cardId: piose, payment: s.players.p1.reserve.slice(0, 8), placement: s.players.p1.reserve.slice(8, 9) });
    s = option(s, 'นำคอร์ไลฟ์ 2 เม็ด');
    for (let i = 0; i < 6 && s.choice; i++) s = settle(s, [a, b]);
    expect(s.players.p1.life.length).toBe(3);
    expect(s.players.p2.field).not.toContain(a);
    expect(s.players.p2.field).not.toContain(b);
  });

  it('อัลติเมท โบน-ท็อปส์ Lv4: แอทแท็คสเต็ปของคู่แข่ง อัลติเมทคู่แข่งฟื้นสภาพด้วยเอฟเฟกต์ = ส่งคอร์อัลติเมทคู่แข่งทุกตัว ตัวละ 1 เม็ด', () => {
    let s = setup();
    put(s, 'p1', no('อัลติเมท โบน-ท็อปส์'), 4); // Lv5 (U Trigger ของกริฟฟอนถอดได้ 1 เม็ด)
    const griffon = put(s, 'p2', no('อัลติเมท กริฟฟอน'), 3); // Lv4
    const other = put(s, 'p2', no('อัลติเมท ดาร์ก-ไทรันโนซอรัส'), 3);
    put(s, 'p2', no('ฟ็อกซ์เซเบอร์'), 2); // Lv2: กริฟฟอนโจมตี = ฟื้นสภาพได้
    s = p2Attack(s, griffon);
    for (let i = 0; i < 10 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'option') {
        const k = c.options.findIndex((o) => o.startsWith('ฟื้นสภาพ'));
        s = choose(s, k >= 0 ? k : 0);
      } else s = settle(s);
    }
    expect(s.cards[griffon]!.cores.length).toBe(2);
    expect(s.cards[other]!.cores.length).toBe(2);
  });

  it('หกจักรพรรดิยักษ์ โบน-เซนทอรัส: โจมตี = ส่งคอร์สปิริตคู่แข่ง 3 ตัว ตัวละ 1 เม็ด', () => {
    let s = setup();
    const bone = put(s, 'p1', no('หกจักรพรรดิยักษ์ โบน-เซนทอรัส'), 3);
    const foes = [put(s, 'p2', DARIU, 3), put(s, 'p2', DARIU, 3), put(s, 'p2', DARIU, 3)];
    s = attack(toAttack(s), bone);
    expect(s.choice?.kind).toBe('distribute');
    const c = s.choice as Extract<typeof s.choice, { kind: 'distribute' }>;
    expect(foes.every((id) => c.caps[id] === 1)).toBe(true);
    s = choose(s, { alloc: Object.fromEntries(foes.map((id) => [id, 1])) } as never);
    s = settle(s);
    expect(foes.map((id) => s.cards[id]!.cores.length)).toEqual([2, 2, 2]);
  });

  it('ซอร์ดเบรกเกอร์: ทำลายเบรฟของอัลติเมทรวมร่างคู่แข่ง (ไม่เลือกเบรฟของสปิริต) แล้วจั่ว 1', () => {
    let s = setup();
    const ult = put(s, 'p2', no('จักรกลศึกนักดาบ เฟรย์'), 1);
    const b1 = brave(s, ult, no('โล่เกราะสิงห์ เรกูลัส'));
    const sp = put(s, 'p2', DARIU, 3);
    brave(s, sp, no('หอกอัศวินดวงดาว แกครักซ์'));
    const sb = card(s, 'p1', no('ซอร์ดเบรกเกอร์'), 'hand');
    const hand = s.players.p1.hand.length;
    s = act(s, { type: 'useMagic', player: 'p1', cardId: sb, payment: s.players.p1.reserve.slice(0, 4) });
    if (s.choice?.kind === 'card') {
      expect(s.choice.candidates).toEqual([b1]);
      s = choose(s, b1);
    }
    s = settle(s);
    expect(s.cards[ult]!.braves).toEqual([]);
    expect(s.players.p1.hand.length).toBe(hand - 1 + 1);
  });
});

describe('Booster Set 24 (BS29 ม่วง) เพิ่มเติม', () => {
  it('นักวิจัย ฟลิก: นักวิจัยของเราถูกทำลายโดยเอฟเฟกต์คู่แข่ง = นับตัวที่ถูกทำลายด้วย', () => {
    let s = setup();
    put(s, 'p1', no('นักวิจัย ฟลิก'), 1);
    const euro = put(s, 'p1', no('นักวิจัย เอวโร'), 1);
    const foe = put(s, 'p2', DARIU, 5);
    const src = put(s, 'p2', DARIU, 1);
    s.turnPlayer = 'p2';
    s.phase = 'main';
    // เอวโรไม่รับผลเอฟเฟกต์สปิริต/เมจิคคู่แข่ง: ใช้เน็กซัสของคู่แข่งเป็นต้นเหตุแทน
    s.cards[src]!.cardNo = no('ศิลาดาบเจาะปฐพี');
    s.queue = [{ controller: 'p2', sourceId: src, steps: [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'], family: 'นักวิจัย' } }], paidWithSoul: false, trashWhenDone: false }];
    s = act(s, { type: 'endMain', player: 'p2' });
    for (let i = 0; i < 10 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'card' && c.candidates.includes(euro)) s = choose(s, euro);
      else if (c.kind === 'distribute') s = choose(s, { alloc: { [foe]: c.total } } as never);
      else s = settle(s, [foe]);
    }
    expect(s.players.p1.field).not.toContain(euro);
    expect(s.cards[foe]!.cores.length).toBe(5 - 2);
  });

  it('นักวิจัย เอวโร: ไม่กันเอฟเฟกต์ "เมื่อเบรฟนี้ถูกอัญเชิญ" ของเบรฟที่ลงเดี่ยว (คู่มือทางการ Q&A เบรฟ Q2: ยังเป็นเอฟเฟกต์ของเบรฟ)', () => {
    let s = setup();
    s.phase = 'main';
    const e1 = put(s, 'p2', no('นักวิจัย เอวโร'), 1); // Lv1 BP 3000
    const e2 = put(s, 'p2', no('นักวิจัย เอวโร'), 2); // Lv2 BP 4000 (Charge ไชนิ่ง-ซอร์ด +1000 = ขอบเขต 4000)
    const sword = card(s, 'p1', no('ดาบศักดิ์สิทธิ์แห่งแสง ไชนิ่ง-ซอร์ด'), 'hand');
    const hand = s.players.p1.hand.length;
    const cost = payableCost(s, db, 'p1', db.get(no('ดาบศักดิ์สิทธิ์แห่งแสง ไชนิ่ง-ซอร์ด')));
    const r = s.players.p1.reserve;
    s = act(s, { type: 'summon', player: 'p1', cardId: sword, payment: r.slice(0, cost), placement: r.slice(cost, cost + 1) });
    s = settle(s);
    expect(s.players.p1.field).toContain(sword);
    expect(s.players.p2.field).not.toContain(e1);
    expect(s.players.p2.field).not.toContain(e2);
    expect(s.players.p1.hand.length).toBe(hand - 1 + 2);
  });

  it('เบรฟพิออซ [รวมร่าง]: สปิริตคู่แข่งสูญสลายโดยเอฟเฟกต์ของเรา (แอทแท็คสเต็ปของเรา) = คู่แข่งทิ้งการ์ดในมือ 1 ใบ', () => {
    let s = setup();
    const host = put(s, 'p1', no('กอธิค-กราฟ'), 1);
    brave(s, host, no('เกราะดาวจักรพรรดิอสรพิษ เบรฟพิออซ'));
    const atk = put(s, 'p1', no('นักดาบเลือดร้อน ริวแมน เบอร์ซิคาร่า'), 1);
    brave(s, atk, no('หน้าไม้มังกร ราสตาบาน'));
    const foe = put(s, 'p2', DARIU, 1);
    const hand = s.players.p2.hand.length;
    s = attack(toAttack(s), atk);
    for (let i = 0; i < 10 && s.choice; i++) s = settle(s, [foe]);
    expect(s.players.p2.field).not.toContain(foe);
    expect(s.players.p2.hand.length).toBe(hand - 1);
  });
});

describe('Booster Set 24 (BS29 เขียว)', () => {
  it('นักวิจัย ราเท็น: สปิริต [นักวิจัย] ของเราโจมตี = คู่แข่งสั่งใช้เบิร์สไม่ได้ในการต่อสู้นั้น', () => {
    let s = setup();
    const raten = put(s, 'p1', no('นักวิจัย ราเท็น'), 1);
    s = settle(attack(toAttack(s), raten));
    expect(s.battle?.noBurst).toBe('p2');
  });

  it('วานรเทพ เอเตะ Rush ฟ้า: ในเทิร์นนี้ คู่แข่งใช้ได้เฉพาะเมจิคที่สีตรงกับเจ็มบนฟิลด์ของตัวเอง', async () => {
    const { magicBanned } = await import('../src/rules');
    let s = setup();
    put(s, 'p1', no('เนโกะจาลัน'), 1); // Lv1 เจ็มถือว่าเป็นสีฟ้าด้วย = เงื่อนไข Rush ฟ้า
    put(s, 'p2', DARIU, 1); // เจ็มแดงบนฟิลด์ของคู่แข่ง
    const ete = card(s, 'p1', no('วานรเทพ เอเตะ'), 'hand');
    const def = db.get(no('วานรเทพ เอเตะ'));
    const cost = payableCost(s, db, 'p1', def);
    s = settle(act(s, { type: 'summon', player: 'p1', cardId: ete, payment: s.players.p1.reserve.slice(0, cost), placement: s.players.p1.reserve.slice(cost, cost + 1) }));
    expect(s.magicGemColorBans).toEqual([{ player: 'p2', turn: s.turn }]);
    expect(magicBanned(s, 'p2', db, db.get(no('ไบน์ดิ้งทรี')))).toBe(true); // เมจิคเขียว: ไม่มีเจ็มเขียว
    expect(magicBanned(s, 'p2', db, db.get(no('โซลออร่า')))).toBe(false); // เมจิคแดง: มีเจ็มแดง
  });

  it('ต้นไม้เฒ่าสีหยก: คู่แข่งจั่วด้วยเอฟเฟกต์ได้ครั้งละ 1 ใบ · Lv2 [มนุษย์แมลง] ถือว่ามีคำว่า "สี่เกราะสวรรค์" ในชื่อ', async () => {
    const { matchesFilter } = await import('../src/rules');
    let s = setup();
    const tree = put(s, 'p2', no('ต้นไม้เฒ่าสีหยก'), 0);
    const magic = card(s, 'p1', no('คาบุริว ดรอว์'), 'hand'); // [Main] จั่ว 2 ใบ
    const hand = s.players.p1.hand.length;
    const def = db.get(no('คาบุริว ดรอว์'));
    s = settle(act(s, { type: 'useMagic', player: 'p1', cardId: magic, payment: s.players.p1.reserve.slice(0, payableCost(s, db, 'p1', def)), timing: 'main' }));
    expect(s.players.p1.hand.length).toBe(hand - 1 + 1);
    // ชื่อแฝง: Lv1 ยังไม่มีผล · Lv2 (คอร์ 2) มีผลกับสปิริตเผ่า [มนุษย์แมลง] ของเจ้าของเน็กซัส ทั้งบนฟิลด์และในมือ
    const ant = put(s, 'p2', no('หกจักรพรรดิยักษ์ กิกัส-แอนต์แมน'), 1);
    const antHand = card(s, 'p2', no('นักวิจัย ราเท็น'), 'hand');
    const f = { nameIncludes: ['สี่เกราะสวรรค์'] };
    expect(matchesFilter(s, db, ant, f)).toBe(false);
    for (const c of ['tc1', 'tc2']) {
      s.cores[c] = { id: c, owner: 'p2', isSoul: false };
      s.cards[tree]!.cores.push(c);
    }
    expect(matchesFilter(s, db, ant, f)).toBe(true);
    expect(matchesFilter(s, db, antHand, f)).toBe(true);
    expect(matchesFilter(s, db, put(s, 'p2', DARIU, 1), f)).toBe(false);
  });

  it('เทนากะโคกาเนะ Flash: ย้ายเบรฟ [ดาบกระบี่] ที่อยู่เดี่ยวบนฟิลด์ ไปรวมร่างกับอัลติเมทที่ไม่ได้รวมร่าง', () => {
    let s = setup();
    const tena = put(s, 'p1', no('ปรมาจารย์ดาบด้วงเกราะ เทนากะโคกาเนะ'), 3); // Lv2
    const ult = put(s, 'p1', no('อัลติเมท ฮาชิบิโร'), 1);
    const sirius = put(s, 'p1', no('หอกอสูรดารา ซิเรียส'), 1); // เบรฟอยู่เดี่ยวเป็นสปิริต (คอสต์ 4: เงื่อนไขรวมร่าง คอสต์ ≥3)
    const reserve = s.players.p1.reserve.length;
    s = settle(attack(toAttack(s), tena));
    if (s.battle?.flash?.priority === 'p2') s = act(s, { type: 'passFlash', player: 'p2' });
    const src = db.get(no('ปรมาจารย์ดาบด้วงเกราะ เทนากะโคกาเนะ')).abilities.find((a) => a.kind === 'activated')!.source;
    s = act(s, { type: 'activate', player: 'p1', cardId: tena, source: src });
    expect(s.choice).toMatchObject({ kind: 'card', candidates: [sirius] });
    s = choose(s, sirius);
    expect(s.choice).toMatchObject({ kind: 'card', candidates: [ult] });
    s = choose(s, ult);
    expect(s.cards[ult]!.braves).toEqual([sirius]);
    expect(s.players.p1.field).not.toContain(sirius);
    expect(s.players.p1.reserve.length).toBe(reserve + 1); // คอร์บนเบรฟกลับรีเสิร์ฟ
  });

  it('อัลติเมท แมนทิส (ผลฮิต): ในเทิร์นนี้ การโจมตีของสปิริตสีเขียวของเราทำให้ไลฟ์คู่แข่งลดลง → ส่งคอร์ไลฟ์คู่แข่งเพิ่ม 1 เม็ด', () => {
    let s = setup();
    const green = put(s, 'p1', no('ทาเทกามิ วูล์ฟ'), 1); // สปิริตเขียว เจ็ม 1
    const red = put(s, 'p1', DARIU, 1);
    s.turnTriggers = [{ player: 'p1', turn: s.turn, on: 'allyAttackHitLife', filter: { types: ['spirit', 'ultimate', 'brave'], anyOf: [{ color: 'red' }, { color: 'green' }, { color: 'blue' }] }, steps: [{ do: 'opponentLifeToReserve', count: 1 }], sourceId: green, paidWithSoul: false }];
    const life = s.players.p2.life.length;
    s = toAttack(s);
    s = settle(passFlash(attack(s, green)));
    if (s.battle?.step === 'declareBlock') s = settle(passFlash(act(s, { type: 'noBlock', player: 'p2' })));
    expect(s.players.p2.life.length).toBe(life - 2);
    void red;
  });
});

describe('ต้นไม้เฒ่าสีหยก (Q&A ทางการ BS29-068)', () => {
  it('Q22650: เบิร์สดรอว์ (จั่ว 2) แล้วจ่ายคอสต์ใช้เอฟเฟกต์เมน (จั่ว 2) = จั่วได้รวม 1 ใบต่อเอฟเฟกต์', () => {
    let s = setup();
    put(s, 'p2', no('ต้นไม้เฒ่าสีหยก'), 0);
    const burst = card(s, 'p1', no('เบิร์สดรอว์'), 'hand');
    s.players.p1.hand = s.players.p1.hand.filter((x) => x !== burst);
    s.players.p1.burst = burst;
    s.turnPlayer = 'p2';
    s.phase = 'main';
    const hiren = card(s, 'p2', no('องเมียวจิดูดเลือด ฮิเร็น'), 'hand'); // เมื่อถูกอัญเชิญ: จั่ว 1 (ของ p2 เอง ไม่ถูกจำกัด)
    const def = db.get(no('องเมียวจิดูดเลือด ฮิเร็น'));
    const cost = payableCost(s, db, 'p2', def);
    s = act(s, { type: 'summon', player: 'p2', cardId: hiren, payment: s.players.p2.reserve.slice(0, cost), placement: s.players.p2.reserve.slice(cost, cost + 1) });
    const hand = s.players.p1.hand.length;
    s = option(s, 'เปิด Burst');
    // จ่ายคอสต์เพื่อใช้เอฟเฟกต์เมน
    if (s.choice?.kind === 'payCost') s = pay(s);
    s = settle(s);
    expect(s.players.p1.hand.length).toBe(hand + 1);
  });
});

describe('Booster Set 24 (BS29 เหลือง)', () => {
  it('เคปเพนตันฝึกหัดเวทมนตร์: แอทแท็คสเต็ปของคู่แข่ง อัลติเมทของคู่แข่งที่ฟื้นสภาพ = ถูกทำลาย (นอกแอทแท็คสเต็ปไม่มีผล)', async () => {
    const { refreshByEffect } = await import('../src/effects');
    let s = setup();
    put(s, 'p2', no('เคปเพนตันฝึกหัดเวทมนตร์'), 1);
    const ult = put(s, 'p1', no('อัลติเมท อีซึนะ'), 1);
    s.cards[ult]!.state = 'exhausted';
    refreshByEffect({ s, db, events: [] }, ult, ult);
    expect(s.players.p1.field).toContain(ult); // เมนสเต็ป
    s = toAttack(s);
    s.cards[ult]!.state = 'exhausted';
    refreshByEffect({ s, db, events: [] }, ult, ult);
    expect(s.players.p1.field).not.toContain(ult);
  });

  it('อัลติเมท บีฮีมอธ: ในมือถือว่าเป็นการ์ดสปิริตด้วย (บนฟิลด์ไม่ใช่)', async () => {
    const { matchesFilter } = await import('../src/rules');
    const s = setup();
    const inHand = card(s, 'p1', no('อัลติเมท บีฮีมอธ'), 'hand');
    const onField = put(s, 'p1', no('อัลติเมท บีฮีมอธ'), 1);
    expect(matchesFilter(s, db, inHand, { types: ['spirit'] })).toBe(true);
    expect(matchesFilter(s, db, onField, { types: ['spirit'] })).toBe(false);
  });

  it('หอดนตรีริธมิค: สปิริตคอสต์ไม่เกิน 3 ถือว่าไม่มี Spirit Soul (ลดคอสต์อัลติเมทไม่ได้ · ตัวกรอง "มี Spirit Soul" ไม่นับ)', async () => {
    const { matchesFilter } = await import('../src/rules');
    const s = setup();
    const soul = put(s, 'p1', no('บูแบล็ค'), 1); // Spirit Soul เหลือง
    const def = db.get(no('อัลติเมท อีซึนะ'));
    const withSoul = payableCost(s, db, 'p1', def);
    expect(matchesFilter(s, db, soul, { textIncludes: ['Spirit Soul'] })).toBe(true);
    put(s, 'p2', no('หอดนตรีริธมิค'), 0);
    expect(payableCost(s, db, 'p1', def)).toBe(withSoul + 1);
    // ถือว่าไม่มี Spirit Soul ไปเลย: เอฟเฟกต์ที่อ้าง "สปิริตที่มี Spirit Soul" ก็ไม่นับ
    expect(matchesFilter(s, db, soul, { textIncludes: ['Spirit Soul'] })).toBe(false);
  });

  it('เฮฟเวนส์พันนิช: คอสต์ที่เราเปิด ≥ คู่แข่ง = BP-15000 · การ์ดที่เปิดไปใต้สุดเด็ค', () => {
    let s = setup();
    const target = put(s, 'p2', no('หกจักรพรรดิยักษ์ ซีซ'), 1);
    const mine = top(s, 'p1', no('หกจักรพรรดิยักษ์ ซีซ')); // คอสต์ 12
    const theirs = top(s, 'p2', DARIU); // คอสต์ 1
    const magic = card(s, 'p1', no('เฮฟเวนส์พันนิช'), 'hand');
    const def = db.get(no('เฮฟเวนส์พันนิช'));
    s = settle(act(s, { type: 'useMagic', player: 'p1', cardId: magic, payment: s.players.p1.reserve.slice(0, payableCost(s, db, 'p1', def)), timing: 'flash' }), [target]);
    expect(currentBp(s, db, target)).toBe(10000 - 15000 < 0 ? 0 : 10000 - 15000);
    expect(s.players.p1.deck.at(-1)).toBe(mine);
    expect(s.players.p2.deck.at(-1)).toBe(theirs);
  });

  it('โอลิเวียล: รวมร่างเบรฟ [ดาบกระบี่] ได้ไม่สนเงื่อนไข · โจมตี = ให้เอฟเฟกต์เมื่ออัญเชิญของเบรฟนั้นทำงาน (เทิร์นละ 1)', () => {
    let s = setup();
    const oli = put(s, 'p1', no('ปรมาจารย์ดาบนักดนตรี โอลิเวียล'), 1);
    expect(braveFits(db.get(no('ดาบเทพดาวศุกร์ วีนัสเซเบอร์')), db.get(no('ปรมาจารย์ดาบนักดนตรี โอลิเวียล')), { state: s, db, hostId: oli })).toBe(true); // ปกติรวมร่างกับอัลติเมทเท่านั้น
    brave(s, oli, no('หอกอสูรดารา ซิเรียส')); // เมื่ออัญเชิญ: คู่แข่งเลือกเสื่อมสภาพสปิริตของตัวเอง 2 ตัว
    const a = put(s, 'p2', DARIU, 1);
    const b = put(s, 'p2', DARIU, 1);
    s = attack(toAttack(s), oli);
    for (let i = 0; i < 6 && s.choice?.kind === 'option'; i++) {
      const c = s.choice;
      s = choose(s, Math.max(0, c.options.findIndex((o) => o.startsWith('ให้เอฟเฟกต์'))));
    }
    s = settle(s);
    expect(s.cards[a]!.state).toBe('exhausted');
    expect(s.cards[b]!.state).toBe('exhausted');
    expect(s.usedOncePerTurn).toContain(`${oli}:bs24-olivier`);
  });

  it('โอลิเวียล: เบรฟ [ดาบกระบี่] ที่รวมร่างกับอัลติเมทเท่านั้น (ไกอาโนะโฮโกะ) อยู่บนสนามในรูปแบบสปิริต ย้ายมารวมร่างได้ (รายงานผู้เล่น 86.0.0)', () => {
    let s = setup();
    s.phase = 'main';
    const oli = put(s, 'p1', no('ปรมาจารย์ดาบนักดนตรี โอลิเวียล'), 2);
    const gaia = put(s, 'p1', no('ดาบเทพพิภพ ไกอาโนะโฮโกะ'), 1);
    s = act(s, { type: 'brave', player: 'p1', braveId: gaia, hostId: oli });
    expect(s.cards[oli]!.braves).toContain(gaia);
    expect(s.players.p1.field).not.toContain(gaia);
    // สปิริตอื่นที่ไม่มีเอฟเฟกต์ไม่สนเงื่อนไข ยังรวมร่างไม่ได้
    let t = setup();
    t.phase = 'main';
    const other = put(t, 'p1', DARIU, 1);
    const gaia2 = put(t, 'p1', no('ดาบเทพพิภพ ไกอาโนะโฮโกะ'), 1);
    expect(applyAction(t, { type: 'brave', player: 'p1', braveId: gaia2, hostId: other }, db).ok).toBe(false);
  });

  it('เบอร์ซิคาร่า: อัญเชิญมาร์สบริงเกอร์ (รวมร่างกับอัลติเมทเท่านั้น) จากมือมารวมร่างได้ (รายงานผู้เล่น 86.0.0)', () => {
    let s = setup();
    s.phase = 'main';
    const bers = put(s, 'p1', no('นักดาบเลือดร้อน ริวแมน เบอร์ซิคาร่า'), 1);
    const mars = card(s, 'p1', no('ดาบเทพดาวอังคาร มาร์สบริงเกอร์'), 'hand');
    const cost = payableCost(s, db, 'p1', db.get(s.cards[mars]!.cardNo), baseCost(s, db, mars));
    s = act(s, { type: 'summon', player: 'p1', cardId: mars, payment: s.players.p1.reserve.slice(0, cost), placement: [], braveOnto: bers });
    expect(s.cards[bers]!.braves).toContain(mars);
  });

  it('สปิก้า: นำเมจิคจากแทรชไปวางนอกมือ ไม่นับว่ามือเพิ่ม (เกาะโรงงานในทะเลปรอทของคู่แข่งไม่บังคับทิ้ง · กติกา 14 ข้อ 1 · ผู้เล่นรายงาน 86.2.0)', () => {
    let s = setup();
    put(s, 'p2', no('เกาะโรงงานในทะเลปรอท'), 1);
    const magic = card(s, 'p1', no('เฮฟเวนส์พันนิช'), 'trashCards');
    const keep = card(s, 'p1', DARIU, 'hand');
    const spica = card(s, 'p1', no('คทาวิญญาณดารา สปิก้า'), 'hand');
    const cost = payableCost(s, db, 'p1', db.get(no('คทาวิญญาณดารา สปิก้า')));
    s = settle(act(s, { type: 'summon', player: 'p1', cardId: spica, payment: s.players.p1.reserve.slice(0, cost), placement: s.players.p1.reserve.slice(cost, cost + 1) }));
    expect(s.shownCards).toContain(magic);
    expect(s.players.p1.hand).toContain(keep);
    expect(s.log.some((e) => e.type === 'discarded')).toBe(false);
  });

  it('สปิก้า: เมื่ออัญเชิญ นำเมจิคจากแทรชไปวางนอกมือ · รวมร่างอัลติเมทโจมตี = เอฟเฟกต์ Flash ของเมจิคคอสต์ 5 นอกมือทำงาน (การ์ดอยู่นอกมือต่อ)', () => {
    let s = setup();
    const magic = card(s, 'p1', no('เฮฟเวนส์พันนิช'), 'trashCards');
    const spica = card(s, 'p1', no('คทาวิญญาณดารา สปิก้า'), 'hand');
    const def = db.get(no('คทาวิญญาณดารา สปิก้า'));
    const cost = payableCost(s, db, 'p1', def);
    s = settle(act(s, { type: 'summon', player: 'p1', cardId: spica, payment: s.players.p1.reserve.slice(0, cost), placement: s.players.p1.reserve.slice(cost, cost + 1) }));
    expect(s.players.p1.hand).toContain(magic);
    expect(s.shownCards).toContain(magic);
    // รวมร่างกับอัลติเมท แล้วโจมตี
    const ult = put(s, 'p1', no('อัลติเมท บีฮีมอธ'), 1);
    s.players.p1.field = s.players.p1.field.filter((x) => x !== spica);
    s.cards[spica]!.cores = [];
    s.cards[ult]!.braves.push(spica);
    const target = put(s, 'p2', no('หกจักรพรรดิยักษ์ ซีซ'), 1);
    top(s, 'p1', no('หกจักรพรรดิยักษ์ ซีซ'));
    top(s, 'p2', DARIU);
    s = attackFirst(toAttack(s), ult, (e) => e.sourceId === spica);
    for (let i = 0; i < 6 && s.choice?.kind === 'option'; i++) {
      const c = s.choice;
      const k = c.options.findIndex((o) => o.startsWith('ให้เอฟเฟกต์'));
      s = choose(s, Math.max(0, k));
      if (k >= 0) break;
    }
    s = settle(s, [magic, target]);
    expect(s.shownCards).toContain(magic);
    expect(s.players.p1.hand).toContain(magic);
    expect(s.cards[target]!.turnBp).toBeLessThanOrEqual(-15000);
  });

  it('วีนัสเซเบอร์: U Trigger ที่ฮิตของผู้รวมร่างถือว่าเป็น Critical Hit (บีฮีมอธ: การ์ดที่ฮิตคอสต์ 5 ก็ได้ผล Critical)', () => {
    let s = setup();
    const ult = put(s, 'p1', no('อัลติเมท บีฮีมอธ'), 1);
    brave(s, ult, no('ดาบเทพดาวศุกร์ วีนัสเซเบอร์'));
    top(s, 'p2', no('เฮฟเวนส์พันนิช')); // คอสต์ 5 < 8 = ฮิต แต่เกิน 3
    s = settle(attack(toAttack(s), ult));
    expect(s.levelOneTurn).toEqual([{ player: 'p2', turn: s.turn, ultimates: true }]);
    expect(s.spiritUnblockTurns?.some((t) => t.player === 'p1')).toBe(true);
    expect(s.ultUnblockTurns?.some((t) => t.player === 'p1')).toBe(true);
  });

  it('แอบโซลูทซีโร่ Trigger Counter: อัลติเมทที่ฮิตสูญเสียเอฟเฟกต์ก่อนผลฮิต = ผลฮิตไม่เกิด (รายงานผู้เล่น: คาสเซิลโกเล็มยังทิ้งเด็ค)', () => {
    for (const use of [true, false]) {
      let s = setup();
      const castle = put(s, 'p1', no('อัลติเมท คาสเซิลโกเล็ม'), 1);
      card(s, 'p2', no('แอบโซลูทซีโร่'), 'hand');
      top(s, 'p2', no('แอบโซลูทซีโร่')); // สีเหลือง คอสต์ 3 < 7 = ฮิต
      const deck = s.players.p2.deck.length;
      s = attack(toAttack(s), castle);
      for (let i = 0; i < 6 && s.choice?.kind === 'option'; i++) {
        const c = s.choice;
        const k = c.options.findIndex((o) => o.startsWith('ใช้ Trigger Counter'));
        if (k < 0) break;
        s = choose(s, use ? k : c.options.findIndex((o) => !o.startsWith('ใช้ Trigger Counter')));
        break;
      }
      s = settle(s);
      // U Trigger เปิด 1 ใบ · ไม่ใช้ = ผลฮิตทิ้งเด็คเพิ่ม
      if (use) expect(deck - s.players.p2.deck.length, 'ใช้ Trigger Counter').toBe(1);
      else expect(deck - s.players.p2.deck.length, 'ไม่ใช้').toBeGreaterThan(1);
      if (use) expect(s.negatedCards?.some((t) => t.cardId === castle)).toBe(true);
    }
  });

  it('อัครเทวดา ซัน-ดาร์ก Lv2: สปิริตที่มี Dispersion ของเราโจมตี = ใช้เมจิคในมือไม่จ่ายคอสต์ได้ (เทิร์นละ 1 ครั้งต่อตัว)', () => {
    let s = setup();
    const sd = put(s, 'p1', no('อัครเทวดา ซัน-ดาร์ก'), 2);
    const mar = put(s, 'p1', no('นางฟ้ามาร์เชล'), 1);
    card(s, 'p1', no('แอบโซลูทซีโร่'), 'hand');
    s = toAttack(s);
    s = attack(s, mar);
    const c = s.choice;
    expect(c?.kind === 'option' && c.options.some((o) => o.startsWith('ใช้งานการ์ดเมจิค'))).toBe(true);
    void sd;
  });

  it('ซัน-ดาร์ก + มาเอสเทล (Brilliance): เมจิคที่ใช้ไม่จ่ายคอสต์ด้วยเอฟเฟกต์ระหว่างการต่อสู้ กลับขึ้นมือเมื่อจบการต่อสู้ (ผู้เล่นรายงาน 86.7.4)', () => {
    let s = setup();
    put(s, 'p1', no('อัครเทวดา ซัน-ดาร์ก'), 2);
    const mae = put(s, 'p1', no('นางฟ้าวาทยกร มาเอสเทล'), 2);
    const magic = card(s, 'p1', no('แอบโซลูทซีโร่'), 'hand');
    s = toAttack(s);
    s = option(attackFirst(s, mae, (e) => e.sourceId !== mae), 'ใช้งานการ์ดเมจิค');
    s = settle(s, [magic]);
    expect(s.players.p1.hand).not.toContain(magic);
    s = passFlash(s);
    s = settle(act(s, { type: 'noBlock', player: 'p2' }));
    expect(s.battle).toBeNull();
    expect(s.players.p1.hand).toContain(magic);
    expect(s.players.p1.trashCards).not.toContain(magic);
  });
});

describe('Booster Set 24 (BS29 ฟ้า)', () => {
  it('นักวิจัย นอร์ด: [นักวิจัย] โจมตี = ทำลายสปิริตคู่แข่งคอสต์ไม่เกินจำนวน [นักวิจัย] ของเรา', () => {
    let s = setup();
    const nord = put(s, 'p1', no('นักวิจัย นอร์ด'), 1);
    put(s, 'p1', no('นักวิจัย ราเท็น'), 1); // [นักวิจัย] 2 ตัว
    const big = put(s, 'p2', no('นักวิจัย ราเท็น'), 1); // คอสต์ 3: เกิน 2
    const small = put(s, 'p2', DARIU, 1); // คอสต์ 1
    s = attack(toAttack(s), nord);
    expect(s.choice).toMatchObject({ kind: 'card', candidates: [small] });
    s = settle(s);
    expect(s.players.p2.field).not.toContain(small);
    expect(s.players.p2.field).toContain(big);
  });

  it('ช่างมนุษย์มังกร กากะ: แอทแท็คสเต็ป สปิริตรวมร่าง [จอมดาบ] ถือว่าเป็น Lv สูงสุด', async () => {
    const { cardLevel } = await import('../src/rules');
    let s = setup();
    put(s, 'p1', no('ช่างมนุษย์มังกร กากะ'), 1);
    const oli = put(s, 'p1', no('ปรมาจารย์ดาบนักดนตรี โอลิเวียล'), 1);
    const solo = put(s, 'p1', no('ปรมาจารย์ดาบนักดนตรี โอลิเวียล'), 1);
    brave(s, oli, no('หอกอสูรดารา ซิเรียส'));
    expect(cardLevel(s, db, oli)).toBe(1);
    s = toAttack(s);
    expect(cardLevel(s, db, oli)).toBe(3);
    expect(cardLevel(s, db, solo)).toBe(1);
  });

  it('ซอร์ดไฮดรา Flash: นำเบรฟ [ดาบกระบี่] บนฟิลด์มารวมร่าง เพื่อทำลายสปิริตที่มี Rush ของคู่แข่ง', () => {
    let s = setup();
    const hydra = put(s, 'p1', no('ปรมาจารย์ดาบสัตว์ทะเล ซอร์ดไฮดรา'), 2);
    const sirius = put(s, 'p1', no('หอกอสูรดารา ซิเรียส'), 1);
    const rush = put(s, 'p2', no('วานรเทพ เอเตะ'), 1); // มี Rush
    s = settle(attack(toAttack(s), hydra));
    if (s.battle?.flash?.priority === 'p2') s = act(s, { type: 'passFlash', player: 'p2' });
    const src = db.get(no('ปรมาจารย์ดาบสัตว์ทะเล ซอร์ดไฮดรา')).abilities.find((a) => a.kind === 'activated')!.source;
    s = act(s, { type: 'activate', player: 'p1', cardId: hydra, source: src });
    s = settle(s, [sirius, hydra, rush]);
    expect(s.cards[hydra]!.braves).toEqual([sirius]);
    expect(s.players.p2.field).not.toContain(rush);
  });

  it('แฮมเมอร์อิมแพ็ค: เปิดเบิร์สคู่แข่ง ทำลายสปิริต + เน็กซัสสีอื่น · "เมื่อถูกทำลาย" ไม่ทำงาน', () => {
    let s = setup();
    const burst = card(s, 'p2', no('อิมพีเรียลเบิร์ส'), 'hand'); // ฟ้า
    s.players.p2.hand = s.players.p2.hand.filter((x) => x !== burst);
    s.players.p2.burst = burst;
    const bou = put(s, 'p2', no('บูแบล็ค'), 2); // เหลือง Lv2: เมื่อถูกทำลายโดยคู่แข่ง BP-5000
    const blueSpirit = put(s, 'p2', no('นักรบสมิง สกายลาร์ค'), 1);
    const nexus = put(s, 'p2', no('ต้นไม้เฒ่าสีหยก'), 0);
    const mine = put(s, 'p1', DARIU, 1);
    const magic = card(s, 'p1', no('แฮมเมอร์อิมแพ็ค'), 'hand');
    const def = db.get(no('แฮมเมอร์อิมแพ็ค'));
    s = act(s, { type: 'useMagic', player: 'p1', cardId: magic, payment: s.players.p1.reserve.slice(0, payableCost(s, db, 'p1', def)), timing: 'main' });
    expect(s.choice).toMatchObject({ kind: 'card', candidates: [bou] }); // สกายลาร์คสีฟ้า = สีเดียวกับเบิร์ส
    s = settle(s, [bou, nexus]);
    expect(s.players.p2.field).not.toContain(bou);
    expect(s.players.p2.field).not.toContain(nexus);
    expect(s.players.p2.field).toContain(blueSpirit);
    expect(s.players.p2.burst).toBe(burst);
    expect(s.cards[mine]!.turnBp).toBe(0); // บูแบล็คไม่ได้ทำงาน
  });

  it('สุสานที่จักรพรรดิดาบหลับใหล: จั่วด้วยเอฟเฟกต์เบิร์สของการ์ดที่ไม่ใช่สีฟ้าไม่ได้', () => {
    let s = setup();
    put(s, 'p1', no('สุสานที่จักรพรรดิดาบหลับใหล'), 0);
    const burst = card(s, 'p2', no('เบิร์สดรอว์'), 'hand');
    s.players.p2.hand = s.players.p2.hand.filter((x) => x !== burst);
    s.players.p2.burst = burst;
    s.turnPlayer = 'p1';
    const hiren = card(s, 'p1', no('องเมียวจิดูดเลือด ฮิเร็น'), 'hand');
    const def = db.get(no('องเมียวจิดูดเลือด ฮิเร็น'));
    const cost = payableCost(s, db, 'p1', def);
    s = act(s, { type: 'summon', player: 'p1', cardId: hiren, payment: s.players.p1.reserve.slice(0, cost), placement: s.players.p1.reserve.slice(cost, cost + 1) });
    const hand = s.players.p2.hand.length;
    s = option(s, 'เปิด Burst');
    // ไม่จ่ายคอสต์ใช้เอฟเฟกต์ต่อ (จั่วจากเอฟเฟกต์ที่จ่ายต่อ ไม่ใช่เอฟเฟกต์เบิร์ส)
    for (let i = 0; i < 4 && s.choice?.kind === 'option'; i++) {
      const c = s.choice;
      s = choose(s, Math.max(0, c.options.findIndex((o) => o.startsWith('ไม่'))));
    }
    expect(db.get(no('เบิร์สดรอว์')).colors).not.toContain('blue');
    expect(s.players.p2.hand.length).toBe(hand);
  });

  it('สุสานฯ Q226522: เบิร์สของการ์ดที่ไม่ใช่สีฟ้า จ่ายคอสต์ใช้เอฟเฟกต์เมนต่อ = จั่วด้วยเอฟเฟกต์เมนได้ (เอฟเฟกต์เบิร์สจั่วไม่ได้)', () => {
    let s = setup();
    put(s, 'p1', no('สุสานที่จักรพรรดิดาบหลับใหล'), 0);
    const burst = card(s, 'p2', no('เบิร์สดรอว์'), 'hand'); // เบิร์ส: จั่ว 2 แล้วจ่ายคอสต์ใช้ [Main] จั่ว 2 ได้
    s.players.p2.hand = s.players.p2.hand.filter((x) => x !== burst);
    s.players.p2.burst = burst;
    const hiren = card(s, 'p1', no('องเมียวจิดูดเลือด ฮิเร็น'), 'hand');
    const def = db.get(no('องเมียวจิดูดเลือด ฮิเร็น'));
    const cost = payableCost(s, db, 'p1', def);
    s = act(s, { type: 'summon', player: 'p1', cardId: hiren, payment: s.players.p1.reserve.slice(0, cost), placement: s.players.p1.reserve.slice(cost, cost + 1) });
    const hand = s.players.p2.hand.length;
    s = option(s, 'เปิด Burst');
    for (let i = 0; i < 4 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'option') s = choose(s, Math.max(0, c.options.findIndex((o) => !o.startsWith('ไม่'))));
      else if (c.kind === 'payCost') s = choose(s, { pay: s.players.p2.reserve.slice(0, c.cost) });
      else s = settle(s);
    }
    expect(s.players.p2.hand.length).toBe(hand + 2); // เบิร์ส 0 + เมน 2
  });

  it('ไบรเวอร์: ตอนใช้ Summon Bolt การ์ดในมือถือว่าเป็นการ์ดสปิริต (นอกนั้นไม่ใช่)', async () => {
    const { matchesFilter } = await import('../src/rules');
    let s = setup();
    const harvey = put(s, 'p1', no('พลปืนใหญ่โจรสลัด ฮาร์วีย์'), 2); // Lv2 Summon Bolt คอสต์ 6/8 (วิญญาณนักรบ)
    const bry = card(s, 'p1', no('ยักษ์เทพรุ่นใหม่ ไบรเวอร์'), 'hand'); // คอสต์ 8 วิญญาณนักรบ
    put(s, 'p1', DARIU, 1); // เงื่อนไขอัญเชิญของไบรเวอร์ (ฮาร์วีย์ถูกทำลายไปก่อน)
    expect(matchesFilter(s, db, bry, { types: ['spirit'] })).toBe(false);
    s = settle(attack(toAttack(s), harvey));
    s = passFlash(s);
    if (s.battle?.step === 'declareBlock') s = act(s, { type: 'noBlock', player: 'p2' });
    s = passFlash(s);
    for (let i = 0; i < 6 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'option') s = choose(s, Math.max(0, c.options.findIndex((o) => o.startsWith('Summon Bolt: ทำลาย'))));
      else if (c.kind === 'card') s = choose(s, bry);
      else s = settle(s);
    }
    s = settle(s);
    expect(s.players.p1.field).toContain(bry);
    expect(s.players.p1.field).not.toContain(harvey);
  });

  it('อีเกิลเลน: เปิด 7 ใบ อัญเชิญ [จอมดาบ] คอสต์ไม่เกิน 8 กี่ใบก็ได้ (เอฟเฟกต์เมื่ออัญเชิญไม่ทำงาน)', () => {
    let s = setup();
    const a = top(s, 'p1', no('นักรบสมิง สกายลาร์ค'));
    const b = top(s, 'p1', no('ปรมาจารย์ดาบสัตว์ทะเล ซอร์ดไฮดรา')); // เมื่ออัญเชิญ: ทำลายอัลติเมท (ไม่ทำงาน)
    const ultP2 = put(s, 'p2', no('อัลติเมท อีซึนะ'), 1);
    const eag = card(s, 'p1', no('ปรมาจารย์ดาบใหญ่ อีเกิลเลน'), 'hand');
    const def = db.get(no('ปรมาจารย์ดาบใหญ่ อีเกิลเลน'));
    const cost = payableCost(s, db, 'p1', def);
    s = act(s, { type: 'summon', player: 'p1', cardId: eag, payment: s.players.p1.reserve.slice(0, cost), placement: s.players.p1.reserve.slice(cost, cost + 1) });
    expect(s.choice?.kind).toBe('multiSummon');
    const c = s.choice!;
    if (c.kind !== 'multiSummon') throw new Error('x');
    expect([...c.candidates].sort()).toEqual([a, b].sort());
    const res = s.players.p1.reserve;
    s = settle(choose(s, { summons: [{ cardId: a, cores: res.slice(0, 1) }, { cardId: b, cores: res.slice(1, 2) }] } as never));
    expect(s.players.p1.field).toEqual(expect.arrayContaining([a, b]));
    expect(s.players.p2.field).toContain(ultP2);
  });
});

describe('เรียงลำดับเอฟเฟกต์ที่เกิดพร้อมกัน (เรียงทีเดียว / รวมอันที่เหมือนกัน)', () => {
  /** actWithOrder: ไม่ตอบ choice order ให้อัตโนมัติ */
  const raw = (s: GameState, action: Action) => {
    const r = applyAction(s, action, db);
    if (!r.ok) throw new Error(r.error.message);
    return r;
  };
  it('การ์ดชื่อเดียวกันคนละใบ เอฟเฟกต์ไม่อ้างถึงการ์ดนี้ = ผลเหมือนกัน ไม่ถามลำดับ', () => {
    let s = setup();
    const a = put(s, 'p1', no('นักรบสมิง สกายลาร์ค'), 1);
    put(s, 'p1', no('นักรบสมิง สกายลาร์ค'), 1);
    put(s, 'p1', no('ต้นไม้เฒ่าสีหยก'), 0); // เน็กซัสให้วางคอร์
    s = toAttack(s);
    const r = raw(s, { type: 'declareAttack', player: 'p1', attackerId: a });
    expect(r.state.choice?.kind).not.toBe('order');
  });

  it('เลือกลำดับทั้งหมดทีเดียว { order } = ทำงานตามนั้นต่อกันโดยไม่ถามซ้ำ', () => {
    let s = setup();
    const a = put(s, 'p1', no('นักรบสมิง สกายลาร์ค'), 1);
    put(s, 'p1', no('นักรบสมิง สกายลาร์ค'), 1);
    const mau = put(s, 'p1', no('สุสานที่จักรพรรดิดาบหลับใหล'), 2); // Lv2: [จอมดาบ] โจมตี = ทำลายสปิริตคอสต์ไม่เกิน 6
    const target = put(s, 'p2', DARIU, 1);
    s = toAttack(s);
    let r = raw(s, { type: 'declareAttack', player: 'p1', attackerId: a });
    const c = r.state.choice!;
    expect(c.kind).toBe('order');
    if (c.kind !== 'order') return;
    expect(c.effects).toHaveLength(3);
    const keys = c.effects.map((e) => e.key);
    expect(new Set(keys).size).toBe(2); // สกายลาร์ค 2 ใบรวมเป็นกลุ่มเดียว
    // สุสานก่อน แล้วสกายลาร์คสองใบ
    const order = [c.effects.findIndex((e) => e.sourceId === mau), ...c.effects.map((_, i) => i).filter((i) => c.effects[i]!.sourceId !== mau)];
    r = raw(r.state, { type: 'choose', player: 'p1', pick: { order: order.map(String) } });
    expect(r.state.choice?.kind).toBe('card'); // เลือกเป้าทำลายของสุสาน (ไม่ถามลำดับซ้ำ)
    r = raw(r.state, { type: 'choose', player: 'p1', pick: target });
    const ev = r.events.map((e) => e.type);
    // ที่เหลือ = สกายลาร์ค 2 ใบ (เลือกเน็กซัสที่จะวางคอร์) ไม่มีการถามลำดับอีก
    for (let i = 0; i < 4 && r.state.choice; i++) {
      expect(r.state.choice.kind).toBe('card');
      const cc = r.state.choice;
      r = raw(r.state, { type: 'choose', player: 'p1', pick: cc.kind === 'card' ? cc.candidates[0]! : 0 });
      ev.push(...r.events.map((e) => e.type));
    }
    expect(r.state.players.p2.field).not.toContain(target);
    expect(ev.indexOf('destroyed')).toBeLessThan(ev.indexOf('voidCore'));
    expect(r.state.cards[mau]!.cores).toHaveLength(4);
  });
  it('เอฟเฟกต์ใหม่แทรกเข้ามาระหว่างลำดับที่เรียงไว้ = ถามลำดับใหม่รวมกับอันที่ยังไม่ทำ (เจ้าของเทิร์นเลือกได้)', () => {
    let s = setup();
    const a = put(s, 'p1', no('นักรบสมิง สกายลาร์ค'), 1);
    put(s, 'p1', no('นักรบสมิง สกายลาร์ค'), 1);
    const mau = put(s, 'p1', no('สุสานที่จักรพรรดิดาบหลับใหล'), 2);
    const bou = put(s, 'p2', no('บูแบล็ค'), 2); // Lv2: เมื่อถูกทำลายโดยคู่แข่ง → BP-5000 (เอฟเฟกต์ใหม่ของ p2)
    s = toAttack(s);
    let r = raw(s, { type: 'declareAttack', player: 'p1', attackerId: a });
    const c = r.state.choice!;
    if (c.kind !== 'order') throw new Error('order');
    const order = [c.effects.findIndex((e) => e.sourceId === mau), ...c.effects.map((_, i) => i).filter((i) => c.effects[i]!.sourceId !== mau)];
    r = raw(r.state, { type: 'choose', player: 'p1', pick: { order: order.map(String) } });
    r = raw(r.state, { type: 'choose', player: 'p1', pick: bou }); // ทำลายบูแบล็ค
    const c2 = r.state.choice!;
    expect(c2.kind).toBe('order');
    if (c2.kind !== 'order') return;
    expect(c2.player).toBe('p1'); // เจ้าของเทิร์นเรียง
    expect(c2.effects.map((e) => e.sourceId)).toContain(bou);
    expect(c2.effects).toHaveLength(3); // บูแบล็ค + สกายลาร์ค 2 ใบที่ยังไม่ทำ
  });

  it('อัลติเมท กริฟฟอน [รวมร่าง]: U Trigger ที่ทำงานเพิ่มส่งคอร์ของอัลติเมทคู่แข่งได้ (รายงานผู้เล่น 83.0.0: เล็งอัลติเมท เบรดร้าไม่ได้)', () => {
    const lines = db.get(no('อัลติเมท กริฟฟอน')).abilities.filter((a) => a.kind === 'trigger' && a.on === 'attack');
    expect(lines).toHaveLength(2);
    for (const a of lines) {
      const then = JSON.stringify(a.kind === 'trigger' ? a.steps : null);
      expect(then).toContain('"ultimate"');
    }
  });
});
