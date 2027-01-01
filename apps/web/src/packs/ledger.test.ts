import { describe, expect, it } from 'vitest';
import { noDust, type Wallet } from './economy';
import { guessCraft, guessDust, guessLogin, guessMissions, guessRewards, guessUpgrade, Ledger } from './ledger';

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
  it('รับภารกิจ / Login / ของในจดหมาย: กดซ้ำหรือเซิร์ฟเวอร์ตอบก่อนถอน = ไม่นับสองครั้ง', () => {
    const l = new Ledger();
    const daily = { day: 5, online: 0, side: 0, list: ['games3', 'summon10'], claimed: [], stats: { games: 3 } };
    l.confirm({ ...wallet(0), daily });
    const g = guessMissions(['games3', 'summon10'], false);
    l.add(g);
    l.add(guessMissions(['games3'], false));
    expect(l.shown()!.wallet).toMatchObject({ coins: 30, daily: { claimed: ['games3'] } });
    l.confirm({ ...wallet(0), coins: 30, daily: { ...daily, claimed: ['games3'] } });
    expect(l.shown()!.wallet.coins).toBe(30);
    l.add(guessLogin(5));
    l.add(guessLogin(5));
    expect(l.shown()!.wallet).toMatchObject({ coins: 60, login: { n: 1, day: 5 } });
    l.add(guessRewards([{ coins: 5, tickets: 1, dust: { X: 50 }, cards: [{ cardNo: 'z', n: 2, foil: 'white' }] }]));
    expect(l.shown()).toMatchObject({ cards: { z: [2, 2, 0] }, wallet: { coins: 65, tickets: 1, dust: { X: 50 } } });
  });
});
