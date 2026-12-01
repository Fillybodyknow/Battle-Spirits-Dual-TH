import { describe, expect, it } from 'vitest';
import { loadAllCards, loadBS24Cards } from '@bs/cards';
import { applyAction, createGame, opponentOf, type Action, type GameState, type PlayerId } from '../src';
import { braveFits, currentBp, extraSymbols, noRefreshSource, payableCost } from '../src/rules';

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
/** เบรฟร่วมร่างกับ host */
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

  it('แกครักซ์: อัลติเมทร่วมร่างโจมตี เลือกไม่ใช้ U Trigger = BP+7000 และไม่เปิดเด็คคู่แข่ง', () => {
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

  it('ศิลาดาบเจาะปฐพี: เบรฟไม่มีเจ็ม (ร่วมร่างอยู่) 1 ใบ = เน็กซัสได้เจ็มแดง +1', () => {
    const s = setup();
    const nexus = put(s, 'p1', no('ศิลาดาบเจาะปฐพี'), 0);
    const host = put(s, 'p1', DARIU, 3);
    expect(extraSymbols(s, db, nexus).red ?? 0).toBe(0);
    brave(s, host, no('หอกอัศวินดวงดาว แกครักซ์'));
    expect(extraSymbols(s, db, nexus).red).toBe(1);
  });

  it('เบอร์ซิคาร่า: ร่วมร่างกับเบรฟ [ดาบกระบี่] โดยไม่สนเงื่อนไข (มาร์สบริงเกอร์ = อัลติเมทคอสต์ 6+)', () => {
    const s = setup();
    const host = put(s, 'p1', no('นักดาบเลือดร้อน ริวแมน เบอร์ซิคาร่า'), 1);
    const other = put(s, 'p1', no('แบร์ดอีเกิล'), 1);
    const mars = db.get(no('ดาบเทพดาวอังคาร มาร์สบริงเกอร์'));
    expect(braveFits(mars, db.get(s.cards[host]!.cardNo), { state: s, db, hostId: host })).toBe(true);
    expect(braveFits(mars, db.get(s.cards[other]!.cardNo), { state: s, db, hostId: other })).toBe(false);
  });

  it('โมโนนิคัส Lv2: อัลติเมทที่ร่วมร่างกับเบรฟสีแดงโจมตี = คู่แข่งต้องป้องกัน', () => {
    let s = setup();
    put(s, 'p1', no('โมโนนิคัส'), 3);
    const ult = put(s, 'p1', no('อัลติเมท ดาร์ก-ไทรันโนซอรัส'), 1);
    brave(s, ult, no('หอกอัศวินดวงดาว แกครักซ์'));
    put(s, 'p2', DARIU, 1);
    s = settle(attack(toAttack(s), ult));
    expect(s.battle?.mustBlock).toBe(true);
  });

  it('อัลติเมท ดาร์ก-ไทรันโนซอรัส [ร่วมร่าง]: สปิริตเผ่ามังกรดินโจมตี = ใช้ U Trigger ของอัลติเมทนี้ได้', () => {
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
  it('อัลติเมท โอเวอร์เลย์: U Trigger ฮิต = ทำลายสปิริตคู่แข่งต่อเบรฟที่ร่วมร่าง · ริวแมน ลุคซ์ Lv2 ทำให้เล็งอัลติเมทได้', () => {
    let s = setup();
    const ult = put(s, 'p1', no('เทพประกายสูงสุด อัลติเมท โอเวอร์เลย์'), 3); // Lv4
    brave(s, ult, no('หอกอัศวินดวงดาว แกครักซ์'));
    brave(s, ult, no('ดาบเทพดาวอังคาร มาร์สบริงเกอร์'));
    put(s, 'p1', no('ริวแมน ลุคซ์'), 3); // Lv2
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
  });
  it('อัลติเมท โอเวอร์เลย์ Giant Draw Blade: อัญเชิญเบรฟ [ดาบกระบี่] จากมือ 2 ใบ ร่วมร่างกับอัลติเมทนี้', () => {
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
  it('ซิกูร์ด Lv2: Flash ขณะโจมตี นำเบรฟ [ดาบกระบี่] ที่ยืนเดี่ยวบนฟิลด์มาร่วมร่าง แล้วฟื้นสภาพ', () => {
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

  it('เรกูลัส: อัลติเมทที่ร่วมร่างถูกสปิริตไม่ร่วมร่างของคู่แข่งทำลาย = คงอยู่แบบเสื่อมสภาพ (เทิร์นละครั้ง)', () => {
    let s = setup();
    const ult = put(s, 'p1', no('จักรกลศึกนักดาบ เฟรย์'), 1); // 4000
    brave(s, ult, no('โล่เกราะสิงห์ เรกูลัส')); // +1000 = 5000
    const big = put(s, 'p2', no('อัลติเมท ดาร์ก-ไทรันโนซอรัส'), 1); // อัลติเมทไม่ร่วมร่าง 11000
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

  it('ไดเมนชันชิลด์ (เบิร์ส): ไลฟ์ลดจากสปิริตไม่ร่วมร่าง → จ่ายคอสต์ใช้ Flash = ทำลายผู้โจมตีนั้น และจบแอทแท็คสเต็ปเมื่อจบการต่อสู้', () => {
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

  it('อัลติเมท กริฟฟอน [ร่วมร่าง]: U Trigger ทำงานเพิ่มตามจำนวนเจ็มม่วงของเรา', () => {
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

  it('เคียวอสรพิษพิษ อัลฟาร์ด: อัลติเมทที่ร่วมร่างโจมตีแล้วแพ้เทียบ BP ฝ่ายเดียว = ทำลายผู้ป้องกัน', () => {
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

  it('กอธิค-กราฟ [ร่วมร่าง]: ถูกทำลายโดยคู่แข่ง ทิ้งการ์ดม่วง 2 ใบ = คงอยู่แบบฟื้นสภาพ', () => {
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

  it('ซอร์ดเบรกเกอร์: ทำลายเบรฟของอัลติเมทร่วมร่างคู่แข่ง (ไม่เลือกเบรฟของสปิริต) แล้วจั่ว 1', () => {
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

  it('เบรฟพิออซ [ร่วมร่าง]: สปิริตคู่แข่งสูญสลายโดยเอฟเฟกต์ของเรา (แอทแท็คสเต็ปของเรา) = คู่แข่งทิ้งการ์ดในมือ 1 ใบ', () => {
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
