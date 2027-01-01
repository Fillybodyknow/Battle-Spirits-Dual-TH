/** ใบธรรมดา / ฟอยขาว / ฟอยรุ้ง ของการ์ดในเด็คที่จัดเอง (ฟังก์ชันล้วน) */
import type { DeckEntry } from '@bs/cards';
import type { Finish } from './economy';

const ORDER: readonly Finish[] = ['rainbow', 'white', 'plain'];
/** แบบของแต่ละใบในรายการนี้ */
const finishes = (e: DeckEntry): Finish[] => Array.from({ length: e.count }, (_, k) => e.foils?.[k] ?? 'plain');
/** ฟอยอยู่หน้าเสมอ · ไม่มีฟอย = ไม่มีช่อง foils */
function entryOf(cardNo: string, list: Finish[]): DeckEntry {
  const foils = [...list].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)).flatMap((f) => (f === 'plain' ? [] : [f]));
  return { cardNo, count: list.length, ...(foils.length ? { foils } : {}) };
}

/** จำนวนใบแบบนี้ในเด็ค */
export const inDeck = (entries: readonly DeckEntry[], cardNo: string, f: Finish): number =>
  entries.reduce((n, e) => n + (e.cardNo === cardNo ? finishes(e).filter((x) => x === f).length : 0), 0);

export function addCopy(entries: DeckEntry[], cardNo: string, f: Finish): DeckEntry[] {
  const at = entries.findIndex((e) => e.cardNo === cardNo);
  if (at < 0) return [...entries, entryOf(cardNo, [f])];
  return entries.map((e, i) => (i === at ? entryOf(cardNo, [...finishes(e), f]) : e));
}

/** เอาออก 1 ใบ: แบบที่เลือกก่อน · ไม่มีแบบนั้นในเด็ค = ใบธรรมดาก่อน แล้วฟอย */
export function dropCopy(entries: DeckEntry[], cardNo: string, f: Finish): DeckEntry[] {
  const pick = [f, 'plain' as const, 'white' as const, 'rainbow' as const].find((x) => inDeck(entries, cardNo, x) > 0);
  const at = entries.findIndex((e) => e.cardNo === cardNo && finishes(e).includes(pick!));
  if (!pick || at < 0) return entries;
  const list = finishes(entries[at]!);
  list.splice(list.indexOf(pick), 1);
  return list.length ? entries.map((e, i) => (i === at ? entryOf(cardNo, list) : e)) : entries.filter((_, i) => i !== at);
}
