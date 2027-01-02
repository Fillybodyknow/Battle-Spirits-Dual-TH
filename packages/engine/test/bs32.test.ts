/** ชุด BS32 = การ์ดพิมพ์ BS20 (ภาค Sword Eyes ชุดที่ 2) · เทสต์ตาม Q&A ทางการอ้างเลข Q ในชื่อเทสต์ */
import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import type { Step } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src';
import { hasUnblockableEffect } from '../src/rules';
import { baseCost, blockersFor, burstBlocked, canAttackWith, cardColors, cardLevel, effectBlocked, effectsNegated, magicBanned, currentBp, fieldSymbols, payableCost } from '../src/rules';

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
  const id = `b32-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `b32-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: false };
    return coreId;
  });
  s.cards[id] = { id, cardNo, owner: player, state, cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function card(s: GameState, player: PlayerId, cardNo: string, zone: 'hand' | 'trashCards'): string {
  const id = `b32-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player][zone].push(id);
  return id;
}
/** เบรฟรวมร่างกับ host */
function brave(s: GameState, host: string, cardNo: string): string {
  const id = `b32-card-${++seq}`;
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
const set = db.all().filter((c) => c.set === 'BS32');
/** สปิริตไม่มีเอฟเฟกต์ สีเดียว เจ็มสีนั้น 1 เม็ด (เงื่อนไข Rush) */
const plain = (color: string) => db.all().find((c) => c.type === 'spirit' && c.effects.length === 0 && c.colors.length === 1 && c.colors[0] === color && (c.symbols as Record<string, number>)[color] === 1)!.cardNo;
const GEM = { red: DARIU, purple: plain('purple'), green: plain('green'), white: plain('white'), yellow: plain('yellow'), blue: plain('blue') };
const magicOf = (color: string) => db.all().find((c) => c.type === 'magic' && c.colors.length === 1 && c.colors[0] === color && !c.burst && c.set !== 'BS32')!;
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

describe('ข้อมูลชุด BS32 (การ์ดพิมพ์ BS20)', () => {
  it('มี 90 ใบ และทุกบรรทัดเอฟเฟกต์มีสคริปต์', () => {
    expect(set).toHaveLength(90);
    for (const c of set) expect(c.effects.filter((e) => (e as { manual?: boolean }).manual), c.name).toEqual([]);
    for (const c of set) if (c.effects.length > 0) expect(c.abilities.length, c.name).toBeGreaterThan(0);
  });
  it('Q20254: ฮอตจูปิเตอร์ ดราก้อนไม่มีเจ็ม · เจ็ม 2 เม็ด 6 ใบ (Q4116 / Q4139 / Q4154 / Q4180 / Q4182 / Q4201)', () => {
    expect(db.get(no('ฮอตจูปิเตอร์ ดราก้อน')).symbols).toEqual({});
    const two = set.filter((c) => Object.values(c.symbols).some((n) => n === 2)).map((c) => c.cardNo).sort();
    expect(two).toEqual(['BS20-M027', 'BS20-M036', 'BS20-M054', 'BS20-U008', 'BS20-X01', 'BS20-X06']);
  });
});

describe('BS32 ผู้พิทักษ์โล่ 6 สี', () => {
  it('Q4107 / Q4121 / Q4136 / Q4142 / Q4157 / Q4170: สปิริตคอสต์ไม่เกิน 3 ของเรา (รวมตัวเอง) ถูกทำลายโดยเอฟเฟกต์ของคู่แข่ง = คงอยู่แบบเสื่อมสภาพได้ · คอสต์ 4 ถูกทำลาย', () => {
    for (const name of ['ผู้พิทักษ์โล่เพลิง โคโรน่า ดราก้อน', 'ผู้พิทักษ์โล่ความมืด นาแกน', 'ผู้พิทักษ์โล่วายุ โทบิมารุ', 'ผู้พิทักษ์โล่น้ำแข็ง โอชิน', 'ผู้พิทักษ์โล่แสง อีดิธ', 'ผู้พิทักษ์โล่สมุทร ไจลส์']) {
      const s = setup();
      const g = put(s, 'p1', no(name), 1);
      const small = put(s, 'p1', DARIU, 1);
      const big = put(s, 'p1', no('ควิกแซนด์ ดราก้อน'), 1);
      const src = put(s, 'p2', DARIU, 1);
      const x = effect(s, 'p2', src, DESTROY_ALL);
      expect([x.players.p1.field.includes(g), x.players.p1.field.includes(small), x.players.p1.field.includes(big)], name).toEqual([true, true, false]);
      expect([x.cards[g]!.state, x.cards[small]!.state], name).toEqual(['exhausted', 'exhausted']);
    }
  });
  it('ถูกทำลายจากการเทียบ BP = ไม่คงอยู่ (เฉพาะเอฟเฟกต์ของคู่แข่ง)', () => {
    const s = setup();
    put(s, 'p1', no('ผู้พิทักษ์โล่วายุ โทบิมารุ'), 1);
    const a = put(s, 'p1', DARIU, 1);
    const b = put(s, 'p2', BIG, 1);
    const x = finish(attack(toAttack(s), a), b);
    expect(x.players.p1.field).not.toContain(a);
  });
});

describe('BS32 แดง', () => {
  it('Q4108: โคโรน่า ดราก้อน Lv2 แอทแท็คสเต็ปของเรา สปิริตเผ่า [มังกรดวงดาว] (รวมตัวเอง) BP+2000', () => {
    const s = setup();
    const c = put(s, 'p1', no('ผู้พิทักษ์โล่เพลิง โคโรน่า ดราก้อน'), 3);
    const o = put(s, 'p1', B1000, 1);
    expect(bpOf(s, c)).toBe(3000);
    const x = toAttack(s);
    expect([bpOf(x, c), bpOf(x, o)]).toEqual([5000, 1000]);
  });
  it('ฮัลพาร์โดนิกซ์: ป้องกันไม่ได้ · Lv2 โจมตี BP+3000', () => {
    const s = setup();
    const a = put(s, 'p1', DARIU, 1);
    const h = put(s, 'p2', B4000, 1);
    const ok = put(s, 'p2', DARIU, 1);
    const x = settle(attack(toAttack(s), a));
    expect(blockersFor(x, db, 'p2')).toEqual([ok]);
    void h;
    const z = setup();
    const h2 = put(z, 'p1', B4000, 3);
    expect(bpOf(settle(attack(toAttack(z), h2)), h2)).toBe(8000);
  });
  it('ชินทาล-ซอร์: Rage + Rush เจ็มฟ้า = ในการต่อสู้นี้คู่แข่งใช้การ์ดเมจิคสีขาวไม่ได้', () => {
    const run = (blue: boolean) => {
      const s = setup();
      if (blue) put(s, 'p1', GEM.blue, 1);
      const a = put(s, 'p1', no('ชินทาล-ซอร์'), 1);
      const b = put(s, 'p2', DARIU, 1);
      const x = settle(attack(toAttack(s), a));
      const during = [!!magicBanned(x, 'p2', db, magicOf('white')), !!magicBanned(x, 'p2', db, magicOf('red'))];
      return [...during, !!magicBanned(finish(x, b), 'p2', db, magicOf('white'))];
    };
    expect(run(false)).toEqual([false, false, false]);
    expect(run(true)).toEqual([true, false, false]);
  });
  it('Q4115: ควิกแซนด์ ดราก้อน ทำลาย BP ไม่เกิน 4000 · เนบิวลา ดราก้อน Charge ขอบเขต +1000', () => {
    const run = (charge: boolean) => {
      const s = setup();
      if (charge) put(s, 'p1', B5000, 1);
      const h = card(s, 'p1', no('ควิกแซนด์ ดราก้อน'), 'hand');
      const t = put(s, 'p2', B5000, 1);
      const x = settle(summon(s, h), [t]);
      return x.players.p2.field.includes(t);
    };
    expect([run(false), run(true)]).toEqual([true, false]);
  });
  it('ชูมาลด์: แอทแท็คสเต็ปของเรา สปิริตสีแดงของเราไม่กลับขึ้นมือ/เด็คโดยเอฟเฟกต์เมจิคของคู่แข่ง (เอฟเฟกต์สปิริตยังโดน) · Lv2 โจมตีขณะรวมร่าง ทำลาย BP ไม่เกิน 6000', () => {
    const run = (byMagic: boolean) => {
      const s = setup();
      const a = put(s, 'p1', no('ผู้ใช้ดาบเพลิงมาร ชูมาลด์'), 1);
      const red = put(s, 'p1', DARIU, 1);
      const m = card(s, 'p2', magicOf('white').cardNo, 'trashCards');
      const sp = put(s, 'p2', DARIU, 1);
      const x = effect(settle(attack(toAttack(s), a)), 'p2', byMagic ? m : sp, [{ do: 'bounceOpponent', filter: { types: ['spirit', 'brave'] } }], [red]);
      return x.players.p1.field.includes(red);
    };
    expect([run(true), run(false)]).toEqual([true, false]);
    const s = setup();
    const a = put(s, 'p1', no('ผู้ใช้ดาบเพลิงมาร ชูมาลด์'), 3);
    brave(s, a, BRAVE);
    const t = put(s, 'p2', B5000, 1);
    const x = settle(attack(toAttack(s), a), [t]);
    expect(x.players.p2.field).not.toContain(t);
  });
  it('Q4111 / Q4113 / Q4114: สเลฟ ไก-อสุรา คอร์ถูกนำออกไม่ได้ (เอฟเฟกต์คู่แข่ง / จ่ายคอสต์) · Ultimate-Evolution ย้ายคอร์มาวางแล้วฟื้นสภาพ', () => {
    const s = setup();
    const g = put(s, 'p1', no('สเลฟ ไก-อสุรา'), 2, 'exhausted');
    const ally = put(s, 'p1', DARIU, 3);
    const src = put(s, 'p2', DARIU, 1);
    const x = effect(s, 'p2', src, [{ do: 'removeOpponentCores', count: 1, filter: { types: ['spirit', 'brave'] }, to: 'reserve' }], [g]);
    expect(x.cards[g]!.cores).toHaveLength(2);
    const h = card(x, 'p1', DARIU, 'hand');
    expect(applyAction(x, { type: 'summon', player: 'p1', cardId: h, payment: [x.cards[g]!.cores[0]!], placement: [x.players.p1.reserve[0]!] }, db).ok).toBe(false);
    const y = settle(activate(settle(attack(toAttack(x), ally)), g, 1), [ally]);
    expect(y.cards[g]!.cores).toHaveLength(3);
    expect(y.cards[g]!.state).toBe('refresh');
  });
  it('Q4118 / Q4119: ไดโน-เบรกเกอร์ อัญเชิญ ทำลาย [ยอดวีรบุรุษ] · เลือกระบุตัวที่เสื่อมสภาพได้ · Rush เจ็มฟ้า ผู้ป้องกันไร้เอฟเฟกต์ (Heavy Shield: แดง ไม่โดน)', () => {
    const hero = db.all().find((c) => c.type === 'spirit' && c.family.includes('ยอดวีรบุรุษ'))!.cardNo;
    const s0 = setup();
    const h = card(s0, 'p1', no('ไดโนเสาร์ทำลายล้าง ไดโน-เบรกเกอร์'), 'hand');
    const hv = put(s0, 'p2', hero, 3);
    const keep = put(s0, 'p2', DARIU, 1);
    const x0 = settle(summon(s0, h), [hv]);
    expect([x0.players.p2.field.includes(hv), x0.players.p2.field.includes(keep)]).toEqual([false, true]);
    const run = (blue: boolean, blockerNo: string) => {
      const s = setup();
      if (blue) put(s, 'p1', GEM.blue, 1);
      const a = put(s, 'p1', no('ไดโนเสาร์ทำลายล้าง ไดโน-เบรกเกอร์'), 1);
      const designate = blockerNo === BIG;
      const t = put(s, 'p2', blockerNo, 3, designate ? 'exhausted' : 'refresh');
      let x = attack(toAttack(s), a);
      if (designate) {
        x = settle(option(x, 'เลือกระบุ'), [t]);
        for (let i = 0; i < 4 && x.battle && x.battle.blockers.length === 0 && x.battle.flash; i++) x = settle(act(x, { type: 'passFlash', player: x.battle.flash.priority }), [t]);
      } else {
        // Heavy Shield: แดง = เลือกระบุไม่ได้ (ไม่รับผลเอฟเฟกต์สีแดง) → ป้องกันตามปกติ
        expect(x.choice).toBeNull();
        x = settle(blockWith(x, t), [t]);
      }
      expect(x.battle?.blockers).toContain(t);
      return effectsNegated(x, db, t);
    };
    expect(run(false, BIG)).toBe(false);
    expect(run(true, BIG)).toBe(true);
    expect(run(true, no('เทพอัศวินทองคำ ฟิน-แม็คแลน'))).toBe(false);
  });
  it('ทีล็อก-เคฟาเล โจมตีขณะรวมร่าง BP+4000 · Q20256 / Q20257 ฮอตจูปิเตอร์ ดราก้อน ทำลายกี่ตัวก็ได้ BP รวมไม่เกิน 5000 + [รวมร่าง] โจมตีจั่ว 1', () => {
    const s = setup();
    const a = put(s, 'p1', BIG, 1);
    brave(s, a, no('ทีล็อก-เคฟาเล'));
    const before = bpOf(s, a);
    expect(bpOf(settle(attack(toAttack(s), a)), a) - before).toBe(4000);
    const z = setup();
    const h = card(z, 'p1', no('ฮอตจูปิเตอร์ ดราก้อน'), 'hand');
    const t = [put(z, 'p2', B2000, 1), put(z, 'p2', B2000, 1), put(z, 'p2', DARIU, 1)];
    let y = summon(z, h);
    expect(y.choice?.kind).toBe('multiCard');
    // เกิน 5000 = เลือกไม่ได้
    expect(applyAction(y, { type: 'choose', player: 'p1', pick: { cards: t } as never }, db).ok).toBe(false);
    y = settle(choose(y, { cards: [t[2]!, t[0]!] } as never));
    const gone = t.filter((id) => !y.players.p2.field.includes(id));
    expect(gone).toEqual([t[0], t[2]]);
    const w = setup();
    const host = put(w, 'p1', BIG, 1);
    brave(w, host, no('ฮอตจูปิเตอร์ ดราก้อน'));
    const hand = w.players.p1.hand.length;
    expect(settle(attack(toAttack(w), host)).players.p1.hand).toHaveLength(hand + 1);
  });
  it('Q22495: โวลคานิกแคนยอน แอทแท็คสเต็ปของเรา สปิริตของเราทั้งหมด BP+1000 ต่อ [มังกรดิน] 1 ตัว · Lv2 สปิริตสีแดงชนะการเทียบ BP = ฟื้นสภาพ', () => {
    const s = setup();
    put(s, 'p1', NEXUS, 2);
    const e1 = put(s, 'p1', B1000, 1);
    put(s, 'p1', B1000, 1);
    const a = put(s, 'p1', B5000, 1);
    const b = put(s, 'p2', DARIU, 1);
    const x = toAttack(s);
    expect([bpOf(x, e1), bpOf(x, a)]).toEqual([3000, 7000]);
    const y = finish(attack(x, a), b);
    expect(y.players.p2.field).not.toContain(b);
    expect(y.cards[a]!.state).toBe('refresh');
  });
  it('Q25151: พาวเวอร์บูสต์ BP+3000 · Rush เจ็มฟ้า ทำลายเน็กซัสเรา 1 ใบเพื่อฟื้นสภาพสปิริตเรา 1 ตัว · ไชนิ่งเฟลม ทำลาย BP ไม่เกิน 10000', () => {
    const s = setup();
    put(s, 'p1', GEM.blue, 1);
    const n = put(s, 'p1', NEXUS2, 0);
    const a = put(s, 'p1', DARIU, 1);
    const m = card(s, 'p1', no('พาวเวอร์บูสต์'), 'hand');
    let x = toP1Flash(settle(attack(toAttack(s), a)));
    const before = bpOf(x, a);
    x = settle(flashMagic(x, m), [a]);
    expect(bpOf(x, a) - before).toBe(3000);
    expect(x.players.p1.field).not.toContain(n);
    expect(x.cards[a]!.state).toBe('refresh');
    const z = setup();
    const a2 = put(z, 'p1', DARIU, 1);
    const f = card(z, 'p1', no('ไชนิ่งเฟลม'), 'hand');
    const big = put(z, 'p2', BIG, 1);
    const small = put(z, 'p2', B5000, 1);
    const y = settle(flashMagic(toP1Flash(settle(attack(toAttack(z), a2))), f), [big, small]);
    expect([y.players.p2.field.includes(big), y.players.p2.field.includes(small)]).toEqual([true, false]);
  });
  it('Q4181: ดิเอนด์ ดราโกนิส คอร์ของสปิริตเราที่ถูกทำลายวางบนตัวนี้แทนรีเสิร์ฟ · Lv3 Flash ทำลายสปิริตเรา 1 ตัวเพื่อฟื้นสภาพ (เทิร์นละ 3 ครั้ง) · Lv2 สปิริตอื่นของเราถูกป้องกัน = ฟื้นสภาพ', () => {
    const X01 = no('จักรพรรดิมังกรล้างสังหาร ดิเอนด์ ดราโกนิส');
    const s = setup();
    const d = put(s, 'p1', X01, 5);
    const ally = put(s, 'p1', DARIU, 3);
    const reserve = s.players.p1.reserve.length;
    let x = settle(attack(toAttack(s), d));
    expect(x.cards[d]!.state).toBe('exhausted');
    x = settle(activate(x, d, 2), [ally]);
    expect(x.players.p1.field).not.toContain(ally);
    expect(x.cards[d]!.state).toBe('refresh');
    expect(x.cards[d]!.cores).toHaveLength(8);
    expect(x.players.p1.reserve).toHaveLength(reserve);
    // ถูกทำลายจากการเทียบ BP ก็วางบนตัวนี้ · ตัวนี้เองถูกป้องกันไม่ฟื้น
    const z = setup();
    const d2 = put(z, 'p1', X01, 3, 'exhausted');
    const a = put(z, 'p1', DARIU, 3);
    const b = put(z, 'p2', BIG, 1);
    const r2 = z.players.p1.reserve.length;
    let y = settle(blockWith(settle(attack(toAttack(z), a)), b));
    expect(y.cards[d2]!.state).toBe('refresh');
    y = finish(y);
    expect(y.players.p1.field).not.toContain(a);
    expect(y.cards[d2]!.cores).toHaveLength(6);
    expect(y.players.p1.reserve).toHaveLength(r2);
  });
});

describe('BS32 ม่วง', () => {
  it('สม็อกเพ็กเกอร์ ถูกทำลาย = จั่ว 1 · โบน-ท็อปส์ อัญเชิญจั่ว 1 + Rush เจ็มแดง ทำลายเน็กซัสคู่แข่ง', () => {
    const s = setup();
    const p = put(s, 'p1', no('สม็อกเพ็กเกอร์'), 1);
    const src = put(s, 'p2', DARIU, 1);
    const hand = s.players.p1.hand.length;
    expect(effect(s, 'p2', src, DESTROY_ONE, [p]).players.p1.hand).toHaveLength(hand + 1);
    const run = (red: boolean) => {
      const z = setup();
      if (red) put(z, 'p1', DARIU, 1);
      const h = card(z, 'p1', no('โบน-ท็อปส์'), 'hand');
      const n = put(z, 'p2', NEXUS, 0);
      const before = z.players.p1.hand.length;
      const x = settle(summon(z, h));
      expect(x.players.p1.hand).toHaveLength(before);
      return x.players.p2.field.includes(n);
    };
    expect([run(false), run(true)]).toEqual([true, false]);
  });
  it('นาแกน Lv2 ป้องกัน: ส่งคอร์บนสปิริตคู่แข่ง 1 ตัวไปรีเสิร์ฟจนเหลือ 1 เม็ด · มหาน้ำตกกัดกร่อน สปิริตสีม่วง BP+1000 / Lv2 สปิริต BP ไม่เกิน 6000 ของคู่แข่งโจมตี = คู่แข่งส่งคอร์บนสปิริตตัวเอง 1 เม็ดลงแทรช (Q22497)', () => {
    const s = setupP2();
    const n = put(s, 'p1', no('ผู้พิทักษ์โล่ความมืด นาแกน'), 3);
    const a = put(s, 'p2', B5000, 3);
    const x = settle(p1Block(p2Attack(s, a), n), [a]);
    expect(x.cards[a]!.cores).toHaveLength(1);
    const z = setupP2();
    put(z, 'p1', no('มหาน้ำตกกัดกร่อน'), 2);
    const pur = put(z, 'p1', B2000, 1);
    expect(bpOf(z, pur)).toBe(3000);
    const a2 = put(z, 'p2', DARIU, 3);
    const trash = z.players.p2.trashCores.length;
    const y = p2Attack(z, a2);
    expect(y.players.p2.trashCores).toHaveLength(trash + 1);
    expect(y.cards[a2]!.cores).toHaveLength(2);
  });
  it('ฟลาวโร Lv2 โจมตี: นำการ์ดสปิริตที่มี Rush ในแทรชกลับขึ้นมือ (ไม่มี Rush = ไม่ได้) · ไนท์-เฮดเลส Lv2 ทำลายสปิริตรวมร่างที่เสื่อมสภาพ + Rush เจ็มแดง จั่ว 1', () => {
    const s = setup();
    const f = put(s, 'p1', no('ผู้นำทางนรก ฟลาวโร'), 2);
    const r = card(s, 'p1', RUSHER, 'trashCards');
    const plainCard = card(s, 'p1', DARIU, 'trashCards');
    const x = settle(attack(toAttack(s), f));
    expect([x.players.p1.hand.includes(r), x.players.p1.trashCards.includes(plainCard)]).toEqual([true, true]);
    const z = setup();
    put(z, 'p1', DARIU, 1);
    const h = put(z, 'p1', no('ไนท์-เฮดเลส'), 3);
    const braved = put(z, 'p2', BIG, 1, 'exhausted');
    brave(z, braved, BRAVE);
    const lone = put(z, 'p2', BIG, 1, 'exhausted');
    const hand = z.players.p1.hand.length;
    const y = settle(attack(toAttack(z), h));
    expect([y.players.p2.field.includes(braved), y.players.p2.field.includes(lone)]).toEqual([false, true]);
    expect(y.players.p1.hand).toHaveLength(hand + 1);
  });
  it('Q4125 / Q4126: ไวโบน โจมตี ส่งคอร์ 1 เม็ด (เหลือ 0 = สูญสลาย) · Rush เจ็มแดง เลือกระบุตัวที่เสื่อมสภาพได้ · Q4131 อนาคองเกอร์ Charge +1 เม็ด', () => {
    const s = setup();
    put(s, 'p1', DARIU, 1);
    const w = put(s, 'p1', no('ไวโบน'), 1);
    const one = put(s, 'p2', DARIU, 1);
    const ex = put(s, 'p2', BIG, 2, 'exhausted');
    let x = settle(attack(toAttack(s), w), [one]);
    if (x.choice?.kind === 'option') x = settle(option(x, 'เลือกระบุ'), [ex]);
    expect(x.players.p2.field).not.toContain(one);
    for (let i = 0; i < 4 && x.battle && x.battle.blockers.length === 0 && x.battle.flash; i++) x = settle(act(x, { type: 'passFlash', player: x.battle.flash.priority }), [ex]);
    expect(x.battle?.blockers).toContain(ex);
    const z = setup();
    const an = put(z, 'p1', no('อสรพิษติดปีก อนาคองเกอร์'), 2);
    const t = put(z, 'p2', BIG, 4);
    const y = settle(attack(toAttack(z), an), [t]);
    expect(y.cards[t]!.cores).toHaveLength(2);
  });
  it('Q4128: คอบราจา อัญเชิญ นำเบรฟในแทรชขึ้นมือ · Lv2 ขณะรวมร่าง เอฟเฟกต์สปิริตเราทำให้คอร์สปิริตคู่แข่งเหลือ 0 = ฟื้นสภาพ', () => {
    const COBRA = no('สิบปรมาจารย์ดาบ คอบราจา');
    const s = setup();
    const h = card(s, 'p1', COBRA, 'hand');
    const b = card(s, 'p1', BRAVE, 'trashCards');
    expect(settle(summon(s, h)).players.p1.hand).toContain(b);
    const run = (withBrave: boolean) => {
      const z = setup();
      const c = put(z, 'p1', COBRA, 4);
      if (withBrave) brave(z, c, no('สเนคเคิร์ส'));
      const t = put(z, 'p2', DARIU, 1);
      put(z, 'p2', BIG, 3);
      const x = settle(attack(toAttack(z), c), [t]);
      expect(x.players.p2.field).not.toContain(t);
      return x.cards[c]!.state;
    };
    expect([run(false), run(true)]).toEqual(['exhausted', 'refresh']);
  });
  it('Q20260 / Q20261: สกัลเพลน [รวมร่าง] โจมตี ส่งคอร์จนเหลือ 1 เม็ด + Rush เจ็มแดง เลือกระบุ · สเนคเคิร์ส ส่งคอร์ 1 เม็ด', () => {
    const s = setup();
    put(s, 'p1', DARIU, 1);
    const a = put(s, 'p1', BIG, 1);
    brave(s, a, no('สกัลเพลน'));
    const t = put(s, 'p2', BIG, 4);
    let x = settle(attack(toAttack(s), a), [t]);
    expect(x.cards[t]!.cores).toHaveLength(1);
    void x;
    const z = setup();
    const a2 = put(z, 'p1', BIG, 1);
    brave(z, a2, no('สเนคเคิร์ส'));
    const t2 = put(z, 'p2', BIG, 4);
    x = settle(attack(toAttack(z), a2), [t2]);
    expect(x.cards[t2]!.cores).toHaveLength(3);
  });
  it('Q25153 / Q25155: สไปรัลเวน สปิริตคอสต์ตั้งแต่ 4 ของเราไร้สี · Rush เจ็มแดงตรวจหลังสีหาย (มีแต่สปิริตแดงคอสต์ 4+ = ไม่ทำงาน)', () => {
    const run = (extraRed: boolean) => {
      const s = setup();
      const big = put(s, 'p1', no('ควิกแซนด์ ดราก้อน'), 1);
      if (extraRed) put(s, 'p1', DARIU, 1);
      const nx = put(s, 'p2', NEXUS, 0);
      const m = card(s, 'p1', no('สไปรัลเวน'), 'hand');
      const x = settle(mainMagic(s, m));
      expect(cardColors(x, db, big)).toEqual([]);
      expect(fieldSymbols(x, db, 'p1').red ?? 0).toBe(extraRed ? 1 : 0);
      return x.players.p2.field.includes(nx);
    };
    expect([run(false), run(true)]).toEqual([true, false]);
  });
  it('Q25158 / Q25159: เดธอะคอมพานี ในเทิร์นนี้สปิริตเราถูกทำลายโดยคู่แข่ง = ส่งคอร์บนสปิริตคู่แข่ง 2 เม็ดไปรีเสิร์ฟ', () => {
    const s = setup();
    const a = put(s, 'p1', DARIU, 1);
    const b = put(s, 'p2', BIG, 3);
    const m = card(s, 'p1', no('เดธอะคอมพานี'), 'hand');
    const x = finish(attack(toAttack(settle(mainMagic(s, m))), a), b, [b]);
    expect(x.players.p1.field).not.toContain(a);
    expect(x.cards[b]!.cores).toHaveLength(1);
  });
  it('Q4184 / Q4185: บัลท์อันเดอร์ส โจมตี ทำลายสปิริตคอสต์ไม่เกิน 7 ที่เสื่อมสภาพ + Rush เจ็มแดง บังคับป้องกัน · Lv2 ถูกทำลาย สุ่มทิ้งมือคู่แข่ง 1 ใบ เป็นการ์ดสปิริต = คงอยู่แบบฟื้นสภาพ', () => {
    const X02 = no('ราชาซากศพทมิฬ บัลท์อันเดอร์ส');
    const s = setup();
    put(s, 'p1', DARIU, 1);
    const a = put(s, 'p1', X02, 1);
    const ex = put(s, 'p2', BIG, 1, 'exhausted');
    const ready = put(s, 'p2', DARIU, 1);
    const x = settle(attack(toAttack(s), a), [ex]);
    expect(x.players.p2.field).toEqual([ready]);
    expect(x.battle?.mustBlock).toBe(true);
    const run = (spiritInHand: boolean) => {
      const z = setup();
      const b = put(z, 'p1', X02, 3, 'exhausted');
      const src = put(z, 'p2', DARIU, 1);
      // มือของ p2 = การ์ดที่จะถูกสุ่มทิ้ง (เอฟเฟกต์ของ p1)
      z.players.p2.hand = [];
      const victim = card(z, 'p2', spiritInHand ? DARIU : magicOf('red').cardNo, 'hand');
      const y = effect(z, 'p2', src, DESTROY_ONE, [b]);
      expect(y.players.p2.trashCards).toContain(victim);
      return y.players.p1.field.includes(b) ? y.cards[b]!.state : 'gone';
    };
    expect([run(true), run(false)]).toEqual(['refresh', 'gone']);
  });
});

describe('BS32 เขียว', () => {
  const HAYATO = no('เบียกโค-ฮายาโตะ'); // [กรงเล็บวิหค] คอสต์ 4 BP 3000 · อัญเชิญ: เสื่อมสภาพ 1 ตัว
  it('Q4132: เค็นโกคิจิ Lv2 Charge จำนวนตัวที่เสื่อมสภาพ +1 · เทือกเขาเมฆคิวมูโลนิมบัส Lv2 เอฟเฟกต์สปิริตเราเสื่อมสภาพคู่แข่ง = คอร์วอยด์ 1 เม็ดบนสปิริตเรา', () => {
    const run = (charge: boolean) => {
      const s = setup();
      if (charge) put(s, 'p1', no('เค็นโกคิจิ'), 3);
      const h = card(s, 'p1', HAYATO, 'hand');
      const t = [put(s, 'p2', DARIU, 1), put(s, 'p2', DARIU, 1), put(s, 'p2', DARIU, 1)];
      const x = settle(summon(s, h));
      return t.filter((id) => x.cards[id]!.state === 'exhausted').length;
    };
    expect([run(false), run(true)]).toEqual([1, 2]);
    const s = setup();
    put(s, 'p1', no('เทือกเขาเมฆคิวมูโลนิมบัส'), 2);
    const h = card(s, 'p1', HAYATO, 'hand');
    put(s, 'p2', DARIU, 1);
    const x = settle(summon(s, h));
    expect(x.cards[h]!.cores).toHaveLength(2);
  });
  it('Q4135: ยาโกะอิโซบานะ อัญเชิญด้วย Quick + เจ็มขาว = นำสปิริต BP ไม่เกิน 3000 ของคู่แข่งกลับขึ้นมือ', () => {
    const run = (white: boolean) => {
      const s = setup();
      const atk = put(s, 'p1', white ? GEM.white : DARIU, 1);
      const h = card(s, 'p1', no('ยาโกะอิโซบานะ'), 'hand');
      const small = put(s, 'p2', DARIU, 1);
      const big = put(s, 'p2', BIG, 1);
      const x = settle(quickSummon(settle(attack(toAttack(s), atk)), h), [small]);
      expect(x.players.p1.field).toContain(h);
      expect(x.players.p2.field).toContain(big);
      return x.players.p2.field.includes(small);
    };
    expect([run(false), run(true)]).toEqual([true, false]);
    // เมนสเต็ป: ใช้ Quick = Rush ทำงาน · เลือกอัญเชิญตามปกติ (noQuick) = ไม่ทำงาน
    const main = (noQuick: boolean) => {
      const s = setup();
      put(s, 'p1', GEM.white, 1);
      const h = card(s, 'p1', no('ยาโกะอิโซบานะ'), 'hand');
      const small = put(s, 'p2', DARIU, 1);
      const res = s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul);
      const n = payableCost(s, db, 'p1', db.get(s.cards[h]!.cardNo));
      const x = settle(act(s, { type: 'summon', player: 'p1', cardId: h, payment: res.slice(0, n), placement: res.slice(n, n + 1), ...(noQuick ? { noQuick: true } : {}) } as never), [small]);
      expect(x.players.p1.field).toContain(h);
      return x.players.p2.field.includes(small);
    };
    expect([main(false), main(true)]).toEqual([false, true]);
  });
  it('โทบิมารุ Lv2 โจมตี: คู่แข่งเลือกเสื่อมสภาพสปิริตตัวเอง 1 ตัว · ชินจูเลียส โจมตี: คอร์วอยด์ 1 เม็ดไปรีเสิร์ฟหรือบนสปิริตเรา', () => {
    const s = setup();
    const t = put(s, 'p1', no('ผู้พิทักษ์โล่วายุ โทบิมารุ'), 3);
    const o = put(s, 'p2', DARIU, 1);
    expect(settle(attack(toAttack(s), t)).cards[o]!.state).toBe('exhausted');
    const run = (label: string) => {
      const z = setup();
      const c = put(z, 'p1', no('ชินจูเลียส'), 1);
      const reserve = z.players.p1.reserve.length;
      const x = settle(option(attack(toAttack(z), c), label));
      return [x.players.p1.reserve.length - reserve, x.cards[c]!.cores.length];
    };
    expect(run('นำคอร์จากวอยด์ 1 เม็ดมาวางที่รีเสิร์ฟ')).toEqual([1, 1]);
    expect(run('นำคอร์จากวอยด์ 1 เม็ดมาวางบนสปิริต')).toEqual([0, 2]);
  });
  it('วาโอโนะชิน: คู่แข่งจั่วการ์ด = ฟื้นสภาพ · Lv2 ขณะรวมร่าง สปิริตของเราที่กำลังต่อสู้ BP+1000 ต่อคอร์บนตัวนั้น 1 เม็ด', () => {
    const WAO = no('ผู้ใช้ดาบมรกต วาโอโนะชิน');
    const s = setup();
    const w = put(s, 'p1', WAO, 1, 'exhausted');
    const src = put(s, 'p2', DARIU, 1);
    expect(effect(s, 'p2', src, [{ do: 'draw', count: 1 }]).cards[w]!.state).toBe('refresh');
    const run = (withBrave: boolean) => {
      const z = setup();
      const w2 = put(z, 'p1', WAO, 3);
      if (withBrave) brave(z, w2, BRAVE);
      const a = put(z, 'p1', DARIU, 3);
      const x = toAttack(z);
      const before = bpOf(x, a);
      return bpOf(settle(attack(x, a)), a) - before;
    };
    expect([run(false), run(true)]).toEqual([0, 3000]);
  });
  it('Q4137: ชิโนบิ-ชูฮิ อัญเชิญ เลือกเสื่อมสภาพหรือคอร์วอยด์ · Lv2 เมื่อจบการต่อสู้ กลับขึ้นมือได้', () => {
    const SHINOBI = no('ชิโนบิ-ชูฮิ');
    const s = setup();
    const h = card(s, 'p1', SHINOBI, 'hand');
    const o = put(s, 'p2', DARIU, 1);
    const x = settle(option(summon(s, h), 'นำคอร์จากวอยด์'));
    expect([x.cards[h]!.cores.length, x.cards[o]!.state]).toEqual([2, 'refresh']);
    const z = setup();
    const a = put(z, 'p1', SHINOBI, 3);
    const life = z.players.p2.life.length;
    const y = finish(attack(toAttack(z), a));
    expect(y.players.p2.life).toHaveLength(life - 1);
    expect(y.players.p1.hand).toContain(a);
  });
  it('อมารันทัส ไพเพอร์: เสื่อมสภาพสปิริต BP ไม่เกิน 3000 ทั้งหมด (ของเราด้วย) · Rush เจ็มขาว นำสปิริตคู่แข่ง 1 ตัวกลับขึ้นมือ', () => {
    const s = setup();
    put(s, 'p1', GEM.white, 3);
    const a = put(s, 'p1', no('อมารันทัส ไพเพอร์'), 1);
    const mine = put(s, 'p1', DARIU, 1);
    const small = put(s, 'p2', DARIU, 1);
    const big = put(s, 'p2', BIG, 1);
    const x = settle(attack(toAttack(s), a), [big]);
    expect([x.cards[mine]!.state, x.cards[small]!.state]).toEqual(['exhausted', 'exhausted']);
    expect(x.players.p2.hand).toContain(big);
  });
  it('ซูซูคินเค [รวมร่าง] โจมตี เทิร์นละ 1 ครั้ง ส่งคอร์ในรีเสิร์ฟ 3 เม็ดลงแทรชเพื่อฟื้นสภาพ · คาราคุริบัตตะ [รวมร่าง] เอนด์สเต็ปของเราฟื้นสภาพ', () => {
    const s = setup();
    const a = put(s, 'p1', BIG, 1);
    brave(s, a, no('ซูซูคินเค'));
    const reserve = s.players.p1.reserve.length;
    let x = settle(option(attack(toAttack(s), a), 'ส่งคอร์ในรีเสิร์ฟเรา 3 เม็ด'));
    expect(x.cards[a]!.state).toBe('refresh');
    expect(x.players.p1.reserve).toHaveLength(reserve - 3);
    x = attack(finish(x), a);
    expect(x.choice).toBeNull();
    const z = setup();
    const b = put(z, 'p1', BIG, 1);
    brave(z, b, no('คาราคุริบัตตะ'));
    let y = finish(attack(toAttack(z), b));
    expect(y.cards[b]!.state).toBe('exhausted');
    y = settle(act(y, { type: 'endAttackStep', player: 'p1' }));
    expect(y.cards[b]!.state).toBe('refresh');
  });
  it('Q25161: วินด์เพรสเชอร์ [กรงเล็บวิหค] BP+2000 · แอบซอร์บพาวเวอร์ ตัวที่เลือกชนะการเทียบ BP = ฟื้นสภาพ + Rush เจ็มขาว นำกลับขึ้นมือ', () => {
    const s = setup();
    const bird = put(s, 'p1', HAYATO, 1);
    const other = put(s, 'p1', DARIU, 1);
    const m = card(s, 'p1', no('วินด์เพรสเชอร์'), 'hand');
    const x = settle(mainMagic(s, m));
    expect([bpOf(x, bird), bpOf(x, other)]).toEqual([5000, 3000]);
    const z = setup();
    put(z, 'p1', GEM.white, 1);
    const a = put(z, 'p1', BIG, 1);
    const b = put(z, 'p2', DARIU, 1);
    const extra = put(z, 'p2', B4000, 1);
    const mg = card(z, 'p1', no('แอบซอร์บพาวเวอร์'), 'hand');
    let y = toP1Flash(settle(blockWith(settle(attack(toAttack(z), a)), b)));
    y = settle(flashMagic(y, mg), [a, extra]);
    expect(y.players.p2.hand).toContain(extra);
    y = finish(y);
    expect(y.players.p2.field).not.toContain(b);
    expect(y.cards[a]!.state).toBe('refresh');
  });
  it('Q4186 / Q4187 / Q4188: ชิชิกุย [กรงเล็บวิหค] โจมตี เสื่อมสภาพสปิริตคู่แข่งที่ BP ไม่เกินผู้โจมตี · Lv2 สปิริตสีเขียว BP+1000 ต่อ [กรงเล็บวิหค] · Lv3 เอนด์สเต็ปฟื้นสภาพ [กรงเล็บวิหค] ทั้งหมด', () => {
    const X03 = no('เทพนักรบวิหค ชิชิกุย');
    const s = setup();
    const x3 = put(s, 'p1', X03, 5);
    const bird = put(s, 'p1', HAYATO, 1);
    const small = put(s, 'p2', DARIU, 1);
    const big = put(s, 'p2', BIG, 1);
    let x = toAttack(s);
    // Lv3 BP 9000 + [กรงเล็บวิหค] 2 ตัว · เบียกโค 3000 + 2000
    expect([bpOf(x, x3), bpOf(x, bird)]).toEqual([11000, 5000]);
    x = settle(attack(x, bird));
    expect([x.cards[small]!.state, x.cards[big]!.state]).toEqual(['exhausted', 'refresh']);
    x = finish(x);
    x = settle(act(x, { type: 'endAttackStep', player: 'p1' }));
    expect(x.cards[bird]!.state).toBe('refresh');
  });
});

describe('BS32 ขาว', () => {
  it('Q4141: แซทเทลแรต เด็คของผู้เล่นทุกคนไม่ถูกทิ้ง · Q4146 บริกิต BP+1000 ต่อสปิริตของเรา (นับตัวเอง)', () => {
    const s = setup();
    put(s, 'p2', no('แซทเทลแรต'), 1);
    const a = put(s, 'p1', no('เดทัสแห่งตรีศูล'), 2);
    const deck = s.players.p2.deck.length;
    expect(settle(attack(toAttack(s), a)).players.p2.deck).toHaveLength(deck);
    const z = setup();
    const b = put(z, 'p1', no('ผู้ใช้ดาบน้ำแข็ง บริกิต'), 1);
    expect(bpOf(z, b)).toBe(5000);
    put(z, 'p1', DARIU, 1);
    expect(bpOf(z, b)).toBe(6000);
  });
  it('Q4143: โอชิน เมนสเต็ปของคู่แข่ง มือคู่แข่งเพิ่มขึ้น = ทิ้งเท่าจำนวนที่เพิ่ม', () => {
    const s = setupP2();
    put(s, 'p1', no('ผู้พิทักษ์โล่น้ำแข็ง โอชิน'), 1);
    const src = put(s, 'p2', DARIU, 1);
    const hand = s.players.p2.hand.length;
    const x = effect(s, 'p2', src, [{ do: 'draw', count: 3 }]);
    expect(x.players.p2.hand).toHaveLength(hand);
    expect(x.players.p2.trashCards).toHaveLength(3);
  });
  it('Q4145 / Q4150: มิสไซลิส ป้องกัน BP+3000 + Rush เจ็มเหลือง BP-3000 (BP0 ไม่ถูกทำลาย) · เนก้า-เซเบอร์ไทเกอร์ ป้องกันได้แม้เสื่อมสภาพ Lv2 BP+2000 ต่อสปิริตเรา + Rush เจ็มเหลือง จั่ว 1', () => {
    const s = setupP2();
    put(s, 'p1', GEM.yellow, 1);
    const m = put(s, 'p1', no('มิสไซลิส'), 1);
    const a = put(s, 'p2', DARIU, 1);
    const x = settle(p1Block(p2Attack(s, a), m), [a]);
    expect([bpOf(x, m), bpOf(x, a)]).toEqual([6000, 0]);
    expect(x.players.p2.field).toContain(a);
    const z = setupP2();
    put(z, 'p1', GEM.yellow, 1);
    const t = put(z, 'p1', no('เนก้า-เซเบอร์ไทเกอร์'), 2, 'exhausted');
    const a2 = put(z, 'p2', DARIU, 1);
    const hand = z.players.p1.hand.length;
    let y = p2Attack(z, a2);
    expect(blockersFor(y, db, 'p1')).toContain(t);
    y = settle(p1Block(y, t));
    expect(bpOf(y, t)).toBe(10000);
    expect(y.players.p1.hand).toHaveLength(hand + 1);
  });
  it('Q4148: เนก้า-เคอร์เบรอส โจมตี นำสปิริต BP ตั้งแต่ 8000 กลับขึ้นมือ + Rush เจ็มเหลือง ตัวที่เลือกระบุโจมตี/ป้องกันไม่ได้ในเทิร์นนี้', () => {
    const s = setup();
    put(s, 'p1', GEM.yellow, 1);
    const k = put(s, 'p1', no('เนก้า-เคอร์เบรอส'), 1);
    const big = put(s, 'p2', BIG, 1);
    const small = put(s, 'p2', DARIU, 1);
    const x = settle(attack(toAttack(s), k), [big, small]);
    expect(x.players.p2.hand).toContain(big);
    expect(blockersFor(x, db, 'p2')).toEqual([]);
  });
  it('Q4152 / Q4153: กอล-แม็ค Charge ฟื้นสภาพ +1 ตัว · Lv2 โจมตี เปิด 4 ใบ ต่อการ์ดสปิริต [อาวุธ] 1 ใบ นำสปิริตคู่แข่ง 1 ตัวกลับขึ้นมือ การ์ดที่เปิดทิ้ง', () => {
    const GOL = no('อัศวินเกราะหนัก กอล-แม็ค');
    const s = setup();
    const g = put(s, 'p1', GOL, 1);
    const e = [put(s, 'p1', DARIU, 1, 'exhausted'), put(s, 'p1', DARIU, 1, 'exhausted')];
    const x = effect(s, 'p1', g, [{ do: 'refreshChosenAlly', filter: { types: ['spirit', 'brave'] } }]);
    expect(e.map((id) => x.cards[id]!.state)).toEqual(['refresh', 'refresh']);
    const z = setup();
    const a = put(z, 'p1', GOL, 2);
    const weapon = no('จักรกลราชองครักษ์ โอธ-มี');
    const opened = [top(z, 'p1', DARIU), top(z, 'p1', weapon), top(z, 'p1', DARIU), top(z, 'p1', weapon)];
    const t = [put(z, 'p2', DARIU, 1), put(z, 'p2', DARIU, 1), put(z, 'p2', DARIU, 1)];
    const y = settle(option(attack(toAttack(z), a), 'เปิดการ์ด'));
    expect(t.filter((id) => y.players.p2.hand.includes(id))).toHaveLength(2);
    for (const id of opened) expect(y.players.p1.trashCards).toContain(id);
  });
  it('Q20262: เมสเซนเจอร์ [รวมร่าง] โจมตี เทิร์นละ 1 ครั้ง ฟื้นสภาพสปิริตเราที่คอสต์ต่ำกว่า · คาตาพาซีล อัญเชิญ นำกลับขึ้นมือ + Rush เจ็มเหลือง BP-3000', () => {
    const s = setup();
    const a = put(s, 'p1', BIG, 1);
    brave(s, a, no('จักรกลราชองครักษ์ เมสเซนเจอร์'));
    const low = put(s, 'p1', DARIU, 1, 'exhausted');
    const same = put(s, 'p1', BIG, 1, 'exhausted');
    brave(s, same, BRAVE); // คอสต์ 6 + 4 = 10 เท่ากับผู้รวมร่าง (6 + 4) = ไม่ได้
    let x = settle(attack(toAttack(s), a), [same, low]);
    expect([x.cards[low]!.state, x.cards[same]!.state]).toEqual(['refresh', 'exhausted']);
    // เทิร์นละ 1 ครั้ง
    x = finish(x);
    x.cards[low]!.state = 'exhausted';
    x.cards[a]!.state = 'refresh';
    x = settle(attack(x, a));
    expect(x.cards[low]!.state).toBe('exhausted');
    const z = setup();
    put(z, 'p1', GEM.yellow, 1);
    const h = card(z, 'p1', no('คาตาพาซีล'), 'hand');
    const t = put(z, 'p2', BIG, 1);
    const keep = put(z, 'p2', DARIU, 1);
    const y = settle(summon(z, h), [t, keep]);
    expect(y.players.p2.hand).toContain(t);
    expect(bpOf(y, keep)).toBe(0);
  });
  it('Q22499: ทางเข้าสู่โลกกระจก การ์ดในมือเราไม่รับผลเอฟเฟกต์ของคู่แข่ง · Lv2 สปิริตคู่แข่งโจมตี ฟื้นสภาพสปิริตเราที่คอสต์ไม่เกินผู้โจมตี', () => {
    const s = setupP2();
    put(s, 'p1', no('ทางเข้าสู่โลกกระจก'), 2);
    const src = put(s, 'p2', DARIU, 1);
    const hand = s.players.p1.hand.length;
    const x = effect(s, 'p2', src, [{ do: 'opponentDiscards', count: 1 }]);
    expect(x.players.p1.hand).toHaveLength(hand);
    const low = put(x, 'p1', DARIU, 1, 'exhausted');
    const high = put(x, 'p1', BIG, 1, 'exhausted');
    const y = p2Attack(x, src, [high, low]);
    expect([y.cards[low]!.state, y.cards[high]!.state]).toEqual(['refresh', 'exhausted']);
  });
  it('Q25163: ดาร์กเนสออร่า BP+3000 + Rush เจ็มเหลือง BP-3000 · เพอร์เฟกต์รีแพร์ ตัวที่ฟื้นสภาพไม่รับผลเอฟเฟกต์สปิริตของคู่แข่งในเทิร์นนี้ (เมจิคยังโดน)', () => {
    const s = setup();
    put(s, 'p1', GEM.yellow, 1);
    const a = put(s, 'p1', DARIU, 1);
    const o = put(s, 'p2', DARIU, 1);
    const m = card(s, 'p1', no('ดาร์กเนสออร่า'), 'hand');
    const x = settle(flashMagic(toP1Flash(settle(attack(toAttack(s), a))), m), [a, o]);
    expect([bpOf(x, a), bpOf(x, o)]).toEqual([6000, 0]);
    const z = setup();
    const a2 = put(z, 'p1', DARIU, 1);
    const sp = put(z, 'p2', DARIU, 1);
    const mg = card(z, 'p2', magicOf('red').cardNo, 'trashCards');
    const r = card(z, 'p1', no('เพอร์เฟกต์รีแพร์'), 'hand');
    const y = settle(flashMagic(toP1Flash(settle(attack(toAttack(z), a2))), r), [a2]);
    expect(y.cards[a2]!.state).toBe('refresh');
    expect([effectBlocked(y, db, sp, a2), effectBlocked(y, db, mg, a2)]).toEqual([true, false]);
  });
  it('Q4191: เนก้า-ไนน์เทล ในมือ สปิริตสีขาวคอสต์ตั้งแต่ 6 ของเราถูกทำลายโดยคู่แข่ง = อัญเชิญไม่จ่ายคอสต์ได้ทุกใบ', () => {
    const X04 = no('จิ้งจอกสวรรค์ทมิฬ เนก้า-ไนน์เทล');
    const s = setup();
    const victim = put(s, 'p1', no('เนก้า-สปริงเกอร์'), 1);
    const h = [card(s, 'p1', X04, 'hand'), card(s, 'p1', X04, 'hand')];
    const src = put(s, 'p2', DARIU, 1);
    const x = effect(s, 'p2', src, DESTROY_ONE, [victim]);
    expect(x.players.p1.field).not.toContain(victim);
    for (const id of h) expect(x.players.p1.field).toContain(id);
    // สปิริตสีขาวคอสต์ต่ำกว่า 6 = ไม่ได้
    const z = setup();
    const small = put(z, 'p1', no('มิสไซลิส'), 1);
    const h2 = card(z, 'p1', X04, 'hand');
    const src2 = put(z, 'p2', DARIU, 1);
    expect(effect(z, 'p2', src2, DESTROY_ONE, [small]).players.p1.hand).toContain(h2);
  });
  it('Q4190 / Q4192: เนก้า-ไนน์เทล Lv2 โจมตี นำสปิริตคู่แข่งกลับขึ้นมือ BP รวมไม่เกิน BP ตัวนี้ · Rush เจ็มเขียว คู่แข่งสั่งใช้เบิร์สไม่ได้ · เจ็มเหลือง ไม่ถูกป้องกันโดยสปิริต', () => {
    const X04 = no('จิ้งจอกสวรรค์ทมิฬ เนก้า-ไนน์เทล');
    const run = (green: boolean, yellow: boolean) => {
      const s = setup();
      if (green) put(s, 'p1', GEM.green, 1);
      if (yellow) put(s, 'p1', GEM.yellow, 1);
      const a = put(s, 'p1', X04, 3);
      const t = [put(s, 'p2', B4000, 1), put(s, 'p2', B4000, 1), put(s, 'p2', DARIU, 1)];
      let x = attack(toAttack(s), a);
      expect(x.choice?.kind).toBe('multiCard');
      expect(applyAction(x, { type: 'choose', player: 'p1', pick: { cards: t } as never }, db).ok).toBe(false);
      x = settle(choose(x, { cards: [t[0]!, t[1]!] } as never));
      // BP 8000: ตัว BP 4000 สองตัว
      expect(t.map((id) => x.players.p2.hand.includes(id))).toEqual([true, true, false]);
      return [burstBlocked(x, db, 'p2', burstOf('red')), blockersFor(x, db, 'p2').length];
    };
    expect(run(false, false)).toEqual([false, 1]);
    expect(run(true, true)).toEqual([true, 0]);
  });
  it('Q4194 / Q4195 / Q4177: เนก้า-ไนน์เทล Rush เป็นผลต่อเนื่อง: เจ็มเหลืองหายก่อนป้องกัน = ป้องกันได้ · เจ็มเขียวมาทีหลัง = ห้ามเบิร์สเริ่มมีผล · ไม่มีเจ็มเหลือง = ไม่นับว่ามีเอฟเฟกต์ไม่ถูกป้องกัน', () => {
    const X04 = no('จิ้งจอกสวรรค์ทมิฬ เนก้า-ไนน์เทล');
    const s = setup();
    const y = put(s, 'p1', GEM.yellow, 1);
    const a = put(s, 'p1', X04, 3);
    const blk = put(s, 'p2', BIG, 1);
    let x = attack(toAttack(s), a);
    for (let i = 0; i < 4 && x.choice; i++) x = x.choice.kind === 'multiCard' ? choose(x, { cards: [] } as never) : settle(x);
    expect(blockersFor(x, db, 'p2')).toEqual([]);
    expect(hasUnblockableEffect(x, db, a)).toBe(true);
    expect(burstBlocked(x, db, 'p2', burstOf('red'))).toBe(false);
    // เจ็มเหลืองหาย (ตัวสีเหลืองถูกทำลายในแฟลช) = ป้องกันได้อีก และไม่นับว่ามีเอฟเฟกต์ไม่ถูกป้องกัน
    x = effect(x, 'p2', blk, [{ do: 'destroyChosenOpponent', filter: {} }], [y]);
    expect(x.players.p1.field).not.toContain(y);
    expect(blockersFor(x, db, 'p2')).toEqual([blk]);
    expect(hasUnblockableEffect(x, db, a)).toBe(false);
    // เจ็มเขียวมาทีหลัง = ห้ามเบิร์สเริ่มมีผล
    put(x, 'p1', GEM.green, 1);
    x = effect(x, 'p1', a, []);
    expect(burstBlocked(x, db, 'p2', burstOf('red'))).toBe(true);
  });
  it('Rush ต่อเนื่อง: แกรนดิควากา เจ็มเหลือง (สปิริต Lv1 ป้องกันไม่ได้) · เรดฟ็อกซ์ ต้องมีเจ็มเขียว 2 เม็ดถึงห้ามเบิร์ส (ตามแนว Q4194 / Q4195)', () => {
    const s = setup();
    const y = put(s, 'p1', GEM.yellow, 1);
    const a = put(s, 'p1', no('แมลงจ้าวดาบ แกรนดิควากา'), 1);
    const lv1 = put(s, 'p2', DARIU, 1);
    const lv2 = put(s, 'p2', DARIU, 3);
    let x = settle(attack(toAttack(s), a));
    expect(blockersFor(x, db, 'p2')).toEqual([lv2]);
    x = effect(x, 'p2', lv1, [{ do: 'destroyChosenOpponent', filter: {} }], [y]);
    expect(x.players.p1.field).not.toContain(y);
    expect(blockersFor(x, db, 'p2')).toEqual([lv1, lv2]);
    const z = setup();
    const g1 = put(z, 'p1', GEM.green, 1);
    const f = put(z, 'p1', no('เรดฟ็อกซ์'), 1);
    const src = put(z, 'p2', DARIU, 1);
    let w = settle(attack(toAttack(z), f));
    expect(burstBlocked(w, db, 'p2', burstOf('red'))).toBe(false);
    put(w, 'p1', GEM.green, 1);
    w = effect(w, 'p1', f, []);
    expect(burstBlocked(w, db, 'p2', burstOf('red'))).toBe(true);
    w = effect(w, 'p2', src, [{ do: 'destroyChosenOpponent', filter: {} }], [g1]);
    expect(burstBlocked(w, db, 'p2', burstOf('red'))).toBe(false);
  });
  it('Q18480: "มีเอฟเฟกต์ไม่ถูกป้องกัน" นับผลถาวรของการ์ดอื่นด้วย (พาร์ฟูม Lv3 ให้สปิริตที่รวมร่างกับเบรฟเผ่า [ดาราจักร])', () => {
    const PAR = db.get(no('เจ้าหญิงภูต พาร์ฟูม'));
    const g = db.all().find((c) => c.type === 'brave' && c.family.includes('ดาราจักร') && !JSON.stringify(c.effects).includes('ไม่ถูกป้องกัน'))!;
    const run = (cores: number) => {
      const s = setup();
      const p = put(s, 'p1', PAR.cardNo, cores);
      brave(s, p, g.cardNo);
      const t = put(s, 'p1', BIG, 1);
      brave(s, t, g.cardNo);
      const lone = put(s, 'p1', BIG, 1);
      const x = settle(toAttack(s));
      return [hasUnblockableEffect(x, db, t), hasUnblockableEffect(x, db, lone)];
    };
    expect(run(1)).toEqual([false, false]);
    expect(run(PAR.levels[2]!.cores)).toEqual([true, false]);
  });
  it('เมจิคัลดรอว์ Flash BP-3000 = [เอฟเฟกต์ BP-]: Charge ของสปีเอลเพิ่ม -1000 · ตัวที่กลายเป็น BP0 โดนผลของพรีมา · เลือกตัวของเราเองได้', () => {
    const MINUS: Step[] = [{ do: 'buffChosen', amount: -3000 }];
    expect(JSON.stringify(db.get(no('เมจิคัลดรอว์')).effects)).toContain('BP-3000');
    const run = (boost: string[]) => {
      const s = setup();
      for (const n of boost) put(s, 'p1', no(n), 1);
      const own = put(s, 'p1', BIG, 1);
      const t = put(s, 'p2', BIG, 1);
      return [bpOf(effect(s, 'p1', own, MINUS, [t]), t), bpOf(effect(s, 'p1', own, MINUS, [own]), own)];
    };
    expect(run([])).toEqual([10000, 10000]);
    expect(run(['นางฟ้าสปีเอล'])).toEqual([9000, 9000]);
    const s = setup();
    const p = put(s, 'p1', no('นางฟ้าพรีมา'), 2);
    const weak = put(s, 'p2', B1000, 1);
    put(s, 'p2', BIG, 1);
    const x = effect(settle(attack(toAttack(s), p)), 'p1', p, MINUS, [weak]);
    expect(x.players.p2.field).not.toContain(weak);
  });
});

describe('BS32 เหลือง', () => {
  const ETOILE = no('เจ้าหญิงนางฟ้า เอตัวล์');
  it('Q4155 / Q4156 / Q4158 / Q4162: Charge [เอฟเฟกต์ BP-] ซ้อนกัน (สปีเอล + ยูมิพิด + อีดิธ) · เอตัวล์ โจมตี BP-2000 (BP0 ไม่ถูกทำลาย)', () => {
    const run = (boost: string[]) => {
      const s = setup();
      for (const n of boost) put(s, 'p1', no(n), 1);
      const a = put(s, 'p1', ETOILE, 1);
      const t = put(s, 'p2', BIG, 1);
      return bpOf(settle(attack(toAttack(s), a), [t]), t);
    };
    expect(run([])).toBe(11000);
    expect(run(['นางฟ้าสปีเอล', 'ยูมิพิด', 'ผู้พิทักษ์โล่แสง อีดิธ'])).toBe(8000);
    const z = setup();
    const a = put(z, 'p1', ETOILE, 1);
    const weak = put(z, 'p2', B1000, 1);
    const y = settle(attack(toAttack(z), a), [weak]);
    expect(bpOf(y, weak)).toBe(0);
    expect(y.players.p2.field).toContain(weak);
  });
  it('Q4159: นางฟ้าพรีมา Flash ขณะโจมตี ทิ้งการ์ดในมือ 1 ใบ BP-1000 · Lv2 แอทแท็คสเต็ป สปิริตคู่แข่งที่กลายเป็น BP0 ถูกทำลาย (Lv1 ไม่ถูกทำลาย)', () => {
    const run = (cores: number) => {
      const s = setup();
      const p = put(s, 'p1', no('นางฟ้าพรีมา'), cores);
      const weak = put(s, 'p2', B1000, 1);
      const hand = s.players.p1.hand.length;
      const x = settle(activate(settle(attack(toAttack(s), p)), p, 0), [weak]);
      expect(x.players.p1.hand).toHaveLength(hand - 1);
      return x.players.p2.field.includes(weak);
    };
    expect([run(1), run(2)]).toEqual([true, false]);
  });
  it('Q4164 / Q4165: คิวกิ [สัตว์มายา] ของเราถูกทำลายโดยคู่แข่งพร้อมกันหลายตัว (รวมตัวเอง) = จั่วใบเดียว', () => {
    const s = setup();
    put(s, 'p1', no('สัตว์ร้าย คิวกิ'), 1);
    put(s, 'p1', no('บานิแลป'), 1);
    const src = put(s, 'p2', DARIU, 1);
    const hand = s.players.p1.hand.length;
    const x = effect(s, 'p2', src, DESTROY_ALL);
    expect(x.players.p1.field).toEqual([]);
    expect(x.players.p1.hand).toHaveLength(hand + 1);
  });
  it('Q4166: นักดาบเพนตัน ถูกทำลาย เสื่อมสภาพสปิริตสีเหลืองของเรา 1 ตัวเพื่อคงอยู่ · Lv2 ขณะรวมร่าง โจมตี BP-3000', () => {
    const PEN = no('นักดาบเพนตัน');
    const s = setup();
    const p = put(s, 'p1', PEN, 1);
    const y1 = put(s, 'p1', GEM.yellow, 1);
    const src = put(s, 'p2', DARIU, 1);
    const x = effect(s, 'p2', src, DESTROY_ONE, [p]);
    expect([x.players.p1.field.includes(p), x.cards[p]!.state, x.cards[y1]!.state]).toEqual([true, 'exhausted', 'exhausted']);
    // ไม่มีสปิริตสีเหลืองตัวอื่นที่ฟื้นสภาพ = ถูกทำลาย
    const z = setup();
    const p2 = put(z, 'p1', PEN, 1);
    const src2 = put(z, 'p2', DARIU, 1);
    expect(effect(z, 'p2', src2, DESTROY_ONE, [p2]).players.p1.field).not.toContain(p2);
    const w = setup();
    const a = put(w, 'p1', PEN, 2);
    brave(w, a, BRAVE);
    const t = put(w, 'p2', BIG, 1);
    expect(bpOf(settle(attack(toAttack(w), a), [t]), t)).toBe(10000);
  });
  it('Q4169: ซิลันต์ โจมตี ป้องกันได้เฉพาะสปิริตคอสต์ 5/6 + Rush เจ็มม่วง ส่งคอร์ 2 เม็ดลงแทรช · Lv2 Holy Life', () => {
    const s = setup();
    put(s, 'p1', GEM.purple, 1);
    const a = put(s, 'p1', no('จักรพรรดิมังกรมายา ซิลันต์'), 3);
    const c6 = put(s, 'p2', BIG, 3);
    put(s, 'p2', DARIU, 1);
    const trash = s.players.p2.trashCores.length;
    const life = s.players.p1.life.length;
    const x = settle(attack(toAttack(s), a), [c6]);
    expect(blockersFor(x, db, 'p2')).toEqual([c6]);
    expect(x.players.p2.trashCores).toHaveLength(trash + 2);
    expect(finish(x).players.p1.life).toHaveLength(life + 1);
  });
  it('Q20266 / Q20267: อาแวงเคิล [รวมร่าง] ไม่ถูกป้องกันโดยสปิริต Lv1 + Rush เจ็มม่วง ส่งคอร์บนฟิลด์คู่แข่ง 1 เม็ด · แองเจิลเอ้ก อัญเชิญลาลาฟาเอล (Charge ที่ Lv3) ที่ Lv1 ได้', () => {
    const s = setup();
    put(s, 'p1', GEM.purple, 1);
    const a = put(s, 'p1', BIG, 1);
    brave(s, a, no('อาแวงเคิล'));
    const lv1 = put(s, 'p2', DARIU, 1);
    const lv2 = put(s, 'p2', DARIU, 4);
    const x = settle(attack(toAttack(s), a), [lv2]);
    expect(blockersFor(x, db, 'p2')).toEqual([lv2]);
    expect(x.cards[lv2]!.cores).toHaveLength(3);
    void lv1;
    const z = setup();
    const egg = card(z, 'p1', no('แองเจิลเอ้ก'), 'hand');
    const lala = card(z, 'p1', no('อัครเทวดา ลาลาฟาเอล'), 'hand');
    const y = settle(summon(z, egg), [lala]);
    expect(y.players.p1.field).toContain(lala);
    expect(cardLevel(y, db, lala)).toBe(1);
  });
  it('Q22501 / Q22502: เนินเขาแสงส่อง [วิญญาณเทพ] โจมตีลดไลฟ์ = จั่ว 1 · Lv2 สปิริตที่มี Charge ถูกทำลายโดยคู่แข่ง เสื่อมสภาพเน็กซัสนี้เพื่อคงอยู่', () => {
    const HILL = no('เนินเขาแสงส่อง');
    const s = setup();
    put(s, 'p1', HILL, 0);
    const a = put(s, 'p1', no('ยูมิพิด'), 1);
    const hand = s.players.p1.hand.length;
    expect(finish(attack(toAttack(s), a)).players.p1.hand).toHaveLength(hand + 1);
    const z = setup();
    const n = put(z, 'p1', HILL, 1);
    const c = put(z, 'p1', no('ยูมิพิด'), 1);
    const src = put(z, 'p2', DARIU, 1);
    const x = effect(z, 'p2', src, DESTROY_ONE, [c]);
    expect([x.players.p1.field.includes(c), x.cards[c]!.state, x.cards[n]!.state]).toEqual([true, 'exhausted', 'exhausted']);
  });
  it('Q25164: สตีลฮาร์ต ใช้ในเมนสเต็ปไม่ได้ · Flash เจ็มของสปิริตคู่แข่ง 1 ตัวเป็น 0 · ไลท์นิ่งแอทแท็ค BP-3000 + Rush เจ็มม่วง ทำลาย BP ไม่เกิน 5000 ที่เสื่อมสภาพ', () => {
    const s = setup();
    const m = card(s, 'p1', no('สตีลฮาร์ต'), 'hand');
    const n = payableCost(s, db, 'p1', db.get(s.cards[m]!.cardNo), baseCost(s, db, m));
    expect(applyAction(s, { type: 'useMagic', player: 'p1', cardId: m, payment: s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul).slice(0, n), timing: 'flash' }, db).ok).toBe(false);
    const z = setupP2();
    const a = put(z, 'p2', DARIU, 1);
    const m2 = card(z, 'p1', no('สตีลฮาร์ต'), 'hand');
    const life = z.players.p1.life.length;
    let y = toP1Flash(p2Attack(z, a));
    y = settle(flashMagic(y, m2), [a]);
    expect(finish(y).players.p1.life).toHaveLength(life);
    const w = setup();
    put(w, 'p1', GEM.purple, 1);
    const atk = put(w, 'p1', DARIU, 1);
    const ex = put(w, 'p2', B5000, 1, 'exhausted');
    const l = card(w, 'p1', no('ไลท์นิ่งแอทแท็ค'), 'hand');
    const v = settle(flashMagic(toP1Flash(settle(attack(toAttack(w), atk))), l), [ex]);
    expect(v.players.p2.field).not.toContain(ex);
  });
  it('Q4197 / Q4199: ลาลาฟาเอล [วิญญาณเทพ] โจมตี BP-3000 · Lv2 ระหว่างที่ตัวนี้โจมตี สปิริตคู่แข่งที่กลายเป็น BP0 นำกลับไปไว้บนสุดเด็คได้ (ตัวอื่นโจมตี = ไม่ได้)', () => {
    const X05 = no('อัครเทวดา ลาลาฟาเอล');
    const run = (selfAttacks: boolean) => {
      const s = setup();
      const l = put(s, 'p1', X05, 3);
      const other = put(s, 'p1', no('ยูมิพิด'), 1);
      const t = put(s, 'p2', DARIU, 1);
      const x = settle(attack(toAttack(s), selfAttacks ? l : other), [t]);
      return x.players.p2.field.includes(t) ? bpOf(x, t) : x.players.p2.deck[0] === t ? 'deckTop' : 'gone';
    };
    // ยูมิพิด Charge -1000 รวมเป็น -4000
    expect([run(true), run(false)]).toEqual(['deckTop', 0]);
  });
});

describe('BS32 ฟ้า', () => {
  it('Q4172: ไจลส์ Lv2 โจมตีทิ้งเด็ค 2 ใบ · เดทัสแห่งตรีศูล Crush ทิ้งเท่า Lv · พาโทรคลอส Charge +1 ใบ · ทัตสึโนะ-ดราโก โจมตี Lv +1 จนจบการต่อสู้', () => {
    const run = (name: string, cores: number, extra: string[] = []) => {
      const s = setup();
      for (const n of extra) put(s, 'p1', no(n), 1);
      const a = put(s, 'p1', no(name), cores);
      const deck = s.players.p2.deck.length;
      return deck - settle(attack(toAttack(s), a)).players.p2.deck.length;
    };
    expect([run('ผู้พิทักษ์โล่สมุทร ไจลส์', 1), run('ผู้พิทักษ์โล่สมุทร ไจลส์', 3)]).toEqual([0, 2]);
    expect([run('เดทัสแห่งตรีศูล', 1), run('เดทัสแห่งตรีศูล', 4)]).toEqual([1, 3]);
    expect(run('เดทัสแห่งตรีศูล', 1, ['ขุนพลอัศวินศึก พาโทรคลอส'])).toBe(2);
    const s = setup();
    const d = put(s, 'p1', no('ทัตสึโนะ-ดราโก'), 1);
    let x = settle(attack(toAttack(s), d));
    expect([cardLevel(x, db, d), bpOf(x, d)]).toEqual([2, 4000]);
    x = finish(x);
    expect(cardLevel(x, db, d)).toBe(1);
  });
  it('คาโมโอเนะ โจมตี คอร์วอยด์ 1 เม็ดบนเน็กซัสเรา + Rush เจ็มเขียว บนสปิริตเรา · โคโนฮะกานิน [รวมร่าง] Lv +1 + Rush', () => {
    const s = setup();
    put(s, 'p1', GEM.green, 1);
    const n = put(s, 'p1', NEXUS, 0);
    const a = put(s, 'p1', no('คาโมโอเนะ'), 1);
    const x = settle(attack(toAttack(s), a), [a]);
    expect([x.cards[n]!.cores.length, x.cards[a]!.cores.length]).toEqual([1, 2]);
    const z = setup();
    const host = put(z, 'p1', BIG, 1);
    brave(z, host, no('โคโนฮะกานิน'));
    const lv = cardLevel(z, db, host);
    expect(cardLevel(settle(attack(toAttack(z), host)), db, host)).toBe(lv + 1);
  });
  it('Q4173: อาคาชิ อัญเชิญ ทำลายคอสต์ไม่เกิน 4 · Lv2 ขณะรวมร่าง สปิริตสีฟ้าของเรา (รวมตัวเอง) โจมตี ทำลายคอสต์ไม่เกิน 3', () => {
    const AKASHI = no('ผู้ใช้ดาบคลื่นคลั่ง อาคาชิ');
    const s = setup();
    const h = card(s, 'p1', AKASHI, 'hand');
    const c4 = put(s, 'p2', no('ควิกแซนด์ ดราก้อน'), 1);
    const c6 = put(s, 'p2', BIG, 1);
    const x = settle(summon(s, h), [c6, c4]);
    expect([x.players.p2.field.includes(c4), x.players.p2.field.includes(c6)]).toEqual([false, true]);
    const run = (withBrave: boolean) => {
      const z = setup();
      const a = put(z, 'p1', AKASHI, 3);
      if (withBrave) brave(z, a, BRAVE);
      const c3 = put(z, 'p2', B4000, 1);
      return settle(attack(toAttack(z), a), [c3]).players.p2.field.includes(c3);
    };
    expect([run(false), run(true)]).toEqual([true, false]);
  });
  it('Q4174: ซังโกะโจ Flash ส่งคอร์บนฟิลด์เรา 1 เม็ดลงแทรช ทำลายสปิริตที่มีเอฟเฟกต์ "ไม่ถูกป้องกัน" · คอลล์ออฟดีพ (Q25168) + Rush เจ็มเขียว', () => {
    const UNB = no('จักรพรรดิมังกรมายา ซิลันต์');
    const s = setup();
    const sg = put(s, 'p1', no('พระนอกรีต ซังโกะโจ'), 1);
    const a = put(s, 'p1', DARIU, 1);
    const u = put(s, 'p2', UNB, 1);
    const plainCard = put(s, 'p2', DARIU, 1);
    const trash = s.players.p1.trashCores.length;
    const x = settle(activate(settle(attack(toAttack(s), a)), sg, 0), [u]);
    expect([x.players.p2.field.includes(u), x.players.p2.field.includes(plainCard)]).toEqual([false, true]);
    expect(x.players.p1.trashCores.length).toBeGreaterThan(trash);
    const z = setup();
    put(z, 'p1', GEM.green, 1);
    const a2 = put(z, 'p1', DARIU, 1);
    const u2 = put(z, 'p2', UNB, 1);
    const o = put(z, 'p2', DARIU, 1);
    const m = card(z, 'p1', no('คอลล์ออฟดีพ'), 'hand');
    const y = settle(flashMagic(toP1Flash(settle(attack(toAttack(z), a2))), m), [u2, o]);
    expect(y.players.p2.field).not.toContain(u2);
    expect(y.cards[o]!.state).toBe('exhausted');
    // Q25198: ตัวที่ได้รับผล "ไม่ถูกป้องกัน" จากเอฟเฟกต์ในเทิร์นนี้ ก็นับว่ามีเอฟเฟกต์ไม่ถูกป้องกัน
    const w = setup();
    put(w, 'p1', GEM.green, 1);
    const a3 = put(w, 'p1', DARIU, 1);
    const t3 = put(w, 'p2', DARIU, 1);
    const o3 = put(w, 'p2', DARIU, 1);
    w.unblockableTurn = [{ cardId: t3, turn: w.turn } as never];
    const m3 = card(w, 'p1', no('คอลล์ออฟดีพ'), 'hand');
    const v = settle(flashMagic(toP1Flash(settle(attack(toAttack(w), a3))), m3), [t3, o3]);
    expect(v.players.p2.field).not.toContain(t3);
  });
  it('พาโทรคลอส โจมตี: เสื่อมสภาพสปิริตที่มี Charge ตัวอื่นของเราเพื่อฟื้นสภาพ · ซีโพลิป Lv2 ทำลายคอสต์ไม่เกิน 4 + Rush เจ็มเขียว เสื่อมสภาพ', () => {
    const s = setup();
    const p = put(s, 'p1', no('ขุนพลอัศวินศึก พาโทรคลอส'), 1);
    const ch = put(s, 'p1', CHARGER, 1);
    const x = settle(option(attack(toAttack(s), p), 'เสื่อมสภาพสปิริตที่มี Charge'), [ch]);
    expect([x.cards[p]!.state, x.cards[ch]!.state]).toEqual(['refresh', 'exhausted']);
    const z = setup();
    put(z, 'p1', GEM.green, 1);
    const sp = put(z, 'p1', no('สัตว์ทะเลต่างภพ ซีโพลิป'), 2);
    const c1 = put(z, 'p2', DARIU, 1);
    const c6 = put(z, 'p2', BIG, 1);
    const y = settle(attack(toAttack(z), sp), [c1, c6]);
    expect(y.players.p2.field).not.toContain(c1);
    expect(y.cards[c6]!.state).toBe('exhausted');
  });
  it('ไซโคล-อาร์มส์ [รวมร่าง] ผู้รวมร่างถูกทำลาย ทำลายเน็กซัสเรา 1 ใบเพื่อคงอยู่แบบเสื่อมสภาพ', () => {
    const s = setup();
    const host = put(s, 'p1', BIG, 1);
    brave(s, host, no('ไซโคล-อาร์มส์'));
    const n = put(s, 'p1', NEXUS, 0);
    const src = put(s, 'p2', DARIU, 1);
    const x = effect(s, 'p2', src, DESTROY_ONE, [host]);
    expect([x.players.p1.field.includes(host), x.cards[host]!.state, x.players.p1.field.includes(n)]).toEqual([true, 'exhausted', false]);
  });
  it('Q22503 / Q22504: ปากมหึมาของเจ้าสมุทร แอทแท็คสเต็ป สปิริตคอสต์ไม่เกิน 2 โจมตีไม่ได้ · Lv2 ผู้โจมตีไม่ส่งคอร์ในรีเสิร์ฟ 1 เม็ดลงแทรช = เอฟเฟกต์เมื่อโจมตีไม่ทำงาน', () => {
    const MOUTH = no('ปากมหึมาของเจ้าสมุทร');
    const s = setup();
    put(s, 'p2', MOUTH, 0);
    const low = put(s, 'p1', DARIU, 1);
    const ok = put(s, 'p1', B4000, 1);
    const x = toAttack(s);
    expect([canAttackWith(x, db, low), canAttackWith(x, db, ok)]).toEqual([false, true]);
    const run = (payIt: boolean) => {
      const z = setup();
      put(z, 'p2', MOUTH, 1);
      const a = put(z, 'p1', no('เดทัสแห่งตรีศูล'), 1);
      const deck = z.players.p2.deck.length;
      const trash = z.players.p1.trashCores.length;
      const y = settle(option(attack(toAttack(z), a), payIt ? 'ส่งคอร์ในรีเสิร์ฟ 1 เม็ดลงแทรช' : 'ไม่จ่าย'));
      return [deck - y.players.p2.deck.length, y.players.p1.trashCores.length - trash];
    };
    expect(run(true)).toEqual([1, 1]);
    expect(run(false)).toEqual([0, 0]);
  });
  it('Q25172: ฟินิชโบลว์ ในการต่อสู้นี้ BP+3000 · ทำลายเฉพาะสปิริตคู่แข่งจากการเทียบ BP = ทิ้งเด็คคู่แข่ง 7 ใบ', () => {
    const s = setup();
    const a = put(s, 'p1', DARIU, 1);
    const b = put(s, 'p2', no('ควิกแซนด์ ดราก้อน'), 1); // BP 4000
    const m = card(s, 'p1', no('ฟินิชโบลว์'), 'hand');
    let x = toP1Flash(settle(blockWith(settle(attack(toAttack(s), a)), b)));
    x = settle(flashMagic(x, m), [a]);
    expect(bpOf(x, a)).toBe(6000);
    const deck = x.players.p2.deck.length;
    x = finish(x);
    expect(x.players.p2.field).not.toContain(b);
    expect(x.players.p2.deck).toHaveLength(deck - 7);
  });
  it('Q4203 / Q4205: ลีฟ-ซีดรา คู่แข่งสั่งใช้ได้เฉพาะเบิร์สสีเดียวกับเจ็มบนฟิลด์ตัวเอง · Lv2 โจมตี คู่แข่งใช้การ์ดเมจิคไม่ได้ + Rush เจ็มเขียว ชนะการเทียบ BP = ไลฟ์คู่แข่ง 2 เม็ดไปรีเสิร์ฟ', () => {
    const X06 = no('มังกรพฤกษาสรรพสิ่ง ลีฟ-ซีดรา');
    const s = setup();
    put(s, 'p1', GEM.green, 1);
    const a = put(s, 'p1', X06, 4);
    const b = put(s, 'p2', DARIU, 1);
    expect([burstBlocked(s, db, 'p2', burstOf('red')), burstBlocked(s, db, 'p2', burstOf('white'))]).toEqual([false, true]);
    let x = settle(attack(toAttack(s), a));
    expect(!!magicBanned(x, 'p2', db, magicOf('red'))).toBe(true);
    const life = x.players.p2.life.length;
    x = finish(x, b);
    expect(x.players.p2.field).not.toContain(b);
    expect(x.players.p2.life).toHaveLength(life - 2);
    expect(!!magicBanned(x, 'p2', db, magicOf('red'))).toBe(false);
  });
});
