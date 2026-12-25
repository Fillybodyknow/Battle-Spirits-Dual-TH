import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState, type Seat } from '../src';
import { useSeat, zonesOf } from '../src/seats';

/** Forum 1586066650363596993 (Team Battle): มือคู่แข่งเท่าเดิม แต่กรีด-ด็อก Lv3 ฟื้นสภาพได้ */
const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const DARIU = no('มุฉะดาริว');
const GREED = no('สิบสองจักรพรรดิเทพแห่งปีจอ กรีด-ด็อก');

function act(s: GameState, action: Action): GameState {
  const r = applyAction(s, action, db);
  if (!r.ok) throw new Error(`${action.type}: ${r.error.code} ${r.error.message}`);
  return r.state;
}

function setup() {
  const deck = Array<string>(40).fill(DARIU);
  const s = createGame({ db, decks: { p1: deck, p2: deck }, partnerDecks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { firstPlayerSkipsAttackStep: false } }).state;
  const put = (id: string, cardNo: string, cores: number) => {
    const cs = Array.from({ length: cores }, (_, i) => `${id}-c${i}`);
    for (const c of cs) s.cores[c] = { id: c, owner: 'p1', isSoul: false };
    s.cards[id] = { id, cardNo, owner: 'p1', state: 'refresh', cores: cs, turnBp: 0, usedThisTurn: [], braves: [] };
    s.players.p1.field.push(id);
    return id;
  };
  const greed = put('greed', GREED, 4);
  const atk = put('atk', DARIU, 1);
  s.cards[greed]!.state = 'exhausted';
  return { s, greed, atk };
}
const fired = (s: GameState) => s.log.filter((e) => e.type === 'abilityTriggered' && e.cardId === 'greed').length;
/** ผ่านแฟลชทุกที่นั่งจนจบการต่อสู้ · view = เครื่องที่เก็บ state ในมุมของที่นั่งนั้น */
function playAttack(view: { p1: Seat; p2: Seat }) {
  const { s: s0, greed, atk } = setup();
  let s = act(act(s0, { type: 'endMain', player: 'p1' }), { type: 'endMain', player: 'p1', seat: 1 });
  const look = (x: GameState) => {
    const c = structuredClone(x);
    useSeat(c, 'p1', view.p1);
    useSeat(c, 'p2', view.p2);
    return c;
  };
  s = act(look(s), { type: 'declareAttack', player: 'p1', attackerId: atk });
  for (let i = 0; i < 12 && s.battle?.flash; i++) {
    const p = s.battle.flash.priority;
    for (const seat of [0, 1] as Seat[]) if (s.battle?.flash?.priority === p) s = act(look(s), { type: 'passFlash', player: p, seat });
  }
  return { s, greed, look };
}

describe('กรีด-ด็อก Lv3 ในโหมด 2VS2', () => {
  for (const view of [{ p1: 0, p2: 0 }, { p1: 1, p2: 0 }, { p1: 0, p2: 1 }] as { p1: Seat; p2: Seat }[]) {
    it(`มือคู่แข่งเท่าเดิม = ไม่ทำงาน แม้ที่นั่งที่สองเป็นคนกด (มุมมอง ${view.p1}/${view.p2})`, () => {
      const { s, greed } = playAttack(view);
      expect(fired(s)).toBe(0);
      expect(s.cards[greed]!.state).toBe('exhausted');
    });
  }

  it('การ์ดหายจากมือของคู่แข่งคนไหนก็ได้ (ที่นั่ง 1 หรือ 2) = ทำงานครั้งเดียว', () => {
    for (const seat of [0, 1] as Seat[]) {
      const { s: s0, atk } = setup();
      let s = act(act(s0, { type: 'endMain', player: 'p1' }), { type: 'endMain', player: 'p1', seat: 1 });
      const before = zonesOf(s, 'p2', seat).hand.length;
      const foe = `foe${seat}`;
      s.cards[foe] = { id: foe, cardNo: DARIU, owner: 'p2', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [], ...(seat ? { seat } : {}) };
      s.players.p2.field.push(foe);
      s.queue.push({ sourceId: foe, controller: 'p2', steps: [{ do: 'discard', count: 1 }], source: 0, ...(seat ? { seat } : {}) } as unknown as GameState['queue'][number]);
      s = act(s, { type: 'declareAttack', player: 'p1', attackerId: atk });
      for (let i = 0; i < 4 && s.choice?.player === 'p2'; i++) {
        const c = s.choice as unknown as { kind: string; candidates?: string[] };
        s = act(s, { type: 'choose', player: 'p2', seat, pick: c.kind === 'multiCard' ? { cards: [c.candidates![0]!] } : c.candidates![0]! } as Action);
      }
      expect(zonesOf(s, 'p2', seat).hand.length, `seat ${seat}`).toBe(before - 1);
      expect(fired(s), `seat ${seat}`).toBe(1);
    }
  });
});
