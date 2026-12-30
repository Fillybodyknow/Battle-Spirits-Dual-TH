import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState } from '@bs/engine';
import { responseOptions } from './store';

const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const DARIU = no('มุฉะดาริว');

function act(s: GameState, action: Action): GameState {
  const r = applyAction(s, action, db);
  if (!r.ok) throw new Error(`${action.type}: ${r.error.code} ${r.error.message}`);
  return r.state;
}

describe('คู่แข่งใช้การ์ดในมือไม่ได้ (สุดยอด-เทพมารวายุ · ผู้เล่นรายงาน 86.16.7)', () => {
  it('เมจิค [Flash] ในมือใช้ไม่ได้ แต่ใบที่วางนอกมือยังใช้ได้ (หน้าเว็บต้องไม่กดผ่านให้)', () => {
    let s = structuredClone(
      createGame({ db, decks: { p1: Array<string>(40).fill(DARIU), p2: Array<string>(40).fill(DARIU) }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 12, firstPlayerSkipsAttackStep: false } }).state,
    );
    s.cores['hb-c'] = { id: 'hb-c', owner: 'p1', isSoul: false };
    s.cards['hb-atk'] = { id: 'hb-atk', cardNo: DARIU, owner: 'p1', state: 'refresh', cores: ['hb-c'], turnBp: 0, usedThisTurn: [], braves: [] };
    s.players.p1.field.push('hb-atk');
    for (const id of ['hb-hand', 'hb-shown']) {
      s.cards[id] = { id, cardNo: no('เบิร์สวอลล์'), owner: 'p2', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
      s.players.p2.hand.push(id);
    }
    s.shownCards = ['hb-shown'];
    s = act(act(s, { type: 'endMain', player: 'p1' }), { type: 'declareAttack', player: 'p1', attackerId: 'hb-atk' });
    expect(responseOptions(s, 'p2').magic.sort()).toEqual(['hb-hand', 'hb-shown']);
    const banned = structuredClone(s);
    banned.battle!.noHandFlash = 'p2';
    banned.battle!.noHandAll = 'p2';
    expect(responseOptions(banned, 'p2').magic).toEqual(['hb-shown']);
    const pay = banned.players.p2.reserve.slice(0, 4);
    expect(applyAction(banned, { type: 'useMagic', player: 'p2', cardId: 'hb-hand', timing: 'flash', payment: pay } as Action, db).ok).toBe(false);
    expect(applyAction(banned, { type: 'useMagic', player: 'p2', cardId: 'hb-shown', timing: 'flash', payment: pay } as Action, db).ok).toBe(true);
  });
});
