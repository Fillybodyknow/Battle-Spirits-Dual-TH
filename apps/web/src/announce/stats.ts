/** รูปแบบสถิติที่หน้าแอดมินได้จากเซิร์ฟเวอร์ (apps/server/src/stats.ts) */
export interface SiteStats {
  /** วัน = เลขวันที่ตัดตี 3 (packs/missions.ts dayOf) */
  from: number;
  to: number;
  users: number;
  days: { day: number; signups: number; active: number; casual: number; ranked: number; duel: number; bot: number }[];
  /** กลับมาเล่นอีก N วันหลังสมัคร · of = คนที่สมัครมานานพอจะนับได้ */
  back: { after: number; n: number; of: number }[];
  /** quit = จบก่อนเทิร์น 3 · none = ไม่นับผล · first/decided = ฝ่ายเริ่มก่อนชนะ */
  modes: { kind: string; games: number; quit: number; none: number; turns: number | null; secs: number | null; first: number; decided: number }[];
  reasons: { kind: string; reason: string; n: number }[];
  coins: { src: string; got: number; spent: number; n: number; users: number }[];
  packs: { set: string; packs: number; users: number }[];
  crafted: { cardNo: string; n: number }[];
}
