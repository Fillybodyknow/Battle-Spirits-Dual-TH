/** การ์ดใบนี้หาได้จากไหนในร้านค้า (ปุ่มทางลัดหน้าจัดเด็ค · เจ้าของโปรเจกต์ 2027-01-01) */
import { HIDDEN_SETS } from '@bs/cards';
import { db } from '../store';
import { ALL_SETS, buildPools, type PackPool } from './packLogic';
import { STRUCTURE_DECKS } from './structureDecks';

export type CardSource =
  /** กล่องของการ์ดใบนี้ */
  | { kind: 'box'; set: string }
  /** ไม่อยู่ในซอง แต่มีใน Structure Deck */
  | { kind: 'deck'; id: string }
  /** กล่องเล็กที่ไม่มีซองของตัวเอง: ออกจากครึ่ง "ทุกชุด" ของทุกซอง */
  | { kind: 'any' }
  /** โปรโม ฯลฯ: สร้างด้วย Spirit Dust อย่างเดียว */
  | { kind: 'none' };

let map: Map<string, CardSource> | null = null;
function build(): Map<string, CardSource> {
  const out = new Map<string, CardSource>();
  const pools = buildPools(db.all().filter((c) => !HIDDEN_SETS.includes(c.set ?? '')));
  const put = (p: PackPool, src: CardSource) => Object.values(p.byRarity).forEach((l) => l.forEach((no) => out.set(no, src)));
  put(pools.find((p) => p.set === ALL_SETS)!, { kind: 'any' });
  // กล่องที่การ์ดเป็นของตัวเองก่อน แล้วค่อยกล่องที่แค่ใส่เติม
  for (const own of [false, true]) for (const d of STRUCTURE_DECKS) for (const e of d.entries) if (!!e.own === own && (out.get(e.cardNo)?.kind ?? 'deck') === 'deck') out.set(e.cardNo, { kind: 'deck', id: d.id });
  for (const p of pools) if (p.set !== ALL_SETS) put(p, { kind: 'box', set: p.set });
  return out;
}
export const sourceOf = (cardNo: string): CardSource => (map ??= build()).get(cardNo) ?? { kind: 'none' };
