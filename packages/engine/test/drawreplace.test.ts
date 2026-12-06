/**
 * "แทนการจั่ว" = ดรอว์สเต็ปนั้นไม่จั่วเลย รวมจั่วเพิ่มจากเอฟเฟกต์อื่น
 * (รายงานผู้เล่น 86.6.2: เครื่องตรวจจับดาบกระบี่แห่งอสรพิษคู่ "แทนการจั่ว" แล้วยังจั่ว +2 ของ No.3 ร็อคแฮนด์ได้)
 */
import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState } from '../src';

const db = loadAllCards();
const no = (n: string) => db.all().find((c) => c.name === n)!.cardNo;
const DARIU = no('มุฉะดาริว');
const CURSED = db.all().find((c) => c.type === 'spirit' && c.family.includes('มารต้องสาป'))!.cardNo;
const PURPLE = db.all().find((c) => c.type === 'spirit' && c.colors.includes('purple'))!.cardNo;
let seq = 0;
function card(s: GameState, cardNo: string, zone: 'field' | 'hand' | 'trashCards', cores = 0): string {
  const id = `dr-${++seq}`;
  const cs = Array.from({ length: cores }, () => {
    const c = `dr-c${++seq}`;
    s.cores[c] = { id: c, owner: 'p2', isSoul: false };
    return c;
  });
  s.cards[id] = { id, cardNo, owner: 'p2', state: 'refresh', cores: cs, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players.p2[zone].push(id);
  return id;
}

describe('แทนการจั่ว + จั่วเพิ่ม', () => {
  for (const nexusFirst of [true, false]) {
    it(`เครื่องตรวจจับดาบกระบี่แห่งอสรพิษคู่ "แทนการจั่ว" + ร็อคแฮนด์ (${nexusFirst ? 'แทนการจั่วก่อน = ร็อคแฮนด์ไม่ให้ใช้' : 'ร็อคแฮนด์ก่อน = จั่วเพิ่มถูกแทนไปด้วย'}): ไม่จั่วเลย`, () => {
      let s = createGame({ db, decks: { p1: Array(40).fill(DARIU), p2: Array(40).fill(DARIU) }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { firstPlayerSkipsAttackStep: true } }).state;
      card(s, no('No.3 ร็อคแฮนด์'), 'field', 1);
      card(s, no('เครื่องตรวจจับดาบกระบี่แห่งอสรพิษคู่'), 'field', 1);
      card(s, CURSED, 'hand');
      const back = card(s, PURPLE, 'trashCards');
      const act = (a: Action) => {
        const r = applyAction(s, a, db);
        if (!r.ok) throw new Error(r.error.message);
        s = r.state;
      };
      act({ type: 'endMain', player: 'p1' });
      const deck = s.players.p2.deck.length;
      let rockOffered = false;
      for (let i = 0; i < 10 && s.choice; i++) {
        const c = s.choice;
        if (c.kind === 'order') {
          const k = s.queue.findIndex((q) => db.get(s.cards[q.sourceId]!.cardNo).name === (nexusFirst ? 'เครื่องตรวจจับดาบกระบี่แห่งอสรพิษคู่' : 'No.3 ร็อคแฮนด์'));
          act({ type: 'choose', player: c.player, pick: Math.max(0, k) });
        } else if (c.kind === 'option') {
          if (c.options.some((o) => o.startsWith('ทิ้งสปิริต'))) rockOffered = true;
          act({ type: 'choose', player: c.player, pick: 0 });
        } else act({ type: 'choose', player: c.player, pick: (c as { candidates: string[] }).candidates[0]! } as Action);
      }
      expect(s.players.p2.hand).toContain(back);
      expect(s.players.p2.deck.length).toBe(deck); // ไม่จั่วเลย
      expect(rockOffered).toBe(!nexusFirst);
    });
  }
});
