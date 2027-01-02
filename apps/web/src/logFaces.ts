import { CLONE_CARD_NO } from '@bs/cards';
import type { CardInstance, GameEvent, GameState } from '@bs/engine';

/**
 * หน้าการ์ดที่ผู้เล่นคนนี้เห็น ณ ตอนเกิดเหตุการณ์ (เล่นผ่านเซิร์ฟเวอร์)
 * เซิร์ฟเวอร์ปิดหน้าการ์ดที่กลับเข้าเด็ค/มือคู่แข่งใน state ถัดไป (redactState) → อ่านหน้าจาก state ตอนนี้ = การ์ดที่เปิดไปแล้วกลายเป็น "ร่างแยก"
 * จดเฉพาะหน้าที่เห็นอยู่แล้วก่อน/หลัง action นั้น = ไม่เปิดเผยอะไรเพิ่ม
 */
export type Faces = Record<string, Pick<CardInstance, 'cardNo' | 'foil'>>;
type Faced = GameEvent & { faces?: Faces };

/** หน้าการ์ดของ id เหล่านี้ที่เห็นได้ใน state ใดก็ได้ (ตัวแรกที่เห็น) */
export function facesIn(ids: readonly string[], ...states: GameState[]): Faces {
  const out: Faces = {};
  for (const id of ids)
    for (const s of states) {
      const c = s.cards[id];
      if (!c || c.cardNo === CLONE_CARD_NO) continue;
      out[id] = { cardNo: c.cardNo, ...(c.foil ? { foil: c.foil } : {}) };
      break;
    }
  return out;
}

/** จดหน้าการ์ดลงในเหตุการณ์ใหม่ของ Log */
export function stampFaces(log: GameEvent[], prev: GameState, next: GameState): GameEvent[] {
  return log.map((e) => {
    const ids = Object.values(e).flat().filter((v): v is string => typeof v === 'string' && v in next.cards);
    return ids.length ? ({ ...e, faces: facesIn(ids, next, prev) } as Faced) : e;
  });
}
/** ต่อกลับมาในเกมเดิม: Log ชุดใหม่จากเซิร์ฟเวอร์ใช้หน้าการ์ดที่จดไว้แล้ว (เหตุการณ์ที่ตำแหน่งเดียวกันต้องเหมือนกันทุกใบตั้งแต่ต้น) */
export function keepFaces(old: readonly GameEvent[], log: GameEvent[]): GameEvent[] {
  const bare = (e: GameEvent | undefined) => JSON.stringify(e, (k, v: unknown) => (k === 'faces' ? undefined : v));
  let same = true;
  return log.map((e, i) => {
    same &&= bare(old[i]) === bare(e);
    return same ? old[i]! : e;
  });
}
export const facesOf = (e: GameEvent): Faces | undefined => (e as Faced).faces;

/** การ์ดที่ state นี้ปิดหน้าไว้ (อยู่ในเด็ค/มือ/เบิร์ส) · ร่างแยกบนสนาม = ร่างแยกจริง ไม่ใช่การ์ดที่ถูกปิด */
export function isMasked(s: GameState, id: string): boolean {
  if (s.cards[id]?.cardNo !== CLONE_CARD_NO) return false;
  return (['p1', 'p2'] as const).some((p) => [s.players[p], s.players[p]?.partner].some((z) => !!z && (z.deck.includes(id) || z.hand.includes(id) || z.burst === id)));
}

/** การ์ดสำหรับแสดงใน Log: หน้าที่จดไว้ถ้าตอนนี้ถูกปิด · ไม่มีที่จดไว้ (เช่น เพิ่งกลับเข้าห้อง) = undefined → การ์ดคว่ำ */
export function facedCard(s: GameState, id: string, faces: Faces | undefined): CardInstance | undefined {
  const c = s.cards[id];
  if (!c || !isMasked(s, id)) return c;
  const f = faces?.[id];
  return f && { ...c, ...f };
}
