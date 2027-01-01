/**
 * กระเป๋าที่หน้าเว็บแสดง = ค่าล่าสุดจากเซิร์ฟเวอร์ + ผลของคำสั่งที่ส่งไปแล้วแต่ยังไม่ตอบ (ย่อย / สร้าง / อัปเกรด แสดงทันทีไม่ต้องรอ)
 * ของจริงอยู่ที่เซิร์ฟเวอร์เสมอ: ตอบว่าไม่ได้ = ผลที่เดาไว้ถูกถอนออกเอง (ฟังก์ชันล้วน + คลาสไม่มี UI)
 */
import { addCard, BACK, CRAFT, dropCard, nextLevel, NONE, UPGRADE, type Collection, type Finish, type Level, type Owned, type Wallet } from './economy';
import type { MailReward } from './mail';
import { canClaim, DAILY_COINS, nextLogin, WEEKLY_COINS } from './missions';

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

/** ได้รางวัล (ภารกิจ / Login Bonus / จดหมาย) */
const withReward = (b: Bag, r: MailReward): Bag => {
  let out: Bag = { cards: { ...b.cards }, wallet: { ...b.wallet, coins: b.wallet.coins + (r.coins ?? 0), tickets: b.wallet.tickets + (r.tickets ?? 0) } };
  for (const [l, n] of Object.entries(r.dust ?? {}) as [Level, number][]) out = withDust(out, l, n);
  for (const c of r.cards ?? []) for (let i = 0; i < c.n; i++) (out.cards as Record<string, Owned>)[c.cardNo] = addCard(out.cards[c.cardNo] ?? NONE, c.foil);
  return out;
};
export const guessRewards = (list: readonly MailReward[]): Guess => (b) => list.reduce(withReward, b);
/** รับภารกิจ (เฉพาะที่ยังรับได้: กดซ้ำ / เซิร์ฟเวอร์ตอบแล้ว = ไม่นับซ้ำ) */
export const guessMissions = (ids: readonly string[], weekly: boolean): Guess => (b) => {
  const key = weekly ? 'weekly' : 'daily';
  const list = b.wallet[key];
  const got = ids.filter((id) => canClaim(list, id));
  const wallet = { ...b.wallet, [key]: { ...list, claimed: [...list.claimed, ...got] } };
  return withReward({ ...b, wallet }, { coins: got.length * (weekly ? WEEKLY_COINS : DAILY_COINS) });
};
export const guessLogin = (day: number): Guess => (b) => {
  const { login } = b.wallet;
  return login.day >= day ? b : withReward({ ...b, wallet: { ...b.wallet, login: { n: login.n + 1, day } } }, nextLogin(login));
};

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
