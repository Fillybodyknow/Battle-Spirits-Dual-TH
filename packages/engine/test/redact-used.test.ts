import { CLONE_CARD_NO } from '@bs/cards';
import { expect, it } from 'vitest';
import { actorOf, applyAction, createGame, legalActions, opponentOf, type GameState } from '../src';
import { knownAfter, redactState } from '../src/redact';
import { db, deckOf } from './bot-helpers';

/** การ์ดที่ใช้จากมือโดยยังอยู่ในมือ (Accel ฯลฯ) ต้องเห็นหน้าได้ทันที ไม่งั้นคู่แข่งเห็นเป็นการ์ดคว่ำ "ร่างแยก" (ผู้เล่นรายงาน 2027-01-01) */
it('คู่แข่งเห็นหน้าการ์ดที่ใช้จากมือ · การ์ดอื่นในมือยังปิดอยู่', { timeout: 60000 }, () => {
  let used = 0;
  let hidden = 0;
  for (let seed = 1; seed <= 14; seed++) {
    let x = seed * 9301 + 49297;
    const rnd = () => ((x = (x * 1103515245 + 12345) >>> 0) / 2 ** 32);
    let s: GameState = createGame({ db, decks: { p1: deckOf('BS28'), p2: deckOf('BS28') }, seed, firstPlayer: 'p1' }).state;
    const known = { p1: [] as string[], p2: [] as string[] };
    for (let n = 0; n < 200 && !s.winner; n++) {
      const acts = legalActions(s, db, actorOf(s)!);
      // ใช้ Accel ทุกครั้งที่ทำได้
      acts.sort((a, b) => Number(b.type === 'accel') - Number(a.type === 'accel') || rnd() - 0.5);
      let r: ReturnType<typeof applyAction> | undefined;
      for (const a of acts) if ((r = applyAction(s, a, db)).ok) break;
      if (!r?.ok) break;
      for (const v of ['p1', 'p2'] as const) {
        known[v] = knownAfter(s, known[v], r.state, r.events, v);
        const view = redactState(r.state, db, v, known[v]);
        for (const e of r.events) {
          if (e.type !== 'accelUsed' && e.type !== 'effectResolving') continue;
          if (r.state.cards[e.cardId]!.cardNo === CLONE_CARD_NO) continue;
          const opp = opponentOf(v);
          if (r.state.players[opp].hand.includes(e.cardId)) used++;
          if (!r.state.players[opp].deck.includes(e.cardId)) expect(view.cards[e.cardId]!.cardNo).toBe(r.state.cards[e.cardId]!.cardNo);
        }
        hidden += r.state.players[opponentOf(v)].hand.filter((id) => view.cards[id]!.cardNo === CLONE_CARD_NO).length;
      }
      s = r.state;
    }
  }
  expect(used).toBeGreaterThan(0);
  expect(hidden).toBeGreaterThan(0);
});
