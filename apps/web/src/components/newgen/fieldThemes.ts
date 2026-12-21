/**
 * ธีมสนาม NewGen (Field Accessories · เจ้าของโปรเจกต์ 2026-12-21: 6 ธีมตามภาพแนวทาง)
 * สนามแบ่งครึ่งที่เส้นกลาง: แต่ละครึ่งแสดงธีมของเด็คฝั่งนั้น (อนาคต: ตั้งในหน้าตั้งค่าเด็ค)
 * รูปทรงแอ่ง / ลาย / รอยแตกของแต่ละธีม = shader เลขเดียวกันใน arena.ts (SURF) · ไฟล์นี้ = ชื่อ + สีแสง + สีที่ใช้นอกภาพพื้น
 * สีเป็น 0–1 (RGB) ส่งเข้า shader ตรง ๆ
 */
export type Rgb = readonly [number, number, number];

export interface FieldTheme {
  id: string;
  /** ชื่อที่แสดง (ไทย) */
  name: string;
  /** เลขธีมใน arena.ts (SURF) */
  shader: number;
  /** สีรางแบ่งสองฝั่ง */
  rail: Rgb;
  /** แสงหลัก / แสงรอบทิศ (คูณกับสีผิว · เกิน 1 ได้) */
  sun: Rgb;
  ambient: Rgb;
  /** ความเข้มเงาทอด + มุมอับแสง 0–1 (ไม่ใส่ = 1) */
  shadow?: number;
  /** สีที่ขอบจอกลืนไป */
  fog: Rgb;
  /** เส้นขอบช่อง Field */
  line: Rgb;
  /** สนามแบ่งเป็นโซน (สปิริต / เน็กซัส / นอกมือ / เพลง) แทนตารางช่อง */
  zones?: boolean;
}

const rgb = (r: number, g: number, b: number): Rgb => [r / 255, g / 255, b / 255];

export const FIELD_THEMES: Record<string, FieldTheme> = {
  // หินขาวแตกบนดินน้ำตาล · ขอบก้อนหินมน · น้ำหมอกรอบนอก
  brokenRuins: { id: 'brokenRuins', name: 'ซากหินโบราณ', shader: 0, rail: rgb(150, 146, 140), sun: [0.62, 0.62, 0.62], ambient: [0.4, 0.42, 0.46], fog: rgb(46, 66, 78), line: rgb(210, 214, 214) },
  // แท่นแปดเหลี่ยมสลักใบไม้ · ขอบโค้งก้อนหิน · หญ้า/มอส/พุ่มไม้
  forest: { id: 'forest', name: 'ลานป่าลึก', shader: 1, rail: rgb(186, 178, 152), sun: [0.7, 0.68, 0.58], ambient: [0.34, 0.37, 0.36], fog: rgb(30, 58, 36), line: rgb(214, 226, 170) },
  // แท่นกลมสลักผลึกหิมะ · ขอบตัดมุมมีหิมะทับ · ต้นสน + ตะเกียง
  endlessSnow: { id: 'endlessSnow', name: 'ป่าหิมะนิรันดร์', shader: 2, rail: rgb(160, 184, 206), sun: [0.52, 0.56, 0.6], ambient: [0.24, 0.32, 0.46], fog: rgb(22, 44, 96), line: rgb(190, 224, 255) },
  // หินชนวนเรียงกังหัน · ขอบเหลี่ยมมีช่องขยาย · วงอักขระและผลึกม่วง
  ritualCage: { id: 'ritualCage', name: 'กรงพิธีกรรม', shader: 3, rail: rgb(112, 110, 142), sun: [0.47, 0.47, 0.54], ambient: [0.32, 0.33, 0.42], fog: rgb(20, 18, 44), line: rgb(170, 150, 255) },
  // หินทรายฝังทอง · ขอบขั้นบันได · เสาหักและเนินทราย
  desolateTemple: { id: 'desolateTemple', name: 'วิหารทรายร้าง', shader: 4, rail: rgb(178, 146, 98), sun: [0.7, 0.64, 0.52], ambient: [0.34, 0.32, 0.32], fog: rgb(92, 66, 40), line: rgb(246, 206, 104) },
  // หินบะซอลต์ร่องลาวา · ขอบหินหักเหลี่ยม · ลาวาไหลรอบนอก
  volcano: { id: 'volcano', name: 'ปล่องภูเขาไฟ', shader: 5, rail: rgb(150, 116, 116), sun: [0.56, 0.52, 0.52], ambient: [0.36, 0.32, 0.36], fog: rgb(64, 20, 12), line: rgb(255, 140, 60) },
  // ปราสาทหินทรายโบราณ · กำแพงมีหอคอยหลังคาฟ้า คูน้ำ ทุ่งหญ้า · แท่นสปิริตฝังตราคอร์หกสี
  grandRolo: { id: 'grandRolo', name: 'แกรนด์โรโล', shader: 6, rail: rgb(196, 160, 92), shadow: 0.4, sun: [0.68, 0.61, 0.48], ambient: [0.33, 0.34, 0.37], fog: rgb(70, 104, 104), line: rgb(250, 214, 120), zones: true },
};

export const DEFAULT_FIELD_THEME = FIELD_THEMES.brokenRuins!;

/**
 * ธีมของแต่ละฝั่ง · อนาคต: อ่านจากการตั้งค่าเด็คของผู้เล่นฝั่งนั้น
 * ตอนนี้ (ทดสอบ): localStorage `bs-ng-field-bottom` / `bs-ng-field-top` = id ธีม · ไม่ตั้ง = ธีมเริ่มต้น
 */
export function fieldThemeOf(side: 'top' | 'bottom', team: boolean): FieldTheme {
  const th = pickedTheme(side);
  // 2VS2 / 1VS2: ใช้สนามแบบเดิม (ตารางช่อง) ไปก่อน (เจ้าของโปรเจกต์กำหนด 2026-12-21)
  return team && th.zones ? DEFAULT_FIELD_THEME : th;
}

function pickedTheme(side: 'top' | 'bottom'): FieldTheme {
  let id: string | null = null;
  // ลองธีมบน dev server: ?field=<id ธีม> (ทั้งสองฝั่ง)
  if (import.meta.env.DEV) {
    const q = new URLSearchParams(window.location.search).get('field');
    if (q && FIELD_THEMES[q]) return FIELD_THEMES[q]!;
  }
  try {
    id = localStorage.getItem(`bs-ng-field-${side}`);
  } catch {
    id = null;
  }
  return (id && FIELD_THEMES[id]) || DEFAULT_FIELD_THEME;
}
