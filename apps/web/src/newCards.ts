/**
 * การ์ดใหม่ของอัปเดตการ์ดครั้งล่าสุด: ตัวกรอง "การ์ดใหม่" ในหน้าจัดเด็ค + สไลด์ "การ์ดใหม่" ในแบนเนอร์ข่าวหน้าแรก (แตะ = ดูรายการการ์ด)
 * ขึ้นเว็บการ์ดชุดใหม่ = แทนที่ version / title / cardNos ด้วยของรอบนั้น (ดู CLAUDE.md)
 */
/** ชุดการ์ดที่เปิดให้เล่นในอัปเดตล่าสุด (ชุดในเกม → ชื่อที่ผู้เล่นเห็น = ต้นรหัสที่พิมพ์บนการ์ด) · แบนเนอร์ข่าวหน้าแรกมีสไลด์ละชุด · ตัวกรอง "การ์ดใหม่" นับการ์ดทุกใบในชุดเหล่านี้ */
export const NEW_BOXES: { set: string; title: string }[] = [
  { set: 'BS30', title: 'Booster Set 39' },
  { set: 'BS29', title: 'Booster Set 38' },
  { set: 'BS28', title: 'Booster Set 37' },
  { set: 'BS27', title: 'Booster Set 36' },
  { set: 'BS26', title: 'Booster Set 35' },
  { set: 'SD36', title: 'Starter Deck 36' },
  { set: 'SD35', title: 'Starter Deck 35' },
  { set: 'SD34', title: 'Starter Deck 34' },
  { set: 'SD33', title: 'Starter Deck 33' },
];

export const NEW_CARDS = {
  version: '86.8.0',
  /** หัวข้อ (ตัวกรองหน้าจัดเด็ค) */
  title: 'Booster Set 35–39 + Starter Deck 33–36',
  /** การ์ดใหม่ที่ไม่ได้อยู่ในชุดของ NEW_BOXES (ไม่มีรอบนี้) */
  cardNos: [] as string[],
  sets: NEW_BOXES.map((b) => b.set),
};
