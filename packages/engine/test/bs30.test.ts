import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import type { Step } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src';
import { activatableOptions, accelCostDef, accelUsable, baseCost, blockersFor, burstBlocked, currentBp, fieldCost, fieldSymbols, magicBanned, payableCost, quickAbility } from '../src/rules';

const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const DARIU = no('มุฉะดาริว'); // สีแดง คอสต์ 1 BP 3000 (Core 1/3/5) ไม่มีเอฟเฟกต์

function setup(): GameState {
  const deck = Array<string>(40).fill(DARIU);
  return createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 12, firstPlayerSkipsAttackStep: false } }).state;
}
let seq = 0;
function put(s: GameState, player: PlayerId, cardNo: string, cores: number, soul = false): string {
  const id = `t30-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `t30-core-${++seq}`;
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
  const id = `t30-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  if (zone === 'deck') s.players[player].deck.unshift(id);
  else s.players[player][zone].push(id);
  return id;
}
/** คอร์ธรรมดาในแทรชของผู้เล่น n เม็ด */
function trashCores(s: GameState, player: PlayerId, n: number): void {
  for (let i = 0; i < n; i++) {
    const id = `t30-core-${++seq}`;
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
  const im = `t30-im-${++seq}`;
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
import { cardLevel, effectsNegated, effectBlocked, adventTargets, adventUsable } from '../src/rules';
void accel;
const destroy = (filter: NonNullable<Extract<Step, { do: 'destroyChosenOpponent' }>['filter']>): Step => ({ do: 'destroyChosenOpponent', filter });
void effectsNegated;

const OKOJO = no('เรซซิ่งโอโคโจ');
const DONKEY = no('ช่างซ่อมลำดับที่สาม เมนเทนแนนซ์-ดองกี้');
const HILEON = no('สมิงปีมะเมียลำดับที่เจ็ด ไฮเลออน');
const ZEBRA = no('ชูตติ้งซีบรา');
const FOX = no('จิ้งจอกลำดับที่เก้า อิมาจ-ฟ็อกซ์'); // คอสต์ 5 [สิบมงกุฎ]
const DEFEL = no('เคานต์เพลิงนรก เดเฟล');
const HORSE = no('อิมาจินฮอร์ส');
const GODOL = no('เทพสามอาชาลำดับที่ห้า โกโดลฟิน');
const THUNDER = no('เทพมารสายฟ้า');
const RED_IM = no('เทพมารแดง');
const TWELVE = no('ทเวลฟ์เอนเนอร์จี');
const EXFLAME = no('เอ็กซ์ซี้ดเฟลม');
const UNI = no('สัตว์เขาดาว ยูนิกอนท์');
const LEO = no('เจ้าชายมังกรสิงห์ เลโอกูลัส');
const TABLE = no('เทือกเขาโต๊ะตระหง่าน');
const TAURUS = no('เทพมังกรพฤษภทอง ดราโกนิก-ทอรัส (REVIVAL)'); // คอสต์ 7 [ดาราจักร]
const EXCEED = no('สุดยอด-สิบสองจักรพรรดิเทพ เอ็กซ์ซี้ด ฟอร์มูล่า');
const ORIGIN = no('มังกรจักรพรรดิเทพต้นกำเนิด ไดออริจิน');
const ZODIAC = no('เทพดาราจักร โซดิแอค-ปิโอส');
const DESPIARS = no('ราชาเทพผู้ชั่วร้าย เดสเปียร์ส');
const KAGERO = no('ผู้สำรวจลมนรก คาเงโร่-ซีคเกอร์'); // อัลติเมทคอสต์ 3 Lv3 คอร์ 1 BP5000
const KISHU = no('สุนัขเครื่องกล คิชูด็อก'); // มี Ultra Shield
const SEAL_SPIRIT = no('สิบสองจักรพรรดิเทพแห่งปีชวด เมาชู'); // อัญเชิญ = Seal จากรีเสิร์ฟ

/** เข้าแอทแท็คสเต็ปแล้วโจมตีด้วย atk · ผ่าน Flash ของคู่แข่ง = ถึงตาเราใน Flash */
const flashTurn = (s: GameState, atk: string) => {
  s = resolve(attack(s, atk));
  if (s.battle?.flash?.priority === 'p2') s = act(s, { type: 'passFlash', player: 'p2' });
  return s;
};
const advent = (s: GameState, cardId: string, targetId: string, soulCoreId?: string) => act(s, { type: 'advent', player: 'p1', cardId, targetId, ...(soulCoreId ? { soulCoreId } : {}) });

describe('BS30 Advent (煌臨)', () => {
  it('ไดออริจิน Advent บน [สิบมงกุฎ] คอสต์ 5 ที่กำลังโจมตี: การ์ดใหม่อยู่ที่เดิม คอร์/สถานะ/การโจมตีติดไป โซลคอร์ไปแทรช ใบเดิมไปอยู่ใต้', () => {
    let s = setup();
    const fox = put(s, 'p1', FOX, 3);
    const o = card(s, 'p1', ORIGIN, 'hand');
    const ult = put(s, 'p2', KAGERO, 1);
    s = flashTurn(s, fox);
    expect(adventUsable(s, db, 'p1', o)).toBe(true);
    const soul = s.players.p1.reserve.find((c) => s.cores[c]!.isSoul)!;
    const cores = [...s.cards[fox]!.cores];
    s = advent(s, o, fox);
    expect(s.cards[fox]!.cardNo).toBe(ORIGIN);
    expect(s.cards[fox]!.cores).toEqual(cores);
    expect(s.cards[fox]!.state).toBe('exhausted');
    expect(s.battle?.attackerId).toBe(fox);
    expect(s.cards[fox]!.advented).toEqual([o]);
    expect(s.cards[o]!.cardNo).toBe(FOX);
    expect(s.players.p1.hand).not.toContain(o);
    expect(s.players.p1.trashCores).toContain(soul);
    // เมื่อ Advent: ทำลายอัลติเมท → ไลฟ์ 1
    const life = s.players.p2.life.length;
    s = resolve(option(s, 'ทำลายอัลติเมท'), [ult]);
    expect(s.players.p2.field).not.toContain(ult);
    expect(s.players.p2.life.length).toBe(life - 1);
  });

  it('Advent ไม่ได้: เป้าไม่ตรงเงื่อนไข / เมนสเต็ป / ไม่มีโซลคอร์', () => {
    let s = setup();
    const dariu = put(s, 'p1', DARIU, 1);
    const fox = put(s, 'p1', FOX, 3);
    const o = card(s, 'p1', ORIGIN, 'hand');
    expect(adventUsable(s, db, 'p1', o)).toBe(false); // เมนสเต็ป
    s = flashTurn(s, dariu);
    expect(adventTargets(s, db, 'p1', o)).toEqual([fox]);
    expect(applyAction(s, { type: 'advent', player: 'p1', cardId: o, targetId: dariu }, db).ok).toBe(false);
    const sc = s.players.p1.reserve.find((c) => s.cores[c]!.isSoul)!;
    s.players.p1.reserve = s.players.p1.reserve.filter((c) => c !== sc);
    delete s.cores[sc];
    expect(adventUsable(s, db, 'p1', o)).toBe(false);
  });

  it('เงื่อนไขคอสต์ของ Advent นับคอสต์เบรฟที่รวมร่างด้วย: [สิบมงกุฎ] คอสต์ 3 + เบรฟคอสต์ 5 = Advent ได้', () => {
    let s = setup();
    const d = put(s, 'p1', DONKEY, 1);
    const o = card(s, 'p1', ORIGIN, 'hand');
    const atk = put(s, 'p1', DARIU, 1);
    s = flashTurn(s, atk);
    expect(adventTargets(s, db, 'p1', o)).not.toContain(d);
    imagineOn(s, d, 'right', 'เทพมารแดง');
    expect(adventTargets(s, db, 'p1', o)).toContain(d);
  });

  it('สปิริตที่ Advent ออกจากสนาม = การ์ดต้นทางไปที่เดียวกัน (ถูกทำลาย → แทรช · กลับมือ → มือ)', () => {
    // จำลองสปิริตที่ Advent แล้ว (การ์ดบนสนาม = ไดออริจิน · ใต้ = อิมาจ-ฟ็อกซ์) ในเมนสเต็ป
    const advented = (s: GameState) => {
      const id = put(s, 'p1', ORIGIN, 3);
      const src = card(s, 'p1', FOX, 'hand');
      s.players.p1.hand.pop();
      s.cards[id]!.advented = [src];
      return [id, src] as const;
    };
    let s = setup();
    const [fox, o] = advented(s);
    const foe = put(s, 'p2', DARIU, 1);
    queue(s, 'p2', foe, [destroy({ types: ['spirit', 'brave'] })]);
    s = resolve(run(s), [fox]);
    expect(s.players.p1.trashCards).toEqual(expect.arrayContaining([fox, o]));
    let t = setup();
    const [f2, o2] = advented(t);
    const foe2 = put(t, 'p2', DARIU, 1);
    queue(t, 'p2', foe2, [{ do: 'bounceOpponent', filter: { types: ['spirit', 'brave'] } }]);
    t = resolve(run(t), [f2]);
    expect(t.players.p1.hand).toEqual(expect.arrayContaining([f2, o2]));
  });

  it('ไดออริจิน Lv2 Flash: ทิ้งการ์ด Advent ต้นทาง = ทำลายสปิริตของคู่แข่ง', () => {
    let s = setup();
    const fox = put(s, 'p1', FOX, 3);
    const o = card(s, 'p1', ORIGIN, 'hand');
    const foe = put(s, 'p2', DARIU, 1);
    s = resolve(advent(flashTurn(s, fox), o, fox));
    expect(cardLevel(s, db, fox)).toBe(2);
    if (s.battle?.flash?.priority === 'p2') s = act(s, { type: 'passFlash', player: 'p2' });
    s = resolve(act(s, { type: 'activate', player: 'p1', cardId: fox, source: 2 }), [foe]);
    expect(s.players.p2.field).not.toContain(foe);
    expect(s.cards[fox]!.advented).toBeUndefined();
    expect(s.players.p1.trashCards).toContain(o);
  });

  it('ทิ้งการ์ด Advent ต้นทาง: มีหลายใบ = เลือกใบที่จะทิ้ง แล้วทำต่อ', () => {
    let s = setup();
    const id = put(s, 'p1', ORIGIN, 3);
    const a = card(s, 'p1', FOX, 'hand');
    const b = card(s, 'p1', FOX, 'hand');
    s.players.p1.hand = s.players.p1.hand.filter((x) => x !== a && x !== b);
    s.cards[id]!.advented = [a, b];
    const foe = put(s, 'p2', DARIU, 1);
    const atk = put(s, 'p1', DARIU, 1);
    s = flashTurn(s, atk);
    s = act(s, { type: 'activate', player: 'p1', cardId: id, source: 2 });
    expect(s.choice?.kind).toBe('card');
    s = resolve(choose(s, b), [foe]);
    expect(s.cards[id]!.advented).toEqual([a]);
    expect(s.players.p1.trashCards).toContain(b);
    expect(s.players.p2.field).not.toContain(foe);
  });

  it('โซดิแอค-ปิโอส: Advent บน [ดาราจักร] · โจมตี ทิ้งต้นทาง = ฟื้นสภาพ + ไม่ถูกป้องกัน · Lv2 มีต้นทาง = ไม่รับผลเอฟเฟกต์คู่แข่ง', () => {
    let s = setup();
    const t = put(s, 'p1', TAURUS, 3);
    const z = card(s, 'p1', ZODIAC, 'hand');
    s = flashTurn(s, t);
    s = resolve(advent(s, z, t));
    expect(s.cards[t]!.cardNo).toBe(ZODIAC);
    // มีต้นทาง: ไม่รับผลเอฟเฟกต์ของคู่แข่ง
    s = finishBattle(s);
    const foe = put(s, 'p2', DARIU, 1);
    expect(effectBlocked(s, db, foe, t)).toBeTruthy();
    // โจมตีอีกครั้ง: ทิ้งต้นทาง = ฟื้นสภาพ + ไม่ถูกป้องกัน
    s.cards[t]!.state = 'refresh';
    s = resolve(act(s, { type: 'declareAttack', player: 'p1', attackerId: t }), [], 'ทิ้งการ์ด Advent');
    expect(s.cards[t]!.state).toBe('refresh');
    expect(s.battle?.unblockable).toBeTruthy();
    expect(s.cards[t]!.advented).toBeUndefined();
  });
});

describe('BS30 แดง', () => {
  it('การ์ดสีแดงของ BS39 25 ใบ', () => {
    expect(db.all().filter((c) => c.set === 'BS30' && c.colors.includes('red') && c.cardNo.startsWith('BS39')).length).toBe(25);
  });

  it('เรซซิ่งโอโคโจ: เมนสเต็ปของเราได้เจ็มขาว · Lv2 เมื่อเรา Seal: [จักรพรรดิเทพ] 1 ตัวได้เจ็มแดงในเทิร์นนี้', () => {
    let s = setup();
    put(s, 'p1', OKOJO, 2);
    expect(fieldSymbols(s, db, 'p1').white ?? 0).toBe(1);
    const m = card(s, 'p1', SEAL_SPIRIT, 'hand');
    const red = fieldSymbols(s, db, 'p1').red ?? 0;
    s = summon(s, m);
    s = resolve(option(s, 'Seal'), [m]);
    expect((fieldSymbols(s, db, 'p1').red ?? 0) - red).toBe(1);
  });

  it('เมนเทนแนนซ์-ดองกี้: อัญเชิญ = ทำลายเบรฟที่รวมร่างของคู่แข่ง · ไม่กลับมือด้วยเอฟเฟกต์คู่แข่ง', () => {
    let s = setup();
    const host = put(s, 'p2', FOX, 1);
    const im = imagineOn(s, host, 'right', 'เทพมารแดง');
    const d = card(s, 'p1', DONKEY, 'hand');
    s = resolve(summon(s, d), [im]);
    expect(s.cards[host]!.braves).not.toContain(im);
    const foe = put(s, 'p2', DARIU, 1);
    queue(s, 'p2', foe, [{ do: 'bounceOpponent', filter: { types: ['spirit', 'brave'] } }]);
    s = resolve(run(s), [d]);
    expect(s.players.p1.field).toContain(d);
  });

  it('ไฮเลออน: โจมตี BP+4000 · นำโซลคอร์ในไลฟ์ไปวางบน [สิบมงกุฎ] = เจ็มแดง +1', () => {
    let s = setup();
    const h = put(s, 'p1', HILEON, 1);
    const crown = put(s, 'p1', FOX, 1);
    seal(s, 'p1');
    s = resolve(attack(s, h), [crown], 'นำ (โซลคอร์)');
    expect(currentBp(s, db, h)).toBe(7000);
    expect(s.cards[crown]!.cores.some((c) => s.cores[c]!.isSoul)).toBe(true);
    expect(s.cards[h]!.battleSymbols?.[0]?.count).toBe(1);
  });

  it('ชูตติ้งซีบรา: ระบุอัลติเมท = BP+10000 · ระบุสปิริต = ไม่ได้', () => {
    let s = setup();
    const z = put(s, 'p1', ZEBRA, 1);
    const u = put(s, 'p2', KAGERO, 1);
    put(s, 'p2', DARIU, 1);
    s = resolve(attack(s, z), [u], 'ระบุ');
    expect(currentBp(s, db, z)).toBe(14000);
  });

  it('อิมาจ-ฟ็อกซ์: อัญเชิญอิมาจินเบรฟจากมือ = ทำลายเน็กซัสคู่แข่ง', () => {
    let s = setup();
    const nx = put(s, 'p2', TABLE, 0);
    const im = card(s, 'p1', RED_IM, 'hand');
    const f = card(s, 'p1', FOX, 'hand');
    s = resolve(summon(s, f, 3), [im, nx]);
    expect(s.players.p2.field).not.toContain(nx);
  });

  it('อิมาจินฮอร์ส: รวมร่างอยู่ = สปิริตรวมร่างทั้งหมดของเรา BP+10000', () => {
    const s = setup();
    const h = put(s, 'p1', HORSE, 1);
    const other = put(s, 'p1', FOX, 1);
    expect(currentBp(s, db, other)).toBe(5000);
    imagineOn(s, h, 'right', 'เทพมารแดง');
    imagineOn(s, other, 'left', 'เทพมารแดง');
    expect(currentBp(s, db, other)).toBe(5000 + 6000 + 10000);
  });

  it('เทพมารสายฟ้า: อัญเชิญ = ทำลายสปิริตที่มี Ultra Shield ทั้งหมด (ทั้งสองฝ่าย)', () => {
    let s = setup();
    const k1 = put(s, 'p2', KISHU, 1);
    const k2 = put(s, 'p1', KISHU, 1);
    const t = card(s, 'p1', THUNDER, 'hand');
    s = resolve(summon(s, t, 0), [], 'ทำลายสปิริต/อัลติเมททั้งหมด');
    expect(s.players.p2.field).not.toContain(k1);
    expect(s.players.p1.field).not.toContain(k2);
  });

  it('ทเวลฟ์เอนเนอร์จี: ในเทิร์นนี้ การ์ด "สิบสองจักรพรรดิเทพ" ในมือมีคอสต์เท่าไลฟ์เรา', () => {
    let s = setup();
    const m = card(s, 'p1', SEAL_SPIRIT, 'hand');
    const x = card(s, 'p1', EXCEED, 'hand');
    const e = card(s, 'p1', TWELVE, 'hand');
    expect(baseCost(s, db, x)).toBe(8);
    s = act(s, { type: 'useMagic', player: 'p1', cardId: e, timing: 'main', payment: normal(s).slice(0, payableCost(s, db, 'p1', db.get(TWELVE))) } as never);
    s = resolve(s);
    expect(baseCost(s, db, x)).toBe(5);
    expect(baseCost(s, db, m)).toBe(5);
  });

  it('เอ็กซ์ซี้ดเฟลม: มีสปิริตชื่อ "เอ็กซ์ซี้ด" = ลดคอสต์ครบ (คอสต์ 2)', () => {
    const s = setup();
    const f = card(s, 'p1', EXFLAME, 'hand');
    expect(payableCost(s, db, 'p1', db.get(EXFLAME))).toBe(8);
    put(s, 'p1', EXCEED, 1);
    expect(payableCost(s, db, 'p1', db.get(EXFLAME))).toBe(2);
    expect(f).toBeTruthy();
  });

  it('ยูนิกอนท์: [สิบมงกุฎ] ของเราถูกทำลายโดยคู่แข่ง = อัญเชิญอิมาจินเบรฟจากมือ แล้วตัวนั้นคงอยู่ (เสื่อมสภาพ)', () => {
    let s = setup();
    put(s, 'p1', UNI, 1);
    const fox = put(s, 'p1', FOX, 1);
    const im = card(s, 'p1', RED_IM, 'hand');
    const foe = put(s, 'p2', DARIU, 1);
    queue(s, 'p2', foe, [destroy({ types: ['spirit', 'brave'] })]);
    s = resolve(run(s), [fox, im], 'อัญเชิญอิมาจินเบรฟ');
    expect(s.players.p1.field).toContain(fox);
    expect(s.cards[fox]!.state).toBe('exhausted');
    expect(s.players.p1.hand).not.toContain(im);
  });

  it('เลโอกูลัส: ทำลาย BP ≤7000 แล้วจั่ว · ระหว่าง Seal ทำลาย BP ≤10000 ได้', () => {
    let s = setup();
    const big = put(s, 'p2', FOX, 4); // BP 7000 (Lv3)
    const l = card(s, 'p1', LEO, 'hand');
    const hand = s.players.p1.hand.length;
    s = resolve(summon(s, l), [big]);
    expect(s.players.p2.field).not.toContain(big);
    expect(s.players.p1.hand.length).toBe(hand);
    let t = setup();
    const huge = put(t, 'p2', TAURUS, 1); // BP 10000
    seal(t, 'p1');
    const l2 = card(t, 'p1', LEO, 'hand');
    t = resolve(summon(t, l2), [huge]);
    expect(t.players.p2.field).not.toContain(huge);
  });

  it('เทือกเขาโต๊ะตระหง่าน: เมื่อเรา Seal = ทำลาย BP ≤6000', () => {
    let s = setup();
    put(s, 'p1', TABLE, 0);
    const foe = put(s, 'p2', DARIU, 1);
    const m = card(s, 'p1', SEAL_SPIRIT, 'hand');
    s = resolve(option(summon(s, m), 'Seal'), [foe]);
    expect(s.players.p2.field).not.toContain(foe);
  });

  it('ดราโกนิก-ทอรัส REVIVAL: ถูกป้องกัน = เจ็มมากกว่าเท่าไร ไลฟ์คู่แข่งไปแทรชเท่านั้น', () => {
    let s = setup();
    const t = put(s, 'p1', TAURUS, 3);
    const b = put(s, 'p2', DARIU, 1);
    const trash = s.players.p2.trashCores.length;
    s = passFlashes(resolve(attack(s, t)));
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: b });
    s = resolve(s);
    expect(s.players.p2.trashCores.length).toBe(trash); // เจ็ม 1 เท่ากัน
    let u = setup();
    const t2 = put(u, 'p1', TAURUS, 3);
    imagineOn(u, t2, 'right', 'เทพมารแดง'); // เจ็มแดง +2
    const b2 = put(u, 'p2', DARIU, 1);
    const tr2 = u.players.p2.trashCores.length;
    u = passFlashes(resolve(attack(u, t2)));
    u = act(u, { type: 'declareBlock', player: 'p2', blockerId: b2 });
    u = resolve(u);
    expect(u.players.p2.trashCores.length).toBe(tr2 + 2);
  });

  it('เอ็กซ์ซี้ด ฟอร์มูล่า: Super Seal = Seal + Lv สูงสุด · ระหว่าง Seal ทำลาย BP ≤ ตัวเอง ไม่เกินจำนวน [จักรพรรดิเทพ]/[สิบมงกุฎ] · ถูกป้องกันโดยตัวที่เลือกระบุ = ไลฟ์ตามจำนวนที่เราทำลายในการต่อสู้นี้', () => {
    let t = setup();
    const x0 = put(t, 'p1', EXCEED, 3, true);
    t = option(attack(t, x0), 'Super Seal');
    expect(cardLevel(t, db, x0)).toBe(4);
    expect(t.players.p1.life.some((c) => t.cores[c]!.isSoul)).toBe(true);
    let s = setup();
    const x = put(s, 'p1', EXCEED, 3);
    seal(s, 'p1');
    put(s, 'p1', FOX, 1);
    const a = put(s, 'p2', DARIU, 1);
    const b = put(s, 'p2', DARIU, 1);
    const blocker = put(s, 'p2', DARIU, 1);
    const life = s.players.p2.life.length;
    s = attack(s, x);
    s = resolve(s, [a, b, blocker], 'ระบุ');
    expect(s.players.p2.field).not.toContain(a);
    expect(s.players.p2.field).not.toContain(b);
    s = finishBattle(s);
    // ทำลายด้วยเอฟเฟกต์ 2 + เทียบ BP กับตัวที่ระบุ 1 = 3
    expect(s.players.p2.field).not.toContain(blocker);
    expect(s.players.p2.life.length).toBe(life - 3);
    // ไม่ระบุ (ป้องกันตามปกติ) = ไม่ส่งไลฟ์
    let u = setup();
    const x2 = put(u, 'p1', EXCEED, 3);
    seal(u, 'p1');
    put(u, 'p1', FOX, 1);
    const c = put(u, 'p2', DARIU, 1);
    const c2 = put(u, 'p2', DARIU, 1);
    const bl = put(u, 'p2', DARIU, 1);
    const life2 = u.players.p2.life.length;
    u = resolve(attack(u, x2), [c, c2], 'ไม่');
    u = passFlashes(u);
    u = act(u, { type: 'declareBlock', player: 'p2', blockerId: bl });
    u = finishBattle(u);
    expect(u.players.p2.life.length).toBe(life2);
  });

  it('เดสเปียร์ส: อัญเชิญ = เหลือไว้ 1 ตัว ที่เหลือถูกทำลาย · โจมตี = โซลคอร์ในไลฟ์คู่แข่งไปแทรช', () => {
    let s = setup();
    put(s, 'p1', KAGERO, 1);
    put(s, 'p1', KAGERO, 1);
    const keep = put(s, 'p2', DARIU, 1);
    const g1 = put(s, 'p2', DARIU, 1);
    const g2 = put(s, 'p2', KAGERO, 1);
    const d = card(s, 'p1', DESPIARS, 'hand');
    s = resolve(summon(s, d), [keep]);
    expect(s.players.p2.field).toEqual([keep]);
    expect(g1 && g2).toBeTruthy();
    seal(s, 'p2');
    const trash = s.players.p2.trashCores.length;
    s = resolve(attack(s, d));
    expect(s.players.p2.trashCores.length).toBe(trash + 1);
    expect(s.players.p2.life.some((c) => s.cores[c]!.isSoul)).toBe(false);
  });

  it('เดเฟล: โซลคอร์ของเราออกจากเกมแล้ว = Soul Drive ของบรัม-ซันด์ทำงาน · โซลคอร์ยังอยู่ = ไม่ทำ', () => {
    let s = setup();
    const bram = put(s, 'p1', no('สี่ขุนมารแห่งเพลิงนรก บรัม-ซันด์'), 3);
    const sc = s.players.p1.reserve.find((c) => s.cores[c]!.isSoul)!;
    s.players.p1.reserve = s.players.p1.reserve.filter((c) => c !== sc);
    delete s.cores[sc];
    const foe = put(s, 'p2', DARIU, 1);
    const d = card(s, 'p1', DEFEL, 'hand');
    s = resolve(summon(s, d), [], 'Soul Drive');
    // Soul Drive ของบรัม-ซันด์: ทำลายสปิริตของคู่แข่งทั้งหมด
    expect(s.players.p2.field).not.toContain(foe);
    expect(bram).toBeTruthy();
    // โซลคอร์ยังอยู่ = ไม่ทำงาน
    let t = setup();
    put(t, 'p1', no('สี่ขุนมารแห่งเพลิงนรก บรัม-ซันด์'), 3);
    const foe2 = put(t, 'p2', DARIU, 1);
    t = resolve(summon(t, card(t, 'p1', DEFEL, 'hand')), [], 'Soul Drive');
    expect(t.players.p2.field).toContain(foe2);
  });

  /** โกโดลฟินเซ็ทเป็นเบิร์สของ p2 · p1 เป็นฝ่ายอัญเชิญ */
  const godolSet = () => {
    const s = setup();
    const g = card(s, 'p2', GODOL, 'hand');
    s.players.p2.hand.pop();
    s.players.p2.burst = g;
    return { s, g };
  };

  it('โกโดลฟิน เบิร์ส: อัญเชิญปกติที่มีเอฟเฟกต์ "เมื่อถูกอัญเชิญ" = เปิดไม่ได้ (ผู้เล่นรายงาน 86.13.1)', () => {
    const { s: s0, g } = godolSet();
    let s = s0;
    s.players.p1.reserve.push(...Array.from({ length: 8 }, (_, i) => { const id = `gd-core-${i}`; s.cores[id] = { id, owner: 'p1', isSoul: false }; return id; }));
    const beagle = card(s, 'p1', no('ทหารปีจอลำดับที่เก้า ทวินเฮด-บีเกิล'), 'hand');
    s = summon(s, beagle);
    for (let i = 0; i < 10 && s.choice; i++) {
      expect(s.choice.kind === 'option' ? s.choice.options : []).not.toContain('เปิด Burst');
      s = resolve(s);
    }
    expect(s.players.p1.field).toContain(beagle);
    expect(s.players.p2.burst).toBe(g);
  });

  it('โกโดลฟิน เบิร์ส: คู่แข่งอัญเชิญด้วยเอฟเฟกต์ 2 ใบ = เปิดได้ ทำลายทั้งสองใบ (ตัวที่ลงปกติไม่โดน) แล้วอัญเชิญตัวเอง', () => {
    const { s: s0, g } = godolSet();
    let s = s0;
    const src = put(s, 'p1', DARIU, 1);
    const a = card(s, 'p1', DARIU, 'hand');
    const b = card(s, 'p1', DARIU, 'hand');
    const one: Step = { do: 'summonFromHandFree', filter: { types: ['spirit'], maxCost: 1 } };
    queue(s, 'p1', src, [one, one]);
    s = run(s);
    s = resolve(s, [a, b], 'เปิด Burst');
    expect(s.players.p1.trashCards).toEqual(expect.arrayContaining([a, b]));
    expect(s.players.p1.field).toEqual([src]);
    expect(s.players.p2.field).toContain(g);
  });

  it('โกโดลฟิน เบิร์ส: ตัวที่ถูกอัญเชิญต่อด้วยเอฟเฟกต์ของตัวที่เพิ่งลง ไม่ถูกทำลาย (Q&A ทางการ Q6224)', () => {
    const { s: s0, g } = godolSet();
    let s = s0;
    const src = put(s, 'p1', DARIU, 1);
    const first = card(s, 'p1', DARIU, 'hand');
    const next = card(s, 'p1', DARIU, 'hand');
    const one: Step = { do: 'summonFromHandFree', filter: { types: ['spirit'], maxCost: 1 } };
    queue(s, 'p1', src, [one]);
    queue(s, 'p1', first, [one]);
    s = run(s);
    s = resolve(s, [first, next], 'เปิด Burst');
    expect(s.players.p1.trashCards).toContain(first);
    expect(s.players.p1.field).toContain(next);
    expect(s.players.p2.field).toContain(g);
  });

  it('โกโดลฟิน เบิร์ส: เน็กซัสที่ถูกวางด้วยเบิร์ส (ปราสาทมังกรใหญ่-ฮนมารุ) ไม่ใช่การอัญเชิญ = เปิดไม่ได้ (ผู้เล่นรายงาน 86.15.0)', () => {
    const { s: s0, g } = godolSet();
    let s = s0;
    const honmaru = card(s, 'p1', no('ปราสาทมังกรใหญ่-ฮนมารุ'), 'hand');
    s.players.p1.hand.splice(s.players.p1.hand.indexOf(honmaru), 1);
    s.players.p1.burst = honmaru;
    const foe = put(s, 'p1', DARIU, 1);
    const src = put(s, 'p2', DARIU, 1);
    queue(s, 'p2', src, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'], maxBp: 3000 } }]);
    s = resolve(run(s), [foe], 'เปิด Burst');
    expect(s.players.p1.field).toContain(honmaru);
    expect(s.players.p2.burst).toBe(g);
  });

  it('โกโดลฟิน เบิร์ส: ทำลายสปิริตที่คู่แข่งอัญเชิญด้วยเอฟเฟกต์ แล้วอัญเชิญตัวเอง', () => {
    let s = setup();
    const g = card(s, 'p1', GODOL, 'hand');
    s.players.p1.hand.pop();
    s.players.p1.burst = g;
    const foe = put(s, 'p2', DARIU, 1);
    s.queue = [{ controller: 'p1', sourceId: g, steps: [...(db.get(GODOL).abilities.find((a) => a.kind === 'burst') as { steps: Step[] }).steps], paidWithSoul: false, trashWhenDone: false, subjectId: foe }];
    s = resolve(run(s));
    expect(s.players.p2.field).not.toContain(foe);
    expect(s.players.p1.field).toContain(g);
  });
});

describe('BS30 ขาว (BS39)', () => {
  const W = (name: string) => no(name);
  it('ทุกการ์ดสีขาว (สีเดียว) 22 ใบ', () => {
    expect(db.all().filter((c) => c.set === 'BS30' && c.colors.length === 1 && c.colors[0] === 'white').length).toBe(22);
  });

  it('แพนกอน: ผู้เล่นทุกคนลดคอสต์การ์ดสปิริตคอสต์ ≤3 ไม่ได้ (คอสต์ 4 ขึ้นไปลดได้)', () => {
    const s = setup();
    put(s, 'p1', W('แพนกอน'), 1);
    for (let i = 0; i < 3; i++) put(s, 'p1', DARIU, 1);
    expect(payableCost(s, db, 'p1', db.get(DARIU))).toBe(1);
    expect(payableCost(s, db, 'p2', db.get(W('อะโครริส')))).toBe(4);
    const ring = db.all().find((c) => c.cost === 3 && c.type === 'spirit' && c.reduction?.red)!;
    expect(payableCost(s, db, 'p1', ring)).toBe(3);
  });

  it('อะโครริส: เปิด 2 ใบ เบรฟ [อิมาจิน] วางนอกมือ ที่เหลือเลือกบนสุด/ใต้สุด', () => {
    let s = setup();
    const im = card(s, 'p1', W('เทพมารมายา'), 'deck');
    s.players.p1.deck = [im, ...s.players.p1.deck.filter((x) => x !== im)];
    const ac = card(s, 'p1', W('อะโครริส'), 'hand');
    s = summon(s, ac);
    s = option(s, 'เปิดการ์ด');
    s = option(s, 'การ์ดที่เหลือไว้ใต้สุด');
    s = resolve(s);
    expect(s.players.p1.hand).toContain(im);
    expect(s.shownCards ?? []).toContain(im);
  });

  it('คิงอ็อกซ์ที่ 5: สิบมงกุฎโจมตีครั้งแรกไม่เสื่อมสภาพ · ตัวที่มีเจ็ม 2 เม็ดไม่ถูกอัลติเมทป้องกัน', () => {
    let s = setup();
    const ox = put(s, 'p1', W('เรือรบสมิงลำดับที่สิบ คิงอ็อกซ์ที่ 5'), 3);
    s = resolve(attack(s, ox));
    expect(s.cards[ox]!.state).toBe('refresh');
  });

  it('ทริปเปิลเฮฟวี่: การโจมตีของคอสต์ ≤4 ทำให้ไลฟ์ลดรวมไม่เกิน 1 ต่อเทิร์น', () => {
    let s = setup();
    put(s, 'p2', W('No.24 ทริปเปิลเฮฟวี่'), 0);
    const a = put(s, 'p1', DARIU, 5);
    const b = put(s, 'p1', DARIU, 5);
    const life = s.players.p2.life.length;
    s = finishBattle(resolve(attack(s, a)));
    s = finishBattle(resolve(act(s, { type: 'declareAttack', player: 'p1', attackerId: b })));
    expect(s.players.p2.life.length).toBe(life - 1);
  });

  it('แวคคั่มซิมโบล: ในเทิร์นคู่แข่ง สปิริตคู่แข่งเสียเจ็มสีที่ระบุ 1 เม็ด', () => {
    let s = setup();
    put(s, 'p1', DARIU, 1);
    const m = card(s, 'p2', W('แวคคั่มซิมโบล'), 'hand');
    const before = fieldSymbols(s, db, 'p1').red ?? 0;
    queue(s, 'p2', m, [{ do: 'symbolLossThisTurn', color: 'red' }]);
    s = run(s);
    expect(fieldSymbols(s, db, 'p1').red ?? 0).toBe(before - 1);
  });

  it('เทพมารมายา: Ultra Shield ตามฝั่งที่รวมร่าง (ขวา = เขียว/ขาว/เหลือง ไม่กันแดง)', () => {
    let s = setup();
    const host = put(s, 'p2', W('เรือรบสมิงลำดับที่สิบ คิงอ็อกซ์ที่ 5'), 1);
    imagineOn(s, host, 'right', 'เทพมารมายา');
    const src = put(s, 'p1', DARIU, 1);
    queue(s, 'p1', src, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }]);
    s = resolve(run(s), [host]);
    expect(s.players.p2.field).not.toContain(host);
  });

  it('ช่างซ่อมบำรุง ชีลด์-โพลาร์แบร์: การ์ดในมือไม่รับผลเอฟเฟกต์ของคู่แข่ง (ทิ้งมือแบบสุ่มไม่ได้)', () => {
    let s = setup();
    put(s, 'p2', W('ช่างซ่อมบำรุงลำดับที่หก ชีลด์-โพลาร์แบร์'), 1);
    const h = card(s, 'p2', DARIU, 'hand');
    const src = put(s, 'p1', DARIU, 1);
    queue(s, 'p1', src, [{ do: 'opponentRandomDiscard', count: 1 } as never]);
    s = resolve(run(s));
    expect(s.players.p2.hand).toContain(h);
  });
});

describe('BS30 ขาว: ไบรออน / สแครมเบิลบูสเตอร์', () => {
  const BRION = no('ราชาจักรกลลำดับที่หก ไบรออน');
  it('ไบรออน [รวมร่าง] เมื่อโจมตี: ได้เจ็มของอิมาจินนอกมือ + เอฟเฟกต์ฝั่งที่เลือก (เทพมารขาว ขวา = นำสปิริตกลับขึ้นมือ) · จบการต่อสู้หาย', () => {
    let s = setup();
    const br = put(s, 'p1', BRION, 2);
    imagineOn(s, br, 'right', 'เทพมารมายา');
    const out = card(s, 'p1', no('เทพมารขาว'), 'hand');
    s.shownCards = [out];
    const v = put(s, 'p2', DARIU, 1);
    const before = fieldSymbols(s, db, 'p1').white ?? 0;
    s = attack(s, br);
    s = resolve(s, [v], 'ได้รับเอฟเฟกต์ [รวมร่างขวา]');
    expect(s.players.p2.hand).toContain(v);
    expect(fieldSymbols(s, db, 'p1').white ?? 0).toBe(before + 2);
    s = finishBattle(s);
    expect(s.cards[br]!.borrowed).toBeUndefined();
  });

  it('สแครมเบิลบูสเตอร์: ในการต่อสู้นี้ตัวที่เลือกป้องกันในสภาพเสื่อมสภาพได้ · ชนะ = จั่ว 2', () => {
    let s = setup();
    const atk = put(s, 'p1', DARIU, 1);
    const g = put(s, 'p2', BRION, 2);
    s.cards[g]!.state = 'exhausted';
    const m = card(s, 'p2', no('สแครมเบิลบูสเตอร์'), 'hand');
    s = resolve(attack(s, atk));
    // Flash ก่อนป้องกัน: ฝ่ายป้องกันใช้เมจิค
    s = act(s, { type: 'useMagic', player: 'p2', cardId: m, timing: 'flash', payment: normal(s, 'p2').slice(0, payableCost(s, db, 'p2', db.get(s.cards[m]!.cardNo))) } as never);
    s = resolve(s, [g]);
    s = passFlashes(s);
    const hand = s.players.p2.hand.length;
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: g });
    s = finishBattle(s);
    expect(s.players.p1.field).not.toContain(atk);
    expect(s.players.p2.hand.length).toBe(hand + 2);
  });
});

describe('BS30 ฟ้า (BS39)', () => {
  const B = (name: string) => no(name);
  it('ฟ้า 22 ใบ (รวม No.41 ฟ้า/เขียว)', () => {
    expect(db.all().filter((c) => c.set === 'BS30' && c.colors.includes('blue') && c.colors.length < 6).length).toBe(22);
  });

  it('ทวินเฮด-บูลเทอร์เรีย: เมจิคในมือผู้เล่นทุกคนคอสต์ +3', () => {
    const s = setup();
    put(s, 'p1', B('ทวินเฮด-บูลเทอร์เรีย'), 1);
    const m = card(s, 'p2', B('โบอาอัป'), 'hand');
    expect(payableCost(s, db, 'p2', db.get(s.cards[m]!.cardNo), baseCost(s, db, m))).toBe(6);
  });

  it('ทวินเฮด-บูลเทอร์เรีย Lv2: แพ้การเทียบ BP (คู่แข่ง) = เสื่อมสภาพสิบมงกุฎของเรา 1 ตัว แล้วคงอยู่', () => {
    let s = setup();
    const bt = put(s, 'p2', B('ทวินเฮด-บูลเทอร์เรีย'), 3);
    const crown = put(s, 'p2', B('แฮมเมอร์เฮดแมน'), 1);
    const atk = put(s, 'p1', no('เทพอัศวินมังกรแสง ซาจิตโต้-อพอลโลดราก้อน (REVIVAL)'), 1);
    s = passFlashes(resolve(attack(s, atk)));
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: bt });
    s = passFlashes(s);
    s = option(s, 'เสื่อมสภาพสปิริต [สิบมงกุฎ]');
    s = finishBattle(resolve(s, [crown]));
    expect(s.players.p2.field).toContain(bt);
    expect(s.cards[bt]!.state).toBe('exhausted');
    expect(s.cards[crown]!.state).toBe('exhausted');
  });

  it('กรีด-ด็อก Plunder: ดูมือคู่แข่ง ทิ้งเมจิค แล้วใช้ [Flash] ของเมจิคนั้นฟรี', () => {
    let s = setup();
    const g = put(s, 'p1', B('สิบสองจักรพรรดิเทพแห่งปีจอ กรีด-ด็อก'), 3);
    seal(s, 'p1');
    const m = card(s, 'p2', B('กรีดรีเจกต์'), 'hand');
    const v = put(s, 'p2', DARIU, 1);
    s = attack(s, g);
    s = resolve(s, [m, v], 'ใช้เอฟเฟกต์ [Flash]');
    expect(s.players.p2.trashCards).toContain(m);
    expect(s.players.p2.field).not.toContain(v);
  });

  it('กรีด-ด็อก Lv3 ไม่ได้โจมตี: ตัวอื่นที่รวมร่างเทพมารคำรามสองฝั่งโจมตี ทิ้งสปิริตในมือคู่แข่ง = ฟื้นสภาพ (ผู้เล่นรายงาน 86.10.1)', () => {
    let s = setup();
    const g = put(s, 'p1', B('สิบสองจักรพรรดิเทพแห่งปีจอ กรีด-ด็อก'), 4); // Lv3 ตามคอร์
    s.cards[g]!.state = 'exhausted';
    const dog = put(s, 'p1', B('ทหารปีจอลำดับที่หนึ่ง ทวินเฮด-คอลลี่'), 1);
    const im = imagineOn(s, dog, 'left', 'เทพมารคำราม');
    s.cards[im]!.imagine = { left: dog, right: g };
    s.cards[g]!.braves.push(im);
    const sp = card(s, 'p2', DARIU, 'hand');
    s = attack(s, dog);
    s = resolve(s, [sp, g]);
    expect(s.players.p2.trashCards).toContain(sp);
    expect(s.cards[g]!.state).toBe('refresh');
  });

  it('กรีด-ด็อก สลับฝั่ง (ผู้โจมตีอยู่ฝั่งขวา) ก็ฟื้นสภาพ · Lv2 (คอร์ 3) ไม่ฟื้นสภาพ: Lv สูงสุดของเทพมารคำรามให้แค่ตัวที่โจมตี', () => {
    for (const [cores, side, want] of [[4, 'right', 'refresh'], [3, 'left', 'exhausted']] as const) {
      let s = setup();
      const g = put(s, 'p1', B('สิบสองจักรพรรดิเทพแห่งปีจอ กรีด-ด็อก'), cores);
      s.cards[g]!.state = 'exhausted';
      const dog = put(s, 'p1', B('ทหารปีจอลำดับที่หนึ่ง ทวินเฮด-คอลลี่'), 1);
      const im = imagineOn(s, dog, side, 'เทพมารคำราม');
      s.cards[im]!.imagine = side === 'left' ? { left: dog, right: g } : { right: dog, left: g };
      s.cards[g]!.braves.push(im);
      const sp = card(s, 'p2', DARIU, 'hand');
      s = attack(s, dog);
      s = resolve(s, [sp, g]);
      expect(s.players.p2.trashCards).toContain(sp);
      expect(s.cards[g]!.state).toBe(want);
    }
  });

  it('กรีด-ด็อก: มือคู่แข่งลดลงแล้วได้การ์ดเพิ่มใน action เดียวกัน (เช่น เบิร์สจั่วการ์ด) ยังนับว่าลดลง = ฟื้นสภาพ (ผู้เล่นรายงาน 86.10.1)', () => {
    let s = setup();
    const g = put(s, 'p1', B('สิบสองจักรพรรดิเทพแห่งปีจอ กรีด-ด็อก'), 4);
    s.cards[g]!.state = 'exhausted';
    const sp = card(s, 'p2', DARIU, 'hand');
    const foe = put(s, 'p2', DARIU, 1);
    const atk = put(s, 'p1', DARIU, 1);
    s = act(s, { type: 'endMain', player: 'p1' });
    // ใน action เดียว: เราทิ้งสปิริตในมือคู่แข่ง 1 ใบ แล้วคู่แข่งจั่ว 2 ใบ (จำนวนรวม +1)
    queue(s, 'p1', g, [{ do: 'peekHandDiscard', count: 1, filter: { types: ['spirit'] } }]);
    queue(s, 'p2', foe, [{ do: 'draw', count: 2 }]);
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: atk });
    s = resolve(s, [sp, g]);
    expect(s.players.p2.trashCards).toContain(sp);
    expect(s.cards[g]!.state).toBe('refresh');
  });

  it('กรีด-ด็อก (คอร์ 4 รวมโซลคอร์) + เพอร์ซูเออร์-บอร์ซอย รวมร่างเทพมารคำรามคนละฝั่ง: บอร์ซอยตีก่อน ทิ้งสปิริตในมือคู่แข่ง = กรีด-ด็อกฟื้นสภาพ (ผู้เล่นรายงาน 86.10.1)', () => {
    for (const side of ['left', 'right'] as const) {
      let s = setup();
      const g = put(s, 'p1', B('สิบสองจักรพรรดิเทพแห่งปีจอ กรีด-ด็อก'), 4, true);
      s.cards[g]!.state = 'exhausted';
      const dog = put(s, 'p1', B('ทหารปีจอลำดับที่เจ็ด เพอร์ซูเออร์-บอร์ซอย'), 1);
      const im = imagineOn(s, dog, side, 'เทพมารคำราม');
      s.cards[im]!.imagine = side === 'left' ? { left: dog, right: g } : { right: dog, left: g };
      s.cards[g]!.braves.push(im);
      const sp = card(s, 'p2', DARIU, 'hand');
      card(s, 'p2', DARIU, 'hand');
      s = attack(s, dog);
      s = resolve(s, [sp, g]);
      expect(s.players.p2.trashCards).toContain(sp);
      expect(s.cards[g]!.state).toBe('refresh');
    }
  });

  it('กรีด-ด็อก + บอร์ซอย + เทพมารคำราม: เลือกลำดับเอฟเฟกต์ตอนบอร์ซอยโจมตีแบบไหนก็ฟื้นสภาพ', () => {
    for (let first = 0; first < 4; first++) {
      let s = setup();
      const g = put(s, 'p1', B('สิบสองจักรพรรดิเทพแห่งปีจอ กรีด-ด็อก'), 4, true);
      s.cards[g]!.state = 'exhausted';
      const dog = put(s, 'p1', B('ทหารปีจอลำดับที่เจ็ด เพอร์ซูเออร์-บอร์ซอย'), 1);
      const im = imagineOn(s, dog, 'left', 'เทพมารคำราม');
      s.cards[im]!.imagine = { left: dog, right: g };
      s.cards[g]!.braves.push(im);
      const sp = card(s, 'p2', DARIU, 'hand');
      s = act(s, { type: 'endMain', player: 'p1' });
      const r = applyAction(s, { type: 'declareAttack', player: 'p1', attackerId: dog }, db);
      if (!r.ok) throw new Error(r.error.message);
      s = r.state;
      const opts: string[] = [];
      for (let i = 0; i < 10 && s.choice?.kind === 'order'; i++) {
        const n = (s.choice as { options?: string[] }).options?.length ?? 2;
        opts.push(String(n));
        s = choose(s, Math.min(first, n - 1));
      }
      s = resolve(s, [sp, g]);
      expect(s.players.p2.trashCards, 'first=' + first + ' orders=' + opts.join(',')).toContain(sp);
      expect(s.cards[g]!.state, 'first=' + first).toBe('refresh');
    }
  });

  it('กรีด-ด็อกยังฟื้นสภาพอยู่ (บอร์ซอยตีเป็นตัวแรกของเทิร์น): ฟื้นสภาพบอร์ซอย [สิบมงกุฎ] ที่เพิ่งโจมตี', () => {
    let s = setup();
    const g = put(s, 'p1', B('สิบสองจักรพรรดิเทพแห่งปีจอ กรีด-ด็อก'), 4, true);
    const dog = put(s, 'p1', B('ทหารปีจอลำดับที่เจ็ด เพอร์ซูเออร์-บอร์ซอย'), 1);
    const im = imagineOn(s, dog, 'left', 'เทพมารคำราม');
    s.cards[im]!.imagine = { left: dog, right: g };
    s.cards[g]!.braves.push(im);
    const sp = card(s, 'p2', DARIU, 'hand');
    s = attack(s, dog);
    s = resolve(s, [sp, dog]);
    expect(s.players.p2.trashCards).toContain(sp);
    expect(s.cards[dog]!.state).toBe('refresh');
  });

  it('เกล-ฟีนิกซ์ Z Thunder Soar: รีเสิร์ฟว่าง จ่ายคอสต์ 1 ด้วยคอร์บนสปิริตได้ (ผู้เล่นรายงาน 86.10.2)', () => {
    let s = setup();
    const gz = put(s, 'p1', B('สุดยอด-สิบสองจักรพรรดิเทพ เกล-ฟีนิกซ์ Z'), 7);
    seal(s, 'p1');
    s.players.p1.reserve = [];
    const ally = put(s, 'p1', B('สุดยอด-สิบสองจักรพรรดิเทพ เกล-ฟีนิกซ์ Z'), 1);
    s.cards[ally]!.state = 'exhausted';
    s = attack(s, gz);
    s = resolve(s);
    for (let i = 0; i < 3 && s.battle?.flash && s.battle.flash.priority !== 'p1'; i++) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    const opts = activatableOptions(s, db, 'p1', gz);
    expect(opts.length, 'Thunder Soar ใช้ได้').toBeGreaterThan(0);
    s = act(s, { type: 'activate', player: 'p1', cardId: gz, source: opts[0]!.ability.source } as Action);
    expect(s.choice?.kind).toBe('payCost');
    s = choose(s, { pay: [s.cards[gz]!.cores[0]!] });
    s = resolve(s, [ally]);
    expect(s.cards[ally]!.state).toBe('refresh');
  });

  it('อัลไพน์-บิท: เกล-ฟีนิกซ์ Z (Thunder Quick = เอฟเฟกต์ที่ชื่อมีคำว่า Quick) โจมตี → นำคอร์ในแทรชไปวางได้ (ผู้เล่นรายงาน 86.10.2)', () => {
    let s = setup();
    const gz = put(s, 'p1', B('สุดยอด-สิบสองจักรพรรดิเทพ เกล-ฟีนิกซ์ Z'), 3);
    const ab = put(s, 'p1', B('อัศวินขาวลำดับที่สอง อัลไพน์-บิท'), 1);
    trashCores(s, 'p1', 3);
    s = attack(s, gz);
    const fired = s.log.some((e) => e.type === 'abilityTriggered' && e.cardId === ab);
    expect(fired).toBe(true);
  });

  it('กรีด-ด็อก Plunder: การ์ดนอกมือไม่ใช่การ์ดในมือ = ทิ้งไม่ได้ และไม่ฟื้นสภาพ (ผู้เล่นรายงาน 86.8.13)', () => {
    let s = setup();
    const g = put(s, 'p1', B('สิบสองจักรพรรดิเทพแห่งปีจอ กรีด-ด็อก'), 4); // Lv3
    seal(s, 'p1');
    const out = card(s, 'p2', B('กรีดรีเจกต์'), 'hand');
    s.shownCards = [out];
    s = attack(s, g);
    expect(s.choice?.kind === 'card' && s.choice.candidates.includes(out)).toBe(false);
    s = resolve(s);
    expect(s.players.p2.hand).toContain(out);
    expect(s.cards[g]!.state).toBe('exhausted');
  });

  it('กรีด-ด็อก Plunder + No.41: ใช้ Accel ของสปิริตคู่แข่ง = เงื่อนไข "คู่แข่ง" นับจากผู้ใช้ ไม่ใช่เจ้าของการ์ด (ผู้เล่นแจ้ง 86.8.9)', () => {
    let s = setup();
    const g = put(s, 'p1', B('สิบสองจักรพรรดิเทพแห่งปีจอ กรีด-ด็อก'), 3);
    put(s, 'p1', B('No.41 ซัพพอร์ตเซเลเบรชั่น'), 2);
    seal(s, 'p1');
    const ax = card(s, 'p2', B('สมิงลำดับที่เก้า แอคเซลเอดจ์'), 'hand');
    const v = put(s, 'p2', DARIU, 1);
    const hand = s.players.p1.hand.length;
    s = attack(s, g);
    for (let i = 0; i < 20 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'card') s = choose(s, c.candidates.includes(ax) ? ax : c.candidates.includes(v) ? v : c.optional ? null : c.candidates[0]!);
      else if (c.kind === 'option') {
        const k = c.options.findIndex((o) => o.startsWith('ใช้ Accel') || o.startsWith('ทำลายสปิริต'));
        s = choose(s, k >= 0 ? k : Math.max(0, c.options.findIndex((o) => o.startsWith('ไม่'))));
      } else break;
    }
    expect(s.players.p2.trashCards).toContain(ax);
    expect(s.players.p2.field).not.toContain(v);
    expect(s.players.p1.hand.length).toBe(hand + 1);
  });

  it('กรีด-ด็อก Plunder: ใช้ Accel ของมุลซิเอลาคู่แข่ง = เราเป็นผู้ใช้เอฟเฟกต์ Ultra Shield ม่วงของสไตรค์เวิร์ม-เลโอ (REVIVAL) กันได้ (ผู้เล่นรายงาน 86.9.1)', () => {
    let s = setup();
    const g = put(s, 'p1', B('สิบสองจักรพรรดิเทพแห่งปีจอ กรีด-ด็อก'), 3);
    put(s, 'p1', B('No.41 ซัพพอร์ตเซเลเบรชั่น'), 2);
    seal(s, 'p1');
    const mu = card(s, 'p2', B('อสูรสงคราม มุลซิเอลา'), 'hand');
    const leo = put(s, 'p2', B('เทพมังกรจักรกลสิงห์ สไตรค์เวิร์ม-เลโอ (REVIVAL)'), 1);
    const v = put(s, 'p2', DARIU, 1);
    s = attack(s, g);
    for (let i = 0; i < 20 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'card') s = choose(s, c.candidates.includes(mu) ? mu : c.optional ? null : c.candidates[0]!);
      else if (c.kind === 'option') {
        const k = c.options.findIndex((o) => o.startsWith('ใช้ Accel'));
        s = choose(s, k >= 0 ? k : Math.max(0, c.options.findIndex((o) => o.startsWith('ไม่'))));
      } else break;
    }
    expect(s.players.p2.trashCards).toContain(mu);
    expect(s.players.p2.field).not.toContain(v);
    expect(s.players.p2.field).toContain(leo);
  });

  it('เอแคลร์-ชิฟฟอน Accel "ในเทิร์นนี้ ทั้งหมดของคู่แข่ง BP-13000": ตัวที่ลงสนามทีหลังในเทิร์นนั้นก็โดน · Ultra Shield เหลืองกันได้ (ผู้เล่นรายงาน 86.9.1)', () => {
    let s = setup();
    const ec = card(s, 'p1', B('เทพภูตอาหารเลิศรส เอแคลร์-ชิฟฟอน'), 'hand');
    s = resolve(accel(s, ec));
    const late = put(s, 'p2', B('สัตว์ดีเดือดลำดับที่หก โยโรอิไซเดอร์'), 4); // Lv3 BP 12000 → 0
    const shield = put(s, 'p2', B('ชิลด์ไรนอส'), 1); // Ultra Shield แดง/เหลือง/ฟ้า
    expect(currentBp(s, db, late)).toBe(0);
    expect(currentBp(s, db, shield)).toBeGreaterThan(0);
  });

  it('ใบเรือ: สปิริตคอสต์ ≤3 ของผู้เล่นทุกคนโจมตีไม่ได้', () => {
    let s = setup();
    put(s, 'p2', B('เรือรบโบราณที่ยังไม่สมบูรณ์ : ใบเรือ'), 0);
    const a = put(s, 'p1', DARIU, 1);
    s = act(s, { type: 'endMain', player: 'p1' });
    expect(() => act(s, { type: 'declareAttack', player: 'p1', attackerId: a })).toThrow();
  });

  it('เข็มทิศ Lv2: เน็กซัส "เรือรบโบราณ" ทั้งหมดของเราถือว่า Lv2', () => {
    const s = setup();
    put(s, 'p1', B('เรือรบโบราณที่ยังไม่สมบูรณ์ : เข็มทิศ'), 2);
    const sail = put(s, 'p1', B('เรือรบโบราณที่ยังไม่สมบูรณ์ : ใบเรือ'), 0);
    expect(cardLevel(s, db, sail)).toBe(2);
  });

  it('คอนดรัด: [เมื่อถูกอัญเชิญ] ของการ์ดคอสต์ ≤3 ไม่ทำงาน', () => {
    let s = setup();
    put(s, 'p2', B('นักล่าแห่งผืนดิน คอนดรัด'), 1);
    const rt = card(s, 'p1', no('สมิงลำดับที่สาม ริงเทล'), 'hand');
    const v = put(s, 'p2', DARIU, 1);
    s = resolve(summon(s, rt), [v]);
    expect(s.players.p2.field).toContain(v);
  });

  it('คอนดรัด Lv2: ถูกเลือกเป็นเป้า = เสื่อมสภาพเพื่อไม่รับผล', () => {
    let s = setup();
    const c = put(s, 'p2', B('นักล่าแห่งผืนดิน คอนดรัด'), 3);
    const src = put(s, 'p1', DARIU, 1);
    queue(s, 'p1', src, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }]);
    s = run(s);
    s = choose(s, c);
    s = option(s, 'เสื่อมสภาพ');
    s = resolve(s);
    expect(s.players.p2.field).toContain(c);
    expect(s.cards[c]!.state).toBe('exhausted');
  });
});

describe('BS30 ฟ้า: แก้ตามเจ้าของโปรเจกต์', () => {
  const ULT = no('สวรรค์เหล็กกล้าสูงสุด บัฟฟาแคนนอน');
  it('ชุทรา: อัญเชิญอัลติเมทหลายใบพร้อมกันด้วยเอฟเฟกต์ = คืนอัลติเมทคอสต์ ≤6 ของเราใบละ 1 ตัว (มีไม่พอ = อัญเชิญไม่ได้)', () => {
    let s = setup();
    put(s, 'p2', no('ขุนพลสวรรค์ ชุทรา'), 1);
    put(s, 'p1', DARIU, 1);
    const old = put(s, 'p1', ULT, 1);
    const a = card(s, 'p1', ULT, 'deck');
    const b = card(s, 'p1', ULT, 'deck');
    s.players.p1.deck = [a, b, ...s.players.p1.deck.filter((x) => x !== a && x !== b)];
    const src = put(s, 'p1', DARIU, 1);
    queue(s, 'p1', src, [{ do: 'revealSummon', count: 2, filter: { types: ['ultimate'] }, max: null }]);
    s = run(s);
    expect(s.choice?.kind).toBe('multiSummon');
    // 2 ใบ แต่มีอัลติเมทให้คืนแค่ 1 ตัว = ไม่ได้
    const pay = (n: number) => normal(s).slice(n, n + 1);
    expect(() => choose(s, { summons: [{ cardId: a, cores: pay(0) }, { cardId: b, cores: pay(1) }] } as never)).toThrow();
    s = choose(s, { summons: [{ cardId: a, cores: pay(0) }] } as never);
    s = resolve(s, [old]);
    expect(s.players.p1.field).toContain(a);
    expect(s.players.p1.field).not.toContain(old);
    expect(s.players.p1.deck.at(-1) === old || s.players.p1.deck.includes(old)).toBe(true);
  });

  it('โดเบิล-ด็อก Seal: ขณะ [สิบมงกุฎ] ของเราโจมตี คู่แข่งใช้การ์ดเมจิคในมือไม่ได้ (Flash อื่นยังใช้ได้)', () => {
    let s = setup();
    put(s, 'p1', no('ขุนพลปีจอลำดับที่เจ็ด โดเบิล-ด็อก'), 3);
    seal(s, 'p1');
    const atk = put(s, 'p1', no('แฮมเมอร์เฮดแมน'), 1);
    const m = card(s, 'p2', no('ริโวลดรอว์'), 'hand');
    s = resolve(attack(s, atk));
    expect(magicBanned(s, 'p2', db, db.get(s.cards[m]!.cardNo))).toBe(true);
  });

  it('คอนดรัด Lv2: เอฟเฟกต์ที่เลือกเป้า 2 ตัวพร้อมกันก็ถามเสื่อมสภาพเพื่อไม่รับผลได้ ("สามารถ" = เลือกไม่ใช้ได้)', () => {
    let s = setup();
    const c = put(s, 'p2', no('นักล่าแห่งผืนดิน คอนดรัด'), 3);
    const v = put(s, 'p2', DARIU, 1);
    const src = put(s, 'p1', DARIU, 1);
    queue(s, 'p1', src, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] }, count: 2 }]);
    s = run(s);
    s = choose(s, { cards: [c, v] });
    s = option(s, 'เสื่อมสภาพ');
    s = resolve(s);
    expect(s.players.p2.field).toContain(c);
    expect(s.players.p2.field).not.toContain(v);
  });
});

describe('BS30 ม่วง (BS39)', () => {
  it('ทุกการ์ดสีม่วง (สีเดียว) 20 ใบ + ม่วง/เขียว 1 ใบ', () => {
    expect(db.all().filter((c) => c.set === 'BS30' && c.colors.length === 1 && c.colors[0] === 'purple').length).toBe(20);
    expect(db.all().some((c) => c.set === 'BS30' && c.name === 'ผืนผ้าใบวาดวันสิ้นโลก')).toBe(true);
  });

  it('แอปส์: ทิ้งพร้อมกัน · คอสต์การ์ดที่คู่แข่งทิ้งต่ำกว่า = ทำลายสปิริตคอร์ ≤2 · ไม่ต่ำกว่า = ไม่ทำลาย', () => {
    const run2 = (oppCard: string) => {
      let s = setup();
      const apps = card(s, 'p1', no('นักบวชปีมะเส็งลำดับที่สอง แอปส์'), 'hand');
      const mine = card(s, 'p1', no('สิบสองจักรพรรดิเทพแห่งปีมะเส็ง เทียมาโด'), 'hand'); // คอสต์ 8
      const theirs = card(s, 'p2', oppCard, 'hand');
      const foe = put(s, 'p2', DARIU, 2);
      s = summon(s, apps);
      s = resolve(s, [mine, theirs, foe]);
      return { s, mine, theirs, foe };
    };
    const a = run2(DARIU); // คอสต์ 1 < 8
    expect(a.s.players.p1.trashCards).toContain(a.mine);
    expect(a.s.players.p2.trashCards).toContain(a.theirs);
    expect(a.s.players.p2.field).not.toContain(a.foe);
    const b = run2(no('สิบสองจักรพรรดิเทพแห่งปีมะเส็ง เทียมาโด')); // 8 ไม่ต่ำกว่า 8
    expect(b.s.players.p2.trashCards).toContain(b.theirs);
    expect(b.s.players.p2.field).toContain(b.foe);
  });

  it('เดดลี่แอช: คู่แข่งทำลายของตัวเอง 1 ตัว · เราทำลาย [จักรพรรดิเทพ] ของเรา = คงอยู่ในรูปแบบเสื่อมสภาพ', () => {
    let s = setup();
    const em = put(s, 'p1', no('เอ็กซ์ซี้ด-รีเบิร์ธ'), 1);
    const foe = put(s, 'p2', DARIU, 1);
    const m = card(s, 'p1', no('เดดลี่แอช'), 'hand');
    s = act(s, { type: 'useMagic', player: 'p1', cardId: m, payment: normal(s).slice(0, costOf(s, m)), timing: 'flash' });
    s = resolve(s, [foe, em]);
    expect(s.players.p2.field).not.toContain(foe);
    expect(s.players.p1.field).toContain(em);
    expect(s.cards[em]!.state).toBe('exhausted');
  });

  it('เทียมาโด Divine Strike: ระหว่าง Seal [จักรพรรดิเทพ] ของเราโจมตี = ป้องกันต้องส่งคอร์ไลฟ์ไปวอยด์', () => {
    let s = setup();
    put(s, 'p1', no('สิบสองจักรพรรดิเทพแห่งปีมะเส็ง เทียมาโด'), 1);
    const atk = put(s, 'p1', no('เอ็กซ์ซี้ด-รีเบิร์ธ'), 1);
    seal(s, 'p1');
    const blocker = put(s, 'p2', DARIU, 1);
    const life = s.players.p2.life.length;
    s = attack(s, atk);
    s = resolve(s);
    s = passFlashes(s);
    expect(blockersFor(s, db, 'p2')).toContain(blocker);
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: blocker });
    expect(s.players.p2.life.length).toBe(life - 1);
    expect(s.battle?.blockers).toContain(blocker);
  });

  it('No.14 ก็อดแอปเปิลริเวอร์: ระหว่าง Seal เน็กซัสนี้ไม่ถูกทำลายโดยเอฟเฟกต์ของคู่แข่ง (บัสเตอร์สเปียร์) · ไม่ Seal = ถูกทำลาย (ผู้เล่นรายงาน 86.11.3)', () => {
    for (const sealedNow of [true, false]) {
      let s = setup();
      const river = put(s, 'p2', no('No.14 ก็อดแอปเปิลริเวอร์'), 0);
      if (sealedNow) seal(s, 'p2');
      const spear = card(s, 'p1', no('บัสเตอร์สเปียร์'), 'hand');
      const hand = s.players.p1.hand.length - 1;
      s = act(s, { type: 'useMagic', player: 'p1', cardId: spear, timing: 'flash', payment: normal(s).slice(0, payableCost(s, db, 'p1', db.get(s.cards[spear]!.cardNo))) } as never);
      while (s.choice?.kind === 'card' && s.choice.player === 'p1') s = choose(s, river);
      expect(s.players.p2.field.includes(river)).toBe(sealedNow);
      // ทำลายไม่ได้ = ไม่จั่ว (ผู้เล่นรายงาน 86.13.0)
      expect(s.players.p1.hand.length).toBe(hand + (sealedNow ? 0 : 2));
    }
  });

  it('เทียมาโด Divine Strike: ไลฟ์ที่จ่ายเพื่อป้องกัน = เสียไลฟ์ → เบิร์ส "หลังจากเราเสียไลฟ์" ของฝ่ายป้องกันเปิดได้ (ไม่มีข้อความห้ามแบบควีนไนท์แมร์ · ผู้เล่นรายงาน 86.11.3)', () => {
    let s = setup();
    put(s, 'p1', no('สิบสองจักรพรรดิเทพแห่งปีมะเส็ง เทียมาโด'), 1);
    const atk = put(s, 'p1', no('เอ็กซ์ซี้ด-รีเบิร์ธ'), 1);
    seal(s, 'p1');
    const blocker = put(s, 'p2', DARIU, 1);
    const b = card(s, 'p2', no('สิบสองจักรพรรดิเทพแห่งปีฉลู อวาลานช์-ไบซัน'), 'hand');
    s.players.p2.hand = s.players.p2.hand.filter((id) => id !== b);
    s.players.p2.burst = b;
    s.players.p2.life = s.players.p2.life.slice(0, 3);
    s = attack(s, atk);
    s = resolve(s);
    s = passFlashes(s);
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: blocker });
    expect(s.players.p2.life.length).toBe(2);
    expect(s.choice?.kind === 'option' && s.choice.player === 'p2' && s.choice.options.includes('เปิด Burst')).toBe(true);
  });

  it('วิหารบูชาจักรพรรดิเทพ: เมนสเต็ปของคู่แข่ง สปิริตของคู่แข่งรวมร่าง = เสื่อมสภาพ', () => {
    let s = setup();
    put(s, 'p1', no('วิหารบูชาจักรพรรดิเทพ'), 0);
    const host = put(s, 'p2', no('มังกรดำลำดับที่เก้า ออบซิเดียน-ดราก้อน'), 1);
    s = endTurn(s);
    s = resolve(s);
    const br = card(s, 'p2', no('เทพมารกาลเวลา'), 'hand');
    const res = s.players.p2.reserve.filter((c) => !s.cores[c]!.isSoul);
    s = act(s, { type: 'summon', player: 'p2', cardId: br, payment: res.slice(0, payableCost(s, db, 'p2', db.get(s.cards[br]!.cardNo))), placement: [], braveOnto: host } as Action);
    s = resolve(s);
    expect(s.cards[host]!.braves).toContain(br);
    expect(s.cards[host]!.state).toBe('exhausted');
  });

  it('วิหารบูชาจักรพรรดิเทพ: คู่แข่งนำเบรฟที่อยู่บนสนามมารวมร่างเอง (action brave · ไม่มีเอฟเฟกต์อื่นในคิว) = ผู้รวมร่างเสื่อมสภาพ (ผู้เล่นรายงาน 86.9.2)', () => {
    let s = setup();
    put(s, 'p1', no('วิหารบูชาจักรพรรดิเทพ'), 0);
    const host = put(s, 'p2', no('มังกรดำลำดับที่เก้า ออบซิเดียน-ดราก้อน'), 1);
    const br = put(s, 'p2', no('เทพมารกาลเวลา'), 0);
    s = endTurn(s);
    s = resolve(s);
    expect(s.turnPlayer).toBe('p2');
    expect(s.phase).toBe('main');
    s = act(s, { type: 'brave', player: 'p2', braveId: br, hostId: host } as Action);
    s = resolve(s);
    expect(s.cards[host]!.braves).toContain(br);
    expect(s.cards[host]!.state).toBe('exhausted');
  });

  it('แอสเคลปิโอซ (REVIVAL): ระหว่าง Seal การ์ดที่เซ็ทเป็นเบิร์สไม่ถูกคู่แข่งทิ้ง', async () => {
    const { burstProtectSource } = await import('../src/rules');
    const s = setup();
    const b = card(s, 'p1', no('เทพจักรพรรดิราชันอสรพิษ แอสเคลปิโอซ (REVIVAL)'), 'hand');
    s.players.p1.hand.pop();
    s.players.p1.burst = b;
    expect(burstProtectSource(s, db, 'p1')).toBeNull();
    seal(s, 'p1');
    expect(burstProtectSource(s, db, 'p1')?.cardId).toBe(b);
  });

  it('ผืนผ้าใบวาดวันสิ้นโลก: ระหว่าง Seal [จักรพรรดิเทพ] สีม่วงของเราถูกทำลายจากการเทียบ BP = ไลฟ์คู่แข่ง 1 · มี 2 ใบ = ไม่ซ้อนกัน (1 เม็ด)', () => {
    let s = setup();
    put(s, 'p1', no('ผืนผ้าใบวาดวันสิ้นโลก'), 2);
    put(s, 'p1', no('ผืนผ้าใบวาดวันสิ้นโลก'), 2);
    const atk = put(s, 'p1', no('เอ็กซ์ซี้ด-รีเบิร์ธ'), 1); // BP 7000
    seal(s, 'p1');
    const wall = put(s, 'p2', no('สิบสองจักรพรรดิเทพแห่งปีมะเส็ง เทียมาโด'), 1); // BP 16000
    const life = s.players.p2.life.length;
    s = passFlashes(resolve(attack(s, atk)));
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: wall });
    s = finishBattle(s);
    expect(s.players.p1.field).not.toContain(atk);
    expect(s.players.p2.life.length).toBe(life - 1);
  });

  it('อเมทิสต์-ดราก้อน-โซนิค: อัญเชิญอิมาจินเบรฟจากแทรช = ส่งคอร์ทั้งหมดของอัลติเมทคู่แข่ง 1 ตัวไปรีเสิร์ฟ', () => {
    let s = setup();
    const am = card(s, 'p1', no('มังกรผลึกลำดับที่เจ็ด อเมทิสต์-ดราก้อน-โซนิค'), 'hand');
    const im = card(s, 'p1', no('เทพมารม่วง'), 'trashCards');
    const ult = put(s, 'p2', no('อัลติเมท เบลเซบีท'), 3);
    s = summon(s, am);
    s = resolve(s, [im, ult], 'อัญเชิญ');
    expect(s.players.p1.field.includes(im) || Object.values(s.cards).some((c) => c.braves.includes(im))).toBe(true);
    expect(s.cards[ult]?.cores.length ?? 0).toBe(0);
  });
});

describe('BS30 เขียว (BS39)', () => {
  it('ทุกการ์ดสีเขียว (สีเดียว) 22 ใบ', () => {
    expect(db.all().filter((c) => c.set === 'BS30' && c.colors.length === 1 && c.colors[0] === 'green').length).toBe(22);
  });

  it('ทราฟ-โอวล์: [กรงเล็บวิหค] ของเราถูกทำลายโดยคู่แข่ง = จ่ายคอสต์ 1 เพื่อคงอยู่ (ไม่จ่าย = ถูกทำลาย)', () => {
    const run2 = (pay: boolean) => {
      let s = setup();
      put(s, 'p1', no('อัศวินลำดับที่สี่ ทราฟ-โอวล์'), 1);
      const bird = put(s, 'p1', no('อัศวินลำดับที่สอง รูสเตอร์ไนท์'), 1);
      const src = put(s, 'p2', DARIU, 1);
      queue(s, 'p2', src, [destroy({ types: ['spirit'] })]);
      s = run(s);
      for (let i = 0; i < 10 && s.choice; i++) {
        const c = s.choice;
        if (c.kind === 'card') s = choose(s, bird);
        else if (c.kind === 'option') s = choose(s, Math.max(0, c.options.findIndex((o) => o.startsWith(pay ? 'จ่ายคอสต์' : 'ไม่'))));
        else if (c.kind === 'payCost') s = choose(s, pay ? { pay: normal(s, c.player).slice(0, c.cost) } : null);
        else break;
      }
      return { s, bird };
    };
    const a = run2(true);
    expect(a.s.players.p1.field).toContain(a.bird);
    expect(a.s.cards[a.bird]!.state).toBe('exhausted');
    const b = run2(false);
    expect(b.s.players.p1.field).not.toContain(b.bird);
  });

  it('กันเนอร์-ฮัสกี้: เบิร์สเมจิค "หลังจากนั้นจ่ายคอสต์ใช้เอฟเฟกต์แฟลช" ใช้ไม่ได้', () => {
    let s = setup();
    put(s, 'p2', no('กันเนอร์-ฮัสกี้'), 1);
    const m = card(s, 'p1', no('เซเฟอร์วอร์เท็กซ์'), 'hand');
    s.players.p1.hand.pop();
    queue(s, 'p1', m, [{ do: 'payToUseFlash' }]);
    s.queue[s.queue.length - 1]!.isBurst = true;
    s = run(s);
    expect(s.choice?.kind === 'payCost').toBe(false);
  });

  it('ซิเบลซ่าหอกแรก: การโจมตีของตัวที่มีเจ็มตั้งแต่ 2 เม็ด ไม่ทำให้ไลฟ์ลด', () => {
    let s = setup();
    put(s, 'p2', no('ซิเบลซ่าหอกแรก'), 1);
    const big = put(s, 'p1', no('อุโรโวเรียส-รีเบิร์ธ'), 1); // เจ็ม 2
    const life = s.players.p2.life.length;
    s = finishBattle(resolve(attack(s, big)));
    expect(s.players.p2.life.length).toBe(life);
  });

  it('เกล-ฟีนิกซ์ Z Thunder Quick: ระหว่าง Seal แอทแท็คสเต็ป อัญเชิญจากมือด้วย Quick ในฐานะคอสต์ 4 · ไม่ Seal = ไม่มี Quick', async () => {
    const { quickAbility } = await import('../src/rules');
    const s = setup();
    const z = card(s, 'p1', no('สุดยอด-สิบสองจักรพรรดิเทพ เกล-ฟีนิกซ์ Z'), 'hand');
    s.phase = 'attack';
    expect(quickAbility(s, db, z)).toBeUndefined();
    seal(s, 'p1');
    expect(quickAbility(s, db, z)?.asCost).toBe(4);
  });

  it('เกล-ฟีนิกซ์ Z Thunder Quick: ข้อความไม่จำกัดที่มาของคอร์ = จ่าย/วางด้วยคอร์บนสนามได้ (ไม่ใช่รีเสิร์ฟเท่านั้นแบบ Quick · เจ้าของโปรเจกต์กำหนด)', () => {
    let s = setup();
    const atk = put(s, 'p1', DARIU, 1);
    const donor = put(s, 'p1', DARIU, 5); // คอร์บนสนามที่จะยืมมาใช้
    const z = card(s, 'p1', no('สุดยอด-สิบสองจักรพรรดิเทพ เกล-ฟีนิกซ์ Z'), 'hand');
    seal(s, 'p1');
    s = resolve(attack(s, atk));
    while (s.battle?.flash && s.battle.flash.priority !== 'p1') s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    const field = s.cards[donor]!.cores.filter((c) => !s.cores[c]!.isSoul);
    // คอสต์ 4 (ลดด้วยเจ็มเขียวบนสนามได้) · จ่ายทั้งหมดด้วยคอร์บนสนาม + วาง 1 จากสนาม
    s = act(s, { type: 'summon', player: 'p1', cardId: z, payment: field.slice(0, 4), placement: field.slice(4, 5) });
    expect(s.players.p1.field).toContain(z);
    expect(s.cards[z]!.cores).toContain(field[4]);
  });

  it('คราวน์-เครน: อัญเชิญการ์ดที่มี Quick ในแอทแท็คสเต็ป = เลือกเสื่อมสภาพสปิริตของคู่แข่ง แล้วคอสต์ -คอสต์ของตัวนั้นก่อนจ่าย', () => {
    let s = setup();
    put(s, 'p1', no('อัศวินลำดับที่แปด คราวน์-เครน'), 1);
    const atk = put(s, 'p1', DARIU, 1);
    const foe = put(s, 'p2', no('อัศวินลำดับที่แปด คราวน์-เครน'), 1); // คอสต์ 5
    const owl = card(s, 'p1', no('อัศวินลำดับที่สี่ ทราฟ-โอวล์'), 'hand'); // คอสต์ 4 + Quick
    s = resolve(attack(s, atk));
    while (s.battle?.flash && s.battle.flash.priority !== 'p1') s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    const res = normal(s).length;
    // ไม่เลือกเป้า = อัญเชิญไม่ได้ (บังคับเสื่อมสภาพ)
    expect(applyAction(s, { type: 'summon', player: 'p1', cardId: owl, payment: [], placement: normal(s).slice(0, 1) }, db).ok).toBe(false);
    // คอสต์ 4 - 5 = 0: จ่าย 0 วาง 1
    s = act(s, { type: 'summon', player: 'p1', cardId: owl, payment: [], placement: normal(s).slice(0, 1), quickExhaust: [foe] });
    expect(s.players.p1.field).toContain(owl);
    expect(s.cards[foe]!.state).toBe('exhausted');
    expect(normal(s).length).toBe(res - 1);
  });

  it('กังหันปีกรวมพลัง Lv2: ตอนใช้ Quick คอร์บนเน็กซัสนี้ใช้จ่ายได้เหมือนรีเสิร์ฟ', async () => {
    const { quickExtraCores } = await import('../src/rules');
    const s = setup();
    const mill = put(s, 'p1', no('กังหันปีกรวมพลัง'), 2);
    expect(quickExtraCores(s, db, 'p1')).toEqual(s.cards[mill]!.cores);
  });
});

describe('BS30 เหลือง (BS39)', () => {
  it('ทุกการ์ดสีเหลือง 21 ใบ', () => {
    expect(db.all().filter((c) => c.set === 'BS30' && c.colors.length === 1 && c.colors[0] === 'yellow').length).toBe(21);
  });

  it('พิทาย่า: ทำลาย [แปรรูป] ของเรา 2 ตัวตอนอัญเชิญ = คอสต์ -4 ก่อนจ่าย', () => {
    let s = setup();
    const a = put(s, 'p1', no('โรโบรอฟ'), 1);
    const b = put(s, 'p1', no('แฮมทัน'), 1);
    const pit = card(s, 'p1', no('ผลมังกรไฟ พิทาย่า'), 'hand');
    const full = costOf(s, pit);
    const cut = costOf(s, pit, 10 - 4);
    expect(cut).toBeLessThan(full);
    const payment = normal(s).slice(0, cut);
    s = act(s, { type: 'summon', player: 'p1', cardId: pit, payment, placement: normal(s).filter((c) => !payment.includes(c)).slice(0, 1), destroyForReduction: [a, b] });
    s = resolve(s);
    expect(s.players.p1.field).toContain(pit);
    expect(s.players.p1.field).not.toContain(a);
    expect(s.players.p1.field).not.toContain(b);
  });

  it('ชินชิลล่า: นำสปิริตคู่แข่งไปใต้สุดเด็ค แล้วคู่แข่งอัญเชิญการ์ดสปิริตในแทรชของตัวเอง (คู่แข่งวางคอร์)', () => {
    let s = setup();
    const foe = put(s, 'p2', no('โรโบรอฟ'), 1);
    const inTrash = card(s, 'p2', DARIU, 'trashCards');
    const ch = card(s, 'p1', no('ตัวตลกลำดับที่เก้า ชินชิลล่า'), 'hand');
    s = summon(s, ch);
    s = resolve(s, [foe, inTrash], 'นำสปิริต');
    expect(s.players.p2.deck[s.players.p2.deck.length - 1]).toBe(foe);
    expect(s.players.p2.field).toContain(inTrash);
    expect(s.cards[inTrash]!.owner).toBe('p2');
  });

  it('ม้าดาว โคลุตโต: ถูกทำลาย = เบรฟที่รวมร่างอยู่ทั้งหมดของคู่แข่งกลับขึ้นมือ', () => {
    let s = setup();
    const col = put(s, 'p1', no('ม้าดาว โคลุตโต'), 1);
    const host = put(s, 'p2', no('อุโรโวเรียส-รีเบิร์ธ'), 1);
    const br = card(s, 'p2', no('เทพมารม่วง'), 'hand');
    s.players.p2.hand.pop();
    s.cards[host]!.braves.push(br);
    queue(s, 'p1', col, [{ do: 'destroyOwn', filter: { names: ['ม้าดาว โคลุตโต'] } }]);
    s = resolve(run(s), [col]);
    expect(s.players.p2.hand).toContain(br);
    expect(s.cards[host]!.braves).not.toContain(br);
  });

  it('เอแคลร์-ชิฟฟอน Lv2: แอทแท็คสเต็ป ใช้เมจิคในมือโดยไม่จ่ายคอสต์', () => {
    let s = setup();
    put(s, 'p1', no('เทพภูตอาหารเลิศรส เอแคลร์-ชิฟฟอน'), 2);
    const atk = put(s, 'p1', DARIU, 1);
    put(s, 'p2', DARIU, 1);
    const m = card(s, 'p1', no('เชียร์ริ่งซัพพอร์ต'), 'hand');
    s = resolve(attack(s, atk));
    while (s.battle?.flash && s.battle.flash.priority !== 'p1') s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    const res = normal(s).length;
    s = act(s, { type: 'useMagic', player: 'p1', cardId: m, payment: [], timing: 'flash' });
    expect(s.players.p1.trashCards).toContain(m);
    expect(normal(s).length).toBe(res);
  });

  it('เทือกเขาไม้บรรทัด Lv2: การโจมตีของคู่แข่งที่มีเจ็ม 2 เม็ดไม่ทำให้ไลฟ์เราลด (ของเราตีเข้าได้ตามปกติ)', async () => {
    const { attackLifeDamage } = await import('../src/rules');
    const s = setup();
    put(s, 'p1', no('เทือกเขาไม้บรรทัด'), 2);
    const mine = put(s, 'p1', no('อุโรโวเรียส-รีเบิร์ธ'), 1);
    const theirs = put(s, 'p2', no('อุโรโวเรียส-รีเบิร์ธ'), 1);
    s.phase = 'attack';
    expect(attackLifeDamage(s, db, theirs)).toBe(0);
    expect(attackLifeDamage(s, db, mine)).toBe(2);
  });
});

// ตรวจภาค Double Drive (docs/plans/double-drive-audit) · BS39
describe('BS39 ตรวจเทียบข้อความการ์ด', () => {
  const immune = (s: GameState, id: string) => {
    s.turnImmune = [...(s.turnImmune ?? []), { cardId: id, turn: s.turn }];
  };

  it('ตัวตลกลำดับที่เก้า ชินชิลล่า: นำสปิริตคู่แข่งใต้เด็คไม่ได้ = ไม่อัญเชิญการ์ดในแทรชคู่แข่ง', () => {
    let s = setup();
    immune(s, put(s, 'p2', DARIU, 1));
    const t = card(s, 'p2', DARIU, 'trashCards');
    const c = card(s, 'p1', no('ตัวตลกลำดับที่เก้า ชินชิลล่า'), 'hand');
    s = resolve(summon(s, c));
    expect(s.players.p2.trashCards).toContain(t);
    expect(s.players.p1.field).not.toContain(t);
    expect(s.players.p2.field).not.toContain(t);
  });

  it('สัตว์ดวงดาวกิเลน รีน (REVIVAL): นำสปิริตคู่แข่งกลับขึ้นมือไม่ได้ = ไม่คงอยู่ (ถูกทำลาย)', () => {
    let s = setup();
    const rin = put(s, 'p1', no('สัตว์ดวงดาวกิเลน รีน (REVIVAL)'), 2);
    seal(s, 'p1');
    const src = put(s, 'p2', DARIU, 1);
    immune(s, src);
    queue(s, 'p2', src, [destroy({ types: ['spirit'] })]);
    s = resolve(run(s), [rin], 'นำสปิริต');
    expect(s.players.p2.field).toContain(src);
    expect(s.players.p1.field).not.toContain(rin);
    expect(s.players.p1.trashCards).toContain(rin);
  });

  it('สัตว์ดวงดาวกิเลน รีน (REVIVAL): นำสปิริตคู่แข่งกลับขึ้นมือได้ = คงอยู่ (เสื่อมสภาพ)', () => {
    let s = setup();
    const rin = put(s, 'p1', no('สัตว์ดวงดาวกิเลน รีน (REVIVAL)'), 2);
    seal(s, 'p1');
    const src = put(s, 'p2', DARIU, 1);
    queue(s, 'p2', src, [destroy({ types: ['spirit'] })]);
    s = resolve(run(s), [rin, src], 'นำสปิริต');
    expect(s.players.p2.hand).toContain(src);
    expect(s.players.p1.field).toContain(rin);
    expect(s.cards[rin]!.state).toBe('exhausted');
  });
});

describe('ผู้เล่นรายงาน 2026-12-27', () => {
  const HONMARU = no('ปราสาทมังกรใหญ่-ฮนมารุ');
  const NEEDLE = no('คริสตานีเดิล');
  /** p1 ทำลายสปิริตของ p2 → p2 เปิดเบิร์สฮนมารุ → ทำลายคริสตานีเดิล ("เมื่อถูกทำลาย: ทำลายเน็กซัสของคู่แข่ง 1 ใบ") */
  const honmaru = (withNexus: boolean) => {
    let s = setup();
    const needle = put(s, 'p1', NEEDLE, 1);
    const victim = put(s, 'p2', DARIU, 1);
    const nexus = withNexus ? put(s, 'p2', no('ศาลเจ้าสิบสองจักรพรรดิเทพ'), 0) : '';
    const h = card(s, 'p2', HONMARU, 'hand');
    s.players.p2.hand = s.players.p2.hand.filter((x) => x !== h);
    s.players.p2.burst = h;
    queue(s, 'p1', needle, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }]);
    s = resolve(run(s), [victim], 'เปิด Burst');
    return { s, h, needle, nexus };
  };
  it('ฮนมารุ "หลังจากเอฟเฟกต์นี้ทำงาน": เอฟเฟกต์ของตัวที่ถูกทำลายทำงานจบก่อน แล้วค่อยวางเน็กซัส (Q282)', () => {
    const { s, h, needle } = honmaru(false);
    expect(s.players.p1.trashCards).toContain(needle);
    expect(s.players.p2.field).toContain(h);
    expect(s.queue).toHaveLength(0);
  });
  it('ฮนมารุ: มีเน็กซัสอื่นอยู่ก่อน = คริสตานีเดิลทำลายใบนั้น ฮนมารุยังอยู่', () => {
    const { s, h, nexus } = honmaru(true);
    expect(s.players.p2.trashCards).toContain(nexus);
    expect(s.players.p2.field).toContain(h);
  });
  it('อามาเทราสึ: คอสต์ถูกลดด้วยเอฟเฟกต์ของศาลเจ้า = ไม่ใช่คอสต์เดิม ไม่ทำลายใคร (Q6084) · ลดด้วยเจ็มยังนับ', () => {
    for (const shrine of [true, false]) {
      let s = setup();
      const foe = put(s, 'p2', DARIU, 1);
      put(s, 'p1', DARIU, 1); // เจ็มแดง = ลดคอสต์
      if (shrine) put(s, 'p1', no('ศาลเจ้าสิบสองจักรพรรดิเทพ'), 0);
      const a = card(s, 'p1', no('มังกรต้นกำเนิดแห่งเพลิง อามาเทราสึ'), 'hand');
      expect(costOf(s, a)).toBeLessThan(10);
      s = resolve(summon(s, a));
      expect(s.players.p1.field).toContain(a);
      expect(s.players.p2.field.includes(foe)).toBe(shrine);
    }
  });
  for (const use of [true, false]) {
    it(`เดสเปียร์สส่งโซลคอร์ในไลฟ์ลงแทรช = ไลฟ์ลด: กลอเรียส-ชีพ${use ? 'ทิ้งเด็ค 6 ใบกันได้' : ' ไม่ใช้ = โซลคอร์ลงแทรช'}`, () => {
      let s = setup();
      const d = put(s, 'p1', DESPIARS, 1);
      put(s, 'p2', no('สิบสองจักรพรรดิเทพแห่งปีมะแม กลอเรียส-ชีพ'), 1);
      seal(s, 'p2');
      const life = s.players.p2.life.length;
      const deck = s.players.p2.deck.length;
      s = attack(s, d);
      s = option(s, use ? 'ทิ้งการ์ด 6 ใบ' : 'ไม่ใช้');
      expect(s.players.p2.life).toHaveLength(use ? life : life - 1);
      expect(s.players.p2.deck).toHaveLength(use ? deck - 6 : deck);
      expect(s.players.p2.trashCores.some((c) => s.cores[c]!.isSoul)).toBe(!use);
    });
  }
  it('แอสเคลปิโอซ (REVIVAL) ระหว่าง Seal: ถูกสั่งทิ้ง = หงายให้ดูแล้วคว่ำกลับ (Q6321) · ท่อน "เพื่อ…" ไม่เกิด', () => {
    const ASC = no('เทพจักรพรรดิราชันอสรพิษ แอสเคลปิโอซ (REVIVAL)');
    for (const sealedNow of [true, false]) {
      const s = setup();
      const src = put(s, 'p1', DARIU, 1);
      const foe = put(s, 'p2', DARIU, 1);
      const b = card(s, 'p2', ASC, 'hand');
      s.players.p2.hand.pop();
      s.players.p2.burst = b;
      if (sealedNow) seal(s, 'p2');
      s.queue.push({ controller: 'p1', sourceId: src, steps: [{ do: 'discardOpponentBurst' }, { do: 'ifBurstDiscarded', steps: [{ do: 'destroyAllOpponent', filter: { types: ['spirit'] } }] }], paidWithSoul: false, trashWhenDone: false });
      const r = applyAction(s, { type: 'moveCores', player: 'p1', moves: [] }, db);
      if (!r.ok) throw new Error(r.error.message);
      expect(r.events.some((e) => e.type === 'cardsRevealed' && e.cardIds[0] === b)).toBe(sealedNow);
      expect(r.state.players.p2.burst).toBe(sealedNow ? b : null);
      expect(r.state.players.p2.field.includes(foe)).toBe(sealedNow);
    }
  });
});

describe('แอสเคลปิโอซ (REVIVAL): เบิร์สเลือกอัลติเมทของคู่แข่งได้ (โพสต์ 1586961892423897160)', () => {
  it('สนามคู่แข่งมีแต่อัลติเมท ไลฟ์เราไม่เกิน 2: ถามเลือกเป้า แล้วคอร์ทั้งหมดไปวอยด์', () => {
    let s = setup();
    const ult = put(s, 'p1', no('บีทเทิลกอน'), 1);
    const other = put(s, 'p1', no('อัลติเมท มุเก็นดราก้อน'), 1);
    const mine = put(s, 'p2', DARIU, 1);
    s.players.p2.life = s.players.p2.life.slice(0, 2);
    const b = card(s, 'p2', no('เทพจักรพรรดิราชันอสรพิษ แอสเคลปิโอซ (REVIVAL)'), 'hand');
    s.players.p2.hand = s.players.p2.hand.filter((c) => c !== b);
    s.players.p2.burst = b;
    s = passFlashes(attack(s, ult));
    s = passFlashes(act(s, { type: 'declareBlock', player: 'p2', blockerId: mine }));
    s = choose(s, (s.choice as { options: string[] }).options.indexOf('เปิด Burst'));
    expect(s.choice?.kind).toBe('card');
    expect((s.choice as { candidates: string[] }).candidates).toEqual(expect.arrayContaining([ult, other]));
    s = choose(s, other);
    expect(s.players.p1.field).not.toContain(other);
    expect(s.choice).toMatchObject({ kind: 'placeCores', cardId: b });
  });
});

describe('สคริปต์การ์ดจับคู่กับบรรทัดเอฟเฟกต์ถูกบรรทัด', () => {
  it('ความสามารถเบิร์สอยู่ช่องเดียวกับบรรทัด Burst ทุกใบ (สลับช่อง = ถูกอ่านด้วยข้อความบรรทัดอื่น)', () => {
    const wrong = db.all().filter((c) => (c.abilities ?? []).some((a) => a.kind === 'burst' && (c.effects as { timing?: string }[])[(a as { source?: number }).source ?? -1]?.timing !== 'burst'));
    expect(wrong.map((c) => `${c.cardNo} ${c.name}`)).toEqual([]);
  });
});
