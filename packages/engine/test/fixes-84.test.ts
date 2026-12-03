import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import { applyAction, createGame, payableCost, type Action, type GameState, type PlayerId } from '../src';

const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const DARIU = no('มุฉะดาริว'); // สีแดง คอสต์ 1 BP 3000 (Core 1/3/5) ไม่มีเอฟเฟกต์

function setup(): GameState {
  const deck = Array<string>(40).fill(DARIU);
  return createGame({
    db,
    decks: { p1: deck, p2: deck },
    seed: 1,
    firstPlayer: 'p1',
    shuffleDecks: false,
    config: { initialReserve: 12, firstPlayerSkipsAttackStep: false },
  }).state;
}

let seq = 0;
function put(s: GameState, player: PlayerId, cardNo: string, cores: number, state: 'refresh' | 'exhausted' = 'refresh'): string {
  const id = `t84-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `t84-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: false };
    return coreId;
  });
  s.cards[id] = { id, cardNo, owner: player, state, cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function card(s: GameState, player: PlayerId, cardNo: string, zone: 'hand' | 'trashCards'): string {
  const id = `t84-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player][zone].push(id);
  return id;
}
/** เบรฟร่วมร่างกับ host */
function brave(s: GameState, host: string, cardNo: string): string {
  const id = `t84-card-${++seq}`;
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

/** แก้บั๊กจากรายงานผู้เล่นใน 84.0.0 (ใช้การ์ดที่มีอยู่แล้ว ไม่พึ่ง BS30) */
const GRIFFON = no('อัลติเมท กริฟฟอน'); // อัลติเมท คอสต์ 8 · U Trigger Lv4/5
const GAIA = no('ดาบเทพพิภพ ไกอาโนะโฮโกะ'); // เบรฟ ร่วมร่างกับอัลติเมทคอสต์ 5+
const JET = no('เจ็ทคารูร่า'); // เบรฟ ร่วมร่างคอสต์ 1+

describe('แก้บั๊ก 84.0.0', () => {
  it('"ทำลายเบรฟของสปิริตร่วมร่าง" ไม่รวมเบรฟของอัลติเมทร่วมร่าง (โซดิแอคซอร์ด)', () => {
    let s = setup();
    s.phase = 'main';
    const ult = put(s, 'p2', GRIFFON, 1);
    const onUlt = brave(s, ult, GAIA);
    const sp = put(s, 'p2', DARIU, 1);
    const onSp = brave(s, sp, JET);
    const zodiac = card(s, 'p1', no('ดาบดาราจักร โซดิแอคซอร์ด'), 'hand');
    const cost = 3;
    s = act(s, { type: 'summon', player: 'p1', cardId: zodiac, payment: s.players.p1.reserve.slice(0, cost), placement: s.players.p1.reserve.slice(cost, cost + 1) });
    s = settle(s, [onUlt]);
    expect(s.cards[ult]!.braves).toContain(onUlt);
    expect(s.cards[sp]!.braves).not.toContain(onSp);
  });

  it('โนวา-เรมแนนต์: สปิริตร่วมร่างไม่ได้ (บอกชื่อต้นเหตุ) · อัลติเมทยังร่วมร่างได้', () => {
    const s = setup();
    s.phase = 'main';
    put(s, 'p2', no('ดาร์คเวิร์ม โนวา-เรมแนนต์'), 1);
    const sp = put(s, 'p1', DARIU, 1);
    const ult = put(s, 'p1', GRIFFON, 1);
    const jet = put(s, 'p1', JET, 1);
    const gaia = put(s, 'p1', GAIA, 1);
    const r = applyAction(s, { type: 'brave', player: 'p1', braveId: jet, hostId: sp }, db);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.message).toContain('โนวา-เรมแนนต์');
    expect(applyAction(s, { type: 'brave', player: 'p1', braveId: gaia, hostId: ult }, db).ok).toBe(true);
  });

  it('ดรอว์สเต็ปเพิ่ม (รีดดิ้ง โอริกซ์) ใช้เอฟเฟกต์ก่อนจั่วด้วย: ทุ่งหญ้าเหล็กกล้าซิกซาร์ล "แทนการจั่ว"', () => {
    let s = setup();
    s.phase = 'main';
    put(s, 'p1', no('รีดดิ้ง โอริกซ์'), 2); // Lv2
    put(s, 'p1', no('ทุ่งหญ้าเหล็กกล้าซิกซาร์ล'), 0);
    s = act(toAttack(s), { type: 'endAttackStep', player: 'p1' });
    expect(s.choice?.kind).toBe('option');
    const hand = s.players.p1.hand.length;
    s = option(s, 'แทนการจั่ว');
    s = settle(s);
    expect(s.players.p1.hand.length).toBe(hand + 1);
    expect(s.turnPlayer).toBe('p2');
  });

  it('"เมื่อ U Trigger ของเราถูก Guard" ทำงานกับ Guard ปกติ (การ์ดที่เปิดคอสต์ไม่ต่ำกว่าอัลติเมท)', () => {
    let s = setup();
    const g = put(s, 'p1', GRIFFON, 3); // Lv4 · คอสต์ 8
    const ptera = card(s, 'p1', no('เครื่องบินรบปเทรา'), 'hand');
    top(s, 'p2', GRIFFON); // คอสต์ 8 = Guard
    s = attack(toAttack(s), g);
    for (let i = 0; i < 10 && s.choice && !(s.choice.kind === 'option' && s.choice.options.some((o) => o.includes('เครื่องบินรบปเทรา'))); i++) s = settle(s).choice ? choose(s, 0) : s;
    expect(s.choice?.kind === 'option' && s.choice.options.some((o) => o.includes('เครื่องบินรบปเทรา'))).toBe(true);
    s = option(s, 'อัญเชิญเครื่องบินรบปเทรา');
    s = settle(s);
    expect(s.players.p1.field).toContain(ptera);
  });
});

describe('BSC18 นักร้อง โรเมด้า: สปิริตคอสต์ไม่เกิน 3 ของเราเท่านั้นที่คงอยู่ได้', () => {
  const destroyBy = async (s: GameState, target: string) => {
    const { destroyCard, runQueue } = await import('../src/effects');
    const ctx = { s, db, events: [] };
    destroyCard(ctx, target, 'p1', { effect: true, bySource: target });
    runQueue(ctx);
    return s;
  };
  it('มาริกะ (คอสต์ 4) ถูกทำลาย = ไม่มีตัวเลือกคงอยู่ · สปิริตคอสต์ 1 = มีตัวเลือก', async () => {
    let s = setup();
    put(s, 'p2', no('นักร้อง โรเมด้า'), 1);
    const marika = put(s, 'p2', no('นักร้อง มาริกะ'), 1);
    s = await destroyBy(s, marika);
    expect(s.choice).toBeNull();
    expect(s.players.p2.field).not.toContain(marika);
    let s2 = setup();
    put(s2, 'p2', no('นักร้อง โรเมด้า'), 1);
    const small = put(s2, 'p2', DARIU, 1);
    s2 = await destroyBy(s2, small);
    expect(s2.choice?.kind).toBe('option');
  });
});

describe('BS34 บอนโนจิเทมเพิลที่ลุกไหม้ Lv2: เฉพาะมือคู่แข่งเพิ่มจากเอฟเฟกต์สปิริต/เมจิค', () => {
  const summon = (s: GameState, id: string) => {
    const def = db.get(s.cards[id]!.cardNo);
    const cost = payableCost(s, db, 'p1', def);
    return act(s, { type: def.type === 'nexus' ? 'deployNexus' : 'summon', player: 'p1', cardId: id, payment: s.players.p1.reserve.slice(0, cost), placement: def.type === 'nexus' ? [] : s.players.p1.reserve.slice(cost, cost + 1) } as Action);
  };
  it('No.32 ไอส์แลนด์รูท (เน็กซัส) วางแล้วจั่ว = ไม่ทำงาน · ฮิเร็น (สปิริต) อัญเชิญแล้วจั่ว = ทำงาน', () => {
    let s = setup();
    put(s, 'p2', no('บอนโนจิเทมเพิลที่ลุกไหม้'), 1); // Lv2
    const nexus = card(s, 'p1', no('No.32 ไอส์แลนด์รูท'), 'hand');
    s = summon(s, nexus);
    expect(s.choice).toBeNull();
    const hiren = card(s, 'p1', no('องเมียวจิดูดเลือด ฮิเร็น'), 'hand');
    s = summon(s, hiren);
    expect(s.choice?.kind).toBe('option');
    expect(s.choice?.player).toBe('p2');
  });
});

describe('BS24-X01 จัดจ์เมนต์ ดราโกนิส: ลดคอสต์แดง 6 ช่อง (ตามภาพการ์ด)', () => {
  it('เจ็มแดง 6 เม็ด = คอสต์ 10 จ่าย 4', () => {
    const s = setup();
    for (let i = 0; i < 6; i++) put(s, 'p2', DARIU, 1);
    expect(payableCost(s, db, 'p2', db.get(no('มังกรล้างสังหารแห่งการตัดสินโทษ จัดจ์เมนต์ ดราโกนิส')))).toBe(4);
  });
});

describe('BS28-C074 เบิร์สเวน่อม: ลดคอสต์ม่วง 2 ช่อง (ตามภาพการ์ด)', () => {
  it('เจ็มม่วง 2 เม็ด = คอสต์ 3 จ่าย 1', () => {
    const s = setup();
    const purple = db.all().find((c) => c.type === 'spirit' && c.colors.length === 1 && c.colors[0] === 'purple' && c.symbols?.purple === 1 && Object.keys(c.symbols).length === 1 && c.abilities.length === 0)!;
    put(s, 'p2', purple.cardNo, 1);
    put(s, 'p2', purple.cardNo, 1);
    expect(payableCost(s, db, 'p2', db.get(no('เบิร์สเวน่อม')))).toBe(1);
  });
});
