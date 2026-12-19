import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import type { Step } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src';
import { accelCostDef, accelUsable, baseCost, blockersFor, burstBlocked, currentBp, fieldCost, fieldSymbols, gemColorCount, magicBanned, ownGemColors, payableCost, quickAbility } from '../src/rules';

const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const DARIU = no('มุฉะดาริว'); // สีแดง คอสต์ 1 BP 3000 (Core 1/3/5) ไม่มีเอฟเฟกต์

function setup(): GameState {
  const deck = Array<string>(40).fill(DARIU);
  return createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 12, firstPlayerSkipsAttackStep: false } }).state;
}
let seq = 0;
function put(s: GameState, player: PlayerId, cardNo: string, cores: number, soul = false): string {
  const id = `t28-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `t28-core-${++seq}`;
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
  const id = `t28-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  if (zone === 'deck') s.players[player].deck.unshift(id);
  else s.players[player][zone].push(id);
  return id;
}
/** คอร์ธรรมดาในแทรชของผู้เล่น n เม็ด */
function trashCores(s: GameState, player: PlayerId, n: number): void {
  for (let i = 0; i < n; i++) {
    const id = `t28-core-${++seq}`;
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
  const im = `t28-im-${++seq}`;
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

const SPINO = no('สปิโนสเลกเกอร์');
const TURBULENCE = no('มังกรเร่งความเร็วลำดับที่เจ็ด เทอร์บิวเลนซ์');
const EDGE = no('สมิงลำดับที่เก้า แอคเซลเอดจ์');
const GOLDEN = no('สมิงลำดับที่เจ็ด โกลเด้น-แอคเซล-ไทเกอร์');
const REVOL_RED = no('นักรบเร่งความเร็ว ริโวล-เรด');
const NERO = no('ราชามังกรคลั่ง เนโร-ดรากดิอุส');
const TIGA = no('สิบสองจักรพรรดิเทพแห่งปีขาล ริโวล-ทีก้า');
const LEON = no('สมิงลำแสง เลเซอร์-เลออน');
const AMATERASU = no('มังกรต้นกำเนิดแห่งเพลิง อามาเทราสึ');
const PUMA = no('สมิงลำดับที่หนึ่ง แคนนอน-พูม่า');
const BLAST = no('สมิงลำดับที่สาม บลาสต์ไทเกอร์');

describe('BS28 Accel', () => {
  it('Accel เมนสเต็ป: จ่ายคอสต์ Accel (ลดด้วยเจ็ม) ทำเอฟเฟกต์ แล้วการ์ดไปนอกมือ · ใช้ซ้ำจากนอกมือไม่ได้', () => {
    let s = setup();
    put(s, 'p1', DARIU, 1);
    put(s, 'p1', DARIU, 1);
    const t = card(s, 'p1', TURBULENCE, 'hand');
    // คอสต์ Accel 4 ลดแดง 2 = 2 (ไม่ใช่คอสต์การ์ด 8)
    expect(payableCost(s, db, 'p1', accelCostDef(db.get(TURBULENCE)))).toBe(2);
    const hand = s.players.p1.hand.length;
    const reserve = s.players.p1.reserve.length;
    s = resolve(accel(s, t));
    expect(s.players.p1.reserve.length).toBe(reserve - 2);
    expect(s.players.p1.hand.length).toBe(hand + 2);
    expect(shown(s, t)).toBe(true);
    expect(s.players.p1.hand).toContain(t);
    // นอกมือ = ใช้ Accel ไม่ได้
    expect(accelUsable(s, db, 'p1', t)).toBe(false);
    expect(() => accel(s, t)).toThrow();
  });

  it('Accel ไม่ใช่การใช้เมจิค: "ห้ามใช้เมจิค" ห้ามไม่ได้', () => {
    let s = setup();
    put(s, 'p1', DARIU, 1);
    const t = card(s, 'p1', REVOL_RED, 'hand');
    s.magicBans = [{ player: 'p1', turn: s.turn }];
    const hand = s.players.p1.hand.length;
    s = resolve(accel(s, t), [], 'เปิด');
    expect(shown(s, t)).toBe(true);
    // เปิด 3 ใบ (มุฉะดาริวไม่มี Accel) ไม่มีใบไหนขึ้นมือ
    expect(s.players.p1.hand.length).toBe(hand);
  });

  it('Accel จังหวะ Main ใช้ในแฟลชไม่ได้ · Accel จังหวะ Flash ใช้ในแฟลชได้', () => {
    let s = setup();
    const atk = put(s, 'p1', DARIU, 1);
    put(s, 'p1', DARIU, 1);
    const turb = card(s, 'p1', TURBULENCE, 'hand');
    const spino = card(s, 'p1', SPINO, 'hand');
    s = attack(s, atk);
    expect(s.battle?.flash).toBeTruthy();
    if (s.battle!.flash!.priority !== 'p1') s = act(s, { type: 'passFlash', player: 'p2' });
    expect(accelUsable(s, db, 'p1', turb)).toBe(false);
    expect(accelUsable(s, db, 'p1', spino)).toBe(true);
    const bp = currentBp(s, db, atk);
    s = resolve(accel(s, spino));
    expect(currentBp(s, db, atk)).toBe(bp + 5000);
    expect(shown(s, spino)).toBe(true);
  });

  it('แอคเซลเอดจ์: ทำลาย BP ≤6000 ได้ = จั่ว 1 · ไม่ทำลาย = ไม่จั่ว', () => {
    let s = setup();
    put(s, 'p1', DARIU, 1);
    const victim = put(s, 'p2', DARIU, 1);
    const e = card(s, 'p1', EDGE, 'hand');
    const hand = s.players.p1.hand.length;
    s = resolve(accel(s, e), [victim], 'ทำลาย');
    expect(s.players.p2.field).not.toContain(victim);
    expect(s.players.p1.hand.length).toBe(hand + 1);
  });

  it('โกลเด้น-แอคเซล-ไทเกอร์: ทำลายได้ = ฟื้นสภาพสปิริตสิบมงกุฎของเรา', () => {
    let s = setup();
    put(s, 'p1', DARIU, 1);
    const crown = put(s, 'p1', BLAST, 1);
    s.cards[crown]!.state = 'exhausted';
    const victim = put(s, 'p2', DARIU, 1);
    const g = card(s, 'p1', GOLDEN, 'hand');
    s = resolve(accel(s, g), [victim, crown], 'ทำลาย');
    expect(s.players.p2.field).not.toContain(victim);
    expect(s.cards[crown]!.state).toBe('refresh');
  });

  it('เทอร์บิวเลนซ์: อัญเชิญแล้วอัญเชิญการ์ด Accel นอกมือไม่จ่ายคอสต์ (ในมือธรรมดาไม่ได้)', () => {
    let s = setup();
    put(s, 'p1', DARIU, 1);
    put(s, 'p1', DARIU, 1);
    const spino = card(s, 'p1', SPINO, 'hand');
    const edge = card(s, 'p1', EDGE, 'hand');
    s.shownCards = [spino];
    const t = card(s, 'p1', TURBULENCE, 'hand');
    s.players.p1.reserve.push(...Array.from({ length: 8 }, (_, i) => {
      const id = `t28-core-x${i}`;
      s.cores[id] = { id, owner: 'p1', isSoul: false };
      return id;
    }));
    s = summon(s, t);
    const c = s.choice!;
    expect(c.kind).toBe('multiSummon');
    if (c.kind === 'multiSummon') expect(c.candidates).toEqual([spino]);
    expect(edge).toBeTruthy();
  });
});

describe('BS28 แดงอื่น ๆ', () => {
  it('เนโร-ดรากดิอุส Lv2: เสื่อมสภาพตัวเอง = จ่ายคอสต์การ์ดจักรพรรดิมังกรแล้ว 3', () => {
    let s = setup();
    const nero = put(s, 'p1', NERO, 3);
    const other = card(s, 'p1', NERO, 'hand');
    const full = costOf(s, other);
    expect(full).toBeGreaterThan(0);
    const reserve = s.players.p1.reserve.length;
    s = act(s, { type: 'summon', player: 'p1', cardId: other, payment: [], placement: normal(s).slice(0, 1), exhaustForPay: nero });
    s = resolve(s);
    expect(s.cards[nero]!.state).toBe('exhausted');
    expect(s.players.p1.field).toContain(other);
    expect(s.players.p1.reserve.length).toBe(reserve - 1);
  });

  it('ผู้ปลุกกระตุ้น เมจิชิ (Catalyze ที่มอบให้): สปิริตที่โจมตีไม่มีโซลคอร์แล้ว = ไม่ถาม ไม่สั่งใช้เบิร์ส (ผู้เล่นรายงาน 86.8.13)', () => {
    let s = setup();
    const MEJI = no('ผู้ปลุกกระตุ้น เมจิชิ');
    const meji = put(s, 'p1', MEJI, 1);
    const atk = put(s, 'p1', no('ผู้นำแห่งผีเสื้อราตรีสวมเกราะ คุวากะสเลเยอร์'), 3);
    const greenSoulBurst = db.all().find((d) => d.colors.includes('green') && d.abilities.some((a) => a.kind === 'burst' && a.soul))!;
    const b = card(s, 'p1', greenSoulBurst.cardNo, 'hand');
    s.players.p1.hand = s.players.p1.hand.filter((x) => x !== b);
    s.players.p1.burst = b;
    const ab = db.get(MEJI).abilities[0]!;
    if (ab.kind !== 'trigger') throw new Error('trigger');
    // โซลคอร์ของผู้โจมตีไปรีเสิร์ฟแล้ว (เอฟเฟกต์ของคุวากะสเลเยอร์ทำก่อน)
    s.queue = [{ controller: 'p1', sourceId: meji, source: ab.source, subjectId: atk, steps: [...ab.steps], paidWithSoul: false, trashWhenDone: false }];
    s = run(s);
    expect(s.choice).toBeNull();
    expect(s.players.p1.burst).toBe(b);
  });

  it('เนโร-ดรากดิอุส: "อัญเชิญจากแทรชกี่ใบก็ได้" (ออเรลิอุส) = อัญเชิญคำสั่งเดียว → จั่วครั้งเดียว (ผู้เล่นรายงาน 86.8.12)', () => {
    let s = setup();
    put(s, 'p1', NERO, 1);
    const src = put(s, 'p1', DARIU, 1);
    const GOKEN_TRAJAN = no('จักรพรรดิมังกรห้าปราชญ์ ทราจานุส');
    const GOKEN_PIUS = no('จักรพรรดิมังกรห้าปราชญ์ ปิอุส');
    const a = card(s, 'p1', GOKEN_TRAJAN, 'trashCards');
    const b = card(s, 'p1', GOKEN_PIUS, 'trashCards');
    const hand = s.players.p1.hand.length;
    queue(s, 'p1', src, [{ do: 'summonFromTrashFree', filter: { types: ['spirit'], nameIncludes: ['จักรพรรดิมังกรห้าปราชญ์'] }, max: 99 }]);
    s = run(s);
    s = resolve(s, [a, b]);
    expect(s.players.p1.field).toEqual(expect.arrayContaining([a, b]));
    expect(s.players.p1.hand.length).toBe(hand + 1);
  });

  it('ริโวล-ทีก้า: ระหว่าง Seal Bombard เปิด 2 ใบ · ไม่มีจักรพรรดิเทพ/สิบมงกุฎ = ไลฟ์ไม่ลด → สปิริตแดง BP+10000', () => {
    let s = setup();
    const tiga = put(s, 'p1', TIGA, 3);
    seal(s, 'p1');
    const life = s.players.p2.life.length;
    const hand = s.players.p1.hand.length;
    const bp = currentBp(s, db, tiga);
    s = attack(s, tiga);
    s = resolve(s, [], 'Bombard');
    expect(s.players.p1.hand.length).toBe(hand + 2);
    expect(s.players.p2.life.length).toBe(life);
    expect(currentBp(s, db, tiga)).toBe(bp + 10000);
  });

  it('ริโวล-ทีก้า: Seal ด้วยเอฟเฟกต์ตอนโจมตี → Bombardment ระหว่าง Seal ทำงานในการโจมตีเดียวกัน (ผู้เล่นแจ้ง 86.8.2)', () => {
    let s = setup();
    const tiga = put(s, 'p1', TIGA, 3, true); // โซลคอร์บนสปิริตนี้
    const hand = s.players.p1.hand.length;
    s = attack(s, tiga);
    s = option(s, 'Seal');
    s = resolve(s, [], 'Bombard');
    expect(s.players.p1.life.some((c) => s.cores[c]!.isSoul)).toBe(true);
    expect(s.players.p1.hand.length).toBe(hand + 2);
  });

  it('ริโวล-ทีก้า: Seal แล้ว Bombardment ทำก่อนเอฟเฟกต์ "เมื่อคู่แข่งโจมตี" ที่รอคิวอยู่ (No.32 ไอส์แลนด์รูท) · 総合ルール 9-4-1-1 (ผู้เล่นรายงาน 86.9.1)', () => {
    let s = setup();
    const tiga = put(s, 'p1', TIGA, 3, true);
    put(s, 'p2', no('No.32 ไอส์แลนด์รูท'), 4, true); // Lv2 + โซลคอร์บนเน็กซัส
    put(s, 'p2', DARIU, 1);
    s = attack(s, tiga);
    s = option(s, 'Seal');
    // ถัดจาก Seal = Bombardment ของเรา (ไม่ใช่ไอส์แลนด์รูทของคู่แข่ง)
    expect(s.choice?.player).toBe('p1');
    expect(s.choice?.kind === 'option' && s.choice.options.some((o) => o.startsWith('Bombard'))).toBe(true);
    // ไม่ใช้ Bombardment → ไอส์แลนด์รูทของคู่แข่งทำงานต่อ
    s = option(s, 'ไม่');
    expect(s.choice?.player).toBe('p2');
  });

  it('ริโวล-ทีก้า: เปิดเจอสิบมงกุฎ = ไลฟ์คู่แข่งลด · แคนนอน-พูม่า Lv2 ระหว่าง Seal = เปิด 3 ใบ', () => {
    let s = setup();
    const tiga = put(s, 'p1', TIGA, 3);
    put(s, 'p1', PUMA, 2);
    seal(s, 'p1');
    card(s, 'p1', BLAST, 'deck');
    card(s, 'p1', DARIU, 'deck');
    card(s, 'p1', BLAST, 'deck');
    const life = s.players.p2.life.length;
    const hand = s.players.p1.hand.length;
    const bp = currentBp(s, db, tiga);
    s = attack(s, tiga);
    s = resolve(s, [], 'Bombard');
    expect(s.players.p1.hand.length).toBe(hand + 3);
    expect(s.players.p2.life.length).toBe(life - 2);
    expect(currentBp(s, db, tiga)).toBe(bp);
  });

  it('เลเซอร์-เลออน: "ผู้รวมร่าง BP+" ของคู่แข่งเป็น 0 เฉพาะระหว่างเอฟเฟกต์อัญเชิญ (ทำลายตัวที่ BP เดิมไม่เกิน 6000 ได้) แล้วกลับเป็นปกติ', () => {
    let s = setup();
    // เลออน Lv1 5000 + ผู้รวมร่าง BP+3000 = 8000 → ระหว่างเอฟเฟกต์ = 5000 ทำลายได้
    const small = put(s, 'p2', LEON, 1);
    imagineOn(s, small, 'left', 'เทพมารหมี');
    expect(currentBp(s, db, small)).toBe(8000);
    const host = put(s, 'p2', BLAST, 1);
    imagineOn(s, host, 'right', 'เทพมารหมี');
    const braved = currentBp(s, db, host);
    const l = card(s, 'p1', LEON, 'hand');
    s.players.p1.reserve.push(...Array.from({ length: 6 }, (_, i) => {
      const id = `t28-core-l${i}`;
      s.cores[id] = { id, owner: 'p1', isSoul: false };
      return id;
    }));
    s = resolve(summon(s, l), [small]);
    expect(s.players.p2.field).not.toContain(small);
    expect(s.players.p2.trashCards).toContain(small);
    // จบเอฟเฟกต์แล้ว = ผู้รวมร่าง BP+ กลับมา
    expect(currentBp(s, db, host)).toBe(braved);
  });

  it('อามาเทราสึ: จ่ายคอสต์เดิม = ทำลายสปิริตทั้งหมดของทั้งสองฝ่ายยกเว้นตัวเอง', () => {
    let s = setup();
    const mine = put(s, 'p1', DARIU, 1);
    const theirs = put(s, 'p2', DARIU, 1);
    const a = card(s, 'p1', AMATERASU, 'hand');
    s.players.p1.reserve.push(...Array.from({ length: 12 }, (_, i) => {
      const id = `t28-core-a${i}`;
      s.cores[id] = { id, owner: 'p1', isSoul: false };
      return id;
    }));
    s = resolve(summon(s, a));
    expect(s.players.p1.field).toContain(a);
    expect(s.players.p1.field).not.toContain(mine);
    expect(s.players.p2.field).not.toContain(theirs);
  });
});

// ---------------------------------------------------------------- ขาว
const KINO = no('คิโนกนาทูส');
const GROSSO = no('สมิงจักรกลลำดับที่สิบ กรอสโซ-เทริอุมัน');
const FALCO = no('นักรบสมิงจักรกลลำดับที่หก โซลิด-ฟัลโก');
const NAOMASA = no('ซามูไรเครื่องกล E-นาโอมาสะ');
const SHEPHERD = no('มนุษย์จักรกลลำดับที่หก เชพเพิร์ดดอล');
const BLOCKADE = no('นักรบสมิงจักรกลลำดับที่หก บล็อกเคด-ไทเกอร์');
const BRACHI = no('ไดโนเสาร์จักรกล บราคิออกซ์');
const TURBOREX = no('ไดโนเสาร์จักรกลลำดับที่แปด เทอร์โบเร็กซ์');
const SHEEP = no('สิบสองจักรพรรดิเทพแห่งปีมะแม กลอเรียส-ชีพ');
const SHEEP_MODE = no('กลอเรียส-ชีพ -โหมดมนุษย์จักรกล-');
const destroy = (filter: NonNullable<Extract<Step, { do: 'destroyChosenOpponent' }>['filter']>): Step => ({ do: 'destroyChosenOpponent', filter });
/** สปิริตไม่มีเอฟเฟกต์คอสต์ตั้งแต่ n */
const vanilla = (minCost: number) => db.all().find((c) => c.type === 'spirit' && c.cost >= minCost && c.abilities.length === 0 && c.effects.length === 0)!.cardNo;
/** เทิร์นของ p2: ประกาศโจมตีด้วย atk */
const p2Attack = (s: GameState, atk: string) => {
  s.turnPlayer = 'p2';
  s.phase = 'main';
  return act(act(s, { type: 'endMain', player: 'p2' }), { type: 'declareAttack', player: 'p2', attackerId: atk });
};

describe('BS28 ขาว', () => {
  it('คิโนกนาทูส: Flash Accel คอสต์ 2 = ในเทิร์นนี้สปิริตทั้งหมดของเรา BP+3000 แล้วไปนอกมือ', () => {
    let s = setup();
    const d = put(s, 'p1', DARIU, 1);
    const k = card(s, 'p1', KINO, 'hand');
    const before = currentBp(s, db, d);
    s = resolve(accel(s, k));
    expect(currentBp(s, db, d)).toBe(before + 3000);
    expect(shown(s, k)).toBe(true);
  });

  it('กรอสโซ-เทริอุมัน Lv2: แอทแท็คสเต็ป สปิริตเผ่าสิบมงกุฎของเราไม่รับผลเอฟเฟกต์เบิร์สของคู่แข่ง (เอฟเฟกต์ที่ไม่ใช่เบิร์ส = โดน)', () => {
    for (const isBurst of [true, false]) {
      let s = setup();
      const g = put(s, 'p1', GROSSO, 3);
      const crown = put(s, 'p1', PUMA, 1);
      const plain = put(s, 'p1', DARIU, 1);
      const src = card(s, 'p2', DARIU, 'trashCards');
      s.queue = [{ controller: 'p2', sourceId: src, steps: [destroy({ types: ['spirit'] })], paidWithSoul: false, trashWhenDone: false, ...(isBurst ? { isBurst: true } : {}) }];
      s = act(s, { type: 'endMain', player: 'p1' });
      expect(s.phase).toBe('attack');
      const c = s.choice as { kind: string; candidates: string[] };
      expect(c.kind).toBe('card');
      if (isBurst) expect(c.candidates).toEqual([plain]);
      else expect(c.candidates).toEqual(expect.arrayContaining([g, crown, plain]));
    }
  });

  it('เชพเพิร์ดดอล: Flash Accel = ในเทิร์นนี้การโจมตีของคอสต์ตั้งแต่ 4 ไม่ทำให้ไลฟ์ลด (คอสต์ต่ำกว่า = ลด)', () => {
    let s = setup();
    const sh = card(s, 'p1', SHEPHERD, 'hand');
    const big = put(s, 'p2', vanilla(4), 3);
    const small = put(s, 'p2', DARIU, 1);
    s = p2Attack(s, big);
    expect(s.battle?.flash?.priority).toBe('p1');
    s = resolve(accel(s, sh));
    expect(shown(s, sh)).toBe(true);
    const life = s.players.p1.life.length;
    s = finishBattle(s);
    expect(s.players.p1.life.length).toBe(life);
    s = act(s, { type: 'declareAttack', player: 'p2', attackerId: small });
    s = finishBattle(s);
    expect(s.players.p1.life.length).toBe(life - 1);
  });

  it('บราคิออกซ์ Lv2: เมนสเต็ปของเรา สปิริตที่มี Accel ของเราถูกอัญเชิญ = คอร์วอยด์ 1 เม็ดบนสปิริตนี้ (ไม่มี Accel = ไม่ได้)', () => {
    let s = setup();
    const b = put(s, 'p1', BRACHI, 2);
    s = resolve(summon(s, card(s, 'p1', DARIU, 'hand')));
    expect(s.cards[b]!.cores).toHaveLength(2);
    s = resolve(summon(s, card(s, 'p1', KINO, 'hand')));
    expect(s.cards[b]!.cores).toHaveLength(3);
  });

  for (const how of ['destroy', 'bounce'] as const) {
    it(`กลอเรียส-ชีพ -โหมดมนุษย์จักรกล- (ในมือ): "กลอเรียส-ชีพ" ของเรา${how === 'destroy' ? 'ถูกทำลาย' : 'กลับขึ้นมือ'}โดยคู่แข่ง = อัญเชิญการ์ดนี้ไม่จ่ายคอสต์ได้`, () => {
      let s = setup();
      const sheep = put(s, 'p1', SHEEP, 1);
      const mode = card(s, 'p1', SHEEP_MODE, 'hand');
      const src = card(s, 'p2', DARIU, 'trashCards');
      s.queue = [{ controller: 'p2', sourceId: src, steps: [how === 'destroy' ? destroy({ types: ['spirit'] }) : { do: 'bounceOpponent', filter: { types: ['spirit'] } }], paidWithSoul: false, trashWhenDone: false }];
      s = run(s);
      s = resolve(s, [sheep], 'อัญเชิญการ์ดนี้');
      expect(s.players.p1.field).not.toContain(sheep);
      expect(s.players.p1.field).toContain(mode);
    });
  }

  it('เทอร์โบเร็กซ์ Lv2: แอทแท็คสเต็ปของเรา สปิริตเผ่าสิบมงกุฎของเราโจมตี = สปิริตคู่แข่ง 1 ตัวกลับไปไว้บนสุดเด็ค', () => {
    let s = setup();
    const t = put(s, 'p1', TURBOREX, 3);
    const foe = put(s, 'p2', DARIU, 1);
    s = resolve(attack(s, t), [foe]);
    expect(s.players.p2.field).not.toContain(foe);
    expect(s.players.p2.deck[0]).toBe(foe);
  });

  it('โซลิด-ฟัลโก Main Accel: เปิด 2 ใบ อัญเชิญสปิริตเผ่ามนุษย์จักรกลไม่จ่ายคอสต์ ที่เหลือไว้ใต้สุดเด็ค', () => {
    let s = setup();
    const f = card(s, 'p1', FALCO, 'hand');
    const other = card(s, 'p1', DARIU, 'deck');
    const mm = card(s, 'p1', BLOCKADE, 'deck');
    expect(s.players.p1.deck.slice(0, 2)).toEqual([mm, other]);
    s = resolve(accel(s, f), [mm]);
    expect(s.players.p1.field).toContain(mm);
    expect(s.players.p1.deck.at(-1)).toBe(other);
    expect(shown(s, f)).toBe(true);
  });

  it('นาโอมาสะ Flash Accel: เมื่อจบการต่อสู้นี้ จบแอทแท็คสเต็ป', () => {
    let s = setup();
    const d = put(s, 'p1', DARIU, 1);
    put(s, 'p1', DARIU, 1);
    const n = card(s, 'p1', NAOMASA, 'hand');
    s = attack(s, d);
    s = act(s, { type: 'passFlash', player: s.battle!.flash!.priority });
    expect(s.battle?.flash?.priority).toBe('p1');
    s = resolve(accel(s, n));
    s = finishBattle(s);
    expect(s.phase).not.toBe('attack');
  });

  it('เทพมารโขกหัว [รวมร่างขวา]: เมื่อโจมตี สามารถทำลายสปิริต/อัลติเมทคอสต์ไม่เกิน 6 ของคู่แข่ง เพื่อวางคอร์วอยด์ 1 เม็ดบนสปิริตของเรา', () => {
    let s = setup();
    const host = put(s, 'p1', TURBOREX, 1);
    imagineOn(s, host, 'right', 'เทพมารโขกหัว');
    const foe = put(s, 'p2', vanilla(5), 3);
    const cores = s.cards[host]!.cores.length;
    s = resolve(attack(s, host), [foe, host], 'ทำลาย');
    expect(s.players.p2.field).not.toContain(foe);
    expect(s.cards[host]!.cores).toHaveLength(cores + 1);
  });

  it('เทพมารโขกหัว: ทำลาย/นำกลับมือไม่ได้ (เป้าไม่รับผลเอฟเฟกต์ของคู่แข่ง) = ไม่ได้คอร์จากวอยด์ ("สามารถ X เพื่อ Y")', () => {
    for (const side of ['right', 'left'] as const) {
      let s = setup();
      const host = put(s, 'p1', TURBOREX, 1);
      imagineOn(s, host, side, 'เทพมารโขกหัว');
      // ขวา: คอสต์ไม่เกิน 6 · ซ้าย: คอสต์ 7 ขึ้นไป · ในเทิร์นนี้ไม่รับผลเอฟเฟกต์ของคู่แข่ง (Ultra Shield ไม่กันเบรฟ จึงใช้แบบนี้)
      const foe = put(s, 'p2', side === 'right' ? vanilla(5) : no('เทพมังกรจักรกลสิงห์ สไตรค์เวิร์ม-เลโอ (REVIVAL)'), 1);
      s.turnImmune = [{ cardId: foe, turn: s.turn }];
      const cores = s.cards[host]!.cores.length;
      s = resolve(attack(s, host), [foe, host], side === 'right' ? 'ทำลาย' : 'นำสปิริต');
      expect(s.players.p2.field).toContain(foe);
      expect(s.cards[host]!.cores).toHaveLength(cores);
    }
  });
});

// ---------------------------------------------------------------- ฟ้า
const LAKSHMANA = no('เจ้าชายยักษ์ ลักษมณะ');
const SITA = no('เจ้าหญิงยักษ์ สีดา');
const NAMAKEL = no('นามาเคล');
const BHARATA = no('เจ้าชายยักษ์ ภรตะ');
const IBOINO = no('อิโบอิโนะคอง');
const KUROHYO = no('สัตว์แปลกประหลาดลำดับที่แปด คุโรเฮียวซัน');
const RAMA = no('เจ้าชายยักษ์ รามะ');
const JATAYU = no('ยักษ์นก ชฏายุ');
const INDRA = no('ขุนพลสวรรค์ อินทรา');
const VISHU = no('เทพผู้พิทักษ์ วิชูเทน');
/** การ์ดนอกมือของผู้เล่น */
const outside = (s: GameState, player: PlayerId, cardNo: string) => {
  const id = card(s, player, cardNo, 'hand');
  s.shownCards = [...(s.shownCards ?? []), id];
  return id;
};
const magicOfCost = (cost: number) => db.all().find((c) => c.type === 'magic' && c.cost === cost && !c.abilities.some((a) => a.kind === 'magic' && false))!;

describe('BS28 ฟ้า (นอกมือ)', () => {
  it('ลักษมณะ: การ์ดนี้ที่อยู่นอกมือ เจ็มนับเป็นเจ็มบนฟิลด์ (ในมือ = ไม่นับ)', () => {
    const s = setup();
    const id = card(s, 'p1', LAKSHMANA, 'hand');
    expect(fieldSymbols(s, db, 'p1').blue ?? 0).toBe(0);
    s.shownCards = [id];
    expect(fieldSymbols(s, db, 'p1').blue).toBe(1);
  });

  it('ลักษมณะนอกมือ: นับเป็นสีเจ็มของเราด้วย (เงื่อนไข <เจ็ม N สี> เช่น Six Heaven Rush · ผู้เล่นรายงาน 86.12.0)', () => {
    const s = setup();
    s.players.p1.field = [];
    const before = gemColorCount(s, db, 'p1');
    outside(s, 'p1', LAKSHMANA);
    expect(gemColorCount(s, db, 'p1')).toBe(before + 1);
    expect(ownGemColors(s, db, 'p1').has('blue')).toBe(true);
  });

  it('ภรตะ: BP+3000 ต่อการ์ดสปิริตที่มี Accel นอกมือ (การ์ดที่แค่พูดถึง Accel / ไม่มี Accel ไม่นับ)', () => {
    const s = setup();
    const b = put(s, 'p1', BHARATA, 1);
    const base = currentBp(s, db, b);
    outside(s, 'p1', SPINO);
    outside(s, 'p1', KINO);
    outside(s, 'p1', SITA); // ข้อความมีคำว่า Accel แต่ไม่มีความสามารถ Accel
    outside(s, 'p1', DARIU);
    card(s, 'p1', TURBULENCE, 'hand'); // ในมือ ไม่ใช่นอกมือ
    expect(currentBp(s, db, b)).toBe(base + 6000);
  });

  it('นามาเคล: เอฟเฟกต์ทิ้งเด็คคู่แข่งของเรา +1 ต่อการ์ด Accel นอกมือ · 2 ใบบนสนามไม่ซ้อน', () => {
    let s = setup();
    put(s, 'p1', NAMAKEL, 1);
    put(s, 'p1', NAMAKEL, 1);
    outside(s, 'p1', SPINO);
    outside(s, 'p1', KINO);
    const deck = s.players.p2.deck.length;
    s.queue = [{ controller: 'p1', sourceId: s.players.p1.field[0]!, steps: [{ do: 'mill', count: 1 }], paidWithSoul: false, trashWhenDone: false }];
    s = run(s);
    expect(s.players.p2.deck.length).toBe(deck - 3);
  });

  it('อิโบอิโนะคอง: เมื่อโจมตี เบรฟของคู่แข่งถือว่าคอสต์ 0 ระหว่างเอฟเฟกต์ = ทำลายสปิริตรวมร่างที่คอสต์เดิมไม่เกิน 4 ได้', () => {
    let s = setup();
    const ibo = put(s, 'p1', IBOINO, 1);
    const host = put(s, 'p2', DARIU, 1);
    const other = put(s, 'p2', DARIU, 1);
    const brave = db.all().find((c) => c.type === 'brave' && c.cost >= 4 && !c.braveCondition?.imagine)!;
    const bid = card(s, 'p2', brave.cardNo, 'hand');
    s.players.p2.hand = s.players.p2.hand.filter((x) => x !== bid);
    s.cards[host]!.braves.push(bid);
    expect(fieldCost(s, db, host)).toBeGreaterThan(4);
    s = attack(s, ibo);
    const c = s.choice as { kind: string; candidates: string[] };
    expect(c.candidates).toEqual(expect.arrayContaining([host, other]));
    s = resolve(s, [host]);
    expect(s.players.p2.field).not.toContain(host);
    expect(s.braveCostZero ?? []).toEqual([]);
  });

  it('อินทรา: คอสต์ในมือ -2 ต่อการ์ด Accel นอกมือ', () => {
    const s = setup();
    const id = card(s, 'p1', INDRA, 'hand');
    const before = costOf(s, id);
    outside(s, 'p1', SPINO);
    outside(s, 'p1', KINO);
    expect(costOf(s, id)).toBe(before - 4);
  });

  it('วิชูเทน: ผู้เล่นทุกคนใช้เมจิคคอสต์ไม่เกินจำนวนการ์ด Accel นอกมือของเราไม่ได้', () => {
    const s = setup();
    put(s, 'p1', VISHU, 1);
    outside(s, 'p1', SPINO);
    outside(s, 'p1', KINO);
    const m2 = magicOfCost(2);
    const m3 = magicOfCost(3);
    expect(magicBanned(s, 'p2', db, m2)).toBe(true);
    expect(magicBanned(s, 'p1', db, m2)).toBe(true);
    expect(magicBanned(s, 'p2', db, m3)).toBe(false);
  });

  it('วิชูเทน (เบิร์ส): ถ้าเป็นเทิร์นของคู่แข่ง เทิร์นนั้นจบเมื่อเอฟเฟกต์จบ (ไม่ใช่เทิร์นคู่แข่ง = ไม่จบ)', () => {
    let s = setup();
    const v = put(s, 'p1', VISHU, 1);
    s.turnPlayer = 'p2';
    s.phase = 'main';
    const turn = s.turn;
    s.queue = [{ controller: 'p1', sourceId: v, steps: [{ do: 'endTurnIfOpponent' }], paidWithSoul: false, trashWhenDone: false }];
    s = act(s, { type: 'moveCores', player: 'p2', moves: [] });
    expect(s.turn).toBe(turn + 1);
    expect(s.turnPlayer).toBe('p1');
    s = setup();
    const v2 = put(s, 'p1', VISHU, 1);
    s.queue = [{ controller: 'p1', sourceId: v2, steps: [{ do: 'endTurnIfOpponent' }], paidWithSoul: false, trashWhenDone: false }];
    s = run(s);
    expect(s.turnPlayer).toBe('p1');
    expect(s.phase).toBe('main');
  });

  it('วิชูเทน Lv2: เมื่อโจมตี นำการ์ดสปิริตสีฟ้าที่มี Accel นอกมือขึ้นมือ เพื่อฟื้นสภาพสปิริตนี้', () => {
    let s = setup();
    const v = put(s, 'p1', VISHU, 4);
    const sh = outside(s, 'p1', LAKSHMANA);
    s = resolve(attack(s, v), [sh], 'นำการ์ด');
    expect(s.cards[v]!.state).toBe('refresh');
    expect(shown(s, sh)).toBe(false);
    expect(s.players.p1.hand).toContain(sh);
  });

  it('รามะ Lv2 + สีดา Lv2: วิญญาณนักรบที่โจมตีไม่ถูกป้องกันโดยคอสต์ไม่เกิน 4 · สีดาของฝ่ายป้องกันป้องกันได้', () => {
    let s = setup();
    const r = put(s, 'p2', RAMA, 2);
    const small = put(s, 'p1', DARIU, 1);
    s = p2Attack(s, r);
    s = passFlashes(s);
    expect(blockersFor(s, db, 'p1')).not.toContain(small);
    const sita = put(s, 'p1', SITA, 2);
    expect(blockersFor(s, db, 'p1')).toContain(sita);
    expect(blockersFor(s, db, 'p1')).not.toContain(small);
  });

  it('สีดา: เมื่อถูกอัญเชิญ ต่อการ์ด Accel นอกมือ 2 ใบ คอร์วอยด์ 1 เม็ด', () => {
    let s = setup();
    for (const x of [SPINO, KINO, EDGE, GOLDEN]) outside(s, 'p1', x);
    const id = card(s, 'p1', SITA, 'hand');
    s = resolve(summon(s, id, 1), [id]);
    expect(s.cards[id]!.cores).toHaveLength(3);
  });

  it('ชฏายุ: เมื่อถูกอัญเชิญ ทำลายสปิริตคอสต์ไม่เกิน 6 ต่อการ์ด Accel นอกมือ 1 ใบ', () => {
    let s = setup();
    outside(s, 'p1', SPINO);
    outside(s, 'p1', KINO);
    const foes = [put(s, 'p2', DARIU, 1), put(s, 'p2', DARIU, 1), put(s, 'p2', DARIU, 1)];
    s.players.p1.reserve.push(...Array.from({ length: 6 }, (_, i) => {
      const id = `t28-core-j${i}`;
      s.cores[id] = { id, owner: 'p1', isSoul: false };
      return id;
    }));
    s = resolve(summon(s, card(s, 'p1', JATAYU, 'hand')), foes);
    expect(s.players.p2.field.filter((x) => foes.includes(x))).toHaveLength(1);
  });

  it('คุโรเฮียวซัน [รวมร่าง]: สปิริตรวมร่างของเราโจมตี ทิ้งเด็คคู่แข่ง 2 ใบ · มีเมจิค = ในเทิร์นนี้คู่แข่งใช้เมจิคไม่ได้', () => {
    let s = setup();
    const k = put(s, 'p1', KUROHYO, 3);
    imagineOn(s, k, 'right', 'เทพมารช้าง');
    const m = card(s, 'p2', magicOfCost(3).cardNo, 'deck');
    s = resolve(attack(s, k));
    expect(s.players.p2.trashCards).toContain(m);
    expect(magicBanned(s, 'p2', db, magicOfCost(3))).toBe(true);
  });

  it('เทพมารช้าง: [ขวา] ทำลายคอสต์ไม่เกิน 4 +1 ต่อการ์ด Accel นอกมือ · [ซ้าย] ในการต่อสู้นี้คอสต์ Accel ในมือ -1', () => {
    let s = setup();
    const host = put(s, 'p1', TURBOREX, 1);
    imagineOn(s, host, 'right', 'เทพมารช้าง');
    outside(s, 'p1', SPINO);
    const acc = accelCostDef(db.get(SPINO));
    const before = payableCost(s, db, 'p1', acc);
    const foe5 = put(s, 'p2', vanilla(5), 3);
    s = attack(s, host);
    s = resolve(s, [foe5]);
    expect(s.players.p2.field).not.toContain(foe5);
    // ซ้าย: ผู้รวมร่างฝั่งซ้ายโจมตี
    s = setup();
    const h2 = put(s, 'p1', TURBOREX, 1);
    imagineOn(s, h2, 'left', 'เทพมารช้าง');
    s = attack(s, h2);
    s = resolve(s);
    expect(payableCost(s, db, 'p1', acc)).toBe(before - 1);
    s = finishBattle(s);
    expect(payableCost(s, db, 'p1', acc)).toBe(before);
  });
});

// ---------------------------------------------------------------- ม่วง
const CRUSADER = no('ครูเซเดอร์ดราก้อน');
const MISTBAT = no('มิสต์แบท');
const ARA = no('อสูรงาม อาระ');
const RICHARD = no('ราชามังกรสิงห์มรณะ ริชาร์ดที่ 1');
const NASAROKE = no('อสูรสงคราม นาซาโรค');
const GENEROUS = no('ครูเซเดอร์เจเนรัส');
const CRUSADUS = no('มังกรอัศวินกางเขน ครูเซดัส');
const STEELHORN = no('มังกรเกราะบิน สตีลฮอร์นดราก้อน');
const MURCIELA = no('อสูรสงคราม มุลซิเอลา');
const SHAMIRAM = no('จอมเวทหกยมโลก ชามีราม');
const ISHBALAM = no('มังกรต้นกำเนิดแห่งสีม่วง อิชู-บารัม');
const oppQueue = (s: GameState, steps: Step[]) => {
  const src = card(s, 'p2', DARIU, 'trashCards');
  s.queue = [...s.queue, { controller: 'p2', sourceId: src, steps, paidWithSoul: false, trashWhenDone: false }];
};

describe('BS28 ม่วง', () => {
  it('มิสต์แบท: หลังจากเอฟเฟกต์ Accel ของเราทำงาน คอร์รีเสิร์ฟ 1 เม็ดไปไลฟ์ · 2 ใบไม่ซ้อน', () => {
    let s = setup();
    put(s, 'p1', MISTBAT, 1);
    put(s, 'p1', MISTBAT, 1);
    while (s.players.p1.life.length > 3) s.players.p1.trashCores.push(s.players.p1.life.pop()!);
    const a = card(s, 'p1', ARA, 'hand');
    s = resolve(accel(s, a), [], 'นำคอร์');
    expect(s.players.p1.life).toHaveLength(4);
  });

  it('อาระ: เมื่อถูกอัญเชิญ จั่ว 1 ใบต่อการ์ด Accel นอกมือ', () => {
    let s = setup();
    outside(s, 'p1', SPINO);
    outside(s, 'p1', KINO);
    const id = card(s, 'p1', ARA, 'hand');
    const hand = s.players.p1.hand.length;
    s = resolve(summon(s, id));
    expect(s.players.p1.hand.length).toBe(hand - 1 + 2);
  });

  it('ริชาร์ดที่ 1: เมื่อถูกทำลาย ส่งคอร์คู่แข่ง 1 เม็ดลงแทรช เพื่อคงอยู่ในรูปแบบเสื่อมสภาพ', () => {
    let s = setup();
    const r = put(s, 'p1', RICHARD, 1);
    put(s, 'p2', DARIU, 2);
    const trash = s.players.p2.trashCores.length;
    oppQueue(s, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }]);
    s = resolve(run(s), [r], 'นำคอร์');
    expect(s.players.p1.field).toContain(r);
    expect(s.cards[r]!.state).toBe('exhausted');
    expect(s.players.p2.trashCores.length).toBe(trash + 1);
  });

  it('ริชาร์ดที่ 1 Lv2: ระหว่างการโจมตีของสปิริตนี้ เอฟเฟกต์ Accel ของเราทำให้สปิริตคู่แข่งสูญสลาย = ไลฟ์คู่แข่ง 1 เม็ด', () => {
    let s = setup();
    const r = put(s, 'p1', RICHARD, 2);
    const foe = put(s, 'p2', DARIU, 2);
    const c = card(s, 'p1', CRUSADER, 'hand');
    s = attack(s, r);
    s = act(s, { type: 'passFlash', player: s.battle!.flash!.priority });
    const life = s.players.p2.life.length;
    s = resolve(accel(s, c), [foe]);
    expect(s.players.p2.field).not.toContain(foe);
    expect(s.players.p2.life.length).toBe(life - 1);
  });

  it('ริชาร์ดที่ 1 Lv2: เอฟเฟกต์ Accel ทำลายสปิริตคู่แข่งระหว่างการโจมตีของสปิริตนี้ = ไลฟ์คู่แข่ง 1 เม็ด (Accel นอกการโจมตี = ไม่)', () => {
    let s = setup();
    const r = put(s, 'p1', RICHARD, 2);
    const foe = put(s, 'p2', DARIU, 1);
    const foe2 = put(s, 'p2', DARIU, 1);
    const life = s.players.p2.life.length;
    s = resolve(accel(s, card(s, 'p1', no('เจ้าชายยักษ์ ศัตรุฆนะ'), 'hand')), [foe2]);
    expect(s.players.p2.life.length).toBe(life);
    s = attack(s, r);
    s = act(s, { type: 'passFlash', player: s.battle!.flash!.priority });
    s = resolve(accel(s, card(s, 'p1', no('เจ้าชายยักษ์ ศัตรุฆนะ'), 'hand')), [foe]);
    expect(s.players.p2.field).not.toContain(foe);
    expect(s.players.p2.life.length).toBe(life - 1);
  });

  it('นาซาโรค: เมื่อถูกทำลาย นำการ์ด Accel นอกมือหรือในแทรชขึ้นมือ', () => {
    let s = setup();
    const n = put(s, 'p1', NASAROKE, 1);
    const tr = card(s, 'p1', SPINO, 'trashCards');
    oppQueue(s, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }]);
    s = resolve(run(s), [n, tr]);
    expect(s.players.p1.hand).toContain(tr);
    expect(s.players.p1.trashCards).not.toContain(tr);
  });

  it('ครูเซเดอร์เจเนรัส Accel: คู่แข่งทำลายสปิริตตัวเอง 1 ตัว แล้วเราทำลายสปิริตเรา 1 ตัว', () => {
    let s = setup();
    const mine = put(s, 'p1', DARIU, 1);
    const theirs = put(s, 'p2', DARIU, 1);
    s = resolve(accel(s, card(s, 'p1', GENEROUS, 'hand')));
    expect(s.players.p2.field).not.toContain(theirs);
    expect(s.players.p1.field).not.toContain(mine);
  });

  it('สตีลฮอร์นดราก้อน: เมื่อถูกอัญเชิญ คอร์บนสปิริต/อัลติเมทคู่แข่งเหลือตัวละ 1 เม็ด (ของเราไม่โดน)', () => {
    let s = setup();
    const mine = put(s, 'p1', DARIU, 3);
    const a = put(s, 'p2', DARIU, 3);
    const b = put(s, 'p2', DARIU, 2);
    s.players.p1.reserve.push(...Array.from({ length: 6 }, (_, i) => {
      const id = `t28-core-st${i}`;
      s.cores[id] = { id, owner: 'p1', isSoul: false };
      return id;
    }));
    s = resolve(summon(s, card(s, 'p1', STEELHORN, 'hand')));
    expect(s.cards[a]!.cores).toHaveLength(1);
    expect(s.cards[b]!.cores).toHaveLength(1);
    expect(s.cards[mine]!.cores).toHaveLength(3);
  });

  it('มุลซิเอลา: อัญเชิญจากนอกมือ ทิ้งเด็คได้สูงสุด 3 ใบ ลดคอสต์ใบละ 1 · ในมือ = ทิ้งไม่ได้', () => {
    let s = setup();
    const inHand = card(s, 'p1', MURCIELA, 'hand');
    expect(() => act(s, { type: 'summon', player: 'p1', cardId: inHand, payment: normal(s).slice(0, 5), placement: normal(s).slice(5, 6), mill: 3 })).toThrow(/ทิ้งเด็คเพื่อลดคอสต์ไม่ได้/);
    const out = outside(s, 'p1', MURCIELA);
    const deck = s.players.p1.deck.length;
    s = act(s, { type: 'summon', player: 'p1', cardId: out, payment: normal(s).slice(0, 5), placement: normal(s).slice(5, 6), mill: 3 });
    s = resolve(s);
    expect(s.players.p1.field).toContain(out);
    expect(s.players.p1.deck.length).toBe(deck - 3);
  });

  it('มุลซิเอลา Accel: ทำลายสปิริต/อัลติเมทคู่แข่งที่มีคอร์ไม่เกิน 3 เม็ดทั้งหมด', () => {
    let s = setup();
    const a = put(s, 'p2', DARIU, 3);
    const b = put(s, 'p2', DARIU, 4);
    s = resolve(accel(s, card(s, 'p1', MURCIELA, 'hand')));
    expect(s.players.p2.field).not.toContain(a);
    expect(s.players.p2.field).toContain(b);
  });

  it('ชามีราม: เมื่อถูกทำลาย กลับขึ้นมือได้ เมื่อเป็นเช่นนั้น ทิ้งการ์ดในมือคู่แข่ง 1 ใบโดยไม่ดู', () => {
    let s = setup();
    const sh = put(s, 'p1', SHAMIRAM, 1);
    card(s, 'p2', DARIU, 'hand');
    const oppHand = s.players.p2.hand.length;
    oppQueue(s, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }]);
    s = resolve(run(s), [sh], 'นำสปิริตนี้');
    expect(s.players.p1.hand).toContain(sh);
    expect(s.players.p2.hand.length).toBe(oppHand - 1);
  });

  it('ชามีราม vs ป่าหินหน้ายักษ์ของคู่แข่ง: การ์ดที่รอ (待機状態) ยังไม่อยู่ในแทรช = กลับขึ้นมือได้ (ผู้เล่นรายงาน 86.11.2)', () => {
    let s = setup();
    const sh = put(s, 'p1', SHAMIRAM, 1);
    put(s, 'p2', no('ป่าหินหน้ายักษ์'), 1);
    card(s, 'p2', DARIU, 'hand');
    const oppHand = s.players.p2.hand.length;
    oppQueue(s, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }]);
    s = resolve(run(s), [sh], 'นำสปิริตนี้');
    expect(s.players.p1.hand).toContain(sh);
    expect(s.players.p1.trashCards).not.toContain(sh);
    expect(s.players.p2.hand.length).toBe(oppHand - 1);
  });

  it('ชามีราม: ขึ้นมือไม่ได้ (ลงแทรชแล้วโดนล็อกแทรช) = ไม่ทิ้งการ์ดในมือคู่แข่ง ("เมื่อเป็นเช่นนั้น")', () => {
    let s = setup();
    const sh = put(s, 'p1', SHAMIRAM, 1);
    card(s, 'p2', DARIU, 'hand');
    const oppHand = s.players.p2.hand.length;
    // ชามีรามลงแทรชไปแล้ว (ไม่อยู่ในสถานะรอ) ก่อนเอฟเฟกต์ทำงาน
    s.players.p1.field = s.players.p1.field.filter((x) => x !== sh);
    s.players.p1.trashCards.push(sh);
    s.cards[sh]!.cores = [];
    put(s, 'p2', no('ป่าหินหน้ายักษ์'), 1);
    s.turnPlayer = 'p2';
    s.phase = 'main';
    s.queue = [{ controller: 'p1', sourceId: sh, steps: [{ do: 'selfFromTrashToHand', then: [{ do: 'opponentRandomDiscard', count: 1 }] }], paidWithSoul: false, trashWhenDone: false }];
    s = act(s, { type: 'endMain', player: 'p2' });
    expect(s.players.p1.trashCards).toContain(sh);
    expect(s.players.p2.hand.length).toBe(oppHand);
  });

  it('ชามีราม [รวมร่าง]: สปิริตที่รวมร่างกับอิมาจินโจมตี = คู่แข่งต้องส่งคอร์ทั้งหมดของสปิริตตัวเอง 1 ตัวลงแทรชก่อนป้องกัน', () => {
    let s = setup();
    const sh = put(s, 'p1', SHAMIRAM, 2);
    imagineOn(s, sh, 'right', 'เทพมารมังกรร้าย');
    const blocker = put(s, 'p2', DARIU, 2);
    s = resolve(attack(s, sh));
    s = passFlashes(s);
    expect(s.battle?.blockTax?.spiritAllCores).toBe(true);
    expect(blockersFor(s, db, 'p2')).toContain(blocker);
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: blocker } as Action);
    s = resolve(s, [blocker]);
    expect(s.players.p2.trashCores.length).toBeGreaterThanOrEqual(2);
  });

  it('ชามีราม [รวมร่าง] vs แฮมทัน (คอร์ของสปิริตเราไม่ถูกคู่แข่งทำให้น้อยกว่าคอสต์ Lv1): ส่งคอร์ทั้งหมดไม่ได้ = ป้องกันไม่ได้ (ผู้เล่นรายงาน 86.10.3)', () => {
    let s = setup();
    const sh = put(s, 'p1', SHAMIRAM, 2);
    imagineOn(s, sh, 'right', 'เทพมารมังกรร้าย');
    put(s, 'p2', no('แฮมทัน'), 1);
    put(s, 'p2', DARIU, 3);
    s = resolve(attack(s, sh));
    s = passFlashes(s);
    expect(s.battle?.blockTax?.spiritAllCores).toBe(true);
    expect(blockersFor(s, db, 'p2')).toEqual([]);
  });

  it('ชามีราม [รวมร่าง]: สปิริตที่ไม่รับผลเอฟเฟกต์สีม่วง (Ultra Shield ม่วง) ใช้จ่ายไม่ได้ · ไม่เหลือตัวไหนจ่ายได้ = ป้องกันไม่ได้ (Q&A ทางการ Q6065 / Q6066 · ผู้เล่นรายงาน 86.9.2)', () => {
    let s = setup();
    const sh = put(s, 'p1', SHAMIRAM, 2);
    imagineOn(s, sh, 'right', 'เทพมารมังกรร้าย');
    // เมนด์-วูล์ฟ + เทพมารมายา (ซ้าย = Ultra Shield แดง/ม่วง/ฟ้า) แบบในรายงาน
    const wolf = put(s, 'p2', no('ทหารจักรกลลำดับที่สี่ เมนด์-วูล์ฟ'), 2);
    imagineOn(s, wolf, 'left', 'เทพมารมายา');
    s = resolve(attack(s, sh));
    s = passFlashes(s);
    expect(s.battle?.blockTax?.spiritAllCores).toBe(true);
    expect(blockersFor(s, db, 'p2')).toEqual([]);
    // มีสปิริตธรรมดาอีกตัว = ป้องกันได้ แต่ต้องจ่ายด้วยตัวธรรมดา (ตัวที่มี Shield ไม่อยู่ในตัวเลือก)
    let t = setup();
    const sh2 = put(t, 'p1', SHAMIRAM, 2);
    imagineOn(t, sh2, 'right', 'เทพมารมังกรร้าย');
    const wolf2 = put(t, 'p2', no('ทหารจักรกลลำดับที่สี่ เมนด์-วูล์ฟ'), 2);
    imagineOn(t, wolf2, 'left', 'เทพมารมายา');
    const plain = put(t, 'p2', DARIU, 1);
    t = resolve(attack(t, sh2));
    t = passFlashes(t);
    expect(blockersFor(t, db, 'p2')).toContain(wolf2);
    t = act(t, { type: 'declareBlock', player: 'p2', blockerId: wolf2 } as Action);
    expect(t.choice).toMatchObject({ kind: 'card', candidates: [plain] });
  });

  it('ตีระบุขณะคู่แข่งอยู่ใต้ "…ไม่งั้นป้องกันไม่ได้" = ตีระบุไม่สำเร็จ กลายเป็นการโจมตีปกติ ฝ่ายป้องกันเลือกเอง (Q&A ทางการ Q330 / Q1468 · ผู้เล่นรายงาน 86.9.2)', () => {
    for (const kind of ['tax', 'pair'] as const) {
      let s = setup();
      const sh = put(s, 'p1', SHAMIRAM, 2);
      imagineOn(s, sh, 'right', 'เทพมารมังกรร้าย');
      const target = put(s, 'p2', DARIU, 2);
      const other = put(s, 'p2', DARIU, 2);
      s = resolve(attack(s, sh));
      // ระบุ target ให้ป้องกัน (แบบ Run The Distance) · pair = ต้องป้องกันด้วย 2 ตัว (แคนเซิร์ด) แทนภาษีของชามีราม
      s = structuredClone(s);
      s.battle!.direct = true;
      s.battle!.chosenBlockers = [target];
      if (kind === 'pair') {
        delete s.battle!.blockTax;
        s.battle!.pairBlock = true;
        s.battle!.levelBlock = 2;
      }
      s = passFlashes(s);
      expect(s.battle?.blockers ?? []).toEqual([]);
      expect(s.battle?.direct).toBe(false);
      expect(s.battle?.step).toBe('declareBlock');
      // ไม่มีคอร์ถูกส่งลงแทรชเอง · ฝ่ายป้องกันไม่ป้องกันได้ = เข้าไลฟ์
      expect(s.cards[target]!.cores).toHaveLength(2);
      const life = s.players.p2.life.length;
      s = resolve(act(s, { type: 'noBlock', player: 'p2' } as Action));
      expect(s.players.p2.life.length).toBeLessThan(life);
      expect(s.players.p2.field).toContain(other);
    }
  });

  it('อิชู-บาลัม: เมื่อเริ่มแอทแท็คสเต็ปของเรา อัญเชิญสปิริต/เบรฟสีม่วงจากแทรชคอสต์รวมไม่เกิน 6 (เมื่อถูกอัญเชิญไม่ทำงาน)', () => {
    let s = setup();
    put(s, 'p1', ISHBALAM, 1);
    const ara = card(s, 'p1', ARA, 'trashCards'); // คอสต์ 3 ม่วง (เมื่อถูกอัญเชิญ: จั่ว)
    const cr = card(s, 'p1', CRUSADER, 'trashCards'); // คอสต์ 1
    outside(s, 'p1', SPINO);
    const hand = s.players.p1.hand.length;
    const red = card(s, 'p1', SPINO, 'trashCards'); // สีแดง = เลือกไม่ได้
    s = act(s, { type: 'endMain', player: 'p1' });
    // เลือกทีเดียว ลงพร้อมกัน (แบบคุวากะสเลเยอร์)
    expect(s.choice).toMatchObject({ kind: 'multiSummon', costBudget: 6 });
    expect((s.choice as { candidates: string[] }).candidates).not.toContain(red);
    const cores = normal(s);
    s = choose(s, { summons: [{ cardId: ara, cores: cores.slice(0, 1) }, { cardId: cr, cores: cores.slice(1, 2) }] } as never);
    s = resolve(s);
    expect(s.players.p1.field).toEqual(expect.arrayContaining([ara, cr]));
    expect(s.players.p1.hand.length).toBe(hand);
  });

  it('ครูเซดัส [รวมร่าง] Lv2: ถูกทำลายโดยคู่แข่ง ส่งคอร์ 2 เม็ดของสปิริตคู่แข่ง 1 ตัว · สูญสลาย = ไลฟ์คู่แข่ง 1 เม็ด', () => {
    let s = setup();
    const c = put(s, 'p1', CRUSADUS, 3);
    imagineOn(s, c, 'right', 'เทพมารมังกรร้าย');
    const foe = put(s, 'p2', DARIU, 2);
    const life = s.players.p2.life.length;
    oppQueue(s, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }]);
    s = resolve(run(s), [c, foe]);
    expect(s.players.p2.field).not.toContain(foe);
    expect(s.players.p2.life.length).toBe(life - 1);
  });
});

// ---------------------------------------------------------------- เขียว
const ROADB = no('โรดบาซิลี');
const HILLS = no('ฮิลส์บีเทิล');
const BARBARI = no('นินจาไฮคาระ บาร์บาริฮอปเปอร์');
const WILLIE = no('วิลลี่-โคโยตี้');
const OSEIBO = no('ราชาผึ้งสีคราม โอเซโบ-เอ');
const WATARI = no('วิหคลำดับที่สิบ วาตาริอัลบา');
const ERASER = no('วิหคเร่งความเร็วลำดับที่สิบ แอร์อีเรเซอร์');
const GALEGREEN = no('นักรบเร่งความเร็ว เกล-กรีน');
const RURIMON = no('มนุษย์ผึ้ง รุริมอน-บี');

describe('BS28 เขียว', () => {
  it('โรดบาซิลี: Quick ได้เฉพาะตอนอยู่นอกมือ และในแอทแท็คสเต็ปเท่านั้น', () => {
    let s = setup();
    const inHand = card(s, 'p1', ROADB, 'hand');
    const out = outside(s, 'p1', ROADB);
    expect(quickAbility(s, db, out)).toBeUndefined(); // เมนสเต็ป
    s.phase = 'attack';
    expect(quickAbility(s, db, out)).toBeDefined();
    expect(quickAbility(s, db, inHand)).toBeUndefined();
  });

  it('ฮิลส์บีเทิล: เมื่อถูกอัญเชิญ อัญเชิญการ์ดสปิริตสีเขียวที่มี Accel นอกมือไม่จ่ายคอสต์ · เมื่อเป็นเช่นนั้น คอร์วอยด์ 2 เม็ด', () => {
    let s = setup();
    const ru = outside(s, 'p1', RURIMON);
    outside(s, 'p1', SPINO); // สีแดง = เลือกไม่ได้
    const h = card(s, 'p1', HILLS, 'hand');
    s = resolve(summon(s, h), [ru, h]);
    expect(s.players.p1.field).toContain(ru);
    const cores = s.cards[h]!.cores.length + s.cards[ru]!.cores.length;
    expect(cores).toBe(1 + 1 + 2);
  });

  it('บาร์บาริฮอปเปอร์ Accel: ในเทิร์นนี้ สปิริตที่เลือกโจมตีแล้วทำลายเฉพาะผู้ป้องกันจากการเทียบ BP = ไลฟ์คู่แข่ง 1 เม็ดลงแทรช', () => {
    let s = setup();
    const atk = put(s, 'p1', vanilla(5), 3);
    const blocker = put(s, 'p2', DARIU, 1);
    s = resolve(accel(s, card(s, 'p1', BARBARI, 'hand')), [atk]);
    s = attack(s, atk);
    s = passFlashes(s);
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: blocker } as Action);
    const life = s.players.p2.life.length;
    const trash = s.players.p2.trashCores.length;
    s = finishBattle(s);
    expect(s.players.p2.field).not.toContain(blocker);
    expect(s.players.p2.life.length).toBe(life - 1);
    expect(s.players.p2.trashCores.length).toBe(trash + 1);
  });

  it('วิลลี่-โคโยตี้ Lv2: หลังจากเอฟเฟกต์ Accel ของเราทำงาน ฟื้นสภาพสปิริตนี้', () => {
    let s = setup();
    const w = put(s, 'p1', WILLIE, 2);
    s.cards[w]!.state = 'exhausted';
    s = resolve(accel(s, card(s, 'p1', KINO, 'hand')));
    expect(s.cards[w]!.state).toBe('refresh');
  });

  it('โอเซโบ-เอ: เมื่อถูกอัญเชิญ เลือกนำสปิริตคู่แข่งที่เสื่อมสภาพ 3 ตัวกลับขึ้นมือ', () => {
    let s = setup();
    const foes = [put(s, 'p2', DARIU, 1), put(s, 'p2', DARIU, 1), put(s, 'p2', DARIU, 1), put(s, 'p2', DARIU, 1)];
    // ตัวที่ฟื้นสภาพอยู่ = ตัวแรกบนสนาม (เลือกหลายตัวเรียงตามสนาม: ถ้าไม่กรองเสื่อมสภาพจะโดนก่อน)
    for (const f of foes.slice(1)) s.cards[f]!.state = 'exhausted';
    s.players.p1.reserve.push(...Array.from({ length: 6 }, (_, i) => {
      const id = `t28-core-os${i}`;
      s.cores[id] = { id, owner: 'p1', isSoul: false };
      return id;
    }));
    s = resolve(summon(s, card(s, 'p1', OSEIBO, 'hand')), foes, 'นำสปิริตของคู่แข่ง');
    expect(s.players.p2.field).toEqual([foes[0]]);
  });

  it('วาตาริอัลบา: เมื่อถูกอัญเชิญ คอร์วอยด์ 3 เม็ด · ระหว่าง Seal อีก 2 เม็ด', () => {
    for (const sealed of [false, true]) {
      let s = setup();
      if (sealed) seal(s, 'p1');
      s.players.p1.reserve.push(...Array.from({ length: 8 }, (_, i) => {
        const id = `t28-core-wa${i}`;
        s.cores[id] = { id, owner: 'p1', isSoul: false };
        return id;
      }));
      const w = card(s, 'p1', WATARI, 'hand');
      s = resolve(summon(s, w));
      expect(s.cards[w]!.cores).toHaveLength(1 + 3 + (sealed ? 2 : 0));
    }
  });

  it('เกล-กรีน: เมื่อถูกอัญเชิญ คอร์วอยด์ 1 เม็ดต่อ "นักรบเร่งความเร็ว" ชื่อต่างกัน', () => {
    let s = setup();
    put(s, 'p1', REVOL_RED, 1);
    put(s, 'p1', REVOL_RED, 1);
    const g = card(s, 'p1', GALEGREEN, 'hand');
    s = resolve(summon(s, g));
    expect(s.cards[g]!.cores).toHaveLength(1 + 2); // ริโวล-เรด + เกล-กรีน (ตัวเอง)
  });

  it('แอร์อีเรเซอร์ (ในมือ): แอทแท็คสเต็ปของเรา คู่แข่งใช้เมจิค → ใช้ Accel ก่อนเอฟเฟกต์ทำงาน = เมจิคนั้นไร้ผล แล้วการ์ดไปนอกมือ', () => {
    let s = setup();
    const e = card(s, 'p1', ERASER, 'hand');
    const atk = put(s, 'p1', DARIU, 1);
    const magic = card(s, 'p2', no('ชาโดว์อีลิกเซอร์'), 'hand');
    s.players.p2.reserve.push(...Array.from({ length: 6 }, (_, i) => {
      const id = `t28-core-ae${i}`;
      s.cores[id] = { id, owner: 'p2', isSoul: false };
      return id;
    }));
    while (s.players.p2.life.length > 3) s.players.p2.trashCores.push(s.players.p2.life.pop()!);
    s = attack(s, atk);
    expect(s.battle?.flash?.priority).toBe('p2');
    const cost = payableCost(s, db, 'p2', db.get(s.cards[magic]!.cardNo));
    s = act(s, { type: 'useMagic', player: 'p2', cardId: magic, payment: normal(s, 'p2').slice(0, cost), timing: 'flash' });
    s = option(s, 'ใช้ Accel');
    expect(s.choice?.kind).toBe('payCost');
    s = choose(s, { pay: normal(s).slice(0, (s.choice as { cost: number }).cost) } as never);
    s = resolve(s);
    expect(s.players.p2.life).toHaveLength(3);
    expect(shown(s, e)).toBe(true);
  });

  it('เทพมารด้วง [ซ้าย]: ในเทิร์นนี้ ระหว่างที่สปิริตรวมร่างของเราโจมตี คู่แข่งสั่งใช้เบิร์สไม่ได้ (สปิริตธรรมดาโจมตี = ได้)', () => {
    let s = setup();
    const host = put(s, 'p1', TURBOREX, 1);
    imagineOn(s, host, 'left', 'เทพมารด้วง');
    const plain = put(s, 'p1', DARIU, 1);
    s = resolve(attack(s, host));
    expect(burstBlocked(s, db, 'p2')).toBe(true);
    s = finishBattle(s);
    s = resolve(act(s, { type: 'declareAttack', player: 'p1', attackerId: plain }));
    expect(burstBlocked(s, db, 'p2')).toBe(false);
  });
});

const PENTAN = no('เรซซิ่งเพนตัน');
const NIIRA = no('วานรเพลิงลำดับที่เก้า นีลา');
const SUSHENA = no('วานรวารีลำดับที่ห้า สุเชนา');
const BLUEBERRY = no('ฟรุตเซล บลูบลูเบอร์รี่');
const ROSETTE = no('ภูตแห่งรสเลิศ โรเซตต์');
const ANGADA = no('เจ้าชายวานรลำดับที่เจ็ด อังคทะ');
const ONKOT = no('นักพรตวานร อองคอต');
const AMANDINE = no('ภูตแห่งรสเลิศ อามันดีน');
const PAPAYAN = no('ฟรุตเซล ปาปายัน');
const SUGRIVA = no('ราชาวานรลำดับที่หนึ่ง สุครีพ');
const HANUMARIN = no('สิบสองจักรพรรดิเทพแห่งปีวอก ฮะนุมาริน');
const SHALABA = no('วานรขาว ชาราบะ');
const MAGIC = no('โซลดรอว์');

/** p1 ทำให้ p2 เสียไลฟ์ด้วยเอฟเฟกต์ */
const p1Drains = (s: GameState, src: string, n = 1) => {
  queue(s, 'p1', src, [{ do: 'opponentLifeToReserve', count: n }]);
  return run(s);
};
const destroyStep = (): Step => ({ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } });
const outsideCard = (s: GameState, player: PlayerId, cardNo: string) => {
  const id = card(s, player, cardNo, 'hand');
  s.shownCards = [...(s.shownCards ?? []), id];
  return id;
};

describe('BS37 เหลือง', () => {
  it('เรซซิ่งเพนตัน (นอกมือ): ไลฟ์จะลดโดยเอฟเฟกต์ของคู่แข่ง → ทิ้งการ์ดนี้แทนได้ · ไม่ใช้ = เสียไลฟ์ · การโจมตีไม่ถาม', () => {
    let s = setup();
    const src = put(s, 'p1', DARIU, 1);
    const pen = outsideCard(s, 'p2', PENTAN);
    const life = s.players.p2.life.length;
    s = p1Drains(s, src);
    s = option(s, 'ทิ้ง เรซซิ่งเพนตัน');
    expect(s.players.p2.life).toHaveLength(life);
    expect(s.players.p2.trashCards).toContain(pen);
    expect(shown(s, pen)).toBe(false);
    // ไม่มีการ์ดนอกมือแล้ว = เสียไลฟ์ตรง ๆ
    s = p1Drains(s, src);
    expect(s.choice).toBeNull();
    expect(s.players.p2.life).toHaveLength(life - 1);
    // ไม่ใช้
    const pen2 = outsideCard(s, 'p2', PENTAN);
    s = option(p1Drains(s, src), 'ไม่ใช้');
    expect(s.players.p2.life).toHaveLength(life - 2);
    expect(shown(s, pen2)).toBe(true);
    // การโจมตีเข้าไลฟ์ = ไม่ใช่เอฟเฟกต์ ไม่ถาม
    s = attack(s, src);
    s = finishBattle(s);
    expect(s.players.p2.life).toHaveLength(life - 3);
    expect(shown(s, pen2)).toBe(true);
  });

  it('เรซซิ่งเพนตัน Accel: ในเทิร์นนี้เจ็มของสปิริตคู่แข่ง 1 ตัวเป็น 0', () => {
    let s = setup();
    put(s, 'p1', DARIU, 1);
    const foe = put(s, 'p2', DARIU, 1);
    const pen = card(s, 'p1', PENTAN, 'hand');
    expect(fieldSymbols(s, db, 'p2').red).toBe(1);
    s = resolve(accel(s, pen), [foe]);
    expect(fieldSymbols(s, db, 'p2').red ?? 0).toBe(0);
    expect(shown(s, pen)).toBe(true);
  });

  it('นีลา Accel: การต่อสู้นี้ตัวที่ BP สูงกว่าถูกทำลายแทน', () => {
    let s = setup();
    const atk = put(s, 'p1', DARIU, 1); // 3000
    const big = put(s, 'p2', DARIU, 5); // 8000
    const n = card(s, 'p1', NIIRA, 'hand');
    s = passFlashes(attack(s, atk));
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: big });
    if (s.battle?.flash?.priority === 'p2') s = act(s, { type: 'passFlash', player: 'p2' });
    s = resolve(accel(s, n));
    s = finishBattle(s);
    expect(s.players.p1.field).toContain(atk);
    expect(s.players.p2.field).not.toContain(big);
  });

  it('นีลา Accel: BP เท่ากัน = ทั้งสองฝ่ายถูกทำลาย · ไม่ใช้ = BP ต่ำแพ้ตามปกติ', () => {
    let s = setup();
    const atk = put(s, 'p1', DARIU, 1);
    const same = put(s, 'p2', DARIU, 1);
    const n = card(s, 'p1', NIIRA, 'hand');
    s = passFlashes(attack(s, atk));
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: same });
    if (s.battle?.flash?.priority === 'p2') s = act(s, { type: 'passFlash', player: 'p2' });
    s = finishBattle(resolve(accel(s, n)));
    expect(s.players.p1.field).not.toContain(atk);
    expect(s.players.p2.field).not.toContain(same);
    // ไม่ใช้ Accel
    let t = setup();
    const a2 = put(t, 'p1', DARIU, 1);
    const b2 = put(t, 'p2', DARIU, 5);
    t = passFlashes(attack(t, a2));
    t = finishBattle(act(t, { type: 'declareBlock', player: 'p2', blockerId: b2 }));
    expect(t.players.p1.field).not.toContain(a2);
    expect(t.players.p2.field).toContain(b2);
  });

  it('นีลา Lv2: เมื่อโจมตี ในเทิร์นนี้สปิริตคู่แข่ง BP-5000 กลายเป็น BP0 = ทำลาย', () => {
    let s = setup();
    const n = put(s, 'p1', NIIRA, 2);
    const foe = put(s, 'p2', DARIU, 1); // 3000
    s = resolve(attack(s, n), [foe]);
    expect(s.players.p2.field).not.toContain(foe);
  });

  it('สุเชนา: เปิด 4 ใบ นำสปิริต [สัตว์มายา] หรือที่มี Accel 1 ใบขึ้นมือ ที่เหลือทิ้ง', () => {
    let s = setup();
    const ac = card(s, 'p1', SPINO, 'deck');
    const maya = card(s, 'p1', SHALABA, 'deck');
    const g = card(s, 'p1', SUSHENA, 'hand');
    const trash = s.players.p1.trashCards.length;
    s = resolve(summon(s, g), [ac], 'เปิด');
    expect(s.players.p1.hand).toContain(ac);
    expect(s.players.p1.hand).not.toContain(maya);
    expect(s.players.p1.trashCards.length).toBe(trash + 3);
  });

  it('บลูบลูเบอร์รี่ Lv2: Mealtiply ไม่ได้อัญเชิญ → ให้ทำงานอีก 1 ครั้ง (พลาดอีกไม่ถามซ้ำ)', () => {
    let s = setup();
    const b = card(s, 'p1', BLUEBERRY, 'hand');
    const trash = s.players.p1.trashCards.length;
    s = summon(s, b, 2);
    s = option(s, 'Mealtiply');
    // เปิดมุฉะดาริว 2 ใบ (ไม่ใช่ [แปรรูป]) = พลาด
    expect(s.players.p1.trashCards.length).toBe(trash + 2);
    s = option(s, 'ให้ Mealtiply');
    // Mealtiply ที่ทำงานซ้ำถาม "สามารถเปิด" ของตัวเองอีกครั้ง
    s = option(s, 'Mealtiply');
    expect(s.players.p1.trashCards.length).toBe(trash + 4);
    expect(s.choice).toBeNull();
  });

  it('บลูบลูเบอร์รี่ Lv1: ไม่มีเอฟเฟกต์ทำซ้ำ', () => {
    let s = setup();
    const b = card(s, 'p1', BLUEBERRY, 'hand');
    s = option(summon(s, b, 1), 'Mealtiply');
    expect(s.choice).toBeNull();
  });

  it('บลูบลูเบอร์รี่: Mealtiply อัญเชิญได้ = ไม่ทำซ้ำ', () => {
    let s = setup();
    card(s, 'p1', BLUEBERRY, 'deck');
    const b = card(s, 'p1', BLUEBERRY, 'hand');
    s = option(summon(s, b, 2), 'Mealtiply');
    s = resolve(s);
    expect(s.players.p1.field.filter((id) => s.cards[id]!.cardNo === BLUEBERRY)).toHaveLength(2);
    expect(s.choice).toBeNull();
  });

  it('โรเซตต์: แอทแท็คสเต็ป หลังจาก Accel ของเราทำงาน = จั่ว 1 (เมนสเต็ปไม่จั่ว)', () => {
    let s = setup();
    put(s, 'p1', ROSETTE, 1);
    const atk = put(s, 'p1', DARIU, 1);
    const sp1 = card(s, 'p1', SPINO, 'hand');
    const sp2 = card(s, 'p1', SPINO, 'hand');
    let hand = s.players.p1.hand.length;
    s = resolve(accel(s, sp1));
    expect(s.players.p1.hand.length).toBe(hand);
    s = attack(s, atk);
    if (s.battle?.flash?.priority === 'p2') s = act(s, { type: 'passFlash', player: 'p2' });
    hand = s.players.p1.hand.length;
    s = resolve(accel(s, sp2));
    expect(s.players.p1.hand.length).toBe(hand + 1);
  });

  it('โรเซตต์ Lv2: ถูกทำลายโดยคู่แข่ง = จั่ว 1 และคงอยู่บนสนามในรูปแบบเดิม', () => {
    let s = setup();
    const r = put(s, 'p1', ROSETTE, 2);
    s.cards[r]!.state = 'exhausted';
    const src = put(s, 'p2', DARIU, 1);
    const hand = s.players.p1.hand.length;
    queue(s, 'p2', src, [destroyStep()]);
    s = resolve(run(s), [r]);
    expect(s.players.p1.field).toContain(r);
    expect(s.cards[r]!.state).toBe('exhausted');
    expect(s.players.p1.hand.length).toBe(hand + 1);
    expect(s.players.p1.trashCards).not.toContain(r);
  });

  it('โรเซตต์ Lv2: โจมตีอยู่แล้วถูกทำลายโดยคู่แข่งในช่วง Flash = คงอยู่และโจมตีต่อ (ルールマニュアル 待機状態 · ผู้เล่นรายงาน 86.9.1)', () => {
    let s = setup();
    const r = put(s, 'p1', ROSETTE, 2);
    const src = put(s, 'p2', DARIU, 1);
    s = attack(s, r);
    expect(s.battle?.attackerId).toBe(r);
    queue(s, 'p2', src, [destroyStep()]);
    // ไม่ใช่เมนสเต็ป: action ใดก็ได้ที่ทำให้คิวทำงาน (งานค้างท้าย applyAction) = ผ่าน Flash
    s = resolve(act(s, { type: 'passFlash', player: s.battle!.flash!.priority }), [r]);
    expect(s.players.p1.field).toContain(r);
    expect(s.battle?.attackerId).toBe(r);
    expect(s.battle?.left ?? []).not.toContain(r);
    const life = s.players.p2.life.length;
    for (let i = 0; i < 10 && s.battle; i++) {
      if (s.choice) s = choose(s, null);
      else if (s.battle.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
      else if (s.battle.step === 'declareBlock') s = act(s, { type: 'noBlock', player: 'p2' });
      else break;
    }
    expect(s.players.p2.life.length).toBeLessThan(life);
  });

  it('อังคทะ: สปิริตที่มีคำว่า "วานร"/"วอก" ถูกทำลายโดยเอฟเฟกต์ของคู่แข่ง = คงอยู่ในรูปแบบเสื่อมสภาพได้ · ชื่ออื่นไม่ได้', () => {
    let s = setup();
    put(s, 'p1', ANGADA, 1);
    const monkey = put(s, 'p1', SHALABA, 1);
    const other = put(s, 'p1', DARIU, 1);
    const src = put(s, 'p2', DARIU, 1);
    queue(s, 'p2', src, [destroyStep()]);
    s = run(s);
    s = choose(s, monkey);
    s = option(s, 'วานรขาว ชาราบะ คงอยู่');
    expect(s.players.p1.field).toContain(monkey);
    expect(s.cards[monkey]!.state).toBe('exhausted');
    queue(s, 'p2', src, [destroyStep()]);
    s = choose(run(s), other);
    expect(s.choice).toBeNull();
    expect(s.players.p1.field).not.toContain(other);
  });

  it('อองคอต Accel: ในเทิร์นนี้สปิริตสีเหลืองทั้งหมดของเราได้รับเจ็มสีเหลือง +1', () => {
    let s = setup();
    put(s, 'p1', SHALABA, 1);
    put(s, 'p1', DARIU, 1);
    for (let i = 0; i < 4; i++) put(s, 'p1', SHALABA, 1);
    const o = card(s, 'p1', ONKOT, 'hand');
    const before = fieldSymbols(s, db, 'p1').yellow ?? 0;
    s = resolve(accel(s, o));
    expect(fieldSymbols(s, db, 'p1').yellow).toBe(before + 5);
    expect(fieldSymbols(s, db, 'p1').red).toBe(1);
  });

  it('อามันดีน Accel: BP-4000 กลายเป็น BP0 = ทำลาย + จั่ว 1 · ไม่เป็น 0 = ไม่จั่ว', () => {
    let s = setup();
    put(s, 'p1', DARIU, 1);
    const small = put(s, 'p2', DARIU, 1); // 3000
    const big = put(s, 'p2', DARIU, 5); // 8000
    const a1 = card(s, 'p1', AMANDINE, 'hand');
    const a2 = card(s, 'p1', AMANDINE, 'hand');
    let hand = s.players.p1.hand.length;
    s = resolve(accel(s, a1), [small]);
    expect(s.players.p2.field).not.toContain(small);
    expect(s.players.p1.hand.length).toBe(hand + 1); // การ์ดนอกมือยังอยู่ใน hand + จั่ว 1
    hand = s.players.p1.hand.length;
    s = resolve(accel(s, a2), [big]);
    expect(s.players.p2.field).toContain(big);
    expect(s.players.p1.hand.length).toBe(hand);
    expect(s.players.p1.deck.length).toBeGreaterThan(0);
  });

  it('ปาปายัน: แอทแท็คสเต็ปของเรา สปิริต [แปรรูป] ถูกป้องกัน → เปิดใบบนสุดเด็คคู่แข่ง เป็นสปิริต = ไม่ถูกป้องกัน ไม่เทียบ BP', () => {
    let s = setup();
    const p = put(s, 'p1', PAPAYAN, 1); // 3000
    const big = put(s, 'p2', DARIU, 5);
    const top = s.players.p2.deck[0]!;
    const life = s.players.p2.life.length;
    s = passFlashes(attack(s, p));
    s = finishBattle(act(s, { type: 'declareBlock', player: 'p2', blockerId: big }));
    expect(s.players.p1.field).toContain(p);
    expect(s.players.p2.field).toContain(big);
    expect(s.players.p2.life).toHaveLength(life - 1);
    expect(s.players.p2.deck.at(-1)).toBe(top);
  });

  it('ปาปายัน: ใบที่เปิดไม่ใช่สปิริต = เทียบ BP ตามปกติ', () => {
    let s = setup();
    const p = put(s, 'p1', PAPAYAN, 1);
    const big = put(s, 'p2', DARIU, 5);
    const m = card(s, 'p2', MAGIC, 'deck');
    s = passFlashes(attack(s, p));
    s = finishBattle(act(s, { type: 'declareBlock', player: 'p2', blockerId: big }));
    expect(s.players.p1.field).not.toContain(p);
    expect(s.players.p2.deck.at(-1)).toBe(m);
  });

  it('สุครีพ Accel: ในเทิร์นนี้สปิริต [สัตว์มายา] ของเราถูกทำลายโดยคู่แข่ง (เอฟเฟกต์ / เทียบ BP) = คงอยู่ในรูปแบบฟื้นสภาพ', () => {
    let s = setup();
    put(s, 'p1', DARIU, 1);
    const monkey = put(s, 'p1', SHALABA, 1);
    const plain = put(s, 'p1', DARIU, 1);
    const big = put(s, 'p2', DARIU, 5);
    const g = card(s, 'p1', SUGRIVA, 'hand');
    s = resolve(accel(s, g));
    queue(s, 'p2', big, [destroyStep()]);
    s = choose(run(s), monkey);
    s = option(s, 'วานรขาว ชาราบะ คงอยู่');
    expect(s.players.p1.field).toContain(monkey);
    expect(s.cards[monkey]!.state).toBe('refresh');
    // "ไม่ใช้" = ถูกทำลาย
    const monkey2 = put(s, 'p1', SHALABA, 1);
    queue(s, 'p2', big, [destroyStep()]);
    s = option(choose(run(s), monkey2), 'ไม่ใช้');
    expect(s.players.p1.field).not.toContain(monkey2);
    // เทียบ BP แพ้ = ถาม → คงอยู่ (ฟื้นสภาพ)
    s = passFlashes(attack(s, monkey));
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: big });
    for (let i = 0; i < 6 && s.battle?.flash && !s.choice; i++) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    s = option(s, 'วานรขาว ชาราบะ คงอยู่');
    s = finishBattle(s);
    expect(s.players.p1.field).toContain(monkey);
    expect(s.cards[monkey]!.state).toBe('refresh');
    expect(s.players.p1.field).toContain(plain);
  });

  it('สุครีพ Lv2 ระหว่าง Seal: เมื่อโจมตี นำคอร์วอยด์วางที่ไลฟ์ → ฟื้นสภาพ (เทิร์นละ 1 ครั้ง) · ไม่ Seal = ไม่ถาม', () => {
    let s = setup();
    const g = put(s, 'p1', SUGRIVA, 2);
    seal(s, 'p1');
    const life = s.players.p1.life.length;
    s = attack(s, g);
    s = option(s, 'นำคอร์ 1 เม็ดจากวอยด์');
    expect(s.players.p1.life).toHaveLength(life + 1);
    expect(s.cards[g]!.state).toBe('refresh');
    s = finishBattle(s);
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: g });
    expect(s.choice).toBeNull();
    // ไม่ Seal
    let t = setup();
    const g2 = put(t, 'p1', SUGRIVA, 2);
    t = attack(t, g2);
    expect(t.choice).toBeNull();
  });

  it('เทพมารวานร [ขวา]: เมื่อโจมตี นำสปิริตสีเขียว/เหลือง/ฟ้าที่มี Accel ในแทรชขึ้นมือ (สีแดงไม่ได้)', () => {
    let s = setup();
    const host = put(s, 'p1', SUGRIVA, 1);
    imagineOn(s, host, 'right', 'เทพมารวานร');
    const red = card(s, 'p1', SPINO, 'trashCards');
    const y = card(s, 'p1', PENTAN, 'trashCards');
    s = resolve(attack(s, host), [red, y]);
    expect(s.players.p1.hand).toContain(y);
    expect(s.players.p1.hand).not.toContain(red);
  });

  it('ฮะนุมาริน: แอทแท็คสเต็ป ใช้ Accel ในมือโดยไม่จ่ายคอสต์ แล้วอัญเชิญการ์ดนั้นแทนการวางนอกมือ · เมนสเต็ปไม่ได้', () => {
    let s = setup();
    put(s, 'p1', HANUMARIN, 1);
    const atk = put(s, 'p1', DARIU, 1);
    const sp = card(s, 'p1', SPINO, 'hand');
    expect(() => act(s, { type: 'accel', player: 'p1', cardId: sp, payment: [], free: true })).toThrow();
    s = attack(s, atk);
    if (s.battle?.flash?.priority === 'p2') s = act(s, { type: 'passFlash', player: 'p2' });
    const bp = currentBp(s, db, atk);
    const before = s;
    s = act(s, { type: 'accel', player: 'p1', cardId: sp, payment: [], free: true });
    s = resolve(s, [], 'อัญเชิญ');
    expect(currentBp(s, db, atk)).toBe(bp + 5000);
    expect(s.players.p1.field).toContain(sp);
    expect(s.players.p1.hand).not.toContain(sp);
    expect(shown(s, sp)).toBe(false);
    // "สามารถอัญเชิญ…แทนการไปวางนอกมือได้" = เลือกไม่อัญเชิญได้ (ผู้เล่นแจ้ง 86.8.3) → วางนอกมือ
    let t = act(before, { type: 'accel', player: 'p1', cardId: sp, payment: [], free: true });
    t = resolve(t, [], 'ไม่อัญเชิญ');
    expect(t.players.p1.field).not.toContain(sp);
    expect(shown(t, sp)).toBe(true);
  });

  it('ฮะนุมาริน Lv3 ระหว่าง Seal: แอทแท็คสเต็ปของเรา ระหว่างที่ [จักรพรรดิเทพ]/[สิบมงกุฎ] โจมตี สปิริต Lv1/Lv2 ของคู่แข่งป้องกันไม่ได้', () => {
    let s = setup();
    const h = put(s, 'p1', HANUMARIN, 3);
    const low = put(s, 'p2', DARIU, 1);
    const high = put(s, 'p2', DARIU, 5);
    seal(s, 'p1');
    s = resolve(attack(s, h));
    s = passFlashes(s);
    const bl = blockersFor(s, db, 'p2');
    expect(bl).toContain(high);
    expect(bl).not.toContain(low);
    // ไม่ Seal = ป้องกันได้
    let t = setup();
    const h2 = put(t, 'p1', HANUMARIN, 3);
    const low2 = put(t, 'p2', DARIU, 1);
    t = passFlashes(resolve(attack(t, h2)));
    expect(blockersFor(t, db, 'p2')).toContain(low2);
  });
});

describe('กลอเรียส-ชีพ + อิมาจินเบรฟ (ผู้เล่นรายงาน 86.9.1: รวมร่างกับเทพมารโขกหัวแล้วโจมตีไม่ได้ Seal)', () => {
  for (const side of ['right', 'left'] as const) {
    it(`มีโซลคอร์บนกลอเรียส-ชีพ + เทพมารโขกหัว [รวมร่าง${side === 'right' ? 'ขวา' : 'ซ้าย'}] โจมตี = ถาม Seal`, () => {
      let s = setup();
      const sheep = put(s, 'p1', SHEEP, 3, true);
      imagineOn(s, sheep, side, 'เทพมารโขกหัว');
      s = attack(s, sheep);
      let sawSeal = false;
      for (let i = 0; i < 8 && s.choice; i++) {
        const c = s.choice;
        if (c.kind === 'option' && c.options.some((o) => o.startsWith('Seal'))) {
          sawSeal = true;
          s = option(s, 'Seal');
        } else if (c.kind === 'option') s = choose(s, Math.max(0, c.options.findIndex((o) => o.startsWith('ไม่'))));
        else s = choose(s, null);
      }
      expect(sawSeal).toBe(true);
      expect(s.players.p1.life.some((c) => s.cores[c]!.isSoul)).toBe(true);
    });
  }
});
