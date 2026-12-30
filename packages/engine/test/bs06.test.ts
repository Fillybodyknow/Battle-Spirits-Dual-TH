import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import { applyAction, baseCost, blockersFor, createGame, currentBp, payableCost, type Action, type GameState, type PlayerId } from '../src';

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
function put(s: GameState, player: PlayerId, cardNo: string, cores: number, soul = false, state: 'refresh' | 'exhausted' = 'refresh'): string {
  const id = `t6-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, (_, i) => {
    const coreId = `t6-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: soul && i === 0 };
    return coreId;
  });
  s.cards[id] = { id, cardNo, owner: player, state, cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function inHand(s: GameState, player: PlayerId, cardNo: string): string {
  const id = `t6-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].hand.push(id);
  return id;
}
function brave(s: GameState, host: string, name: string): string {
  const owner = s.cards[host]!.owner;
  const id = inHand(s, owner, no(name));
  s.players[owner].hand = s.players[owner].hand.filter((x) => x !== id);
  s.cards[host]!.braves.push(id);
  return id;
}
function soulInTrash(s: GameState, player: PlayerId): string {
  const id = `t6-core-${++seq}`;
  s.cores[id] = { id, owner: player, isSoul: true };
  s.players[player].trashCores.push(id);
  return id;
}
function act(s: GameState, action: Action): GameState {
  const r = applyAction(s, action, db);
  if (!r.ok) throw new Error(`${action.type}: ${r.error.code} ${r.error.message}`);
  let next = r.state;
  while (next.choice?.kind === 'order') next = act(next, { type: 'choose', player: next.choice.player, pick: 0 });
  return next;
}
const fails = (s: GameState, action: Action) => {
  const r = applyAction(s, action, db);
  return r.ok ? 'ok' : r.error.code;
};
const choose = (s: GameState, pick: Extract<Action, { type: 'choose' }>['pick']) => act(s, { type: 'choose', player: s.choice!.player, pick });
const optionIndex = (s: GameState, text: string) => (s.choice as { options: string[] }).options.findIndex((o) => o.includes(text));
const normalCores = (s: GameState, p: PlayerId = 'p1') => s.players[p].reserve.filter((id) => !s.cores[id]!.isSoul);
const attack = (s: GameState, attackerId: string) => act(act(s, { type: 'endMain', player: 'p1' }), { type: 'declareAttack', player: 'p1', attackerId });
/** ใช้เมจิคจากมือ (จ่ายด้วยคอร์ปกติในรีเสิร์ฟ) */
const useMagic = (s: GameState, player: PlayerId, cardId: string, timing: 'main' | 'flash' = 'flash') => {
  const cost = payableCost(s, db, player, db.get(s.cards[cardId]!.cardNo));
  return act(s, { type: 'useMagic', player, cardId, payment: normalCores(s, player).slice(0, cost), timing });
};

describe('Booster Set 06', () => {
  it('Kagemusha: สปิริตที่มี Soul Core ตกเป็นเป้า → อัญเชิญ S23 จากมือ (จ่ายคอสต์) แล้วเอฟเฟกต์ต้องเล็ง S23 แทน', () => {
    let s = setup();
    const target = put(s, 'p2', DARIU, 1, true);
    const s23 = inHand(s, 'p2', no('นักรบเครื่องกล S23'));
    const tatami = inHand(s, 'p1', no('เคล็ดวิชาพลิกเสื่อทาทามิ'));
    s = useMagic(s, 'p1', tatami);
    expect(s.choice).toMatchObject({ kind: 'card', player: 'p1' });
    s = choose(s, target);
    // ฝ่ายถูกเล็งเลือกใช้ Kagemusha
    expect(s.choice).toMatchObject({ kind: 'option', player: 'p2' });
    s = choose(s, optionIndex(s, 'อัญเชิญ'));
    expect(s.choice).toMatchObject({ kind: 'payCost', player: 'p2' });
    const cost = (s.choice as { cost: number }).cost;
    s = choose(s, { pay: normalCores(s, 'p2').slice(0, cost) });
    expect(s.choice).toMatchObject({ kind: 'placeCores', player: 'p2' });
    s = choose(s, { pay: normalCores(s, 'p2').slice(0, 1) });
    expect(s.players.p2.field).toContain(s23);
    // เอฟเฟกต์ต้องเล็ง S23
    expect(s.choice).toMatchObject({ kind: 'card', player: 'p1', candidates: [s23] });
    s = choose(s, s23);
    expect(s.cards[s23]!.state).toBe('exhausted');
    expect(s.cards[target]!.state).toBe('refresh');
  });

  it('Kagemusha: เอฟเฟกต์ที่เลือกระบุสปิริตคู่แข่งแบบอื่น (ถือว่าเป็น Lv1 ในเทิร์นนี้) ก็เปิดให้ใช้ และผลย้ายไปที่การ์ด Kagemusha', () => {
    let s = setup();
    const target = put(s, 'p2', DARIU, 3, true);
    const s23 = inHand(s, 'p2', no('นักรบเครื่องกล S23'));
    const magic = inHand(s, 'p1', no('ดีเฟนส์เนบิวลา'));
    s = useMagic(s, 'p1', magic);
    expect(s.choice).toMatchObject({ kind: 'card', player: 'p1' });
    s = choose(s, target);
    expect(s.choice).toMatchObject({ kind: 'option', player: 'p2' });
    s = choose(s, optionIndex(s, 'อัญเชิญ'));
    const cost = (s.choice as { cost: number }).cost;
    s = choose(s, { pay: normalCores(s, 'p2').slice(0, cost) });
    s = choose(s, { pay: normalCores(s, 'p2').slice(0, 1) });
    expect(s.choice).toMatchObject({ kind: 'card', player: 'p1', candidates: [s23] });
    s = choose(s, s23);
    expect((s.levelOneCards ?? []).map((t) => t.cardId)).toEqual([s23]);
  });

  it('Kagemusha + Showdown: คู่แข่งระบุสปิริตที่มี Soul Core ของตัวเอง → ใช้ Kagemusha ได้ แล้ว Showdown ต้องเทียบกับการ์ด Kagemusha', () => {
    let s = setup();
    const hyojin = put(s, 'p1', no('ขุนศึกผู้งามสง่า เฮียวจินดราก้อน'), 1);
    const target = put(s, 'p2', DARIU, 1, true);
    const s23 = inHand(s, 'p2', no('นักรบเครื่องกล S23'));
    s.queue = [{ controller: 'p1', sourceId: hyojin, steps: [{ do: 'showdown', then: [] }], paidWithSoul: false, trashWhenDone: false }];
    s = act(s, { type: 'endMain', player: 'p1' });
    // คู่แข่งระบุสปิริตของตัวเอง
    expect(s.choice).toMatchObject({ kind: 'card', player: 'p2' });
    s = choose(s, target);
    expect(s.choice).toMatchObject({ kind: 'option', player: 'p2' });
    s = choose(s, optionIndex(s, 'อัญเชิญ'));
    const cost = (s.choice as { cost: number }).cost;
    s = choose(s, { pay: normalCores(s, 'p2').slice(0, cost) });
    s = choose(s, { pay: normalCores(s, 'p2').slice(0, 1) });
    expect(s.players.p2.field).toContain(s23);
    // Showdown ต้องเทียบกับ S23
    expect(s.choice).toMatchObject({ kind: 'card', player: 'p2', candidates: [s23] });
    s = choose(s, s23);
    expect(s.players.p2.field).toContain(target);
  });

  it('ส่งคอร์หลายเม็ด: แบ่งทีเดียว → ถาม Kagemusha → ใช้ = คอร์ทั้งหมดไปที่การ์ด Kagemusha', () => {
    let s = setup();
    const rinne = put(s, 'p1', no('มิโกะเบื้องหลัง รินเนะ'), 1); // เมื่อโจมตี: ส่งคอร์บนสปิริตคู่แข่ง 2 เม็ด
    const soulT = put(s, 'p2', DARIU, 3, true);
    const plain = put(s, 'p2', DARIU, 2);
    const s23 = inHand(s, 'p2', no('นักรบเครื่องกล S23'));
    s = attack(s, rinne);
    expect(s.choice).toMatchObject({ kind: 'distribute', player: 'p1', total: 2, caps: { [soulT]: 3, [plain]: 2 } });
    // รวมไม่ครบ / เกินที่มี = ไม่ได้
    expect(fails(s, { type: 'choose', player: 'p1', pick: { alloc: { [soulT]: 1 } } })).toBe('INVALID_PICK');
    expect(fails(s, { type: 'choose', player: 'p1', pick: { alloc: { [plain]: 3 } } })).toBe('INVALID_PICK');
    s = choose(s, { alloc: { [soulT]: 1, [plain]: 1 } });
    // ตัวที่มี Soul Core ตกเป็นเป้า: ถามคู่แข่งเรื่อง Kagemusha ก่อน (ยังไม่มีคอร์ออก)
    expect(s.choice).toMatchObject({ kind: 'option', player: 'p2' });
    expect(s.cards[plain]!.cores).toHaveLength(2);
    s = choose(s, optionIndex(s, 'อัญเชิญ'));
    const cost = (s.choice as { cost: number }).cost;
    s = choose(s, { pay: normalCores(s, 'p2').slice(0, cost) });
    s = choose(s, { pay: normalCores(s, 'p2').slice(0, 3) });
    expect(s.players.p2.field).toContain(s23);
    // ดูดเอฟเฟกต์มาหมด: 2 เม็ดออกจาก S23 ตัวเดิมไม่โดน
    expect(s.choice).toBeNull();
    expect(s.cards[s23]!.cores).toHaveLength(1);
    expect(s.cards[soulT]!.cores).toHaveLength(3);
    expect(s.cards[plain]!.cores).toHaveLength(2);
  });

  it('ส่งคอร์หลายเม็ด: ไม่ใช้ Kagemusha → เลือก Soul Core → ส่งออกทุกตัวพร้อมกันใน action เดียว', () => {
    let s = setup();
    const rinne = put(s, 'p1', no('มิโกะเบื้องหลัง รินเนะ'), 1);
    const soulT = put(s, 'p2', DARIU, 3, true);
    const plain = put(s, 'p2', DARIU, 2);
    inHand(s, 'p2', no('นักรบเครื่องกล S23'));
    s = attack(s, rinne);
    s = choose(s, { alloc: { [soulT]: 1, [plain]: 1 } });
    s = choose(s, optionIndex(s, 'ไม่ใช้'));
    // เจ้าของเลือกว่าจะส่ง Soul Core ไหม (ยังไม่มีคอร์ออก)
    expect(s.choice).toMatchObject({ kind: 'option', player: 'p2' });
    expect(s.cards[plain]!.cores).toHaveLength(2);
    const r = applyAction(s, { type: 'choose', player: 'p2', pick: optionIndex(s, 'เก็บ Soul Core') }, db);
    if (!r.ok) throw new Error(r.error.message);
    expect(r.events.filter((e) => e.type === 'coresRemoved').map((e) => (e as { cardId: string }).cardId)).toEqual([soulT, plain]);
    expect(r.state.cards[soulT]!.cores.some((c) => r.state.cores[c]!.isSoul)).toBe(true);
    expect(r.state.cards[soulT]!.cores).toHaveLength(2);
    expect(r.state.cards[plain]!.cores).toHaveLength(1);
  });

  it('Kagemusha: ไม่ใช้ = เป้าเดิม · ไม่มี Soul Core = ไม่ถาม', () => {
    let s = setup();
    const target = put(s, 'p2', DARIU, 1, true);
    const plain = put(s, 'p2', DARIU, 1);
    inHand(s, 'p2', no('นักรบเครื่องกล S23'));
    const tatami = inHand(s, 'p1', no('เคล็ดวิชาพลิกเสื่อทาทามิ'));
    s = useMagic(s, 'p1', tatami);
    s = choose(s, target);
    s = choose(s, optionIndex(s, 'ไม่ใช้'));
    expect(s.choice).toMatchObject({ kind: 'card', candidates: [target] });
    s = choose(s, target);
    expect(s.cards[target]!.state).toBe('exhausted');
    // ตัวที่ไม่มี Soul Core: ไม่เปิด Kagemusha
    let t = setup();
    const plain2 = put(t, 'p2', DARIU, 1);
    inHand(t, 'p2', no('นักรบเครื่องกล S23'));
    const tatami2 = inHand(t, 'p1', no('เคล็ดวิชาพลิกเสื่อทาทามิ'));
    t = useMagic(t, 'p1', tatami2);
    t = choose(t, plain2);
    expect(t.cards[plain2]!.state).toBe('exhausted');
    expect(plain).toBeTruthy();
  });

  it('Kagemusha ดูดเอฟเฟกต์มาหมด (กติกา 14 Kagemusha ข้อ 2): เสื่อมสภาพ 2 ตัว → เป้าที่เหลือต้องเป็น S23 ซึ่งเสื่อมสภาพไปแล้ว = จบ', () => {
    let s = setup();
    const host = put(s, 'p1', no('ผู้นำมารวายุ ชิโนบิโอว'), 1);
    brave(s, host, 'ดาบคู่แห่งวายุกรรโชก คามุย-ฮายาเตะ');
    put(s, 'p1', no('ดาบคู่แห่งวายุกรรโชก คามุย-ฮายาเตะ'), 1); // Charge +1 = เสื่อมสภาพ 2 ตัว
    const soul = put(s, 'p2', DARIU, 1, true);
    const plain = put(s, 'p2', DARIU, 1);
    const s23 = inHand(s, 'p2', no('นักรบเครื่องกล S23'));
    s = attack(s, host);
    // เลือก 2 ตัวทีเดียว → ถาม Kagemusha ก่อนเกิดผล
    s = choose(s, { cards: [soul, plain] });
    s = choose(s, optionIndex(s, 'อัญเชิญ'));
    s = choose(s, { pay: normalCores(s, 'p2').slice(0, (s.choice as { cost: number }).cost) });
    s = choose(s, { pay: normalCores(s, 'p2').slice(0, 1) });
    // ดูดเอฟเฟกต์มาหมด: เป้าทั้งหมดกลายเป็น S23 (เสื่อมสภาพไปแล้ว = จบ)
    expect(s.choice).toBeNull();
    expect(s.cards[s23]!.state).toBe('exhausted');
    expect(s.cards[soul]!.state).toBe('refresh');
    expect(s.cards[plain]!.state).toBe('refresh');
  });

  it('เล็งหลายเป้า: เลือกครบทีเดียว · ไม่ใช้ Kagemusha → ผลเกิดกับทุกตัวใน action เดียว', () => {
    let s = setup();
    const host = put(s, 'p1', no('ผู้นำมารวายุ ชิโนบิโอว'), 1);
    brave(s, host, 'ดาบคู่แห่งวายุกรรโชก คามุย-ฮายาเตะ');
    put(s, 'p1', no('ดาบคู่แห่งวายุกรรโชก คามุย-ฮายาเตะ'), 1); // Charge +1 = เสื่อมสภาพ 2 ตัว
    const soul = put(s, 'p2', DARIU, 1, true);
    const plain = put(s, 'p2', DARIU, 1);
    const third = put(s, 'p2', DARIU, 1);
    inHand(s, 'p2', no('นักรบเครื่องกล S23'));
    s = attack(s, host);
    expect(s.choice).toMatchObject({ kind: 'multiCard', player: 'p1', count: 2, candidates: [soul, plain, third] });
    // ไม่ครบ / ซ้ำ / ไม่ใช่ตัวเลือก = ไม่ได้
    expect(fails(s, { type: 'choose', player: 'p1', pick: { cards: [soul] } })).toBe('INVALID_PICK');
    expect(fails(s, { type: 'choose', player: 'p1', pick: { cards: [soul, soul] } })).toBe('INVALID_PICK');
    expect(fails(s, { type: 'choose', player: 'p1', pick: { cards: [soul, host] } })).toBe('INVALID_PICK');
    s = choose(s, { cards: [plain, soul] });
    // ถาม Kagemusha ก่อน ยังไม่มีตัวไหนเสื่อมสภาพ
    expect(s.choice).toMatchObject({ kind: 'option', player: 'p2' });
    expect(s.cards[plain]!.state).toBe('refresh');
    const r = applyAction(s, { type: 'choose', player: 'p2', pick: optionIndex(s, 'ไม่ใช้') }, db);
    if (!r.ok) throw new Error(r.error.message);
    expect(r.events.filter((e) => e.type === 'exhausted').map((e) => (e as { cardId: string }).cardId)).toEqual(expect.arrayContaining([soul, plain]));
    expect(r.state.cards[third]!.state).toBe('refresh');
  });

  it('Kagemusha: โดนตีระบุ (เลือกผู้ป้องกัน) → อัญเชิญ S23 แล้ว S23 เป็นผู้ป้องกันแทน', () => {
    let s = setup();
    const shuwkai = put(s, 'p1', no('ชิคิงามิ ชูวไค'), 1); // เมื่อโจมตี: ตีระบุสปิริตคอร์ไม่เกิน 2
    const target = put(s, 'p2', DARIU, 1, true);
    const s23 = inHand(s, 'p2', no('นักรบเครื่องกล S23'));
    s = attack(s, shuwkai);
    expect(s.choice).toMatchObject({ kind: 'card', player: 'p1' });
    s = choose(s, target);
    expect(s.choice).toMatchObject({ kind: 'option', player: 'p2' });
    s = choose(s, optionIndex(s, 'อัญเชิญ'));
    s = choose(s, { pay: normalCores(s, 'p2').slice(0, (s.choice as { cost: number }).cost) });
    s = choose(s, { pay: normalCores(s, 'p2').slice(0, 1) });
    expect(s.choice).toMatchObject({ kind: 'card', player: 'p1', candidates: [s23] });
    s = choose(s, s23);
    expect(s.battle?.blockers ?? s.battle?.chosenBlockers).toContain(s23);
    expect(s.battle?.blockers).not.toContain(target);
  });

  it('ไทคูน: สปิริตเผ่าข้ารับใช้ไม่มี Soul Core ก็ใช้ Kagemusha ได้ · อู่พิทักษ์สวรรค์: เสื่อมสภาพเน็กซัสเพื่ออัญเชิญไม่จ่ายคอสต์', () => {
    let s = setup();
    put(s, 'p2', no('จอมทัพใหญ่จักรกล ไทคูน'), 1);
    const servant = put(s, 'p2', no('สุนัขเครื่องกล คิชูด็อก'), 1); // ข้ารับใช้ (ชีลด์แดง/ม่วง/ฟ้า ไม่กันเขียว)
    const gate = put(s, 'p2', no('อู่พิทักษ์สวรรค์'), 0);
    const lancer = inHand(s, 'p2', no('แปดอัศวินเก็นจิ ทสึคิดาสุ แลนเซอร์'));
    const tatami = inHand(s, 'p1', no('เคล็ดวิชาพลิกเสื่อทาทามิ'));
    s = useMagic(s, 'p1', tatami);
    s = choose(s, servant);
    expect(s.choice).toMatchObject({ kind: 'option', player: 'p2' });
    const reserveBefore = s.players.p2.reserve.length;
    s = choose(s, optionIndex(s, 'ไม่จ่ายคอสต์'));
    expect(s.cards[gate]!.state).toBe('exhausted');
    expect(s.choice).toMatchObject({ kind: 'placeCores', player: 'p2' });
    s = choose(s, { pay: normalCores(s, 'p2').slice(0, 1) });
    expect(s.players.p2.reserve.length).toBe(reserveBefore - 1); // ไม่ได้จ่ายคอสต์ วางแค่ Core กำหนด Lv
    expect(s.choice).toMatchObject({ kind: 'card', candidates: [lancer] });
  });

  it('ทาเนงาชิมะ: เด็คของผู้เล่นทุกคนไม่ถูกทิ้ง', () => {
    let s = setup();
    const tane = put(s, 'p2', no('ทหารจักรกลพลปืนยาว ทาเนงาชิมะ'), 1);
    const doji = put(s, 'p1', no('โดจิทะเลฟ้า'), 1);
    const deck = s.players.p2.deck.length;
    s = attack(s, doji);
    expect(s.players.p2.deck.length).toBe(deck);
    expect(s.log.some((e) => e.type === 'staticApplied' && e.cardId === tane)).toBe(true);
  });

  it('คิชูด็อก: จั่ว 2 ใบในครั้งเดียวโดยเอฟเฟกต์ → การ์ดบนสนามและในมือทั้งหมดของฝ่ายนั้นไปใต้สุดเด็ค', () => {
    let s = setup();
    const dog = put(s, 'p2', no('สุนัขเครื่องกล คิชูด็อก'), 1);
    const mine = put(s, 'p1', DARIU, 2);
    const draw2 = inHand(s, 'p1', no('ดับเบิ้ลดรอว์'));
    const deck = s.players.p1.deck.length;
    const hand = s.players.p1.hand.length; // รวมดับเบิ้ลดรอว์
    s = useMagic(s, 'p1', draw2, 'main');
    expect(s.players.p1.field).toHaveLength(0);
    expect(s.players.p1.hand).toHaveLength(0);
    expect(s.players.p1.deck).toContain(mine);
    // เด็ค: -2 (จั่ว) + การ์ดในมือ (ไม่รวมเมจิคที่ใช้) + 2 ใบที่จั่ว + สนาม 1
    expect(s.players.p1.deck.length).toBe(deck - 2 + (hand - 1) + 2 + 1);
    expect(s.log.some((e) => e.type === 'staticApplied' && e.cardId === dog)).toBe(true);
  });

  it('คิชูด็อก: การ์ดนอกมือ (วางแสดง) ไม่ใช่การ์ดในมือ = ไม่ไปใต้สุดเด็ค (ผู้เล่นรายงาน 86.11.1)', () => {
    let s = setup();
    put(s, 'p2', no('สุนัขเครื่องกล คิชูด็อก'), 1);
    const shown = inHand(s, 'p1', DARIU);
    s.shownCards = [shown];
    const other = inHand(s, 'p1', DARIU);
    const draw2 = inHand(s, 'p1', no('ดับเบิ้ลดรอว์'));
    s = useMagic(s, 'p1', draw2, 'main');
    expect(s.players.p1.hand).toEqual([shown]);
    expect(s.shownCards).toEqual([shown]);
    expect(s.players.p1.deck).toContain(other);
  });

  it('คิชูด็อกที่ถูกทำลายในเอฟเฟกต์เดียวกัน (สถานะรอ) ไม่ทำงานกับการจั่ว 2 ใบของเอฟเฟกต์นั้น (กฎทางการ Ver.17.0 · ผู้เล่นรายงาน 86.11.1)', () => {
    let s = setup();
    const dog = put(s, 'p2', no('สุนัขเครื่องกล คิชูด็อก'), 1);
    put(s, 'p2', DARIU, 1);
    const mine = put(s, 'p1', DARIU, 1);
    const chiffon = inHand(s, 'p1', no('เทพภูตอาหารเลิศรส เอแคลร์-ชิฟฟอน'));
    s = act(s, { type: 'accel', player: 'p1', cardId: chiffon, payment: normalCores(s).slice(0, 8) });
    while (s.choice) s = choose(s, 0);
    expect(s.players.p2.trashCards).toContain(dog);
    expect(s.players.p1.field).toContain(mine);
    expect(s.players.p1.hand.length).toBeGreaterThanOrEqual(2);
  });

  it('โคเลออน: คอสต์ -1 ใช้ต่อจาก "คอสต์เป็น 5" ของมหาดาราจักรเปล่งประกาย = 4 (ผู้เล่นรายงาน 86.11.1)', () => {
    const s = setup();
    put(s, 'p1', no('มหาดาราจักรเปล่งประกาย'), 0);
    const saji = inHand(s, 'p1', no('เทพอัศวินมังกรแสง ซาจิตโต้-อพอลโลดราก้อน (REVIVAL)'));
    expect(baseCost(s, db, saji)).toBe(5);
    put(s, 'p1', no('โคเลออน'), 1);
    expect(baseCost(s, db, saji)).toBe(4);
  });

  it('ดาบภูต มุราซาเมะ: ย้ายคอร์ไม่ได้ (คู่แข่งไม่รับผลเอฟเฟกต์) = ไม่จั่ว (ผู้เล่นรายงาน 86.11.1)', () => {
    let s = setup();
    const host = put(s, 'p1', DARIU, 1);
    const mura = brave(s, host, 'ดาบภูต มุราซาเมะ');
    put(s, 'p2', no('ม้าดาว โคลุตโต'), 2); // ฟื้นสภาพ = ไม่รับผลเอฟเฟกต์ของคู่แข่ง
    put(s, 'p2', no('ม้าดาว โคลุตโต'), 1);
    s = attack(s, host);
    s = act(s, { type: 'passFlash', player: 'p2' });
    const hand = s.players.p1.hand.length;
    s = act(s, { type: 'activate', player: 'p1', cardId: host, source: 1, from: mura });
    expect(s.choice).toBeNull();
    expect(s.players.p1.hand).toHaveLength(hand);
  });

  it('วิแอร์เจ RV (เหลือง) ห้ามโจมตีคอสต์ 13 ไม่ได้ ถ้าตัวนั้นมี Ultra Shield เหลือง (สไตรค์เวิร์ม-เลโอ RV + เบรฟคอสต์ 5 · ผู้เล่นรายงาน 86.11.1)', () => {
    let s = setup();
    put(s, 'p2', no('เทพสงครามกันย์ วิแอร์เจ (REVIVAL)'), 1);
    const leo = put(s, 'p1', no('เทพมังกรจักรกลสิงห์ สไตรค์เวิร์ม-เลโอ (REVIVAL)'), 2);
    brave(s, leo, 'สุดยอด-เทพมารอัคคี');
    const plain = put(s, 'p1', no('ฟรุตเซล บลูบลูเบอร์รี่'), 1); // คอสต์ 3 ไม่มีชีลด์ = ถูกห้าม
    s = act(s, { type: 'endMain', player: 'p1' });
    expect(fails(s, { type: 'declareAttack', player: 'p1', attackerId: plain })).not.toBe('ok');
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: leo });
    expect(s.battle?.attackerId).toBe(leo);
  });

  it('ฟรุตเชนจ์ (เหลือง) สลับ BP ไม่ได้ ถ้าตัวที่สู้กันมี Ultra Shield เหลือง (สไตรค์เวิร์ม-เลโอ RV · ผู้เล่นรายงาน 86.11.1)', () => {
    let s = setup();
    const leo = put(s, 'p1', no('เทพมังกรจักรกลสิงห์ สไตรค์เวิร์ม-เลโอ (REVIVAL)'), 1);
    const blocker = put(s, 'p2', DARIU, 1);
    const fc = inHand(s, 'p2', no('ฟรุตเชนจ์'));
    s = attack(s, leo);
    while (s.choice) s = choose(s, 0);
    s = useMagic(s, 'p2', fc);
    while (s.choice) s = choose(s, 0);
    while (s.battle?.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: blocker });
    while (s.battle?.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    while (s.choice) s = choose(s, 0);
    expect(s.players.p1.field).toContain(leo);
    expect(s.players.p2.trashCards).toContain(blocker);
  });

  it('คิชูด็อก: การ์ดที่ไม่รับผลเอฟเฟกต์ของคิชูด็อก (ทาเคะนาชิ ฟอร์เทรส) อยู่บนสนามต่อ (ผู้เล่นรายงาน 86.6.1)', () => {
    let s = setup();
    put(s, 'p2', no('สุนัขเครื่องกล คิชูด็อก'), 1);
    const mine = put(s, 'p1', DARIU, 2);
    const fortress = put(s, 'p1', no('แปดอัศวินเก็นจิ ทาเคะนาชิ ฟอร์เทรส'), 1); // ไม่รับผลเอฟเฟกต์ใด ๆ ยกเว้นสปิริต "เก็นจิ"
    const draw2 = inHand(s, 'p1', no('ดับเบิ้ลดรอว์'));
    s = useMagic(s, 'p1', draw2, 'main');
    expect(s.players.p1.field).toEqual([fortress]);
    expect(s.cards[fortress]!.cores).toHaveLength(1);
    expect(s.players.p1.deck).toContain(mine);
    expect(s.players.p1.hand).toHaveLength(0);
  });

  it('คิชูด็อก: การ์ดในมือไม่รับผลเอฟเฟกต์ของคู่แข่ง (สมบัติลับแห่งจักรวรรดิทะเล) = การ์ดในมืออยู่ต่อ สนามยังไปใต้สุดเด็ค (ผู้เล่นรายงาน 86.7.5)', () => {
    let s = setup();
    put(s, 'p2', no('สุนัขเครื่องกล คิชูด็อก'), 1);
    const mine = put(s, 'p1', DARIU, 2);
    const treasure = put(s, 'p1', no('สมบัติลับแห่งจักรวรรดิทะเล'), 0);
    const draw2 = inHand(s, 'p1', no('ดับเบิ้ลดรอว์'));
    const hand = s.players.p1.hand.length; // รวมดับเบิ้ลดรอว์
    s = useMagic(s, 'p1', draw2, 'main');
    expect(s.players.p1.deck).toContain(mine);
    expect(s.players.p1.deck).toContain(treasure);
    expect(s.players.p1.field).toHaveLength(0);
    // มือ: ไม่รวมเมจิคที่ใช้ + 2 ใบที่จั่ว
    expect(s.players.p1.hand).toHaveLength(hand - 1 + 2);
    expect(s.log.some((e) => e.type === 'staticApplied' && e.cardId === treasure)).toBe(true);
  });

  it('คิชูด็อกของเราเอง: มือไม่รับผลเอฟเฟกต์ของ "คู่แข่ง" เท่านั้น = การ์ดในมือเรายังไปใต้สุดเด็ค', () => {
    let s = setup();
    put(s, 'p1', no('สุนัขเครื่องกล คิชูด็อก'), 1);
    put(s, 'p1', no('สมบัติลับแห่งจักรวรรดิทะเล'), 0);
    const draw2 = inHand(s, 'p1', no('ดับเบิ้ลดรอว์'));
    s = useMagic(s, 'p1', draw2, 'main');
    expect(s.players.p1.hand).toHaveLength(0);
  });

  it('ฮาคุโดวโทคาเงะ Lv2: คู่แข่งอัญเชิญสปิริตคอสต์ไม่เกิน 3 ใช้สัญลักษณ์ลดคอสต์ไม่ได้', () => {
    const s = setup();
    put(s, 'p1', DARIU, 1); // เจ็มแดง 1: ปกติดาริวคอสต์ 0
    expect(payableCost(s, db, 'p1', db.get(DARIU))).toBe(0);
    put(s, 'p2', no('ฮาคุโดวโทคาเงะ'), 2);
    expect(payableCost(s, db, 'p1', db.get(DARIU))).toBe(1);
  });

  it('ฮาคุโดวโทคาเงะ: เรืองแสงเฉพาะตอนคู่แข่งต้องจ่ายแพงขึ้นจริง (มีสัญลักษณ์ที่ลดได้)', () => {
    const summonDariu = (withSymbol: boolean) => {
      let s = setup();
      if (withSymbol) put(s, 'p1', DARIU, 1); // เจ็มแดงที่ปกติลดคอสต์ดาริวได้
      const haku = put(s, 'p2', no('ฮาคุโดวโทคาเงะ'), 2);
      const card = inHand(s, 'p1', DARIU);
      const [pay, place] = normalCores(s);
      s = act(s, { type: 'summon', player: 'p1', cardId: card, payment: [pay!], placement: [place!] });
      return s.log.some((e) => e.type === 'staticApplied' && e.cardId === haku);
    };
    expect(summonDariu(true)).toBe(true);
    expect(summonDariu(false)).toBe(false); // ไม่มีสัญลักษณ์ให้ลดอยู่แล้ว = ไม่ได้จ่ายแพงขึ้น
  });

  it('ไคโดว ทสึโนะชิงะ: รวมร่างกับเบรฟได้ 2 ใบ · Lv2 รวมร่าง 2 ใบ: จบการต่อสู้แล้วฟื้นสภาพ', () => {
    let s = setup();
    const kaido = put(s, 'p1', no('ขุนศึกดาบศักดิ์สิทธิ์ ไคโดว ทสึโนะชิงะ'), 3);
    const b1 = put(s, 'p1', no('โฮทารุมารุ'), 1);
    const b2 = put(s, 'p1', no('อิจิโกะฮิโทฟุริ'), 1);
    const b3 = put(s, 'p1', no('อสูรเกราะกระดอง คาบุโตะกาเมะ'), 1);
    s = act(s, { type: 'brave', player: 'p1', braveId: b1, hostId: kaido });
    s = act(s, { type: 'brave', player: 'p1', braveId: b2, hostId: kaido });
    expect(s.cards[kaido]!.braves).toHaveLength(2);
    expect(fails(s, { type: 'brave', player: 'p1', braveId: b3, hostId: kaido })).not.toBe('ok');
    s = attack(s, kaido);
    while (s.battle?.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    s = act(s, { type: 'noBlock', player: 'p2' });
    expect(s.cards[kaido]!.state).toBe('refresh');
  });

  it('ไคโดว ทสึโนะชิงะ: โจมตีตอนมีเบรฟ 1 ใบ แล้วได้ใบที่ 2 ระหว่างการต่อสู้ = จบการต่อสู้ฟื้นสภาพ · ยังมีใบเดียว = ไม่ฟื้น (Q11713 · ผู้เล่นรายงาน 86.6.2)', () => {
    const run = (second: boolean) => {
      let s = setup();
      const kaido = put(s, 'p1', no('ขุนศึกดาบศักดิ์สิทธิ์ ไคโดว ทสึโนะชิงะ'), 3);
      brave(s, kaido, 'โฮทารุมารุ');
      s = attack(s, kaido);
      if (second) brave(s, kaido, 'อิจิโกะฮิโทฟุริ'); // เช่น Catalyze โซลเบิร์สเบรฟมารวมร่าง
      while (s.battle?.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
      s = act(s, { type: 'noBlock', player: 'p2' });
      return s.cards[kaido]!.state;
    };
    expect(run(true)).toBe('refresh');
    expect(run(false)).toBe('exhausted');
  });

  it('คราวน์-โซลาร์ (Charge): เอฟเฟกต์ฟื้นสภาพของเรา +1 ตัว → รวมร่างโจมตี ฟื้นสภาพสปิริตที่ไม่ได้รวมร่าง 2 ตัว', () => {
    let s = setup();
    const host = put(s, 'p1', no('แปดอัศวินเก็นจิ ฮิสะมารุ บัสเตอร์'), 1);
    brave(s, host, 'ดาบแสงแห่งนภา คราวน์-โซลาร์');
    const a = put(s, 'p1', DARIU, 1, false, 'exhausted');
    const b = put(s, 'p1', DARIU, 1, false, 'exhausted');
    s = attack(s, host);
    expect(s.choice).toMatchObject({ kind: 'multiCard', player: 'p1', count: 2 });
    s = choose(s, { cards: [a, b] });
    expect(s.cards[a]!.state).toBe('refresh');
    expect(s.cards[b]!.state).toBe('refresh');
  });

  it('คามุย-ฮายาเตะ: Charge เสื่อมสภาพ +1 ตัว · เสื่อมสภาพได้ตั้งแต่ 3 ตัว → ผู้รวมร่างฟื้นสภาพ', () => {
    let s = setup();
    const host = put(s, 'p1', no('ผู้นำมารวายุ ชิโนบิโอว'), 1); // คอสต์ 6
    brave(s, host, 'ดาบคู่แห่งวายุกรรโชก คามุย-ฮายาเตะ');
    put(s, 'p1', no('ดาบคู่แห่งวายุกรรโชก คามุย-ฮายาเตะ'), 1); // อยู่เดี่ยว Lv1: Charge +1
    put(s, 'p1', no('ดาบคู่แห่งวายุกรรโชก คามุย-ฮายาเตะ'), 1);
    const t1 = put(s, 'p2', DARIU, 1);
    const t2 = put(s, 'p2', DARIU, 1);
    const t3 = put(s, 'p2', DARIU, 1);
    s = attack(s, host);
    s = choose(s, { cards: [t1, t2, t3] });
    expect([t1, t2, t3].every((t) => s.cards[t]!.state === 'exhausted')).toBe(true);
    expect(s.cards[host]!.state).toBe('refresh');
  });

  it('ลองเคพ: ไลฟ์เสียหายจากสปิริตคู่แข่งได้ 1 เม็ดต่อตัวต่อเทิร์น', () => {
    let s = setup();
    const cape = put(s, 'p2', no('No.42 ลองเคพ'), 0);
    const host = put(s, 'p1', no('ขุนศึกดาบศักดิ์สิทธิ์ ไคโดว ทสึโนะชิงะ'), 1);
    brave(s, host, 'อสูรเกราะกระดอง คาบุโตะกาเมะ'); // เจ็ม 2
    const life = s.players.p2.life.length;
    s = attack(s, host);
    while (s.battle?.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    s = act(s, { type: 'noBlock', player: 'p2' });
    expect(s.players.p2.life.length).toBe(life - 1);
    expect(s.log.some((e) => e.type === 'staticApplied' && e.cardId === cape)).toBe(true);
  });

  it('ลิมิเต็ดบาเรีย: ในเทิร์นนี้ไลฟ์ไม่เสียหายจากการโจมตีของสปิริตคอสต์ 4 ขึ้นไป', () => {
    let s = setup();
    const big = put(s, 'p1', no('ขุนศึกดาบศักดิ์สิทธิ์ ไคโดว ทสึโนะชิงะ'), 1);
    const barrier = inHand(s, 'p2', no('ลิมิเต็ดบาเรีย'));
    const life = s.players.p2.life.length;
    s = attack(s, big);
    s = useMagic(s, 'p2', barrier);
    while (s.battle?.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    s = act(s, { type: 'noBlock', player: 'p2' });
    expect(s.players.p2.life.length).toBe(life);
  });

  it('อิจิโกะฮิโทฟุริ: เริ่มแอทแท็คสเต็ปของคู่แข่ง เลือกสปิริตคู่แข่ง → ต้องโจมตีเป็นใบแรก และผู้รวมร่างเข้าป้องกันเอง', () => {
    let s = setup();
    const host = put(s, 'p2', no('ขุนศึกดาบศักดิ์สิทธิ์ ไคโดว ทสึโนะชิงะ'), 1);
    brave(s, host, 'อิจิโกะฮิโทฟุริ');
    const a = put(s, 'p1', DARIU, 1);
    const b = put(s, 'p1', DARIU, 1);
    s = act(s, { type: 'endMain', player: 'p1' });
    expect(s.choice).toMatchObject({ kind: 'card', player: 'p2' });
    s = choose(s, b);
    expect(fails(s, { type: 'declareAttack', player: 'p1', attackerId: a })).toBe('MUST_ATTACK');
    expect(fails(s, { type: 'endAttackStep', player: 'p1' })).not.toBe('ok');
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: b });
    expect(s.battle?.blockers).toContain(host);
  });

  it('เกรย์ไนท์ (มี Soul Core): การ์ดสปิริตเผ่าวายุนินจาในมือได้รับ [Quick]', () => {
    let s = setup();
    put(s, 'p2', no('มารวายุ เกรย์ไนท์'), 1, true);
    const kanguru = inHand(s, 'p2', no('นินจาเขี้ยวพิศวง คันการุ'));
    const atk = put(s, 'p1', DARIU, 1);
    s = attack(s, atk);
    const cost = payableCost(s, db, 'p2', db.get(no('นินจาเขี้ยวพิศวง คันการุ')));
    const res = normalCores(s, 'p2');
    s = act(s, { type: 'summon', player: 'p2', cardId: kanguru, payment: res.slice(0, cost), placement: res.slice(cost, cost + 1) });
    expect(s.players.p2.field).toContain(kanguru);
  });

  it('โอโอชิโอ (Soul Burst): หลังเอฟเฟกต์เมื่ออัญเชิญของคู่แข่งทำงาน · สนามคู่แข่ง 2 สี → เสื่อมสภาพทั้งหมด', () => {
    let s = setup();
    const burst = inHand(s, 'p2', no('นินจาผีเสื้อราตรีสวมเกราะ โอโอชิโอ'));
    s.players.p2.hand = s.players.p2.hand.filter((x) => x !== burst);
    s.players.p2.burst = burst;
    const red = put(s, 'p1', DARIU, 1);
    put(s, 'p2', DARIU, 1); // เป้าของชิมอน
    const shimon = inHand(s, 'p1', no('ผู้ใช้ศาสตร์มายา ชิมอน')); // ม่วง · เมื่ออัญเชิญ: ส่งคอร์คู่แข่ง (บังคับ)
    const cost = payableCost(s, db, 'p1', db.get(no('ผู้ใช้ศาสตร์มายา ชิมอน')));
    const res = normalCores(s);
    s = act(s, { type: 'summon', player: 'p1', cardId: shimon, payment: res.slice(0, cost), placement: res.slice(cost, cost + 1) });
    while (s.choice && s.choice.player === 'p1') s = choose(s, (s.choice as { candidates: string[] }).candidates[0]!);
    // p2 ถูกถามเปิดเบิร์ส
    expect(s.choice).toMatchObject({ kind: 'option', player: 'p2' });
    s = choose(s, 0);
    while (s.choice?.kind === 'placeCores') s = choose(s, { pay: normalCores(s, 'p2').slice(0, 1) });
    expect(s.cards[red]!.state).toBe('exhausted');
    expect(s.cards[shimon]!.state).toBe('exhausted');
  });

  it('ฟอร์ซโคล์ท [Flash]: นำสปิริตคู่แข่งที่มีเจ็มตั้งแต่ 2 เม็ดกลับขึ้นมือทั้งหมด', () => {
    let s = setup();
    const one = put(s, 'p2', DARIU, 1);
    const two = put(s, 'p2', no('ขุนศึกดาบศักดิ์สิทธิ์ ไคโดว ทสึโนะชิงะ'), 1);
    brave(s, two, 'อสูรเกราะกระดอง คาบุโตะกาเมะ');
    const colt = inHand(s, 'p1', no('ฟอร์ซโคล์ท'));
    s = useMagic(s, 'p1', colt, 'flash');
    expect(s.players.p2.field).toContain(one);
    expect(s.players.p2.hand).toContain(two);
  });

  it('โทคิชาเนะ [Catalyze]: หลังจากเบิร์สนั้นถูกสั่งใช้ นำสปิริตที่มีเบิร์สบนสนามไปเซ็ทเบิร์ส', () => {
    let s = setup();
    const toki = put(s, 'p1', no('นินจามารวายุชั้นสูง โทคิชาเนะ'), 2, true);
    const hakugein = inHand(s, 'p1', no('ป้อมปราการเครื่องกล ฮาคุเกอิน')); // Soul Burst: อัญเชิญตัวเอง
    s.players.p1.hand = s.players.p1.hand.filter((x) => x !== hakugein);
    s.players.p1.burst = hakugein;
    s = attack(s, toki);
    s = choose(s, 0); // Catalyze
    while (s.choice?.kind === 'placeCores') s = choose(s, { pay: normalCores(s).slice(0, 1) });
    expect(s.players.p1.field).toContain(hakugein);
    expect(s.choice).toMatchObject({ kind: 'card', candidates: [hakugein] });
    s = choose(s, hakugein);
    expect(s.players.p1.burst).toBe(hakugein);
  });

  it('อุสึบะคาเงโร่: ชนะและทำลายผู้ป้องกันจากการเทียบ BP → ส่งคอร์ไลฟ์คู่แข่ง 1 เม็ดลงแทรช', () => {
    let s = setup();
    const host = put(s, 'p1', no('แปดอัศวินเก็นจิ ฮิสะมารุ บัสเตอร์'), 1);
    brave(s, host, 'ดาบมารแมลงดำ อุสึบะคาเงโร่');
    const blocker = put(s, 'p2', DARIU, 1);
    const life = s.players.p2.life.length;
    const trash = s.players.p2.trashCores.length;
    s = attack(s, host);
    while (s.battle?.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: blocker });
    while (s.battle?.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    expect(s.players.p2.field).not.toContain(blocker);
    expect(s.players.p2.life.length).toBe(life - 1);
    expect(s.players.p2.trashCores.length).toBeGreaterThan(trash);
  });

  it('เบิร์สโอเทนตะ "อัญเชิญเบรฟนี้" ตอนผู้รวมร่างที่มีอยู่มีแต่ ทาเคะนาชิ ฟอร์เทรส (ไม่รับผลเอฟเฟกต์): ลงเป็นสปิริต ไม่หายไปจากเกม (รายงานผู้เล่น)', () => {
    let s = setup();
    const attacker = put(s, 'p1', DARIU, 1);
    const target = put(s, 'p1', DARIU, 1);
    const fort = put(s, 'p2', no('แปดอัศวินเก็นจิ ทาเคะนาชิ ฟอร์เทรส'), 6);
    const burst = inHand(s, 'p2', no('ดาบเทพธรณี โอเทนตะ'));
    s.players.p2.hand = s.players.p2.hand.filter((x) => x !== burst);
    s.players.p2.burst = burst;
    s.players.p2.reserve = s.players.p2.reserve.slice(0, 1);
    s = attack(s, attacker);
    s = choose(s, optionIndex(s, 'เปิด'));
    s = choose(s, target);
    expect(s.choice).toMatchObject({ kind: 'placeCores', player: 'p2', cardId: burst });
    s = choose(s, { pay: [s.cards[fort]!.cores[0]!] });
    expect(s.players.p2.field).toContain(burst);
    expect(s.cards[fort]!.braves).toEqual([]);
  });

  it('โอเทนตะ [Flash เมื่อโจมตี]: นำ Soul Core ในแทรชมาวางบนผู้รวมร่าง แล้วนำสปิริตคู่แข่งกลับขึ้นมือ', () => {
    let s = setup();
    const host = put(s, 'p1', no('แปดอัศวินเก็นจิ ฮิสะมารุ บัสเตอร์'), 1);
    brave(s, host, 'ดาบเทพธรณี โอเทนตะ');
    const soul = soulInTrash(s, 'p1');
    const target = put(s, 'p2', DARIU, 1);
    s = attack(s, host);
    s = act(s, { type: 'passFlash', player: 'p2' });
    s = act(s, { type: 'activate', player: 'p1', cardId: host, source: 1 });
    expect(s.cards[host]!.cores).toContain(soul);
    s = choose(s, target);
    expect(s.players.p2.hand).toContain(target);
  });

  it('ชิโนบิโอว [Flash]: ส่งคอร์ 2 เม็ดลงรีเสิร์ฟ เพื่อเสื่อมสภาพ · เซฟิโร-แอรีส Lv3 ล็อกคอร์ = ส่งไม่ได้ ไม่เสื่อมสภาพ (ผู้เล่นรายงาน 86.7.4)', () => {
    const run = (aries: boolean) => {
      let s = setup();
      const host = put(s, 'p1', no('ผู้นำมารวายุ ชิโนบิโอว'), 3); // Lv2
      const atk = put(s, 'p1', DARIU, 1);
      if (aries) put(s, 'p2', no('เทพพฤกษาแกะขาว เซฟิโร-แอรีส'), 4); // Lv3
      const target = put(s, 'p2', DARIU, 1);
      s = attack(s, atk);
      s = act(s, { type: 'passFlash', player: 'p2' });
      s = act(s, { type: 'activate', player: 'p1', cardId: host, source: 1 });
      if (s.choice?.kind === 'option') s = choose(s, optionIndex(s, 'ส่งคอร์ 2 เม็ด'));
      if (s.choice?.kind === 'card') s = choose(s, target);
      return { cores: s.cards[host]!.cores.length, state: s.cards[target]!.state };
    };
    expect(run(false)).toEqual({ cores: 1, state: 'exhausted' });
    expect(run(true)).toEqual({ cores: 3, state: 'refresh' });
  });

  it('ไทคูน + Brave โอเทนตะ: Flash บรรทัดเดียวกันแยกด้วย from · เทิร์นละครั้งของโอเทนตะนับที่ Brave', async () => {
    const { activatableOptions } = await import('../src');
    let s = setup();
    const host = put(s, 'p1', no('จอมทัพใหญ่จักรกล ไทคูน'), 2);
    const otenta = brave(s, host, 'ดาบเทพธรณี โอเทนตะ');
    const machine = put(s, 'p1', no('จอมทัพใหญ่จักรกล ไทคูน'), 1);
    const soul = soulInTrash(s, 'p1');
    const target = put(s, 'p2', DARIU, 1);
    s = attack(s, host);
    s = act(s, { type: 'passFlash', player: 'p2' });
    // ทั้งสองอันเป็นบรรทัด 1 แต่คนละเจ้าของ
    expect(activatableOptions(s, db, 'p1', host).map((o) => [o.from, o.ability.source])).toEqual([
      [host, 1],
      [otenta, 1],
    ]);
    // เลือกของโอเทนตะ (from = Brave) → ทำงานเอฟเฟกต์ของโอเทนตะ ไม่ใช่ของไทคูน
    s = act(s, { type: 'activate', player: 'p1', cardId: host, source: 1, from: otenta });
    expect(s.cards[host]!.cores).toContain(soul);
    s = choose(s, target);
    expect(s.players.p2.hand).toContain(target);
    expect(s.players.p1.field).toContain(machine);
    expect(s.cards[otenta]!.usedThisTurn).toEqual([1]);
    expect(s.cards[host]!.usedThisTurn).toEqual([]);
    // โอเทนตะใช้ครบแล้ว แต่ของไทคูนยังใช้ได้ (ไม่ใช้โควตาร่วมกัน)
    s = act(s, { type: 'passFlash', player: 'p2' });
    expect(activatableOptions(s, db, 'p1', host).map((o) => o.from)).toEqual([host]);
    expect(fails(s, { type: 'activate', player: 'p1', cardId: host, source: 1, from: otenta })).toBe('CANNOT_ACTIVATE');
    s = act(s, { type: 'activate', player: 'p1', cardId: host, source: 1 });
    if (s.choice) s = choose(s, machine);
    expect(s.players.p1.hand).toContain(machine);
    expect(s.cards[host]!.state).toBe('refresh');
  });

  it('โควจิกิริ [Flash]: ย้ายเบรฟไปสปิริตอื่น (ผู้รวมร่างเดิมเสื่อมสภาพ → ตัวใหม่เสื่อมสภาพ กติกา 04 ข้อ 1)', () => {
    let s = setup();
    const host = put(s, 'p1', no('แปดอัศวินเก็นจิ ฮิสะมารุ บัสเตอร์'), 1);
    const kojiki = brave(s, host, 'ดาบปีกวายุ โควจิกิริ');
    const other = put(s, 'p1', no('ขุนศึกดาบศักดิ์สิทธิ์ ไคโดว ทสึโนะชิงะ'), 1);
    s = attack(s, host);
    s = act(s, { type: 'passFlash', player: 'p2' });
    s = act(s, { type: 'activate', player: 'p1', cardId: host, source: 1 });
    s = choose(s, other);
    expect(s.cards[other]!.braves).toContain(kojiki);
    expect(s.cards[host]!.braves).not.toContain(kojiki);
    expect(s.cards[other]!.state).toBe('exhausted');
  });

  it('โทเงะแอนท์: ถูกทำลาย (มี Soul Core) → คอร์วอยด์ 2 เม็ดวางรีเสิร์ฟ', () => {
    let s = setup();
    const ant = put(s, 'p2', no('โทเงะแอนท์'), 1, true);
    const atk = put(s, 'p1', DARIU, 1);
    s = attack(s, atk);
    while (s.battle?.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: ant });
    const reserve = s.players.p2.reserve.length;
    while (s.battle?.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    expect(s.players.p2.trashCards).toContain(ant);
    // Core บนการ์ด 1 (Soul) กลับรีเสิร์ฟ + คอร์วอยด์ 2
    expect(s.players.p2.reserve.length).toBe(reserve + 1 + 2);
  });

  it('ฮาคุเกอิน Lv2: สปิริตเผ่าข้ารับใช้ของเราโจมตี → ไม่ถูกป้องกันโดยสปิริตที่ BP ไม่เกินผู้โจมตี', () => {
    let s = setup();
    put(s, 'p1', no('ป้อมปราการเครื่องกล ฮาคุเกอิน'), 3);
    const servant = put(s, 'p1', no('นักรบเครื่องกล S23'), 1); // BP 5000
    const small = put(s, 'p2', DARIU, 1); // 3000
    const big = put(s, 'p2', DARIU, 5); // 8000
    s = attack(s, servant);
    const blockers = blockersFor(s, db, 'p2');
    expect(blockers).not.toContain(small);
    expect(blockers).toContain(big);
    expect(currentBp(s, db, servant)).toBe(5000);
  });

  describe('No.25 โกรวซเลเบรชั่น: แอทแท็คสเต็ป เมื่อสปิริตเราถูกอัญเชิญ → คอร์วอยด์ 1 เม็ดวางรีเสิร์ฟ', () => {
    const HAWK = no('เหยี่ยวชุดเกราะ ชุยรัน-ฮอว์ค'); // Brave คอสต์ 1 Flash [Quick], รวมร่างคอสต์ 6+
    const OGUMA = no('นักพรตชั่วร้าย โอกุมะ'); // คอสต์ 6
    /** p1 โจมตีด้วยโอกุมะ แล้วอยู่ใน Flash ที่ p1 ถือ priority */
    const inFlash = () => {
      let s = setup();
      put(s, 'p1', no('No.25 โกรวซเลเบรชั่น'), 0);
      const host = put(s, 'p1', OGUMA, 1);
      const hawk = inHand(s, 'p1', HAWK);
      s = attack(s, host);
      s = act(s, { type: 'passFlash', player: 'p2' });
      return { s, host, hawk };
    };

    it('เบรฟที่อัญเชิญมารวมร่างทันที = เบรฟ ไม่ใช่สปิริต (กติกา 04): ไม่ทำงาน', () => {
      let { s, host, hawk } = inFlash();
      const before = s.players.p1.reserve.length;
      s = act(s, { type: 'summon', player: 'p1', cardId: hawk, payment: normalCores(s).slice(0, 1), placement: [], braveOnto: host });
      expect(s.cards[host]!.braves).toEqual([hawk]);
      expect(s.players.p1.reserve.length).toBe(before - 1); // จ่าย 1 · ไม่ได้คอร์วอยด์
    });

    it('เบรฟที่อัญเชิญลงมายืนเดี่ยว ≠ สปิริตถูกอัญเชิญ: ไม่ทำงาน (ルールマニュアル「ブレイヴカードをスピリット状態で召喚しても、スピリットの召喚とは扱われません」)', () => {
      let { s, hawk } = inFlash();
      const before = s.players.p1.reserve.length;
      const [pay, place] = normalCores(s);
      s = act(s, { type: 'summon', player: 'p1', cardId: hawk, payment: [pay!], placement: [place!] });
      expect(s.players.p1.field).toContain(hawk);
      expect(s.players.p1.reserve.length).toBe(before - 2); // จ่าย 1 วาง 1 · ไม่ได้คอร์วอยด์
    });
  });
});

describe('ชีลด์กันเอฟเฟกต์ (แก้บั๊ก)', () => {
  it('ชิโมะคาเสะ (ไม่รับผลเอฟเฟกต์สปิริตของคู่แข่ง): ฟง-นี้ด เสื่อมสภาพ BP รวมไม่เกิน 10000 เลือกไม่ได้', () => {
    let s = setup();
    const fong = put(s, 'p1', no('ราชาผึ้ง ฟง-นี้ด'), 1);
    const shimo = put(s, 'p2', no('เสนาธิการเครื่องกล ชิโมะคาเสะ'), 1);
    const plain = put(s, 'p2', DARIU, 1);
    s = attack(s, fong);
    expect(s.choice).toMatchObject({ kind: 'multiCard', candidates: [plain] });
    s = choose(s, { cards: [plain] });
    expect(s.cards[shimo]!.state).toBe('refresh');
  });
});

describe('Kagemusha / Consecutive Blade ตามกติกา 14 (แก้บั๊ก)', () => {
  it('Kagemusha ชิโมะคาเสะ (ไม่รับผลเมจิคคู่แข่ง): ดูดเอฟเฟกต์มาแล้วลบทิ้ง ไม่โดนผลทั้งสองใบ', () => {
    let s = setup();
    const target = put(s, 'p2', DARIU, 1, true);
    const shimo = inHand(s, 'p2', no('เสนาธิการเครื่องกล ชิโมะคาเสะ'));
    const tatami = inHand(s, 'p1', no('เคล็ดวิชาพลิกเสื่อทาทามิ'));
    s = useMagic(s, 'p1', tatami);
    s = choose(s, target);
    s = choose(s, optionIndex(s, 'อัญเชิญ'));
    s = choose(s, { pay: normalCores(s, 'p2').slice(0, (s.choice as { cost: number }).cost) });
    s = choose(s, { pay: normalCores(s, 'p2').slice(0, 1) });
    expect(s.players.p2.field).toContain(shimo);
    expect(s.choice).toBeNull();
    expect(s.cards[shimo]!.state).toBe('refresh');
    expect(s.cards[target]!.state).toBe('refresh');
  });

  it('Kagemusha ทำงานกับเอฟเฟกต์เล็งตาม BP รวม (ราชาผึ้ง ฟง-นี้ด)', () => {
    let s = setup();
    const fong = put(s, 'p1', no('ราชาผึ้ง ฟง-นี้ด'), 1);
    const target = put(s, 'p2', DARIU, 1, true);
    inHand(s, 'p2', no('นักรบเครื่องกล S23'));
    s = attack(s, fong);
    expect(s.choice).toMatchObject({ kind: 'multiCard', player: 'p1' });
    s = choose(s, { cards: [target] });
    expect(s.choice).toMatchObject({ kind: 'option', player: 'p2' });
    expect(optionIndex(s, 'อัญเชิญ')).toBeGreaterThanOrEqual(0);
  });

  it('อุสึบะคาเงโร่ + ป้องกัน 2 ตัว (Consecutive Blade) ทำลายทั้งคู่: ส่งคอร์ไลฟ์ลงแทรชครั้งเดียว (ข้อควรรู้ 2)', () => {
    let s = setup();
    const host = put(s, 'p1', no('แปดอัศวินเก็นจิ ฮิสะมารุ บัสเตอร์'), 1);
    brave(s, host, 'ดาบมารแมลงดำ อุสึบะคาเงโร่');
    const b1 = put(s, 'p2', DARIU, 1);
    const b2 = put(s, 'p2', DARIU, 1);
    const life = s.players.p2.life.length;
    s = attack(s, host);
    while (s.battle?.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    // จำลอง [Consecutive Blade]: ต้องป้องกัน 2 ตัว
    s.battle!.maxBlockers = 2;
    s.battle!.consecutiveBlade = true;
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: b1 });
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: b2 });
    while (s.battle?.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    expect(s.players.p2.field).not.toContain(b1);
    expect(s.players.p2.field).not.toContain(b2);
    expect(s.players.p2.life.length).toBe(life - 1);
  });
});

describe('Kagemusha กับเอฟเฟกต์ "…ทั้งหมด" (Q&A ทางการ Q955–957)', () => {
  const runSteps = (s: GameState, steps: import('@bs/cards').Step[]) => {
    const src = put(s, 'p1', DARIU, 1);
    s.queue = [...s.queue, { controller: 'p1', sourceId: src, steps, paidWithSoul: false, trashWhenDone: false }];
    return act(s, { type: 'moveCores', player: 'p1', moves: [] });
  };
  const useKage = (s: GameState) => {
    s = choose(s, optionIndex(s, 'อัญเชิญ'));
    s = choose(s, { pay: normalCores(s, 'p2').slice(0, (s.choice as { cost: number }).cost) });
    return choose(s, { pay: normalCores(s, 'p2').slice(0, 1) });
  };
  it('เซ็นริวดาคุ Soul Drive "นำทั้งหมดกลับบนสุดเด็ค": ใช้ Kagemusha ได้ = กลับเฉพาะตัว Kagemusha', () => {
    let s = setup();
    const soul = put(s, 'p2', DARIU, 1, true);
    const other = put(s, 'p2', DARIU, 1);
    const s23 = inHand(s, 'p2', no('นักรบเครื่องกล S23'));
    s = runSteps(s, [{ do: 'bounceAllOpponent', filter: { types: ['spirit', 'ultimate', 'brave'] }, to: 'deckTop' }]);
    expect(s.choice).toMatchObject({ kind: 'option', player: 'p2' });
    s = useKage(s);
    expect(s.players.p2.field).toEqual(expect.arrayContaining([soul, other]));
    expect(s.players.p2.field).not.toContain(s23);
    expect(s.players.p2.deck[0]).toBe(s23);
  });
  it('"ทำลาย BP ไม่เกิน 3000 ทั้งหมด": Kagemusha ที่ BP เกิน = ไม่มีใครถูกทำลาย (Q957) · ไม่ใช้ = ทำลายตามปกติ', () => {
    let s = setup();
    const soul = put(s, 'p2', DARIU, 1, true);
    const other = put(s, 'p2', DARIU, 1);
    inHand(s, 'p2', no('นักรบเครื่องกล S23'));
    let t = runSteps(structuredClone(s), [{ do: 'destroyAllOpponent', filter: { types: ['spirit'], maxBp: 3000 } }]);
    t = choose(t, optionIndex(t, 'ไม่ใช้'));
    expect(t.players.p2.field).not.toContain(soul);
    expect(t.players.p2.field).not.toContain(other);
    let u = runSteps(s, [{ do: 'destroyAllOpponent', filter: { types: ['spirit'], maxBp: 1 } }]);
    // ไม่มีใครเข้าเงื่อนไข = ไม่ถาม
    expect(u.choice).toBeNull();
    expect(u.players.p2.field).toEqual(expect.arrayContaining([soul, other]));
  });
});
