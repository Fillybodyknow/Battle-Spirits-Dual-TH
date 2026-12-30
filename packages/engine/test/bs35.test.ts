/** ชุด BS35 = การ์ดพิมพ์ BS23 (ภาค Sword Eyes ชุดที่ 5) · เทสต์ตาม Q&A ทางการอ้างเลข Q ในชื่อเทสต์ */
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
  const id = `b35-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `b35-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: false };
    return coreId;
  });
  s.cards[id] = { id, cardNo, owner: player, state, cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function card(s: GameState, player: PlayerId, cardNo: string, zone: 'hand' | 'trashCards'): string {
  const id = `b35-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player][zone].push(id);
  return id;
}
/** เบรฟรวมร่างกับ host */
function brave(s: GameState, host: string, cardNo: string): string {
  const id = `b35-card-${++seq}`;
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
const set = db.all().filter((c) => c.set === 'BS35');
/** สปิริตไม่มีเอฟเฟกต์ สีเดียว เจ็มสีนั้น 1 เม็ด (เงื่อนไข Rush) */
const plain = (color: string) => db.all().find((c) => c.type === 'spirit' && c.effects.length === 0 && c.colors.length === 1 && c.colors[0] === color && (c.symbols as Record<string, number>)[color] === 1 && !c.cardNo.startsWith('SMP'))!.cardNo;
const GEM = { red: DARIU, purple: plain('purple'), green: plain('green'), white: plain('white'), yellow: plain('yellow'), blue: plain('blue') };
const magicOf = (color: string) => db.all().find((c) => c.type === 'magic' && c.colors.length === 1 && c.colors[0] === color && !c.burst && c.set !== 'BS35')!;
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

const SWORD_BRAVE = no('ดาบแสงเหนือ โซลเบรกเกอร์'); // เบรฟเผ่า [ดาบกระบี่] คอสต์ 4 · รวมร่างกับคอสต์ตั้งแต่ 3
const fits = (s: GameState, braveNo: string, host: string) => braveFits(db.get(braveNo), db.get(s.cards[host]!.cardNo), { state: s, db, hostId: host });

describe('ข้อมูลชุด BS35 (การ์ดพิมพ์ BS23)', () => {
  it('มี 88 ใบ และทุกบรรทัดเอฟเฟกต์มีสคริปต์ (ยกเว้น 2 บรรทัดที่เป็นแค่คำอธิบาย)', () => {
    expect(set).toHaveLength(88);
    const missing = set.flatMap((c) => c.effects.map((_, i) => i).filter((i) => !c.abilities.some((a) => a.source === i)).map((i) => `${c.name}#${i}`)).sort();
    expect(missing).toEqual(['ทิมเบอร์ทอล#1', 'เทพมังกรเจิดจรัส ไชนิ่ง-ดราก้อน-โอเวอร์เลย์#0'].sort());
  });
  it('เจ็ม: สองสี 4 ใบ · 2 เม็ด 5 ใบ · เบรฟไม่มีเจ็ม 4 ใบ', () => {
    expect(set.filter((c) => Object.keys(c.symbols).length === 2).map((c) => c.cardNo).sort()).toEqual(['BS23-C009', 'BS23-C018', 'BS23-C045', 'BS23-U027']);
    expect(set.filter((c) => Object.values(c.symbols).some((n) => n === 2)).map((c) => c.cardNo).sort()).toEqual(['BS23-C036', 'BS23-U054', 'BS23-X02', 'BS23-X03', 'BS23-X06']);
    expect(set.filter((c) => c.type === 'brave' && Object.keys(c.symbols).length === 0).map((c) => c.cardNo).sort()).toEqual(['BS23-C061', 'BS23-C066', 'BS23-R062', 'BS23-U055']);
  });
});

describe('BS35 แดง', () => {
  it('Q4453 / Q4455: ดราโกเร็กซ์ Draw Blade: ทำลายเฉพาะสปิริตคู่แข่งจากการเทียบ BP = อัญเชิญเบรฟ [ดาบกระบี่] ในมือมารวมร่าง ไม่จ่ายคอสต์', () => {
    const s = setup();
    const a = put(s, 'p1', no('จอมดาบไดโนเสาร์ ดราโกเร็กซ์'), 3);
    const br = card(s, 'p1', SWORD_BRAVE, 'hand');
    const b = put(s, 'p2', DARIU, 1);
    let x = finish(attack(toAttack(s), a), b, [br]);
    expect(x.players.p2.field).not.toContain(b);
    expect(x.cards[a]!.braves).toEqual([br]);
  });
  it('Q4457 / Q4458: ไชนิ่ง-เบรดรา เทิร์นนี้ คอสต์ของการ์ดสปิริตชื่อ "ไชนิ่ง-ดราก้อน" ในมือ 1 ใบ = จำนวนไลฟ์เรา', () => {
    const s = setup();
    const b = card(s, 'p1', no('ไชนิ่ง-เบรดรา'), 'hand');
    const x1 = card(s, 'p1', no('เทพมังกรเจิดจรัส ไชนิ่ง-ดราก้อน-โอเวอร์เลย์'), 'hand');
    const x2 = card(s, 'p1', no('เทพมังกรเจิดจรัส ไชนิ่ง-ดราก้อน-โอเวอร์เลย์'), 'hand');
    const x = settle(summon(s, b), [x1]);
    expect([baseCost(x, db, x1), baseCost(x, db, x2)]).toEqual([5, 8]);
  });
  it('Q4582: ไชนิ่ง-ดราก้อน-โอเวอร์เลย์ "การ์ดสปิริตนี้ถือว่ามี Charge" = ในเด็คก็ถูกนับเป็นการ์ดสปิริตที่มี Charge', () => {
    const s = setup();
    const src = put(s, 'p1', DARIU, 1);
    const o = top(s, 'p1', no('เทพมังกรเจิดจรัส ไชนิ่ง-ดราก้อน-โอเวอร์เลย์'));
    const x = effect(s, 'p1', src, [{ do: 'revealTakeAll', count: 1, filter: { types: ['spirit'], textIncludes: ['Charge'] }, rest: 'top' } as never]);
    expect(x.players.p1.hand).toContain(o);
  });
  it('Q4459 / Q4460: โซเอ็น-ดรากูน เสื่อมสภาพเพื่อให้การ์ดสปิริตเผ่า [มังกรล้างสังหาร] คอสต์ตั้งแต่ 9 คอสต์ -2 · ถูกป้องกัน = จั่ว 1', () => {
    const s = setup();
    const d = put(s, 'p1', no('โซเอ็น-ดรากูน'), 1);
    const big = db.all().find((c) => c.type === 'spirit' && c.family.includes('มังกรล้างสังหาร') && c.cost >= 9)!;
    const h = card(s, 'p1', big.cardNo, 'hand');
    const full = payableCost(s, db, 'p1', big, baseCost(s, db, h));
    const res = s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul);
    const x = act(s, { type: 'summon', player: 'p1', cardId: h, payment: res.slice(0, full - 2), placement: res.slice(full - 2, full - 1), exhaustForPay: d } as never);
    expect(x.players.p1.field).toContain(h);
    expect(x.cards[d]!.state).toBe('exhausted');
    // Q4460: เสื่อมสภาพ 2 ใบ = ลดรวม 4
    {
      const w = setup();
      const d1 = put(w, 'p1', no('โซเอ็น-ดรากูน'), 1);
      const d2 = put(w, 'p1', no('โซเอ็น-ดรากูน'), 1);
      const h2 = card(w, 'p1', big.cardNo, 'hand');
      const cost = payableCost(w, db, 'p1', big, Math.max(0, baseCost(w, db, h2) - 4));
      const r2 = w.players.p1.reserve.filter((c) => !w.cores[c]!.isSoul);
      const v = act(w, { type: 'summon', player: 'p1', cardId: h2, payment: r2.slice(0, cost), placement: r2.slice(cost, cost + 1), exhaustForPay: d1, exhaustForPayMore: [d2] } as never);
      expect(v.players.p1.field).toContain(h2);
      expect([v.cards[d1]!.state, v.cards[d2]!.state]).toEqual(['exhausted', 'exhausted']);
      expect(v.players.p1.trashCores.length).toBe(cost);
    }
    const z = setup();
    const a = put(z, 'p1', no('โซเอ็น-ดรากูน'), 1);
    const b = put(z, 'p2', DARIU, 1);
    const hand = z.players.p1.hand.length;
    const y = settle(blockWith(settle(attack(toAttack(z), a)), b));
    expect(y.players.p1.hand.length).toBe(hand + 1);
  });
  it('Q4462: ชูตติ้งสตาร์ ในแทรช: สปิริตชื่อ "ไชนิ่ง-ดราก้อน" ของเราถูกอัญเชิญ = กลับขึ้นมือ (ทุกใบ)', () => {
    const s = setup();
    const t1 = card(s, 'p1', no('จอมดาบดาวตก ชูตติ้งสตาร์'), 'trashCards');
    const t2 = card(s, 'p1', no('จอมดาบดาวตก ชูตติ้งสตาร์'), 'trashCards');
    const x1 = card(s, 'p1', no('เทพมังกรเจิดจรัส ไชนิ่ง-ดราก้อน-โอเวอร์เลย์'), 'hand');
    const x = settle(summon(s, x1));
    expect(x.players.p1.hand).toEqual(expect.arrayContaining([t1, t2]));
  });
  it('Q4464 / Q4466: ซิลเวอร์-เวิร์ม Lv2 Charge สองอัน · แอนโดรเมดา-ดราก้อน ทำลาย BP ไม่เกิน 6000 (+Charge) เพื่อจั่วต่อจำนวนสปิริตที่มี Charge', () => {
    const s = setup();
    put(s, 'p1', no('ซิลเวอร์-เวิร์ม'), 2); // Charge +2000
    const a = card(s, 'p1', no('มังกรเนบิวลา แอนโดรเมดา-ดราก้อน'), 'hand'); // Charge +1000
    const t = put(s, 'p2', no('เอลเดอร์มูส'), 1); // 13000 ไม่โดน
    const t9 = put(s, 'p2', B5000, 3); // เนบิวลา ดราก้อน Lv สูงขึ้น
    const hand = s.players.p1.hand.length;
    let x = summon(s, a);
    x = settle(option(x, 'ทำลายสปิริต BP ไม่เกิน 6000'), [t9, t]);
    expect(x.players.p2.field).toContain(t);
    expect(x.players.p1.hand.length).toBe(hand - 1 + (x.players.p2.field.includes(t9) ? 0 : 2));
  });
  it('Q4468: คอเคซัสไทรเซรา (แดง/เขียว · [มังกรดิน]/[ปรสิต]) โจมตีเอง = ทำลาย BP ไม่เกิน 5000 และ Lv2 ได้คอร์วอยด์', () => {
    const s = setup();
    const a = put(s, 'p1', no('คอเคซัสไทรเซรา'), 3);
    const t = put(s, 'p2', DARIU, 1);
    put(s, 'p2', BIG, 1);
    const x = settle(attack(toAttack(s), a), [t]);
    expect(x.players.p2.field).not.toContain(t);
    expect(x.cards[a]!.cores.length).toBe(4);
    expect(cardColors(x, db, a).sort()).toEqual(['green', 'red']);
  });
});

describe('BS35 ม่วง', () => {
  it('Q4474 / Q4475: อัลบินาคา รวมร่างกับเบรฟสีม่วงได้โดยไม่สนเงื่อนไขรวมร่าง (เบรฟสีอื่นยังต้องตรงเงื่อนไข)', () => {
    const s = setup();
    const a = put(s, 'p1', no('จอมดาบงูขาว อัลบินาคา'), 1); // คอสต์ 4
    const purple = db.all().find((c) => c.type === 'brave' && c.colors.includes('purple') && (c.braveCondition?.minCost ?? 0) >= 5 && !c.braveCondition?.imagine)!;
    const other = db.all().find((c) => c.type === 'brave' && !c.colors.includes('purple') && (c.braveCondition?.minCost ?? 0) >= 5 && !c.braveCondition?.imagine && !c.braveCondition?.family)!;
    expect([fits(s, purple.cardNo, a), fits(s, other.cardNo, a)]).toEqual([true, false]);
  });
  it('Q4480 / Q4482: โบน-เซรัส Lv2 ถูกทำลาย อัญเชิญการ์ดสปิริตเผ่า [จอมดาบ] ในแทรช (จ่ายคอสต์) · Rush เจ็มแดงตรวจหลังอัญเชิญ', () => {
    const s = setup();
    const b = put(s, 'p1', no('โบน-เซรัส'), 3);
    const sw = card(s, 'p1', no('จอมดาบไดโนเสาร์ ดราโกเร็กซ์'), 'trashCards'); // แดง คอสต์ 3
    const src = put(s, 'p2', DARIU, 1);
    const hand = s.players.p1.hand.length;
    let x = effect(s, 'p2', src, DESTROY_ONE, [b, sw]);
    x = settle(x, [sw]);
    expect(x.players.p1.field).toContain(sw);
    expect(x.players.p1.hand.length).toBe(hand + 1);
  });
  it('Q4485: ดาร์กเนส-แมร์ โจมตี อัญเชิญการ์ดสปิริตสีม่วงคอสต์ 0/3 ในแทรช ไม่จ่ายคอสต์ · [รวมร่าง] Lv2 ทำลายเบรฟของสปิริตรวมร่างคู่แข่ง', () => {
    const s = setup();
    const a = put(s, 'p1', no('จอมดาบยมทูต ดาร์กเนส-แมร์'), 2);
    brave(s, a, BRAVE);
    const c3 = card(s, 'p1', PURPLE, 'trashCards'); // ม่วง คอสต์ 3
    const c1 = card(s, 'p1', B2000, 'trashCards'); // ม่วง คอสต์ 1
    const t = put(s, 'p2', BIG, 1);
    const tb = brave(s, t, BRAVE);
    let x = attack(toAttack(s), a);
    x = settle(x, [c3, tb]);
    expect(x.players.p1.field).toContain(c3);
    expect(x.players.p1.trashCards).toContain(c1);
    expect(x.cards[t]!.braves).toEqual([]);
  });
  it('แชโดว์-อัลเดอุส: ทำลายตัวเสื่อมสภาพแล้วจั่ว 1 · อเมธิสเนค Lv2 Charge ถอดคอร์ +1', () => {
    const s = setup();
    const a = card(s, 'p1', no('แชโดว์-อัลเดอุส'), 'hand');
    const t = put(s, 'p2', DARIU, 1, 'exhausted');
    const hand = s.players.p1.hand.length;
    const x = settle(summon(s, a), [t]);
    expect(x.players.p2.field).not.toContain(t);
    expect(x.players.p1.hand.length).toBe(hand);
    const z = setup();
    const sn = put(z, 'p1', no('อเมธิสเนค'), 4);
    const v = put(z, 'p2', BIG, 5);
    const y = effect(z, 'p1', sn, [{ do: 'removeOpponentCores', count: 1, filter: {}, to: 'reserve' }], [v]);
    expect(y.cards[v]!.cores.length).toBe(3);
  });
  it('Q4488 / Q4491 / Q4492: โบน-ไททาน็อกซ์ ชนะการเทียบ BP = ใบบนสุดเด็คไปวางใต้ · Lv3 โจมตี ทิ้งการ์ดใต้ 1 ใบ คู่แข่งส่งคอร์ 1 เม็ดไปวอยด์', () => {
    const s = setup();
    const a = put(s, 'p1', no('จักรพรรดิมังกรกระดูกชั่วร้าย โบน-ไททาน็อกซ์'), 5);
    const b = put(s, 'p2', DARIU, 1);
    let x = finish(attack(toAttack(s), a), b);
    expect(x.cards[a]!.under).toHaveLength(1);
    x.cards[a]!.state = 'refresh';
    const v = put(x, 'p2', BIG, 2);
    const cores = Object.keys(x.cores).length;
    x = attack(x, a);
    x = settle(option(x, 'ทิ้งการ์ดใต้สปิริตนี้'), [v]);
    expect(x.cards[a]!.under ?? []).toHaveLength(0);
    expect(x.cards[v]!.cores.length).toBe(1);
    expect(Object.keys(x.cores).length).toBe(cores - 1);
  });
});

describe('BS35 เขียว', () => {
  it('Q4494: กามอน แอทแท็คสเต็ปของเรา [กรงเล็บวิหค] BP+1000 ต่อสปิริตร่างแยก · Lv2 ร่างแยกปรากฏ = คอร์วอยด์บนร่างแยกนั้น (เทิร์นละครั้ง)', () => {
    const s = setup();
    const g = put(s, 'p1', no('นินจาวารี กามอน'), 2); // Lv2 BP 2000
    const j = card(s, 'p1', no('วิหคนินจา จูอิจิ'), 'hand');
    let x = summon(s, j);
    x = settle(option(x, 'Bunshin: นำใบบนสุดเด็ค 1 ใบ'));
    const clone = x.players.p1.field.find((id) => !!x.cards[id]!.realCardNo)!;
    expect(x.cards[clone]!.cores.length).toBe(2);
    x = toAttack(x);
    expect(bpOf(x, g)).toBe(3000);
  });
  it('Q4498 / Q4499: โยโรอิบัตตะ Rush ทำงานเฉพาะตอนอัญเชิญด้วย Quick', () => {
    const s = setup();
    put(s, 'p1', GEM.blue, 1);
    const a = put(s, 'p1', DARIU, 1);
    const y = card(s, 'p1', no('โยโรอิบัตตะ'), 'hand');
    put(s, 'p2', BIG, 1);
    const x = settle(quickSummon(settle(attack(toAttack(s), a)), y));
    expect(bpOf(x, y)).toBe(5000);
  });
  it('Q4503 / Q4504: ฮาชิบิโร Lv2 เมนสเต็ป เบรฟเผ่า [ดาบกระบี่] ของเราถูกอัญเชิญ = Bunshin ของสปิริตเรา 1 ตัวทำงาน (ของตัวเองก็ได้)', () => {
    const s = setup();
    put(s, 'p1', no('นินจาอัคคี ฮาชิบิโร'), 2);
    const br = card(s, 'p1', SWORD_BRAVE, 'hand');
    let x = summon(s, br);
    for (let i = 0; i < 6 && x.choice; i++) x = x.choice.kind === 'option' && x.choice.options.some((o) => o.startsWith('Bunshin')) ? option(x, 'Bunshin') : settle(x);
    expect(x.players.p1.field.filter((id) => !!x.cards[id]!.realCardNo)).toHaveLength(1);
    // Q4503: Bunshin ที่ถูกสั่งให้ทำงานแบบนี้ = คู่แข่งเปิดเบิร์ส "หลังจากเอฟเฟกต์เมื่อถูกอัญเชิญ" ได้
    const z = setup();
    put(z, 'p1', no('นินจาอัคคี ฮาชิบิโร'), 2);
    const br2 = card(z, 'p1', SWORD_BRAVE, 'hand');
    const bu = card(z, 'p2', no('เซ็นโงคุฮิเมะ มาคินะ'), 'hand');
    z.players.p2.hand.pop();
    z.players.p2.burst = bu;
    put(z, 'p2', DARIU, 1);
    let y = summon(z, br2);
    for (let i = 0; i < 8 && y.choice && y.choice.player === 'p1'; i++) y = y.choice.kind === 'option' && y.choice.options.some((o) => o.startsWith('Bunshin')) ? option(y, 'Bunshin') : act(y, { type: 'choose', player: 'p1', pick: y.choice.kind === 'card' ? y.choice.candidates[0]! : y.choice.kind === 'placeCores' ? ({ pay: y.players.p1.reserve.slice(0, 1) } as never) : 0 } as never);
    expect(y.choice?.kind === 'option' && y.choice.player === 'p2' && (y.choice as { options: string[] }).options.includes('เปิด Burst')).toBe(true);
  });
  it('Q4505 / Q4507: เกรซแคเทอร์พิลลาร์ ดรอว์สเต็ป เปิดใบบนสุดแทนการจั่ว เป็นการ์ดสปิริตคอสต์ 8/9 = คอร์วอยด์ 1 เม็ด แล้วขึ้นมือ', () => {
    const s = setupP2();
    const g = put(s, 'p1', no('เกรซแคเทอร์พิลลาร์'), 1);
    const t = top(s, 'p1', no('จักรพรรดินีบัตเตอร์ฟลาย เกรซ-ปาปิยอง')); // คอสต์ 8
    const hand = s.players.p1.hand.length;
    let x = act(s, { type: 'endMain', player: 'p2' });
    x = act(x, { type: 'endAttackStep', player: 'p2' });
    for (let i = 0; i < 6 && x.turnPlayer === 'p1' && x.phase !== 'main'; i++) {
      if (x.choice?.kind === 'option' && x.choice.options.some((o) => o.startsWith('เปิดใบบนสุด'))) x = option(x, 'เปิดใบบนสุด');
      else if (x.choice) x = settle(x);
      else break;
    }
    expect(x.players.p1.hand).toContain(t);
    expect(x.players.p1.hand.length).toBe(hand + 1);
    expect(x.cards[g]!.cores.length).toBe(2);
  });
  it('Q4511: มอร์โฟไนต์ เสื่อมสภาพสปิริตคู่แข่งด้วยเอฟเฟกต์ของเรา (แอทแท็คสเต็ป) = คอร์วอยด์ 1 เม็ดไปรีเสิร์ฟ (หลายตัวก็เม็ดเดียว)', () => {
    const s = setup();
    const m = put(s, 'p1', no('จอมดาบบัตเตอร์ฟลายราตรี มอร์โฟไนต์'), 1);
    const a = put(s, 'p1', DARIU, 1);
    const e1 = put(s, 'p2', DARIU, 1);
    const e2 = put(s, 'p2', DARIU, 1);
    let x = settle(attack(toAttack(s), a));
    const cores = Object.keys(x.cores).length;
    x = effect(x, 'p1', m, [{ do: 'exhaustOpponent', count: 2, filter: {} }], [e1, e2]);
    expect(Object.keys(x.cores).length).toBe(cores + 1);
  });
  it('จิไรยะ: ถูกอัญเชิญ Draw Blade + Bunshin ของสปิริตเรา · [รวมร่าง] Lv2 โจมตี BP+3000 ต่อร่างแยก', () => {
    const s = setup();
    put(s, 'p1', no('วิหคนินจา จูอิจิ'), 1);
    const j = card(s, 'p1', no('จอมดาบเซียนนินจา จิไรยะ'), 'hand');
    const br = card(s, 'p1', SWORD_BRAVE, 'hand');
    let x = summon(s, j, { place: 3 });
    for (let i = 0; i < 10 && x.choice; i++) x = x.choice.kind === 'option' && x.choice.options.some((o) => o.startsWith('Bunshin')) ? option(x, 'Bunshin') : settle(x, [br, j]);
    expect(x.cards[j]!.braves).toEqual([br]);
    expect(x.players.p1.field.filter((id) => !!x.cards[id]!.realCardNo)).toHaveLength(1);
    put(x, 'p2', BIG, 1);
    x = settle(attack(toAttack(x), j));
    expect(bpOf(x, j)).toBe(7000 + 4000 + 3000);
  });
  it('ฟอร์ตคอเคซัส: Rush [ขาว] ของสปิริตเราที่กำลังโจมตีทำงาน = เสื่อมสภาพสปิริตคู่แข่ง 1 ตัว', () => {
    const s = setup();
    put(s, 'p1', no('แมลงป้อมปราการ ฟอร์ตคอเคซัส'), 1); // เจ็มเขียว + ขาว
    const a = put(s, 'p1', no('มนุษย์หมูป่า โบอาโบอา'), 1); // โจมตี: Rush เจ็มเขียว
    const z = put(s, 'p1', no('อัศวินหมาป่า ลูเกอร์'), 1);
    const e = put(s, 'p2', BIG, 1);
    void z;
    const x = settle(attack(toAttack(s), a), [e]);
    // Rush เขียวของโบอาโบอา: Lv2 ของฟอร์ตคอเคซัสเท่านั้นที่นำกลับมือ (Lv1 = ไม่เกิดผล)
    expect(x.players.p2.field).toContain(e);
    expect(x.cards[a]!.cores.length).toBe(2);
  });
});

describe('BS35 ขาว', () => {
  it('Q4518: แม็กคลียา Lv2 Flash แอทแท็คสเต็ปของคู่แข่ง เสื่อมสภาพตัวเอง นำสปิริตที่กำลังโจมตีและไม่ได้รวมร่างกลับขึ้นมือ', () => {
    const s = setupP2();
    const m = put(s, 'p1', no('อัศวินจักรกลปืนใหญ่ แม็กคลียา'), 2);
    const at = put(s, 'p2', BIG, 1);
    let x = p2Attack(s, at);
    while (x.battle?.flash && x.battle.flash.priority !== 'p1') x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
    x = settle(act(x, { type: 'activate', player: 'p1', cardId: m, source: 0 }), [at]);
    expect(x.players.p2.hand).toContain(at);
    expect(x.cards[m]!.state).toBe('exhausted');
  });
  it('Q4520: เนวาน เริ่มแอทแท็คสเต็ปของคู่แข่ง เสื่อมสภาพ [เจ้าหญิงหิมะ] ของเรา = เอฟเฟกต์ "แอทแท็คสเต็ปของเรา" ของสปิริตคู่แข่ง 1 ตัวไร้ผลในเทิร์นนี้', () => {
    const s = setupP2();
    const n = put(s, 'p1', no('เทพธิดาดำ เนวาน'), 1);
    const g = put(s, 'p2', no('เทพมังกรวารี การ์กุยออส'), 2); // Lv2: แอทแท็คสเต็ปของเรา [สัตว์มายา]/[มังกรดิน] BP+5000
    let x = act(s, { type: 'endMain', player: 'p2' });
    expect(bpOf(x, g)).toBe(11000);
    x = settle(option(x, 'เสื่อมสภาพสปิริตเผ่า [เจ้าหญิงหิมะ]'), [n, g]);
    expect(x.cards[n]!.state).toBe('exhausted');
    expect(bpOf(x, g)).toBe(6000);
  });
  it('มิโนทอรอส: เราจั่วการ์ดด้วย Rush = จั่วเพิ่ม 1', () => {
    const s = setup();
    put(s, 'p1', no('จอมดาบจักรกล มิโนทอรอส'), 1);
    put(s, 'p1', GEM.white, 1);
    const l = card(s, 'p1', no('อัศวินหมาป่า ลูเกอร์'), 'hand'); // ถูกอัญเชิญ: จั่ว 1 · Rush ขาว นำคอสต์ไม่เกิน 4 กลับมือ
    const j = card(s, 'p1', no('จาโค-แคท'), 'hand'); // ถูกอัญเชิญ: นำกลับมือ · Rush ม่วง จั่ว 1
    const hand = s.players.p1.hand.length;
    let x = settle(summon(s, l)); // จั่วนอก Rush = ไม่จั่วเพิ่ม
    expect(x.players.p1.hand.length).toBe(hand - 1 + 1);
    x = settle(summon(x, j)); // ลูเกอร์ = เจ็มม่วง → Rush ม่วง จั่ว 1 + มิโนทอรอส 1
    expect(x.players.p1.hand.length).toBe(hand - 2 + 1 + 2);
  });
  it('Q4528: แคร็บแมน-AT ป้องกันครั้งแรกของเทิร์น = ฟื้นสภาพ · Lv2 BP+5000', () => {
    const s = setupP2();
    const c = put(s, 'p1', no('แคร็บแมน-AT'), 2);
    const a1 = put(s, 'p2', DARIU, 1);
    const a2 = put(s, 'p2', DARIU, 1);
    let x = settle(act(s, { type: 'endMain', player: 'p2' }), [a1]); // เริ่มแอทแท็คสเต็ป: ระบุตัวที่ต้องโจมตี
    x = settle(p1Block(settle(act(x, { type: 'declareAttack', player: 'p2', attackerId: a1 })), c));
    expect(bpOf(x, c)).toBe(11000);
    x = finish(x);
    expect(x.cards[c]!.state).toBe('refresh');
    x = settle(act(x, { type: 'declareAttack', player: 'p2', attackerId: a2 }));
    x = finish(settle(p1Block(x, c)));
    expect(x.cards[c]!.state).toBe('exhausted');
  });
  it('Q4531 / Q4532: ISS ถูกอัญเชิญ นำกลับมือต่อจำนวน "จักรกลราชองครักษ์" (นับตัวเอง) · Lv2 BP ของ "จักรกลราชองครักษ์" ตัวอื่น = BP ของ ISS', () => {
    const s = setup();
    const r = put(s, 'p1', no('จักรกลราชองครักษ์ เรนเจอร์หมายเลข 6'), 1); // BP 3000
    const iss = card(s, 'p1', no('มหาจักรกลราชองครักษ์ ISS'), 'hand');
    const t1 = put(s, 'p2', DARIU, 1);
    const t2 = put(s, 'p2', DARIU, 1);
    const x = settle(summon(s, iss, { place: 2 }), [t1, t2]);
    expect(x.players.p2.field).toEqual([]);
    expect([bpOf(x, iss), bpOf(x, r)]).toEqual([12000, 12000]);
  });
  it('อะนากุแพนเซอร์: ป้องกัน BP+3000 · Rush ม่วง จั่ว / Rush เขียว คอร์วอยด์ (ทั้งสองได้ Q4517)', () => {
    const s = setupP2();
    put(s, 'p1', GEM.purple, 1);
    put(s, 'p1', GEM.green, 1);
    const a = put(s, 'p1', no('อะนากุแพนเซอร์'), 1);
    const at = put(s, 'p2', DARIU, 1);
    const hand = s.players.p1.hand.length;
    const x = settle(p1Block(p2Attack(s, at), a));
    expect([x.players.p1.hand.length - hand, x.cards[a]!.cores.length]).toEqual([1, 2]);
  });
});

describe('BS35 เหลือง', () => {
  it('Q4533 / Q4535: มายา เสื่อมสภาพเพื่อให้การ์ดสปิริตชื่อ "บีฮีมอธ" คอสต์ -2 · Lv2 เป็นสีเขียวด้วย', () => {
    const s = setup();
    const m = put(s, 'p1', no('แม่มดเริงระบำ มายา'), 2);
    expect(cardColors(s, db, m).sort()).toEqual(['green', 'yellow']);
    const b = card(s, 'p1', no('เทพสมิงแผ่นดิน บีฮีมอธ'), 'hand');
    const def = db.get(s.cards[b]!.cardNo);
    const full = payableCost(s, db, 'p1', def, baseCost(s, db, b));
    const res = s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul);
    const x = act(s, { type: 'summon', player: 'p1', cardId: b, payment: res.slice(0, full - 2), placement: res.slice(full - 2, full - 1), exhaustForPay: m } as never);
    expect(x.players.p1.field).toContain(b);
  });
  it('Q4540 / Q4543: ชาร์ล วางแสดงการ์ดเบรฟสีเหลืองไม่เกิน 3 ใบ จั่วใบละ 1 · เทิร์นละครั้ง (นับรวมชื่อเดียวกัน)', () => {
    const s = setup();
    const c1 = card(s, 'p1', no('เทวดานักผจญภัย ชาร์ล'), 'hand');
    const c2 = card(s, 'p1', no('เทวดานักผจญภัย ชาร์ล'), 'hand');
    const b1 = card(s, 'p1', no('ดาบวงแสง แองเจิลเฮโล'), 'hand');
    const b2 = card(s, 'p1', no('ดาบวงแสง แองเจิลเฮโล'), 'hand');
    const hand = s.players.p1.hand.length;
    let x = summon(s, c1);
    x = settle(choose(x, { cards: [b1] } as never));
    expect(x.shownCards).toEqual([b1]);
    expect(x.players.p1.hand.length).toBe(hand - 1 + 1);
    x = summon(x, c2);
    expect(x.choice).toBeNull();
    void b2;
  });
  it('ชาร์ล Lv2: แอทแท็คสเต็ปของคู่แข่ง ไลฟ์เราไม่ลดจากการโจมตีของสปิริตที่อยู่ในรูปแบบฟื้นสภาพ', () => {
    const s = setupP2();
    put(s, 'p1', no('เทวดานักผจญภัย ชาร์ล'), 2);
    const at = put(s, 'p2', DARIU, 1);
    const life = s.players.p1.life.length;
    let x = p2Attack(s, at);
    x.cards[at]!.state = 'refresh';
    x = finish(x);
    expect(x.players.p1.life.length).toBe(life);
  });
  it('Q4544 / Q4545: แอดเพนตัน เปิด 3 ใบ (มี "ชาร์ล" = 5 ใบ) นำเบรฟเผ่า [ดาบกระบี่] ทั้งหมดขึ้นมือ ที่เหลือทิ้ง', () => {
    const run = (withCharl: boolean) => {
      const s = setup();
      if (withCharl) put(s, 'p1', no('เทวดานักผจญภัย ชาร์ล'), 1);
      const a = card(s, 'p1', no('นักผจญภัย แอดเพนตัน'), 'hand');
      const far = top(s, 'p1', SWORD_BRAVE);
      top(s, 'p1', DARIU);
      top(s, 'p1', DARIU);
      top(s, 'p1', DARIU);
      const near = top(s, 'p1', SWORD_BRAVE);
      const x = settle(summon(s, a));
      return [x.players.p1.hand.includes(near), x.players.p1.hand.includes(far)];
    };
    expect(run(false)).toEqual([true, false]);
    expect(run(true)).toEqual([true, true]);
  });
  it('Q4550 / Q4551: แคปพรินเมล สปิริตคอสต์ 2 ของเราโจมตี ผู้ป้องกัน Lv1 ถูกทำลายเมื่อจบการต่อสู้ (แม้ตัวเราแพ้การเทียบ BP)', () => {
    const s = setup();
    put(s, 'p1', no('แคปพรินเมล'), 1);
    const c2 = put(s, 'p1', no('โรลไมไม'), 1); // คอสต์ 2 BP 1000
    const b = put(s, 'p2', BIG, 1); // Lv1
    const x = finish(attack(toAttack(s), c2), b);
    expect(x.players.p1.field).not.toContain(c2);
    expect(x.players.p2.field).not.toContain(b);
    // Q4553: แคปพรินเมลถูกทำลายในแฟลชก่อนตัดสินผล = ผู้ป้องกัน Lv1 ไม่ถูกทำลาย
    const z = setup();
    const cap = put(z, 'p1', no('แคปพรินเมล'), 1);
    const c3 = put(z, 'p1', no('โรลไมไม'), 1);
    const b2 = put(z, 'p2', BIG, 1);
    let y = settle(attack(toAttack(z), c3));
    y = effect(y, 'p2', b2, [{ do: 'destroyChosenOpponent', filter: {} }], [cap]);
    expect(y.players.p1.field).not.toContain(cap);
    y = finish(y, b2);
    expect(y.players.p2.field).toContain(b2);
  });
  it('Q4556: อมัลเธีย ให้ Holy Life กับตัวเองและเบรฟเผ่า [ดาบกระบี่] ในสถานะสปิริต', () => {
    const s = setup();
    put(s, 'p1', no('จอมดาบเงาจันทร์ อมัลเธีย'), 1);
    const br = put(s, 'p1', no('ดาบวงแสง แองเจิลเฮโล'), 1); // เบรฟเผ่า [ดาบกระบี่] เจ็มเหลือง
    const life = s.players.p1.life.length;
    const x = finish(attack(toAttack(s), br));
    expect(x.players.p1.life.length).toBe(life + 1);
  });
  it('Q4559: สฟีเอล เบรฟในสถานะสปิริตของเรา BP+5000 · [รวมร่าง] Lv2 เบรฟ [ดาบกระบี่] ในสถานะสปิริตโจมตี = เอฟเฟกต์ "[รวมร่าง] เมื่อสปิริตนี้โจมตี" ของเบรฟนั้นทำงาน', () => {
    const s = setup();
    const sp = put(s, 'p1', no('จอมดาบน้ำแข็งเพลิง สฟีเอล'), 2);
    brave(s, sp, BRAVE);
    const br = put(s, 'p1', SWORD_BRAVE, 1); // [รวมร่าง] โจมตี: นำ BP ไม่เกิน 5000 กลับมือ
    const t = put(s, 'p2', DARIU, 1);
    put(s, 'p2', BIG, 1);
    const x = settle(attack(toAttack(s), br), [t]);
    expect(bpOf(x, br)).toBe(9000);
    expect(x.players.p2.hand).toContain(t);
  });
  it('Q4562 / Q4563: การ์กุยออส (เหลือง/แดง) [สัตว์มายา]/[มังกรดิน] ชนะการเทียบ BP = ไลฟ์เรา +1 · Lv2 BP+5000 (ตัวเองด้วย)', () => {
    const s = setup();
    const g = put(s, 'p1', no('เทพมังกรวารี การ์กุยออส'), 2);
    const b = put(s, 'p2', DARIU, 1);
    const life = s.players.p1.life.length;
    let x = settle(attack(toAttack(s), g));
    expect(bpOf(x, g)).toBe(11000);
    x = finish(x, b);
    expect(x.players.p1.life.length).toBe(life + 1);
  });
  it('Q4547 / Q4549: ดาริเอล Lv2 แอทแท็คสเต็ปของเรา สปิริตคู่แข่งกลายเป็น BP0 ครั้งแรกของเทิร์น = ไลฟ์เรา +1', () => {
    const s = setup();
    const d = put(s, 'p1', no('เทวดาแห่งแสง ดาริเอล'), 2);
    const a = put(s, 'p1', DARIU, 1);
    const t = put(s, 'p2', B2000, 1);
    const life = s.players.p1.life.length;
    let x = settle(attack(toAttack(s), a));
    x = effect(x, 'p1', d, [{ do: 'debuffChosenOpponent', amount: 1000, filter: {} }], [t]); // Charge -1000 เพิ่ม = -2000
    expect(bpOf(x, t)).toBe(0);
    expect(x.players.p1.life.length).toBe(life + 1);
  });
});

describe('BS35 ฟ้า', () => {
  it('Q4564: แอตไลอาโซลเจอร์ เมนสเต็ปของเรา [มหาเทพจักรพรรดิสมุทร ดูแรนซัม] ในมือ คอสต์ -1 ต่อใบ', () => {
    const s = setup();
    const d = card(s, 'p1', no('มหาเทพจักรพรรดิสมุทร ดูแรนซัม'), 'hand');
    put(s, 'p1', no('แอตไลอาโซลเจอร์'), 1);
    put(s, 'p1', no('แอตไลอาโซลเจอร์'), 1);
    expect(baseCost(s, db, d)).toBe(8);
  });
  it('Q4567: ฟัลโคแพนเธอร์ ป้องกันสปิริตที่มีเจ็มตั้งแต่ 2 เม็ด BP+7000 · โบอาโบอา โจมตี ถือว่าเลเวลสูงขึ้น 1', () => {
    const s = setupP2();
    const f = put(s, 'p1', no('ฟัลโคแพนเธอร์'), 1);
    const at = put(s, 'p2', RED2, 1);
    const x = settle(p1Block(p2Attack(s, at), f));
    expect(bpOf(x, f)).toBe(10000);
    const z = setup();
    const b = put(z, 'p1', no('มนุษย์หมูป่า โบอาโบอา'), 1);
    put(z, 'p2', BIG, 1);
    const y = settle(attack(toAttack(z), b));
    expect(cardLevel(y, db, b)).toBe(2);
  });
  it('Q4573 / Q4574: เบต้า เบรฟเผ่า [ดาบกระบี่] ถูกอัญเชิญโดยจ่ายคอสต์ = วางการ์ดเน็กซัสในมือ 1 ใบไม่จ่ายคอสต์ (เทิร์นละครั้ง)', () => {
    const s = setup();
    put(s, 'p1', no('ช่างตีเหล็ก เบต้า'), 1);
    const br = card(s, 'p1', SWORD_BRAVE, 'hand');
    const nx = card(s, 'p1', NEXUS, 'hand');
    let x = summon(s, br);
    x = settle(x, [nx]);
    expect(x.players.p1.field).toContain(nx);
  });
  it('Q4576: ฟิแลนเดอร์ ถูกอัญเชิญ จั่ว 2 ทิ้ง 2 · [รวมร่าง] Lv2 โจมตี ทำลายสปิริตคอสต์ไม่เกินตัวเอง แล้วทำลายเบรฟของตัวเอง 1 ใบ', () => {
    const s = setup();
    const a = put(s, 'p1', no('แม่ทัพจอมดาบ ฟิแลนเดอร์'), 3);
    const br = brave(s, a, BRAVE);
    const t = put(s, 'p2', BIG, 1); // คอสต์ 6 ≤ 5 + 3
    let x = attack(toAttack(s), a);
    x = settle(option(x, 'ทำลายสปิริตของคู่แข่งที่คอสต์ไม่เกินสปิริตนี้'), [t]);
    expect(x.players.p2.field).not.toContain(t);
    expect(x.cards[a]!.braves).toEqual([]);
    expect(x.players.p1.trashCards).toContain(br);
  });
  it('Q4580: แอตไลอา-โกเลม ถูกอัญเชิญ ทำลายคอสต์ไม่เกิน 7 ต่อจำนวน [จอมดาบ]/[ทหารสังเคราะห์] (นับตัวเอง) · สปิริตคอสต์ 1/2 ของคู่แข่งโจมตี/ป้องกันไม่ได้', () => {
    const s = setup();
    const g = card(s, 'p1', no('ทหารยักษ์จักรพรรดิสมุทร แอตไลอา-โกเลม'), 'hand');
    const t = put(s, 'p2', BIG, 1);
    const low = put(s, 'p2', DARIU, 1); // คอสต์ 1
    let x = settle(summon(s, g), [t]);
    expect(x.players.p2.field).toEqual([low]);
    const a = put(x, 'p1', DARIU, 1);
    x = settle(attack(toAttack(x), a));
    expect(blockersFor(x, db, 'p2')).toEqual([]);
  });
  it('Q4578: ศาลเจ้าเวหาแห่งการตักเตือน วางคอร์เองไม่ได้ · เบรฟ [ดาบกระบี่] ถูกอัญเชิญโดยจ่ายคอสต์ = คอร์วอยด์ · ทิมเบอร์ทอล Lv2 = ถือว่ามี 5 เม็ด ใช้เอฟเฟกต์ได้', () => {
    const s = setup();
    const sh = put(s, 'p1', no('ศาลเจ้าเวหาแห่งการตักเตือน'), 0);
    expect(() => act(s, { type: 'moveCores', player: 'p1', moves: [{ coreId: s.players.p1.reserve.find((c) => !s.cores[c]!.isSoul)!, to: { cardId: sh } }] } as never)).toThrow();
    const br = card(s, 'p1', SWORD_BRAVE, 'hand');
    let x = settle(summon(s, br));
    expect(x.cards[sh]!.cores.length).toBe(1);
    const ch = card(x, 'p1', no('ทิมเบอร์ทอล'), 'hand'); // [ร่างประกอบ]
    expect(() => act(x, { type: 'activate', player: 'p1', cardId: sh, source: 2 })).toThrow();
    put(x, 'p1', no('ทิมเบอร์ทอล'), 4); // Lv2
    x = settle(act(x, { type: 'activate', player: 'p1', cardId: sh, source: 2 }), [ch]);
    expect(x.players.p1.field).toContain(ch);
  });
});

describe('BS35 เบรฟ', () => {
  it('Q20338: คาร์ดินัล-ซัน อัญเชิญรวมร่างโดยตรง = ทำลาย BP ไม่เกิน 6000 (ลงเป็นสปิริต = ไม่ทำงาน) · รวมร่างได้กับเผ่า [จอมดาบ]', () => {
    const run = (direct: boolean) => {
      const s = setup();
      const host = put(s, 'p1', no('จอมดาบไดโนเสาร์ ดราโกเร็กซ์'), 1);
      const c = card(s, 'p1', no('ดาบสุริยัน คาร์ดินัล-ซัน'), 'hand');
      const t = put(s, 'p2', DARIU, 1);
      const res = s.players.p1.reserve.filter((x) => !s.cores[x]!.isSoul);
      const n = payableCost(s, db, 'p1', db.get(s.cards[c]!.cardNo), baseCost(s, db, c));
      const x = settle(act(s, { type: 'summon', player: 'p1', cardId: c, payment: res.slice(0, n), placement: direct ? [] : res.slice(n, n + 1), ...(direct ? { braveOnto: host } : {}) } as never), [t]);
      return x.players.p2.field.includes(t);
    };
    expect([run(true), run(false)]).toEqual([false, true]);
    const z = setup();
    expect(fits(z, no('ดาบสุริยัน คาร์ดินัล-ซัน'), put(z, 'p1', BIG, 1))).toBe(false);
    // ลงเป็นสปิริต = เอฟเฟกต์เมื่อถูกอัญเชิญไม่ได้ทำงาน คู่แข่งเปิดเบิร์ส "หลังจากเอฟเฟกต์เมื่อถูกอัญเชิญ" ไม่ได้ · รวมร่างโดยตรง = เปิดได้
    const burstAsked = (direct: boolean) => {
      const s = setup();
      const host = put(s, 'p1', no('จอมดาบไดโนเสาร์ ดราโกเร็กซ์'), 1);
      const c = card(s, 'p1', no('ดาบสุริยัน คาร์ดินัล-ซัน'), 'hand');
      put(s, 'p2', DARIU, 1);
      const b = card(s, 'p2', no('เซ็นโงคุฮิเมะ มาคินะ'), 'hand');
      s.players.p2.hand.pop();
      s.players.p2.burst = b;
      const res = s.players.p1.reserve.filter((x) => !s.cores[x]!.isSoul);
      const n = payableCost(s, db, 'p1', db.get(s.cards[c]!.cardNo), baseCost(s, db, c));
      let x = act(s, { type: 'summon', player: 'p1', cardId: c, payment: res.slice(0, n), placement: direct ? [] : res.slice(n, n + 1), ...(direct ? { braveOnto: host } : {}) } as never);
      for (let i = 0; i < 6 && x.choice && x.choice.player === 'p1'; i++) x = act(x, { type: 'choose', player: 'p1', pick: x.choice.kind === 'card' ? x.choice.candidates[0]! : 0 } as never);
      return x.choice?.kind === 'option' && x.choice.player === 'p2' && (x.choice as { options: string[] }).options.includes('เปิด Burst');
    };
    expect([burstAsked(true), burstAsked(false)]).toEqual([true, false]);
  });
  it('Q20339 / Q20340 / Q20342: สการ์เล็ต-มูน รวมร่างเพิ่มกับตัวที่มี [คาร์ดินัล-ซัน] ได้อีก 1 ใบ ไม่สนเงื่อนไข/จำนวนเบรฟ', () => {
    const s = setup();
    const host = put(s, 'p1', no('จอมดาบไดโนเสาร์ ดราโกเร็กซ์'), 1); // คอสต์ 3 (< 5)
    const moon = no('ดาบจันทร์เพลิง สการ์เล็ต-มูน');
    expect(fits(s, moon, host)).toBe(false);
    brave(s, host, no('ดาบสุริยัน คาร์ดินัล-ซัน'));
    expect(fits(s, moon, host)).toBe(true);
    const m1 = card(s, 'p1', moon, 'hand');
    const res = s.players.p1.reserve.filter((x) => !s.cores[x]!.isSoul);
    const n = payableCost(s, db, 'p1', db.get(moon), baseCost(s, db, m1));
    const x = settle(act(s, { type: 'summon', player: 'p1', cardId: m1, payment: res.slice(0, n), placement: [], braveOnto: host } as never));
    expect(x.cards[host]!.braves).toHaveLength(2);
    expect(fits(x, moon, host)).toBe(false);
    expect(x.choice).toBeNull();
    // Q20342: มีคาร์ดินัล-ซัน 2 ใบ ก็ไม่สนจำนวนเบรฟได้ใบเดียว
    brave(x, host, no('ดาบสุริยัน คาร์ดินัล-ซัน'));
    expect(fits(x, moon, host)).toBe(false);
  });
  it('Q20344: เดธไซธ์ ถูกอัญเชิญ เปิดเด็คจนเจอการ์ดสปิริตชื่อ "ดาร์กเนส" (ไม่เกิน 6 ใบ) ขึ้นมือ ที่เหลือทิ้ง', () => {
    const s = setup();
    const d = card(s, 'p1', no('ดาบมาร เดธไซธ์'), 'hand');
    const hit = top(s, 'p1', no('จอมดาบยมทูต ดาร์กเนส-แมร์'));
    top(s, 'p1', DARIU);
    top(s, 'p1', DARIU);
    const deck = s.players.p1.deck.length;
    const x = settle(summon(s, d));
    expect(x.players.p1.hand).toContain(hit);
    expect(x.players.p1.deck.length).toBe(deck - 3);
  });
  it('Q20347: ฮันเมียวล์ [รวมร่าง] โจมตี ส่งคอร์บนสปิริตนี้ลงแทรช เม็ดละ BP+3000', () => {
    const s = setup();
    const a = put(s, 'p1', BIG, 4);
    brave(s, a, no('ฮันเมียวล์'));
    put(s, 'p2', DARIU, 1);
    let x = attack(toAttack(s), a);
    x = settle(option(x, 'ส่งคอร์ 2 เม็ดลงแทรช'));
    expect(x.cards[a]!.cores.length).toBe(2);
    expect(bpOf(x, a)).toBe((db.get(BIG).levels.find((l) => l.level === cardLevel(x, db, a))?.bp ?? 0) + 3000 + 6000);
  });
  it('Q20353 / Q20354: โซลเบรกเกอร์ / แองเจิลเฮโล ถูกอัญเชิญ: สปิริตเราไม่เกิน 3 ตัว อัญเชิญการ์ดสปิริตที่มี Draw Blade ในมือ ไม่จ่ายคอสต์ (เอฟเฟกต์เมื่อถูกอัญเชิญไม่ทำงาน)', () => {
    const run = (extra: number) => {
      const s = setup();
      for (let i = 0; i < extra; i++) put(s, 'p1', DARIU, 1);
      const br = card(s, 'p1', no('ดาบวงแสง แองเจิลเฮโล'), 'hand');
      const sw = card(s, 'p1', no('แม่ทัพจอมดาบ ฟิแลนเดอร์'), 'hand'); // ถูกอัญเชิญ: Draw Blade / จั่ว 2 ทิ้ง 2
      const hand = s.players.p1.hand.length;
      const x = settle(summon(s, br), [sw]);
      return [x.players.p1.field.includes(sw), x.players.p1.hand.length - hand];
    };
    expect(run(2)).toEqual([true, -2]); // เบรฟ + 2 ตัว = 3 ตัว
    expect(run(3)).toEqual([false, -1]); // เบรฟในสถานะสปิริตนับด้วย = 4 ตัว
  });
  it('Q20355: โซลเบรกเกอร์ [รวมร่าง] โจมตี นำ BP ไม่เกิน 5000 กลับมือ · ผู้รวมร่างเผ่า [จอมดาบ] = BP ตั้งแต่ 10000 แทน', () => {
    const run = (hostNo: string) => {
      const s = setup();
      const a = put(s, 'p1', hostNo, 1);
      brave(s, a, SWORD_BRAVE);
      const low = put(s, 'p2', DARIU, 1);
      const high = put(s, 'p2', BIG, 1);
      const x = settle(attack(toAttack(s), a), [low, high]);
      return [x.players.p2.field.includes(low), x.players.p2.field.includes(high)];
    };
    expect(run(BIG)).toEqual([false, true]);
    expect(run(no('แม่ทัพจอมดาบ ฟิแลนเดอร์'))).toEqual([true, false]);
  });
  it('Q20359: ไทรเวฟ [รวมร่าง] โจมตี ดูเบิร์ส เป็นการ์ดเมจิค = ทิ้ง และในการต่อสู้นี้ เอฟเฟกต์สปิริต/เน็กซัสของคู่แข่งไม่ทำงาน', () => {
    const magicBurst = db.all().find((c) => c.type === 'magic' && !!c.burst)!.cardNo;
    const s = setup();
    const a = put(s, 'p1', no('แม่ทัพจอมดาบ ฟิแลนเดอร์'), 1);
    brave(s, a, no('ดาบจักรพรรดิสมุทร ไทรเวฟ'));
    const e = put(s, 'p2', no('วิหคนินจา จูอิจิ'), 1);
    const b = card(s, 'p2', magicBurst, 'hand');
    s.players.p2.hand.pop();
    s.players.p2.burst = b;
    let x = settle(attack(toAttack(s), a));
    expect(x.players.p2.burst).toBeNull();
    expect(effectsNegated(x, db, e)).toBe(true);
    x = finish(x);
    expect(effectsNegated(x, db, e)).toBe(false);
  });
  it('ไฮดรา-อาร์มส์: ถูกอัญเชิญ ทำลายคอสต์ไม่เกิน 3 ต่อจำนวนคอร์ไลฟ์คู่แข่ง · [รวมร่าง] มือไม่เกิน 3 ใบ = เจ็มฟ้า +1', () => {
    const s = setup();
    const h = card(s, 'p1', no('ไฮดรา-อาร์มส์'), 'hand');
    const ts = [put(s, 'p2', DARIU, 1), put(s, 'p2', DARIU, 1), put(s, 'p2', DARIU, 1)];
    const x = settle(summon(s, h), ts);
    expect(x.players.p2.field).toEqual([]);
    const z = setup();
    const host = put(z, 'p1', BIG, 1);
    brave(z, host, no('ไฮดรา-อาร์มส์'));
    z.players.p1.hand = z.players.p1.hand.slice(0, 3);
    expect(fieldSymbols(z, db, 'p1').blue ?? 0).toBe(1);
  });
  it('แฟนทอมเจ็ตเตอร์: ถูกอัญเชิญ เทิร์นนี้ [อาวุธ] ของเราไม่รับผลเอฟเฟกต์เมจิคของคู่แข่ง · เนฟิลิม [รวมร่าง] โจมตี BP-5000', () => {
    const s = setup();
    const j = card(s, 'p1', no('แฟนทอมเจ็ตเตอร์'), 'hand');
    const w = put(s, 'p1', no('จักรกลราชองครักษ์ เรนเจอร์หมายเลข 6'), 1); // [อาวุธ]
    const o = put(s, 'p1', DARIU, 1);
    const m = card(s, 'p2', magicOf('red').cardNo, 'hand');
    const x = settle(summon(s, j));
    expect([effectBlocked(x, db, m, w), effectBlocked(x, db, m, o)]).toEqual([true, false]);
  });
});

describe('BS35 เน็กซัส / เมจิค', () => {
  it('Q22541: นครเทพนิรันดร์ ถูกวาง นำการ์ดสปิริตสีแดงคอสต์ตั้งแต่ 8 ในแทรชทั้งหมดขึ้นมือ · Lv2 สปิริตคอสต์ตั้งแต่ 8 ได้ Rage', () => {
    const s = setup();
    const nx = card(s, 'p1', no('นครเทพนิรันดร์'), 'hand');
    const big = card(s, 'p1', no('เทพมังกรเจิดจรัส ไชนิ่ง-ดราก้อน-โอเวอร์เลย์'), 'trashCards');
    const small = card(s, 'p1', DARIU, 'trashCards');
    const n = payableCost(s, db, 'p1', db.get(s.cards[nx]!.cardNo), baseCost(s, db, nx));
    const x = settle(act(s, { type: 'deployNexus', player: 'p1', cardId: nx, payment: s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul).slice(0, n), placement: [] } as never));
    expect(x.players.p1.hand).toContain(big);
    expect(x.players.p1.trashCards).toContain(small);
  });
  it('Q22542 / Q22544: จักรวรรดิใต้พิภพจอมปลอม Lv2 เมนสเต็ปของเรา การ์ดสปิริตสีม่วงคอสต์ตั้งแต่ 10 ในมือ ถือว่าคอสต์ 6', () => {
    const s = setup();
    put(s, 'p1', no('จักรวรรดิใต้พิภพจอมปลอม'), 2);
    const v = card(s, 'p1', no('จักรพรรดิงูขาว อัลเดอุส-ไวเปอร์'), 'hand'); // คอสต์ 10
    expect(baseCost(s, db, v)).toBe(6);
  });
  it('Q22545 / Q22547: หอคอยบุปผาปีศาจ ไลฟ์ลดจากการโจมตีของสปิริตคอสต์ไม่เกิน 7 = คอร์วอยด์ 2 เม็ด · Lv2 สปิริตที่มี Quick ถูกทำลาย เสื่อมสภาพเน็กซัส นำกลับมือ', () => {
    const s = setupP2();
    put(s, 'p1', no('หอคอยบุปผาปีศาจเรียกแมลง'), 0);
    const at = put(s, 'p2', DARIU, 1);
    const cores = Object.keys(s.cores).length;
    const x = finish(p2Attack(s, at));
    expect(Object.keys(x.cores).length).toBe(cores + 2);
    const z = setup();
    const t = put(z, 'p1', no('หอคอยบุปผาปีศาจเรียกแมลง'), 2);
    const q = put(z, 'p1', no('โยโรอิบัตตะ'), 1); // มี Quick
    const src = put(z, 'p2', DARIU, 1);
    let y = effect(z, 'p2', src, DESTROY_ONE, [q]);
    y = settle(y, [src]);
    expect(y.players.p1.hand).toContain(q);
    expect([y.cards[t]!.state, y.cards[src]!.state]).toEqual(['exhausted', 'exhausted']);
  });
  it('Q22550: ร็อกเก็ตซิตี้ แอทแท็คสเต็ป สปิริตที่ไม่มี Charge ฟื้นสภาพไม่ได้ (ทุกฝ่าย) · Q22552: มหาวิหารเซนต์มิคาฟาร์ สปิริตไม่เสื่อมสภาพโดยเอฟเฟกต์', () => {
    const s = setup();
    put(s, 'p1', no('ร็อกเก็ตซิตี้'), 0);
    const a = put(s, 'p1', DARIU, 1);
    const plain = put(s, 'p1', DARIU, 1, 'exhausted');
    const ch = put(s, 'p1', CHARGER, 1, 'exhausted');
    put(s, 'p2', BIG, 1);
    let x = settle(attack(toAttack(s), a));
    x = effect(x, 'p1', a, [{ do: 'refreshAllAllies' }]);
    expect([x.cards[plain]!.state, x.cards[ch]!.state]).toEqual(['exhausted', 'refresh']);
    const z = setup();
    put(z, 'p1', no('มหาวิหารเซนต์มิคาฟาร์'), 0);
    const src = put(z, 'p1', DARIU, 1);
    const e = put(z, 'p2', DARIU, 1);
    const y = effect(z, 'p1', src, [{ do: 'exhaustOpponent', count: 1, filter: {} }], [e]);
    expect(y.cards[e]!.state).toBe('refresh');
  });
  it('Q22554: มหาวิหารเซนต์มิคาฟาร์ Lv2 จั่ว 2 ใบเมื่อสปิริต [วิญญาณเทพ] คอสต์ 5+ ถูกทำลายแล้วลงแทรชจริง · ตัวที่คงอยู่บนสนาม (กาเบรียลเลน) = ไม่จั่วจากเน็กซัส', () => {
    const run = (name: string) => {
      const s = setup();
      put(s, 'p1', no('มหาวิหารเซนต์มิคาฟาร์'), 2);
      const a = put(s, 'p1', DARIU, 1);
      const v = put(s, 'p1', no(name), 3);
      const foe = put(s, 'p2', BIG, 1);
      let x = settle(attack(toAttack(s), a));
      const hand = x.players.p1.hand.length;
      x = effect(x, 'p2', foe, [{ do: 'destroyChosenOpponent', filter: {} }], [v]);
      return [x.players.p1.field.includes(v), x.players.p1.hand.length - hand];
    };
    expect(run('นางฟ้ามาร์เชล')).toEqual([false, 2]);
    // กาเบรียลเลน: คงอยู่บนสนาม + จั่ว 1 ใบของตัวเอง (ไม่ได้ 2 ใบจากเน็กซัส)
    expect(run('อัครทูตสวรรค์ กาเบรียลเลน')).toEqual([true, 1]);
  });
  it('Q25237: ซอร์ดเรด เปิด 3 ใบ +1 ต่อสปิริตที่มี Draw Blade ของเรา นำการ์ดสปิริตที่มี Draw Blade / เบรฟ [ดาบกระบี่] ขึ้นมือ', () => {
    const s = setup();
    put(s, 'p1', no('แม่ทัพจอมดาบ ฟิแลนเดอร์'), 1);
    const m = card(s, 'p1', no('ซอร์ดเรด'), 'hand');
    const far = top(s, 'p1', SWORD_BRAVE);
    top(s, 'p1', DARIU);
    top(s, 'p1', DARIU);
    const near = top(s, 'p1', no('จอมดาบไดโนเสาร์ ดราโกเร็กซ์'));
    const x = settle(mainMagic(s, m));
    expect(x.players.p1.hand).toEqual(expect.arrayContaining([far, near]));
  });
  it('Q25238: เดดซอร์ด ทำลายเบรฟของเรา คู่แข่งทำลายสปิริตตนเองที่เสื่อมสภาพและคอสต์ไม่เกินเบรฟนั้น 2 ตัว · มี [จอมดาบ] = เมจิคกลับขึ้นมือ', () => {
    const s = setup();
    const a = put(s, 'p1', no('แม่ทัพจอมดาบ ฟิแลนเดอร์'), 1);
    const br = brave(s, a, SWORD_BRAVE); // คอสต์ 4
    const m = card(s, 'p1', no('เดดซอร์ด'), 'hand');
    const e1 = put(s, 'p2', DARIU, 1, 'exhausted');
    const e2 = put(s, 'p2', B4000, 1, 'exhausted'); // คอสต์ 3
    const e6 = put(s, 'p2', no('ยักษ์เลือดร้อน ดีน'), 1, 'exhausted'); // คอสต์ 3 BP 3000... ใช้ตัวคอสต์สูงกว่าเบรฟแทน
    s.cards[e6]!.cardNo = no('เทพจักรกลยุทธวิธี โคนัน-บาวล์'); // คอสต์ 5 BP 5000
    const fresh = put(s, 'p2', DARIU, 1);
    let x = flashMagic(toP1Flash(settle(attack(toAttack(s), a))), m);
    x = settle(x, [br]);
    expect(x.players.p2.field.sort()).toEqual([e6, fresh].sort());
    expect(x.players.p1.hand).toContain(m);
    void [e1, e2];
  });
  it('แวนิชชิ่งคอร์: ส่งคอร์ 1 เม็ดไปรีเสิร์ฟ · คู่แข่งมีสปิริตสีเขียว = คอร์ไปวอยด์แทน', () => {
    const run = (green: boolean) => {
      const s = setup();
      const a = put(s, 'p1', DARIU, 1);
      const m = card(s, 'p1', no('แวนิชชิ่งคอร์'), 'hand');
      const t = put(s, 'p2', green ? BIG : DARIU, 3);
      const res = s.players.p2.reserve.length;
      const x = settle(flashMagic(toP1Flash(settle(attack(toAttack(s), a))), m), [t]);
      return [x.cards[t]!.cores.length, x.players.p2.reserve.length - res];
    };
    expect(run(false)).toEqual([2, 1]);
    expect(run(true)).toEqual([2, 0]);
  });
  it('Q25243 / Q25244: กราสไบนด์ เสื่อมสภาพ BP ไม่เกิน 8000 2 ตัว · เทิร์นนี้สปิริตคู่แข่งฟื้นสภาพไม่ได้', () => {
    const s = setup();
    const a = put(s, 'p1', DARIU, 1);
    const m = card(s, 'p1', no('กราสไบนด์'), 'hand');
    const e = put(s, 'p2', DARIU, 1);
    let x = settle(flashMagic(toP1Flash(settle(attack(toAttack(s), a))), m), [e]);
    expect(x.cards[e]!.state).toBe('exhausted');
    x = effect(x, 'p2', e, [{ do: 'refreshAllAllies' }]);
    expect(x.cards[e]!.state).toBe('exhausted');
  });
  it('เคาน์เตอร์ซอร์ด: สปิริตเรา 1 ตัวไม่รับผลเอฟเฟกต์สปิริตของคู่แข่งในเทิร์นนี้ · เผ่า [จอมดาบ] = ป้องกันได้แม้เสื่อมสภาพ', () => {
    const s = setupP2();
    const sw = put(s, 'p1', no('แม่ทัพจอมดาบ ฟิแลนเดอร์'), 1, 'exhausted');
    const m = card(s, 'p1', no('เคาน์เตอร์ซอร์ด'), 'hand');
    const at = put(s, 'p2', DARIU, 1);
    let x = p2Attack(s, at);
    while (x.battle?.flash && x.battle.flash.priority !== 'p1') x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
    x = settle(flashMagic(x, m), [sw]);
    expect(effectBlocked(x, db, at, sw)).toBe(true);
    expect(blockersFor(x, db, 'p1')).toContain(sw);
  });
  it('Q25247: ธันเดอร์วอลล์ จบการต่อสู้นี้ ไลฟ์เราไม่เกิน 2 = จบแอทแท็คสเต็ป', () => {
    const s = setupP2();
    s.players.p1.life = s.players.p1.life.slice(0, 3);
    const m = card(s, 'p1', no('ธันเดอร์วอลล์'), 'hand');
    const at = put(s, 'p2', DARIU, 1);
    put(s, 'p2', DARIU, 1);
    let x = p2Attack(s, at);
    while (x.battle?.flash && x.battle.flash.priority !== 'p1') x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
    x = settle(flashMagic(x, m));
    x = finish(x);
    expect(x.players.p1.life.length).toBe(2);
    expect(x.phase === 'attack' && x.turnPlayer === 'p2').toBe(false);
  });
  it('Q25249 / Q25250 / Q25252: สปินนิ่งซอร์ด ดูเบิร์ส ทิ้งเด็คเท่าคอสต์ · มี [จอมดาบ] ทิ้งอีก 5 · ไม่มีเบิร์ส = ไม่ทิ้ง · เทิร์นละครั้ง', () => {
    const s = setup();
    const a = put(s, 'p1', no('แม่ทัพจอมดาบ ฟิแลนเดอร์'), 1);
    const m1 = card(s, 'p1', no('สปินนิ่งซอร์ด'), 'hand');
    const m2 = card(s, 'p1', no('สปินนิ่งซอร์ด'), 'hand');
    const bdef = burstOf('red');
    const b = card(s, 'p2', bdef.cardNo, 'hand');
    s.players.p2.hand.pop();
    s.players.p2.burst = b;
    put(s, 'p2', BIG, 1);
    const deck = s.players.p2.deck.length;
    let x = settle(flashMagic(toP1Flash(settle(attack(toAttack(s), a))), m1));
    expect(deck - x.players.p2.deck.length).toBe(bdef.cost + 5);
    expect(x.players.p2.burst).toBe(b);
    const d2 = x.players.p2.deck.length;
    x = settle(flashMagic(toP1Flash(x), m2));
    expect(x.players.p2.deck.length).toBe(d2);
    // Q25251: Charge (ทิ้งเด็ค +1) บวกครั้งเดียวต่อเอฟเฟกต์ = คอสต์ + 5 + 1 (เอเดรียนของ BS31 มี Charge ทิ้งเด็ค)
    const z = setup();
    const a2 = put(z, 'p1', no('แม่ทัพจอมดาบ ฟิแลนเดอร์'), 1);
    put(z, 'p1', no('องครักษ์แห่งแสง เอเดรียน'), 1);
    const m3 = card(z, 'p1', no('สปินนิ่งซอร์ด'), 'hand');
    const b3 = card(z, 'p2', bdef.cardNo, 'hand');
    z.players.p2.hand.pop();
    z.players.p2.burst = b3;
    put(z, 'p2', BIG, 1);
    const deck3 = z.players.p2.deck.length;
    const y = settle(flashMagic(toP1Flash(settle(attack(toAttack(z), a2))), m3));
    expect(deck3 - y.players.p2.deck.length).toBe(bdef.cost + 5 + 1);
  });
  it('Q25253 / Q25255: ดีปซีอิลลูชัน เทิร์นนี้ อัญเชิญการ์ดสปิริต/เบรฟ 1 ใบ เสื่อมสภาพเน็กซัสแทนการจ่ายคอสต์ได้ (ครั้งเดียว)', () => {
    const s = setup();
    const n1 = put(s, 'p1', NEXUS, 0);
    const n2 = put(s, 'p1', NEXUS2, 0);
    const m = card(s, 'p1', no('ดีปซีอิลลูชัน'), 'hand');
    const sp = card(s, 'p1', BIG, 'hand');
    const sp2 = card(s, 'p1', BIG, 'hand');
    let x = settle(mainMagic(s, m));
    const need = payableCost(x, db, 'p1', db.get(BIG), baseCost(x, db, sp));
    const res = () => x.players.p1.reserve.filter((c) => !x.cores[c]!.isSoul);
    x = act(x, { type: 'summon', player: 'p1', cardId: sp, payment: res().slice(0, need - 2), placement: res().slice(need - 2, need - 1), exhaustNexus: [n1, n2] } as never);
    expect(x.players.p1.field).toContain(sp);
    expect([x.cards[n1]!.state, x.cards[n2]!.state]).toEqual(['exhausted', 'exhausted']);
    x.cards[n1]!.state = 'refresh';
    expect(() => act(x, { type: 'summon', player: 'p1', cardId: sp2, payment: res().slice(0, need - 1), placement: res().slice(need - 1, need), exhaustNexus: [n1] } as never)).toThrow();
  });
});

describe('BS35 X', () => {
  it('Q4584 / Q4585: โอเวอร์เลย์ สปิริตเผ่า [จอมดาบ] ของเรารวมร่างกับเบรฟได้ 2 ใบ · โจมตี ทำลาย BP ไม่เกิน 5000 ต่อเจ็มของตัวเอง · Lv3 สปิริตสีแดงได้ Charge', () => {
    const s = setup();
    const o = put(s, 'p1', no('เทพมังกรเจิดจรัส ไชนิ่ง-ดราก้อน-โอเวอร์เลย์'), 4); // Lv3
    const b1 = brave(s, o, BRAVE);
    const second = card(s, 'p1', SWORD_BRAVE, 'hand');
    const res = s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul);
    const n = payableCost(s, db, 'p1', db.get(SWORD_BRAVE), baseCost(s, db, second));
    let x = settle(act(s, { type: 'summon', player: 'p1', cardId: second, payment: res.slice(0, n), placement: [], braveOnto: o } as never));
    expect(x.cards[o]!.braves).toEqual([b1, second]);
    // Lv3: สปิริตสีแดงของเรา (ตัวนี้ 1 ตัว) ได้ Charge +1000 → BP ไม่เกิน 6000 / 11000
    const t6 = put(x, 'p2', B5000, 3);
    const t11 = put(x, 'p2', no('อัครเทวดา ลาลาฟาเอล'), 4);
    x = settle(attack(toAttack(x), o), [t6, t11]);
    expect(x.players.p2.field.includes(t11)).toBe(false);
  });
  it('Q4592: อัลเดอุส-ไวเปอร์ ถูกอัญเชิญ ส่งคอร์ 3 เม็ด ต่อจำนวนตัวที่คอร์เหลือ 0 = คอร์วอยด์ 1 เม็ดไปรีเสิร์ฟ', () => {
    const s = setup();
    const v = card(s, 'p1', no('จักรพรรดิงูขาว อัลเดอุส-ไวเปอร์'), 'hand');
    put(s, 'p2', DARIU, 1);
    put(s, 'p2', DARIU, 1);
    put(s, 'p2', DARIU, 1);
    const cores = Object.keys(s.cores).length;
    const x = settle(summon(s, v));
    expect(x.players.p2.field).toEqual([]);
    expect(Object.keys(x.cores).length).toBe(cores + 3 + 0);
  });
  it('Q4595 / Q4598 / Q4599: เกรซ-ปาปิยอง ถูกอัญเชิญ อัญเชิญการ์ดสปิริตคอสต์ 8/9 ในมือ ไม่จ่ายคอสต์ · Rush ขาว นำกลับมือต่อจำนวนสปิริตคอสต์ 8/9 ของเรา', () => {
    const s = setup();
    put(s, 'p1', GEM.white, 1);
    const p = card(s, 'p1', no('จักรพรรดินีบัตเตอร์ฟลาย เกรซ-ปาปิยอง'), 'hand');
    const c8 = card(s, 'p1', no('คอเคซัสไทรเซรา'), 'hand');
    const t1 = put(s, 'p2', DARIU, 1);
    const t2 = put(s, 'p2', DARIU, 1);
    const t3 = put(s, 'p2', DARIU, 1);
    let x = summon(s, p);
    for (let i = 0; i < 12 && x.choice; i++) {
      if (x.choice.kind === 'multiSummon') {
        const core = x.players.p1.reserve.find((c) => !x.cores[c]!.isSoul)!;
        x = choose(x, { summons: [{ cardId: c8, cores: [core] }] } as never);
      } else x = settle(x, [c8, t1, t2, t3]);
    }
    expect(x.players.p1.field).toContain(c8);
    expect(x.players.p2.field).toHaveLength(0); // Rush แดง (เจ็มแดงของคอเคซัสไทรเซรา) ทำลาย 1 + Rush ขาว นำกลับมือ 2
  });
  it('Q4608 / Q4609: อัฟรีเอล อัญเชิญการ์ดเบรฟในมือ: ส่งคอร์รีเสิร์ฟ 1 เม็ดลงแทรช = ไม่จ่ายคอสต์ (เอฟเฟกต์เมื่อเบรฟถูกอัญเชิญไม่ทำงาน)', () => {
    const s = setup();
    const av = put(s, 'p1', no('อัครเทวดา อัฟรีเอล'), 1);
    const br = card(s, 'p1', no('ดาบวงแสง แองเจิลเฮโล'), 'hand');
    const sw = card(s, 'p1', no('แม่ทัพจอมดาบ ฟิแลนเดอร์'), 'hand');
    const res = s.players.p1.reserve.length;
    const tr = s.players.p1.trashCores.length;
    const x = act(s, { type: 'summon', player: 'p1', cardId: br, payment: [], placement: [], braveOnto: av, exhaustForPay: av } as never);
    expect(x.cards[av]!.braves).toEqual([br]);
    expect([res - x.players.p1.reserve.length, x.players.p1.trashCores.length - tr]).toEqual([1, 1]);
    expect(x.choice).toBeNull();
    expect(x.players.p1.hand).toContain(sw);
    // Q4611 (หลักเดียวกับ Q22557): คอร์ที่ส่งลงแทรชไม่ใช่การจ่ายคอสต์ของเบรฟ = ศาลเจ้าเวหาฯ ไม่ได้คอร์
    const z = setup();
    const av2 = put(z, 'p1', no('อัครเทวดา อัฟรีเอล'), 1);
    const sh = put(z, 'p1', no('ศาลเจ้าเวหาแห่งการตักเตือน'), 0);
    const br2 = card(z, 'p1', no('ดาบวงแสง แองเจิลเฮโล'), 'hand');
    const y = settle(act(z, { type: 'summon', player: 'p1', cardId: br2, payment: [], placement: [], braveOnto: av2, exhaustForPay: av2 } as never));
    expect(y.cards[av2]!.braves).toEqual([br2]);
    expect(y.cards[sh]!.cores).toHaveLength(0);
  });
  it('Q4610: อัฟรีเอล [รวมร่าง] Lv2 โจมตี BP-5000 1 ตัว หรือ BP-3000 3 ตัว · ตัวที่กลายเป็น BP0 ถูกทำลาย', () => {
    const s = setup();
    const a = put(s, 'p1', no('อัครเทวดา อัฟรีเอล'), 2);
    brave(s, a, BRAVE);
    const ts = [put(s, 'p2', DARIU, 1), put(s, 'p2', DARIU, 1), put(s, 'p2', DARIU, 1)];
    let x = attack(toAttack(s), a);
    x = settle(option(x, 'ในเทิร์นนี้ สปิริตของคู่แข่ง 3 ตัว BP-3000'), ts);
    expect(x.players.p2.field).toEqual([]);
    // ตัวที่ BP0 อยู่ก่อนแล้วไม่ถูกทำลาย · ตัวที่กลายเป็น BP0 ระหว่างการต่อสู้ด้วยเอฟเฟกต์ของเบรฟที่รวมร่างก็ถูกทำลาย
    const z = setup();
    const a2 = put(z, 'p1', no('อัครเทวดา อัฟรีเอล'), 2);
    const br = brave(z, a2, BRAVE);
    const zero = put(z, 'p2', DARIU, 1);
    const later = put(z, 'p2', DARIU, 1);
    const big = put(z, 'p2', BIG, 1);
    z.cards[zero]!.turnBp = -3000;
    let y = attack(toAttack(z), a2);
    y = settle(option(y, 'ในเทิร์นนี้ สปิริตของคู่แข่ง 1 ตัว BP-5000'), [zero]);
    expect(y.players.p2.field).toContain(zero);
    y = effect(y, 'p1', br, [{ do: 'debuffChosenOpponent', amount: 3000, count: 1, filter: {} } as never], [later]);
    expect(y.players.p2.field).not.toContain(later);
    expect(y.players.p2.field).toContain(big);
  });
  it('Q4613 / Q4617 / Q4620: ฮัสทาร์ก [ร่างประกอบ] โจมตี คู่แข่งต้องทิ้งมือ 1 ใบจึงป้องกันได้ · Lv2 เจ็มของตัวที่มี Rush/[ร่างประกอบ] เป็น 2 เม็ด', () => {
    const s = setup();
    const h = put(s, 'p1', no('มังกรคู่ทะเลต่างภพ ฮัสทาร์ก'), 2);
    const b = put(s, 'p2', BIG, 1);
    const hand = s.players.p2.hand.length;
    let x = settle(attack(toAttack(s), h));
    expect(fieldSymbols(x, db, 'p1').blue).toBe(2);
    x = settle(blockWith(x, b));
    expect(x.players.p2.hand.length).toBe(hand - 1);
  });
});

describe('BS35 บรรทัดที่เพิ่มทีหลัง', () => {
  it('Q4477 / Q4478: อัลบินาคา [รวมร่าง] Lv2 อัญเชิญการ์ดสปิริตชื่อ "อัลเดอุส" ทำลายเบรฟของตัวเอง = จ่ายแล้วเท่าคอสต์เบรฟ ที่เหลือจ่ายตามปกติ', () => {
    const s = setup();
    const a = put(s, 'p1', no('จอมดาบงูขาว อัลบินาคา'), 3);
    const b = brave(s, a, SWORD_BRAVE); // คอสต์ 4
    const v = card(s, 'p1', no('แชโดว์-อัลเดอุส'), 'hand'); // คอสต์ 6
    const full = payableCost(s, db, 'p1', db.get(s.cards[v]!.cardNo), baseCost(s, db, v));
    const res = s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul);
    const pay = Math.max(0, full - 4);
    const x = settle(act(s, { type: 'summon', player: 'p1', cardId: v, payment: res.slice(0, pay), placement: res.slice(pay, pay + 1), exhaustForPay: a } as never));
    expect(x.players.p1.field).toContain(v);
    expect(x.cards[a]!.braves).toEqual([]);
    expect(x.players.p1.trashCards).toContain(b);
    expect(full).toBeGreaterThan(pay);
  });
  it('Q4566: มิโก Lv2 อัญเชิญการ์ดสปิริตเผ่า [ร่างประกอบ] คอสต์ตั้งแต่ 8 ทำลายตัวเอง = ลดคอสต์ครบทุกช่อง', () => {
    const s = setup();
    const m = put(s, 'p1', no('มิโก'), 2);
    const h = card(s, 'p1', no('มังกรคู่ทะเลต่างภพ ฮัสทาร์ก'), 'hand'); // คอสต์ 9 ลดฟ้า 4
    const res = s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul);
    expect(() => act(s, { type: 'summon', player: 'p1', cardId: h, payment: res.slice(0, 5), placement: res.slice(5, 6) })).toThrow();
    const x = settle(act(s, { type: 'summon', player: 'p1', cardId: h, payment: res.slice(0, 5), placement: res.slice(5, 6), exhaustForReduction: m } as never));
    expect(x.players.p1.field).toContain(h);
    expect(x.players.p1.field).not.toContain(m);
  });
  it('Q4519: ฟินเวล [รวมร่าง] Lv3 แอทแท็คสเต็ปของเรา สปิริตเผ่า [อาวุธ] คอสต์ตั้งแต่ 5 ที่ไม่ได้รวมร่าง ได้รับเอฟเฟกต์ "[รวมร่าง] เมื่อสปิริตนี้โจมตี" ของเบรฟของฟินเวล', () => {
    const run = (lv3: boolean) => {
      const s = setup();
      const f = put(s, 'p1', no('จอมดาบแห่งเวหา ฟินเวล'), lv3 ? 4 : 2);
      brave(s, f, SWORD_BRAVE); // [รวมร่าง] โจมตี: นำ BP ไม่เกิน 5000 กลับมือ (ผู้รวมร่างเผ่า [จอมดาบ] = BP ตั้งแต่ 10000)
      const w = put(s, 'p1', no('มหาจักรกลราชองครักษ์ ISS'), 1); // [อาวุธ] คอสต์ 9 ไม่ได้รวมร่าง
      const low = put(s, 'p2', DARIU, 1);
      put(s, 'p2', BIG, 1);
      const x = settle(attack(toAttack(s), w), [low]);
      return x.players.p2.hand.includes(low);
    };
    expect([run(true), run(false)]).toEqual([true, false]);
  });
});
