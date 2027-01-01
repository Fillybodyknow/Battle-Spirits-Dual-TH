/**
 * กระเป๋าที่หน้าเว็บแสดง = ค่าล่าสุดจากเซิร์ฟเวอร์ + ผลของคำสั่งที่ส่งไปแล้วแต่ยังไม่ตอบ (ย่อย / สร้าง / อัปเกรด แสดงทันทีไม่ต้องรอ)
 * ของจริงอยู่ที่เซิร์ฟเวอร์เสมอ: ตอบว่าไม่ได้ = ผลที่เดาไว้ถูกถอนออกเอง (ฟังก์ชันล้วน + คลาสไม่มี UI)
 */
import { addCard, BACK, CRAFT, dropCard, nextLevel, NONE, UPGRADE, type Collection, type Finish, type Level, type Wallet } from './economy';

export interface Bag {
  wallet: Wallet;
  cards: Collection;
}
export type Guess = (b: Bag) => Bag;
type LevelOf = (cardNo: string) => Level;

const withDust = (b: Bag, l: Level, n: number): Bag => ({ ...b, wallet: { ...b.wallet, dust: { ...b.wallet.dust, [l]: Math.max(0, b.wallet.dust[l] + n) } } });

/** ย่อย (เอาออกได้เท่าที่มีจริง) */
export const guessDust = (list: readonly { cardNo: string; n: number; foil?: 'white' | 'rainbow' }[], levelOf: LevelOf): Guess => (b) => {
  const cards = { ...b.cards };
  let out: Bag = { ...b, cards };
  for (const { cardNo, n, foil } of list) {
    const f: Finish = foil ?? 'plain';
    let gone = 0;
    for (; gone < n; gone++) {
      const left = dropCard(cards[cardNo] ?? NONE, f);
      if (!left) break;
      if (left[0]) cards[cardNo] = left;
      else delete cards[cardNo];
    }
    out = withDust(out, levelOf(cardNo), gone * BACK[f]);
  }
  return out;
};
/** สร้าง: แสดงเป็นใบธรรมดาไปก่อน (ได้ฟอยไหม = เซิร์ฟเวอร์สุ่ม) */
export const guessCraft = (list: readonly { cardNo: string; n: number }[], levelOf: LevelOf): Guess => (b) => {
  const cards = { ...b.cards };
  let out: Bag = { ...b, cards };
  for (const { cardNo, n } of list) {
    for (let i = 0; i < n; i++) cards[cardNo] = addCard(cards[cardNo] ?? NONE);
    out = withDust(out, levelOf(cardNo), -n * CRAFT);
  }
  return out;
};
export const guessUpgrade = (from: Level, n: number): Guess => (b) => withDust(withDust(b, from, -n * UPGRADE), nextLevel(from)!, n);

export class Ledger {
  private base: Bag | null = null;
  private guesses: Guess[] = [];
  /** ค่าล่าสุดจากเซิร์ฟเวอร์ (ไม่มี cards = การ์ดไม่เปลี่ยน) */
  confirm(wallet: Wallet, cards?: Collection): void {
    this.base = { wallet, cards: cards ?? this.base?.cards ?? {} };
  }
  add(g: Guess): void {
    this.guesses.push(g);
  }
  drop(g: Guess): void {
    this.guesses = this.guesses.filter((x) => x !== g);
  }
  reset(): void {
    this.base = null;
    this.guesses = [];
  }
  shown(): Bag | null {
    return this.base && this.guesses.reduce((b, g) => g(b), this.base);
  }
}
