/**
 * Banlist (ประกาศจำกัดการ์ด) · เจ้าของโปรเจกต์กำหนด: บังคับทุกโหมด (validateDeck ใช้เป็นค่าเริ่มต้น)
 * - ชื่อการ์ด (ตรงกับ "ชื่อ:" ในไฟล์การ์ด) → จำนวนที่ใส่ในเด็คได้: 0 = ห้ามใช้, 1 = จำกัด 1 ใบ, 2 = จำกัด 2 ใบ
 * - การ์ดต่างอาร์ตชื่อเดียวกันนับรวมกัน (เหมือนลิมิต 3 ใบ)
 * - แก้รายการ = เปลี่ยน updated ด้วย (แสดงในหน้า Banlist) · ไม่กระทบ engine (ไม่ต้องขึ้น MAJOR)
 */
export type BanLevel = 0 | 1 | 2;

export const BANLIST: { updated: string; cards: Record<string, BanLevel> } = {
  updated: '2026-12-12',
  cards: {
    // จำกัด 1
    'ยักษ์นักสู้สวมเกราะ ราโชว': 1,
    สิงโตควันม่วง: 1,
    สถานที่ศักดิ์สิทธิ์ต้องห้าม: 1,
    ฟอร์บิดเดนเกรฟ: 1,
    'อัทไลอา-ไฮดรา': 1,
    เนโครไบรต์: 1,
    'สี่ขุนนางมารแห่งดินนรก แม็กนาไมเซอร์': 1,
    'ราชาวานรลำดับที่เจ็ด วาลิน': 1,
    'มังกรผลึก อเมทิสต์-ดราก้อน': 1,
    'มังกรผลึกลำดับที่เจ็ด อเมทิสต์-ดราก้อน-โซนิค': 1,
    'ราชินีผลไม้ แมงโกสตินา': 1,
  },
};

/**
 * ชื่อที่ใช้นับลิมิตในเด็ค: การ์ด REVIVAL ("ชื่อ (REVIVAL)") นับรวมกับใบเดิม
 * (กฎทางการ: リバイバル化 = 同名カードとして扱う 新旧合わせて3枚まで · ในเกมต้องแยกชื่อเพราะความสามารถต่างกัน)
 */
export const REVIVAL_SUFFIX = ' (REVIVAL)';
/** ชื่อเดียวกันตามกฎทางการ แต่ความสามารถต่างกัน (ในเกมต้องแยกชื่อ): REVIVAL */
export const SAME_NAME_SUFFIXES = [REVIVAL_SUFFIX];
export const deckName = (name: string): string => {
  const sfx = SAME_NAME_SUFFIXES.find((x) => name.endsWith(x));
  return sfx ? name.slice(0, -sfx.length) : name;
};

/** จำนวนสูงสุดที่ใส่ในเด็คได้ของการ์ดชื่อนี้ (ไม่อยู่ใน Banlist = max · REVIVAL ใช้ของใบเดิม) */
export const copyLimit = (name: string, max = 3): number => BANLIST.cards[deckName(name)] ?? max;

export const BAN_LABEL: Record<BanLevel, string> = { 0: 'ห้ามใช้', 1: 'จำกัด 1', 2: 'จำกัด 2' };
