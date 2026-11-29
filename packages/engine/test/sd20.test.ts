import { describe, expect, it } from 'vitest';
import { loadAllCards, loadSD20Cards } from '@bs/cards';
import type { Step } from '@bs/cards';
import { applyAction, createGame, currentBp, payableCost, type Action, type GameState, type PlayerId } from '../src';

const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const DARIU = no('มุฉะดาริว'); // สีแดง คอสต์ 1 BP 3000 (Core 1/3/5) ไม่มีเอฟเฟกต์

function setup(): GameState {
  const deck = Array<string>(40).fill(DARIU);
  return createGame({
    db,
    decks: { p1: deck, p2: deck },
    seed: 1,
    firstPlayer: 'p1',
    shuffleDecks: false,
    config: { initialReserve: 12, firstPlayerSkipsAttackStep: false },
  }).state;
}

let seq = 0;
function put(s: GameState, player: PlayerId, cardNo: string, cores: number): string {
  const id = `t20-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `t20-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: false };
    return coreId;
  });
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function card(s: GameState, player: PlayerId, cardNo: string, zone: 'hand' | 'trashCards'): string {
  const id = `t20-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player][zone].push(id);
  return id;
}
/** เบรฟร่วมร่างกับ host */
function brave(s: GameState, host: string, cardNo: string): string {
  const id = `t20-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: s.cards[host]!.owner, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.cards[host]!.braves.push(id);
  return id;
}
/** การ์ดใบบนสุดเด็คของ player */
function top(s: GameState, player: PlayerId, cardNo: string): string {
  const id = card(s, player, cardNo, 'hand');
  s.players[player].hand.pop();
  s.players[player].deck.unshift(id);
  return id;
}
function act(s: GameState, action: Action): GameState {
  const r = applyAction(s, action, db);
  if (!r.ok) throw new Error(`${action.type}: ${r.error.code} ${r.error.message}`);
  let next = r.state;
  while (next.choice?.kind === 'order') next = act(next, { type: 'choose', player: next.choice.player, pick: 0 });
  return next;
}
const choose = (s: GameState, pick: Extract<Action, { type: 'choose' }>['pick']) => act(s, { type: 'choose', player: s.choice!.player, pick });
/** จ่ายคอสต์ที่ถามด้วยคอร์ในรีเสิร์ฟ */
const pay = (s: GameState) => {
  const c = s.choice!;
  const cost = c.kind === 'payCost' ? c.cost : 0;
  return choose(s, { pay: s.players[c.player].reserve.slice(0, cost) });
};
/** ตัวเลือกที่ข้อความขึ้นต้นด้วย prefix */
const option = (s: GameState, prefix: string) => {
  const c = s.choice!;
  if (c.kind !== 'option') throw new Error(`ไม่ใช่ตัวเลือก: ${c.kind} ${c.prompt}`);
  const i = c.options.findIndex((o) => o.startsWith(prefix));
  if (i < 0) throw new Error(`ไม่มีตัวเลือก "${prefix}": ${c.options.join(' | ')}`);
  return choose(s, i);
};
/** ตอบตัวเลือกที่ค้างด้วยตัวแรก (การ์ด = prefer ถ้ามี) */
function settle(s: GameState, prefer: string[] = []): GameState {
  for (let i = 0; i < 20 && s.choice; i++) {
    const c = s.choice;
    if (c.kind === 'card') s = choose(s, c.candidates.find((x) => prefer.includes(x)) ?? c.candidates[0]!);
    else if (c.kind === 'arrange') s = choose(s, { order: c.cardIds } as never);
    else if (c.kind === 'placeCores') s = choose(s, { pay: s.players[c.player].reserve.slice(0, 1) } as never);
    else if (c.kind === 'payCost') s = pay(s);
    else if (c.kind === 'multiSummon') s = choose(s, { summons: [{ cardId: c.candidates.find((x) => prefer.includes(x)) ?? c.candidates[0]!, cores: s.players[c.player].reserve.slice(0, 1) }] } as never);
    else s = choose(s, 0);
  }
  return s;
}
const toAttack = (s: GameState) => act(s, { type: 'endMain', player: 'p1' });
const attack = (s: GameState, attackerId: string) => act(s, { type: 'declareAttack', player: 'p1', attackerId });
/** โจมตี แล้วเลือกให้เอฟเฟกต์ที่ตรง first ทำงานก่อน (ที่เหลือตามลำดับ) */
function attackFirst(s: GameState, attackerId: string, first: (e: { sourceId: string; source: number | null }) => boolean): GameState {
  const r = applyAction(s, { type: 'declareAttack', player: 'p1', attackerId }, db);
  if (!r.ok) throw new Error(r.error.message);
  let x = r.state;
  if (x.choice?.kind === 'order') {
    const i = x.choice.effects.findIndex(first);
    x = act(x, { type: 'choose', player: x.choice.player, pick: Math.max(0, i) });
  }
  return x;
}
describe('SD20 (Starter Deck อัลติเมท โอดิน)', () => {
  it('การ์ดทุกใบผูกสคริปต์ได้ และทุกบรรทัดมีสคริปต์', () => {
    const cards = loadSD20Cards().all();
    expect(cards.length).toBe(17);
    for (const c of cards) {
      const covered = new Set(c.abilities.map((a) => a.source));
      c.effects.forEach((_, i) => expect(covered.has(i), `${c.name} บรรทัด ${i + 1}`).toBe(true));
    }
  });

  /** เทิร์นของ p2 (คู่แข่งของ p1) ในเมนสเต็ป: เอฟเฟกต์ของ p2 จาก sourceId ทำงานตอนเข้าแอทแท็คสเต็ป */
  const p2Effect = (s: GameState, sourceId: string, steps: Step[]) => {
    s.turnPlayer = 'p2';
    s.phase = 'main';
    s.queue = [{ controller: 'p2', sourceId, steps, paidWithSoul: false, trashWhenDone: false }];
    return settle(act(s, { type: 'endMain', player: 'p2' }));
  };

  it('กองบัญชาการภาคเหนือแห่งโลการ์ด Lv2: ไลฟ์ไม่เกิน 3 = เอฟเฟกต์ของอัลติเมทคู่แข่งทำไลฟ์ลดรวมได้ 1 ต่อเทิร์น', () => {
    const run = (withNexus: boolean) => {
      let s = setup();
      if (withNexus) put(s, 'p1', no('กองบัญชาการภาคเหนือแห่งโลการ์ด'), 1);
      while (s.players.p1.life.length > 3) s.players.p1.reserve.push(s.players.p1.life.pop()!);
      const ult = put(s, 'p2', no('อัลติเมท อาสค์'), 1);
      s = p2Effect(s, ult, [{ do: 'opponentLifeToReserve', count: 2 }, { do: 'opponentLifeToReserve', count: 1 }]);
      return s.players.p1.life.length;
    };
    expect(run(false)).toBe(0);
    expect(run(true)).toBe(2);
  });

  it('กองบัญชาการภาคเหนือแห่งโลการ์ด: เอฟเฟกต์ของสปิริต (ไม่ใช่อัลติเมท) ไม่ถูกจำกัด', () => {
    let s = setup();
    put(s, 'p1', no('กองบัญชาการภาคเหนือแห่งโลการ์ด'), 1);
    while (s.players.p1.life.length > 3) s.players.p1.reserve.push(s.players.p1.life.pop()!);
    const sp = put(s, 'p2', DARIU, 1);
    s = p2Effect(s, sp, [{ do: 'opponentLifeToReserve', count: 2 }]);
    expect(s.players.p1.life.length).toBe(1);
  });

  it('โลกที่กำลังร่วงหล่น: สปิริตเราถูกคู่แข่งทำลาย = นำเน็กซัสคู่แข่งกลับขึ้นมือ · Lv2 แอทแท็คสเต็ปของคู่แข่ง = นำสปิริตคู่แข่งกลับขึ้นมือด้วย', () => {
    let s = setup();
    put(s, 'p1', no('โลกที่กำลังร่วงหล่น'), 1); // Lv2
    const mine = put(s, 'p1', DARIU, 1);
    const nexus = put(s, 'p2', no('กองบัญชาการภาคเหนือแห่งโลการ์ด'), 0);
    const foe = put(s, 'p2', DARIU, 1);
    s = p2Effect(s, foe, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }]);
    expect(s.players.p1.field).not.toContain(mine);
    expect(s.players.p2.hand).toContain(nexus);
    expect(s.players.p2.hand).toContain(foe);
  });

  it('ลาสต์รีเบลเลียน: นำสปิริตคอสต์ไม่เกิน 3 ของคู่แข่งทั้งหมดกลับขึ้นมือ', () => {
    let s = setup();
    const a = put(s, 'p2', DARIU, 1);
    const b = put(s, 'p2', DARIU, 1);
    const magic = card(s, 'p1', no('ลาสต์รีเบลเลียน'), 'hand');
    s = act(s, { type: 'useMagic', player: 'p1', cardId: magic, timing: 'flash', payment: s.players.p1.reserve.slice(0, payableCost(s, db, 'p1', db.get(s.cards[magic]!.cardNo))) } as Action);
    s = settle(option(s, 'นำสปิริตคอสต์ไม่เกิน 3'));
    expect(s.players.p2.hand).toEqual(expect.arrayContaining([a, b]));
  });
});
