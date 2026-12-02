import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import { applyAction, createGame } from '../src';

/**
 * Evolution = เอฟเฟกต์ของสปิริต: สปิริตที่ถูกดึงคอร์จนสูญสลาย = "สูญสลายโดยเอฟเฟกต์ของสปิริต/อัลติเมท"
 * (รายงานผู้เล่น 83.0.0: มูนโบว์ ดรากูน ถูกดึงคอร์ด้วย Evolution แล้วไม่จั่ว)
 */
const db = loadAllCards();
const no = (n: string) => db.all().find((c) => c.name === n)!.cardNo;
const DARIU = no('มุฉะดาริว');

describe('สูญสลายด้วย Evolution', () => {
  it('มูนโบว์ ดรากูน ถูกดึงคอร์เม็ดเดียวด้วย Evolution ของดราก้อนเฮด = สูญสลาย แล้วจั่ว 1 ใบ', () => {
    const deck = Array<string>(40).fill(DARIU);
    const s = createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p1', shuffleDecks: false }).state;
    s.phase = 'main';
    const put = (id: string, cardNo: string, cores: string[]) => {
      for (const c of cores) s.cores[c] = { id: c, owner: 'p1', isSoul: false };
      s.cards[id] = { id, cardNo, owner: 'p1', state: 'refresh', cores, turnBp: 0, usedThisTurn: [], braves: [] };
      s.players.p1.field.push(id);
    };
    put('E', no('ดราก้อนเฮด'), ['e1']);
    put('M', no('มูนโบว์ ดรากูน'), ['m1']);
    const hand = s.players.p1.hand.length;
    const r = applyAction(s, { type: 'evolve', player: 'p1', cardId: 'E', cores: ['m1'] }, db);
    if (!r.ok) throw new Error(r.error.message);
    let x = r.state;
    while (x.choice?.kind === 'order') {
      const rr = applyAction(x, { type: 'choose', player: 'p1', pick: 0 }, db);
      if (!rr.ok) throw new Error(rr.error.message);
      x = rr.state;
    }
    expect(x.players.p1.field).not.toContain('M');
    expect(x.players.p1.hand.length).toBe(hand + 1);
  });
});
