import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState } from '@bs/engine';
import { autoCores } from './store';

const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;

function act(s: GameState, action: Action): GameState {
  const r = applyAction(s, action, db);
  if (!r.ok) throw new Error(`${action.type}: ${r.error.code} ${r.error.message}`);
  return r.state;
}

describe('ปุ่ม Lv ในแผงอัญเชิญ (autoCores)', () => {
  it('On Stage: นับคอร์บนสปิริตที่รอกลับใต้เด็คต่อจาก Reserve (ผู้เล่นรายงาน 86.7.3 · Q862)', () => {
    const filler = no('มุฉะดาริว');
    let s = createGame({
      db,
      decks: { p1: Array<string>(40).fill(filler), p2: Array<string>(40).fill(filler) },
      seed: 1,
      firstPlayer: 'p1',
      shuffleDecks: false,
      config: { initialReserve: 4, firstPlayerSkipsAttackStep: false },
    }).state;
    s = structuredClone(s);
    const kasane = 'ac-kasane';
    const cores = ['ac-c1', 'ac-c2', 'ac-c3'];
    for (const id of cores) s.cores[id] = { id, owner: 'p1', isSoul: false };
    s.cards[kasane] = { id: kasane, cardNo: no('คาซาเนะ'), owner: 'p1', state: 'refresh', cores: [...cores], turnBp: 0, usedThisTurn: [], braves: [] };
    s.players.p1.field.push(kasane);
    const stage = 'ac-stage';
    s.cards[stage] = { id: stage, cardNo: no('[แมวน้อยจอมซน] คาซาเนะ'), owner: 'p1', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s.players.p1.hand.push(stage);
    s = act(s, { type: 'endMain', player: 'p1' });
    const source = db.get(s.cards[kasane]!.cardNo).abilities.find((a) => a.kind === 'onStage')!.source;
    s = act(s, { type: 'onStage', player: 'p1', cardId: kasane, source });
    s = act(s, { type: 'choose', player: 'p1', pick: stage });
    expect(s.choice?.kind).toBe('placeCores');
    const reserve = s.players.p1.reserve.length;
    const picked = autoCores(s, 'p1', reserve + 3);
    expect(picked.length).toBe(reserve + 3);
    expect(picked.slice(reserve).sort()).toEqual([...cores].sort());
  });
});
