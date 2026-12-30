/** ชุด SD16 (Structure Deck ภาค Sword Eyes) · เทสต์ตาม Q&A ทางการอ้างเลข Q ในชื่อเทสต์ */
import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import type { Step } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src';
import { baseCost, blockersFor, braveFits, burstBlocked, canAttackWith, cardColors, cardFamilies, cardLevel, effectBlocked, effectsNegated, fieldCost, braveRoom, forcedAttackers, currentBp, fieldSymbols, payableCost } from '../src/rules';
void [cardColors, cardFamilies, forcedAttackers, fieldSymbols, burstBlocked, braveRoom];

const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const DARIU = no('มุฉะดาริว'); // สีแดง คอสต์ 1 BP 3000 (Core 1/3/5) ไม่มีเอฟเฟกต์

function setup(date?: number): GameState {
  const deck = Array<string>(40).fill(DARIU);
  return createGame({
    db,
    decks: { p1: deck, p2: deck },
    seed: 1,
    firstPlayer: 'p1',
    shuffleDecks: false,
    config: { initialReserve: 14, firstPlayerSkipsAttackStep: false, ...(date ? { date } : {}) },
  }).state;
}

let seq = 0;
function put(s: GameState, player: PlayerId, cardNo: string, cores: number, state: 'refresh' | 'exhausted' = 'refresh'): string {
  const id = `sd16-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `sd16-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: false };
    return coreId;
  });
  s.cards[id] = { id, cardNo, owner: player, state, cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function card(s: GameState, player: PlayerId, cardNo: string, zone: 'hand' | 'trashCards'): string {
  const id = `sd16-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player][zone].push(id);
  return id;
}
/** เบรฟรวมร่างกับ host */
function brave(s: GameState, host: string, cardNo: string): string {
  const id = `sd16-card-${++seq}`;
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
    else if (c.kind === 'distribute') {
      let left = c.total;
      const alloc: Record<string, number> = {};
      for (const id of c.candidates) {
        const n = Math.min(left, c.caps[id] ?? 0);
        if (n > 0) alloc[id] = n;
        left -= n;
      }
      s = choose(s, { alloc } as never);
    }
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


const summon = (s: GameState, id: string, opts: { soul?: boolean; place?: number } = {}) => {
  const p = s.players.p1;
  const soul = p.reserve.find((c) => s.cores[c]!.isSoul);
  const normal = p.reserve.filter((c) => c !== soul);
  const n = payableCost(s, db, 'p1', db.get(s.cards[id]!.cardNo), baseCost(s, db, id));
  const from = opts.soul && soul ? [soul, ...normal] : normal;
  return act(s, { type: 'summon', player: 'p1', cardId: id, payment: from.slice(0, n), placement: from.slice(n, n + (opts.place ?? 1)) });
};
/** ย้ายโซลคอร์จากรีเสิร์ฟไปไลฟ์ (อยู่ระหว่าง Seal) */
function seal(s: GameState, player: PlayerId): GameState {
  const p = s.players[player];
  const soul = p.reserve.find((c) => s.cores[c]!.isSoul)!;
  p.reserve = p.reserve.filter((c) => c !== soul);
  p.life.unshift(soul);
  return s;
}
/** ย้ายโซลคอร์จากรีเสิร์ฟไปบนการ์ด */
function soulOn(s: GameState, id: string): void {
  const p = s.players[s.cards[id]!.owner];
  const soul = p.reserve.find((c) => s.cores[c]!.isSoul)!;
  p.reserve = p.reserve.filter((c) => c !== soul);
  s.cards[id]!.cores.push(soul);
}
const bpOf = (s: GameState, id: string) => currentBp(s, db, id);
/** การ์ดคนละชื่อในเกม ไม่มีเอฟเฟกต์ คอสต์ที่ต้องการ */
const vanilla = (cost: number, color?: string) => db.all().find((c) => c.type === 'spirit' && c.cost === cost && c.effects.length === 0 && (!color || c.colors.includes(color as never)))!.cardNo;
const PURPLE = vanilla(3, 'purple'); // ยักษ์แดง บาคุโชว (เจ็มม่วง = เงื่อนไข Rush)
const RUSHER = no('อัลโลแคนนอนซอรัส'); // แดง คอสต์ 3 Lv1 BP 3000 มี Rush ที่ Lv1
const CHARGER = no('ผู้ใช้ดาบดาวตก ดามัสกัส'); // Charge ทุกเลเวล
const LATE_CHARGER = no('นางฟ้าวิสเอล'); // คอสต์ 1 · Charge ที่ Lv2-3 เท่านั้น
const BRAVE = no('ไกมิมัส'); // รวมร่างกับคอสต์ 4+ · BP+3000
const BIG = no('เอลเดอร์มูส'); // เขียว คอสต์ 6 BP 13000 ไม่มีเอฟเฟกต์
const RED2 = db.all().find((c) => c.type === 'spirit' && (c.symbols.red ?? 0) === 2 && c.effects.length <= 3)!.cardNo; // เจ็มแดง 2 เม็ด
const SUMMONER = no('เคมุริเทน'); // มีเอฟเฟกต์ [เมื่อสปิริตนี้ถูกอัญเชิญ]
const set = db.all().filter((c) => c.set === 'SD16');
/** สปิริตไม่มีเอฟเฟกต์ สีเดียว เจ็มสีนั้น 1 เม็ด (เงื่อนไข Rush) */
const plain = (color: string) => db.all().find((c) => c.type === 'spirit' && c.effects.length === 0 && c.colors.length === 1 && c.colors[0] === color && (c.symbols as Record<string, number>)[color] === 1 && !c.cardNo.startsWith('SMP'))!.cardNo;
const GEM = { red: DARIU, purple: plain('purple'), green: plain('green'), white: plain('white'), yellow: plain('yellow'), blue: plain('blue') };
const magicOf = (color: string) => db.all().find((c) => c.type === 'magic' && c.colors.length === 1 && c.colors[0] === color && !c.burst && c.set !== 'SD16')!;
const burstOf = (color: string) => db.all().find((c) => !!c.burst && c.colors.length === 1 && c.colors[0] === color)!;
const NEXUS = no('โวลคานิกแคนยอน');
const NEXUS2 = no('มหาน้ำตกกัดกร่อน');
const B1000 = no('ชิจิโนมุส'); // แดง คอสต์ 1 BP 1000 [มังกรดิน]
const B2000 = no('คีย์ลิซาร์ด'); // ม่วง คอสต์ 1 BP 2000
const B4000 = no('ฮัลพาร์โดนิกซ์'); // แดง คอสต์ 3 BP 4000
const B5000 = no('เนบิวลา ดราก้อน'); // แดง คอสต์ 6 BP 5000 เจ็มแดง 2
const setupP2 = (): GameState => {
  const deck = Array<string>(40).fill(DARIU);
  return createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p2', shuffleDecks: false, config: { initialReserve: 14, firstPlayerSkipsAttackStep: false } }).state;
};
const p2Attack = (s: GameState, id: string, prefer: string[] = []) => settle(act(act(s, { type: 'endMain', player: 'p2' }), { type: 'declareAttack', player: 'p2', attackerId: id }), prefer);
const p1Block = (s: GameState, blocker: string): GameState => {
  let x = s;
  while (x.battle?.step === 'flashBeforeBlock' && x.battle.flash) x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
  return act(x, { type: 'declareBlock', player: 'p1', blockerId: blocker });
};
/** เล่นการต่อสู้จนจบ (blocker = ตัวที่ฝ่ายรับใช้ป้องกัน · ไม่ระบุ = ไม่ป้องกัน) */
const finish = (s: GameState, blocker?: string, prefer: string[] = []): GameState => {
  let x = settle(s, prefer);
  for (let i = 0; i < 8 && x.battle; i++) {
    const def: PlayerId = x.turnPlayer === 'p1' ? 'p2' : 'p1';
    if (x.battle.flash) x = settle(act(x, { type: 'passFlash', player: x.battle.flash.priority }), prefer);
    else if (x.battle.step === 'declareBlock') x = settle(act(x, blocker && x.players[def].field.includes(blocker) ? { type: 'declareBlock', player: def, blockerId: blocker } : { type: 'noBlock', player: def }), prefer);
    else break;
  }
  return settle(x, prefer);
};
const blockWith = (s: GameState, blocker: string): GameState => {
  let x = s;
  while (x.battle?.step === 'flashBeforeBlock' && x.battle.flash) x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
  return act(x, { type: 'declareBlock', player: 'p2', blockerId: blocker });
};
const toP1Flash = (s: GameState): GameState => {
  let x = s;
  while (x.battle?.flash && x.battle.flash.priority !== 'p1') x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
  return x;
};
const flashMagic = (s: GameState, id: string, player: PlayerId = 'p1') => {
  const n = payableCost(s, db, player, db.get(s.cards[id]!.cardNo), baseCost(s, db, id));
  return act(s, { type: 'useMagic', player, cardId: id, payment: s.players[player].reserve.filter((c) => !s.cores[c]!.isSoul).slice(0, n), timing: 'flash' });
};
const mainMagic = (s: GameState, id: string) => {
  const n = payableCost(s, db, 'p1', db.get(s.cards[id]!.cardNo), baseCost(s, db, id));
  return act(s, { type: 'useMagic', player: 'p1', cardId: id, payment: s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul).slice(0, n), timing: 'main' } as never);
};
/** ให้เอฟเฟกต์ของ controller (การ์ดต้นเหตุ src) ทำงานทันที (จังหวะแฟลช = ผ่านแฟลช 1 ครั้ง · เมนสเต็ป = ย้ายคอร์ 0 เม็ด) */
const effect = (s: GameState, controller: PlayerId, src: string, steps: Step[], prefer: string[] = []): GameState => {
  s.queue = [{ controller, sourceId: src, steps, paidWithSoul: false, trashWhenDone: false }];
  if (s.battle?.flash) return settle(act(s, { type: 'passFlash', player: s.battle.flash.priority }), prefer);
  return settle(act(s, { type: 'moveCores', player: s.turnPlayer, moves: [] } as never), prefer);
};
const activate = (s: GameState, cardId: string, source: number) => act(toP1Flash(s), { type: 'activate', player: 'p1', cardId, source });
const quickSummon = (s: GameState, id: string): GameState => {
  const x = toP1Flash(s);
  const res = x.players.p1.reserve.filter((c) => !x.cores[c]!.isSoul);
  const n = payableCost(x, db, 'p1', db.get(x.cards[id]!.cardNo), baseCost(x, db, id));
  return act(x, { type: 'summon', player: 'p1', cardId: id, payment: res.slice(0, n), placement: res.slice(n, n + 1) });
};
const DESTROY_ALL: Step[] = [{ do: 'destroyAllOpponent', filter: { types: ['spirit', 'brave'] } }];
const DESTROY_ONE: Step[] = [{ do: 'destroyChosenOpponent', filter: { types: ['spirit', 'brave'] } }];

describe('ข้อมูลชุด SD16', () => {
  it('มี 9 ใบ และทุกบรรทัดเอฟเฟกต์มีสคริปต์', () => {
    expect(set).toHaveLength(9);
    const missing = set.flatMap((c) => c.effects.map((_, i) => i).filter((i) => !c.abilities.some((a) => a.source === i)).map((i) => `${c.name}#${i}`));
    expect(missing).toEqual([]);
  });
});

describe('SD16', () => {
  it('Q16646: หมู่ทหารยักษ์ [วิญญาณนักรบ] ของเราถูกทำลายโดยคู่แข่ง ทิ้งเด็คคู่แข่ง 2 ใบ (+Charge ทิ้งเด็ค)', () => {
    const run = (charge: boolean) => {
      const s = setup();
      const g = put(s, 'p1', no('หมู่ทหารยักษ์'), 1);
      if (charge) put(s, 'p1', no('ยักษ์หอกหนัก แลนซ์'), 1);
      const src = put(s, 'p2', DARIU, 1);
      const deck = s.players.p2.deck.length;
      const x = effect(s, 'p2', src, [{ do: 'destroyChosenOpponent', filter: {} }], [g]);
      return deck - x.players.p2.deck.length;
    };
    expect([run(false), run(true)]).toEqual([2, 3]);
  });
  it('แลนซ์ Lv2 เน็กซัสสีฟ้าของเราไม่ถูกทำลายโดยเอฟเฟกต์คู่แข่ง · Q24170: ป้อมปราการ เสื่อมสภาพตัวเองให้เน็กซัสฟ้าที่ถูกทำลายคงอยู่', () => {
    const s = setup();
    put(s, 'p1', no('ยักษ์หอกหนัก แลนซ์'), 2);
    const n = put(s, 'p1', no('ป้อมปราการยักษ์เหล็กไหล'), 0);
    const src = put(s, 'p2', DARIU, 1);
    expect(effect(s, 'p2', src, [{ do: 'destroyChosenOpponent', filter: { types: ['nexus'] } }], [n]).players.p1.field).toContain(n);
    const z = setup();
    const f1 = put(z, 'p1', no('ป้อมปราการยักษ์เหล็กไหล'), 0);
    const f2 = put(z, 'p1', no('ป้อมปราการยักษ์เหล็กไหล'), 0);
    const src2 = put(z, 'p2', DARIU, 1);
    let y = effect(z, 'p2', src2, [{ do: 'destroyChosenOpponent', filter: { types: ['nexus'] } }], [f1, f2]);
    for (let i = 0; i < 4 && y.choice; i++) y = y.choice.kind === 'option' ? choose(y, 0) : settle(y, [f2]);
    expect(y.players.p1.field).toEqual(expect.arrayContaining([f1, f2]));
    expect([y.cards[f1]!.state, y.cards[f2]!.state]).toEqual(['exhausted', 'exhausted']);
  });
  it('Q16650: กอร์ดอน Crush · Lv2 สปิริตคอสต์ไม่เกิน 3 ของคู่แข่งโจมตีต้องส่งคอร์รีเสิร์ฟ 1 เม็ดลงแทรช', () => {
    const s = setup();
    const g = put(s, 'p1', no('กอร์ดอนค้อนศึก'), 2);
    put(s, 'p2', DARIU, 1);
    const deck = s.players.p2.deck.length;
    expect(deck - settle(attack(toAttack(s), g)).players.p2.deck.length).toBe(2);
    const z = setupP2();
    put(z, 'p1', no('กอร์ดอนค้อนศึก'), 2);
    const a = put(z, 'p2', DARIU, 1);
    const tr = z.players.p2.trashCores.length;
    const y = p2Attack(z, a);
    expect(y.players.p2.trashCores.length).toBe(tr + 1);
    const w = setupP2();
    put(w, 'p1', no('กอร์ดอนค้อนศึก'), 2);
    const a2 = put(w, 'p2', DARIU, 1);
    w.players.p2.reserve = [];
    expect(canAttackWith(act(w, { type: 'endMain', player: 'p2' }), db, a2)).toBe(false);
  });
  it('เบิร์นฮาร์ด ถูกอัญเชิญ ทำลายคอสต์ไม่เกิน 3 2 ตัว ทิ้งเด็ค 3 ใบต่อตัว', () => {
    const s = setup();
    const c = card(s, 'p1', no('เบิร์นฮาร์ดผู้ใช้มังกรสองหัว'), 'hand');
    const a = put(s, 'p2', DARIU, 1);
    const b = put(s, 'p2', DARIU, 1);
    const deck = s.players.p2.deck.length;
    let x = summon(s, c);
    for (let i = 0; i < 4 && x.choice; i++) x = x.choice.kind === 'multiCard' ? choose(x, { cards: [a, b] } as never) : settle(x, [a, b]);
    expect(x.players.p2.field).toEqual([]);
    expect(deck - x.players.p2.deck.length).toBe(6);
  });
  it('Q16653: โคลวิส ไม่มีเน็กซัสคู่แข่ง = ไม่ทิ้งเด็ค · มี = ทำลายแล้วทิ้ง 7 ใบ · [รวมร่าง] Lv2 แอทแท็คสเต็ปของคู่แข่ง คอสต์ไม่เกิน 4 โจมตีไม่ได้', () => {
    const run = (nexus: boolean) => {
      const s = setup();
      const c = card(s, 'p1', no('โคลวิสผู้ใช้ดาบมาร'), 'hand');
      const n = nexus ? put(s, 'p2', NEXUS, 0) : '';
      const deck = s.players.p2.deck.length;
      let x = summon(s, c);
      for (let i = 0; i < 4 && x.choice; i++) x = x.choice.kind === 'option' ? option(x, 'ทำลายเน็กซัส') : settle(x, [n]);
      return deck - x.players.p2.deck.length;
    };
    expect([run(false), run(true)]).toEqual([0, 7]);
    // Q16654: เด็คคู่แข่งเหลือน้อยกว่า 7 = ทิ้งเท่าที่มี · เด็คหมด = ใช้ไม่ได้ (เน็กซัสไม่ถูกทำลาย)
    const few = (left: number) => {
      const s = setup();
      const c = card(s, 'p1', no('โคลวิสผู้ใช้ดาบมาร'), 'hand');
      const n = put(s, 'p2', NEXUS, 0);
      s.players.p2.deck = s.players.p2.deck.slice(0, left);
      let x = summon(s, c);
      for (let i = 0; i < 4 && x.choice; i++) x = x.choice.kind === 'option' ? option(x, 'ทำลายเน็กซัส') : settle(x, [n]);
      return [x.players.p2.field.includes(n), x.players.p2.deck.length];
    };
    expect([few(3), few(0)]).toEqual([[false, 0], [true, 0]]);
    const z = setupP2();
    const k = put(z, 'p1', no('โคลวิสผู้ใช้ดาบมาร'), 3);
    brave(z, k, no('โหลดเดอร์-อาร์มส์'));
    const low = put(z, 'p2', DARIU, 1);
    const big = put(z, 'p2', BIG, 1);
    const y = act(z, { type: 'endMain', player: 'p2' });
    expect([canAttackWith(y, db, low), canAttackWith(y, db, big)]).toEqual([false, true]);
  });
  it('Q24172: ป้อมปราการ Lv2 [วิญญาณนักรบ] ได้รับ Crush · อเล็กซานเดอร์ โจมตี ทิ้ง 5 ใบ + Lv2 เสื่อมสภาพ [วิญญาณนักรบ] เพื่อฟื้นสภาพ เทิร์นละ 1 ครั้ง', () => {
    const s = setup();
    put(s, 'p1', no('ป้อมปราการยักษ์เหล็กไหล'), 1);
    const al = put(s, 'p1', no('จักรพรรดิยักษ์ อเล็กซานเดอร์ที่ 13'), 2);
    const w = put(s, 'p1', no('หมู่ทหารยักษ์'), 1);
    put(s, 'p2', DARIU, 1, 'exhausted');
    const deck = s.players.p2.deck.length;
    let x = attack(toAttack(s), al);
    for (let i = 0; i < 8 && x.choice; i++) x = x.choice.kind === 'option' && x.choice.options.some((o) => o.startsWith('เสื่อมสภาพสปิริตเผ่า')) ? option(x, 'เสื่อมสภาพสปิริตเผ่า') : settle(x, [w]);
    expect(deck - x.players.p2.deck.length).toBe(5 + 2); // 5 ใบ + Crush ที่ได้รับ (Lv2)
    expect([x.cards[al]!.state, x.cards[w]!.state]).toEqual(['refresh', 'exhausted']);
  });
});
