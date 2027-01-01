/** ช่องจดหมาย: โครงข้อมูล + ตรวจความถูกต้อง (ฟังก์ชันล้วน · ใช้ร่วมกันหน้าเว็บ / หน้าแอดมิน / เซิร์ฟเวอร์) */
import type { Foil } from '@bs/cards';
import { LIMITS, text2, type Text2 } from '../announce/schema';
import { LEVELS } from './economy';
import type { Reward } from './missions';

export interface MailCard {
  cardNo: string;
  n: number;
  foil?: Foil;
}
export type MailReward = Reward & { cards?: MailCard[] };
/** 0 ยังไม่อ่าน · 1 อ่านแล้ว · 2 รับของแล้ว (3 = ลบ: เซิร์ฟเวอร์ไม่ส่งมา) */
export type MailState = 0 | 1 | 2;
export interface Mail {
  id: number;
  title: Text2;
  body: Text2;
  reward: MailReward | null;
  /** เริ่มเห็น / หมดอายุ */
  at: number;
  end: number;
  state: MailState;
}
export const claimable = (m: Mail): boolean => !!m.reward && m.state !== 2;
/** ลบได้เมื่ออ่านแล้วและไม่มีของค้าง */
export const removable = (m: Mail): boolean => m.state !== 0 && !claimable(m);
/** ต้องเปิดดู: ยังไม่อ่าน หรือยังไม่รับของ */
export const waiting = (m: Mail): boolean => m.state === 0 || claimable(m);

const DAY = 86_400_000;
export const MAIL_LIMITS = { coins: 100_000, tickets: 100, dust: 10_000, cards: 10, copies: 3, to: 50, days: 180, show: 100 };
export interface MailDraft {
  title: Text2;
  body: Text2;
  reward: MailReward | null;
  start: number;
  end: number;
  /** Player ID · ว่าง = ทุกคน */
  to: string[];
}
export const PLAYER_ID = /^\d{3}-\d{3}-\d{3}$/;
type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x);

/** ตรวจจดหมายจากหน้าแอดมิน · คืนข้อความผิดพลาด (string) ถ้าไม่ผ่าน */
export function cleanMail(x: unknown, now: number, hasCard: (cardNo: string) => boolean): MailDraft | string {
  if (!isObj(x)) return 'รูปแบบข้อมูลไม่ถูกต้อง';
  const title = text2(x.title, LIMITS.title, 'หัวข้อ');
  if (typeof title === 'string') return title;
  const body = text2(x.body, LIMITS.body, 'เนื้อหา');
  if (typeof body === 'string') return body;
  const start = typeof x.start === 'number' && x.start > now ? Math.floor(x.start) : now;
  if (typeof x.end !== 'number' || !(x.end > start)) return 'ต้องมีวันหมดอายุ และอยู่หลังเวลาเริ่ม';
  if (x.end - now > MAIL_LIMITS.days * DAY) return `หมดอายุได้ไม่เกิน ${MAIL_LIMITS.days} วัน`;
  if (!Array.isArray(x.to) || x.to.length > MAIL_LIMITS.to) return `ระบุผู้รับได้ไม่เกิน ${MAIL_LIMITS.to} คน`;
  const bad = x.to.find((id) => typeof id !== 'string' || !PLAYER_ID.test(id));
  if (bad !== undefined) return `Player ID "${String(bad).slice(0, 20)}" ไม่ถูกต้อง (ต้องเป็น 000-000-000)`;
  const r = x.reward;
  const reward: MailReward = {};
  if (r !== null && r !== undefined) {
    if (!isObj(r)) return 'ของแนบไม่ถูกต้อง';
    /** จำนวนที่ใส่: ไม่ใส่/0 = ไม่มี · เกิน = null */
    const count = (v: unknown, max: number): number | null => (v === undefined || v === 0 ? 0 : Number.isInteger(v) && (v as number) > 0 && (v as number) <= max ? (v as number) : null);
    const coins = count(r.coins, MAIL_LIMITS.coins);
    const tickets = count(r.tickets, MAIL_LIMITS.tickets);
    if (coins === null) return `Eternal Coin ใส่ได้ 1–${MAIL_LIMITS.coins}`;
    if (tickets === null) return `Seal Ticket ใส่ได้ 1–${MAIL_LIMITS.tickets}`;
    if (coins) reward.coins = coins;
    if (tickets) reward.tickets = tickets;
    if (r.dust !== undefined) {
      if (!isObj(r.dust)) return 'Spirit Dust ไม่ถูกต้อง';
      for (const l of LEVELS) {
        const n = count(r.dust[l], MAIL_LIMITS.dust);
        if (n === null) return `Spirit Dust ${l} ใส่ได้ 1–${MAIL_LIMITS.dust}`;
        if (n) reward.dust = { ...reward.dust, [l]: n };
      }
    }
    if (r.cards !== undefined) {
      if (!Array.isArray(r.cards) || r.cards.length > MAIL_LIMITS.cards) return `แนบการ์ดได้ไม่เกิน ${MAIL_LIMITS.cards} รายการ`;
      const cards: MailCard[] = [];
      for (const c of r.cards as unknown[]) {
        if (!isObj(c) || typeof c.cardNo !== 'string' || !hasCard(c.cardNo)) return `ไม่มีการ์ดรหัส "${isObj(c) ? String(c.cardNo).slice(0, 20) : ''}" ในเกม`;
        const n = count(c.n, MAIL_LIMITS.copies);
        if (!n) return `${c.cardNo}: ใส่ได้ 1–${MAIL_LIMITS.copies} ใบ`;
        if (c.foil !== undefined && c.foil !== 'white' && c.foil !== 'rainbow') return `${c.cardNo}: ฟอยไม่ถูกต้อง`;
        cards.push({ cardNo: c.cardNo, n, ...(c.foil ? { foil: c.foil as Foil } : {}) });
      }
      if (cards.length) reward.cards = cards;
    }
  }
  return { title, body, reward: Object.keys(reward).length ? reward : null, start, end: Math.floor(x.end), to: [...new Set(x.to as string[])] };
}
