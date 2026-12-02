import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import { applyAction, createGame, type GameState } from '../src';
import { payableCost } from '../src/rules';

/**
 * Q&A ทางการ Q28699: "ต่อ… ส่งคอร์ 1 เม็ดบนสปิริต/อัลติเมทของคู่แข่ง 1 ตัว" = เป้าเดียว (คอร์ทั้งหมดมาจากตัวนั้น)
 * ข้อความที่ไม่เขียน "1 ตัว" (โกคิ / บึงสูบชีพ ฯลฯ) แบ่งเอาจากหลายตัวได้ตามเดิม
 */
const db = loadAllCards();
const no = (n: string) => db.all().find((c) => c.name === n)!.cardNo;
const BASARA = no('เทพยักษ์บาซาระ'); // เมื่อถูกอัญเชิญ: ต่อจำนวนคอร์บนสปิริตนี้ 1 เม็ด ส่งคอร์ 1 เม็ดบนสปิริต/อัลติเมทของคู่แข่ง 1 ตัวไปรีเสิร์ฟ
const DARIU = no('มุฉะดาริว');

describe('ส่งคอร์ของคู่แข่ง "1 ตัว" ตามจำนวน (เป้าเดียว)', () => {
  it('เทพยักษ์บาซาระ คอร์ 3 เม็ด: เลือกเป้า 1 ตัว แล้วถอดคอร์จากตัวนั้นตัวเดียว', () => {
    const deck = Array<string>(40).fill(DARIU);
    const s = createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 12 } }).state;
    const put = (id: string, cores: number) => {
      const cs = Array.from({ length: cores }, (_, i) => {
        s.cores[`${id}c${i}`] = { id: `${id}c${i}`, owner: 'p2', isSoul: false };
        return `${id}c${i}`;
      });
      s.cards[id] = { id, cardNo: DARIU, owner: 'p2', state: 'refresh', cores: cs, turnBp: 0, usedThisTurn: [], braves: [] };
      s.players.p2.field.push(id);
    };
    put('A', 3);
    put('B', 3);
    s.cards.S = { id: 'S', cardNo: BASARA, owner: 'p1', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s.players.p1.hand.push('S');
    const cost = payableCost(s, db, 'p1', db.get(BASARA));
    const r = applyAction(s, { type: 'summon', player: 'p1', cardId: 'S', payment: s.players.p1.reserve.slice(0, cost), placement: s.players.p1.reserve.slice(cost, cost + 3) }, db);
    if (!r.ok) throw new Error(r.error.code);
    let x: GameState = r.state;
    expect(x.cards.S!.cores).toHaveLength(3);
    // เลือกเป้าตัวเดียว (ไม่ใช่หน้าแบ่งคอร์หลายตัว)
    expect(x.choice?.kind).toBe('card');
    const rr = applyAction(x, { type: 'choose', player: 'p1', pick: 'A' }, db);
    if (!rr.ok) throw new Error(rr.error.code);
    x = rr.state;
    // A ถูกถอดคอร์ 3 เม็ดจนหมด (สูญสลาย) · B ไม่ถูกแตะ
    expect(x.players.p2.field).not.toContain('A');
    expect(x.cards.B!.cores).toHaveLength(3);
  });
});
