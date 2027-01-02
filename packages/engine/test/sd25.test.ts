import { describe, expect, it } from 'vitest';
import { loadAllCards, loadSD25Cards } from '@bs/cards';
import type { Step } from '@bs/cards';
import { applyAction, attackLifeDamage, createGame, fieldCost, payableCost, type Action, type GameState, type PlayerId } from '../src';
import { destroy } from '../src/ctx';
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
  const id = `t25-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `t25-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: false };
    return coreId;
  });
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function card(s: GameState, player: PlayerId, cardNo: string, zone: 'hand' | 'trashCards'): string {
  const id = `t25-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player][zone].push(id);
  return id;
}
/** เบรฟรวมร่างกับ host */
function brave(s: GameState, host: string, cardNo: string): string {
  const id = `t25-card-${++seq}`;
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
describe('SD25 (Starter Deck อัลติเมท ซาจิตโต้-อพอลโลดราก้อน)', () => {
  it('การ์ดทุกใบผูกสคริปต์ได้ และทุกบรรทัดมีสคริปต์', () => {
    const cards = loadSD25Cards().all();
    expect(cards.length).toBe(9);
    for (const c of cards) {
      const covered = new Set(c.abilities.map((a) => a.source));
      c.effects.forEach((_, i) => expect(covered.has(i), `${c.name} บรรทัด ${i + 1}`).toBe(true));
    }
  });

  it('เมเทโอไดรแอน ในมือ: สัญลักษณ์ลดคอสต์ (ฟ้า) ถือว่าเป็นสีแดงด้วย = เจ็มแดงลดคอสต์ได้', () => {
    const s = setup();
    for (let i = 0; i < 3; i++) put(s, 'p1', DARIU, 1); // เจ็มแดง 1 × 3
    expect(payableCost(s, db, 'p1', db.get(no('เมเทโอไดรแอน')))).toBe(2);
  });

  it('หกดาวทักษิณ เบลซซิ่ง-ดราก้อน Lv3: สปิริตมังกรดวงดาวของเราโจมตี = ฟื้นสภาพ', () => {
    let s = setup();
    const blaze = put(s, 'p1', no('หกดาวทักษิณ เบลซซิ่ง-ดราก้อน'), 5); // Lv3
    s.cards[blaze]!.state = 'exhausted';
    const luk = put(s, 'p1', no('ลุคบาร์ต-ดราก้อน'), 1);
    s = settle(attack(toAttack(s), luk));
    expect(s.cards[blaze]!.state).toBe('refresh');
  });

  it('อัลติเมท ชูริเค-แรปเตอร์: U Trigger ฮิต = คู่แข่งต้องป้องกัน', () => {
    let s = setup();
    const ult = put(s, 'p1', no('อัลติเมท ชูริเค-แรปเตอร์'), 1); // Lv3
    put(s, 'p2', DARIU, 1);
    top(s, 'p2', DARIU); // คอสต์ 1 = ฮิต
    s = settle(attack(toAttack(s), ult));
    while (s.battle?.flash) s = settle(act(s, { type: 'passFlash', player: s.battle.flash.priority }));
    const r = applyAction(s, { type: 'noBlock', player: 'p2' }, db);
    expect(r.ok).toBe(false);
  });

  it('อัลติเมท ซาจิตโต้-อพอลโลดราก้อน Lv4: เลือกโจมตีสปิริตคู่แข่ง · U Trigger ฮิต + ทำลายตัวนั้นได้ = ไลฟ์คู่แข่ง 1 เม็ดไปรีเสิร์ฟ', () => {
    const run = (hit: boolean) => {
      let s = setup();
      const ult = put(s, 'p1', no('อัลติเมท ซาจิตโต้-อพอลโลดราก้อน'), 3); // Lv4 BP 20000
      const foe = put(s, 'p2', no('หกดาวทักษิณ เบลซซิ่ง-ดราก้อน'), 1); // BP 7000
      s.cards[foe]!.turnBp = 10000; // BP 17000: U Trigger ทำลายไม่ได้ ต้องชนะด้วยการต่อสู้
      const cost = hit ? DARIU : no('อัลติเมท ซาจิตโต้-อพอลโลดราก้อน');
      top(s, 'p2', cost);
      top(s, 'p2', cost);
      const life = s.players.p2.life.length;
      // U Trigger ก่อน (ต้องฮิตแล้วตอนเลือกเป้า Q19710)
      s = attackFirst(toAttack(s), ult, (e) => e.source === 0);
      for (let i = 0; i < 10 && s.choice && !(s.choice.kind === 'option' && s.choice.options.some((o) => o.startsWith('เลือกโจมตี'))); i++) s = choose(s, s.choice.kind === 'card' ? s.choice.candidates[0]! : 0);
      s = settle(option(s, 'เลือกโจมตี'), [foe]);
      s = settle(s);
      while (s.battle?.flash) s = settle(act(s, { type: 'passFlash', player: s.battle.flash.priority }));
      s = settle(s);
      expect(s.players.p2.field).not.toContain(foe);
      return life - s.players.p2.life.length;
    };
    expect(run(true)).toBe(1);
    expect(run(false)).toBe(0);
  });

  it('อัลติเมท ซาจิตโต้-อพอลโลดราก้อน Lv4: สปิริตคู่แข่งมีแค่อิมาจินเบรฟรูปแบบสปิริต (ป้องกันไม่ได้) = ไม่มีตัวเลือก "เลือกโจมตี" (ผู้เล่นแจ้ง 86.8.9)', () => {
    let s = setup();
    const ult = put(s, 'p1', no('อัลติเมท ซาจิตโต้-อพอลโลดราก้อน'), 3);
    put(s, 'p2', no('มังกรปืนใหญ่วิหคเพลิง ฟีนิกซ์-แคนนอน (REVIVAL)'), 0);
    // U Trigger ไม่ฮิต (คอสต์ไม่ต่ำกว่า)
    top(s, 'p2', no('อัลติเมท ซาจิตโต้-อพอลโลดราก้อน'));
    top(s, 'p2', no('อัลติเมท ซาจิตโต้-อพอลโลดราก้อน'));
    s = attackFirst(toAttack(s), ult, (e) => e.source === 1);
    for (let i = 0; i < 8 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'option') expect(c.options.some((o) => o.startsWith('เลือกโจมตี'))).toBe(false);
      s = settle(s);
    }
    // มีสปิริตปกติด้วย = เลือกโจมตีได้ตามเดิม
    let t = setup();
    const ult2 = put(t, 'p1', no('อัลติเมท ซาจิตโต้-อพอลโลดราก้อน'), 3);
    put(t, 'p2', no('มังกรปืนใหญ่วิหคเพลิง ฟีนิกซ์-แคนนอน (REVIVAL)'), 0);
    const foe = put(t, 'p2', DARIU, 1);
    top(t, 'p2', no('อัลติเมท ซาจิตโต้-อพอลโลดราก้อน'));
    top(t, 'p2', no('อัลติเมท ซาจิตโต้-อพอลโลดราก้อน'));
    t = attackFirst(toAttack(t), ult2, (e) => e.source === 1);
    t = settle(option(t, 'เลือกโจมตี'), [foe]);
    expect(t.battle?.chosenBlockers ?? t.battle?.blockers).toContain(foe);
  });

  describe('ซาจิตโต้ Lv4-5: เป้าลดไลฟ์ตาม Q&A ทางการ', () => {
    const SAG = no('อัลติเมท ซาจิตโต้-อพอลโลดราก้อน');
    const BLAZE = no('หกดาวทักษิณ เบลซซิ่ง-ดราก้อน');
    /** first = เอฟเฟกต์ที่ทำก่อน (0 = U Trigger, 1 = เลือกโจมตี) · ตัวแรกทนการทำลาย 15000 ได้ */
    const start = (first: 0 | 1) => {
      let s = setup();
      const ult = put(s, 'p1', SAG, 3);
      const foe = put(s, 'p2', BLAZE, 1);
      const foe2 = put(s, 'p2', BLAZE, 1);
      for (const f of [foe, foe2]) s.cards[f]!.turnBp = 10000;
      top(s, 'p2', DARIU);
      top(s, 'p2', DARIU);
      const life = s.players.p2.life.length;
      s = attackFirst(toAttack(s), ult, (e) => e.source === first);
      return { s, ult, foe, foe2, life };
    };
    const toOption = (s: GameState) => {
      for (let i = 0; i < 10 && s.choice && !(s.choice.kind === 'option' && s.choice.options.some((o) => o.startsWith('เลือกโจมตี'))); i++) s = choose(s, s.choice.kind === 'card' ? s.choice.candidates[0]! : 0);
      return s;
    };
    const passAll = (s: GameState) => {
      while (s.battle?.flash) s = settle(act(s, { type: 'passFlash', player: s.battle.flash.priority }));
      return s;
    };

    it('ฮิตแล้ว ไม่เลือกโจมตี: ต้องระบุ 1 ตัว · ตัวนั้นป้องกันแล้วถูกทำลาย = ไลฟ์ลด 1 (Q19705 / Q19708)', () => {
      for (const same of [true, false]) {
        const g = start(0);
        let s = option(toOption(g.s), 'ไม่เลือกโจมตี');
        expect(s.choice?.kind).toBe('card');
        s = settle(choose(s, same ? g.foe : g.foe2));
        expect(s.battle?.direct).toBeFalsy();
        s = passAll(s);
        s = passAll(settle(act(s, { type: 'declareBlock', player: 'p2', blockerId: g.foe } as Action)));
        expect(s.players.p2.field).not.toContain(g.foe);
        expect(g.life - s.players.p2.life.length).toBe(same ? 1 : 0);
      }
    });

    it('ทำเอฟเฟกต์นี้ก่อน U Trigger: แม้ฮิตทีหลังก็ไม่ลดไลฟ์ (Q19710)', () => {
      const g = start(1);
      let s = settle(option(toOption(g.s), 'เลือกโจมตี'), [g.foe]);
      expect(s.battle?.uTriggerHit ?? true).toBe(true);
      s = passAll(settle(s));
      expect(s.players.p2.field).not.toContain(g.foe);
      expect(s.players.p2.life.length).toBe(g.life);
    });

    it('ถูกทำลายด้วยเอฟเฟกต์ของเรา = ลดไลฟ์ · ด้วยเอฟเฟกต์ของเจ้าของเอง = ไม่ลด (Q19706 / Q19711)', () => {
      for (const by of ['p1', 'p2'] as const) {
        const g = start(0);
        let s = settle(option(toOption(g.s), 'ไม่เลือกโจมตี'), [g.foe]);
        expect(s.battle?.lifeOnTarget?.cardId).toBe(g.foe);
        s = structuredClone(s);
        const ctx = { s, db, events: [], start: s } as unknown as Parameters<typeof destroy>[0];
        destroy(ctx, g.foe, by);
        expect(g.life - s.players.p2.life.length).toBe(by === 'p1' ? 1 : 0);
      }
    });
  });
});
