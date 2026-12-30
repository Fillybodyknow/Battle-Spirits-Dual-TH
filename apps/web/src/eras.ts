/**
 * ภาคของการ์ด (ใช้กับตัวเลือก Casual Match "ใช้การ์ดไม่เกินภาค…" · เจ้าของโปรเจกต์ขอ 86.11.0)
 * แบ่งจากต้นรหัสที่พิมพ์บนการ์ด (= ชุดภาษาญี่ปุ่น) ตามภาคของบูสเตอร์ที่เว็บทางการ battlespirits.com ใช้ · ชื่อภาค = อนิเมะของช่วงนั้น:
 *   0 ภาคแรก (บาชิน / ดัน) BS01–BS09 · 1 Brave (星座編) BS10–BS13 · 2 Heroes (覇王編) BS14–BS18 · 3 Sword Eyes (剣刃編) BS19–BS23
 *   4 Ultimate Zero (アルティメットバトル) BS24–BS30 · 5 Burning Soul (烈火伝) BS31–BS34 · 6 Double Drive (十二神皇編) BS35–BS39
 * SD / BSC / โปรโม = ตามชื่อชุดหรือปีที่ออก (SD10–18 ソードアイズ · SD19–28 デッキ "ゼロ" · SD29–32 烈火伝 · SD33– 十二神皇編 ·
 *   BSC15 พ.ย. 2013 · BSC16–19 ปี 2014–ก.พ. 2015 · BSC20–23 ปี 2015 · BSC24– ปี 2016– · P/PX/CP14 = 2014 · 15 = 2015 · 16 = 2016)
 * SD ≤ 9 / BSC ≤ 14 / โปรโมปี ≤ 13 = ประมาณตามลำดับเลข (ในเกมมีน้อยมาก) · ต้นรหัสที่ไม่รู้จัก = ภาคใหม่สุด (ไม่หลุดเข้าโหมดจำกัด)
 */
import { db } from './store';
import { deckInfo } from './decks';
import { t } from './i18n';

export const ERA_NAMES = ['ภาคแรก', 'Brave', 'Heroes', 'Sword Eyes', 'Ultimate Zero', 'Burning Soul', 'Double Drive'] as const;
export const LATEST_ERA = ERA_NAMES.length - 1;

/**
 * รหัสที่ไม่มีปี: กำหนดเองตามชุดในเกมที่การ์ดอยู่ (ยังไม่ได้ยืนยันกับข้อมูลทางการ)
 * P-P066 พริซมอร์โฟ = ชุด BS23 (การ์ดปี 2014) · PX-X14 ก็อดสเลเยอร์-ดราก้อน / PX-X15 ฟง-นี้ด = ชุด BS02 (การ์ด BS31 / SD31 ภาค Burning Soul · อยู่ใน Starter Deck 02)
 */
const OVERRIDE: Record<string, number> = { 'P-P066': 4, 'PX-X14': 5, 'PX-X15': 5 };

/** หาภาคจากเลขตามขอบบนของแต่ละภาค (ascending) */
const byMax = (n: number, maxes: number[]) => {
  const i = maxes.findIndex((m) => n <= m);
  return i < 0 ? LATEST_ERA : i;
};

export function cardEra(cardNo: string): number {
  if (cardNo in OVERRIDE) return OVERRIDE[cardNo]!;
  const pre = cardNo.split('-')[0] ?? '';
  let m = /^BS(\d+)$/.exec(pre);
  if (m) return byMax(+m[1]!, [9, 13, 18, 23, 30, 34]);
  m = /^SD(\d+)$/.exec(pre);
  // SD10–SD17 = ภาค Sword Eyes ตามชื่อสินค้าบนเว็บทางการ (SD10 ツルギデッキ · SD11 白夜王ヤイバデッキ · SD13–16 属性開眼デッキ · SD17 新ツルギデッキ)
  if (m) return byMax(+m[1]!, [9, 9, 9, 18, 28, 32]);
  m = /^BSC(\d+)$/.exec(pre);
  if (m) return byMax(+m[1]!, [0, 0, 7, 15, 19, 23]);
  m = /^(?:P|PX|CP|PB|LM|SJ)(\d\d)$/.exec(pre);
  if (m) return byMax(+m[1]!, [10, 11, 12, 13, 14, 15]);
  return LATEST_ERA;
}

/** ตัวเลือกช่วงการ์ดของ Casual Match: key = ส่วนท้ายของชื่อคิว (ไม่มี = ไม่จำกัด) */
export interface CasualFormat {
  key: string;
  maxEra: number;
  label: string;
  /** ชื่อสั้นบนปุ่ม */
  short: string;
  /** ช่วงชุดใต้ชื่อบนปุ่ม */
  sets: string;
}
export const CASUAL_FORMATS: readonly CasualFormat[] = [
// เจ้าของโปรเจกต์กำหนด 86.11.0: เปิดถึง Ultimate Zero ก่อน (ภาคเก่ากว่านั้นมีการ์ดในเกมน้อยมาก · cardEra แบ่งไว้ครบแล้ว เพิ่มตัวเลือกได้เลย)
  { key: '', maxEra: LATEST_ERA, label: 'ไม่จำกัด', short: 'ทั้งหมด', sets: 'ทุกชุด' },
  { key: 'bsoul', maxEra: 5, label: 'ไม่เกินภาค Burning Soul', short: 'Burning Soul', sets: 'ถึง BS34' },
  { key: 'uzero', maxEra: 4, label: 'ไม่เกินภาค Ultimate Zero', short: 'Ultimate Zero', sets: 'ถึง BS30' },
];
export const formatOf = (key: string | undefined): CasualFormat => CASUAL_FORMATS.find((f) => f.key === (key ?? '')) ?? CASUAL_FORMATS[0]!;

const FORMAT_KEY = 'bs-casual-format';
export const storedFormat = (): string => {
  try {
    return formatOf(localStorage.getItem(FORMAT_KEY) ?? '').key;
  } catch {
    return '';
  }
};
export const storeFormat = (key: string) => {
  try {
    localStorage.setItem(FORMAT_KEY, key);
  } catch {
    /* ไม่มี localStorage */
  }
};

/** การ์ดในเด็คที่เกินภาคที่กำหนด (ชื่อไม่ซ้ำ) */
export function deckOverEra(deck: string, maxEra: number): { cardNo: string; name: string; era: number }[] {
  const out = new Map<string, { cardNo: string; name: string; era: number }>();
  for (const e of deckInfo(deck).entries) {
    const era = cardEra(e.cardNo);
    if (era <= maxEra) continue;
    const name = db.find(e.cardNo)?.name ?? e.cardNo;
    if (!out.has(name)) out.set(name, { cardNo: e.cardNo, name, era });
  }
  return [...out.values()];
}

export const formatLabel = (key: string | undefined) => t(formatOf(key).label);
