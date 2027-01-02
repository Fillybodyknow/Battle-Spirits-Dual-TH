/** ชุด BS34 = การ์ดพิมพ์ BS22 (ภาค Sword Eyes ชุดที่ 4) · เทสต์ตาม Q&A ทางการอ้างเลข Q ในชื่อเทสต์ */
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
  const id = `b34-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `b34-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: false };
    return coreId;
  });
  s.cards[id] = { id, cardNo, owner: player, state, cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function card(s: GameState, player: PlayerId, cardNo: string, zone: 'hand' | 'trashCards'): string {
  const id = `b34-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player][zone].push(id);
  return id;
}
/** เบรฟรวมร่างกับ host */
function brave(s: GameState, host: string, cardNo: string): string {
  const id = `b34-card-${++seq}`;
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
const set = db.all().filter((c) => c.set === 'BS34');
/** สปิริตไม่มีเอฟเฟกต์ สีเดียว เจ็มสีนั้น 1 เม็ด (เงื่อนไข Rush) */
const plain = (color: string) => db.all().find((c) => c.type === 'spirit' && c.effects.length === 0 && c.colors.length === 1 && c.colors[0] === color && (c.symbols as Record<string, number>)[color] === 1 && !c.cardNo.startsWith('SMP'))!.cardNo;
const GEM = { red: DARIU, purple: plain('purple'), green: plain('green'), white: plain('white'), yellow: plain('yellow'), blue: plain('blue') };
const magicOf = (color: string) => db.all().find((c) => c.type === 'magic' && c.colors.length === 1 && c.colors[0] === color && !c.burst && c.set !== 'BS34')!;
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

describe('ข้อมูลชุด BS34 (การ์ดพิมพ์ BS22)', () => {
  it('มี 87 ใบ และทุกบรรทัดเอฟเฟกต์มีสคริปต์', () => {
    expect(set).toHaveLength(87);
    const missing = set.flatMap((c) => c.effects.map((_, i) => i).filter((i) => !c.abilities.some((a) => a.source === i)).map((i) => `${c.name}#${i}`));
    // เมสไซอาห์-ดราก้อน บรรทัด 2: กติกาปัจจุบันไม่มีเอฟเฟกต์ให้ทำซ้ำ (Q4332) = ตั้งใจไม่มีผล
    expect(missing).toEqual(['ดาวดาบ เมสไซอาห์-ดราก้อน#1']);
    for (const c of set) if (c.effects.length > 0) expect(c.abilities.length, c.name).toBeGreaterThan(0);
  });
  it('Q4331 / Q4355 / Q4403 / Q20312 / Q22532: เจ็ม 2 เม็ด 5 ใบ · ซอว์-สเนคไม่มีเจ็ม · สวนกุหลาบย้อมชาดมีเจ็มเหลือง 1 แดง 1', () => {
    expect(set.filter((c) => Object.values(c.symbols).some((n) => n === 2)).map((c) => c.cardNo).sort()).toEqual(['BS22-C045', 'BS22-C053', 'BS22-M009', 'BS22-R018', 'BS22-X02']);
    expect(set.filter((c) => c.type !== 'magic' && Object.keys(c.symbols).length === 0).map((c) => c.cardNo)).toEqual(['BS22-C058']);
    expect(db.get(no('สวนกุหลาบย้อมชาด')).symbols).toEqual({ yellow: 1, red: 1 });
    expect(db.get(no('บูล-อาร์มส์')).braveCondition?.bp ?? 0).toBe(0); // Q20329: ผู้รวมร่าง BP+0
  });
});

describe('BS34 แดง', () => {
  it('Q4319: อัลฟาร์ตาเซราทอปส์ Lv2 Rage · Rush เจ็มเขียว BP+1000 ต่อสปิริตเผ่า [มังกรดิน] ของเรา (นับตัวเอง)', () => {
    const run = (green: boolean) => {
      const s = setup();
      if (green) put(s, 'p1', GEM.green, 1);
      put(s, 'p1', B1000, 1); // [มังกรดิน]
      const a = put(s, 'p1', no('อัลฟาร์ตาเซราทอปส์'), 2);
      put(s, 'p2', DARIU, 1);
      return bpOf(settle(attack(toAttack(s), a)), a);
    };
    expect([run(false), run(true)]).toEqual([4000, 6000]);
  });
  it('Q4321 / Q4323 / Q4324: โพรเฟต-ดราก้อน วางแสดงการ์ดสปิริตคอสต์ตั้งแต่ 8 กี่ใบก็ได้ จั่วใบละ 1 (ไม่เกินจำนวนเด็ค) · การ์ดที่วางแสดงไม่ใช่มือ', () => {
    const s = setup();
    const p = card(s, 'p1', no('โพรเฟต-ดราก้อน'), 'hand');
    const a = card(s, 'p1', no('เกรทแอตแทรกเตอร์-ดราก้อน'), 'hand');
    const b = card(s, 'p1', no('ดาวดาบ เมสไซอาห์-ดราก้อน'), 'hand');
    const hand = s.players.p1.hand.length;
    let x = summon(s, p);
    expect(x.choice?.kind).toBe('multiCard');
    x = settle(choose(x, { cards: [a, b] } as never));
    expect(x.shownCards).toEqual(expect.arrayContaining([a, b]));
    expect(x.players.p1.hand.length).toBe(hand - 1 + 2);
    // เด็คเหลือ 1 ใบ = วางแสดงได้ใบเดียว
    const z = setup();
    const p2 = card(z, 'p1', no('โพรเฟต-ดราก้อน'), 'hand');
    card(z, 'p1', no('เกรทแอตแทรกเตอร์-ดราก้อน'), 'hand');
    card(z, 'p1', no('ดาวดาบ เมสไซอาห์-ดราก้อน'), 'hand');
    z.players.p1.deck = z.players.p1.deck.slice(0, 1);
    const y = summon(z, p2);
    expect(y.choice?.kind === 'multiCard' ? y.choice.budget?.max : -1).toBe(1);
  });
  it('Q4326: โคปิชเทอรัส เมนสเต็ป สปิริตสีเหลืองของเราถูกอัญเชิญ = ทำลาย BP ไม่เกิน 3000 1 ตัว', () => {
    const s = setup();
    put(s, 'p1', no('โคปิชเทอรัส'), 1);
    const y = card(s, 'p1', GEM.yellow, 'hand');
    const t = put(s, 'p2', DARIU, 1);
    const x = settle(summon(s, y), [t]);
    expect(x.players.p2.field).not.toContain(t);
  });
  it('Q4328: เร็กซ์บีต-ซอเรอร์ ถูกอัญเชิญ ทำลายสปิริตที่มี Charge (ที่เลเวลตอนนั้น) · Lv1 ของตัวที่มี Charge ตั้งแต่ Lv2 ไม่โดน', () => {
    const s = setup();
    const r = card(s, 'p1', no('มังกรดาบดำ เร็กซ์บีต-ซอเรอร์'), 'hand');
    const late = put(s, 'p2', LATE_CHARGER, 1); // Charge ที่ Lv2-3 เท่านั้น
    const ch = put(s, 'p2', CHARGER, 1);
    const x = settle(summon(s, r), [late, ch]);
    expect(x.players.p2.field).toContain(late);
    expect(x.players.p2.field).not.toContain(ch);
  });
  it('Q4330: เอ็ดมอนโต-ซอร์ด โจมตี ทำลาย BP ไม่เกิน 4000 ต่อจำนวน [มังกรดิน] ของเรา (นับตัวเอง) · Rush เจ็มเขียว วางคอร์วอยด์', () => {
    const s = setup();
    put(s, 'p1', GEM.green, 1);
    put(s, 'p1', B1000, 1);
    const a = put(s, 'p1', no('มังกรเกราะ เอ็ดมอนโต-ซอร์ด'), 1);
    const t1 = put(s, 'p2', DARIU, 1);
    const t2 = put(s, 'p2', DARIU, 1);
    put(s, 'p2', BIG, 1);
    const x = settle(attack(toAttack(s), a), [t1, t2, a]);
    expect(x.players.p2.field.filter((id) => [t1, t2].includes(id))).toEqual([]);
    expect(x.cards[a]!.cores.length).toBe(2);
  });
  it('Q4332: เมสไซอาห์-ดราก้อน Lv2 รวมร่าง: เอฟเฟกต์ "เมื่อสปิริตนี้โจมตี" ของเบรฟทำซ้ำไม่ได้ (ทำงานครั้งเดียวตามปกติ)', () => {
    const s = setup();
    const a = put(s, 'p1', no('ดาวดาบ เมสไซอาห์-ดราก้อน'), 3);
    brave(s, a, no('ซอว์-สเนค')); // [รวมร่าง] โจมตี: ส่งคอร์บนสปิริตคู่แข่ง 1 เม็ด
    const t = put(s, 'p2', BIG, 5);
    let x = attack(toAttack(s), a);
    for (let i = 0; i < 12 && x.choice; i++) {
      if (x.choice.kind === 'option' && x.choice.options.some((o) => o.startsWith('ทำเอฟเฟกต์ของ'))) x = option(x, 'ทำเอฟเฟกต์ของ');
      else x = settle(x, [t]);
      if (!x.choice) break;
    }
    expect(x.cards[t]!.cores.length).toBe(4);
  });
});

describe('BS34 ม่วง', () => {
  it('Q4335 / Q4338 / Q4340: อิมป์ อัญเชิญการ์ดสปิริตคอสต์ 4/6/7 ต้องส่งคอร์รีเสิร์ฟ 1 เม็ดไปวอยด์ (คอสต์อื่นไม่ต้อง) · เด็คไม่ถูกทิ้ง', () => {
    const s = setup();
    put(s, 'p1', no('มารโครงกระดูก อิมป์'), 1);
    const c4 = card(s, 'p1', no('นักมายากล ฮาคุจะ'), 'hand'); // คอสต์ 4
    const c3 = card(s, 'p1', no('เซกุโร-สเนค'), 'hand'); // คอสต์ 3
    const cores = () => Object.keys(x.cores).length;
    let x = s;
    const before = cores();
    x = summon(x, c3);
    expect(cores()).toBe(before);
    x = summon(x, c4);
    expect(cores()).toBe(before - 1);
    // Q4337: อัญเชิญด้วยเอฟเฟกต์ก็ต้องส่งคอร์ไปวอยด์ · 2 ใบในเอฟเฟกต์เดียว = 1 เม็ด
    {
      const z = setup();
      const src = put(z, 'p1', no('มารโครงกระดูก อิมป์'), 1);
      const t1 = card(z, 'p1', no('เฮดเลสสลิตเตอร์'), 'trashCards');
      const t2 = card(z, 'p1', no('เฮดเลสสลิตเตอร์'), 'trashCards');
      const n0 = Object.keys(z.cores).length;
      const y = effect(z, 'p1', src, [{ do: 'summonFromTrashFree', filter: { types: ['spirit'], costs: [4] }, max: 2 } as never], [t1, t2]);
      expect(y.players.p1.field).toEqual(expect.arrayContaining([t1, t2]));
      expect(Object.keys(y.cores).length).toBe(n0 - 1);
    }
    // Q22536: แอตไลอา อัญเชิญคอสต์ 4 ไม่จ่ายคอสต์ด้วยเอฟเฟกต์ ต้องจ่ายเพิ่ม 1
    {
      const z = setup();
      put(z, 'p1', no('จักรวรรดิสมุทรแอตไลอา'), 0);
      const src = put(z, 'p1', DARIU, 1);
      const t1 = card(z, 'p1', no('เฮดเลสสลิตเตอร์'), 'trashCards');
      const trash = z.players.p1.trashCores.length;
      let y = effect(z, 'p1', src, [{ do: 'summonFromTrashFree', filter: { types: ['spirit'], costs: [4] } } as never], [t1]);
      for (let i = 0; i < 6 && y.choice; i++) y = y.choice.kind === 'option' ? choose(y, 0) : settle(y, [t1]);
      expect(y.players.p1.field).toContain(t1);
      expect(y.players.p1.trashCores.length).toBe(trash + 1);
    }
    // ทิ้งเด็คไม่ได้
    const deck = x.players.p2.deck.length;
    x = effect(x, 'p1', c3, [{ do: 'mill', count: 3 }]);
    expect(x.players.p2.deck.length).toBe(deck);
  });
  it('Q4343 / Q4344 / Q4346: ฮาคุจะ คอร์เพิ่มจากวอยด์ด้วยเอฟเฟกต์ของสปิริตสีเขียว = ไม่ได้คอร์ และคอร์ทั้งหมดบนสปิริตนั้นไปวอยด์ · สปิริตสีอื่นไม่โดน', () => {
    const s = setup();
    put(s, 'p2', no('นักมายากล ฮาคุจะ'), 1);
    const g = put(s, 'p1', GEM.green, 2);
    const r = put(s, 'p1', DARIU, 1);
    const res = s.players.p1.reserve.length;
    let x = effect(s, 'p1', r, [{ do: 'voidCore', to: 'reserve', count: 1 }]);
    expect(x.players.p1.reserve.length).toBe(res + 1);
    x = effect(x, 'p1', g, [{ do: 'voidCore', to: 'reserve', count: 1 }]);
    expect(x.players.p1.reserve.length).toBe(res + 1);
    expect(x.players.p1.field).not.toContain(g);
  });
  it('Q4348 / Q4349: มัมมี่-แฟนท์ Rush เจ็มฟ้า ดูเบิร์สคู่แข่ง: เงื่อนไข "หลังจากเราเสียไลฟ์" = เทิร์นนี้สั่งใช้เบิร์สไม่ได้ (เบิร์สยังอยู่)', () => {
    const lifeBurst = db.all().find((c) => c.abilities.some((a) => a.kind === 'burst' && a.on === 'afterLifeLost'))!;
    const other = db.all().find((c) => c.abilities.some((a) => a.kind === 'burst' && a.on === 'afterAllyDestroyedByOpponent'))!;
    const run = (cardNo: string) => {
      const s = setup();
      put(s, 'p1', GEM.blue, 1);
      const m = card(s, 'p1', no('มัมมี่-แฟนท์'), 'hand');
      const b = card(s, 'p2', cardNo, 'hand');
      s.players.p2.hand.pop();
      s.players.p2.burst = b;
      const x = settle(summon(s, m));
      return [x.players.p2.burst === b, burstBlocked(x, db, 'p2', lifeBurst)];
    };
    expect(run(lifeBurst.cardNo)).toEqual([true, true]);
    expect(run(other.cardNo)).toEqual([true, false]);
  });
  it('Q4350 / Q4351: พริสซิลลา สปิริตที่มีเอฟเฟกต์ "เมื่อสปิริตนี้ถูกอัญเชิญ" ไม่กลับขึ้นมือ/เด็ค (ตัวเองด้วย) · [รวมร่าง] ทำลายตัวรวมร่าง = เบรฟลงแทรชด้วย', () => {
    const s = setup();
    const p = put(s, 'p1', no('ผู้ใช้ดาบมาร พริสซิลลา'), 3);
    const plain = put(s, 'p1', DARIU, 1);
    const src0 = put(s, 'p2', DARIU, 1);
    let x = effect(s, 'p2', src0, [{ do: 'bounceOpponent', filter: {} }], [p]);
    expect(x.players.p1.field).toContain(p);
    x = effect(x, 'p2', src0, [{ do: 'bounceOpponent', filter: {} }], [plain]);
    expect(x.players.p1.field).not.toContain(plain);
    // [รวมร่าง] Lv2 โจมตี
    const z = setup();
    const a = put(z, 'p1', no('ผู้ใช้ดาบมาร พริสซิลลา'), 3);
    brave(z, a, BRAVE);
    const t = put(z, 'p2', BIG, 3, 'exhausted');
    const tb = brave(z, t, BRAVE);
    const y = settle(attack(toAttack(z), a), [t]);
    expect(y.players.p2.field).not.toContain(t);
    expect(y.players.p2.field).not.toContain(tb);
    expect(y.choice).toBeNull();
  });
  it('Q4354: โบน-แบร์ Lv2 โจมตี ส่งคอร์ลงแทรช · Rush เจ็มฟ้า ดูเบิร์ส: การ์ดสปิริต = ทิ้ง / ไม่ใช่ = คว่ำกลับ', () => {
    const run = (cardNo: string) => {
      const s = setup();
      put(s, 'p1', GEM.blue, 1);
      const a = put(s, 'p1', no('โบน-แบร์'), 3);
      const t = put(s, 'p2', BIG, 3);
      const b = card(s, 'p2', cardNo, 'hand');
      s.players.p2.hand.pop();
      s.players.p2.burst = b;
      const tr = s.players.p2.trashCores.length;
      const x = settle(attack(toAttack(s), a), [t]);
      expect(x.players.p2.trashCores.length).toBe(tr + 1);
      return x.players.p2.burst === null;
    };
    const spiritBurst = db.all().find((c) => c.type === 'spirit' && !!c.burst)!.cardNo;
    const magicBurst = db.all().find((c) => c.type === 'magic' && !!c.burst)!.cardNo;
    expect([run(spiritBurst), run(magicBurst)]).toEqual([true, false]);
  });
  it('Q4356 / Q4358 / Q4360: บาลอร์ ถูกอัญเชิญ แยกเบรฟของสปิริตรวมร่างคอสต์ไม่เกิน 13 ทุกฝ่าย · สปิริตคอสต์ไม่เกิน 7 รวมร่างไม่ได้ · Lv2 ทำลายตัวเสื่อมสภาพเพื่อจั่ว 2', () => {
    const s = setup();
    const b = card(s, 'p1', no('จอมมาร บาลอร์'), 'hand');
    const h = put(s, 'p2', BIG, 3);
    const hb = brave(s, h, BRAVE);
    let x = settle(summon(s, b));
    expect(x.cards[h]!.braves).toEqual([]);
    expect(x.players.p2.field.includes(hb) || x.players.p2.trashCards.includes(hb)).toBe(true);
    // รวมร่างไม่ได้
    expect(braveRoom(x, db, put(x, 'p2', DARIU, 1), hb)).toBe(false); // คอสต์ 1 (ไม่เกิน 7) รวมร่างไม่ได้
    // Q4356: เบรฟที่ถูกแยกร่าง วางคอร์จากสปิริตตัวอื่นของเจ้าของได้ (รีเสิร์ฟว่างก็คงอยู่ได้)
    {
      const w = setup();
      const b2 = card(w, 'p1', no('จอมมาร บาลอร์'), 'hand');
      const h2 = put(w, 'p2', BIG, 3);
      const hb2 = brave(w, h2, BRAVE);
      const other = put(w, 'p2', DARIU, 3);
      for (const c of w.players.p2.reserve) delete w.cores[c];
      w.players.p2.reserve = [];
      let v = summon(w, b2);
      for (let i = 0; i < 6 && v.choice && v.choice.player === 'p1'; i++) v = settle(v);
      expect(v.choice).toMatchObject({ kind: 'option', player: 'p2' });
      v = choose(v, (v.choice as { options: string[] }).options.findIndex((o) => o.includes('อยู่บนสนามต่อ')));
      expect(v.choice).toMatchObject({ kind: 'placeCores', player: 'p2' });
      v = choose(v, { pay: [v.cards[other]!.cores[0]!] } as never);
      expect(v.players.p2.field).toContain(hb2);
      expect([v.cards[hb2]!.cores.length, v.cards[other]!.cores.length]).toEqual([1, 2]);
    }
    // Q4359: ตัวที่มี Shield ม่วง (ไม่รับผลเอฟเฟกต์สปิริตสีม่วงของคู่แข่ง) คอสต์ไม่เกิน 7 ยังรวมร่างได้
    expect(braveRoom(x, db, put(x, 'p2', no('นินจาเครื่องกล ชิโอมาเนกิ'), 3), hb)).toBe(true);
    // Lv2 โจมตี
    const z = setup();
    const a = put(z, 'p1', no('จอมมาร บาลอร์'), 3);
    const t = put(z, 'p2', DARIU, 1, 'exhausted');
    const hand = z.players.p1.hand.length;
    const y = settle(option(attack(toAttack(z), a), 'ทำลายสปิริตที่เสื่อมสภาพ'), [t]);
    expect(y.players.p2.field).not.toContain(t);
    expect(y.players.p1.hand.length).toBe(hand + 2);
    // Q4360: จั่วด้วยเอฟเฟกต์ไม่ได้ (เอเมอรัลด์ฟิลด์) = ทำลายไม่ได้ด้วย ไม่ถาม
    const w = setup();
    const a2 = put(w, 'p1', no('จอมมาร บาลอร์'), 3);
    const t2 = put(w, 'p2', DARIU, 1, 'exhausted');
    const em = card(w, 'p2', no('เอเมอรัลด์ฟิลด์'), 'hand');
    w.players.p2.hand = w.players.p2.hand.filter((x) => x !== em);
    w.players.p2.fieldMagics = [em];
    const v = attack(toAttack(w), a2);
    expect(v.choice?.kind === 'option' && (v.choice as { options: string[] }).options.some((o) => o.includes('ทำลายสปิริตที่เสื่อมสภาพ'))).toBe(false);
    expect(v.players.p2.field).toContain(t2);
  });
  it('ชาคุส: ถูกทำลาย = ทำลายสปิริตรวมร่างคอสต์ไม่เกิน 12 ที่เสื่อมสภาพของคู่แข่ง 1 ตัว', () => {
    const s = setup();
    const c = put(s, 'p1', no('จอมเวทนรก ชาคุส'), 1);
    const t = put(s, 'p2', BIG, 3, 'exhausted');
    brave(s, t, BRAVE);
    const fresh = put(s, 'p2', BIG, 3);
    brave(s, fresh, BRAVE);
    const x = settle(effect(s, 'p2', fresh, DESTROY_ONE, [c]), [t]);
    expect(x.players.p1.field).not.toContain(c);
    expect(x.players.p2.field).not.toContain(t);
    expect(x.players.p2.field).toContain(fresh);
  });
});

describe('BS34 เขียว', () => {
  it('Q4361: อาไรโกยะ คอร์บนสปิริตคอสต์ไม่เกิน 5 ของเราไม่ถูกส่งไปรีเสิร์ฟโดยคู่แข่ง (ตัวเองด้วย) · จูนิน-สึบาเมะ กันเฉพาะตัวเอง', () => {
    const s = setup();
    const a = put(s, 'p1', no('อาไรโกยะ'), 2);
    const low = put(s, 'p1', DARIU, 2);
    const high = put(s, 'p1', BIG, 4); // คอสต์ 6
    const off: Step[] = [{ do: 'removeOpponentCores', count: 1, filter: {}, to: 'reserve' }];
    let x = effect(s, 'p2', high, off, [a]);
    x = effect(x, 'p2', high, off, [low]);
    x = effect(x, 'p2', high, off, [high]);
    expect([x.cards[a]!.cores.length, x.cards[low]!.cores.length, x.cards[high]!.cores.length]).toEqual([2, 2, 1]); // ตัวที่กันได้เลือกไม่ได้ = โดนตัวคอสต์ 6 ทั้ง 3 ครั้ง
    const z = setup();
    const j = put(z, 'p1', no('จูนิน-สึบาเมะ'), 2);
    const o = put(z, 'p1', DARIU, 3);
    let y = effect(z, 'p2', o, off, [j]);
    y = effect(y, 'p2', o, off, [o]);
    expect([y.cards[j]!.cores.length, y.cards[o]!.cores.length]).toEqual([2, 1]);
  });
  it('Q4366: โจนิน-ทอมบิ ถูกทำลายโดยคู่แข่ง = Bunshin 1 · Charge เสื่อมสภาพ +1 ตัว', () => {
    const s = setup();
    const t = put(s, 'p1', no('โจนิน-ทอมบิ'), 1);
    const src = put(s, 'p2', DARIU, 1);
    const n = s.players.p1.field.length;
    let x = effect(s, 'p2', src, DESTROY_ONE, [t]);
    x = settle(x);
    expect(x.players.p1.field).not.toContain(t);
    expect(x.players.p1.field.filter((id) => !!x.cards[id]!.realCardNo)).toHaveLength(1);
    expect(x.players.p1.field.length).toBe(n);
    // Charge
    const z = setup();
    const c = put(z, 'p1', no('โจนิน-ทอมบิ'), 1);
    const e1 = put(z, 'p2', DARIU, 1);
    const e2 = put(z, 'p2', DARIU, 1);
    const y = effect(z, 'p1', c, [{ do: 'exhaustOpponent', count: 1, filter: {} }], [e1, e2]);
    expect([y.cards[e1]!.state, y.cards[e2]!.state]).toEqual(['exhausted', 'exhausted']);
  });
  it('Q4369: มุรามาสะ Lv2 รวมร่าง สปิริตเผ่า [กรงเล็บวิหค] ของเรา (ตัวเองด้วย) ทำลายเฉพาะสปิริตคู่แข่งจากการเทียบ BP = ไลฟ์คู่แข่งไปรีเสิร์ฟ', () => {
    const s = setup();
    const a = put(s, 'p1', no('ผู้ใช้ดาบวายุ มุรามาสะ'), 3);
    brave(s, a, BRAVE);
    const b = put(s, 'p2', DARIU, 1);
    const life = s.players.p2.life.length;
    const x = finish(attack(toAttack(s), a), b);
    expect(x.players.p2.field).not.toContain(b);
    expect(x.players.p2.life.length).toBe(life - 1);
  });
  it('Q4371 / Q4372 / Q4373: โกสต์-แมนทิส ไลฟ์คู่แข่งลดจากการโจมตี = เสื่อมสภาพสปิริตคู่แข่งคอสต์รวมไม่เกิน 8 · Rush เจ็มเหลือง ไลฟ์เรา +1', () => {
    const s = setup();
    put(s, 'p1', GEM.yellow, 1);
    const a = put(s, 'p1', no('โกสต์-แมนทิส'), 1);
    const c6 = put(s, 'p2', BIG, 1, 'exhausted'); // เสื่อมสภาพไว้ก่อน ไม่ให้ป้องกัน
    const c1 = put(s, 'p2', DARIU, 1, 'exhausted');
    s.cards[c6]!.state = 'exhausted';
    const life = s.players.p1.life.length;
    let x = attack(toAttack(s), a);
    for (let i = 0; i < 10 && x.battle; i++) {
      if (x.choice) x = settle(x);
      else if (x.battle.flash) x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
      else if (x.battle.step === 'declareBlock') x = act(x, { type: 'noBlock', player: 'p2' });
    }
    x = settle(x);
    expect(x.players.p1.life.length).toBe(life + 1);
    void [c1];
  });
  it('ซอนสะฮอว์ก: ถูกอัญเชิญ เสื่อมสภาพคอสต์ไม่เกิน 12 2 ตัว ได้คอร์วอยด์ต่อตัวที่เสื่อมสภาพ', () => {
    const s = setup();
    const h = card(s, 'p1', no('วิหคเจ้าน้อย ซอนสะฮอว์ก'), 'hand');
    const e1 = put(s, 'p2', DARIU, 1);
    const e2 = put(s, 'p2', DARIU, 1);
    const x = settle(summon(s, h), [e1, e2]);
    expect([x.cards[e1]!.state, x.cards[e2]!.state]).toEqual(['exhausted', 'exhausted']);
    expect(x.cards[h]!.cores.length).toBe(3);
  });
});

describe('BS34 ขาว', () => {
  it('Q4374: ดาร์ก-โดเบล ป้องกัน นำสปิริตที่มี Charge ของคู่แข่งกลับขึ้นมือ · คาลิบาเรอร์โจมตีไม่ได้ และ Lv2 ไม่รับผลเอฟเฟกต์สปิริตของคู่แข่ง', () => {
    const s = setupP2();
    const d = put(s, 'p1', no('ดาร์ก-โดเบล'), 1);
    const ch = put(s, 'p2', CHARGER, 1);
    const at = put(s, 'p2', DARIU, 1);
    const x = settle(p1Block(p2Attack(s, at), d), [ch]);
    expect(x.players.p2.field).not.toContain(ch);
    const z = setup();
    const k = put(z, 'p1', no('คาลิบาเรอร์'), 2);
    const src = put(z, 'p2', DARIU, 1);
    expect(canAttackWith(act(z, { type: 'endMain', player: 'p1' }), db, k)).toBe(false);
    expect(effectBlocked(z, db, src, k)).toBe(true);
  });
  it('Q4378 / Q4379: ซิลลิมาไนต์ ไลฟ์ลดจากสปิริตที่มีเจ็มตั้งแต่ 2 เม็ดได้ไม่เกิน 1 (ผู้เล่นทุกคน) · Lv2 ให้ Heavy Shield กับตัวที่ไม่ได้รวมร่าง', () => {
    const run = (withCard: boolean) => {
      const s = setup();
      if (withCard) put(s, 'p1', no('มังกรคริสตัล ซิลลิมาไนต์'), 1);
      const a = put(s, 'p1', RED2, 1);
      const life = s.players.p2.life.length;
      const x = finish(attack(toAttack(s), a));
      return life - x.players.p2.life.length;
    };
    expect([run(false), run(true)]).toEqual([2, 1]);
    // Q4377: ไลฟ์ลดจาก "เอฟเฟกต์" ของสปิริตเจ็ม 2 เม็ดก็ไม่เกิน 1 · สปิริตเจ็ม 1 เม็ดไม่จำกัด
    const eff = (src: string, withCard: boolean) => {
      const s = setup();
      if (withCard) put(s, 'p2', no('มังกรคริสตัล ซิลลิมาไนต์'), 1);
      const a = put(s, 'p1', src, 1);
      const life = s.players.p2.life.length;
      const x = effect(s, 'p1', a, [{ do: 'opponentLifeToReserve', count: 2 }]);
      return life - x.players.p2.life.length;
    };
    expect([eff(RED2, false), eff(RED2, true), eff(DARIU, true)]).toEqual([2, 1, 2]);
    const z = setup();
    put(z, 'p1', no('มังกรคริสตัล ซิลลิมาไนต์'), 2);
    const ally = put(z, 'p1', DARIU, 1);
    const withBrave = put(z, 'p1', BIG, 1);
    brave(z, withBrave, BRAVE);
    const red = put(z, 'p2', DARIU, 1);
    expect([effectBlocked(z, db, red, ally), effectBlocked(z, db, red, withBrave)]).toEqual([true, false]);
  });
  it('Q4381 / Q20322: จาโค-แคท Lv2 / ฮอร์นอตหมายเลข 1 [รวมร่าง]: มือเราไม่รับผลเอฟเฟกต์ของคู่แข่ง (ไม่ถูกทิ้ง)', () => {
    const run = (mode: 'none' | 'cat' | 'brave') => {
      const s = setup();
      if (mode === 'cat') put(s, 'p1', no('จาโค-แคท'), 2);
      if (mode === 'brave') brave(s, put(s, 'p1', BIG, 1), no('จักรกลราชองครักษ์ ฮอร์นอตหมายเลข 1'));
      const src = put(s, 'p2', DARIU, 1);
      const hand = s.players.p1.hand.length;
      const x = settle(effect(s, 'p2', src, [{ do: 'opponentDiscards', count: 1 }]));
      return hand - x.players.p1.hand.length;
    };
    expect([run('none'), run('cat'), run('brave')]).toEqual([1, 0, 0]);
  });
  it('Q4384: โคนัน-บาวล์ สปิริตคู่แข่งโจมตี ฟื้นสภาพสปิริตเผ่า [อาวุธ] (ตัวเองได้) · Lv2 ป้องกัน นำเบรฟของตัวรวมร่างที่โจมตีกลับขึ้นมือ', () => {
    const s = setupP2();
    const k = put(s, 'p1', no('เทพจักรกลยุทธวิธี โคนัน-บาวล์'), 3, 'exhausted');
    const at = put(s, 'p2', BIG, 3);
    const b = brave(s, at, BRAVE);
    let x = p2Attack(s, at, [k]);
    expect(x.cards[k]!.state).toBe('refresh');
    x = p1Block(x, k);
    x = settle(option(x, 'นำเบรฟ 1 ใบ'), [b]);
    expect(x.players.p2.hand).toContain(b);
    expect(x.cards[at]!.braves).toEqual([]);
  });
  it('Q4388: มอร์ริแกน ป้องกันสปิริตรวมร่าง BP+8000 · [รวมร่าง] Lv2 โจมตีตอนคู่แข่งมีเบิร์สเซ็ต = ไม่ถูกป้องกัน', () => {
    const s = setupP2();
    const m = put(s, 'p1', no('ผู้ใช้ดาบน้ำแข็ง มอร์ริแกน'), 1, 'exhausted');
    const at = put(s, 'p2', BIG, 3);
    brave(s, at, BRAVE);
    const atBrave = s.cards[at]!.braves[0]!;
    const x = settle(p1Block(p2Attack(s, at), m));
    expect(bpOf(x, m)).toBe(15000);
    // Q4387: เบรฟของผู้โจมตีถูกทำลายหลังป้องกัน = BP+8000 หาย
    const w = effect(x, 'p1', m, [{ do: 'destroyOpponentBrave' } as never], [atBrave]);
    expect(w.cards[at]!.braves).toEqual([]);
    expect(bpOf(w, m)).toBe(7000);
    const z = setup();
    const a = put(z, 'p1', no('ผู้ใช้ดาบน้ำแข็ง มอร์ริแกน'), 3);
    brave(z, a, BRAVE);
    put(z, 'p2', BIG, 1);
    const bu = card(z, 'p2', burstOf('red').cardNo, 'hand');
    z.players.p2.hand.pop();
    z.players.p2.burst = bu;
    const y = settle(attack(toAttack(z), a));
    expect(blockersFor(y, db, 'p2')).toEqual([]);
  });
});

describe('BS34 เหลือง', () => {
  it('Q4389 / Q4391: โรลไมไม สปิริตสีเขียวของเราถูกทำลายโดยคู่แข่ง = นำคอร์ 1 เม็ดจากตัวนั้นมาวางที่ไลฟ์ได้', () => {
    const s = setup();
    put(s, 'p1', no('โรลไมไม'), 1);
    const g = put(s, 'p1', GEM.green, 2);
    const src = put(s, 'p2', DARIU, 1);
    const life = s.players.p1.life.length;
    const res = s.players.p1.reserve.length;
    let x = effect(s, 'p2', src, DESTROY_ONE, [g]);
    x = settle(x);
    expect(x.players.p1.life.length).toBe(life + 1);
    expect(x.players.p1.reserve.length).toBe(res + 1);
  });
  it('ซลาโทร็อก: แอทแท็คสเต็ปของคู่แข่ง สปิริตคอสต์ 3/4 ของคู่แข่งโจมตีไม่ได้ (Lv2 = คอสต์ 7/8 ด้วย)', () => {
    const s = setupP2();
    put(s, 'p1', no('ผู้เฝ้าสมบัติ ซลาโทร็อก'), 1);
    const c3 = put(s, 'p2', B4000, 1); // คอสต์ 3
    const c1 = put(s, 'p2', DARIU, 1);
    const x = act(s, { type: 'endMain', player: 'p2' });
    expect([canAttackWith(x, db, c3), canAttackWith(x, db, c1)]).toEqual([false, true]);
  });
  it('Q4394 / Q4395: อัลมิราจ Lv2 สปิริตที่มี Holy Life ของเราถูกทำลายโดยเอฟเฟกต์ของคู่แข่ง = คงอยู่แบบเสื่อมสภาพ (ตัวเองด้วย)', () => {
    const s = setup();
    const a = put(s, 'p1', no('อัลมิราจ'), 2);
    const plain = put(s, 'p1', DARIU, 1);
    const src = put(s, 'p2', DARIU, 1);
    let x = settle(effect(s, 'p2', src, DESTROY_ONE, [a]));
    expect(x.players.p1.field).toContain(a);
    expect(x.cards[a]!.state).toBe('exhausted');
    x = settle(effect(x, 'p2', src, DESTROY_ONE, [plain]));
    expect(x.players.p1.field).not.toContain(plain);
  });
  it('อัลมิราจ Lv2: เคออส-เพกาซารอส มี Holy Life เฉพาะ Lv3 (Lv1 แค่พูดถึง Holy Life = ไม่คงอยู่)', () => {
    const run = (cores: number) => {
      const s = setup();
      put(s, 'p1', no('อัลมิราจ'), 2);
      const peg = put(s, 'p1', no('สัตว์เทพร้าย เคออส-เพกาซารอส'), cores);
      const src = put(s, 'p2', DARIU, 1);
      return settle(effect(s, 'p2', src, DESTROY_ONE, [peg])).players.p1.field.includes(peg);
    };
    expect([run(1), run(3)]).toEqual([false, true]);
  });
  it('ฮาร์ปี้เกิร์ล Lv2: ไม่ถูกป้องกันโดยสปิริต Lv2/Lv3 · เอตัวล์: สปิริตสีเหลืองของเราป้องกันตัวที่ฟื้นสภาพ = ทำลายตัวนั้น', () => {
    const s = setup();
    const h = put(s, 'p1', no('ฮาร์ปี้เกิร์ล'), 2);
    const lv2 = put(s, 'p2', DARIU, 3);
    const lv1 = put(s, 'p2', DARIU, 1);
    const x = settle(attack(toAttack(s), h));
    expect(blockersFor(x, db, 'p2')).toEqual([lv1]);
    void lv2;
    const z = setupP2();
    put(z, 'p1', no('เทวดาศักดิ์สิทธิ์ เอตัวล์'), 1);
    const y1 = put(z, 'p1', GEM.yellow, 1);
    const at = put(z, 'p2', BIG, 1);
    let y = p2Attack(z, at);
    y.cards[at]!.state = 'refresh'; // ผู้โจมตีที่ฟื้นสภาพ (เช่น ฟื้นสภาพด้วยเอฟเฟกต์ตอนโจมตี)
    y = settle(p1Block(y, y1));
    expect(y.players.p2.field).not.toContain(at);
  });
  it('Q4401 / Q4402: คีรีเอล แอทแท็คสเต็ปของเรา สปิริตเผ่า [วิญญาณเทพ] เทียบ Lv แทน BP (Lv ต่ำกว่าถูกทำลาย)', () => {
    const s = setup();
    const k = put(s, 'p1', no('ผู้ใช้ดาบสวรรค์ คีรีเอล'), 3); // Lv3 BP 10000
    const b = put(s, 'p2', BIG, 1); // Lv1 BP 13000
    const x = finish(attack(toAttack(s), k), b);
    expect(x.players.p1.field).toContain(k);
    expect(x.players.p2.field).not.toContain(b);
    // Q4402: เทียบ Lv = ไม่ใช่ "ทำลายด้วยการเทียบ BP" เอฟเฟกต์แบบนั้นไม่ทำงาน
    const z = setup();
    const k2 = put(z, 'p1', no('ผู้ใช้ดาบสวรรค์ คีรีเอล'), 3);
    const b2 = put(z, 'p2', BIG, 1);
    const hand = z.players.p1.hand.length;
    z.turnTriggers = [{ player: 'p1', turn: z.turn, on: 'allyWonBattle', sourceId: k2, steps: [{ do: 'draw', count: 1 }], paidWithSoul: false } as never];
    const y = finish(attack(toAttack(z), k2), b2);
    expect(y.players.p2.field).not.toContain(b2);
    expect(y.players.p1.hand.length).toBe(hand);
  });
  it('แกรนดิส: ถูกอัญเชิญ ใช้เอฟเฟกต์ "เมื่อสปิริตนี้ถูกอัญเชิญ" ของการ์ดสปิริตในแทรชเรา (ไม่ใช่ชื่อเดียวกัน)', () => {
    const s = setup();
    const g = card(s, 'p1', no('แม่มดแห่งกาลอวกาศ แกรนดิส'), 'hand');
    card(s, 'p1', no('แม่มดแห่งกาลอวกาศ แกรนดิส'), 'trashCards');
    const src = card(s, 'p1', no('เกรทแอตแทรกเตอร์-ดราก้อน'), 'trashCards'); // ถูกอัญเชิญ: ทำลาย BP ไม่เกิน 5000 3 ตัว
    const t = [put(s, 'p2', DARIU, 1), put(s, 'p2', DARIU, 1), put(s, 'p2', DARIU, 1)];
    let x = summon(s, g);
    expect(x.choice?.kind === 'card' ? x.choice.candidates : []).toEqual([src]);
    x = settle(choose(x, src), t);
    expect(x.players.p2.field.filter((id) => t.includes(id))).toEqual([]);
  });
});

describe('BS34 ฟ้า', () => {
  it('อะทรัค-นาชา: เทิร์นของเรา สปิริตเผ่า [ผีอมตะ] ของเราถือว่าเลเวลสูงขึ้น 1 · Q4404: ดีน สปิริตคู่แข่งโจมตี ทิ้งเด็ค 1 ใบ เป็นการ์ดสปิริต = ฟื้นสภาพ', () => {
    const s = setup();
    put(s, 'p1', no('อะทรัค-นาชา'), 1);
    const u = put(s, 'p1', no('โบน-แบร์'), 1); // [ผีอมตะ] Lv1 1 / Lv2 3
    expect(cardLevel(s, db, u)).toBe(2);
    const z = setupP2();
    const d = put(z, 'p1', no('ยักษ์เลือดร้อน ดีน'), 1, 'exhausted');
    const at = put(z, 'p2', DARIU, 1);
    const y = p2Attack(z, at);
    expect(y.cards[d]!.state).toBe('refresh'); // เด็คคู่แข่งเป็นการ์ดสปิริตทั้งหมด
  });
  it('Q4405 / Q4407: ไอออน ถูกอัญเชิญ แสดงการ์ดในมือ ทำลายสปิริตคู่แข่งคอสต์เท่ากัน · Lv2 เอฟเฟกต์ของสปิริตคอสต์ 6/7 ทุกฝ่ายไม่ทำงาน', () => {
    const s = setup();
    const i = card(s, 'p1', no('เจ้าชายสมุทร ไอออน'), 'hand');
    const show = card(s, 'p1', BIG, 'hand'); // คอสต์ 6
    const t6 = put(s, 'p2', BIG, 1);
    const t1 = put(s, 'p2', DARIU, 1);
    let x = option(summon(s, i), 'แสดงการ์ดสปิริต');
    x = settle(choose(x, show), [t1, t6]);
    expect(x.players.p2.field).toEqual([t1]);
    expect(x.players.p1.hand).toContain(show);
    const z = setup();
    put(z, 'p1', no('เจ้าชายสมุทร ไอออน'), 3);
    const c6 = put(z, 'p2', no('โกสต์-แมนทิส'), 1); // คอสต์ 6
    const c5 = put(z, 'p2', no('ผู้ใช้ดาบวายุ มุรามาสะ'), 1); // คอสต์ 5
    expect([effectsNegated(z, db, c6), effectsNegated(z, db, c5)]).toEqual([true, false]);
  });
  it('Q4412: ไอแวน เบรฟของสปิริตรวมร่างทุกฝ่ายคอสต์ 0 · Lv2 สปิริตคอสต์ 6/7 โจมตี/ป้องกันไม่ได้', () => {
    const s = setup();
    put(s, 'p1', no('จักรพรรดิสมุทร ไอแวน'), 2);
    const h = put(s, 'p2', DARIU, 1);
    brave(s, h, BRAVE);
    const c6 = put(s, 'p2', BIG, 1);
    const a = put(s, 'p1', DARIU, 1);
    expect(fieldCost(s, db, h)).toBe(1);
    const x = settle(attack(toAttack(s), a));
    expect(blockersFor(x, db, 'p2')).toEqual([h]);
    void c6;
  });
  it('ไทกริส: Rush เขียว "คู่แข่งสั่งใช้เบิร์สไม่ได้" เป็นผลต่อเนื่อง (เจ็มเขียวหาย = สั่งใช้ได้อีก · ตามแนว Q4194 / Q4195)', () => {
    const s = setup();
    const g = put(s, 'p1', GEM.green, 1);
    const a = put(s, 'p1', no('ผู้ใช้ดาบโบราณ ไทกริส'), 2);
    brave(s, a, BRAVE);
    const blk = put(s, 'p2', BIG, 1);
    let x = settle(attack(toAttack(s), a));
    expect(burstBlocked(x, db, 'p2', burstOf('red'))).toBe(true);
    x = effect(x, 'p2', blk, [{ do: 'destroyChosenOpponent', filter: {} }], [g]);
    expect(x.players.p1.field).not.toContain(g);
    expect(burstBlocked(x, db, 'p2', burstOf('red'))).toBe(false);
  });
  it('Q4415: ไทกริส [รวมร่าง] Lv2 โจมตี ทำลายสปิริตที่มีเอฟเฟกต์เบิร์ส · Rush ขาว ระบุสีเน็กซัส นำเน็กซัสสีนั้นของคู่แข่งกลับขึ้นมือ', () => {
    const s = setup();
    put(s, 'p1', GEM.white, 1);
    const a = put(s, 'p1', no('ผู้ใช้ดาบโบราณ ไทกริส'), 2);
    brave(s, a, BRAVE);
    const n = put(s, 'p2', NEXUS, 0); // เน็กซัสสีแดง
    put(s, 'p2', BIG, 1);
    let x = attack(toAttack(s), a);
    x = option(x, 'สีแดง');
    expect(x.players.p2.field).not.toContain(n);
    expect(x.players.p2.hand).toContain(n);
  });
  it('Q4418 / Q4420: อิมพีเรียล-ไฮดรา ถูกอัญเชิญ ระบุคอสต์ ทำลายสปิริตคอสต์นั้นทุกฝ่าย (ไม่รวมคอสต์เบรฟ) · เอฟเฟกต์เมื่อถูกทำลายไม่ทำงาน', () => {
    const s = setup();
    const h = card(s, 'p1', no('อิมพีเรียล-ไฮดรา'), 'hand');
    const c6 = put(s, 'p2', BIG, 1);
    brave(s, c6, BRAVE);
    const mine = put(s, 'p1', BIG, 1);
    const d = put(s, 'p2', no('โกสต์-แมนทิส'), 1); // คอสต์ 6
    const keep = put(s, 'p2', DARIU, 1);
    const x = settle(option(summon(s, h), 'คอสต์ 6'));
    expect(x.players.p2.field.filter((id) => [c6, d].includes(id))).toEqual([]);
    expect(x.players.p1.field).not.toContain(mine);
    expect(x.players.p2.field).toContain(keep);
  });
});

describe('BS34 เบรฟ / เน็กซัส', () => {
  it('Q20310: สตาร์ดัสต์-คาลิเบิร์น [รวมร่าง] โจมตี "ผู้รวมร่าง BP+" ของสปิริตรวมร่างคู่แข่งเป็น 0 ตลอดการโจมตีนี้', () => {
    const s = setup();
    const a = put(s, 'p1', BIG, 1);
    brave(s, a, no('มังกรดาวดาบ สตาร์ดัสต์-คาลิเบิร์น'));
    const t = put(s, 'p2', BIG, 1);
    brave(s, t, BRAVE); // +3000
    expect(bpOf(s, t)).toBe(16000);
    const sd = s.cards[a]!.braves[0]!;
    const x = settle(attack(toAttack(s), a));
    expect(bpOf(x, t)).toBe(13000);
    // Q20311: เบรฟนี้ถูกทำลายในแฟลช = "ผู้รวมร่าง BP+" ของคู่แข่งกลับมา
    const y = effect(x, 'p2', t, [{ do: 'destroyOpponentBrave' } as never], [sd]);
    expect(y.cards[a]!.braves).not.toContain(sd);
    expect(bpOf(y, t)).toBe(16000);
  });
  it('รูกอปส์ [รวมร่าง]: ถูกป้องกันโดยสปิริตที่มีเจ็มเพียง 1 เม็ด = ไลฟ์คู่แข่งไปรีเสิร์ฟ', () => {
    const run = (blockerNo: string) => {
      const s = setup();
      const a = put(s, 'p1', BIG, 1);
      brave(s, a, no('มังกรเกราะฟัน รูกอปส์'));
      const b = put(s, 'p2', blockerNo, 1);
      const life = s.players.p2.life.length;
      const x = settle(blockWith(settle(attack(toAttack(s), a)), b));
      return life - x.players.p2.life.length;
    };
    expect([run(DARIU), run(RED2)]).toEqual([1, 0]);
  });
  it('Q20315: ซอว์-สเนค ถูกอัญเชิญ: เทิร์นนี้ เอฟเฟกต์ของเราส่งคอร์บนสปิริตคู่แข่งไปรีเสิร์ฟ = เสื่อมสภาพสปิริตนั้น', () => {
    const s = setup();
    const sn = card(s, 'p1', no('ซอว์-สเนค'), 'hand');
    const t = put(s, 'p2', BIG, 3);
    let x = settle(summon(s, sn));
    x = effect(x, 'p1', sn, [{ do: 'removeOpponentCores', count: 1, filter: {}, to: 'reserve' }], [t]);
    expect([x.cards[t]!.cores.length, x.cards[t]!.state]).toEqual([2, 'exhausted']);
  });
  it('Q20319 / Q20321: กระบองเพชรกรรไกร [รวมร่าง] ไลฟ์คู่แข่งลดจากการโจมตี = คอร์วอยด์ 1 เม็ดไปรีเสิร์ฟ (ลด 2 ก็เม็ดเดียว)', () => {
    const s = setup();
    const a = put(s, 'p1', RED2, 1);
    brave(s, a, no('กระบองเพชรกรรไกร'));
    const before = Object.keys(s.cores).length;
    const x = finish(attack(toAttack(s), a));
    expect(Object.keys(x.cores).length).toBe(before + 1);
  });
  it('Q20324: มานาที-มาโรเดอร์ ถูกอัญเชิญ นำสปิริตรวมร่างกลับขึ้นมือ = เบรฟขึ้นมือไปด้วย', () => {
    const s = setup();
    const m = card(s, 'p1', no('สมิงระเบิด มานาที-มาโรเดอร์'), 'hand');
    const t = put(s, 'p2', BIG, 1);
    const tb = brave(s, t, BRAVE);
    const x = settle(summon(s, m), [t]);
    expect(x.players.p2.hand).toEqual(expect.arrayContaining([t, tb]));
    expect(x.choice).toBeNull();
  });
  it('Q20325 / Q20327: เพนตันเบรฟ [รวมร่าง] ถูกทำลายโดยคู่แข่ง เสื่อมสภาพสปิริตสีเหลืองของเรา 1 ตัว = คงอยู่แบบเสื่อมสภาพ', () => {
    const s = setup();
    const h = put(s, 'p1', BIG, 1);
    brave(s, h, no('เพนตันเบรฟ'));
    const y = put(s, 'p1', GEM.yellow, 1);
    const src = put(s, 'p2', DARIU, 1);
    let x = effect(s, 'p2', src, DESTROY_ONE, [h]);
    x = settle(x, [y]);
    expect(x.players.p1.field).toContain(h);
    expect([x.cards[h]!.state, x.cards[y]!.state]).toEqual(['exhausted', 'exhausted']);
  });
  it('Q20330: บูล-อาร์มส์ [รวมร่าง] BP+10000 เฉพาะระหว่างต่อสู้กับสปิริตรวมร่าง · คอรัล-จากัวร์ ทำลายตัวคอสต์ต่ำสุด', () => {
    const s = setup();
    const a = put(s, 'p1', BIG, 1);
    brave(s, a, no('บูล-อาร์มส์'));
    const t = put(s, 'p2', BIG, 1);
    brave(s, t, BRAVE);
    expect(bpOf(s, a)).toBe(13000);
    const x = settle(blockWith(settle(attack(toAttack(s), a)), t));
    expect(bpOf(x, a)).toBe(23000);
    const z = setup();
    const j = card(z, 'p1', no('คอรัล-จากัวร์'), 'hand');
    const low = put(z, 'p2', DARIU, 1);
    const high = put(z, 'p2', BIG, 1);
    const y = settle(summon(z, j), [high, low]);
    expect(y.players.p2.field).toEqual([high]);
  });
  it('Q22524: สุสานหมื่นมาร ถูกวาง แยกเบรฟที่ไม่ใช่เผ่า [ดาบกระบี่] ออกทุกฝ่าย · สปิริตคอสต์ 4/6/7 รวมร่างไม่ได้', () => {
    const s = setup();
    const nx = card(s, 'p1', no('สุสานหมื่นมาร'), 'hand');
    const h = put(s, 'p2', BIG, 3);
    const normal = brave(s, h, BRAVE);
    const sword = brave(s, put(s, 'p2', no('ราชาแห่งบรรพกาล กิกาโน-เร็กซ์'), 3), no('ดาบคู่แห่งวายุกรรโชก คามุย-ฮายาเตะ')); // คอสต์ 8 + 6
    const n = payableCost(s, db, 'p1', db.get(s.cards[nx]!.cardNo), baseCost(s, db, nx));
    const x = settle(act(s, { type: 'deployNexus', player: 'p1', cardId: nx, payment: s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul).slice(0, n), placement: [] } as never));
    expect(x.cards[h]!.braves).toEqual([]);
    expect(x.players.p2.field.some((id) => x.cards[id]!.braves.includes(sword))).toBe(true);
    expect(braveRoom(x, db, h, normal)).toBe(false); // คอสต์ 6 รวมร่างไม่ได้
    expect(braveRoom(x, db, put(x, 'p2', DARIU, 1), normal)).toBe(true); // คอสต์ 1 ได้
    void normal;
  });
  it('หมู่บ้านนินจาเขี้ยวแสง: แอทแท็คสเต็ป [กรงเล็บวิหค] / ร่างแยก BP+2000 · สวนกุหลาบย้อมชาด: ไลฟ์เราเพิ่มในแอทแท็คสเต็ปของเรา = จั่ว 1', () => {
    const s = setup();
    put(s, 'p1', no('หมู่บ้านนินจาเขี้ยวแสง'), 0);
    const b = put(s, 'p1', no('เกะนิน-สุซุเมะ'), 1); // [กรงเล็บวิหค] BP 1000
    const x = toAttack(s);
    expect(bpOf(x, b)).toBe(3000);
    const z = setup();
    put(z, 'p1', no('สวนกุหลาบย้อมชาด'), 0);
    const src = put(z, 'p1', DARIU, 1);
    const hand = z.players.p1.hand.length;
    put(z, 'p2', BIG, 1);
    const y = effect(settle(attack(toAttack(z), src)), 'p1', src, [{ do: 'gainLifeFromVoid', count: 1 }]);
    expect(y.players.p1.hand.length).toBe(hand + 1);
  });
  it('Q22534: สวนกุหลาบย้อมชาด Lv2 เมนสเต็ปของเรา สัญลักษณ์ลดคอสต์สีแดงของการ์ดสปิริต/เบรฟสีแดงในมือนับเป็นสีเหลืองด้วย', () => {
    const s = setup();
    const c = db.get(no('มังกรดาวดาบ สตาร์ดัสต์-คาลิเบิร์น')); // คอสต์ 5 ลดแดง 3
    const base = payableCost(s, db, 'p1', c);
    put(s, 'p1', no('สวนกุหลาบย้อมชาด'), 1); // Lv2: เจ็มเหลือง 1 + แดง 1
    expect(base - payableCost(s, db, 'p1', c)).toBe(2);
  });
  it('Q22535 / Q22537 / Q22538: จักรวรรดิสมุทรแอตไลอา อัญเชิญการ์ดสปิริต/เบรฟคอสต์ 0/3/4 ต้องจ่ายเพิ่ม 1 (สองใบ = 2)', () => {
    const s = setup();
    put(s, 'p1', no('จักรวรรดิสมุทรแอตไลอา'), 0);
    put(s, 'p2', no('จักรวรรดิสมุทรแอตไลอา'), 0);
    const zero = card(s, 'p1', no('คนขายยา คาร์ซา'), 'hand'); // คอสต์ 0
    const res = s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul);
    expect(() => act(s, { type: 'summon', player: 'p1', cardId: zero, payment: [], placement: res.slice(0, 1) })).toThrow();
    const x = act(s, { type: 'summon', player: 'p1', cardId: zero, payment: res.slice(0, 2), placement: res.slice(2, 3) });
    expect(x.players.p1.field).toContain(zero);
  });
});

describe('BS34 เมจิค / X', () => {
  it('Q25204 / Q25205: เจเนอเรตไฟร์ ทำลาย BP ไม่เกิน 3000 ทั้งหมด แล้วอัญเชิญการ์ดสปิริตในมือโดยถือว่าจ่ายไปแล้ว 1 ต่อตัวที่ทำลาย', () => {
    const s = setup();
    const m = card(s, 'p1', no('เจเนอเรตไฟร์'), 'hand');
    const sp = card(s, 'p1', BIG, 'hand'); // คอสต์ 6
    put(s, 'p2', DARIU, 1);
    put(s, 'p2', DARIU, 1);
    let x = mainMagic(s, m);
    const need = payableCost(s, db, 'p1', db.get(BIG));
    x = choose(x, sp);
    expect(x.choice?.kind === 'payCost' ? x.choice.cost : -1).toBe(need - 2);
    x = settle(x);
    expect(x.players.p1.field).toContain(sp);
    expect(x.players.p2.field).toEqual([]);
    // Q25205: ตัวที่ถูกทำลายแล้วกลับขึ้นมือด้วยเอฟเฟกต์เมื่อถูกทำลายของตัวเอง ไม่นับเป็นคอสต์ที่จ่ายแล้ว
    const z = setup();
    const src = put(z, 'p1', DARIU, 1);
    const sp2 = card(z, 'p1', BIG, 'hand');
    put(z, 'p2', DARIU, 1);
    const back = put(z, 'p2', no('เมทัลดี้-บัค'), 3); // Lv2: ถูกทำลาย = กลับขึ้นมือ
    z.queue = [{ controller: 'p1', sourceId: src, steps: [{ do: 'destroyAllOpponent', filter: { types: ['spirit'] } }, { do: 'summonFromHand', filter: { types: ['spirit'] }, prepaidPer: { destroyedToTrashByThis: true } } as never], paidWithSoul: false, trashWhenDone: false }];
    let y = act(z, { type: 'moveCores', player: 'p1', moves: [] } as never);
    for (let i = 0; i < 4 && y.choice && y.choice.kind !== 'payCost'; i++) y = y.choice.kind === 'card' ? choose(y, sp2) : choose(y, 0);
    expect(y.choice?.kind === 'payCost' ? y.choice.cost : -1).toBe(payableCost(z, db, 'p1', db.get(BIG)) - 1);
    y = settle(y);
    expect(y.players.p2.hand).toContain(back);
  });
  it('Q25208 / Q25210: โซลริปเปอร์ ทำลายเบรฟของสปิริตรวมร่างคู่แข่งเพื่อจั่ว 1 (ไม่มีตัวรวมร่าง = ไม่จั่ว) · Rush เจ็มฟ้ายังทำงาน', () => {
    const s = setup();
    put(s, 'p1', GEM.blue, 1);
    const a = put(s, 'p1', DARIU, 1);
    const m = card(s, 'p1', no('โซลริปเปอร์'), 'hand');
    const t = put(s, 'p2', DARIU, 1);
    const hand = s.players.p1.hand.length;
    const x = settle(flashMagic(toP1Flash(settle(attack(toAttack(s), a))), m), [t]);
    expect(x.players.p1.hand.length).toBe(hand - 1);
    expect(x.players.p2.field).not.toContain(t);
  });
  it('Q25212: ทริปเปิลเดดลี่ ทั้งสองฝ่ายต้องมีสปิริตตั้งแต่ 3 ตัว: ส่งคอร์ทั้งหมดบนสปิริตเรา 3 ตัว คู่แข่งทำเหมือนกัน', () => {
    const run = (oppCount: number) => {
      const s = setup();
      const mine = [put(s, 'p1', DARIU, 1), put(s, 'p1', DARIU, 1), put(s, 'p1', DARIU, 1), put(s, 'p1', DARIU, 1)];
      for (let i = 0; i < oppCount; i++) put(s, 'p2', DARIU, 1);
      const m = card(s, 'p1', no('ทริปเปิลเดดลี่'), 'hand');
      let x = flashMagic(toP1Flash(settle(attack(toAttack(s), mine[3]!))), m);
      if (x.choice?.kind === 'option') x = choose(x, 0);
      x = settle(x);
      return [x.players.p1.field.length, x.players.p2.field.length];
    };
    expect(run(3)).toEqual([1, 0]);
    expect(run(2)).toEqual([4, 2]);
  });
  it('Q25215: ไชนิ่งแชโดว์ เสื่อมสภาพ 1 ตัว แล้วให้ Bunshin : 2 ของ [หงส์เขี้ยวแสง เร็กคูมารุ] ของเราทำงาน', () => {
    const s = setup();
    const r = put(s, 'p1', no('หงส์เขี้ยวแสง เร็กคูมารุ'), 1);
    const m = card(s, 'p1', no('ไชนิ่งแชโดว์'), 'hand');
    const t = put(s, 'p2', DARIU, 1);
    let x = flashMagic(toP1Flash(settle(attack(toAttack(s), r))), m);
    x = settle(x, [t]);
    for (let i = 0; i < 4 && x.choice; i++) x = settle(x);
    expect(x.cards[t]!.state).toBe('exhausted');
    expect(x.players.p1.field.filter((id) => !!x.cards[id]!.realCardNo).length).toBeGreaterThanOrEqual(1);
  });
  it('Q25219: คริสตัลฟิลด์ วางบนฟิลด์: มือเราไม่รับผลเอฟเฟกต์ของคู่แข่ง และคอร์บนสปิริตเราไม่กลายเป็น 0 เม็ดโดยคู่แข่ง', () => {
    const s = setup();
    const m = card(s, 'p1', no('คริสตัลฟิลด์'), 'hand');
    const a = put(s, 'p1', DARIU, 1);
    const src = put(s, 'p2', DARIU, 1);
    let x = settle(mainMagic(s, m));
    expect(x.players.p1.fieldMagics).toEqual([m]);
    const hand = x.players.p1.hand.length;
    x = settle(effect(x, 'p2', src, [{ do: 'opponentDiscards', count: 1 }]));
    expect(x.players.p1.hand.length).toBe(hand);
    x = effect(x, 'p2', src, [{ do: 'removeOpponentCores', count: 1, filter: {}, to: 'reserve' }], [a]);
    expect(x.cards[a]!.cores.length).toBe(1);
  });
  it('Q25221 / Q25223: เฟสเชนจ์ เทิร์นนี้ไลฟ์เราไม่เหลือ 0 จากการโจมตีของสปิริตคอสต์ตั้งแต่ 4', () => {
    const s = setupP2();
    s.players.p1.life = s.players.p1.life.slice(0, 2);
    const m = card(s, 'p1', no('เฟสเชนจ์'), 'hand');
    const at = put(s, 'p2', B5000, 1); // คอสต์ 6 เจ็มแดง 2
    let x = p2Attack(s, at);
    while (x.battle?.flash && x.battle.flash.priority !== 'p1') x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
    x = settle(flashMagic(x, m));
    x = finish(x);
    expect(x.players.p1.life.length).toBe(1);
    expect(x.winner ?? null).toBeNull();
  });
  it('Q25226: ดรีมมิ่งบัตเตอร์ฟลาย คู่แข่งเป็นผู้เลือกเอฟเฟกต์ · เทิร์นละครั้ง', () => {
    const s = setup();
    const a = put(s, 'p1', GEM.purple, 1);
    const m = card(s, 'p1', no('ดรีมมิ่งบัตเตอร์ฟลาย'), 'hand');
    let x = flashMagic(toP1Flash(settle(attack(toAttack(s), a))), m);
    expect(x.choice?.player).toBe('p2');
    x = option(x, 'ฟื้นสภาพสปิริตสีม่วง/เหลือง');
    expect(x.cards[a]!.state).toBe('refresh');
  });
  it('Q25228 / Q25231: ไลฟ์เรโวลูชัน Main ไลฟ์ +1 เทิร์นละครั้ง · Rush เจ็มแดง ทำลาย BP รวมไม่เกิน 5000', () => {
    const s = setup();
    put(s, 'p1', DARIU, 1);
    const m1 = card(s, 'p1', no('ไลฟ์เรโวลูชัน'), 'hand');
    const m2 = card(s, 'p1', no('ไลฟ์เรโวลูชัน'), 'hand');
    const t1 = put(s, 'p2', DARIU, 1); // 3000
    const t2 = put(s, 'p2', B2000, 1); // 2000
    const life = s.players.p1.life.length;
    let x = mainMagic(s, m1);
    if (x.choice?.kind === 'multiCard') x = choose(x, { cards: [t1, t2] } as never);
    x = settle(x);
    expect(x.players.p1.life.length).toBe(life + 1);
    expect(x.players.p2.field).toEqual([]);
    x = settle(mainMagic(x, m2));
    expect(x.players.p1.life.length).toBe(life + 1);
  });
  it('Q25233 / Q25234: อะบิสเบรก ใช้ในเมนสเต็ปไม่ได้ · เรโซลูชัน ทำลายสปิริตเราที่ไม่ได้รวมร่างเพื่อทำลายสปิริตคู่แข่งคอสต์ไม่เกินตัวนั้น', () => {
    const s = setup();
    const ab = card(s, 'p1', no('อะบิสเบรก'), 'hand');
    expect(() => act(s, { type: 'useMagic', player: 'p1', cardId: ab, payment: s.players.p1.reserve.slice(0, 4), timing: 'flash' })).toThrow();
    const z = setup();
    const mine = put(z, 'p1', B4000, 1); // คอสต์ 3
    const a = put(z, 'p1', DARIU, 1);
    const m = card(z, 'p1', no('เรโซลูชัน'), 'hand');
    const low = put(z, 'p2', DARIU, 1); // คอสต์ 1
    const high = put(z, 'p2', BIG, 1);
    let y = flashMagic(toP1Flash(settle(attack(toAttack(z), a))), m);
    y = option(y, 'ทำลายสปิริตของเราที่ไม่ได้รวมร่าง');
    y = settle(y, [mine, high, low]);
    expect(y.players.p1.field).not.toContain(mine);
    expect(y.players.p2.field).toEqual([high]);
  });
  it('Q4425 / Q4426: กิกาโน-เร็กซ์ Rage · Rush เจ็มเขียว ฟื้นสภาพ [มังกรดิน] ทั้งหมดเทิร์นละครั้ง (ตัวเองด้วย) · Lv2 BP+5000 ต่อ [มังกรดิน]', () => {
    const s = setup();
    put(s, 'p1', GEM.green, 1);
    const g = put(s, 'p1', no('ราชาแห่งบรรพกาล กิกาโน-เร็กซ์'), 3);
    const d = put(s, 'p1', B1000, 1, 'exhausted');
    put(s, 'p2', DARIU, 1);
    const x = settle(attack(toAttack(s), g));
    expect([x.cards[g]!.state, x.cards[d]!.state]).toEqual(['refresh', 'refresh']);
    expect(bpOf(x, g)).toBe(22000);
  });
  it('Q4430 / Q4436: ซานเด-มิลเลียน [ผีอมตะ] ของเราโจมตี คู่แข่งต้องทำลายสปิริตตนเอง 1 ตัว (ไม่ใช่ตัวป้องกัน) จึงป้องกันได้', () => {
    const s = setup();
    const a = put(s, 'p1', no('สามผู้ยิ่งใหญ่แห่งยมโลก ซานเด-มิลเลียน'), 1);
    const b1 = put(s, 'p2', DARIU, 1);
    let x = settle(attack(toAttack(s), a));
    expect(blockersFor(x, db, 'p2')).toEqual([]);
    const z = setup();
    const a2 = put(z, 'p1', no('สามผู้ยิ่งใหญ่แห่งยมโลก ซานเด-มิลเลียน'), 1);
    const c1 = put(z, 'p2', DARIU, 1);
    const c2 = put(z, 'p2', DARIU, 1);
    let y = settle(blockWith(settle(attack(toAttack(z), a2)), c1));
    expect(y.players.p2.field).not.toContain(c2);
    void [b1];
  });
  it('Q4434 / Q4436: ซานเด-มิลเลียน Lv2 [ผีอมตะ] ของเราถูกทำลายโดยคู่แข่ง (แอทแท็คสเต็ปของเรา) อัญเชิญการ์ดสปิริตในแทรชที่คอสต์ต่ำกว่าได้ ไม่จ่ายคอสต์', () => {
    const s = setup();
    put(s, 'p1', no('สามผู้ยิ่งใหญ่แห่งยมโลก ซานเด-มิลเลียน'), 3);
    const u = put(s, 'p1', no('โบน-แบร์'), 1); // [ผีอมตะ] คอสต์ 5 BP 4000
    const low = card(s, 'p1', B4000, 'trashCards'); // คอสต์ 3
    const blocker = put(s, 'p2', BIG, 1);
    put(s, 'p2', DARIU, 1);
    let x = finish(attack(toAttack(s), u), blocker, [low]);
    expect(x.players.p1.field).not.toContain(u);
    expect(x.players.p1.field).toContain(low);
  });
  it('Q4439: เร็กคูมารุ ถูกอัญเชิญ Bunshin 2 · Lv3 โจมตี เสื่อมสภาพ 1 ตัว + Charge ของตัวเอง = 2 ตัว', () => {
    const s = setup();
    const r = put(s, 'p1', no('หงส์เขี้ยวแสง เร็กคูมารุ'), 4);
    const e1 = put(s, 'p2', DARIU, 1);
    const e2 = put(s, 'p2', DARIU, 1);
    const x = settle(attack(toAttack(s), r), [e1, e2]);
    expect([x.cards[e1]!.state, x.cards[e2]!.state]).toEqual(['exhausted', 'exhausted']);
    const z = setup();
    const h = card(z, 'p1', no('หงส์เขี้ยวแสง เร็กคูมารุ'), 'hand');
    let y = summon(z, h);
    y = option(y, 'Bunshin: นำใบบนสุดเด็ค 2 ใบ');
    y = settle(y);
    expect(y.players.p1.field.filter((id) => !!y.cards[id]!.realCardNo)).toHaveLength(2);
  });
  it('Q4441 / Q4442: ดาร์กเนส-กริฟฟอน ถูกอัญเชิญ นำกลับมือไม่เกิน 2 ตัว · [รวมร่าง] Lv2 ต่อสู้ ฟื้นสภาพเทิร์นละครั้ง', () => {
    const s = setup();
    const g = card(s, 'p1', no('สมิงจักรกลจักรพรรดิดำ ดาร์กเนส-กริฟฟอน'), 'hand');
    const t1 = put(s, 'p2', DARIU, 1);
    const t2 = put(s, 'p2', DARIU, 1);
    const x = settle(summon(s, g), [t1, t2]);
    expect(x.players.p2.field).toEqual([]);
    const z = setup();
    const a = put(z, 'p1', no('สมิงจักรกลจักรพรรดิดำ ดาร์กเนส-กริฟฟอน'), 2);
    brave(z, a, BRAVE);
    put(z, 'p2', DARIU, 1);
    const y = settle(attack(toAttack(z), a));
    expect(y.cards[a]!.state).toBe('refresh');
  });
  it('Q4445 / Q4446: เคออส-เพกาซารอส Lv3 Holy Life: ส่งคอร์ไลฟ์คู่แข่งลงแทรชแทนการเพิ่มไลฟ์เราได้', () => {
    const s = setup();
    const a = put(s, 'p1', no('สัตว์เทพร้าย เคออส-เพกาซารอส'), 3);
    put(s, 'p1', no('สัตว์เทพร้าย เคออส-เพกาซารอส'), 1);
    const life = [s.players.p1.life.length, s.players.p2.life.length];
    let x = attack(toAttack(s), a);
    for (let i = 0; i < 12 && (x.battle || x.choice); i++) {
      if (x.choice?.kind === 'option' && x.choice.options.some((o) => o.startsWith('ส่งคอร์ไลฟ์คู่แข่ง'))) x = option(x, 'ส่งคอร์ไลฟ์คู่แข่ง');
      else if (x.choice) x = settle(x);
      else if (x.battle?.flash) x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
      else if (x.battle?.step === 'declareBlock') x = act(x, { type: 'noBlock', player: 'p2' });
    }
    expect([x.players.p1.life.length, x.players.p2.life.length]).toEqual([life[0], life[1]! - 2]);
  });
  it('Q4447 / Q4451: ดูแรนซัม Great Crush ทิ้งเด็คคู่แข่ง 5 ใบต่อ Lv · [วิญญาณนักรบ] ของเรา BP+5000 (ตัวเองด้วย) · Lv2 ให้ Great Crush กับตัวคอสต์ตั้งแต่ 5', () => {
    const s = setup();
    const d = put(s, 'p1', no('มหาเทพจักรพรรดิสมุทร ดูแรนซัม'), 4); // Lv2
    const ally = put(s, 'p1', no('ขุนพลหายนะ นากูเรียส'), 1); // [วิญญาณนักรบ] คอสต์ 7 · Charge ทิ้งเด็ค +1
    expect(bpOf(s, d)).toBe(20000);
    const deck = s.players.p2.deck.length;
    let x = finish(attack(toAttack(s), d));
    expect(deck - x.players.p2.deck.length).toBe(11);
    const deck2 = x.players.p2.deck.length;
    x = finish(attack(x, ally));
    expect(deck2 - x.players.p2.deck.length).toBe(6);
  });
});

describe('BS34 บรรทัดที่เพิ่มทีหลัง', () => {
  it('Q22523: เทือกเขาดาบศักดิ์สิทธิ์ Lv2 แอทแท็คสเต็ปของเรา สปิริตรวมร่างคอสต์ตั้งแต่ 13 ตกเป็นเป้าของเอฟเฟกต์สปิริต/เมจิคคู่แข่ง = ทิ้งการ์ดในมือ 1 ใบเพื่อไม่รับผล', () => {
    const run = (discard: boolean, cost13: boolean) => {
      const s = setup();
      put(s, 'p1', no('เทือกเขาดาบศักดิ์สิทธิ์'), 1);
      const a = put(s, 'p1', DARIU, 1);
      const t = put(s, 'p1', cost13 ? no('ราชาแห่งบรรพกาล กิกาโน-เร็กซ์') : BIG, 1); // คอสต์ 8 / 6
      brave(s, t, no('มังกรดาวดาบ สตาร์ดัสต์-คาลิเบิร์น')); // เบรฟคอสต์ 5
      const src = put(s, 'p2', DARIU, 1);
      const hand = s.players.p1.hand.length;
      let x = settle(attack(toAttack(s), a));
      x.queue = [{ controller: 'p2', sourceId: src, steps: [{ do: 'destroyChosenOpponent', filter: { hasBraves: true } }], paidWithSoul: false, trashWhenDone: false }];
      x = act(x, { type: 'passFlash', player: x.battle!.flash!.priority });
      for (let i = 0; i < 8 && x.choice; i++) {
        if (x.choice.kind === 'option' && x.choice.options.some((o) => o.startsWith('ทิ้งการ์ดในมือ 1 ใบ'))) {
          expect(x.choice.player).toBe('p1');
          x = option(x, discard ? 'ทิ้งการ์ดในมือ 1 ใบ' : 'ไม่ทิ้ง');
        } else if (x.choice.kind === 'card') x = choose(x, x.choice.candidates.includes(t) ? t : x.choice.candidates[0]!);
        else x = settle(x);
      }
      return [x.players.p1.field.includes(t), hand - x.players.p1.hand.length];
    };
    expect(run(true, true)).toEqual([true, 1]);
    expect(run(false, true)).toEqual([false, 0]);
    expect(run(true, false)).toEqual([false, 0]); // คอสต์ 11 ไม่ถึง 13 = ไม่ถาม
  });
});
