// เคสจาก Forum 2026-12-30 (เย็น): 1587751965872492655 ไฮดรา · 1587760850188378164 + 1587778827084366035 ซูเปอร์โนวา · 1587789951284682754 พีซเมกเกอร์
import { describe, expect, it } from 'vitest';
import { loadAllCards, type Step } from '@bs/cards';
import { applyAction, baseCost, createGame, type Action, type GameState, type PlayerId } from '../src';

const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const DARIU = no('มุฉะดาริว');
const BIYAKI = no('บิยาคี');

let seq = 0;
function setup(): GameState {
  const deck = Array<string>(40).fill(DARIU);
  return structuredClone(createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 12, firstPlayerSkipsAttackStep: false } }).state);
}
function add(s: GameState, player: PlayerId, cardNo: string, zone: 'field' | 'hand', cores = 0): string {
  const id = `f30b-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const c = `f30b-core-${++seq}`;
    s.cores[c] = { id: c, owner: player, isSoul: false };
    return c;
  });
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player][zone].push(id);
  return id;
}
const put = (s: GameState, p: PlayerId, cardNo: string, cores: number) => add(s, p, cardNo, 'field', cores);
function act(s: GameState, action: Action): GameState {
  const r = applyAction(s, action, db);
  if (!r.ok) throw new Error(`${action.type}: ${r.error.code} ${r.error.message}`);
  return r.state;
}
const pick = (s: GameState, prefix: string) => {
  const c = s.choice!;
  if (c.kind !== 'option') throw new Error(`ไม่ใช่ตัวเลือก: ${c.kind}`);
  const i = c.options.findIndex((o) => o.startsWith(prefix));
  expect(i, c.options.join(' | ')).toBeGreaterThanOrEqual(0);
  return act(s, { type: 'choose', player: c.player, pick: i });
};
/** เอฟเฟกต์ของ p2 ทำลายสปิริตทั้งหมดของ p1 พร้อมกัน */
function wipe(s: GameState): GameState {
  const src = put(s, 'p2', DARIU, 1);
  s.queue.push({ controller: 'p2', sourceId: src, steps: [{ do: 'destroyAllOpponent', filter: { types: ['spirit'] } } as Step], paidWithSoul: false, trashWhenDone: false });
  return act(s, { type: 'moveCores', player: s.turnPlayer, moves: [] });
}

describe('ถูกทำลายพร้อมกันหลายตัว + เอฟเฟกต์ "จ่ายเพื่อให้คงอยู่" = จ่ายครั้งเดียว', () => {
  const hydra = () => {
    const s = setup();
    const ids = [put(s, 'p1', no('อัทไลอา-ไฮดรา'), 1), put(s, 'p1', BIYAKI, 1), put(s, 'p1', BIYAKI, 1)];
    return { ids, hand: s.players.p2.hand.length, s: wipe(s) };
  };
  it('อัทไลอา-ไฮดรา: ทิ้งมือคู่แข่ง 1 ใบ ทุกตัวคงอยู่แบบเสื่อมสภาพ (ข้อความแบบเดียวกับ Q7895 · ไฮดราเองด้วย Q5235)', () => {
    const { ids, hand, s } = hydra();
    let x = pick(s, 'สุ่มทิ้งการ์ดในมือคู่แข่ง 1 ใบ');
    if (x.choice?.kind === 'card') x = act(x, { type: 'choose', player: 'p1', pick: x.choice.candidates[0]! }); // เลือกใบคว่ำ 1 ใบ
    expect(x.choice).toBeNull();
    expect(x.players.p2.hand.length).toBe(hand - 1);
    for (const id of ids) {
      expect(x.players.p1.field).toContain(id);
      expect(x.cards[id]!.state).toBe('exhausted');
    }
  });
  it('อัทไลอา-ไฮดรา: ไม่ใช้ = ถูกทำลายทุกตัว ไม่ทิ้งมือ', () => {
    const { ids, hand, s } = hydra();
    const x = pick(s, 'ให้ ');
    expect(x.choice).toBeNull();
    expect(x.players.p2.hand.length).toBe(hand);
    for (const id of ids) expect(x.players.p1.trashCards).toContain(id);
  });
  it('โดจินกาขาว 2 ตัว: ทิ้งเด็ค 3 ใบ (ไม่ใช่ 6) คงอยู่ทั้งคู่ (Q5323)', () => {
    const s0 = setup();
    const ids = [put(s0, 'p1', no('โดจินกาขาว'), 1), put(s0, 'p1', no('โดจินกาขาว'), 1)];
    const deck = s0.players.p2.deck.length;
    const x = pick(wipe(s0), 'ทิ้งเด็คคู่แข่ง 3 ใบ');
    expect(x.choice).toBeNull();
    expect(x.players.p2.deck.length).toBe(deck - 3);
    for (const id of ids) expect(x.players.p1.field).toContain(id);
  });
  it('นักดาบยักษ์ อาร์ชิบอลด์: "ให้สปิริตนั้น" = คงอยู่ได้ตัวเดียว (แบบ Q22359)', () => {
    const s0 = setup();
    const terry = no('โจรสลัดฝึกหัด เทอร์รี่');
    const a = put(s0, 'p1', terry, 1);
    const b = put(s0, 'p1', terry, 1);
    const ar = put(s0, 'p1', no('นักดาบยักษ์ อาร์ชิบอลด์'), 3);
    s0.cards[ar]!.state = 'exhausted';
    const src = put(s0, 'p2', DARIU, 1);
    s0.queue.push({ controller: 'p2', sourceId: src, steps: [{ do: 'destroyAllOpponent', filter: { types: ['spirit'], state: 'refresh' } } as Step], paidWithSoul: false, trashWhenDone: false });
    let x = act(s0, { type: 'moveCores', player: s0.turnPlayer, moves: [] });
    expect(x.choice?.kind === 'option' && x.choice.options.length).toBe(3); // เลือกใบ a / ใบ b / ไม่ใช้
    x = act(x, { type: 'choose', player: 'p1', pick: 0 });
    expect(x.players.p1.field.filter((id) => id === a || id === b)).toHaveLength(1);
    expect(x.players.p1.field).not.toContain(ar);
  });
});

describe('ประกายแห่งซูเปอร์โนวา', () => {
  it('วางเน็กซัสจริง: ไม่ต้องเลือกใบ · [สามเทพมังกร] ทุกใบในมือคอสต์ = ไลฟ์ (Q22599)', () => {
    const s = setup();
    const nova = no('อัลติเมท ซีคเวิร์ม โนวา');
    const hand = [add(s, 'p1', nova, 'hand'), add(s, 'p1', nova, 'hand')];
    const nx = add(s, 'p1', no('ประกายแห่งซูเปอร์โนวา'), 'hand');
    const pay = s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul).slice(0, 4);
    const x = act(s, { type: 'deployNexus', player: 'p1', cardId: nx, payment: pay, placement: [] } as Action);
    expect(x.choice).toBeNull();
    for (const id of hand) expect(baseCost(x, db, id)).toBe(x.players.p1.life.length);
  });
});

describe('มังกรสันติ พีซเมกเกอร์ + เทพมารอัคคี', () => {
  const play = (cores: number) => {
    const s = setup();
    const pm = put(s, 'p1', no('มังกรสันติ พีซเมกเกอร์'), cores);
    const im = put(s, 'p1', no('เทพมารอัคคี'), 0);
    s.players.p1.field = s.players.p1.field.filter((x) => x !== im);
    s.cards[pm]!.braves.push(im);
    s.cards[im]!.imagine = { right: pm };
    const foe = put(s, 'p2', DARIU, 1);
    let x = act(act(s, { type: 'endMain', player: 'p1' }), { type: 'declareAttack', player: 'p1', attackerId: pm });
    for (let i = 0; i < 12 && x.choice; i++) x = act(x, { type: 'choose', player: x.choice.player, pick: x.choice.kind === 'card' ? x.choice.candidates[0]! : 0 } as Action);
    expect(x.players.p2.field).not.toContain(foe);
    return x.cards[pm]!.state;
  };
  it('Lv2: เอฟเฟกต์ [รวมร่าง] ของเบรฟทำลาย = สปิริตนี้ทำลาย → ฟื้นสภาพ (Q3987 / Q16808)', () => expect(play(2)).toBe('refresh'));
  it('Lv1: ไม่มีเอฟเฟกต์ฟื้นสภาพ', () => expect(play(1)).toBe('exhausted'));
});
