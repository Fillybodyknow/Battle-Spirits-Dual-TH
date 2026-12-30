/** ชุด PR01 = โปรโมยุค Double Drive (P16 / PX16 / SJ16) */
import { describe, expect, it } from 'vitest';
import { loadAllCards, validateDeck } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src';
import { baseCost, canAttackWith, cardLevel, currentBp, fieldSymbols, isSealed, levelDef, payableCost } from '../src/rules';

const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const DARIU = no('มุฉะดาริว'); // สีแดง คอสต์ 1 BP 3000 (Core 1/3/5) ไม่มีเอฟเฟกต์
const pr = db.all().filter((c) => c.set === 'PR01');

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
  const id = `pr-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `pr-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: false };
    return coreId;
  });
  s.cards[id] = { id, cardNo, owner: player, state, cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function card(s: GameState, player: PlayerId, cardNo: string, zone: 'hand' | 'trashCards'): string {
  const id = `pr-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player][zone].push(id);
  return id;
}
/** เบรฟรวมร่างกับ host */
function brave(s: GameState, host: string, cardNo: string): string {
  const id = `pr-card-${++seq}`;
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
const JACKAL = no('แจ็คคอล');
const BLUE = vanilla(1, 'blue');
const GREEN = vanilla(2, 'green');
const WHITE = vanilla(2, 'white');

describe('ข้อมูลชุด PR01', () => {
  it('มี 54 ใบ และทุกบรรทัดเอฟเฟกต์มีสคริปต์', () => {
    expect(pr).toHaveLength(54);
    for (const c of pr) expect(c.effects.filter((e) => (e as { manual?: boolean }).manual), c.name).toEqual([]);
    for (const c of pr) expect(c.abilities.length, c.name).toBeGreaterThan(0);
  });
});

describe('เน็กซัสฤดูกาล (วันที่จริงตอนเริ่มเกม)', () => {
  it('ฤดูหนาว: 1 ธ.ค.–29 ก.พ. (ข้ามปี) ฟื้นสภาพสปิริตสีขาวทั้งหมดในเอนด์สเต็ป', () => {
    const run = (date?: number) => {
      const s = setup(date);
      put(s, 'p1', no('ฤดูหนาว ไปแข่งสกีบนภูเขาหิมะ'), 0);
      const w = put(s, 'p1', WHITE, 1, 'exhausted');
      const r = put(s, 'p1', DARIU, 1, 'exhausted');
      const x = settle(act(toAttack(s), { type: 'endAttackStep', player: 'p1' }));
      return [x.cards[w]!.state, x.cards[r]!.state];
    };
    for (const d of [1201, 1231, 101, 229]) expect(run(d), String(d)).toEqual(['refresh', 'exhausted']);
    for (const d of [1130, 301, undefined]) expect(run(d), String(d)).toEqual(['exhausted', 'exhausted']);
  });
  it('ฤดูใบไม้ผลิ: เลือกลงแบบเสื่อมสภาพ = เสื่อมสภาพสปิริตคู่แข่ง · นอกฤดูไม่ถาม', () => {
    const run = (date: number) => {
      const s = setup(date);
      put(s, 'p1', no('วันชมซากุระในฤดูใบไม้ผลิ'), 0);
      const e = put(s, 'p2', DARIU, 1);
      const g = card(s, 'p1', GREEN, 'hand');
      return { s: summon(s, g), e, g };
    };
    const a = run(415);
    const x = settle(option(a.s, 'อัญเชิญในรูปแบบเสื่อมสภาพ'));
    expect([x.cards[a.g]!.state, x.cards[a.e]!.state]).toEqual(['exhausted', 'exhausted']);
    const y = option(run(415).s, 'ไม่ใช้');
    expect(y.choice).toBeNull();
    expect(run(601).s.choice).toBeNull();
  });
  it('ฤดูร้อน: สปิริตฟ้าถูกทำลาย → ทิ้งเด็คคู่แข่ง 1 ใบ ถ้าเป็นสปิริต = คงอยู่แบบเสื่อมสภาพ', () => {
    const run = (date: number, topCard: string) => {
      const s = setup(date);
      put(s, 'p1', no('ฤดูร้อน ไปเล่นทะเลกันเถอะ'), 0);
      const b = put(s, 'p1', BLUE, 1);
      const e = put(s, 'p2', vanilla(5), 5);
      top(s, 'p2', topCard);
      let x = attack(toAttack(s), b);
      while (x.battle?.flash) x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
      x = act(x, { type: 'declareBlock', player: 'p2', blockerId: e });
      x = passFlash(x);
      return { on: x.players.p1.field.includes(b), state: x.cards[b]!.state, trash: x.players.p2.trashCards.length };
    };
    expect(run(715, DARIU)).toMatchObject({ on: true, state: 'exhausted', trash: 1 });
    expect(run(715, no('ฤดูหนาว ไปแข่งสกีบนภูเขาหิมะ'))).toMatchObject({ on: false, trash: 1 });
    expect(run(901, DARIU)).toMatchObject({ on: false, trash: 0 });
  });
  it('ฤดูร้อน Lv2: คอสต์ Lv2 ของสปิริตสีฟ้า = 2 (ไม่ขึ้นกับวันที่ · สีอื่นไม่เปลี่ยน)', () => {
    const s = setup();
    const n = put(s, 'p1', no('ฤดูร้อน ไปเล่นทะเลกันเถอะ'), 0);
    const m = put(s, 'p1', no('มิโนคาโมชิกะ'), 2);
    const r = put(s, 'p1', DARIU, 2);
    expect(cardLevel(s, db, m)).toBe(1);
    s.cards[n]!.cores = s.players.p1.reserve.splice(0, 1);
    expect([cardLevel(s, db, m), cardLevel(s, db, r)]).toEqual([2, 1]);
    expect(levelDef(s, db, m).levels.map((l) => l.cores)).toEqual([1, 2, 5]);
  });
  it('ฤดูใบไม้ร่วง: ขอบเขตทำลาย BP ของสปิริตสีแดง +3000', () => {
    const run = (date: number) => {
      const s = setup(date);
      put(s, 'p1', no('ฤดูใบไม้ร่วง ไปชมใบไม้แดง'), 0);
      const e = put(s, 'p2', DARIU, 3);
      const j = put(s, 'p1', JACKAL, 1);
      expect(bpOf(s, e)).toBeGreaterThan(3000);
      expect(bpOf(s, e)).toBeLessThanOrEqual(6000);
      return settle(attack(toAttack(s), j)).players.p2.field.includes(e);
    };
    expect(run(1001)).toBe(false);
    expect(run(1201)).toBe(true);
  });
  it('พิธีจบการศึกษา: ก.พ.–มี.ค. วางแล้วเด้งสปิริตคอสต์ 7+ และจั่ว 1', () => {
    const run = (date: number) => {
      const s = setup(date);
      const e = put(s, 'p2', no('จักรพรรดิเทพโบราณแห่งวาฬ เอลดาเรโอ'), 1);
      const n = card(s, 'p1', no('พิธีจบการศึกษาแห่งน้ำตา'), 'hand');
      const hand = s.players.p1.hand.length;
      const pay = s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul).slice(0, payableCost(s, db, 'p1', db.get(s.cards[n]!.cardNo)));
      const x = settle(act(s, { type: 'deployNexus', player: 'p1', cardId: n, payment: pay, placement: [] } as never));
      return [x.players.p2.hand.includes(e), x.players.p1.hand.length - hand];
    };
    expect(run(315)).toEqual([true, 0]);
    expect(run(415)).toEqual([false, -1]);
  });
});

describe('Seal', () => {
  it('เบิร์สหลัง Seal: เปิดได้ทั้งเรา Seal และคู่แข่ง Seal (ต้องจ่ายโซลคอร์)', () => {
    const s = setup();
    const j = put(s, 'p1', no('จักรพรรดิเทพไร้มายา เซมเรียส'), 1);
    soulOn(s, j);
    const b = card(s, 'p2', no('จักรพรรดิเทพโบราณแห่งเสือดาว ไบรกัน'), 'hand');
    s.players.p2.hand.pop();
    s.players.p2.burst = b;
    let x = option(attack(toAttack(s), j), 'Seal');
    expect(isSealed(x, 'p1')).toBe(true);
    for (let i = 0; i < 6 && x.choice && x.choice.player !== 'p2'; i++) x = settle(x);
    expect(x.choice?.player).toBe('p2');
    x = settle(x);
    expect(x.players.p2.field).toContain(b);
  });
  it('แจ็คคอล: ทำลายตามจำนวนเจ้าสมิง + จั่วระหว่าง Seal', () => {
    const s = seal(setup(), 'p1');
    const j = put(s, 'p1', JACKAL, 1);
    put(s, 'p1', JACKAL, 1);
    const es = [1, 2, 3].map(() => put(s, 'p2', DARIU, 1));
    const hand = s.players.p1.hand.length;
    const x = settle(attack(toAttack(s), j));
    expect(es.filter((e) => x.players.p2.field.includes(e))).toHaveLength(1);
    expect(x.players.p1.hand.length).toBe(hand + 1);
  });
  it('เซมเรียส: Lv2 ระหว่าง Seal BP+10000 · ไม่ Seal = ปกติ', () => {
    const s = setup();
    const j = put(s, 'p1', no('จักรพรรดิเทพไร้มายา เซมเรียส'), 3);
    expect(bpOf(s, j)).toBe(7000);
    expect(bpOf(seal(s, 'p1'), j)).toBe(17000);
  });
  it('มิโนคาโมชิกะ: ระหว่าง Seal เจ็มเป็นฟ้า 2 เม็ด เฉพาะตัวเอง', () => {
    const s = seal(setup(), 'p1');
    const m = put(s, 'p1', no('มิโนคาโมชิกะ'), 3);
    put(s, 'p1', DARIU, 1);
    expect(m && fieldSymbols(s, db, 'p1')).toMatchObject({ blue: 2, red: 1 });
  });
  it('ไนท์สวอลโลว์: คอสต์ 2 เฉพาะแอทแท็คสเต็ประหว่าง Seal', () => {
    const s = seal(setup(), 'p1');
    const n = card(s, 'p1', no('ไนท์สวอลโลว์'), 'hand');
    const cost = (x: GameState) => baseCost(x, db, n);
    expect(cost(s)).toBe(4);
    expect(cost(toAttack(s))).toBe(2);
  });
  it('เอ็กซ์ซี้ด-บลู: ทำลายได้ = ฟื้นสภาพ เทิร์นละ 1 ครั้ง', () => {
    const s = seal(setup(), 'p1');
    const j = put(s, 'p1', no('อาชาเทพสีคราม เอ็กซ์ซี้ด-บลู'), 1);
    put(s, 'p2', DARIU, 1);
    put(s, 'p2', DARIU, 1);
    let x = settle(attack(toAttack(s), j));
    expect(x.cards[j]!.state).toBe('refresh');
    x = passFlash(x);
    if (x.battle) x = passFlash(settle(act(x, { type: 'noBlock', player: 'p2' })));
    x = settle(attack(x, j));
    expect(x.players.p2.field).toHaveLength(0);
    expect(x.cards[j]!.state).toBe('exhausted');
  });
  it('สการ์เล็ต: ระหว่าง Seal ทำลาย BP 5000 ตอนเริ่มแอทแท็คสเต็ป · ไลฟ์ที่ลดไปวอยด์', () => {
    const s = seal(setup(), 'p1');
    const j = put(s, 'p1', no('ราชามังกรสีชาด อุโรโวเรียส-สการ์เล็ต'), 2);
    const e = put(s, 'p2', DARIU, 1);
    let x = toAttack(s);
    expect(x.choice?.kind).toBe('option');
    x = settle(x);
    expect(x.players.p2.field).not.toContain(e);
    const [life, reserve] = [x.players.p2.life.length, x.players.p2.reserve.length];
    x = passFlash(attack(x, j));
    if (x.battle) x = passFlash(settle(act(x, { type: 'noBlock', player: 'p2' })));
    expect(x.players.p2.life.length).toBeLessThan(life);
    expect(x.players.p2.reserve.length).toBe(reserve);
  });
});

describe('เมื่อถูกอัญเชิญ / โจมตี', () => {
  it('บลัดโบน: ปกติ = สปิริตคอสต์ ≤3 ตัวละ 1 เม็ด · จ่ายด้วยโซลคอร์ = 1 เม็ดบนฟิลด์', () => {
    const run = (soul: boolean) => {
      const s = setup();
      const es = [put(s, 'p2', DARIU, 2), put(s, 'p2', DARIU, 2), put(s, 'p2', JACKAL, 2)];
      const x = settle(summon(s, card(s, 'p1', no('มังกรมรณะดำ บลัดโบน'), 'hand'), { soul }));
      return es.map((e) => x.cards[e]!.cores.length);
    };
    const jackalCost = db.get(JACKAL).cost;
    expect(run(false)).toEqual([1, 1, jackalCost <= 3 ? 1 : 2]);
    expect(run(true).reduce((a, b) => a + b)).toBe(5);
  });
  it('วิกตอรี่-กริฟฟิน: ทำลาย BP ≤5000 ทั้งหมด + คอร์ตามจำนวน', () => {
    const s = setup();
    put(s, 'p2', DARIU, 1);
    put(s, 'p2', DARIU, 1);
    const g = card(s, 'p1', no('จักรพรรดิสมิงลำดับที่เจ็ด วิกตอรี่-กริฟฟิน'), 'hand');
    const x = settle(summon(s, g));
    expect(x.players.p2.field).toHaveLength(0);
    expect(x.cards[g]!.cores).toHaveLength(3);
  });
  it('บลูเบรอส: คอสต์ 1/2/3 อย่างละ 1 · ระหว่าง Seal ทิ้งเด็ค 2 ใบต่อตัว', () => {
    const s = seal(setup(), 'p1');
    put(s, 'p2', vanilla(1), 1);
    put(s, 'p2', vanilla(1), 1);
    put(s, 'p2', vanilla(3), 1);
    const deck = s.players.p2.deck.length;
    const x = settle(summon(s, card(s, 'p1', no('สัตว์ดีเดือดลำดับที่หก บลูเบรอส'), 'hand')));
    expect(x.players.p2.field).toHaveLength(1);
    expect(deck - x.players.p2.deck.length).toBe(4);
  });
  it('โรโลโนะ-: ทำลายการ์ดฝั่งเราอื่น ๆ ทั้งหมด ไม่โดนคู่แข่ง · โจมตีไม่ได้', () => {
    const s = setup();
    const mine = put(s, 'p1', DARIU, 1);
    const nexus = put(s, 'p1', no('ฤดูหนาว ไปแข่งสกีบนภูเขาหิมะ'), 0);
    const opp = put(s, 'p2', DARIU, 1);
    const g = card(s, 'p1', no('จอมมารสวรรค์ ก็อด-เซคส์ -รูปแบบโรโลโนะ-'), 'hand');
    s.players.p1.reserve.push(...s.players.p2.reserve.splice(1).map((c) => ((s.cores[c]!.owner = 'p1'), c)));
    const x = settle(summon(s, g));
    expect(x.players.p1.field).toEqual([g]);
    expect(x.players.p1.trashCards).toEqual(expect.arrayContaining([mine, nexus]));
    expect(x.players.p2.field).toContain(opp);
    expect(canAttackWith(toAttack(x), db, g)).toBe(false);
  });
  it('สตีมดราก้อน: จักรพรรดิเทพถูกอัญเชิญ → ลงจากมือฟรี ไม่ซ้ำสองใบ', () => {
    const s = setup();
    const a = card(s, 'p1', no('มังกรไอน้ำ สตีมดราก้อน'), 'hand');
    const b = card(s, 'p1', no('มังกรไอน้ำ สตีมดราก้อน'), 'hand');
    let x = summon(s, card(s, 'p1', no('จักรพรรดิเทพไร้มายา เซมเรียส'), 'hand'));
    x = settle(x);
    expect([a, b].filter((c) => x.players.p1.field.includes(c))).toHaveLength(1);
  });
  it('เอ็กซ์ซี้ดร้า: Spirit Soul แดง ใช้ลดคอสต์ตอนอัญเชิญอัลติเมทเท่านั้น', () => {
    const s = setup();
    const ult = db.all().find((c) => c.type === 'ultimate' && (c.reduction.red ?? 0) >= 2)!;
    const cost = () => payableCost(s, db, 'p1', ult);
    put(s, 'p1', no('เอ็กซ์ซี้ดร้า'), 1);
    expect(ult.cost - cost()).toBe(2);
    expect(fieldSymbols(s, db, 'p1')).toMatchObject({ red: 1 });
  });
  it('บรัม-ซันด์-นัวร์: Soul Drive ส่งคอร์ใบละ 2 ลงแทรช และรีเฟรชสเต็ปถัดไปคอร์ในแทรชไม่กลับ', () => {
    const s = setup();
    const u = put(s, 'p1', no('ดยุคแห่งเพลิงนรก บรัม-ซันด์-นัวร์'), 1);
    soulOn(s, u);
    const e = put(s, 'p2', DARIU, 3);
    const n = put(s, 'p2', no('ฤดูหนาว ไปแข่งสกีบนภูเขาหิมะ'), 2);
    let x = settle(attack(toAttack(s), u));
    expect([x.cards[e]!.cores.length, x.cards[n]!.cores.length, x.players.p2.trashCores.length]).toEqual([1, 0, 4]);
    x = passFlash(x);
    if (x.battle) x = passFlash(settle(act(x, { type: 'noBlock', player: 'p2' })));
    x = settle(act(x, { type: 'endAttackStep', player: 'p1' }));
    expect(x.turnPlayer).toBe('p2');
    expect(x.players.p2.trashCores).toHaveLength(4);
  });
  it('ทันโปโปะ: เบิร์สหลังถูกโจมตี สปิริตคู่แข่งเป็น BP0 ทั้งเทิร์น แล้วลงสนาม', () => {
    const s = setup();
    const a = put(s, 'p1', DARIU, 1);
    const b = card(s, 'p2', no('ราชันบุปผา ทันโปโปะ'), 'hand');
    s.players.p2.hand.pop();
    s.players.p2.burst = b;
    const x = settle(attack(toAttack(s), a));
    expect(x.players.p2.field).toContain(b);
    expect(bpOf(x, a)).toBe(0);
    expect(x.players.p1.field).toContain(a);
  });
});

describe('PX16 จักรพรรดิเทพโบราณ', () => {
  it('เอลดาเรโอ: ถอด 3 เม็ด สูญสลาย = จั่ว 3', () => {
    const s = setup();
    put(s, 'p2', DARIU, 3);
    const c = card(s, 'p1', no('จักรพรรดิเทพโบราณแห่งวาฬ เอลดาเรโอ'), 'hand');
    const hand = s.players.p1.hand.length;
    const x = settle(summon(s, c));
    expect(x.players.p2.field).toHaveLength(0);
    expect(x.players.p1.hand.length).toBe(hand + 2);
  });
  it('มาร์คอล: เด้งตามจำนวนจักรพรรดิเทพ/สิบมงกุฎของเรา (นับตัวเอง)', () => {
    const s = setup();
    put(s, 'p1', no('จักรพรรดิเทพไร้มายา เซมเรียส'), 1);
    [1, 2, 3].forEach(() => put(s, 'p2', DARIU, 1));
    const x = settle(summon(s, card(s, 'p1', no('จักรพรรดิเทพโบราณแห่งแพะภูเขา มาร์คอล'), 'hand')));
    expect(x.players.p2.field).toHaveLength(1);
  });
  it('ทสึอิตาจิ: คอร์ในแทรชไปไลฟ์ สูงสุด 3 · ตัวเลือกตามจำนวนที่มี', () => {
    const s = setup();
    const c = card(s, 'p1', no('จักรพรรดิเทพโบราณแห่งเพียงพอน ทสึอิตาจิ'), 'hand');
    const life = s.players.p1.life.length;
    const x = summon(s, c);
    expect(x.choice?.kind === 'option' && x.choice.options).toHaveLength(4);
    expect(option(x, 'นำคอร์ในแทรช 3').players.p1.life.length).toBe(life + 3);
    expect(option(x, 'ไม่ใช้').players.p1.life.length).toBe(life);
  });
  it('เอนเชียนต์-บัฟฟา: ทำลายคอสต์ 7+ เท่านั้น', () => {
    const s = setup();
    const big = put(s, 'p2', no('จักรพรรดิเทพโบราณแห่งวาฬ เอลดาเรโอ'), 1);
    const small = put(s, 'p2', DARIU, 1);
    const x = settle(summon(s, card(s, 'p1', no('จักรพรรดิเทพโบราณแห่งควายป่า เอนเชียนต์-บัฟฟา'), 'hand')));
    expect(x.players.p2.field).toEqual([small]);
    expect(x.players.p2.trashCards).toContain(big);
  });
  it('การ์ดาร่า: วางคอร์จากวอยด์ 3 เม็ด · จบการต่อสู้ระหว่าง Seal ส่งไลฟ์ 1 แล้วฟื้นสภาพ', () => {
    const s = seal(setup(), 'p1');
    const c = put(s, 'p1', no('จักรพรรดิเทพโบราณแห่งวิหคเทพ การ์ดาร่า'), 5);
    const life = s.players.p2.life.length;
    let x = settle(attack(toAttack(s), c));
    x = passFlash(x);
    if (x.battle) x = settle(passFlash(settle(act(x, { type: 'noBlock', player: 'p2' }))));
    x = settle(x);
    expect(x.cards[c]!.state).toBe('refresh');
    expect(life - x.players.p2.life.length).toBeGreaterThanOrEqual(2);
  });
  it('ไบรกัน: โจมตีระหว่าง Seal จั่ว 1 + ฟื้นสภาพ เทิร์นละ 1 ครั้ง', () => {
    const s = seal(setup(), 'p1');
    const c = put(s, 'p1', no('จักรพรรดิเทพโบราณแห่งเสือดาว ไบรกัน'), 3);
    const hand = s.players.p1.hand.length;
    let x = settle(attack(toAttack(s), c));
    expect([x.cards[c]!.state, x.players.p1.hand.length]).toEqual(['refresh', hand + 1]);
    x = passFlash(x);
    if (x.battle) x = passFlash(settle(act(x, { type: 'noBlock', player: 'p2' })));
    x = settle(attack(x, c));
    expect([x.cards[c]!.state, x.players.p1.hand.length]).toEqual(['exhausted', hand + 2]);
  });
});

describe('การ์ดอื่นในชุด', () => {
  it('ซาวาเอล: เปิดด้วย Friend คอสต์ 3 = อัญเชิญได้ (คอสต์จริง 6)', () => {
    const friend = db.all().find((c) => c.type === 'spirit' && c.effects.some((e: unknown) => /^Friend.*คอสต์ [\d/]*3/.test((e as { text: string }).text) && (e as { text: string }).text.includes('โจมตี')))!;
    const s = setup();
    const a = put(s, 'p1', friend.cardNo, friend.levels.at(-1)!.cores);
    const t = top(s, 'p1', no('[บุปผาวารีในฝัน] ซาวาเอล'));
    expect(settle(attack(toAttack(s), a)).players.p1.field).toContain(t);
  });
  it('เบลเจียน: คอร์จากวอยด์ 1 · มีจักรพรรดิเทพ/สิบมงกุฎตัวอื่น = 2', () => {
    const run = (other: boolean) => {
      const s = setup();
      const c = put(s, 'p1', no('สัตว์กระโดดลำดับที่สิบ เบลเจียน'), 1);
      if (other) put(s, 'p1', no('จักรพรรดิเทพไร้มายา เซมเรียส'), 1);
      const n = s.players.p1.reserve.length;
      return settle(attack(toAttack(s), c)).players.p1.reserve.length - n;
    };
    expect([run(false), run(true)]).toEqual([1, 2]);
  });
  it('สองผู้กล้า: อัญเชิญเอ็กซ์ซี้ด แล้วเกล-ฟีนิกซ์ต่อได้', () => {
    const s = setup();
    const m = card(s, 'p1', no('การผจญภัยครั้งใหญ่ของสองผู้กล้า!'), 'hand');
    const ex = card(s, 'p1', no('สิบสองจักรพรรดิเทพแห่งปีมะเมีย เอ็กซ์ซี้ด'), 'hand');
    const ph = card(s, 'p1', no('สิบสองจักรพรรดิเทพแห่งปีระกา เกล-ฟีนิกซ์'), 'hand');
    const pay = s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul).slice(0, payableCost(s, db, 'p1', db.get(s.cards[m]!.cardNo)));
    const x = settle(act(s, { type: 'useMagic', player: 'p1', cardId: m, timing: 'main', payment: pay } as never), [ex, ph]);
    expect(x.players.p1.field).toEqual(expect.arrayContaining([ex, ph]));
  });
  it('จาโคมินา: จ่ายด้วยโซลคอร์ = เด้งแทน · ปกติ = เปิด 4 ใบ ที่เหลือลงแทรช', () => {
    const run = (soul: boolean) => {
      const s = setup();
      const e = put(s, 'p2', DARIU, 1);
      const x = settle(summon(s, card(s, 'p1', no('[สาวดาบศักดิ์สิทธิ์] จาโคมินา-คิท'), 'hand'), { soul }));
      return [x.players.p2.hand.includes(e), x.players.p1.trashCards.length];
    };
    expect(run(true)).toEqual([true, 0]);
    expect(run(false)).toEqual([false, 4]);
  });
  it('บูบูแมน: Mealtiply ลงบูบูแมนอีกใบจากเด็ค', () => {
    const s = setup();
    const t = top(s, 'p1', no('บูบูแมน'));
    const x = option(summon(s, card(s, 'p1', no('บูบูแมน'), 'hand')), 'Mealtiply');
    expect(x.choice).toMatchObject({ kind: 'multiSummon', max: 1, candidates: [t] });
    const core = x.players.p1.reserve.find((c) => !x.cores[c]!.isSoul)!;
    expect(choose(x, { summons: [{ cardId: t, cores: [core] }] } as never).players.p1.field).toContain(t);
  });
  it('Q18003: บูบูแมน ใส่ในเด็คได้ไม่เกิน 20 ใบ', () => {
    const filler = db.all().filter((c) => c.set === 'BS01' && c.type === 'spirit').slice(0, 10).map((c) => ({ cardNo: c.cardNo, count: 3 }));
    const deck = (n: number) => validateDeck([...filler, { cardNo: no('บูบูแมน'), count: n }], db);
    expect(deck(20).errors.filter((e) => e.code === 'TOO_MANY_COPIES')).toEqual([]);
    expect(deck(21).errors.filter((e) => e.code === 'TOO_MANY_COPIES')).toHaveLength(1);
  });
  it('สเลด-บลิทเซน / สตาร์-แคมเบล: คอร์ตอนลง · Accel นำแปรรูปขึ้นมือ', () => {
    const s = setup();
    const c = card(s, 'p1', no('สมิงจักรกลลำดับที่สิบ สเลด-บลิทเซน'), 'hand');
    expect(settle(summon(s, c)).cards[c]!.cores).toHaveLength(2);
    const z = setup();
    const a = card(z, 'p1', no('สัตว์ดวงดาวลำดับที่สาม สตาร์-แคมเบล'), 'hand');
    const t = card(z, 'p1', no('บูบูแมน'), 'trashCards');
    const pay = z.players.p1.reserve.filter((x) => !z.cores[x]!.isSoul).slice(0, 4);
    const x = settle(act(z, { type: 'accel', player: 'p1', cardId: a, payment: pay } as never));
    expect(x.players.p1.hand).toContain(t);
    expect(x.shownCards).toContain(a);
  });
});

/** Q&A ทางการรายการ์ด (battlespirits.com/faq) */
describe('ตาม Q&A ทางการ', () => {
  it('Q24386: Lv2 คอสต์ 2 แต่ Lv1 ถูกเพิ่มเป็น 3 → คอร์ 2 สูญสลาย · คอร์ 3 = Lv2', () => {
    const boost = (n: number) => {
      const s = setup();
      s.players.p1.field = [];
      put(s, 'p1', no('ฤดูร้อน ไปเล่นทะเลกันเถอะ'), 1);
      const m = put(s, 'p1', no('มิโนคาโมชิกะ'), n);
      // Lv คอสต์ +2 ในเทิร์นนี้จากอัลติเมทของคู่แข่ง
      s.turnLevelBoosts = [{ target: 'p1', amount: 2, turn: s.turn, filter: { types: ['spirit'] }, by: m, source: 0 }];
      return cardLevel(s, db, m);
    };
    expect([boost(2), boost(3)]).toEqual([0, 2]);
  });
  it('Q24388: ฤดูใบไม้ร่วง Lv2 สองใบ = จั่ว 3 ก่อน แล้วค่อยทิ้ง 2', () => {
    const s = setup();
    put(s, 'p2', no('ฤดูใบไม้ร่วง ไปชมใบไม้แดง'), 2);
    put(s, 'p2', no('ฤดูใบไม้ร่วง ไปชมใบไม้แดง'), 2);
    const hand = s.players.p2.hand.length;
    let x = act(act(s, { type: 'endMain', player: 'p1' }), { type: 'endAttackStep', player: 'p1' });
    expect(x.players.p2.hand.length).toBe(hand + 3);
    x = settle(x);
    expect(x.players.p2.hand.length).toBe(hand + 1);
  });
  it('Q17994: ทันโปโปะคุ้มเบิร์ส = เซ็ทใบใหม่ทับไม่ได้ · ไม่มีเบิร์ส = เซ็ทได้', () => {
    const s = setup();
    put(s, 'p1', no('ราชันบุปผา ทันโปโปะ'), 3);
    const c = card(s, 'p1', no('จักรพรรดิเทพโบราณแห่งเสือดาว ไบรกัน'), 'hand');
    expect(act(s, { type: 'setBurst', player: 'p1', cardId: c }).players.p1.burst).toBe(c);
    s.players.p1.burst = card(s, 'p1', DARIU, 'hand');
    s.players.p1.hand.pop();
    expect(() => act(s, { type: 'setBurst', player: 'p1', cardId: c })).toThrow('BURST_PROTECTED');
  });
  it('Q17999: โรโลโนะ- อัญเชิญจอมมารสวรรค์จากแทรชได้ แต่ตัวที่เพิ่งถูกทำลายไม่ได้', () => {
    const s = setup();
    const z = no('จอมมารสวรรค์ ก็อด-เซคส์');
    const alive = put(s, 'p1', z, 1);
    const trash = card(s, 'p1', z, 'trashCards');
    s.players.p1.reserve.push(...s.players.p2.reserve.splice(1).map((c) => ((s.cores[c]!.owner = 'p1'), c)));
    let x = summon(s, card(s, 'p1', no('จอมมารสวรรค์ ก็อด-เซคส์ -รูปแบบโรโลโนะ-'), 'hand'));
    const seen: string[] = [];
    for (let i = 0; i < 12 && x.choice; i++) {
      if ('candidates' in x.choice) seen.push(...(x.choice.candidates as string[]));
      if (x.choice.kind === 'multiSummon') {
        const core = x.players.p1.reserve.find((c) => !x.cores[c]!.isSoul)!;
        x = choose(x, { summons: [{ cardId: trash, cores: [core] }] } as never);
      } else x = settle(x);
    }
    expect(x.players.p1.field).toContain(trash);
    expect(seen).not.toContain(alive);
    expect(x.players.p1.trashCards).toContain(alive);
  });
  it('Q24390: คู่แข่งจั่ว 3 แล้วทิ้ง 2 → ฤดูหนาว Lv2 จั่วได้ 3', () => {
    const s = setup();
    put(s, 'p1', no('ฤดูหนาว ไปแข่งสกีบนภูเขาหิมะ'), 2);
    const src = put(s, 'p2', DARIU, 1);
    const hand = s.players.p1.hand.length;
    const a = put(s, 'p1', DARIU, 1);
    const st = toAttack(s);
    st.queue.push({ controller: 'p2', sourceId: src, steps: [{ do: 'draw', count: 3 }, { do: 'discard', count: 2 }], paidWithSoul: false, trashWhenDone: false } as never);
    expect(settle(attack(st, a)).players.p1.hand.length).toBe(hand + 3);
  });
  it('Q18524: เอลดาเรโอเลือกโจมตีสปิริตที่เสื่อมสภาพได้', () => {
    const s = setup();
    const c = put(s, 'p1', no('จักรพรรดิเทพโบราณแห่งวาฬ เอลดาเรโอ'), 3);
    const e = put(s, 'p2', DARIU, 3, 'exhausted');
    const x = settle(attack(toAttack(s), c));
    expect(x.battle?.chosenBlockers).toContain(e);
  });
  it('Q17977: แจ็คคอลตัวเดียวนับตัวเอง · Q839: Spirit Soul จากเอ็กซ์ซี้ดร้าหลายใบซ้อนกันได้', () => {
    const s = setup();
    const j = put(s, 'p1', JACKAL, 1);
    put(s, 'p2', DARIU, 1);
    expect(settle(attack(toAttack(s), j)).players.p2.field).toHaveLength(0);
    const z = setup();
    const ult = db.all().find((c) => c.type === 'ultimate' && (c.reduction.red ?? 0) >= 3)!;
    put(z, 'p1', no('เอ็กซ์ซี้ดร้า'), 1);
    const one = payableCost(z, db, 'p1', ult);
    put(z, 'p1', no('เอ็กซ์ซี้ดร้า'), 1);
    expect(one - payableCost(z, db, 'p1', ult)).toBeGreaterThanOrEqual(1);
  });
});

describe('SJ16 (Saikyo Jump)', () => {
  const RED = no('อาชาเทพสีแดงเพลิง เอ็กซ์ซี้ด-เรด');
  const NEXUS = no('ฤดูหนาว ไปแข่งสกีบนภูเขาหิมะ');
  /** อิมาจินเบรฟรวมร่างกับ host ฝั่งที่ระบุ */
  function imagine(s: GameState, host: string, cardNo: string, side: 'right' | 'left'): string {
    const id = `pr-card-${++seq}`;
    s.cards[id] = { id, cardNo, owner: s.cards[host]!.owner, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [], imagine: { [side]: host } } as never;
    s.cards[host]!.braves.push(id);
    return id;
  }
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
  const flashMagic = (s: GameState, id: string) => {
    const n = payableCost(s, db, 'p1', db.get(s.cards[id]!.cardNo), baseCost(s, db, id));
    return act(s, { type: 'useMagic', player: 'p1', cardId: id, payment: s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul).slice(0, n), timing: 'flash' });
  };

  it('มี 16 ใบ (รหัส SJ16-…)', () => {
    expect(pr.filter((c) => c.cardNo.startsWith('SJ16-'))).toHaveLength(16);
  });

  it('เอ็กซ์ซี้ด-เรด: ระหว่าง Seal เลือกระบุ (Q18706 ตัวที่เสื่อมสภาพก็ได้) → จบการต่อสู้ ไลฟ์ 1 ลงรีเสิร์ฟ + จั่ว 1 แม้ผู้ป้องกันถูกทำลายไปแล้ว (Q18707)', () => {
    const s = seal(setup(), 'p1');
    const x1 = put(s, 'p1', RED, 1);
    const foe = put(s, 'p2', DARIU, 1, 'exhausted');
    const life = s.players.p2.life.length;
    const hand = s.players.p1.hand.length;
    let x = option(attack(toAttack(s), x1), 'เลือกระบุ');
    if (x.choice?.kind === 'card') x = choose(x, foe);
    expect(x.battle?.chosenBlockers).toContain(foe);
    x = finish(x);
    expect(x.players.p2.field).not.toContain(foe);
    expect([x.players.p2.life.length, x.players.p1.hand.length]).toEqual([life - 1, hand + 1]);
  });
  it('Q18708: เอ็กซ์ซี้ด-เรดไม่เลือกระบุ แล้วถูกป้องกัน = จบการต่อสู้ไลฟ์ไม่ลด ไม่จั่ว', () => {
    const s = seal(setup(), 'p1');
    const x1 = put(s, 'p1', RED, 1);
    const foe = put(s, 'p2', DARIU, 1);
    const life = s.players.p2.life.length;
    const hand = s.players.p1.hand.length;
    const x = finish(option(attack(toAttack(s), x1), 'ไม่'), foe);
    expect(x.battle).toBeNull();
    expect([x.players.p2.life.length, x.players.p1.hand.length]).toEqual([life, hand]);
  });
  it('เอ็กซ์ซี้ด-เรด: ไม่ได้ Seal = ไม่ถามเลือกระบุ · Lv2 โจมตี BP+10000', () => {
    const s = setup();
    const x1 = put(s, 'p1', RED, 2);
    put(s, 'p2', DARIU, 1);
    const x = attack(toAttack(s), x1);
    expect(x.choice).toBeNull();
    expect(bpOf(x, x1)).toBe(25000);
  });

  it('เกล-ฟีนิกซ์-พีค็อก: อัญเชิญ = คอร์วอยด์ 2 เม็ด แบ่งวางบนสปิริตเราได้', () => {
    const s = setup();
    const a = put(s, 'p1', DARIU, 1);
    const p = card(s, 'p1', no('เกล-ฟีนิกซ์-พีค็อก'), 'hand');
    let x = summon(s, p);
    expect(x.choice?.kind).toBe('distribute');
    x = choose(x, { alloc: { [a]: 1, [p]: 1 } } as never);
    expect([x.cards[a]!.cores.length, x.cards[p]!.cores.length]).toEqual([2, 2]);
  });
  it('เกล-ฟีนิกซ์-พีค็อก: ระหว่าง Seal จบการต่อสู้ฟื้นสภาพ เทิร์นละ 1 ครั้ง · Lv2 คู่แข่งสั่งใช้เบิร์สไม่ได้', () => {
    const s = seal(setup(), 'p1');
    const p = put(s, 'p1', no('เกล-ฟีนิกซ์-พีค็อก'), 4);
    let x = attack(toAttack(s), p);
    expect(x.battle?.noBurst).toBeTruthy();
    x = finish(x);
    expect(x.cards[p]!.state).toBe('refresh');
    x = finish(attack(x, p));
    expect(x.cards[p]!.state).toBe('exhausted');
    // Lv1 = ไม่ห้ามเบิร์ส
    const z = setup();
    const q = put(z, 'p1', no('เกล-ฟีนิกซ์-พีค็อก'), 1);
    expect(attack(toAttack(z), q).battle?.noBurst).toBeFalsy();
  });

  it('เทพมารสัตว์วิหค [รวมร่างขวา]: คอร์บนผู้รวมร่าง 2 เม็ด = ทำลาย BP ≤5000 ได้ 2 ตัว', () => {
    const s = setup();
    const host = put(s, 'p1', vanilla(4), 2);
    imagine(s, host, no('เทพมารสัตว์วิหค'), 'right');
    for (let i = 0; i < 3; i++) put(s, 'p2', DARIU, 1);
    const x = settle(attack(toAttack(s), host));
    expect(x.players.p2.field).toHaveLength(1);
  });
  it('Q21829: เทพมารสัตว์วิหค [รวมร่างซ้าย] ไม่มีสปิริตคู่แข่งให้เสื่อมสภาพ ก็ยังได้คอร์จากวอยด์', () => {
    const s = setup();
    const host = put(s, 'p1', vanilla(4), 1);
    imagine(s, host, no('เทพมารสัตว์วิหค'), 'left');
    const x = settle(attack(toAttack(s), host));
    expect(x.cards[host]!.cores).toHaveLength(2);
    // มีสปิริตคู่แข่ง = เสื่อมสภาพด้วย
    const z = setup();
    const h2 = put(z, 'p1', vanilla(4), 1);
    imagine(z, h2, no('เทพมารสัตว์วิหค'), 'left');
    const foe = put(z, 'p2', DARIU, 1);
    const y = settle(attack(toAttack(z), h2));
    expect([y.cards[h2]!.cores.length, y.cards[foe]!.state]).toEqual([2, 'exhausted']);
  });

  it('เกลโรดวินด์: เสื่อมสภาพ 1 ตัว · ระหว่าง Seal นำสปิริตที่เสื่อมสภาพกลับขึ้นมือ', () => {
    const run = (sealedNow: boolean) => {
      const s = sealedNow ? seal(setup(), 'p1') : setup();
      const m = card(s, 'p1', no('เกลโรดวินด์'), 'hand');
      const foe = put(s, 'p2', DARIU, 1);
      const x = settle(flashMagic(s, m), [foe]);
      return x.players.p2.field.includes(foe) ? x.cards[foe]!.state : 'hand';
    };
    expect(run(false)).toBe('exhausted');
    expect(run(true)).toBe('hand');
  });

  it('Q18711: อาราชิ Lv2 BP ต่ำกว่าในการเทียบ BP ก็ไม่ถูกทำลาย · Lv1 ถูกทำลาย', () => {
    const run = (cores: number) => {
      const s = setup();
      const a = put(s, 'p1', no('ลิงจ่าฝูงสุดแกร่ง อาราชิ'), cores);
      const wall = put(s, 'p2', RED, 5); // BP 20000
      const x = finish(attack(toAttack(s), a), wall);
      expect(x.battle).toBeNull();
      return x.players.p1.field.includes(a);
    };
    expect(run(3)).toBe(true); // 7000 + 10000 = 17000 < 20000
    expect(run(1)).toBe(false);
  });
  it('อาราชิ Lv3 ระหว่าง Seal: ทำลายสปิริต BP ไม่เกิน 20000 ได้ 1 ตัว', () => {
    const s = seal(setup(), 'p1');
    const a = put(s, 'p1', no('ลิงจ่าฝูงสุดแกร่ง อาราชิ'), 4);
    const wall = put(s, 'p2', RED, 5);
    const x = settle(option(attack(toAttack(s), a), 'ทำลายสปิริต BP ไม่เกิน 20000'), [wall]);
    expect(x.players.p2.field).not.toContain(wall);
  });

  it('กัปปะ คาวาอิทาโร่: ย้ายโซลคอร์ไปสปิริตตัวอื่น แล้วฟื้นสภาพตัวที่มีโซลคอร์ · เทิร์นละ 1 ครั้ง', () => {
    const s = setup();
    const k = put(s, 'p1', no('กัปปะ คาวาอิทาโร่'), 1);
    soulOn(s, k);
    const a = put(s, 'p1', DARIU, 1, 'exhausted');
    let x = settle(option(attack(toAttack(s), k), 'ย้าย'), [a]);
    expect(x.cards[a]!.cores.some((c) => x.cores[c]!.isSoul)).toBe(true);
    expect(x.cards[a]!.state).toBe('refresh');
    // ครั้งที่สองในเทิร์นเดียวกัน = ไม่ถาม
    x = finish(x);
    x.cards[k]!.state = 'refresh';
    x = attack(x, k);
    expect(x.choice).toBeNull();
  });

  it('เกล-ฟีนิกซ์-อิกนา: ระหว่าง Seal โจมตี ฟื้นสภาพจักรพรรดิเทพ/สิบมงกุฎ 1 ตัว เทิร์นละ 1 ครั้ง · Lv2 จั่ว 1', () => {
    const s = seal(setup(), 'p1');
    const g = put(s, 'p1', no('วิหคสีชาด เกล-ฟีนิกซ์-อิกนา'), 3);
    const hand = s.players.p1.hand.length;
    let x = settle(attack(toAttack(s), g));
    expect([x.cards[g]!.state, x.players.p1.hand.length]).toEqual(['refresh', hand + 1]);
    x = finish(x);
    x = settle(attack(x, g));
    expect([x.cards[g]!.state, x.players.p1.hand.length]).toEqual(['exhausted', hand + 2]);
  });

  it('Q18713–18715: ชิกเก้นไนท์เป็นสีแดงและเขียว · 2 ตัว = อิกนาคอสต์ 7 → 5 แล้วลดด้วยเจ็มได้อีก (เม็ดละสีเดียว) · เฉพาะเมนสเต็ป', () => {
    const s = setup();
    const igna = card(s, 'p1', no('วิหคสีชาด เกล-ฟีนิกซ์-อิกนา'), 'hand');
    const def = db.get(s.cards[igna]!.cardNo);
    expect(baseCost(s, db, igna)).toBe(7);
    const k1 = put(s, 'p1', no('อัศวินแดง ชิกเก้นไนท์'), 1);
    expect(db.get(s.cards[k1]!.cardNo).colors).toEqual(['red']);
    expect(baseCost(s, db, igna)).toBe(6);
    expect(payableCost(s, db, 'p1', def, baseCost(s, db, igna))).toBe(5); // เจ็ม 1 เม็ดลดได้ 1 (ไม่ใช่ทั้งแดงและเขียว)
    put(s, 'p1', no('อัศวินแดง ชิกเก้นไนท์'), 1);
    expect(baseCost(s, db, igna)).toBe(5);
    expect(payableCost(s, db, 'p1', def, baseCost(s, db, igna))).toBe(3);
    // การ์ดอื่นไม่ลด · นอกเมนสเต็ปไม่ลด
    const other = card(s, 'p1', no('เกล-ฟีนิกซ์-พีค็อก'), 'hand');
    expect(baseCost(s, db, other)).toBe(7);
    expect(baseCost(toAttack(s), db, igna)).toBe(7);
  });
  it('โคเลออน: เอ็กซ์ซี้ด-กรีนในมือคอสต์ -1 (เมนสเต็ปของเรา)', () => {
    const s = setup();
    const g = card(s, 'p1', no('อาชาเทพสีมรกต เอ็กซ์ซี้ด-กรีน'), 'hand');
    put(s, 'p1', no('นักรบสมิงเขียว โคเลออน'), 1);
    expect(baseCost(s, db, g)).toBe(7);
  });

  it('เอ็กซ์ซี้ด-กรีน: ระหว่าง Seal จักรพรรดิเทพ/สิบมงกุฎของเราโจมตี = คู่แข่งสั่งใช้เบิร์สไม่ได้ · Lv2 ชนะการเทียบ BP = ฟื้นสภาพ', () => {
    const s = seal(setup(), 'p1');
    const g = put(s, 'p1', no('อาชาเทพสีมรกต เอ็กซ์ซี้ด-กรีน'), 3);
    const plain = put(s, 'p1', DARIU, 1);
    const foe = put(s, 'p2', DARIU, 1);
    let x = attack(toAttack(s), plain);
    expect(x.battle?.noBurst).toBeFalsy();
    x = finish(x);
    x = attack(x, g);
    expect(x.battle?.noBurst).toBeTruthy();
    x = finish(x, foe);
    expect(x.players.p2.field).not.toContain(foe);
    expect(x.cards[g]!.state).toBe('refresh');
    // ไม่ได้ Seal = สั่งใช้เบิร์สได้
    const z = setup();
    const g2 = put(z, 'p1', no('อาชาเทพสีมรกต เอ็กซ์ซี้ด-กรีน'), 3);
    expect(attack(toAttack(z), g2).battle?.noBurst).toBeFalsy();
  });

  it('Q21830: เทพมารทั้งปวงเป็นเบรฟ 6 สี · [รวมร่างขวา] ทิ้งเด็ค 1 ใบ เป็นการ์ดสปิริต = ป้องกันไม่ได้', () => {
    expect([...db.get(no('เทพมารทั้งปวง')).colors].sort()).toEqual(['blue', 'green', 'purple', 'red', 'white', 'yellow']);
    const s = setup();
    const host = put(s, 'p1', vanilla(4), 1);
    imagine(s, host, no('เทพมารทั้งปวง'), 'right');
    put(s, 'p2', DARIU, 1);
    const deck = s.players.p2.deck.length;
    const x = option(attack(toAttack(s), host), 'ทิ้งการ์ด');
    expect(x.players.p2.deck).toHaveLength(deck - 1);
    expect(x.battle?.unblockable).toBeTruthy();
    // ใบที่ทิ้งไม่ใช่การ์ดสปิริต = ป้องกันได้ตามปกติ
    const z = setup();
    const h2 = put(z, 'p1', vanilla(4), 1);
    imagine(z, h2, no('เทพมารทั้งปวง'), 'right');
    top(z, 'p2', NEXUS);
    expect(option(attack(toAttack(z), h2), 'ทิ้งการ์ด').battle?.unblockable).toBeFalsy();
  });
  it('เทพมารทั้งปวง [รวมร่างซ้าย]: นำสปิริต BP ≤5000 กลับไปบนสุดเด็ค แล้วจั่ว 1', () => {
    const s = setup();
    const host = put(s, 'p1', vanilla(4), 1);
    imagine(s, host, no('เทพมารทั้งปวง'), 'left');
    const foe = put(s, 'p2', DARIU, 1);
    const hand = s.players.p1.hand.length;
    const x = settle(option(attack(toAttack(s), host), 'นำสปิริต'), [foe]);
    expect(x.players.p2.deck[0]).toBe(foe);
    expect(x.players.p1.hand).toHaveLength(hand + 1);
  });

  it('เทพมารสองเศียร [รวมร่างขวา] Assault: 1 = เสื่อมสภาพเน็กซัสเพื่อฟื้นสภาพ เทิร์นละ 1 ครั้ง', () => {
    const s = setup();
    const host = put(s, 'p1', vanilla(5), 1);
    imagine(s, host, no('เทพมารสองเศียร'), 'right');
    const n1 = put(s, 'p1', NEXUS, 0);
    put(s, 'p1', NEXUS, 0);
    let x = settle(option(attack(toAttack(s), host), '[Assault: 1]'), [n1]);
    expect([x.cards[host]!.state, x.cards[n1]!.state]).toEqual(['refresh', 'exhausted']);
    x = attack(finish(x), host);
    expect(x.choice).toBeNull();
  });
  it('เทพมารสองเศียร [รวมร่างซ้าย]: คอร์สปิริตคู่แข่ง 1 เม็ดไปรีเสิร์ฟ เพื่อวางเน็กซัสในแทรชโดยไม่จ่ายคอสต์ · ไม่มีเน็กซัสในแทรช = ไม่ถาม', () => {
    const s = setup();
    const host = put(s, 'p1', vanilla(5), 1);
    imagine(s, host, no('เทพมารสองเศียร'), 'left');
    const foe = put(s, 'p2', DARIU, 2);
    expect(attack(toAttack(s), host).choice).toBeNull();
    const n = card(s, 'p1', NEXUS, 'trashCards');
    const reserve = s.players.p2.reserve.length;
    const x = settle(option(attack(toAttack(s), host), 'นำคอร์'), [foe, n]);
    expect(x.cards[foe]!.cores).toHaveLength(1);
    expect(x.players.p2.reserve).toHaveLength(reserve + 1);
    expect(x.players.p1.field).toContain(n);
  });

  it('Q19942: สไตรค์เวิร์ม-เลโอ U Trigger ฮิต = เจ็มอัลติเมทเป็น 2 เม็ด (เพิ่มเจ็มอัลติเมทอีกก็ยัง 2) · ไลฟ์เราเกิน 3 = ไม่ทำ XU Trigger', () => {
    const s = setup();
    const leo = put(s, 'p1', no('อัลติเมท สไตรค์เวิร์ม-เลโอ'), 1);
    const life = s.players.p2.life.length;
    const deck = s.players.p2.deck.length;
    let x = settle(attack(toAttack(s), leo));
    expect(x.players.p2.deck).toHaveLength(deck - 1);
    expect(fieldSymbols(x, db, 'p1').ultimate).toBe(2);
    // ได้เจ็มอัลติเมทเพิ่มจากทางอื่นก็ยัง 2 เม็ด · เจ็มสีอื่นเพิ่มตามปกติ
    const y = structuredClone(x);
    y.turnSymbols = [...(y.turnSymbols ?? []), { cardId: leo, turn: y.turn, color: 'ultimate', count: 1 }, { cardId: leo, turn: y.turn, color: 'white', count: 1 }];
    expect([fieldSymbols(y, db, 'p1').ultimate, fieldSymbols(y, db, 'p1').white]).toEqual([2, 1]);
    expect(x.cards[leo]!.state).toBe('exhausted');
    x = finish(x);
    expect(x.players.p2.life).toHaveLength(life - 2);
  });
  it('สไตรค์เวิร์ม-เลโอ: ไลฟ์เราไม่เกิน 3 = XU Trigger ฮิต ฟื้นสภาพอัลติเมท 1 ตัว เทิร์นละ 1 ครั้ง · U Trigger ถูก Guard ก็ยังทำ XU Trigger', () => {
    const s = setup();
    s.players.p1.life.splice(3);
    const leo = put(s, 'p1', no('อัลติเมท สไตรค์เวิร์ม-เลโอ'), 1);
    const deck = s.players.p2.deck.length;
    let x = settle(attack(toAttack(s), leo));
    expect(x.players.p2.deck).toHaveLength(deck - 2);
    expect(x.cards[leo]!.state).toBe('refresh');
    x = settle(attack(finish(x), leo));
    expect(x.cards[leo]!.state).toBe('exhausted');
    // ใบแรกคอสต์ไม่ต่ำกว่า (Guard) ใบที่สองฮิต
    const z = setup();
    z.players.p1.life.splice(3);
    const l2 = put(z, 'p1', no('อัลติเมท สไตรค์เวิร์ม-เลโอ'), 1);
    top(z, 'p2', RED);
    const y = settle(attack(toAttack(z), l2));
    expect(fieldSymbols(y, db, 'p1').ultimate).toBe(1);
    expect(y.cards[l2]!.state).toBe('refresh');
  });

  it('Q19944 / Q19945: ดราโกนิก-ทอรัส Double Hit เลือกระบุสปิริตที่เสื่อมสภาพได้ · ถูกป้องกัน = ไลฟ์ลดทันทีตามเจ็มที่มากกว่า', () => {
    const s = setup();
    const t = put(s, 'p1', no('อัลติเมท ดราโกนิก-ทอรัส'), 1);
    const foe = put(s, 'p2', DARIU, 1, 'exhausted');
    const life = s.players.p2.life.length;
    let x = option(attack(toAttack(s), t), 'เลือกระบุ');
    if (x.choice?.kind === 'card') x = choose(x, foe);
    expect(fieldSymbols(x, db, 'p1').red).toBe(2);
    while (x.battle?.step === 'flashBeforeBlock' && x.battle.flash) x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
    // ถูกป้องกันแล้ว ยังไม่ตัดสินผล (ผู้ป้องกันยังอยู่): เจ็ม 3 (อัลติเมท 1 + แดง 2) − 1 = ไลฟ์ 2 เม็ด
    expect(x.battle?.blockers).toContain(foe);
    expect(x.players.p2.field).toContain(foe);
    expect(x.players.p2.life).toHaveLength(life - 2);
    x = finish(x);
    expect(x.players.p2.life).toHaveLength(life - 2);
    expect(fieldSymbols(x, db, 'p1').red ?? 0).toBe(0);
  });
  it('ดราโกนิก-ทอรัส: ฮิตครั้งเดียว = เจ็มแดง +1 ไม่มี Double Hit · ไม่เลือกระบุ = ไม่เทียบเจ็ม', () => {
    const s = setup();
    const t = put(s, 'p1', no('อัลติเมท ดราโกนิก-ทอรัส'), 1);
    put(s, 'p2', DARIU, 1);
    top(s, 'p2', RED);
    const x = attack(toAttack(s), t);
    expect(x.choice).toBeNull();
    expect(fieldSymbols(x, db, 'p1').red).toBe(1);
    const z = setup();
    const t2 = put(z, 'p1', no('อัลติเมท ดราโกนิก-ทอรัส'), 1);
    const foe = put(z, 'p2', DARIU, 1);
    const life = z.players.p2.life.length;
    const y = finish(option(attack(toAttack(z), t2), 'ไม่'), foe);
    expect(y.players.p2.life).toHaveLength(life);
  });

  it('Q18721: แคนเซิร์ด U Trigger ฮิต = สปิริต 1 + อัลติเมท 1 ป้องกันไม่ได้ · สปิริต 2 ตัวป้องกันได้ สู้ตัวเดียว (Q18722–18723)', () => {
    const s = setup();
    const c = put(s, 'p1', no('อัลติเมท แคนเซิร์ด'), 1);
    const a = put(s, 'p2', DARIU, 1);
    put(s, 'p2', no('อัลติเมท ดราโกนิก-ทอรัส'), 1);
    const life = s.players.p2.life.length;
    let x = passFlash(settle(attack(toAttack(s), c)));
    expect(() => act(x, { type: 'declareBlock', player: 'p2', blockerId: a })).toThrow();
    // Critical Hit (ใบที่ฮิตเป็นการ์ดสปิริต): ไลฟ์ลดจากการโจมตี 1 + อีก 2
    x = finish(x);
    expect(x.players.p2.life).toHaveLength(life - 3);
    const z = setup();
    const c2 = put(z, 'p1', no('อัลติเมท แคนเซิร์ด'), 1);
    const b1 = put(z, 'p2', DARIU, 1);
    const b2 = put(z, 'p2', DARIU, 1);
    let y = passFlash(settle(attack(toAttack(z), c2)));
    y = act(y, { type: 'declareBlock', player: 'p2', blockerId: b1 });
    if (y.battle?.step === 'declareBlock') y = act(y, { type: 'declareBlock', player: 'p2', blockerId: b2 });
    y = finish(y);
    expect(y.battle).toBeNull();
    expect([b1, b2].filter((id) => y.players.p2.field.includes(id))).toHaveLength(1);
    expect(y.players.p2.field.filter((id) => y.cards[id]!.state === 'exhausted')).toHaveLength(1);
    expect(y.players.p2.life).toHaveLength(z.players.p2.life.length);
  });
  it('แคนเซิร์ด: ใบที่ฮิตไม่ใช่การ์ดสปิริต = ไม่มี Critical Hit', () => {
    const s = setup();
    const c = put(s, 'p1', no('อัลติเมท แคนเซิร์ด'), 1);
    top(s, 'p2', NEXUS);
    const life = s.players.p2.life.length;
    expect(finish(attack(toAttack(s), c)).players.p2.life).toHaveLength(life - 1);
  });

  it('Q18817: เอ็กเซชูเบิร์นถูกอัญเชิญ = ในเทิร์นนี้ถือว่าเป็น Lv4 · ระหว่าง Seal ทำลายตัวที่ BP ไม่เกิน แล้วไลฟ์ 1 ลงรีเสิร์ฟ', () => {
    const s = setup();
    const e = card(s, 'p1', no('จักรพรรดิม้าลำดับที่เก้า เอ็กเซชูเบิร์น'), 'hand');
    const x = settle(summon(s, e));
    expect([x.cards[e]!.cores.length, cardLevel(x, db, e), bpOf(x, e)]).toEqual([1, 4, 12000]);
    const z = seal(setup(), 'p1');
    const e2 = put(z, 'p1', no('จักรพรรดิม้าลำดับที่เก้า เอ็กเซชูเบิร์น'), 3); // Lv2 BP 8000
    const weak = put(z, 'p2', DARIU, 1);
    const strong = put(z, 'p2', RED, 1); // BP 10000 > 8000
    const life = z.players.p2.life.length;
    let y = option(attack(toAttack(z), e2), 'ไม่');
    y = option(y, 'ทำลายสปิริต/อัลติเมท');
    if (y.choice?.kind === 'card') {
      expect(y.choice.candidates).toEqual([weak]);
      y = choose(y, weak);
    }
    expect(y.players.p2.field).toEqual([strong]);
    expect(y.players.p2.life).toHaveLength(life - 1);
  });

  it('สองผู้กล้า: เกล-ฟีนิกซ์ของ SJ16 ไม่ใช่ "สิบสองจักรพรรดิเทพ…เกล-ฟีนิกซ์" = อัญเชิญต่อไม่ได้', () => {
    const s = setup();
    const m = card(s, 'p1', no('การผจญภัยครั้งใหญ่ของสองผู้กล้า!'), 'hand');
    const ex = card(s, 'p1', no('สิบสองจักรพรรดิเทพแห่งปีมะเมีย เอ็กซ์ซี้ด'), 'hand');
    const pk = card(s, 'p1', no('เกล-ฟีนิกซ์-พีค็อก'), 'hand');
    const ig = card(s, 'p1', no('วิหคสีชาด เกล-ฟีนิกซ์-อิกนา'), 'hand');
    const pay = s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul).slice(0, payableCost(s, db, 'p1', db.get(s.cards[m]!.cardNo)));
    const x = settle(act(s, { type: 'useMagic', player: 'p1', cardId: m, timing: 'main', payment: pay } as never), [ex, pk, ig]);
    expect(x.players.p1.field).toContain(ex);
    expect(x.players.p1.hand).toEqual(expect.arrayContaining([pk, ig]));
  });
});
