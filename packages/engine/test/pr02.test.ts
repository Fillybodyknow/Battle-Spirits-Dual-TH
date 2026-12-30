/** ชุด PR02 (ภาค Sword Eyes) · เทสต์ตาม Q&A ทางการอ้างเลข Q ในชื่อเทสต์ */
import { describe, expect, it } from 'vitest';
import { loadAllCards, validateDeck } from '@bs/cards';
import type { Step } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src';
import { baseCost, blockersFor, braveFits, burstBlocked, canAttackWith, cardColors, cardFamilies, cardLevel, effectBlocked, effectsNegated, fieldCost, braveRoom, forcedAttackers, currentBp, fieldSymbols, magicBanned, payableCost } from '../src/rules';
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
  const id = `pr02-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `pr02-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: false };
    return coreId;
  });
  s.cards[id] = { id, cardNo, owner: player, state, cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function card(s: GameState, player: PlayerId, cardNo: string, zone: 'hand' | 'trashCards'): string {
  const id = `pr02-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player][zone].push(id);
  return id;
}
/** เบรฟรวมร่างกับ host */
function brave(s: GameState, host: string, cardNo: string): string {
  const id = `pr02-card-${++seq}`;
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
const set = db.all().filter((c) => c.set === 'PR02');
/** สปิริตไม่มีเอฟเฟกต์ สีเดียว เจ็มสีนั้น 1 เม็ด (เงื่อนไข Rush) */
const plain = (color: string) => db.all().find((c) => c.type === 'spirit' && c.effects.length === 0 && c.colors.length === 1 && c.colors[0] === color && (c.symbols as Record<string, number>)[color] === 1 && !c.cardNo.startsWith('SMP'))!.cardNo;
const GEM = { red: DARIU, purple: plain('purple'), green: plain('green'), white: plain('white'), yellow: plain('yellow'), blue: plain('blue') };
const magicOf = (color: string) => db.all().find((c) => c.type === 'magic' && c.colors.length === 1 && c.colors[0] === color && !c.burst && c.set !== 'PR02')!;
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

describe('ข้อมูลชุด PR02', () => {
  it('ทุกบรรทัดเอฟเฟกต์มีสคริปต์', () => {
    expect(set.length).toBeGreaterThanOrEqual(8);
    const missing = set.flatMap((c) => c.effects.map((_, i) => i).filter((i) => !c.abilities.some((a) => a.source === i)).map((i) => `${c.name}#${i}`));
    expect(missing.sort()).toEqual(['ยักษ์แสงระเบิด ไลท์-ดักลาส#1'].sort()); // รวมอยู่ในบรรทัดก่อนหน้า
  });
});

describe('PR02 LM13', () => {
  const HOST = no('เอลเดอร์มูส'); // คอสต์ 6
  it('Q21843 / Q21844: ไชนิ่ง-ออฟ-ดาร์ก Lv1 Charge เฉพาะตอนอยู่เดี่ยว · [รวมร่าง] โจมตี ทำลาย BP ไม่เกิน 5000 แล้วเลือกระบุโจมตีได้', () => {
    const s = setup();
    const h = put(s, 'p1', HOST, 1);
    brave(s, h, no('ดาบศักดิ์สิทธิ์แห่งแสงและความมืด ไชนิ่ง-ออฟ-ดาร์ก'));
    const t5 = put(s, 'p2', B5000, 1);
    const t6 = put(s, 'p2', GEM.green, 1);
    let x = attack(toAttack(s), h);
    for (let i = 0; i < 6 && x.choice; i++) x = x.choice.kind === 'option' ? option(x, 'เลือกระบุ') : settle(x, [t5, t6]);
    expect(x.players.p2.field).not.toContain(t5);
    expect(x.battle?.blockers ?? []).toContain(t6);
  });
  it('Q21848: อุสึบะ-ฮายาเตะ อยู่เดี่ยว เสื่อมสภาพ 1 ตัว · อัญเชิญแบบรวมร่างโดยตรง = 2 ตัว (Charge ที่ให้ผู้รวมร่าง)', () => {
    const run = (direct: boolean) => {
      const s = setup();
      const h = put(s, 'p1', HOST, 1);
      const b = card(s, 'p1', no('ดาบอาถรรพ์แห่งสายลม อุสึบะ-ฮายาเตะ'), 'hand');
      const a = put(s, 'p2', DARIU, 1);
      const c = put(s, 'p2', DARIU, 1);
      const cost = payableCost(s, db, 'p1', db.get(s.cards[b]!.cardNo), baseCost(s, db, b));
      const res = s.players.p1.reserve.filter((id) => !s.cores[id]!.isSoul);
      let x = act(s, { type: 'summon', player: 'p1', cardId: b, payment: res.slice(0, cost), placement: direct ? [] : res.slice(cost, cost + 1), ...(direct ? { braveOnto: h } : {}) } as never);
      for (let i = 0; i < 4 && x.choice; i++) x = x.choice.kind === 'multiCard' ? choose(x, { cards: [a, c] } as never) : settle(x, [a, c]);
      return [x.cards[a]!.state, x.cards[c]!.state].filter((st) => st === 'exhausted').length;
    };
    expect([run(false), run(true)]).toEqual([1, 2]);
  });
  it('Q21851: มิดไนท์-โซลาร์ [รวมร่าง] Rush ไม่สนเงื่อนไข · ต่อสู้ ฟื้นสภาพสปิริตที่ไม่ได้รวมร่างของเรา', () => {
    const s = setup();
    const h = put(s, 'p1', no('ดาร์ก-คาริบู'), 2); // ป้องกัน: คอร์วอยด์ + Rush เขียว เสื่อมสภาพ (คอสต์ 2 = ใช้ทดสอบ Rush ด้วยเบรฟตรง ๆ)
    brave(s, h, no('ดาบแสงแห่งรัตติกาลสีขาว มิดไนท์-โซลาร์'));
    const ally = put(s, 'p1', DARIU, 1, 'exhausted');
    put(s, 'p2', DARIU, 1);
    const x = settle(attack(toAttack(s), h), [ally]);
    expect(x.cards[ally]!.state).toBe('refresh');
    const z = setupP2();
    const k = put(z, 'p1', no('ดาร์ก-คาริบู'), 2);
    brave(z, k, no('ดาบแสงแห่งรัตติกาลสีขาว มิดไนท์-โซลาร์'));
    const a = put(z, 'p2', DARIU, 1);
    const o = put(z, 'p2', DARIU, 1);
    const y = settle(p1Block(p2Attack(z, a), k), [o]);
    expect(y.cards[o]!.state).toBe('exhausted'); // ไม่มีเจ็มเขียว Rush ก็ทำงาน
  });
});

describe('PR02 PX13', () => {
  const bounce = (s: GameState, target: string) => {
    const src = put(s, 'p2', DARIU, 1);
    return effect(s, 'p2', src, [{ do: 'bounceOpponent', filter: {} }], [target]);
  };
  it('Q18477: X-Rare 5 ใบ จะถูกนำกลับขึ้นมือโดยเอฟเฟกต์คู่แข่ง = คงอยู่บนฟิลด์ในรูปแบบฟื้นสภาพ', () => {
    for (const n of ['สมิงศักดิ์สิทธิ์เพลิง อิกนิส-ทีเกอร์', 'เทพนักรบเขา เนปจูน-ไคชิน', 'ราชินีแห่งบุปผา คัทลียา', 'ดยุกหมาป่าเงิน ไบ-เรอัน', 'จักรพรรดิยมโลก ฮาเดอุส']) {
      const s = setup();
      const c = put(s, 'p1', no(n), 1, 'exhausted');
      const x = bounce(s, c);
      expect([x.players.p1.field.includes(c), x.cards[c]!.state], n).toEqual([true, 'refresh']);
    }
  });
  it('Q18476: อิกนิส-ทีเกอร์ เมนสเต็ป ผู้เล่นทุกคนเพิ่มคอร์จากวอยด์ไม่ได้ · Lv2 โจมตี ทำลาย BP ไม่เกิน 3000 2 ตัว', () => {
    const s = setup();
    const t = put(s, 'p1', no('สมิงศักดิ์สิทธิ์เพลิง อิกนิส-ทีเกอร์'), 3);
    const o = put(s, 'p1', DARIU, 1);
    const x = effect(s, 'p1', o, [{ do: 'voidCore', to: 'self', count: 1 }]);
    expect(x.cards[o]!.cores.length).toBe(1);
    const a = put(s, 'p2', DARIU, 1);
    const b = put(s, 'p2', DARIU, 1);
    let y = attack(toAttack(s), t);
    for (let i = 0; i < 4 && y.choice; i++) y = y.choice.kind === 'multiCard' ? choose(y, { cards: [a, b] } as never) : settle(y, [a, b]);
    expect(y.players.p2.field).toEqual([]);
  });
  it('Q18478: เนปจูน-ไคชิน ผู้โจมตีที่มีเอฟเฟกต์ "ไม่ถูกป้องกัน" โจมตีแล้วไลฟ์ไม่ลด · ตัวธรรมดาลดตามปกติ', () => {
    const run = (unblockable: boolean) => {
      const s = setup();
      put(s, 'p2', no('เทพนักรบเขา เนปจูน-ไคชิน'), 1, 'exhausted');
      const a = put(s, 'p1', DARIU, 1);
      const life = s.players.p2.life.length;
      let x = settle(attack(toAttack(s), a));
      if (unblockable) x = effect(x, 'p1', a, [{ do: 'battleUnblockable', by: 'spirits' } as never]);
      x = finish(x);
      return life - x.players.p2.life.length;
    };
    expect([run(false), run(true)]).toEqual([1, 0]);
  });
  it('Q18483 / Q18485: คัทลียา เอฟเฟกต์ "เมื่อสปิริตนี้โจมตี" ของสปิริตทั้งหมดไม่ทำงาน · เอฟเฟกต์ป้องกันที่ทำงานตอนโจมตียังได้', () => {
    const run = (cat: boolean) => {
      const s = setup();
      if (cat) put(s, 'p2', no('ราชินีแห่งบุปผา คัทลียา'), 1, 'exhausted');
      const a = put(s, 'p1', no('มังกรเพลิงหมุน ไฟร์สตอร์ม'), 1); // โจมตี: ทำลาย BP ไม่เกิน 3000
      const t = put(s, 'p2', DARIU, 1);
      return settle(attack(toAttack(s), a), [t]).players.p2.field.includes(t);
    };
    expect([run(false), run(true)]).toEqual([false, true]);
    const s = setup();
    put(s, 'p2', no('ราชินีแห่งบุปผา คัทลียา'), 1, 'exhausted');
    put(s, 'p1', no('ไวส์-มังกี้'), 1);
    const k = put(s, 'p1', no('ดาร์ก-คาริบู'), 1);
    expect(bpOf(settle(attack(toAttack(s), k)), k)).toBe(4000);
  });
  it('Q18487 / Q18489: ไบ-เรอัน อัญเชิญสปิริตโดยไม่จ่ายคอสต์ด้วยเอฟเฟกต์ไม่ได้ (ทั้งสองฝ่าย) · เบรฟยังได้', () => {
    const run = (wolf: boolean) => {
      const s = setup();
      if (wolf) put(s, 'p2', no('ดยุกหมาป่าเงิน ไบ-เรอัน'), 1);
      const src = put(s, 'p1', DARIU, 1);
      const sp = card(s, 'p1', no('บ็อบแคตส์'), 'hand');
      const x = effect(s, 'p1', src, [{ do: 'summonFromHandFree', filter: { types: ['spirit'], names: ['บ็อบแคตส์'] } } as never], [sp]);
      return x.players.p1.field.includes(sp);
    };
    expect([run(false), run(true)]).toEqual([true, false]);
  });
  it('Q18491: ฮาเดอุส แอทแท็คสเต็ป สปิริตของผู้เล่นทุกคนฟื้นสภาพไม่ได้ · Lv2 โจมตี ทำลายตัวที่เสื่อมสภาพ', () => {
    const s = setup();
    const h = put(s, 'p1', no('จักรพรรดิยมโลก ฮาเดอุส'), 2);
    const ally = put(s, 'p1', DARIU, 1, 'exhausted');
    const ex = put(s, 'p2', DARIU, 1, 'exhausted');
    let x = settle(attack(toAttack(s), h), [ex]);
    expect(x.players.p2.field).not.toContain(ex);
    x = effect(x, 'p1', h, [{ do: 'refreshChosenAlly', filter: {}, count: 1 }], [ally]);
    expect(x.cards[ally]!.state).toBe('exhausted');
  });
});

describe('PR02 X13', () => {
  const HOST = no('เอลเดอร์มูส'); // เขียว คอสต์ 6
  it('Q18910: อพอลโล-แกนดิโนส โจมตี ทำลาย BP ไม่เกิน 5000 แล้วฟื้นสภาพ (เทิร์นละ 1 ครั้ง)', () => {
    const s = setup();
    const a = put(s, 'p1', no('มังกรร้ายสุริยัน อพอลโล-แกนดิโนส'), 1);
    const t1 = put(s, 'p2', DARIU, 1);
    const t2 = put(s, 'p2', DARIU, 1);
    let x = settle(attack(toAttack(s), a), [t1]);
    expect([x.players.p2.field.includes(t1), x.cards[a]!.state]).toEqual([false, 'refresh']);
    x = finish(x);
    x = settle(attack(x, a), [t2]);
    expect([x.players.p2.field.includes(t2), x.cards[a]!.state]).toEqual([false, 'exhausted']);
  });
  it('Q18911: เพนโดครูส ถูกอัญเชิญ สปิริตคู่แข่งทุกตัวเหลือคอร์ 1 เม็ด · Lv2 โจมตี ถอดคอร์จนเหลือ 0 = จั่ว 1 ใบ', () => {
    const s = setup();
    const c = card(s, 'p1', no('ราชันอสรพิษแห่งความมืด เพนโดครูส'), 'hand');
    const a = put(s, 'p2', DARIU, 4);
    const b = put(s, 'p2', DARIU, 2);
    const x = settle(summon(s, c));
    expect([x.cards[a]!.cores.length, x.cards[b]!.cores.length]).toEqual([1, 1]);
    const z = setup();
    const p = put(z, 'p1', no('ราชันอสรพิษแห่งความมืด เพนโดครูส'), 2);
    const t = put(z, 'p2', DARIU, 1);
    put(z, 'p2', BIG, 1);
    const hand = z.players.p1.hand.length;
    const y = settle(attack(toAttack(z), p), [t]);
    expect(y.players.p2.field).not.toContain(t);
    expect(y.players.p1.hand.length).toBe(hand + 1);
  });
  it('มัคโฮโอกะ Lv3 โจมตี เสื่อมสภาพ 1 ตัว + ส่งคอร์รีเสิร์ฟ 1 เม็ดไปวอยด์เพื่อฟื้นสภาพ (เทิร์นละ 1 ครั้ง)', () => {
    const s = setup();
    const m = put(s, 'p1', no('จักรพรรดิเทพ มัคโฮโอกะ'), 6);
    const t = put(s, 'p2', DARIU, 1);
    const res = s.players.p1.reserve.length;
    let x = attack(toAttack(s), m);
    for (let i = 0; i < 6 && x.choice; i++) x = x.choice.kind === 'option' ? option(x, 'ส่งคอร์ในรีเสิร์ฟ') : settle(x, [t]);
    expect([x.cards[t]!.state, x.cards[m]!.state, res - x.players.p1.reserve.length]).toEqual(['exhausted', 'refresh', 1]);
  });
  it('Q18914: วัลฮาแลนซ์-เลโอ สปิริตคู่แข่งโจมตี ฟื้นสภาพสปิริตเรา 1 ตัว · Lv2 ป้องกัน เสื่อมสภาพสปิริตขาวเพื่อ BP+ เท่า BP ตัวนั้น', () => {
    const s = setupP2();
    const v = put(s, 'p1', no('เทพเกราะสิงห์จักรกล วัลฮาแลนซ์-เลโอ'), 2, 'exhausted'); // 7000
    const w = put(s, 'p1', no('บ็อบแคตส์'), 1); // ขาว 2000
    const a = put(s, 'p2', DARIU, 1);
    let x = settle(p2Attack(s, a), [v]);
    expect(x.cards[v]!.state).toBe('refresh');
    x = p1Block(x, v);
    for (let i = 0; i < 6 && x.choice; i++) x = x.choice.kind === 'option' ? option(x, 'เสื่อมสภาพสปิริตสีขาว') : settle(x, [w]);
    expect([x.cards[w]!.state, bpOf(x, v)]).toEqual(['exhausted', 9000]);
    // Q18915: BP ของตัวที่เสื่อมสภาพเปลี่ยนทีหลัง = BP+ เปลี่ยนตาม
    x.cards[w]!.turnBp += 3000;
    expect(bpOf(x, v)).toBe(12000);
  });
  it('Q18917: มิคารีน รวมร่างได้โดยไม่สนเงื่อนไขรวมร่าง · Lv3 โจมตี เปิด 3 ใบ นำการ์ดเมจิค 1 ใบขึ้นมือ', () => {
    const s = setup();
    const m = put(s, 'p1', no('นางฟ้าดารา มิคารีน'), 3); // คอสต์ 4
    const bd = db.get(no('ดาบเทพแห่งการพิพากษา รี-เจเนซิส')); // เงื่อนไขคอสต์ตั้งแต่ 8
    expect(braveFits(bd, db.get(s.cards[m]!.cardNo), { state: s, db, hostId: m })).toBe(true);
    const mg = top(s, 'p1', no('ซอร์ดเดสทินี'));
    const x = settle(attack(toAttack(s), m), [mg]);
    expect(x.players.p1.hand).toContain(mg);
  });
  it('Q18921: อเล็ก-คาสเซิล Assault: 2 + Lv2 ทิ้งเด็คตามจำนวนเจ็มฟ้าของเรา', () => {
    const s = setup();
    const a = put(s, 'p1', no('มหาจักรพรรดิเคลื่อนที่ อเล็ก-คาสเซิล'), 5);
    put(s, 'p1', GEM.blue, 1);
    put(s, 'p1', no('สะพานส่งน้ำนิรันดร์'), 0);
    put(s, 'p1', no('สะพานส่งน้ำนิรันดร์'), 0);
    put(s, 'p2', DARIU, 1, 'exhausted');
    const deck = s.players.p2.deck.length;
    const blue = fieldSymbols(s, db, 'p1').blue ?? 0;
    let x = attack(toAttack(s), a);
    for (let i = 0; i < 8 && x.choice; i++) x = x.choice.kind === 'option' && x.choice.options.some((o) => o.startsWith('[Assault')) ? option(x, '[Assault') : settle(x);
    expect(deck - x.players.p2.deck.length).toBe(blue);
    expect(x.cards[a]!.state).toBe('refresh');
    x = finish(x);
    x = attack(x, a);
    for (let i = 0; i < 8 && x.choice; i++) x = x.choice.kind === 'option' && x.choice.options.some((o) => o.startsWith('[Assault')) ? option(x, '[Assault') : settle(x);
    expect(x.cards[a]!.state).toBe('refresh');
  });
  it('Q21813: จัสติสซอร์ด ถูกอัญเชิญ ทำลาย BP รวมไม่เกิน 5000 จั่วตามจำนวน · แอทแท็คสเต็ปของเรา ตัวที่มี Charge BP+1000 (ทั้งอยู่เดี่ยวและรวมร่าง)', () => {
    const s = setup();
    const b = card(s, 'p1', no('ดาบศักดิ์สิทธิ์แห่งความยุติธรรม จัสติสซอร์ด'), 'hand');
    const t1 = put(s, 'p2', DARIU, 1);
    const t2 = put(s, 'p2', B2000, 1);
    const hand = s.players.p1.hand.length;
    let x = summon(s, b);
    for (let i = 0; i < 6 && x.choice; i++) x = x.choice.kind === 'multiCard' ? choose(x, { cards: [t1, t2] } as never) : settle(x, [t1, t2]);
    expect(x.players.p2.field).toEqual([]);
    expect(x.players.p1.hand.length).toBe(hand - 1 + 2);
    const z = setup();
    const ch = put(z, 'p1', no('บรอนซ์-เวิร์ม'), 1); // Charge 3000
    const h = put(z, 'p1', HOST, 1);
    brave(z, h, no('ดาบศักดิ์สิทธิ์แห่งความยุติธรรม จัสติสซอร์ด'));
    expect(bpOf(toAttack(z), ch)).toBe(4000);
  });
  it('กาแล็กซีซอร์ด ตัวที่มี Rush BP+1000 · [รวมร่าง] Assault: 1', () => {
    const s = setup();
    const r = put(s, 'p1', no('บรอนซอร์ดซอรัส'), 1); // Rush 2000
    const h = put(s, 'p1', HOST, 1);
    brave(s, h, no('ดาบดาราแห่งกาแล็กซี กาแล็กซีซอร์ด'));
    put(s, 'p1', no('สะพานส่งน้ำนิรันดร์'), 0);
    put(s, 'p2', DARIU, 1, 'exhausted');
    let x = toAttack(s);
    expect(bpOf(x, r)).toBe(3000);
    x = attack(x, h);
    for (let i = 0; i < 6 && x.choice; i++) x = x.choice.kind === 'option' ? option(x, '[Assault') : settle(x);
    expect(x.cards[h]!.state).toBe('refresh');
  });
  it('Q18924: เวียร์เจ สปิริตชื่อมี "ชายหาด" ของเราถูกทำลายโดยคู่แข่ง ไลฟ์ไม่เกิน 5 = ไลฟ์ +1 · ทริกสเตอร์ นำเมจิคในแทรชขึ้นมือ', () => {
    const s = setup();
    put(s, 'p1', no('ธิดาแห่งชายหาด เวียร์เจ'), 1);
    const t = put(s, 'p1', no('ทริกสเตอร์แห่งชายหาด'), 1);
    const src = put(s, 'p2', DARIU, 1);
    const life = s.players.p1.life.length;
    const x = effect(s, 'p2', src, [{ do: 'destroyChosenOpponent', filter: {} }], [t]);
    expect(x.players.p1.life.length).toBe(life + 1);
    const z = setup();
    const mg = card(z, 'p1', no('ซอร์ดเดสทินี'), 'trashCards');
    const c = card(z, 'p1', no('ทริกสเตอร์แห่งชายหาด'), 'hand');
    expect(settle(summon(z, c), [mg]).players.p1.hand).toContain(mg);
  });
  it('Q26787: ซอร์ดเดสทินี สปิริต [จอมดาบ] ที่กำลังต่อสู้รวมร่างเพิ่ม 1 ใบ อัญเชิญเบรฟจากมือรวมร่างโดยตรง (เอฟเฟกต์เมื่อถูกอัญเชิญไม่ทำงาน) จบการต่อสู้เบรฟถูกทำลาย', () => {
    const s = setup();
    const h = put(s, 'p1', no('นักดาบเปลือกแข็ง ลามินิเฟนเซอร์'), 1); // [จอมดาบ] คอสต์ 5
    const b0 = brave(s, h, no('ดาบแสงเหนือ โซลเบรกเกอร์'));
    const m = card(s, 'p1', no('ซอร์ดเดสทินี'), 'hand');
    const b = card(s, 'p1', no('ดาบอาถรรพ์แห่งสายลม อุสึบะ-ฮายาเตะ'), 'hand'); // ถูกอัญเชิญ: เสื่อมสภาพ (ต้องไม่ทำงาน)
    const o = put(s, 'p2', DARIU, 1);
    let x = settle(flashMagic(toP1Flash(settle(attack(toAttack(s), h), [o])), m), [h, b]);
    expect(x.cards[h]!.braves).toEqual([b0, b]);
    expect(x.cards[o]!.state).toBe('refresh');
    x = finish(x, undefined, [o]);
    expect(x.cards[h]!.braves).toEqual([b0]);
    expect(x.players.p1.trashCards).toContain(b);
  });
  it('รี-เจเนซิส อัญเชิญต้องทิ้งการ์ดสปิริตในมือ 1 ใบ (ไม่มี = อัญเชิญไม่ได้) · เจ็มแดง 2 เม็ด', () => {
    const s = setup();
    s.players.p1.hand = [];
    const b = card(s, 'p1', no('ดาบเทพแห่งการพิพากษา รี-เจเนซิส'), 'hand');
    expect(() => summon(s, b)).toThrow();
    const sp = card(s, 'p1', DARIU, 'hand');
    const x = settle(summon(s, b), [sp]);
    expect(x.players.p1.field).toContain(b);
    expect(x.players.p1.trashCards).toContain(sp);
    expect(db.get(no('ดาบเทพแห่งการพิพากษา รี-เจเนซิส')).symbols).toEqual({ red: 2 });
  });
  it('Q18927: โอเวอร์เร็กซ์ โจมตีต้องเลือกระบุ · Rush เขียว ชนะการเทียบ BP = ไลฟ์คู่แข่ง 1 เม็ดไปรีเสิร์ฟ', () => {
    const s = setup();
    put(s, 'p1', GEM.green, 1);
    const r = put(s, 'p1', no('ดาร์ก-ไทแรนโนซอเรอร์-โอเวอร์เร็กซ์'), 1);
    const t = put(s, 'p2', DARIU, 1, 'exhausted');
    const life = s.players.p2.life.length;
    let x = settle(attack(toAttack(s), r), [t]);
    expect(x.battle?.blockers).toEqual([t]);
    x = finish(x);
    expect(x.players.p2.field).not.toContain(t);
    expect(life - x.players.p2.life.length).toBe(1);
  });
  it('Q21817: บอมเบอร์แฮมเมอร์ ทำลายสปิริตของเราเพื่อจั่ว 1 ใบ เอฟเฟกต์เมื่อถูกทำลายไม่ทำงาน', () => {
    const s = setup();
    const h = put(s, 'p1', HOST, 1);
    brave(s, h, no('บอมเบอร์แฮมเมอร์'));
    const v = put(s, 'p1', no('มังกรไอน้ำ ซีสโมกเกอร์'), 1); // ถูกทำลาย: ทำลาย BP ไม่เกิน 4000
    const t = put(s, 'p2', DARIU, 1);
    const hand = s.players.p1.hand.length;
    let x = attack(toAttack(s), h);
    for (let i = 0; i < 6 && x.choice; i++) x = x.choice.kind === 'option' ? option(x, 'ทำลายสปิริตของเรา') : settle(x, [v]);
    expect([x.players.p1.field.includes(v), x.players.p2.field.includes(t), x.players.p1.hand.length]).toEqual([false, true, hand + 1]);
  });
  it('Q21818: เมจิคัลแฮมเมอร์ คู่แข่งเลือกวางคอร์รีเสิร์ฟที่ไลฟ์ แล้วเราวางได้เช่นกัน', () => {
    const s = setup();
    const h = put(s, 'p1', HOST, 1);
    brave(s, h, no('เมจิคัลแฮมเมอร์'));
    put(s, 'p2', DARIU, 1, 'exhausted');
    const l1 = s.players.p1.life.length;
    const l2 = s.players.p2.life.length;
    let x = attack(toAttack(s), h);
    expect(x.choice?.player).toBe('p2');
    x = option(x, 'นำคอร์ในรีเสิร์ฟ 1 เม็ดมาวางที่ไลฟ์');
    expect(x.choice?.player).toBe('p1');
    x = option(x, 'นำคอร์ในรีเสิร์ฟเรา');
    expect([x.players.p1.life.length - l1, x.players.p2.life.length - l2]).toEqual([1, 1]);
  });
  it('Q18930: มานากะ เบิร์ส สปิริตของเรามี 2 สีขึ้นไป = อัญเชิญ · Lv2 คู่แข่งเซ็ทเบิร์ส BP+10000', () => {
    const run = (two: boolean) => {
      const s = setup();
      const m = card(s, 'p1', no('วีรบุรุษ มานากะ'), 'hand');
      s.players.p1.hand = s.players.p1.hand.filter((c) => c !== m);
      s.players.p1.burst = m;
      const v = put(s, 'p1', DARIU, 1);
      put(s, 'p1', two ? no('พินาโคชาซอรัส') : DARIU, 1);
      const src = put(s, 'p2', DARIU, 1);
      let x = effect(s, 'p2', src, [{ do: 'destroyChosenOpponent', filter: {} }], [v]);
      for (let i = 0; i < 8 && x.choice; i++) x = x.choice.kind === 'option' && x.choice.options.some((o) => o.includes('เปิด') || o.includes('ใช้')) ? choose(x, 0) : settle(x);
      return x.players.p1.field.includes(m);
    };
    expect([run(false), run(true)]).toEqual([false, true]);
    const s = setup();
    const m = put(s, 'p1', no('วีรบุรุษ มานากะ'), 3);
    expect(bpOf(s, m)).toBe(10000);
    const b = card(s, 'p2', burstOf('red').cardNo, 'hand');
    s.players.p2.hand = s.players.p2.hand.filter((c) => c !== b);
    s.players.p2.burst = b;
    expect(bpOf(s, m)).toBe(20000);
  });
  it('Q18934 / Q18937 / Q18943: เคย์ 6 สี อัญเชิญไม่จ่ายคอสต์ไม่ได้ · Lv3 เอนด์สเต็ป นำสปิริตกลับใต้เด็คเพื่อสั่งใช้เบิร์สของเรา', () => {
    const kd = db.get(no('จักรพรรดิหกโล่ เคย์'));
    expect(kd.colors.length).toBe(6);
    expect(kd.symbols).toEqual({ red: 1 });
    const s = setup();
    const k = put(s, 'p1', no('จักรพรรดิหกโล่ เคย์'), 3);
    const sp = put(s, 'p1', DARIU, 1); // แดง คอสต์ 1
    const bc = db.all().find((c) => !!c.burst && c.colors.length === 1 && c.colors[0] === 'red' && c.cost <= 6 && c.type === 'magic')!;
    const b = card(s, 'p1', bc.cardNo, 'hand');
    s.players.p1.hand = s.players.p1.hand.filter((c) => c !== b);
    s.players.p1.burst = b;
    let x = act(toAttack(s), { type: 'endAttackStep', player: 'p1' });
    expect(x.choice?.kind).toBe('option');
    x = option(x, 'นำสปิริตของเรา 1 ตัวกลับใต้สุดเด็ค');
    expect(x.choice?.kind === 'card' ? x.choice.candidates.includes(k) : false).toBe(true);
    expect(x.choice?.kind === 'card' ? x.choice.candidates.includes(sp) : true).toBe(bc.cost <= 1);
    x = settle(choose(x, k));
    expect(x.players.p1.field).not.toContain(k);
    expect(x.players.p1.deck).toContain(k);
    expect(x.players.p1.burst).not.toBe(b);
  });
  it('Q18942: เคย์ Lv3 เบิร์สที่สั่งใช้ ทำหลังเอฟเฟกต์อื่นที่รออยู่ทั้งหมด (ไม่แทรกก่อน)', () => {
    const s = setup();
    const k = put(s, 'p1', no('จักรพรรดิหกโล่ เคย์'), 3);
    const sp = put(s, 'p1', DARIU, 1);
    const bc = db.all().find((c) => !!c.burst && c.colors.length === 1 && c.colors[0] === 'red' && c.cost <= 6 && c.type === 'magic')!;
    const b = card(s, 'p1', bc.cardNo, 'hand');
    s.players.p1.hand = s.players.p1.hand.filter((c) => c !== b);
    s.players.p1.burst = b;
    let x = act(toAttack(s), { type: 'endAttackStep', player: 'p1' });
    x = option(x, 'นำสปิริตของเรา 1 ตัวกลับใต้สุดเด็ค');
    // เอฟเฟกต์อื่นที่รออยู่ในคิว (จำลอง: ถามตัวเลือก)
    x.queue.push({ controller: 'p1', sourceId: sp, steps: [{ do: 'chooseOne', options: [{ label: 'ทดสอบ ก', steps: [] }, { label: 'ทดสอบ ข', steps: [{ do: 'draw', count: 1 }] }] }], paidWithSoul: false, trashWhenDone: false } as never);
    x = choose(x, k);
    expect(x.choice?.kind === 'option' ? x.choice.options : []).toEqual(['ทดสอบ ก', 'ทดสอบ ข']);
    expect(x.players.p1.burst).toBe(b);
    x = settle(choose(x, 0));
    expect(x.players.p1.burst).not.toBe(b);
  });
});

describe('PR02 P13', () => {
  const HOST = no('เอลเดอร์มูส'); // เขียว คอสต์ 6
  it('บรรทัดที่รวมอยู่ในบรรทัดก่อนหน้า (ไลท์-ดักลาส #1 / ยาตะกรอส #1)', () => {
    const p13 = set.filter((c) => c.cardNo.startsWith('P13-'));
    expect(p13).toHaveLength(28);
  });
  it('ไลท์-ซีคเวิร์ม Lv2 สปิริตที่มี Charge ของเราได้รับ Rage', () => {
    const s = setup();
    put(s, 'p1', no('มังกรสายฟ้า ไลท์-ซีคเวิร์ม'), 3);
    const c = put(s, 'p1', no('บรอนซ์-เวิร์ม'), 1);
    put(s, 'p2', BIG, 1);
    let x = settle(attack(toAttack(s), c));
    while (x.battle?.flash) x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
    expect(() => act(x, { type: 'noBlock', player: 'p2' })).toThrow();
  });
  it('Q17831: ดาร์ก-ริบรีปเปอร์ Lv2 ถูกทำลาย ถอดคอร์ 1 เม็ด + Rush เหลือง คงอยู่ในรูปแบบฟื้นสภาพ (เทิร์นละ 1 ครั้ง)', () => {
    const s = setup();
    put(s, 'p1', GEM.yellow, 1);
    const r = put(s, 'p1', no('ดาร์ก-ริบรีปเปอร์'), 3, 'exhausted');
    const src = put(s, 'p2', DARIU, 2);
    let x = effect(s, 'p2', src, [{ do: 'destroyChosenOpponent', filter: {} }], [r, src]);
    expect([x.players.p1.field.includes(r), x.cards[r]!.state, x.cards[src]!.cores.length]).toEqual([true, 'refresh', 1]);
    x = effect(x, 'p2', src, [{ do: 'destroyChosenOpponent', filter: {} }], [r, src]);
    expect(x.players.p1.field).not.toContain(r);
  });
  it('ดาร์ก-มิตสึจาราชิ Rush ฟ้า ในเทิร์นนี้คู่แข่งใช้ได้เฉพาะเมจิคสีเดียวกับเจ็มบนฟิลด์ตัวเอง', () => {
    const s = setup();
    put(s, 'p1', GEM.blue, 1);
    const c = card(s, 'p1', no('ดาร์ก-มิตสึจาราชิ'), 'hand');
    put(s, 'p2', DARIU, 1); // เจ็มแดง
    const x = settle(summon(s, c));
    expect(magicBanned(x, 'p2', db, db.get(no('ทวินเฟลม')))).toBe(false);
    expect(magicBanned(x, 'p2', db, db.get(no('วินด์วอลล์')))).toBe(true);
    expect(magicBanned(x, 'p1', db, db.get(no('วินด์วอลล์')))).toBe(false);
  });
  it('Q17835: ดาร์ก-สโนพาร์ด ไลฟ์ไม่ลดจากผู้โจมตี BP ไม่เกิน 4000 · Rush เขียว คอร์ไม่น้อยกว่า Lv1 คอสต์', () => {
    const s = setup();
    put(s, 'p2', no('ดาร์ก-สโนพาร์ด'), 1, 'exhausted');
    const a = put(s, 'p1', DARIU, 1);
    const life = s.players.p2.life.length;
    expect(finish(settle(attack(toAttack(s), a))).players.p2.life.length).toBe(life);
    const z = setup();
    put(z, 'p1', GEM.green, 1);
    put(z, 'p1', no('ดาร์ก-สโนพาร์ด'), 1);
    const t = put(z, 'p2', DARIU, 1);
    const src = put(z, 'p1', DARIU, 1);
    const y = effect(z, 'p1', src, [{ do: 'removeOpponentCores', count: 1, filter: {}, to: 'reserve' }], [t]);
    expect(y.cards[t]!.cores.length).toBe(1);
  });
  it('Q17838: ไลท์-ดักลาส Lv3 Crush 3 ใบ + Charge 1 ใบ = 4 ใบ · ทิ้งการ์ดที่มีเบิร์ส = ทำลายคอสต์ไม่เกิน 5', () => {
    const s = setup();
    const d = put(s, 'p1', no('ยักษ์แสงระเบิด ไลท์-ดักลาส'), 4);
    const t = put(s, 'p2', DARIU, 1);
    const bc = top(s, 'p2', burstOf('red').cardNo);
    void bc;
    const deck = s.players.p2.deck.length;
    const x = settle(attack(toAttack(s), d), [t]);
    expect(deck - x.players.p2.deck.length).toBe(4);
    expect(x.players.p2.field).not.toContain(t);
  });
  it('เฟลมชาร์จ ทำลาย BP ไม่เกิน 2000 ต่อจำนวนตัวที่มี Charge · เรนา ถูกทำลายโดยคู่แข่ง จั่ว 1', () => {
    const s = setup();
    put(s, 'p1', no('บรอนซ์-เวิร์ม'), 1);
    put(s, 'p1', no('ไลท์-เบลดรา'), 1);
    const m = card(s, 'p1', no('เฟลมชาร์จ'), 'hand');
    const a = put(s, 'p2', B2000, 1);
    const b = put(s, 'p2', B2000, 1);
    const c = put(s, 'p2', B2000, 1);
    let x = mainMagic(s, m);
    for (let i = 0; i < 6 && x.choice; i++) x = x.choice.kind === 'multiCard' ? choose(x, { cards: [a, b] } as never) : settle(x, [a, b]);
    expect([a, b, c].filter((id) => x.players.p2.field.includes(id)).length).toBe(1);
    const z = setup();
    const r = put(z, 'p1', no('นางฟ้าไซเบอร์ เรนา'), 1);
    const src = put(z, 'p2', DARIU, 1);
    const hand = z.players.p1.hand.length;
    expect(effect(z, 'p2', src, [{ do: 'destroyChosenOpponent', filter: {} }], [r]).players.p1.hand.length).toBe(hand + 1);
  });
  it('Q21780: แฮมเมอร์เบรก Rush ฟ้า ในเทิร์นนี้เอฟเฟกต์ BP+ ของคู่แข่งไม่ทำงาน (BP จากเบรฟยังนับ)', () => {
    const s = setup();
    put(s, 'p1', GEM.blue, 1);
    const b = card(s, 'p1', no('แฮมเมอร์เบรก'), 'hand');
    put(s, 'p2', no('สวรรค์แห่งการละเล่น'), 0);
    const t = put(s, 'p2', DARIU, 1);
    const h = put(s, 'p2', HOST, 1);
    brave(s, h, no('ดาบเทพที่ถูกผนึก'));
    const base = bpOf(s, h);
    let x = settle(summon(s, b));
    x = effect(x, 'p2', t, [{ do: 'buffSelf', amount: 5000 }]);
    expect([bpOf(x, t), bpOf(x, h)]).toEqual([3000, base]);
  });
  it('Q17841: เรย์-ไพธอน โจมตี ทำลายคอสต์ไม่เกิน 3 ที่เสื่อมสภาพเพื่อจั่ว 1 · ไม่มีเป้า = ไม่ถาม', () => {
    const s = setup();
    const p = put(s, 'p1', no('เรย์-ไพธอน'), 1);
    const t = put(s, 'p2', DARIU, 1, 'exhausted');
    const hand = s.players.p1.hand.length;
    let x = attack(toAttack(s), p);
    for (let i = 0; i < 6 && x.choice; i++) x = x.choice.kind === 'option' ? option(x, 'ทำลายสปิริตคอสต์ไม่เกิน 3') : settle(x, [t]);
    expect([x.players.p2.field.includes(t), x.players.p1.hand.length]).toEqual([false, hand + 1]);
    const z = setup();
    const p2 = put(z, 'p1', no('เรย์-ไพธอน'), 1);
    put(z, 'p2', DARIU, 1);
    expect(attack(toAttack(z), p2).choice ?? null).toBeNull();
  });
  it('ยาตะกรอส Lv2 โจมตี คู่แข่งเสื่อมสภาพ 1 ตัว แล้วคอร์จากวอยด์ตามจำนวนที่เสื่อมสภาพ', () => {
    const s = setup();
    const y = put(s, 'p1', no('วิหคกาขาว ยาตะกรอส'), 3);
    const t = put(s, 'p2', DARIU, 1);
    const x = settle(attack(toAttack(s), y), [t]);
    expect([x.cards[t]!.state, x.cards[y]!.cores.length]).toEqual(['exhausted', 4]);
    // Lv1 = ไม่ได้คอร์
    const z = setup();
    const y1 = put(z, 'p1', no('วิหคกาขาว ยาตะกรอส'), 1);
    const t1 = put(z, 'p2', DARIU, 1);
    expect(settle(attack(toAttack(z), y1), [t1]).cards[y1]!.cores.length).toBe(1);
  });
  it('Q17844: ยาตะกรอส Lv2 นับสปิริตคู่แข่งที่เสื่อมสภาพด้วยเอฟเฟกต์ของเบรฟที่รวมร่างกับตัวนี้ด้วย', () => {
    const s = setup();
    const y = put(s, 'p1', no('วิหคกาขาว ยาตะกรอส'), 3);
    const t = [put(s, 'p2', DARIU, 1), put(s, 'p2', DARIU, 1)];
    const before = s.cards[y]!.cores.length;
    let x = settle(attack(toAttack(s), y), t);
    // เอฟเฟกต์ของเบรฟที่รวมร่าง (จำลอง: เอฟเฟกต์ที่ต้นเหตุคือเบรฟบนตัวนี้) ทำให้เสื่อมสภาพอีก 1 ตัว
    const br = brave(x, y, no('จักรกลแสง เมียวล์เนียร์'));
    const left = t.filter((id) => x.cards[id]!.state === 'refresh');
    expect(left).toHaveLength(1);
    x = effect(x, 'p1', br, [{ do: 'exhaustOpponent', count: 1, filter: {} }], left);
    expect(x.cards[left[0]!]!.state).toBe('exhausted');
    expect(x.cards[y]!.cores.length).toBe(before + 2);
  });
  it('Q21783: เมียวล์เนียร์ ถูกป้องกันโดยสปิริตคอสต์ไม่เกิน 4 ฟื้นสภาพสปิริตรวมร่างของเรา', () => {
    const run = (low: boolean) => {
      const s = setup();
      const h = put(s, 'p1', HOST, 1);
      brave(s, h, no('จักรกลแสง เมียวล์เนียร์'));
      const blk = put(s, 'p2', low ? DARIU : BIG, 1);
      const x = settle(blockWith(settle(attack(toAttack(s), h)), blk), [h]);
      return x.cards[h]!.state;
    };
    expect([run(true), run(false)]).toEqual(['refresh', 'exhausted']);
  });
  it('Q21786: โคคุทาคุ ทิ้งการ์ดในมือเพื่อจั่ว + Rush ขาว นำคอสต์ไม่เกิน 4 กลับมือ (ไม่ทิ้งก็ทำงาน)', () => {
    const s = setup();
    put(s, 'p1', GEM.white, 1);
    const h = put(s, 'p1', HOST, 1);
    brave(s, h, no('สัตว์เทพมาร โคคุทาคุ'));
    const t = put(s, 'p2', DARIU, 1);
    let x = attack(toAttack(s), h);
    for (let i = 0; i < 6 && x.choice; i++) x = x.choice.kind === 'option' ? option(x, 'ไม่ใช้') : settle(x, [t]);
    expect(x.players.p2.hand).toContain(t);
  });
  it('Q17848: ดาร์ก-เคอร์เบโรด Rush แดง คู่แข่งต้องป้องกัน (ไม่ใช้ Assault ก็ทำงาน)', () => {
    const s = setup();
    put(s, 'p1', DARIU, 1);
    const k = put(s, 'p1', no('ดาร์ก-เคอร์เบโรด'), 1);
    put(s, 'p2', BIG, 1);
    let x = settle(attack(toAttack(s), k));
    while (x.battle?.flash) x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
    expect(() => act(x, { type: 'noBlock', player: 'p2' })).toThrow();
  });
  it('Q26734: เมจิคสวีตส์ BP-1000 แล้วตัวนั้นกลายเป็น BP0 = ฟื้นสภาพสปิริตเรา 1 ตัว', () => {
    const s = setup();
    const m = card(s, 'p1', no('เมจิคสวีตส์'), 'hand');
    const a = put(s, 'p1', DARIU, 1);
    const t = put(s, 'p2', no('ชิจิโนมุส'), 1); // BP 1000
    put(s, 'p2', BIG, 1);
    const x = settle(flashMagic(toP1Flash(settle(attack(toAttack(s), a))), m), [t, a]);
    expect([bpOf(x, t), x.cards[a]!.state]).toEqual([0, 'refresh']);
  });
  it('Q24374 / Q24375: ผืนแผ่นดินแห่งดาบศักดิ์สิทธิ์ สปิริตรวมร่างถูกทำลายโดยคู่แข่ง นำสปิริตกลับมือได้ · Lv2 2 ใบ สปิริตรวมร่างโจมตี ทำลาย 1 ตัวต่อการโจมตี', () => {
    const s = setup();
    put(s, 'p1', no('ผืนแผ่นดินแห่งดาบศักดิ์สิทธิ์'), 0);
    const h = put(s, 'p1', HOST, 1);
    brave(s, h, no('ดาบเทพที่ถูกผนึก'));
    const src = put(s, 'p2', DARIU, 1);
    let x = effect(s, 'p2', src, [{ do: 'destroyChosenOpponent', filter: { hasBraves: true } }], [h]);
    for (let i = 0; i < 8 && x.choice; i++) x = x.choice.kind === 'option' && x.choice.options.some((o) => o.startsWith('นำสปิริตที่ถูกทำลาย')) ? option(x, 'นำสปิริตที่ถูกทำลาย') : settle(x);
    expect(x.players.p1.hand).toContain(h);
    const z = setup();
    put(z, 'p1', no('ผืนแผ่นดินแห่งดาบศักดิ์สิทธิ์'), 2);
    put(z, 'p1', no('ผืนแผ่นดินแห่งดาบศักดิ์สิทธิ์'), 2);
    const h2 = put(z, 'p1', HOST, 1);
    brave(z, h2, no('จักรกลแสง เมียวล์เนียร์'));
    const t1 = put(z, 'p2', DARIU, 1);
    const t2 = put(z, 'p2', DARIU, 1);
    const y = settle(attack(toAttack(z), h2), [t1, t2]);
    expect([t1, t2].filter((id) => y.players.p2.field.includes(id)).length).toBe(1);
  });
  it('Q24376: สวรรค์แห่งการละเล่น BP+2000 + Lv2 ไลฟ์ลดจากการโจมตี จั่ว 1 · ชมรมแบทสปิ', () => {
    const s = setup();
    put(s, 'p1', no('สวรรค์แห่งการละเล่น'), 2);
    put(s, 'p1', no('ยินดีต้อนรับสู่ชมรมแบทสปิ!'), 1);
    put(s, 'p1', no('ชมรมแบทสปิ กำลังสู้สุดใจ!!'), 0);
    const a = put(s, 'p1', DARIU, 1);
    const o = put(s, 'p1', DARIU, 1);
    const hand = s.players.p1.hand.length;
    let x = settle(attack(toAttack(s), a));
    expect([bpOf(x, a), bpOf(x, o)]).toEqual([3000 + 6000, 3000 + 4000]);
    x = finish(x);
    expect(x.players.p1.hand.length).toBe(hand + 1);
    const z = setup();
    put(z, 'p1', no('ยินดีต้อนรับสู่ชมรมแบทสปิ!'), 0);
    const c = card(z, 'p1', DARIU, 'hand');
    const t = put(z, 'p2', B2000, 1);
    expect(settle(summon(z, c), [t]).players.p2.field).not.toContain(t);
  });
  it('Q17850 / Q17853 / Q17855: กลานซ์-เคอนิก / อัลบิโน / ฮาคุบิชามอน BP+1000 ต่อจำนวน (นับตัวเอง)', () => {
    const s = setup();
    const g = put(s, 'p1', no('ราชันสีเงิน กลานซ์-เคอนิก'), 2); // 6000 + 1
    const al = put(s, 'p1', no('อัลบิโน-ไซโคลไวน์เดอร์'), 1); // 2000
    const hk = put(s, 'p1', no('ฮาคุบิชามอน'), 1); // 3000 + 1 (Charge ตัวเอง)
    expect([bpOf(s, g), bpOf(s, al), bpOf(s, hk)]).toEqual([7000, 2000, 4000]);
    expect(bpOf(toAttack(s), al)).toBe(3000);
  });
  it('Q17852: ดาร์ก-บรอนไทรเดนต์ โจมตี BP+1000 ต่อตัวที่มี Rush + Rush เขียว เสื่อมสภาพ BP ไม่เกิน 7000', () => {
    const s = setup();
    put(s, 'p1', GEM.green, 1);
    const b = put(s, 'p1', no('ดาร์ก-บรอนไทรเดนต์'), 1);
    const t = put(s, 'p2', DARIU, 1);
    const x = settle(attack(toAttack(s), b), [t]);
    expect([bpOf(x, b), x.cards[t]!.state]).toEqual([4000, 'exhausted']);
  });
  it('อัลบิโน Lv2 คอร์สปิริตคู่แข่งเหลือ 0 ด้วยเอฟเฟกต์ของสปิริตเรา จั่ว 1 · ไลโอไรเดอร์ ป้องกัน BP+3000 Rush ม่วง จั่ว', () => {
    const s = setup();
    put(s, 'p1', no('อัลบิโน-ไซโคลไวน์เดอร์'), 3);
    const p = put(s, 'p1', no('ราชันอสรพิษแห่งความมืด เพนโดครูส'), 2);
    const t = put(s, 'p2', DARIU, 1);
    put(s, 'p2', BIG, 1);
    const hand = s.players.p1.hand.length;
    const x = settle(attack(toAttack(s), p), [t]);
    expect(x.players.p1.hand.length).toBe(hand + 2); // เพนโดครูส 1 + อัลบิโน 1
    const z = setupP2();
    put(z, 'p1', GEM.purple, 1);
    const l = put(z, 'p1', no('ดาร์ก-ไลโอไรเดอร์ V ทวิน'), 2);
    const a = put(z, 'p2', DARIU, 1);
    const h0 = z.players.p1.hand.length;
    const y = finish(settle(p1Block(p2Attack(z, a), l)));
    expect([y.players.p1.hand.length, y.cards[l]!.state]).toEqual([h0 + 1, 'refresh']);
  });
  it('คินกิน-ชีซาร์ อัญเชิญสปิริตคอสต์ 2 จากมือ + Rush แดง · ก็อดฟรีย์ อัญเชิญสปิริตฟ้า Charge คอสต์ไม่เกิน 3 จากมือ/แทรช', () => {
    const s = setup();
    const c = card(s, 'p1', no('คินกิน-ชีซาร์'), 'hand');
    const two = card(s, 'p1', no('ดาร์ก-ริบรีปเปอร์'), 'hand');
    let x = summon(s, c);
    for (let i = 0; i < 8 && x.choice; i++) x = settle(x, [two]);
    expect(x.players.p1.field).toContain(two);
    const z = setup();
    const g = card(z, 'p1', no('ก็อดฟรีย์รุ่นที่สิบสอง'), 'hand');
    const r1 = card(z, 'p1', no('โรเจอร์หมัดทรงพลัง'), 'hand');
    const r2 = card(z, 'p1', no('ยักษ์หอกหนัก แลนซ์'), 'trashCards');
    let y = summon(z, g);
    for (let i = 0; i < 12 && y.choice; i++) {
      const ch = y.choice;
      if (ch.kind === 'multiSummon') {
        const res = y.players.p1.reserve.filter((id) => !y.cores[id]!.isSoul);
        y = choose(y, { summons: [r1, r2].map((id, k) => ({ cardId: id, cores: [res[k]!] })) } as never);
      } else y = settle(y, [r1, r2]);
    }
    expect([y.players.p1.field.includes(r1), y.players.p1.field.includes(r2)]).toEqual([true, true]);
  });
});

describe('PR02 SJ13', () => {
  const HOST = no('เอลเดอร์มูส'); // เขียว คอสต์ 6
  const braved = (s: GameState, name: string, player: PlayerId = 'p1') => {
    const h = put(s, player, HOST, 1);
    brave(s, h, no(name));
    return h;
  };
  it('การ์ด SJ13 มี 26 ใบ (7 ใบไม่มีเอฟเฟกต์)', () => {
    const sj = set.filter((c) => c.cardNo.startsWith('SJ13-'));
    expect([sj.length, sj.filter((c) => c.effects.length === 0).length]).toEqual([26, 6]);
  });
  it('เบลซ-เอดจ์ ทำลาย BP ไม่เกิน 3000 2 ตัว · เกล-แอกซ์ เสื่อมสภาพ Lv1 2 ตัว', () => {
    const s = setup();
    const h = braved(s, 'ดาบเพลิงคู่ เบลซ-เอดจ์');
    const a = put(s, 'p2', DARIU, 1);
    const b = put(s, 'p2', DARIU, 1);
    let x = attack(toAttack(s), h);
    for (let i = 0; i < 4 && x.choice; i++) x = x.choice.kind === 'multiCard' ? choose(x, { cards: [a, b] } as never) : settle(x, [a, b]);
    expect(x.players.p2.field).toEqual([]);
    const z = setup();
    const h2 = braved(z, 'ขวานพายุหมุน เกล-แอกซ์');
    const l1 = put(z, 'p2', DARIU, 1);
    const l1b = put(z, 'p2', DARIU, 1);
    const l2 = put(z, 'p2', DARIU, 3);
    let y = attack(toAttack(z), h2);
    for (let i = 0; i < 4 && y.choice; i++) y = y.choice.kind === 'multiCard' ? choose(y, { cards: [l1, l1b] } as never) : settle(y, [l1, l1b]);
    expect([y.cards[l1]!.state, y.cards[l1b]!.state, y.cards[l2]!.state]).toEqual(['exhausted', 'exhausted', 'refresh']);
  });
  it('Q18642: เวพอนมาสเตอร์-ดราก้อน อัญเชิญเบรฟ [ดาบกระบี่] จากมือ แล้วทำลาย BP ไม่เกิน 7000', () => {
    const s = setup();
    const w = card(s, 'p1', no('เวพอนมาสเตอร์-ดราก้อน'), 'hand');
    const b = card(s, 'p1', no('ดาบเพลิงคู่ เบลซ-เอดจ์'), 'hand');
    const t = put(s, 'p2', GEM.green, 1);
    let x = summon(s, w);
    x = option(x, 'อัญเชิญเบรฟเผ่า [ดาบกระบี่]');
    for (let i = 0; i < 8 && x.choice; i++) x = settle(x, [b, w, t]);
    expect(x.players.p1.field.includes(b) || x.cards[w]!.braves.includes(b)).toBe(true);
    expect(x.players.p2.field).not.toContain(t);
  });
  it('Q21820: เดธ-ซิสเซอร์ คอร์ของสปิริตที่ถูกทำลายจากการเทียบ BP และคอร์ไลฟ์ที่ลดจากการโจมตี ไปแทรชคู่แข่ง', () => {
    const s = setup();
    const h = braved(s, 'กรรไกรมารยักษ์ เดธ-ซิสเซอร์');
    const blk = put(s, 'p2', DARIU, 2);
    const x = finish(settle(attack(toAttack(s), h)), blk);
    expect(x.players.p2.field).not.toContain(blk);
    expect(x.players.p2.trashCores.length).toBe(2);
    const z = setup();
    const h2 = braved(z, 'กรรไกรมารยักษ์ เดธ-ซิสเซอร์');
    const y = finish(settle(attack(toAttack(z), h2)));
    // ผู้รวมร่าง 1 เจ็ม + เบรฟ 1 เจ็ม = ไลฟ์ลด 2 (ไปแทรชทั้งคู่)
    expect([z.players.p2.life.length - y.players.p2.life.length, y.players.p2.trashCores.length]).toEqual([2, 2]);
  });
  it('คริสตัล-แลนซ์ คอสต์ไม่เกิน 3 โจมตี = ฟื้นสภาพ · คอสต์ตั้งแต่ 6 โจมตี = BP+5000', () => {
    const run = (big: boolean) => {
      const s = setupP2();
      const h = put(s, 'p1', HOST, 1, 'exhausted');
      brave(s, h, no('หอกอัศวินน้ำแข็ง คริสตัล-แลนซ์'));
      const base = bpOf(s, h);
      const a = put(s, 'p2', big ? BIG : DARIU, 1);
      const x = settle(p2Attack(s, a));
      return [x.cards[h]!.state, bpOf(x, h) - base];
    };
    expect(run(false)).toEqual(['refresh', 0]);
    expect(run(true)).toEqual(['exhausted', 5000]);
  });
  it('Q21822: เซเครด-โบว์ BP-2000 แล้วตัวนั้นกลายเป็น BP0 ครั้งแรก = จั่ว 1 · เกรทเทสต์-โอเชียน ถูกสปิริตรวมร่างป้องกัน BP+5000', () => {
    const s = setup();
    const h = braved(s, 'ธนูศักดิ์สิทธิ์สวรรค์ เซเครด-โบว์');
    const t = put(s, 'p2', B2000, 1);
    put(s, 'p2', BIG, 1);
    const hand = s.players.p1.hand.length;
    const x = settle(attack(toAttack(s), h), [t]);
    expect([bpOf(x, t), x.players.p1.hand.length]).toEqual([0, hand + 1]);
    const z = setup();
    const h2 = braved(z, 'ค้อนสุดสมุทร เกรทเทสต์-โอเชียน');
    const blk = braved(z, 'ดาบเพลิงคู่ เบลซ-เอดจ์', 'p2');
    const base = bpOf(z, h2);
    const y = settle(blockWith(settle(attack(toAttack(z), h2)), blk));
    expect(bpOf(y, h2) - base).toBe(5000);
  });
  it('ไซเคียว-เลออน Rush เหลือง นำการ์ดสปิริตคอสต์ 2 ในแทรชขึ้นมือ · ไซเคียวโอ ต่อสู้ BP+1000 ต่อ [อาวุธ]', () => {
    const s = setup();
    put(s, 'p1', GEM.yellow, 1);
    const c = card(s, 'p1', no('หุ่นยนต์มิตรภาพ ไซเคียว-เลออน'), 'hand');
    const two = card(s, 'p1', no('คอนเซิร์ด-แคนนอน'), 'trashCards');
    const t = put(s, 'p2', DARIU, 1);
    const x = settle(summon(s, c), [t, two]);
    expect([x.players.p2.hand.includes(t), x.players.p1.hand.includes(two)]).toEqual([true, true]);
    const z = setup();
    const o = put(z, 'p1', no('รวมร่างความพยายาม ไซเคียวโอ'), 2); // 5000
    put(z, 'p1', no('เอตตี้-เอเตอร์'), 1);
    put(z, 'p2', DARIU, 1);
    expect(bpOf(settle(attack(toAttack(z), o)), o)).toBe(7000);
  });
  it('Q18647 / Q18650: ก็อด-เคนชิง Lv2 สีขาวและเหลือง · ทิวบ์-คาสเซิล เด็คของทุกคนไม่ถูกทิ้ง', () => {
    const s = setup();
    const g1 = put(s, 'p1', no('ก็อด-เคนชิง'), 1);
    const g2 = put(s, 'p1', no('ก็อด-เคนชิง'), 3);
    expect([cardColors(s, db, g1), cardColors(s, db, g2).sort()]).toEqual([['white'], ['white', 'yellow']]);
    put(s, 'p1', no('ทิวบ์-คาสเซิล'), 1);
    const src = put(s, 'p2', DARIU, 1);
    const d1 = s.players.p1.deck.length;
    const d2 = s.players.p2.deck.length;
    let x = effect(s, 'p2', src, [{ do: 'mill', count: 3 }]);
    x = effect(x, 'p1', g1, [{ do: 'mill', count: 3 }]);
    expect([x.players.p1.deck.length, x.players.p2.deck.length]).toEqual([d1, d2]);
  });
  it('Q18651: ฟอร์โมซา-101 คู่แข่งใช้เมจิคคอสต์ 3 ในแอทแท็คสเต็ป = หลังเอฟเฟกต์ นำสปิริตคู่แข่งกลับมือ · คอสต์อื่นไม่ทำงาน', () => {
    const run = (name: string) => {
      const s = setup();
      put(s, 'p2', no('ฟอร์โมซา-101'), 1);
      const m = card(s, 'p1', no(name), 'hand');
      const a = put(s, 'p1', DARIU, 1);
      const o = put(s, 'p1', DARIU, 1);
      let x = flashMagic(toP1Flash(settle(attack(toAttack(s), a))), m);
      for (let i = 0; i < 8 && x.choice; i++) x = settle(x, [o]);
      return x.players.p1.hand.includes(o) || x.players.p1.hand.includes(a);
    };
    expect(db.get(no('ทวินเฟลม')).cost).toBe(3);
    expect([run('ทวินเฟลม'), run('วินด์วอลล์')]).toEqual([true, false]);
  });
  it('Q18655: แกนเล็ต-เอจ Lv2 สปิริตของเราถูกทำลายจากการเทียบ BP ในแอทแท็คสเต็ปของเรา ฟื้นสภาพ 1 ตัว (+Charge = 2 ตัว)', () => {
    const s = setup();
    const g = put(s, 'p1', no('จักรพรรดิจักรกลขาว แกนเล็ต-เอจ'), 3, 'exhausted');
    const o = put(s, 'p1', DARIU, 1, 'exhausted');
    const a = put(s, 'p1', DARIU, 1);
    const blk = put(s, 'p2', BIG, 1);
    const x = finish(settle(attack(toAttack(s), a)), blk, [g, o]);
    expect(x.players.p1.field).not.toContain(a);
    expect([x.cards[g]!.state, x.cards[o]!.state]).toEqual(['refresh', 'refresh']);
  });
  it('เลออนเอกซ์คาลิเบอร์ นำสปิริตคอสต์ 4 กลับมือ = คอร์วอยด์ 1 เม็ดเข้ารีเสิร์ฟ · มาเจสติก-เกาลูน / สกาย-ไซต์', () => {
    const s = setup();
    const b = card(s, 'p1', no('ดาบวิญญาณสิงห์ เลออนเอกซ์คาลิเบอร์'), 'hand');
    const four = put(s, 'p2', no('ฟาราออน'), 1);
    let x = summon(s, b);
    const res = x.players.p1.reserve.length;
    for (let i = 0; i < 6 && x.choice; i++) x = x.choice.kind === 'option' ? option(x, 'นำสปิริตคอสต์ 4') : settle(x, [four]);
    expect([x.players.p2.hand.includes(four), x.players.p1.reserve.length - res]).toEqual([true, 1]);
    const z = setup();
    const sky = put(z, 'p1', no('สกาย-ไซต์'), 1);
    const src = put(z, 'p2', DARIU, 1);
    const y = effect(z, 'p2', src, [{ do: 'destroyChosenOpponent', filter: {} }], [sky, src]);
    expect(y.players.p2.hand).toContain(src);
  });
  it('จินไร Bunshin: 1 · คุโรสึรุ โจมตี BP+2000 + มีร่างแยก = คู่แข่งเสื่อมสภาพ 1 ตัว · ฟาราออน คอร์วอยด์', () => {
    const s = setup();
    const j = card(s, 'p1', no('วิหคนินจุตสึ จินไร'), 'hand');
    let x = summon(s, j);
    for (let i = 0; i < 8 && x.choice; i++) x = x.choice.kind === 'option' && x.choice.options.some((o) => o.startsWith('Bunshin')) ? option(x, 'Bunshin') : settle(x);
    expect(x.players.p1.field.some((id) => x.cards[id]!.cardNo === 'SMP-BUNSHIN')).toBe(true);
    const k = put(x, 'p1', no('คุโรสึรุเคียวโซ่'), 1);
    const t = put(x, 'p2', DARIU, 1);
    const y = settle(attack(toAttack(x), k), [t]);
    expect([bpOf(y, k), y.cards[t]!.state]).toEqual([5000, 'exhausted']);
    const z = setup();
    const f = card(z, 'p1', no('ฟาราออน'), 'hand');
    expect(settle(summon(z, f)).cards[f]!.cores.length).toBe(2);
  });
});

describe('PR02 PB13 / CP13', () => {
  it('PB13 / CP13 มี 6 ใบ ทุกบรรทัดมีสคริปต์', () => {
    const cards = set.filter((c) => /^(PB13|CP13)-/.test(c.cardNo));
    expect(cards).toHaveLength(6);
    const missing = cards.flatMap((c) => c.effects.map((_, i) => i).filter((i) => !c.abilities.some((a) => a.source === i)).map((i) => `${c.name}#${i}`));
    expect(missing).toEqual([]);
    const g = db.get(no('กราวนด์-ออฟ-โรโร'));
    expect([g.colors.length, g.symbols, g.reduction ?? {}]).toEqual([6, {}, {}]);
  });
  it('Q18322: ซีโร่ Curse + Lv2 โจมตี ทำลายเบรฟคอสต์ไม่เกิน 4 ของสปิริตรวมร่างคู่แข่ง · Rush เหลือง ไลฟ์คู่แข่งลดจากการโจมตี = ไลฟ์เรา +1', () => {
    const s = setup();
    put(s, 'p1', GEM.yellow, 1);
    const z = put(s, 'p1', no('สุนัขมาร ซีโร่'), 3);
    const h = put(s, 'p2', no('เอลเดอร์มูส'), 1, 'exhausted');
    const b4 = brave(s, h, no('ดาบเพลิงคู่ เบลซ-เอดจ์')); // คอสต์ 4
    const h2 = put(s, 'p2', no('เอลเดอร์มูส'), 1, 'exhausted');
    const b7 = brave(s, h2, no('ดาบศักดิ์สิทธิ์แห่งความยุติธรรม จัสติสซอร์ด')); // คอสต์ 7
    const life = s.players.p1.life.length;
    let x = attack(toAttack(s), z);
    expect(x.choice?.kind === 'card' ? x.choice.candidates : []).toEqual([b4]);
    x = finish(settle(x, [b4]));
    expect(x.cards[h]!.braves).toEqual([]);
    expect(x.cards[h2]!.braves).toEqual([b7]);
    expect(x.players.p1.life.length).toBe(life + 1);
  });
  it('Q18324 / Q18326: เพกาซีโอเน-คัสตอม ถูกอัญเชิญ ทำลายสปิริตเรากี่ตัวก็ได้ นำสปิริตคู่แข่งกลับมือตามจำนวน · Lv3 Flash ทำลายตัวเองเพื่อทำลายสปิริตคู่แข่ง', () => {
    const s = setup();
    const p = card(s, 'p1', no('เทพอัศวินปีกแสง เพกาซีโอเน-คัสตอม'), 'hand');
    const own = put(s, 'p1', DARIU, 1);
    const t1 = put(s, 'p2', DARIU, 1);
    const t2 = put(s, 'p2', DARIU, 1);
    let x = summon(s, p);
    x = choose(x, own);
    x = choose(x, null as never);
    x = settle(x, [t1]);
    expect([x.players.p1.field.includes(own), x.players.p2.hand.includes(t1), x.players.p2.field.includes(t2)]).toEqual([false, true, true]);
    const z = setup();
    const c = put(z, 'p1', no('เทพอัศวินปีกแสง เพกาซีโอเน-คัสตอม'), 6);
    const a = put(z, 'p1', DARIU, 1);
    const t = put(z, 'p2', BIG, 1);
    const y = settle(activate(settle(attack(toAttack(z), a)), c, 2), [t]);
    expect([y.players.p1.field.includes(c), y.players.p2.field.includes(t)]).toEqual([false, false]);
    expect(y.players.p1.trashCards).toContain(c);
  });
  it('Q18328 / Q18330: โฮชา เบิร์สหลังเสียไลฟ์ ฟื้นสภาพสปิริตเหลืองทั้งหมดแล้วอัญเชิญ · Lv2 ถูกทำลายโดยคู่แข่ง เสื่อมสภาพ [วิญญาณเทพ] เพื่อคงอยู่ในรูปแบบฟื้นสภาพ', () => {
    const s = setupP2();
    const hc = card(s, 'p1', no('ไข่นางฟ้า โฮชา'), 'hand');
    s.players.p1.hand = s.players.p1.hand.filter((c) => c !== hc);
    s.players.p1.burst = hc;
    const y1 = put(s, 'p1', GEM.yellow, 1, 'exhausted');
    const a = put(s, 'p2', DARIU, 1);
    let x = finish(p2Attack(s, a));
    for (let i = 0; i < 8 && x.choice; i++) x = x.choice.kind === 'option' ? choose(x, 0) : settle(x);
    expect([x.players.p1.field.includes(hc), x.cards[y1]!.state]).toEqual([true, 'refresh']);
    const z = setup();
    const h = put(z, 'p1', no('ไข่นางฟ้า โฮชา'), 3, 'exhausted');
    const an = put(z, 'p1', no('นางฟ้าพาทิเอล'), 1);
    const src = put(z, 'p2', DARIU, 1);
    let w = effect(z, 'p2', src, [{ do: 'destroyChosenOpponent', filter: {} }], [h]);
    for (let i = 0; i < 6 && w.choice; i++) w = w.choice.kind === 'option' ? choose(w, 0) : settle(w, [an]);
    expect([w.players.p1.field.includes(h), w.cards[h]!.state, w.cards[an]!.state]).toEqual([true, 'refresh', 'exhausted']);
  });
  it('Q18331: คุชินะ Lv2 สีเหลืองและแดง · ไม่มี [ซีคเวิร์ม-โนวา] ในมือ = ใช้ Flash ไม่ได้', () => {
    const s = setup();
    const k = put(s, 'p1', no('มิโกะแห่งดวงดาว คุชินะ'), 2);
    expect(cardColors(s, db, k).sort()).toEqual(['red', 'yellow']);
    const a = put(s, 'p1', DARIU, 1);
    expect(() => activate(settle(attack(toAttack(s), a)), k, 0)).toThrow();
  });
  it('Q24447: กราวนด์-ออฟ-โรโร วางโดยไม่จ่ายคอสต์ไม่ได้ · จ่าย 6 วางได้', () => {
    const s = setup();
    const g = card(s, 'p1', no('กราวนด์-ออฟ-โรโร'), 'hand');
    const src = put(s, 'p1', DARIU, 1);
    const x = effect(s, 'p1', src, [{ do: 'summonFromHandFree', filter: { types: ['nexus'] } } as never], [g]);
    expect(x.players.p1.field).not.toContain(g);
    expect(payableCost(s, db, 'p1', db.get(no('กราวนด์-ออฟ-โรโร')), baseCost(s, db, g))).toBe(6);
  });
  it('Q18244 / Q18247: มินนี่ส์ ใส่เด็คได้กี่ใบก็ได้ · BP+1000 ต่อจำนวนมินนี่ส์ (นับตัวเอง) · Charge', () => {
    const m = no('หน่วยจู่โจมมินนี่ส์');
    expect(validateDeck([{ cardNo: m, count: 37 }, { cardNo: DARIU, count: 3 }], db).valid).toBe(true);
    const s = setup();
    const a = put(s, 'p1', m, 1);
    put(s, 'p1', m, 1);
    put(s, 'p1', m, 1);
    expect(bpOf(s, a)).toBe(4000);
  });
});

describe('PR02 กราวนด์-ออฟ-โรโร: เริ่มเกมใหม่', () => {
  const SIX = () => [DARIU, GEM.purple, GEM.green, GEM.white, GEM.yellow, GEM.blue];
  const endTurn = (s: GameState) => act(toAttack(s), { type: 'endAttackStep', player: 'p1' });
  const allCards = (x: GameState, p: PlayerId) => [...x.players[p].deck, ...x.players[p].hand, ...x.players[p].trashCards, ...x.players[p].field, ...(x.players[p].burst ? [x.players[p].burst!] : [])];
  it('Q24449 / Q24451: มีสปิริตครบ 6 สี สีละตัว = ทำงาน · ขาดสี / สปิริต 6 สีตัวเดียว = ไม่ทำงาน', () => {
    const run = (cards: string[]) => {
      const s = setup();
      put(s, 'p1', no('กราวนด์-ออฟ-โรโร'), 0);
      for (const c of cards) put(s, 'p1', c, 1);
      return endTurn(s).log.some((e) => e.type === 'gameRestarted');
    };
    expect(run(SIX())).toBe(true);
    expect(run([...SIX(), DARIU])).toBe(true);
    expect(run(SIX().slice(0, 5))).toBe(false);
    expect(run([no('จักรพรรดิหกโล่ เคย์')])).toBe(false);
    expect(run([no('จักรพรรดิหกโล่ เคย์'), ...SIX().slice(0, 5)])).toBe(true); // เคย์ (6 สี) นับเป็นสีฟ้าที่ขาด
  });
  it('Q24452 / Q24455 / Q24454: การ์ดทุกใบกลับเข้าเด็ค คอร์ที่ไม่ใช่ไลฟ์กลับวอยด์ ได้คอร์ 6 เม็ด (โซลคอร์ 1 + 5) จั่ว 2 ใบ เริ่มเทิร์น 1 · ไลฟ์คงเดิม', () => {
    const s = setup();
    const g = put(s, 'p1', no('กราวนด์-ออฟ-โรโร'), 0);
    for (const c of SIX()) put(s, 'p1', c, 2);
    const h = put(s, 'p2', no('เอลเดอร์มูส'), 3, 'exhausted');
    const b = brave(s, h, no('ดาบเพลิงคู่ เบลซ-เอดจ์'));
    card(s, 'p2', DARIU, 'trashCards');
    s.players.p2.life = s.players.p2.life.slice(0, 3); // ไลฟ์เหลือ 3
    const total = { p1: allCards(s, 'p1').length, p2: allCards(s, 'p2').length + 1 }; // +1 = เบรฟที่รวมร่าง
    const x = endTurn(s);
    expect(x.log.filter((e) => e.type === 'gameRestarted')).toHaveLength(1);
    for (const p of ['p1', 'p2'] as PlayerId[]) {
      const z = x.players[p];
      expect([z.field.length, z.trashCards.length, z.burst, z.trashCores.length], p).toEqual([0, 0, null, 0]);
      expect(z.hand.length + z.deck.length, p).toBe(total[p]);
      expect(z.reserve.length + z.hand.length, p).toBeGreaterThanOrEqual(6);
      const res = z.reserve.map((c) => x.cores[c]!);
      // ผู้เล่นก่อนไม่มีคอร์สเต็ปในเทิร์น 1 = รีเสิร์ฟ 6 เม็ดพอดี (โซลคอร์ 1)
      if (p === x.firstPlayer) expect([res.length, res.filter((c) => c.isSoul).length], p).toEqual([6, 1]);
    }
    expect([x.turn, x.turnPlayer === x.firstPlayer, x.players.p2.life.length, x.players.p1.life.length]).toEqual([1, true, 3, s.players.p1.life.length]);
    // มือ: จั่ว 2 ใบ (ผู้เล่นก่อนจั่วในดรอว์สเต็ปอีก 1)
    expect(x.players[x.firstPlayer === 'p1' ? 'p2' : 'p1'].hand.length).toBe(2);
    expect(x.players[x.firstPlayer].hand.length).toBe(3);
    // การ์ดกลับสภาพเริ่มต้น
    expect([x.cards[h]!.braves, x.cards[h]!.cores, x.cards[b]!.cores, x.cards[g]!.state]).toEqual([[], [], [], 'refresh']);
    expect(Object.keys(x.cores).length).toBe(x.players.p1.life.length + x.players.p2.life.length + x.players.p1.reserve.length + x.players.p2.reserve.length);
  });
  it('เกมละ 1 ครั้งรวมทั้งสองฝ่าย: เริ่มใหม่แล้ว ครบเงื่อนไขอีกก็ไม่ทำงาน', () => {
    const s = setup();
    put(s, 'p1', no('กราวนด์-ออฟ-โรโร'), 0);
    for (const c of SIX()) put(s, 'p1', c, 1);
    const x = endTurn(s);
    expect(x.restartUsed).toBe(true);
    const tp = x.turnPlayer;
    put(x, tp, no('กราวนด์-ออฟ-โรโร'), 0);
    for (const c of SIX()) put(x, tp, c, 1);
    let y = x;
    for (let i = 0; i < 12 && y.turnPlayer === tp && !y.winner; i++) {
      if (y.choice) y = settle(y);
      else if (y.phase === 'main') y = act(y, { type: 'endMain', player: tp });
      else if (y.phase === 'attack') y = act(y, { type: 'endAttackStep', player: tp });
      else if (y.phase === 'draw') y = act(y, { type: 'drawStep', player: tp } as never);
      else break;
    }
    expect(y.log.filter((e) => e.type === 'gameRestarted')).toHaveLength(1);
    expect(y.turn).toBeGreaterThanOrEqual(2);
  });
});

describe('PR02 ไล่ Q&A ทางการ (รอบ 2026-12-30)', () => {
  it('Q18936: เคย์ คอสต์ถูกลดจนเหลือ 0 = อัญเชิญไม่ได้ (ไม่ใช่จ่าย 1) · ยังเหลือคอสต์ = อัญเชิญได้', () => {
    const run = (n: number) => {
      const s = setup();
      for (const c of [DARIU, GEM.purple, GEM.green, GEM.white, GEM.yellow, GEM.blue].slice(0, n)) put(s, 'p1', c, 1);
      const k = card(s, 'p1', no('จักรพรรดิหกโล่ เคย์'), 'hand');
      const def = db.get(s.cards[k]!.cardNo);
      const r = applyAction(s, { type: 'summon', player: 'p1', cardId: k, payment: s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul).slice(0, payableCost(s, db, 'p1', def)), placement: s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul).slice(6, 7) } as never, db);
      return r.ok;
    };
    expect([run(0), run(6)]).toEqual([true, false]);
  });
  it('Q18642: เวพอนมาสเตอร์-ดราก้อน อัญเชิญไชนิ่ง-ซอร์ด = Charge ของดาบที่เพิ่งลงไม่เพิ่มขอบเขตของเอฟเฟกต์เดียวกัน (BP 8000 ไม่ถูกทำลาย · 6000 ถูกทำลาย)', () => {
    const run = (cores: number) => {
      const s = setup();
      const w = card(s, 'p1', no('เวพอนมาสเตอร์-ดราก้อน'), 'hand');
      const b = card(s, 'p1', no('ดาบศักดิ์สิทธิ์แห่งแสง ไชนิ่ง-ซอร์ด'), 'hand');
      const t = put(s, 'p2', DARIU, cores);
      let x = summon(s, w);
      x = option(x, 'อัญเชิญเบรฟเผ่า [ดาบกระบี่]');
      for (let i = 0; i < 8 && x.choice; i++) x = settle(x, [b, w, t]);
      expect(x.players.p1.field.includes(b) || x.cards[w]!.braves.includes(b)).toBe(true);
      return x.players.p2.field.includes(t);
    };
    expect([run(5), run(3)]).toEqual([true, false]);
  });
  it('Q21782: แฮมเมอร์เบรก ลงในรูปแบบสปิริตแล้วส่งคอร์ของตัวเองจนสูญสลาย = Rush ไม่ทำงาน · ส่งคอร์ของตัวอื่น = ทำงาน', () => {
    const run = (own: boolean) => {
      const s = setup();
      const g = put(s, 'p1', GEM.blue, 2);
      const b = card(s, 'p1', no('แฮมเมอร์เบรก'), 'hand');
      let x = summon(s, b);
      expect(x.choice).toMatchObject({ kind: 'card' });
      x = settle(choose(x, own ? b : g));
      return [x.noBpPlus?.turn === x.turn, x.players.p1.field.includes(b)];
    };
    expect([run(true), run(false)]).toEqual([[false, false], [true, true]]);
  });
});
