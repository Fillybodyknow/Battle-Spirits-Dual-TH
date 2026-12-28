/**
 * ประวัติการดวล Casual Match (เก็บในเครื่อง · ล่าสุดก่อน · สูงสุด MAX รายการ)
 * บันทึกตอนขึ้นหน้าผลการดวลของห้อง Casual Match (MatchResult) · id = รหัสห้อง + รอบ (ไม่บันทึกซ้ำ)
 */
import type { ReplayData } from './store';

export interface CasualRecord {
  id: string;
  /** เวลาจบเกม (ms) */
  at: number;
  won: boolean;
  opponent: string;
  opponentAvatar?: string;
  /** uid ของคู่แข่ง (ปุ่มเพิ่มเพื่อน · ประวัติก่อน 86.6.0 ไม่มี) */
  opponentUid?: string;
  /** ชื่อเด็คของเรา / ของคู่แข่ง */
  myDeck: string;
  oppDeck: string;
  /** รหัสเด็คของคู่แข่ง (c:... / Starter) · ประวัติก่อน 86.3.0 ไม่มี = ใช้จาก Replay ถ้ายังเก็บอยู่ (`oppDeckOf`) */
  oppDeckCode?: string;
  turns: number;
  /** โหมด: true = เกมแรงก์ที่นับ RP · false = Casual (รวมเกมที่เล่นต่อหลังเกมแรงก์) · เกมก่อน 86.16.6 ไม่มี = ไม่รู้โหมด */
  ranked?: boolean;
}

export type HistoryTab = 'all' | 'ranked' | 'casual';
export const historyOf = (list: CasualRecord[], tab: HistoryTab) => (tab === 'all' ? list : list.filter((r) => r.ranked === (tab === 'ranked')));

/** รหัสเด็คของคู่แข่งในเกมนั้น (ไม่มีทั้งในประวัติและ Replay = null) */
export function oppDeckOf(r: CasualRecord): string | null {
  if (r.oppDeckCode) return r.oppDeckCode;
  const rp = getReplay(r.id);
  return rp ? rp.decks[rp.me === 'p1' ? 'p2' : 'p1'] : null;
}

const KEY = 'bs-casual-history';
/** เก็บโหมดละไม่เกินเท่านี้ (เล่นโหมดหนึ่งเยอะ ไม่ดันประวัติอีกโหมดหาย) */
const MAX = 50;

export function casualHistory(): CasualRecord[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(v) ? (v as CasualRecord[]) : [];
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------- Replay ของแต่ละเกม (id เดียวกับประวัติ)
const REPLAY_KEY = 'bs-casual-replays';
/** เก็บ Replay ล่าสุดไม่เกินเท่านี้ (เกมละราว 20–80 KB · localStorage มีที่จำกัด) */
const MAX_REPLAYS = 30;

function readReplays(): Record<string, ReplayData> {
  try {
    const v = JSON.parse(localStorage.getItem(REPLAY_KEY) ?? '{}') as unknown;
    return v && typeof v === 'object' ? (v as Record<string, ReplayData>) : {};
  } catch {
    return {};
  }
}

export function getReplay(id: string): ReplayData | null {
  return readReplays()[id] ?? null;
}

/** บันทึก Replay (เก็บเฉพาะเกมล่าสุด · ที่เต็ม = ทิ้งเกมเก่าทีละเกมจนเก็บได้) */
export function saveReplay(id: string, d: ReplayData): void {
  const keep = new Set(casualHistory().slice(0, MAX_REPLAYS).map((r) => r.id));
  keep.add(id);
  const all = readReplays();
  const ids = [id, ...casualHistory().map((r) => r.id).filter((x) => x !== id && all[x] && keep.has(x))];
  for (let n = ids.length; n >= 1; n--) {
    const out: Record<string, ReplayData> = {};
    for (const x of ids.slice(0, n)) out[x] = x === id ? d : all[x]!;
    try {
      localStorage.setItem(REPLAY_KEY, JSON.stringify(out));
      return;
    } catch {
      /* เต็ม: ลองเก็บน้อยลง */
    }
  }
}

export function recordCasual(r: CasualRecord): void {
  const list = casualHistory();
  if (list.some((x) => x.id === r.id)) return;
  const count = new Map<boolean | undefined, number>();
  const kept = [r, ...list].filter((x) => {
    const n = (count.get(x.ranked) ?? 0) + 1;
    count.set(x.ranked, n);
    return n <= MAX;
  });
  const json = JSON.stringify(kept);
  // ที่เก็บในเครื่องเต็ม (Replay กินที่มากสุด): ทิ้ง Replay เก่าสุดทีละเกมจนบันทึกประวัติได้ (ผู้เล่นรายงาน 86.13.2: เล่นจบแล้วไม่มีในประวัติ)
  for (;;) {
    try {
      localStorage.setItem(KEY, json);
      return;
    } catch {
      if (!dropOldestReplay()) return;
    }
  }
}

/** ทิ้ง Replay เก่าสุด 1 เกม · false = ไม่มีให้ทิ้งแล้ว */
function dropOldestReplay(): boolean {
  const all = readReplays();
  const order = casualHistory().map((x) => x.id);
  const rank = (id: string) => (order.includes(id) ? order.indexOf(id) : Infinity);
  const oldest = Object.keys(all).sort((a, b) => rank(b) - rank(a))[0];
  if (oldest === undefined) return false;
  delete all[oldest];
  try {
    if (Object.keys(all).length === 0) localStorage.removeItem(REPLAY_KEY);
    else localStorage.setItem(REPLAY_KEY, JSON.stringify(all));
    return true;
  } catch {
    return false;
  }
}
