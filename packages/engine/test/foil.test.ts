/** ฟอย (CardInstance.foil) = หน้าตาอย่างเดียว: ไม่เปลี่ยนผลการเล่น · ติดกับการ์ดจริงเสมอ · ผู้ที่ไม่เห็นหน้าการ์ดต้องไม่รู้ว่าเป็นฟอย */
import { describe, expect, it } from 'vitest';
import { CLONE_CARD_NO, expandDeck, expandFoilDeck, splitFoil, type DeckEntry, type Foil } from '@bs/cards';
import { actorOf, applyAction, createGame, legalActions, type Action, type GameState } from '../src';
import { knownAfter, redactState } from '../src/redact';
import { botView } from '../src/bot';
import { swapFoil } from '../src/ctx';
import { db, deckOf } from './bot-helpers';

/** การ์ดรหัสเดียวกันฟอยเหมือนกันทุกใบ: เช็กได้ว่าฟอยไม่สลับไปติดการ์ดอื่น */
const foilOf = (no: string): Foil | undefined => {
  const n = [...no].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 3;
  return n === 0 ? undefined : n === 1 ? 'white' : 'rainbow';
};
const token = (no: string) => (foilOf(no) ? `${no}~${foilOf(no) === 'white' ? 'w' : 'r'}` : no);
const bare = (s: GameState) => ({ ...s, cards: Object.fromEntries(Object.entries(s.cards).map(([id, { foil: _f, ...c }]) => [id, c])) });

describe('ฟอยระหว่างเกม', () => {
  it('expandFoilDeck: ลำดับเท่ากับ expandDeck · แยกป้ายกลับได้', () => {
    const e: DeckEntry[] = [{ cardNo: 'A', count: 3, foils: [null, 'rainbow', 'white'] }, { cardNo: 'B', count: 2 }];
    expect(expandFoilDeck(e)).toEqual(['A', 'A~r', 'A~w', 'B', 'B']);
    expect(expandFoilDeck(e).map((x) => splitFoil(x).cardNo)).toEqual(expandDeck(e));
    expect(expandFoilDeck(e).map((x) => splitFoil(x).foil)).toEqual([undefined, 'rainbow', 'white', undefined, undefined]);
  });

  it('swapFoil', () => {
    const a = { foil: 'white' } as never as GameState['cards'][string];
    const b = {} as never as GameState['cards'][string];
    swapFoil(a, b);
    expect([a, b]).toEqual([{}, { foil: 'white' }]);
  });

  // BS10 = Bunshin · BS26 = สลับจากมือ · BS30 = Advent
  for (const [set, seed] of [['sd01', 3], ['BS10', 5], ['BS26', 7], ['BS30', 9], ['BS30', 12]] as const) {
    it(`${set}/${seed}: ผลเหมือนเด็คไม่มีฟอยทุก action · ฟอยติดการ์ดจริง · ไม่หลุดไปให้คนที่มองไม่เห็น`, { timeout: 60000 }, () => {
      const list = deckOf(set);
      const start = (f: (no: string) => string) => createGame({ db, decks: { p1: list.map(f), p2: list.map(f) }, seed, firstPlayer: 'p1' }).state;
      let s = start(token);
      let plain = start((x) => x);
      let known: string[] = [];
      let x = seed * 9301 + 49297;
      const rnd = () => ((x = (x * 1103515245 + 12345) >>> 0) / 2 ** 32);
      let foils = 0;
      for (let n = 0; n < 220 && !s.winner; n++) {
        const who = actorOf(s)!;
        const acts = legalActions(s, db, who);
        let r: ReturnType<typeof applyAction> | null = null;
        let a: Action | null = null;
        while (acts.length && !r?.ok) {
          a = acts.splice(Math.floor(rnd() * acts.length), 1)[0]!;
          r = applyAction(s, a, db);
        }
        if (!r?.ok) break;
        const q = applyAction(plain, a!, db);
        if (!q.ok) throw new Error('เด็คไม่มีฟอยเล่นท่าเดียวกันไม่ได้');
        known = knownAfter(s, known, r.state, r.events, 'p2');
        s = r.state;
        plain = q.state;
        expect(q.events).toEqual(r.events);
        for (const c of Object.values(s.cards)) if (c.foil !== foilOf(c.realCardNo ?? c.cardNo) && c.cardNo !== 'SMP-BUNSHIN') throw new Error(`ฟอยผิดใบ ${c.cardNo} หลัง ${a!.type}`);
        for (const v of [redactState(s, db, 'p2', known), redactState(s, db, null, []), botView(s, 'p2')])
          for (const c of Object.values(v.cards)) {
            if (c.foil) foils++;
            // ร่างแยกของเราเอง = เห็นการ์ดจริงได้ (มี realCardNo)
            if (c.foil && c.cardNo === CLONE_CARD_NO && !c.realCardNo) throw new Error('ฟอยของการ์ดที่ปิดอยู่หลุด');
          }
      }
      expect(bare(s)).toEqual(bare(plain));
      expect(foils).toBeGreaterThan(0);
    });
  }
});
