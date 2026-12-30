/** ชุด PR02 (ภาค Sword Eyes) · เทสต์ตาม Q&A ทางการอ้างเลข Q ในชื่อเทสต์ */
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
    expect(missing).toEqual([]);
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
