/**
 * ภารกิจรายวัน / รายสัปดาห์ / Login Bonus: กติกาและตัวเลข (ใช้ร่วมกันหน้าเว็บ + เซิร์ฟเวอร์ · ฟังก์ชันล้วน)
 * เจ้าของโปรเจกต์ 2027-01-01: ตัดวันตี 3 เวลาไทย · รายสัปดาห์ตัดวันจันทร์ตี 3 · Login ขาดวัน = นับต่อ ไม่เริ่มใหม่
 * แก้ตัวเลขแล้วรัน `npm run pack-economy`
 */
import type { Color } from '@bs/cards';
import type { Dust } from './economy';

const DAY = 86_400_000;
/** ตี 3 เวลาไทย = 20:00 UTC */
export const SHIFT = 4 * 3600_000;
export const dayOf = (now: number): number => Math.floor((now + SHIFT) / DAY);
/** สัปดาห์เริ่มวันจันทร์ (วันที่ 0 = พฤหัสบดี) */
export const weekOf = (now: number): number => Math.floor((dayOf(now) + 3) / 7);
/** เวลาที่วัน / สัปดาห์นั้นจบ */
export const dayEnd = (day: number): number => (day + 1) * DAY - SHIFT;
export const weekEnd = (week: number): number => ((week + 1) * 7 - 3) * DAY - SHIFT;

export interface Reward {
  coins?: number;
  tickets?: number;
  dust?: Partial<Dust>;
}

/** เฉพาะสีที่ทุกคนมีเด็ค (Starter Deck 01–04): เปลี่ยนภารกิจไม่ได้ จึงต้องทำได้ทุกคน */
export const MISSION_COLORS: readonly Color[] = ['red', 'green', 'yellow', 'blue'];
/** เด็คสีนั้น = มีการ์ดสีนั้นตั้งแต่กี่ใบ */
export const COLOR_CARDS = 10;
/** สิ่งที่นับจากการเล่นจริงในห้องเกม (เซิร์ฟเวอร์นับเอง) */
export type ActStat = 'summon' | 'burst' | 'magic' | 'nexus' | 'brave' | 'destroy' | 'life';
/** games = ทุกแบบรวมบอท · online / wins = Casual + Ranked · c:<สี> = เกมออนไลน์ด้วยเด็คสีนั้น */
export type Stat = ActStat | 'games' | 'online' | 'wins' | `c:${Color}`;
export type Stats = Partial<Record<Stat, number>>;
export const addStats = (to: Stats, more: Stats): void => {
  for (const [k, n] of Object.entries(more) as [Stat, number][]) to[k] = (to[k] ?? 0) + n;
};

export interface Mission {
  id: string;
  stat: Stat;
  need: number;
}
const of = (list: readonly (readonly [Stat, number])[]): Mission[] => list.map(([stat, need]) => ({ id: `${stat}${need}`, stat, need }));
/** วันละ 4: กลุ่มละ 1 (เจ้าของโปรเจกต์ 2027-01-01: วันละ 4 · สัปดาห์ละ 7 · เปลี่ยนภารกิจไม่ได้) */
const DAILY: readonly Mission[][] = [
  of([['games', 3]]),
  of([['online', 2], ['wins', 1]]),
  of([['summon', 10], ['destroy', 4], ['life', 5]]),
  of([['burst', 1], ['magic', 3], ['nexus', 2], ['brave', 2], ...MISSION_COLORS.map((c) => [`c:${c}`, 1] as const)]),
];
/** สัปดาห์ละ 7: สองอันแรกมีทุกสัปดาห์ + สุ่ม 5 */
const WEEKLY = 7;
const WEEKLY_BASE = of([['games', 15], ['wins', 5]]);
const WEEKLY_MORE = of([['online', 10], ['summon', 60], ['destroy', 20], ['brave', 10], ['burst', 6], ['life', 30], ['magic', 15], ['nexus', 8]]);
const ALL = new Map([...DAILY.flat(), ...WEEKLY_BASE, ...WEEKLY_MORE].map((m) => [m.id, m]));
export const missionOf = (id: string): Mission | undefined => ALL.get(id);

export const DAILY_COINS = 30;
export const WEEKLY_COINS = 60;
/** Login Bonus รอบละ 7 วัน */
export const LOGIN: readonly Reward[] = [{ coins: 30 }, { coins: 30 }, { tickets: 1 }, { coins: 30 }, { coins: 30 }, { dust: { R: 100 } }, { tickets: 1, dust: { X: 50 } }];

export interface Board {
  list: string[];
  claimed: string[];
  stats: Stats;
}
export interface Daily extends Board {
  day: number;
  /** เหรียญจากเกมที่ได้แล้ววันนี้ */
  online: number;
  side: number;
}
export interface Weekly extends Board {
  week: number;
}
export interface Login {
  /** รับไปแล้วกี่ครั้ง (รวมทุกรอบ) */
  n: number;
  /** รับล่าสุดวันไหน */
  day: number;
}

/** สุ่มคงที่ตามคน + วัน (ไม่ต้องบันทึกจนกว่าจะมีอะไรเปลี่ยน) */
function picker(key: string): <T>(list: readonly T[]) => T {
  let h = 2166136261;
  for (const ch of key) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (list) => {
    h = (h + 0x6d2b79f5) | 0;
    let x = Math.imul(h ^ (h >>> 15), 1 | h);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return list[((x ^ (x >>> 14)) >>> 0) % list.length]!;
  };
}
const board = (list: Mission[]): Board => ({ list: list.map((m) => m.id), claimed: [], stats: {} });

export function today(d: Daily | null, uid: string, now: number): Daily {
  const day = dayOf(now);
  if (d?.day === day) return d;
  const pick = picker(`${uid}:d${day}`);
  return { day, online: 0, side: 0, ...board(DAILY.map((g) => pick(g))) };
}
export function thisWeek(w: Weekly | null, uid: string, now: number): Weekly {
  const week = weekOf(now);
  if (w?.week === week) return w;
  const pick = picker(`${uid}:w${week}`);
  const list = [...WEEKLY_BASE];
  while (list.length < WEEKLY) list.push(pick(WEEKLY_MORE.filter((m) => !list.includes(m))));
  return { week, ...board(list) };
}
export const progress = (b: Board, id: string): number => {
  const m = missionOf(id);
  return m ? Math.min(m.need, b.stats[m.stat] ?? 0) : 0;
};
export const canClaim = (b: Board, id: string): boolean => b.list.includes(id) && !b.claimed.includes(id) && progress(b, id) >= (missionOf(id)?.need ?? Infinity);

/** รางวัลของครั้งถัดไป */
export const nextLogin = (l: Login): Reward => LOGIN[l.n % LOGIN.length]!;
/** จำนวนช่องที่รับแล้วในรอบที่แสดง */
export const loginDone = (l: Login, day: number): number => (l.day === day && l.n > 0 ? ((l.n - 1) % LOGIN.length) + 1 : l.n % LOGIN.length);
