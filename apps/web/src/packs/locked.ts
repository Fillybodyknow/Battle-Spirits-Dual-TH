/** การ์ดที่ย่อยเป็นผงไม่ได้: ของ Starter Deck + Structure Deck ที่ซื้อแล้ว (ไม่งั้นซื้อเด็คมาย่อยคุ้มกว่าเปิดซอง) · ใช้ร่วมกันเซิร์ฟเวอร์/หน้าเว็บ */
import { SD01_DECK, SD02_DECK, SD03_DECK, SD04_DECK } from '@bs/cards';
import { MAX_COPIES, tally, type Collection } from './economy';
import { STRUCTURE_DECKS } from './structureDecks';

/** การ์ดที่ทุกบัญชีมีตั้งแต่แรก */
export const STARTER: Collection = tally([SD01_DECK, SD02_DECK, SD03_DECK, SD04_DECK].flatMap((d) => [...d]));
/** จำนวนใบของการ์ดนี้ที่ต้องเก็บไว้ */
export const locked = (bought: readonly string[], cardNo: string): number =>
  Math.min(MAX_COPIES, Math.max(STARTER[cardNo]?.[0] ?? 0, ...STRUCTURE_DECKS.map((d) => (bought.includes(d.id) ? (d.entries.find((e) => e.cardNo === cardNo)?.count ?? 0) : 0))));
