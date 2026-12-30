/** ชุด SD17 (Structure Deck ภาค Sword Eyes) · เทสต์ตาม Q&A ทางการอ้างเลข Q ในชื่อเทสต์ */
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
  const id = `b17-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `b17-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: false };
    return coreId;
  });
  s.cards[id] = { id, cardNo, owner: player, state, cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function card(s: GameState, player: PlayerId, cardNo: string, zone: 'hand' | 'trashCards'): string {
  const id = `b17-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player][zone].push(id);
  return id;
}
/** เบรฟรวมร่างกับ host */
function brave(s: GameState, host: string, cardNo: string): string {
  const id = `b17-card-${++seq}`;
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
const set = db.all().filter((c) => c.set === 'SD17');
/** สปิริตไม่มีเอฟเฟกต์ สีเดียว เจ็มสีนั้น 1 เม็ด (เงื่อนไข Rush) */
const plain = (color: string) => db.all().find((c) => c.type === 'spirit' && c.effects.length === 0 && c.colors.length === 1 && c.colors[0] === color && (c.symbols as Record<string, number>)[color] === 1 && !c.cardNo.startsWith('SMP'))!.cardNo;
const GEM = { red: DARIU, purple: plain('purple'), green: plain('green'), white: plain('white'), yellow: plain('yellow'), blue: plain('blue') };
const magicOf = (color: string) => db.all().find((c) => c.type === 'magic' && c.colors.length === 1 && c.colors[0] === color && !c.burst && c.set !== 'SD17')!;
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

describe('ข้อมูลชุด SD17', () => {
  it('มี 17 ใบ และทุกบรรทัดเอฟเฟกต์มีสคริปต์', () => {
    expect(set).toHaveLength(17);
    const missing = set.flatMap((c) => c.effects.map((_, i) => i).filter((i) => !c.abilities.some((a) => a.source === i)).map((i) => `${c.name}#${i}`));
    expect(missing).toEqual([]);
    for (const c of set) if (c.effects.length > 0) expect(c.abilities.length, c.name).toBeGreaterThan(0);
  });
  it('Q24176 / Q21608: ดาราจักรมืดยามสนธยามีเจ็มแดง 1 เขียว 1 · ซิลวีดไม่มีเจ็ม', () => {
    expect(db.get(no('ดาราจักรมืดยามสนธยา')).symbols).toEqual({ red: 1, green: 1 });
    expect(db.get(no('มังกรจักรกลเกราะ ซิลวีด')).symbols).toEqual({});
  });
});

describe('SD17', () => {
  it('Q16655 / Q16658: พินาโคชาซอรัสเป็นสีแดงและเขียว · ดาร์ก-ไดโนนิกซอร์ตั้งแต่ Lv2 · เจ็มนับเป็นเงื่อนไข Rush เขียว', () => {
    const s = setup();
    const a = put(s, 'p1', no('พินาโคชาซอรัส'), 1);
    const d1 = put(s, 'p1', no('ดาร์ก-ไดโนนิกซอร์'), 1);
    const d2 = put(s, 'p1', no('ดาร์ก-ไดโนนิกซอร์'), 2);
    expect(cardColors(s, db, a).sort()).toEqual(['green', 'red']);
    expect(cardColors(s, db, d1)).toEqual(['red']);
    expect(cardColors(s, db, d2).sort()).toEqual(['green', 'red']);
  });
  it('Q16662: บรอนซอร์ดซอรัส ถูกอัญเชิญ ทำลายเน็กซัสคู่แข่ง 1 ใบ · Rush เจ็มเขียว = คอร์จากวอยด์ 1 เม็ดบนตัวเอง', () => {
    const run = (green: boolean) => {
      const s = setup();
      if (green) put(s, 'p1', GEM.green, 1);
      const n = put(s, 'p2', NEXUS, 0);
      const b = card(s, 'p1', no('บรอนซอร์ดซอรัส'), 'hand');
      const x = settle(summon(s, b), [n]);
      return [x.players.p2.field.includes(n), x.cards[b]!.cores.length];
    };
    expect(run(false)).toEqual([false, 1]);
    expect(run(true)).toEqual([false, 2]);
  });
  it('Q16663 / Q16674: เพโดเพนเนอร์ / ดาร์ก-ไทแรนโนซอเรอร์ Lv2 แอทแท็คสเต็ปของเรา [มังกรดิน] ทั้งหมด BP+ รวมตัวเอง · เมนสเต็ปไม่ได้', () => {
    const s = setup();
    const p = put(s, 'p1', no('มังกรขนนก เพโดเพนเนอร์'), 1); // 3000
    const t = put(s, 'p1', no('มังกรแห่งความมืด ดาร์ก-ไทแรนโนซอเรอร์'), 3); // 7000
    const o = put(s, 'p1', GEM.green, 1);
    const base = bpOf(s, o);
    expect([bpOf(s, p), bpOf(s, t)]).toEqual([3000, 7000]);
    const x = toAttack(s);
    expect([bpOf(x, p), bpOf(x, t), bpOf(x, o)]).toEqual([8000, 12000, base]);
  });
  it('Q16661: สเตโกดีตา / ซิลวีด [รวมร่าง] Rage = คู่แข่งต้องป้องกันถ้าทำได้', () => {
    const s = setup();
    const a = put(s, 'p1', no('มังกรดาบ สเตโกดีตา'), 1);
    put(s, 'p2', DARIU, 1);
    let x = settle(attack(toAttack(s), a));
    while (x.battle?.flash) x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
    expect(() => act(x, { type: 'noBlock', player: 'p2' })).toThrow();
    const z = setup();
    const h = put(z, 'p1', no('แลนซ์โมซอรัส'), 1);
    brave(z, h, no('มังกรจักรกลเกราะ ซิลวีด'));
    put(z, 'p2', DARIU, 1);
    let y = settle(attack(toAttack(z), h));
    while (y.battle?.flash) y = act(y, { type: 'passFlash', player: y.battle.flash.priority });
    expect(() => act(y, { type: 'noBlock', player: 'p2' })).toThrow();
    expect(bpOf(z, h)).toBe(8000);
  });
  it('แลมบีออส Lv2 โจมตี จั่ว 1 ใบ · เทราสแลชเชอร์ โจมตี BP+3000 + Rush คอร์จากวอยด์', () => {
    const s = setup();
    const l = put(s, 'p1', no('มังกรเกรี้ยว แลมบีออส'), 3);
    const hand = s.players.p1.hand.length;
    expect(settle(attack(toAttack(s), l)).players.p1.hand.length).toBe(hand + 1);
    const z = setup();
    put(z, 'p1', GEM.green, 1);
    const t = put(z, 'p1', no('เทราสแลชเชอร์'), 1);
    const x = settle(attack(toAttack(z), t));
    expect([bpOf(x, t), x.cards[t]!.cores.length]).toEqual([6000, 2]);
  });
  it('Q16668: โมโนฟอร์ซซอรัส Rush เจ็มเขียว การโจมตีครั้งแรกของเทิร์นเรา = ฟื้นสภาพ · ครั้งที่สองไม่ฟื้น', () => {
    const run = (green: boolean, first: boolean) => {
      const s = setup();
      if (green) put(s, 'p1', GEM.green, 1);
      const o = put(s, 'p1', DARIU, 1);
      const m = put(s, 'p1', no('โมโนฟอร์ซซอรัส'), 1);
      let x = toAttack(s);
      if (!first) x = finish(attack(x, o));
      x = settle(attack(x, m));
      return x.cards[m]!.state;
    };
    expect([run(true, true), run(false, true), run(true, false)]).toEqual(['refresh', 'exhausted', 'exhausted']);
  });
  it('สไตราโกน Lv2 โจมตี ทำลายสปิริตคู่แข่ง BP ไม่เกิน BP ของตัวเอง 1 ตัว', () => {
    const s = setup();
    const a = put(s, 'p1', no('มังกรทะลวง สไตราโกน'), 3); // 6000
    const low = put(s, 'p2', B5000, 1);
    const big = put(s, 'p2', BIG, 1);
    const x = settle(attack(toAttack(s), a), [big, low]);
    expect([x.players.p2.field.includes(low), x.players.p2.field.includes(big)]).toEqual([false, true]);
  });
  it('ซิลวีด ถูกอัญเชิญ นำการ์ดสปิริตที่มี Rush ในแทรชเรา 1 ใบกลับขึ้นมือ (ไม่มี Rush = เลือกไม่ได้)', () => {
    const s = setup();
    const r = card(s, 'p1', no('บรอนซอร์ดซอรัส'), 'trashCards');
    const n = card(s, 'p1', no('แลนซ์โมซอรัส'), 'trashCards');
    const b = card(s, 'p1', no('มังกรจักรกลเกราะ ซิลวีด'), 'hand');
    const x = settle(summon(s, b), [n, r]);
    expect([x.players.p1.hand.includes(r), x.players.p1.hand.includes(n)]).toEqual([true, false]);
  });
  it('Q24173 / Q24175: ป่าดึกดำบรรพ์ ชนะการเทียบ BP ในแอทแท็คสเต็ปของเรา จั่ว 1 ใบ · Lv2 สปิริตเราถูกทำลายโดยคู่แข่ง นำ [มังกรดิน] ในแทรชขึ้นมือ (ตัวที่เพิ่งถูกทำลายเลือกไม่ได้)', () => {
    const s = setup();
    put(s, 'p1', no('ป่าดึกดำบรรพ์'), 0);
    const a = put(s, 'p1', BIG, 1);
    const d = put(s, 'p2', DARIU, 1);
    const hand = s.players.p1.hand.length;
    const x = finish(attack(toAttack(s), a), d);
    expect(x.players.p2.field).not.toContain(d);
    expect(x.players.p1.hand.length).toBe(hand + 1);
    const z = setup();
    put(z, 'p1', no('ป่าดึกดำบรรพ์'), 1);
    const old = card(z, 'p1', no('แลนซ์โมซอรัส'), 'trashCards');
    const v = put(z, 'p1', no('พินาโคชาซอรัส'), 1);
    const src = put(z, 'p2', DARIU, 1);
    const y = effect(z, 'p2', src, [{ do: 'destroyChosenOpponent', filter: {} }], [v, old]);
    expect(y.players.p1.hand).toContain(old);
    expect(y.players.p1.hand).not.toContain(v);
    expect(y.players.p1.trashCards).toContain(v);
  });
  it('ดาราจักรมืดยามสนธยา Lv2 เอนด์สเต็ปของเรา ฟื้นสภาพ [มังกรดิน] ของเรา 3 ตัว', () => {
    const s = setup();
    put(s, 'p1', no('ดาราจักรมืดยามสนธยา'), 2);
    const ids = [0, 1, 2].map(() => put(s, 'p1', no('แลนซ์โมซอรัส'), 1, 'exhausted'));
    const other = put(s, 'p1', GEM.green, 1, 'exhausted');
    const x = settle(act(toAttack(s), { type: 'endAttackStep', player: 'p1' }), ids);
    void x;
    const log = x.log.filter((e) => e.type === 'cardRefreshed' && ids.includes((e as { cardId: string }).cardId));
    expect(log.length).toBe(3);
    expect(x.log.some((e) => e.type === 'cardRefreshed' && (e as { cardId: string }).cardId === other && x.turnPlayer === 'p1')).toBe(false);
  });
  it('จูราสสิกเฟลม ทำลาย BP ไม่เกิน 3000 · Rush เสื่อมสภาพ 1 ตัว', () => {
    const s = setup();
    put(s, 'p1', GEM.green, 1);
    const m = card(s, 'p1', no('จูราสสิกเฟลม'), 'hand');
    const low = put(s, 'p2', DARIU, 1);
    const big = put(s, 'p2', BIG, 1);
    const a = put(s, 'p1', DARIU, 1);
    const x = settle(flashMagic(toP1Flash(settle(attack(toAttack(s), a))), m), [low, big]);
    expect(x.players.p2.field).not.toContain(low);
    expect(x.cards[big]!.state).toBe('exhausted');
  });
  it('Q26554 / Q26555: ไดโนไครซิส ทำลาย BP รวมไม่เกิน 5000 กี่ตัวก็ได้ · Rush ฟื้นสภาพสปิริตเราที่มีเจ็ม 1 เม็ด 2 ตัว', () => {
    const s = setup();
    const g = put(s, 'p1', GEM.green, 1, 'exhausted');
    const two = put(s, 'p1', B5000, 1, 'exhausted'); // เจ็ม 2 เม็ด
    const m = card(s, 'p1', no('ไดโนไครซิส'), 'hand');
    const t1 = put(s, 'p2', DARIU, 1); // 3000
    const t2 = put(s, 'p2', B2000, 1);
    const t3 = put(s, 'p2', DARIU, 1);
    const a = put(s, 'p1', DARIU, 1);
    let x = flashMagic(toP1Flash(settle(attack(toAttack(s), a))), m);
    for (let i = 0; i < 6 && x.choice; i++) {
      if (x.choice.kind === 'multiCard') x = choose(x, { cards: x.choice.candidates.filter((c) => [t1, t2].includes(c)).length ? [t1, t2].filter((c) => x.choice!.kind === 'multiCard' && (x.choice as { candidates: string[] }).candidates.includes(c)) : (x.choice as { candidates: string[] }).candidates.slice(0, 2) } as never);
      else x = settle(x, [g]);
    }
    expect([x.players.p2.field.includes(t1), x.players.p2.field.includes(t2), x.players.p2.field.includes(t3)]).toEqual([false, false, true]);
    expect([x.cards[g]!.state, x.cards[two]!.state]).toEqual(['refresh', 'exhausted']);
  });
  it('Q26556: รัชดรอว์ [Main] จั่ว 2 แล้วเปิด 2 ใบ นำการ์ดที่มี Rush 1 ใบขึ้นมือ ที่เหลือกลับบนสุดเด็ค · [Flash] BP+3000', () => {
    const s = setup();
    const m = card(s, 'p1', no('รัชดรอว์'), 'hand');
    const d = s.players.p1.deck;
    const r = top(s, 'p1', no('บรอนซอร์ดซอรัส'));
    // เด็ค: [r, …] จั่ว 2 ใบก่อน = วางการ์ด Rush ไว้ลำดับที่ 3
    s.players.p1.deck = [d[0]!, d[1]!, r, ...d.slice(2).filter((c) => c !== r)];
    const rest = s.players.p1.deck[3]!;
    const hand = s.players.p1.hand.length;
    const x = settle(mainMagic(s, m), [r]);
    expect(x.players.p1.hand).toContain(r);
    expect(x.players.p1.hand.length).toBe(hand - 1 + 3);
    expect(x.players.p1.deck[0]).toBe(rest);
  });
  it('Q16673 / Q16675: ดาร์ก-ไทแรนโนซอเรอร์ โจมตี ทำลาย BP ไม่เกินตัวเอง · Rush เขียว ชนะการเทียบ BP = ไลฟ์คู่แข่ง 1 เม็ดไปรีเสิร์ฟ', () => {
    const run = (green: boolean) => {
      const s = setup();
      if (green) put(s, 'p1', GEM.green, 1);
      const t = put(s, 'p1', no('มังกรแห่งความมืด ดาร์ก-ไทแรนโนซอเรอร์'), 1); // 5000
      const low = put(s, 'p2', B2000, 1);
      const blk = put(s, 'p2', GEM.green, 1);
      const life = s.players.p2.life.length;
      const x = finish(attack(toAttack(s), t), blk, [low]);
      return [x.players.p2.field.includes(low), x.players.p2.field.includes(blk), life - x.players.p2.life.length];
    };
    expect(run(false)).toEqual([false, false, 0]);
    expect(run(true)).toEqual([false, false, 1]);
  });
});
