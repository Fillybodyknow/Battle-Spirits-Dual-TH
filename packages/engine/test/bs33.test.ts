/** ชุด BS33 = การ์ดพิมพ์ BS21 (ภาค Sword Eyes ชุดที่ 3) · เทสต์ตาม Q&A ทางการอ้างเลข Q ในชื่อเทสต์ */
import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import type { Step } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src';
import { baseCost, blockersFor, braveFits, burstBlocked, canAttackWith, cardColors, cardFamilies, cardLevel, effectBlocked, forcedAttackers, currentBp, fieldSymbols, payableCost } from '../src/rules';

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
  const id = `b33-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `b33-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: false };
    return coreId;
  });
  s.cards[id] = { id, cardNo, owner: player, state, cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function card(s: GameState, player: PlayerId, cardNo: string, zone: 'hand' | 'trashCards'): string {
  const id = `b33-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player][zone].push(id);
  return id;
}
/** เบรฟรวมร่างกับ host */
function brave(s: GameState, host: string, cardNo: string): string {
  const id = `b33-card-${++seq}`;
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
const set = db.all().filter((c) => c.set === 'BS33');
/** สปิริตไม่มีเอฟเฟกต์ สีเดียว เจ็มสีนั้น 1 เม็ด (เงื่อนไข Rush) */
const plain = (color: string) => db.all().find((c) => c.type === 'spirit' && c.effects.length === 0 && c.colors.length === 1 && c.colors[0] === color && (c.symbols as Record<string, number>)[color] === 1 && !c.cardNo.startsWith('SMP'))!.cardNo;
const GEM = { red: DARIU, purple: plain('purple'), green: plain('green'), white: plain('white'), yellow: plain('yellow'), blue: plain('blue') };
const magicOf = (color: string) => db.all().find((c) => c.type === 'magic' && c.colors.length === 1 && c.colors[0] === color && !c.burst && c.set !== 'BS33')!;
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

describe('ข้อมูลชุด BS33 (การ์ดพิมพ์ BS21)', () => {
  it('มี 90 ใบ และทุกบรรทัดเอฟเฟกต์มีสคริปต์', () => {
    expect(set).toHaveLength(90);
    for (const c of set) expect(c.effects.filter((e) => (e as { manual?: boolean }).manual), c.name).toEqual([]);
    for (const c of set) if (c.effects.length > 0) expect(c.abilities.length, c.name).toBeGreaterThan(0);
  });
  it('Q20275 / Q20284 / Q22521: เบรฟ 6 ใบไม่มีเจ็ม · เจ็ม 2 เม็ด 3 ใบ · ทะเลป่าปะการังมีเจ็มฟ้า 1 ม่วง 1', () => {
    const none = set.filter((c) => c.type !== 'magic' && Object.keys(c.symbols).length === 0).map((c) => c.cardNo).sort();
    expect(none).toEqual(['BS21-C055', 'BS21-C059', 'BS21-C061', 'BS21-C065', 'BS21-R057', 'BS21-U064']);
    expect(set.filter((c) => Object.values(c.symbols).some((n) => n === 2)).map((c) => c.cardNo).sort()).toEqual(['BS21-X04', 'BS21-X05', 'BS21-X06']);
    expect(db.get(no('ทะเลป่าปะการัง')).symbols).toEqual({ blue: 1, purple: 1 });
  });
});

describe('BS33 แดง', () => {
  it('Q4207 / Q4208: ยามะบักกะ Lv2 สองใบ สปิริตสีเขียวของเราถูกทำลายโดยคู่แข่งในแอทแท็คสเต็ป = จั่วใบเดียวต่อครั้ง', () => {
    const s = setup();
    put(s, 'p1', no('ยามะบักกะ'), 3);
    put(s, 'p1', no('ยามะบักกะ'), 3);
    let x = s;
    const z = setup();
    put(z, 'p1', no('ยามะบักกะ'), 3);
    put(z, 'p1', no('ยามะบักกะ'), 3);
    const a1 = put(z, 'p1', GEM.green, 1);
    const a2 = put(z, 'p1', GEM.green, 1);
    const big = put(z, 'p2', BIG, 1);
    const big2 = put(z, 'p2', BIG, 1);
    const h0 = z.players.p1.hand.length;
    x = finish(attack(toAttack(z), a1), big);
    expect(x.players.p1.field).not.toContain(a1);
    expect(x.players.p1.hand).toHaveLength(h0 + 1);
    x = finish(attack(x, a2), big2);
    expect(x.players.p1.hand).toHaveLength(h0 + 2);
  });
  it('Q4211 / Q4212 / Q4214: คอมโบเพลต้า โจมตี BP+3000 · Rush เจ็มม่วง ส่งคอร์บนสปิริตคอสต์ไม่เกิน 2 · Rush เจ็มเหลือง ชนะการเทียบ BP = ไลฟ์ +1', () => {
    const run = (yellow: boolean) => {
      const s = setup();
      put(s, 'p1', GEM.purple, 1);
      if (yellow) put(s, 'p1', GEM.yellow, 1);
      const a = put(s, 'p1', no('คอมโบเพลต้า'), 1);
      const low = put(s, 'p2', DARIU, 3); // คอสต์ 1
      const high = put(s, 'p2', BIG, 3);
      const life = s.players.p1.life.length;
      let x = settle(attack(toAttack(s), a), [high, low]);
      expect(bpOf(x, a)).toBe(5000);
      expect([x.cards[low]!.cores.length, x.cards[high]!.cores.length]).toEqual([2, 3]);
      x = finish(x, low);
      expect(x.players.p2.field).not.toContain(low);
      return x.players.p1.life.length - life;
    };
    expect([run(false), run(true)]).toEqual([0, 1]);
  });
  it('Q4216 / Q4217: ฮาร์บิก-ไวเวิร์น Lv2 เมนสเต็ป สปิริตคอสต์ตั้งแต่ 5 ถูกอัญเชิญ = จั่ว 1 เทิร์นละ 1 ครั้ง (สองใบก็ใบเดียว · เบรฟที่ลงเป็นสปิริตไม่นับ)', () => {
    const s = setup();
    put(s, 'p1', no('ฮาร์บิก-ไวเวิร์น'), 3);
    put(s, 'p1', no('ฮาร์บิก-ไวเวิร์น'), 3);
    const br = card(s, 'p1', no('ฮอตจูปิเตอร์ ดราก้อน'), 'hand');
    const sp = card(s, 'p1', no('ผู้ใช้ดาบเพลิงมาร ชูมาลด์'), 'hand');
    const sp2 = card(s, 'p1', no('ผู้ใช้ดาบเพลิงมาร ชูมาลด์'), 'hand');
    let x = settle(summon(s, br));
    const hand = x.players.p1.hand.length;
    x = settle(summon(x, sp));
    expect(x.players.p1.hand).toHaveLength(hand - 1 + 1);
    x = settle(summon(x, sp2));
    expect(x.players.p1.hand).toHaveLength(hand - 1);
  });
  it('แอสคีน่า โจมตีจั่ว 1 · Lv2 ขณะรวมร่าง [เจ้าสมิง] ตัวอื่นโจมตี = จั่ว 1 · Q4218 พีค็อก-ไวเวิร์น ทำลาย BP ไม่เกิน 3000 ต่อ [วิญญาณดวงดาว] (นับตัวเอง) + Lv2 สปิริตที่มี Charge ได้รับเผ่า', () => {
    const s = setup();
    const a = put(s, 'p1', no('ผู้ใช้ดาบแขนยาว แอสคีน่า'), 3);
    brave(s, a, BRAVE);
    const other = put(s, 'p1', no('ยามะบักกะ'), 1);
    const hand = s.players.p1.hand.length;
    let x = finish(attack(toAttack(s), other));
    expect(x.players.p1.hand).toHaveLength(hand + 1);
    x = settle(attack(x, a));
    expect(x.players.p1.hand.length).toBeGreaterThanOrEqual(hand + 2);
    const z = setup();
    const p = put(z, 'p1', no('มังกรหลากสี พีค็อก-ไวเวิร์น'), 3);
    const ch = put(z, 'p1', CHARGER, 1);
    const t = [put(z, 'p2', DARIU, 1), put(z, 'p2', DARIU, 1), put(z, 'p2', DARIU, 1)];
    expect(cardFamilies(z, db, ch)).not.toContain('วิญญาณดวงดาว');
    let y = toAttack(z);
    expect(cardFamilies(y, db, ch)).toContain('วิญญาณดวงดาว');
    y = settle(attack(y, p));
    // พีค็อก + ตัวที่มี Charge (ได้รับเผ่า) = 2 ตัว
    expect(t.filter((id) => !y.players.p2.field.includes(id))).toHaveLength(2);
  });
  it('Q4221 / Q4224: เมซโนซอรัส เลือกระบุตัวที่เสื่อมสภาพ + Rush เจ็มเหลือง ชนะ = ไลฟ์ +1 · Lv2 แอทแท็คสเต็ปของเรา สปิริตสีแดง/เหลือง BP+3000', () => {
    const s = setup();
    const y1 = put(s, 'p1', GEM.yellow, 1);
    const g = put(s, 'p1', GEM.green, 1);
    const a = put(s, 'p1', no('มังกรกระบองศึก เมซโนซอรัส'), 3);
    const t = put(s, 'p2', DARIU, 1, 'exhausted');
    const before = [bpOf(s, a), bpOf(s, y1), bpOf(s, g)];
    let x = toAttack(s);
    expect([bpOf(x, a) - before[0]!, bpOf(x, y1) - before[1]!, bpOf(x, g) - before[2]!]).toEqual([3000, 3000, 0]);
    const life = x.players.p1.life.length;
    x = settle(option(attack(x, a), 'เลือกระบุ'), [t]);
    x = finish(x);
    expect(x.players.p2.field).not.toContain(t);
    expect(x.players.p1.life).toHaveLength(life + 1);
  });
  it('Q4293 / Q4294: ไชนิ่ง-ดราก้อน-อาร์ค แอทแท็คสเต็ปของเรา สปิริตสีแดงที่มี Charge เจ็มแดง +1 (ตัวเองเฉพาะ Lv3) · Lv2 โจมตีทำลาย BP ไม่เกิน 10000 (Lv3 Charge +1000)', () => {
    const ARK = no('จักรพรรดิมังกรเจิดจรัส ไชนิ่ง-ดราก้อน-อาร์ค');
    const reds = (cores: number, withCharger: boolean) => {
      const s = setup();
      put(s, 'p1', ARK, cores);
      if (withCharger) put(s, 'p1', no('วูล์ฟดราก้อน'), 1);
      return [fieldSymbols(s, db, 'p1').red ?? 0, fieldSymbols(toAttack(s), db, 'p1').red ?? 0];
    };
    expect(reds(1, false)).toEqual([1, 1]);
    expect(reds(4, false)).toEqual([1, 2]);
    expect(reds(1, true)).toEqual([2, 3]);
    const run = (cores: number) => {
      const s = setup();
      const a = put(s, 'p1', ARK, cores);
      const t = put(s, 'p2', no('จักรพรรดิมังกรเจิดจรัส ไชนิ่ง-ดราก้อน-อาร์ค'), 3); // BP 10000
      const t2 = put(s, 'p2', no('อัครเทวดา ลาลาฟาเอล'), 4); // BP 11000
      const x = settle(attack(toAttack(s), a), [t2]);
      return [x.players.p2.field.includes(t), x.players.p2.field.includes(t2)];
    };
    expect(run(3)).toEqual([false, true]);
    expect(run(4)).toEqual([true, false]);
  });
  it('กอลนิก-อีเกิล อัญเชิญทำลายเน็กซัส + [รวมร่าง] โจมตี BP+5000 · เทราโนสโตน ทำลาย BP ไม่เกิน 3000 สองตัว · Q22508 วิหารถ้ำหินอพอลโลเนีย', () => {
    const s = setup();
    const h = card(s, 'p1', no('กอลนิก-อีเกิล'), 'hand');
    const n = put(s, 'p2', NEXUS, 0);
    let x = settle(summon(s, h));
    expect(x.players.p2.field).not.toContain(n);
    const z = setup();
    const host = put(z, 'p1', BIG, 1);
    brave(z, host, no('กอลนิก-อีเกิล'));
    const bp = bpOf(z, host);
    expect(bpOf(settle(attack(toAttack(z), host)), host) - bp).toBe(5000);
    const w = setup();
    const th = card(w, 'p1', no('เทราโนสโตน'), 'hand');
    const t = [put(w, 'p2', DARIU, 1), put(w, 'p2', DARIU, 1), put(w, 'p2', BIG, 1)];
    x = settle(summon(w, th));
    expect(t.map((id) => x.players.p2.field.includes(id))).toEqual([false, false, true]);
    // วิหารถ้ำหิน: ถูกทำลายโดยเอฟเฟกต์ของคู่แข่ง = ทำลาย BP ไม่เกิน 10000 · Lv2 สปิริตที่มี Charge โจมตี = ทำลาย BP ไม่เกิน 1000
    const v = setup();
    const temple = put(v, 'p1', no('วิหารถ้ำหินอพอลโลเนีย'), 0);
    const src = put(v, 'p2', B5000, 1);
    x = effect(v, 'p2', src, [{ do: 'destroyChosenOpponent', filter: { types: ['nexus'] } }], [temple, src]);
    expect(x.players.p1.field).not.toContain(temple);
    expect(x.players.p2.field).not.toContain(src);
    const u = setup();
    put(u, 'p1', no('วิหารถ้ำหินอพอลโลเนีย'), 1);
    const ch = put(u, 'p1', CHARGER, 1);
    const weak = put(u, 'p2', B1000, 1);
    expect(settle(attack(toAttack(u), ch), [weak]).players.p2.field).not.toContain(weak);
  });
  it('Q25175 / Q25177: เบิร์นนิ่งฟอร์ซ ทำลาย BP ไม่เกิน 4000 · Rush เจ็มม่วง อัญเชิญการ์ดสปิริตคอสต์ 7 ในแทรช (จ่ายคอสต์) แล้ว Rush เจ็มเหลืองจากตัวนั้นทำงาน · โวลคานิกเบรก ทำลายเน็กซัสทั้งหมด จั่วเท่าจำนวน', () => {
    const s = setup();
    put(s, 'p1', GEM.purple, 1);
    const a = put(s, 'p1', DARIU, 1);
    const yellow7 = card(s, 'p1', no('จักรพรรดิมังกรมายา ซิลันต์'), 'trashCards');
    const m = card(s, 'p1', no('เบิร์นนิ่งฟอร์ซ'), 'hand');
    const weak = put(s, 'p2', DARIU, 1);
    const c6 = put(s, 'p2', BIG, 1);
    const c1 = put(s, 'p2', B1000, 1);
    let x = toP1Flash(settle(attack(toAttack(s), a)));
    const reserve = x.players.p1.reserve.length;
    x = settle(flashMagic(x, m), [weak, yellow7]);
    expect(x.players.p2.field).not.toContain(weak);
    expect(x.players.p1.field).toContain(yellow7);
    expect(x.players.p1.reserve.length).toBeLessThan(reserve - 5);
    expect(blockersFor(x, db, 'p2')).toEqual([c1]);
    void c6;
    const z = setup();
    const v = card(z, 'p1', no('โวลคานิกเบรก'), 'hand');
    const n = [put(z, 'p2', NEXUS, 0), put(z, 'p2', NEXUS2, 0)];
    const hand = z.players.p1.hand.length;
    const y = settle(mainMagic(z, v));
    expect(n.some((id) => y.players.p2.field.includes(id))).toBe(false);
    expect(y.players.p1.hand).toHaveLength(hand - 1 + 2);
  });
});

describe('BS33 ม่วง', () => {
  const SNAKE1 = no('จังโกเฮบิ'); // [ภูตอสรพิษ] Curse ที่ Lv2-3 · BP 1000/2000/3000
  it('จังโกเฮบิ Curse: จบการต่อสู้ ทำลายสปิริตคู่แข่งที่ป้องกันอยู่ตอนตัดสินผล · Q4241 วัลฟาเรด สปิริตที่มี Curse ถูกทำลายโดยคู่แข่ง = จั่ว 1', () => {
    const s = setup();
    put(s, 'p1', no('ผู้ลาดตระเวนนรก วัลฟาเรด'), 1);
    const a = put(s, 'p1', SNAKE1, 2);
    const b = put(s, 'p2', BIG, 1);
    const hand = s.players.p1.hand.length;
    const x = finish(attack(toAttack(s), a), b);
    expect(x.players.p1.field).not.toContain(a);
    expect(x.players.p2.field).not.toContain(b);
    expect(x.players.p1.hand).toHaveLength(hand + 1);
  });
  it('Q4226 / Q4227: โบน-บอร์ Lv2 เมนสเต็ป สปิริตสีฟ้าของเราถูกอัญเชิญ = จั่ว 1 เทิร์นละ 1 ครั้ง', () => {
    const s = setup();
    put(s, 'p1', no('โบน-บอร์'), 3);
    const b1 = card(s, 'p1', GEM.blue, 'hand');
    const b2 = card(s, 'p1', GEM.blue, 'hand');
    const hand = s.players.p1.hand.length;
    let x = settle(summon(s, b1));
    expect(x.players.p1.hand).toHaveLength(hand);
    x = settle(summon(x, b2));
    expect(x.players.p1.hand).toHaveLength(hand - 1);
  });
  it('Q4228 / Q4229: แบท-บันนี่เกิร์ล เมนสเต็ป ผู้เล่นทุกคนเพิ่มคอร์จากวอยด์ไม่ได้ (รวมไลฟ์) · Lv2 แอทแท็คสเต็ป นำคอร์ในแทรชไปรีเสิร์ฟไม่ได้', () => {
    const s = setup();
    const bunny = put(s, 'p2', no('จอมโจรแบท-บันนี่เกิร์ล'), 2);
    const src = put(s, 'p1', DARIU, 1);
    const reserve = s.players.p1.reserve.length;
    const life = s.players.p1.life.length;
    let x = effect(s, 'p1', src, [{ do: 'voidCore', to: 'reserve', count: 1 }, { do: 'gainLifeFromVoid', count: 1 }]);
    expect([x.players.p1.reserve.length, x.players.p1.life.length]).toEqual([reserve, life]);
    // แอทแท็คสเต็ป: เพิ่มจากวอยด์ได้ แต่คอร์ในแทรชไปรีเสิร์ฟไม่ได้
    const trashCore = x.players.p1.reserve.pop()!;
    x.players.p1.trashCores.push(trashCore);
    x = settle(attack(toAttack(x), src));
    x = effect(x, 'p1', src, [{ do: 'voidCore', to: 'reserve', count: 1 }, { do: 'trashCoreToReserve', count: 1 } as Step]);
    expect(x.players.p1.reserve).toHaveLength(reserve - 1 + 1);
    expect(x.players.p1.trashCores).toContain(trashCore);
    void bunny;
  });
  it('Q4231 / Q4232: บูมสเนค อัญเชิญ ส่งคอร์บนสปิริตคอสต์ 3 ทั้งหมดตัวละ 1 เม็ด จั่วต่อตัวที่คอร์เหลือ 0 · Lv2 เริ่มแอทแท็คสเต็ป เสื่อมสภาพตัวเอง สปิริตเรา 1 ตัวไร้สี', () => {
    const BOOM = no('อสรพิษแจ้งมรณะ บูมสเนค');
    const s = setup();
    const h = card(s, 'p1', BOOM, 'hand');
    const c3a = put(s, 'p2', B4000, 1); // คอสต์ 3 คอร์ 1 → 0
    const c3b = put(s, 'p2', B4000, 3);
    const c1 = put(s, 'p2', DARIU, 1);
    const hand = s.players.p1.hand.length;
    const x = settle(summon(s, h));
    expect([x.players.p2.field.includes(c3a), x.cards[c3b]!.cores.length, x.cards[c1]!.cores.length]).toEqual([false, 2, 1]);
    expect(x.players.p1.hand).toHaveLength(hand - 1 + 1);
    const z = setup();
    const b = put(z, 'p1', BOOM, 3);
    const red = put(z, 'p1', DARIU, 1);
    let y = act(z, { type: 'endMain', player: 'p1' });
    y = settle(option(y, 'เสื่อมสภาพสปิริตนี้'), [red]);
    expect(y.cards[b]!.state).toBe('exhausted');
    expect(cardColors(y, db, red)).toEqual([]);
  });
  it('Q4236: ดูราโบน Lv2 โจมตีขณะรวมร่าง ทำลายตัวที่เสื่อมสภาพ + Rush เจ็มขาว นำคอสต์ไม่เกิน 5 กลับขึ้นมือ + Rush เจ็มเหลือง ไม่ถูกป้องกันโดย Lv1/Lv2 · Q4238 เดธ-ไฮดรา', () => {
    const s = setup();
    put(s, 'p1', GEM.white, 1);
    put(s, 'p1', GEM.yellow, 1);
    const a = put(s, 'p1', no('ผู้ใช้ดาบมรณะ ดูราโบน'), 3);
    brave(s, a, BRAVE);
    const ex = put(s, 'p2', BIG, 1, 'exhausted');
    const c1 = put(s, 'p2', B1000, 1);
    const lv2 = put(s, 'p2', DARIU, 3);
    const lv3 = put(s, 'p2', DARIU, 5);
    const x = settle(attack(toAttack(s), a), [ex, c1]);
    expect(x.players.p2.field).not.toContain(ex);
    expect(x.players.p2.hand).toContain(c1);
    expect(blockersFor(x, db, 'p2')).toEqual([lv3]);
    void lv2;
    const z = setup();
    const hy = put(z, 'p1', no('เดธ-ไฮดรา'), 1);
    const t = put(z, 'p2', BIG, 3);
    expect(settle(attack(toAttack(z), hy), [t]).cards[t]!.cores).toHaveLength(2);
  });
  it('Q4244: โบน-คุสโร Immortality คอสต์ 3/4 + อัญเชิญ ส่งคอร์บนฟิลด์คู่แข่ง 1 เม็ด + Rush เจ็มขาว', () => {
    const KUS = no('มาร์ควิสสมิงซาก โบน-คุสโร');
    const s = setup();
    put(s, 'p1', GEM.white, 1);
    const k = card(s, 'p1', KUS, 'trashCards');
    const a = put(s, 'p1', B4000 === no('ฮัลพาร์โดนิกซ์') ? no('ควิกแซนด์ ดราก้อน') : B4000, 1); // คอสต์ 4
    const b = put(s, 'p2', BIG, 3);
    const other = put(s, 'p2', DARIU, 1);
    let x = settle(blockWith(settle(attack(toAttack(s), a)), b));
    x = finish(x, undefined, [k, b, other]);
    expect(x.players.p1.field).toContain(k);
    expect(x.cards[b]!.cores.length + (x.players.p2.field.includes(other) ? 1 : 0)).toBeLessThan(4);
  });
  it('Q20280 / Q20281: ซิทรี BP+0 ผู้รวมร่างถูกทำลาย เสื่อมสภาพ 2 ตัว · การ์กอยลัส เอฟเฟกต์ของผู้รวมร่างทิ้งเด็ค = ส่งคอร์บนฟิลด์คู่แข่ง 1 เม็ด (ทิ้งกี่ใบก็ครั้งเดียว)', () => {
    const s = setup();
    const host = put(s, 'p1', B4000, 1);
    const bp = bpOf(s, host);
    brave(s, host, no('อัศวินสมิงนรก ซิทรี'));
    expect(bpOf(s, host)).toBe(bp);
    const src = put(s, 'p2', DARIU, 1);
    const o2 = put(s, 'p2', DARIU, 1);
    const x = effect(s, 'p2', src, DESTROY_ONE, [host]);
    expect([x.cards[src]!.state, x.cards[o2]!.state]).toEqual(['exhausted', 'exhausted']);
    const z = setup();
    const crusher = put(z, 'p1', no('เดทัสแห่งตรีศูล'), 2); // Crush ทิ้ง 2 ใบ
    brave(z, crusher, no('การ์กอยลัส'));
    const t = put(z, 'p2', BIG, 3);
    const y = settle(attack(toAttack(z), crusher), [t]);
    expect(y.cards[t]!.cores).toHaveLength(2);
  });
  it('Q22509: ถ้ำโลงศพมืดมิด แอทแท็คสเต็ปของคู่แข่ง Curse ทำงานตอนป้องกัน (ทำลายผู้โจมตี) · Lv2 เอฟเฟกต์เราทำให้คอร์สปิริตคู่แข่งเหลือ 0 = จั่ว 1 (หลายตัวก็ใบเดียว)', () => {
    const CAVE = no('ถ้ำโลงศพมืดมิด');
    const s = setupP2();
    put(s, 'p1', CAVE, 0);
    const blocker = put(s, 'p1', SNAKE1, 2);
    const atk = put(s, 'p2', BIG, 1);
    const x = finish(p1Block(p2Attack(s, atk), blocker));
    expect(x.players.p1.field).not.toContain(blocker);
    expect(x.players.p2.field).not.toContain(atk);
    const z = setup();
    put(z, 'p1', CAVE, 2);
    const a = put(z, 'p1', no('เดธ-ไฮดรา'), 1);
    const t = put(z, 'p2', DARIU, 1);
    const hand = z.players.p1.hand.length;
    const y = settle(attack(toAttack(z), a), [t]);
    expect(y.players.p2.field).not.toContain(t);
    expect(y.players.p1.hand).toHaveLength(hand + 1);
  });
  it('Q25180 / Q25181 / Q25184: เดดลี่เฮกซ์ ทำลายสปิริตเราเพื่อให้คู่แข่งทำลายของตัวเอง (คู่แข่งไม่มีสปิริต = ทำไม่ได้) + Rush · โซลสไลด์ สปิริตคู่แข่ง 2 ตัวเหลือคอร์ตัวละ 1', () => {
    const s = setup();
    put(s, 'p1', GEM.yellow, 1);
    const a = put(s, 'p1', DARIU, 1);
    const mine = put(s, 'p1', DARIU, 1);
    const m = card(s, 'p1', no('เดดลี่เฮกซ์'), 'hand');
    const o = put(s, 'p2', DARIU, 5);
    let x = toP1Flash(settle(attack(toAttack(s), a)));
    x = settle(flashMagic(x, m), [mine, o]);
    expect(x.players.p1.field).not.toContain(mine);
    expect(x.players.p2.field).not.toContain(o);
    const z = setup();
    const a2 = put(z, 'p1', DARIU, 1);
    const m2 = card(z, 'p1', no('เดดลี่เฮกซ์'), 'hand');
    const y = settle(flashMagic(toP1Flash(settle(attack(toAttack(z), a2))), m2));
    expect(y.players.p1.field).toContain(a2);
    const w = setup();
    const a3 = put(w, 'p1', DARIU, 1);
    const sl = card(w, 'p1', no('โซลสไลด์'), 'hand');
    const t = [put(w, 'p2', BIG, 4), put(w, 'p2', BIG, 3)];
    const v = settle(flashMagic(toP1Flash(settle(attack(toAttack(w), a3))), sl));
    expect(t.map((id) => v.cards[id]!.cores.length)).toEqual([1, 1]);
  });
  it('Q4298 / Q4299: ไบ-จาโอ [ภูตอสรพิษ] ของเรา (รวมตัวเอง) ได้รับ Curse · ถูกทำลาย = กลับขึ้นมือได้ · Lv2 ตัวที่มี Curse โจมตี เลือกระบุตัวที่เสื่อมสภาพได้', () => {
    const BAI = no('ราชามังกรสองเศียร ไบ-จาโอ');
    const s = setup();
    const bai = put(s, 'p1', BAI, 2);
    const ex = put(s, 'p2', BIG, 1, 'exhausted');
    let x = settle(option(attack(toAttack(s), bai), 'เลือกระบุสปิริตที่เสื่อมสภาพ'), [ex]);
    x = finish(x, undefined, [ex]);
    // แพ้การเทียบ BP: ถูกทำลาย → กลับขึ้นมือ · Curse: ผู้ป้องกันถูกทำลายตอนจบการต่อสู้
    expect(x.players.p1.hand).toContain(bai);
    expect(x.players.p2.field).not.toContain(ex);
  });
  it('ไบ-จาโอ: จังโกเฮบิ / แอสเคลสเนค Lv1 (Curse ของตัวเองเริ่ม Lv2) ได้รับ Curse ด้วย', () => {
    for (const name of ['จังโกเฮบิ', 'แอสเคลสเนค'])
      for (const withBai of [true, false]) {
        const s = setup();
        if (withBai) put(s, 'p1', no('ราชามังกรสองเศียร ไบ-จาโอ'), 1);
        const snake = put(s, 'p1', no(name), 1);
        const blocker = put(s, 'p2', BIG, 1);
        const x = finish(settle(attack(toAttack(s), snake)), blocker);
        expect(x.players.p2.field.includes(blocker)).toBe(!withBai);
      }
  });
});

describe('BS33 เขียว', () => {
  it('Q4246: อัลนาอีร์ [วิญญาณดวงดาว] โจมตี เสื่อมสภาพ BP ไม่เกิน 4000 · เก็นกราส Lv2 เสื่อมสภาพตัวที่ไม่ได้รวมร่าง + Rush เจ็มแดง · แมนดราโฮรา Lv2 [สัตว์มายา] โจมตี คอร์วอยด์บนตัวนั้น', () => {
    const s = setup();
    const a = put(s, 'p1', no('ดาวกระเรียน อัลนาอีร์'), 1);
    const small = put(s, 'p2', DARIU, 1);
    const big = put(s, 'p2', BIG, 1);
    let x = settle(attack(toAttack(s), a));
    expect([x.cards[small]!.state, x.cards[big]!.state]).toEqual(['exhausted', 'refresh']);
    const z = setup();
    put(z, 'p1', DARIU, 1);
    const g = put(z, 'p1', no('แมลงน้ำ เก็นกราส'), 3);
    const bravedOne = put(z, 'p2', BIG, 1);
    brave(z, bravedOne, BRAVE);
    const lone = put(z, 'p2', BIG, 1);
    const hand = z.players.p1.hand.length;
    x = settle(attack(toAttack(z), g));
    expect([x.cards[bravedOne]!.state, x.cards[lone]!.state]).toEqual(['refresh', 'exhausted']);
    expect(x.players.p1.hand).toHaveLength(hand + 1);
    const w = setup();
    put(w, 'p1', no('แมนดราโฮรา'), 4);
    const ph = put(w, 'p1', no('โวเดียนอย'), 1);
    expect(settle(attack(toAttack(w), ph)).cards[ph]!.cores).toHaveLength(2);
  });
  it('Q4248: คุโรทาเนะฮอว์ก Windstorm: 2 ถูกป้องกัน = คู่แข่งเสื่อมสภาพสปิริตตัวเอง 2 ตัว', () => {
    const s = setup();
    const a = put(s, 'p1', no('คุโรทาเนะฮอว์ก'), 1);
    const b = put(s, 'p2', BIG, 1);
    const o = [put(s, 'p2', DARIU, 1), put(s, 'p2', DARIU, 1), put(s, 'p2', DARIU, 1)];
    const x = settle(blockWith(settle(attack(toAttack(s), a)), b));
    expect(o.filter((id) => x.cards[id]!.state === 'exhausted')).toHaveLength(2);
  });
  it('โซเท็ตสึเนีย-คอนดอร์: คอร์บน [กรงเล็บวิหค] ไม่ต่ำกว่า Lv1 โดยคู่แข่ง · Lv2 เมจิคของเราเสื่อมสภาพสปิริตคู่แข่ง = ฟื้นสภาพ', () => {
    const CONDOR = no('วิหคพฤกษาใหญ่ โซเท็ตสึเนีย-คอนดอร์');
    const s = setup();
    const c = put(s, 'p1', CONDOR, 1);
    const src = put(s, 'p2', DARIU, 1);
    const x = effect(s, 'p2', src, [{ do: 'removeOpponentCores', count: 1, filter: { types: ['spirit', 'brave'] }, to: 'reserve' }], [c]);
    expect(x.players.p1.field).toContain(c);
    expect(x.cards[c]!.cores).toHaveLength(1);
    const z = setup();
    const c2 = put(z, 'p1', CONDOR, 3);
    const m = card(z, 'p1', no('วินด์เพรสเชอร์'), 'hand');
    const o = put(z, 'p2', DARIU, 1);
    let y = toP1Flash(settle(attack(toAttack(z), c2)));
    expect(y.cards[c2]!.state).toBe('exhausted');
    y = settle(flashMagic(y, m), [o]);
    expect([y.cards[o]!.state, y.cards[c2]!.state]).toEqual(['exhausted', 'refresh']);
  });
  it('เบนิคามิคิรัน Lv2 แอทแท็คสเต็ป สปิริตที่มี Quick ของเราถูกอัญเชิญ = ฟื้นสภาพ · Q4249 โกฮงคาคุ ชนะการเทียบ BP ฟื้นสภาพ [ปรสิต] 2 ตัว + ขณะรวมร่าง เสื่อมสภาพ 2 ตัว', () => {
    const s = setup();
    const beni = put(s, 'p1', no('แมลงชาด เบนิคามิคิรัน'), 3);
    const q = card(s, 'p1', no('ควิก-มอสกี้'), 'hand');
    let x = settle(attack(toAttack(s), beni));
    expect(x.cards[beni]!.state).toBe('exhausted');
    x = settle(quickSummon(x, q));
    expect(x.players.p1.field).toContain(q);
    expect(x.cards[beni]!.state).toBe('refresh');
    const z = setup();
    const g = put(z, 'p1', no('สิบปรมาจารย์ดาบ โกฮงคาคุ'), 2);
    brave(z, g, BRAVE);
    const par = [put(z, 'p1', no('ควิก-มอสกี้'), 1, 'exhausted'), put(z, 'p1', no('ควิก-มอสกี้'), 1, 'exhausted')];
    const o = [put(z, 'p2', DARIU, 1), put(z, 'p2', DARIU, 1), put(z, 'p2', B4000, 1)];
    let y = settle(attack(toAttack(z), g), [o[0]!, o[1]!]);
    expect(o.map((id) => y.cards[id]!.state)).toEqual(['exhausted', 'exhausted', 'refresh']);
    y = finish(y, no('ฮัลพาร์โดนิกซ์') === B4000 ? undefined : o[2]);
    void par;
    // ป้องกันด้วยตัวที่ป้องกันได้
    const w = setup();
    const g2 = put(w, 'p1', no('สิบปรมาจารย์ดาบ โกฮงคาคุ'), 1);
    const par2 = [put(w, 'p1', no('ควิก-มอสกี้'), 1, 'exhausted'), put(w, 'p1', no('ควิก-มอสกี้'), 1, 'exhausted')];
    const blocker = put(w, 'p2', DARIU, 1);
    const v = finish(attack(toAttack(w), g2), blocker);
    expect(v.players.p2.field).not.toContain(blocker);
    expect(par2.map((id) => v.cards[id]!.state)).toEqual(['refresh', 'refresh']);
  });
  it('Q20284 / Q20285 / Q20288: คาราคุริเพลิแกน สถานะสปิริตมีเจ็มเขียว · รวมร่างได้เฉพาะสปิริตที่มีเจ็มเขียว · [รวมร่าง] ชนะการเทียบ BP ฟื้นสภาพ · โดรเซร่า ลดไลฟ์ = คอร์วอยด์ 1 เม็ด', () => {
    const PELI = no('คาราคุริเพลิแกน');
    const s = setup();
    const p = put(s, 'p1', PELI, 1);
    expect(fieldSymbols(s, db, 'p1').green ?? 0).toBe(1);
    const greenHost = put(s, 'p1', GEM.green, 1);
    const redHost = put(s, 'p1', DARIU, 1);
    expect([braveFits(db.get(PELI), db.get(s.cards[greenHost]!.cardNo), { state: s, db, hostId: greenHost }), braveFits(db.get(PELI), db.get(DARIU), { state: s, db, hostId: redHost })]).toEqual([true, false]);
    void p;
    const z = setup();
    const host = put(z, 'p1', BIG, 1);
    brave(z, host, PELI);
    expect(fieldSymbols(z, db, 'p1').green ?? 0).toBe(1); // เจ็มของ BIG เท่านั้น
    const b = put(z, 'p2', DARIU, 1);
    expect(finish(attack(toAttack(z), host), b).cards[host]!.state).toBe('refresh');
    const w = setup();
    const h2 = put(w, 'p1', BIG, 1);
    brave(w, h2, no('พืชกินแมลง โดรเซร่า'));
    expect(finish(attack(toAttack(w), h2)).cards[h2]!.cores).toHaveLength(2);
  });
  it('Q22512 / Q22513: มหาพฤกษาเลือดมังกร สปิริตที่กำลังต่อสู้ BP+2000 · Lv2 สองใบ [ปรสิต] ชนะการเทียบ BP = ไลฟ์คู่แข่ง 1 เม็ดไปรีเสิร์ฟ (ครั้งเดียว)', () => {
    const TREE = no('มหาพฤกษาเลือดมังกร');
    const s = setup();
    put(s, 'p1', TREE, 3);
    put(s, 'p1', TREE, 3);
    const a = put(s, 'p1', no('แมลงชาด เบนิคามิคิรัน'), 1); // [ปรสิต] BP 5000
    const b = put(s, 'p2', DARIU, 1);
    const life = s.players.p2.life.length;
    let x = settle(attack(toAttack(s), a));
    expect(bpOf(x, a)).toBe(9000);
    x = finish(x, b);
    expect(x.players.p2.life).toHaveLength(life - 1);
  });
  it('Q25186: เวโลติคัลวินด์ [กรงเล็บวิหค] ที่ไม่ได้รวมร่าง BP+5000 ถูกทำลายโดยคู่แข่ง = กลับขึ้นมือ · ไบน์ดิ้งเว็บ คู่แข่งเสื่อมสภาพ 2 ตัว + Rush', () => {
    const s = setup();
    const bird = put(s, 'p1', no('คุโรทาเนะฮอว์ก'), 1);
    const m = card(s, 'p1', no('เวโลติคัลวินด์'), 'hand');
    const b = put(s, 'p2', BIG, 1);
    let x = toP1Flash(settle(blockWith(settle(attack(toAttack(s), bird)), b)));
    x = settle(flashMagic(x, m), [bird]);
    expect(bpOf(x, bird)).toBe(8000);
    x = finish(x);
    expect(x.players.p1.hand).toContain(bird);
    const z = setup();
    put(z, 'p1', DARIU, 1);
    put(z, 'p1', GEM.blue, 1);
    const a = put(z, 'p1', DARIU, 1);
    const w = card(z, 'p1', no('ไบน์ดิ้งเว็บ'), 'hand');
    const nx = card(z, 'p1', NEXUS, 'trashCards');
    const o = [put(z, 'p2', DARIU, 1), put(z, 'p2', DARIU, 1)];
    const en = put(z, 'p2', NEXUS2, 0);
    const y = settle(flashMagic(toP1Flash(settle(attack(toAttack(z), a))), w));
    expect(o.map((id) => y.cards[id]!.state)).toEqual(['exhausted', 'exhausted']);
    expect(y.players.p2.field).not.toContain(en);
    expect(y.players.p1.hand).toContain(nx);
  });
  it('Q4302 / Q4303 / Q4304: ควากะ-ลาบนา Lv2 โจมตี คู่แข่งสั่งใช้เบิร์สไม่ได้ + Rush เจ็มแดง จั่ว 1 + Rush เจ็มฟ้า เสื่อมสภาพเน็กซัสเพื่อฟื้นสภาพ เทิร์นละ 1 ครั้ง', () => {
    const s = setup();
    put(s, 'p1', DARIU, 1);
    put(s, 'p1', GEM.blue, 1);
    const n = put(s, 'p1', NEXUS2, 0);
    put(s, 'p1', NEXUS2, 0);
    const a = put(s, 'p1', no('เทพพฤกษาทมิฬ ควากะ-ลาบนา'), 3);
    const hand = s.players.p1.hand.length;
    let x = settle(option(attack(toAttack(s), a), 'เสื่อมสภาพเน็กซัสเรา 1 ใบ'), [n]);
    expect(burstBlocked(x, db, 'p2', burstOf('red'))).toBe(true);
    expect(x.players.p1.hand).toHaveLength(hand + 1);
    expect(x.cards[a]!.state).toBe('refresh');
    x = attack(finish(x), a);
    expect(x.choice).toBeNull();
    expect(x.cards[a]!.state).toBe('exhausted');
  });
});

describe('BS33 ขาว', () => {
  it('Charge ฟื้นสภาพ: พราวด์-ฟัลคอน (Lv3) + เกโบลก์ (Lv2) + เจเนชีลด์ ซ้อนกัน · ลิเธียคิริน Lv2 สปิริตสีม่วงที่มี Rush ได้รับ Heavy Shield: แดง/เขียว', () => {
    const s = setup();
    const src = put(s, 'p1', no('พราวด์-ฟัลคอน'), 5);
    put(s, 'p1', no('จักรกลเทพ เกโบลก์'), 2);
    put(s, 'p1', no('จักรกลราชองครักษ์ เจเนชีลด์'), 1);
    const e = [0, 1, 2, 3, 4].map(() => put(s, 'p1', DARIU, 1, 'exhausted'));
    const x = effect(s, 'p1', src, [{ do: 'refreshChosenAlly', filter: { types: ['spirit', 'brave'] } }]);
    expect(e.filter((id) => x.cards[id]!.state === 'refresh')).toHaveLength(4);
    const z = setup();
    put(z, 'p1', no('ลิเธียคิริน'), 3);
    const rusher = put(z, 'p1', no('ไวโบน'), 1); // ม่วง มี Rush
    const plainP = put(z, 'p1', GEM.purple, 1);
    const red = put(z, 'p2', DARIU, 1);
    expect([effectBlocked(z, db, red, rusher), effectBlocked(z, db, red, plainP)]).toEqual([true, false]);
  });
  it('Q4254 / Q4257 / Q4258: แอสเทริโอ ฟื้นสภาพ [วิญญาณดวงดาว] เมื่อคู่แข่งโจมตี · ดีอารีน สปิริตสีขาวป้องกัน BP+3000 · Lv3 สปิริตที่ไม่ได้รวมร่างของคู่แข่งต้องโจมตีถ้าทำได้', () => {
    const s = setupP2();
    const dog = put(s, 'p1', no('จักรกลสุนัขล่าเนื้อ แอสเทริโอ-เวเนราหมายเลข 9'), 1, 'exhausted');
    const atk = put(s, 'p2', DARIU, 1);
    let x = p2Attack(s, atk);
    expect(x.cards[dog]!.state).toBe('refresh');
    x = settle(p1Block(x, dog));
    expect(bpOf(x, dog)).toBe(2000);
    const z = setupP2();
    const dia = put(z, 'p1', no('เทพจักรกลเนตรสวรรค์ ดีอารีน'), 4);
    const w1 = put(z, 'p1', no('เนก้า-แคงการู'), 1);
    const lone = put(z, 'p2', DARIU, 1);
    const bravedOne = put(z, 'p2', BIG, 1);
    brave(z, bravedOne, BRAVE);
    let y = act(z, { type: 'endMain', player: 'p2' });
    expect(forcedAttackers(y, db, 'p2')).toEqual([lone]);
    expect(applyAction(y, { type: 'endAttackStep', player: 'p2' }, db).ok).toBe(false);
    y = settle(act(y, { type: 'declareAttack', player: 'p2', attackerId: lone }));
    y = settle(p1Block(y, w1));
    // เนก้า-แคงการู 5000 + ป้องกัน 5000 + ดีอารีน 3000
    expect(bpOf(y, w1)).toBe(13000);
    y = finish(y);
    expect(applyAction(y, { type: 'endAttackStep', player: 'p2' }, db).ok).toBe(true);
    void dia;
  });
  it('มัคฮา ป้องกันได้แม้เสื่อมสภาพในแอทแท็คสเต็ปของคู่แข่ง · เจเนชีลด์ Lv2 ป้องกันแล้วชนะ = นำสปิริตคู่แข่งกลับขึ้นมือ', () => {
    const s = setupP2();
    const m = put(s, 'p1', no('เทพีสีชาด มัคฮา'), 1, 'exhausted');
    const j = put(s, 'p1', no('จักรกลราชองครักษ์ เจเนชีลด์'), 2);
    const atk = put(s, 'p2', DARIU, 1);
    const other = put(s, 'p2', BIG, 1);
    let x = p2Attack(s, atk);
    expect(blockersFor(x, db, 'p1')).toEqual(expect.arrayContaining([m, j]));
    x = finish(p1Block(x, j), undefined, [other]);
    expect(x.players.p2.field).not.toContain(atk);
    expect(x.players.p2.hand).toContain(other);
  });
  it('Q4260 / Q4261 / Q4262: แซมเบอร์-คอง Lv2 โจมตี นำเน็กซัสกลับขึ้นมือ + Rush เจ็มเขียว/ฟ้า · Lv3 ขณะรวมร่าง แอทแท็คสเต็ปของคู่แข่ง สปิริตรวมร่างของเราชนะ = ไลฟ์คู่แข่ง 1 เม็ดไปรีเสิร์ฟ', () => {
    const ZAN = no('สิบปรมาจารย์ดาบ แซมเบอร์-คอง');
    const s = setup();
    put(s, 'p1', GEM.green, 1);
    put(s, 'p1', GEM.blue, 1);
    const mine = put(s, 'p1', NEXUS2, 0);
    const a = put(s, 'p1', ZAN, 2);
    const en = put(s, 'p2', NEXUS, 0);
    const o = put(s, 'p2', DARIU, 1);
    const x = settle(attack(toAttack(s), a), [o, mine]);
    expect(x.players.p2.hand).toContain(en);
    expect([x.cards[o]!.state, x.cards[a]!.state, x.cards[mine]!.state]).toEqual(['exhausted', 'refresh', 'exhausted']);
    const z = setupP2();
    const blocker = put(z, 'p1', ZAN, 4);
    brave(z, blocker, BRAVE);
    const atk = put(z, 'p2', DARIU, 1);
    const life = z.players.p2.life.length;
    const y = finish(p1Block(p2Attack(z, atk), blocker));
    expect(y.players.p2.field).not.toContain(atk);
    expect(y.players.p2.life).toHaveLength(life - 1);
  });
  it('ไพโอเนียร์-V รวมร่างได้เฉพาะสปิริตที่มีเจ็มขาว + ป้องกัน BP+3000 · Q20292 ครอส-บองโก ป้องกัน คอร์วอยด์ 1 เม็ด ผู้รวมร่างมีเจ็มม่วง = ส่งคอร์บนฟิลด์คู่แข่ง', () => {
    const PIO = no('จักรกลดาวเทียม ไพโอเนียร์-V');
    const s = setupP2();
    const white = put(s, 'p1', GEM.white, 1);
    const red = put(s, 'p1', DARIU, 1);
    expect([braveFits(db.get(PIO), db.get(GEM.white), { state: s, db, hostId: white }), braveFits(db.get(PIO), db.get(DARIU), { state: s, db, hostId: red })]).toEqual([true, false]);
    const run = (hostNo: string) => {
      const z = setupP2();
      const host = put(z, 'p1', hostNo, 1);
      brave(z, host, no('สมิงหน้าไม้ ครอส-บองโก'));
      const atk = put(z, 'p2', BIG, 3);
      const x = settle(p1Block(p2Attack(z, atk), host), [atk]);
      return [x.cards[host]!.cores.length, x.cards[atk]!.cores.length];
    };
    expect(run(no('เนก้า-แคงการู'))).toEqual([2, 3]);
    expect(run(no('ผู้ใช้ดาบมรณะ ดูราโบน'))).toEqual([2, 2]);
  });
  it('Q22516: นครเรือบรรทุกฟีอานา แอทแท็คสเต็ปของคู่แข่ง สปิริตสีขาว BP+3000 · Lv2 [อาวุธ] ชนะการเทียบ BP = ไลฟ์คู่แข่ง 1 เม็ด (สองใบก็ครั้งเดียว)', () => {
    const CITY = no('นครเรือบรรทุกฟีอานา');
    const s = setupP2();
    put(s, 'p1', CITY, 2);
    put(s, 'p1', CITY, 2);
    const w = put(s, 'p1', no('จักรกลเทพ เกโบลก์'), 1); // [อาวุธ] BP 3000
    const atk = put(s, 'p2', DARIU, 1);
    const life = s.players.p2.life.length;
    let x = p2Attack(s, atk);
    expect(bpOf(x, w)).toBe(9000);
    x = finish(p1Block(x, w));
    expect(x.players.p2.field).not.toContain(atk);
    expect(x.players.p2.life).toHaveLength(life - 1);
  });
  it('Q25190 / Q25191: ไวท์เอาต์ นำเน็กซัสคู่แข่งทั้งหมดกลับขึ้นมือ + Rush เจ็มฟ้า คู่แข่งสั่งใช้เบิร์ส "หลังจากเราเสียไลฟ์" ไม่ได้ในเทิร์นนี้ · อีเทอร์นัลดีเฟนส์', () => {
    const s = setup();
    put(s, 'p1', GEM.blue, 1);
    const m = card(s, 'p1', no('ไวท์เอาต์'), 'hand');
    const n = put(s, 'p2', NEXUS, 0);
    const x = settle(mainMagic(s, m));
    expect(x.players.p2.hand).toContain(n);
    const lifeBurst = db.all().find((c) => c.abilities.some((a) => a.kind === 'burst' && a.on === 'afterLifeLost'))!;
    const otherBurst = db.all().find((c) => c.abilities.some((a) => a.kind === 'burst' && a.on === 'afterAllyDestroyedByOpponent'))!;
    expect([burstBlocked(x, db, 'p2', lifeBurst), burstBlocked(x, db, 'p2', otherBurst)]).toEqual([true, false]);
    const z = setupP2();
    const e = put(z, 'p1', DARIU, 1, 'exhausted');
    const d = card(z, 'p1', no('อีเทอร์นัลดีเฟนส์'), 'hand');
    const atk = put(z, 'p2', DARIU, 1);
    let y = toP1Flash(p2Attack(z, atk));
    expect(blockersFor(y, db, 'p1')).toEqual([]);
    y = settle(flashMagic(y, d), [e]);
    expect(blockersFor(y, db, 'p1')).toEqual([e]);
  });
  it('Q4307 / Q4308: คูเกล-ฮอร์น สปิริตที่มี Charge ของเราไม่รับผลเอฟเฟกต์สปิริตของคู่แข่ง (ตัวเองเฉพาะ Lv2 ขึ้นไป) · Lv3 ส่งคอร์ 2 เม็ดลงแทรช เมจิคของคู่แข่งไร้ผล', () => {
    const KUG = no('เทพจักรกลหอกแสง คูเกล-ฮอร์น');
    const s = setup();
    const k1 = put(s, 'p1', KUG, 1);
    const k2 = put(s, 'p1', KUG, 2);
    const ch = put(s, 'p1', CHARGER, 1);
    const plainW = put(s, 'p1', GEM.white, 1);
    const sp = put(s, 'p2', DARIU, 1);
    expect([k1, k2, ch, plainW].map((id) => effectBlocked(s, db, sp, id))).toEqual([false, true, true, false]);
    // Lv3: คู่แข่งใช้เมจิคในเทิร์นของคู่แข่ง
    const z = setupP2();
    const k = put(z, 'p1', KUG, 4);
    const victim = put(z, 'p1', DARIU, 1);
    const fire = card(z, 'p2', no('ไชนิ่งเฟลม'), 'hand');
    const atk = put(z, 'p2', BIG, 1);
    let y = p2Attack(z, atk);
    while (y.battle?.flash && y.battle.flash.priority !== 'p2') y = act(y, { type: 'passFlash', player: y.battle.flash.priority });
    y = settle(flashMagic(y, fire, 'p2'), [victim]);
    expect(y.cards[k]!.cores).toHaveLength(2);
    expect(y.players.p1.field).toContain(victim);
  });
});

describe('BS33 เหลือง', () => {
  it('Q4265: นางฟ้าริเซล โจมตีไม่ได้ · Lv2 แอทแท็คสเต็ป [วิญญาณเทพ] BP+2000 (รวมตัวเอง) · Q4269 แอดเพนตัน & ชาร์ล BP0 ตัวแรกของเทิร์น จั่ว 1', () => {
    const s = setup();
    const r = put(s, 'p1', no('นางฟ้าริเซล'), 3);
    const bp = bpOf(s, r);
    const x = toAttack(s);
    expect(canAttackWith(x, db, r)).toBe(false);
    expect(bpOf(x, r) - bp).toBe(2000);
    const z = setup();
    put(z, 'p1', no('แอดเพนตัน & ชาร์ล'), 1);
    const a = put(z, 'p1', no('นางฟ้าแห่งความงาม คัฟโอเปีย'), 1);
    const t1 = put(z, 'p2', DARIU, 1);
    const hand = z.players.p1.hand.length;
    let y = settle(attack(toAttack(z), a), [t1]);
    expect(bpOf(y, t1)).toBe(0);
    expect(y.players.p1.hand).toHaveLength(hand + 1);
    y = effect(y, 'p1', a, [{ do: 'debuffChosenOpponent', amount: 3000, filter: { types: ['spirit', 'brave'] } }], [t1]);
    expect(y.players.p1.hand).toHaveLength(hand + 1);
  });
  it('แอดเพนตัน & ชาร์ล Lv2 แอทแท็คสเต็ปของคู่แข่ง สปิริตของคู่แข่งฟื้นสภาพไม่ได้ · Q4275 คัฟโอเปีย Lv2 [วิญญาณดวงดาว] ไม่ถูกป้องกันโดยสปิริต BP0', () => {
    const s = setupP2();
    put(s, 'p1', no('แอดเพนตัน & ชาร์ล'), 3);
    const atk = put(s, 'p2', DARIU, 1);
    const ex = put(s, 'p2', DARIU, 1, 'exhausted');
    let x = p2Attack(s, atk);
    x = effect(x, 'p2', atk, [{ do: 'refreshChosenAlly', filter: { types: ['spirit', 'brave'] } }], [ex]);
    expect(x.cards[ex]!.state).toBe('exhausted');
    const z = setup();
    const c = put(z, 'p1', no('นางฟ้าแห่งความงาม คัฟโอเปีย'), 3);
    const t = put(z, 'p2', DARIU, 1);
    const big = put(z, 'p2', BIG, 1);
    const y = settle(attack(toAttack(z), c), [t]);
    expect(bpOf(y, t)).toBe(0);
    expect(blockersFor(y, db, 'p2')).toEqual([big]);
  });
  it('นรสิงห์ ไม่ถูกป้องกันโดย Lv1 + ขณะรวมร่าง นำการ์ดสปิริตคอสต์ 2 ในแทรชขึ้นมือ + Rush เจ็มเขียว · ดาร์ก-ไอเบอริกซ์ Lv2 ไม่ถูกป้องกันโดย Lv1/Lv2', () => {
    const s = setup();
    put(s, 'p1', GEM.green, 1);
    const a = put(s, 'p1', no('สิบปรมาจารย์ดาบ นรสิงห์'), 2);
    brave(s, a, BRAVE);
    const c2 = card(s, 'p1', no('คาเมะเมลอนปัง'), 'trashCards'); // คอสต์ 2
    const c1 = card(s, 'p1', DARIU, 'trashCards');
    const lv1 = put(s, 'p2', DARIU, 1);
    const lv2 = put(s, 'p2', DARIU, 3);
    const x = settle(attack(toAttack(s), a), [lv1]);
    expect([x.players.p1.hand.includes(c2), x.players.p1.trashCards.includes(c1)]).toEqual([true, true]);
    expect(x.cards[lv1]!.state).toBe('exhausted');
    expect(blockersFor(x, db, 'p2')).toEqual([lv2]);
    const z = setup();
    const ib = put(z, 'p1', no('ดาร์ก-ไอเบอริกซ์'), 2);
    put(z, 'p2', DARIU, 1);
    put(z, 'p2', DARIU, 3);
    const lv3 = put(z, 'p2', DARIU, 5);
    expect(blockersFor(settle(attack(toAttack(z), ib)), db, 'p2')).toEqual([lv3]);
  });
  it('Q4273: โทโคสึ ป้องกัน นำเมจิคสีเหลืองในแทรชขึ้นมือ + Rush เจ็มเขียว คอร์วอยด์ + Rush เจ็มขาว นำ BP ไม่เกิน 4000 กลับขึ้นมือ', () => {
    const s = setupP2();
    put(s, 'p1', GEM.green, 1);
    put(s, 'p1', GEM.white, 1);
    const t = put(s, 'p1', no('สัตว์ร้าย โทโคสึ'), 1);
    const ym = card(s, 'p1', no('สตีลฮาร์ต'), 'trashCards');
    const atk = put(s, 'p2', BIG, 1);
    const small = put(s, 'p2', DARIU, 1);
    const x = settle(p1Block(p2Attack(s, atk), t), [small]);
    expect(x.players.p1.hand).toContain(ym);
    expect(x.cards[t]!.cores).toHaveLength(2);
    expect(x.players.p2.hand).toContain(small);
  });
  it('Q20293 / Q20295 / Q20297: กุรุมิแพนด้า ผู้รวมร่างถูกทำลายโดยคู่แข่ง ไลฟ์ +1 · บุริกิไทเกอร์ สถานะสปิริตมีเจ็มเหลือง + [รวมร่าง] Holy Life ซ้อนกับของผู้รวมร่าง', () => {
    const s = setup();
    const host = put(s, 'p1', BIG, 1);
    brave(s, host, no('กุรุมิแพนด้า'));
    const src = put(s, 'p2', DARIU, 1);
    const life = s.players.p1.life.length;
    expect(effect(s, 'p2', src, DESTROY_ONE, [host]).players.p1.life).toHaveLength(life + 1);
    const z = setup();
    put(z, 'p1', no('บุริกิไทเกอร์'), 1);
    expect(fieldSymbols(z, db, 'p1').yellow ?? 0).toBe(1);
    const w = setup();
    const h2 = put(w, 'p1', no('กาโตเบลปัส'), 1); // Holy Life ของตัวเอง
    brave(w, h2, no('บุริกิไทเกอร์'));
    const l2 = w.players.p1.life.length;
    expect(finish(attack(toAttack(w), h2)).players.p1.life).toHaveLength(l2 + 2);
  });
  it('Q22518 / Q22519: อาศรมสี่เมฆา สตาร์ทสเต็ป ทิ้งการ์ดสปิริต [สัตว์มายา]/[วิญญาณดวงดาว] = คอร์วอยด์ 1 เม็ด (สองใบก็ครั้งเดียว) · Lv2 อัญเชิญการ์ดสปิริตคอสต์ 7+ เจ็มเหลือง 3 เม็ด', () => {
    const HUT = no('อาศรมสี่เมฆา');
    const s = setup();
    put(s, 'p1', HUT, 1);
    const big = db.get(no('เทพสมิงแผ่นดิน บีฮีมอธ')); // คอสต์ 8 ลดคอสต์เหลือง 5
    const small = db.get(no('สัตว์ร้าย โทโคสึ')); // คอสต์ 6 ลดคอสต์เหลือง 3
    expect(payableCost(s, db, 'p1', big)).toBe(5);
    expect(payableCost(s, db, 'p1', small)).toBe(5);
    // สตาร์ทสเต็ปของเรา (เทิร์นถัดไปของ p1)
    const z = setupP2();
    put(z, 'p1', HUT, 0);
    put(z, 'p1', HUT, 0);
    const food = card(z, 'p1', no('โวเดียนอย'), 'hand');
    card(z, 'p1', no('โวเดียนอย'), 'hand');
    let y = act(z, { type: 'endMain', player: 'p2' });
    y = act(y, { type: 'endAttackStep', player: 'p2' });
    for (let i = 0; i < 6 && y.turnPlayer !== 'p1'; i++) y = settle(y);
    const reserveBefore = z.players.p1.reserve.length;
    y = settle(y, [food]);
    expect(y.turnPlayer).toBe('p1');
    expect(y.players.p1.trashCards.filter((id) => y.cards[id]!.cardNo === no('โวเดียนอย'))).toHaveLength(1);
    expect(y.players.p1.reserve.length).toBeGreaterThanOrEqual(reserveBefore + 2);
  });
  it('Q25194 / Q25195: เซอร์ไพรส์สแลป ทำลายผู้โจมตีที่ฟื้นสภาพ + Rush · Q25197 ไลฟ์ดรีม สปิริตสีเหลืองโจมตี นำคอร์ไลฟ์มาวาง = ไม่ถูกป้องกัน', () => {
    const s = setupP2();
    put(s, 'p1', GEM.green, 1);
    const m = card(s, 'p1', no('เซอร์ไพรส์สแลป'), 'hand');
    const atk = put(s, 'p2', DARIU, 1);
    const c3 = [put(s, 'p2', B4000, 1), put(s, 'p2', B4000, 1)];
    let x = toP1Flash(p2Attack(s, atk));
    // ผู้โจมตีเสื่อมสภาพอยู่ = ทำลายไม่ได้ · Rush เจ็มเขียว เสื่อมสภาพคอสต์ 3 สองตัว
    x = settle(flashMagic(x, m));
    expect(x.players.p2.field).toContain(atk);
    expect(c3.map((id) => x.cards[id]!.state)).toEqual(['exhausted', 'exhausted']);
    const z = setup();
    const y1 = put(z, 'p1', GEM.yellow, 1);
    const d = card(z, 'p1', no('ไลฟ์ดรีม'), 'hand');
    put(z, 'p2', BIG, 1);
    const life = z.players.p1.life.length;
    let y = settle(mainMagic(z, d));
    y = settle(option(attack(toAttack(y), y1), 'นำคอร์ไลฟ์เรา 1 เม็ด'));
    expect(y.players.p1.life).toHaveLength(life - 1);
    expect(y.cards[y1]!.cores).toHaveLength(2);
    expect(blockersFor(y, db, 'p2')).toEqual([]);
  });
  it('Q4311: บีฮีมอธ แอทแท็คสเต็ปของเรา สปิริตของคู่แข่งถือว่าเป็น Lv1 · Lv2 ไม่ถูกป้องกันโดยสปิริตที่มีคอร์ 1 เม็ด + Rush เจ็มเขียว เสื่อมสภาพคอสต์ไม่เกิน 4 ทั้งหมด', () => {
    const s = setup();
    put(s, 'p1', GEM.green, 1);
    const b = put(s, 'p1', no('เทพสมิงแผ่นดิน บีฮีมอธ'), 3);
    const lv3 = put(s, 'p2', DARIU, 5);
    const one = put(s, 'p2', BIG, 1);
    const two = put(s, 'p2', BIG, 2);
    expect(cardLevel(s, db, lv3)).toBe(3);
    let x = toAttack(s);
    expect(cardLevel(x, db, lv3)).toBe(1);
    x = settle(attack(x, b));
    expect(x.cards[lv3]!.state).toBe('exhausted');
    expect(blockersFor(x, db, 'p2')).toEqual([two]);
    void one;
  });
});

describe('BS33 ฟ้า', () => {
  it('ยานะคุราเก แอทแท็คสเต็ปของคู่แข่ง สปิริตคอสต์ 0 ของคู่แข่งโจมตีไม่ได้ · Q4276 อดอลฟัส [วิญญาณนักรบ] โจมตี BP+2000 ทิ้งเด็ค 1 ใบ', () => {
    const s = setupP2();
    put(s, 'p1', no('ยานะคุราเก'), 1);
    const zero = put(s, 'p2', no('มาร์ชบิล'), 1);
    const one = put(s, 'p2', DARIU, 1);
    const x = act(s, { type: 'endMain', player: 'p2' });
    expect([canAttackWith(x, db, zero), canAttackWith(x, db, one)]).toEqual([false, true]);
    const z = setup();
    const a = put(z, 'p1', no('ยักษ์จอมพลัง อดอลฟัส'), 1);
    const deck = z.players.p2.deck.length;
    const y = settle(attack(toAttack(z), a));
    expect(bpOf(y, a)).toBe(4000);
    expect(y.players.p2.deck).toHaveLength(deck - 1);
  });
  it('Q4278: ริวกูอุชิ ในการต่อสู้นี้ สปิริตของคู่แข่งฟื้นสภาพไม่ได้ + Rush เจ็มม่วง · Q4280 เกล-โกรอส ทำลายคอสต์ 3 พอดี + Rush สองสี · Q4281 ดาร์ก-สควาโล Lv2 เป็นสีแดงด้วย', () => {
    const s = setup();
    put(s, 'p1', GEM.purple, 1);
    const a = put(s, 'p1', no('ริวกูอุชิ'), 1);
    const ex = put(s, 'p2', BIG, 3, 'exhausted');
    let x = settle(attack(toAttack(s), a), [ex]);
    expect(x.cards[ex]!.cores).toHaveLength(2);
    x = effect(x, 'p2', ex, [{ do: 'refreshChosenAlly', filter: { types: ['spirit', 'brave'] } }], [ex]);
    expect(x.cards[ex]!.state).toBe('exhausted');
    const z = setup();
    put(z, 'p1', DARIU, 1);
    put(z, 'p1', GEM.purple, 1);
    const h = card(z, 'p1', no('เกล-โกรอส'), 'hand');
    const c3 = put(z, 'p2', B4000, 1);
    const c1 = put(z, 'p2', DARIU, 1);
    const n = put(z, 'p2', NEXUS, 0);
    const hand = z.players.p1.hand.length;
    const y = settle(summon(z, h));
    expect([y.players.p2.field.includes(c3), y.players.p2.field.includes(c1), y.players.p2.field.includes(n)]).toEqual([false, true, false]);
    expect(y.players.p1.hand).toHaveLength(hand - 1 + 1);
    const w = setup();
    const sq = put(w, 'p1', no('ดาร์ก-สควาโล'), 1);
    expect(cardColors(w, db, sq)).toEqual(['blue']);
    w.cards[sq]!.cores.push(...w.players.p1.reserve.splice(0, 3));
    expect([...cardColors(w, db, sq)].sort()).toEqual(['blue', 'red']);
  });
  it('Q4286: บูลด์-ไซนอส เบิร์สของคู่แข่งถูกสั่งใช้ ทำลาย [ร่างประกอบ] ของเรา 1 ตัว = เบิร์สนั้นไร้ผลและถูกทิ้ง · ขณะรวมร่าง BP+2000 ต่อ [ร่างประกอบ]', () => {
    const BUL = no('สิบปรมาจารย์ดาบ บูลด์-ไซนอส');
    const s = setup();
    const b = put(s, 'p1', BUL, 3);
    brave(s, b, BRAVE);
    const chim = put(s, 'p1', no('ยานะคุราเก'), 1);
    const before = bpOf(s, b);
    let x = settle(attack(toAttack(s), b));
    expect(bpOf(x, b) - before).toBe(2000);
    // เบิร์ส "หลังจากเราเสียไลฟ์" ของ p2
    const lifeBurst = db.all().find((c) => c.type === 'magic' && c.abilities.some((a) => a.kind === 'burst' && a.on === 'afterLifeLost'))!;
    const bid = card(x, 'p2', lifeBurst.cardNo, 'hand');
    x.players.p2.hand.pop();
    x.players.p2.burst = bid;
    const y = finish(x, undefined, [chim]);
    expect(y.players.p2.burst ?? null).toBeNull();
    expect(y.players.p2.trashCards).toContain(bid);
    expect(y.players.p1.field).not.toContain(chim);
  });
  it('Q4289: ยาชิกานิด อัญเชิญ ทำลาย [วิญญาณเทพ] + Rush เจ็มม่วง ทำลาย [วิญญาณดวงดาว] · Lv2 Charge ของสปิริตคู่แข่งไม่ทำงาน', () => {
    const YASHI = no('ผู้กลืนดารา ยาชิกานิด');
    const s = setup();
    put(s, 'p1', GEM.purple, 1);
    const h = card(s, 'p1', YASHI, 'hand');
    const divine = put(s, 'p2', no('นางฟ้าริเซล'), 1);
    const star = put(s, 'p2', no('วูล์ฟดราก้อน'), 1);
    const x = settle(summon(s, h));
    expect([x.players.p2.field.includes(divine), x.players.p2.field.includes(star)]).toEqual([false, false]);
    const run = (withYashi: boolean) => {
      const z = setup();
      if (withYashi) put(z, 'p1', YASHI, 4);
      const t = put(z, 'p1', B5000, 1);
      const src = put(z, 'p2', no('วูล์ฟดราก้อน'), 1); // Charge +1000
      const y = effect(z, 'p2', src, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit', 'brave'], maxBp: 4000 } }], [t]);
      return y.players.p1.field.includes(t);
    };
    expect([run(false), run(true)]).toEqual([false, true]);
  });
  it('Q4290 / Q4291: เฮราคลัส มือคู่แข่งเพิ่มด้วยเอฟเฟกต์ของคู่แข่ง ทิ้งเด็คเท่าจำนวนที่เพิ่ม · Lv2 [วิญญาณดวงดาว] โจมตีลดไลฟ์ ทิ้งเด็คเท่าคอสต์', () => {
    const HERA = no('ยักษ์วีรบุรุษ เฮราคลัส');
    const s = setupP2();
    put(s, 'p1', HERA, 1);
    const src = put(s, 'p2', DARIU, 1);
    const deck = s.players.p2.deck.length;
    const x = effect(s, 'p2', src, [{ do: 'draw', count: 3 }]);
    expect(x.players.p2.deck).toHaveLength(deck - 6);
    const z = setup();
    const hera = put(z, 'p1', HERA, 3);
    const d2 = z.players.p2.deck.length;
    const y = finish(attack(toAttack(z), hera));
    expect(y.players.p2.deck).toHaveLength(d2 - 6);
  });
  it('Q20299: ไดฟ์-อาร์มส์ สถานะสปิริตมีเจ็มฟ้า + [รวมร่าง] โจมตี นำการ์ดเน็กซัสในแทรชขึ้นมือ · ลาบริส อัญเชิญ นำการ์ดเน็กซัสสีขาว/ฟ้าในแทรชทั้งหมดขึ้นมือ', () => {
    const s = setup();
    put(s, 'p1', no('ไดฟ์-อาร์มส์'), 1);
    expect(fieldSymbols(s, db, 'p1').blue ?? 0).toBe(1);
    const z = setup();
    const host = put(z, 'p1', GEM.blue, 1);
    brave(z, host, no('ไดฟ์-อาร์มส์'));
    const nx = card(z, 'p1', NEXUS, 'trashCards');
    expect(settle(attack(toAttack(z), host)).players.p1.hand).toContain(nx);
    const w = setup();
    const lab = card(w, 'p1', no('มังกรทะเลลึก ลาบริส'), 'hand');
    const blueN = card(w, 'p1', no('ทะเลป่าปะการัง'), 'trashCards');
    const whiteN = card(w, 'p1', no('นครเรือบรรทุกฟีอานา'), 'trashCards');
    const redN = card(w, 'p1', NEXUS, 'trashCards');
    const x = settle(summon(w, lab));
    expect([blueN, whiteN, redN].map((id) => x.players.p1.hand.includes(id))).toEqual([true, true, false]);
  });
  it('Q22522: ทะเลป่าปะการัง สปิริตสีฟ้าที่มี Rush โจมตี จั่ว 1 ทิ้ง 1 · Lv2 เริ่มแอทแท็คสเต็ป ส่งคอร์ไลฟ์เรา 1 เม็ดไปรีเสิร์ฟ = ผู้เล่นทุกคนสั่งใช้เบิร์สไม่ได้ในเทิร์นนี้', () => {
    const SEA = no('ทะเลป่าปะการัง');
    const s = setup();
    put(s, 'p1', SEA, 2);
    const a = put(s, 'p1', no('ริวกูอุชิ'), 1);
    const life = s.players.p1.life.length;
    const reserve = s.players.p1.reserve.length;
    let x = act(s, { type: 'endMain', player: 'p1' });
    x = settle(option(x, 'ส่งคอร์จากไลฟ์เรา 1 เม็ด'));
    expect([x.players.p1.life.length, x.players.p1.reserve.length]).toEqual([life - 1, reserve + 1]);
    expect([burstBlocked(x, db, 'p1', burstOf('red')), burstBlocked(x, db, 'p2', burstOf('red'))]).toEqual([true, true]);
    const deck = x.players.p1.deck.length;
    const trash = x.players.p1.trashCards.length;
    x = settle(option(attack(x, a), 'จั่วการ์ด 1 ใบ'));
    expect([x.players.p1.deck.length, x.players.p1.trashCards.length]).toEqual([deck - 1, trash + 1]);
  });
  it('Q25199 / Q25202: แซฟไฟร์อีโรด ทำลายสปิริตคอสต์ไม่เกินจำนวนเน็กซัสของเรา · เรจิ้งซี สปิริตเรา 1 ตัวเป็น Lv สูงสุด + Rush เจ็มแดง/ม่วง จั่วสีละ 1', () => {
    const run = (nexus: number) => {
      const s = setup();
      for (let i = 0; i < nexus; i++) put(s, 'p1', NEXUS2, 0);
      const a = put(s, 'p1', DARIU, 1);
      const m = card(s, 'p1', no('แซฟไฟร์อีโรด'), 'hand');
      const c0 = put(s, 'p2', no('มาร์ชบิล'), 1);
      const c1 = put(s, 'p2', DARIU, 1);
      const x = settle(flashMagic(toP1Flash(settle(attack(toAttack(s), a))), m), [c1]);
      return [x.players.p2.field.includes(c0), x.players.p2.field.includes(c1)];
    };
    expect(run(0)).toEqual([false, true]);
    expect(run(1)).toEqual([true, false]);
    const z = setup();
    const red = put(z, 'p1', DARIU, 1);
    put(z, 'p1', GEM.purple, 1);
    const r = card(z, 'p1', no('เรจิ้งซี'), 'hand');
    const hand = z.players.p1.hand.length;
    const y = settle(mainMagic(z, r), [red]);
    expect(cardLevel(y, db, red)).toBe(3);
    expect(y.players.p1.hand).toHaveLength(hand - 1 + 2);
  });
  it('Q4314 / Q4315: ดิสต์-ลักเซียน โจมตี ทำลายคอสต์ไม่เกิน 5 + Rush เจ็มแดง ทำลายตัวที่มี Charge + Rush เจ็มม่วง · Lv2 เงื่อนไขรวมร่างของเบรฟคู่แข่งเป็นคอสต์ 7+ (ตัวที่ไม่ผ่านถูกแยก)', () => {
    const DIST = no('เทพทะเลต่างภพ ดิสต์-ลักเซียน');
    const s = setup();
    put(s, 'p1', DARIU, 1);
    put(s, 'p1', GEM.purple, 1);
    const a = put(s, 'p1', DIST, 1);
    const c5 = put(s, 'p2', no('ผู้ใช้ดาบมรณะ ดูราโบน'), 1);
    const ch = put(s, 'p2', B5000, 1); // เนบิวลา ดราก้อน มี Charge คอสต์ 6
    const exBraved = put(s, 'p2', BIG, 1, 'exhausted');
    brave(s, exBraved, BRAVE);
    const x = settle(attack(toAttack(s), a), [c5, ch, exBraved]);
    expect([c5, ch, exBraved].map((id) => x.players.p2.field.includes(id))).toEqual([false, false, false]);
    // Lv2: เบรฟของคู่แข่งบนตัวคอสต์ 6 ถูกแยก · ตัวคอสต์ 7 รวมร่างได้
    const z = setup();
    const host6 = put(z, 'p2', BIG, 1);
    const br = brave(z, host6, BRAVE);
    const host7 = put(z, 'p2', no('จักรพรรดิมังกรมายา ซิลันต์'), 1);
    const h = card(z, 'p1', DIST, 'hand');
    expect(braveFits(db.get(BRAVE), db.get(BIG), { state: z, db, hostId: host6 })).toBe(true);
    const y = settle(summon(z, h, { place: 2 }));
    expect(cardLevel(y, db, h)).toBe(2);
    expect(y.cards[host6]!.braves).toEqual([]);
    expect([braveFits(db.get(BRAVE), db.get(BIG), { state: y, db, hostId: host6 }), braveFits(db.get(BRAVE), db.get(y.cards[host7]!.cardNo), { state: y, db, hostId: host7 })]).toEqual([false, true]);
    void br;
  });
});
