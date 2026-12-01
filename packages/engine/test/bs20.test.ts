import { describe, expect, it } from 'vitest';
import { loadAllCards, loadBS20Cards } from '@bs/cards';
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
  const id = `t20-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `t20-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: false };
    return coreId;
  });
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function card(s: GameState, player: PlayerId, cardNo: string, zone: 'hand' | 'trashCards'): string {
  const id = `t20-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player][zone].push(id);
  return id;
}
/** เบรฟร่วมร่างกับ host */
function brave(s: GameState, host: string, cardNo: string): string {
  const id = `t20-card-${++seq}`;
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
describe('Booster Set 20 (แดง)', () => {
  it('การ์ดทุกใบผูกสคริปต์ได้ และทุกบรรทัดมีสคริปต์', () => {
    const cards = loadBS20Cards().all();
    expect(cards.length).toBeGreaterThanOrEqual(15);
    for (const c of cards) {
      const covered = new Set(c.abilities.map((a) => a.source));
      c.effects.forEach((_, i) => expect(covered.has(i), `${c.name} บรรทัด ${i + 1}`).toBe(true));
    }
  });

  it('บุลเล็ตไฟร์ Trigger Counter: การ์ดที่ฮิตขึ้นมือ · การ์ดสีแดง = Guard (ผลฮิตไม่ทำงาน)', () => {
    for (const [topNo, guarded] of [
      [DARIU, true],
      [no('อัลติเมทอีเรเซอร์'), false], // สีขาว คอสต์ 4
    ] as const) {
      let s = setup();
      const nova = put(s, 'p1', no('อัลติเมท ซีคเวิร์ม โนวา'), 3);
      put(s, 'p1', DARIU, 1);
      const victim = put(s, 'p2', DARIU, 1);
      card(s, 'p2', no('บุลเล็ตไฟร์'), 'hand');
      const hit = top(s, 'p2', topNo); // คอสต์ไม่เกิน 4 = Critical Hit (ทำลาย BP ไม่เกิน 12000)
      s = attack(toAttack(s), nova);
      s = option(s, 'ใช้ Trigger Counter');
      s = settle(s, [victim]);
      expect(s.players.p2.hand.includes(hit)).toBe(true);
      expect(s.players.p2.field.includes(victim)).toBe(guarded);
    }
  });

  it('บุลเล็ตไฟร์ [Flash]: ทำลายสปิริตคู่แข่ง BP รวมไม่เกิน 5000', () => {
    let s = setup();
    const a = put(s, 'p2', DARIU, 1); // 3000
    const b = put(s, 'p2', DARIU, 3); // Lv2
    const magic = card(s, 'p1', no('บุลเล็ตไฟร์'), 'hand');
    for (let i = 0; i < 3; i++) put(s, 'p1', DARIU, 1); // ลดคอสต์แดง 2 → 3
    s = act(s, { type: 'useMagic', player: 'p1', cardId: magic, timing: 'flash', payment: s.players.p1.reserve.slice(0, 3) } as Action);
    expect(s.choice?.kind).toBe('multiCard');
    s = choose(s, { cards: [a] } as never);
    s = settle(s);
    expect(s.players.p2.field.includes(a)).toBe(false);
    expect(s.players.p2.field.includes(b)).toBe(true);
  });

  it('เบรฟซาจิทาเรียส: ร่วมร่างกับเบรฟเผ่า [ดาราจักร] ได้ 2 ใบ (เบรฟเผ่าอื่นยังได้ใบเดียว)', async () => {
    const { braveRoom } = await import('../src/rules');
    const s = setup();
    const host = put(s, 'p1', no('อัลติเมท ซีคเวิร์ม โนวา'), 1);
    const sag = put(s, 'p1', no('เกราะดาวพลธนู เบรฟซาจิทาเรียส'), 1);
    s.players.p1.field = s.players.p1.field.filter((x) => x !== sag);
    s.cards[host]!.cardNo = no('มังกรปราชญ์ ไครอน');
    s.cards[host]!.braves.push(sag);
    const galaxy = card(s, 'p1', no('เกราะดาวปืนใหญ่ บัลด์ลิซาร์ด'), 'hand'); // ไม่ใช่ดาราจักร
    expect(braveRoom(s, db, host, galaxy)).toBe(false);
    const g2 = card(s, 'p1', db.all().find((c) => c.type === 'brave' && c.family.includes('ดาราจักร') && c.name !== 'เกราะดาวพลธนู เบรฟซาจิทาเรียส')!.cardNo, 'hand');
    expect(braveRoom(s, db, host, g2)).toBe(true);
  });

  it('ริวแมน เรย์แลนเซอร์: อัญเชิญสามเทพมังกรจากเด็คไม่ได้ถ้ามีชื่อเดียวกันบนสนาม', async () => {
    const { matchesFilter } = await import('../src/rules');
    const s = setup();
    const saber = no('จักรพรรดิมังกรศักดิ์สิทธิ์ อัลติเมท เซเบอร์');
    const inDeck = top(s, 'p1', saber);
    const f = { types: ['ultimate' as const], family: 'สามเทพมังกร', nameNotOnField: true as const };
    expect(matchesFilter(s, db, inDeck, f)).toBe(true);
    put(s, 'p1', saber, 1);
    expect(matchesFilter(s, db, inDeck, f)).toBe(false);
  });

  it('เซเบอร์ (เบิร์ส): อัลติเมทที่อัญเชิญด้วยเอฟเฟกต์ต้องผ่านเงื่อนไขอัญเชิญ (ไม่มีสปิริตสีแดง = ไม่ลงสนาม ไปแทรช)', () => {
    const run = (withRed: boolean) => {
      let s = setup();
      if (withRed) put(s, 'p1', DARIU, 1); // สปิริตสีแดง
      const saber = card(s, 'p1', no('จักรพรรดิมังกรศักดิ์สิทธิ์ อัลติเมท เซเบอร์'), 'hand');
      s.players.p1.hand = s.players.p1.hand.filter((x) => x !== saber);
      s.players.p1.burst = saber;
      while (s.players.p1.life.length > 3) s.players.p1.reserve.push(s.players.p1.life.pop()!);
      const ab = db.get(s.cards[saber]!.cardNo).abilities.find((x) => x.kind === 'burst')!;
      if (ab.kind !== 'burst') throw new Error('burst');
      s.players.p1.burst = null;
      s.queue = [{ controller: 'p1', sourceId: saber, steps: [...ab.steps], paidWithSoul: false, trashWhenDone: true }];
      s = settle(act(s, { type: 'endMain', player: 'p1' }));
      return { s, saber };
    };
    const no1 = run(false);
    expect(no1.s.players.p1.field).not.toContain(no1.saber);
    expect(no1.s.players.p1.trashCards).toContain(no1.saber);
    expect(no1.s.players.p1.life.length).toBe(4); // ท่อนวางคอร์ที่ไลฟ์ยังทำงาน
    const ok = run(true);
    expect(ok.s.players.p1.field).toContain(ok.saber);
  });

  it('ฟอร์บิดเดนเกรฟ: อัญเชิญอัลติเมทจากแทรช "โดยไม่สนเงื่อนไขอัญเชิญ" = ไม่ต้องผ่านเงื่อนไข', () => {
    let s = setup();
    const ult = db.all().find((c) => c.type === 'ultimate' && c.summonCondition && (c.family.includes('รุ่นใหม่') || c.family.includes('มารต้องสาป')))!;
    const id = card(s, 'p1', ult.cardNo, 'trashCards');
    const ab = db.get(no('ฟอร์บิดเดนเกรฟ')).abilities[0]!;
    if (ab.kind !== 'magic') throw new Error('magic');
    s.queue = [{ controller: 'p1', sourceId: id, steps: [...ab.steps], paidWithSoul: false, trashWhenDone: false }];
    s = settle(act(s, { type: 'endMain', player: 'p1' }), [id]);
    expect(s.players.p1.field).toContain(id);
  });

  it('ริวแมน แลนด์แอ็กซ์ Lv3: อัลติเมทของเรามีแต่สามเทพมังกร = ถือว่า Lv สูงสุด', async () => {
    const { cardLevel } = await import('../src/rules');
    const s = setup();
    put(s, 'p1', no('ริวแมน แลนด์แอ็กซ์'), 3);
    const saber = put(s, 'p1', no('จักรพรรดิมังกรศักดิ์สิทธิ์ อัลติเมท เซเบอร์'), 1);
    expect(cardLevel(s, db, saber)).toBe(5);
    const other = put(s, 'p1', no('เฟลมคูการ์'), 1);
    expect(cardLevel(s, db, saber)).toBe(3);
    expect(cardLevel(s, db, other)).toBe(3);
  });

  it('บาลิสต้าทะลวงฟ้า Lv2: สปิริตร่วมร่างทำลายอัลติเมทคู่แข่งด้วยการเทียบ BP = ไลฟ์คู่แข่ง -1', () => {
    let s = setup();
    put(s, 'p1', no('บาลิสต้าทะลวงฟ้า'), 2);
    const host = put(s, 'p1', no('มังกรปราชญ์ ไครอน'), 3); // Lv2 8000
    brave(s, host, no('เกราะดาวดุร้าย โบลแบร์'));
    const ult = put(s, 'p2', no('เฟลมคูการ์'), 1); // Lv3 6000
    s = settle(attack(toAttack(s), host));
    while (s.battle?.flash) s = settle(act(s, { type: 'passFlash', player: s.battle.flash.priority }));
    s = settle(act(s, { type: 'declareBlock', player: 'p2', blockerId: ult }));
    while (s.battle?.flash) s = settle(act(s, { type: 'passFlash', player: s.battle.flash.priority }));
    expect(s.players.p2.field.includes(ult)).toBe(false);
    expect(s.players.p2.life.length).toBe(4);
  });
});

describe('Booster Set 20 (ขาว)', () => {
  it('บีมอาราชิ: ตัวกรองคอสต์ต่ำที่สุด (lowestCost)', async () => {
    const { matchesFilter } = await import('../src/rules');
    const s = setup();
    const cheap = put(s, 'p2', DARIU, 1); // คอสต์ 1
    const big = put(s, 'p2', no('มังกรปราชญ์ ไครอน'), 1); // คอสต์ 5
    expect(matchesFilter(s, db, cheap, { lowestCost: true })).toBe(true);
    expect(matchesFilter(s, db, big, { lowestCost: true })).toBe(false);
  });

  it('เลโอไมเนอร์: ร่วมร่างกับเผ่าใดเผ่าหนึ่ง · เลโอเบรฟ: เผ่าขุนพลดวงดาว หรือ คอสต์ 8+ · ทีเกอร์: โมบิลไม่สนเงื่อนไข (ยกเว้นเลโอเบรฟ)', () => {
    const s = setup();
    const minor = db.get(no('เกราะดาวผู้กล้า เลโอไมเนอร์'));
    const leo = db.get(no('เกราะดาวสิงห์ เลโอเบรฟ'));
    const shark = put(s, 'p1', no('แทงก์โมบิล เชอร์แมน'), 1); // อาวุธ คอสต์ 2
    const dariu = put(s, 'p1', DARIU, 1);
    const fit = (b: typeof minor, host: string) => braveFits(b, db.get(s.cards[host]!.cardNo), { state: s, db, hostId: host });
    expect(fit(minor, shark)).toBe(true); // อาวุธ
    expect(fit(minor, dariu)).toBe(false);
    const fencer = put(s, 'p1', no('จักรพรรดิเครื่องรบ ไรด์เฟนเซอร์'), 1); // ขุนพลดวงดาว คอสต์ 5
    expect(fit(leo, fencer)).toBe(true); // เผ่าตรง (คอสต์ไม่ถึง 8 ก็ได้)
    expect(fit(leo, shark)).toBe(false);
    put(s, 'p1', no('แทงก์โมบิล ทีเกอร์'), 1);
    const plainBrave = db.get(no('เกราะดาวดุร้าย โบลแบร์')); // คอสต์ 4 ขึ้นไป
    expect(fit(plainBrave, shark)).toBe(true); // โมบิล ไม่สนเงื่อนไข
    expect(fit(plainBrave, dariu)).toBe(false);
    expect(fit(leo, shark)).toBe(false); // เลโอเบรฟไม่สนเงื่อนไขไม่ได้
  });

  it('แทงก์โมบิล M6 Lv2: [เมื่อโจมตีขณะร่วมร่าง] ของโมบิลร่วมร่างทำงานตอนป้องกัน (ทีเกอร์ ทิ้งเบิร์ส + อัลติเมทกลับมือ)', () => {
    for (const withM6 of [true, false]) {
      let s = setup();
      if (withM6) put(s, 'p1', no('แทงก์โมบิล M6'), 2);
      const tiger = put(s, 'p1', no('แทงก์โมบิล ทีเกอร์'), 2);
      brave(s, tiger, no('เกราะดาวดุร้าย โบลแบร์'));
      const atk = put(s, 'p2', DARIU, 1);
      const ult = put(s, 'p2', no('เฟลมคูการ์'), 1);
      const b = card(s, 'p2', DARIU, 'hand');
      s.players.p2.hand = s.players.p2.hand.filter((x) => x !== b);
      s.players.p2.burst = b;
      s.turnPlayer = 'p2';
      s = act(s, { type: 'endMain', player: 'p2' });
      s = settle(act(s, { type: 'declareAttack', player: 'p2', attackerId: atk }));
      while (s.battle?.flash) s = settle(act(s, { type: 'passFlash', player: s.battle.flash.priority }));
      s = settle(act(s, { type: 'declareBlock', player: 'p1', blockerId: tiger }));
      expect(s.players.p2.field.includes(ult)).toBe(!withM6);
      expect(s.players.p2.burst === b).toBe(!withM6);
    }
  });

  it('วาลคิรี่: ในเทิร์นนี้อัลติเมทรุ่นใหม่ของเราไม่ถูกสปิริตป้องกัน', async () => {
    const { blockersFor } = await import('../src/rules');
    let s = setup();
    const valk = put(s, 'p1', no('สาวศึก วาลคิรี่'), 3);
    const blocker = put(s, 'p2', DARIU, 1);
    s.queue = [{ controller: 'p1', sourceId: valk, steps: [{ do: 'unblockableBySpiritsThisTurn', filter: { types: ['ultimate'], family: 'รุ่นใหม่' } }], paidWithSoul: false, trashWhenDone: false }];
    s = toAttack(s);
    s = attack(s, valk);
    s = settle(s);
    expect(blockersFor(s, db, 'p2')).not.toContain(blocker);
  });

  it('เซเว่นธ์ฟอร์ซ [Main]: อัลติเมทรุ่นใหม่ของเรา 1 ตัวถือว่ามีคอสต์ 7 ในเทิร์นนี้', () => {
    let s = setup();
    const cougar = put(s, 'p1', no('เฟลมคูการ์'), 1); // คอสต์ 4
    s.queue = [{ controller: 'p1', sourceId: cougar, steps: [{ do: 'costSetChosenThisTurn', filter: { types: ['ultimate'], family: 'รุ่นใหม่' }, cost: 7 }], paidWithSoul: false, trashWhenDone: false }];
    expect(fieldCost(s, db, cougar)).toBe(4);
    s = toAttack(s);
    expect(fieldCost(s, db, cougar)).toBe(7);
  });
});

describe('Booster Set 20 (ม่วง) · Poison Blade', () => {
  const passBattle = (s: GameState) => {
    while (s.battle?.flash) s = settle(act(s, { type: 'passFlash', player: s.battle.flash.priority }));
    return s;
  };

  it('แอเรียล Poison Blade 1: โจมตี → การ์ดบนสุดเด็คคู่แข่งไปอยู่ใต้สปิริตคู่แข่ง · ออกจากสนาม = ลงแทรช', () => {
    let s = setup();
    const ariel = put(s, 'p1', no('อัศวินตกสวรรค์ แอเรียล'), 1);
    const foe = put(s, 'p2', no('อัศวินตกสวรรค์ แอเรียล'), 1); // BP 1000 เท่ากัน
    const topId = s.players.p2.deck[0]!;
    s = settle(attack(toAttack(s), ariel));
    expect(s.cards[foe]!.under).toEqual([topId]);
    expect(s.players.p2.deck.includes(topId)).toBe(false);
    // คู่แข่งป้องกันด้วยตัวที่มีการ์ดใต้ (BP 1000 เท่ากัน = ถูกทำลายทั้งคู่)
    s = passBattle(s);
    s = passBattle(settle(act(s, { type: 'declareBlock', player: 'p2', blockerId: foe })));
    expect(s.players.p2.field.includes(foe)).toBe(false);
    expect(s.players.p2.trashCards).toContain(topId);
  });

  it('เอคเลอุส [ร่วมร่าง]: Poison Blade วางเพิ่ม +1 ใบ', () => {
    let s = setup();
    const ariel = put(s, 'p1', no('อัศวินตกสวรรค์ แอเรียล'), 1);
    brave(s, ariel, no('เกราะดาวผู้พิทักษ์ เอคเลอุส'));
    const foe = put(s, 'p2', DARIU, 1);
    s = settle(attack(toAttack(s), ariel));
    expect(s.cards[foe]!.under?.length).toBe(2);
  });

  it('อาริอค Lv2: สปิริตคู่แข่งที่มีการ์ดใต้ ต้องส่งคอร์ 1 เม็ดลงแทรชก่อนโจมตี', () => {
    let s = setup();
    put(s, 'p1', no('อัศวินตกสวรรค์ อาริอค'), 2);
    const foe = put(s, 'p2', DARIU, 3);
    s.cards[foe]!.under = [s.players.p2.deck.shift()!];
    s.turnPlayer = 'p2';
    s = act(s, { type: 'endMain', player: 'p2' });
    const trash = s.players.p2.trashCores.length;
    s = settle(act(s, { type: 'declareAttack', player: 'p2', attackerId: foe }));
    expect(s.cards[foe]!.cores.length).toBe(2);
    expect(s.players.p2.trashCores.length - trash).toBe(1);
  });

  it('แซนด์ดีมอน: อัลติเมทคู่แข่งคอสต์ -1 ต่อการ์ดที่อยู่ใต้', () => {
    const s = setup();
    put(s, 'p1', no('แซนด์ดีมอน'), 1);
    const ult = put(s, 'p2', no('เฟลมคูการ์'), 1); // คอสต์ 4
    expect(fieldCost(s, db, ult)).toBe(4);
    s.cards[ult]!.under = [s.players.p2.deck.shift()!, s.players.p2.deck.shift()!];
    expect(fieldCost(s, db, ult)).toBe(2);
  });

  it('จูเดคก้า: สปิริตที่มี Poison Blade ของเราถูกทำลายจากการเทียบ BP = อยู่ต่อแบบเสื่อมสภาพ', () => {
    let s = setup();
    put(s, 'p1', no('เมืองโบราณแห่งวิญญาณ จูเดคก้า'), 0);
    const ariel = put(s, 'p1', no('อัศวินตกสวรรค์ แอเรียล'), 1); // BP 1000
    const foe = put(s, 'p2', DARIU, 1); // BP 3000
    s = passBattle(settle(attack(toAttack(s), ariel)));
    s = passBattle(settle(act(s, { type: 'declareBlock', player: 'p2', blockerId: foe })));
    expect(s.players.p1.field).toContain(ariel);
    expect(s.cards[ariel]!.state).toBe('exhausted');
  });

  it('ไลท์นิ่งพอยซัน: ทำลายตัวที่มีการ์ดใต้ 3 ใบขึ้นไป แล้วย้ายการ์ดใต้ไปไว้ใต้อีกตัว', () => {
    let s = setup();
    const a = put(s, 'p2', DARIU, 1);
    const b = put(s, 'p2', DARIU, 1);
    const under = [s.players.p2.deck.shift()!, s.players.p2.deck.shift()!, s.players.p2.deck.shift()!];
    s.cards[a]!.under = [...under];
    const magic = card(s, 'p1', no('ไลท์นิ่งพอยซัน'), 'hand');
    for (let i = 0; i < 2; i++) put(s, 'p1', no('อัศวินตกสวรรค์ แอเรียล'), 1); // ลดคอสต์ม่วง 2 → 1
    s = act(s, { type: 'useMagic', player: 'p1', cardId: magic, timing: 'flash', payment: s.players.p1.reserve.slice(0, 1) } as Action);
    s = settle(s, [a]);
    expect(s.players.p2.field.includes(a)).toBe(false);
    expect(s.cards[b]!.under).toEqual(under);
  });

  it('เนเมซิส Lv2: ถูกป้องกัน → ไลฟ์คู่แข่ง -1 ต่อการ์ดใต้ของคู่แข่งทั้งหมด 3 ใบ (นับตอนป้องกัน)', () => {
    let s = setup();
    const nem = put(s, 'p1', no('เทพอัศวินทมิฬ เนเมซิส'), 3);
    const foe = put(s, 'p2', DARIU, 1);
    s.cards[foe]!.under = [s.players.p2.deck.shift()!, s.players.p2.deck.shift()!, s.players.p2.deck.shift()!, s.players.p2.deck.shift()!];
    s = passBattle(settle(attack(toAttack(s), nem), [foe])); // Poison Blade 2 → ใต้ foe รวม 6
    expect(s.cards[foe]!.under?.length).toBe(6);
    s = settle(act(s, { type: 'declareBlock', player: 'p2', blockerId: foe }));
    expect(s.players.p2.life.length).toBe(3);
  });
});

describe('Poison Blade กรณีขอบ (กติกา 14)', () => {
  it('ข้อ 3: เบรฟที่อยู่เดี่ยวและมีการ์ดใต้ ไปร่วมร่าง → การ์ดใต้รวมเข้ากับผู้ร่วมร่าง', () => {
    let s = setup();
    const host = put(s, 'p1', no('มังกรปราชญ์ ไครอน'), 3);
    const bear = put(s, 'p1', no('เกราะดาวดุร้าย โบลแบร์'), 1); // เบรฟอยู่เดี่ยว
    const a = s.players.p1.deck.shift()!;
    const b = s.players.p1.deck.shift()!;
    s.cards[host]!.under = [a];
    s.cards[bear]!.under = [b];
    s = act(s, { type: 'brave', player: 'p1', braveId: bear, hostId: host } as Action);
    expect(s.cards[host]!.braves).toContain(bear);
    expect(s.cards[host]!.under).toEqual([a, b]);
    expect(s.cards[bear]!.under).toBeUndefined();
  });

  it('Kagemusha ดักเป้า Poison Blade: เป้าที่มี Soul Core → อัญเชิญ S23 แล้วการ์ดไปอยู่ใต้ S23 แทน', () => {
    let s = setup();
    const ariel = put(s, 'p1', no('อัศวินตกสวรรค์ แอเรียล'), 1);
    const target = put(s, 'p2', DARIU, 1);
    s.cores[s.cards[target]!.cores[0]!]!.isSoul = true;
    const s23 = card(s, 'p2', no('นักรบเครื่องกล S23'), 'hand');
    s = attack(toAttack(s), ariel);
    expect(s.choice).toMatchObject({ kind: 'card', player: 'p1' });
    s = choose(s, target);
    expect(s.choice).toMatchObject({ kind: 'option', player: 'p2' });
    s = option(s, 'Kagemusha: อัญเชิญ');
    s = settle(s, [s23]);
    expect(s.players.p2.field).toContain(s23);
    expect(s.cards[s23]!.under?.length).toBe(1);
    expect(s.cards[target]!.under).toBeUndefined();
  });
});

describe('เลโอเบรฟ (รายงานผู้เล่น)', () => {
  it('ร่วมร่างอยู่: แอทแท็คสเต็ปของเรา สปิริตคู่แข่ง Lv3 ลงมาเสื่อมสภาพ (ป้องกัน) = ผู้ร่วมร่างฟื้นสภาพ', () => {
    let s = setup();
    const host = put(s, 'p1', no('ผู้เฝ้ามองกาลเวลา โฮโรโร-กิอุม'), 3);
    brave(s, host, no('เกราะดาวสิงห์ เลโอเบรฟ'));
    const blocker = put(s, 'p2', DARIU, 1); // Lv1 BP 3000
    s = settle(attack(toAttack(s), host));
    expect(s.cards[host]!.state).toBe('exhausted');
    while (s.battle?.flash) s = settle(act(s, { type: 'passFlash', player: s.battle.flash.priority }));
    s = settle(act(s, { type: 'declareBlock', player: 'p2', blockerId: blocker }));
    while (s.battle?.flash) s = settle(act(s, { type: 'passFlash', player: s.battle.flash.priority }));
    expect(s.cards[host]!.state).toBe('refresh');
  });
});
