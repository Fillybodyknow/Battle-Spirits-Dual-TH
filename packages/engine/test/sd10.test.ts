/** ชุด SD10 (Structure Deck ภาค Sword Eyes) · เทสต์ตาม Q&A ทางการอ้างเลข Q ในชื่อเทสต์ */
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
  const id = `sd10-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `sd10-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: false };
    return coreId;
  });
  s.cards[id] = { id, cardNo, owner: player, state, cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function card(s: GameState, player: PlayerId, cardNo: string, zone: 'hand' | 'trashCards'): string {
  const id = `sd10-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player][zone].push(id);
  return id;
}
/** เบรฟรวมร่างกับ host */
function brave(s: GameState, host: string, cardNo: string): string {
  const id = `sd10-card-${++seq}`;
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
const set = db.all().filter((c) => c.set === 'SD10');
/** สปิริตไม่มีเอฟเฟกต์ สีเดียว เจ็มสีนั้น 1 เม็ด (เงื่อนไข Rush) */
const plain = (color: string) => db.all().find((c) => c.type === 'spirit' && c.effects.length === 0 && c.colors.length === 1 && c.colors[0] === color && (c.symbols as Record<string, number>)[color] === 1 && !c.cardNo.startsWith('SMP'))!.cardNo;
const GEM = { red: DARIU, purple: plain('purple'), green: plain('green'), white: plain('white'), yellow: plain('yellow'), blue: plain('blue') };
const magicOf = (color: string) => db.all().find((c) => c.type === 'magic' && c.colors.length === 1 && c.colors[0] === color && !c.burst && c.set !== 'SD10')!;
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

describe('ข้อมูลชุด SD10', () => {
  it('มี 17 ใบ และทุกบรรทัดเอฟเฟกต์มีสคริปต์', () => {
    expect(set).toHaveLength(17);
    const missing = set.flatMap((c) => c.effects.map((_, i) => i).filter((i) => !c.abilities.some((a) => a.source === i)).map((i) => `${c.name}#${i}`));
    expect(missing).toEqual([]);
    for (const c of set) if (c.effects.length > 0) expect(c.abilities.length, c.name).toBeGreaterThan(0);
  });
  it('Q21583: ดัสต์เวิร์ลไม่มีเจ็ม สีแดง', () => {
    expect(db.get(no('ดัสต์เวิร์ล')).symbols).toEqual({});
    expect(db.get(no('ดัสต์เวิร์ล')).colors).toEqual(['red']);
  });
});

describe('SD10', () => {
  it('Q16585: Charge เพิ่มขอบเขต [เอฟเฟกต์ทำลาย BP] +1000 ต่อใบ · ไชนิ่ง-ดราก้อน Lv3 นับของตัวเอง', () => {
    const run = (cores: number, extra: boolean) => {
      const s = setup();
      if (extra) put(s, 'p1', no('ไลท์-เบลดรา'), 1);
      const a = put(s, 'p1', no('มังกรเจิดจรัส ไชนิ่ง-ดราก้อน'), cores);
      const t = put(s, 'p2', GEM.green, 1);
      const bp = bpOf(s, t);
      const x = settle(attack(toAttack(s), a), [t]);
      return [bp, x.players.p2.field.includes(t)];
    };
    const bp = run(3, false)[0] as number;
    expect(bp).toBeGreaterThan(0);
    // Lv2 ขอบเขต 5000 · +ไลท์-เบลดรา 6000 · Lv3 ของตัวเอง 6000 · ทั้งคู่ 7000
    expect([5000, 6000, 6000, 7000].map((lim, i) => bp <= lim)).toEqual([run(3, false)[1], run(3, true)[1], run(4, false)[1], run(4, true)[1]].map((on) => !on));
  });
  it('ซีสโมกเกอร์ ถูกทำลาย ทำลาย BP ไม่เกิน 4000 · ซูเปอร์เซลล์ ถูกอัญเชิญ ทำลาย 2 ตัว', () => {
    const s = setup();
    const v = put(s, 'p1', no('มังกรไอน้ำ ซีสโมกเกอร์'), 1);
    const t = put(s, 'p2', DARIU, 1);
    const src = put(s, 'p2', DARIU, 1);
    const x = effect(s, 'p2', src, [{ do: 'destroyChosenOpponent', filter: {} }], [v, t]);
    expect(x.players.p2.field).not.toContain(t);
    const z = setup();
    const c = card(z, 'p1', no('มังกรฟ้าคะนอง ซูเปอร์เซลล์-ดรากูน'), 'hand');
    const a = put(z, 'p2', DARIU, 1);
    const b = put(z, 'p2', B2000, 1);
    let y = summon(z, c);
    for (let i = 0; i < 4 && y.choice; i++) y = y.choice.kind === 'multiCard' ? choose(y, { cards: [a, b] } as never) : settle(y, [a, b]);
    expect([y.players.p2.field.includes(a), y.players.p2.field.includes(b)]).toEqual([false, false]);
  });
  it('Q16580 / Q16583: แอนนูลาร์ แอทแท็คสเต็ปของเรา ตัวที่มี Charge (ที่เลเวลตอนนั้น) BP+2000 · ซูเปอร์เซลล์ Lv2 โจมตี BP+2000 ต่อตัวที่มี Charge', () => {
    const s = setup();
    const an1 = put(s, 'p1', no('ดราก้อน-แอนนูลาร์'), 1); // Lv1 ไม่มี Charge
    const an2 = put(s, 'p1', no('ดราก้อน-แอนนูลาร์'), 2); // Lv2 มี Charge
    const b = put(s, 'p1', no('บรอนซ์-เวิร์ม'), 1);
    const sc = put(s, 'p1', no('มังกรฟ้าคะนอง ซูเปอร์เซลล์-ดรากูน'), 3); // 6000
    const x = toAttack(s);
    // แอนนูลาร์ 2 ใบ = +2000 สองครั้ง
    expect([bpOf(x, an1), bpOf(x, an2), bpOf(x, b)]).toEqual([3000, 8000, 7000]);
    const y = settle(attack(x, sc));
    expect(bpOf(y, sc)).toBe(6000 + 2000 * 2);
    expect(bpOf(x, sc)).toBe(6000);
  });
  it('ซันพิลลาร์ ถูกอัญเชิญ นำการ์ดสปิริต/เบรฟเผ่า [มังกรดวงดาว] ในแทรชขึ้นมือ', () => {
    const s = setup();
    const b = card(s, 'p1', no('ดัสต์เวิร์ล'), 'trashCards');
    const c = card(s, 'p1', no('ซันพิลลาร์-ดราก้อน'), 'hand');
    expect(settle(summon(s, c), [b]).players.p1.hand).toContain(b);
  });
  it('Q21585: ดัสต์เวิร์ลรวมร่างได้กับตัวที่มี Charge ที่เลเวลตอนนั้น · เลเวลลดจน Charge หาย = แยกออก', () => {
    const s = setup();
    const lv1 = put(s, 'p1', no('มังกรเจิดจรัส ไชนิ่ง-ดราก้อน'), 1);
    const lv3 = put(s, 'p1', no('มังกรเจิดจรัส ไชนิ่ง-ดราก้อน'), 4);
    const d = db.get(no('ดัสต์เวิร์ล'));
    expect([braveFits(d, db.get(s.cards[lv1]!.cardNo), { state: s, db, hostId: lv1 }), braveFits(d, db.get(s.cards[lv3]!.cardNo), { state: s, db, hostId: lv3 })]).toEqual([false, true]);
    const b = brave(s, lv3, no('ดัสต์เวิร์ล'));
    const cores = s.cards[lv3]!.cores;
    const x = settle(act(s, { type: 'moveCores', player: 'p1', moves: cores.slice(0, 3).map((c) => ({ coreId: c, to: { zone: 'reserve' } })) } as never));
    expect(x.cards[lv3]!.braves).toEqual([]);
    expect(x.players.p1.field.includes(b) || x.players.p1.trashCards.includes(b)).toBe(true);
  });
  it('ดัสต์เวิร์ล ถูกอัญเชิญ ทำลายเน็กซัส · [รวมร่าง] โจมตี ทำลาย BP ไม่เกิน 3000 (+Charge ของผู้รวมร่าง)', () => {
    const s = setup();
    const h = put(s, 'p1', no('บรอนซ์-เวิร์ม'), 1);
    brave(s, h, no('ดัสต์เวิร์ล'));
    const t = put(s, 'p2', B4000, 1);
    const x = settle(attack(toAttack(s), h), [t]);
    expect(x.players.p2.field).not.toContain(t);
  });
  it('Q24164: นครดาราแห่งแมกมาปะทุ Lv2 ทำลายสปิริตคู่แข่งด้วยเอฟเฟกต์ของสปิริตเรา จั่ว 1 ใบ (2 ตัวพร้อมกัน = 1 ใบ)', () => {
    const s = setup();
    put(s, 'p1', no('นครดาราแห่งแมกมาปะทุ'), 2);
    const src = put(s, 'p1', DARIU, 1);
    const a = put(s, 'p2', B2000, 1);
    const b = put(s, 'p2', B2000, 1);
    put(s, 'p2', BIG, 1);
    const hand = s.players.p1.hand.length;
    const x = effect(settle(attack(toAttack(s), src)), 'p1', src, [{ do: 'destroyAllOpponent', filter: { maxBp: 2000 } }]);
    expect([x.players.p2.field.includes(a), x.players.p2.field.includes(b)]).toEqual([false, false]);
    expect(x.players.p1.hand.length).toBe(hand + 1);
  });
  it('Q24168 / Q24166: แท่นยิงมังกร ไลฟ์เราลดจากการโจมตี ทำลายผู้โจมตี BP ไม่เกิน 5000 (+Charge) · Lv2 ตัวที่มี Charge ทำลายสปิริตคู่แข่ง = ทำลายเน็กซัส', () => {
    const run = (charge: boolean, bp6000: boolean) => {
      const s = setupP2();
      put(s, 'p1', no('แท่นยิงมังกรมุ่งสู่ฟ้า'), 0);
      if (charge) put(s, 'p1', no('ไลท์-เบลดรา'), 1, 'exhausted');
      const a = put(s, 'p2', bp6000 ? B5000 : DARIU, bp6000 ? 1 : 1);
      const bp = bpOf(s, a);
      const x = finish(p2Attack(s, a));
      return [bp, x.players.p2.field.includes(a)];
    };
    expect(run(false, false)).toEqual([3000, false]);
    expect(run(false, true)).toEqual([5000, false]);
    const s = setup();
    put(s, 'p1', no('แท่นยิงมังกรมุ่งสู่ฟ้า'), 1);
    const h = put(s, 'p1', no('มังกรเพลิงหมุน ไฟร์สตอร์ม'), 1); // ไม่มี Charge
    const c = put(s, 'p1', no('มังกรเจิดจรัส ไชนิ่ง-ดราก้อน'), 4); // Lv3 มี Charge
    const n = put(s, 'p2', NEXUS, 0);
    const t1 = put(s, 'p2', DARIU, 1);
    const t2 = put(s, 'p2', DARIU, 1);
    let x = settle(attack(toAttack(s), h), [t1]);
    expect(x.players.p2.field).toContain(n);
    x = finish(x);
    x = settle(attack(x, c), [t2, n]);
    expect(x.players.p2.field).not.toContain(n);
  });
  it('Q26531: ไฟร์วอลล์ ใช้ได้เฉพาะแอทแท็คสเต็ปของคู่แข่ง ทำลายสปิริตสีแดงของเรา = จบการต่อสู้แล้วจบแอทแท็คสเต็ป', () => {
    const s = setupP2();
    const m = card(s, 'p1', no('ไฟร์วอลล์'), 'hand');
    const red = put(s, 'p1', DARIU, 1);
    const a = put(s, 'p2', DARIU, 1);
    put(s, 'p2', DARIU, 1);
    let x = p2Attack(s, a);
    while (x.battle?.flash && x.battle.flash.priority !== 'p1') x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
    x = settle(flashMagic(x, m, 'p1'), [red]);
    expect(x.players.p1.field).not.toContain(red);
    x = finish(x);
    expect(x.phase === 'attack' && x.turnPlayer === 'p2').toBe(false);
  });
  it('Q26532: ชาร์จดรอว์ จั่ว 2 เปิด 2 นำการ์ดที่มี Charge ทั้งหมดขึ้นมือ ที่เหลือกลับบนสุดเด็ค', () => {
    const s = setup();
    const m = card(s, 'p1', no('ชาร์จดรอว์'), 'hand');
    const d = s.players.p1.deck;
    const r1 = top(s, 'p1', no('ไลท์-เบลดรา'));
    const r2 = top(s, 'p1', no('บรอนซ์-เวิร์ม'));
    s.players.p1.deck = [d[0]!, d[1]!, r1, r2, ...d.slice(2).filter((c) => c !== r1 && c !== r2)];
    const hand = s.players.p1.hand.length;
    const x = settle(mainMagic(s, m));
    expect(x.players.p1.hand).toEqual(expect.arrayContaining([r1, r2]));
    expect(x.players.p1.hand.length).toBe(hand - 1 + 4);
  });
  it('ไชนิ่ง-ดราก้อน ถูกอัญเชิญ อัญเชิญการ์ดเบรฟสีแดงในมือโดยไม่จ่ายคอสต์', () => {
    const s = setup();
    const b = card(s, 'p1', no('ดัสต์เวิร์ล'), 'hand');
    const c = card(s, 'p1', no('มังกรเจิดจรัส ไชนิ่ง-ดราก้อน'), 'hand');
    const x = settle(summon(s, c), [b]);
    expect(x.players.p1.field.includes(b) || x.cards[c]!.braves.includes(b)).toBe(true);
  });
});
