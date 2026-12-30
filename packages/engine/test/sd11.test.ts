/** ชุด SD11 (Structure Deck ภาค Sword Eyes) · เทสต์ตาม Q&A ทางการอ้างเลข Q ในชื่อเทสต์ */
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
  const id = `sd11-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `sd11-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: false };
    return coreId;
  });
  s.cards[id] = { id, cardNo, owner: player, state, cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function card(s: GameState, player: PlayerId, cardNo: string, zone: 'hand' | 'trashCards'): string {
  const id = `sd11-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player][zone].push(id);
  return id;
}
/** เบรฟรวมร่างกับ host */
function brave(s: GameState, host: string, cardNo: string): string {
  const id = `sd11-card-${++seq}`;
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
const set = db.all().filter((c) => c.set === 'SD11');
/** สปิริตไม่มีเอฟเฟกต์ สีเดียว เจ็มสีนั้น 1 เม็ด (เงื่อนไข Rush) */
const plain = (color: string) => db.all().find((c) => c.type === 'spirit' && c.effects.length === 0 && c.colors.length === 1 && c.colors[0] === color && (c.symbols as Record<string, number>)[color] === 1 && !c.cardNo.startsWith('SMP'))!.cardNo;
const GEM = { red: DARIU, purple: plain('purple'), green: plain('green'), white: plain('white'), yellow: plain('yellow'), blue: plain('blue') };
const magicOf = (color: string) => db.all().find((c) => c.type === 'magic' && c.colors.length === 1 && c.colors[0] === color && !c.burst && c.set !== 'SD11')!;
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

describe('ข้อมูลชุด SD11', () => {
  it('มี 17 ใบ และทุกบรรทัดเอฟเฟกต์มีสคริปต์', () => {
    expect(set).toHaveLength(17);
    const missing = set.flatMap((c) => c.effects.map((_, i) => i).filter((i) => !c.abilities.some((a) => a.source === i)).map((i) => `${c.name}#${i}`));
    expect(missing).toEqual([]);
    for (const c of set) if (c.effects.length > 0) expect(c.abilities.length, c.name).toBeGreaterThan(0);
  });
  it('Q21588: เจ็ต-แกนเน็ตไม่มีเจ็ม สีขาว', () => {
    expect(db.get(no('เจ็ต-แกนเน็ต')).symbols).toEqual({});
    expect(db.get(no('เจ็ต-แกนเน็ต')).colors).toEqual(['white']);
  });
});

describe('SD11', () => {
  it('Q16587: ชไรคุน Lv2 เป็นสีขาวและเขียว · Heavy Shield แดง', () => {
    const s = setup();
    const a = put(s, 'p1', no('ชไรคุน'), 1);
    const b = put(s, 'p1', no('ชไรคุน'), 2);
    expect([cardColors(s, db, a), cardColors(s, db, b).sort()]).toEqual([['white'], ['green', 'white']]);
    const src = put(s, 'p2', DARIU, 1); // แดง
    const x = effect(s, 'p2', src, [{ do: 'destroyChosenOpponent', filter: {} }], [a]);
    expect(x.players.p1.field).toContain(a);
  });
  it('ดาร์ก-คาริบู Lv2 ป้องกัน BP+3000 คอร์จากวอยด์ + Rush เสื่อมสภาพ (เจ็มเขียวจากชไรคุน Lv2)', () => {
    const s = setupP2();
    put(s, 'p1', no('ชไรคุน'), 2);
    const k = put(s, 'p1', no('ดาร์ก-คาริบู'), 2); // 3000
    const a = put(s, 'p2', DARIU, 1);
    const o = put(s, 'p2', DARIU, 1);
    const x = settle(p1Block(p2Attack(s, a), k), [o]);
    expect([bpOf(x, k), x.cards[k]!.cores.length, x.cards[o]!.state]).toEqual([6000, 3, 'exhausted']);
  });
  it('ไรโนโกลด์ ป้องกันได้แม้เสื่อมสภาพ', () => {
    const s = setupP2();
    const r = put(s, 'p1', no('ไรโนโกลด์'), 1, 'exhausted');
    const a = put(s, 'p2', DARIU, 1);
    expect(blockersFor(settle(p2Attack(s, a)), db, 'p1')).toContain(r);
  });
  it('Q16594: ดาร์ก-แกดแฟนต์ ถูกอัญเชิญ ไม่มีเป้า BP ไม่เกิน 2000 Rush ก็ยังทำงาน', () => {
    const s = setup();
    put(s, 'p1', GEM.green, 1);
    const c = card(s, 'p1', no('ดาร์ก-แกดแฟนต์'), 'hand');
    const x = settle(summon(s, c));
    expect(x.cards[c]!.cores.length).toBe(2);
  });
  it('Q16595: บลัง-ฟอลคอน แอทแท็คสเต็ปของคู่แข่ง สปิริตสีขาวของเราทั้งหมด BP+2000', () => {
    const s = setupP2();
    const f = put(s, 'p1', no('บลัง-ฟอลคอน'), 1);
    const w = put(s, 'p1', no('บ็อบแคตส์'), 1);
    const r = put(s, 'p1', DARIU, 1);
    expect(bpOf(s, f)).toBe(3000);
    const x = act(s, { type: 'endMain', player: 'p2' });
    expect([bpOf(x, f), bpOf(x, w), bpOf(x, r)]).toEqual([5000, 4000, 3000]);
  });
  it('Q16597: แบร์-โพลาร์ คู่แข่งต้องโจมตีอย่างน้อยเทิร์นละ 1 ครั้งถ้าทำได้ · โจมตีแล้วจบแอทแท็คสเต็ปได้ · ไม่มีตัวโจมตีได้ = จบได้', () => {
    const s = setupP2();
    put(s, 'p1', no('แบร์-โพลาร์'), 1);
    const a = put(s, 'p2', DARIU, 1);
    put(s, 'p2', DARIU, 1);
    const x = act(s, { type: 'endMain', player: 'p2' });
    expect(() => act(x, { type: 'endAttackStep', player: 'p2' })).toThrow();
    const y = finish(settle(act(x, { type: 'declareAttack', player: 'p2', attackerId: a })));
    expect(() => act(y, { type: 'endAttackStep', player: 'p2' })).not.toThrow();
    const z = setupP2();
    put(z, 'p1', no('แบร์-โพลาร์'), 1);
    put(z, 'p2', DARIU, 1, 'exhausted');
    expect(() => act(act(z, { type: 'endMain', player: 'p2' }), { type: 'endAttackStep', player: 'p2' })).not.toThrow();
  });
  it('Q16598: ไวส์-มังกี้ แอทแท็คสเต็ปของเรา เอฟเฟกต์ "เมื่อป้องกัน" ของ [สมิงจักรกล] ทำงานตอนโจมตีด้วย', () => {
    const run = (monkey: boolean) => {
      const s = setup();
      if (monkey) put(s, 'p1', no('ไวส์-มังกี้'), 1);
      const k = put(s, 'p1', no('ดาร์ก-คาริบู'), 1); // 1000 · ป้องกัน BP+3000
      put(s, 'p2', DARIU, 1);
      return bpOf(settle(attack(toAttack(s), k)), k);
    };
    expect([run(false), run(true)]).toEqual([1000, 4000]);
  });
  it('Q16602: ซิลเวอร์-แจ็กคัล ป้องกันแล้วชนะการเทียบ BP = ไลฟ์คู่แข่ง 1 เม็ดไปรีเสิร์ฟ', () => {
    const s = setupP2();
    const j = put(s, 'p1', no('สมิงจักรกลล่าเหยื่อ ซิลเวอร์-แจ็กคัล'), 1); // 5000
    const a = put(s, 'p2', DARIU, 1);
    const life = s.players.p2.life.length;
    const x = finish(settle(p1Block(p2Attack(s, a), j)));
    expect(x.players.p2.field).not.toContain(a);
    expect(life - x.players.p2.life.length).toBe(1);
  });
  it('Q16601: ซิลเวอร์-แจ็กคัล ชนะซีคฟรีด Lv3 = ไลฟ์ลดกับผลของซีคฟรีดเกิดพร้อมกัน เจ้าของเทิร์นเลือกลำดับ (ไลฟ์ 6: ลดก่อนแล้วซีคฟรีดคงอยู่ +2)', () => {
    const run = (life: number) => {
      const s = setupP2();
      const j = put(s, 'p1', no('สมิงจักรกลล่าเหยื่อ ซิลเวอร์-แจ็กคัล'), 1);
      s.cards[j]!.turnBp = 30000;
      const sf = put(s, 'p2', no('จักรพรรดิมังกร ซีคฟรีด'), 5);
      while (s.players.p2.life.length < life) {
        const id = 't-life-' + s.players.p2.life.length;
        s.cores[id] = { id, owner: 'p2', isSoul: false };
        s.players.p2.life.push(id);
      }
      s.players.p2.life = s.players.p2.life.slice(0, life);
      const x = finish(settle(p1Block(p2Attack(s, sf), j)));
      return [x.players.p2.field.includes(sf), x.players.p2.life.length];
    };
    expect(run(6)).toEqual([true, 7]);
    expect(run(5)).toEqual([true, 6]);
    expect(run(8)).toEqual([false, 7]);
  });
  it('Q16608: ดาร์ก-อูรานอส [รวมร่าง] Lv2 โจมตี เสื่อมสภาพ BP ตั้งแต่ 7000 เพื่อฟื้นสภาพ · ไม่มีเป้า Rush ก็ยังทำงาน (ตัวเองเป็นสีเขียว)', () => {
    const run = (target: boolean) => {
      const s = setup();
      const u = put(s, 'p1', no('ดาร์ก-อูรานอส'), 2);
      brave(s, u, BRAVE);
      const t = put(s, 'p2', target ? BIG : DARIU, 1);
      let x = attack(toAttack(s), u);
      for (let i = 0; i < 6 && x.choice; i++) x = x.choice.kind === 'option' && x.choice.options.some((o) => o.startsWith('เสื่อมสภาพ')) ? option(x, 'เสื่อมสภาพ') : settle(x, [t, u]);
      const total = x.players.p1.field.reduce((n, id) => n + x.cards[id]!.cores.length, 0);
      return [x.cards[u]!.state, x.cards[t]!.state, total];
    };
    expect(run(true)).toEqual(['refresh', 'exhausted', 3]);
    expect(run(false)).toEqual(['exhausted', 'refresh', 3]);
  });
  it('เจ็ต-แกนเน็ต ถูกอัญเชิญ นำเน็กซัสคู่แข่งกลับมือ · [รวมร่าง] สปิริต BP ตั้งแต่ 4000 ของคู่แข่งโจมตี = ฟื้นสภาพ', () => {
    const s = setup();
    const n = put(s, 'p2', NEXUS, 0);
    const b = card(s, 'p1', no('เจ็ต-แกนเน็ต'), 'hand');
    expect(settle(summon(s, b), [n]).players.p2.hand).toContain(n);
    const run = (big: boolean) => {
      const z = setupP2();
      const h = put(z, 'p1', no('ไรโนโกลด์'), 1, 'exhausted');
      brave(z, h, no('เจ็ต-แกนเน็ต'));
      const a = put(z, 'p2', big ? BIG : DARIU, 1);
      return settle(p2Attack(z, a)).cards[h]!.state;
    };
    expect([run(true), run(false)]).toEqual(['refresh', 'exhausted']);
  });
  it('ทะเลสาบใต้พิภพคมน้ำแข็ง Lv2 [สมิงจักรกล] ของเราป้องกัน คอร์จากวอยด์ 1 เม็ดบนตัวนั้น', () => {
    const s = setupP2();
    put(s, 'p1', no('ทะเลสาบใต้พิภพคมน้ำแข็ง'), 1);
    const b = put(s, 'p1', no('บ็อบแคตส์'), 1);
    const a = put(s, 'p2', DARIU, 1);
    const x = settle(p1Block(p2Attack(s, a), b));
    expect([x.cards[b]!.cores.length, bpOf(x, b)]).toEqual([2, 5000]);
  });
  it('คริสตัลหลงทาง ถูกทำลาย อัญเชิญการ์ดสปิริตสีขาวในมือโดยไม่จ่ายคอสต์ · Lv2 [สมิงจักรกล] ได้ Heavy Shield แดง', () => {
    const s = setup();
    const n = put(s, 'p1', no('คริสตัลหลงทาง'), 2);
    const b = put(s, 'p1', no('บ็อบแคตส์'), 1);
    const w = card(s, 'p1', no('บ็อบแคตส์'), 'hand');
    const src = put(s, 'p2', DARIU, 1);
    let x = effect(s, 'p2', src, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }], [b]);
    expect(x.players.p1.field).toContain(b);
    x = effect(x, 'p2', src, [{ do: 'destroyChosenOpponent', filter: { types: ['nexus'] } }], [n, w]);
    expect(x.players.p1.field).not.toContain(n);
    expect(x.players.p1.field).toContain(w);
  });
  it('Q26535: วินด์วอลล์ จบการต่อสู้แล้วจบแอทแท็คสเต็ป · Rush เสื่อมสภาพตอนจบการต่อสู้', () => {
    const s = setupP2();
    put(s, 'p1', no('ชไรคุน'), 2);
    const m = card(s, 'p1', no('วินด์วอลล์'), 'hand');
    const a = put(s, 'p2', DARIU, 1);
    const o = put(s, 'p2', DARIU, 1);
    let x = p2Attack(s, a);
    while (x.battle?.flash && x.battle.flash.priority !== 'p1') x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
    x = settle(flashMagic(x, m, 'p1'), [o]);
    expect(x.cards[o]!.state).toBe('refresh');
    x = finish(x, undefined, [o]);
    expect(x.phase === 'attack' && x.turnPlayer === 'p2').toBe(false);
    expect(x.cards[o]!.state).toBe('exhausted');
  });
  it('Q26538: เบิร์สต์เบรก นำสปิริต BP รวมไม่เกิน 5000 กลับมือ หรือทิ้งเบิร์สคู่แข่ง · ใช้ในเมนสเต็ปไม่ได้', () => {
    const s = setup();
    const m = card(s, 'p1', no('เบิร์สต์เบรก'), 'hand');
    const t1 = put(s, 'p2', DARIU, 1);
    const t2 = put(s, 'p2', B2000, 1);
    const a = put(s, 'p1', DARIU, 1);
    expect(() => mainMagic(s, m)).toThrow();
    let x = flashMagic(toP1Flash(settle(attack(toAttack(s), a))), m);
    x = option(x, 'นำสปิริตคู่แข่ง');
    for (let i = 0; i < 4 && x.choice; i++) x = x.choice.kind === 'multiCard' ? choose(x, { cards: [t1, t2] } as never) : settle(x, [t1, t2]);
    expect(x.players.p2.hand).toEqual(expect.arrayContaining([t1, t2]));
  });
  it('Q16611: ไนน์เทล-ดาร์ก ป้องกันแล้วชนะ = ฟื้นสภาพ BP+3000 ในเทิร์นนี้ · Lv3 ต่อสู้ นำคอสต์ไม่เกิน 6 กลับมือ', () => {
    const s = setupP2();
    const n = put(s, 'p1', no('ราชันแห่งความมืด ไนน์เทล-ดาร์ก'), 4); // Lv3 10000
    const a = put(s, 'p2', DARIU, 1);
    const o = put(s, 'p2', B2000, 1);
    const x = finish(settle(p1Block(p2Attack(s, a), n), [o]), undefined, [o]);
    expect(x.players.p2.hand).toContain(o);
    expect(x.players.p2.field).not.toContain(a);
    expect([x.cards[n]!.state, bpOf(x, n)]).toEqual(['refresh', 13000]);
  });
});
