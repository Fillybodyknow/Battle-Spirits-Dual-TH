/**
 * เลี่ยงจับคู่กับคนที่เพิ่งเจอกัน (คิว Casual / Ranked · เจ้าของโปรเจกต์อนุมัติ 2026-12-30)
 * จำ uid ของคู่ล่าสุดไว้ในเครื่อง (แยกตามบัญชีและโหมด) แล้วส่งไปกับรายการในคิว: ฝั่งใดฝั่งหนึ่งเพิ่งเจออีกฝ่าย = เลี่ยง
 * มีคนอื่นให้จับคู่ = ได้คนอื่นก่อนเสมอ · ใครรอเกิน REPEAT_AFTER = ยอมให้เจอคนเดิม (คนในคิวน้อย คิวไม่ค้าง)
 */
export type QueueMode = 'casual' | 'ranked';
/** เลี่ยงคู่ล่าสุดกี่คน (Ranked จับคู่เฉพาะขั้นใหญ่เดียวกัน คนน้อยกว่า = เลี่ยงคนเดียว) */
export const AVOID_LAST: Record<QueueMode, number> = { casual: 3, ranked: 1 };
/** รอเกินเท่านี้ (ms) = เจอคนเดิมได้ */
export const REPEAT_AFTER: Record<QueueMode, number> = { casual: 30_000, ranked: 60_000 };
/** เจอกันนานกว่านี้แล้ว = ไม่ถือว่า "เพิ่งเจอ" */
export const RECENT_TTL = 2 * 60 * 60 * 1000;

const KEY = 'bs-recent-opponents';
interface Met {
  uid: string;
  at: number;
}

export function addRecent(list: Met[], uid: string, now: number, mode: QueueMode): Met[] {
  return [{ uid, at: now }, ...list.filter((m) => m.uid !== uid)].slice(0, AVOID_LAST[mode]);
}

export const freshRecent = (list: Met[], now: number): string[] => list.filter((m) => now - m.at < RECENT_TTL).map((m) => m.uid);

function readAll(): Record<string, Met[]> {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as unknown;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, Met[]>) : {};
  } catch {
    return {};
  }
}

export function recentOpponents(me: string, mode: QueueMode): string[] {
  const l = readAll()[`${me}/${mode}`];
  return Array.isArray(l) ? freshRecent(l, Date.now()) : [];
}

export function noteOpponent(me: string, mode: QueueMode, opp: string): void {
  if (!opp || opp === me) return;
  try {
    const all = readAll();
    const key = `${me}/${mode}`;
    all[key] = addRecent(Array.isArray(all[key]) ? all[key] : [], opp, Date.now(), mode);
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* ที่เก็บเต็ม/ปิดไว้: ไม่จำ (จับคู่ได้ตามปกติ) */
  }
}

/** ส่วนของรายการในคิวที่ใช้ตัดสิน (waited = เจ้าของจับเวลาเอง: ไม่เทียบนาฬิกาข้ามเครื่อง · เวอร์ชันเก่าไม่ส่ง) */
export interface QueueSide {
  uid: string;
  recent?: string[];
  waited?: number;
}

/** เรียงลำดับเดิมไว้ · เอาคนที่เพิ่งเจอกันไปต่อท้าย และตัดออกถ้ายังไม่มีฝ่ายใดรอนานพอ */
export function avoidRepeats<T extends QueueSide>(cands: T[], me: QueueSide, mode: QueueMode): T[] {
  const met = (e: T) => !!me.recent?.includes(e.uid) || !!e.recent?.includes(me.uid);
  const waited = (e: T) => Math.max(me.waited ?? 0, e.waited ?? 0) >= REPEAT_AFTER[mode];
  return [...cands.filter((e) => !met(e)), ...cands.filter((e) => met(e) && waited(e))];
}
