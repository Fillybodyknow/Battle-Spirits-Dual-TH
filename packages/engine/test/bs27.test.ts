import { describe, expect, it } from 'vitest';
import { loadAllCards, loadBS27Cards } from '@bs/cards';
import type { Step } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src';
import { baseCost, blockersFor, braveFits, cardLevel, currentBp, extraSymbols, lifeShielded, payableCost } from '../src/rules';

const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const DARIU = no('มุฉะดาริว'); // สีแดง คอสต์ 1 BP 3000 (Core 1/3/5) ไม่มีเอฟเฟกต์
const GOKEN = (n: string) => no(`จักรพรรดิมังกรห้าปราชญ์ ${n}`);

function setup(): GameState {
  const deck = Array<string>(40).fill(DARIU);
  return createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 12, firstPlayerSkipsAttackStep: false } }).state;
}
let seq = 0;
function put(s: GameState, player: PlayerId, cardNo: string, cores: number, soul = false): string {
  const id = `t27-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `t27-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: false };
    return coreId;
  });
  if (soul) {
    const sc = s.players[player].reserve.find((c) => s.cores[c]!.isSoul)!;
    s.players[player].reserve = s.players[player].reserve.filter((c) => c !== sc);
    coreIds[0] = sc;
  }
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function card(s: GameState, player: PlayerId, cardNo: string, zone: 'hand' | 'trashCards' | 'deck'): string {
  const id = `t27-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  if (zone === 'deck') s.players[player].deck.unshift(id);
  else s.players[player][zone].push(id);
  return id;
}
/** คอร์ธรรมดาในแทรชของผู้เล่น n เม็ด */
function trashCores(s: GameState, player: PlayerId, n: number): void {
  for (let i = 0; i < n; i++) {
    const id = `t27-core-${++seq}`;
    s.cores[id] = { id, owner: player, isSoul: false };
    s.players[player].trashCores.push(id);
  }
}
/** ระหว่าง Seal: โซลคอร์ของผู้เล่นไปอยู่หน้าสุดของไลฟ์ */
function seal(s: GameState, player: PlayerId): void {
  const sc = s.players[player].reserve.find((c) => s.cores[c]!.isSoul)!;
  s.players[player].reserve = s.players[player].reserve.filter((c) => c !== sc);
  s.players[player].life.unshift(sc);
}
function act(s: GameState, action: Action): GameState {
  const r = applyAction(s, action, db);
  if (!r.ok) throw new Error(`${action.type}: ${r.error.code} ${r.error.message}`);
  let next = r.state;
  while (next.choice?.kind === 'order') next = act(next, { type: 'choose', player: next.choice.player, pick: 0 });
  return next;
}
const choose = (s: GameState, pick: Extract<Action, { type: 'choose' }>['pick']) => act(s, { type: 'choose', player: s.choice!.player, pick });
const option = (s: GameState, prefix: string) => {
  const c = s.choice!;
  if (c.kind !== 'option') throw new Error(`ไม่ใช่ตัวเลือก: ${c.kind} ${c.prompt}`);
  const i = c.options.findIndex((o) => o.startsWith(prefix));
  if (i < 0) throw new Error(`ไม่มีตัวเลือก "${prefix}": ${c.options.join(' | ')}`);
  return choose(s, i);
};
const queue = (s: GameState, controller: PlayerId, sourceId: string, steps: Step[]) => {
  s.queue = [...s.queue, { controller, sourceId, steps, paidWithSoul: false, trashWhenDone: false }];
};
const run = (s: GameState) => act(s, { type: 'moveCores', player: s.turnPlayer, moves: [] });
const attack = (s: GameState, atk: string) => act(act(s, { type: 'endMain', player: 'p1' }), { type: 'declareAttack', player: 'p1', attackerId: atk });
const normal = (s: GameState, p: PlayerId = 'p1') => s.players[p].reserve.filter((c) => !s.cores[c]!.isSoul);
const costOf = (s: GameState, id: string, base?: number) => payableCost(s, db, s.cards[id]!.owner, db.get(s.cards[id]!.cardNo), base ?? baseCost(s, db, id));
/** อัญเชิญจากมือ (asCost = อัญเชิญในฐานะคอสต์ 5) */
const summon = (s: GameState, id: string, place = 1, asCost = false) => {
  const payment = normal(s).slice(0, costOf(s, id, asCost ? 5 : undefined));
  return act(s, { type: 'summon', player: 'p1', cardId: id, payment, placement: normal(s).filter((c) => !payment.includes(c)).slice(0, place), ...(asCost ? { asCost: true as const } : {}) });
};
/** ตอบคำถามที่เหลือ: เลือกการ์ดใน prefer ก่อน (ไม่มี = ใบแรก / ข้ามถ้าเลือกได้) · ตัวเลือกข้อความ = ขึ้นต้นด้วย opt ถ้ามี ไม่งั้น "ไม่…" */
function resolve(s: GameState, prefer: string[] = [], opt?: string): GameState {
  for (let i = 0; i < 20 && s.choice && !s.winner; i++) {
    const c = s.choice;
    if (c.kind === 'card') {
      const hit = c.candidates.find((x) => prefer.includes(x));
      s = choose(s, hit ?? (c.optional ? null : c.candidates[0]!));
    } else if (c.kind === 'multiCard' && c.budget) {
      // เลือกตามลำดับ prefer เท่าที่งบพอ
      const b = c.budget;
      let sum = 0;
      const want: string[] = [];
      for (const x of prefer) if (c.candidates.includes(x) && sum + (b.values[x] ?? 0) <= b.max) (want.push(x), (sum += b.values[x] ?? 0));
      s = choose(s, { cards: want });
    } else if (c.kind === 'multiCard') {
      const want = [...c.candidates.filter((x) => prefer.includes(x)), ...c.candidates.filter((x) => !prefer.includes(x))].slice(0, c.count);
      s = choose(s, { cards: want });
    } else if (c.kind === 'placeCores') {
      s = choose(s, { pay: normal(s, c.player).slice(0, Math.max(1, c.min)) });
    } else if (c.kind === 'distribute') {
      // แบ่งคอร์: ตัวใน prefer ก่อน (ใส่ทั้งหมดที่ตัวแรก) ไม่งั้นตัวแรก
      const target = c.candidates.find((x) => prefer.includes(x)) ?? c.candidates[0]!;
      s = choose(s, { alloc: { [target]: c.total } });
    } else if (c.kind === 'option') {
      const k = opt ? c.options.findIndex((o) => o.startsWith(opt)) : -1;
      s = choose(s, k >= 0 ? k : Math.max(0, c.options.findIndex((o) => o.startsWith('ไม่'))));
    } else break;
  }
  return s;
}
/** ผ่าน Flash / ไม่ป้องกัน / ไม่ใช้ตัวเลือก จนการต่อสู้จบ */
function finishBattle(s: GameState): GameState {
  for (let i = 0; i < 25 && s.battle; i++) {
    const c = s.choice;
    if (c?.kind === 'option') s = choose(s, Math.max(0, c.options.findIndex((o) => o.startsWith('ไม่'))));
    else if (c?.kind === 'card' && !c.optional) s = choose(s, c.candidates[0]!);
    else if (c) s = choose(s, null);
    else if (s.battle.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    else if (s.battle.step === 'declareBlock') s = act(s, { type: 'noBlock', player: s.turnPlayer === 'p1' ? 'p2' : 'p1' });
    else break;
  }
  return s;
}
const imagineOn = (s: GameState, host: string, side: 'left' | 'right', name: string) => {
  const im = `t27-im-${++seq}`;
  s.cards[im] = { id: im, cardNo: no(name), owner: s.cards[host]!.owner, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [], imagine: { [side]: host } } as never;
  s.cards[host]!.braves.push(im);
  return im;
};
const endTurn = (s: GameState) => act(act(s, { type: 'endMain', player: 'p1' }), { type: 'endAttackStep', player: 'p1' });
const passFlashes = (s: GameState) => {
  for (let i = 0; i < 6 && s.battle?.flash && !s.choice; i++) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
  return s;
};

describe('BS27 (การ์ดพิมพ์ BS36) · แดง', () => {
  it('การ์ดทุกใบผูกสคริปต์ได้ และทุกบรรทัดมีสคริปต์', () => {
    const cards = loadBS27Cards().all();
    expect(cards.length).toBeGreaterThanOrEqual(15);
    for (const c of cards) {
      const covered = new Set(c.abilities.map((a) => a.source));
      c.effects.forEach((_, i) => expect(covered.has(i), `${c.name} บรรทัด ${i + 1}`).toBe(true));
    }
  });

  it('ฮาเดรียนัส: จ่ายคอสต์เดิม = วางเน็กซัสในมือ/แทรชไม่จ่ายคอสต์ · อัญเชิญในฐานะคอสต์ 5 = จ่าย 5 และเอฟเฟกต์อัญเชิญไม่ทำงาน (Q5864)', () => {
    let s = setup();
    const h = card(s, 'p1', GOKEN('ฮาเดรียนัส'), 'hand');
    const nx = card(s, 'p1', no('No.31 เบิร์ดฮันติ้ง'), 'hand');
    const nx2 = card(s, 'p1', no('No.31 เบิร์ดฮันติ้ง'), 'trashCards');
    const before = normal(s).length;
    s = summon(s, h);
    expect(before - normal(s).length).toBe(7 + 1);
    expect(s.choice?.kind).toBe('card');
    s = resolve(s, [nx, nx2]);
    expect(s.players.p1.field).toEqual(expect.arrayContaining([h, nx, nx2]));

    s = setup();
    const h2 = card(s, 'p1', GOKEN('ฮาเดรียนัส'), 'hand');
    card(s, 'p1', no('No.31 เบิร์ดฮันติ้ง'), 'hand');
    const b2 = normal(s).length;
    s = summon(s, h2, 1, true);
    expect(b2 - normal(s).length).toBe(5 + 1);
    expect(s.players.p1.field).toContain(h2);
    expect(s.choice).toBeNull();
    expect(s.log.some((e) => e.type === 'abilityTriggered' && e.cardId === h2)).toBe(false);
  });

  it('ในฐานะคอสต์ 5 ใช้ได้กับการอัญเชิญจากมือทุกทาง: เอฟเฟกต์ "อัญเชิญคอสต์ไม่เกิน 5 จากมือ" เลือกได้ (ไม่จ่าย/จ่าย 5 = ไม่ใช่คอสต์เดิม)', () => {
    // ไม่จ่ายคอสต์
    let s = setup();
    const foe = put(s, 'p2', DARIU, 1);
    const p = card(s, 'p1', GOKEN('ปิอุส'), 'hand');
    const src = put(s, 'p1', DARIU, 1);
    queue(s, 'p1', src, [{ do: 'summonFromHandFree', filter: { types: ['spirit'], maxCost: 5 } }]);
    s = run(s);
    expect(s.choice?.kind === 'card' && s.choice.candidates).toContain(p);
    s = resolve(s, [p, foe]);
    expect(s.players.p1.field).toContain(p);
    expect(s.players.p2.field).toContain(foe); // เอฟเฟกต์ "จ่ายคอสต์เดิม" ไม่ทำงาน
    // จ่ายคอสต์ (เอฟเฟกต์ให้จ่าย) = จ่ายในฐานะคอสต์ 5
    s = setup();
    const foe2 = put(s, 'p2', DARIU, 1);
    const p2 = card(s, 'p1', GOKEN('ปิอุส'), 'hand');
    const src2 = put(s, 'p1', DARIU, 1);
    queue(s, 'p1', src2, [{ do: 'summonFromHand', filter: { types: ['spirit'], maxCost: 5 } }]);
    s = run(s);
    s = choose(s, p2);
    expect(s.choice).toMatchObject({ kind: 'payCost', cost: costOf(s, p2, 5) });
    s = choose(s, { pay: normal(s).slice(0, costOf(s, p2, 5)) });
    s = resolve(s, [p2, foe2]);
    expect(s.players.p1.field).toContain(p2);
    expect(s.players.p2.field).toContain(foe2);
    // ตัวกรองคอสต์ที่ไม่ใช่การอัญเชิญ (เช่น ทิ้งการ์ด) ไม่เห็นเป็นคอสต์ 5
    expect(db.get(GOKEN('ปิอุส')).cost).toBe(8);
  });

  it('ฮาเดรียนัส: การ์ดที่ไม่มี "อัญเชิญในฐานะคอสต์ 5" ใช้ asCost ไม่ได้', () => {
    const s = setup();
    const d = card(s, 'p1', DARIU, 'hand');
    const r = applyAction(s, { type: 'summon', player: 'p1', cardId: d, payment: normal(s).slice(0, 1), placement: normal(s).slice(1, 2), asCost: true }, db);
    expect(r.ok).toBe(false);
  });

  it('ฮาเดรียนัส Lv2: สปิริต [จักรพรรดิมังกรห้าปราชญ์] ทั้งหมดของเราเป็นเลเวลสูงสุด', () => {
    const s = setup();
    const p = put(s, 'p1', GOKEN('ปิอุส'), 1);
    const h = put(s, 'p1', GOKEN('ฮาเดรียนัส'), 1);
    expect(cardLevel(s, db, p)).toBe(1);
    s.cards[h]!.cores.push('x1', 'x2');
    s.cores.x1 = { id: 'x1', owner: 'p1', isSoul: false };
    s.cores.x2 = { id: 'x2', owner: 'p1', isSoul: false };
    expect(cardLevel(s, db, p)).toBe(3);
    expect(cardLevel(s, db, h)).toBe(2);
  });

  it('ปิอุส: จ่ายคอสต์เดิม = ทำลายสปิริตคู่แข่ง BP รวมไม่เกิน 15000 (Q5872)', () => {
    let s = setup();
    const a = put(s, 'p2', DARIU, 3); // Lv2 6000
    const b = put(s, 'p2', DARIU, 3); // 6000
    const c = put(s, 'p2', DARIU, 1); // 3000
    const d = put(s, 'p2', DARIU, 1); // 3000 (เกินงบ)
    const p = card(s, 'p1', GOKEN('ปิอุส'), 'hand');
    s = summon(s, p);
    expect(s.choice).toMatchObject({ kind: 'multiCard', budget: { max: 15000 } });
    s = resolve(s, [a, b, c, d]);
    expect(s.players.p2.field).toEqual([d]);
  });

  it('ปิอุส Lv2: คู่แข่งโจมตี = นำ [จักรพรรดิมังกรห้าปราชญ์] กลับขึ้นมือ แล้วทำลาย BP รวมไม่เกิน BP ของตัวนั้น', () => {
    let s = setup();
    const p = put(s, 'p1', GOKEN('ปิอุส'), 2); // Lv2 8000
    s = endTurn(s);
    const atk = put(s, 'p2', DARIU, 3); // Lv2 6000
    const other = put(s, 'p2', DARIU, 3); // 6000
    s = act(act(s, { type: 'endMain', player: 'p2' }), { type: 'declareAttack', player: 'p2', attackerId: atk });
    s = option(s, 'นำสปิริต [จักรพรรดิมังกรห้าปราชญ์]');
    s = choose(s, p);
    expect(s.players.p1.field).not.toContain(p);
    expect(s.choice).toMatchObject({ kind: 'multiCard', budget: { max: 8000 } });
    s = resolve(s, [atk, other]);
    expect(s.players.p1.hand).toContain(p); // รอแล้วขึ้นมือเมื่อเอฟเฟกต์จบ
    // 8000: ทำลาย 6000 ได้ 1 ตัว (อีกตัวเพิ่มไม่ได้ = เกิน)
    expect(s.players.p2.field).not.toContain(atk);
    expect(s.players.p2.field).toContain(other);
  });

  it('เนอร์วา: จ่ายคอสต์เดิม = เสื่อมสภาพสปิริตทั้งหมดของคู่แข่ง · Lv2 โจมตี = ทำลายเน็กซัสคู่แข่ง', () => {
    let s = setup();
    const a = put(s, 'p2', DARIU, 1);
    const b = put(s, 'p2', DARIU, 1);
    const nx = put(s, 'p2', no('No.31 เบิร์ดฮันติ้ง'), 0);
    const n = card(s, 'p1', GOKEN('เนอร์วา'), 'hand');
    s = summon(s, n, 3);
    expect(s.cards[a]!.state).toBe('exhausted');
    expect(s.cards[b]!.state).toBe('exhausted');
    s = attack(s, n);
    s = resolve(s, [nx], 'ทำลายเน็กซัส');
    expect(s.players.p2.field).not.toContain(nx);
  });

  it('ทราจานุส: จ่ายคอสต์เดิม = คอร์จากแทรชไปไลฟ์ ต่อ [จักรพรรดิมังกรห้าปราชญ์] 1 ตัว (ไลฟ์สูงสุด 5)', () => {
    let s = setup();
    put(s, 'p1', GOKEN('ปิอุส'), 1);
    s.players.p1.life = s.players.p1.life.slice(0, 2);
    trashCores(s, 'p1', 5);
    const t = card(s, 'p1', GOKEN('ทราจานุส'), 'hand');
    s = summon(s, t);
    expect(s.players.p1.life).toHaveLength(4);
    // ไลฟ์ 4 + 2 ตัว = เพิ่มได้แค่ 1 (สูงสุด 5)
    s = setup();
    put(s, 'p1', GOKEN('ปิอุส'), 1);
    s.players.p1.life = s.players.p1.life.slice(0, 4);
    trashCores(s, 'p1', 5);
    s = summon(s, card(s, 'p1', GOKEN('ทราจานุส'), 'hand'));
    expect(s.players.p1.life).toHaveLength(5);
  });

  it('ทราจานุส Lv3: โจมตี = ตีระบุสปิริตที่เสื่อมสภาพได้ (Q5888)', () => {
    let s = setup();
    const t = put(s, 'p1', GOKEN('ทราจานุส'), 3);
    const foe = put(s, 'p2', DARIU, 1);
    s.cards[foe]!.state = 'exhausted';
    s = attack(s, t);
    s = option(s, 'เลือกระบุสปิริต');
    s = resolve(s, [foe]);
    expect(s.battle?.chosenBlockers).toContain(foe);
  });

  it('ออเรลิอุส: จ่ายคอสต์เดิม = ทำลายสปิริต/อัลติเมทคู่แข่งทั้งหมด แล้วอัญเชิญ [ห้าปราชญ์] จากแทรช ในฐานะจ่ายคอสต์เดิม (เอฟเฟกต์ของตัวนั้นทำงาน)', () => {
    let s = setup();
    const a = put(s, 'p2', DARIU, 5);
    const b = put(s, 'p2', DARIU, 1);
    s.players.p1.life = s.players.p1.life.slice(0, 3);
    trashCores(s, 'p1', 3);
    const tr = card(s, 'p1', GOKEN('ทราจานุส'), 'trashCards');
    const x = card(s, 'p1', GOKEN('ออเรลิอุส'), 'hand');
    for (let i = 0; i < 6; i++) put(s, 'p1', DARIU, 1); // เจ็มแดง 6 = ลดคอสต์แดง 5
    s = summon(s, x);
    expect(s.players.p2.field).not.toContain(a);
    expect(s.players.p2.field).not.toContain(b);
    s = resolve(s, [tr]);
    expect(s.players.p1.field).toContain(tr);
    // ทราจานุสที่อัญเชิญจากแทรช: ห้าปราชญ์ 2 ตัว = ไลฟ์ +2
    expect(s.players.p1.life).toHaveLength(5);
  });

  it('ออเรลิอุส: อัญเชิญในฐานะคอสต์ 5 = ไม่ทำลาย / ไม่อัญเชิญจากแทรช', () => {
    let s = setup();
    const a = put(s, 'p2', DARIU, 1);
    const x = card(s, 'p1', GOKEN('ออเรลิอุส'), 'hand');
    s = summon(s, x, 1, true);
    expect(s.players.p2.field).toContain(a);
    expect(s.choice).toBeNull();
  });

  it('ออเรลิอุส Lv2: โจมตี = ทำลายสปิริต BP ตั้งแต่ 6000 ของคู่แข่ง', () => {
    let s = setup();
    const x = put(s, 'p1', GOKEN('ออเรลิอุส'), 3);
    const small = put(s, 'p2', DARIU, 1);
    const big = put(s, 'p2', DARIU, 5);
    s = attack(s, x);
    s = resolve(s, [big]);
    expect(s.players.p2.field).toEqual([small]);
  });

  it('สึโนะวีเซล: แอทแท็คสเต็ปของเรา สปิริตร่วมร่างกับเบรฟที่ไม่มีเจ็ม BP+3000 · [ร่วมร่าง] Lv2 โจมตี = ทำลาย BP ไม่เกิน 5000', () => {
    let s = setup();
    const w = put(s, 'p1', no('สึโนะวีเซล'), 3);
    const host = put(s, 'p1', DARIU, 1);
    imagineOn(s, host, 'right', 'เทพมารเพลิง');
    imagineOn(s, w, 'left', 'เทพมารเพลิง');
    const foe = put(s, 'p2', DARIU, 1);
    const plain = put(s, 'p1', DARIU, 1);
    const symHost = put(s, 'p1', DARIU, 1);
    s.cards[symHost]!.braves.push(card(s, 'p1', no('เทพมารมังกรยุทธ์'), 'hand'));
    s.players.p1.hand = s.players.p1.hand.filter((x) => !s.cards[symHost]!.braves.includes(x));
    expect(currentBp(s, db, host)).toBe(3000 + 4000);
    s = attack(s, w);
    expect(currentBp(s, db, host)).toBe(3000 + 4000 + 3000);
    expect(currentBp(s, db, plain)).toBe(3000); // ไม่ได้ร่วมร่าง
    expect(currentBp(s, db, symHost)).toBe(3000 + 4000); // เบรฟมีเจ็ม = ไม่ได้
    s = resolve(s, [foe]);
    expect(s.players.p2.field).not.toContain(foe);
  });

  it('กอร์โกซอรัส: แอทแท็คสเต็ปของเรา สปิริตร่วมร่างกับเบรฟที่ไม่มีเจ็ม ได้เจ็มแดง +1', () => {
    let s = setup();
    put(s, 'p1', no('กอร์โกซอรัส'), 1);
    const host = put(s, 'p1', DARIU, 1);
    imagineOn(s, host, 'right', 'เทพมารเพลิง');
    expect(extraSymbols(s, db, host).red ?? 0).toBe(0);
    s = attack(s, host);
    expect(extraSymbols(s, db, host).red ?? 0).toBe(1);
  });

  it('ทราเคเนอร์: [สิบมงกุฎ] ของเราไม่กลับขึ้นมือโดยคู่แข่ง · Lv2 โจมตี = จั่ว 1 (ระหว่าง Seal จั่วอีก 1)', () => {
    let s = setup();
    const t = put(s, 'p1', no('ม้าลำดับที่เก้า ทราเคเนอร์'), 2);
    const d = put(s, 'p1', DARIU, 1);
    const foe = put(s, 'p2', DARIU, 1);
    queue(s, 'p2', foe, [{ do: 'bounceOpponent', filter: { types: ['spirit'] } }]);
    s = run(s);
    if (s.choice?.kind === 'card') {
      expect(s.choice.candidates).not.toContain(t);
      s = choose(s, d);
    }
    expect(s.players.p1.field).toContain(t);
    seal(s, 'p1');
    const hand = s.players.p1.hand.length;
    s = attack(s, t);
    expect(s.players.p1.hand.length).toBe(hand + 2);
  });

  it('ฮาฟลิงกัม: อัญเชิญเบรฟ [อิมาจิน] ไม่มีเจ็มจากมือไม่จ่ายคอสต์ = ทำลายเน็กซัสคู่แข่ง', () => {
    let s = setup();
    const im = card(s, 'p1', no('เทพมารเพลิง'), 'hand');
    const nx = put(s, 'p2', no('No.31 เบิร์ดฮันติ้ง'), 0);
    const h = card(s, 'p1', no('ฮาฟลิงกัม'), 'hand');
    s = summon(s, h);
    s = option(s, 'อัญเชิญเบรฟ [อิมาจิน] ที่ไม่มีเจ็ม');
    s = resolve(s, [im, nx]);
    expect(s.players.p1.hand).not.toContain(im);
    expect(s.players.p2.field).not.toContain(nx);
  });

  it('แกลดิเอเตอร์ดราก้อน: เปิด 5 ใบ นำสปิริต [ห้าปราชญ์] 1 ใบขึ้นมือ ที่เหลือลงแทรช · Lv2 โจมตี = ทำลายเน็กซัส', () => {
    let s = setup();
    const top = card(s, 'p1', GOKEN('ปิอุส'), 'deck');
    const g = card(s, 'p1', no('แกลดิเอเตอร์ดราก้อน'), 'hand');
    const trash = s.players.p1.trashCards.length;
    s = summon(s, g, 3);
    s = option(s, 'เปิดการ์ด 5 ใบ');
    s = resolve(s, [top]);
    expect(s.players.p1.hand).toContain(top);
    expect(s.players.p1.trashCards.length).toBe(trash + 4);
    const nx = put(s, 'p2', no('No.31 เบิร์ดฮันติ้ง'), 0);
    s = attack(s, g);
    s = resolve(s, [nx]);
    expect(s.players.p2.field).not.toContain(nx);
  });

  it('เทพมารเพลิง: ร่วมร่างกับสปิริตคอสต์ไม่เกิน 3 เท่านั้น (ทั้งสองฝั่ง)', () => {
    const fire = db.get(no('เทพมารเพลิง'));
    expect(fire.braveCondition).toMatchObject({ maxCost: 3, left: { maxCost: 3 } });
    expect(braveFits(fire, db.get(no('ม้าลำดับที่เก้า ทราเคเนอร์')))).toBe(true);
    expect(braveFits(fire, db.get(no('ฮาฟลิงกัม')))).toBe(false); // คอสต์ 5
  });

  it('เทพมารเพลิง: ร่วมร่างขวา โจมตี = จั่ว 1 · ร่วมร่างซ้าย โจมตี = คอร์จากวอยด์ไปสปิริตเรา', () => {
    let s = setup();
    const r = put(s, 'p1', DARIU, 1);
    imagineOn(s, r, 'right', 'เทพมารเพลิง');
    const hand = s.players.p1.hand.length;
    s = attack(s, r);
    expect(s.players.p1.hand.length).toBe(hand + 1);
    s = setup();
    const l = put(s, 'p1', DARIU, 1);
    imagineOn(s, l, 'left', 'เทพมารเพลิง');
    s = attack(s, l);
    s = resolve(s, [l]);
    expect(s.cards[l]!.cores).toHaveLength(2);
  });

  it('No.31 เบิร์ดฮันติ้ง: แอทแท็คสเต็ปเรา สปิริตร่วมร่าง BP+5000 · มีโซลคอร์ = สปิริตทั้งหมด BP+5000 แทน', () => {
    let s = setup();
    put(s, 'p1', no('No.31 เบิร์ดฮันติ้ง'), 0);
    const host = put(s, 'p1', DARIU, 1);
    imagineOn(s, host, 'right', 'เทพมารเพลิง');
    const plain = put(s, 'p1', DARIU, 1);
    s = attack(s, plain);
    expect(currentBp(s, db, host)).toBe(3000 + 4000 + 5000);
    expect(currentBp(s, db, plain)).toBe(3000);
    s = setup();
    put(s, 'p1', no('No.31 เบิร์ดฮันติ้ง'), 1, true);
    const host2 = put(s, 'p1', DARIU, 1);
    imagineOn(s, host2, 'right', 'เทพมารเพลิง');
    const plain2 = put(s, 'p1', DARIU, 1);
    s = attack(s, plain2);
    expect(currentBp(s, db, plain2)).toBe(8000);
    expect(currentBp(s, db, host2)).toBe(3000 + 4000 + 5000); // ไม่ซ้อน
  });

  it('No.31 เบิร์ดฮันติ้ง Lv2: ไลฟ์เราลดโดยคู่แข่ง = ทำลายสปิริต BP ไม่เกิน 7000 ของคู่แข่ง', () => {
    let s = setup();
    put(s, 'p1', no('No.31 เบิร์ดฮันติ้ง'), 2);
    const foe = put(s, 'p2', DARIU, 1);
    queue(s, 'p2', foe, [{ do: 'opponentLifeToReserve', count: 1 }]);
    s = run(s);
    s = resolve(s, [foe], 'ทำลายสปิริต BP ไม่เกิน 7000');
    expect(s.players.p2.field).not.toContain(foe);
  });

  it('เฟลมแบริเคด: ทำลาย BP ไม่เกิน 3000 ทั้งหมดของคู่แข่ง · ระหว่าง Seal [สิบมงกุฎ] ของเรา 1 ตัวไม่ถูกทำลายจากการเทียบ BP', () => {
    let s = setup();
    const t = put(s, 'p1', no('ม้าลำดับที่เก้า ทราเคเนอร์'), 1); // 3000
    const small = put(s, 'p2', DARIU, 1);
    const big = put(s, 'p2', DARIU, 5); // 6000
    const m = card(s, 'p1', no('เฟลมแบริเคด'), 'hand');
    seal(s, 'p1');
    s = attack(s, t);
    s = passFlashes(s);
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: big });
    if (s.battle?.flash?.priority === 'p2') s = act(s, { type: 'passFlash', player: 'p2' });
    s = act(s, { type: 'useMagic', player: 'p1', cardId: m, payment: normal(s).slice(0, costOf(s, m)), timing: 'flash' });
    s = resolve(s, [t]);
    expect(s.players.p2.field).not.toContain(small);
    s = finishBattle(s);
    expect(s.players.p1.field).toContain(t);
    expect(s.players.p2.field).toContain(big);
  });

  it('เรเดียนท์-เพกาซัส: เปิด 5 ใบ นำเบรฟ 1 + สปิริต [จักรพรรดิเทพ] 1 ขึ้นมือ · [ร่วมร่าง] ถูกป้องกันโดย BP ไม่เกิน 10000 = ไลฟ์คู่แข่ง -1', () => {
    let s = setup();
    const br = card(s, 'p1', no('เทพมารเพลิง'), 'deck');
    const peg = card(s, 'p1', no('สัตว์สวรรค์ลำดับที่เจ็ด เรเดียนท์-เพกาซัส'), 'hand');
    s = summon(s, peg, 2);
    s = option(s, 'เปิดการ์ด 5 ใบ');
    s = resolve(s, [br]);
    expect(s.players.p1.hand).toContain(br);
    s = setup();
    const p = put(s, 'p1', no('สัตว์สวรรค์ลำดับที่เจ็ด เรเดียนท์-เพกาซัส'), 2);
    imagineOn(s, p, 'right', 'เทพมารเพลิง');
    const foe = put(s, 'p2', DARIU, 1);
    const life = s.players.p2.life.length;
    s = attack(s, p);
    s = option(s, 'เลือกระบุสปิริต');
    s = resolve(s, [foe]);
    s = finishBattle(s);
    expect(s.players.p2.life).toHaveLength(life - 1);
  });
});

describe('BS27 (การ์ดพิมพ์ BS36) · ขาว', () => {
  const RED_DESTROYER = no('มังกรหอกวิญญาณ ฮิซาเมะ'); // สปิริตแดง (ต้นเหตุเอฟเฟกต์ของคู่แข่ง)
  /** สลับเป็นเทิร์นของ p2 ที่เมนสเต็ป (ตั้งค่าตรง) */
  const p2Turn = (s: GameState) => {
    s.turnPlayer = 'p2';
    s.phase = 'main';
    s.turn = 2;
  };
  const p2Attack = (s: GameState, atk: string) => act(act(s, { type: 'endMain', player: 'p2' }), { type: 'declareAttack', player: 'p2', attackerId: atk });

  it('บีม-อะแคท: ร่วมร่างกับเบรฟที่ไม่มีเจ็ม = ไม่รับผลเอฟเฟกต์ของสปิริตคู่แข่ง', () => {
    let s = setup();
    const a = put(s, 'p1', no('บีม-อะแคท'), 1);
    const other = put(s, 'p1', DARIU, 1);
    const src = put(s, 'p2', RED_DESTROYER, 1);
    queue(s, 'p2', src, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }]);
    s = run(s);
    expect(s.choice?.kind === 'card' && s.choice.candidates).toContain(a);
    s = setup();
    const b = put(s, 'p1', no('บีม-อะแคท'), 1);
    imagineOn(s, b, 'right', 'เทพมารเพลิง');
    put(s, 'p1', DARIU, 1);
    const src2 = put(s, 'p2', RED_DESTROYER, 1);
    queue(s, 'p2', src2, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }]);
    s = run(s);
    expect(s.choice?.kind === 'card' && s.choice.candidates).not.toContain(b);
    void other;
  });

  it('เซเบอร์-โฟเนอุส: [ร่วมร่าง] โจมตี = นำสปิริตคอสต์ไม่เกิน 5 ของคู่แข่งกลับขึ้นมือ', () => {
    let s = setup();
    const f = put(s, 'p1', no('เซเบอร์-โฟเนอุส'), 1);
    imagineOn(s, f, 'right', 'เทพมารเพลิง');
    const foe = put(s, 'p2', DARIU, 1);
    s = attack(s, f);
    s = resolve(s, [foe]);
    expect(s.players.p2.hand).toContain(foe);
  });

  it('อินโดโคเทริอุมาร์: Heavy Shield แดง/เหลือง · Lv2 เริ่มแอทแท็คสเต็ปคู่แข่ง = ระบุตัวที่ต้องโจมตีก่อน', () => {
    let s = setup();
    const i = put(s, 'p1', no('สมิงจักรกลลำดับที่สอง อินโดโคเทริอุมาร์'), 2);
    const d = put(s, 'p1', DARIU, 1);
    const src = put(s, 'p2', RED_DESTROYER, 1);
    queue(s, 'p2', src, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }]);
    s = run(s);
    if (s.choice?.kind === 'card') {
      expect(s.choice.candidates).not.toContain(i);
      s = choose(s, d);
    }
    expect(s.players.p1.field).toContain(i);
    s = endTurn(s);
    const foe = put(s, 'p2', DARIU, 1);
    const foe2 = put(s, 'p2', DARIU, 1);
    s = act(s, { type: 'endMain', player: 'p2' });
    s = resolve(s, [foe2]);
    expect(s.forcedAttack?.attackerId).toBe(foe2);
    expect(applyAction(s, { type: 'declareAttack', player: 'p2', attackerId: foe }, db).ok).toBe(false);
  });

  it('อาคาชิกการ์ด: ตัวนี้ + สปิริตร่วมร่างกับเบรฟไม่มีเจ็ม ได้ Heavy Shield ม่วง/เขียว · Lv2 แอทแท็คสเต็ปคู่แข่ง [มนุษย์จักรกล]/[สมิงจักรกล] BP+5000', () => {
    const s = setup();
    const a = put(s, 'p1', no('อาคาชิกการ์ด'), 3);
    const host = put(s, 'p1', DARIU, 1);
    imagineOn(s, host, 'right', 'เทพมารเพลิง');
    const purple = put(s, 'p2', no('กองทหารรับจ้างทะเล สุนะ-เมรี่'), 1);
    void purple;
    const beast = put(s, 'p1', no('บีม-อะแคท'), 1);
    expect(currentBp(s, db, beast)).toBe(1000);
    s.turnPlayer = 'p2';
    s.phase = 'attack';
    expect(currentBp(s, db, beast)).toBe(6000);
    expect(currentBp(s, db, a)).toBe(5000 + 5000);
    expect(currentBp(s, db, host)).toBe(3000 + 4000); // ไม่ใช่เผ่าจักรกล
  });

  it('เฮอร์วอร์ / ทรูด: ป้องกันได้แม้เสื่อมสภาพ · ทรูดหรือเฮอร์วอร์โจมตี = นำสปิริตที่ไม่ได้ร่วมร่างของคู่แข่งกลับขึ้นมือ', () => {
    let s = setup();
    const h = put(s, 'p1', no('จักรกลรบลำดับที่สี่ เฮอร์วอร์'), 1);
    const t = put(s, 'p1', no('จักรกลรบลำดับที่สี่ ทรูด'), 1);
    const plain = put(s, 'p1', DARIU, 1);
    for (const id of [h, t, plain]) s.cards[id]!.state = 'exhausted';
    s.turnPlayer = 'p2';
    s.phase = 'attack';
    const bl = blockersFor(s, db, 'p1');
    expect(bl).toEqual(expect.arrayContaining([h, t]));
    expect(bl).not.toContain(plain);
    s = setup();
    const h2 = put(s, 'p1', no('จักรกลรบลำดับที่สี่ เฮอร์วอร์'), 1);
    put(s, 'p1', no('จักรกลรบลำดับที่สี่ ทรูด'), 1);
    const foe = put(s, 'p2', DARIU, 1);
    const bravedFoe = put(s, 'p2', DARIU, 1);
    imagineOn(s, bravedFoe, 'right', 'เทพมารเพลิง');
    s = attack(s, h2);
    expect(s.choice?.kind === 'card' && s.choice.candidates).toEqual([foe]);
    s = resolve(s, [foe]);
    expect(s.players.p2.hand).toContain(foe);
  });

  it('ดริลลาสมอส: ระบุกี่ตัวก็ได้ ต้องโจมตีในเทิร์นนี้ (จบแอทแท็คสเต็ปไม่ได้จนกว่าจะโจมตี)', () => {
    let s = setup();
    put(s, 'p1', no('สมิงจักรกลลำดับที่สอง ดริลลาสมอส'), 2);
    s = endTurn(s);
    const a = put(s, 'p2', DARIU, 1);
    const b = put(s, 'p2', DARIU, 1);
    const c = put(s, 'p2', DARIU, 1);
    s = act(s, { type: 'endMain', player: 'p2' });
    s = choose(s, a);
    s = choose(s, b);
    s = choose(s, null);
    expect(applyAction(s, { type: 'endAttackStep', player: 'p2' }, db).ok).toBe(false);
    s = finishBattle(act(s, { type: 'declareAttack', player: 'p2', attackerId: a }));
    s = finishBattle(act(s, { type: 'declareAttack', player: 'p2', attackerId: b }));
    expect(applyAction(s, { type: 'endAttackStep', player: 'p2' }, db).ok).toBe(true);
    void c;
  });

  it('ดริลลาสมอส: ระหว่าง Seal ป้องกันแล้วทำลายเฉพาะสปิริตคู่แข่งจากการเทียบ BP = ไลฟ์คู่แข่ง -1', () => {
    let s = setup();
    const d = put(s, 'p1', no('สมิงจักรกลลำดับที่สอง ดริลลาสมอส'), 1); // 5000
    s.cards[d]!.state = 'exhausted';
    seal(s, 'p1');
    s = endTurn(s);
    const atk = put(s, 'p2', DARIU, 1);
    s = act(s, { type: 'endMain', player: 'p2' });
    s = resolve(s);
    s = act(s, { type: 'declareAttack', player: 'p2', attackerId: atk });
    s = passFlashes(s);
    const life = s.players.p2.life.length;
    s = act(s, { type: 'declareBlock', player: 'p1', blockerId: d });
    s = finishBattle(s);
    expect(s.players.p2.field).not.toContain(atk);
    expect(s.players.p2.life).toHaveLength(life - 1);
  });

  it('แกทลิ่งโพลาร์: แอทแท็คสเต็ปของเรา สปิริตร่วมร่างกับเบรฟไม่มีเจ็ม ไม่ถูกป้องกันโดยสปิริต', () => {
    let s = setup();
    put(s, 'p1', no('แกทลิ่งโพลาร์'), 1);
    const host = put(s, 'p1', DARIU, 1);
    imagineOn(s, host, 'right', 'เทพมารเพลิง');
    const plain = put(s, 'p1', DARIU, 1);
    put(s, 'p2', DARIU, 1);
    s = passFlashes(attack(s, host));
    expect(blockersFor(s, db, 'p2')).toEqual([]);
    s = finishBattle(s);
    s = passFlashes(act(s, { type: 'declareAttack', player: 'p1', attackerId: plain }));
    expect(blockersFor(s, db, 'p2')).toHaveLength(1);
  });

  it('เทพมารหมาป่า: ขวา โจมตี BP+5000 · ซ้าย ป้องกัน BP+5000', () => {
    let s = setup();
    const r = put(s, 'p1', DARIU, 1);
    imagineOn(s, r, 'right', 'เทพมารหมาป่า');
    s = attack(s, r);
    expect(currentBp(s, db, r)).toBe(3000 + 3000 + 5000);
  });

  it('เทพมารเงินวิญญาณ: ขวา ไม่ถูกป้องกันโดยสปิริตที่ไม่ได้ร่วมร่าง · ซ้าย ไม่ถูกป้องกันโดยสปิริต Lv1/Lv2', () => {
    let s = setup();
    const r = put(s, 'p1', no('อาคาชิกการ์ด'), 1); // คอสต์ 4
    imagineOn(s, r, 'right', 'เทพมารเงินวิญญาณ');
    const plain = put(s, 'p2', DARIU, 1);
    const braveFoe = put(s, 'p2', DARIU, 1);
    imagineOn(s, braveFoe, 'right', 'เทพมารเพลิง');
    s = passFlashes(attack(s, r));
    expect(blockersFor(s, db, 'p2')).toEqual([braveFoe]);
    s = setup();
    const l = put(s, 'p1', no('อาคาชิกการ์ด'), 1);
    imagineOn(s, l, 'left', 'เทพมารเงินวิญญาณ');
    put(s, 'p2', DARIU, 3); // Lv2
    const lv3 = put(s, 'p2', DARIU, 5);
    s = passFlashes(attack(s, l));
    expect(blockersFor(s, db, 'p2')).toEqual([lv3]);
    void plain;
  });

  it('No.28: วางปกติ = เบรฟ 1 ใบ · จ่ายด้วยโซลคอร์ = เบรฟ + สปิริต [มนุษย์จักรกล] · Lv2 คู่แข่งโจมตี = คอร์จากวอยด์ไป [มนุษย์จักรกล]', () => {
    let s = setup();
    const br = card(s, 'p1', no('เทพมารเพลิง'), 'deck');
    const man = card(s, 'p1', no('อาคาชิกการ์ด'), 'deck');
    const nx = card(s, 'p1', no('No.28 โซลเจอร์สโตร์เฮาส์'), 'hand');
    const soul = s.players.p1.reserve.find((c) => s.cores[c]!.isSoul)!;
    const pay = [soul, ...normal(s).slice(0, costOf(s, nx) - 1)];
    s = act(s, { type: 'deployNexus', player: 'p1', cardId: nx, payment: pay, placement: [] });
    s = resolve(s, [br, man]);
    expect(s.players.p1.hand).toEqual(expect.arrayContaining([br, man]));
    s = setup();
    const br2 = card(s, 'p1', no('เทพมารเพลิง'), 'deck');
    const man2 = card(s, 'p1', no('อาคาชิกการ์ด'), 'deck');
    const nx2 = card(s, 'p1', no('No.28 โซลเจอร์สโตร์เฮาส์'), 'hand');
    s = act(s, { type: 'deployNexus', player: 'p1', cardId: nx2, payment: normal(s).slice(0, costOf(s, nx2)), placement: [] });
    s = resolve(s, [br2, man2]);
    expect(s.players.p1.hand).toContain(br2);
    expect(s.players.p1.hand).not.toContain(man2);
  });

  it('ดรีมแบริเออร์: นำสปิริตคู่แข่งกลับมือ · อิมาจินร่วมร่าง 2 ตัว = ในเทิร์นนี้ไลฟ์เราไม่ลด (รวมเอฟเฟกต์)', () => {
    let s = setup();
    const x = put(s, 'p1', DARIU, 1);
    const y = put(s, 'p1', DARIU, 1);
    const im = imagineOn(s, x, 'right', 'เทพมารเพลิง');
    s.cards[im]!.imagine = { right: x, left: y };
    s.cards[y]!.braves.push(im);
    const foe = put(s, 'p2', DARIU, 1);
    const m = card(s, 'p1', no('ดรีมแบริเออร์'), 'hand');
    s = resolve(attack(s, x));
    if (s.battle?.flash?.priority === 'p2') s = act(s, { type: 'passFlash', player: 'p2' });
    s = act(s, { type: 'useMagic', player: 'p1', cardId: m, payment: normal(s).slice(0, costOf(s, m)), timing: 'flash' });
    s = resolve(s, [foe]);
    expect(s.players.p2.hand).toContain(foe);
    const life = s.players.p1.life.length;
    const src = put(s, 'p2', DARIU, 1);
    queue(s, 'p2', src, [{ do: 'opponentLifeToReserve', count: 2 }]);
    s = act(s, { type: 'passFlash', player: s.battle!.flash!.priority });
    expect(s.players.p1.life).toHaveLength(life);
  });

  it('แมมโม-อีจิส: อัญเชิญ = คอร์จากวอยด์ต่อการ์ดในมือคู่แข่ง · [ร่วมร่าง] กับ [อิมาจิน] โจมตี = นำสปิริตคู่แข่งกลับมือเพื่อฟื้นสภาพ', () => {
    let s = setup();
    const m = card(s, 'p1', no('เทพรวมร่างจักรกลลำดับที่หก แมมโม-อีจิส'), 'hand');
    const oppHand = s.players.p2.hand.length;
    s = summon(s, m);
    expect(s.cards[m]!.cores).toHaveLength(1 + oppHand);
    s = setup();
    const m2 = put(s, 'p1', no('เทพรวมร่างจักรกลลำดับที่หก แมมโม-อีจิส'), 2);
    s.cards[m2]!.braves.push(card(s, 'p1', no('เทพมารหมาป่า'), 'hand'));
    s.players.p1.hand = s.players.p1.hand.filter((x) => !s.cards[m2]!.braves.includes(x));
    const foe = put(s, 'p2', DARIU, 1);
    s = attack(s, m2);
    s = option(s, 'นำสปิริตของคู่แข่ง');
    s = resolve(s, [foe]);
    expect(s.players.p2.hand).toContain(foe);
    expect(s.cards[m2]!.state).toBe('refresh');
  });

  it('เมโทรโพลิสตา: เทิร์นคู่แข่ง ทิ้งเด็คเรา 3 ใบ = เอฟเฟกต์เมจิค/เบิร์สของคู่แข่งไร้ผล (เทิร์นละ 1 ครั้ง)', () => {
    let s = setup();
    put(s, 'p1', no('มังกรต้นกำเนิดแห่งหิมะ เมโทรโพลิสตา'), 1);
    const mine = put(s, 'p1', DARIU, 1);
    p2Turn(s);
    const DRAW = no('เอ็มเพอเรอร์ดรอว์'); // [Main] จั่ว 2
    const m = card(s, 'p2', DRAW, 'hand');
    const deck = s.players.p1.deck.length;
    s = act(s, { type: 'useMagic', player: 'p2', cardId: m, payment: normal(s, 'p2').slice(0, costOf(s, m)), timing: 'main' });
    const hand = s.players.p2.hand.length;
    s = option(s, 'ทิ้งใบบนสุดเด็คเรา 3 ใบ');
    s = resolve(s);
    expect(s.players.p2.hand).toHaveLength(hand);
    expect(s.players.p1.deck).toHaveLength(deck - 3);
    // ครั้งที่ 2 ในเทิร์นเดียวกัน = ใช้ไม่ได้
    const m2 = card(s, 'p2', DRAW, 'hand');
    s = act(s, { type: 'useMagic', player: 'p2', cardId: m2, payment: normal(s, 'p2').slice(0, costOf(s, m2)), timing: 'main' });
    const hand2 = s.players.p2.hand.length;
    expect(s.choice).toBeNull();
    expect(hand2).toBeGreaterThanOrEqual(hand + 1);
    void mine;
  });

  it('เมโทรโพลิสตา: เอฟเฟกต์เบิร์สของคู่แข่งไร้ผลก่อนทำงาน', () => {
    let s = setup();
    put(s, 'p1', no('มังกรต้นกำเนิดแห่งหิมะ เมโทรโพลิสตา'), 1);
    p2Turn(s);
    const b = card(s, 'p2', DARIU, 'hand');
    s.players.p2.hand = s.players.p2.hand.filter((x) => x !== b);
    s.players.p2.burst = b;
    const hand = s.players.p2.hand.length;
    queue(s, 'p2', b, [{ do: 'openBurst' } as Step, { do: 'draw', count: 2 }]);
    s = run(s);
    s = option(s, 'ทิ้งใบบนสุดเด็คเรา 3 ใบ');
    s = resolve(s);
    expect(s.players.p2.hand).toHaveLength(hand);
  });

  it('เมโทรโพลิสตา: ระหว่าง Seal Lv2 หลังแอทแท็คสเต็ปของเรา = รีเฟรชสเต็ปอีกครั้ง · Lv3 ระหว่าง Seal ไม่รับผลเอฟเฟกต์ของคู่แข่ง', () => {
    let s = setup();
    const x = put(s, 'p1', no('มังกรต้นกำเนิดแห่งหิมะ เมโทรโพลิสตา'), 2);
    seal(s, 'p1');
    s = finishBattle(attack(s, x));
    expect(s.cards[x]!.state).toBe('exhausted');
    s = act(s, { type: 'endAttackStep', player: 'p1' });
    expect(s.cards[x]!.state).toBe('refresh');
    s = setup();
    const y = put(s, 'p1', no('มังกรต้นกำเนิดแห่งหิมะ เมโทรโพลิสตา'), 4);
    const d = put(s, 'p1', DARIU, 1);
    seal(s, 'p1');
    const src = put(s, 'p2', RED_DESTROYER, 1);
    queue(s, 'p2', src, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }]);
    s = run(s);
    expect(s.choice?.kind === 'card' && s.choice.candidates).toEqual([d]);
    void y;
  });
});

describe('BS27 (การ์ดพิมพ์ BS36) · ม่วง', () => {
  const RED_DESTROYER = no('มังกรหอกวิญญาณ ฮิซาเมะ');
  const coresOf = (s: GameState, id: string) => s.cards[id]!.cores.length;

  it('อุโรดร้า: สปิริต [มังกรมรณะ] ตัวอื่นของเราถูกอัญเชิญ = คอร์สปิริตคู่แข่ง 1 เม็ดไปรีเสิร์ฟ (ตัวเองลงไม่นับ) · [ร่วมร่าง] Lv2 BP+3000', () => {
    let s = setup();
    const foe = put(s, 'p2', DARIU, 3);
    const u = card(s, 'p1', no('อุโรดร้า'), 'hand');
    s = summon(s, u);
    expect(coresOf(s, foe)).toBe(3);
    const f = card(s, 'p1', no('ฟลูออไรต์-ดราก้อน'), 'hand');
    for (let i = 0; i < 8; i++) put(s, 'p1', DARIU, 0);
    s = resolve(summon(s, f), [foe]);
    expect(coresOf(s, foe)).toBe(2);
    const t = setup();
    const u2 = put(t, 'p1', no('อุโรดร้า'), 3);
    expect(currentBp(t, db, u2)).toBe(3000);
    imagineOn(t, u2, 'right', 'เทพมารภูต');
    expect(currentBp(t, db, u2)).toBe(3000 + 2000 + 3000);
  });

  it('สตีมสเนค: สปิริตร่วมร่างกับเบรฟไม่มีเจ็ม ไม่เสื่อมสภาพโดยเอฟเฟกต์ของคู่แข่ง', () => {
    let s = setup();
    put(s, 'p1', no('สตีมสเนค'), 1);
    const host = put(s, 'p1', DARIU, 1);
    imagineOn(s, host, 'right', 'เทพมารภูต');
    const plain = put(s, 'p1', DARIU, 1);
    const src = put(s, 'p2', DARIU, 1);
    queue(s, 'p2', src, [{ do: 'exhaustAllOpponent', filter: { types: ['spirit'] } }]);
    s = run(s);
    expect(s.cards[host]!.state).toBe('refresh');
    expect(s.cards[plain]!.state).toBe('exhausted');
  });

  it('เรดไรเดอร์ Lv2: โจมตี = คอร์สปิริตคู่แข่ง 1 เม็ด ต่อ [จักรพรรดิเทพ]/[สิบมงกุฎ] ของเรา 1 ตัว', () => {
    let s = setup();
    const r = put(s, 'p1', no('มังกรสี่อัศวินลำดับที่ห้า เรดไรเดอร์'), 3);
    put(s, 'p1', no('ม้าลำดับที่เก้า ทราเคเนอร์'), 1);
    const foe = put(s, 'p2', DARIU, 5);
    s = resolve(attack(s, r), [foe]);
    expect(coresOf(s, foe)).toBe(3);
  });

  it('ปลาควันม่วง: [ร่วมร่าง] โจมตี = คอร์ 2 เม็ดจากสปิริตคู่แข่ง 1 ตัว', () => {
    let s = setup();
    const f = put(s, 'p1', no('ปลาควันม่วง'), 1);
    imagineOn(s, f, 'right', 'เทพมารภูต');
    const foe = put(s, 'p2', DARIU, 5);
    s = resolve(attack(s, f), [foe]);
    expect(coresOf(s, foe)).toBe(5 - 1 - 2); // เทพมารภูต ขวา 1 + ปลาควันม่วง 2
  });

  it('เจ็ท-เดอะ-ริปเปอร์: โจมตี = ทำลายสปิริตคอร์ไม่เกิน 2 เพื่อจั่ว 1 · ระหว่าง Seal: เอฟเฟกต์ [มังกรมรณะ] ของเราทำลาย/ทำให้สูญสลาย = ไลฟ์คู่แข่ง -1', () => {
    let s = setup();
    const j = put(s, 'p1', no('มังกรยมทูตลำดับที่เก้า เจ็ท-เดอะ-ริปเปอร์'), 2);
    const foe = put(s, 'p2', DARIU, 1);
    seal(s, 'p1');
    const life = s.players.p2.life.length;
    const hand = s.players.p1.hand.length;
    s = attack(s, j);
    s = option(s, 'ทำลายสปิริต');
    s = resolve(s, [foe]);
    expect(s.players.p2.field).not.toContain(foe);
    expect(s.players.p1.hand.length).toBe(hand + 1);
    expect(s.players.p2.life).toHaveLength(life - 1);
    // สูญสลายโดยเอฟเฟกต์ของ [มังกรมรณะ] ตัวอื่น (อุโรดร้า)
    const t = setup();
    put(t, 'p1', no('มังกรยมทูตลำดับที่เก้า เจ็ท-เดอะ-ริปเปอร์'), 2);
    const uro = put(t, 'p1', no('อุโรดร้า'), 1);
    seal(t, 'p1');
    const foe2 = put(t, 'p2', DARIU, 1);
    const life2 = t.players.p2.life.length;
    queue(t, 'p1', uro, [{ do: 'removeOpponentCores', count: 1, filter: { types: ['spirit'] } }]);
    let u = resolve(run(t), [foe2]);
    expect(u.players.p2.field).not.toContain(foe2);
    expect(u.players.p2.life).toHaveLength(life2 - 1);
    // ไม่ Seal = ไม่ลด
    const v = setup();
    put(v, 'p1', no('มังกรยมทูตลำดับที่เก้า เจ็ท-เดอะ-ริปเปอร์'), 2);
    const uro3 = put(v, 'p1', no('อุโรดร้า'), 1);
    const foe3 = put(v, 'p2', DARIU, 1);
    const life3 = v.players.p2.life.length;
    queue(v, 'p1', uro3, [{ do: 'removeOpponentCores', count: 1, filter: { types: ['spirit'] } }]);
    u = resolve(run(v), [foe3]);
    expect(u.players.p2.life).toHaveLength(life3);
  });

  it('ไวท์ไรเดอร์: อัญเชิญ = คอร์ 2 เม็ดจากสปิริต/อัลติเมทคู่แข่ง · Lv2 อัญเชิญ [มังกรมรณะ] จ่ายด้วยคอร์รีเสิร์ฟคู่แข่งได้', () => {
    let s = setup();
    const foe = put(s, 'p2', DARIU, 3);
    const w = card(s, 'p1', no('มังกรสี่อัศวินลำดับที่ห้า ไวท์ไรเดอร์'), 'hand');
    s = resolve(summon(s, w), [foe]);
    expect(coresOf(s, foe)).toBe(1);
    s = setup();
    put(s, 'p1', no('มังกรสี่อัศวินลำดับที่ห้า ไวท์ไรเดอร์'), 2);
    const sk = card(s, 'p1', no('สกัลดราก้อน'), 'hand');
    const oppNormal = s.players.p2.reserve.filter((c) => !s.cores[c]!.isSoul);
    const cost = costOf(s, sk);
    const myBefore = normal(s).length;
    const oppTrash = s.players.p2.trashCores.length;
    s = act(s, { type: 'summon', player: 'p1', cardId: sk, payment: oppNormal.slice(0, cost), placement: normal(s).slice(0, 1) });
    expect(s.players.p1.field).toContain(sk);
    expect(normal(s).length).toBe(myBefore - 1);
    expect(s.players.p2.trashCores.length).toBe(oppTrash + cost);
    // การ์ดที่ไม่ใช่ [มังกรมรณะ] จ่ายด้วยคอร์คู่แข่งไม่ได้
    const d = card(s, 'p1', no('ปลาควันม่วง'), 'hand');
    const r = applyAction(s, { type: 'summon', player: 'p1', cardId: d, payment: s.players.p2.reserve.filter((c) => !s.cores[c]!.isSoul).slice(0, costOf(s, d)), placement: normal(s).slice(0, 1) }, db);
    expect(r.ok).toBe(false);
  });

  it('สกัลดราก้อน: โจมตี = คอร์ 2 เม็ดจากสปิริตคู่แข่ง 1 ตัว + นำสปิริต [มังกรมรณะ]/[ผีอมตะ] จากแทรชขึ้นมือ', () => {
    let s = setup();
    const sk = put(s, 'p1', no('สกัลดราก้อน'), 1);
    const foe = put(s, 'p2', DARIU, 5);
    const tr = card(s, 'p1', no('อุโรดร้า'), 'trashCards');
    s = resolve(attack(s, sk), [foe, tr]);
    expect(coresOf(s, foe)).toBe(3);
    expect(s.players.p1.hand).toContain(tr);
  });

  it('ยักษ์ควันม่วงลำดับที่สาม: เบิร์สหลังสปิริตเราถูกทำลายโดยคู่แข่ง = ทำลายสปิริตเสื่อมสภาพ + เบรฟร่วมร่าง แล้วอัญเชิญ · Lv2 โจมตี BP+5000', () => {
    let s = setup();
    s.turnPlayer = 'p2';
    s.phase = 'main';
    const b = card(s, 'p1', no('ยักษ์ควันม่วงลำดับที่สาม'), 'hand');
    s.players.p1.hand = s.players.p1.hand.filter((x) => x !== b);
    s.players.p1.burst = b;
    const mine = put(s, 'p1', DARIU, 1);
    const ex = put(s, 'p2', DARIU, 1);
    s.cards[ex]!.state = 'exhausted';
    const host = put(s, 'p2', DARIU, 1);
    const br = imagineOn(s, host, 'right', 'เทพมารภูต');
    queue(s, 'p2', host, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }]);
    s = resolve(run(s), [mine], 'เปิด');
    s = resolve(s, [ex, br], 'เปิด');
    expect(s.players.p2.field).not.toContain(ex);
    expect(s.cards[host]!.braves).not.toContain(br);
    expect(s.players.p1.field).toContain(b);
    const t = setup();
    const g = put(t, 'p1', no('ยักษ์ควันม่วงลำดับที่สาม'), 3);
    const u = attack(t, g);
    expect(currentBp(u, db, g)).toBe(8000 + 5000);
  });

  it('เทพมารภูต: ซ้าย โจมตี = สปิริตคู่แข่ง BP-5000 ในเทิร์นนี้ กลายเป็น BP0 = ทำลาย', () => {
    let s = setup();
    const l = put(s, 'p1', DARIU, 1);
    imagineOn(s, l, 'left', 'เทพมารภูต');
    const foe = put(s, 'p2', DARIU, 1); // 3000
    s = resolve(attack(s, l), [foe]);
    expect(s.players.p2.field).not.toContain(foe);
  });

  it('No.16 ริชเมาน์เทน: [มังกรมรณะ] ของเราถูกทำลายโดยคู่แข่ง = จั่ว 1 · Lv2 ระหว่าง Seal: [สิบมงกุฎ] ถูกทำลายโดยเอฟเฟกต์คู่แข่ง ทิ้งการ์ด 1 ใบ = คงอยู่แบบเสื่อมสภาพ', () => {
    let s = setup();
    put(s, 'p1', no('No.16 ริชเมาน์เทน'), 0);
    const u = put(s, 'p1', no('อุโรดร้า'), 1);
    const src = put(s, 'p2', RED_DESTROYER, 1);
    const hand = s.players.p1.hand.length;
    queue(s, 'p2', src, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }]);
    s = resolve(run(s), [u]);
    expect(s.players.p1.hand.length).toBe(hand + 1);
    let t = setup();
    put(t, 'p1', no('No.16 ริชเมาน์เทน'), 1);
    const tr = put(t, 'p1', no('ม้าลำดับที่เก้า ทราเคเนอร์'), 1);
    seal(t, 'p1');
    const src2 = put(t, 'p2', RED_DESTROYER, 1);
    const hand2 = t.players.p1.hand.length;
    queue(t, 'p2', src2, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }]);
    t = resolve(run(t), [tr], 'ทิ้งการ์ดในมือ 1 ใบ');
    expect(t.players.p1.field).toContain(tr);
    expect(t.cards[tr]!.state).toBe('exhausted');
    expect(t.players.p1.hand.length).toBe(hand2 - 1);
  });

  it('พอยซันเบรธ: ในเทิร์นนี้ไลฟ์ไม่ลดจากการโจมตีของสปิริตคอร์ 1 เม็ด · ระหว่าง Seal: สปิริตคู่แข่งทุกตัวเหลือคอร์ 1 เม็ด', () => {
    let s = setup();
    seal(s, 'p1');
    const a = put(s, 'p2', DARIU, 5);
    const b = put(s, 'p2', DARIU, 3);
    const m = card(s, 'p1', no('พอยซันเบรธ'), 'hand');
    const atk = put(s, 'p1', DARIU, 1);
    s = resolve(attack(s, atk));
    if (s.battle?.flash?.priority === 'p2') s = act(s, { type: 'passFlash', player: 'p2' });
    s = act(s, { type: 'useMagic', player: 'p1', cardId: m, payment: normal(s).slice(0, costOf(s, m)), timing: 'flash' });
    s = resolve(s);
    expect(coresOf(s, a)).toBe(1);
    expect(coresOf(s, b)).toBe(1);
    expect(lifeShielded(s, db, 'p1', a)).toBe(true); // คอร์ 1 เม็ด
    s.cards[a]!.cores.push('pbx');
    s.cores.pbx = { id: 'pbx', owner: 'p2', isSoul: false };
    expect(lifeShielded(s, db, 'p1', a)).toBe(false); // คอร์ 2 เม็ด
  });

  it('อุโรโวเรียส: Seal ตอนอัญเชิญ (โซลคอร์จากรีเสิร์ฟ) · ระหว่าง Seal Curse Bind ทุกสเต็ปของคู่แข่ง · Lv2 เทิร์นเรา [สิบมงกุฎ] ถูกทำลายโดยคู่แข่ง = ไลฟ์คู่แข่งไปวอยด์', () => {
    let s = setup();
    const x = card(s, 'p1', no('สิบสองจักรพรรดิเทพแห่งปีมะโรง อุโรโวเรียส'), 'hand');
    s = summon(s, x);
    s = option(s, 'Seal');
    expect(s.players.p1.life.some((c) => s.cores[c]!.isSoul)).toBe(true);
    // เทิร์นคู่แข่ง: เริ่มสเต็ปแรก = ถาม Curse Bind
    s = endTurn(s);
    expect(s.choice?.kind === 'option' && s.choice.options.some((o) => o.startsWith('Curse Bind'))).toBe(true);
    const oppTrash = s.players.p2.trashCores.length;
    s = option(s, 'Curse Bind');
    expect(s.choice?.kind).toBe('distribute');
    s = choose(s, { alloc: { [(s.choice as { candidates: string[] }).candidates[0]!]: 1 } });
    expect(s.players.p2.trashCores.length).toBe(oppTrash + 1);
    // ถามทุกสเต็ปของคู่แข่ง: สตาร์ทแล้ว + คอร์ ดรอว์ รีเฟรช เมน = อีก 4 ครั้งก่อนเริ่มเล่นเมนสเต็ป
    let asked = 0;
    for (let i = 0; i < 12 && s.choice; i++) {
      if (s.choice.kind === 'option' && s.choice.options.some((o) => o.startsWith('Curse Bind'))) asked++;
      s = s.choice.kind === 'option' ? option(s, 'ไม่') : resolve(s);
    }
    expect(s.phase).toBe('main');
    expect(asked).toBe(4);
    // Lv2 เทิร์นเรา
    let t = setup();
    put(t, 'p1', no('สิบสองจักรพรรดิเทพแห่งปีมะโรง อุโรโวเรียส'), 2);
    const tr = put(t, 'p1', no('ม้าลำดับที่เก้า ทราเคเนอร์'), 1);
    const src = put(t, 'p2', RED_DESTROYER, 1);
    const life = t.players.p2.life.length;
    queue(t, 'p2', src, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }]);
    t = resolve(run(t), [tr]);
    expect(t.players.p2.life).toHaveLength(life - 1);
  });
});
