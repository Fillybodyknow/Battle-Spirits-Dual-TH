// ผู้เล่นรายงาน 2026-12-31: ผลที่ไม่บอกระยะเวลาผูกกับต้นเหตุ (Q&A ทางการ Q29238 / Q14949 / Q15695 / Q7633)
import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src';
import { blockersFor, currentBp, fieldSymbols } from '../src/rules';

const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const DARIU = no('มุฉะดาริว');
let seq = 0;
function setup(): GameState {
  const deck = Array<string>(40).fill(DARIU);
  return createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 12, firstPlayerSkipsAttackStep: false } }).state;
}
function put(s: GameState, player: PlayerId, name: string, cores: number): string {
  const id = `f31-card-${++seq}`;
  const ids = Array.from({ length: cores }, () => {
    const c = `f31-core-${++seq}`;
    s.cores[c] = { id: c, owner: player, isSoul: false };
    return c;
  });
  s.cards[id] = { id, cardNo: no(name), owner: player, state: 'refresh', cores: ids, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function act(s: GameState, a: Action): GameState {
  const r = applyAction(s, a, db);
  if (!r.ok) throw new Error(`${a.type}: ${r.error.code} ${r.error.message}`);
  return r.state;
}
/** ตอบทุกคำถามด้วยตัวเลือกปฏิเสธ (ไม่มี = ตัวแรก) */
function settle(s: GameState): GameState {
  for (let i = 0; s.choice && i < 30; i++) {
    const c = s.choice;
    const pick = c.kind === 'option' ? Math.max(0, c.options.findIndex((o) => o.startsWith('ไม่'))) : 0;
    s = act(s, { type: 'choose', player: c.player, pick } as Action);
  }
  return s;
}
const attack = (s: GameState, id: string) => settle(act(act(s, { type: 'endMain', player: 'p1' }), { type: 'declareAttack', player: 'p1', attackerId: id }));
const pass = (s: GameState) => act(s, { type: 'passFlash', player: s.battle!.flash!.priority });
function cores(s0: GameState, id: string, n: number): GameState {
  const s = structuredClone(s0);
  const c = s.cards[id]!;
  const p = s.players[c.owner];
  while (c.cores.length > n) p.reserve.push(c.cores.pop()!);
  while (c.cores.length < n) c.cores.push(p.reserve.splice(p.reserve.findIndex((x) => !s.cores[x]!.isSoul), 1)[0]!);
  return s;
}
function gone(s0: GameState, id: string): GameState {
  const s = structuredClone(s0);
  const p = s.players[s.cards[id]!.owner];
  p.field = p.field.filter((x) => x !== id);
  p.deck.push(id);
  return s;
}

describe('ผลที่ไม่บอกระยะเวลา', () => {
  it('โรเซนเบิร์ก: BP+10000 หายเมื่อเหลือ Lv1 และกลับมาเมื่อถึง Lv2 (Q29238)', () => {
    let s = setup();
    const id = put(s, 'p1', 'จักรพรรดิเปลือกทอง โรเซนเบิร์ก', 3);
    s = attack(s, id);
    expect(currentBp(s, db, id)).toBe(19000);
    expect(currentBp(cores(s, id, 1), db, id)).toBe(7000);
    expect(currentBp(cores(cores(s, id, 1), id, 3), db, id)).toBe(19000);
    expect(currentBp(cores(s, id, 5), db, id)).toBe(21000);
  });

  it('ริวแมน เบลด: เจ็มที่เพิ่มหายเมื่อเลเวลตก (Q15695)', () => {
    let s = setup();
    const id = put(s, 'p1', 'ริวแมน เบลด', 12);
    const n = fieldSymbols(s, db, 'p1').red ?? 0;
    s = attack(s, id);
    expect(fieldSymbols(s, db, 'p1').red).toBe(n + 1);
    expect(fieldSymbols(cores(s, id, 1), db, 'p1').red).toBe(n);
  });

  it('เทียมาโดออกจากสนามก่อนป้องกัน = ป้องกันได้โดยไม่ต้องจ่ายไลฟ์ · ยังอยู่ = ต้องจ่าย', () => {
    for (const leaves of [true, false]) {
      let s = setup();
      const tia = put(s, 'p1', 'สิบสองจักรพรรดิเทพแห่งปีมะเส็ง เทียมาโด', 1);
      const atk = put(s, 'p1', 'เอ็กซ์ซี้ด-รีเบิร์ธ', 1);
      const soul = s.players.p1.reserve.find((c) => s.cores[c]!.isSoul)!;
      s.players.p1.reserve = s.players.p1.reserve.filter((c) => c !== soul);
      s.players.p1.life.unshift(soul);
      const wall = put(s, 'p2', 'มุฉะดาริว', 1);
      const life = s.players.p2.life.length;
      s = attack(s, atk);
      expect(s.battle?.blockTax).toBeTruthy();
      if (leaves) s = gone(s, tia);
      s = settle(pass(s));
      s = settle(pass(s));
      expect(!!s.battle?.blockTax).toBe(!leaves);
      expect(blockersFor(s, db, 'p2')).toContain(wall);
      s = act(s, { type: 'declareBlock', player: 'p2', blockerId: wall });
      expect(s.players.p2.life.length).toBe(leaves ? life : life - 1);
    }
  });
});

describe('เบิร์สที่อัญเชิญตัวเอง: เงื่อนไขอัญเชิญ (Q445 / Q5101 / Q24211)', () => {
  const run = (own: string | null) => {
    const s0 = setup();
    const a = put(s0, 'p1', 'มุฉะดาริว', 1);
    if (own) put(s0, 'p2', own, 2);
    const blz = `f31-card-${++seq}`;
    s0.cards[blz] = { id: blz, cardNo: no('สมิงจักรกลรุ่นใหม่ บลิซซา-ไลก้า'), owner: 'p2', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s0.players.p2.burst = blz;
    while (s0.players.p2.life.length > 3) s0.players.p2.reserve.push(s0.players.p2.life.pop()!);
    let s = act(act(s0, { type: 'endMain', player: 'p1' }), { type: 'declareAttack', player: 'p1', attackerId: a });
    for (let i = 0; s.choice && i < 20; i++) {
      const c = s.choice;
      const pick = c.kind === 'option' ? Math.max(0, c.options.findIndex((o) => o.startsWith('เปิด'))) : c.kind === 'card' ? c.candidates[0]! : c.kind === 'placeCores' ? { pay: s.players.p2.reserve.filter((x) => !s.cores[x]!.isSoul).slice(0, 1) } : 0;
      s = act(s, { type: 'choose', player: c.player, pick } as Action);
    }
    expect(s.players.p1.deck[0]).toBe(a); // ท่อนนำกลับบนสุดเด็คยังเกิดเสมอ
    return { field: s.players.p2.field.includes(blz), trash: s.players.p2.trashCards.includes(blz) };
  };
  it('ไม่มีสปิริต/อัลติเมทคอสต์ 3 ขึ้นไป = ไม่ลงสนาม ไปแทรช', () => expect(run(null)).toEqual({ field: false, trash: true }));
  it('มีสปิริตคอสต์ 3 ขึ้นไป = ลงสนามได้', () => expect(run('มังกรเพลิงชาด ฮิโนโกะ')).toEqual({ field: true, trash: false }));
  it('อาณาเขตเทพผู้ชั่วร้าย Lv2 ช่วยข้ามเงื่อนไขไม่ได้ (Q24211)', () => expect(run('อาณาเขตเทพผู้ชั่วร้าย')).toEqual({ field: false, trash: true }));
});
