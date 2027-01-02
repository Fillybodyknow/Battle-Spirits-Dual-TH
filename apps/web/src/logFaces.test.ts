import { CLONE_CARD_NO } from '@bs/cards';
import type { GameEvent, GameState } from '@bs/engine';
import { expect, it } from 'vitest';
import { buildRows } from './components/GameLog';
import { facedCard, facesIn, keepFaces, stampFaces } from './logFaces';
import { db } from './store';

const no = db.all().find((c) => c.cardNo !== CLONE_CARD_NO)!.cardNo;
const state = (cards: Record<string, string>, zones: { deck?: string[]; hand?: string[]; field?: string[] } = {}) => {
  const z = { deck: [], hand: [], field: [], burst: null, ...zones };
  return { cards: Object.fromEntries(Object.entries(cards).map(([id, cardNo]) => [id, { id, cardNo, owner: 'p2' }])), players: { p1: { deck: [], hand: [], field: [], burst: null }, p2: z }, log: [] } as unknown as GameState;
};

it('การ์ดที่เปิดแล้วกลับเข้าเด็ค: Log ยังแสดงหน้าการ์ดที่เปิด ไม่ใช่ "ร่างแยก"', () => {
  const shown = state({ a: no, b: no, src: no }, { deck: ['a', 'b'] });
  const log = stampFaces([{ type: 'effectResolving', player: 'p2', cardId: 'src', source: 0 }, { type: 'cardsRevealed', player: 'p2', cardIds: ['a', 'b'] }] as GameEvent[], shown, shown);
  const now = { ...state({ a: CLONE_CARD_NO, b: CLONE_CARD_NO, src: no }, { deck: ['a', 'b'] }), log };
  const row = buildRows(now, () => true, false)[0]!;
  if (row.kind !== 'card') throw new Error('ต้องเป็นบัตร');
  expect(row.items[0]!.cards).toEqual(['a', 'b']);
  expect(facedCard(now, 'a', row.faces)!.cardNo).toBe(no);
  // ต่อกลับมา (เซิร์ฟเวอร์ส่ง Log ใหม่ทั้งหมด): เกมเดิม = ยังจำได้ · เกมใหม่ = ไม่เอาของเก่ามา
  const fresh = log.map((e) => { const { faces: _, ...rest } = e as GameEvent & { faces?: unknown }; return rest as GameEvent; });
  expect(keepFaces(log, fresh)).toEqual(log);
  expect(keepFaces(log, [{ type: 'flashPassed', player: 'p1' } as GameEvent, fresh[1]!])).not.toEqual(log);
});

it('ใบที่ไม่เคยเห็น = ไม่มีหน้าให้แสดง (การ์ดคว่ำ) · ร่างแยกบนสนาม = ร่างแยกตามเดิม', () => {
  const s = state({ a: CLONE_CARD_NO, c: CLONE_CARD_NO }, { deck: ['a'], field: ['c'] });
  expect(facesIn(['a', 'c'], s)).toEqual({});
  expect(facedCard(s, 'a', undefined)).toBeUndefined();
  expect(facedCard(s, 'c', { c: { cardNo: no } })!.cardNo).toBe(CLONE_CARD_NO);
});
