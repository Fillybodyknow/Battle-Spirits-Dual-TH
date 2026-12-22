// เคสจาก Forum 2026-12-22 (86.13.4)
import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src';
import { braveFits } from '../src/rules';

const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const DARIU = no('มุฉะดาริว');

function setup(): GameState {
  const deck = Array<string>(40).fill(DARIU);
  return createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 12, firstPlayerSkipsAttackStep: false } }).state;
}
let seq = 0;
function put(s: GameState, player: PlayerId, cardNo: string, cores: number, soul = 0): string {
  const id = `tg-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, (_, i) => {
    const coreId = `tg-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: i < soul };
    return coreId;
  });
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function card(s: GameState, player: PlayerId, cardNo: string): string {
  const id = `tg-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].hand.push(id);
  return id;
}
function act(s: GameState, action: Action): GameState {
  const r = applyAction(s, action, db);
  if (!r.ok) throw new Error(`${action.type}: ${r.error.code} ${r.error.message}`);
  let next = r.state;
  while (next.choice?.kind === 'order') next = act(next, { type: 'choose', player: next.choice.player, pick: 0 });
  return next;
}

describe('Forum 2026-12-22', () => {
  it('ราเควล Lv3: เคปเพนตันที่แพ้การเทียบ BP แล้วเลือก "ให้ถูกทำลาย" = ถูกทำลาย (ราเควลกันแค่เอฟเฟกต์)', () => {
    let s = setup();
    expect(s.phase).toBe('main');
    const me = s.turnPlayer;
    const opp: PlayerId = me === 'p1' ? 'p2' : 'p1';
    const atk = put(s, me, no('มุฉะดาริว'), 3);
    put(s, opp, no('[เทศกาลเพนตัน] ราเควล'), 3, 1); // Lv3 + โซลคอร์
    const kep = put(s, opp, no('เคปเพนตันฝึกหัดเวทมนตร์'), 1); // BP 1000
    card(s, opp, no('[เทศกาลเพนตัน] ราเควล')); // การ์ดสีเหลืองในมือ (มีให้ทิ้ง)
    s = act(s, { type: 'endMain', player: me });
    s = act(s, { type: 'declareAttack', player: me, attackerId: atk });
    let guard = 0;
    let declined = false;
    while (!s.winner && guard++ < 30) {
      const c = s.choice as { kind: string; player: PlayerId; options?: string[] } | null;
      if (c?.kind === 'option') {
        const i = c.options!.findIndex((o) => o.includes('ถูกทำลาย'));
        if (i >= 0) declined = true;
        s = act(s, { type: 'choose', player: c.player, pick: i >= 0 ? i : c.options!.length - 1 });
        continue;
      }
      if (c) break;
      if (s.battle?.step === 'declareBlock') {
        s = act(s, { type: 'declareBlock', player: opp, blockerId: kep } as Action);
        continue;
      }
      if (s.battle?.flash) {
        s = act(s, { type: 'passFlash', player: s.battle.flash.priority } as Action);
        continue;
      }
      break;
    }
    expect(declined).toBe(true);
    expect(s.players[opp].field).not.toContain(kep);
  });

  it('กิเลน รีน: รวมร่างกับเบรฟได้โดยไม่สนเงื่อนไขรวมร่าง', () => {
    const s = setup();
    for (const name of ['สัตว์ดวงดาวกิเลน รีน', 'สัตว์ดวงดาวกิเลน รีน (REVIVAL)']) {
      const rin = put(s, s.turnPlayer, no(name), 1);
      const bad = db.all().filter((c) => c.type === 'brave' && !c.braveCondition?.imagine && !braveFits(c, { ...db.get(DARIU), cost: 2, family: [] }));
      expect(bad.length).toBeGreaterThan(0);
      for (const b of bad.slice(0, 20)) expect(braveFits(b, db.get(s.cards[rin]!.cardNo), { state: s, db, hostId: rin }), `${name} + ${b.name}`).toBe(true);
    }
  });
});
