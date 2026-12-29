// เคสจาก Forum 2026-12-29 (86.16.7 · หลังอัปเดต)
import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src';
import type { QueuedEffect } from '../src/types';

const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const DARIU = no('มุฉะดาริว');
const SONIA = no('[ชุดนักเรียน] โซเนีย-เอ-วาสป์');

function setup(): GameState {
  const deck = Array<string>(40).fill(DARIU);
  return createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 12, firstPlayerSkipsAttackStep: false } }).state;
}
let seq = 0;
function put(s: GameState, player: PlayerId, cardNo: string, cores: number): string {
  const id = `fe-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `fe-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: false };
    return coreId;
  });
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function act(s: GameState, action: Action): GameState {
  const r = applyAction(s, action, db);
  if (!r.ok) throw new Error(`${action.type}: ${r.error.code} ${r.error.message}`);
  return r.state;
}

describe('โซเนีย-เอ-วาสป์ สูญสลายขณะมีเอฟเฟกต์อื่นรอคิว (1587361769536618568)', () => {
  // เจ้าของเทิร์น (p1) มีเอฟเฟกต์ถอดคอร์ 2 อันรอทำพร้อมกัน: อันแรกทำให้โซเนียสูญสลาย แล้วเลือกให้อันที่สองทำก่อนเอฟเฟกต์ของโซเนีย
  for (const otherFirst of [true, false]) {
    it(`ทำเอฟเฟกต์${otherFirst ? 'ที่รอคิว' : 'ของโซเนีย'}ก่อน = โซเนียกลับขึ้นมือได้`, () => {
      let s = setup();
      const src = put(s, 'p1', DARIU, 1);
      const src2 = put(s, 'p1', DARIU, 1);
      const sonia = put(s, 'p2', SONIA, 1);
      const other = put(s, 'p2', SONIA, 2);
      const q = (sourceId: string): QueuedEffect => ({
        controller: 'p1',
        sourceId,
        source: 0,
        batch: 9001,
        steps: [{ do: 'removeOpponentCores', count: 1 }],
      }) as unknown as QueuedEffect;
      s = structuredClone(s);
      s.queue = [q(src), q(src2)];
      s.choice = null;
      // action ที่ไม่มีผลอื่น: ให้ engine เดินคิวต่อ
      s = act(s, { type: 'endMain', player: 'p1' });
      let asked = 0;
      const seen: string[] = [];
      for (let i = 0; i < 20 && s.choice; i++) {
        const c = s.choice as { kind: string; player: PlayerId; options?: string[]; candidates?: string[]; effects?: { sourceId: string }[]; cardIds?: string[] };
        seen.push(`${c.player}:${c.kind}`);
        let pick: unknown = 0;
        if (c.kind === 'order') {
          const at = c.effects!.findIndex((e) => (e.sourceId === sonia) !== otherFirst);
          pick = at >= 0 ? at : 0;
        } else if (c.options?.some((o) => o.includes('กลับขึ้นมือ'))) {
          asked++;
          pick = c.options.findIndex((o) => o.includes('กลับขึ้นมือ'));
        } else if (c.candidates) pick = c.candidates.includes(sonia) && c.player === 'p1' ? sonia : c.candidates.includes(other) ? other : c.candidates[0]!;
        s = act(s, { type: 'choose', player: c.player, pick } as Action);
      }
      expect(asked, seen.join(' ')).toBe(1);
      expect(s.players.p2.hand, seen.join(' ')).toContain(sonia);
      expect(s.players.p2.trashCards).not.toContain(sonia);
      expect(s.queue.some((x) => (x as { apart?: string[] }).apart?.length)).toBe(false);
    });
  }
});
