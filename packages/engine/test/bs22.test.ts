import { describe, expect, it } from 'vitest';
import { loadAllCards, loadBS22Cards } from '@bs/cards';
import type { Step } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src';
import { lifeShielded } from '../src/rules';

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
  const id = `t22b-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `t22b-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: false };
    return coreId;
  });
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function card(s: GameState, player: PlayerId, cardNo: string, zone: 'hand' | 'trashCards'): string {
  const id = `t22b-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player][zone].push(id);
  return id;
}
/** เบรฟร่วมร่างกับ host */
function brave(s: GameState, host: string, cardNo: string): string {
  const id = `t22b-card-${++seq}`;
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
describe('BS22 (BS28 แดง/ขาว/ม่วง)', () => {
  it('การ์ดทุกใบผูกสคริปต์ได้ และทุกบรรทัดมีสคริปต์', () => {
    for (const c of loadBS22Cards().all()) {
      const covered = new Set(c.abilities.map((a) => a.source));
      c.effects.forEach((_, i) => expect(covered.has(i), `${c.name} บรรทัด ${i + 1}`).toBe(true));
    }
  });

  /** p2 ทำให้ไลฟ์ p1 ลด 1 (เอฟเฟกต์) ในเมนสเต็ปของ p2 */
  const lifeHit = (s: GameState) => {
    const src = put(s, 'p2', DARIU, 1);
    s.turnPlayer = 'p2';
    s.phase = 'main';
    s.queue = [{ controller: 'p2', sourceId: src, steps: [{ do: 'opponentLifeToReserve', count: 1 }], paidWithSoul: false, trashWhenDone: false }];
    return act(s, { type: 'endMain', player: 'p2' });
  };

  it('ริวแมน เบิร์ส U Hand: การ์ดแดงในมือเข้าเงื่อนไขเบิร์ส = สั่งใช้จากมือได้ (เทิร์นละครั้ง)', () => {
    let s = setup();
    put(s, 'p1', no('จ้าวเพลิงสูงสุด ริวแมน เบิร์ส'), 1); // Lv3
    const testa = card(s, 'p1', no('เทสตารอสซ่า-ดราก้อน'), 'hand'); // เบิร์ส หลังจากเสียไลฟ์: อัญเชิญ
    card(s, 'p1', no('เทสตารอสซ่า-ดราก้อน'), 'hand');
    s = lifeHit(s);
    const opts = (s.choice as { options?: string[] } | null)?.options ?? [];
    expect(opts.some((o) => o.startsWith('U Hand (จากมือ)'))).toBe(true);
    s = settle(option(s, 'U Hand (จากมือ)'), [testa]);
    expect(s.players.p1.field).toContain(testa);
    // เทิร์นเดียวกัน: ใช้ U Hand อีกไม่ได้
    const src2 = put(s, 'p2', DARIU, 1);
    s.queue = [{ controller: 'p2', sourceId: src2, steps: [{ do: 'opponentLifeToReserve', count: 1 }], paidWithSoul: false, trashWhenDone: false }];
    s = act(s, { type: 'endAttackStep', player: 'p2' } as Action);
    expect(((s.choice as { options?: string[] } | null)?.options ?? []).some((o) => o.startsWith('U Hand (จากมือ)'))).toBe(false);
  });

  it('ดาบเทพเพลิงเจิดจ้า: เราเซ็ทเบิร์ส = จั่ว 1 ใบ (เทิร์นละครั้ง)', () => {
    let s = setup();
    put(s, 'p1', no('ดาบเทพเพลิงเจิดจ้า'), 0);
    const a = card(s, 'p1', no('กราวด์เบรก'), 'hand');
    const b = card(s, 'p1', no('กราวด์เบรก'), 'hand');
    const hand = s.players.p1.hand.length;
    s = settle(act(s, { type: 'setBurst', player: 'p1', cardId: a } as Action));
    expect(s.players.p1.hand.length).toBe(hand - 1 + 1);
    // เซ็ทครั้งที่สองในเทิร์นเดียวกัน (ด้วยเอฟเฟกต์) = ไม่จั่วเพิ่ม
    s.queue = [{ controller: 'p1', sourceId: a, steps: [{ do: 'setBurstFromHand' }], paidWithSoul: false, trashWhenDone: false }];
    s = settle(act(s, { type: 'endMain', player: 'p1' }), [b]);
    expect(s.players.p1.burst).toBe(b);
    expect(s.players.p1.hand.length).toBe(hand - 1 + 1 - 1);
  });

  it('อัลติเมทเฟลม: ทำลายสปิริตร่วมร่างทั้งหมด (รวมของเรา)', () => {
    let s = setup();
    const mine = put(s, 'p1', DARIU, 1);
    brave(s, mine, db.all().find((c) => c.type === 'brave' && c.braveCondition && (c.braveCondition.minCost ?? 0) <= 1 && !c.braveCondition.family && !c.braveCondition.ultimateOnly)!.cardNo);
    const theirs = put(s, 'p2', DARIU, 1);
    brave(s, theirs, db.all().find((c) => c.type === 'brave' && c.braveCondition && (c.braveCondition.minCost ?? 0) <= 1 && !c.braveCondition.family && !c.braveCondition.ultimateOnly)!.cardNo);
    const plain = put(s, 'p2', DARIU, 1);
    const flame = card(s, 'p1', no('อัลติเมทเฟลม'), 'hand');
    s.queue = [{ controller: 'p1', sourceId: flame, steps: [{ do: 'destroyAllOpponent', filter: { types: ['spirit', 'brave'], hasBraves: true }, bothSides: true }], paidWithSoul: false, trashWhenDone: false }];
    s = settle(act(s, { type: 'endMain', player: 'p1' }));
    expect(s.players.p1.field).not.toContain(mine);
    expect(s.players.p2.field).not.toContain(theirs);
    expect(s.players.p2.field).toContain(plain);
  });
});
