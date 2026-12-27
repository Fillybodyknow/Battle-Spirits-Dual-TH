/**
 * สถิติเด็คของเกมแรงก์ (ใช้ตัดสิน Banlist · เจ้าของโปรเจกต์ 2026-12-27) · ไฟล์ล้วน (scripts/meta-report.ts ใช้ด้วย: ห้าม import ค่าจากไฟล์อื่น)
 * เก็บที่ deckStats/<ซีซัน>/<id ของ match> · ผู้เล่นอ่านไม่ได้ (กฎใน scripts/ranked-rules.ts) · ไม่มีชื่อ/uid/ชื่อเด็คในข้อมูล
 *  (id เดียวกับ ranked/<ซีซัน>/matches = กฎตรวจได้ว่าเป็นเกมจริงที่นับผลแล้ว · เจ้าของฐานข้อมูลจึงโยงกลับไปหาบัญชีได้)
 */
export interface DeckStat {
  /** เด็คของที่นั่ง p1 / p2: "BS38-X02:3,BS01-C001:2" */
  a: string;
  b: string;
  win: 'p1' | 'p2';
  first: 'p1' | 'p2';
  /** เทิร์นที่จบ */
  turn: number;
  reason: string;
  /** ขั้นใหญ่ของผู้บันทึกก่อนเกม (0 = Bronze … 7 = Extra Supreme) */
  major: number;
  /** เลขกติกา engine */
  engine: number;
}

/** ความยาวสูงสุดของเด็คหนึ่งฝั่ง (กฎ Firebase ใช้ค่านี้) */
export const DECK_STAT_MAX = 2000;

/** รวมใบซ้ำ (ฟอย/ลำดับไม่มีผล) เรียงตามรหัส */
export function packDeck(entries: { cardNo: string; count: number }[]): string {
  const n = new Map<string, number>();
  for (const e of entries) n.set(e.cardNo, (n.get(e.cardNo) ?? 0) + e.count);
  return [...n].sort(([x], [y]) => (x < y ? -1 : 1)).map(([no, c]) => `${no}:${c}`).join(',');
}

export function unpackDeck(s: string): { cardNo: string; count: number }[] {
  return s.split(',').flatMap((x) => {
    const m = /^([A-Za-z0-9-]+):(\d+)$/.exec(x);
    return m ? [{ cardNo: m[1]!, count: Number(m[2]) }] : [];
  });
}
