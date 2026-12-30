/** ชุด BS31 = การ์ดพิมพ์ BS19 (ภาค Sword Eyes ชุดแรก) · เทสต์ตาม Q&A ทางการอ้างเลข Q ในชื่อเทสต์ */
import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import type { Step } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src';
import { baseCost, burstBlocked, canAttackWith, cardColors, cardLevel, magicBanned, currentBp, fieldSymbols, isSealed, levelDef, payableCost } from '../src/rules';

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
  const id = `b31-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `b31-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: false };
    return coreId;
  });
  s.cards[id] = { id, cardNo, owner: player, state, cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function card(s: GameState, player: PlayerId, cardNo: string, zone: 'hand' | 'trashCards'): string {
  const id = `b31-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player][zone].push(id);
  return id;
}
/** เบรฟรวมร่างกับ host */
function brave(s: GameState, host: string, cardNo: string): string {
  const id = `b31-card-${++seq}`;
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
const set = db.all().filter((c) => c.set === 'BS31');

/** เล่นการต่อสู้จนจบ (blocker = ตัวที่ p2 ใช้ป้องกัน · ไม่ระบุ = ไม่ป้องกัน) */
const finish = (s: GameState, blocker?: string): GameState => {
  let x = settle(s);
  for (let i = 0; i < 6 && x.battle; i++) {
    if (x.battle.flash) x = passFlash(x);
    else if (x.battle.step === 'declareBlock') x = settle(act(x, blocker ? { type: 'declareBlock', player: 'p2', blockerId: blocker } : { type: 'noBlock', player: 'p2' }));
    else break;
  }
  return settle(x);
};
/** ผ่าน Flash จนถึงจังหวะประกาศป้องกัน แล้วป้องกันด้วย blocker (ยังไม่ตัดสินผล) */
const blockWith = (s: GameState, blocker: string): GameState => {
  let x = s;
  while (x.battle?.step === 'flashBeforeBlock' && x.battle.flash) x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
  return act(x, { type: 'declareBlock', player: 'p2', blockerId: blocker });
};
const flashMagic = (s: GameState, id: string, player: PlayerId = 'p1') => {
  const n = payableCost(s, db, player, db.get(s.cards[id]!.cardNo), baseCost(s, db, id));
  return act(s, { type: 'useMagic', player, cardId: id, payment: s.players[player].reserve.filter((c) => !s.cores[c]!.isSoul).slice(0, n), timing: 'flash' });
};
const mainMagic = (s: GameState, id: string) => {
  const n = payableCost(s, db, 'p1', db.get(s.cards[id]!.cardNo), baseCost(s, db, id));
  return act(s, { type: 'useMagic', player: 'p1', cardId: id, payment: s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul).slice(0, n), timing: 'main' } as never);
};
/** ให้เอฟเฟกต์ของ controller (การ์ดต้นเหตุ src) ทำงานทันที */
const effect = (s: GameState, controller: PlayerId, src: string, steps: Step[], prefer: string[] = []): GameState => {
  s.queue = [{ controller, sourceId: src, steps, paidWithSoul: false, trashWhenDone: false }];
  // action ที่ไม่เปลี่ยนอะไร: ย้ายคอร์ 0 เม็ด ไม่มี → ใช้การจบเมนสเต็ป/ผ่านแฟลชตามจังหวะ
  if (s.battle?.flash) return settle(act(s, { type: 'passFlash', player: s.battle.flash.priority }), prefer);
  // เมนสเต็ป: ย้ายคอร์ 0 เม็ด = action ที่ไม่เปลี่ยนอะไร (ยังอยู่เมนสเต็ป)
  return settle(act(s, { type: 'moveCores', player: 'p1', moves: [] } as never), prefer);
};

describe('ข้อมูลชุด BS31 (การ์ดพิมพ์ BS19)', () => {
  it('มี 120 ใบ และทุกบรรทัดเอฟเฟกต์มีสคริปต์', () => {
    expect(set).toHaveLength(120);
    for (const c of set) expect(c.effects.filter((e) => (e as { manual?: boolean }).manual), c.name).toEqual([]);
    for (const c of set) if (c.effects.length > 0) expect(c.abilities.length, c.name).toBeGreaterThan(0);
  });
  it('Q20229: ทรานส์เฟอร์ ดราก้อนไม่มีเจ็ม · ภูเขาเกล็ดหลุดร่วงมีเจ็มแดง 1 ม่วง 1 (Q22453 / Q22454)', () => {
    expect(db.get(no('มังกรจักรกลไฟฟ้า ทรานส์เฟอร์ ดราก้อน')).symbols).toEqual({});
    expect(db.get(no('ภูเขาเกล็ดหลุดร่วง')).symbols).toEqual({ red: 1, purple: 1 });
  });
});

describe('BS31 แดง · สปิริต', () => {
  it('Q3998: สไปรท์ ดรากูน ตัวเองถูกป้องกันโดยสปิริตที่มี Heavy Shield = ฟื้นสภาพ · ผู้ป้องกันไม่มี Heavy Shield = ไม่ฟื้น', () => {
    type Line = { text: string; levels?: number[] };
    const heavy = db.all().find((c) => c.type === 'spirit' && (c.effects as Line[]).some((e) => e.text.includes('Heavy Shield')))!;
    const lv = (heavy.effects as Line[]).find((e) => e.text.includes('Heavy Shield'))!.levels![0]!;
    const run = (blockerNo: string, cores: number) => {
      const s = setup();
      const d = put(s, 'p1', no('สไปรท์ ดรากูน'), 1);
      const b = put(s, 'p2', blockerNo, cores);
      const x = blockWith(settle(attack(toAttack(s), d)), b);
      return x.cards[d]?.state;
    };
    expect(run(heavy.cardNo, heavy.levels.find((l) => l.level === lv)!.cores)).toBe('refresh');
    expect(run(DARIU, 1)).toBe('exhausted');
  });
  it('สไปรท์ ดรากูน Lv2: โจมตี BP+3000', () => {
    const s = setup();
    const d = put(s, 'p1', no('สไปรท์ ดรากูน'), 2);
    expect(bpOf(attack(toAttack(s), d), d)).toBe(7000);
  });
  it('Q3999 / Q4000: เคลริก ดราก้อน Lv2 แอทแท็คสเต็ปของเรา BP+1000 ต่อการ์ดในมือ (มือลด = BP ลด) · อัญเชิญ = นำการ์ดสปิริตในแทรชขึ้นมือ', () => {
    const s = setup();
    const c = put(s, 'p1', no('เคลริก ดราก้อน'), 3);
    const hand = s.players.p1.hand.length;
    expect(bpOf(s, c)).toBe(3000); // เมนสเต็ป = ไม่บวก
    const x = toAttack(s);
    expect(bpOf(x, c)).toBe(3000 + hand * 1000);
    const y = structuredClone(x);
    y.players.p1.trashCards.push(y.players.p1.hand.pop()!);
    expect(bpOf(y, c)).toBe(3000 + (hand - 1) * 1000);
    const z = setup();
    const h = card(z, 'p1', no('เคลริก ดราก้อน'), 'hand');
    const t = card(z, 'p1', DARIU, 'trashCards');
    card(z, 'p1', no('เรดเรย์'), 'trashCards');
    const w = settle(summon(z, h), [t]);
    expect(w.players.p1.hand).toContain(t);
  });
  it('เคฟาเลแด็กเกอร์: ทำลายได้เฉพาะสปิริตที่มีเอฟเฟกต์ [เมื่อสปิริตนี้ถูกอัญเชิญ] · Rush เจ็มม่วง = จั่ว 1', () => {
    const run = (withPurple: boolean) => {
      const s = setup();
      if (withPurple) put(s, 'p1', PURPLE, 1);
      const h = card(s, 'p1', no('เคฟาเลแด็กเกอร์'), 'hand');
      const plain = put(s, 'p2', DARIU, 1);
      const target = put(s, 'p2', SUMMONER, 1);
      const hand = s.players.p1.hand.length;
      const x = settle(summon(s, h));
      expect(x.players.p2.field).toEqual([plain]);
      expect(x.players.p2.trashCards).toContain(target);
      return x.players.p1.hand.length - (hand - 1);
    };
    expect(run(false)).toBe(0);
    expect(run(true)).toBe(1);
  });
  it('Q4002: สแต็บ ดราก้อน เด็คของผู้เล่นทุกคนไม่ถูกทิ้ง · Lv2 โจมตีทำลาย BP ไม่เกิน 4000', () => {
    const s = setup();
    const d = put(s, 'p1', no('สแต็บ ดราก้อน'), 2);
    const weak = put(s, 'p2', DARIU, 1);
    const strong = put(s, 'p2', DARIU, 3);
    const decks = [s.players.p1.deck.length, s.players.p2.deck.length];
    let x = effect(s, 'p1', d, [{ do: 'mill', count: 3 }, { do: 'millSelf', count: 3 } as Step]);
    expect([x.players.p1.deck.length, x.players.p2.deck.length]).toEqual(decks);
    x = settle(attack(toAttack(x), d));
    expect(x.players.p2.field).toEqual([strong]);
    expect(x.players.p2.trashCards).toContain(weak);
  });
  it('เดธ แมตท็อก: โจมตี BP+5000 · Rush เจ็มม่วง = ทำลายสปิริตเผ่า [มนุษย์แมลง]', () => {
    const run = (withPurple: boolean) => {
      const s = setup();
      if (withPurple) put(s, 'p1', PURPLE, 1);
      const m = put(s, 'p1', no('เดธ แมตท็อก'), 1);
      const bug = put(s, 'p2', no('โอโทโนะซามะ'), 1);
      put(s, 'p2', DARIU, 1);
      const x = settle(attack(toAttack(s), m));
      expect(bpOf(x, m)).toBe(8000);
      return x.players.p2.field.includes(bug);
    };
    expect(run(false)).toBe(true);
    expect(run(true)).toBe(false);
  });
  it('Q4005: ดามัสกัส Charge +1000 เพิ่มขอบเขต "BP ไม่เกิน 6000" ของตัวเอง (ทำลาย BP 7000 ได้) · เงื่อนไข "BP ไม่เกิน BP ของสปิริตนี้" ไม่เพิ่ม · ไม่ได้รวมร่าง = ไม่ทำงาน', () => {
    const run = (bravedNow: boolean, blockerCores: number) => {
      const s = setup();
      const d = put(s, 'p1', CHARGER, 3); // Lv2 BP 6000 (+3000 จากเบรฟ = 9000)
      if (bravedNow) brave(s, d, BRAVE);
      const blocker = blockerCores > 0 ? put(s, 'p2', DARIU, blockerCores) : ''; // BP 3000
      const seven = put(s, 'p2', no('โอโทโนะซามะ'), 1); // BP 7000
      const big = put(s, 'p2', BIG, 1); // BP 13000 = ผู้ป้องกันที่ BP สูงกว่า
      const x = settle(blockWith(settle(attack(toAttack(s), d)), blockerCores === 0 ? big : blocker), [seven]);
      return x.players.p2.field.includes(seven);
    };
    expect(run(true, 1)).toBe(false);
    expect(run(false, 1)).toBe(true);
    expect(run(true, 0)).toBe(true); // ผู้ป้องกัน BP 13000 > 9000
  });
  it('สปิโนแซมเบอร์: Rage บังคับป้องกัน · Q4008: Lv2 ถูกทำลาย = มังกรดินได้เจ็มแดง +1 และ Rush ให้คู่แข่งส่งคอร์สปิริตตัวเอง 7 เม็ดลงแทรช (หมด = สูญสลาย)', () => {
    const s = setup();
    const sp = put(s, 'p1', no('มังกรเก้าดาบ สปิโนแซมเบอร์'), 3);
    const dragon = put(s, 'p1', DARIU, 1); // มังกรดิน
    put(s, 'p1', PURPLE, 1);
    const a = put(s, 'p2', DARIU, 4);
    const b = put(s, 'p2', DARIU, 3);
    const big = put(s, 'p2', BIG, 1);
    const trash = s.players.p2.trashCores.length;
    let x = settle(attack(toAttack(s), sp));
    while (x.battle?.step === 'flashBeforeBlock' && x.battle.flash) x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
    expect(() => act(x, { type: 'noBlock', player: 'p2' })).toThrow();
    x = finish(act(x, { type: 'declareBlock', player: 'p2', blockerId: big }));
    expect(x.players.p1.field).not.toContain(sp);
    expect(fieldSymbols(x, db, 'p1').red).toBe(2); // มังกรดิน 1 + ได้เพิ่ม 1
    expect(x.cards[dragon]).toBeDefined();
    expect(x.players.p2.trashCores.length - trash).toBe(7);
    expect([a, b].filter((id) => x.players.p2.field.includes(id)).length).toBeLessThan(2);
  });
  it('Q4009: เควซาร์ ดราก้อน Lv2 ตัวเองโจมตีแล้วถูกป้องกันโดยสปิริต BP ไม่เกินตัวเอง = ไลฟ์คู่แข่ง 1 ลงรีเสิร์ฟ · ผู้ป้องกัน BP สูงกว่า = ไม่เกิด', () => {
    const run = (blockerNo: string) => {
      const s = setup();
      const q = put(s, 'p1', no('มังกรดาวสวรรค์ เควซาร์ ดราก้อน'), 3); // BP 7000
      const b = put(s, 'p2', blockerNo, 1);
      const life = s.players.p2.life.length;
      const x = settle(blockWith(settle(attack(toAttack(s), q)), b));
      return life - x.players.p2.life.length;
    };
    expect(run(DARIU)).toBe(1);
    expect(run(BIG)).toBe(0);
  });
  it('เควซาร์ ดราก้อน: อัญเชิญ = ทำลาย BP ไม่เกิน 7000', () => {
    const s = setup();
    const h = card(s, 'p1', no('มังกรดาวสวรรค์ เควซาร์ ดราก้อน'), 'hand');
    const seven = put(s, 'p2', no('โอโทโนะซามะ'), 1);
    const big = put(s, 'p2', BIG, 1);
    const x = settle(summon(s, h));
    expect(x.players.p2.field).toEqual([big]);
    expect(x.players.p2.trashCards).toContain(seven);
  });
  it('Q4081: สตาร์เบลด ดราก้อน ทำลายตัวที่ BP สูงที่สุด · สูงสุดเท่ากัน = เราเลือก · Lv2 BP+5000', () => {
    const s = setup();
    const x1 = put(s, 'p1', no('สิบปรมาจารย์ดาบ สตาร์เบลด ดราก้อน'), 3);
    const a = put(s, 'p2', DARIU, 3);
    const b = put(s, 'p2', DARIU, 3);
    const low = put(s, 'p2', DARIU, 1);
    let x = attack(toAttack(s), x1);
    while (x.choice?.kind === 'order') x = choose(x, 0);
    expect(x.choice?.kind === 'card' && [...x.choice.candidates].sort()).toEqual([a, b].sort());
    x = settle(choose(x, b));
    expect(x.players.p2.field).toEqual([a, low]);
    expect(bpOf(x, x1)).toBe(15000);
  });
  it('สตาร์เบลด ดราก้อน Lv3 ขณะรวมร่าง: ทำลาย BP ไม่เกิน 7000 · ตัวที่ทำลายคอสต์ตั้งแต่ 6 = ไลฟ์คู่แข่ง 1 ลงรีเสิร์ฟ', () => {
    const run = (victimNo: string) => {
      const s = setup();
      const x1 = put(s, 'p1', no('สิบปรมาจารย์ดาบ สตาร์เบลด ดราก้อน'), 4);
      brave(s, x1, BRAVE);
      const top1 = put(s, 'p2', BIG, 3); // BP สูงสุด โดนบรรทัดแรก
      const v = put(s, 'p2', victimNo, 1);
      const life = s.players.p2.life.length;
      const x = settle(attack(toAttack(s), x1), [top1, v]);
      expect(x.players.p2.field).toEqual([]);
      return life - x.players.p2.life.length;
    };
    const six = db.all().find((c) => c.type === 'spirit' && c.cost >= 6 && c.effects.length === 0 && c.levels[0]!.bp! <= 7000);
    expect(run(DARIU)).toBe(0);
    if (six) expect(run(six.cardNo)).toBe(1);
  });
});

describe('BS31 แดง · เบรฟ / เน็กซัส / เมจิค', () => {
  it('Q20228: ไกมิมัส [รวมร่าง] โจมตี = จั่ว 1 แม้ไม่มีเน็กซัสให้ทำลาย · มีเน็กซัส = ทำลาย 1 ใบ', () => {
    const run = (withNexus: boolean) => {
      const s = setup();
      const host = put(s, 'p1', vanilla(4), 1);
      brave(s, host, no('ไกมิมัส'));
      const n = withNexus ? put(s, 'p2', no('หอคอยสามยอดดูดาว'), 0) : '';
      const hand = s.players.p1.hand.length;
      const x = settle(attack(toAttack(s), host));
      expect(x.players.p1.hand).toHaveLength(hand + 1);
      return withNexus ? x.players.p2.field.includes(n) : false;
    };
    expect(run(false)).toBe(false);
    expect(run(true)).toBe(false);
  });
  it('ทรานส์เฟอร์ ดราก้อน: อัญเชิญ = ระบุเผ่า แล้วทำลายสปิริต BP ไม่เกิน 5000 เผ่านั้น 2 ตัว', () => {
    const s = setup();
    const h = card(s, 'p1', no('มังกรจักรกลไฟฟ้า ทรานส์เฟอร์ ดราก้อน'), 'hand');
    const a = put(s, 'p2', DARIU, 1);
    const b = put(s, 'p2', DARIU, 1);
    const strong = put(s, 'p2', DARIU, 3); // มังกรดิน BP 6000 = เกิน
    const other = put(s, 'p2', PURPLE, 1);
    let x = summon(s, h);
    while (x.choice && x.choice.kind !== 'option') x = settle(x);
    expect(x.choice?.kind === 'option' && x.choice.options.every((o) => o.startsWith('ระบุเผ่า ['))).toBe(true);
    x = settle(option(x, 'ระบุเผ่า [มังกรดิน]'));
    expect(x.players.p2.field).toEqual([strong, other]);
    expect(x.players.p2.trashCards).toEqual(expect.arrayContaining([a, b]));
  });
  it('Q20231: ทรานส์เฟอร์ ดราก้อน [รวมร่าง] เลือกระบุสปิริต BP ตั้งแต่ 7000 ที่เสื่อมสภาพได้ · ไม่มีตัว BP ถึง = ไม่ถาม · Q20230: โจมตีในรูปแบบสปิริต (ไม่มีเจ็ม) ไลฟ์ไม่ลด', () => {
    const s = setup();
    const host = put(s, 'p1', vanilla(4), 1);
    brave(s, host, no('มังกรจักรกลไฟฟ้า ทรานส์เฟอร์ ดราก้อน'));
    const big = put(s, 'p2', BIG, 1, 'exhausted');
    put(s, 'p2', DARIU, 1);
    let x = option(attack(toAttack(s), host), 'เลือกระบุ');
    if (x.choice?.kind === 'card') {
      expect(x.choice.candidates).toEqual([big]);
      x = choose(x, big);
    }
    expect(x.battle?.chosenBlockers).toEqual([big]);
    const z = setup();
    const h2 = put(z, 'p1', vanilla(4), 1);
    brave(z, h2, no('มังกรจักรกลไฟฟ้า ทรานส์เฟอร์ ดราก้อน'));
    put(z, 'p2', DARIU, 1);
    expect(attack(toAttack(z), h2).choice).toBeNull();
    const w = setup();
    const alone = put(w, 'p1', no('มังกรจักรกลไฟฟ้า ทรานส์เฟอร์ ดราก้อน'), 1);
    const life = w.players.p2.life.length;
    expect(finish(attack(toAttack(w), alone)).players.p2.life).toHaveLength(life);
  });
  it('Q22448: หอคอยสามยอดดูดาว จั่วเมื่อสปิริตคอสต์ 2+ ที่ "มี Charge ที่เลเวลนั้น" โจมตี · คอสต์ 1 / Charge ยังไม่เปิด = ไม่จั่ว', () => {
    const run = (attackerNo: string, cores: number) => {
      const s = setup();
      put(s, 'p1', no('หอคอยสามยอดดูดาว'), 0);
      const a = put(s, 'p1', attackerNo, cores);
      const hand = s.players.p1.hand.length;
      return settle(attack(toAttack(s), a)).players.p1.hand.length - hand;
    };
    expect(run(CHARGER, 1)).toBe(1);
    expect(run(DARIU, 1)).toBe(0);
    expect(run(LATE_CHARGER, 3)).toBe(0); // มี Charge แต่คอสต์ 1
  });
  it('Q22449: หอคอยสามยอดดูดาว Lv2 สปิริตเผ่า [มังกรดวงดาว] ของเราทำลายสปิริตคู่แข่ง (เทียบ BP หรือเอฟเฟกต์) = นำการ์ดเบรฟในแทรชขึ้นมือ', () => {
    const run = (byEffect: boolean) => {
      const s = setup();
      put(s, 'p1', no('หอคอยสามยอดดูดาว'), 2);
      const d = put(s, 'p1', no('มังกรดาวสวรรค์ เควซาร์ ดราก้อน'), 1); // BP 5000
      const br = card(s, 'p1', BRAVE, 'trashCards');
      const foe = put(s, 'p2', DARIU, 1);
      let x = toAttack(s);
      x = byEffect ? effect(x, 'p1', d, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }]) : finish(attack(x, d), foe);
      expect(x.players.p2.field).not.toContain(foe);
      return settle(x).players.p1.hand.includes(br);
    };
    expect(run(false)).toBe(true);
  });
  it('Q22451 / Q22452: ภูเขาไฟที่ถูกผ่าครึ่ง Lv2 มังกรดินโจมตี = ทำลายสปิริต BP เท่ากับตัวนั้น (Charge ไม่ขยาย) · มังกรดินได้รับ Rage', () => {
    const s = setup();
    put(s, 'p1', no('ภูเขาไฟที่ถูกผ่าครึ่ง'), 2);
    put(s, 'p1', CHARGER, 1); // Charge +1000 ต้องไม่ทำให้โดนตัว BP 4000
    const d = put(s, 'p1', DARIU, 1); // มังกรดิน BP 3000
    const same = put(s, 'p2', DARIU, 1); // 3000
    const four = put(s, 'p2', no('อัลโลแคนนอนซอรัส'), 3); // 4000
    let x = settle(attack(toAttack(s), d));
    expect(x.players.p2.field).toEqual([four]);
    expect(x.players.p2.trashCards).toContain(same);
    while (x.battle?.step === 'flashBeforeBlock' && x.battle.flash) x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
    expect(() => act(x, { type: 'noBlock', player: 'p2' })).toThrow();
  });
  it('Q22455: ภูเขาเกล็ดหลุดร่วง Lv2 แอทแท็คสเต็ปของเรา สปิริตที่มี Rush BP+3000 · ถูกทำลาย/กลับขึ้นมือโดยเอฟเฟกต์ของคู่แข่ง = ทำลายสปิริตคู่แข่ง 1 ตัว', () => {
    const run = (how: 'destroy' | 'bounce' | 'deck' | 'plain') => {
      const s = setup();
      put(s, 'p1', no('ภูเขาเกล็ดหลุดร่วง'), 1);
      const r = put(s, 'p1', how === 'plain' ? DARIU : RUSHER, 1);
      const foe = put(s, 'p2', DARIU, 1);
      expect(bpOf(s, r)).toBe(3000);
      const atk = put(s, 'p1', BIG, 1);
      const other = put(s, 'p2', BIG, 1);
      let x = toAttack(s);
      expect(bpOf(x, r)).toBe(how === 'plain' ? 3000 : 6000);
      x = settle(attack(x, atk));
      x = effect(x, 'p2', other, [how === 'destroy' || how === 'plain' ? { do: 'destroyChosenOpponent', filter: { types: ['spirit'] } } : { do: 'bounceOpponent', filter: { types: ['spirit'] }, ...(how === 'deck' ? { to: 'deckBottom' as const } : {}) }], [r, foe]);
      expect(x.players.p1.field).not.toContain(r);
      return x.players.p2.field.includes(foe);
    };
    expect(run('destroy')).toBe(false);
    expect(run('bounce')).toBe(false);
    expect(run('deck')).toBe(true); // กลับเข้าเด็คไม่นับ
    expect(run('plain')).toBe(true); // ไม่มี Rush
  });
  it('Q25113 / Q25114: ชาร์จออร่า ตัวที่กำลังโจมตี BP+1000 · มี Charge ที่เลเวลนั้น = รวม +4000 · ตัวที่ไม่ได้โจมตีไม่ได้', () => {
    const run = (attackerNo: string, cores: number) => {
      const s = setup();
      const a = put(s, 'p1', attackerNo, cores);
      const idle = put(s, 'p1', CHARGER, 1);
      const m = card(s, 'p1', no('ชาร์จออร่า'), 'hand');
      let x = settle(attack(toAttack(s), a));
      const before = [bpOf(x, a), bpOf(x, idle)];
      while (x.battle?.flash && x.battle.flash.priority !== 'p1') x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
      x = settle(flashMagic(x, m));
      return [bpOf(x, a) - before[0]!, bpOf(x, idle) - before[1]!];
    };
    expect(run(DARIU, 1)).toEqual([1000, 0]);
    expect(run(CHARGER, 1)).toEqual([4000, 0]);
    expect(run(LATE_CHARGER, 1)).toEqual([1000, 0]); // Lv1 ยังไม่มี Charge
  });
  it('เรดเรย์: ทำลาย BP ไม่เกิน 5000 · Rush เจ็มม่วง = ทำลายสปิริตคอสต์ไม่เกิน 4 ที่เสื่อมสภาพอีก 1 ตัว', () => {
    const run = (withPurple: boolean) => {
      const s = setup();
      if (withPurple) put(s, 'p1', PURPLE, 1);
      const a = put(s, 'p1', DARIU, 1);
      const m = card(s, 'p1', no('เรดเรย์'), 'hand');
      const weak = put(s, 'p2', DARIU, 1);
      const tired = put(s, 'p2', DARIU, 3, 'exhausted'); // BP 6000 คอสต์ 1 เสื่อมสภาพ
      put(s, 'p2', BIG, 1, 'exhausted'); // คอสต์ 6
      let x = settle(attack(toAttack(s), a));
      while (x.battle?.flash && x.battle.flash.priority !== 'p1') x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
      x = settle(flashMagic(x, m), [weak, tired]);
      expect(x.players.p2.field).not.toContain(weak);
      return x.players.p2.field.includes(tired);
    };
    expect(run(false)).toBe(true);
    expect(run(true)).toBe(false);
  });
});

describe('BS31 เฟลมฟิลด์ (เมจิคที่วางบนฟิลด์)', () => {
  const place = () => {
    const s = setup();
    const m = card(s, 'p1', no('เฟลมฟิลด์'), 'hand');
    const mine = put(s, 'p1', DARIU, 1);
    const foe = put(s, 'p2', DARIU, 1);
    const x = settle(mainMagic(s, m));
    return { x, m, mine, foe };
  };
  it('[Main] ใช้แล้ววางบนฟิลด์ (ไม่ลงแทรช) · สปิริตของทุกคนไม่เสื่อมสภาพ / ไม่กลับขึ้นมือ-เด็คโดยเอฟเฟกต์ของใครก็ตาม', () => {
    const { x, m, mine, foe } = place();
    expect(x.players.p1.fieldMagics).toEqual([m]);
    expect(x.players.p1.trashCards).not.toContain(m);
    // เอฟเฟกต์ของเราใส่สปิริตคู่แข่ง
    let y = effect(structuredClone(x), 'p1', mine, [{ do: 'exhaustOpponent', count: 1, filter: { types: ['spirit'] } }, { do: 'bounceOpponent', filter: { types: ['spirit'] } }]);
    expect([y.cards[foe]!.state, y.players.p2.field.includes(foe)]).toEqual(['refresh', true]);
    // เอฟเฟกต์ของคู่แข่งใส่สปิริตเรา
    y = effect(structuredClone(x), 'p2', foe, [{ do: 'exhaustOpponent', count: 1, filter: { types: ['spirit'] } }, { do: 'bounceOpponent', filter: { types: ['spirit'] }, to: 'deckBottom' }]);
    expect([y.cards[mine]!.state, y.players.p1.field.includes(mine)]).toEqual(['refresh', true]);
    // โจมตีแล้วเสื่อมสภาพตามปกติ (ไม่ใช่เอฟเฟกต์)
    expect(attack(toAttack(structuredClone(x)), mine).cards[mine]!.state).toBe('exhausted');
  });
  it('Q25116: สปิริตของเราถูกทำลายโดยเอฟเฟกต์ของคู่แข่ง = เฟลมฟิลด์ลงแทรช หมดผล', () => {
    const { x, m, mine, foe } = place();
    const y = effect(x, 'p2', foe, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }]);
    expect(y.players.p1.field).not.toContain(mine);
    expect(y.players.p1.fieldMagics ?? []).toEqual([]);
    expect(y.players.p1.trashCards).toContain(m);
  });
  it('Q25117: สปิริตของเราสูญสลายเพราะคอร์ถูกนำออกโดยเอฟเฟกต์ของคู่แข่ง = ยังอยู่ · ถูกทำลายจากการเทียบ BP / สปิริตคู่แข่งถูกทำลาย = ยังอยู่', () => {
    const { x, m, mine, foe } = place();
    let y = effect(structuredClone(x), 'p2', foe, [{ do: 'removeOpponentCores', count: 1, filter: { types: ['spirit'] } }]);
    expect(y.players.p1.field).not.toContain(mine);
    expect(y.players.p1.fieldMagics).toEqual([m]);
    y = effect(structuredClone(x), 'p1', mine, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }]);
    expect(y.players.p2.field).not.toContain(foe);
    expect(y.players.p1.fieldMagics).toEqual([m]);
  });
  it('[Flash] ในเทิร์นนี้ สปิริต 1 ตัว BP+3000 (ลงแทรชตามปกติ)', () => {
    const s = setup();
    const a = put(s, 'p1', DARIU, 1);
    const m = card(s, 'p1', no('เฟลมฟิลด์'), 'hand');
    let x = settle(attack(toAttack(s), a));
    while (x.battle?.flash && x.battle.flash.priority !== 'p1') x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
    x = settle(flashMagic(x, m), [a]);
    expect(bpOf(x, a)).toBe(6000);
    expect(x.players.p1.fieldMagics ?? []).toEqual([]);
    expect(x.players.p1.trashCards).toContain(m);
  });
});

describe('BS31 ม่วง · สปิริต', () => {
  const YELLOW = no('คาระคาสะแมน'); // เหลือง คอสต์ 1 BP 3000 (เจ็มเหลือง = เงื่อนไข Rush)
  const BORDEAUX = no('สามผู้ยิ่งใหญ่แห่งยมโลก บาร็อค บอร์โดซ์');
  const coresOf = (s: GameState, p: PlayerId) => Object.values(s.cores).filter((c) => c.owner === p).length;

  it('ดาร์ก เดโมโบน: ถูกทำลาย = ทำลายสปิริตคอสต์ไม่เกิน 4 ที่เสื่อมสภาพ · Rush เจ็มเหลือง = ฟื้นสภาพสปิริตเรา 1 ตัว', () => {
    const run = (withYellow: boolean) => {
      const s = setup();
      const d = put(s, 'p1', no('ดาร์ก เดโมโบน'), 1);
      const tired = put(s, 'p1', withYellow ? YELLOW : DARIU, 1, 'exhausted');
      const wall = put(s, 'p2', BIG, 1); // คอสต์ 6 ป้องกัน
      const victim = put(s, 'p2', DARIU, 1, 'exhausted');
      const safe = put(s, 'p2', DARIU, 1); // ฟื้นสภาพอยู่ = ไม่โดน
      const x = finish(attack(toAttack(s), d), wall);
      expect(x.players.p1.field).not.toContain(d);
      expect(x.players.p2.field).toEqual([wall, safe]);
      expect(x.players.p2.trashCards).toContain(victim);
      return x.cards[tired]!.state;
    };
    expect(run(false)).toBe('exhausted');
    expect(run(true)).toBe('refresh');
  });
  it('Q4012 / Q4016: ดาร์ก ซอร์ดอล Lv3 เป็นสีม่วงและเหลือง · อัญเชิญที่ Lv3 = เจ็มเหลืองของตัวเองทำให้ Rush ทำงาน (สปิริต Lv1 ป้องกันไม่ได้ทั้งเทิร์น) · จั่ว 1', () => {
    const run = (place: number) => {
      const s = setup();
      const h = card(s, 'p1', no('ดาร์ก ซอร์ดอล'), 'hand');
      const lv1 = put(s, 'p2', DARIU, 1);
      const lv2 = put(s, 'p2', DARIU, 3);
      const hand = s.players.p1.hand.length;
      let x = settle(summon(s, h, { place }));
      expect(x.players.p1.hand).toHaveLength(hand); // ลง 1 จั่ว 1
      x = settle(attack(toAttack(x), h));
      while (x.battle?.step === 'flashBeforeBlock' && x.battle.flash) x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
      const can = (id: string) => {
        try {
          act(x, { type: 'declareBlock', player: 'p2', blockerId: id });
          return true;
        } catch {
          return false;
        }
      };
      return { colors: [...cardColors(x, db, h)].sort(), lv1: can(lv1), lv2: can(lv2) };
    };
    expect(run(5)).toEqual({ colors: ['purple', 'yellow'], lv1: false, lv2: true });
    expect(run(1)).toEqual({ colors: ['purple'], lv1: true, lv2: true });
  });
  it('Q4017: มิทรานสเนค Lv2 โจมตี ส่งคอร์ 1 เม็ดไปรีเสิร์ฟ · คอร์เหลือ 0 = สูญสลายและเราจั่ว 1', () => {
    const run = (cores: number) => {
      const s = setup();
      const m = put(s, 'p1', no('มิทรานสเนค'), 3);
      const foe = put(s, 'p2', DARIU, cores);
      const hand = s.players.p1.hand.length;
      const reserve = s.players.p2.reserve.length;
      const x = settle(attack(toAttack(s), m), [foe]);
      expect(x.players.p2.reserve).toHaveLength(reserve + 1);
      return [x.players.p2.field.includes(foe), x.players.p1.hand.length - hand];
    };
    expect(run(1)).toEqual([false, 1]);
    expect(run(2)).toEqual([true, 0]);
  });
  it('Q4019: วิกโทรลเลอร์ อัญเชิญ = ส่งคอร์ 1 เม็ดไปรีเสิร์ฟ · งูยักษ์ ไซดรอน Lv2 Charge = +1 เม็ด · ไซดรอน Lv1 ไม่บวก', () => {
    const run = (sidronCores: number) => {
      const s = setup();
      if (sidronCores > 0) put(s, 'p1', no('งูยักษ์ ไซดรอน'), sidronCores);
      const h = card(s, 'p1', no('วิกโทรลเลอร์'), 'hand');
      const foe = put(s, 'p2', DARIU, 5);
      const x = settle(summon(s, h), [foe]);
      return 5 - x.cards[foe]!.cores.length;
    };
    expect(run(0)).toBe(1);
    expect(run(1)).toBe(1);
    expect(run(3)).toBe(2);
  });
  it('Q4020 / Q4021: วิกโทรลเลอร์ / แบล็คพาร์ด เด็คของผู้เล่นทุกคนไม่ถูกทิ้ง · แบล็คพาร์ด Lv2 ขณะรวมร่าง จบการต่อสู้ นำการ์ดเบรฟในแทรชขึ้นมือ', () => {
    for (const name of ['วิกโทรลเลอร์', 'ผู้ใช้ดาบเงา แบล็คพาร์ด']) {
      const s = setup();
      const c = put(s, 'p1', no(name), 1);
      const decks = [s.players.p1.deck.length, s.players.p2.deck.length];
      const x = effect(s, 'p2', c, [{ do: 'mill', count: 3 }, { do: 'millSelf', count: 3 } as Step]);
      expect([x.players.p1.deck.length, x.players.p2.deck.length], name).toEqual(decks);
    }
    const run = (bravedNow: boolean) => {
      const s = setup();
      const b = put(s, 'p1', no('ผู้ใช้ดาบเงา แบล็คพาร์ด'), 3);
      if (bravedNow) brave(s, b, BRAVE);
      const inTrash = card(s, 'p1', BRAVE, 'trashCards');
      const x = finish(attack(toAttack(s), b));
      return x.players.p1.hand.includes(inTrash);
    };
    expect(run(true)).toBe(true);
    expect(run(false)).toBe(false);
  });
  it('Q4022: เบซาเรล อัญเชิญ = ทำลายสปิริตที่เสื่อมสภาพ · Lv2 เมนสเต็ปของเรา สปิริตที่มี Rush (ที่เลเวลนั้น) ถูกอัญเชิญ = ทำลายอีก 1 ตัว', () => {
    const s = setup();
    const h = card(s, 'p1', no('มาร์ควิสดูดเลือด เบซาเรล'), 'hand');
    const a = put(s, 'p2', DARIU, 1, 'exhausted');
    const b = put(s, 'p2', DARIU, 1, 'exhausted');
    const fresh = put(s, 'p2', DARIU, 1);
    let x = settle(summon(s, h, { place: 2 }), [a]);
    expect(x.players.p2.field).toEqual([b, fresh]);
    // สปิริตไม่มี Rush ถูกอัญเชิญ = ไม่ทำงาน
    const plain = card(x, 'p1', DARIU, 'hand');
    x = settle(summon(x, plain));
    expect(x.players.p2.field).toEqual([b, fresh]);
    const rusher = card(x, 'p1', RUSHER, 'hand');
    x = settle(summon(x, rusher), [b]);
    expect(x.players.p2.field).toEqual([fresh]);
  });
  it('Q743 / Q748: ดาร์ก สคัลปิโอเน่ Immortality 2/3 สปิริตคอสต์ 3 ของเราถูกทำลายในแอทแท็คสเต็ป = อัญเชิญจากแทรชได้ (จ่ายคอสต์) · คอสต์ 1 ถูกทำลาย / สูญสลาย = ไม่ได้', () => {
    const run = (victimNo: string, how: 'battle' | 'deplete') => {
      const s = setup();
      const sc = card(s, 'p1', no('ดาร์ก สคัลปิโอเน่'), 'trashCards');
      const v = put(s, 'p1', victimNo, 1);
      const wall = put(s, 'p2', BIG, 3); // BP 20000
      const reserve = s.players.p1.reserve.length;
      let x = toAttack(s);
      if (how === 'battle') x = finish(attack(x, v), wall);
      else {
        const atk = put(x, 'p1', BIG, 1);
        x = settle(attack(x, atk));
        x = effect(x, 'p2', wall, [{ do: 'removeOpponentCores', count: 1, filter: { types: ['spirit'] } }], [v]);
      }
      expect(x.players.p1.field).not.toContain(v);
      return [x.players.p1.field.includes(sc), x.players.p1.reserve.length < reserve];
    };
    expect(run(PURPLE, 'battle')).toEqual([true, true]); // คอสต์ 3
    expect(run(DARIU, 'battle')[0]).toBe(false); // คอสต์ 1
    expect(run(PURPLE, 'deplete')[0]).toBe(false);
  });
  it('Q4025 / Q4026: ดาร์ก สคัลปิโอเน่ Lv2 ถูกป้องกัน = คู่แข่งทิ้งการ์ดในมือ 1 ใบ · Rush เจ็มเหลือง (ตรวจตอนถูกป้องกัน) = BP-2000 ไม่ถูกทำลายแม้ BP0', () => {
    const s = setup();
    const sc = put(s, 'p1', no('ดาร์ก สคัลปิโอเน่'), 3);
    put(s, 'p1', YELLOW, 1);
    const blocker = put(s, 'p2', BIG, 1);
    const weak = put(s, 'p2', no('ซึบาสะ-ทูไพ'), 1); // BP 1000
    const hand = s.players.p2.hand.length;
    let x = settle(attack(toAttack(s), sc));
    expect([x.players.p2.hand.length, bpOf(x, weak)]).toEqual([hand, 1000]); // ตอนโจมตียังไม่เกิด
    x = settle(blockWith(x, blocker), [weak]);
    expect(x.players.p2.hand).toHaveLength(hand - 1);
    expect(bpOf(x, weak)).toBe(0);
    expect(x.players.p2.field).toContain(weak);
  });
  it('Q4082 / Q4088: บาร็อค บอร์โดซ์ อัญเชิญ = วางการ์ดในมือไม่เกิน 3 ใบคว่ำใต้ตัวเอง (ไม่นับเป็นเจ็ม · ไม่อยู่ในมือ) · ออกจากฟิลด์ = การ์ดใต้ลงแทรช', () => {
    const s = setup();
    const h = card(s, 'p1', BORDEAUX, 'hand');
    const a = card(s, 'p1', PURPLE, 'hand');
    const b = card(s, 'p1', PURPLE, 'hand');
    let x = summon(s, h);
    expect(x.choice?.kind).toBe('card');
    x = choose(x, a);
    x = choose(x, b);
    x = choose(x, null); // ไม่วางเพิ่ม (วางได้อีก 1)
    expect(x.choice).toBeNull();
    expect(x.cards[h]!.under).toEqual([a, b]);
    expect(x.players.p1.hand).not.toContain(a);
    expect(fieldSymbols(x, db, 'p1').purple).toBe(1);
    // ถูกทำลายโดยไม่ใช้เอฟเฟกต์คงอยู่ = การ์ดใต้ลงแทรชด้วย
    const foe = put(x, 'p2', DARIU, 1);
    x.queue = [{ controller: 'p2', sourceId: foe, steps: [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }], paidWithSoul: false, trashWhenDone: false }];
    x = act(x, { type: 'endMain', player: 'p1' });
    if (x.choice?.kind === 'card') x = choose(x, h);
    // ถามว่าจะทิ้งการ์ดใต้เพื่อคงอยู่ไหม: ไม่ใช้
    expect(x.choice?.kind === 'option' && x.choice.options.some((o) => o.includes('ทิ้งการ์ดใต้สปิริตนี้ 1 ใบ'))).toBe(true);
    x = settle(choose(x, (x.choice as { options: string[] }).options.findIndex((o) => !o.includes('ทิ้งการ์ดใต้'))));
    expect(x.players.p1.field).not.toContain(h);
    expect(x.players.p1.trashCards).toEqual(expect.arrayContaining([a, b]));
  });
  it('Q4083 / Q4084: บาร็อค บอร์โดซ์ ถูกทำลายโดยคู่แข่ง (เอฟเฟกต์ / เทียบ BP) = ทิ้งการ์ดใต้ 1 ใบ คงอยู่ในรูปแบบฟื้นสภาพ · ถูกนำกลับขึ้นมือ = คงอยู่ · ไม่มีการ์ดใต้ = ไม่รอด', () => {
    const make = (under: number) => {
      const s = setup();
      const x2 = put(s, 'p1', BORDEAUX, 1, 'exhausted');
      const ids = Array.from({ length: under }, () => card(s, 'p1', PURPLE, 'hand'));
      s.players.p1.hand = s.players.p1.hand.filter((id) => !ids.includes(id));
      s.cards[x2]!.under = ids;
      const foe = put(s, 'p2', BIG, 3);
      return { s, x2, ids, foe };
    };
    // เอฟเฟกต์ทำลาย
    let t = make(2);
    let x = effect(t.s, 'p2', t.foe, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }]);
    if (x.choice?.kind === 'option') x = settle(option(x, 'ทิ้งการ์ดใต้'));
    expect([x.players.p1.field.includes(t.x2), x.cards[t.x2]!.state, x.cards[t.x2]!.under]).toEqual([true, 'refresh', [t.ids[1]]]);
    expect(x.players.p1.trashCards).toContain(t.ids[0]);
    // กลับขึ้นมือ
    t = make(1);
    x = effect(t.s, 'p2', t.foe, [{ do: 'bounceOpponent', filter: { types: ['spirit'] } }]);
    expect([x.players.p1.field.includes(t.x2), x.cards[t.x2]!.state, x.cards[t.x2]!.under]).toEqual([true, 'refresh', []]);
    // เทียบ BP (โจมตีแล้วแพ้)
    t = make(1);
    t.s.cards[t.x2]!.state = 'refresh';
    x = attack(toAttack(t.s), t.x2);
    x = blockWith(x, t.foe);
    for (let i = 0; i < 8 && x.battle; i++) {
      if (x.choice?.kind === 'option') x = option(x, x.choice.options.some((o) => o.startsWith('ทิ้งการ์ดใต้')) ? 'ทิ้งการ์ดใต้' : x.choice.options[0]!);
      else if (x.battle?.flash) x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
      else x = settle(x);
    }
    if (x.choice?.kind === 'option') x = settle(option(x, 'ทิ้งการ์ดใต้'));
    expect([x.players.p1.field.includes(t.x2), x.cards[t.x2]!.under]).toEqual([true, []]);
    // ไม่มีการ์ดใต้
    t = make(0);
    x = effect(t.s, 'p2', t.foe, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }]);
    expect(x.players.p1.field).not.toContain(t.x2);
  });
  it('Q4085 / Q4086: บาร็อค บอร์โดซ์ Lv2 โจมตี ทิ้งการ์ดใต้ 1 ใบ = ทำลายสปิริต 1 ตัว และคอร์ 1 เม็ดไปวอยด์ · ไม่มีการ์ดใต้ = ไม่ถาม', () => {
    const s = setup();
    const x2 = put(s, 'p1', BORDEAUX, 3);
    const u1 = card(s, 'p1', PURPLE, 'trashCards');
    const u2 = card(s, 'p1', PURPLE, 'trashCards');
    s.players.p1.trashCards = s.players.p1.trashCards.filter((id) => id !== u1 && id !== u2);
    s.cards[x2]!.under = [u1, u2];
    const foe = put(s, 'p2', DARIU, 3);
    const total = coresOf(s, 'p2');
    const x = settle(option(attack(toAttack(s), x2), 'ทิ้งการ์ดใต้'), [foe]);
    expect(x.cards[x2]!.under).toEqual([u2]);
    expect(x.players.p2.field).not.toContain(foe);
    expect(coresOf(x, 'p2')).toBe(total - 1);
    const z = setup();
    const lone = put(z, 'p1', BORDEAUX, 3);
    put(z, 'p2', DARIU, 1);
    expect(attack(toAttack(z), lone).choice).toBeNull();
  });
});

describe('BS31 ม่วง · เบรฟ / เน็กซัส / เมจิค', () => {
  const YELLOW = no('คาระคาสะแมน');
  it('Q20232: ฮิฮิ-โบนไม่มีเจ็ม รวมร่างกับสปิริตคอสต์ไม่เกิน 3 · อัญเชิญ = จั่ว 1 · [รวมร่าง] Curse ทำลายผู้ป้องกันตอนจบการต่อสู้', () => {
    const def = db.get(no('ฮิฮิ-โบน'));
    expect([def.symbols, def.braveCondition?.maxCost, def.braveCondition?.minCost]).toEqual([{}, 3, undefined]);
    const s = setup();
    const host = put(s, 'p1', PURPLE, 1); // คอสต์ 3 BP 6000 + 2000
    brave(s, host, no('ฮิฮิ-โบน'));
    const wall = put(s, 'p2', BIG, 1); // BP 13000
    const weak = put(s, 'p2', DARIU, 1); // BP 3000: แพ้เทียบ BP อยู่แล้ว
    // โจมตี = ตั้งเอฟเฟกต์ Curse ไว้ทำตอนจบการต่อสู้
    const y = settle(attack(toAttack(s), host));
    expect(y.battle?.endEffects.some((e) => e.steps.some((st) => st.do === 'curseResolve'))).toBe(true);
    const x = finish(y, weak);
    expect(x.battle).toBeNull();
    expect(x.players.p2.field).toEqual([wall]);
    const z = setup();
    const h = card(z, 'p1', no('ฮิฮิ-โบน'), 'hand');
    const hand = z.players.p1.hand.length;
    expect(settle(summon(z, h)).players.p1.hand).toHaveLength(hand);
  });
  it('Q20235: เบลด-ไฮนด์ อัญเชิญ = ส่งคอร์สปิริตคู่แข่ง 1 ตัว 1 เม็ด · คอร์เหลือ 0 = นำคอร์วอยด์ 1 เม็ดวางรีเสิร์ฟเรา', () => {
    const run = (cores: number) => {
      const s = setup();
      const h = card(s, 'p1', no('เรือรบเกราะ เบลด-ไฮนด์'), 'hand');
      const foe = put(s, 'p2', DARIU, cores);
      const before = Object.values(s.cores).filter((c) => c.owner === 'p1').length;
      const x = settle(summon(s, h), [foe]);
      return [x.players.p2.field.includes(foe), Object.values(x.cores).filter((c) => c.owner === 'p1').length - before];
    };
    expect(run(1)).toEqual([false, 1]);
    expect(run(2)).toEqual([true, 0]);
  });
  it('Q22456: ป่ากระดูกฯ แอทแท็คสเต็ป สปิริตของเราถูกทำลายพร้อมกัน 2 ตัว = จั่ว 1 ใบ · Lv2 สปิริตเผ่า [ผีอมตะ] ไม่เสื่อมสภาพโดยเอฟเฟกต์ของคู่แข่ง', () => {
    const s = setup();
    put(s, 'p1', no('ป่ากระดูกแห่งวิญญาณเร่ร่อน'), 1);
    const a = put(s, 'p1', DARIU, 1);
    const b = put(s, 'p1', DARIU, 1);
    const undead = put(s, 'p1', no('ดาร์ก เดโมโบน'), 2);
    const atk = put(s, 'p1', BIG, 1);
    const foe = put(s, 'p2', BIG, 1);
    const hand = s.players.p1.hand.length;
    let x = settle(attack(toAttack(s), atk));
    x = effect(x, 'p2', foe, [{ do: 'destroyAllOpponent', filter: { types: ['spirit'], maxBp: 3000 } }]);
    expect(x.players.p1.field).not.toContain(a);
    expect(x.players.p1.field).not.toContain(b);
    expect(x.players.p1.hand).toHaveLength(hand + 1);
    x = effect(x, 'p2', foe, [{ do: 'exhaustAllOpponent', filter: { types: ['spirit'] } } as Step]);
    expect(x.cards[undead]?.state ?? 'gone').not.toBe('exhausted');
  });
  it('ประตูปราสาทงูยักษ์: เมนสเต็ปของคู่แข่ง สปิริตที่ถูกวางคอร์เพิ่มเสื่อมสภาพ (ตัวที่เพิ่งอัญเชิญไม่โดน) · Lv2 สปิริตเผ่า [ภูตอสรพิษ] ของเราโจมตี = ส่งคอร์ 1 เม็ด', () => {
    const s = setup();
    put(s, 'p2', no('ประตูปราสาทงูยักษ์'), 0);
    const mine = put(s, 'p1', DARIU, 1);
    const still = put(s, 'p1', DARIU, 1);
    let x = act(s, { type: 'moveCores', player: 'p1', moves: [{ coreId: s.players.p1.reserve.find((c) => !s.cores[c]!.isSoul)!, to: { cardId: mine } }] } as never);
    expect([x.cards[mine]!.state, x.cards[still]!.state]).toEqual(['exhausted', 'refresh']);
    const h = card(x, 'p1', DARIU, 'hand');
    x = settle(summon(x, h, { place: 3 }));
    expect(x.cards[h]!.state).toBe('refresh');
    const z = setup();
    put(z, 'p1', no('ประตูปราสาทงูยักษ์'), 3);
    const snake = put(z, 'p1', no('มิทรานสเนค'), 1);
    const foe = put(z, 'p2', DARIU, 3);
    expect(settle(attack(toAttack(z), snake), [foe]).cards[foe]!.cores).toHaveLength(2);
  });
  it('Q22460 / Q22461: หอเทียนแห่งชีวิต สปิริตที่มี Rush ของเราถูกทำลายโดยเอฟเฟกต์ของคู่แข่ง = ทิ้งการ์ดในมือคู่แข่ง 1 ใบ · ไม่มี Rush = ไม่ทิ้ง', () => {
    const run = (victimNo: string) => {
      const s = setup();
      put(s, 'p1', no('หอเทียนแห่งชีวิต'), 0);
      put(s, 'p1', victimNo, 1);
      const foe = put(s, 'p2', BIG, 1);
      const hand = s.players.p2.hand.length;
      const x = effect(s, 'p2', foe, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }]);
      return hand - x.players.p2.hand.length;
    };
    expect(run(RUSHER)).toBe(1);
    expect(run(DARIU)).toBe(0);
  });
  it('หอเทียนแห่งชีวิต Lv2: เมนสเต็ปของคู่แข่ง จะทิ้งเด็คเราได้ต้องส่งคอร์ในรีเสิร์ฟ 10 เม็ดลงแทรช · คอร์ไม่พอ = ทิ้งไม่ได้', () => {
    const run = (pay: boolean | null) => {
      const s = setup();
      put(s, 'p2', no('หอเทียนแห่งชีวิต'), 1);
      const src = put(s, 'p1', DARIU, 1);
      if (pay === null) s.players.p1.reserve.splice(5);
      const deck = s.players.p2.deck.length;
      const reserve = s.players.p1.reserve.length;
      s.queue = [{ controller: 'p1', sourceId: src, steps: [{ do: 'mill', count: 3 }], paidWithSoul: false, trashWhenDone: false }];
      // ย้ายคอร์ 0 เม็ด = action ที่ยังอยู่เมนสเต็ป
      let x = act(s, { type: 'moveCores', player: 'p1', moves: [] } as never);
      if (x.choice?.kind === 'option') x = settle(option(x, pay ? 'ส่งคอร์ในรีเสิร์ฟ 10 เม็ด' : 'ไม่ทิ้งเด็ค'));
      return [deck - x.players.p2.deck.length, reserve - x.players.p1.reserve.length];
    };
    expect(run(true)).toEqual([3, 10]);
    expect(run(false)).toEqual([0, 0]);
    expect(run(null)).toEqual([0, 0]);
  });
  it('Q25123 / Q25125: เดดเอนด์ฟิลด์ วางบนฟิลด์ = ทุกคนเพิ่มคอร์จากวอยด์ไม่ได้ (รวมวางที่ไลฟ์) และทิ้งเด็คไม่ได้ · Q25120 สปิริตของเราถูกทำลายโดยเอฟเฟกต์ของคู่แข่ง = หมดผล', () => {
    const s = setup();
    const m = card(s, 'p1', no('เดดเอนด์ฟิลด์'), 'hand');
    const mine = put(s, 'p1', DARIU, 1);
    const foe = put(s, 'p2', DARIU, 1);
    let x = settle(mainMagic(s, m));
    expect(x.players.p1.fieldMagics).toEqual([m]);
    const snap = (g: GameState) => [g.players.p1.reserve.length, g.players.p2.reserve.length, g.players.p1.life.length, g.players.p2.life.length, g.players.p1.deck.length, g.players.p2.deck.length];
    const before = snap(x);
    let y = effect(structuredClone(x), 'p1', mine, [{ do: 'voidCore', to: 'reserve', count: 2 }, { do: 'gainLifeFromVoid', count: 1 }, { do: 'mill', count: 2 }]);
    expect(snap(y)).toEqual(before);
    y = effect(structuredClone(x), 'p2', foe, [{ do: 'voidCore', to: 'reserve', count: 2 }, { do: 'gainLifeFromVoid', count: 1 }, { do: 'mill', count: 2 }]);
    expect(snap(y)).toEqual(before);
    x = effect(x, 'p2', foe, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }]);
    expect(x.players.p1.fieldMagics ?? []).toEqual([]);
    y = effect(x, 'p2', foe, [{ do: 'voidCore', to: 'reserve', count: 2 }]);
    expect(y.players.p2.reserve.length).toBe(before[1]! + 2);
  });
  it('เฮลส์เบิร์ธเดย์: อัญเชิญการ์ดสปิริตคอสต์ไม่เกิน 5 จากแทรชไม่จ่ายคอสต์ ([เมื่อถูกอัญเชิญ] ไม่ทำงาน) · Rush เจ็มเหลือง = สปิริตคอสต์ไม่เกิน 3 ของคู่แข่งป้องกันไม่ได้ทั้งเทิร์น', () => {
    const run = (withYellow: boolean) => {
      const s = setup();
      const atk = put(s, 'p1', withYellow ? YELLOW : DARIU, 1);
      const m = card(s, 'p1', no('เฮลส์เบิร์ธเดย์'), 'hand');
      const t = card(s, 'p1', SUMMONER, 'trashCards'); // คอสต์ 3 "อัญเชิญ: จั่ว 1"
      const six = card(s, 'p1', BIG, 'trashCards'); // คอสต์ 6 = เลือกไม่ได้
      const small = put(s, 'p2', DARIU, 1); // คอสต์ 1
      const big = put(s, 'p2', BIG, 1); // คอสต์ 6
      const hand = s.players.p1.hand.length;
      let x = mainMagic(s, m);
      if (x.choice?.kind === 'card') {
        expect(x.choice.candidates).toEqual([t]);
        expect(x.choice.candidates).not.toContain(six);
      }
      x = settle(x, [t]);
      expect(x.players.p1.field).toContain(t);
      expect(x.players.p1.hand).toHaveLength(hand - 1); // ใช้เมจิค 1 ไม่ได้จั่ว
      x = settle(attack(toAttack(x), atk));
      while (x.battle?.step === 'flashBeforeBlock' && x.battle.flash) x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
      const can = (id: string) => {
        try {
          act(x, { type: 'declareBlock', player: 'p2', blockerId: id });
          return true;
        } catch {
          return false;
        }
      };
      return [can(small), can(big)];
    };
    expect(run(false)).toEqual([true, true]);
    expect(run(true)).toEqual([false, true]);
  });
  it('Q25127: เพอร์เพิลเฮซ ส่งคอร์ 1 เม็ด · คอร์เหลือ 0 (สูญสลาย) = การ์ดเมจิคนี้กลับขึ้นมือ · ไม่หมด = ลงแทรช', () => {
    const run = (cores: number) => {
      const s = setup();
      const a = put(s, 'p1', DARIU, 1);
      const m = card(s, 'p1', no('เพอร์เพิลเฮซ'), 'hand');
      const foe = put(s, 'p2', BIG, cores);
      let x = settle(attack(toAttack(s), a));
      while (x.battle?.flash && x.battle.flash.priority !== 'p1') x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
      x = settle(flashMagic(x, m), [foe]);
      return [x.players.p2.field.includes(foe), x.players.p1.hand.includes(m), x.players.p1.trashCards.includes(m)];
    };
    expect(run(1)).toEqual([false, true, false]);
    expect(run(2)).toEqual([true, false, true]);
  });
});

describe('BS31 เขียว', () => {
  const BLUE = vanilla(1, 'blue'); // เจ็มฟ้า = เงื่อนไข Rush ของสีเขียว
  const NEXUS = no('หอคอยสามยอดดูดาว');
  const OWL = no('กลาส-อาวล์'); // กรงเล็บวิหค คอสต์ 1 ไม่มีเอฟเฟกต์
  const QUICKER = no('ฮาโกโรโมโจว'); // ปรสิต มี Quick
  /** เกมที่ p2 เริ่มก่อน (เทิร์นของคู่แข่ง) */
  const setupP2 = (): GameState => {
    const deck = Array<string>(40).fill(DARIU);
    return createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p2', shuffleDecks: false, config: { initialReserve: 14, firstPlayerSkipsAttackStep: false } }).state;
  };
  /** p2 โจมตี p1 ไม่ป้องกัน จนจบการต่อสู้ */
  const p2Hits = (s: GameState, atk: string): GameState => {
    let x = settle(act(act(s, { type: 'endMain', player: 'p2' }), { type: 'declareAttack', player: 'p2', attackerId: atk }));
    for (let i = 0; i < 6 && x.battle; i++) {
      if (x.battle.flash) x = passFlash(x);
      else if (x.battle.step === 'declareBlock') x = settle(act(x, { type: 'noBlock', player: 'p1' }));
      else break;
    }
    return settle(x);
  };
  /** อัญเชิญด้วย Quick ในจังหวะแฟลชของ p1 (คอร์จากรีเสิร์ฟ) */
  const quickSummon = (s: GameState, id: string): GameState => {
    let x = s;
    while (x.battle?.flash && x.battle.flash.priority !== 'p1') x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
    const res = x.players.p1.reserve.filter((c) => !x.cores[c]!.isSoul);
    const n = payableCost(x, db, 'p1', db.get(x.cards[id]!.cardNo), baseCost(x, db, id));
    return act(x, { type: 'summon', player: 'p1', cardId: id, payment: res.slice(0, n), placement: res.slice(n, n + 1) });
  };

  it('Q4029: ดาร์ก มัคจี อัญเชิญด้วย Quick ในจังหวะแฟลช + เจ็มฟ้า = ทำลายสปิริตคอสต์ไม่เกิน 2 · ไม่มีเจ็มฟ้า = ไม่ทำลาย', () => {
    const run = (withBlue: boolean) => {
      const s = setup();
      const atk = put(s, 'p1', withBlue ? BLUE : DARIU, 1);
      const h = card(s, 'p1', no('ดาร์ก มัคจี'), 'hand');
      const small = put(s, 'p2', DARIU, 1); // คอสต์ 1
      const big = put(s, 'p2', BIG, 1);
      let x = settle(attack(toAttack(s), atk));
      x = settle(quickSummon(x, h), [small]);
      expect(x.players.p1.field).toContain(h);
      expect(x.players.p2.field).toContain(big);
      return x.players.p2.field.includes(small);
    };
    expect(run(false)).toBe(true);
    expect(run(true)).toBe(false);
  });
  it('Q4031 / Q4033: ดาร์ก ดิโอแมนทิส โจมตี นำคอร์บนสปิริตเราไม่เกิน 3 เม็ดไปรีเสิร์ฟ (คอร์หมด = สูญสลาย) · Rush เจ็มฟ้า = ถือว่าเป็น Lv สูงสุด', () => {
    const s = setup();
    put(s, 'p1', BLUE, 1);
    const d = put(s, 'p1', no('ดาร์ก ดิโอแมนทิส'), 1);
    const a = put(s, 'p1', DARIU, 3);
    const b = put(s, 'p1', DARIU, 1);
    const reserve = s.players.p1.reserve.length;
    let x = attack(toAttack(s), d);
    expect(x.choice?.kind === 'card' && x.choice.optional).toBe(true);
    x = choose(x, a);
    x = choose(x, b); // คอร์หมด = สูญสลาย
    x = choose(x, null); // เลิก (ยังเหลือสิทธิ์ 1 เม็ด)
    x = settle(x);
    expect(x.players.p1.reserve.length).toBe(reserve + 2);
    expect(x.cards[a]!.cores).toHaveLength(2);
    expect(x.players.p1.field).not.toContain(b);
    expect([x.cards[d]!.cores.length, cardLevel(x, db, d)]).toEqual([1, 3]);
    const z = setup();
    const d2 = put(z, 'p1', no('ดาร์ก ดิโอแมนทิส'), 1);
    expect(cardLevel(settle(choose(attack(toAttack(z), d2), null)), db, d2)).toBe(1);
  });
  it('Q4034: โอกอนโอนิคุวากา โจมตี = คอร์วอยด์ 1 เม็ดเข้ารีเสิร์ฟ · Lv2 การโจมตีครั้งแรกของเทิร์น = ฟื้นสภาพ ครั้งถัดไปไม่ฟื้น', () => {
    const s = setup();
    const o = put(s, 'p1', no('โอกอนโอนิคุวากา'), 3);
    const reserve = s.players.p1.reserve.length;
    let x = settle(attack(toAttack(s), o));
    expect([x.players.p1.reserve.length, x.cards[o]!.state]).toEqual([reserve + 1, 'refresh']);
    x = settle(attack(finish(x), o));
    expect([x.players.p1.reserve.length, x.cards[o]!.state]).toEqual([reserve + 2, 'exhausted']);
  });
  it('ฮาโกโรโมโจว: อัญเชิญ = ฟื้นสภาพสปิริตเผ่า [ปรสิต] ของเรา 1 ตัว · คิกาชิไลท์ Lv2 Charge = เอฟเฟกต์เสื่อมสภาพคู่แข่ง +1 ตัว (แบมบูล)', () => {
    const s = setup();
    const bug = put(s, 'p1', no('ดาร์ก ดิโอแมนทิส'), 1, 'exhausted');
    const other = put(s, 'p1', DARIU, 1, 'exhausted');
    const h = card(s, 'p1', QUICKER, 'hand');
    const x = settle(summon(s, h));
    expect([x.cards[bug]!.state, x.cards[other]!.state]).toEqual(['refresh', 'exhausted']);
    const run = (cores: number) => {
      const z = setup();
      if (cores > 0) put(z, 'p1', no('คิกาชิไลท์'), cores);
      const b = card(z, 'p1', no('แบมบูล'), 'hand');
      for (let i = 0; i < 3; i++) put(z, 'p2', DARIU, 1);
      const y = settle(summon(z, b));
      return y.players.p2.field.filter((id) => y.cards[id]!.state === 'exhausted').length;
    };
    expect([run(0), run(1), run(3)]).toEqual([1, 1, 2]);
  });
  it('Q20236: แบมบูลไม่มีเจ็ม · โองิ-เอ็นโช อัญเชิญ = อัญเชิญการ์ดสปิริตเผ่า [ทหารเลื่องชื่อ]/[กรงเล็บวิหค] ในมือไม่จ่ายคอสต์ ([เมื่อถูกอัญเชิญ] ของใบนั้นไม่ทำงาน)', () => {
    expect(db.get(no('แบมบูล')).symbols).toEqual({});
    const s = setup();
    const h = card(s, 'p1', no('โองิ-เอ็นโช'), 'hand');
    const bird = card(s, 'p1', no('เกล-ฟีนิกซ์-พีค็อก'), 'hand'); // กรงเล็บวิหค · อัญเชิญ: คอร์วอยด์ 2 เม็ด
    card(s, 'p1', QUICKER, 'hand'); // ปรสิต = เลือกไม่ได้
    const total = Object.values(s.cores).filter((c) => c.owner === 'p1').length;
    let x = summon(s, h);
    if (x.choice?.kind === 'card') expect(x.choice.candidates).toEqual([bird]);
    x = settle(x, [bird]);
    expect(x.players.p1.field).toEqual(expect.arrayContaining([h, bird]));
    expect(Object.values(x.cores).filter((c) => c.owner === 'p1').length).toBe(total);
  });
  it('Q4041: ฮาบิลอง ชนะการเทียบ BP ทำลายเฉพาะสปิริตคู่แข่ง = ไลฟ์คู่แข่ง 1 ลงรีเสิร์ฟ · Rush เจ็มฟ้า (ตรวจตอนนั้น) = เสื่อมสภาพเน็กซัสเพื่อฟื้นสภาพ เทิร์นละ 1 ครั้ง', () => {
    const run = (withBlue: boolean) => {
      const s = setup();
      if (withBlue) put(s, 'p1', BLUE, 1);
      const h = put(s, 'p1', no('แมลงปอผลาญใบไม้ ฮาบิลอง'), 1);
      const n = put(s, 'p1', NEXUS, 0);
      const foe = put(s, 'p2', DARIU, 1);
      const life = s.players.p2.life.length;
      let x = settle(attack(toAttack(s), h));
      expect(x.choice).toBeNull(); // ตอนโจมตียังไม่ถาม
      x = blockWith(x, foe);
      for (let i = 0; i < 8 && (x.battle || x.choice); i++) {
        if (x.choice?.kind === 'option') x = option(x, x.choice.options.some((o) => o.startsWith('เสื่อมสภาพเน็กซัส')) ? 'เสื่อมสภาพเน็กซัส' : x.choice.options[0]!);
        else if (x.choice) x = settle(x);
        else if (x.battle?.flash) x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
        else break;
      }
      expect(x.players.p2.life).toHaveLength(life - 1);
      return [x.cards[h]!.state, x.cards[n]!.state];
    };
    expect(run(false)).toEqual(['exhausted', 'refresh']);
    expect(run(true)).toEqual(['refresh', 'exhausted']);
  });
  it('Q4042 / Q4043: มุราซาเมะ โจมตี = เสื่อมสภาพ 1 ตัว · ขณะรวมร่าง สปิริตเผ่า [กรงเล็บวิหค] ของเรา (รวมตัวเอง) โจมตี = คู่แข่งสั่งใช้เบิร์สไม่ได้ · Lv2 โจมตีครั้งแรกของเทิร์นฟื้นสภาพ', () => {
    const run = (bravedNow: boolean, attacker: 'self' | 'owl' | 'other') => {
      const s = setup();
      const m = put(s, 'p1', no('สิบปรมาจารย์ดาบ มุราซาเมะ'), 3);
      if (bravedNow) brave(s, m, BRAVE);
      const owl = put(s, 'p1', OWL, 1);
      const other = put(s, 'p1', DARIU, 1);
      const foe = put(s, 'p2', DARIU, 1);
      const x = settle(attack(toAttack(s), attacker === 'self' ? m : attacker === 'owl' ? owl : other), [foe]);
      return [!!x.battle?.noBurst, x.cards[foe]!.state, x.cards[m]!.state];
    };
    expect(run(true, 'self')).toEqual([true, 'exhausted', 'refresh']);
    expect(run(true, 'owl')).toEqual([true, 'refresh', 'refresh']);
    expect(run(true, 'other')[0]).toBe(false);
    expect(run(false, 'self')[0]).toBe(false);
  });
  it('เดียโบลิกา-แมนทิส: โจมตีเสื่อมสภาพ 1 ตัว · Rush เจ็มฟ้า = จั่ว 2 ทิ้ง 2 · Lv2 การโจมตีของตัวนี้ / สปิริตที่มี Quick ของเราทำให้ไลฟ์ลด = ไลฟ์อีก 1 ลงรีเสิร์ฟ', () => {
    const s = setup();
    put(s, 'p1', BLUE, 1);
    const x3 = put(s, 'p1', no('ราชามารแมลงดำ เดียโบลิกา-แมนทิส'), 3);
    const quicker = put(s, 'p1', QUICKER, 1);
    const plain = put(s, 'p1', DARIU, 1);
    const foe = put(s, 'p2', DARIU, 1);
    const life = s.players.p2.life.length;
    const hand = s.players.p1.hand.length;
    const deck = s.players.p1.deck.length;
    let x = settle(attack(toAttack(s), x3), [foe]);
    expect(x.cards[foe]!.state).toBe('exhausted');
    expect([x.players.p1.hand.length, x.players.p1.deck.length]).toEqual([hand, deck - 2]);
    x = finish(x);
    expect(x.players.p2.life).toHaveLength(life - 2);
    x = finish(attack(x, quicker));
    expect(x.players.p2.life).toHaveLength(life - 4);
    x = finish(attack(x, plain));
    expect(x.players.p2.life).toHaveLength(life - 5);
  });
  it('Q20238: อัคเคชิกุโมะ อัญเชิญ = คอร์วอยด์ตัวละ 1 เม็ดบนสปิริตที่มี Rush (ที่เลเวลนั้น) ของเราทั้งหมด', () => {
    const s = setup();
    const r1 = put(s, 'p1', RUSHER, 1);
    const r2 = put(s, 'p1', no('ดาร์ก ดิโอแมนทิส'), 1);
    const plain = put(s, 'p1', DARIU, 1);
    const h = card(s, 'p1', no('อัคเคชิกุโมะ'), 'hand');
    const x = settle(summon(s, h));
    expect([x.cards[r1]!.cores.length, x.cards[r2]!.cores.length, x.cards[plain]!.cores.length]).toEqual([2, 2, 1]);
  });
  it('Q22462: ธารน้ำใสฯ สปิริตสีเขียวของเราโจมตี = คอร์วอยด์ 1 เม็ดบนสปิริตที่มี Charge (ที่เลเวลนั้น) · สปิริตสีอื่นโจมตี = ไม่ได้', () => {
    const run = (attackerNo: string, chargerNo: string) => {
      const s = setup();
      put(s, 'p1', no('ธารน้ำใสที่ไหลริน'), 0);
      const atk = put(s, 'p1', attackerNo, 1);
      const c = put(s, 'p1', chargerNo, 1);
      const x = settle(attack(toAttack(s), atk), [c]);
      return x.cards[c]!.cores.length;
    };
    expect(run(OWL, CHARGER)).toBe(2);
    expect(run(DARIU, CHARGER)).toBe(1);
    expect(run(OWL, LATE_CHARGER)).toBe(1); // Lv1 ยังไม่มี Charge
  });
  it('Q22463: ธารน้ำใสฯ Lv2 แอทแท็คสเต็ปของคู่แข่ง ไลฟ์เราลดจากการโจมตีของสปิริตคู่แข่ง = จั่ว 1 ใบ (ลดกี่เม็ดก็ใบเดียว)', () => {
    const s = setupP2();
    put(s, 'p1', no('ธารน้ำใสที่ไหลริน'), 2);
    const atk = put(s, 'p2', RED2, 1); // เจ็มแดง 2 เม็ด
    const life = s.players.p1.life.length;
    const hand = s.players.p1.hand.length;
    const x = p2Hits(s, atk);
    expect(x.players.p1.life).toHaveLength(life - 2);
    expect(x.players.p1.hand).toHaveLength(hand + 1);
    // ไลฟ์ลดด้วยเอฟเฟกต์ของคู่แข่งในแอทแท็คสเต็ป = ไม่จั่ว
    const z = setupP2();
    put(z, 'p1', no('ธารน้ำใสที่ไหลริน'), 2);
    const a2 = put(z, 'p2', DARIU, 1);
    const other = put(z, 'p2', DARIU, 1);
    const blocker = put(z, 'p1', BIG, 1);
    const h2 = z.players.p1.hand.length;
    let y = settle(act(act(z, { type: 'endMain', player: 'p2' }), { type: 'declareAttack', player: 'p2', attackerId: a2 }));
    y.queue = [{ controller: 'p2', sourceId: other, steps: [{ do: 'opponentLifeToReserve', count: 1 }], paidWithSoul: false, trashWhenDone: false }];
    y = settle(act(y, { type: 'passFlash', player: y.battle!.flash!.priority }));
    expect(y.players.p1.life).toHaveLength(z.players.p1.life.length - 1);
    expect(y.players.p1.hand).toHaveLength(h2);
    void blocker;
  });
  it('หมู่บ้านลับนินจา: เอนด์สเต็ปของเรา ฟื้นสภาพสปิริตสีเขียวทั้งหมด · Lv2 สปิริตเผ่า [กรงเล็บวิหค] โจมตี = เสื่อมสภาพ 1 ตัว', () => {
    const s = setup();
    put(s, 'p1', no('หมู่บ้านลับนินจา'), 0);
    const g = put(s, 'p1', OWL, 1, 'exhausted');
    const r = put(s, 'p1', DARIU, 1, 'exhausted');
    const x = settle(act(toAttack(s), { type: 'endAttackStep', player: 'p1' }));
    expect([x.cards[g]!.state, x.cards[r]!.state]).toEqual(['refresh', 'exhausted']);
    const z = setup();
    put(z, 'p1', no('หมู่บ้านลับนินจา'), 3);
    const owl = put(z, 'p1', OWL, 1);
    const foe = put(z, 'p2', DARIU, 1);
    expect(settle(attack(toAttack(z), owl), [foe]).cards[foe]!.state).toBe('exhausted');
  });
  it('Q22466 / Q22467: รังของราชาแมลงมาร การโจมตีของสปิริตที่มี Rush ทำให้ไลฟ์ลด = คอร์วอยด์ 1 เม็ดเข้ารีเสิร์ฟ · Lv2 แอทแท็คสเต็ป อัญเชิญด้วย Quick ไม่จ่ายคอสต์ เทิร์นละ 1 ครั้ง', () => {
    const s = setup();
    put(s, 'p1', no('รังของราชาแมลงมาร'), 2);
    const r = put(s, 'p1', RUSHER, 1);
    const q1 = card(s, 'p1', QUICKER, 'hand');
    const q2 = card(s, 'p1', QUICKER, 'hand');
    const full = baseCost(s, db, q1);
    expect(full).toBe(4); // เมนสเต็ป = คอสต์ปกติ
    let x = settle(attack(toAttack(s), r));
    expect([baseCost(x, db, q1), baseCost(x, db, q2)]).toEqual([0, 0]);
    const reserve = x.players.p1.reserve.length;
    x = settle(quickSummon(x, q1));
    expect(x.players.p1.field).toContain(q1);
    expect(x.players.p1.reserve.length).toBe(reserve - 1); // วางคอร์ 1 เม็ดจากรีเสิร์ฟ ไม่จ่ายคอสต์
    expect(baseCost(x, db, q2)).toBe(full); // ใช้สิทธิ์ของเทิร์นนี้แล้ว
    const before = Object.values(x.cores).filter((c) => c.owner === 'p1').length;
    x = finish(x);
    expect(Object.values(x.cores).filter((c) => c.owner === 'p1').length).toBe(before + 1);
  });
  it('Q25130 / Q25131: เอเมอรัลด์ฟิลด์ ทุกคนเพิ่มการ์ดในมือนอกดรอว์สเต็ปไม่ได้ (จั่วด้วยเอฟเฟกต์ / นำกลับขึ้นมือไม่เกิดผล) และทำให้คอร์บนสปิริตเหลือ 0 เองไม่ได้ (เอฟเฟกต์ยังทำได้)', () => {
    const s = setup();
    const m = card(s, 'p1', no('เอเมอรัลด์ฟิลด์'), 'hand');
    const mine = put(s, 'p1', DARIU, 1);
    const foe = put(s, 'p2', DARIU, 1);
    const x = settle(mainMagic(s, m));
    expect(x.players.p1.fieldMagics).toEqual([m]);
    const hands = (g: GameState) => [g.players.p1.hand.length, g.players.p2.hand.length];
    const before = hands(x);
    // จั่ว 3 ทิ้ง 2 = ไม่ได้จั่ว แต่ยังต้องทิ้ง (Q25131)
    let y = effect(structuredClone(x), 'p1', mine, [{ do: 'draw', count: 3 }, { do: 'discard', count: 2 }]);
    expect(hands(y)).toEqual([before[0]! - 2, before[1]]);
    y = effect(structuredClone(x), 'p2', foe, [{ do: 'draw', count: 2 }, { do: 'bounceOpponent', filter: { types: ['spirit'] } }]);
    expect(hands(y)).toEqual(before);
    expect(y.players.p1.field).toContain(mine);
    // การต่อสู้ที่สปิริตถูกทำลายตามปกติ = ไม่ถูกกัน (ไม่ใช่การทำให้คอร์เหลือ 0 เอง)
    expect(finish(attack(toAttack(structuredClone(x)), mine), foe).battle).toBeNull();
    // ย้ายคอร์เม็ดสุดท้ายออกเอง = ทำไม่ได้
    const r = applyAction(structuredClone(x), { type: 'moveCores', player: 'p1', moves: [{ coreId: x.cards[mine]!.cores[0]!, to: { area: 'reserve' } }] } as never, db);
    expect(r.ok).toBe(false);
    // เอฟเฟกต์ของคู่แข่งนำคอร์ออกจนหมด = สูญสลายได้
    y = effect(structuredClone(x), 'p2', foe, [{ do: 'removeOpponentCores', count: 1, filter: { types: ['spirit'] } }]);
    expect(y.players.p1.field).not.toContain(mine);
    expect(y.players.p1.fieldMagics).toEqual([m]); // ไม่หมดผลเพราะสปิริตออกจากสนาม
  });
  it('Q25128: เอเมอรัลด์ฟิลด์ หมดผลเมื่อไลฟ์เราลดจากการโจมตีของสปิริตคู่แข่ง · ไลฟ์ลดด้วยเอฟเฟกต์ = ยังอยู่', () => {
    const make = () => {
      const s = setupP2();
      const m = card(s, 'p1', no('เอเมอรัลด์ฟิลด์'), 'hand');
      s.players.p1.hand = s.players.p1.hand.filter((id) => id !== m);
      s.players.p1.fieldMagics = [m];
      const atk = put(s, 'p2', DARIU, 1);
      return { s, m, atk };
    };
    let t = make();
    const x = p2Hits(t.s, t.atk);
    expect(x.players.p1.fieldMagics ?? []).toEqual([]);
    expect(x.players.p1.trashCards).toContain(t.m);
    t = make();
    const life = t.s.players.p1.life.length;
    t.s.queue = [{ controller: 'p2', sourceId: t.atk, steps: [{ do: 'opponentLifeToReserve', count: 1 }], paidWithSoul: false, trashWhenDone: false }];
    const y = settle(act(t.s, { type: 'moveCores', player: 'p2', moves: [] } as never));
    expect(y.players.p1.life).toHaveLength(life - 1);
    expect(y.players.p1.fieldMagics).toEqual([t.m]);
  });
  it('Q25132: เทอร์บิวเลนซ์ ในเทิร์นนี้ สปิริตคอสต์ไม่เกิน 4 ของเราโจมตี = คู่แข่งสั่งใช้เบิร์สไม่ได้ · คอสต์เกิน = ใช้ได้', () => {
    const s = setup();
    const m = card(s, 'p1', no('เทอร์บิวเลนซ์'), 'hand');
    const small = put(s, 'p1', DARIU, 1);
    const big = put(s, 'p1', BIG, 1);
    let x = settle(mainMagic(s, m));
    x = settle(attack(toAttack(x), big));
    expect(x.battle?.noBurst).toBeFalsy();
    x = settle(attack(finish(x), small));
    expect(x.battle?.noBurst).toBeTruthy();
  });
  it('ไบน์ดิ้งไอวี่: เสื่อมสภาพ 1 ตัว · Rush เจ็มฟ้า = ทำลายสปิริตคอสต์ไม่เกิน 3 อีก 1 ตัว', () => {
    const run = (withBlue: boolean) => {
      const s = setup();
      const a = put(s, 'p1', withBlue ? BLUE : DARIU, 1);
      const m = card(s, 'p1', no('ไบน์ดิ้งไอวี่'), 'hand');
      const big = put(s, 'p2', BIG, 1);
      const small = put(s, 'p2', DARIU, 1);
      let x = settle(attack(toAttack(s), a));
      while (x.battle?.flash && x.battle.flash.priority !== 'p1') x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
      x = settle(flashMagic(x, m), [big, small]);
      return [x.cards[big]!.state, x.players.p2.field.includes(small)];
    };
    expect(run(false)).toEqual(['exhausted', true]);
    expect(run(true)).toEqual(['exhausted', false]);
  });
});

describe('BS31 ขาว', () => {
  const GREENV = vanilla(2, 'green'); // เจ็มเขียว = เงื่อนไข Rush ของสีขาว
  const WHITEV = no('ริเวิร์ดฟิน'); // ขาว คอสต์ 1 BP 1000 ไม่มีเอฟเฟกต์
  const VIKING = no('จักรกลราชองครักษ์ ไวกิ้งหมายเลข 1');
  const FINN = no('เทพอัศวินทองคำ ฟิน-แม็คแลน');
  const setupP2 = (): GameState => {
    const deck = Array<string>(40).fill(DARIU);
    return createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p2', shuffleDecks: false, config: { initialReserve: 14, firstPlayerSkipsAttackStep: false } }).state;
  };
  /** p2 ประกาศโจมตี (เข้าแอทแท็คสเต็ปถ้ายังอยู่เมนสเต็ป) */
  const p2Attack = (s: GameState, atk: string): GameState => settle(act(s.phase === 'main' ? act(s, { type: 'endMain', player: 'p2' }) : s, { type: 'declareAttack', player: 'p2', attackerId: atk }));
  /** จบการต่อสู้ของ p2: p1 ป้องกันด้วย blocker หรือไม่ป้องกัน */
  const p2Finish = (s: GameState, blocker?: string): GameState => {
    let x = settle(s);
    for (let i = 0; i < 6 && x.battle; i++) {
      if (x.battle.flash) x = passFlash(x);
      else if (x.battle.step === 'declareBlock') x = settle(act(x, blocker ? { type: 'declareBlock', player: 'p1', blockerId: blocker } : { type: 'noBlock', player: 'p1' }));
      else break;
    }
    return settle(x);
  };

  it('จูเลนุค Lv2: เทิร์นของคู่แข่ง สปิริตของเราที่เสื่อมสภาพ BP+2000 · เทิร์นเราไม่บวก', () => {
    const s = setupP2();
    put(s, 'p1', no('จูเลนุค'), 2);
    const tired = put(s, 'p1', DARIU, 1, 'exhausted');
    const fresh = put(s, 'p1', DARIU, 1);
    expect([bpOf(s, tired), bpOf(s, fresh)]).toEqual([5000, 3000]);
    const z = setup();
    put(z, 'p1', no('จูเลนุค'), 2);
    expect(bpOf(z, put(z, 'p1', DARIU, 1, 'exhausted'))).toBe(3000);
  });
  it('Q4046: ไวกิ้งหมายเลข 1 Lv2 สปิริต BP ไม่เกิน 6000 ของคู่แข่งโจมตี = ฟื้นสภาพสปิริตเรา 1 ตัว (ตัวเองก็ได้) · BP เกิน = ไม่ฟื้น', () => {
    const run = (attackerNo: string) => {
      const s = setupP2();
      const v = put(s, 'p1', VIKING, 2, 'exhausted');
      const atk = put(s, 'p2', attackerNo, 1);
      return p2Attack(s, atk).cards[v]!.state;
    };
    expect(run(DARIU)).toBe('refresh');
    expect(run(BIG)).toBe('exhausted');
  });
  it('Heavy Shield: ไวกิ้ง (ขาว/ฟ้า) ไม่รับผลเอฟเฟกต์ของการ์ดสีขาวของคู่แข่ง แต่รับสีแดง · ฟิน-แม็คแลน (แดง/ม่วง/ขาว) ไม่รับสีแดง', () => {
    const run = (targetNo: string, sourceNo: string) => {
      const s = setup();
      const t = put(s, 'p1', targetNo, 1);
      const src = put(s, 'p2', sourceNo, 1);
      const x = effect(s, 'p2', src, [{ do: 'exhaustOpponent', count: 1, filter: { types: ['spirit'] } }]);
      return x.cards[t]!.state;
    };
    expect(run(VIKING, WHITEV)).toBe('refresh');
    expect(run(VIKING, DARIU)).toBe('exhausted');
    expect(run(FINN, DARIU)).toBe('refresh');
    expect(run(FINN, GREENV)).toBe('exhausted');
  });
  it('คิวริออซิตี้ Charge: เอฟเฟกต์ฟื้นสภาพสปิริตของเรา +1 ตัว (รีเกน ฟื้น 2 ตัว) · รีเกนเลือก BP+3000 ทั้งหมดแทนได้', () => {
    const run = (withCharge: boolean, pick: string) => {
      const s = setup();
      if (withCharge) put(s, 'p1', no('จักรกลราชองครักษ์ คิวริออซิตี้'), 1);
      const atk = put(s, 'p1', BIG, 1);
      const a = put(s, 'p1', DARIU, 1, 'exhausted');
      const b = put(s, 'p1', DARIU, 1, 'exhausted');
      const m = card(s, 'p1', no('รีเกน'), 'hand');
      let x = settle(attack(toAttack(s), atk));
      while (x.battle?.flash && x.battle.flash.priority !== 'p1') x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
      x = settle(option(flashMagic(x, m), pick), [a, b]);
      return { refreshed: [a, b].filter((id) => x.cards[id]!.state === 'refresh').length, bp: bpOf(x, a) };
    };
    expect(run(false, 'ฟื้นสภาพ')).toEqual({ refreshed: 1, bp: 3000 });
    expect(run(true, 'ฟื้นสภาพ')).toEqual({ refreshed: 2, bp: 3000 });
    expect(run(false, 'ในเทิร์นนี้')).toEqual({ refreshed: 0, bp: 6000 });
  });
  it('เพกาซิโอเน่: โจมตี นำสปิริต BP ไม่เกิน 4000 กลับขึ้นมือ · Rush เจ็มเขียว = คอร์วอยด์ 1 เม็ดบนตัวเอง', () => {
    const run = (withGreen: boolean) => {
      const s = setup();
      if (withGreen) put(s, 'p1', GREENV, 1);
      const p = put(s, 'p1', no('เพกาซิโอเน่'), 1);
      const weak = put(s, 'p2', DARIU, 1);
      const strong = put(s, 'p2', BIG, 1);
      const x = settle(attack(toAttack(s), p));
      expect(x.players.p2.field).toEqual([strong]);
      expect(x.players.p2.hand).toContain(weak);
      return x.cards[p]!.cores.length;
    };
    expect([run(false), run(true)]).toEqual([1, 2]);
  });
  it('วอล-คูกา: เบรฟที่รวมร่างไม่ถูกทำลาย · Lv2 โจมตี ฟื้นสภาพสปิริตตัวอื่น เทิร์นละ 1 ครั้ง · Lv3 รวมร่างกับเบรฟที่ไม่มีเจ็ม = เจ็มขาว +1', () => {
    const VOL = no('สิบปรมาจารย์ดาบ วอล-คูกา');
    const s = setup();
    const v = put(s, 'p1', VOL, 2);
    const b = brave(s, v, BRAVE);
    const plain = put(s, 'p1', BIG, 1);
    const b2 = brave(s, plain, BRAVE);
    const foe = put(s, 'p2', DARIU, 1);
    const x = effect(s, 'p2', foe, [{ do: 'destroyAllOpponentBraves' } as Step]);
    expect(x.cards[v]!.braves).toEqual([b]);
    expect(x.cards[plain]!.braves).not.toContain(b2);
    // ฟื้นสภาพตัวอื่น (ไม่ใช่วอล-คูกา) เทิร์นละ 1 ครั้ง
    const z = setup();
    const v2 = put(z, 'p1', VOL, 2);
    const t1 = put(z, 'p1', DARIU, 1, 'exhausted');
    const t2 = put(z, 'p1', DARIU, 1, 'exhausted');
    let y = settle(attack(toAttack(z), v2), [t1]);
    expect([y.cards[t1]!.state, y.cards[t2]!.state, y.cards[v2]!.state]).toEqual(['refresh', 'exhausted', 'exhausted']);
    y = finish(y);
    y.cards[v2]!.state = 'refresh';
    y = settle(attack(y, v2), [t2]);
    expect(y.cards[t2]!.state).toBe('exhausted');
    // เจ็มขาวเพิ่มเมื่อเบรฟไม่มีเจ็ม
    const sym = (braveNo: string, cores: number) => {
      const w = setup();
      const h = put(w, 'p1', VOL, cores);
      brave(w, h, braveNo);
      return fieldSymbols(w, db, 'p1').white ?? 0;
    };
    expect(sym(no('มังกรจักรกลไฟฟ้า ทรานส์เฟอร์ ดราก้อน'), 4)).toBe(2);
    expect(sym(no('มังกรจักรกลไฟฟ้า ทรานส์เฟอร์ ดราก้อน'), 2)).toBe(1); // Lv2
    expect(sym(BRAVE, 4)).toBe(1); // ไกมิมัสมีเจ็มแดง
  });
  it('โซเบ็ค-เทอร์เทิล: อัญเชิญ = นำสปิริตคู่แข่งกลับขึ้นมือ · Rush เจ็มเขียว = อัญเชิญการ์ดเบรฟในมือไม่จ่ายคอสต์ คอสต์รวมไม่เกิน 12 ([เมื่อเบรฟนี้ถูกอัญเชิญ] ไม่ทำงาน)', () => {
    const s = setup();
    put(s, 'p1', GREENV, 1);
    const h = card(s, 'p1', no('ป้อมปราการจักรกล โซเบ็ค-เทอร์เทิล'), 'hand');
    const b1 = card(s, 'p1', no('ไกมิมัส'), 'hand'); // 4
    const b2 = card(s, 'p1', no('จักรกลปืน ทราดอร์'), 'hand'); // 4
    const b3 = card(s, 'p1', no('อัคเคชิกุโมะ'), 'hand'); // 6 = เกิน 12 หลังลง 2 ใบแรก
    const b4 = card(s, 'p1', no('ฮิฮิ-โบน'), 'hand'); // 3 "อัญเชิญ: จั่ว 1" ไม่ทำงาน
    const foe = put(s, 'p2', DARIU, 1);
    const deck = s.players.p1.deck.length;
    let x = summon(s, h);
    while (x.choice && x.choice.kind !== 'multiSummon') x = x.choice.kind === 'card' ? choose(x, foe) : choose(x, 0);
    expect(x.players.p2.field).not.toContain(foe); // รอขึ้นมือจนเอฟเฟกต์จบ
    expect(x.choice).toMatchObject({ kind: 'multiSummon', costBudget: 12 });
    const res = x.players.p1.reserve.filter((c) => !x.cores[c]!.isSoul);
    const pick = (ids: string[]) => ({ summons: ids.map((cardId, i) => ({ cardId, cores: res.slice(i, i + 1) })) }) as never;
    expect(() => choose(x, pick([b1, b2, b3]))).toThrow(); // 4 + 4 + 6 = 14 เกิน
    x = settle(choose(x, pick([b1, b2, b4]))); // 4 + 4 + 3 = 11
    expect(x.players.p2.hand).toContain(foe);
    const down = (id: string) => x.players.p1.field.includes(id) || x.players.p1.field.some((f) => x.cards[f]!.braves.includes(id));
    expect([down(b1), down(b2), down(b4), down(b3)]).toEqual([true, true, true, false]);
    expect(x.players.p1.deck).toHaveLength(deck);
  });
  it('Q4051 / Q4054: อาเรียนรอด แอทแท็คสเต็ปของคู่แข่ง สปิริตเจ็ม 2 เม็ดลดไลฟ์เราได้ตัวละ 1 เม็ดต่อเทิร์น · ตัวถัดไปยังลดได้อีก', () => {
    const run = (withGoddess: boolean) => {
      const s = setupP2();
      if (withGoddess) put(s, 'p1', no('เทพีสีเงิน อาเรียนรอด'), 1, 'exhausted');
      const a1 = put(s, 'p2', RED2, 1);
      const a2 = put(s, 'p2', RED2, 1);
      const life = s.players.p1.life.length;
      let x = p2Finish(p2Attack(s, a1));
      const first = life - x.players.p1.life.length;
      x = p2Finish(p2Attack(x, a2));
      return [first, life - x.players.p1.life.length];
    };
    expect(run(false)).toEqual([2, 4]);
    expect(run(true)).toEqual([1, 2]);
  });
  it('Q4056: โอเซโลเดอร์ อัญเชิญ = ต่อสปิริตที่มี Rush ของเรา 1 ตัว นำสปิริตคู่แข่ง 1 ตัวกลับขึ้นมือ (อัญเชิญที่ Lv2 นับตัวเอง)', () => {
    const run = (place: number) => {
      const s = setup();
      put(s, 'p1', RUSHER, 1);
      const h = card(s, 'p1', no('สมิงจักรกลความเร็วสูง โอเซโลเดอร์'), 'hand');
      for (let i = 0; i < 3; i++) put(s, 'p2', DARIU, 1);
      return 3 - settle(summon(s, h, { place })).players.p2.field.length;
    };
    expect([run(1), run(2)]).toEqual([1, 2]);
  });
  it('โอเซโลเดอร์ Lv2 ป้องกัน: BP+4000 · Rush เจ็มเขียว = เสื่อมสภาพสปิริต BP ไม่เกิน 4000 ของคู่แข่งทั้งหมด', () => {
    const s = setupP2();
    put(s, 'p1', GREENV, 1);
    const o = put(s, 'p1', no('สมิงจักรกลความเร็วสูง โอเซโลเดอร์'), 2);
    const atk = put(s, 'p2', BIG, 1);
    const small = put(s, 'p2', DARIU, 1);
    let x = p2Attack(s, atk);
    while (x.battle?.step === 'flashBeforeBlock' && x.battle.flash) x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
    x = settle(act(x, { type: 'declareBlock', player: 'p1', blockerId: o }));
    expect(bpOf(x, o)).toBe(11000);
    expect(x.cards[small]!.state).toBe('exhausted');
  });
  it('Q4096 / Q4097: ฟิน-แม็คแลน Lv2 โจมตี เจ็มกลายเป็นเจ็มขาว 2 เม็ด (รวมเบรฟที่มีเจ็มขาวก็ยัง 2) · Lv3 แอทแท็คสเต็ป สปิริตคู่แข่งกลับขึ้นมือ = ฟื้นสภาพสปิริตเรา 1 ตัว', () => {
    const s = setup();
    const f = put(s, 'p1', FINN, 5);
    brave(s, f, no('จักรกลปืน ทราดอร์')); // เจ็มขาว 1 · [รวมร่าง] โจมตี: นำ BP ≤5000 กลับขึ้นมือ
    put(s, 'p2', DARIU, 1);
    const life = s.players.p2.life.length;
    let x = settle(attack(toAttack(s), f));
    expect(x.players.p2.field).toHaveLength(0);
    expect(x.cards[f]!.state).toBe('refresh'); // สปิริตคู่แข่งกลับขึ้นมือ = ฟื้นสภาพตัวเอง
    x = finish(x);
    expect(x.players.p2.life).toHaveLength(life - 2);
  });
  it('อาร์ควิดรี [รวมร่าง]: แอทแท็คสเต็ปของคู่แข่ง ไลฟ์เราลด = ผู้รวมร่างฟื้นสภาพ', () => {
    const s = setupP2();
    const host = put(s, 'p1', vanilla(4), 1, 'exhausted');
    brave(s, host, no('สมิงปืนใหญ่ อาร์ควิดรี'));
    const atk = put(s, 'p2', DARIU, 1);
    expect(p2Finish(p2Attack(s, atk)).cards[host]!.state).toBe('refresh');
  });
  it('ถ้ำน้ำแข็งของสมิง: แอทแท็คสเต็ป การโจมตีของสปิริต BP ไม่เกิน 4000 ไลฟ์ไม่ลด · BP เกิน = ลดตามปกติ', () => {
    const run = (cores: number) => {
      const s = setup();
      put(s, 'p2', no('ถ้ำน้ำแข็งของสมิง'), 0);
      const a = put(s, 'p1', DARIU, cores); // 1 = 3000 · 3 = 6000
      const life = s.players.p2.life.length;
      return life - finish(attack(toAttack(s), a)).players.p2.life.length;
    };
    expect([run(1), run(3)]).toEqual([0, 1]);
  });
  it('Q22468: ถ้ำน้ำแข็งของสมิง Lv2 มือคู่แข่งเพิ่มโดยเอฟเฟกต์สปิริต/เมจิคของคู่แข่ง 3 ใบ = เราจั่วได้ 3 ใบ', () => {
    const s = setup();
    put(s, 'p1', no('ถ้ำน้ำแข็งของสมิง'), 1);
    const src = put(s, 'p2', DARIU, 1);
    const hand = s.players.p1.hand.length;
    s.queue = [{ controller: 'p2', sourceId: src, steps: [{ do: 'draw', count: 3 }], paidWithSoul: false, trashWhenDone: false }];
    let x = act(s, { type: 'moveCores', player: 'p1', moves: [] } as never);
    if (x.choice?.kind === 'option') x = option(x, 'จั่วการ์ด');
    x = settle(x);
    expect(x.players.p2.hand.length).toBe(s.players.p2.hand.length + 3);
    expect(x.players.p1.hand).toHaveLength(hand + 3);
  });
  it('Q22470 / Q22471: ฟอร์เทรสคิวบ์ แอทแท็คสเต็ป สปิริตสีขาวของเราฟื้นสภาพพร้อมกัน 2 ตัว (รีคัฟเวอรี่รัช) = คอร์วอยด์ 1 เม็ดเท่านั้น · ตัวที่ฟื้นด้วยเอฟเฟกต์นี้โจมตีไม่ได้ในเทิร์นนี้', () => {
    const s = setup();
    put(s, 'p1', no('ฟอร์เทรสคิวบ์'), 0);
    const atk = put(s, 'p1', BIG, 1);
    const w1 = put(s, 'p1', WHITEV, 1, 'exhausted');
    const w2 = put(s, 'p1', WHITEV, 1, 'exhausted');
    const red = put(s, 'p1', DARIU, 1, 'exhausted');
    const m = card(s, 'p1', no('รีคัฟเวอรี่รัช'), 'hand');
    let x = settle(attack(toAttack(s), atk));
    while (x.battle?.flash && x.battle.flash.priority !== 'p1') x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
    const total = Object.values(x.cores).filter((c) => c.owner === 'p1').length;
    x = settle(flashMagic(x, m), [red]);
    expect([x.cards[w1]!.state, x.cards[w2]!.state, x.cards[red]!.state]).toEqual(['refresh', 'refresh', 'exhausted']);
    expect(Object.values(x.cores).filter((c) => c.owner === 'p1').length).toBe(total + 1);
    expect(x.cards[red]!.cores).toHaveLength(2); // วางบนตัวที่ไม่ได้ฟื้นก็ได้
    x = finish(x);
    expect(canAttackWith(x, db, w1)).toBe(false);
    expect(canAttackWith(x, db, red)).toBe(false); // ยังเสื่อมสภาพ
  });
  it('รีคัฟเวอรี่รัช Rush เจ็มเขียว: คู่แข่งเสื่อมสภาพสปิริตของตัวเอง 2 ตัว', () => {
    const s = setup();
    put(s, 'p1', GREENV, 1);
    const atk = put(s, 'p1', BIG, 1);
    const m = card(s, 'p1', no('รีคัฟเวอรี่รัช'), 'hand');
    for (let i = 0; i < 3; i++) put(s, 'p2', DARIU, 1);
    let x = settle(attack(toAttack(s), atk));
    while (x.battle?.flash && x.battle.flash.priority !== 'p1') x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
    x = settle(flashMagic(x, m));
    expect(x.players.p2.field.filter((id) => x.cards[id]!.state === 'exhausted')).toHaveLength(2);
  });
  it('ฟอร์เทรสคิวบ์ Lv2: แอทแท็คสเต็ปของคู่แข่ง ไลฟ์เราลดจากการโจมตีของสปิริตคู่แข่ง = นำสปิริตตัวนั้นกลับขึ้นมือ', () => {
    const s = setupP2();
    put(s, 'p1', no('ฟอร์เทรสคิวบ์'), 2);
    const atk = put(s, 'p2', DARIU, 1);
    const other = put(s, 'p2', DARIU, 1);
    const x = p2Finish(p2Attack(s, atk));
    expect(x.players.p2.field).toEqual([other]);
    expect(x.players.p2.hand).toContain(atk);
  });
  it('หอคอยน้ำแข็งย้อยกลับหัว: เมนสเต็ปของเรา สปิริตสีเขียวถูกอัญเชิญ = คอร์วอยด์ 1 เม็ดบนสปิริตสีขาว · Q22474 Lv2 สปิริตที่มี Rush ถูกทำลายโดยเอฟเฟกต์พร้อมกัน 2 ตัว = นำกลับขึ้นมือได้ 1 ตัว', () => {
    const s = setup();
    put(s, 'p1', no('หอคอยน้ำแข็งย้อยกลับหัว'), 0);
    const w = put(s, 'p1', WHITEV, 1);
    const g = card(s, 'p1', GREENV, 'hand');
    const x = settle(summon(s, g), [w]);
    expect(x.cards[w]!.cores).toHaveLength(2);
    const z = setup();
    put(z, 'p1', no('หอคอยน้ำแข็งย้อยกลับหัว'), 2);
    const r1 = put(z, 'p1', RUSHER, 1);
    const r2 = put(z, 'p1', RUSHER, 1);
    const foe = put(z, 'p2', BIG, 1);
    const y = effect(z, 'p2', foe, [{ do: 'destroyAllOpponent', filter: { types: ['spirit'], maxBp: 3000 } }], [r2]);
    expect(y.players.p1.field).not.toContain(r1);
    expect([r1, r2].filter((id) => y.players.p1.hand.includes(id))).toEqual([r2]);
    expect(y.players.p1.trashCards).toContain(r1);
  });
  it('หอคอยน้ำแข็งย้อยกลับหัว Q22476: สปิริตที่ไม่มี Rush ซึ่งถูกทำลายพร้อมกับตัวที่มี Rush ก็เลือกนำกลับได้', () => {
    for (const rushFirst of [true, false]) {
      const z = setup();
      put(z, 'p1', no('หอคอยน้ำแข็งย้อยกลับหัว'), 2);
      const r = rushFirst ? put(z, 'p1', RUSHER, 1) : '';
      const d = put(z, 'p1', DARIU, 1);
      const r2 = rushFirst ? r : put(z, 'p1', RUSHER, 1);
      const foe = put(z, 'p2', BIG, 1);
      const y = effect(z, 'p2', foe, [{ do: 'destroyAllOpponent', filter: { types: ['spirit'], maxBp: 3000 } }], [d]);
      expect(y.players.p1.hand, String(rushFirst)).toContain(d);
      expect(y.players.p1.trashCards, String(rushFirst)).toContain(r2);
    }
    // ไม่มีตัวที่มี Rush ถูกทำลาย = ไม่ทำงาน
    const z = setup();
    put(z, 'p1', no('หอคอยน้ำแข็งย้อยกลับหัว'), 2);
    const d = put(z, 'p1', DARIU, 1);
    const foe = put(z, 'p2', BIG, 1);
    const y = effect(z, 'p2', foe, [{ do: 'destroyAllOpponent', filter: { types: ['spirit'], maxBp: 3000 } }]);
    expect(y.players.p1.trashCards).toContain(d);
  });
  it('เฟลมฟิลด์ Q25119: ระหว่างมีผล สปิริตสลับกับการ์ดในมือไม่ได้', () => {
    const run = (field: boolean) => {
      const s = setup();
      const on = put(s, 'p1', DARIU, 1);
      const h = card(s, 'p1', BIG, 'hand');
      if (field) {
        const m = card(s, 'p2', no('เฟลมฟิลด์'), 'hand');
        s.players.p2.hand = s.players.p2.hand.filter((x) => x !== m);
        s.players.p2.fieldMagics = [m];
      }
      const x = effect(s, 'p1', h, [{ do: 'swapFromHand', filter: { types: ['spirit'] } }]);
      return x.cards[on]!.cardNo;
    };
    expect(run(false)).toBe(BIG);
    expect(run(true)).toBe(DARIU);
  });
  it('ไอซ์เอจชิลด์: ระบุสปิริตคู่แข่ง 1 ตัว ในเทิร์นนี้ไลฟ์เราไม่ลดจากการโจมตีของตัวนั้น · ตัวอื่นยังลดได้', () => {
    const s = setupP2();
    const m = card(s, 'p1', no('ไอซ์เอจชิลด์'), 'hand');
    const a1 = put(s, 'p2', DARIU, 1);
    const a2 = put(s, 'p2', DARIU, 1);
    const life = s.players.p1.life.length;
    let x = p2Attack(s, a1);
    while (x.battle?.flash && x.battle.flash.priority !== 'p1') x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
    x = settle(flashMagic(x, m, 'p1'), [a1]);
    x = p2Finish(x);
    expect(x.players.p1.life).toHaveLength(life);
    x = p2Finish(p2Attack(x, a2));
    expect(x.players.p1.life).toHaveLength(life - 1);
  });
});

describe('BS31 เหลือง', () => {
  const WHITEV = no('ริเวิร์ดฟิน'); // เจ็มขาว = เงื่อนไข Rush ของสีเหลือง
  const ANGEL = no('นางฟ้ามิรันซ่า'); // วิญญาณเทพ คอสต์ 3 BP 2000
  const WEAK = no('ซึบาสะ-ทูไพ'); // BP 1000
  const PRESSURE = no('แองเจลิคเพรสเชอร์'); // เมจิคเหลือง คอสต์ 3: BP-3000
  const LUCIEL = no('สิบปรมาจารย์ดาบ ลูเซียล');
  const GAB = no('อัครทูตสวรรค์ กาเบรียลเลน');
  const setupP2 = (): GameState => {
    const deck = Array<string>(40).fill(DARIU);
    return createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p2', shuffleDecks: false, config: { initialReserve: 14, firstPlayerSkipsAttackStep: false } }).state;
  };
  const toP1Flash = (s: GameState): GameState => {
    let x = s;
    while (x.battle?.flash && x.battle.flash.priority !== 'p1') x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
    return x;
  };

  it('ช็อกโกโรเนะ คอสต์ 0 ไม่มีลดคอสต์ · ไอราวาตาร์: แสดงใบบนสุดเด็ค เป็นการ์ดสปิริตเผ่า [สัตว์มายา] = ขึ้นมือ ไม่ใช่ = ทิ้ง', () => {
    expect([db.get(no('ช็อกโกโรเนะ')).cost, db.get(no('ช็อกโกโรเนะ')).reduction]).toEqual([0, {}]);
    const run = (topNo: string) => {
      const s = setup();
      const h = card(s, 'p1', no('ไอราวาตาร์'), 'hand');
      const t = top(s, 'p1', topNo);
      const x = settle(summon(s, h));
      return [x.players.p1.hand.includes(t), x.players.p1.trashCards.includes(t)];
    };
    expect(run(no('วานรขาว ชาราบะ'))).toEqual([true, false]);
    expect(run(DARIU)).toEqual([false, true]);
  });
  it('Q4059: มิรันซ่า อัญเชิญ = BP-2000 (BP0 ไม่ถูกทำลาย) · สไนเปิล Charge = -1000 เพิ่ม', () => {
    const run = (withCharge: boolean) => {
      const s = setup();
      if (withCharge) put(s, 'p1', no('นางฟ้าสไนเปิล'), 1);
      const h = card(s, 'p1', ANGEL, 'hand');
      const foe = put(s, 'p2', DARIU, 3); // 6000
      const weak = put(s, 'p2', WEAK, 1);
      const x = settle(summon(s, h), [foe]);
      const y = settle(summon(structuredClone(s), h), [weak]);
      return [bpOf(x, foe), bpOf(y, weak), y.players.p2.field.includes(weak)];
    };
    expect(run(false)).toEqual([4000, 0, true]);
    expect(run(true)).toEqual([3000, 0, true]);
  });
  it('Q4061: คอนตัน อัญเชิญ = ในเทิร์นนี้สปิริตคู่แข่งทั้งหมดถือว่าอยู่ที่ Lv1 · Rush เจ็มขาว = นำสปิริตคู่แข่ง 1 ตัวกลับขึ้นมือ', () => {
    const run = (withWhite: boolean) => {
      const s = setup();
      if (withWhite) put(s, 'p1', WHITEV, 1);
      const h = card(s, 'p1', no('สัตว์ร้ายคอนตัน'), 'hand');
      const a = put(s, 'p2', DARIU, 5);
      const b = put(s, 'p2', DARIU, 1);
      const x = settle(summon(s, h), [b]);
      return [cardLevel(x, db, a), bpOf(x, a), x.players.p2.field.length];
    };
    expect(run(false)).toEqual([1, 3000, 2]);
    expect(run(true)).toEqual([1, 3000, 1]);
  });
  it('Q4064: ลูเซียล โจมตี BP-2000 · ขณะรวมร่าง Lv2 ใช้งานการ์ดเมจิคสีเหลืองในมือไม่จ่ายคอสต์ · Lv3 ใช้เมจิคคอสต์ 3 แล้วฟื้นสภาพ', () => {
    const run = (cores: number, bravedNow: boolean) => {
      const s = setup();
      const l = put(s, 'p1', LUCIEL, cores);
      if (bravedNow) brave(s, l, no('จักรกลปืน ทราดอร์')); // [รวมร่าง] โจมตี: นำ BP ≤5000 กลับขึ้นมือ
      const m = card(s, 'p1', PRESSURE, 'hand');
      const foe = put(s, 'p2', BIG, 3); // 20000
      const reserve = s.players.p1.reserve.length;
      const x = settle(attack(toAttack(s), l), [foe]);
      return { bp: bpOf(x, foe), used: x.players.p1.trashCards.includes(m), paid: reserve - x.players.p1.reserve.length, state: x.cards[l]!.state };
    };
    expect(run(2, false)).toEqual({ bp: 18000, used: false, paid: 0, state: 'exhausted' });
    expect(run(2, true)).toEqual({ bp: 15000, used: true, paid: 0, state: 'exhausted' });
    expect(run(3, true)).toEqual({ bp: 15000, used: true, paid: 0, state: 'refresh' });
  });
  it('Q4065–Q4067: นักปราชญ์เพนตัน แอทแท็คสเต็ป เสื่อมสภาพเพื่อถือว่าจ่ายคอสต์เมจิคแล้ว 3 (2 ตัว = 6) · เมนสเต็ปใช้ไม่ได้', () => {
    const s = setup();
    const p1 = put(s, 'p1', no('นักปราชญ์เพนตัน'), 1);
    const p2 = put(s, 'p1', no('นักปราชญ์เพนตัน'), 1);
    const atk = put(s, 'p1', BIG, 1);
    const m = card(s, 'p1', no('เพอร์เพิลเฮซ'), 'hand'); // คอสต์ 6 ลดม่วง 2 (ไม่มีเจ็มม่วง)
    const foe = put(s, 'p2', BIG, 3);
    const use = (g: GameState, ids: string[], pay: number) => applyAction(g, { type: 'useMagic', player: 'p1', cardId: m, timing: 'flash', exhaustForPay: ids, payment: g.players.p1.reserve.filter((c) => !g.cores[c]!.isSoul).slice(0, pay) }, db);
    let x = toP1Flash(settle(attack(toAttack(s), atk)));
    expect(use(structuredClone(x), [p1], 0).ok).toBe(false); // เหลือ 3 ต้องจ่าย
    expect(use(structuredClone(x), [p1], 3).ok).toBe(true);
    const r = use(structuredClone(x), [p1, p2], 0);
    expect(r.ok).toBe(true);
    if (r.ok) {
      const y = settle(r.state, [foe]);
      expect([y.cards[p1]!.state, y.cards[p2]!.state, y.cards[foe]!.cores.length]).toEqual(['exhausted', 'exhausted', 2]);
    }
    // เสื่อมสภาพแล้วใช้ซ้ำไม่ได้ (Q4068)
    x.cards[p1]!.state = 'exhausted';
    expect(use(structuredClone(x), [p1], 3).ok).toBe(false);
    // เมนสเต็ป
    const z = setup();
    const p3 = put(z, 'p1', no('นักปราชญ์เพนตัน'), 1);
    const m2 = card(z, 'p1', no('ดีไวน์ฟิลด์'), 'hand');
    expect(applyAction(z, { type: 'useMagic', player: 'p1', cardId: m2, timing: 'main', exhaustForPay: [p3], payment: [] }, db).ok).toBe(false);
  });
  it('Q4071: เพลูเดีย Holy Life (ไลฟ์ลดจากการโจมตี = คอร์วอยด์วางไลฟ์เรา) · Lv2 สปิริตที่มี Rush ได้รับ Holy Life · Rush เจ็มขาว = ตัวที่มี Holy Life ไม่ถูกป้องกันโดยสปิริต BP ไม่เกินตัวเอง', () => {
    const s = setup();
    const pe = put(s, 'p1', no('เพลูเดีย'), 2); // Lv2 BP 5000
    const r = put(s, 'p1', RUSHER, 1);
    const plain = put(s, 'p1', DARIU, 1);
    const life = s.players.p1.life.length;
    let x = finish(attack(toAttack(s), pe));
    expect(x.players.p1.life).toHaveLength(life + 1);
    x = finish(attack(x, r));
    expect(x.players.p1.life).toHaveLength(life + 2);
    x = finish(attack(x, plain));
    expect(x.players.p1.life).toHaveLength(life + 2);
    const can = (withWhite: boolean, blockerCores: number) => {
      const z = setup();
      if (withWhite) put(z, 'p1', WHITEV, 1);
      const p = put(z, 'p1', no('เพลูเดีย'), 2); // 5000
      const b = put(z, 'p2', DARIU, blockerCores); // 3000 / 6000
      let y = settle(attack(toAttack(z), p));
      while (y.battle?.step === 'flashBeforeBlock' && y.battle.flash) y = act(y, { type: 'passFlash', player: y.battle.flash.priority });
      return applyAction(y, { type: 'declareBlock', player: 'p2', blockerId: b }, db).ok;
    };
    expect([can(false, 1), can(true, 1), can(true, 3)]).toEqual([true, false, true]);
  });
  it('Q4098: กาเบรียลเลน โจมตี สปิริตคู่แข่ง 2 ตัว BP-3000 · Lv2 ถูกทำลายโดยเอฟเฟกต์ของคู่แข่ง = คงอยู่ในรูปแบบฟื้นสภาพ + จั่ว 1 · แพ้เทียบ BP = ถูกทำลายตามปกติ', () => {
    const s = setup();
    const g = put(s, 'p1', GAB, 2, 'exhausted');
    const a = put(s, 'p2', BIG, 1);
    const b = put(s, 'p2', BIG, 1);
    const hand = s.players.p1.hand.length;
    const x = effect(structuredClone(s), 'p2', a, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }]);
    expect([x.players.p1.field.includes(g), x.cards[g]!.state, x.players.p1.hand.length]).toEqual([true, 'refresh', hand + 1]);
    s.cards[g]!.state = 'refresh';
    let y = settle(attack(toAttack(s), g), [a, b]);
    expect([bpOf(y, a), bpOf(y, b)]).toEqual([10000, 10000]);
    y = finish(y, a);
    expect(y.players.p1.field).not.toContain(g);
  });
  it('Q4099 / Q4100: กาเบรียลเลน Lv3 สปิริตเผ่า [วิญญาณเทพ] ของเราถูกป้องกันโดยสปิริต BP ไม่เกิน 3000 ตอนตัดสินผล = ถือว่าไม่ถูกป้องกัน ไลฟ์ลด · ผู้ป้องกัน BP เกิน = เทียบ BP ตามปกติ', () => {
    const run = (blockerCores: number, withGab: boolean) => {
      const s = setup();
      if (withGab) put(s, 'p1', GAB, 4);
      const angel = put(s, 'p1', ANGEL, 1); // 2000
      const b = put(s, 'p2', DARIU, blockerCores);
      const life = s.players.p2.life.length;
      const x = finish(attack(toAttack(s), angel), b);
      return [life - x.players.p2.life.length, x.players.p1.field.includes(angel), x.cards[b]!.state];
    };
    expect(run(1, true)).toEqual([1, true, 'exhausted']);
    expect(run(3, true)).toEqual([0, false, 'exhausted']);
    expect(run(1, false)).toEqual([0, false, 'exhausted']);
  });
  it('คองโกโชกิ: อัญเชิญ = สปิริตคอสต์ไม่เกิน 3 ของคู่แข่งป้องกันไม่ได้ทั้งเทิร์น · Q20239 แจ็คคุริ [รวมร่าง] โจมตีแล้วใช้เมจิค = BP-2000 อีก 1 ตัว', () => {
    const s = setup();
    const h = card(s, 'p1', no('คองโกโชกิ'), 'hand');
    const atk = put(s, 'p1', DARIU, 1);
    const small = put(s, 'p2', DARIU, 1);
    const big = put(s, 'p2', BIG, 1);
    let x = settle(summon(s, h));
    x = settle(attack(toAttack(x), atk));
    while (x.battle?.step === 'flashBeforeBlock' && x.battle.flash) x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
    expect([applyAction(x, { type: 'declareBlock', player: 'p2', blockerId: small }, db).ok, applyAction(x, { type: 'declareBlock', player: 'p2', blockerId: big }, db).ok]).toEqual([false, true]);
    const z = setup();
    const host = put(z, 'p1', vanilla(4), 1);
    brave(z, host, no('แจ็คคุริ'));
    const m = card(z, 'p1', no('เฟลมฟิลด์'), 'hand'); // [Flash] BP+3000
    const foe = put(z, 'p2', BIG, 1);
    let y = toP1Flash(settle(attack(toAttack(z), host)));
    y = settle(flashMagic(y, m), [host, foe]);
    expect(bpOf(y, foe)).toBe(11000);
  });
  it('Q22480: ชิงช้าสวรรค์ปีกนภา สปิริตคู่แข่งกลายเป็น BP0 ครั้งแรกของเทิร์น = จั่ว 1 (ครั้งที่สองไม่จั่ว) · Lv2 สปิริตเผ่า [วิญญาณเทพ] แพ้เทียบ BP ในแอทแท็คสเต็ปของเรา = คอร์วอยด์วางไลฟ์', () => {
    const s = setup();
    put(s, 'p1', no('ชิงช้าสวรรค์ปีกนภา'), 1);
    const src = put(s, 'p1', DARIU, 1);
    const w1 = put(s, 'p2', WEAK, 1);
    const w2 = put(s, 'p2', WEAK, 1);
    const hand = s.players.p1.hand.length;
    let x = effect(s, 'p1', src, [{ do: 'debuffChosenOpponent', amount: 3000, filter: { types: ['spirit'] } }], [w1]);
    expect(x.players.p1.hand).toHaveLength(hand + 1);
    x = effect(x, 'p1', src, [{ do: 'debuffChosenOpponent', amount: 3000, filter: { types: ['spirit'] } }], [w2]);
    expect(x.players.p1.hand).toHaveLength(hand + 1);
    const z = setup();
    put(z, 'p1', no('ชิงช้าสวรรค์ปีกนภา'), 1);
    const angel = put(z, 'p1', ANGEL, 1);
    const wall = put(z, 'p2', BIG, 1);
    const life = z.players.p1.life.length;
    const y = finish(attack(toAttack(z), angel), wall);
    expect(y.players.p1.field).not.toContain(angel);
    expect(y.players.p1.life).toHaveLength(life + 1);
  });
  it('Q22482: งานเลี้ยงแห่งป่าขนม Lv2 คอร์สเต็ปของเรา ไลฟ์ไม่เกิน 2 = นำคอร์ที่ได้ไปวางไลฟ์แทนได้ (2 ใบก็ครั้งเดียว) · ไลฟ์ 3 = ไม่ถาม', () => {
    const run = (lifeLeft: number) => {
      const s = setupP2();
      put(s, 'p1', no('งานเลี้ยงแห่งป่าขนม'), 3);
      put(s, 'p1', no('งานเลี้ยงแห่งป่าขนม'), 3);
      s.players.p1.reserve.push(...s.players.p1.life.splice(lifeLeft));
      const reserve = s.players.p1.reserve.length;
      let x = act(s, { type: 'endMain', player: 'p2' });
      x = act(x, { type: 'endAttackStep', player: 'p2' });
      let asked = 0;
      for (let i = 0; i < 6 && x.choice; i++) {
        if (x.choice.kind === 'option' && x.choice.options.some((o) => o.startsWith('นำคอร์ที่ได้จากคอร์สเต็ป'))) {
          asked++;
          x = option(x, 'นำคอร์ที่ได้จากคอร์สเต็ป');
        } else x = settle(x);
      }
      expect(x.turnPlayer).toBe('p1');
      return [asked, x.players.p1.life.length - lifeLeft, x.players.p1.reserve.length - reserve];
    };
    expect(run(2)).toEqual([1, 1, 0]);
    expect(run(3)).toEqual([0, 0, 1]);
  });
  it('Q22485: ภูเขาเนโกะรอน เมนสเต็ปของเรา สปิริตที่มี Rush ถูกอัญเชิญ = แสดงใบบนสุดเด็ค เบรฟ/เมจิค = ขึ้นมือ · Lv2 เฉพาะเบรฟของสปิริตรวมร่างถูกทำลาย = นำเบรฟนั้นกลับขึ้นมือได้', () => {
    const s = setup();
    put(s, 'p1', no('ภูเขาเนโกะรอน'), 1);
    const h = card(s, 'p1', RUSHER, 'hand');
    const t = top(s, 'p1', PRESSURE);
    const x = settle(summon(s, h));
    expect(x.players.p1.hand).toContain(t);
    const plain = card(x, 'p1', DARIU, 'hand');
    const t2 = top(x, 'p1', PRESSURE);
    const y = settle(summon(x, plain));
    expect(y.players.p1.deck[0]).toBe(t2);
    const z = setup();
    put(z, 'p1', no('ภูเขาเนโกะรอน'), 1);
    const host = put(z, 'p1', BIG, 1);
    const b = brave(z, host, BRAVE);
    const foe = put(z, 'p2', DARIU, 1);
    const w = effect(z, 'p2', foe, [{ do: 'destroyOpponentBrave' } as Step]);
    expect(w.players.p1.field).toContain(host);
    expect(w.players.p1.hand).toContain(b);
  });
  it('Q25137: ดีไวน์ฟิลด์ ทุกคนทิ้งเด็คไม่ได้ และฟื้นสภาพสปิริตด้วยเอฟเฟกต์ไม่ได้ · หมดผลเมื่อไลฟ์เราลดจากการโจมตีของสปิริตคู่แข่ง', () => {
    const s = setup();
    const m = card(s, 'p1', no('ดีไวน์ฟิลด์'), 'hand');
    const mine = put(s, 'p1', DARIU, 1, 'exhausted');
    const foe = put(s, 'p2', DARIU, 1, 'exhausted');
    const x = settle(mainMagic(s, m));
    expect(x.players.p1.fieldMagics).toEqual([m]);
    const decks = [x.players.p1.deck.length, x.players.p2.deck.length];
    let y = effect(structuredClone(x), 'p1', mine, [{ do: 'refreshChosenAlly', filter: { types: ['spirit'] } }, { do: 'mill', count: 2 }]);
    expect([y.cards[mine]!.state, y.players.p1.deck.length, y.players.p2.deck.length]).toEqual(['exhausted', ...decks]);
    y = effect(structuredClone(x), 'p2', foe, [{ do: 'refreshChosenAlly', filter: { types: ['spirit'] } }, { do: 'mill', count: 2 }]);
    expect([y.cards[foe]!.state, y.players.p1.deck.length, y.players.p2.deck.length]).toEqual(['exhausted', ...decks]);
    const z = setupP2();
    const m2 = card(z, 'p1', no('ดีไวน์ฟิลด์'), 'hand');
    z.players.p1.hand = z.players.p1.hand.filter((id) => id !== m2);
    z.players.p1.fieldMagics = [m2];
    const atk = put(z, 'p2', DARIU, 1);
    let w = settle(act(act(z, { type: 'endMain', player: 'p2' }), { type: 'declareAttack', player: 'p2', attackerId: atk }));
    for (let i = 0; i < 6 && w.battle; i++) {
      if (w.battle.flash) w = passFlash(w);
      else if (w.battle.step === 'declareBlock') w = settle(act(w, { type: 'noBlock', player: 'p1' }));
      else break;
    }
    expect(settle(w).players.p1.fieldMagics ?? []).toEqual([]);
  });
  it('Q25139 / Q25140: รีเวอร์ซัลพอยต์ ตอนตัดสินผล จบการต่อสู้โดยไม่เทียบ BP · Rush เจ็มขาว (ตรวจตอนใช้) = ตอนตัดสินผลนำสปิริตคู่แข่ง 1 ตัวกลับขึ้นมือ', () => {
    const run = (withWhite: boolean) => {
      const s = setup();
      if (withWhite) put(s, 'p1', WHITEV, 1);
      const atk = put(s, 'p1', DARIU, 1);
      const m = card(s, 'p1', no('รีเวอร์ซัลพอยต์'), 'hand');
      const wall = put(s, 'p2', BIG, 1);
      const other = put(s, 'p2', DARIU, 1);
      let x = toP1Flash(settle(attack(toAttack(s), atk)));
      x = settle(flashMagic(x, m), [other]);
      expect(x.players.p2.field).toContain(other); // ยังไม่เกิดตอนใช้
      x = finish(x, wall);
      return [x.players.p1.field.includes(atk), x.players.p2.field.length, x.players.p2.hand.some((id) => id === wall || id === other)];
    };
    expect(run(false)).toEqual([true, 2, false]);
    expect(run(true)).toEqual([true, 1, true]);
  });
});

describe('BS31 ฟ้า', () => {
  const REDV = DARIU; // เจ็มแดง = เงื่อนไข Rush ของสีฟ้า
  const BLUEV = no('คราเมน'); // ฟ้า คอสต์ 2 ไม่มีเอฟเฟกต์
  const HOPE = no('อัศวินแห่งแสง โฮป');
  const ZELD = no('เทพประกายศึก เซลด์นาร์ก');
  const NEXUS = no('หอคอยสามยอดดูดาว');
  const burstOf = (color: string) => db.all().find((c) => !!c.burst && c.colors.length === 1 && c.colors[0] === color)!;
  const magicOf = (color: string) => db.all().find((c) => c.type === 'magic' && c.colors.length === 1 && c.colors[0] === color && c.set !== 'BS31')!;
  const setupP2 = (): GameState => {
    const deck = Array<string>(40).fill(DARIU);
    return createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p2', shuffleDecks: false, config: { initialReserve: 14, firstPlayerSkipsAttackStep: false } }).state;
  };
  const toP1Flash = (s: GameState): GameState => {
    let x = s;
    while (x.battle?.flash && x.battle.flash.priority !== 'p1') x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
    return x;
  };

  it('Charge ทิ้งเด็ค: เอเดรียน / ไกอัส / แรนดัล +1 ใบต่อใบ · โฮป Crush ทิ้งเท่า Lv · Q4102 เซลด์นาร์ก Lv2 ทิ้ง 5 + 1', () => {
    const run = (extra: string[], attackerNo: string, cores: number) => {
      const s = setup();
      for (const n of extra) put(s, 'p1', no(n), 1);
      const a = put(s, 'p1', attackerNo, cores);
      const deck = s.players.p2.deck.length;
      return deck - settle(attack(toAttack(s), a)).players.p2.deck.length;
    };
    expect(run([], HOPE, 1)).toBe(1);
    expect(run([], HOPE, 4)).toBe(3);
    expect(run(['องครักษ์แห่งแสง เอเดรียน', 'นักรบแห่งแสง ไกอัส', 'นักสู้แห่งแสง แรนดัล'], HOPE, 1)).toBe(4);
    expect(run([], ZELD, 1)).toBe(5);
    expect(run([], ZELD, 2)).toBe(6);
    expect(run([], no('สิบปรมาจารย์ดาบ เอ็กเบิร์ด'), 1)).toBe(2);
  });
  it('โฮป Lv2 Assault: 1 เสื่อมสภาพเน็กซัสเรา 1 ใบเพื่อฟื้นสภาพ เทิร์นละ 1 ครั้ง', () => {
    const s = setup();
    const h = put(s, 'p1', HOPE, 2);
    const n = put(s, 'p1', NEXUS, 0);
    put(s, 'p1', NEXUS, 0);
    let x = option(attack(toAttack(s), h), '[Assault: 1]');
    x = settle(x, [n]);
    expect([x.cards[h]!.state, x.cards[n]!.state]).toEqual(['refresh', 'exhausted']);
    x = attack(finish(x), h);
    expect(x.choice).toBeNull();
    expect(x.cards[h]!.state).toBe('exhausted');
  });
  it('มิโนตา-คอร์ส: โจมตี = คู่แข่งสั่งใช้เบิร์สสีขาวไม่ได้ในการต่อสู้นี้ (สีอื่นได้) · Rush เจ็มแดง = จั่ว 1', () => {
    const run = (withRed: boolean) => {
      const s = setup();
      if (withRed) put(s, 'p1', REDV, 1);
      const m = put(s, 'p1', no('มิโนตา-คอร์ส'), 1);
      const hand = s.players.p1.hand.length;
      const x = settle(attack(toAttack(s), m));
      expect([burstBlocked(x, db, 'p2', burstOf('white')), burstBlocked(x, db, 'p2', burstOf('red'))]).toEqual([true, false]);
      expect(burstBlocked(finish(x), db, 'p2', burstOf('white'))).toBe(false);
      return x.players.p1.hand.length - hand;
    };
    expect([run(false), run(true)]).toEqual([0, 1]);
  });
  it('Q4078: เอ็กเบิร์ด Lv2 สปิริตที่มี Charge (ที่เลเวลนั้น) ของเราโจมตี = คู่แข่งสั่งใช้เบิร์สสีแดงไม่ได้ · Lv3 ขณะรวมร่าง ทำลายสปิริตคอสต์ไม่เกินคอสต์ตัวเอง', () => {
    const run = (attackerNo: string, cores: number) => {
      const s = setup();
      put(s, 'p1', no('สิบปรมาจารย์ดาบ เอ็กเบิร์ด'), 2);
      const a = put(s, 'p1', attackerNo, cores);
      return burstBlocked(settle(attack(toAttack(s), a)), db, 'p2', burstOf('red'));
    };
    expect(run(CHARGER, 1)).toBe(true);
    expect(run(LATE_CHARGER, 1)).toBe(false);
    expect(run(BLUEV, 1)).toBe(false);
    const s = setup();
    const e = put(s, 'p1', no('สิบปรมาจารย์ดาบ เอ็กเบิร์ด'), 4);
    brave(s, e, no('สัตว์ทะเล กูโร')); // คอสต์ 5 + 4 = 9
    const six = put(s, 'p2', BIG, 1);
    const x = settle(attack(toAttack(s), e), [six]);
    expect(x.players.p2.field).not.toContain(six);
  });
  it('เรสคิวลา: อัญเชิญ = ทำลายสปิริตคอสต์ไม่เกิน 5 · Rush เจ็มแดง = นำการ์ดสปิริตในแทรชขึ้นมือ', () => {
    const run = (withRed: boolean) => {
      const s = setup();
      if (withRed) put(s, 'p1', REDV, 1);
      const h = card(s, 'p1', no('จักรพรรดินีทะเลต่างภพ เรสคิวลา'), 'hand');
      const t = card(s, 'p1', BLUEV, 'trashCards');
      const small = put(s, 'p2', DARIU, 1);
      const big = put(s, 'p2', BIG, 1);
      const x = settle(summon(s, h), [small, t]);
      expect(x.players.p2.field).toEqual([big]);
      return x.players.p1.hand.includes(t);
    };
    expect([run(false), run(true)]).toEqual([false, true]);
  });
  it('เมซ-ไฮดรา: ทุกคนใช้การ์ดเมจิคสีเขียว/ขาว/เหลืองไม่ได้ (เบิร์สยังได้) · Lv2 คู่แข่งนำการ์ดในแทรชขึ้นมือไม่ได้ · Rush เจ็มแดง = เจ็มฟ้า +2', () => {
    const s = setup();
    const mz = put(s, 'p1', no('เมซ-ไฮดรา'), 5);
    for (const p of ['p1', 'p2'] as const) {
      expect([magicBanned(s, p, db, magicOf('green')), magicBanned(s, p, db, magicOf('white')), magicBanned(s, p, db, magicOf('yellow')), magicBanned(s, p, db, magicOf('red'))], p).toEqual([true, true, true, false]);
    }
    expect(burstBlocked(s, db, 'p2', burstOf('white'))).toBe(false);
    expect(fieldSymbols(s, db, 'p1').blue).toBe(1);
    const red = put(s, 'p1', REDV, 1);
    expect(fieldSymbols(s, db, 'p1').blue).toBe(3);
    // คู่แข่งนำการ์ดในแทรชขึ้นมือไม่ได้
    const foe = put(s, 'p2', DARIU, 1);
    const t = card(s, 'p2', DARIU, 'trashCards');
    const mine = card(s, 'p1', DARIU, 'trashCards');
    let x = effect(structuredClone(s), 'p2', foe, [{ do: 'returnFromTrash', filter: { types: ['spirit'] } }]);
    expect(x.players.p2.trashCards).toContain(t);
    x = effect(structuredClone(s), 'p1', red, [{ do: 'returnFromTrash', filter: { types: ['spirit'] } }]);
    expect(x.players.p1.hand).toContain(mine);
    void mz;
  });
  it('Q4103: เซลด์นาร์ก ทิ้งเด็ค 5 ใบ มีการ์ดเมจิคถูกทิ้ง = เจ็มฟ้า +1 (หลายใบก็ +1) ไลฟ์ลด 2', () => {
    const run = (magics: number) => {
      const s = setup();
      const z = put(s, 'p1', ZELD, 1);
      for (let i = 0; i < magics; i++) top(s, 'p2', no('เรดเรย์'));
      const life = s.players.p2.life.length;
      const x = finish(attack(toAttack(s), z));
      return life - x.players.p2.life.length;
    };
    expect([run(0), run(1), run(2)]).toEqual([1, 2, 2]);
  });
  it('Q4104 / Q4106: เซลด์นาร์ก Lv3 ทิ้งเด็คไม่ได้เลยเพราะเอฟเฟกต์ของคู่แข่ง = ฟื้นสภาพได้ เทิร์นละ 3 ครั้ง · ทิ้งได้ / Lv2 / เอฟเฟกต์ของเราเองกัน = ไม่ฟื้น', () => {
    const run = (cores: number, blockerOwner: 'p1' | 'p2' | null) => {
      const s = setup();
      const z = put(s, 'p1', ZELD, cores);
      if (blockerOwner) put(s, blockerOwner, no('สแต็บ ดราก้อน'), 1);
      let x = attack(toAttack(s), z);
      const asked = x.choice?.kind === 'option' && x.choice.options.some((o) => o.startsWith('ฟื้นสภาพสปิริตนี้'));
      if (asked) x = option(x, 'ฟื้นสภาพสปิริตนี้');
      return [asked, settle(x).cards[z]!.state];
    };
    expect(run(5, 'p2')).toEqual([true, 'refresh']);
    expect(run(5, null)).toEqual([false, 'exhausted']);
    expect(run(2, 'p2')).toEqual([false, 'exhausted']);
    expect(run(5, 'p1')).toEqual([false, 'exhausted']);
    // เทิร์นละ 3 ครั้ง
    const s = setup();
    const z = put(s, 'p1', ZELD, 5);
    put(s, 'p2', no('สแต็บ ดราก้อน'), 1);
    let x = toAttack(s);
    let n = 0;
    for (let i = 0; i < 5; i++) {
      if (x.cards[z]!.state !== 'refresh') break;
      x = attack(x, z);
      if (x.choice?.kind === 'option' && x.choice.options.some((o) => o.startsWith('ฟื้นสภาพสปิริตนี้'))) {
        n++;
        x = option(x, 'ฟื้นสภาพสปิริตนี้');
      }
      x = finish(x);
    }
    expect(n).toBe(3);
  });
  it('Q20240 / Q20242: เฟสคินา-อาร์มส์ ไม่มีเจ็ม รวมร่างได้เฉพาะสปิริตที่มี Charge · อัญเชิญ = สปิริตที่มี Charge 1 ตัวถือว่า Lv สูงสุดในเทิร์นนี้ · [รวมร่าง] Crush', () => {
    const def = db.get(no('เฟสคินา-อาร์มส์'));
    expect([def.symbols, def.braveCondition?.textIncludes]).toEqual([{}, 'Charge']);
    const s = setup();
    const c = put(s, 'p1', CHARGER, 1); // Lv1 → Lv3 (BP 8000)
    put(s, 'p1', DARIU, 1);
    const h = card(s, 'p1', no('เฟสคินา-อาร์มส์'), 'hand');
    let x = summon(s, h);
    if (x.choice?.kind === 'card') expect(x.choice.candidates).toEqual([c]);
    x = settle(x, [c]);
    expect([cardLevel(x, db, c), bpOf(x, c)]).toEqual([3, 8000]);
    const z = setup();
    const host = put(z, 'p1', no('นักรบแห่งแสง ไกอัส'), 2); // Lv2 · Charge +1
    brave(z, host, no('เฟสคินา-อาร์มส์'));
    const deck = z.players.p2.deck.length;
    expect(deck - settle(attack(toAttack(z), host)).players.p2.deck.length).toBe(3); // Lv2 + Charge 1
  });
  it('Q20246: กูโร [รวมร่าง] โจมตี = การ์ดเมจิคที่ไม่มี Rush ในมือคู่แข่งไม่มีสัญลักษณ์ลดคอสต์ในการต่อสู้นี้ · การ์ดที่มี Rush ยังลดได้', () => {
    const s = setup();
    const host = put(s, 'p1', vanilla(4), 1);
    brave(s, host, no('สัตว์ทะเล กูโร'));
    for (let i = 0; i < 3; i++) put(s, 'p2', DARIU, 1); // เจ็มแดง 3
    const plain = db.get(no('ชาร์จออร่า')); // แดง คอสต์ 3 ลดแดง 1 ไม่มี Rush
    const rushy = db.get(no('เรดเรย์')); // แดง คอสต์ 5 ลดแดง 2 มี Rush
    expect([payableCost(s, db, 'p2', plain, 3), payableCost(s, db, 'p2', rushy, 5)]).toEqual([2, 3]);
    const x = settle(attack(toAttack(s), host));
    expect([payableCost(x, db, 'p2', plain, 3), payableCost(x, db, 'p2', rushy, 5)]).toEqual([3, 3]);
    expect(payableCost(finish(x), db, 'p2', plain, 3)).toBe(2);
  });
  it('Q22487 / Q22489: สะพานส่งน้ำนิรันดร์ เอฟเฟกต์ [เมื่อสปิริต/เบรฟนี้ถูกอัญเชิญ] ของทุกคนไม่ทำงาน · Lv2 สปิริตเผ่า [วิญญาณนักรบ] ถูกป้องกัน = คอร์วอยด์ 1 เม็ดบนสปิริตเรา', () => {
    const s = setup();
    put(s, 'p2', no('สะพานส่งน้ำนิรันดร์'), 0);
    const h = card(s, 'p1', SUMMONER, 'hand'); // อัญเชิญ: จั่ว 1
    const b = card(s, 'p1', no('ฮิฮิ-โบน'), 'hand'); // เบรฟ: อัญเชิญ จั่ว 1
    const hand = s.players.p1.hand.length;
    let x = settle(summon(s, h));
    x = settle(summon(x, b));
    expect(x.players.p1.hand).toHaveLength(hand - 2);
    const z = setup();
    put(z, 'p1', no('สะพานส่งน้ำนิรันดร์'), 2);
    const w = put(z, 'p1', no('นักรบแห่งแสง ไกอัส'), 1);
    const other = put(z, 'p1', BIG, 1);
    const wall = put(z, 'p2', BIG, 1);
    const y = settle(blockWith(settle(attack(toAttack(z), w)), wall), [other]);
    expect(y.cards[other]!.cores).toHaveLength(2);
  });
  it('ประภาคารสามง่ามฯ: วาง = อัญเชิญการ์ดเบรฟในมือไม่จ่ายคอสต์ ([เมื่อเบรฟนี้ถูกอัญเชิญ] ไม่ทำงาน) · Lv2 แอทแท็คสเต็ปของเรา สปิริตเผ่า [วิญญาณนักรบ] ถือว่า Lv สูงสุด', () => {
    const s = setup();
    const n = card(s, 'p1', no('ประภาคารสามง่ามเรืองแสง'), 'hand');
    const b = card(s, 'p1', no('ฮิฮิ-โบน'), 'hand');
    const hand = s.players.p1.hand.length;
    const res = s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul);
    const cost = payableCost(s, db, 'p1', db.get(s.cards[n]!.cardNo), baseCost(s, db, n));
    const x = settle(act(s, { type: 'deployNexus', player: 'p1', cardId: n, payment: res.slice(0, cost), placement: [] }), [b]);
    expect(x.players.p1.field).toEqual(expect.arrayContaining([n, b]));
    expect(x.players.p1.hand).toHaveLength(hand - 2);
    const z = setup();
    put(z, 'p1', no('ประภาคารสามง่ามเรืองแสง'), 2);
    const w = put(z, 'p1', no('นักรบแห่งแสง ไกอัส'), 1);
    const o = put(z, 'p1', BLUEV, 1);
    expect([cardLevel(z, db, w), cardLevel(z, db, o)]).toEqual([1, 1]);
    const y = toAttack(z);
    expect([cardLevel(y, db, w), cardLevel(y, db, o)]).toEqual([3, 1]);
  });
  it('Q22494: น่านน้ำที่อสูรทะเลสิงสู่ สปิริตที่มี Rush ของเราโจมตี = เลเวลสูงขึ้น 1 · Lv2 แอทแท็คสเต็ป คู่แข่งสั่งใช้เบิร์สสีแดง/เขียว/ขาวไม่ได้ (เมนสเต็ปได้)', () => {
    const s = setup();
    put(s, 'p1', no('น่านน้ำที่อสูรทะเลสิงสู่'), 1);
    const r = put(s, 'p1', RUSHER, 1); // Lv1 3000 → Lv2 4000
    const plain = put(s, 'p1', BLUEV, 1);
    expect(burstBlocked(s, db, 'p2', burstOf('red'))).toBe(false);
    let x = toAttack(s);
    expect([burstBlocked(x, db, 'p2', burstOf('red')), burstBlocked(x, db, 'p2', burstOf('green')), burstBlocked(x, db, 'p2', burstOf('white')), burstBlocked(x, db, 'p2', burstOf('purple'))]).toEqual([true, true, true, false]);
    expect(burstBlocked(x, db, 'p1', burstOf('red'))).toBe(false);
    x = settle(attack(x, r));
    expect(cardLevel(x, db, r)).toBe(2);
    x = settle(attack(finish(x), plain));
    expect(cardLevel(x, db, plain)).toBe(1);
  });
  it('Q25142–Q25145: โอเชียนฟิลด์ แต่ละคนใช้การ์ดเมจิคได้เฉพาะสีที่ตรงกับเจ็มบนฟิลด์ตัวเอง (เน็กซัสนับ · ไม่มีเจ็ม = ใช้ไม่ได้) · นำการ์ดในแทรชของตัวเองขึ้นมือไม่ได้', () => {
    const s = setup();
    const m = card(s, 'p1', no('โอเชียนฟิลด์'), 'hand');
    const mine = put(s, 'p1', BLUEV, 1);
    const x = settle(mainMagic(s, m));
    expect(x.players.p1.fieldMagics).toEqual([m]);
    expect([magicBanned(x, 'p1', db, magicOf('blue')), magicBanned(x, 'p1', db, magicOf('red')), magicBanned(x, 'p2', db, magicOf('red'))]).toEqual([false, true, true]);
    const y = structuredClone(x);
    put(y, 'p2', NEXUS, 0); // เน็กซัสแดงของคู่แข่ง
    expect([magicBanned(y, 'p2', db, magicOf('red')), magicBanned(y, 'p1', db, magicOf('red'))]).toEqual([false, true]);
    const t = card(y, 'p1', DARIU, 'trashCards');
    const w = effect(y, 'p1', mine, [{ do: 'returnFromTrash', filter: { types: ['spirit'] } }]);
    expect(w.players.p1.trashCards).toContain(t);
  });
  it('Q25141: โอเชียนฟิลด์ หมดผลเมื่อไลฟ์เราลดจากการโจมตีของสปิริตคู่แข่ง', () => {
    const z = setupP2();
    const m = card(z, 'p1', no('โอเชียนฟิลด์'), 'hand');
    z.players.p1.hand = z.players.p1.hand.filter((id) => id !== m);
    z.players.p1.fieldMagics = [m];
    const atk = put(z, 'p2', DARIU, 1);
    let w = settle(act(act(z, { type: 'endMain', player: 'p2' }), { type: 'declareAttack', player: 'p2', attackerId: atk }));
    for (let i = 0; i < 6 && w.battle; i++) {
      if (w.battle.flash) w = passFlash(w);
      else if (w.battle.step === 'declareBlock') w = settle(act(w, { type: 'noBlock', player: 'p1' }));
      else break;
    }
    w = settle(w);
    expect(w.players.p1.fieldMagics ?? []).toEqual([]);
    expect(magicBanned(w, 'p1', db, magicOf('white'))).toBe(false);
  });
  it('Q25148: ดับเบิลไบเซ็ปส์ ในเทิร์นนี้สปิริตของเรา 1 ตัวเลเวลสูงขึ้น 2 หรือ 1 เลเวล (เลือกได้)', () => {
    const run = (pick: string) => {
      const s = setup();
      const a = put(s, 'p1', DARIU, 1); // Lv1 3000 · Lv2 6000 · Lv3 8000
      const m = card(s, 'p1', no('ดับเบิลไบเซ็ปส์'), 'hand');
      let x = toP1Flash(settle(attack(toAttack(s), a)));
      x = flashMagic(x, m);
      if (x.choice?.kind === 'card') x = choose(x, a);
      x = settle(option(x, pick));
      return [cardLevel(x, db, a), bpOf(x, a)];
    };
    expect(run('เลเวลสูงขึ้น 2')).toEqual([3, 8000]);
    expect(run('เลเวลสูงขึ้น 1')).toEqual([2, 6000]);
    expect(run('ไม่เพิ่ม')).toEqual([1, 3000]);
  });
  it('โพไซดอนแครช: ทำลายสปิริตคอสต์ 5/8/11 ที่มีเอฟเฟกต์เบิร์สทั้งหมด (ทั้งสองฝ่าย) · Rush เจ็มแดง = ทำลายสปิริต BP ไม่เกิน 3000 ทั้งหมด', () => {
    const B5 = no('นินจาเขี้ยวพิศวง จากัน'); // คอสต์ 5 มีเบิร์ส
    const B6 = no('นินจาชั้นสูงแห่งมารวายุ ไฮวินด์'); // คอสต์ 6 มีเบิร์ส
    const run = (withRed: boolean) => {
      const s = setup();
      const atk = put(s, 'p1', withRed ? REDV : BIG, 3); // DARIU Lv2 6000 (ไม่โดน BP ≤3000)
      const mine5 = put(s, 'p1', B5, 3);
      const m = card(s, 'p1', no('โพไซดอนแครช'), 'hand');
      const foe5 = put(s, 'p2', B5, 3);
      const foe6 = put(s, 'p2', B6, 3);
      const weak = put(s, 'p2', DARIU, 1); // BP 3000
      let x = toP1Flash(settle(attack(toAttack(s), atk)));
      x = settle(flashMagic(x, m));
      return [x.players.p1.field.includes(mine5), x.players.p2.field.includes(foe5), x.players.p2.field.includes(foe6), x.players.p2.field.includes(weak)];
    };
    expect(run(false)).toEqual([false, false, true, true]);
    expect(run(true)).toEqual([false, false, true, false]);
  });
});
