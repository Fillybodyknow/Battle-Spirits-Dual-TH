import { describe, expect, it } from 'vitest';
import { loadAllCards, loadBS22Cards, validateDeck } from '@bs/cards';
import type { Step } from '@bs/cards';
import { applyAction, createGame, payableCost, type Action, type GameState, type PlayerId } from '../src';
import { braveFits, burstBlocked, cardLevel, costBlockBan, currentBp, effectBlocker, effectsNegated, lifeShielded, magicBanned } from '../src/rules';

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

  it('เบิร์สเวน่อม [Flash]: Poison Blade ที่สั่งให้ทำงานเล็งอัลติเมทของคู่แข่งได้ (รายงานผู้เล่น: เคยเล็งไม่ได้)', () => {
    let s = setup();
    const tamuz = put(s, 'p1', no('อัศวินตกสวรรค์ ทามุซ'), 1);
    const ult = put(s, 'p2', no('อัลติเมท เจโรนิมอนด์'), 3);
    const venom = card(s, 'p1', no('เบิร์สเวน่อม'), 'hand');
    s.queue = [{ controller: 'p1', sourceId: venom, steps: [{ do: 'allyPoisonBlade', count: 1 } as Step], paidWithSoul: false, trashWhenDone: false }];
    s = act(s, { type: 'endMain', player: 'p1' });
    s = choose(s, tamuz);
    expect(s.choice?.kind === 'card' && s.choice.candidates).toEqual([ult]);
    s = settle(s, [ult]);
    expect(s.cards[ult]!.under?.length).toBe(1);
  });

  it('เบิร์สเวน่อม [Flash] / ออร์คัส Burst: เลือกอัลติเมทของเราที่มี Poison Blade ได้ (เจ้าของโปรเจกต์กำหนด 86.7.0)', () => {
    for (const name of ['เบิร์สเวน่อม', 'อัศวินตกสวรรค์ ออร์คัส']) {
      let s = setup();
      const saturn = put(s, 'p1', no('เทพอัศวินตกสวรรค์ แซทเทิร์น'), 1); // อัลติเมท Lv3 Poison Blade : 2
      const tamuz = put(s, 'p1', no('อัศวินตกสวรรค์ ทามุซ'), 1);
      put(s, 'p2', DARIU, 1);
      const src = card(s, 'p1', no(name), 'hand');
      s.queue = [{ controller: 'p1', sourceId: src, steps: [{ do: 'allyPoisonBlade', count: 1 } as Step], paidWithSoul: false, trashWhenDone: false }];
      s = act(s, { type: 'endMain', player: 'p1' });
      expect(s.choice?.kind === 'card' && [...s.choice.candidates].sort()).toEqual([saturn, tamuz].sort());
    }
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

describe('BS22 (BS28 เขียว)', () => {
  /** ทำ steps ของความสามารถบรรทัด source ของการ์ด (ใส่คิวแล้วเดินต่อจากเมนสเต็ปของ p1) */
  const runAbility = (s: GameState, cardId: string, source: number, prefer: string[] = []) => {
    const ab = db.get(s.cards[cardId]!.cardNo).abilities.find((a) => a.source === source && 'steps' in a) as { steps: Step[] };
    s.turnPlayer = 'p1';
    s.phase = 'main';
    s.queue = [{ controller: s.cards[cardId]!.owner, sourceId: cardId, steps: [...ab.steps], paidWithSoul: false, trashWhenDone: false }];
    return settle(act(s, { type: 'endMain', player: 'p1' }), prefer);
  };

  it('คาเมจูจิ แห่งสี่เกราะสวรรค์: ใส่ในเด็คได้กี่ใบก็ได้', () => {
    const kame = no('คาเมจูจิ แห่งสี่เกราะสวรรค์');
    expect(validateDeck([{ cardNo: kame, count: 37 }, { cardNo: DARIU, count: 3 }], db).valid).toBe(true);
    expect(validateDeck([{ cardNo: kame, count: 36 }, { cardNo: DARIU, count: 4 }], db).valid).toBe(false);
  });

  it('ทานุกริน Rush แดง: เจ็มแดง 1 เม็ด = ทำลายเน็กซัส · 2 เม็ด = ทำลายสปิริต BP ไม่เกิน 4000 ด้วย', () => {
    let s = setup();
    const tanu = put(s, 'p1', no('ทานุกริน'), 1);
    const red = put(s, 'p1', DARIU, 1);
    put(s, 'p1', DARIU, 1);
    const nexus = put(s, 'p2', no('ปราสาทสวรรค์เกราะตระหง่าน'), 0);
    const foe = put(s, 'p2', DARIU, 1);
    const cores = s.cards[red]!.cores.length;
    s = runAbility(s, tanu, 0, [red, nexus, foe]);
    expect(s.players.p2.field).not.toContain(nexus);
    expect(s.players.p2.field).not.toContain(foe);
    expect(s.cards[red]!.cores.length).toBe(cores + 1);
  });

  it('โฮตารุฮิเมะ Lv2: ระหว่างที่สปิริตชื่อ "สี่เกราะสวรรค์" ของเราต่อสู้ คู่แข่งสั่งใช้เบิร์สไม่ได้', () => {
    const s = setup();
    put(s, 'p1', no('โฮตารุฮิเมะ แห่งสี่เกราะสวรรค์'), 2);
    const kame = put(s, 'p1', no('คาเมจูจิ แห่งสี่เกราะสวรรค์'), 1);
    s.turnPlayer = 'p1';
    s.phase = 'attack';
    expect(burstBlocked(s, db, 'p2')).toBe(false);
    s.battle = { attackerId: kame, blockers: [] } as unknown as GameState['battle'];
    expect(burstBlocked(s, db, 'p2')).toBe(true);
  });

  it('ไดโกกุ Lv2: แอทแท็คสเต็ปของเรา สปิริต "สี่เกราะสวรรค์" ถูกทำลายโดยคู่แข่ง = ส่งคอร์ของมัน 1 เม็ดไปแทรช อยู่ต่อแบบฟื้นสภาพ', () => {
    let s = setup();
    put(s, 'p1', no('ไดโกกุ แห่งสี่เกราะสวรรค์'), 3);
    const kame = put(s, 'p1', no('คาเมจูจิ แห่งสี่เกราะสวรรค์'), 2);
    s.cards[kame]!.state = 'exhausted';
    const src = put(s, 'p2', DARIU, 1);
    const atk = put(s, 'p1', DARIU, 1);
    s.turnPlayer = 'p1';
    s.phase = 'attack';
    const trash = s.players.p1.trashCores.length;
    s.queue = [{ controller: 'p2', sourceId: src, steps: [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }], paidWithSoul: false, trashWhenDone: false }];
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: atk });
    if (s.choice?.kind === 'card') s = choose(s, kame);
    s = option(s, 'ส่งคอร์ของ');
    expect(s.players.p1.field).toContain(kame);
    expect(s.cards[kame]!.state).toBe('refresh');
    expect(s.cards[kame]!.cores.length).toBe(1);
    expect(s.players.p1.trashCores.length).toBe(trash + 1);
  });

  it('อัลติเมท เซย์ริวบิ [Intense Quick]: คอร์ในแทรชตั้งแต่ 5 เม็ด = แบ่งวางบนการ์ดในสนาม/รีเสิร์ฟตามต้องการ แล้วอัญเชิญไม่จ่ายคอสต์ใน Flash', () => {
    let s = setup();
    const sho = put(s, 'p1', no('อัลติเมท โชคัตสึเรียว'), 1); // อัลติเมทสีเขียว (เงื่อนไขอัญเชิญ)
    const atk = put(s, 'p1', DARIU, 1);
    const sei = card(s, 'p1', no('อัลติเมท เซย์ริวบิ'), 'hand');
    s.players.p1.reserve = [];
    const trash = Array.from({ length: 5 }, (_, i) => {
      const id = `t22g-trash-${i}`;
      s.cores[id] = { id, owner: 'p1', isSoul: false };
      return id;
    });
    s.players.p1.trashCores = [...trash];
    s.turnPlayer = 'p1';
    s.phase = 'main';
    s = act(s, { type: 'endMain', player: 'p1' });
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: atk });
    if (s.battle?.flash?.priority === 'p2') s = act(s, { type: 'passFlash', player: 'p2' });
    expect(s.battle?.flash?.priority).toBe('p1');
    // คอร์ในแทรชไม่ถึง 5 = ใช้ไม่ได้
    const few = structuredClone(s);
    few.players.p1.trashCores = trash.slice(0, 4);
    expect(applyAction(few, { type: 'summon', player: 'p1', cardId: sei, payment: [], placement: [] }, db).ok).toBe(false);
    s = act(s, { type: 'summon', player: 'p1', cardId: sei, payment: [], placement: [] });
    // แบ่งคอร์ในแทรช 5 เม็ด: โชคัตสึเรียว 2 · รีเสิร์ฟเรา 3
    expect(s.choice?.kind).toBe('distribute');
    if (s.choice?.kind !== 'distribute') return;
    expect(s.choice.candidates).toContain('pile:reserve:p1');
    s = choose(s, { alloc: { [sho]: 2, 'pile:reserve:p1': 3 } } as never);
    expect(s.cards[sho]!.cores).toHaveLength(3);
    expect(s.players.p1.trashCores).toHaveLength(0);
    expect(s.players.p1.reserve).toHaveLength(3);
    // วางคอร์บนเซย์ริวบิ (อัญเชิญไม่จ่ายคอสต์)
    expect(s.choice?.kind).toBe('placeCores');
    s = choose(s, { pay: s.players.p1.reserve.slice(0, 3) } as never);
    expect(s.players.p1.field).toContain(sei);
    expect(s.cards[sei]!.cores).toHaveLength(3);
    expect(s.battle?.flash?.priority).toBe('p2');
  });

  it('ปราสาทสวรรค์เกราะตระหง่าน: สตาร์ทสเต็ป เปิดใบบนสุด "สี่เกราะสวรรค์" = อัญเชิญไม่จ่ายคอสต์ · ใบอื่น = ไว้บนสุดเด็คตามเดิม', () => {
    let s = setup();
    const castle = put(s, 'p1', no('ปราสาทสวรรค์เกราะตระหง่าน'), 0);
    const kame = top(s, 'p1', no('คาเมจูจิ แห่งสี่เกราะสวรรค์'));
    s = runAbility(s, castle, 0, [kame]);
    expect(s.players.p1.field).toContain(kame);
    const other = top(s, 'p1', DARIU);
    s = runAbility(s, castle, 0);
    expect(s.players.p1.deck[0]).toBe(other);
  });

  it('ปราสาทสวรรค์เกราะตระหง่าน Lv2: มีสปิริต "สี่เกราะสวรรค์" = ไม่ถูกทำลายโดยเอฟเฟกต์ของคู่แข่ง', () => {
    let s = setup();
    const castle = put(s, 'p1', no('ปราสาทสวรรค์เกราะตระหง่าน'), 2);
    put(s, 'p1', no('คาเมจูจิ แห่งสี่เกราะสวรรค์'), 1);
    const src = put(s, 'p2', DARIU, 1);
    s.turnPlayer = 'p2';
    s.phase = 'main';
    s.queue = [{ controller: 'p2', sourceId: src, steps: [{ do: 'destroyChosenOpponent', filter: { types: ['nexus'] } }], paidWithSoul: false, trashWhenDone: false }];
    s = settle(act(s, { type: 'endMain', player: 'p2' }), [castle]);
    expect(s.players.p1.field).toContain(castle);
  });

  it('ไบน์ดิ้งรูท เบิร์ส: คู่แข่งทิ้งการ์ดในมือเท่าจำนวนที่เพิ่มขึ้น', () => {
    let s = setup();
    const root = card(s, 'p1', no('ไบน์ดิ้งรูท'), 'hand');
    s.players.p1.hand.pop();
    s.players.p1.burst = root;
    const src = put(s, 'p2', DARIU, 1);
    s.turnPlayer = 'p2';
    s.phase = 'main';
    const hand = s.players.p2.hand.length;
    s.queue = [{ controller: 'p2', sourceId: src, steps: [{ do: 'draw', count: 2 }], paidWithSoul: false, trashWhenDone: false }];
    s = act(s, { type: 'endMain', player: 'p2' });
    s = option(s, 'เปิด Burst');
    if (s.choice?.kind === 'multiCard') s = choose(s, { cards: s.choice.candidates.slice(0, 2) } as never);
    s = settle(s);
    expect(s.players.p2.hand.length).toBe(hand);
  });
});

describe('BS22 (BS28 เหลือง)', () => {
  /** p2 ทิ้งเบิร์สของ p1 ด้วยเอฟเฟกต์ (เมนสเต็ปของ p2) */
  const discardBurst = (s: GameState, burstNo: string) => {
    const b = card(s, 'p1', burstNo, 'hand');
    s.players.p1.hand.pop();
    s.players.p1.burst = b;
    const src = put(s, 'p2', DARIU, 1);
    s.turnPlayer = 'p2';
    s.phase = 'main';
    s.queue = [{ controller: 'p2', sourceId: src, steps: [{ do: 'discardOpponentBurst' }], paidWithSoul: false, trashWhenDone: false }];
    return { s: act(s, { type: 'endMain', player: 'p2' }), b };
  };

  it('ปริ๊นเซส ฮาจิคาซึกิ: เบิร์สเมจิคของเราถูกคู่แข่งทิ้ง = สั่งใช้ได้โดยไม่สนเงื่อนไข', () => {
    let s = setup();
    put(s, 'p1', no('ปริ๊นเซส ฮาจิคาซึกิ'), 1);
    const r = discardBurst(s, no('ไบน์ดิ้งรูท'));
    s = r.s;
    expect(s.choice?.kind === 'option' && s.choice.options.some((o) => o.startsWith('สั่งใช้ Burst'))).toBe(true);
  });

  it('ผู้บัญชาการนักร้อง มิเรฟา: เบิร์สนี้ถูกคู่แข่งทิ้ง = นำสปิริตคู่แข่ง 1 ตัวไปไว้ใต้สุดเด็ค', () => {
    let s = setup();
    const foe = put(s, 'p2', DARIU, 1);
    const r = discardBurst(s, no('ผู้บัญชาการนักร้อง มิเรฟา'));
    s = settle(r.s, [foe]);
    expect(s.players.p2.field).not.toContain(foe);
    expect(s.players.p2.deck.at(-1)).toBe(foe);
    expect(s.players.p1.trashCards).toContain(r.b);
  });

  it('นางฟ้าปืนใหญ่ คาน่อน: เบิร์ส BP-10000 ทั้งหมด ทำลายตัวที่ BP0 · Lv2 BP0 จากเอฟเฟกต์ของเรา = ทำลาย', () => {
    let s = setup();
    const canon = put(s, 'p1', no('นางฟ้าปืนใหญ่ คาน่อน'), 1);
    const small = put(s, 'p2', DARIU, 1);
    const ab = db.get(s.cards[canon]!.cardNo).abilities.find((a) => a.kind === 'burst') as { steps: Step[] };
    s.players.p1.life = s.players.p1.life.slice(0, 3);
    s.turnPlayer = 'p1';
    s.phase = 'main';
    s.queue = [{ controller: 'p1', sourceId: canon, steps: [ab.steps[0]!], paidWithSoul: false, trashWhenDone: false }];
    s = settle(act(s, { type: 'endMain', player: 'p1' }));
    expect(s.players.p2.field).not.toContain(small);
    // Lv2: BP- แบบเลือกเป้าจนเป็น 0 = ทำลาย
    let t = setup();
    const c2 = put(t, 'p1', no('นางฟ้าปืนใหญ่ คาน่อน'), 2);
    const foe = put(t, 'p2', DARIU, 1);
    t.turnPlayer = 'p1';
    t.phase = 'main';
    t.queue = [{ controller: 'p1', sourceId: c2, steps: [{ do: 'debuffChosenOpponent', amount: 3000, filter: { types: ['spirit'] } }], paidWithSoul: false, trashWhenDone: false }];
    t = settle(act(t, { type: 'endMain', player: 'p1' }), [foe]);
    expect(t.players.p2.field).not.toContain(foe);
  });

  it('นักวิชาการภูต ซาเคีย: แอทแท็คสเต็ป สัญลักษณ์ลดคอสต์ของเมจิคในมือถือว่าเป็นสีเหลืองด้วย', () => {
    const s = setup();
    put(s, 'p1', no('นักวิชาการภูต ซาเคีย'), 1); // เจ็มเหลือง 1
    put(s, 'p1', no('คาจิคาจิอุซางิ'), 1); // เจ็มเหลือง 1
    const root = db.get(no('ไบน์ดิ้งรูท')); // เมจิคเขียว คอสต์ 4 ลด เขียว2 อัลติเมท1
    s.turnPlayer = 'p1';
    s.phase = 'main';
    const main = payableCost(s, db, 'p1', root);
    s.phase = 'attack';
    expect(payableCost(s, db, 'p1', root)).toBe(main - 2);
  });

  it('สัตว์ศักดิ์สิทธิ์ ไคจิ Lv2: สัตว์มายาของเราไม่ถูกป้องกันโดยสปิริต Lv1 · เบิร์สเซ็ทอยู่ = Lv2 ด้วย', () => {
    const s = setup();
    put(s, 'p1', no('สัตว์ศักดิ์สิทธิ์ ไคจิ'), 3);
    const usagi = put(s, 'p1', no('คาจิคาจิอุซางิ'), 1);
    const lv1 = put(s, 'p2', DARIU, 1);
    const lv2 = put(s, 'p2', DARIU, 3);
    s.turnPlayer = 'p1';
    s.phase = 'attack';
    expect(costBlockBan(s, db, usagi, lv1)).not.toBeNull();
    expect(costBlockBan(s, db, usagi, lv2)).toBeNull();
    const b = card(s, 'p1', DARIU, 'hand');
    s.players.p1.hand.pop();
    s.players.p1.burst = b;
    expect(costBlockBan(s, db, usagi, lv2)).not.toBeNull();
  });

  it('เคปเพนตันฝึกหัด: สปิริตชื่อ "เพนตัน" ของเราไม่ถูกป้องกันโดยอัลติเมท', () => {
    const s = setup();
    const pen = put(s, 'p1', no('เคปเพนตันฝึกหัด'), 1);
    const ult = put(s, 'p2', no('อัลติเมท คางุยะ'), 1);
    const sp = put(s, 'p2', DARIU, 1);
    s.turnPlayer = 'p1';
    s.phase = 'attack';
    expect(costBlockBan(s, db, pen, ult)).not.toBeNull();
    expect(costBlockBan(s, db, pen, sp)).toBeNull();
  });

  it('บับบลี่คอนฟิวส์: จัดคอร์ของสปิริตคู่แข่ง 2 ตัวใหม่ (ตัวละอย่างน้อย 1)', () => {
    let s = setup();
    const a = put(s, 'p2', DARIU, 1);
    const b = put(s, 'p2', DARIU, 3);
    const src = put(s, 'p1', DARIU, 1);
    s.turnPlayer = 'p1';
    s.phase = 'main';
    s.queue = [{ controller: 'p1', sourceId: src, steps: [{ do: 'rearrangeOpponentCores', count: 2, filter: { types: ['spirit'] } }], paidWithSoul: false, trashWhenDone: false }];
    s = act(s, { type: 'endMain', player: 'p1' });
    s = choose(s, a);
    s = choose(s, b);
    expect(s.choice?.kind).toBe('distribute');
    expect(applyAction(s, { type: 'choose', player: 'p1', pick: { alloc: { [a]: 4, [b]: 0 } } } as Action, db).ok).toBe(false);
    s = choose(s, { alloc: { [a]: 3, [b]: 1 } } as never);
    expect(s.cards[a]!.cores).toHaveLength(3);
    expect(s.cards[b]!.cores).toHaveLength(1);
  });

  it('อัลติเมท คางุยะ U Trigger: นำสปิริต Lv2 ของคู่แข่งทั้งหมดกลับขึ้นมือ แล้วไลฟ์คู่แข่ง 1 เม็ดไปรีเสิร์ฟ', () => {
    let s = setup();
    const kag = put(s, 'p1', no('อัลติเมท คางุยะ'), 2);
    const lv1 = put(s, 'p2', DARIU, 1);
    const lv2 = put(s, 'p2', DARIU, 3);
    const life = s.players.p2.life.length;
    s.turnPlayer = 'p1';
    s.phase = 'main';
    s.queue = [{ controller: 'p1', sourceId: kag, steps: [{ do: 'bounceAllOpponent', filter: { types: ['spirit', 'brave'], minLevel: 2, maxLevel: 2 } }, { do: 'ifBounced', steps: [{ do: 'opponentLifeToReserve', count: 1 }] }], paidWithSoul: false, trashWhenDone: false }];
    s = settle(act(s, { type: 'endMain', player: 'p1' }));
    expect(s.players.p2.field).toContain(lv1);
    expect(s.players.p2.hand).toContain(lv2);
    expect(s.players.p2.life.length).toBe(life - 1);
  });

  it('อัลติเมท ช็อคโกดรา Lv4: แอทแท็คสเต็ปของเรา อัลติเมทสุดยอดมังกรถูกทำลายโดยเอฟเฟกต์ของคู่แข่ง = คงอยู่แบบเสื่อมสภาพ (บังคับ ไม่ถาม)', () => {
    let s = setup();
    const sho = put(s, 'p1', no('อัลติเมท ช็อคโกดรา'), 2);
    const atk = put(s, 'p1', DARIU, 1);
    const src = put(s, 'p2', DARIU, 1);
    s.turnPlayer = 'p1';
    s.phase = 'attack';
    s.queue = [{ controller: 'p2', sourceId: src, steps: [{ do: 'destroyChosenOpponent', filter: { types: ['ultimate'] } }], paidWithSoul: false, trashWhenDone: false }];
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: atk });
    if (s.choice?.kind === 'card') s = choose(s, sho);
    expect(s.choice?.kind === 'option' && s.choice.options.some((o) => o.includes('คงอยู่'))).toBe(false);
    expect(s.players.p1.field).toContain(sho);
    expect(s.cards[sho]!.state).toBe('exhausted');
  });
});

describe('BS22 (BS28 ฟ้า)', () => {
  const run = (s: GameState, sourceId: string, steps: Step[], prefer: string[] = []) => {
    s.queue = [{ controller: s.cards[sourceId]!.owner, sourceId, steps, paidWithSoul: false, trashWhenDone: false }];
    return settle(act(s, { type: s.phase === 'attack' ? 'endAttackStep' : 'endMain', player: s.turnPlayer } as Action), prefer);
  };

  it('สมบัติลับแห่งจักรวรรดิทะเล Lv2: แอทแท็คสเต็ปของเรา ทิ้งการ์ดจากเอฟเฟกต์ของสปิริตสีฟ้าเรา ลดลง 1 ใบ', () => {
    let s = setup();
    put(s, 'p1', no('สมบัติลับแห่งจักรวรรดิทะเล'), 1);
    const coy = put(s, 'p1', no('นักรบสมิง โคโยตี้'), 1);
    s.players.p1.hand = [];
    for (let i = 0; i < 3; i++) card(s, 'p1', DARIU, 'hand');
    s.turnPlayer = 'p1';
    s.phase = 'attack';
    const trash = s.players.p1.trashCards.length;
    s.queue = [{ controller: 'p1', sourceId: coy, steps: [{ do: 'discard', count: 2 }], paidWithSoul: false, trashWhenDone: false }];
    s = settle(act(s, { type: 'declareAttack', player: 'p1', attackerId: put(s, 'p1', DARIU, 1) }));
    expect(s.players.p1.trashCards.length).toBe(trash + 1);
  });

  it('สมบัติลับแห่งจักรวรรดิทะเล 2 ใบ (Lv2): ลดซ้อนกัน ทิ้ง 2 ใบ → ไม่ต้องทิ้ง (ผู้เล่นรายงาน 86.7.2)', () => {
    let s = setup();
    put(s, 'p1', no('สมบัติลับแห่งจักรวรรดิทะเล'), 1);
    put(s, 'p1', no('สมบัติลับแห่งจักรวรรดิทะเล'), 1);
    const coy = put(s, 'p1', no('นักรบสมิง โคโยตี้'), 1);
    s.players.p1.hand = [];
    for (let i = 0; i < 3; i++) card(s, 'p1', DARIU, 'hand');
    s.turnPlayer = 'p1';
    s.phase = 'attack';
    const trash = s.players.p1.trashCards.length;
    s.queue = [{ controller: 'p1', sourceId: coy, steps: [{ do: 'discard', count: 2 }], paidWithSoul: false, trashWhenDone: false }];
    s = settle(act(s, { type: 'declareAttack', player: 'p1', attackerId: put(s, 'p1', DARIU, 1) }));
    expect(s.players.p1.trashCards.length).toBe(trash);
  });

  it('อัลติเมท ดรายแอน Double U Trigger: ฮิต 2 ครั้ง = Lv +2 และฟื้นสภาพ', () => {
    let s = setup();
    const dry = put(s, 'p1', no('อัลติเมท ดรายแอน'), 2); // Lv4
    s.cards[dry]!.state = 'exhausted';
    top(s, 'p2', DARIU);
    top(s, 'p2', DARIU);
    s.turnPlayer = 'p1';
    s.phase = 'main';
    const ab = db.get(s.cards[dry]!.cardNo).abilities.find((a) => a.kind === 'trigger') as { steps: Step[] };
    s = run(s, dry, [...ab.steps]);
    expect(cardLevel(s, db, dry)).toBe(6);
    expect(s.cards[dry]!.state).toBe('refresh');
  });

  it('อัลติเมท ดรายแอน Lv6 จาก Double U Trigger (Lv4 + ฮิต 2): แอทแท็คสเต็ปของเรา อัลติเมทตัวอื่นถือว่าเป็น Lv สูงสุด', () => {
    let s = setup();
    const dry = put(s, 'p1', no('อัลติเมท ดรายแอน'), 2); // Lv4 (คอร์)
    const other = put(s, 'p1', no('อัลติเมท ซีซาร์'), 1); // Lv3
    top(s, 'p2', DARIU);
    top(s, 'p2', DARIU);
    s.turnPlayer = 'p1';
    s.phase = 'main';
    const ab = db.get(s.cards[dry]!.cardNo).abilities.find((a) => a.kind === 'trigger') as { steps: Step[] };
    s = run(s, dry, [...ab.steps]); // จบเมนสเต็ป → แอทแท็คสเต็ปของเรา
    expect(s.phase).toBe('attack');
    expect(cardLevel(s, db, dry)).toBe(6);
    const max = Math.max(...db.get(s.cards[other]!.cardNo).levels.map((l) => l.level));
    expect(cardLevel(s, db, other)).toBe(max);
  });

  it('อัลติเมท ซีซาร์ U Trigger: คู่แข่งข้ามเมนสเต็ปเทิร์นถัดไป ได้เกมละ 1 ครั้ง', () => {
    let s = setup();
    const cz = put(s, 'p1', no('อัลติเมท ซีซาร์'), 4);
    top(s, 'p2', DARIU);
    s.turnPlayer = 'p1';
    s.phase = 'main';
    const ab = db.get(s.cards[cz]!.cardNo).abilities.find((a) => a.kind === 'trigger') as { steps: Step[] };
    s = run(s, cz, [...ab.steps]);
    expect(s.usedOncePerGame).toContain('p1:caesar');
    const skips = JSON.stringify(s).includes('"main"');
    expect(skips).toBe(true);
  });

  it('โกลด์เดียสเวฟ: ทำลายเบรฟของสปิริตร่วมร่างคู่แข่ง แล้วผู้ร่วมร่างนั้นสูญเสียเอฟเฟกต์ในการต่อสู้นี้', () => {
    let s = setup();
    const host = put(s, 'p2', DARIU, 1);
    const bv = brave(s, host, db.all().find((c) => c.type === 'brave')!.cardNo);
    const src = put(s, 'p1', DARIU, 1);
    s.turnPlayer = 'p1';
    s.phase = 'main';
    s.queue = [
      { controller: 'p1', sourceId: src, steps: [{ do: 'destroyOpponentBrave' }, { do: 'negateChosenThisTurn', filter: {}, chosen: true }], paidWithSoul: false, trashWhenDone: false },
    ];
    s = settle(act(s, { type: 'endMain', player: 'p1' }), [bv, host]);
    expect(s.cards[host]!.braves).toHaveLength(0);
    expect(effectsNegated(s, db, host)).toBe(true);
  });

  it('อัลติเมท เอลจิเนียส: เมนสเต็ปของเรา เจ็มอัลติเมทของเราถือว่าเป็นแดง/ฟ้าด้วย (ลดคอสต์)', () => {
    const s = setup();
    put(s, 'p1', no('อัลติเมท เอลจิเนียส'), 1); // เจ็มอัลติเมท 1
    const blue = db.get(no('นักรบสมิง โคโยตี้')); // คอสต์ 3 ลด ฟ้า1 อัลติเมท1
    s.turnPlayer = 'p1';
    s.phase = 'main';
    // เจ็มอัลติเมท 1 เม็ด ลดได้ทั้งช่องฟ้าหรือช่องอัลติเมท (1 เม็ด = 1 ช่อง)
    expect(payableCost(s, db, 'p1', blue)).toBe(2);
    const twin = db.get(no('ทวินเน็คไฮดรา')); // คอสต์ 2 ลด ฟ้า1 (ไม่มีช่องอัลติเมท)
    expect(payableCost(s, db, 'p1', twin)).toBe(1);
    s.phase = 'attack';
    expect(payableCost(s, db, 'p1', twin)).toBe(2);
  });
});

describe('ไวท์โฮล-ดราก้อน (ผู้เล่นรายงาน 86.3.1)', () => {
  it('Flash: ทิ้งเบิร์สของเราที่เซ็ทอยู่จริง แล้วทำลายเน็กซัสคู่แข่ง', () => {
    let s = setup();
    const wh = put(s, 'p1', no('ไวท์โฮล-ดราก้อน'), 2);
    const att = put(s, 'p1', DARIU, 1);
    const nexus = db.all().find((c) => c.type === 'nexus')!.cardNo;
    const nx = put(s, 'p2', nexus, 0);
    const burst = card(s, 'p1', DARIU, 'hand');
    s.players.p1.hand = s.players.p1.hand.filter((x) => x !== burst);
    s.players.p1.burst = burst;
    s = attack(toAttack(s), att);
    if (s.battle!.flash!.priority !== 'p1') s = act(s, { type: 'passFlash', player: 'p2' });
    s = settle(act(s, { type: 'activate', player: 'p1', cardId: wh, source: 1 }), [nx]);
    expect(s.players.p1.burst).toBeNull();
    expect(s.players.p1.trashCards).toContain(burst);
    expect(s.players.p2.field).not.toContain(nx);
  });
});

describe('"เอฟเฟกต์นี้ใช้ได้เทิร์นละ 1 ครั้ง" นับรวมชื่อเดียวกัน (Q217 / Q22627 · ผู้เล่นรายงาน 86.3.1)', () => {
  it('ดาบเทพเพลิงเจิดจ้า 2 ใบ: เซ็ทเบิร์สแล้วจั่วแค่ 1 ใบ', () => {
    let s = setup();
    put(s, 'p1', no('ดาบเทพเพลิงเจิดจ้า'), 0);
    put(s, 'p1', no('ดาบเทพเพลิงเจิดจ้า'), 0);
    const burst = db.all().find((c) => c.abilities.some((a) => a.kind === 'burst'))!.cardNo;
    const b = card(s, 'p1', burst, 'hand');
    const hand = s.players.p1.hand.length;
    s = settle(act(s, { type: 'setBurst', player: 'p1', cardId: b }));
    expect(s.players.p1.hand.length).toBe(hand - 1 + 1);
  });
  it('ป้ายจากข้อความการ์ด: trigger เปลี่ยนเป็น oncePerTurnByName · key markOnce ขึ้นต้น @', () => {
    const koen = db.get(no('ดาบเทพเพลิงเจิดจ้า')).abilities.find((a) => a.kind === 'trigger')!;
    expect(JSON.stringify(koen)).toContain('"@koen-draw"');
    const sky = db.get(no('ซากโบราณน้ำแข็งเวหา สกาย ริโอ')).abilities.find((a) => a.kind === 'trigger') as { oncePerTurn?: true; oncePerTurnByName?: true };
    expect(sky.oncePerTurnByName).toBe(true);
    expect(sky.oncePerTurn).toBeUndefined();
  });
});

describe('เบิร์ส "เมื่อไลฟ์เราไม่เกิน 3, X. หลังจากเอฟเฟกต์นี้ทำงาน, อัญเชิญ" (Q19304 · ผู้เล่นรายงาน 86.4.1)', () => {
  for (const life of [5, 3]) {
    it(`สมิงจักรกลรุ่นใหม่ บลิซซา-ไลก้า: ไลฟ์ ${life} = ${life <= 3 ? 'อัญเชิญ' : 'ไม่อัญเชิญ'}`, () => {
      let s = setup();
      const blz = card(s, 'p1', no('สมิงจักรกลรุ่นใหม่ บลิซซา-ไลก้า'), 'hand');
      s.players.p1.hand = s.players.p1.hand.filter((x) => x !== blz);
      s.players.p1.burst = blz;
      const big = db.all().find((c) => c.type === 'spirit' && c.cost >= 3 && c.abilities.length === 0)!;
      put(s, 'p1', big.cardNo, 1); // เงื่อนไขอัญเชิญ: สปิริตคอสต์ 3 ขึ้นไป
      while (s.players.p1.life.length > life) s.players.p1.trashCores.push(s.players.p1.life.pop()!);
      const atk = put(s, 'p2', DARIU, 1);
      s.turnPlayer = 'p2';
      s.phase = 'main';
      s = act(s, { type: 'endMain', player: 'p2' });
      s = act(s, { type: 'declareAttack', player: 'p2', attackerId: atk });
      s = option(s, 'เปิด Burst');
      s = settle(s, [atk]);
      expect(s.players.p1.field.includes(blz)).toBe(life <= 3);
    });
  }
});

describe('นักรบสมิง อามูร์ (ผลต่อเนื่อง · Rule Manual Ver.17.1 / Q19423 แบบเดียวกัน)', () => {
  it('Lv2: ระหว่างที่อัลติเมท [สุดยอดมังกร] ของเรากำลังต่อสู้ คู่แข่งใช้การ์ดเมจิคไม่ได้ ตั้งแต่ประกาศโจมตี (ไม่ต้องรอเรียงลำดับ)', () => {
    let s = setup();
    s.phase = 'main';
    put(s, 'p1', no('นักรบสมิง อามูร์'), 3);
    const ult = put(s, 'p1', no('อัลติเมท ช็อคโกดรา'), 1);
    const plain = put(s, 'p1', DARIU, 1);
    const magic = db.get(no('อัลติเมทอีเรเซอร์'));
    expect(magicBanned(s, 'p2', db, magic)).toBeFalsy();
    s = attack(toAttack(s), plain);
    expect(magicBanned(s, 'p2', db, magic)).toBeFalsy(); // สปิริตธรรมดาโจมตี
    s = setup();
    s.phase = 'main';
    put(s, 'p1', no('นักรบสมิง อามูร์'), 3);
    const ult2 = put(s, 'p1', no('อัลติเมท ช็อคโกดรา'), 1);
    s = attack(toAttack(s), ult2);
    expect(magicBanned(s, 'p2', db, magic)).toBeTruthy();
    // ผลต่อเนื่อง: อามูร์เพิ่งขึ้น Lv2 กลางการต่อสู้ก็ห้ามทันที (ไม่ใช่เอฟเฟกต์ "เมื่อโจมตี" ที่ต้องเกิดตอนประกาศโจมตี)
    let t = setup();
    t.phase = 'main';
    const amur = put(t, 'p1', no('นักรบสมิง อามูร์'), 1);
    const ult3 = put(t, 'p1', no('อัลติเมท ช็อคโกดรา'), 1);
    t = attack(toAttack(t), ult3);
    expect(magicBanned(t, 'p2', db, magic)).toBeFalsy();
    for (const c of ['amx1', 'amx2']) { t.cores[c] = { id: c, owner: 'p1', isSoul: false }; t.cards[amur]!.cores.push(c); }
    expect(cardLevel(t, db, amur)).toBe(2);
    expect(magicBanned(t, 'p2', db, magic)).toBeTruthy();
    void ult;
  });
});
