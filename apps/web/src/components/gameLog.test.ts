import { describe, expect, it } from 'vitest';
import type { GameState } from '@bs/engine';
import { db } from '../store';
import { buildRows } from './GameLog';

describe('Log แบบบัตร', () => {
  it('Accel: มีบัตรของตัวเอง และการ์ดที่เปิดจากเด็คอยู่ในบัตรนั้น', () => {
    const no = db.all().find((c) => c.effects.some((e) => /Accel/.test((e as { keyword?: string }).keyword ?? '')))!.cardNo;
    const card = (id: string) => ({ id, cardNo: no, owner: 'p1' });
    const state = {
      cards: { a: card('a'), b: card('b'), c: card('c') },
      log: [
        { type: 'accelUsed', player: 'p1', cardId: 'a', paid: 2 },
        { type: 'effectResolving', player: 'p1', cardId: 'a', source: 0 },
        { type: 'cardsRevealed', player: 'p1', cardIds: ['b', 'c'] },
        { type: 'cardToHand', player: 'p1', cardId: 'b' },
      ],
    } as unknown as GameState;
    const rows = buildRows(state, () => true, false);
    expect(rows).toHaveLength(1);
    const row = rows[0]!;
    if (row.kind !== 'card') throw new Error('ต้องเป็นบัตร');
    expect(row.cardId).toBe('a');
    expect(row.items.map((i) => i.cards)).toEqual([[], ['b', 'c'], ['b']]);
  });

  it('ภาษีโจมตี (แคพิทัลแคพิทัล): บัตรโจมตีบอกคอร์ที่ส่งลงแทรชและการ์ดต้นเหตุ', () => {
    const no = db.all()[0]!.cardNo;
    const state = {
      cards: { atk: { id: 'atk', cardNo: no, owner: 'p2' }, nex: { id: 'nex', cardNo: no, owner: 'p1' } },
      log: [
        { type: 'staticApplied', player: 'p1', cardId: 'nex', source: 1 },
        { type: 'coresMoved', player: 'p2', count: 2 },
        { type: 'attackDeclared', attackerId: 'atk' },
        { type: 'coresMoved', player: 'p2', count: 1 },
        { type: 'attackDeclared', attackerId: 'atk' },
      ],
    } as unknown as GameState;
    const rows = buildRows(state, () => true, false).filter((r) => r.kind === 'card');
    // แถวใหม่สุดอาจอยู่ก่อนหรือหลัง: มีภาษีแค่บัตรเดียว
    const items = rows.flatMap((r) => (r.kind === 'card' ? r.items : []));
    expect(rows).toHaveLength(2);
    expect(items.map((i) => i.cards)).toEqual([['nex']]);
    expect(items[0]!.label).toContain('2');
  });
});
