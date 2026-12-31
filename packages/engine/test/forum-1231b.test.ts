// ผู้เล่นรายงาน 2026-12-31 (86.17.0): เมจิคของชาร์ลไม่ไปนอกมือเมื่อมีป่าหินหน้ายักษ์ · ดาร์คแมทเทอร์เลือกการ์ดในแทรชของเพื่อน
import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src';
import { zonesOf } from '../src/seats';

const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const DARIU = no('มุฉะดาริว');
const deck = Array<string>(40).fill(DARIU);
let seq = 0;
function add(s: GameState, player: PlayerId, name: string, cores = 0): string {
  const id = `f31b-${++seq}`;
  const ids = Array.from({ length: cores }, () => {
    const c = `f31b-core-${++seq}`;
    s.cores[c] = { id: c, owner: player, isSoul: false };
    return c;
  });
  s.cards[id] = { id, cardNo: no(name), owner: player, state: 'refresh', cores: ids, turnBp: 0, usedThisTurn: [], braves: [] };
  return id;
}
function act(s: GameState, a: Action): GameState {
  const r = applyAction(s, a, db);
  if (!r.ok) throw new Error(`${a.type}: ${r.error.code} ${r.error.message}`);
  return r.state;
}

describe('ชาร์ล: เมจิคที่ใช้ไปนอกมือโดยไม่ลงแทรช (Q5428)', () => {
  it.each([false, true])('ป่าหินหน้ายักษ์ของคู่แข่งบนสนาม = %s', (forest) => {
    let s = createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 12, firstPlayerSkipsAttackStep: false } }).state;
    const charl = add(s, 'p1', 'เซ็นโงคุฮิเมะ ชาร์ล', 1);
    s.players.p1.field.push(charl);
    if (forest) s.players.p2.field.push(add(s, 'p2', 'ป่าหินหน้ายักษ์'));
    const magic = add(s, 'p1', 'ดีว่าเมดเลย์');
    s.players.p1.trashCards.push(magic);
    s.queue = [{ controller: 'p1', sourceId: charl, subjectId: magic, steps: [{ do: 'showSubjectFromTrash' }], paidWithSoul: false, trashWhenDone: false }];
    s = act(s, { type: 'endMain', player: 'p1' });
    expect(s.players.p1.trashCards).not.toContain(magic);
    expect(s.players.p1.hand).toContain(magic);
    expect(s.shownCards ?? []).toContain(magic);
  });
});

describe('2VS2 ดาร์คแมทเทอร์: การ์ดในแทรชของเพื่อนกลับเด็คของเพื่อน', () => {
  it.each(['บนสุด', 'ใต้สุด'])('%s', (where) => {
    let s = createGame({ db, decks: { p1: deck, p2: deck }, partnerDecks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { firstPlayerSkipsAttackStep: false } }).state;
    const mine = add(s, 'p1', 'มุฉะดาริว');
    s.players.p1.trashCards.push(mine);
    const theirs = add(s, 'p1', 'มุฉะดาริว');
    s.cards[theirs]!.seat = 1;
    zonesOf(s, 'p1', 1).trashCards.push(theirs);
    s.queue = [{ controller: 'p1', sourceId: s.players.p1.hand[0]!, steps: [{ do: 'trashToDeckChosen', filter: {}, max: 6 }], paidWithSoul: false, trashWhenDone: false }];
    s = act(s, { type: 'endMain', player: 'p1' });
    expect(s.choice?.kind).toBe('multiCard');
    s = act(s, { type: 'choose', player: 'p1', pick: { cards: [mine, theirs] } });
    const c = s.choice;
    if (c?.kind !== 'option') throw new Error(`choice ${c?.kind}`);
    s = act(s, { type: 'choose', player: 'p1', pick: c.options.findIndex((o) => JSON.stringify(o).includes(where)) });
    for (const [seat, id] of [[0, mine], [1, theirs]] as const) {
      const d = zonesOf(s, 'p1', seat).deck;
      expect(where === 'บนสุด' ? d[0] : d[d.length - 1]).toBe(id);
      expect(zonesOf(s, 'p1', seat).trashCards).not.toContain(id);
    }
  });
});
