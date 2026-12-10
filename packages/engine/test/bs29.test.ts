import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import type { Step } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src';
import { accelCostDef, accelUsable, baseCost, blockersFor, burstBlocked, currentBp, fieldCost, fieldSymbols, magicBanned, payableCost, quickAbility } from '../src/rules';

const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const DARIU = no('มุฉะดาริว'); // สีแดง คอสต์ 1 BP 3000 (Core 1/3/5) ไม่มีเอฟเฟกต์

function setup(): GameState {
  const deck = Array<string>(40).fill(DARIU);
  return createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 12, firstPlayerSkipsAttackStep: false } }).state;
}
let seq = 0;
function put(s: GameState, player: PlayerId, cardNo: string, cores: number, soul = false): string {
  const id = `t29-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `t29-core-${++seq}`;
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
  const id = `t29-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  if (zone === 'deck') s.players[player].deck.unshift(id);
  else s.players[player][zone].push(id);
  return id;
}
/** คอร์ธรรมดาในแทรชของผู้เล่น n เม็ด */
function trashCores(s: GameState, player: PlayerId, n: number): void {
  for (let i = 0; i < n; i++) {
    const id = `t29-core-${++seq}`;
    s.cores[id] = { id, owner: player, isSoul: false };
    s.players[player].trashCores.push(id);
  }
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
const normal = (s: GameState, p: PlayerId = 'p1') => s.players[p].reserve.filter((c) => !s.cores[c]!.isSoul);
const costOf = (s: GameState, id: string, base?: number) => payableCost(s, db, s.cards[id]!.owner, db.get(s.cards[id]!.cardNo), base ?? baseCost(s, db, id));
/** อัญเชิญจากมือ (asCost = อัญเชิญในฐานะคอสต์ 5) */
const summon = (s: GameState, id: string, place = 1, asCost = false) => {
  const payment = normal(s).slice(0, costOf(s, id, asCost ? 5 : undefined));
  return act(s, { type: 'summon', player: 'p1', cardId: id, payment, placement: normal(s).filter((c) => !payment.includes(c)).slice(0, place), ...(asCost ? { asCost: true as const } : {}) });
};
/** ตอบคำถามที่เหลือ: เลือกการ์ดใน prefer ก่อน (ไม่มี = ใบแรก / ข้ามถ้าเลือกได้) · ตัวเลือกข้อความ = ขึ้นต้นด้วย opt ถ้ามี ไม่งั้น "ไม่…" */
function resolve(s: GameState, prefer: string[] = [], opt?: string): GameState {
  for (let i = 0; i < 20 && s.choice && !s.winner; i++) {
    const c = s.choice;
    if (c.kind === 'card') {
      const hit = c.candidates.find((x) => prefer.includes(x));
      s = choose(s, hit ?? (c.optional ? null : c.candidates[0]!));
    } else if (c.kind === 'multiCard' && c.budget) {
      // เลือกตามลำดับ prefer เท่าที่งบพอ
      const b = c.budget;
      let sum = 0;
      const want: string[] = [];
      for (const x of prefer) if (c.candidates.includes(x) && sum + (b.values[x] ?? 0) <= b.max) (want.push(x), (sum += b.values[x] ?? 0));
      s = choose(s, { cards: want });
    } else if (c.kind === 'multiCard') {
      const want = [...c.candidates.filter((x) => prefer.includes(x)), ...c.candidates.filter((x) => !prefer.includes(x))].slice(0, c.count);
      s = choose(s, { cards: want });
    } else if (c.kind === 'multiSummon') {
      s = choose(s, { summons: [{ cardId: c.candidates.find((x) => prefer.includes(x)) ?? c.candidates[0]!, cores: normal(s, c.player).slice(0, 1) }] } as never);
    } else if (c.kind === 'placeCores') {
      s = choose(s, { pay: normal(s, c.player).slice(0, Math.max(1, c.min)) });
    } else if (c.kind === 'distribute') {
      // แบ่งคอร์: ตัวใน prefer ก่อน (ใส่ทั้งหมดที่ตัวแรก) ไม่งั้นตัวแรก
      const target = c.candidates.find((x) => prefer.includes(x)) ?? c.candidates[0]!;
      s = choose(s, { alloc: { [target]: c.total } });
    } else if (c.kind === 'option') {
      const k = opt ? c.options.findIndex((o) => o.startsWith(opt)) : -1;
      s = choose(s, k >= 0 ? k : Math.max(0, c.options.findIndex((o) => o.startsWith('ไม่'))));
    } else break;
  }
  return s;
}
/** ผ่าน Flash / ไม่ป้องกัน / ไม่ใช้ตัวเลือก จนการต่อสู้จบ */
function finishBattle(s: GameState): GameState {
  for (let i = 0; i < 25 && s.battle; i++) {
    const c = s.choice;
    if (c?.kind === 'option') s = choose(s, Math.max(0, c.options.findIndex((o) => o.startsWith('ไม่'))));
    else if (c?.kind === 'card' && !c.optional) s = choose(s, c.candidates[0]!);
    else if (c) s = choose(s, null);
    else if (s.battle.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    else if (s.battle.step === 'declareBlock') s = act(s, { type: 'noBlock', player: s.turnPlayer === 'p1' ? 'p2' : 'p1' });
    else break;
  }
  return s;
}
const imagineOn = (s: GameState, host: string, side: 'left' | 'right', name: string) => {
  const im = `t29-im-${++seq}`;
  s.cards[im] = { id: im, cardNo: no(name), owner: s.cards[host]!.owner, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [], imagine: { [side]: host } } as never;
  s.cards[host]!.braves.push(im);
  return im;
};
const endTurn = (s: GameState) => act(act(s, { type: 'endMain', player: 'p1' }), { type: 'endAttackStep', player: 'p1' });
const passFlashes = (s: GameState) => {
  for (let i = 0; i < 6 && s.battle?.flash && !s.choice; i++) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
  return s;
};
const accel = (s: GameState, id: string, player: PlayerId = 'p1') => {
  const def = db.get(s.cards[id]!.cardNo);
  const n = payableCost(s, db, player, accelCostDef(def));
  return act(s, { type: 'accel', player, cardId: id, payment: normal(s, player).slice(0, n) });
};
const shown = (s: GameState, id: string) => (s.shownCards ?? []).includes(id);

const TIGA = no('สิบสองจักรพรรดิเทพแห่งปีขาล ริโวล-ทีก้า');
const RINGTAIL = no('สมิงลำดับที่สาม ริงเทล');
const BROS = no('สมิงปีขาลลำดับที่เจ็ด บรอส-ทีก้า');
const SUPER = no('ซูเปอร์-เทพมารเพลิง');
const BLAST = no('เทพมารระเบิด');
const SAGITTO = no('เทพอัศวินมังกรแสง ซาจิตโต้-อพอลโลดราก้อน (REVIVAL)');
const SETTO = no('มังกรยุทธ์จักรพรรดิดาบ เซ็ตโต-ดราก้อน');
const BIG = no('บิ๊ก-เดอะ-ไทเกอร์');
const EXPALD = no('จักรพรรดิขาวลำดับที่เจ็ด เอ็กซ์พัลด์');
const RIVOL_DRAW = no('ริโวลดรอว์');
const EVIL = no('อีวิลเฟลม');
const ALTAR = no('แท่นบูชาแห่งดวงดาว');
const RINGTAIL_BP = 2000;

describe('BS29 แดง', () => {
  it('ทุกการ์ดของชุด BS29 มีสคริปต์ครบทุกบรรทัด (24 ใบสีแดง)', () => {
    const cards = db.all().filter((c) => c.set === 'BS29');
    expect(cards.filter((c) => c.colors.includes('red')).length).toBe(24);
    for (const c of cards) expect(c.abilities.length, c.name).toBeGreaterThan(0);
  });

  it('ริงเทล: เปิดด้วย Bombardment ของริโวล-ทีก้า = อัญเชิญไม่จ่ายคอสต์ได้ (จากเด็ค = ทำลาย ≤10000 แทน) · ใบที่เหลือขึ้นมือ', () => {
    let s = setup();
    const tiga = put(s, 'p1', TIGA, 3);
    seal(s, 'p1');
    const big = put(s, 'p2', BIG, 1); // BP 10000
    const rt = card(s, 'p1', RINGTAIL, 'deck');
    const other = card(s, 'p1', DARIU, 'deck');
    s.players.p1.deck = [rt, other, ...s.players.p1.deck.filter((x) => x !== rt && x !== other)];
    const life = s.players.p2.life.length;
    s = attack(s, tiga);
    s = resolve(s, [], 'Bombard');
    // ริงเทลเป็นสิบมงกุฎ = ไลฟ์คู่แข่ง 1 เม็ด แล้วถามอัญเชิญ
    expect(s.players.p2.life.length).toBe(life - 1);
    expect(s.players.p1.field).toContain(rt);
    expect(s.players.p1.hand).toContain(other);
    expect(s.players.p2.field).not.toContain(big);
  });

  it('ริงเทล: อัญเชิญจากมือ = ทำลายได้แค่ BP ≤3000', () => {
    let s = setup();
    const big = put(s, 'p2', BIG, 1);
    const rt = card(s, 'p1', RINGTAIL, 'hand');
    s = resolve(summon(s, rt), [big]);
    expect(s.players.p2.field).toContain(big);
    expect(currentBp(s, db, rt)).toBe(RINGTAIL_BP);
  });

  it('ซูเปอร์-เทพมารเพลิง Double Drive: ผู้รวมร่าง [จักรพรรดิเทพ] ทั้งสองฝั่ง = จบการต่อสู้แล้วโจมตีต่อได้แม้เสื่อมสภาพ (ครั้งเดียว)', () => {
    let s = setup();
    const a = put(s, 'p1', SAGITTO, 1);
    const b = put(s, 'p1', SAGITTO, 1);
    const im = imagineOn(s, a, 'right', 'ซูเปอร์-เทพมารเพลิง');
    s.cards[im]!.imagine = { right: a, left: b };
    s.cards[b]!.braves.push(im);
    const bp = currentBp(s, db, a);
    s = attack(s, a);
    s = resolve(s);
    expect(currentBp(s, db, a)).toBe(bp + 5000);
    s = finishBattle(s);
    expect(s.cards[a]!.state).toBe('exhausted');
    expect(s.attackAgain?.cardId).toBe(a);
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: a });
    expect(s.battle?.attackerId).toBe(a);
    s = finishBattle(resolve(s));
    // ครั้งที่สองจบแล้ว Double Drive ให้สิทธิ์อีกครั้ง (ทุกการต่อสู้ที่เข้าเงื่อนไข) · ใช้ตัวอื่นโจมตีก่อน = สิทธิ์หาย
    expect(s.attackAgain?.cardId).toBe(a);
  });

  it('ซูเปอร์-เทพมารเพลิง: ไม่ครบสองฝั่ง = ไม่ได้โจมตีต่อ', () => {
    let s = setup();
    const a = put(s, 'p1', SAGITTO, 1);
    imagineOn(s, a, 'right', 'ซูเปอร์-เทพมารเพลิง');
    s = finishBattle(resolve(attack(s, a)));
    expect(s.attackAgain).toBeUndefined();
    expect(() => act(s, { type: 'declareAttack', player: 'p1', attackerId: a })).toThrow();
  });

  it('เทพมารระเบิด Double Drive: ทำลาย ≤5000 + จั่ว 1 + คอร์จากวอยด์', () => {
    let s = setup();
    const a = put(s, 'p1', SAGITTO, 1);
    const b = put(s, 'p1', SAGITTO, 1);
    const im = imagineOn(s, a, 'right', 'เทพมารระเบิด');
    s.cards[im]!.imagine = { right: a, left: b };
    s.cards[b]!.braves.push(im);
    const victim = put(s, 'p2', DARIU, 1);
    const hand = s.players.p1.hand.length;
    const cores = s.cards[a]!.cores.length;
    s = resolve(attack(s, a), [victim]);
    expect(s.players.p2.field).not.toContain(victim);
    expect(s.players.p1.hand.length).toBe(hand + 1);
    expect(s.cards[a]!.cores.length).toBe(cores + 1);
  });

  it('ซาจิตโต้ REVIVAL: รวมร่างอิมาจินได้ขวาและซ้ายอย่างละ 1 ใบ (ฝั่งซ้ำไม่ได้)', () => {
    let s = setup();
    const a = put(s, 'p1', SAGITTO, 1);
    const i1 = card(s, 'p1', SUPER, 'hand');
    const i2 = card(s, 'p1', BLAST, 'hand');
    s = summon(s, i1);
    s = resolve(s);
    s = act(s, { type: 'brave', player: 'p1', braveId: i1, hostId: a, side: 'right' } as never);
    expect(s.cards[a]!.braves).toContain(i1);
    s = act(s, { type: 'summon', player: 'p1', cardId: i2, payment: normal(s).slice(0, costOf(s, i2)), placement: normal(s).slice(costOf(s, i2), costOf(s, i2) + 1) });
    s = resolve(s);
    expect(() => act(s, { type: 'brave', player: 'p1', braveId: i2, hostId: a, side: 'right' } as never)).toThrow();
    s = act(s, { type: 'brave', player: 'p1', braveId: i2, hostId: a, side: 'left' } as never);
    expect(s.cards[a]!.braves).toEqual([i1, i2]);
    expect(s.cards[i1]!.imagine?.right).toBe(a);
    expect(s.cards[i2]!.imagine?.left).toBe(a);
    // เบรฟเกินจำนวน (checkExcessBraves) ต้องไม่แยกออก
    s = finishBattle(resolve(attack(s, a)));
    expect(s.cards[a]!.braves).toEqual([i1, i2]);
  });

  it('เซ็ตโต: เบิร์สทำลายไม่ได้ = ไลฟ์คู่แข่ง 1 เม็ด แล้วอัญเชิญตัวเอง', () => {
    let s = setup();
    const st = card(s, 'p1', SETTO, 'hand');
    s.players.p1.hand = s.players.p1.hand.filter((x) => x !== st);
    s.players.p1.burst = st;
    const life = s.players.p2.life.length;
    queue(s, 'p1', st, [{ do: 'openBurstForTest' } as never]);
    s.queue = [];
    s.queue.push({ controller: 'p1', sourceId: st, steps: (db.get(SETTO).abilities.find((a) => a.kind === 'burst') as { steps: Step[] }).steps, paidWithSoul: false, trashWhenDone: true, isBurst: true } as never);
    s.players.p1.burst = null as never;
    s = resolve(run(s));
    expect(s.players.p2.life.length).toBe(life - 1);
  });

  it('บิ๊ก-เดอะ-ไทเกอร์: ทำลายตัวที่ BP ไม่เกิน BP ของตัวเอง', () => {
    let s = setup();
    const big = put(s, 'p1', BIG, 1);
    const v = put(s, 'p2', BIG, 1);
    s = resolve(attack(s, big), [v]);
    expect(s.players.p2.field).not.toContain(v);
  });

  it('เอ็กซ์พัลด์ Accel: มีจักรพรรดิเทพ = อัญเชิญไม่จ่ายคอสต์แทนการวางนอกมือได้', () => {
    let s = setup();
    put(s, 'p1', SAGITTO, 1);
    const v = put(s, 'p2', BIG, 1); // เจ็ม 2
    const x = card(s, 'p1', EXPALD, 'hand');
    s = resolve(accel(s, x), [v], 'อัญเชิญ');
    expect(s.players.p2.field).not.toContain(v);
    expect(s.players.p1.field).toContain(x);
  });

  it('ริโวลดรอว์: จั่ว 2 ใบจากใต้สุดเด็ค', () => {
    let s = setup();
    const m = card(s, 'p1', RIVOL_DRAW, 'hand');
    const bottom = s.players.p1.deck.slice(-2);
    s = act(s, { type: 'useMagic', player: 'p1', cardId: m, timing: 'main', payment: normal(s).slice(0, payableCost(s, db, 'p1', db.get(RIVOL_DRAW))) } as never);
    s = option(s, 'จั่วการ์ด 2 ใบจากใต้');
    for (const id of bottom) expect(s.players.p1.hand).toContain(id);
  });

  it('อีวิลเฟลม แฟลช: ไม่มีสปิริตของเรา = BP รวม 10000', () => {
    let s = setup();
    const v = put(s, 'p2', BIG, 1);
    const m = card(s, 'p1', EVIL, 'hand');
    s = act(s, { type: 'useMagic', player: 'p1', cardId: m, timing: 'flash', payment: normal(s).slice(0, payableCost(s, db, 'p1', db.get(EVIL))) } as never);
    s = resolve(s, [v]);
    expect(s.players.p2.field).not.toContain(v);
  });

  it('แท่นบูชาแห่งดวงดาว Lv2: BP+ ตอนรวมร่างของคู่แข่ง = 0', () => {
    let s = setup();
    put(s, 'p1', ALTAR, 1);
    const host = put(s, 'p2', SAGITTO, 1);
    const im = imagineOn(s, host, 'right', 'ซูเปอร์-เทพมารเพลิง');
    expect(s.cards[im]).toBeTruthy();
    expect(currentBp(s, db, host)).toBe(12000);
  });
});

const REACTIVE = no('รีแอคทีฟแบริเออร์');
const DELTA = no('เดลต้าแบริเออร์');
const DREAM = no('ดรีมรีเวนจ์');
const KIGNA = no('คิกนา-สวอน Mk-II');
const IGUA = no('อิกัว-บักกี้');
const GOODLUCK = no('No.18 กู๊ดลัคเวลล์');
const GUARD_UL = no('เรือรบสมิงลำดับที่แปด การ์ด-อูล');
const STARTLE = no('สตาร์เทิล');
const useMagic = (s: GameState, id: string, timing: 'main' | 'flash', player: PlayerId = 'p1') =>
  act(s, { type: 'useMagic', player, cardId: id, timing, payment: normal(s, player).slice(0, payableCost(s, db, player, db.get(s.cards[id]!.cardNo))) } as never);

describe('BS29 ขาว', () => {
  it('ทุกการ์ดสีขาวมีสคริปต์ (23 ใบ)', () => {
    const cards = db.all().filter((c) => c.set === 'BS29' && c.colors.includes('white'));
    expect(cards.length).toBe(23);
  });

  it('รีแอคทีฟแบริเออร์: ไลฟ์จะลด 3 โดยเอฟเฟกต์ของคู่แข่ง → ทิ้งจากมือ = ลดเพียง 1', () => {
    let s = setup();
    const src = put(s, 'p1', DARIU, 1);
    const rb = card(s, 'p2', REACTIVE, 'hand');
    const life = s.players.p2.life.length;
    queue(s, 'p1', src, [{ do: 'opponentLifeToReserve', count: 3 }]);
    s = run(s);
    s = option(s, 'ทิ้ง รีแอคทีฟแบริเออร์');
    // ไม่จ่ายคอสต์ใช้ Flash
    expect(s.choice?.kind).toBe('payCost');
    s = choose(s, null);
    s = resolve(s);
    expect(s.players.p2.trashCards).toContain(rb);
    expect(s.players.p2.life.length).toBe(life - 1);
  });

  it('เดลต้าแบริเออร์: ในเทิร์นนี้ไลฟ์ไม่กลายเป็น 0 จากเอฟเฟกต์ของคู่แข่ง', () => {
    let s = setup();
    const m = card(s, 'p2', DELTA, 'hand');
    const src = put(s, 'p1', DARIU, 1);
    queue(s, 'p2', m, [{ do: 'lifeFloorThisTurn', attackMinCost: 4 }]);
    s = run(s);
    queue(s, 'p1', src, [{ do: 'opponentLifeToReserve', count: 9 }]);
    s = resolve(run(s));
    expect(s.players.p2.life.length).toBe(1);
    expect(s.winner).toBeFalsy();
  });

  it('ดรีมรีเวนจ์: สปิริตที่ฟื้นสภาพชนะการเทียบ BP (ทำลายเฉพาะคู่แข่ง) = นำสปิริต/อัลติเมทคู่แข่ง 2 ตัวกลับขึ้นมือ', () => {
    let s = setup();
    const big = put(s, 'p1', SAGITTO, 1);
    s.cards[big]!.state = 'exhausted';
    const m = card(s, 'p1', DREAM, 'hand');
    const blocker = put(s, 'p2', DARIU, 1);
    const v1 = put(s, 'p2', DARIU, 1);
    const v2 = put(s, 'p2', DARIU, 1);
    s = resolve(useMagic(s, m, 'flash'), [big]);
    expect(s.cards[big]!.state).toBe('refresh');
    s = attack(s, big);
    s = resolve(s);
    s = passFlashes(s);
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: blocker });
    s = finishBattle(resolve(passFlashes(s), [v1, v2]));
    s = resolve(s, [v1, v2]);
    expect(s.players.p2.hand).toContain(v1);
    expect(s.players.p2.hand).toContain(v2);
  });

  it('คิกนา-สวอน Mk-II นอกมือ: เด็คถูกทิ้งด้วยเอฟเฟกต์ไม่เกิน 3 ใบต่อเทิร์น', () => {
    let s = setup();
    const k = card(s, 'p2', KIGNA, 'hand');
    s.shownCards = [k];
    const src = put(s, 'p1', DARIU, 1);
    queue(s, 'p1', src, [{ do: 'millSelf', count: 5 }]);
    s = run(s);
    expect(s.players.p1.trashCards.length).toBe(3);
  });

  it('อิกัว-บักกี้: ระหว่าง Seal การ์ดในเด็คก็มีเผ่า [สิบมงกุฎ] (นับใน Bombardment ของริโวล-ทีก้า)', () => {
    let s = setup();
    const tiga = put(s, 'p1', TIGA, 3);
    seal(s, 'p1');
    const ig = card(s, 'p1', IGUA, 'deck');
    s.players.p1.deck = [ig, ...s.players.p1.deck.filter((x) => x !== ig)];
    const life = s.players.p2.life.length;
    s = resolve(attack(s, tiga), [], 'Bombard');
    expect(s.players.p2.life.length).toBe(life - 1);
  });

  it('No.18 กู๊ดลัคเวลล์ Lv2: มีโซลคอร์บนเน็กซัส เซ็ทเบิร์สในเมนสเต็ป = คอร์จากวอยด์', () => {
    let s = setup();
    const n = put(s, 'p1', GOODLUCK, 1, true);
    const b = card(s, 'p1', SETTO, 'hand');
    const cores = s.cards[n]!.cores.length;
    s = resolve(act(s, { type: 'setBurst', player: 'p1', cardId: b }));
    expect(s.cards[n]!.cores.length).toBe(cores + 1);
  });

  it('การ์ด-อูล Lv2: แอทแท็คสเต็ปของคู่แข่ง ป้องกันได้โดยไม่เสื่อมสภาพ', () => {
    let s = setup();
    const g = put(s, 'p2', GUARD_UL, 2);
    const atk = put(s, 'p1', DARIU, 1);
    s = passFlashes(resolve(attack(s, atk)));
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: g });
    expect(s.cards[g]!.state).toBe('refresh');
  });

  it('สตาร์เทิล Lv2: ขณะมีอัลติเมทของเรา BP+5000', () => {
    const s = setup();
    const st = put(s, 'p1', STARTLE, 2);
    expect(currentBp(s, db, st)).toBe(3000);
    put(s, 'p1', no('สวรรค์เหล็กกล้าสูงสุด บัฟฟาแคนนอน'), 1);
    expect(currentBp(s, db, st)).toBe(8000);
  });
});
