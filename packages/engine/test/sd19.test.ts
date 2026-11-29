import { describe, expect, it } from 'vitest';
import { loadAllCards, loadSD19Cards } from '@bs/cards';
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
  const id = `t19-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `t19-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: false };
    return coreId;
  });
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function card(s: GameState, player: PlayerId, cardNo: string, zone: 'hand' | 'trashCards'): string {
  const id = `t19-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player][zone].push(id);
  return id;
}
/** เบรฟร่วมร่างกับ host */
function brave(s: GameState, host: string, cardNo: string): string {
  const id = `t19-card-${++seq}`;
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
describe('SD19 (Starter Deck อัลติเมท ซีคฟรีด)', () => {
  it('การ์ดทุกใบผูกสคริปต์ได้ และทุกบรรทัดมีสคริปต์', () => {
    const cards = loadSD19Cards().all();
    expect(cards.length).toBe(17);
    for (const c of cards) {
      const covered = new Set(c.abilities.map((a) => a.source));
      c.effects.forEach((_, i) => expect(covered.has(i), `${c.name} บรรทัด ${i + 1}`).toBe(true));
    }
  });

  it('อัลติเมท ซีคฟรีด True-Evolution: ระหว่างโจมตี นำคอร์จากสปิริตเรา 1 เม็ดมาวาง = BP+3000', () => {
    let s = setup();
    const ally = put(s, 'p1', DARIU, 3);
    const sieg = put(s, 'p1', no('อัลติเมท ซีคฟรีด'), 3); // Lv4 14000
    s.players.p1.deck.unshift(...Array.from({ length: 1 }, () => card(s, 'p1', DARIU, 'hand')));
    s.players.p1.hand.pop();
    s = settle(attack(toAttack(s), sieg));
    const bp = currentBp(s, db, sieg);
    const src = db.get(s.cards[sieg]!.cardNo).abilities.find((a) => a.kind === 'activated')!.source;
    if (s.battle?.flash?.priority === 'p2') s = act(s, { type: 'passFlash', player: 'p2' });
    s = settle(act(s, { type: 'activate', player: 'p1', cardId: sieg, source: src }), [ally]);
    expect(s.cards[sieg]!.cores.length).toBe(4);
    expect(s.cards[ally]!.cores.length).toBe(2);
    expect(currentBp(s, db, sieg)).toBe(bp + 3000);
  });

  it('เบลซซิ่งเบิร์ส [Flash]: ทำลายสปิริตแดงของเรา → การโจมตีของสปิริตคู่แข่ง (2 เจ็ม) ทำไลฟ์ลดแค่ 1', () => {
    let s = setup();
    const atk = put(s, 'p1', no('มัดโควเซรัส'), 1); // เจ็ม 2 เม็ด
    const red = put(s, 'p2', DARIU, 1);
    const magic = card(s, 'p2', no('เบลซซิ่งเบิร์ส'), 'hand');
    const life = s.players.p2.life.length;
    s = settle(attack(toAttack(s), atk));
    // p2 ใช้ Flash ก่อนป้องกัน
    while (s.battle?.flash && s.battle.flash.priority !== 'p2') s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    s = act(s, { type: 'useMagic', player: 'p2', cardId: magic, timing: 'flash', payment: s.players.p2.reserve.slice(0, payableCost(s, db, 'p2', db.get(s.cards[magic]!.cardNo))) } as Action);
    s = settle(option(s, 'ทำลายสปิริตสีแดง'), [red]);
    expect(s.players.p2.field).not.toContain(red);
    while (s.battle?.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    if (s.battle) s = settle(act(s, { type: 'noBlock', player: 'p2' }));
    expect(s.players.p2.life.length).toBe(life - 1);
  });

  it('ท้องฟ้ารุ่งอรุณสีชาด: การโจมตีครั้งแรกของเทิร์นเป็นอัลติเมท = จั่ว 1 · Lv2 สปิริตคู่แข่งแพ้เทียบ BP = ทำลายเน็กซัสคู่แข่ง', () => {
    let s = setup();
    put(s, 'p1', no('ท้องฟ้ารุ่งอรุณสีชาด'), 1); // Lv2
    const ult = put(s, 'p1', no('อัลติเมท โกราดอน'), 1); // Lv3 6000 (U Trigger เริ่ม Lv4)
    const nexus = put(s, 'p2', no('หมู่บ้านของนักล่า'), 0);
    const weak = put(s, 'p2', DARIU, 1); // 3000
    const hand = s.players.p1.hand.length;
    s = settle(attack(toAttack(s), ult));
    expect(s.players.p1.hand.length).toBe(hand + 1);
    while (s.battle?.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    s = settle(act(s, { type: 'declareBlock', player: 'p2', blockerId: weak }));
    while (s.battle?.flash) s = settle(act(s, { type: 'passFlash', player: s.battle.flash.priority }));
    expect(s.players.p2.field).not.toContain(weak);
    expect(s.players.p2.field).not.toContain(nexus);
  });

  it('ท้องฟ้ารุ่งอรุณสีชาด Lv1: ผู้โจมตีครั้งแรกเป็นสปิริต แล้วอัลติเมทโจมตีครั้งที่สอง = ไม่จั่ว', () => {
    let s = setup();
    put(s, 'p1', no('ท้องฟ้ารุ่งอรุณสีชาด'), 0);
    const sp = put(s, 'p1', DARIU, 1);
    const ult = put(s, 'p1', no('อัลติเมท โกราดอน'), 1);
    s = settle(attack(toAttack(s), sp));
    while (s.battle?.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    if (s.battle) s = settle(act(s, { type: 'noBlock', player: 'p2' }));
    const hand = s.players.p1.hand.length;
    s = settle(attack(s, ult));
    expect(s.players.p1.hand.length).toBe(hand);
  });

  it('นีโอ เฟลมเทมเพส: เลือกทำลาย BP ไม่เกิน 4000 ทั้งหมด = ทั้งสองฝ่าย', () => {
    let s = setup();
    const mine = put(s, 'p1', DARIU, 1);
    const theirs = put(s, 'p2', DARIU, 1);
    const magic = card(s, 'p1', no('นีโอ เฟลมเทมเพส'), 'hand');
    s = act(s, { type: 'useMagic', player: 'p1', cardId: magic, timing: 'flash', payment: s.players.p1.reserve.slice(0, payableCost(s, db, 'p1', db.get(s.cards[magic]!.cardNo))) } as Action);
    s = settle(option(s, 'ทำลายสปิริต BP ไม่เกิน 4000 ทั้งหมด'));
    expect(s.players.p1.field).not.toContain(mine);
    expect(s.players.p2.field).not.toContain(theirs);
  });

  it('เฟลมสปาร์ค: ทำลายได้ = นำการ์ดสปิริตในแทรชขึ้นมือ', () => {
    let s = setup();
    put(s, 'p2', DARIU, 1);
    const inTrash = card(s, 'p1', DARIU, 'trashCards');
    const magic = card(s, 'p1', no('เฟลมสปาร์ค'), 'hand');
    s = act(s, { type: 'useMagic', player: 'p1', cardId: magic, timing: 'flash', payment: s.players.p1.reserve.slice(0, payableCost(s, db, 'p1', db.get(s.cards[magic]!.cardNo))) } as Action);
    const target = s.players.p2.field[0]!;
    s = settle(choose(s, { cards: [target] } as never));
    expect(s.players.p2.field.length).toBe(0);
    expect(s.players.p1.hand).toContain(inTrash);
  });
});
