import { describe, expect, it } from 'vitest';
import { noDust, type Wallet } from './economy';
import { guessCraft, guessDust, guessUpgrade, Ledger } from './ledger';

const wallet = (C: number): Wallet => ({ coins: 0, dust: { ...noDust(), C }, tickets: 0, pity: {}, daily: {} as never, weekly: {} as never, login: { n: 0, day: 0 }, bought: [] });
const level = () => 'C' as const;

describe('กระเป๋าที่แสดงก่อนเซิร์ฟเวอร์ตอบ', () => {
  it('ย่อย / สร้าง / อัปเกรด เห็นผลทันที · ตอบแล้ว = ใช้ค่าจริง', () => {
    const l = new Ledger();
    expect(l.shown()).toBeNull();
    l.confirm(wallet(300), { a: [3, 1, 0] });
    const g1 = guessDust([{ cardNo: 'a', n: 2 }], level);
    const g2 = guessCraft([{ cardNo: 'b', n: 1 }], level);
    l.add(g1);
    l.add(g2);
    expect(l.shown()).toMatchObject({ cards: { a: [1, 1, 0], b: [1, 0, 0] }, wallet: { dust: { C: 200 } } });
    // อันแรกตอบก่อน: อันที่สองยังแสดงต่อ ไม่นับซ้ำ
    l.confirm(wallet(500), { a: [1, 1, 0] });
    l.drop(g1);
    expect(l.shown()).toMatchObject({ cards: { a: [1, 1, 0], b: [1, 0, 0] }, wallet: { dust: { C: 200 } } });
    // ของจริงได้ฟอย
    l.confirm(wallet(200), { a: [1, 1, 0], b: [1, 0, 1] });
    l.drop(g2);
    expect(l.shown()!.cards.b).toEqual([1, 0, 1]);
    l.add(guessUpgrade('C', 20));
    expect(l.shown()!.wallet.dust).toMatchObject({ C: 100, U: 20 });
  });
  it('เซิร์ฟเวอร์ไม่รับ = กลับเป็นค่าเดิม · ใบสุดท้ายหายจากรายการ · ไม่ย่อยเกินที่มี', () => {
    const l = new Ledger();
    l.confirm(wallet(0), { a: [1, 0, 0] });
    const g = guessDust([{ cardNo: 'a', n: 5 }], level);
    l.add(g);
    expect(l.shown()).toMatchObject({ cards: {}, wallet: { dust: { C: 100 } } });
    l.drop(g);
    expect(l.shown()).toMatchObject({ cards: { a: [1, 0, 0] }, wallet: { dust: { C: 0 } } });
  });
});
