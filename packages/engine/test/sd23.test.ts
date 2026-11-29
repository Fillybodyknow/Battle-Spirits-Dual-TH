import { describe, expect, it } from 'vitest';
import { loadAllCards, loadSD23Cards } from '@bs/cards';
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
  const id = `t23-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `t23-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: false };
    return coreId;
  });
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function card(s: GameState, player: PlayerId, cardNo: string, zone: 'hand' | 'trashCards'): string {
  const id = `t23-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player][zone].push(id);
  return id;
}
/** เบรฟร่วมร่างกับ host */
function brave(s: GameState, host: string, cardNo: string): string {
  const id = `t23-card-${++seq}`;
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
describe('SD23 (Starter Deck อัลติเมท วาริเอล)', () => {
  it('การ์ดทุกใบผูกสคริปต์ได้ และทุกบรรทัดมีสคริปต์', () => {
    const cards = loadSD23Cards().all();
    expect(cards.length).toBe(17);
    for (const c of cards) {
      const covered = new Set(c.abilities.map((a) => a.source));
      c.effects.forEach((_, i) => expect(covered.has(i), `${c.name} บรรทัด ${i + 1}`).toBe(true));
    }
  });

  /** เทิร์นของ p2: เอฟเฟกต์ของ p2 จาก sourceId ทำงานตอนเข้าแอทแท็คสเต็ป */
  const p2Effect = (s: GameState, sourceId: string, steps: Step[]) => {
    s.turnPlayer = 'p2';
    s.phase = 'main';
    s.queue = [{ controller: 'p2', sourceId, steps, paidWithSoul: false, trashWhenDone: false }];
    return settle(act(s, { type: 'endMain', player: 'p2' }));
  };

  it('ป้อมปราการเหนือเมฆแห่งไอลีน: สปิริตคนธรรพ์ของเราถูกนำกลับมือโดยเอฟเฟกต์สปิริต/เมจิคของคู่แข่ง = ไลฟ์ +1 · โดยเน็กซัส = ไม่ได้', () => {
    const run = (sourceNo: string, zone: 'field' | 'hand') => {
      let s = setup();
      put(s, 'p1', no('ป้อมปราการเหนือเมฆแห่งไอลีน'), 0);
      while (s.players.p1.life.length > 3) s.players.p1.reserve.push(s.players.p1.life.pop()!);
      const angel = put(s, 'p1', no('เทวดาอาเอสต้า'), 1);
      const src = zone === 'field' ? put(s, 'p2', sourceNo, 0) : card(s, 'p2', sourceNo, 'hand');
      s = p2Effect(s, src, [{ do: 'bounceOpponent', filter: { types: ['spirit'] } }]);
      expect(s.players.p1.hand).toContain(angel);
      return s.players.p1.life.length;
    };
    expect(run(DARIU, 'field')).toBe(4); // สปิริต
    expect(run(no('แองเจิลสไตรค์'), 'hand')).toBe(4); // เมจิค
    expect(run(no('ป้อมปราการเหนือเมฆแห่งไอลีน'), 'field')).toBe(3); // เน็กซัส = ไม่นับ
  });

  it('เทวดาไรเอล Lv2: ตอนตัดสินผลการต่อสู้ สปิริตคู่แข่งที่ต่อสู้อยู่ BP ไม่เกิน 3000 = ถูกทำลาย (ไลฟ์ไม่ลด)', () => {
    let s = setup();
    put(s, 'p1', no('เทวดาไรเอล'), 3); // Lv2
    const foe = put(s, 'p2', DARIU, 1); // BP 3000
    s.turnPlayer = 'p2';
    s.phase = 'main';
    s = act(act(s, { type: 'endMain', player: 'p2' }), { type: 'declareAttack', player: 'p2', attackerId: foe });
    while (s.battle?.flash) s = settle(act(s, { type: 'passFlash', player: s.battle.flash.priority }));
    const life = s.players.p1.life.length;
    s = settle(act(s, { type: 'noBlock', player: 'p1' }));
    expect(s.players.p2.field).not.toContain(foe);
    expect(s.players.p1.life.length).toBe(life);
  });

  it('รีเวิร์สซอลฟอร์ซ: สปิริตเสื่อมสภาพ ↔ ฟื้นสภาพ ทั้งสองฝ่าย', () => {
    let s = setup();
    const a = put(s, 'p1', DARIU, 1);
    const b = put(s, 'p2', DARIU, 1);
    s.cards[b]!.state = 'exhausted';
    const magic = card(s, 'p1', no('รีเวิร์สซอลฟอร์ซ'), 'hand');
    s.queue = [{ controller: 'p1', sourceId: magic, steps: [{ do: 'reverseAllStates' }], paidWithSoul: false, trashWhenDone: false }];
    s = settle(act(s, { type: 'endMain', player: 'p1' }));
    expect(s.cards[a]!.state).toBe('exhausted');
    expect(s.cards[b]!.state).toBe('refresh');
  });

  it('เบิร์สสแนป (เบิร์ส): ในเทิร์นนี้ ไลฟ์ไม่ลดจากการโจมตีของสปิริตคอสต์ 0/1/3/5/7/9/11 (คอสต์ 2 ยังลด)', async () => {
    const { attackLifeDamage } = await import('../src/rules');
    const s = setup();
    const odd = put(s, 'p2', DARIU, 1); // คอสต์ 1
    const even = put(s, 'p2', no('เทวดาอีแวร์'), 1); // คอสต์ 2
    s.lifeShields = [{ player: 'p1', minCost: 0, turn: s.turn, spiritsOnly: true, costs: [0, 1, 3, 5, 7, 9, 11] }];
    expect(attackLifeDamage(s, db, odd)).toBe(0);
    expect(attackLifeDamage(s, db, even)).toBeGreaterThan(0);
  });
});
