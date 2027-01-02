import { describe, expect, it } from 'vitest';
import { loadAllCards, loadBS27Cards } from '@bs/cards';
import type { Step } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src';
import { baseCost, blockersFor, braveFits, costBlockBan, cardLevel, currentBp, extraSymbols, lifeShielded, payableCost, symbolCount } from '../src/rules';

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

  it('สึโนะวีเซล: แอทแท็คสเต็ปของเรา สปิริตรวมร่างกับเบรฟที่ไม่มีเจ็ม BP+3000 · [รวมร่าง] Lv2 โจมตี = ทำลาย BP ไม่เกิน 5000', () => {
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
    expect(currentBp(s, db, plain)).toBe(3000); // ไม่ได้รวมร่าง
    expect(currentBp(s, db, symHost)).toBe(3000 + 4000); // เบรฟมีเจ็ม = ไม่ได้
    s = resolve(s, [foe]);
    expect(s.players.p2.field).not.toContain(foe);
  });

  it('กอร์โกซอรัส: แอทแท็คสเต็ปของเรา สปิริตรวมร่างกับเบรฟที่ไม่มีเจ็ม ได้เจ็มแดง +1', () => {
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

  it('เทพมารเพลิง: รวมร่างกับสปิริตคอสต์ไม่เกิน 3 เท่านั้น (ทั้งสองฝั่ง)', () => {
    const fire = db.get(no('เทพมารเพลิง'));
    expect(fire.braveCondition).toMatchObject({ maxCost: 3, left: { maxCost: 3 } });
    expect(braveFits(fire, db.get(no('ม้าลำดับที่เก้า ทราเคเนอร์')))).toBe(true);
    expect(braveFits(fire, db.get(no('ฮาฟลิงกัม')))).toBe(false); // คอสต์ 5
  });

  it('เทพมารเพลิง: รวมร่างขวา โจมตี = จั่ว 1 · รวมร่างซ้าย โจมตี = คอร์จากวอยด์ไปสปิริตเรา', () => {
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

  it('No.31 เบิร์ดฮันติ้ง: แอทแท็คสเต็ปเรา สปิริตรวมร่าง BP+5000 · มีโซลคอร์ = สปิริตทั้งหมด BP+5000 แทน', () => {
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

  it('เรเดียนท์-เพกาซัส: เปิด 5 ใบ นำเบรฟ 1 + สปิริต [จักรพรรดิเทพ] 1 ขึ้นมือ · [รวมร่าง] ถูกป้องกันโดย BP ไม่เกิน 10000 = ไลฟ์คู่แข่ง -1', () => {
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

  it('บีม-อะแคท: รวมร่างกับเบรฟที่ไม่มีเจ็ม = ไม่รับผลเอฟเฟกต์ของสปิริตคู่แข่ง', () => {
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

  it('เซเบอร์-โฟเนอุส: [รวมร่าง] โจมตี = นำสปิริตคอสต์ไม่เกิน 5 ของคู่แข่งกลับขึ้นมือ', () => {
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

  it('อาคาชิกการ์ด: ตัวนี้ + สปิริตรวมร่างกับเบรฟไม่มีเจ็ม ได้ Heavy Shield ม่วง/เขียว · Lv2 แอทแท็คสเต็ปคู่แข่ง [มนุษย์จักรกล]/[สมิงจักรกล] BP+5000', () => {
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

  it('เฮอร์วอร์ / ทรูด: ป้องกันได้แม้เสื่อมสภาพ · ทรูดหรือเฮอร์วอร์โจมตี = นำสปิริตที่ไม่ได้รวมร่างของคู่แข่งกลับขึ้นมือ', () => {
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

  it('แกทลิ่งโพลาร์: แอทแท็คสเต็ปของเรา สปิริตรวมร่างกับเบรฟไม่มีเจ็ม ไม่ถูกป้องกันโดยสปิริต', () => {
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

  it('เทพมารเงินวิญญาณ: ขวา ไม่ถูกป้องกันโดยสปิริตที่ไม่ได้รวมร่าง · ซ้าย ไม่ถูกป้องกันโดยสปิริต Lv1/Lv2', () => {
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

  it('ดรีมแบริเออร์: นำสปิริตคู่แข่งกลับมือ · อิมาจินรวมร่าง 2 ตัว = ในเทิร์นนี้ไลฟ์เราไม่ลด (รวมเอฟเฟกต์)', () => {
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

  it('แมมโม-อีจิส: อัญเชิญ = คอร์จากวอยด์ต่อการ์ดในมือคู่แข่ง · [รวมร่าง] กับ [อิมาจิน] โจมตี = นำสปิริตคู่แข่งกลับมือเพื่อฟื้นสภาพ', () => {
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

  it('แมมโม-อีจิส: "สามารถนำสปิริตคู่แข่งกลับมือ เพื่อฟื้นสภาพ" นำกลับมือไม่ได้ (ไม่รับผลเอฟเฟกต์สีขาว) = ไม่ฟื้นสภาพ (ผู้เล่นแจ้ง 86.8.9)', () => {
    let s = setup();
    const m = put(s, 'p1', no('เทพรวมร่างจักรกลลำดับที่หก แมมโม-อีจิส'), 2);
    s.cards[m]!.braves.push(card(s, 'p1', no('เทพมารหมาป่า'), 'hand'));
    s.players.p1.hand = s.players.p1.hand.filter((x) => !s.cards[m]!.braves.includes(x));
    // Ultra Shield ม่วง/เขียว/ขาว/เหลือง = นำกลับมือด้วยเอฟเฟกต์สีขาวไม่ได้
    const foe = put(s, 'p2', no('เทพมังกรจักรกลสิงห์ สไตรค์เวิร์ม-เลโอ (REVIVAL)'), 1);
    s = attack(s, m);
    s = option(s, 'นำสปิริตของคู่แข่ง');
    s = resolve(s, [foe]);
    expect(s.players.p2.field).toContain(foe);
    expect(s.cards[m]!.state).toBe('exhausted');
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

  it('Q4287: เบิร์สจากมือ (U Hand) ของผู้ที่การ์ดในมือไม่รับผลเอฟเฟกต์ = เมโทรโพลิสตาทำให้ไร้ผลไม่ได้', () => {
    const run = (immune: boolean) => {
      let s = setup();
      put(s, 'p1', no('มังกรต้นกำเนิดแห่งหิมะ เมโทรโพลิสตา'), 1);
      if (immune) put(s, 'p2', no('สมบัติลับแห่งจักรวรรดิทะเล'), 0);
      p2Turn(s);
      const b = card(s, 'p2', DARIU, 'hand');
      s.players.p2.hand = s.players.p2.hand.filter((x) => x !== b);
      s.players.p2.burst = b;
      const hand = s.players.p2.hand.length;
      queue(s, 'p2', b, [{ do: 'openBurst' } as Step, { do: 'draw', count: 2 }]);
      s.queue.at(-1)!.fromHandBurst = true;
      s = run1(s);
      if (s.choice?.kind === 'option' && s.choice.options.some((o) => o.startsWith('ทิ้งใบบนสุดเด็คเรา 3 ใบ'))) s = option(s, 'ทิ้งใบบนสุดเด็คเรา 3 ใบ');
      s = resolve(s);
      return s.players.p2.hand.length - hand;
    };
    const run1 = (s: GameState) => act(s, { type: 'moveCores', player: s.turnPlayer, moves: [] });
    expect([run(false), run(true)]).toEqual([0, 2]);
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

  it('อุโรดร้า: สปิริต [มังกรมรณะ] ตัวอื่นของเราถูกอัญเชิญ = คอร์สปิริตคู่แข่ง 1 เม็ดไปรีเสิร์ฟ (ตัวเองลงไม่นับ) · [รวมร่าง] Lv2 BP+3000', () => {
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

  it('สตีมสเนค: สปิริตรวมร่างกับเบรฟไม่มีเจ็ม ไม่เสื่อมสภาพโดยเอฟเฟกต์ของคู่แข่ง', () => {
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

  it('ปลาควันม่วง: [รวมร่าง] โจมตี = คอร์ 2 เม็ดจากสปิริตคู่แข่ง 1 ตัว', () => {
    let s = setup();
    const f = put(s, 'p1', no('ปลาควันม่วง'), 1);
    imagineOn(s, f, 'right', 'เทพมารภูต');
    const foe = put(s, 'p2', DARIU, 5);
    s = resolve(attack(s, f), [foe]);
    expect(coresOf(s, foe)).toBe(5 - 1 - 2); // เทพมารภูต ขวา 1 + ปลาควันม่วง 2
  });

  it('เจ็ท-เดอะ-ริปเปอร์: ทำลายไม่ได้ (เป้าไม่รับผลเอฟเฟกต์ของคู่แข่ง) = ไม่จั่ว ("สามารถ X เพื่อ Y")', () => {
    let s = setup();
    const j = put(s, 'p1', no('มังกรยมทูตลำดับที่เก้า เจ็ท-เดอะ-ริปเปอร์'), 2);
    const foe = put(s, 'p2', DARIU, 1);
    s.turnImmune = [{ cardId: foe, turn: s.turn }];
    const hand = s.players.p1.hand.length;
    s = attack(s, j);
    if (s.choice?.kind === 'option' && s.choice.options.some((o) => o.startsWith('ทำลายสปิริต'))) s = option(s, 'ทำลายสปิริต');
    s = resolve(s, [foe]);
    expect(s.players.p2.field).toContain(foe);
    expect(s.players.p1.hand.length).toBe(hand);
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

  it('ยักษ์ควันม่วงลำดับที่สาม: เบิร์สหลังสปิริตเราถูกทำลายโดยคู่แข่ง = ทำลายสปิริตเสื่อมสภาพ + เบรฟรวมร่าง แล้วอัญเชิญ · Lv2 โจมตี BP+5000', () => {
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

  it('No.16 ริชเมาน์เทน: [มังกรมรณะ] ถูกทำลายพร้อมกันหลายตัว = จั่ว 1 ครั้ง (กฎทางการ Q22359 · ผู้เล่นรายงาน 86.9.1) · คนละเอฟเฟกต์ = นับแยก', () => {
    let s = setup();
    put(s, 'p1', no('No.16 ริชเมาน์เทน'), 0);
    const us = [put(s, 'p1', no('อุโรดร้า'), 1), put(s, 'p1', no('อุโรดร้า'), 1), put(s, 'p1', no('อุโรดร้า'), 1)];
    const src = put(s, 'p2', RED_DESTROYER, 1);
    const hand = s.players.p1.hand.length;
    queue(s, 'p2', src, [{ do: 'destroyAllOpponent', filter: { types: ['spirit'] } }]);
    s = resolve(run(s));
    for (const u of us) expect(s.players.p1.field).not.toContain(u);
    expect(s.players.p1.hand.length).toBe(hand + 1);
    // ทำลายทีละเอฟเฟกต์ (2 เอฟเฟกต์) = จั่ว 2
    let t = setup();
    put(t, 'p1', no('No.16 ริชเมาน์เทน'), 0);
    const a = put(t, 'p1', no('อุโรดร้า'), 1);
    const b = put(t, 'p1', no('อุโรดร้า'), 1);
    const src2 = put(t, 'p2', RED_DESTROYER, 1);
    const hand2 = t.players.p1.hand.length;
    queue(t, 'p2', src2, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }]);
    queue(t, 'p2', src2, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }]);
    t = resolve(run(t), [a, b]);
    expect(t.players.p1.hand.length).toBe(hand2 + 2);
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

describe('BS27 (การ์ดพิมพ์ BS36) · เขียว', () => {
  /** เบรฟธรรมดา (ไม่ใช่อิมาจิน) ที่รวมร่างกับสปิริตคอสต์ตั้งแต่ 1 ได้ ไม่มีเงื่อนไขเผ่า · withSymbol = มีเจ็ม */
  const plainBrave = (withSymbol: boolean) =>
    db
      .all()
      .find(
        (c) =>
          c.type === 'brave' &&
          !c.braveCondition?.imagine &&
          (c.braveCondition?.minCost ?? 0) <= 1 &&
          !c.braveCondition?.family &&
          !c.braveCondition?.maxCost &&
          (symbolCount(c) > 0) === withSymbol &&
          !c.abilities.some((a) => a.kind === 'braveSlots'),
      )!.cardNo;
  const braveOn = (s: GameState, host: string, cardNo: string) => {
    const id = `t27-br-${++seq}`;
    s.cards[id] = { id, cardNo, owner: s.cards[host]!.owner, state: s.cards[host]!.state, cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s.cards[host]!.braves.push(id);
    return id;
  };

  it('การ์ดเขียวผูกสคริปต์ได้ครบ', () => {
    const green = loadBS27Cards()
      .all()
      .filter((c) => c.colors.includes('green'));
    expect(green.length).toBeGreaterThanOrEqual(14);
    for (const c of green) {
      const covered = new Set(c.abilities.map((a) => a.source));
      c.effects.forEach((_, i) => expect(covered.has(i), `${c.name} บรรทัด ${i + 1}`).toBe(true));
    }
  });

  it('วิหคบริวาร ฮิซุย: อัญเชิญแล้วนำเบรฟเดี่ยวบนฟิลด์มารวมร่าง / หรือดึงเบรฟจากสปิริตรวมร่างตัวอื่นมา (交換)', () => {
    let s = setup();
    const solo = put(s, 'p1', plainBrave(false), 1);
    const h = card(s, 'p1', no('วิหคบริวาร ฮิซุย'), 'hand');
    s = summon(s, h);
    expect(s.choice).toMatchObject({ kind: 'card', candidates: [solo] });
    s = choose(s, solo);
    expect(s.cards[h]!.braves).toEqual([solo]);
    expect(s.players.p1.field).not.toContain(solo);
    // 交換: เบรฟที่รวมร่างอยู่กับสปิริตอื่น ย้ายมารวมร่างกับฮิซุย
    let t = setup();
    const host = put(t, 'p1', DARIU, 1);
    const br = braveOn(t, host, plainBrave(false));
    const h2 = card(t, 'p1', no('วิหคบริวาร ฮิซุย'), 'hand');
    t = choose(summon(t, h2), br);
    expect(t.cards[h2]!.braves).toEqual([br]);
    expect(t.cards[host]!.braves).toEqual([]);
  });

  it('มนุษย์ผึ้ง บัมเบิล-บี: อัญเชิญ = คอร์วอยด์ · [รวมร่าง] Lv2 โจมตีขณะรวมร่างกับเบรฟที่ไม่มีเจ็ม = เสื่อมสภาพสปิริตคู่แข่ง 2 ตัว (มีเจ็ม = ไม่)', () => {
    let s = setup();
    const b = card(s, 'p1', no('มนุษย์ผึ้ง บัมเบิล-บี'), 'hand');
    s = summon(s, b);
    expect(s.cards[b]!.cores).toHaveLength(2);
    const run2 = (withSymbol: boolean) => {
      let t = setup();
      const me = put(t, 'p1', no('มนุษย์ผึ้ง บัมเบิล-บี'), 3);
      braveOn(t, me, plainBrave(withSymbol));
      const a = put(t, 'p2', DARIU, 1);
      const c = put(t, 'p2', DARIU, 1);
      t = resolve(attack(t, me), [a, c]);
      return [t.cards[a]!.state, t.cards[c]!.state];
    };
    expect(run2(false)).toEqual(['exhausted', 'exhausted']);
    expect(run2(true)).toEqual(['refresh', 'refresh']);
  });

  it('อัศวินลำดับที่สอง เพริการ์ด: คอร์บนสปิริต [สิบมงกุฎ] ไม่ลดเหลือ 2 เม็ดหรือน้อยกว่าโดยคู่แข่ง · Lv2 โจมตี คอร์วอยด์ + ระหว่าง Seal เสื่อมสภาพ 1 ตัว', () => {
    let s = setup();
    const p = put(s, 'p1', no('อัศวินลำดับที่สอง เพริการ์ด'), 4);
    const foe = put(s, 'p2', DARIU, 1);
    queue(s, 'p2', foe, [{ do: 'removeOpponentCores', count: 3, filter: { types: ['spirit'] } }]);
    s = resolve(run(s), [p]);
    expect(s.cards[p]!.cores).toHaveLength(3);
    let t = setup();
    seal(t, 'p1');
    const q = put(t, 'p1', no('อัศวินลำดับที่สอง เพริการ์ด'), 2);
    const f2 = put(t, 'p2', DARIU, 1);
    t = resolve(attack(t, q), [f2]);
    expect(t.cards[q]!.cores).toHaveLength(3);
    expect(t.cards[f2]!.state).toBe('exhausted');
  });

  it('มนุษย์ผึ้งลำดับที่หก มอน-ฮอร์เน็ต-บี: สปิริตรวมร่าง (เบรฟไม่มีเจ็ม) ชนะการต่อสู้ = ฟื้นสภาพ · [รวมร่าง] Lv2 + เบรฟ [อิมาจิน] โจมตี = คอร์วอยด์ 2 เม็ดที่รีเสิร์ฟ', () => {
    let s = setup();
    put(s, 'p1', no('มนุษย์ผึ้งลำดับที่หก มอน-ฮอร์เน็ต-บี'), 1);
    const host = put(s, 'p1', DARIU, 1);
    imagineOn(s, host, 'right', 'เทพมารเขี้ยว'); // BP 3000+2000
    const foe = put(s, 'p2', DARIU, 1);
    s = act(act(s, { type: 'endMain', player: 'p1' }), { type: 'declareAttack', player: 'p1', attackerId: host });
    s = resolve(s);
    s = passFlashes(s);
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: foe });
    s = finishBattle(s);
    expect(s.players.p2.field).not.toContain(foe);
    expect(s.cards[host]!.state).toBe('refresh');
    let t = setup();
    const mh = put(t, 'p1', no('มนุษย์ผึ้งลำดับที่หก มอน-ฮอร์เน็ต-บี'), 3);
    imagineOn(t, mh, 'left', 'เทพมารเขี้ยว');
    const reserve = t.players.p1.reserve.length;
    t = resolve(attack(t, mh));
    expect(t.players.p1.reserve).toHaveLength(reserve + 2);
  });

  it('มนุษย์ผึ้ง คาร์เพนต้า-บี: อัญเชิญเบรฟ [อิมาจิน] ที่ไม่มีเจ็มจากมือ = เสื่อมสภาพสปิริตคู่แข่ง 2 ตัว', () => {
    let s = setup();
    const im = card(s, 'p1', no('เทพมารเขี้ยว'), 'hand');
    const a = put(s, 'p2', DARIU, 1);
    const b = put(s, 'p2', DARIU, 1);
    const c = card(s, 'p1', no('มนุษย์ผึ้ง คาร์เพนต้า-บี'), 'hand');
    s = summon(s, c);
    s = option(s, 'อัญเชิญเบรฟ [อิมาจิน]');
    s = resolve(s, [im, a, b]);
    expect(s.players.p1.hand).not.toContain(im);
    expect(s.cards[a]!.state).toBe('exhausted');
    expect(s.cards[b]!.state).toBe('exhausted');
  });

  it('หัวหน้าอัศวินลำดับที่สี่ อินุวัชเชอร์: เบิร์ส = เสื่อมสภาพ 1 ตัว + อัญเชิญ [จักรพรรดิเทพ] ที่เพิ่งถูกทำลายกลับ + อัญเชิญตัวเอง', () => {
    let s = setup();
    s.turnPlayer = 'p2';
    s.phase = 'main';
    const b = card(s, 'p1', no('หัวหน้าอัศวินลำดับที่สี่ อินุวัชเชอร์'), 'hand');
    s.players.p1.hand = s.players.p1.hand.filter((x) => x !== b);
    s.players.p1.burst = b;
    const emp = put(s, 'p1', no('สิบสองจักรพรรดิเทพแห่งปีมะโรง อุโรโวเรียส'), 1);
    const other = card(s, 'p1', no('สิบสองจักรพรรดิเทพแห่งปีมะโรง อุโรโวเรียส'), 'trashCards'); // อยู่ในแทรชก่อน = อัญเชิญไม่ได้
    const foe = put(s, 'p2', DARIU, 1);
    queue(s, 'p2', foe, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }]);
    s = option(choose(run(s), emp), 'เปิด');
    s = choose(s, foe);
    // อัญเชิญจากแทรช = เฉพาะตัวที่เพิ่งถูกทำลาย (ใบที่อยู่ในแทรชก่อนไม่ได้)
    expect(s.choice).toMatchObject({ kind: 'card', candidates: [emp] });
    s = resolve(s, [emp]);
    expect(s.cards[foe]!.state).toBe('exhausted');
    expect(s.players.p1.field).toContain(emp);
    expect(s.players.p1.trashCards).toContain(other);
    expect(s.players.p1.field).toContain(b);
  });

  it('อินุวัชเชอร์: [จักรพรรดิเทพ] ที่สูญสลายโดยคู่แข่ง = อัญเชิญกลับได้เหมือนถูกทำลาย (ผู้เล่นรายงาน 86.11.4)', () => {
    let s = setup();
    s.turnPlayer = 'p2';
    s.phase = 'main';
    const b = card(s, 'p1', no('หัวหน้าอัศวินลำดับที่สี่ อินุวัชเชอร์'), 'hand');
    s.players.p1.hand = s.players.p1.hand.filter((x) => x !== b);
    s.players.p1.burst = b;
    const emp = put(s, 'p1', no('สิบสองจักรพรรดิเทพแห่งปีมะโรง อุโรโวเรียส'), 1);
    const foe = put(s, 'p2', DARIU, 1);
    queue(s, 'p2', foe, [{ do: 'removeOpponentCores', count: 1, filter: { types: ['spirit'] } }]);
    s = run(s);
    if (s.choice?.kind === 'card') s = choose(s, emp);
    s = option(s, 'เปิด');
    s = choose(s, foe);
    expect(s.choice).toMatchObject({ kind: 'card', candidates: [emp] });
    s = resolve(s, [emp]);
    expect(s.players.p1.field).toContain(emp);
    expect(s.players.p1.field).toContain(b);
  });

  it('อินุวัชเชอร์ Lv2: จบการต่อสู้ เซ็ทตัวเองเป็นเบิร์ส เพื่อคอร์วอยด์ 1 เม็ดที่รีเสิร์ฟ', () => {
    let s = setup();
    const old = card(s, 'p1', DARIU, 'hand');
    s.players.p1.hand = s.players.p1.hand.filter((x) => x !== old);
    s.players.p1.burst = old;
    const iw = put(s, 'p1', no('หัวหน้าอัศวินลำดับที่สี่ อินุวัชเชอร์'), 3);
    s = attack(s, iw);
    for (let i = 0; i < 10 && !(s.choice?.kind === 'option' && s.choice.options.some((o) => o.startsWith('เซ็ท'))); i++) {
      if (s.battle?.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
      else if (s.battle?.step === 'declareBlock') s = act(s, { type: 'noBlock', player: 'p2' });
      else break;
    }
    const reserve = s.players.p1.reserve.length;
    s = option(s, 'เซ็ท');
    expect(s.players.p1.burst).toBe(iw);
    expect(s.players.p1.field).not.toContain(iw);
    expect(s.players.p1.trashCards).toContain(old);
    // คอร์ 3 เม็ดบนการ์ดกลับรีเสิร์ฟ + คอร์วอยด์ 1 เม็ด
    expect(s.players.p1.reserve).toHaveLength(reserve + 3 + 1);
  });

  it('นินจาพเนจร นิจิโร่: เปิด 4 ใบ อัญเชิญสปิริตคอสต์ ≤3 ได้ (ฮาร์คิรีในเด็ค = คอสต์ 3) ที่เหลือทิ้ง · Lv2 สปิริตรวมร่างโจมตีลดไลฟ์ = ไลฟ์อีก 1 เม็ด', () => {
    let s = setup();
    const hk = card(s, 'p1', no('มนุษย์ผึ้ง ฮาร์คิรี-บี'), 'deck');
    expect(baseCost(s, db, hk)).toBe(3);
    const nj = card(s, 'p1', no('นินจาพเนจร นิจิโร่'), 'hand');
    s = summon(s, nj);
    s = option(s, 'เปิด');
    expect(s.choice?.kind).toBe('multiSummon');
    const c = s.choice as Extract<GameState['choice'], { kind: 'multiSummon' }>;
    expect(c.candidates).toContain(hk);
    s = choose(s, { summons: [{ cardId: hk, cores: normal(s).slice(0, 1) }] } as never);
    s = resolve(s);
    expect(s.players.p1.field).toContain(hk);
    expect(s.players.p1.trashCards).toHaveLength(3);
    // ในมือ = คอสต์เดิม 7
    const t0 = setup();
    expect(baseCost(t0, db, card(t0, 'p1', no('มนุษย์ผึ้ง ฮาร์คิรี-บี'), 'hand'))).toBe(7);
    // Lv2: สปิริตรวมร่างโจมตีไม่ถูกป้องกัน
    let t = setup();
    put(t, 'p1', no('นินจาพเนจร นิจิโร่'), 3);
    const host = put(t, 'p1', DARIU, 1);
    braveOn(t, host, plainBrave(true));
    const life = t.players.p2.life.length;
    t = finishBattle(resolve(attack(t, host)));
    expect(t.players.p2.life.length).toBeLessThan(life - 1);
  });

  it('มนุษย์ผึ้ง ฮาร์คิรี-บี: รวมร่างกับเบรฟที่ไม่มีเจ็มโดยไม่สนเงื่อนไขรวมร่าง', () => {
    const s = setup();
    const hk = put(s, 'p1', no('มนุษย์ผึ้ง ฮาร์คิรี-บี'), 1);
    const kiba = db.get(no('เทพมารเขี้ยว')); // อิมาจิน: คอสต์ไม่เกิน 3
    expect(braveFits(kiba, db.get(s.cards[hk]!.cardNo), { state: s, db, hostId: hk })).toBe(true);
    const d = put(s, 'p1', no('นินจาเขี้ยวพิสดาร ชีตาห์'), 1); // คอสต์ 5 ไม่มีความสามารถ
    expect(braveFits(kiba, db.get(s.cards[d]!.cardNo), { state: s, db, hostId: d })).toBe(false);
  });

  it('เทพมารเขี้ยว: ขวา การโจมตีของผู้รวมร่างลดไลฟ์ = ไลฟ์อีก 1 เม็ด · ซ้าย โจมตี = ทำลาย BP ≤5000', () => {
    let s = setup();
    const r = put(s, 'p1', DARIU, 1);
    imagineOn(s, r, 'right', 'เทพมารเขี้ยว');
    const life = s.players.p2.life.length;
    s = finishBattle(resolve(attack(s, r)));
    expect(s.players.p2.life).toHaveLength(life - 2);
    let t = setup();
    const l = put(t, 'p1', DARIU, 1);
    imagineOn(t, l, 'left', 'เทพมารเขี้ยว');
    const foe = put(t, 'p2', DARIU, 1);
    t = resolve(attack(t, l), [foe]);
    expect(t.players.p2.field).not.toContain(foe);
  });

  it('No.8 ธอร์นคาสเซิล: เอนด์สเต็ปของเรา ฟื้นสภาพสปิริตรวมร่างคอสต์ ≤7 (+ โซลคอร์ = สปิริตคอสต์ ≤3) · Lv2 สปิริตไม่รวมร่างของคู่แข่งโจมตี = เสื่อมสภาพ 1 ตัว', () => {
    let s = setup();
    put(s, 'p1', no('No.8 ธอร์นคาสเซิล'), 0);
    const host = put(s, 'p1', DARIU, 1);
    braveOn(s, host, plainBrave(true));
    const solo = put(s, 'p1', DARIU, 1);
    s.cards[host]!.state = 'exhausted';
    s.cards[solo]!.state = 'exhausted';
    s = resolve(endTurn(s));
    expect(s.cards[host]!.state).toBe('refresh');
    expect(s.cards[solo]!.state).toBe('exhausted');
    let t = setup();
    put(t, 'p1', no('No.8 ธอร์นคาสเซิล'), 1, true);
    const solo2 = put(t, 'p1', DARIU, 1);
    t.cards[solo2]!.state = 'exhausted';
    t = resolve(endTurn(t));
    expect(t.cards[solo2]!.state).toBe('refresh');
    // Lv2: เทิร์นคู่แข่ง สปิริตไม่รวมร่างโจมตี
    let u = setup();
    put(u, 'p2', no('No.8 ธอร์นคาสเซิล'), 2);
    const atk = put(u, 'p1', DARIU, 1);
    const other = put(u, 'p1', DARIU, 1);
    u = resolve(attack(u, atk), [other]);
    expect(u.cards[other]!.state).toBe('exhausted');
  });

  it('โซนิคไบนด์: เสื่อมสภาพสปิริตไม่รวมร่างทั้งหมดของคู่แข่ง · จ่ายด้วยโซลคอร์ = สปิริตรวมร่างอีก 1 ตัว', () => {
    const run2 = (soul: boolean) => {
      let s = setup();
      s.phase = 'main';
      const a = put(s, 'p2', DARIU, 1);
      const host = put(s, 'p2', DARIU, 1);
      braveOn(s, host, plainBrave(true));
      const m = card(s, 'p1', no('โซนิคไบนด์'), 'hand');
      const cost = costOf(s, m);
      const sc = s.players.p1.reserve.find((c) => s.cores[c]!.isSoul)!;
      const payment = soul ? [sc, ...normal(s).slice(0, cost - 1)] : normal(s).slice(0, cost);
      s = resolve(act(s, { type: 'useMagic', player: 'p1', cardId: m, payment, timing: 'flash' }), [host]);
      return [s.cards[a]!.state, s.cards[host]!.state];
    };
    expect(run2(false)).toEqual(['exhausted', 'refresh']);
    expect(run2(true)).toEqual(['exhausted', 'exhausted']);
  });

  it('อัศวินลำดับที่สี่ เวดจ์เทล: เปิด 5 ใบ นำเบรฟ + [จักรพรรดิเทพ] ขึ้นมือ · [รวมร่าง] สปิริตรวมร่างสีเขียวโจมตีลดไลฟ์ = ไลฟ์อีก 1 เม็ด', () => {
    let s = setup();
    const br = card(s, 'p1', plainBrave(true), 'deck');
    const emp = card(s, 'p1', no('สิบสองจักรพรรดิเทพแห่งปีมะโรง อุโรโวเรียส'), 'deck');
    const w = card(s, 'p1', no('อัศวินลำดับที่สี่ เวดจ์เทล'), 'hand');
    s = resolve(option(summon(s, w), 'เปิด'), [br, emp]);
    expect(s.players.p1.hand).toEqual(expect.arrayContaining([br, emp]));
    let t = setup();
    const wt = put(t, 'p1', no('อัศวินลำดับที่สี่ เวดจ์เทล'), 3);
    braveOn(t, wt, plainBrave(true));
    const life = t.players.p2.life.length;
    t = finishBattle(resolve(attack(t, wt)));
    expect(t.players.p2.life.length).toBeLessThanOrEqual(life - 2);
  });

  it('ผู้กล้าความเร็วลำดับที่แปด โซนิควอสป์-เอ: ระบุประเภท = การ์ดประเภทนั้นในแทรชทุกคนออกจากเกม · Lv2 โจมตี คอร์วอยด์ + จบการต่อสู้กลับขึ้นมือได้', () => {
    let s = setup();
    const m1 = card(s, 'p1', no('โซนิคไบนด์'), 'trashCards');
    const m2 = card(s, 'p2', no('โซนิคไบนด์'), 'trashCards');
    const sp = card(s, 'p2', DARIU, 'trashCards');
    const w = card(s, 'p1', no('ผู้กล้าความเร็วลำดับที่แปด โซนิควอสป์-เอ'), 'hand');
    s = option(summon(s, w), 'ระบุ "เมจิค"');
    expect(s.players.p1.trashCards).not.toContain(m1);
    expect(s.players.p2.trashCards).not.toContain(m2);
    expect(s.players.p2.trashCards).toContain(sp);
    let t = setup();
    const wa = put(t, 'p1', no('ผู้กล้าความเร็วลำดับที่แปด โซนิควอสป์-เอ'), 2);
    t = attack(t, wa);
    expect(t.cards[wa]!.cores).toHaveLength(3);
    for (let i = 0; i < 10 && !(t.choice?.kind === 'option' && t.choice.options.some((o) => o.startsWith('นำสปิริตนี้'))); i++) {
      if (t.battle?.flash) t = act(t, { type: 'passFlash', player: t.battle.flash.priority });
      else if (t.battle?.step === 'declareBlock') t = act(t, { type: 'noBlock', player: 'p2' });
      else break;
    }
    t = option(t, 'นำสปิริตนี้');
    expect(t.players.p1.hand).toContain(wa);
  });
});

// Q&A ทางการ Q189: 「アタックによって相手のライフを減らしたとき」= ไม่ถูกป้องกัน → ไลฟ์ลดตามจำนวนเจ็มในจังหวะตัดสินผล เท่านั้น · 効果でライフを減らしたときには発揮しません
describe('ไลฟ์ลดด้วยการโจมตี = ไม่ถูกป้องกัน + ลดตามเจ็มเท่านั้น (Q&A ทางการ Q189)', () => {
  it('เอฟเฟกต์ "ผู้โจมตีชนะการเทียบ BP → ส่งไลฟ์" (No.33 ฮิลเมาเทน) = ไลฟ์ลดด้วยเอฟเฟกต์ → เทพมารเขี้ยวขวา ("เมื่อการโจมตีทำให้ไลฟ์ลด") ไม่ทำงาน', () => {
    let s = setup();
    seal(s, 'p1');
    put(s, 'p1', no('No.33 ฮิลเมาเทน'), 2);
    const atk = put(s, 'p1', no('อัศวินลำดับที่สอง เพริการ์ด'), 1); // [กรงเล็บวิหค] 3000
    imagineOn(s, atk, 'right', 'เทพมารเขี้ยว'); // +2000
    const foe = put(s, 'p2', DARIU, 1); // 3000
    const life = s.players.p2.life.length;
    s = resolve(attack(s, atk));
    s = passFlashes(s);
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: foe });
    s = finishBattle(s);
    expect(s.players.p2.field).not.toContain(foe);
    // ฮิลเมาเทน 1 เท่านั้น (เทพมารเขี้ยวไม่ทำงาน: ไลฟ์ลดด้วยเอฟเฟกต์)
    expect(s.players.p2.life).toHaveLength(life - 1);
  });

  it('กฎ 9-1-5-5 / 9-4-1-2: เอฟเฟกต์ที่รอคิวของการ์ดที่ออกจากสนามไปก่อน = ไม่ทำงาน (วิสทีเรีย U Trigger ทำให้ เครื่องมือมารอาบเลือด สูญสลาย · ผู้เล่นรายงาน 86.9.1)', () => {
    let s = setup();
    const vis = put(s, 'p1', no('จักรพรรดิจันทร์บาน อัลติเมท วิสทีเรีย'), 1); // Lv3 คอร์ 1 เม็ด (≤2 = โดนเครื่องมือมารอาบเลือด)
    const tool = put(s, 'p2', no('เครื่องมือมารอาบเลือด'), 0); // เน็กซัส Lv1 คอร์ 0
    s = attack(s, vis);
    for (let i = 0; i < 10 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'order') s = choose(s, Math.max(0, c.effects.findIndex((e) => e.sourceId === vis)));
      else if (c.kind === 'option') s = choose(s, 0);
      else s = choose(s, (c as { candidates: string[] }).candidates[0]!);
      if (!s.queue.length && !s.choice) break;
    }
    // U Trigger ฮิต (เด็คมีแต่สปิริตคอสต์ 1) + Critical Hit: เน็กซัสคู่แข่ง Lv คอสต์ +1 → เครื่องมือมารอาบเลือดสูญสลาย
    expect(s.players.p2.field).not.toContain(tool);
    // เอฟเฟกต์ของเครื่องมือมารอาบเลือดที่รอคิวอยู่ไม่ทำงาน: คอร์ของวิสทีเรียยังอยู่
    expect(s.players.p1.field).toContain(vis);
    expect(s.cards[vis]!.cores).toHaveLength(1);
  });

  it('ซาจิตโต้ "เลือกโจมตีไปที่สปิริตของคู่แข่ง 1 ตัว" + แคนเซิร์ด (ป้องกันด้วย 2 ตัว) = ระบุได้ตัวเดียว ต่อสู้กับตัวนั้นตัวเดียว (ผู้เล่นรายงาน 86.9.1: ระบุได้ทั้งสนาม)', () => {
    for (const sajitoFirst of [true, false]) {
      let s = setup();
      put(s, 'p1', no('เทพอัศวินมังกรแสง ซาจิตโต้-อพอลโลดราก้อน'), 1);
      put(s, 'p1', no('เทพนักรบปูยักษ์ แคนเซิร์ด'), 1);
      const atk = put(s, 'p1', no('เทพโจรมัจฉาคู่ พิสเคกาเลออน'), 3); // [ดาราจักร] Lv2 8000
      const foes = [put(s, 'p2', DARIU, 1), put(s, 'p2', DARIU, 1), put(s, 'p2', DARIU, 1)];
      s = attack(s, atk);
      let designations = 0;
      for (let i = 0; i < 20 && s.choice; i++) {
        const c = s.choice;
        if (c.kind === 'order') {
          const k = s.queue.findIndex((q) => db.get(s.cards[q.sourceId]!.cardNo).name.includes(sajitoFirst ? 'ซาจิตโต้' : 'แคนเซิร์ด'));
          s = choose(s, Math.max(0, k));
        } else if (c.kind === 'option') s = choose(s, Math.max(0, c.options.findIndex((o) => o.startsWith('เลือกโจมตี'))));
        else if (c.kind === 'card' && c.prompt.includes('ป้องกัน')) (designations++, (s = choose(s, c.candidates.find((x) => foes.includes(x) && !s.battle!.chosenBlockers.includes(x)) ?? null)));
        else s = choose(s, (c as { candidates: string[] }).candidates[0]!);
      }
      expect(designations).toBe(1);
      expect(s.battle!.chosenBlockers).toHaveLength(1);
      s = finishBattle(s);
      expect(foes.filter((f) => !s.players.p2.field.includes(f))).toHaveLength(1);
    }
  });

  it('เทพนักรบปูยักษ์ แคนเซิร์ด Lv2 + อุสึบะคาเงโร่: ถูกป้องกัน ทำลายผู้ป้องกัน → ไลฟ์ลงแทรช (เอฟเฟกต์) = แคนเซิร์ดไม่ทำงาน · ไม่ถูกป้องกัน = ทำงาน (ผู้เล่นรายงาน 86.7.6)', () => {
    const run = (blocked: boolean) => {
      let s = setup();
      const cancer = put(s, 'p1', no('เทพนักรบปูยักษ์ แคนเซิร์ด'), 4); // Lv2
      const usuba = card(s, 'p1', no('ดาบมารแมลงดำ อุสึบะคาเงโร่'), 'hand');
      s.players.p1.hand = s.players.p1.hand.filter((x) => x !== usuba);
      s.cards[cancer]!.braves.push(usuba); // มีสปิริตรวมร่างบนฟิลด์ (ตัวนี้เอง)
      // แคนเซิร์ด Lv1+: ป้องกันต้องใช้สปิริต 2 ตัว (ต่อสู้กับตัวเดียว)
      const foes = blocked ? [put(s, 'p2', DARIU, 1), put(s, 'p2', DARIU, 1)] : [];
      const life = s.players.p2.life.length;
      s = resolve(attack(s, cancer));
      s = passFlashes(s);
      for (const f of foes) s = act(s, { type: 'declareBlock', player: 'p2', blockerId: f });
      s = finishBattle(resolve(s, foes));
      return { s, lost: life - s.players.p2.life.length, foes };
    };
    const blocked = run(true);
    expect(blocked.foes.some((f) => !blocked.s.players.p2.field.includes(f))).toBe(true);
    expect(blocked.lost).toBe(1); // อุสึบะคาเงโร่ 1 เท่านั้น
    const open = run(false);
    expect(open.lost).toBe(3); // เจ็ม 2 (แคนเซิร์ด 1 + อุสึบะ 1) + แคนเซิร์ด Lv2 1
  });
});

describe('BS27 (การ์ดพิมพ์ BS36) · เหลือง', () => {
  const plainBrave = (withSymbol: boolean) =>
    db.all().find((c) => c.type === 'brave' && !c.braveCondition?.imagine && (c.braveCondition?.minCost ?? 0) <= 1 && !c.braveCondition?.family && !c.braveCondition?.maxCost && (symbolCount(c) > 0) === withSymbol && !c.abilities.some((a) => a.kind === 'braveSlots'))!.cardNo;
  const braveOn = (s: GameState, host: string, cardNo: string) => {
    const id = `t27-br-${++seq}`;
    s.cards[id] = { id, cardNo, owner: s.cards[host]!.owner, state: s.cards[host]!.state, cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s.cards[host]!.braves.push(id);
    return id;
  };
  const STRAW = no('ฟรุตเซล สโตร-เบอร์รี่'); // [แปรรูป] คอสต์ 1

  it('การ์ดเหลืองผูกสคริปต์ได้ครบ', () => {
    const yellow = loadBS27Cards()
      .all()
      .filter((c) => c.colors.includes('yellow'));
    expect(yellow.length).toBeGreaterThanOrEqual(15);
    for (const c of yellow) {
      const covered = new Set(c.abilities.map((a) => a.source));
      c.effects.forEach((_, i) => expect(covered.has(i), `${c.name} บรรทัด ${i + 1}`).toBe(true));
    }
  });

  it('ฮังเกียวรอน: [รวมร่าง] โจมตี = BP-5000 กลายเป็น BP0 ทำลาย', () => {
    let s = setup();
    const h = put(s, 'p1', no('ฮังเกียวรอน'), 1);
    braveOn(s, h, plainBrave(true));
    const foe = put(s, 'p2', DARIU, 1);
    s = resolve(attack(s, h), [foe]);
    expect(s.players.p2.field).not.toContain(foe);
  });

  it('ฟรุตเซล โมโมพีช: Lv1 เด็คของทุกคนไม่ถูกทิ้ง · ถูกทิ้งจากเด็คโดยคู่แข่ง = นำแทรชทั้งหมดไปใต้สุดเด็คได้', () => {
    let s = setup();
    put(s, 'p1', no('ฟรุตเซล โมโมพีช'), 1);
    const foe = put(s, 'p2', DARIU, 1);
    const deck = s.players.p1.deck.length;
    queue(s, 'p2', foe, [{ do: 'mill', count: 3 }]);
    s = run(s);
    expect(s.players.p1.deck).toHaveLength(deck);
    let t = setup();
    const mp = card(t, 'p1', no('ฟรุตเซล โมโมพีช'), 'deck');
    const old = card(t, 'p1', DARIU, 'trashCards');
    const f2 = put(t, 'p2', DARIU, 1);
    t.turnPlayer = 'p2';
    queue(t, 'p2', f2, [{ do: 'mill', count: 1 }]);
    t = option(run(t), 'นำการ์ดทั้งหมด');
    if (t.choice?.kind === 'arrange') t = choose(t, { order: t.choice.cardIds } as never);
    expect(t.players.p1.trashCards).toHaveLength(0);
    expect(t.players.p1.deck.slice(-2)).toEqual(expect.arrayContaining([mp, old]));
  });

  it('วูล์ฟบอย: การ์ดในมือ เบรฟที่ไม่มีเจ็มของเราถูกอัญเชิญ = อัญเชิญไม่จ่ายคอสต์ได้', () => {
    let s = setup();
    const w = card(s, 'p1', no('วูล์ฟบอย'), 'hand');
    const br = card(s, 'p1', plainBrave(false), 'hand');
    s = summon(s, br);
    s = resolve(option(s, 'อัญเชิญวูล์ฟบอย'));
    expect(s.players.p1.field).toContain(w);
  });

  it('แจ็คโอแลนเทิร์น: ขณะอัญเชิญ เซฟิโร-แอรีสของคู่แข่ง (อัญเชิญแบบเสื่อมสภาพ) ไม่มีผล · Lv2 เมนสเต็ป เสื่อมสภาพตัวเอง = สปิริตคู่แข่งสูญเสียเอฟเฟกต์', async () => {
    const { effectsNegated } = await import('../src/rules');
    let s = setup();
    put(s, 'p2', no('เทพพฤกษาแกะขาว เซฟิโร-แอรีส'), 1);
    const j = card(s, 'p1', no('แจ็คโอแลนเทิร์น'), 'hand');
    s = summon(s, j);
    expect(s.cards[j]!.state).toBe('refresh');
    const d = card(s, 'p1', DARIU, 'hand');
    s = summon(s, d);
    expect(s.cards[d]!.state).toBe('exhausted');
    let t = setup();
    const jj = put(t, 'p1', no('แจ็คโอแลนเทิร์น'), 2);
    const foe = put(t, 'p2', no('เทพพฤกษาแกะขาว เซฟิโร-แอรีส'), 1);
    t = resolve(act(t, { type: 'activate', player: 'p1', cardId: jj, source: 2 }), [foe]);
    expect(t.cards[jj]!.state).toBe('exhausted');
    expect(effectsNegated(t, db, foe)).toBe(true);
  });

  it('เจ้าหญิงแอบเที่ยว สุเซริ: Lv2 โจมตี ใช้เมจิคสีเหลืองไม่จ่ายคอสต์ · มีเอฟเฟกต์เบิร์ส = ใช้เอฟเฟกต์เบิร์สแทนได้', () => {
    let s = setup();
    const su = put(s, 'p1', no('เจ้าหญิงแอบเที่ยว สุเซริ'), 2);
    const bb = card(s, 'p1', no('บอมบีม'), 'hand');
    const t1 = card(s, 'p1', no('บอนตัน'), 'trashCards');
    const t2 = card(s, 'p1', no('ฟรุตเซล ลา-ฟรองซ์'), 'trashCards');
    s = attack(s, su);
    s = choose(s, bb);
    s = option(s, 'ใช้เอฟเฟกต์เบิร์สแทน');
    s = resolve(s, [t1, t2]);
    // หลังจากนั้นสามารถจ่ายคอสต์ใช้ Flash ของบอมบีม: ไม่จ่าย
    if (s.choice?.kind === 'payCost') s = choose(s, null);
    expect(s.players.p1.hand).toEqual(expect.arrayContaining([t1, t2]));
    expect(s.players.p1.trashCards).toContain(bb);
  });

  it('เจ้าหญิงแอบเที่ยว สุเซริ: อัญเชิญ ทิ้งเมจิคที่วางนอกมือได้ (ผู้เล่นรายงาน 86.9.1: เดิมเลือกได้แค่ในมือ)', () => {
    let s = setup();
    const su = card(s, 'p1', no('เจ้าหญิงแอบเที่ยว สุเซริ'), 'hand');
    const inHand = card(s, 'p1', no('บอมบีม'), 'hand');
    const out = card(s, 'p1', no('บอมบีม'), 'hand');
    s.shownCards = [out];
    s = summon(s, su);
    s = option(s, 'ทิ้งการ์ดเมจิคในมือ/นอกมือ 1 ใบ: จั่วการ์ด 2 ใบ');
    expect(s.choice).toMatchObject({ kind: 'card' });
    expect((s.choice as { candidates: string[] }).candidates).toEqual(expect.arrayContaining([inHand, out]));
    s = resolve(choose(s, out));
    expect(s.players.p1.trashCards).toContain(out);
    expect(s.shownCards ?? []).not.toContain(out);
  });

  it('ฟรุตเซล ลา-ฟรองซ์: Mealtiply คอสต์ ≤5 · เคียว-ฮอร์นที่ถูกเปิด = คอสต์ 4 อัญเชิญได้ · ฟรอมาจที่ถูกเปิด = อัญเชิญได้เสมอ', () => {
    let s = setup();
    const kh = card(s, 'p1', no('ฟรุตเซล เคียว-ฮอร์น'), 'deck');
    const fr = card(s, 'p1', no('เจ้าหญิงภูตแห่งรสเลิศ ฟรอมาจ'), 'deck');
    const lf = card(s, 'p1', no('ฟรุตเซล ลา-ฟรองซ์'), 'hand');
    s = option(summon(s, lf), 'Mealtiply');
    const c = s.choice as Extract<GameState['choice'], { kind: 'multiSummon' }>;
    expect(c.kind).toBe('multiSummon');
    expect(c.candidates).toEqual(expect.arrayContaining([kh, fr]));
  });

  it('ฟรอมาจที่ถูกอัญเชิญด้วย Mealtiply นั้นเอง (Lv2) ไม่นำการ์ดที่ Mealtiply ทิ้งขึ้นมือ (Q&A ทางการ Q5952)', () => {
    let s = setup();
    const fr = card(s, 'p1', no('เจ้าหญิงภูตแห่งรสเลิศ ฟรอมาจ'), 'deck');
    const junk = card(s, 'p1', DARIU, 'deck'); // ไม่ใช่ [แปรรูป] = ถูกทิ้ง
    s.players.p1.deck = [fr, junk, ...s.players.p1.deck.filter((x) => x !== fr && x !== junk)];
    s = option(summon(s, card(s, 'p1', no('คูริน'), 'hand')), 'Mealtiply');
    const cores = normal(s);
    s = act(s, { type: 'choose', player: 'p1', pick: { summons: [{ cardId: fr, cores: cores.slice(0, 2) }] } }); // Lv2
    s = resolve(s);
    expect(s.players.p1.field).toContain(fr);
    expect(s.players.p1.trashCards).toContain(junk);
    expect(s.players.p1.hand).not.toContain(junk);
  });

  it('ฟรอมาจที่ถูกเปิดด้วย Mealtiply อัญเชิญเพิ่มได้นอกเหนือจาก 1 ใบ (Q5951: อัญเชิญพร้อมกัน · ผู้เล่นแจ้ง 86.8.9)', () => {
    let s = setup();
    const nana = card(s, 'p1', no('ฟรุตเซล นานาบะ'), 'deck'); // [แปรรูป] คอสต์ 3
    const fr = card(s, 'p1', no('เจ้าหญิงภูตแห่งรสเลิศ ฟรอมาจ'), 'deck');
    s.players.p1.deck = [fr, nana, ...s.players.p1.deck.filter((x) => x !== fr && x !== nana)];
    s = option(summon(s, card(s, 'p1', no('คูริน'), 'hand')), 'Mealtiply');
    const c = s.choice as Extract<GameState['choice'], { kind: 'multiSummon' }>;
    expect(c.max).toBe(1);
    expect(c.extra).toEqual([fr]);
    const cores = normal(s);
    // นานาบะ (1 ใบของ Mealtiply) + ฟรอมาจ (เพิ่ม) = อัญเชิญพร้อมกันได้
    s = act(s, { type: 'choose', player: 'p1', pick: { summons: [{ cardId: nana, cores: [cores[0]!] }, { cardId: fr, cores: [cores[1]!] }] } });
    expect(s.players.p1.field).toEqual(expect.arrayContaining([nana, fr]));
  });

  it('ฟรุตเซล เคียว-ฮอร์น: เมนสเต็ปของเรา สปิริตเราใช้ Mealtiply = นำสปิริตคู่แข่งคอสต์ ≤ คอสต์รวมที่เปิด กลับขึ้นมือ · Lv2 แอทแท็คสเต็ป [แปรรูป] ไม่ถูกป้องกันโดยสปิริต Lv2/Lv3', () => {
    let s = setup();
    put(s, 'p1', no('ฟรุตเซล เคียว-ฮอร์น'), 1);
    card(s, 'p1', DARIU, 'deck'); // คอสต์ 1
    card(s, 'p1', DARIU, 'deck'); // คอสต์ 1 → รวม 2
    const big = put(s, 'p2', no('ภูตแห่งรสเลิศ ซันเดย์'), 1); // คอสต์ 4
    const small = put(s, 'p2', DARIU, 1);
    const lf = card(s, 'p1', no('ฟรุตเซล ลา-ฟรองซ์'), 'hand');
    s = resolve(option(summon(s, lf), 'Mealtiply'), [small]);
    expect(s.players.p2.hand).toContain(small);
    expect(s.players.p2.field).toContain(big);
    const t = setup();
    put(t, 'p1', no('ฟรุตเซล เคียว-ฮอร์น'), 2);
    const atk = put(t, 'p1', STRAW, 1);
    const lv2 = put(t, 'p2', DARIU, 3);
    const lv1 = put(t, 'p2', DARIU, 1);
    t.phase = 'attack';
    expect(costBlockBan(t, db, atk, lv2)).toBeTruthy();
    expect(costBlockBan(t, db, atk, lv1)).toBeNull();
  });

  it('ภูตแห่งรสเลิศ ซูเซ็ตต์: Lv2 เบรฟที่ไม่มีเจ็มของเราถูกอัญเชิญ = ใช้ Mealtiply ของสปิริตเรา 1 ตัว', () => {
    let s = setup();
    put(s, 'p1', no('ภูตแห่งรสเลิศ ซูเซ็ตต์'), 2);
    const lf = put(s, 'p1', no('ฟรุตเซล ลา-ฟรองซ์'), 1);
    const st = card(s, 'p1', STRAW, 'deck');
    const br = card(s, 'p1', plainBrave(false), 'hand');
    s = summon(s, br);
    expect(s.choice).toMatchObject({ kind: 'card', candidates: [lf] });
    s = option(choose(s, lf), 'Mealtiply: เปิด');
    expect(s.choice?.kind).toBe('multiSummon');
    s = choose(s, { summons: [{ cardId: st, cores: normal(s).slice(0, 1) }] } as never);
    s = resolve(s);
    expect(s.players.p1.field).toContain(st);
  });

  it('บอนตัน: ถูกทำลายโดยคู่แข่ง = ใช้ Mealtiply ของตัวเองได้', () => {
    let s = setup();
    s.turnPlayer = 'p2';
    s.phase = 'main';
    const bt = put(s, 'p1', no('บอนตัน'), 1);
    const st = card(s, 'p1', STRAW, 'deck');
    const foe = put(s, 'p2', DARIU, 1);
    queue(s, 'p2', foe, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }]);
    s = option(option(choose(run(s), bt), 'ใช้ Mealtiply'), 'Mealtiply: เปิด');
    expect(s.choice?.kind).toBe('multiSummon');
    s = resolve(choose(s, { summons: [{ cardId: st, cores: normal(s, 'p1').slice(0, 1) }] } as never));
    expect(s.players.p1.field).toContain(st);
  });

  it('เทพมารพุดดิ้ง: ขวา อัญเชิญคอสต์ ≤3 จากแทรช · ซ้าย ในเทิร์นนี้สปิริตคอสต์ ≤7 ของเรา BP+5000', () => {
    let s = setup();
    const r = put(s, 'p1', DARIU, 1);
    imagineOn(s, r, 'right', 'เทพมารพุดดิ้ง');
    const tr = card(s, 'p1', STRAW, 'trashCards');
    s = resolve(attack(s, r), [tr]);
    expect(s.players.p1.field).toContain(tr);
    let t = setup();
    const l = put(t, 'p1', DARIU, 1);
    imagineOn(t, l, 'left', 'เทพมารพุดดิ้ง');
    const other = put(t, 'p1', DARIU, 1);
    t = resolve(attack(t, l));
    expect(currentBp(t, db, other)).toBe(3000 + 5000);
  });

  it('เทพมารสวรรค์: ขวา ทำลาย BP ≤6000 สำเร็จ = ทำลายเน็กซัส', () => {
    let s = setup();
    const r = put(s, 'p1', no('ภูตแห่งรสเลิศ ซันเดย์'), 1);
    imagineOn(s, r, 'right', 'เทพมารสวรรค์');
    const foe = put(s, 'p2', DARIU, 1);
    const nx = put(s, 'p2', no('No.29 แอปเปิลกู้ด'), 0);
    s = resolve(attack(s, r), [foe, nx]);
    expect(s.players.p2.field).not.toContain(foe);
    expect(s.players.p2.field).not.toContain(nx);
  });

  it('No.29 แอปเปิลกู้ด: [แปรรูป] BP+3000 · Lv2 เทิร์นของเรา + โซลคอร์ = สปิริตคอสต์ 3/6/9 ของคู่แข่งสูญเสียเอฟเฟกต์', async () => {
    const { effectsNegated } = await import('../src/rules');
    const s = setup();
    put(s, 'p1', no('No.29 แอปเปิลกู้ด'), 1, true);
    const st = put(s, 'p1', STRAW, 1);
    expect(currentBp(s, db, st)).toBe(1000 + 3000);
    const c3 = put(s, 'p2', no('แจ็คโอแลนเทิร์น'), 1); // คอสต์ 3
    const c4 = put(s, 'p2', no('เจ้าหญิงแอบเที่ยว สุเซริ'), 1); // คอสต์ 4
    expect(effectsNegated(s, db, c3)).toBe(true);
    expect(effectsNegated(s, db, c4)).toBe(false);
    s.turnPlayer = 'p2';
    expect(effectsNegated(s, db, c3)).toBe(false);
  });

  it('บอมบีม: Flash BP-6000 กลายเป็น BP0 ทำลาย', () => {
    let s = setup();
    s.phase = 'main';
    const foe = put(s, 'p2', DARIU, 1);
    const m = card(s, 'p1', no('บอมบีม'), 'hand');
    s = resolve(act(s, { type: 'useMagic', player: 'p1', cardId: m, payment: normal(s).slice(0, costOf(s, m)), timing: 'flash' }), [foe]);
    expect(s.players.p2.field).not.toContain(foe);
  });

  it('เจ้าหญิงภูตแห่งรสเลิศ ฟรอมาจ: [คนธรรพ์]/[แปรรูป] ถูกทำลายโดยเอฟเฟกต์คู่แข่ง = คงอยู่สภาพเดิมได้ · Lv2 อัญเชิญด้วย Mealtiply = การ์ดที่ Mealtiply ทิ้งขึ้นมือ', () => {
    let s = setup();
    s.turnPlayer = 'p2';
    s.phase = 'main';
    put(s, 'p1', no('เจ้าหญิงภูตแห่งรสเลิศ ฟรอมาจ'), 1);
    const st = put(s, 'p1', STRAW, 1);
    const foe = put(s, 'p2', DARIU, 1);
    queue(s, 'p2', foe, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }]);
    s = option(choose(run(s), st), 'ฟรุตเซล สโตร-เบอร์รี่ คงอยู่');
    expect(s.players.p1.field).toContain(st);
    expect(s.cards[st]!.state).toBe('refresh');
    let t = setup();
    put(t, 'p1', no('เจ้าหญิงภูตแห่งรสเลิศ ฟรอมาจ'), 2);
    const d2 = card(t, 'p1', DARIU, 'deck');
    const s2 = card(t, 'p1', STRAW, 'deck');
    const lf = card(t, 'p1', no('ฟรุตเซล ลา-ฟรองซ์'), 'hand');
    t = option(summon(t, lf), 'Mealtiply');
    t = resolve(choose(t, { summons: [{ cardId: s2, cores: normal(t).slice(0, 1) }] } as never));
    expect(t.players.p1.field).toContain(s2);
    expect(t.players.p1.hand).toContain(d2);
  });
});

describe('แจ็คโอแลนเทิร์น "ขณะถูกอัญเชิญ สปิริตคู่แข่งสูญเสียเอฟเฟกต์" (ครอบคลุมทุกผล)', () => {
  it('โคโตเนะของคู่แข่งจำกัดอัญเชิญเทิร์นละ 3 ตัว: แจ็คยังอัญเชิญได้ ตัวอื่นไม่ได้ · หลังลงสนามแล้วผลของคู่แข่งกลับมา', async () => {
    const { effectsNegated } = await import('../src/rules');
    let s = setup();
    const k = put(s, 'p2', no('ดีว่านิรันดร์ โคโตเนะ'), 1);
    put(s, 'p2', no('นักร้อง อาร์เชีย'), 1);
    put(s, 'p2', no('นักร้อง มาริกะ'), 1);
    s.summonCount = { turn: s.turn, p1: 3, p2: 0 } as never;
    const d = card(s, 'p1', DARIU, 'hand');
    expect(() => summon(s, d)).toThrow();
    const j = card(s, 'p1', no('แจ็คโอแลนเทิร์น'), 'hand');
    s = summon(s, j);
    expect(s.players.p1.field).toContain(j);
    // ลงสนามแล้ว = ไม่ใช่ "ขณะถูกอัญเชิญ"
    expect(effectsNegated(s, db, k)).toBe(false);
  });
});

describe('BS27 (การ์ดพิมพ์ BS36) · ฟ้า', () => {
  const braveOn = (s: GameState, host: string, cardNo: string) => {
    const id = `t27-br-${++seq}`;
    s.cards[id] = { id, cardNo, owner: s.cards[host]!.owner, state: s.cards[host]!.state, cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s.cards[host]!.braves.push(id);
    return id;
  };
  const hand = (s: GameState, p: PlayerId, n: number) => Array.from({ length: n }, () => card(s, p, DARIU, 'hand'));
  const toAtk = (s: GameState) => act(s, { type: 'endMain', player: 'p1' });

  it('การ์ดฟ้าผูกสคริปต์ได้ครบ', () => {
    const blue = loadBS27Cards()
      .all()
      .filter((c) => c.colors.includes('blue'));
    expect(blue.length).toBeGreaterThanOrEqual(14);
    for (const c of blue) {
      const covered = new Set(c.abilities.map((a) => a.source));
      c.effects.forEach((_, i) => expect(covered.has(i), `${c.name} บรรทัด ${i + 1}`).toBe(true));
    }
  });

  it('คาโมโนะ เก็นไน: แอทแท็คสเต็ป เด็คคู่แข่งถูกทิ้ง = จั่ว 1 ทิ้ง 1', () => {
    let s = setup();
    put(s, 'p1', no('คาโมโนะ เก็นไน'), 1);
    const atk = put(s, 'p1', no('สัตว์ดีเดือดลำดับที่สิบ บาบิเรเซอร์'), 1); // โจมตี = ทิ้งเด็คคู่แข่ง 2
    const extra = card(s, 'p1', DARIU, 'hand');
    const handN = s.players.p1.hand.length;
    s = resolve(attack(s, atk), [extra]);
    expect(s.players.p2.trashCards).toHaveLength(2);
    expect(s.players.p1.hand).toHaveLength(handN);
    expect(s.players.p1.trashCards).toContain(extra);
  });

  it('สัตว์ดีเดือดลำดับที่สอง คาบาคูดะ: เมนสเต็ป [สิบมงกุฎ] ของเราถูกอัญเชิญ = คอร์วอยด์ (เทิร์นละ 1 ครั้ง)', () => {
    let s = setup();
    const k = put(s, 'p1', no('สัตว์ดีเดือดลำดับที่สอง คาบาคูดะ'), 1);
    s = summon(s, card(s, 'p1', no('สัตว์ดีเดือดลำดับที่สิบ บาบิเรเซอร์'), 'hand'));
    expect(s.cards[k]!.cores).toHaveLength(2);
    s = summon(s, card(s, 'p1', no('สัตว์ดีเดือดลำดับที่สิบ บาบิเรเซอร์'), 'hand'));
    expect(s.cards[k]!.cores).toHaveLength(2);
  });

  it('ทานุบีท: ป้องกัน = ทิ้งเด็คคู่แข่ง 3 ใบ ต่อการ์ดสปิริตที่ทิ้ง BP+5000', () => {
    let s = setup();
    s.turnPlayer = 'p2';
    s.phase = 'attack';
    const t = put(s, 'p1', no('ทานุบีท'), 1);
    const atk = put(s, 'p2', DARIU, 1);
    s = act(s, { type: 'declareAttack', player: 'p2', attackerId: atk });
    s = passFlashes(s);
    s = resolve(act(s, { type: 'declareBlock', player: 'p1', blockerId: t }));
    expect(s.players.p2.trashCards).toHaveLength(3);
    expect(currentBp(s, db, t)).toBe(3000 + 15000);
  });

  it('บาบิเรเซอร์ Lv2 ระหว่าง Seal: [สิบมงกุฎ] ของเราโจมตีอยู่ = คู่แข่งต้องจ่ายคอสต์ของเบิร์สนั้นเพื่อสั่งใช้', () => {
    let s = setup();
    seal(s, 'p1');
    const b = put(s, 'p1', no('สัตว์ดีเดือดลำดับที่สิบ บาบิเรเซอร์'), 2);
    const bst = card(s, 'p2', no('บอมบีม'), 'hand');
    s.players.p2.hand = s.players.p2.hand.filter((x) => x !== bst);
    s.players.p2.burst = bst;
    s = finishBattle(resolve(attack(s, b)));
    void s;
    // ไลฟ์ลด → เบิร์สบอมบีม (หลังจากสปิริตถูกทำลาย) ไม่ตรงเงื่อนไข: ใช้ซูเซ็ตต์ (หลังเสียไลฟ์) แทน
    let t = setup();
    seal(t, 'p1');
    const b2 = put(t, 'p1', no('สัตว์ดีเดือดลำดับที่สิบ บาบิเรเซอร์'), 2);
    const sz = card(t, 'p2', no('ภูตแห่งรสเลิศ ซูเซ็ตต์'), 'hand');
    t.players.p2.hand = t.players.p2.hand.filter((x) => x !== sz);
    t.players.p2.burst = sz;
    t = attack(t, b2);
    for (let i = 0; i < 10 && !(t.choice?.kind === 'option' && t.choice.player === 'p2'); i++) {
      if (t.choice) t = resolve(t);
      else if (t.battle?.flash) t = act(t, { type: 'passFlash', player: t.battle.flash.priority });
      else if (t.battle?.step === 'declareBlock') t = act(t, { type: 'noBlock', player: 'p2' });
      else break;
    }
    const c = t.choice as Extract<GameState['choice'], { kind: 'option' }>;
    expect(c.options[0]).toContain('จ่ายคอสต์ 5');
    t = choose(t, 0);
    expect(t.choice?.kind).toBe('payCost');
  });

  it('สัตว์แปลกประหลาดลำดับที่แปด ทวินเฮดไลอ้อน: มือ ≤3 ไม่ถูกทำลายโดยเอฟเฟกต์คู่แข่ง · มือ ≤2 BP+10000 เจ็ม +1 · Lv3 มือ ≤1 โจมตี ทำลายคอสต์รวม ≤10', () => {
    let s = setup();
    s.players.p1.hand = [];
    const tw = put(s, 'p1', no('สัตว์แปลกประหลาดลำดับที่แปด ทวินเฮดไลอ้อน'), 4);
    expect(currentBp(s, db, tw)).toBe(8000 + 10000);
    hand(s, 'p1', 3);
    expect(currentBp(s, db, tw)).toBe(8000);
    const foe = put(s, 'p2', DARIU, 1);
    queue(s, 'p2', foe, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }]);
    s = resolve(run(s), [tw]);
    expect(s.players.p1.field).toContain(tw);
    let t = setup();
    t.players.p1.hand = [];
    const tw2 = put(t, 'p1', no('สัตว์แปลกประหลาดลำดับที่แปด ทวินเฮดไลอ้อน'), 4);
    const a = put(t, 'p2', no('ภูตแห่งรสเลิศ ซันเดย์'), 1); // 4
    const b = put(t, 'p2', no('ภูตแห่งรสเลิศ ซันเดย์'), 1); // 4
    const c = put(t, 'p2', no('ภูตแห่งรสเลิศ ซันเดย์'), 1); // 4 → รวม 12 เกิน
    t = resolve(attack(t, tw2), [a, b, c]);
    expect([a, b, c].filter((x) => t.players.p2.field.includes(x))).toHaveLength(1);
  });

  it('สเนคิริน: ทิ้งการ์ดในมือ 2 ใบ = ทำลายคอสต์ ≤5 ได้ 2 ตัว · Lv2 มือ 0 ใบ ดูเบิร์ส ไม่ใช่สีฟ้า = ทิ้ง', () => {
    let s = setup();
    s.players.p1.hand = [];
    hand(s, 'p1', 2);
    const sn = put(s, 'p1', no('สเนคิริน'), 3);
    const a = put(s, 'p2', DARIU, 1);
    const b = put(s, 'p2', DARIU, 1);
    const bst = card(s, 'p2', no('บอมบีม'), 'hand');
    s.players.p2.hand = s.players.p2.hand.filter((x) => x !== bst);
    s.players.p2.burst = bst;
    s = attack(s, sn);
    // ทิ้งทีละใบจนหมด
    for (let i = 0; i < 6 && s.choice?.kind === 'card' && s.choice.prompt.includes('ทิ้ง'); i++) s = choose(s, s.choice.candidates[0]!);
    s = resolve(s, [a, b]);
    expect(s.players.p2.field).not.toContain(a);
    expect(s.players.p2.field).not.toContain(b);
    expect(s.players.p2.burst).toBeNull();
  });

  it('เบนเท็นฮิเมะ สรัสวตี: เปิด 5 ใบ เมียวโอชื่อต่างกัน 2 ใบขึ้นมือ · ฟูจิน/ไรจินในมือคอสต์ 3 · Lv2 โจมตีทำลายคอสต์ 6/9/12', () => {
    let s = setup();
    const f1 = card(s, 'p1', no('ฟูจินเมียวโอ'), 'deck');
    const f2 = card(s, 'p1', no('ฟูจินเมียวโอ'), 'deck');
    const r1 = card(s, 'p1', no('ไรจินเมียวโอ'), 'deck');
    const r2 = card(s, 'p1', no('ไรจินเมียวโอ'), 'deck');
    const sv = card(s, 'p1', no('เบนเท็นฮิเมะ สรัสวตี'), 'hand');
    s = summon(s, sv);
    expect(s.choice).toMatchObject({ kind: 'card' });
    s = choose(s, r1);
    // ใบที่ 2: ชื่อซ้ำกับไรจินไม่ได้ → ฟูจิน
    expect((s.choice as { candidates: string[] }).candidates).toEqual(expect.arrayContaining([f1, f2]));
    expect((s.choice as { candidates: string[] }).candidates).not.toContain(r2);
    s = resolve(choose(s, f1));
    expect(s.players.p1.hand).toEqual(expect.arrayContaining([r1, f1]));
    expect(baseCost(s, db, f1)).toBe(3);
    let t = setup();
    const sv2 = put(t, 'p1', no('เบนเท็นฮิเมะ สรัสวตี'), 3);
    const c6 = put(t, 'p2', no('นินจาพเนจร นิจิโร่'), 1); // 6
    const c5 = put(t, 'p2', no('นินจาเขี้ยวพิสดาร ชีตาห์'), 1); // 5
    t = attack(t, sv2);
    expect(t.choice).toMatchObject({ kind: 'card', candidates: [c6] });
    t = resolve(t, [c6]);
    expect(t.players.p2.field).not.toContain(c6);
    expect(t.players.p2.field).toContain(c5);
  });

  it('สัตว์ดีเดือดลำดับที่สิบ กริซแครช: ถูกทิ้งจากมือโดยเอฟเฟกต์ของเรา = อัญเชิญแทนการลงแทรชได้', () => {
    let s = setup();
    s.players.p1.hand = [];
    const g = card(s, 'p1', no('สัตว์ดีเดือดลำดับที่สิบ กริซแครช'), 'hand');
    const src = put(s, 'p1', DARIU, 1);
    queue(s, 'p1', src, [{ do: 'discard', count: 1 }]);
    s = choose(run(s), g);
    s = option(s, 'อัญเชิญ');
    s = resolve(s);
    expect(s.players.p1.field).toContain(g);
  });

  it('กริซแครช Lv2 ระหว่าง Seal: โจมตี ทิ้งเด็คคู่แข่ง 7 ใบ มีเมจิค = ทำลายสปิริตคอสต์สูงสุด', () => {
    let s = setup();
    seal(s, 'p1');
    const g = put(s, 'p1', no('สัตว์ดีเดือดลำดับที่สิบ กริซแครช'), 2);
    card(s, 'p2', no('บอมบีม'), 'deck');
    const big = put(s, 'p2', no('นินจาพเนจร นิจิโร่'), 1);
    const small = put(s, 'p2', DARIU, 1);
    s = resolve(attack(s, g));
    expect(s.players.p2.trashCards.length).toBeGreaterThanOrEqual(7);
    expect(s.players.p2.field).not.toContain(big);
    expect(s.players.p2.field).toContain(small);
  });

  it('เทพมารกุ้ง / เทพมารสำริด: ขวา จั่ว 2 ทิ้ง 2 / ทิ้งเด็ค 3 · ซ้าย ป้องกันไม่ได้ / คอสต์ ≤4 กลับบนสุดเด็ค', async () => {
    const { turnLocked } = await import('../src/rules');
    let s = setup();
    const r = put(s, 'p1', DARIU, 1);
    imagineOn(s, r, 'right', 'เทพมารกุ้ง');
    const handN = s.players.p1.hand.length;
    s = resolve(attack(s, r));
    expect(s.players.p1.hand).toHaveLength(handN);
    let t = setup();
    const l = put(t, 'p1', DARIU, 1);
    imagineOn(t, l, 'left', 'เทพมารกุ้ง');
    const foe = put(t, 'p2', DARIU, 1);
    t = resolve(attack(t, l), [foe]);
    expect(turnLocked(t, foe, true)).toBe(true);
    let u = setup();
    const l2 = put(u, 'p1', no('ภูตแห่งรสเลิศ ซันเดย์'), 1);
    imagineOn(u, l2, 'left', 'เทพมารสำริด');
    const f2 = put(u, 'p2', DARIU, 1);
    u = resolve(attack(u, l2), [f2]);
    expect(u.players.p2.deck[0]).toBe(f2);
  });

  it('No.47 ออฟฟิงโรป: สปิริตไม่รวมร่างของคู่แข่งโจมตี = จ่ายคอร์รีเสิร์ฟ 1 เม็ดลงแทรช · Lv2 ระหว่าง Seal [ครามดีเดือด] ของเราโจมตี = คู่แข่งใช้เมจิคไม่ได้', async () => {
    const { attackReserveTaxFor, magicBanned } = await import('../src/rules');
    const s = setup();
    put(s, 'p2', no('No.47 ออฟฟิงโรป'), 0);
    const atk = put(s, 'p1', DARIU, 1);
    s.phase = 'attack';
    expect(attackReserveTaxFor(s, db, atk).cores).toBe(1);
    braveOn(s, atk, db.all().find((c) => c.type === 'brave' && !c.braveCondition?.imagine && (c.braveCondition?.minCost ?? 0) <= 1)!.cardNo);
    expect(attackReserveTaxFor(s, db, atk).cores).toBe(0);
    let t = setup();
    seal(t, 'p1');
    put(t, 'p1', no('No.47 ออฟฟิงโรป'), 2);
    const k = put(t, 'p1', no('สัตว์ดีเดือดลำดับที่สิบ บาบิเรเซอร์'), 1);
    t = attack(t, k);
    expect(magicBanned(t, 'p2', db, db.get(no('บอมบีม')))).toBe(true);
  });

  it('ไวลด์แครช: ทำลายเบรฟของคู่แข่ง · ระหว่าง Seal ในเทิร์นนี้ [ครามดีเดือด] ของเราถูกป้องกัน = ทิ้งเด็คคู่แข่ง 3 ใบ', () => {
    let s = setup();
    seal(s, 'p1');
    s.phase = 'main';
    const k = put(s, 'p1', no('อุริมาจิโร่'), 1);
    const blk = put(s, 'p2', DARIU, 1);
    const m = card(s, 'p1', no('ไวลด์แครช'), 'hand');
    s = resolve(act(s, { type: 'useMagic', player: 'p1', cardId: m, payment: normal(s).slice(0, costOf(s, m)), timing: 'flash' }));
    s = attack(s, k);
    s = passFlashes(s);
    s = resolve(act(s, { type: 'declareBlock', player: 'p2', blockerId: blk }));
    expect(s.players.p2.trashCards.length).toBeGreaterThanOrEqual(3);
  });

  it('คาลามิตี้-โบอา: Seal ตอนโจมตี · ระหว่าง Seal [Stampede] ระบุคอสต์ต่ำสุด ทำลายได้ = ตัวถัดไปป้องกันต่อ · Lv2 ผู้ป้องกันถูกทำลาย = ทิ้งเด็ค 8 ใบ', () => {
    let s = setup();
    seal(s, 'p1');
    const cb = put(s, 'p1', no('สิบสองจักรพรรดิเทพแห่งปีกุน คาลามิตี้-โบอา'), 4); // Lv2 18000
    const c1 = put(s, 'p2', DARIU, 1); // คอสต์ 1
    const c4 = put(s, 'p2', no('ภูตแห่งรสเลิศ ซันเดย์'), 1); // คอสต์ 4 BP 8000
    s = attack(s, cb);
    expect(s.choice).toMatchObject({ kind: 'card', candidates: [c1] });
    s = resolve(choose(s, c1));
    s = finishBattle(s);
    expect(s.players.p2.field).not.toContain(c1);
    expect(s.players.p2.field).not.toContain(c4);
    expect(s.players.p2.trashCards.length).toBeGreaterThanOrEqual(2 + 16);
  });

  it('คาลามิตี้-โบอา Lv2: ผู้ป้องกันถูกทำลายแต่คงอยู่ (สุครีพ · คู่แข่งเลือก) = ยังทิ้งเด็ค 8 ใบ (ผู้เล่นรายงาน 86.8.13)', () => {
    let s = setup();
    seal(s, 'p1');
    const cb = put(s, 'p1', no('สิบสองจักรพรรดิเทพแห่งปีกุน คาลามิตี้-โบอา'), 4);
    const nara = put(s, 'p2', no('วานรไม้ลำดับที่สาม นารา'), 1); // [สัตว์มายา] คอสต์ 5
    s.turnBpStay = [{ player: 'p2', turn: s.turn, filter: { types: ['spirit', 'brave'], family: 'สัตว์มายา' }, by: nara, source: 0, anyWay: true, may: true }];
    const deck0 = s.players.p2.deck.length;
    s = attack(s, cb);
    if (s.choice?.kind === 'card') s = choose(s, nara);
    s = resolve(s);
    let stayed = 0;
    for (let i = 0; i < 40 && s.battle; i++) {
      const c = s.choice;
      if (c?.kind === 'option' && c.options.some((o) => o.includes('คงอยู่บนฟิลด์'))) (stayed++, (s = option(s, 'วานรไม้')));
      else if (c?.kind === 'option') s = choose(s, Math.max(0, c.options.findIndex((o) => o.startsWith('ไม่'))));
      else if (c?.kind === 'card') s = choose(s, c.optional ? null : c.candidates[0]!);
      else if (c) s = choose(s, null);
      else if (s.battle.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
      else if (s.battle.step === 'declareBlock') s = act(s, { type: 'noBlock', player: 'p2' });
      else break;
    }
    expect(stayed).toBe(1);
    expect(s.players.p2.field).toContain(nara);
    expect(deck0 - s.players.p2.deck.length).toBe(8);
  });

  it('คาลามิตี้-โบอา [Stampede]: ผู้ป้องกันถูกทำลายแต่คงอยู่ (โรเซตต์ Lv2) = ออกจากการต่อสู้แล้ว ไม่ถูกระบุซ้ำ · การต่อสู้จบได้ ไม่ค้าง (ผู้เล่นรายงาน 86.9.1)', () => {
    let s = setup();
    seal(s, 'p1');
    const cb = put(s, 'p1', no('สิบสองจักรพรรดิเทพแห่งปีกุน คาลามิตี้-โบอา'), 4); // Lv2 18000
    const ro = put(s, 'p2', no('ภูตแห่งรสเลิศ โรเซตต์'), 2); // คอสต์ 3 Lv2: ถูกทำลายโดยคู่แข่ง = คงอยู่
    const c4 = put(s, 'p2', no('ภูตแห่งรสเลิศ ซันเดย์'), 1); // คอสต์ 4
    s = attack(s, cb);
    if (s.choice?.kind === 'card') s = choose(s, ro);
    s = resolve(s);
    const designated: string[] = [];
    for (let i = 0; i < 60 && s.battle; i++) {
      const c = s.choice;
      if (s.battle.chargeNext) designated.push(s.battle.chargeNext);
      if (c?.kind === 'option') s = choose(s, Math.max(0, c.options.findIndex((o) => o.startsWith('ไม่'))));
      else if (c?.kind === 'card') s = choose(s, c.optional ? null : c.candidates[0]!);
      else if (c) s = choose(s, null);
      else if (s.battle.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
      else if (s.battle.step === 'declareBlock') s = act(s, { type: 'noBlock', player: 'p2' });
      else break;
    }
    expect(s.battle).toBeNull(); // จบการต่อสู้ (เดิมค้างที่ flashAfterBlock โดยไม่มีช่วง Flash)
    expect(s.players.p2.field).toContain(ro); // โรเซตต์คงอยู่
    expect(s.players.p2.field).not.toContain(c4); // ตัวถัดไปถูกระบุและถูกทำลาย
    expect(designated).not.toContain(ro);
  });

  it('คาลามิตี้-โบอา [Stampede]: อิมาจินเบรฟรูปแบบสปิริตป้องกันไม่ได้ = ไม่ถูกระบุ แม้คอสต์ต่ำสุด (ผู้เล่นรายงาน 86.8.13)', () => {
    let s = setup();
    seal(s, 'p1');
    const cb = put(s, 'p1', no('สิบสองจักรพรรดิเทพแห่งปีกุน คาลามิตี้-โบอา'), 4);
    const im = put(s, 'p2', no('นกพันดาบ คาเครน'), 1); // อิมาจิน คอสต์ 5 อยู่เดี่ยว
    const c6 = put(s, 'p2', no('สิบสองจักรพรรดิเทพแห่งปีกุน คาลามิตี้-โบอา'), 1); // คอสต์ 6
    s = attack(s, cb);
    // ตัวที่ป้องกันได้มีตัวเดียว = ระบุให้เองหรือถาม · ต้องไม่ใช่อิมาจิน
    if (s.choice?.kind === 'card') expect(s.choice.candidates).not.toContain(im);
    expect(s.battle?.chosenBlockers ?? []).not.toContain(im);
    expect(s.battle?.chargeNext).not.toBe(im);
    // ตัวที่ถูกระบุ = คาลามิตี้-โบอาของคู่แข่ง (ตัวที่ป้องกันได้คอสต์ต่ำสุด)
    const picked = s.choice?.kind === 'card' ? s.choice.candidates : s.battle?.chosenBlockers ?? [];
    expect(picked).toContain(c6);
  });

  it('คาลามิตี้-โบอา [Stampede] + คาร์เนจ-เรดโบร์ (เล็งอัลติเมทได้): คู่แข่งมีแต่อัลติเมท = ระบุอัลติเมทคอสต์ต่ำสุด (ผู้เล่นรายงาน 86.9.1)', () => {
    let s = setup();
    seal(s, 'p1');
    const cb = put(s, 'p1', no('สิบสองจักรพรรดิเทพแห่งปีกุน คาลามิตี้-โบอา'), 4);
    put(s, 'p1', no('สัตว์ดีเดือดลำดับที่แปด คาร์เนจ-เรดโบร์'), 1);
    // ตามรายงาน: คู่แข่งมีอัลติเมท บีทเทิลกอน (SD36-C002) + มุเก็นดราก้อน (BS28-X03)
    const [lo, hi] = ['SD36-C002', 'BS28-X03'].sort((x, y) => db.get(x).cost - db.get(y).cost);
    const u1 = put(s, 'p2', lo!, 3);
    const u2 = put(s, 'p2', hi!, 3);
    s = attack(s, cb);
    const picked = s.choice?.kind === 'card' ? s.choice.candidates : (s.battle?.chosenBlockers ?? []);
    expect(picked).toEqual([u1]);
    expect(picked).not.toContain(u2);
  });
});

describe('BS36 ฟ้า (เจ้าของโปรเจกต์ตรวจ): Stampede / คาโมโนะ / กริซแครช', () => {
  it('Stampede ข้อควรทราบ 4: ผู้ป้องกันที่รวมร่างถูกทำลาย = เบรฟที่เหลืออยู่ระบุเป็นใบถัดไปไม่ได้ · คอสต์เท่ากันหลายตัว = เลือกเอง', () => {
    let s = setup();
    seal(s, 'p1');
    const cb = put(s, 'p1', no('สิบสองจักรพรรดิเทพแห่งปีกุน คาลามิตี้-โบอา'), 4);
    const host = put(s, 'p2', DARIU, 1); // คอสต์ 1 (+เบรฟ)
    const brv = db.all().find((c) => c.type === 'brave' && !c.braveCondition?.imagine && (c.braveCondition?.minCost ?? 0) <= 1 && c.cost <= 5)!;
    const b = `t27-br-${++seq}`;
    s.cards[b] = { id: b, cardNo: brv.cardNo, owner: 'p2', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s.cards[host]!.braves.push(b);
    const x = put(s, 'p2', no('นินจาพเนจร นิจิโร่'), 1); // คอสต์ 6
    const y = put(s, 'p2', no('นินจาพเนจร นิจิโร่'), 1); // คอสต์ 6
    s = attack(s, cb);
    // คอสต์บนสนามของ host = 1 + คอสต์เบรฟ → ตัวต่ำสุด: ระบุ host ถ้าต่ำสุด ไม่งั้น x/y
    const first = (s.choice as { candidates: string[] }).candidates;
    s = choose(s, first[0]!);
    for (let i = 0; i < 20 && s.battle; i++) {
      const c = s.choice;
      if (c?.kind === 'card' && c.prompt.includes('Stampede')) {
        expect(c.candidates).not.toContain(b);
        s = choose(s, c.candidates[0]!);
      } else if (c?.kind === 'option') s = choose(s, Math.max(0, c.options.findIndex((o) => o.startsWith('ไม่'))));
      else if (c?.kind === 'card') s = choose(s, c.optional ? null : c.candidates[0]!);
      else if (c?.kind === 'placeCores') s = choose(s, { pay: normal(s, c.player).slice(0, Math.max(1, c.min)) });
      else if (c) s = choose(s, null);
      else if (s.battle.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
      else break;
    }
    expect(s.players.p2.field).not.toContain(x);
    expect(s.players.p2.field).not.toContain(y);
  });

  it('คาโมโนะ เก็นไน: เด็คคู่แข่งถูกทิ้งโดยเอฟเฟกต์ของคู่แข่งเองก็นับ', () => {
    let s = setup();
    put(s, 'p1', no('คาโมโนะ เก็นไน'), 1);
    const atk = put(s, 'p1', DARIU, 1);
    const extra = card(s, 'p1', DARIU, 'hand');
    const handN = s.players.p1.hand.length;
    s = attack(s, atk);
    const foe = put(s, 'p2', DARIU, 1);
    queue(s, 'p2', foe, [{ do: 'millSelf', count: 1 }]);
    s = resolve(act(s, { type: 'passFlash', player: s.battle!.flash!.priority }), [extra]);
    expect(s.players.p1.trashCards).toContain(extra);
    expect(s.players.p1.hand).toHaveLength(handN);
  });

  it('กริซแครช: ทิ้งการ์ดในมือทั้งหมดด้วยเอฟเฟกต์ของเรา = อัญเชิญได้ · ถูกเอฟเฟกต์คู่แข่งบังคับทิ้ง = ไม่ได้', () => {
    let s = setup();
    s.players.p1.hand = [];
    const g = card(s, 'p1', no('สัตว์ระเบิดลำดับที่สิบ กริซแครช'.replace('ระเบิด', 'ดีเดือด')), 'hand');
    const src = put(s, 'p1', DARIU, 1);
    queue(s, 'p1', src, [{ do: 'discardAllHand' }]);
    s = resolve(option(run(s), 'อัญเชิญ'));
    expect(s.players.p1.field).toContain(g);
    let t = setup();
    t.players.p1.hand = [];
    const g2 = card(t, 'p1', no('สัตว์ดีเดือดลำดับที่สิบ กริซแครช'), 'hand');
    const foe = put(t, 'p2', DARIU, 1);
    queue(t, 'p1', foe, [{ do: 'discard', count: 1 }]);
    t = choose(run(t), g2);
    expect(t.choice).toBeNull();
    expect(t.players.p1.trashCards).toContain(g2);
  });
});

describe('ดาบเทพเพลิงเจิดจ้า Lv2 + เบิร์สอัลติเมท เซเบอร์ (ผู้เล่นรายงาน 86.7.4 · Q19304)', () => {
  const run2 = (nexusCores: number | null, life: number) => {
    let s = setup();
    s.turnPlayer = 'p2';
    s.phase = 'attack';
    if (nexusCores !== null) put(s, 'p1', no('ดาบเทพเพลิงเจิดจ้า'), nexusCores);
    const sb = card(s, 'p1', no('จักรพรรดิมังกรศักดิ์สิทธิ์ อัลติเมท เซเบอร์'), 'hand');
    s.players.p1.hand = s.players.p1.hand.filter((x) => x !== sb);
    s.players.p1.burst = sb;
    const atk = put(s, 'p2', DARIU, 1);
    while (s.players.p1.life.length > life) s.players.p1.trashCores.push(s.players.p1.life.pop()!);
    s = act(s, { type: 'declareAttack', player: 'p2', attackerId: atk });
    s = resolve(s, [], 'เปิด');
    return s.players.p1.field.includes(sb);
  };
  it('ไลฟ์ไม่เกิน 3: เน็กซัส Lv2 = ไม่สนเงื่อนไขอัญเชิญ (ไม่มีเน็กซัส/ไม่มีสปิริตแดง = อัญเชิญไม่ได้) · ไลฟ์ 4 = เบิร์สไม่อัญเชิญ (Q19304)', () => {
    expect(run2(2, 3)).toBe(true);
    expect(run2(null, 3)).toBe(false);
    expect(run2(2, 4)).toBe(false);
  });
});

describe('มิคาซึกิ "สปิริต/เน็กซัสคู่แข่งทั้งหมดสูญเสียเอฟเฟกต์" (ผู้เล่นรายงาน 86.7.4)', () => {
  it('อัลติเมทไม่สูญเสียเอฟเฟกต์ (สปิริต/เน็กซัสโดน)', async () => {
    const { effectsNegated } = await import('../src/rules');
    let s = setup();
    const ult = put(s, 'p1', no('อัลติเมท สไตรค์เวิร์ม'), 2);
    const sp = put(s, 'p1', DARIU, 1);
    const nx = put(s, 'p1', no('ดาบเทพเพลิงเจิดจ้า'), 0);
    const src = put(s, 'p2', DARIU, 1);
    queue(s, 'p2', src, [{ do: 'negateOpponentsThisTurn' }]);
    s = run(s);
    expect(effectsNegated(s, db, sp)).toBe(true);
    expect(effectsNegated(s, db, nx)).toBe(true);
    expect(effectsNegated(s, db, ult)).toBe(false);
  });
});

describe('นักวิจัย อาร์เชีย "ไม่ถูกทำลายโดยเอฟเฟกต์สปิริต/เมจิคของคู่แข่ง" (ผู้เล่นรายงาน 86.7.4)', () => {
  it('เบิร์สของการ์ดเบรฟ (โอนิมารุ-ชินอุจิ) ทำลายได้ · เอฟเฟกต์ของสปิริต/เบรฟบนสนามทำลายไม่ได้', () => {
    const run2 = (srcOnField: boolean) => {
      let s = setup();
      const ar = put(s, 'p1', no('นักวิจัย อาร์เชีย'), 2);
      const src = srcOnField ? put(s, 'p2', no('ดาบมังกรเพลิง โอนิมารุ-ชินอุจิ'), 1) : card(s, 'p2', no('ดาบมังกรเพลิง โอนิมารุ-ชินอุจิ'), 'hand');
      queue(s, 'p2', src, [{ do: 'destroyAllOpponent', filter: { types: ['spirit'], maxBp: 6000 } }]);
      s = resolve(run(s));
      return s.players.p1.field.includes(ar);
    };
    expect(run2(false)).toBe(false);
    expect(run2(true)).toBe(true);
  });
});

describe('ตัวปิดเอฟเฟกต์ที่เสียเอฟเฟกต์ไปแล้วในเทิร์นนี้ ปิดใบอื่นไม่ได้ (โพสต์ 1586977007970025566)', () => {
  it('แจ็คโอแลนเทิร์นปิดโดจิ ห้ามงคล: [เมื่อสปิริตนี้ถูกอัญเชิญ] ของเราทำงานในเทิร์นนั้น · เทิร์นถัดไปโดจิกลับมา', async () => {
    const { effectsNegated, negatedBy } = await import('../src/rules');
    let s = setup();
    const jack = put(s, 'p1', no('แจ็คโอแลนเทิร์น'), 2);
    const doji = put(s, 'p2', no('โดจิ ห้ามงคล'), 1);
    const before = structuredClone(s);
    s = resolve(act(s, { type: 'activate', player: 'p1', cardId: jack, source: 2 }), [doji]);
    expect(effectsNegated(s, db, doji)).toBe(true);
    const ringo = card(s, 'p1', no('ฟรุตเซล ริงโกสตาร์'), 'hand');
    s = summon(s, ringo);
    expect(effectsNegated(s, db, ringo)).toBe(false);
    expect(negatedBy(s, db, ringo)).toBeNull();
    expect(s.choice).not.toBeNull(); // Mealtiply ถามเปิดการ์ด
    const later = structuredClone(s);
    later.choice = null;
    later.turn += 1;
    expect(effectsNegated(later, db, ringo)).toBe(true);
    // ไม่ได้ปิดโดจิ = ห้ามตามเดิม
    const r2 = card(before, 'p1', no('ฟรุตเซล ริงโกสตาร์'), 'hand');
    const t = summon(before, r2);
    expect(t.choice).toBeNull();
    expect(effectsNegated(t, db, r2)).toBe(true);
  });

  it('เมียวโอดาบแดง / เอลชา / แอปเปิลกู้ด / ตัวปิดเน็กซัส: ตัวปิดเสียเอฟเฟกต์ = ไม่ปิดใบอื่นแล้ว', async () => {
    const { effectsNegated } = await import('../src/rules');
    for (const kind of ['negateOpponentEffects', 'negateUnderOppAttackStep', 'negateOpponentSpirits', 'negateOpponentNexus'] as const) {
      const srcs = db.all().filter((c) => c.abilities.some((a) => a.kind === kind));
      expect(srcs.length).toBeGreaterThan(0);
      let checked = 0;
      for (const src of srcs)
        for (const phase of ['main', 'attack'] as const)
          for (const turnPlayer of ['p1', 'p2'] as const) {
            const s = setup();
            s.phase = phase;
            s.turnPlayer = turnPlayer;
            const x = put(s, 'p1', src.cardNo, 6, true);
            const foes = [put(s, 'p2', DARIU, 1), put(s, 'p2', no('แจ็คโอแลนเทิร์น'), 1), put(s, 'p2', no('No.14 ก็อดแอปเปิลริเวอร์'), 0)];
            s.cards[foes[0]!]!.under = [s.players.p2.deck.shift()!, s.players.p2.deck.shift()!];
            const hit = foes.filter((f) => effectsNegated(s, db, f));
            if (!hit.length) continue;
            checked++;
            s.negatedCards = [{ cardId: x, turn: s.turn }];
            for (const f of hit) expect(effectsNegated(s, db, f), `${kind} ${src.name}`).toBe(false);
          }
      expect(checked, kind).toBeGreaterThan(0);
    }
  });
});
