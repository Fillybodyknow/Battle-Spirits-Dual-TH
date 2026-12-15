/**
 * นาฬิกาจับเวลาออนไลน์ (ข้อตกลงใน CLAUDE.md หัวข้อ "นาฬิกาจับเวลา" · เจ้าของโปรเจกต์กำหนด 2026-12-16)
 *
 * - เวลารวมต่อฝ่าย (ClockConfig.bank) เดินทุกครั้งที่เกมรอเรากด (actorOf) รวมตอนตอบ Flash ในเทิร์นคู่แข่ง
 * - จบเทิร์นของตัวเอง = ได้เวลาเพิ่ม inc · ในเทิร์นของตัวเองใช้ได้ไม่เกิน turnCap (กันวนคอมโบอนันต์)
 * - ไม่นับเวลาระหว่างแอนิเมชัน (isFxBlocking) · เครื่องช้า/เร็วเล่นแอนิเมชันไม่เท่ากัน
 *
 * ทั้งสองเครื่องต้องเห็นเวลาเท่ากัน: เครื่องที่กดเป็นคนนับเวลาของตัวเอง (pending) แล้วแนบไปกับ action ที่ส่ง (_t ms)
 * → ทุกเครื่องรวมจาก action ชุดเดียวกันในห้อง (tallyClock) = ค่าเดียวกัน · ระหว่างรอ action แต่ละเครื่องประมาณเวลาที่กำลังเดินเอง (แสดงผล)
 * เวลาหมด: เครื่องของคนที่หมดส่ง concede (timeout) เอง · ถ้าเครื่องนั้นเงียบ เครื่องอีกฝ่ายส่งแทนเมื่อเกินเวลาที่เหลือ + CLOCK_GRACE_MS
 * engine ไม่อ่าน _t (ผลการเล่นไม่เปลี่ยน · Replay เล่นได้เหมือนเดิม)
 */
import type { Action, PlayerId } from '@bs/engine';
import type { ClockConfig } from './transport';

/** เวลาที่ใช้ไปของแต่ละฝ่ายในรอบนี้ (ms · ได้เวลาเพิ่มตอนจบเทิร์น = ลบออก) */
export interface ClockTally {
  used: Record<PlayerId, number>;
  /** เวลาที่เจ้าของเทิร์นใช้ในเทิร์นนี้ (ms) */
  turnUsed: number;
}

export const newTally = (): ClockTally => ({ used: { p1: 0, p2: 0 }, turnUsed: 0 });

/** เครื่องอีกฝ่ายเงียบเกินเวลาที่เหลือ + ค่านี้ = ถือว่าหมดเวลา (เผื่อเน็ตช้า/แอนิเมชันยาวกว่าเครื่องเรา) */
export const CLOCK_GRACE_MS = 15_000;
/** เวลาที่แนบกับ action ได้มากสุดต่อครั้ง (กันค่าเพี้ยน) */
const MAX_SPENT_MS = 3_600_000;

export const spentOf = (a: Action): number => {
  const v = (a as { _t?: unknown })._t;
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(MAX_SPENT_MS, Math.round(v))) : 0;
};

/**
 * รวมเวลาของ action หนึ่งตัว (ฟังก์ชันล้วน · ทุกเครื่องได้ค่าเดียวกัน)
 * before = เทิร์น/เจ้าของเทิร์นก่อนทำ action · afterTurn = เลขเทิร์นหลังทำ
 */
export function tallyClock(t: ClockTally, cfg: ClockConfig, a: Action, before: { turn: number; turnPlayer: PlayerId }, afterTurn: number): ClockTally {
  const p = 'player' in a ? (a.player as PlayerId) : null;
  const spent = spentOf(a);
  const used = { ...t.used };
  let turnUsed = t.turnUsed;
  if (p && spent > 0) {
    used[p] += spent;
    if (p === before.turnPlayer) turnUsed += spent;
  }
  // จบเทิร์นของตัวเอง = ได้เวลาเพิ่ม · เริ่มเทิร์นใหม่ = นับเพดานเทิร์นใหม่
  if (afterTurn !== before.turn) {
    used[before.turnPlayer] -= cfg.inc * 1000;
    turnUsed = 0;
  }
  return { used, turnUsed };
}

/** เวลาที่เหลือ (ms) ของผู้เล่น p · extra = เวลาที่กำลังเดินอยู่ตอนนี้ (ยังไม่ส่ง) */
export function clockLeft(cfg: ClockConfig, t: ClockTally, p: PlayerId, turnPlayer: PlayerId, extra = 0): { bank: number; turn: number | null } {
  const bank = cfg.bank * 1000 - t.used[p] - extra;
  const turn = p === turnPlayer ? cfg.turnCap * 1000 - t.turnUsed - extra : null;
  return { bank, turn };
}

/** เวลาที่เหลือน้อยที่สุดของผู้เล่น p (เวลารวม / เพดานเทิร์น) */
export function clockMin(cfg: ClockConfig, t: ClockTally, p: PlayerId, turnPlayer: PlayerId, extra = 0): number {
  const l = clockLeft(cfg, t, p, turnPlayer, extra);
  return l.turn === null ? l.bank : Math.min(l.bank, l.turn);
}

// ---------------------------------------------------------------- เวลาที่เครื่องนี้กำลังใช้ (ยังไม่ส่ง)

let pending = 0;
/** เวลาที่ผู้เล่นเครื่องนี้ใช้ไปตั้งแต่ action ที่ส่งครั้งล่าสุด (ms) */
export const pendingSpent = () => pending;
export function addPending(ms: number) {
  if (ms > 0) pending += ms;
}
/** แนบเวลาที่ใช้ไปกับ action ที่จะส่ง (ล้างตัวนับ) */
export function takeSpent(): number {
  const v = Math.round(pending);
  pending = 0;
  return v;
}
export function resetPending() {
  pending = 0;
}

/** แสดงเวลาแบบ m:ss (ติดลบ = 0:00) */
export function formatClock(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
