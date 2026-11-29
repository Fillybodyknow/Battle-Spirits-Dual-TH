import { describe, expect, it } from 'vitest';
import { loadAllCards, loadSD22Cards } from '@bs/cards';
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
  const id = `t22-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `t22-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: false };
    return coreId;
  });
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function card(s: GameState, player: PlayerId, cardNo: string, zone: 'hand' | 'trashCards'): string {
  const id = `t22-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player][zone].push(id);
  return id;
}
/** เบรฟร่วมร่างกับ host */
function brave(s: GameState, host: string, cardNo: string): string {
  const id = `t22-card-${++seq}`;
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
describe('SD22 (Starter Deck อัลติเมท คิงทอรัส)', () => {
  it('การ์ดทุกใบผูกสคริปต์ได้ และทุกบรรทัดมีสคริปต์', () => {
    const cards = loadSD22Cards().all();
    expect(cards.length).toBe(17);
    for (const c of cards) {
      const covered = new Set(c.abilities.map((a) => a.source));
      c.effects.forEach((_, i) => expect(covered.has(i), `${c.name} บรรทัด ${i + 1}`).toBe(true));
    }
  });

  it('มุเก็นดราก้อน: Lv1 = ม่วงด้วย · Lv2 = แดงด้วย (ไม่ใช่ม่วง) · Lv3 = ขาวด้วย', async () => {
    const { cardColors } = await import('../src/rules');
    const s = setup();
    const lv1 = put(s, 'p1', no('มุเก็นดราก้อน'), 1);
    const lv2 = put(s, 'p1', no('มุเก็นดราก้อน'), 2);
    const lv3 = put(s, 'p1', no('มุเก็นดราก้อน'), 3);
    expect(cardColors(s, db, lv1)).toEqual(expect.arrayContaining(['green', 'purple']));
    expect(cardColors(s, db, lv2)).toEqual(expect.arrayContaining(['green', 'red']));
    expect(cardColors(s, db, lv2)).not.toContain('purple');
    expect(cardColors(s, db, lv3)).toEqual(expect.arrayContaining(['green', 'white']));
  });

  it('นีโอ แฮนด์รีเวิร์ส [Main]: ทิ้งการ์ดในมือทั้งหมด แล้วจั่ว 3 ใบ', () => {
    let s = setup();
    const magic = card(s, 'p1', no('นีโอ แฮนด์รีเวิร์ส'), 'hand');
    const others = s.players.p1.hand.filter((x) => x !== magic);
    expect(others.length).toBeGreaterThan(0);
    s = act(s, { type: 'useMagic', player: 'p1', cardId: magic, timing: 'main', payment: s.players.p1.reserve.slice(0, payableCost(s, db, 'p1', db.get(s.cards[magic]!.cardNo))) } as Action);
    s = settle(option(s, 'ทิ้งการ์ดในมือทั้งหมด'));
    for (const id of others) expect(s.players.p1.trashCards).toContain(id);
    expect(s.players.p1.hand.length).toBe(3);
  });

  it('ต้นไม้ใหญ่บนผืนดินอุดม: ไลฟ์ลดโดยสปิริต/อัลติเมทของคู่แข่ง = จั่ว 1 · โดยเมจิคของคู่แข่ง = ไม่จั่ว', () => {
    const run = (sourceNo: string, zone: 'field' | 'hand') => {
      let s = setup();
      put(s, 'p1', no('ต้นไม้ใหญ่บนผืนดินอุดม'), 0);
      const src = zone === 'field' ? put(s, 'p2', sourceNo, 1) : card(s, 'p2', sourceNo, 'hand');
      s.turnPlayer = 'p2';
      s.phase = 'main';
      s.queue = [{ controller: 'p2', sourceId: src, steps: [{ do: 'opponentLifeToReserve', count: 1 }], paidWithSoul: false, trashWhenDone: false }];
      const hand = s.players.p1.hand.length;
      s = settle(act(s, { type: 'endMain', player: 'p2' }));
      return s.players.p1.hand.length - hand;
    };
    expect(run(DARIU, 'field')).toBe(1);
    expect(run(no('นีโอ ไบนด์ดิ้งโซน'), 'hand')).toBe(0);
  });

  it('อัลติเมท คิงทอรัส: U Trigger ฮิตการ์ดคอสต์ไม่เกิน 3 (Critical Hit) = ไลฟ์คู่แข่ง 1 เม็ดไปรีเสิร์ฟ', () => {
    let s = setup();
    const king = put(s, 'p1', no('อัลติเมท คิงทอรัส'), 1); // Lv3
    top(s, 'p2', DARIU); // คอสต์ 1 = ฮิต + Critical
    const life = s.players.p2.life.length;
    s = settle(attack(toAttack(s), king));
    expect(s.players.p2.life.length).toBe(life - 1);
  });
});
