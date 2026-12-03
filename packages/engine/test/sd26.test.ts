import { describe, expect, it } from 'vitest';
import { loadAllCards, loadSD26Cards } from '@bs/cards';
import type { Step } from '@bs/cards';
import { applyAction, braveFits, createGame, currentBp, fieldCost, payableCost, type Action, type GameState, type PlayerId } from '../src';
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
  const id = `t26-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `t26-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: false };
    return coreId;
  });
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function card(s: GameState, player: PlayerId, cardNo: string, zone: 'hand' | 'trashCards'): string {
  const id = `t26-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player][zone].push(id);
  return id;
}
/** เบรฟร่วมร่างกับ host */
function brave(s: GameState, host: string, cardNo: string): string {
  const id = `t26-card-${++seq}`;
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
describe('SD26 (Starter Deck อัลติเมท อาร์ค)', () => {
  it('การ์ดทุกใบผูกสคริปต์ได้ และทุกบรรทัดมีสคริปต์', () => {
    const cards = loadSD26Cards().all();
    expect(cards.length).toBe(17);
    for (const c of cards) {
      const covered = new Set(c.abilities.map((a) => a.source));
      c.effects.forEach((_, i) => expect(covered.has(i), `${c.name} บรรทัด ${i + 1}`).toBe(true));
    }
  });

  /** เอฟเฟกต์ของผู้เล่นจาก sourceId ทำงาน (เข้าแอทแท็คสเต็ปของ p1) */
  const p1Effect = (s: GameState, sourceId: string, steps: Step[], prefer: string[] = []) => {
    s.queue = [{ controller: 'p1', sourceId, steps, paidWithSoul: false, trashWhenDone: false }];
    return settle(act(s, { type: 'endMain', player: 'p1' }), prefer);
  };

  it('โซลคาลิเบอร์: ร่วมร่างกับอัลติเมทคอสต์ 4+ เท่านั้น (สปิริตไม่ได้) · ร่วมร่างแล้วเบรฟถือว่าคอสต์ 0', () => {
    const sol = db.get(no('ดาบเทพสุริยะ โซลคาลิเบอร์'));
    const bigSpirit = db.all().find((c) => c.type === 'spirit' && c.cost >= 6)!;
    expect(braveFits(sol, bigSpirit)).toBe(false);
    expect(braveFits(sol, db.get(no('อัลติเมท อาร์ค')))).toBe(true);
    expect(braveFits(sol, db.get(no('อัลติเมท บรอนซ์-เวิร์ม')))).toBe(false); // คอสต์ 3
    const s = setup();
    const ark = put(s, 'p1', no('อัลติเมท อาร์ค'), 1);
    brave(s, ark, sol.cardNo);
    expect(fieldCost(s, db, ark)).toBe(7);
  });

  it('เอลนาธ: อัลติเมทร่วมร่างโจมตี U Trigger ฮิต = BP+7000', () => {
    let s = setup();
    const ark = put(s, 'p1', no('อัลติเมท อาร์ค'), 3); // Lv4
    brave(s, ark, no('ขวานดาวเพลิง เอลนาธ'));
    top(s, 'p2', DARIU); // ฮิต
    const before = currentBp(s, db, ark);
    s = settle(attack(toAttack(s), ark));
    expect(currentBp(s, db, ark)).toBe(before + 7000);
  });

  it('ดินแดนศักดิ์สิทธิ์แห่งมนุษย์มังกรที่ลุกโชน: ริวแมนของเราถูกทำลายโดยเอฟเฟกต์คู่แข่งในแอทแท็คสเต็ป = เลือกคงอยู่แบบเสื่อมสภาพได้ (สามารถ)', () => {
    const run = (stay: boolean) => {
      let s = setup();
      put(s, 'p1', no('ดินแดนศักดิ์สิทธิ์แห่งมนุษย์มังกรที่ลุกโชน'), 0);
      const ryu = put(s, 'p1', no('ริวแมน ชาร์จเจอร์'), 1);
      const foe = put(s, 'p2', DARIU, 1);
      s.queue = [{ controller: 'p2', sourceId: foe, steps: [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }], paidWithSoul: false, trashWhenDone: false }];
      s = act(s, { type: 'endMain', player: 'p1' });
      while (s.choice?.kind === 'card') s = choose(s, ryu);
      s = settle(option(s, stay ? 'ริวแมน ชาร์จเจอร์ คงอยู่' : 'ไม่ใช้'));
      return { onField: s.players.p1.field.includes(ryu), state: s.cards[ryu]!.state };
    };
    expect(run(true)).toEqual({ onField: true, state: 'exhausted' });
    expect(run(false).onField).toBe(false);
  });

  it('ซันเบรกเกอร์ [Flash]: ในเทิร์นนี้ สปิริตร่วมร่างของเราชนะจากการเทียบ BP = ไลฟ์คู่แข่ง 1 เม็ดไปรีเสิร์ฟ', () => {
    let s = setup();
    const sun = card(s, 'p1', no('ซันเบรกเกอร์'), 'hand');
    const host = put(s, 'p1', no('ริวแมน รีเบลเลียน'), 3); // Lv3 BP 6000
    brave(s, host, no('ขวานดาวเพลิง เอลนาธ')); // +3000
    const foe = put(s, 'p2', DARIU, 1); // BP 3000
    s = p1Effect(s, sun, [{ do: 'turnTrigger', on: 'allyBravedWonBattle', steps: [{ do: 'opponentLifeToReserve', count: 1 }] }]);
    const life = s.players.p2.life.length;
    s = settle(act(s, { type: 'declareAttack', player: 'p1', attackerId: host }), [foe]);
    // เอลนาธทำลายเน็กซัส / รีเบลเลียนทำลาย BP ไม่เกินตัวเอง: เป้า foe อาจถูกทำลายจากเอฟเฟกต์ → ใส่ตัวป้องกันใหม่
    const blocker = put(s, 'p2', DARIU, 1);
    while (s.battle?.flash) s = settle(act(s, { type: 'passFlash', player: s.battle.flash.priority }));
    if (s.battle && !s.battle.blockers.length) s = settle(act(s, { type: 'declareBlock', player: 'p2', blockerId: blocker } as Action));
    while (s.battle?.flash) s = settle(act(s, { type: 'passFlash', player: s.battle.flash.priority }));
    expect(s.players.p2.field).not.toContain(blocker);
    expect(s.players.p2.life.length).toBe(life - 1);
  });
  it('กดร่วมร่างเอง (action summon braveOnto): เบรฟ "สปิริต/อัลติเมท" ร่วมร่างกับอัลติเมทได้ · เบรฟ "อัลติเมท" ร่วมร่างกับสปิริตไม่ได้', () => {
    const run = (braveName: string, hostNo: string) => {
      const s = setup();
      const host = put(s, 'p1', hostNo, 3);
      const b = card(s, 'p1', no(braveName), 'hand');
      const cost = payableCost(s, db, 'p1', db.get(no(braveName)));
      const r = applyAction(s, { type: 'summon', player: 'p1', cardId: b, payment: s.players.p1.reserve.slice(0, cost), placement: [], braveOnto: host }, db);
      return r.ok ? r.state.cards[host]!.braves.includes(b) : r.error.message;
    };
    expect(run('โอคุริดาระ', no('อัลติเมท อาร์ค'))).toBe(true);
    expect(run('ดาบเทพสุริยะ โซลคาลิเบอร์', no('อัลติเมท อาร์ค'))).toBe(true);
    const bigSpirit = db.all().find((c) => c.type === 'spirit' && c.cost >= 6 && c.effects.length === 0)!;
    expect(run('ดาบเทพสุริยะ โซลคาลิเบอร์', bigSpirit.cardNo)).toBe('ร่วมร่างได้กับอัลติเมทเท่านั้น');
  });
});

describe('SD26 เรือธงใหญ่ ดรากนิค (รายงานผู้เล่น: Lv1 ไม่ทำงาน)', () => {
  it('แอทแท็คสเต็ปของคู่แข่ง: ไลฟ์ของเราลดโดยการโจมตีของคู่แข่ง = ทำลายสปิริต BP ไม่เกิน 5000 ของคู่แข่ง', () => {
    let s = setup();
    put(s, 'p2', no('เรือธงใหญ่ ดรากนิค'), 0);
    const atk = put(s, 'p1', DARIU, 1);
    const life = s.players.p2.life.length;
    s = attack(toAttack(s), atk);
    while (s.battle?.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    s = act(s, { type: 'noBlock', player: 'p2' });
    s = settle(s, [atk]);
    expect(s.players.p2.life.length).toBe(life - 1);
    expect(s.players.p1.field).not.toContain(atk);
    expect(s.players.p1.trashCards).toContain(atk);
  });
});
