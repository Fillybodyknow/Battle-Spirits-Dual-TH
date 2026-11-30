import { describe, expect, it } from 'vitest';
import { loadAllCards, loadBS22Cards } from '@bs/cards';
import type { Step } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src';
import { braveFits, currentBp, effectBlocker, effectsNegated, lifeShielded } from '../src/rules';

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

describe('BS22 (BS28 ขาว)', () => {
  const WHITE_SPIRIT = no('เมคาโอโค โจ'); // สีขาว คอสต์ 2
  /** การ์ดสีที่ระบุของคู่แข่ง (ใช้เป็นต้นเหตุของเอฟเฟกต์) */
  const anyOf = (pred: (c: ReturnType<typeof db.get>) => boolean) => db.all().find(pred)!.cardNo;

  it('รีดดิ้ง โอริกซ์ Lv2: จบแอทแท็คสเต็ป ไม่มีการ์ดที่ไม่ใช่สีขาวบนฟิลด์ = เข้าดรอว์สเต็ปอีกครั้ง (จั่ว 1 ใบ)', () => {
    const run = (withRed: boolean) => {
      let s = setup();
      s.config.manualDraw = false;
      put(s, 'p1', no('รีดดิ้ง โอริกซ์'), 2);
      if (withRed) put(s, 'p1', DARIU, 1);
      s = toAttack(s);
      const hand = s.players.p1.hand.length;
      s = act(s, { type: 'endAttackStep', player: 'p1' } as Action);
      // หลังจากนั้นจบเทิร์นไปแล้ว (p2 จั่วในเทิร์นของตัวเอง ไม่นับ)
      return s.players.p1.hand.length - hand;
    };
    expect(run(false)).toBe(1);
    expect(run(true)).toBe(0);
  });

  it('นอร์น Lv2: ได้รับ Ultra Shield ของสปิริต "เทพธิดาโชคชะตา" ของเรา', () => {
    const s = setup();
    const norn = put(s, 'p1', no('เทพรวมร่างโชคชะตา นอร์น'), 2);
    const red = put(s, 'p2', DARIU, 1); // ต้นเหตุสีแดง
    expect(effectBlocker(s, db, red, norn)).toBeNull();
    put(s, 'p1', no('เทพธิดาโชคชะตา เวลซันดี'), 1); // Ultra Shield : แดง/ม่วง
    expect(effectBlocker(s, db, red, norn)).not.toBeNull();
    // Lv1 ยังไม่ได้รับ
    s.cards[norn]!.cores = s.cards[norn]!.cores.slice(0, 1);
    expect(effectBlocker(s, db, red, norn)).toBeNull();
  });

  it('เทพจักรกลดาวมาร โลกิ (เบิร์ส): ไลฟ์ไม่เกิน 3 = นำสปิริต/อัลติเมทคู่แข่งคอสต์รวมไม่เกิน 8 กลับไปไว้ใต้สุดเด็คตามลำดับที่เลือก', () => {
    let s = setup();
    const a = put(s, 'p2', DARIU, 1); // คอสต์ 1
    const b = put(s, 'p2', WHITE_SPIRIT, 1); // คอสต์ 2 (คนละชื่อ = ต้องเรียงลำดับ)
    const c = put(s, 'p2', no('เทพจักรกลดาวมาร โลกิ'), 1); // คอสต์ 7: รวมเกิน 8 เลือกไม่ได้
    const loki = card(s, 'p1', no('เทพจักรกลดาวมาร โลกิ'), 'hand');
    s.players.p1.life = s.players.p1.life.slice(0, 3);
    s.queue = [
      { controller: 'p1', sourceId: loki, steps: [{ do: 'opponentTotalBp', maxTotal: 8, action: 'deckBottom', metric: 'cost', filter: { types: ['spirit', 'ultimate', 'brave'] } }], paidWithSoul: false, trashWhenDone: false },
    ];
    s = act(s, { type: 'endMain', player: 'p1' });
    s = choose(s, { cards: [a, b] } as never);
    // เรียงลำดับทีเดียว (ใบสุดท้าย = ล่างสุด)
    expect(s.choice?.kind).toBe('arrange');
    s = choose(s, { order: [b, a] } as never);
    expect(s.players.p2.deck.slice(-2)).toEqual([b, a]);
    expect(s.players.p2.field).toEqual([c]);
  });

  it('อัลติเมท เจโรนิมอนด์: U Trigger ฮิต = ในเทิร์นนี้อัลติเมทของเราไม่รับผลเอฟเฟกต์เมจิคของคู่แข่ง (สปิริตยังรับ)', () => {
    let s = setup();
    const ult = put(s, 'p1', no('อัลติเมท เจโรนิมอนด์'), 3);
    const spirit = put(s, 'p1', WHITE_SPIRIT, 1);
    const magic = card(s, 'p2', anyOf((c) => c.type === 'magic'), 'hand');
    s.queue = [{ controller: 'p1', sourceId: ult, steps: [{ do: 'immuneAlliesThisTurn', fromTypes: ['magic'], targets: 'ultimate' } as Step], paidWithSoul: false, trashWhenDone: false }];
    s = act(s, { type: 'endMain', player: 'p1' });
    expect(effectBlocker(s, db, magic, ult)).not.toBeNull();
    expect(effectBlocker(s, db, magic, spirit)).toBeNull();
  });

  it('แทงค์ โมบิล เมาส์ Lv2: ถูกทำลายโดยเอฟเฟกต์อัลติเมทของคู่แข่ง = เลือกคงอยู่ในรูปแบบเสื่อมสภาพได้ (เอฟเฟกต์สปิริต = ถูกทำลาย)', () => {
    const run = (fromUltimate: boolean) => {
      let s = setup();
      const tank = put(s, 'p1', no('แทงค์ โมบิล เมาส์'), 3); // Lv2
      const src = put(s, 'p2', fromUltimate ? anyOf((c) => c.type === 'ultimate') : DARIU, 3);
      s.turnPlayer = 'p2';
      s.queue = [{ controller: 'p2', sourceId: src, steps: [{ do: 'destroyChosenOpponent', filter: { types: ['spirit', 'brave'] } }], paidWithSoul: false, trashWhenDone: false }];
      s = act(s, { type: 'endMain', player: 'p2' });
      if (s.choice?.kind === 'card') s = choose(s, tank);
      const asked = s.choice?.kind === 'option' && s.choice.options.some((o) => o.includes('คงอยู่'));
      if (asked) s = option(s, 'แทงค์');
      return { asked, stays: s.players.p1.field.includes(tank), state: s.cards[tank]?.state };
    };
    expect(run(true)).toEqual({ asked: true, stays: true, state: 'exhausted' });
    expect(run(false).stays).toBe(false);
  });

  it('สไตรค์เวิร์ม-เลโอ รีเบิร์ส Lv2: ขณะเซ็ทเบิร์ส BP+5000', () => {
    const s = setup();
    const leo = put(s, 'p1', no('สไตรค์เวิร์ม-เลโอ รีเบิร์ส'), 2);
    const base = currentBp(s, db, leo);
    s.players.p1.burst = card(s, 'p1', no('กราวด์เบรก'), 'hand');
    s.players.p1.hand.pop();
    expect(currentBp(s, db, leo)).toBe(base + 5000);
  });
});

describe('BS22 (BS28 ม่วง)', () => {
  const anyBrave = () => db.all().find((c) => c.type === 'brave' && c.braveCondition && (c.braveCondition.minCost ?? 0) <= 1 && !c.braveCondition.family && !c.braveCondition.ultimateOnly && !c.braveCondition.families)!;

  it('ลีฟวิ่ง การ์กอยล์: สปิริตของคู่แข่งที่มีการ์ดอยู่ใต้ ร่วมร่างไม่ได้', () => {
    const s = setup();
    put(s, 'p1', no('ลีฟวิ่ง การ์กอยล์'), 1);
    const host = put(s, 'p2', DARIU, 1);
    const b = anyBrave();
    expect(braveFits(b, db.get(DARIU), { state: s, db, hostId: host })).toBe(true);
    s.cards[host]!.under = [s.players.p2.deck.shift()!];
    expect(braveFits(b, db.get(DARIU), { state: s, db, hostId: host })).toBe(false);
  });

  it('ลีฟวิ่ง การ์กอยล์: เบรฟที่อยู่เดี่ยวเป็นสปิริตแล้วมีการ์ดใต้ ก็ร่วมร่างไม่ได้', () => {
    const s = setup();
    put(s, 'p1', no('ลีฟวิ่ง การ์กอยล์'), 1);
    s.turnPlayer = 'p2';
    s.phase = 'main';
    const host = put(s, 'p2', DARIU, 1);
    const b = anyBrave();
    const brave = put(s, 'p2', b.cardNo, 1);
    expect(braveFits(b, db.get(DARIU), { state: s, db, hostId: host, braveId: brave })).toBe(true);
    s.cards[brave]!.under = [s.players.p2.deck.shift()!];
    expect(braveFits(b, db.get(DARIU), { state: s, db, hostId: host, braveId: brave })).toBe(false);
    const r = applyAction(s, { type: 'brave', player: 'p2', braveId: brave, hostId: host }, db);
    expect(r.ok ? 'ok' : r.error.code).toBe('INVALID_HOST');
  });

  it('เจ้าหญิงตกสวรรค์ เอลชา Lv2: แอทแท็คสเต็ปของคู่แข่ง การ์ดของคู่แข่งที่มีการ์ดอยู่ใต้ตั้งแต่ 2 ใบ สูญเสียเอฟเฟกต์', () => {
    const s = setup();
    put(s, 'p1', no('เจ้าหญิงตกสวรรค์ เอลชา'), 2);
    const foe = put(s, 'p2', DARIU, 1);
    s.cards[foe]!.under = [s.players.p2.deck.shift()!, s.players.p2.deck.shift()!];
    s.turnPlayer = 'p2';
    s.phase = 'main';
    expect(effectsNegated(s, db, foe)).toBe(false);
    s.phase = 'attack';
    expect(effectsNegated(s, db, foe)).toBe(true);
    s.cards[foe]!.under = s.cards[foe]!.under!.slice(0, 1);
    expect(effectsNegated(s, db, foe)).toBe(false);
  });

  it('เบิร์สเวน่อม [Flash]: ให้ Poison Blade ของสปิริตของเรา 1 ตัวทำงาน (วางการ์ดใต้สปิริตคู่แข่ง)', () => {
    let s = setup();
    const tamuz = put(s, 'p1', no('อัศวินตกสวรรค์ ทามุซ'), 1); // Poison Blade : 1
    put(s, 'p1', DARIU, 1); // ไม่มี Poison Blade
    const foe = put(s, 'p2', DARIU, 1);
    const venom = card(s, 'p1', no('เบิร์สเวน่อม'), 'hand');
    s.queue = [{ controller: 'p1', sourceId: venom, steps: [{ do: 'allyPoisonBlade', count: 1 } as Step], paidWithSoul: false, trashWhenDone: false }];
    s = act(s, { type: 'endMain', player: 'p1' });
    // ผู้สมัครมีแค่ทามุซ
    expect(s.choice?.kind === 'card' && s.choice.candidates).toEqual([tamuz]);
    s = choose(s, tamuz);
    s = settle(s, [foe]);
    expect(s.cards[foe]!.under?.length).toBe(1);
  });

  it('อัลติเมท อาเธอร์ U Trigger: ทำลายสปิริตที่เสื่อมสภาพได้ = ไลฟ์คู่แข่ง 1 เม็ดไปรีเสิร์ฟ', () => {
    let s = setup();
    const art = put(s, 'p1', no('อัลติเมท อาเธอร์'), 1);
    const foe = put(s, 'p2', DARIU, 1);
    s.cards[foe]!.state = 'exhausted';
    const life = s.players.p2.life.length;
    s.queue = [
      {
        controller: 'p1',
        sourceId: art,
        steps: [
          { do: 'destroyChosenOpponent', filter: { types: ['spirit', 'ultimate', 'brave'], state: 'exhausted' } },
          { do: 'ifDestroyed', filter: { types: ['spirit', 'brave'], opponent: true }, steps: [{ do: 'opponentLifeToReserve', count: 1 }] },
        ],
        paidWithSoul: false,
        trashWhenDone: false,
      },
    ];
    s = settle(act(s, { type: 'endMain', player: 'p1' }), [foe]);
    expect(s.players.p2.field).not.toContain(foe);
    expect(s.players.p2.life.length).toBe(life - 1);
  });
});
