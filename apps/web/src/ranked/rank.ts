/**
 * ระบบแรงก์ (Ranked Duel · แผน docs/plans/ranked/): ขั้น / แต้ม (RP) / ซีซัน — ฟังก์ชันล้วน
 * ไฟล์นี้ต้องไม่ import อะไร: scripts/ranked-rules.ts อ่านด้วย node ตรง ๆ เพื่อสร้างกฎ Firebase ที่ตรวจ RP ตามสูตรเดียวกัน
 *
 * RP เก็บเป็นแต้มรวมของซีซัน (`pts`): ขั้นที่ i = pts ช่วง [i×100, i×100+100) · Extra Supreme (ขั้นสุดท้าย) สะสมต่อไม่จำกัด
 */

export interface RankMajor {
  key: string;
  /** จำนวนระดับย่อย (Bronze–Gold = IV→I · Platinum–Supreme = V→I · Extra Supreme = 1) */
  divs: number;
}

export const MAJORS: readonly RankMajor[] = [
  { key: 'Bronze', divs: 4 },
  { key: 'Silver', divs: 4 },
  { key: 'Gold', divs: 4 },
  { key: 'Platinum', divs: 5 },
  { key: 'Diamond', divs: 5 },
  { key: 'Master', divs: 5 },
  { key: 'Supreme', divs: 5 },
  { key: 'Extra_Supreme', divs: 1 },
];

const ROMAN = ['I', 'II', 'III', 'IV', 'V'];

export interface RankStep {
  /** ลำดับ 0 (Bronze IV) … 32 (Extra Supreme) */
  index: number;
  /** ตรงกับ RANK_MEDAL_IMG ใน assets.ts เช่น "Gold_II" / "Extra_Supreme" */
  key: string;
  major: number;
  /** ระดับย่อย ("IV" … "I") · Extra Supreme = '' */
  div: string;
  /** ตำแหน่งในขั้นใหญ่นับจากบน (I = 0) */
  fromTop: number;
}

export const RANKS: readonly RankStep[] = MAJORS.flatMap((m, major) =>
  Array.from({ length: m.divs }, (_, i) => {
    const fromTop = m.divs - 1 - i;
    const div = m.divs === 1 ? '' : ROMAN[fromTop]!;
    return { major, div, fromTop, key: div ? `${m.key}_${div}` : m.key };
  }),
).map((r, index) => ({ ...r, index }));

export const TOP = RANKS.length - 1;
/** RP ต่อระดับย่อย */
export const RP_STEP = 100;
/**
 * RP ที่ได้/เสียต่อเกม ตามขั้นใหญ่ตอนก่อนเกม (Bronze … Extra Supreme) · ขั้นต้นขึ้นง่าย ขั้นท้ายขึ้นยาก (เจ้าของโปรเจกต์เลือก "แบบกลาง" 86.11.0)
 * แก้ตัวเลขแล้วต้อง npm run ranked-rules + วางกฎ Firebase ใหม่
 */
export const WIN_BY_MAJOR: readonly number[] = [34, 25, 20, 17, 15, 13, 12, 10];
export const LOSS_BY_MAJOR: readonly number[] = [0, 10, 15, 17, 18, 20, 22, 20];
/** ชนะติดกันตั้งแต่เกมที่ 3 ได้เพิ่ม */
export const STREAK_BONUS = 5;
export const STREAK_FROM = 3;
/** ขั้นใหญ่ที่แพ้ไม่เสีย RP (Bronze) = LOSS_BY_MAJOR เป็น 0 */
export const NO_LOSS_MAJORS = 1;

/** ลำดับขั้นแรกของขั้นใหญ่แต่ละขั้น */
export const MAJOR_START: readonly number[] = MAJORS.map((_, m) => RANKS.findIndex((r) => r.major === m));

export const rankIndex = (pts: number) => Math.min(TOP, Math.max(0, Math.floor(pts / RP_STEP)));
export const majorOf = (pts: number) => RANKS[rankIndex(pts)]!.major;
/** RP ที่ได้เมื่อชนะ (ไม่รวมโบนัสชนะติด) / เสียเมื่อแพ้ ที่ RP นี้ */
export const winRp = (pts: number) => WIN_BY_MAJOR[majorOf(pts)]!;
export const lossRp = (pts: number) => LOSS_BY_MAJOR[majorOf(pts)]!;

export interface RankInfo extends RankStep {
  /** RP ในระดับนี้ (0–99 · Extra Supreme = สะสมต่อ) */
  into: number;
  /** RP ที่ต้องใช้ไปขั้นถัดไป (Extra Supreme = null) */
  need: number | null;
}

export function rankOf(pts: number): RankInfo {
  const r = RANKS[rankIndex(pts)]!;
  const into = Math.max(0, pts - r.index * RP_STEP);
  return { ...r, into, need: r.index === TOP ? null : RP_STEP };
}

/** RP ต่ำสุดที่แพ้แล้วยังค้างอยู่ (กันตกขั้นใหญ่) */
/** คิวแรงก์จับคู่ได้: ขั้นใหญ่เดียวกันเท่านั้น (Gold เจอ Gold IV–I · ไม่ขยายช่วง · เจ้าของโปรเจกต์กำหนด 86.11.0) */
export const sameMajor = (a: number, b: number) => RANKS[rankIndex(a)]!.major === RANKS[rankIndex(b)]!.major;

export const majorFloor = (pts: number) => MAJOR_START[RANKS[rankIndex(pts)]!.major]! * RP_STEP;

export interface RankRecord {
  /** RP รวมของซีซัน */
  pts: number;
  w: number;
  l: number;
  /** ชนะติดกัน (แพ้ = 0) */
  streak: number;
  /** RP สูงสุดที่เคยถึงในซีซันนี้ */
  best: number;
}

export const emptyRecord = (pts = 0): RankRecord => ({ pts, w: 0, l: 0, streak: 0, best: pts });

/** RP ที่ได้/เสียจากผลเกมนี้ (ใช้แสดงผลหน้าผลการดวล) */
export function rpDelta(rec: RankRecord, win: boolean): number {
  return applyResult(rec, win).pts - rec.pts;
}

export function applyResult(rec: RankRecord, win: boolean): RankRecord {
  if (win) {
    const pts = rec.pts + winRp(rec.pts) + (rec.streak >= STREAK_FROM - 1 ? STREAK_BONUS : 0);
    return { pts, w: rec.w + 1, l: rec.l, streak: rec.streak + 1, best: Math.max(rec.best, pts) };
  }
  const pts = Math.max(majorFloor(rec.pts), rec.pts - lossRp(rec.pts));
  return { pts, w: rec.w, l: rec.l + 1, streak: 0, best: rec.best };
}

/** RP เริ่มซีซันใหม่จาก RP ตอนจบซีซันก่อน: ลดลง 1 ขั้นใหญ่ ระดับย่อยเดิม (ขั้นใหญ่ล่างมีระดับน้อยกว่า = ล่างสุด) · Bronze = Bronze IV */
export function carryOver(prevPts: number): number {
  const r = RANKS[rankIndex(prevPts)]!;
  if (r.major === 0) return 0;
  const m = r.major - 1;
  const divs = MAJORS[m]!.divs;
  return (MAJOR_START[m]! + divs - 1 - Math.min(r.fromTop, divs - 1)) * RP_STEP;
}

// ---------------------------------------------------------------- ซีซัน (2 เดือนตามเวลาไทย)

/** เวลาไทย (UTC+7 ไม่มีเวลาออมแสง) */
const TH = 7 * 3600_000;
/** ซีซัน 1 จบสิ้นเดือน ก.พ. 2027 (เปิดก่อนนั้น = ซีซัน 1 ยาวขึ้น) · ถัดไปทุก 2 เดือน (มี.ค.–เม.ย. = ซีซัน 2 …) */
const FIRST_YEAR = 2027;
export const SEASON_MONTHS = 2;

export function seasonOf(time: number): number {
  const d = new Date(time + TH);
  const k = (d.getUTCFullYear() - FIRST_YEAR) * 12 + d.getUTCMonth();
  return Math.max(1, Math.floor(k / SEASON_MONTHS) + 1);
}

/** คีย์ใน Firebase: "S001" (เรียงตามตัวอักษร = เรียงตามซีซัน) */
export const seasonKey = (n: number) => `S${String(n).padStart(3, '0')}`;

/** เวลาจบซีซัน n (ms) */
export function seasonEnd(n: number): number {
  const k = n * SEASON_MONTHS;
  return Date.UTC(FIRST_YEAR + Math.floor(k / 12), k % 12, 1) - TH;
}
