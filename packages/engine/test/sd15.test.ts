/** ชุด SD15 (Structure Deck ภาค Sword Eyes) · เทสต์ตาม Q&A ทางการอ้างเลข Q ในชื่อเทสต์ */
import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import type { Step } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src';
import { baseCost, blockersFor, braveFits, burstBlocked, canAttackWith, cardColors, cardFamilies, cardLevel, effectBlocked, effectsNegated, fieldCost, braveRoom, forcedAttackers, currentBp, fieldSymbols, payableCost } from '../src/rules';
void [cardColors, cardFamilies, forcedAttackers, fieldSymbols, burstBlocked, braveRoom];

const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const DARIU = no('มุฉะดาริว'); // สีแดง คอสต์ 1 BP 3000 (Core 1/3/5) ไม่มีเอฟเฟกต์

function setup(date?: number): GameState {
  const deck = Array<string>(40).fill(DARIU);
  return createGame({
    db,
    decks: { p1: deck, p2: deck },
    seed: 1,
    firstPlayer: 'p1',
    shuffleDecks: false,
    config: { initialReserve: 14, firstPlayerSkipsAttackStep: false, ...(date ? { date } : {}) },
  }).state;
}

let seq = 0;
function put(s: GameState, player: PlayerId, cardNo: string, cores: number, state: 'refresh' | 'exhausted' = 'refresh'): string {
  const id = `sd15-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `sd15-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: false };
    return coreId;
  });
  s.cards[id] = { id, cardNo, owner: player, state, cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function card(s: GameState, player: PlayerId, cardNo: string, zone: 'hand' | 'trashCards'): string {
  const id = `sd15-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player][zone].push(id);
  return id;
}
/** เบรฟรวมร่างกับ host */
function brave(s: GameState, host: string, cardNo: string): string {
  const id = `sd15-card-${++seq}`;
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
    else if (c.kind === 'multiCard') s = choose(s, { cards: [...c.candidates.filter((x) => prefer.includes(x)), ...c.candidates.filter((x) => !prefer.includes(x))].slice(0, c.count) } as never);
    else if (c.kind === 'placeCores') s = choose(s, { pay: s.players[c.player].reserve.slice(0, 1) } as never);
    else if (c.kind === 'payCost') s = pay(s);
    else if (c.kind === 'distribute') {
      let left = c.total;
      const alloc: Record<string, number> = {};
      for (const id of c.candidates) {
        const n = Math.min(left, c.caps[id] ?? 0);
        if (n > 0) alloc[id] = n;
        left -= n;
      }
      s = choose(s, { alloc } as never);
    }
    else s = choose(s, 0);
  }
  return s;
}
const toAttack = (s: GameState) => act(s, { type: 'endMain', player: 'p1' });
const attack = (s: GameState, attackerId: string) => act(s, { type: 'declareAttack', player: 'p1', attackerId });
const passFlash = (s: GameState) => {
  let x = s;
  while (x.battle?.flash) x = settle(act(x, { type: 'passFlash', player: x.battle.flash.priority }));
  return x;
};


const summon = (s: GameState, id: string, opts: { soul?: boolean; place?: number } = {}) => {
  const p = s.players.p1;
  const soul = p.reserve.find((c) => s.cores[c]!.isSoul);
  const normal = p.reserve.filter((c) => c !== soul);
  const n = payableCost(s, db, 'p1', db.get(s.cards[id]!.cardNo), baseCost(s, db, id));
  const from = opts.soul && soul ? [soul, ...normal] : normal;
  return act(s, { type: 'summon', player: 'p1', cardId: id, payment: from.slice(0, n), placement: from.slice(n, n + (opts.place ?? 1)) });
};
/** ย้ายโซลคอร์จากรีเสิร์ฟไปไลฟ์ (อยู่ระหว่าง Seal) */
function seal(s: GameState, player: PlayerId): GameState {
  const p = s.players[player];
  const soul = p.reserve.find((c) => s.cores[c]!.isSoul)!;
  p.reserve = p.reserve.filter((c) => c !== soul);
  p.life.unshift(soul);
  return s;
}
/** ย้ายโซลคอร์จากรีเสิร์ฟไปบนการ์ด */
function soulOn(s: GameState, id: string): void {
  const p = s.players[s.cards[id]!.owner];
  const soul = p.reserve.find((c) => s.cores[c]!.isSoul)!;
  p.reserve = p.reserve.filter((c) => c !== soul);
  s.cards[id]!.cores.push(soul);
}
const bpOf = (s: GameState, id: string) => currentBp(s, db, id);
/** การ์ดคนละชื่อในเกม ไม่มีเอฟเฟกต์ คอสต์ที่ต้องการ */
const vanilla = (cost: number, color?: string) => db.all().find((c) => c.type === 'spirit' && c.cost === cost && c.effects.length === 0 && (!color || c.colors.includes(color as never)))!.cardNo;
const PURPLE = vanilla(3, 'purple'); // ยักษ์แดง บาคุโชว (เจ็มม่วง = เงื่อนไข Rush)
const RUSHER = no('อัลโลแคนนอนซอรัส'); // แดง คอสต์ 3 Lv1 BP 3000 มี Rush ที่ Lv1
const CHARGER = no('ผู้ใช้ดาบดาวตก ดามัสกัส'); // Charge ทุกเลเวล
const LATE_CHARGER = no('นางฟ้าวิสเอล'); // คอสต์ 1 · Charge ที่ Lv2-3 เท่านั้น
const BRAVE = no('ไกมิมัส'); // รวมร่างกับคอสต์ 4+ · BP+3000
const BIG = no('เอลเดอร์มูส'); // เขียว คอสต์ 6 BP 13000 ไม่มีเอฟเฟกต์
const RED2 = db.all().find((c) => c.type === 'spirit' && (c.symbols.red ?? 0) === 2 && c.effects.length <= 3)!.cardNo; // เจ็มแดง 2 เม็ด
const SUMMONER = no('เคมุริเทน'); // มีเอฟเฟกต์ [เมื่อสปิริตนี้ถูกอัญเชิญ]
const set = db.all().filter((c) => c.set === 'SD15');
/** สปิริตไม่มีเอฟเฟกต์ สีเดียว เจ็มสีนั้น 1 เม็ด (เงื่อนไข Rush) */
const plain = (color: string) => db.all().find((c) => c.type === 'spirit' && c.effects.length === 0 && c.colors.length === 1 && c.colors[0] === color && (c.symbols as Record<string, number>)[color] === 1 && !c.cardNo.startsWith('SMP'))!.cardNo;
const GEM = { red: DARIU, purple: plain('purple'), green: plain('green'), white: plain('white'), yellow: plain('yellow'), blue: plain('blue') };
const magicOf = (color: string) => db.all().find((c) => c.type === 'magic' && c.colors.length === 1 && c.colors[0] === color && !c.burst && c.set !== 'SD15')!;
const burstOf = (color: string) => db.all().find((c) => !!c.burst && c.colors.length === 1 && c.colors[0] === color)!;
const NEXUS = no('โวลคานิกแคนยอน');
const NEXUS2 = no('มหาน้ำตกกัดกร่อน');
const B1000 = no('ชิจิโนมุส'); // แดง คอสต์ 1 BP 1000 [มังกรดิน]
const B2000 = no('คีย์ลิซาร์ด'); // ม่วง คอสต์ 1 BP 2000
const B4000 = no('ฮัลพาร์โดนิกซ์'); // แดง คอสต์ 3 BP 4000
const B5000 = no('เนบิวลา ดราก้อน'); // แดง คอสต์ 6 BP 5000 เจ็มแดง 2
const setupP2 = (): GameState => {
  const deck = Array<string>(40).fill(DARIU);
  return createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p2', shuffleDecks: false, config: { initialReserve: 14, firstPlayerSkipsAttackStep: false } }).state;
};
const p2Attack = (s: GameState, id: string, prefer: string[] = []) => settle(act(act(s, { type: 'endMain', player: 'p2' }), { type: 'declareAttack', player: 'p2', attackerId: id }), prefer);
const p1Block = (s: GameState, blocker: string): GameState => {
  let x = s;
  while (x.battle?.step === 'flashBeforeBlock' && x.battle.flash) x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
  return act(x, { type: 'declareBlock', player: 'p1', blockerId: blocker });
};
/** เล่นการต่อสู้จนจบ (blocker = ตัวที่ฝ่ายรับใช้ป้องกัน · ไม่ระบุ = ไม่ป้องกัน) */
const finish = (s: GameState, blocker?: string, prefer: string[] = []): GameState => {
  let x = settle(s, prefer);
  for (let i = 0; i < 8 && x.battle; i++) {
    const def: PlayerId = x.turnPlayer === 'p1' ? 'p2' : 'p1';
    if (x.battle.flash) x = settle(act(x, { type: 'passFlash', player: x.battle.flash.priority }), prefer);
    else if (x.battle.step === 'declareBlock') x = settle(act(x, blocker && x.players[def].field.includes(blocker) ? { type: 'declareBlock', player: def, blockerId: blocker } : { type: 'noBlock', player: def }), prefer);
    else break;
  }
  return settle(x, prefer);
};
const blockWith = (s: GameState, blocker: string): GameState => {
  let x = s;
  while (x.battle?.step === 'flashBeforeBlock' && x.battle.flash) x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
  return act(x, { type: 'declareBlock', player: 'p2', blockerId: blocker });
};
const toP1Flash = (s: GameState): GameState => {
  let x = s;
  while (x.battle?.flash && x.battle.flash.priority !== 'p1') x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
  return x;
};
const flashMagic = (s: GameState, id: string, player: PlayerId = 'p1') => {
  const n = payableCost(s, db, player, db.get(s.cards[id]!.cardNo), baseCost(s, db, id));
  return act(s, { type: 'useMagic', player, cardId: id, payment: s.players[player].reserve.filter((c) => !s.cores[c]!.isSoul).slice(0, n), timing: 'flash' });
};
const mainMagic = (s: GameState, id: string) => {
  const n = payableCost(s, db, 'p1', db.get(s.cards[id]!.cardNo), baseCost(s, db, id));
  return act(s, { type: 'useMagic', player: 'p1', cardId: id, payment: s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul).slice(0, n), timing: 'main' } as never);
};
/** ให้เอฟเฟกต์ของ controller (การ์ดต้นเหตุ src) ทำงานทันที (จังหวะแฟลช = ผ่านแฟลช 1 ครั้ง · เมนสเต็ป = ย้ายคอร์ 0 เม็ด) */
const effect = (s: GameState, controller: PlayerId, src: string, steps: Step[], prefer: string[] = []): GameState => {
  s.queue = [{ controller, sourceId: src, steps, paidWithSoul: false, trashWhenDone: false }];
  if (s.battle?.flash) return settle(act(s, { type: 'passFlash', player: s.battle.flash.priority }), prefer);
  return settle(act(s, { type: 'moveCores', player: s.turnPlayer, moves: [] } as never), prefer);
};
const activate = (s: GameState, cardId: string, source: number) => act(toP1Flash(s), { type: 'activate', player: 'p1', cardId, source });
const quickSummon = (s: GameState, id: string): GameState => {
  const x = toP1Flash(s);
  const res = x.players.p1.reserve.filter((c) => !x.cores[c]!.isSoul);
  const n = payableCost(x, db, 'p1', db.get(x.cards[id]!.cardNo), baseCost(x, db, id));
  return act(x, { type: 'summon', player: 'p1', cardId: id, payment: res.slice(0, n), placement: res.slice(n, n + 1) });
};
const DESTROY_ALL: Step[] = [{ do: 'destroyAllOpponent', filter: { types: ['spirit', 'brave'] } }];
const DESTROY_ONE: Step[] = [{ do: 'destroyChosenOpponent', filter: { types: ['spirit', 'brave'] } }];

describe('ข้อมูลชุด SD15', () => {
  it('มี 9 ใบ และทุกบรรทัดเอฟเฟกต์มีสคริปต์ (บรรทัดที่ 3 ของอิกเซลรวมอยู่ในบรรทัดแรก)', () => {
    expect(set).toHaveLength(9);
    const missing = set.flatMap((c) => c.effects.map((_, i) => i).filter((i) => !c.abilities.some((a) => a.source === i)).map((i) => `${c.name}#${i}`));
    expect(missing).toEqual(['นางฟ้านักรบ อิกเซล#2']);
  });
});

describe('SD15', () => {
  it('Charge BP- เพิ่ม -1000 · Q16638: มาคาเอล Lv2 ตัวที่กลายเป็น BP0 เสื่อมสภาพ', () => {
    const s = setup();
    put(s, 'p1', no('นางฟ้ามาคาเอล'), 2);
    const a = put(s, 'p1', no('นางฟ้าอาร์เชล'), 1); // โจมตี BP-1000 (+Charge = -2000)
    const t = put(s, 'p2', B2000, 1);
    const x = settle(attack(toAttack(s), a), [t]);
    expect([bpOf(x, t), x.cards[t]!.state]).toEqual([0, 'exhausted']);
  });
  it('Q16641: แอกเซลา Lv2 ผู้ป้องกัน BP ต่ำกว่า = ไม่เทียบ BP ถือว่าไม่ถูกป้องกัน', () => {
    const s = setup();
    const a = put(s, 'p1', no('นางฟ้าแอกเซลา'), 2); // 4000
    const b = put(s, 'p2', DARIU, 1); // 3000 → 1000
    const life = s.players.p2.life.length;
    const x = finish(settle(attack(toAttack(s), a), [b]), b, [b]);
    expect(x.players.p2.field).toContain(b);
    expect(life - x.players.p2.life.length).toBe(1);
  });
  it('บลาสทิเอล Lv2 แอทแท็คสเต็ปของคู่แข่ง ไลฟ์ไม่ลดจากผู้โจมตี BP ไม่เกิน 4000 · Lv3 ถูกทำลาย กลับขึ้นมือ', () => {
    const s = setupP2();
    put(s, 'p1', no('นางฟ้าบลาสทิเอล'), 2, 'exhausted');
    const a = put(s, 'p2', DARIU, 1);
    const life = s.players.p1.life.length;
    expect(finish(p2Attack(s, a)).players.p1.life.length).toBe(life);
    const z = setup();
    const b3 = put(z, 'p1', no('นางฟ้าบลาสทิเอล'), 3);
    const src = put(z, 'p2', DARIU, 1);
    const y = effect(z, 'p2', src, [{ do: 'destroyChosenOpponent', filter: {} }], [b3]);
    expect(y.players.p1.hand).toContain(b3);
  });
  it('Q21605: แองเจลอยด์ ถูกอัญเชิญ อัญเชิญ [วิญญาณเทพ] คอสต์ไม่เกิน 3 จากแทรช 3 ใบ · [รวมร่าง] โจมตี สปิริตที่ระบุป้องกันไม่ได้', () => {
    const s = setup();
    const t = ['นางฟ้าพาทิเอล', 'นางฟ้ามาคาเอล', 'นางฟ้าอาร์เชล'].map((n) => card(s, 'p1', no(n), 'trashCards'));
    const big = card(s, 'p1', no('นางฟ้าบลาสทิเอล'), 'trashCards');
    const b = card(s, 'p1', no('แองเจลอยด์'), 'hand');
    let x = summon(s, b);
    // Q21604: ภาคบังคับ ข้ามไม่ได้
    expect(x.choice?.kind).toBe('card');
    expect((x.choice as { optional?: boolean }).optional ?? false).toBe(false);
    expect(applyAction(x, { type: 'choose', player: 'p1', pick: null } as never, db).ok).toBe(false);
    for (let i = 0; i < 12 && x.choice; i++) {
      const c = x.choice;
      if (c.kind === 'multiSummon') {
        const res = x.players.p1.reserve.filter((id) => !x.cores[id]!.isSoul);
        x = choose(x, { summons: t.map((id, k) => ({ cardId: id, cores: [res[k]!] })) } as never);
      } else x = settle(x, t);
    }
    expect(t.every((id) => x.players.p1.field.includes(id))).toBe(true);
    expect(x.players.p1.field).not.toContain(big);
    const z = setup();
    const h = put(z, 'p1', no('นางฟ้าพาทิเอล'), 1);
    brave(z, h, no('แองเจลอยด์'));
    const blk = put(z, 'p2', DARIU, 1);
    let y = settle(attack(toAttack(z), h), [blk]);
    while (y.battle?.flash) y = act(y, { type: 'passFlash', player: y.battle.flash.priority });
    expect(blockersFor(y, db, 'p2')).not.toContain(blk);
  });
  it('Q26547 / Q26548: แอสเซนชันซีโร่ ในเทิร์นนี้ตัวที่กลายเป็น BP0 เสื่อมสภาพ (รวม BP- ที่ตามมา)', () => {
    const s = setup();
    const m = card(s, 'p1', no('แอสเซนชันซีโร่'), 'hand');
    const a = put(s, 'p1', DARIU, 1);
    const t1 = put(s, 'p2', B2000, 1);
    const t2 = put(s, 'p2', B2000, 1);
    let x = settle(flashMagic(toP1Flash(settle(attack(toAttack(s), a))), m), [t1]);
    expect([x.cards[t1]!.state, x.cards[t2]!.state]).toEqual(['exhausted', 'refresh']);
    x = effect(x, 'p1', a, [{ do: 'debuffChosenOpponent', amount: 5000, filter: {} }], [t2]);
    expect(x.cards[t2]!.state).toBe('exhausted');
  });
  it('Q16644: อิกเซล สปิริตคอสต์ไม่เกิน 3 ของเราถูกทำลายโดยเอฟเฟกต์คู่แข่ง กลับขึ้นมือ จั่ว 1 ใบ · Lv2 โจมตี BP-3000 แล้วทำลายตัวที่ BP0', () => {
    const s = setup();
    put(s, 'p1', no('นางฟ้านักรบ อิกเซล'), 1);
    const a = put(s, 'p1', no('นางฟ้าพาทิเอล'), 1);
    const b = put(s, 'p1', no('นางฟ้ามาคาเอล'), 1);
    const src = put(s, 'p2', DARIU, 1);
    const hand = s.players.p1.hand.length;
    const x = effect(s, 'p2', src, [{ do: 'destroyAllOpponent', filter: { maxCost: 3 } }]);
    expect(x.players.p1.hand).toEqual(expect.arrayContaining([a, b]));
    expect(x.players.p1.hand.length).toBe(hand + 3);
    const run = (cores: number) => {
      const z = setup();
      const i = put(z, 'p1', no('นางฟ้านักรบ อิกเซล'), cores);
      const t = put(z, 'p2', DARIU, 1);
      put(z, 'p2', BIG, 1);
      return settle(attack(toAttack(z), i), [t]).players.p2.field.includes(t);
    };
    expect([run(1), run(3)]).toEqual([true, false]);
  });
  it('เมจิคัลดรอว์ จั่ว 1 เปิด 5 นำการ์ดสปิริตที่มี Charge ทั้งหมดขึ้นมือ', () => {
    const s = setup();
    const m = card(s, 'p1', no('เมจิคัลดรอว์'), 'hand');
    const d = [...s.players.p1.deck];
    const r1 = top(s, 'p1', no('นางฟ้าพาทิเอล'));
    const r2 = top(s, 'p1', no('นางฟ้าบลาสทิเอล'));
    s.players.p1.deck = [d[0]!, r1, d[1]!, r2, ...d.slice(2).filter((c) => c !== r1 && c !== r2)];
    const hand = s.players.p1.hand.length;
    const x = settle(mainMagic(s, m));
    expect(x.players.p1.hand).toEqual(expect.arrayContaining([r1, r2]));
    expect(x.players.p1.hand.length).toBe(hand - 1 + 3);
  });
});
