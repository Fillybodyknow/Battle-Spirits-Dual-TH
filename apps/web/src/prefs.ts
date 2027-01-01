/**
 * ตั้งค่าการเล่นของผู้เล่น (เก็บใน localStorage ของเครื่อง): ยืนยันก่อนโจมตี, การเรียง/จับการ์ดในมือ, วิธีหยิบการ์ดไปเล่น
 * ไม่มีผลกับ engine (ออนไลน์สองเครื่องตั้งต่างกันได้)
 */
import { create } from 'zustand';

/** เรียงการ์ดในมือ: ตามลำดับที่ได้มา / คอสต์ / สี / ประเภท / จัดเอง (ลากสลับ) */
export type HandSort = 'draw' | 'cost' | 'color' | 'type' | 'manual';
/** การจับการ์ดในมือ: พัด / แถวตรงซ้อนกัน / แถวกางไม่ซ้อน */
export type HandLayout = 'fan' | 'row' | 'spread';
/** หยิบการ์ดไปเล่น: คลิกเปิดเมนู / คลิกเดียวเล่นเลย (ถ้ามีทางเล่นทางเดียว) */
export type PlayMode = 'menu' | 'direct';
/** ขนาดกระดานเมื่อจอเตี้ย: อัตโนมัติ = ย่อได้ถึง 80% แล้วเลื่อนดู · ใหญ่ = ไม่ย่อ (เลื่อนดู) · พอดี = ย่อให้พอดีจอเสมอ (ถึง 60%) */
export type BoardScale = 'auto' | 'large' | 'fit';

/**
 * skipAnim: แสดงปุ่ม "ข้าม ▸▸" ระหว่างแอนิเมชัน (ปิด = ดูแอนิเมชันจนจบเสมอ) · boardTilt: เอียงกระดานแบบมองจากที่นั่ง (มิติ)
 * animSpeed: ความเร็วแอนิเมชันระหว่างดวล (fxClock.ts · ท่าปิดเกม / ฉากเปิดเกม = ปกติเสมอ)
 * handDock: การ์ดในมือเก็บไว้มุมขวาล่าง (แตะเพื่อเปิดกลางจอ · ถูกถาม = ใบที่ใช้ได้เด้งมากลางจอ) ไม่บังสนาม · ปิด = พัดกลางขอบล่างแบบเดิม
 *   ค่าเริ่มต้น = ปิด (ฟีเจอร์ทดลอง · เจ้าของโปรเจกต์กำหนด) · handDockTipSeen: ป้ายแนะนำในเกมขึ้นแล้ว (ขึ้นครั้งเดียว)
 * wideBoard: สนามกว้างเกือบเต็มจอ · wideInspector: แผงรายละเอียดการ์ดแนวนอน (คอมเท่านั้น · จอสัมผัสไม่สนค่านี้ · ค่าเริ่มต้นปิด = แบบเดิม · เจ้าของโปรเจกต์กำหนด 2026-12-21)
 * zonedField: สนาม NewGen แบบแยกโซน (ธีมสนามของเด็ค 9 ธีม) · ปิด = สนามแบบเดิม (ตารางช่อง) · ค่าเริ่มต้นเปิด (เจ้าของโปรเจกต์ 2026-12-22)
 * coreOnCard: ถาด Core ของสปิริต/อัลติเมท/เบรฟอยู่บนการ์ด (การ์ดใหญ่ขึ้น ~18%) · ปิด = ใต้การ์ดแบบเดิม (ค่าเริ่มต้น)
 */
export type Prefs = { confirmAttack: boolean; handSort: HandSort; handLayout: HandLayout; playMode: PlayMode; skipAnim: boolean; animSpeed: 'normal' | 'fast'; boardTilt: boolean; handDock: boolean; handDockTipSeen: boolean; boardScale: BoardScale; wideBoard: boolean; wideInspector: boolean; coreOnCard: boolean; zonedField: boolean };

const KEY = 'bs-play-prefs';
/** จอสัมผัส (มือถือ/iPad): หน้าเว็บถูกย่อทั้งหน้า เลเยอร์ 3D ถูกวาดที่ความละเอียดต่ำ ตัวหนังสือบนกระดานเบลอ → ปิดเอียงเป็นค่าเริ่มต้น */
const COARSE = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const DEFAULTS: Prefs = { confirmAttack: true, handSort: 'draw', handLayout: 'fan', playMode: 'menu', skipAnim: true, animSpeed: 'normal', boardTilt: !COARSE, handDock: false, handDockTipSeen: false, boardScale: 'auto', wideBoard: false, wideInspector: false, coreOnCard: false, zonedField: true };

function load(): Prefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULTS, ...(JSON.parse(raw) as Partial<Prefs>) };
  } catch {
    /* ใช้ค่าเริ่มต้น */
  }
  return DEFAULTS;
}

export const usePrefs = create<Prefs>(() => load());

export const prefs = () => usePrefs.getState();

export function setPrefs(next: Partial<Prefs>) {
  usePrefs.setState(next);
  try {
    localStorage.setItem(KEY, JSON.stringify(usePrefs.getState()));
  } catch {
    /* เก็บไม่ได้ (โหมดส่วนตัว) ก็ใช้ได้ในรอบนี้ */
  }
}
