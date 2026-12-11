import { describe, expect, it } from 'vitest';
import { loadAllCards, loadBS21Cards } from '@bs/cards';
import { applyAction, createGame, opponentOf, type Action, type GameState, type PlayerId } from '../src';
import { attackReserveTaxFor, braveFits, canAttackWith, currentBp, fieldCost, noRefreshSource, payableCost, summonBanned } from '../src/rules';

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
  const id = `t21-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `t21-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: false };
    return coreId;
  });
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function card(s: GameState, player: PlayerId, cardNo: string, zone: 'hand' | 'trashCards'): string {
  const id = `t21-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player][zone].push(id);
  return id;
}
/** เบรฟรวมร่างกับ host */
function brave(s: GameState, host: string, cardNo: string): string {
  const id = `t21-card-${++seq}`;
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
describe('Booster Set 21 (เขียว)', () => {
  it('การ์ดทุกใบผูกสคริปต์ได้ และทุกบรรทัดมีสคริปต์', () => {
    const cards = loadBS21Cards().all();
    expect(cards.length).toBeGreaterThanOrEqual(15);
    for (const c of cards) {
      const covered = new Set(c.abilities.map((a) => a.source));
      c.effects.forEach((_, i) => expect(covered.has(i), `${c.name} บรรทัด ${i + 1}`).toBe(true));
    }
  });

  it('มุกุริ: แอทแท็คสเต็ป สปิริตคอสต์ 5+ ของผู้เล่นทุกคน (รวมของเรา) ฟื้นสภาพไม่ได้', () => {
    const s = setup();
    put(s, 'p1', no('นักมวยเกราะ มุกุริ'), 1);
    const mine = put(s, 'p1', no('จักรพรรดิเปลือกทอง โรเซนเบิร์ก'), 1); // คอสต์ 8
    const theirs = put(s, 'p2', no('จักรพรรดิเปลือกทอง โรเซนเบิร์ก'), 1);
    const small = put(s, 'p2', DARIU, 1);
    expect(noRefreshSource(s, db, mine, true)).toBeNull(); // เมนสเต็ป
    s.phase = 'attack';
    expect(noRefreshSource(s, db, mine, true)).not.toBeNull();
    expect(noRefreshSource(s, db, theirs, false)).not.toBeNull();
    expect(noRefreshSource(s, db, small, false)).toBeNull();
  });

  it('ป่าแห่งสายลม: คอร์สเต็ป เลือกไม่รับคอร์ = จั่ว 1 ใบ (คอร์กลับวอยด์)', () => {
    let s = setup();
    put(s, 'p1', no('ป่าแห่งสายลมไม่หยุดพัด'), 0);
    s = act(s, { type: 'endMain', player: 'p1' });
    for (let i = 0; i < 12 && !(s.turnPlayer === 'p1' && s.turn === 3); i++) {
      const p = s.turnPlayer;
      s = act(s, { type: s.phase === 'attack' ? 'endAttackStep' : 'endMain', player: p } as Action);
    }
    expect(s.turn).toBe(3);
    const reserve = s.players.p1.reserve.length;
    const hand = s.players.p1.hand.length;
    s = option(s, 'ไม่รับคอร์');
    expect(s.players.p1.reserve.length).toBe(reserve - 1);
    expect(s.players.p1.hand.length).toBe(hand + 2); // +1 จากเอฟเฟกต์ +1 จากดรอว์สเต็ปตามปกติ
  });

  it('เบรฟแอรีส [รวมร่าง]: คู่แข่งอัญเชิญการ์ดอัลติเมทแบบเสื่อมสภาพ', async () => {
    const { summonExhaustedSource } = await import('../src/rules');
    const s = setup();
    const host = put(s, 'p1', no('จักรพรรดิเปลือกทอง โรเซนเบิร์ก'), 1);
    const ult = card(s, 'p2', no('ชวาเลียนฮัสกี้'), 'hand');
    const mineUlt = card(s, 'p1', no('ชวาเลียนฮัสกี้'), 'hand');
    expect(summonExhaustedSource(s, db, ult)).toBeNull();
    brave(s, host, no('เกราะดาวเมษ เบรฟแอรีส'));
    expect(summonExhaustedSource(s, db, ult)).not.toBeNull();
    expect(summonExhaustedSource(s, db, mineUlt)).toBeNull();
  });

  it('อาโอกามิ: ไลฟ์ไม่เกิน 3 = ในมือคอสต์ 3', async () => {
    const s = setup();
    const ao = card(s, 'p1', no('อาโอกามิ แห่งสี่เกราะสวรรค์'), 'hand');
    const def = db.get(no('อาโอกามิ แห่งสี่เกราะสวรรค์'));
    expect(payableCost(s, db, 'p1', def, def.cost)).toBeGreaterThan(3);
    s.players.p1.life = s.players.p1.life.slice(0, 3);
    void ao;
    const { baseCost } = await import('../src/rules');
    expect(baseCost(s, db, ao)).toBe(3);
  });
});

describe('Booster Set 21 (เหลือง)', () => {
  const passBattle = (s: GameState) => {
    while (s.battle?.flash) s = settle(act(s, { type: 'passFlash', player: s.battle.flash.priority }));
    return s;
  };

  it('โรเมด้า Lv3: เมจิคในมือที่ไม่มี Trigger Counter ได้รับ Trigger Counter (การ์ดที่ฮิตสีเหลือง = Guard)', () => {
    for (const [topNo, guarded] of [
      [no('ชินริว'), true], // สีเหลือง คอสต์ 1
      [DARIU, false],
    ] as const) {
      let s = setup();
      const nova = put(s, 'p1', no('อัลติเมท ซีคเวิร์ม โนวา'), 3);
      put(s, 'p1', DARIU, 1);
      const victim = put(s, 'p2', DARIU, 1);
      put(s, 'p2', no('นักบุญน้อย โรเมด้า'), 3);
      card(s, 'p2', no('เบิร์ดวินด์'), 'hand'); // เมจิคไม่มี Trigger Counter
      top(s, 'p2', topNo);
      s = attack(toAttack(s), nova);
      s = option(s, 'ใช้ Trigger Counter');
      s = settle(s, [victim]);
      expect(s.players.p2.field.includes(victim)).toBe(guarded);
    }
  });

  it('โอริวโต Lv2: ไลฟ์ไม่ลดจากการโจมตีของสปิริต Lv1 ของคู่แข่ง', async () => {
    const { lifeShielded } = await import('../src/rules');
    const s = setup();
    put(s, 'p2', no('แม่ทัพเทพกล้า โอริวโต'), 2);
    const lv1 = put(s, 'p1', DARIU, 1);
    const lv2 = put(s, 'p1', DARIU, 3);
    s.phase = 'attack';
    expect(lifeShielded(s, db, 'p2', lv1)).toBe(true);
    expect(lifeShielded(s, db, 'p2', lv2)).toBe(false);
    const ult = put(s, 'p1', no('อัลติเมท ลีน'), 1); // Lv3
    expect(lifeShielded(s, db, 'p2', ult)).toBe(false); // เรายังไม่มีอัลติเมท
    put(s, 'p2', no('อัครเทวดา ปาฟาเอล'), 1);
    expect(lifeShielded(s, db, 'p2', ult)).toBe(true);
  });

  it('หอดูดาว: เมนสเต็ป นับเป็นสปิริตสีเหลืองคอสต์ 1 สองตัวในเงื่อนไขอัญเชิญอัลติเมท', async () => {
    const { summonConditionOk } = await import('../src/rules');
    const s = setup();
    const reen = card(s, 'p1', no('อัลติเมท ลีน'), 'hand'); // ต้องมีสปิริตเหลือง 2 ตัว
    expect(summonConditionOk(s, db, reen)).toBe(false);
    put(s, 'p1', no('หอดูดาว'), 0);
    expect(summonConditionOk(s, db, reen)).toBe(true);
  });

  it('ดีเฟนส์เนบิวลา [Flash]: สปิริตคู่แข่ง 1 ตัวถือว่าเป็น Lv1 ในเทิร์นนี้', async () => {
    const { cardLevel } = await import('../src/rules');
    let s = setup();
    const foe = put(s, 'p2', DARIU, 5); // Lv3
    const magic = card(s, 'p1', no('ดีเฟนส์เนบิวลา'), 'hand');
    s = act(s, { type: 'useMagic', player: 'p1', cardId: magic, timing: 'flash', payment: s.players.p1.reserve.slice(0, 2) } as Action);
    s = settle(s, [foe]);
    expect(cardLevel(s, db, foe)).toBe(1);
  });

  it('ดอลลี่: เผ่าดนตรีของเราแพ้การเทียบ BP กับอัลติเมทคู่แข่ง = อยู่ต่อแบบเสื่อมสภาพ (แพ้สปิริต = ถูกทำลาย)', () => {
    for (const [attackerNo, stays] of [
      [no('เฟลมคูการ์'), true], // อัลติเมท Lv3 BP 6000
      [no('จักรพรรดิเปลือกทอง โรเซนเบิร์ก'), false],
    ] as const) {
      let s = setup();
      put(s, 'p2', no('ทหารรับจ้างภูต ดอลลี่'), 1);
      const romeda = put(s, 'p2', no('นักบุญน้อย โรเมด้า'), 1); // เผ่าดนตรี BP 2000
      const atk = put(s, 'p1', attackerNo, 1);
      s = passBattle(settle(attack(toAttack(s), atk)));
      s = passBattle(settle(act(s, { type: 'declareBlock', player: 'p2', blockerId: romeda })));
      expect(s.players.p2.field.includes(romeda)).toBe(stays);
    }
  });

  it('อัลติเมท ลีน Double Hit: ในเทิร์นนี้อัลติเมทของเราถูกทำลายจากการเทียบ BP = อยู่ต่อแบบฟื้นสภาพ', () => {
    let s = setup();
    const reen = put(s, 'p1', no('เฟลมคูการ์'), 1); // อัลติเมท Lv3 BP 6000 (ไม่มีเอฟเฟกต์ตอนโจมตีที่ Lv3)
    s.queue = [{ controller: 'p1', sourceId: reen, steps: [{ do: 'bpStayThisTurn', filter: { types: ['ultimate'] } }], paidWithSoul: false, trashWhenDone: false }];
    const big = put(s, 'p2', no('จักรพรรดิเปลือกทอง โรเซนเบิร์ก'), 1); // BP 7000 > 6000
    s = toAttack(s);
    s = passBattle(settle(attack(s, reen)));
    s = passBattle(settle(act(s, { type: 'declareBlock', player: 'p2', blockerId: big })));
    expect(s.players.p1.field).toContain(reen);
    expect(s.cards[reen]!.state).toBe('refresh');
  });
});

describe('Booster Set 21 (ฟ้า)', () => {
  const passBattle = (s: GameState) => {
    while (s.battle?.flash) s = settle(act(s, { type: 'passFlash', player: s.battle.flash.priority }));
    return s;
  };

  it('เคเฟอุส Lv2: Assault เสื่อมสภาพเน็กซัสเรา → ทำลายเน็กซัสคู่แข่ง 1 ใบ', () => {
    let s = setup();
    const kep = put(s, 'p1', no('ยักษ์เทพ เคเฟอุส'), 2);
    put(s, 'p1', no('ภูเขาสัตว์ร้าย'), 0);
    const oppNexus = put(s, 'p2', no('หอดูดาว'), 0);
    s = attack(toAttack(s), kep);
    s = option(s, '[Assault');
    s = settle(s);
    expect(s.cards[kep]!.state).toBe('refresh');
    expect(s.players.p2.field.includes(oppNexus)).toBe(false);
  });

  it('ภูเขาสัตว์ร้าย Lv2: สปิริตที่มี Summon Bolt ของเราโจมตี = ขึ้นตัวเลือก Assault (เงื่อนไขซ้อนใน all ต้องตรวจได้)', () => {
    let s = setup();
    put(s, 'p1', no('ภูเขาสัตว์ร้าย'), 1); // Lv2
    const terry = put(s, 'p1', no('โจรสลัดฝึกหัด เทอร์รี่'), 1);
    s = toAttack(s);
    s = attackFirst(s, terry, (e) => e.sourceId !== terry);
    expect((s.choice as { options?: string[] } | null)?.options?.some((o) => o.startsWith('[Assault: 1 จากภูเขาสัตว์ร้าย]'))).toBe(true);
    s = settle(option(s, '[Assault'));
    expect(s.cards[terry]!.state).toBe('refresh');
  });

  it('บาร์บารอส Lv1: Summon Bolt อัญเชิญการ์ดสปิริตจากแทรชได้ (ไม่มีในมือก็ขึ้นตัวเลือก)', () => {
    let s = setup();
    put(s, 'p1', no('ยักษ์เคราแดง บาร์บารอส'), 1); // Lv1
    const terry = put(s, 'p1', no('โจรสลัดฝึกหัด เทอร์รี่'), 1); // Summon Bolt คอสต์ 3/4 เผ่าวิญญาณนักรบ
    const target = db.all().find((c) => c.type === 'spirit' && c.family.includes('วิญญาณนักรบ') && (c.cost === 3 || c.cost === 4))!;
    const inTrash = card(s, 'p1', target.cardNo, 'trashCards');
    s.players.p1.hand = s.players.p1.hand.filter((id) => db.get(s.cards[id]!.cardNo).cardNo === DARIU);
    s = settle(attack(toAttack(s), terry));
    while (s.battle?.flash) s = settle(act(s, { type: 'passFlash', player: s.battle.flash.priority }));
    s = act(s, { type: 'noBlock', player: 'p2' });
    expect((s.choice as { options?: string[] } | null)?.options?.some((o) => o.startsWith('Summon Bolt: ทำลายสปิริตนี้'))).toBe(true);
    s = settle(option(s, 'Summon Bolt: ทำลายสปิริตนี้'), [inTrash]);
    expect(s.players.p1.field).toContain(inTrash);
  });

  it('บาร์บารอส Lv2: ถูกทำลายโดยเอฟเฟกต์ของคู่แข่ง = อยู่ต่อแบบเสื่อมสภาพ', () => {
    let s = setup();
    const bar = put(s, 'p2', no('ยักษ์เคราแดง บาร์บารอส'), 2);
    const src = put(s, 'p1', DARIU, 1);
    s.queue = [{ controller: 'p1', sourceId: src, steps: [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }], paidWithSoul: false, trashWhenDone: false }];
    s = settle(act(s, { type: 'endMain', player: 'p1' }), [bar]);
    expect(s.players.p2.field).toContain(bar);
    expect(s.cards[bar]!.state).toBe('exhausted');
  });

  it('ออสเทีย: เอฟเฟกต์ "เมื่อถูกอัญเชิญ" ไม่ทำงาน', () => {
    let s = setup();
    put(s, 'p2', no('เมืองท่าทหาร ออสเทีย'), 0);
    const ros = card(s, 'p1', no('จักรพรรดิเปลือกทอง โรเซนเบิร์ก'), 'hand');
    for (let i = 0; i < 8; i++) put(s, 'p1', DARIU, 0);
    const cost = payableCost(s, db, 'p1', db.get(s.cards[ros]!.cardNo));
    const res = s.players.p1.reserve;
    s = act(s, { type: 'summon', player: 'p1', cardId: ros, payment: res.slice(0, cost), placement: res.slice(cost, cost + 1) } as Action);
    s = settle(s);
    expect(s.cards[ros]!.cores.length).toBe(1); // ไม่ได้คอร์วอยด์ 3 เม็ด
  });

  it('ชีดัส: อัลติเมทรุ่นใหม่ที่โจมตีครั้งถัดไป คอสต์ +2', () => {
    let s = setup();
    const ch = put(s, 'p1', no('แม่ทัพสัตว์ ชีดัส'), 1); // Lv3 คอสต์ 4
    s.queue = [{ controller: 'p1', sourceId: ch, steps: [{ do: 'nextAttackerCostBoost', filter: { types: ['ultimate'], family: 'รุ่นใหม่' }, amount: 2 }], paidWithSoul: false, trashWhenDone: false }];
    s = toAttack(s);
    expect(fieldCost(s, db, ch)).toBe(4);
    s = settle(attack(s, ch));
    expect(fieldCost(s, db, ch)).toBe(6);
  });

  it('ฟีนิกซ์โกเล็ม: ทำลายสปิริตรวมร่างได้ = ไลฟ์คู่แข่ง -1', () => {
    for (const braved of [true, false]) {
      let s = setup();
      const ph = put(s, 'p1', no('อัลติเมท ฟีนิกซ์โกเล็ม'), 1);
      const foe = put(s, 'p2', no('อาโอกามิ แห่งสี่เกราะสวรรค์'), 1); // คอสต์ 6 (+เบรฟ 4 = 10)
      if (braved) brave(s, foe, no('เกราะดาวเมษ เบรฟแอรีส'));
      s.queue = [{ controller: 'p1', sourceId: ph, steps: [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'], maxCost: 11 } }, { do: 'when', if: { destroyedBravedByThis: true }, steps: [{ do: 'opponentLifeToReserve', count: 1 }] }], paidWithSoul: false, trashWhenDone: false }];
      s = settle(act(s, { type: 'endMain', player: 'p1' }), [foe]);
      expect(s.players.p2.field.includes(foe)).toBe(false);
      expect(s.players.p2.life.length).toBe(braved ? 4 : 5);
    }
  });

  it('เบรฟลิบรา [รวมร่าง]: ทิ้งเด็คคู่แข่ง 1 ใบ เป็นการ์ดสปิริต = ฟื้นสภาพ', () => {
    for (const [topNo, refresh] of [
      [DARIU, true],
      [no('แมดโอเปอเรชัน'), false],
    ] as const) {
      let s = setup();
      const host = put(s, 'p1', no('จักรพรรดิเปลือกทอง โรเซนเบิร์ก'), 1);
      brave(s, host, no('เกราะดาวตุลย์ เบรฟลิบรา'));
      top(s, 'p2', topNo);
      s = settle(attack(toAttack(s), host));
      expect(s.cards[host]!.state).toBe(refresh ? 'refresh' : 'exhausted');
    }
  });

  // ผู้เล่นรายงาน 86.7.6: Double U Trigger ฮิต 2 ใบ (ฟ้า + ขาว) · เดิมดูแค่ใบแรกที่ฮิต (ขาวก่อน = ไม่ Guard)
  // Q&A ทางการ Q875: ผู้ใช้ Trigger Counter เลือกใบที่ฮิตมาอ้างอิง · Q877: Guard = U Trigger ทั้งหมดถูก Guard (ไม่มีผลฮิต ไม่มี Double Hit)
  for (const order of ['ฟ้าก่อน', 'ขาวก่อน'] as const) {
    it(`แมดโอเปอเรชัน Trigger Counter vs Double U Trigger (${order}): อ้างอิงใบสีฟ้า = Guard ทั้ง U Trigger · มุเก็นดราก้อนไม่ได้เจ็ม · ไม่มี Double Hit (Q875 / Q877)`, () => {
      let s = setup();
      const mugen = put(s, 'p1', no('อัลติเมท มุเก็นดราก้อน'), 1); // Lv3 คอสต์ 7
      const weak = put(s, 'p2', DARIU, 1); // BP 3000: Double Hit จะทำลาย
      card(s, 'p2', no('แมดโอเปอเรชัน'), 'hand');
      const blue = no('แมดโอเปอเรชัน'); // ฟ้า คอสต์ 4
      const white = no('กำแพงผลึกขาว'); // ขาว คอสต์ 4
      if (order === 'ฟ้าก่อน') {
        top(s, 'p2', white);
        top(s, 'p2', blue);
      } else {
        top(s, 'p2', blue);
        top(s, 'p2', white);
      }
      s.players.p1.deck.push(...s.players.p1.hand); // ทิ้งจนเหลือ 2: มือว่าง = ไม่ต้องเลือก
      s.players.p1.hand = [];
      s = attack(toAttack(s), mugen);
      s = option(s, 'ใช้ Trigger Counter');
      if (s.choice?.kind === 'payCost') s = pay(s);
      s = settle(s);
      expect(s.cards[mugen]!.battleSymbols ?? []).toEqual([]);
      expect(s.players.p2.field).toContain(weak);
    });
  }

  it('แมดโอเปอเรชัน [Flash]: ในเทิร์นนี้สปิริตของเรา Lv +1', async () => {
    const { cardLevel } = await import('../src/rules');
    let s = setup();
    const d = put(s, 'p1', DARIU, 1);
    const magic = card(s, 'p1', no('แมดโอเปอเรชัน'), 'hand');
    s = act(s, { type: 'useMagic', player: 'p1', cardId: magic, timing: 'flash', payment: s.players.p1.reserve.slice(0, 5) } as Action);
    s = settle(s);
    expect(cardLevel(s, db, d)).toBe(2);
  });
});

describe('BS21 แก้ตามเจ้าของโปรเจกต์', () => {
  it('มุกุริ: กันการนำกลับมือเฉพาะเอฟเฟกต์ของสปิริต/เมจิคของคู่แข่ง (อัลติเมทนำกลับได้)', async () => {
    const { bounceImmuneSource } = await import('../src/rules');
    const s = setup();
    put(s, 'p2', no('นักมวยเกราะ มุกุริ'), 1);
    const red = put(s, 'p2', DARIU, 1);
    expect(bounceImmuneSource(s, db, red, 'spirit')).not.toBeNull();
    expect(bounceImmuneSource(s, db, red, 'magic')).not.toBeNull();
    expect(bounceImmuneSource(s, db, red, 'ultimate')).toBeNull();
    expect(bounceImmuneSource(s, db, red, 'nexus')).toBeNull();
  });

  it('ลูริ-โอสะ: วางคอร์บนสปิริตสีแดง 2 ตัวคนละตัว · Lv2 ตัวเองเป็นสีแดงด้วย = เลือกตัวเองได้', () => {
    let s = setup();
    const red = put(s, 'p1', DARIU, 1);
    const luri = put(s, 'p1', no('ลูริ-โอสะ แห่งดาบเซ็กซ์แทนท์'), 2); // Lv2
    s.queue = [
      {
        controller: 'p1',
        sourceId: luri,
        steps: [
          { do: 'voidCore', to: 'ally', count: 1, filter: { types: ['spirit', 'brave'], color: 'red' } },
          { do: 'voidCore', to: 'ally', count: 1, filter: { types: ['spirit', 'brave'], color: 'red' }, notChosen: true },
        ],
        paidWithSoul: false,
        trashWhenDone: false,
      },
    ];
    s = act(s, { type: 'endMain', player: 'p1' });
    expect(s.choice).toMatchObject({ kind: 'card' });
    expect((s.choice as { candidates: string[] }).candidates).toEqual(expect.arrayContaining([red, luri]));
    s = choose(s, luri);
    // ตัวที่สอง: เหลือแต่ตัวที่ยังไม่ได้เลือก
    const second = s.choice as { kind: string; candidates: string[] } | null;
    if (second?.kind === 'card') {
      expect(second.candidates).toEqual([red]);
      s = choose(s, red);
    }
    expect(s.cards[red]!.cores.length).toBe(2);
    expect(s.cards[luri]!.cores.length).toBe(3);
  });

  it('ทหารกายกรรม ฟ็อก: วางคอร์จากวอยด์บนเน็กซัสของเรา 2 ใบ ใบละ 1 เม็ด (ห้ามซ้ำใบเดิม)', () => {
    let s = setup();
    const fog = put(s, 'p1', no('ทหารกายกรรม ฟ็อก'), 1);
    const n1 = put(s, 'p1', no('อารามคันนงพันรูป'), 0);
    const n2 = put(s, 'p1', no('อารามคันนงพันรูป'), 0);
    const ab = db.get(s.cards[fog]!.cardNo).abilities[0]!;
    if (ab.kind !== 'trigger') throw new Error('trigger');
    s.queue = [{ controller: 'p1', sourceId: fog, steps: [...ab.steps], paidWithSoul: false, trashWhenDone: false }];
    s = act(s, { type: 'endMain', player: 'p1' });
    expect((s.choice as { candidates: string[] }).candidates).toEqual(expect.arrayContaining([n1, n2]));
    s = choose(s, n1);
    const second = s.choice as { kind: string; candidates: string[] } | null;
    if (second?.kind === 'card') s = choose(s, second.candidates[0]!);
    expect(s.cards[n1]!.cores.length).toBe(1);
    expect(s.cards[n2]!.cores.length).toBe(1);
  });
});
