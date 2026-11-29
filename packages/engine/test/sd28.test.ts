import { describe, expect, it } from 'vitest';
import { loadAllCards, loadSD02Cards, loadSD28Cards } from '@bs/cards';
import type { Step } from '@bs/cards';
import { applyAction, createGame, fieldCost, summonConditionOk, type Action, type GameState, type PlayerId } from '../src';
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
  const id = `t28-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `t28-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: false };
    return coreId;
  });
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function card(s: GameState, player: PlayerId, cardNo: string, zone: 'hand' | 'trashCards'): string {
  const id = `t28-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player][zone].push(id);
  return id;
}
/** เบรฟร่วมร่างกับ host */
function brave(s: GameState, host: string, cardNo: string): string {
  const id = `t28-card-${++seq}`;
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
describe('SD28 (Starter Deck อัลติเมท อุชิวากะ) + SD02 สตรองดรอว์', () => {
  it('การ์ดทุกใบผูกสคริปต์ได้ และทุกบรรทัดมีสคริปต์', () => {
    const cards = [...loadSD28Cards().all(), ...loadSD02Cards().all().filter((c) => c.cardNo === 'SD02-U017')];
    expect(cards.length).toBe(18);
    for (const c of cards) {
      const covered = new Set(c.abilities.map((a) => a.source));
      c.effects.forEach((_, i) => expect(covered.has(i), `${c.name} บรรทัด ${i + 1}`).toBe(true));
    }
  });

  const LAST = 'จักรพรรดิเกราะแห่งจุดจบ ลาสต์เอ็มเพอเรอร์';

  it('ลาสต์เอ็มเพอเรอร์: ไลฟ์เราไม่เกิน 3 = XU Trigger หลัง U Trigger · ฮิต = ไลฟ์คู่แข่งลงแทรช', () => {
    const run = (life: number) => {
      let s = setup();
      while (s.players.p1.life.length > life) s.players.p1.reserve.push(s.players.p1.life.pop()!);
      const ult = put(s, 'p1', no(LAST), 3); // Lv4
      top(s, 'p2', DARIU);
      top(s, 'p2', DARIU);
      const trash = s.players.p2.trashCores.length;
      s = settle(attack(toAttack(s), ult));
      return s.players.p2.trashCores.length - trash;
    };
    expect(run(5)).toBe(0);
    expect(run(3)).toBe(1);
  });

  it('อัลติเมทเกน: อัลติเมทร่วมร่างฟื้นสภาพ และ U Trigger ไม่ทำงานในเทิร์นนี้', () => {
    let s = setup();
    const ult = put(s, 'p1', no('โคงาเนะฮิเมะ'), 3); // Lv4
    brave(s, ult, no('ใบมีดปีก ไกลด์'));
    s.cards[ult]!.state = 'exhausted';
    const gain = card(s, 'p1', no('อัลติเมทเกน'), 'hand');
    s.queue = [{ controller: 'p1', sourceId: gain, steps: [{ do: 'refreshBravedUltimatesNoUTrigger' }], paidWithSoul: false, trashWhenDone: false }];
    s = settle(act(s, { type: 'endMain', player: 'p1' }));
    expect(s.cards[ult]!.state).toBe('refresh');
    top(s, 'p2', DARIU);
    const deck = s.players.p2.deck.length;
    s = settle(act(s, { type: 'declareAttack', player: 'p1', attackerId: ult }));
    expect(s.players.p2.deck.length).toBe(deck); // ไม่เปิด U Trigger
  });

  it('ไกอาโนะโฮโกะ: ร่วมร่างกับอัลติเมทไม่มี XU Trigger = คอสต์ 0 · กับลาสต์เอ็มเพอเรอร์ = คอสต์เต็ม', () => {
    const s = setup();
    const a = put(s, 'p1', no('อัลติเมท อุชิวากะ'), 1);
    brave(s, a, no('ดาบเทพพิภพ ไกอาโนะโฮโกะ'));
    expect(fieldCost(s, db, a)).toBe(5);
    const b = put(s, 'p1', no(LAST), 1);
    brave(s, b, no('ดาบเทพพิภพ ไกอาโนะโฮโกะ'));
    expect(fieldCost(s, db, b)).toBe(12);
  });

  it('โคงาเนะฮิเมะ: อัลติเมทสีเขียวของเราไม่สนเงื่อนไขอัญเชิญ', () => {
    const s = setup();
    const last = card(s, 'p1', no(LAST), 'hand');
    expect(summonConditionOk(s, db, last)).toBe(false);
    put(s, 'p1', no('โคงาเนะฮิเมะ'), 1);
    expect(summonConditionOk(s, db, last)).toBe(true);
  });

  it('อะคะกะเนะ Lv2: การ์ดสีเขียวของเราที่ถูก U Trigger ของคู่แข่งวางที่แทรช = นำขึ้นมือได้', () => {
    let s = setup();
    put(s, 'p2', no('อะคะกะเนะ'), 3); // Lv2
    const green = top(s, 'p2', no('โคควัน'));
    const ult = put(s, 'p1', no('โคงาเนะฮิเมะ'), 3); // Lv4
    s = settle(attack(toAttack(s), ult));
    expect(s.players.p2.hand).toContain(green);
  });
  it('เอ็กซอสต์เอนด์: มือคู่แข่งเพิ่ม 3 ใบในครั้งเดียว (นำจากแทรชขึ้นมือทั้งหมด) = คอร์จากวอยด์ 3 เม็ด', () => {
    let s = setup();
    const burst = card(s, 'p1', no('เอ็กซอสต์เอนด์'), 'hand');
    s.players.p1.hand.pop();
    s.players.p1.burst = burst;
    for (let i = 0; i < 3; i++) card(s, 'p2', no('อัลติเมทเกน'), 'trashCards');
    const src = put(s, 'p2', DARIU, 1);
    s.turnPlayer = 'p2';
    s.phase = 'main';
    s.queue = [{ controller: 'p2', sourceId: src, steps: [{ do: 'returnFromTrash', filter: { types: ['magic'] }, all: true }], paidWithSoul: false, trashWhenDone: false }];
    s = act(s, { type: 'endMain', player: 'p2' });
    s = settle(option(s, 'เปิด Burst'));
    const gained = s.log.filter((e) => e.type === 'voidCore' && e.player === 'p1').reduce((n, e) => n + ((e as { count?: number }).count ?? 0), 0);
    expect(gained).toBe(3);
  });
});
