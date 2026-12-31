/**
 * เปิดแอปครั้งแรกหลังย้ายมาเซิร์ฟเวอร์ใหม่ (ประกาศไว้ว่าเริ่มนับใหม่ทั้งหมด): ล้างความคืบหน้าของระบบเดิมที่ค้างในเครื่อง
 * ไม่ล้าง = เลเวลเดิมถูกซิงก์เข้าบัญชีใหม่เอง · **เด็ค ชื่อ รูป การตั้งค่า ประวัติ และ Replay ยังอยู่**
 * main.tsx ต้อง import ไฟล์นี้เป็นอันแรก: ส่วนอื่นอ่านค่าจาก localStorage ทันทีที่ถูกโหลด
 */
const DONE = 'bs-new-server';
const OLD = [
  // ความคืบหน้า (เลเวล / ด่าน SOLO / บทเรียน = ได้ EXP ใหม่ได้อีกครั้ง)
  'bs-exp',
  'bs-exp-awarded',
  'bs-solo',
  'bs-tutorial',
  // อ้างถึงบัญชี/ห้องของระบบเดิม
  'bs-sync',
  'bs-ranked-pending',
  'bs-recent-opponents',
  'bs-duel-room',
];
const HISTORY = 'bs-casual-history';

export function freshStart(s: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>): boolean {
  if (s.getItem(DONE)) return false;
  // จดก่อนล้าง: จดไม่ได้ (พื้นที่เต็ม) = ไม่ล้าง ไม่งั้นจะล้างซ้ำทุกครั้งที่เปิด
  s.setItem(DONE, '1');
  for (const k of OLD) s.removeItem(k);
  // ประวัติเดิม: รหัสคู่แข่งใช้ในระบบใหม่ไม่ได้แล้ว (ปุ่มเพิ่มเพื่อนต้องไม่ขึ้น)
  try {
    const rows = JSON.parse(s.getItem(HISTORY) ?? 'null') as unknown;
    if (Array.isArray(rows)) s.setItem(HISTORY, JSON.stringify(rows.map((r: object) => ({ ...r, opponentUid: undefined }))));
  } catch {
    /* อ่านไม่ได้ = ปล่อยไว้ */
  }
  return true;
}

// เฉพาะเว็บที่ใช้เซิร์ฟเวอร์ใหม่ (dev server ไม่ล้าง)
if (import.meta.env.VITE_SERVER_URL && !import.meta.env.DEV) {
  try {
    freshStart(localStorage);
  } catch {
    /* ไม่มี storage */
  }
}
