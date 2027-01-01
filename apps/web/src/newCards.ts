/**
 * การ์ดใหม่ของอัปเดตการ์ดครั้งล่าสุด: ตัวกรอง "การ์ดใหม่" ในหน้าจัดเด็ค + สไลด์ "การ์ดใหม่" ในแบนเนอร์ข่าวหน้าแรก (แตะ = ดูรายการการ์ด)
 * ขึ้นเว็บการ์ดชุดใหม่ = แทนที่ version / title / cardNos ด้วยของรอบนั้น (ดู CLAUDE.md)
 */
/** ชุดการ์ดที่เปิดให้เล่นในอัปเดตล่าสุด (ชุดในเกม → ชื่อที่ผู้เล่นเห็น = ต้นรหัสที่พิมพ์บนการ์ด) · แบนเนอร์ข่าวหน้าแรกมีสไลด์ละชุด · ตัวกรอง "การ์ดใหม่" นับการ์ดทุกใบในชุดเหล่านี้ */
export const NEW_BOXES: { set: string; title: string }[] = [
  { set: 'BS31', title: 'BS19 Sword Eyes' },
  { set: 'BS32', title: 'BS20 Sword Eyes' },
  { set: 'BS33', title: 'BS21 Sword Eyes' },
  { set: 'BS34', title: 'BS22 Sword Eyes' },
  { set: 'BS35', title: 'BS23 Sword Eyes' },
  { set: 'SD10', title: 'SD10 ไชนิ่งชาร์จ' },
  { set: 'SD11', title: 'SD11 ดาร์กรัช' },
  { set: 'SD13', title: 'SD13 อเมทิสต์' },
  { set: 'SD14', title: 'SD14 เอเมอรัลด์' },
  { set: 'SD15', title: 'SD15 โทแพซ' },
  { set: 'SD16', title: 'SD16 แซฟไฟร์' },
  { set: 'SD17', title: 'SD17 ดาร์กเนสแฟง' },
  { set: 'PR02', title: 'Promo Sword Eyes' },
  { set: 'PR01', title: 'Promo P16 / PX16 / SJ16' },
];

export const NEW_CARDS = {
  version: 'Sword Eyes',
  /** หัวข้อ (ตัวกรองหน้าจัดเด็ค) */
  title: 'Sword Eyes',
  /** การ์ดใหม่ที่ไม่ได้อยู่ในชุดของ NEW_BOXES */
  cardNos: [] as string[],
  sets: NEW_BOXES.map((b) => b.set),
};
