/** ช่วงการ์ดของ Casual Match ฝั่งหน้าเว็บ (ภาคของการ์ด + รายการตัวเลือก = cardEras.ts) */
import { db } from './store';
import { deckInfo } from './decks';
import { t } from './i18n';

import { cardEra, formatOf } from './cardEras';

export * from './cardEras';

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
