// เคสจาก Forum 2026-12-29 (86.16.7)
import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src';
import { cardGems, cardSymbolTotal, currentBp, fieldSymbols } from '../src/rules';

const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const DARIU = no('มุฉะดาริว');

function setup(): GameState {
  const deck = Array<string>(40).fill(DARIU);
  return createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 12, firstPlayerSkipsAttackStep: false } }).state;
}
let seq = 0;
function put(s: GameState, player: PlayerId, cardNo: string, cores: number): string {
  const id = `fd-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `fd-core-${++seq}`;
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

describe('Forum 2026-12-29', () => {
  it('[ชุดนักเรียน] โซเนีย-เอ-วาสป์ ถูกทำลายพร้อมผู้ป้องกันที่คงอยู่บนฟิลด์: วางคอร์บนตัวอื่น แล้วกลับขึ้นมือ (1587274147816538246)', () => {
    let s = setup();
    const sonia = put(s, 'p1', no('[ชุดนักเรียน] โซเนีย-เอ-วาสป์'), 1);
    const other = put(s, 'p1', 'BSC28-R022', 1);
    const mikane = put(s, 'p2', 'BS33-U046', 1);
    s = act(s, { type: 'endMain', player: 'p1' });
    // BP เท่ากัน = ถูกทำลายทั้งคู่
    s = structuredClone(s);
    s.cards[sonia]!.turnBp += currentBp(s, db, mikane) - currentBp(s, db, sonia);
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: sonia });
    for (let i = 0; i < 40 && s.battle; i++) {
      if (s.choice) {
        const c = s.choice as { kind: string; prompt?: string; options?: string[]; candidates?: string[] };
        const idx = (c.options ?? []).findIndex((o) => o.includes('วางคอร์จากวอยด์') || o.includes('คอร์ไลฟ์'));
        s = act(s, { type: 'choose', player: s.choice.player, pick: c.kind === 'card' ? (c.candidates!.includes(other) ? other : c.candidates![0]!) : idx >= 0 ? idx : null });
      } else if (s.battle.step === 'declareBlock') s = act(s, { type: 'declareBlock', player: 'p2', blockerId: mikane });
      else {
        const r = applyAction(s, { type: 'passFlash', player: 'p2' }, db);
        s = r.ok ? r.state : act(s, { type: 'passFlash', player: 'p1' });
      }
    }
    expect(s.players.p2.field).toContain(mikane);
    expect(s.log.filter((e) => e.type === 'destroyed').length).toBe(2);
    expect(s.cards[other]!.cores.length).toBe(2);
    expect(s.players.p1.hand).toContain(sonia);
  });

  for (const life of [1, 2]) {
    it(`ซาจิตโต้ RV ทำลายซีคฟรีดเพื่อส่งคอร์ไลฟ์: ไลฟ์ ${life} → ${life === 1 ? 'เป็น 0 ก่อน = แพ้' : 'เหลือ 1 แล้วซีคฟรีดเพิ่ม 2 = 3'} (1587246527951405140)`, () => {
      let s = setup();
      const sagitto = put(s, 'p1', no('เทพอัศวินมังกรแสง ซาจิตโต้-อพอลโลดราก้อน (REVIVAL)'), 6);
      const brave = put(s, 'p1', db.all().find((c) => c.type === 'brave' && !c.braveCondition?.imagine)!.cardNo, 0);
      s.players.p1.field = s.players.p1.field.filter((x) => x !== brave);
      s.cards[sagitto]!.braves.push(brave);
      const sieg = put(s, 'p2', no('จักรพรรดิมังกร ซีคฟรีด'), 6);
      s.cards[sieg]!.turnBp = 5000 - currentBp(s, db, sieg);
      s.players.p2.life = s.players.p2.life.slice(0, life);
      s = act(s, { type: 'endMain', player: 'p1' });
      s = act(s, { type: 'declareAttack', player: 'p1', attackerId: sagitto });
      for (let i = 0; i < 10 && s.choice && !s.winner; i++) {
        const c = s.choice as { kind: string; options?: string[]; candidates?: string[] };
        s = act(s, { type: 'choose', player: s.choice.player, pick: c.kind === 'card' ? sieg : c.kind === 'multiCard' ? { cards: [sieg] } : 0 } as Action);
      }
      expect(s.log.some((e) => e.type === 'destroyed' && e.cardId === sieg)).toBe(true);
      if (life === 1) expect(s.winner).toBe('p1');
      else {
        expect(s.winner).toBeFalsy();
        expect(s.players.p2.life.length).toBe(3);
        expect(s.players.p2.field).toContain(sieg);
      }
    });
  }

  it('เจ็มเป็น 0 ในเทิร์นนี้ รวมเจ็มที่ได้จากเอฟเฟกต์: เซ็นจู + เน็กซัส 2 ใบ (1587280254660255747)', () => {
    let s = setup();
    const senju = put(s, 'p1', no('ราชันดอกบัว เซ็นจู'), 4);
    const nexus = db.all().find((c) => c.type === 'nexus' && c.abilities.length === 0 && (c.symbols.red ?? 0) === 1) ?? db.all().find((c) => c.type === 'nexus' && (c.symbols.red ?? 0) === 1)!;
    put(s, 'p1', nexus.cardNo, 0);
    put(s, 'p1', nexus.cardNo, 0);
    s = act(s, { type: 'endMain', player: 'p1' });
    const total = cardSymbolTotal(s, db, senju);
    expect(total).toBeGreaterThanOrEqual(3);
    const blue = fieldSymbols(s, db, 'p1').blue ?? 0;
    s = structuredClone(s);
    s.symbolsZeroCards = [{ cardId: senju, turn: s.turn }];
    expect(cardSymbolTotal(s, db, senju)).toBe(0);
    expect(cardGems(s, db, senju)).toEqual({ gems: [], zeroed: true });
    expect(fieldSymbols(s, db, 'p1').blue ?? 0).toBe(blue - total);
  });
});
