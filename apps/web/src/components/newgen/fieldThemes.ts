/**
 * ธีมสนาม NewGen (Field Accessories · เจ้าของโปรเจกต์ 2026-12-21: 6 ธีมตามภาพแนวทาง)
 * สนามแบ่งครึ่งที่เส้นกลาง: แต่ละครึ่งแสดงธีมของเด็คฝั่งนั้น (เลือกในของตกแต่งเด็ค: หน้าเด็คของฉัน → ของตกแต่ง → สนาม)
 * รูปทรงแอ่ง / ลาย / รอยแตกของแต่ละธีม = shader เลขเดียวกันใน arena.ts (SURF) · ไฟล์นี้ = ชื่อ + สีแสง + สีที่ใช้นอกภาพพื้น
 * สีเป็น 0–1 (RGB) ส่งเข้า shader ตรง ๆ
 */
import { deckInfo } from '../../decks';
import { useGame, viewPlayer } from '../../store';
import { prefs } from '../../prefs';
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
  // เมืองอนาคตที่ล่มสลาย · ดาดฟ้าเหล็ก เตาพลังงาน ไฟฟ้าสีฟ้า · ตึกถล่มรอบสนาม
  futuristicRuins: { id: 'futuristicRuins', name: 'ซากเมืองอนาคต', shader: 7, rail: rgb(96, 124, 156), shadow: 0.4, sun: [0.54, 0.6, 0.68], ambient: [0.32, 0.38, 0.48], fog: rgb(30, 54, 86), line: rgb(96, 224, 255), zones: true },
  // นครใต้ทะเล · หินอ่อนขาวอมฟ้า ทอง โมเสกน้ำทะเล แสงระยิบใต้น้ำ · ก้นทะเล ปะการัง ฟองอากาศ ลำแสง หอยมุกยักษ์
  kingdomAtlantia: { id: 'kingdomAtlantia', name: 'อาณาจักรแอตแลนเทีย', shader: 8, rail: rgb(140, 210, 214), shadow: 0.38, sun: [0.5, 0.6, 0.62], ambient: [0.26, 0.4, 0.44], fog: rgb(8, 58, 78), line: rgb(130, 236, 240), zones: true },
  // ลานประลองลอยกลางอวกาศ · หินดำเงา เส้นพลังงานม่วง/ทอง · เนบิวลา ดาวเคราะห์ เสาผลึก
  galacticArena: { id: 'galacticArena', name: 'สนามประลองจักรวาล', shader: 9, rail: rgb(120, 100, 170), shadow: 0.4, sun: [0.6, 0.58, 0.68], ambient: [0.34, 0.32, 0.46], fog: rgb(10, 8, 30), line: rgb(200, 160, 255), zones: true },
  // ศึกกลางคืนใต้จันทร์ · หินต้องแสงจันทร์ ลงรักดำเขียนทอง แดงชาด · คบไฟ สระเงาจันทร์ ค่ายลุกไหม้ ลูกไฟ ต้นเมเปิล ธงศึก
  sengoku: { id: 'sengoku', name: 'สมรภูมิเซ็นโงคุ', shader: 10, rail: rgb(160, 40, 34), shadow: 0.5, sun: [0.46, 0.5, 0.68], ambient: [0.2, 0.22, 0.34], fog: rgb(14, 16, 34), line: rgb(255, 160, 80), zones: true },
  // ภูเขาไฟรังมังกร · บะซอลต์ดำ ลาวาเรือง · ทะเลลาวา กระดูกมังกร ลูกไฟ · ลายมังกรกางปีกเส้นลาวา · กรงเล็บทองกำลูกแก้วไฟ
  dragonFrontier: { id: 'dragonFrontier', name: 'ดินแดนมังกร', shader: 11, rail: rgb(140, 56, 30), shadow: 0.48, sun: [0.66, 0.5, 0.44], ambient: [0.24, 0.17, 0.17], fog: rgb(44, 12, 6), line: rgb(255, 140, 50), zones: true },
  clashKing: { id: 'clashKing', name: 'มรดกราชันย์', shader: 12, rail: rgb(150, 120, 70), shadow: 0.42, sun: [0.7, 0.66, 0.64], ambient: [0.26, 0.28, 0.36], fog: rgb(30, 30, 52), line: rgb(226, 186, 110), zones: true },
  // มิติภาพลวงตา · ท้องฟ้าความฝันพาสเทล ลานกระจกเงินสีรุ้ง ขอบโซนเรืองฟ้า/ม่วง · ผลึกปริซึมแตกตัวลอยหาย · เกาะลอยฟ้า + ผลึกลอยหมุน (arenaProps)
  mirageDimension: { id: 'mirageDimension', name: 'มิติภาพลวงตา', shader: 13, rail: rgb(150, 170, 230), shadow: 0.36, sun: [0.56, 0.58, 0.7], ambient: [0.3, 0.32, 0.46], fog: rgb(96, 104, 176), line: rgb(150, 230, 255), zones: true },
  // เมืองดิสโทเปีย · คอนกรีตเปียก แอ่งน้ำสะท้อนนีออนแดง/ม่วง ขอบโซนนีออนแดง · แบริเออร์แตกเหล็กเส้นโผล่ รั้วตาข่ายไฟเตือน · ตึกสูงหลังคาพัง · โดรนลอย (arenaProps)
  dystopianCity: { id: 'dystopianCity', name: 'เมืองดิสโทเปีย', shader: 14, rail: rgb(110, 30, 46), shadow: 0.5, sun: [0.46, 0.42, 0.56], ambient: [0.2, 0.18, 0.27], fog: rgb(22, 12, 30), line: rgb(255, 60, 90), zones: true },
  // จักรพรรดิเทพ · วิหารกลไกบนฟ้ายามเช้า: ลานสิบสองเหลี่ยมแกรนิตขาวฝังวงจรทอง ขั้นบันไดขาวขอบทอง 3 ชั้น ตราประจำด้าน 12 ดวง · รูปปั้นอัศวินกลถือหอก ทะเลเมฆทอง · เฟืองทองลอยหมุน (arenaProps)
  emperorGods: { id: 'emperorGods', name: 'จักรพรรดิเทพ', shader: 15, rail: rgb(214, 182, 112), shadow: 0.55, sun: [0.7, 0.67, 0.6], ambient: [0.34, 0.35, 0.4], fog: rgb(200, 160, 110), line: rgb(255, 214, 120), zones: true },
  // ดีว่า: ไชนิ่งฮาท · เวทีไอดอลไซเบอร์ป๊อปนีออน: โลหะม่วง แท่นกระจกฟ้า ท่อนีออนฟ้า/ชมพูรอบเวที ลำโพงวูฟเฟอร์ · ลานเครื่องจักรเวที ป้ายไฟหัวใจ · ลูกโป่งหัวใจ + คอนเฟตตีดาว (arenaProps)
  divaShiningHeart: { id: 'divaShiningHeart', name: 'ไชนิ่งฮาท', shader: 16, rail: rgb(120, 220, 255), shadow: 0.45, sun: [0.68, 0.64, 0.7], ambient: [0.36, 0.32, 0.46], fog: rgb(40, 26, 80), line: rgb(120, 220, 255), zones: true },
  // จอมมารสวรรค์ · วังมารบนเกาะลอยเหนือทะเลเมฆพายุ: หินลาวาดำ วงอักษรเวทแดง แท่นออบซิเดียนขอบทองหม่น · หน้าผาลาวาเย็นตัว ชั้นหินสวรรค์ 6 ชั้น · หอเจดีย์มาร 6 หอยอดลูกแก้ว 6 สี (arenaProps)
  heavenlyDemonLord: { id: 'heavenlyDemonLord', name: 'จอมมารสวรรค์', shader: 17, rail: rgb(60, 54, 66), shadow: 0.55, sun: [0.6, 0.54, 0.56], ambient: [0.26, 0.22, 0.28], fog: rgb(40, 20, 26), line: rgb(255, 70, 50), zones: true },
  // สุสานผีอมตะ (เผ่าผีอมตะ) · ห้องใต้ดินกลางซากสัตว์ยักษ์: หินเก่าแตกร้าว ฝาหลุมศพ โลงหิน · ขอบซี่โครงยักษ์ เส้นกลางกระดูกสันหลัง · เนินสุสาน ป้ายหลุม หมอกผี กะโหลกมังกรที่มุม · ไฟวิญญาณ + ค้างคาว (arenaProps)
  undeadGraveyard: { id: 'undeadGraveyard', name: 'สุสานผีอมตะ', shader: 18, rail: rgb(200, 190, 170), shadow: 0.5, sun: [0.52, 0.5, 0.62], ambient: [0.26, 0.24, 0.34], fog: rgb(40, 30, 60), line: rgb(170, 120, 255), zones: true },
};

/** สนามแบบเดิม (ตารางช่อง) = ตั้งค่าปิดสนามแบบใหม่ / 2VS2 · ไม่ใช่ตัวเลือกของเด็คแล้ว */
export const DEFAULT_FIELD_THEME = FIELD_THEMES.brokenRuins!;

/** ธีมของเด็คที่ไม่ได้เลือก (เจ้าของโปรเจกต์ 2026-12-22: เอา "สนามเริ่มต้น" ออก · ค่าเริ่มต้น = แกรนด์โรโล) */
export const DEFAULT_PICK = 'grandRolo';

/** ธีมที่ผู้เล่นเลือกให้เด็คได้ (ของตกแต่งเด็ค · เจ้าของโปรเจกต์ 2026-12-22: เลือกต่อเด็ค) ตามลำดับที่แสดง */
export const PICKABLE_FIELDS = ['grandRolo', 'futuristicRuins', 'kingdomAtlantia', 'galacticArena', 'sengoku', 'dragonFrontier', 'clashKing', 'mirageDimension', 'dystopianCity', 'emperorGods', 'divaShiningHeart', 'heavenlyDemonLord', 'undeadGraveyard'] as const;

/**
 * ธีมของแต่ละฝั่ง = ธีมสนามของเด็คที่ฝั่งนั้นใช้ (ของตกแต่งเด็ค · มากับรหัสเด็ค "|f:<id>" ในเกมออนไลน์)
 * ทดสอบ: ?field= (dev / build ทดสอบ) หรือ localStorage `bs-ng-field-bottom` / `bs-ng-field-top` ทับได้
 */
export function fieldThemeOf(side: 'top' | 'bottom', team: boolean): FieldTheme {
  // ตั้งค่า "สนามแบบแยกโซน" ปิด = สนามแบบเดิมทั้งสองฝั่ง
  if (!prefs().zonedField) return DEFAULT_FIELD_THEME;
  const th = pickedTheme(side);
  // 2VS2 / 1VS2: ใช้สนามแบบเดิม (ตารางช่อง) ไปก่อน (เจ้าของโปรเจกต์กำหนด 2026-12-21)
  return team && th.zones ? DEFAULT_FIELD_THEME : th;
}

function pickedTheme(side: 'top' | 'bottom'): FieldTheme {
  let id: string | null = null;
  // ลองธีมบน dev server / build ทดสอบ: ?field=<id ธีม> (ทั้งสองฝั่ง) หรือ ?field=<ล่าง>,<บน>
  if (import.meta.env.DEV || import.meta.env.VITE_PERF_HOOKS) {
    // ?field=<ล่าง>,<บน> = คนละธีมสองฝั่ง
    const q = new URLSearchParams(window.location.search).get('field')?.split(',');
    const id = q && (side === 'top' ? (q[1] ?? q[0]) : q[0]);
    if (id && FIELD_THEMES[id]) return FIELD_THEMES[id]!;
  }
  try {
    id = localStorage.getItem(`bs-ng-field-${side}`);
  } catch {
    id = null;
  }
  if (!id) {
    // ฝั่งล่าง = ผู้เล่นที่มองอยู่ · ฝั่งบน = อีกฝ่าย
    const st = useGame.getState();
    const me = viewPlayer(st);
    const p = side === 'bottom' ? me : me === 'p1' ? 'p2' : 'p1';
    const deck = st.decks?.[p];
    if (deck) id = deckInfo(deck).field ?? null;
  }
  return (id && FIELD_THEMES[id]) || FIELD_THEMES[DEFAULT_PICK]!;
}
