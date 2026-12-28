import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import type { Step } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src';
import { accelCostDef, accelUsable, baseCost, blockersFor, burstBlocked, currentBp, fieldCost, fieldSymbols, magicBanned, payableCost, quickAbility } from '../src/rules';

const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const DARIU = no('มุฉะดาริว'); // สีแดง คอสต์ 1 BP 3000 (Core 1/3/5) ไม่มีเอฟเฟกต์

function setup(): GameState {
  const deck = Array<string>(40).fill(DARIU);
  return createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 12, firstPlayerSkipsAttackStep: false } }).state;
}
let seq = 0;
function put(s: GameState, player: PlayerId, cardNo: string, cores: number, soul = false): string {
  const id = `t29-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `t29-core-${++seq}`;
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
  const id = `t29-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  if (zone === 'deck') s.players[player].deck.unshift(id);
  else s.players[player][zone].push(id);
  return id;
}
/** คอร์ธรรมดาในแทรชของผู้เล่น n เม็ด */
function trashCores(s: GameState, player: PlayerId, n: number): void {
  for (let i = 0; i < n; i++) {
    const id = `t29-core-${++seq}`;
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
    } else if (c.kind === 'multiSummon') {
      s = choose(s, { summons: [{ cardId: c.candidates.find((x) => prefer.includes(x)) ?? c.candidates[0]!, cores: normal(s, c.player).slice(0, 1) }] } as never);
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
  const im = `t29-im-${++seq}`;
  s.cards[im] = { id: im, cardNo: no(name), owner: s.cards[host]!.owner, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [], imagine: { [side]: host } } as never;
  s.cards[host]!.braves.push(im);
  return im;
};
const endTurn = (s: GameState) => act(act(s, { type: 'endMain', player: 'p1' }), { type: 'endAttackStep', player: 'p1' });
const passFlashes = (s: GameState) => {
  for (let i = 0; i < 6 && s.battle?.flash && !s.choice; i++) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
  return s;
};
const accel = (s: GameState, id: string, player: PlayerId = 'p1') => {
  const def = db.get(s.cards[id]!.cardNo);
  const n = payableCost(s, db, player, accelCostDef(def));
  return act(s, { type: 'accel', player, cardId: id, payment: normal(s, player).slice(0, n) });
};
const shown = (s: GameState, id: string) => (s.shownCards ?? []).includes(id);

const TIGA = no('สิบสองจักรพรรดิเทพแห่งปีขาล ริโวล-ทีก้า');
const RINGTAIL = no('สมิงลำดับที่สาม ริงเทล');
const BROS = no('สมิงปีขาลลำดับที่เจ็ด บรอส-ทีก้า');
const SUPER = no('สุดยอด-เทพมารอัคคี');
const BLAST = no('เทพมารระเบิด');
const SAGITTO = no('เทพอัศวินมังกรแสง ซาจิตโต้-อพอลโลดราก้อน (REVIVAL)');
const SETTO = no('มังกรยุทธ์จักรพรรดิดาบ เซ็ตโต-ดราก้อน');
const BIG = no('บิ๊ก-เดอะ-ไทเกอร์');
const EXPALD = no('จักรพรรดิขาวลำดับที่เจ็ด เอ็กซ์พัลด์');
const RIVOL_DRAW = no('ริโวลดรอว์');
const EVIL = no('อีวิลเฟลม');
const ALTAR = no('แท่นบูชาแห่งดวงดาว');
const RINGTAIL_BP = 2000;

describe('BS29 แดง', () => {
  it('แท่นบูชาแห่งดวงดาว: อัญเชิญเบรฟเผ่า [วิญญาณดวงดาว] ในรูปแบบสปิริต ≠ สปิริตถูกอัญเชิญ = ไม่ทำงาน (ルールマニュアル ブレイヴ · ผู้เล่นรายงาน 86.9.1)', () => {
    let s = setup();
    put(s, 'p1', no('แท่นบูชาแห่งดวงดาว'), 1);
    put(s, 'p2', DARIU, 1);
    const ph = card(s, 'p1', no('มังกรปืนใหญ่วิหคเพลิง ฟีนิกซ์-แคนนอน (REVIVAL)'), 'hand');
    s = summon(s, ph);
    expect(s.players.p1.field).toContain(ph);
    const altar = s.log.some((e) => e.type === 'abilityTriggered' && db.get(s.cards[(e as { cardId: string }).cardId]!.cardNo).name === 'แท่นบูชาแห่งดวงดาว');
    expect(altar).toBe(false);
  });
  it('แท่นบูชาแห่งดวงดาว Lv2: BP+ ตอนรวมร่างของคู่แข่งเป็น 0 · Ultra Shield แดง (เอ็นเตอร์ไพรซ์) ไม่รับผล', () => {
    const s = setup();
    put(s, 'p1', no('แท่นบูชาแห่งดวงดาว'), 1);
    const plain = put(s, 'p2', no('นักรบเครื่องกล ไซอุน'), 1);
    const ent = put(s, 'p2', no('เรือรบมังกรติดเกราะ เอ็นเตอร์ไพรซ์'), 1);
    const im = imagineOn(s, ent, 'right', 'เซเบอร์ชาร์ค');
    s.cards[im]!.imagine = { right: ent, left: plain };
    s.cards[plain]!.braves.push(im);
    expect(currentBp(s, db, plain)).toBe(6000); // 3000 + เครื่องกล 3000 · ไม่ได้ +6000
    expect(currentBp(s, db, ent)).toBe(16000); // 10000 + 6000 (Shield กัน)
  });
  it('ทุกการ์ดของชุด BS29 มีสคริปต์ครบทุกบรรทัด (24 ใบสีแดง)', () => {
    const cards = db.all().filter((c) => c.set === 'BS29');
    expect(cards.filter((c) => c.colors.includes('red') && c.cardNo.startsWith('BS38')).length).toBe(24);
    for (const c of cards) expect(c.abilities.length, c.name).toBeGreaterThan(0);
  });

  it('ริงเทล: เปิดด้วย Bombardment ของริโวล-ทีก้า = อัญเชิญไม่จ่ายคอสต์ได้ (จากเด็ค = ทำลาย ≤10000 แทน) · ใบที่เหลือขึ้นมือ', () => {
    let s = setup();
    const tiga = put(s, 'p1', TIGA, 3);
    seal(s, 'p1');
    const big = put(s, 'p2', BIG, 1); // BP 10000
    const rt = card(s, 'p1', RINGTAIL, 'deck');
    const other = card(s, 'p1', DARIU, 'deck');
    s.players.p1.deck = [rt, other, ...s.players.p1.deck.filter((x) => x !== rt && x !== other)];
    const life = s.players.p2.life.length;
    s = attack(s, tiga);
    s = resolve(s, [], 'Bombard');
    // ริงเทลเป็นสิบมงกุฎ = ไลฟ์คู่แข่ง 1 เม็ด แล้วถามอัญเชิญ
    expect(s.players.p2.life.length).toBe(life - 1);
    expect(s.players.p1.field).toContain(rt);
    expect(s.players.p1.hand).toContain(other);
    expect(s.players.p2.field).not.toContain(big);
  });

  it('ริงเทล: อัญเชิญจากมือ = ทำลายได้แค่ BP ≤3000', () => {
    let s = setup();
    const big = put(s, 'p2', BIG, 1);
    const rt = card(s, 'p1', RINGTAIL, 'hand');
    s = resolve(summon(s, rt), [big]);
    expect(s.players.p2.field).toContain(big);
    expect(currentBp(s, db, rt)).toBe(RINGTAIL_BP);
  });

  it('สุดยอด-เทพมารอัคคี Double Drive: ผู้รวมร่าง [จักรพรรดิเทพ] ทั้งสองฝั่ง = จบการต่อสู้แล้วโจมตีต่อได้แม้เสื่อมสภาพ (ตัวละครั้งเดียวต่อเทิร์น)', () => {
    let s = setup();
    const a = put(s, 'p1', SAGITTO, 1);
    const b = put(s, 'p1', SAGITTO, 1);
    const im = imagineOn(s, a, 'right', 'สุดยอด-เทพมารอัคคี');
    s.cards[im]!.imagine = { right: a, left: b };
    s.cards[b]!.braves.push(im);
    const bp = currentBp(s, db, a);
    s = attack(s, a);
    s = resolve(s);
    expect(currentBp(s, db, a)).toBe(bp + 5000);
    s = finishBattle(s);
    expect(s.cards[a]!.state).toBe('exhausted');
    expect(s.attackAgain?.cardId).toBe(a);
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: a });
    expect(s.battle?.attackerId).toBe(a);
    s = finishBattle(resolve(s));
    // การโจมตีที่ได้จาก Double Drive จบแล้ว = ไม่ได้สิทธิ์ซ้ำ (ตัวละครั้งเดียวต่อเทิร์น "もう1回だけ" · เจ้าของโปรเจกต์กำหนด 86.8.12)
    expect(s.attackAgain).toBeUndefined();
    expect(() => act(s, { type: 'declareAttack', player: 'p1', attackerId: a })).toThrow();
    // ผู้รวมร่างอีกตัว (ฟื้นสภาพอยู่) ยังโจมตีแล้วได้ Double Drive ของตัวเองอีกครั้ง
    for (let i = 0; i < 5; i++) {
      const c = `t29-life-${i}`;
      s.cores[c] = { id: c, owner: 'p2', isSoul: false };
      s.players.p2.life.push(c);
    }
    s = finishBattle(resolve(act(s, { type: 'declareAttack', player: 'p1', attackerId: b })));
    expect(s.attackAgain?.cardId).toBe(b);
  });

  it('สุดยอด-เทพมารอัคคี Double Drive: ผู้รวมร่างอีกฝั่งออกจากสนามระหว่างการต่อสู้ = จบการต่อสู้แล้วไม่ได้โจมตีต่อ (ตรวจตอนจบการต่อสู้ · ผู้เล่นแจ้ง 86.8.11)', () => {
    let s = setup();
    const a = put(s, 'p1', SAGITTO, 1);
    const b = put(s, 'p1', SAGITTO, 1);
    const im = imagineOn(s, a, 'right', 'สุดยอด-เทพมารอัคคี');
    s.cards[im]!.imagine = { right: a, left: b };
    s.cards[b]!.braves.push(im);
    s = resolve(attack(s, a));
    // ผู้รวมร่างฝั่งซ้ายออกจากสนามระหว่างการต่อสู้ (เช่น ถูกเบิร์สของคู่แข่งทำลาย): สถานะหลังออก = อิมาจินเหลือฝั่งขวา
    s.players.p1.field = s.players.p1.field.filter((x) => x !== b);
    s.players.p1.trashCards.push(b);
    s.cards[b]!.braves = [];
    s.cards[im]!.imagine = { right: a };
    s = finishBattle(s);
    expect(s.attackAgain).toBeUndefined();
  });

  it('สุดยอด-เทพมารอัคคี: ไม่ครบสองฝั่ง = ไม่ได้โจมตีต่อ', () => {
    let s = setup();
    const a = put(s, 'p1', SAGITTO, 1);
    imagineOn(s, a, 'right', 'สุดยอด-เทพมารอัคคี');
    s = finishBattle(resolve(attack(s, a)));
    expect(s.attackAgain).toBeUndefined();
    expect(() => act(s, { type: 'declareAttack', player: 'p1', attackerId: a })).toThrow();
  });

  it('เทพมารระเบิด Double Drive: ทำลาย ≤5000 + จั่ว 1 + คอร์จากวอยด์', () => {
    let s = setup();
    const a = put(s, 'p1', SAGITTO, 1);
    const b = put(s, 'p1', SAGITTO, 1);
    const im = imagineOn(s, a, 'right', 'เทพมารระเบิด');
    s.cards[im]!.imagine = { right: a, left: b };
    s.cards[b]!.braves.push(im);
    const victim = put(s, 'p2', DARIU, 1);
    const hand = s.players.p1.hand.length;
    const cores = s.cards[a]!.cores.length;
    s = resolve(attack(s, a), [victim]);
    expect(s.players.p2.field).not.toContain(victim);
    expect(s.players.p1.hand.length).toBe(hand + 1);
    expect(s.cards[a]!.cores.length).toBe(cores + 1);
  });

  it('ซาจิตโต้ REVIVAL: รวมร่างอิมาจินได้ขวาและซ้ายอย่างละ 1 ใบ (ฝั่งซ้ำไม่ได้)', () => {
    let s = setup();
    const a = put(s, 'p1', SAGITTO, 1);
    const i1 = card(s, 'p1', SUPER, 'hand');
    const i2 = card(s, 'p1', BLAST, 'hand');
    s = summon(s, i1);
    s = resolve(s);
    s = act(s, { type: 'brave', player: 'p1', braveId: i1, hostId: a, side: 'right' } as never);
    expect(s.cards[a]!.braves).toContain(i1);
    s = act(s, { type: 'summon', player: 'p1', cardId: i2, payment: normal(s).slice(0, costOf(s, i2)), placement: normal(s).slice(costOf(s, i2), costOf(s, i2) + 1) });
    s = resolve(s);
    expect(() => act(s, { type: 'brave', player: 'p1', braveId: i2, hostId: a, side: 'right' } as never)).toThrow();
    s = act(s, { type: 'brave', player: 'p1', braveId: i2, hostId: a, side: 'left' } as never);
    expect(s.cards[a]!.braves).toEqual([i1, i2]);
    expect(s.cards[i1]!.imagine?.right).toBe(a);
    expect(s.cards[i2]!.imagine?.left).toBe(a);
    // เบรฟเกินจำนวน (checkExcessBraves) ต้องไม่แยกออก
    s = finishBattle(resolve(attack(s, a)));
    expect(s.cards[a]!.braves).toEqual([i1, i2]);
  });

  it('เซ็ตโต: เบิร์สทำลายไม่ได้ = ไลฟ์คู่แข่ง 1 เม็ด แล้วอัญเชิญตัวเอง', () => {
    let s = setup();
    const st = card(s, 'p1', SETTO, 'hand');
    s.players.p1.hand = s.players.p1.hand.filter((x) => x !== st);
    s.players.p1.burst = st;
    const life = s.players.p2.life.length;
    queue(s, 'p1', st, [{ do: 'openBurstForTest' } as never]);
    s.queue = [];
    s.queue.push({ controller: 'p1', sourceId: st, steps: (db.get(SETTO).abilities.find((a) => a.kind === 'burst') as { steps: Step[] }).steps, paidWithSoul: false, trashWhenDone: true, isBurst: true } as never);
    s.players.p1.burst = null as never;
    s = resolve(run(s));
    expect(s.players.p2.life.length).toBe(life - 1);
  });

  it('บิ๊ก-เดอะ-ไทเกอร์: ทำลายตัวที่ BP ไม่เกิน BP ของตัวเอง', () => {
    let s = setup();
    const big = put(s, 'p1', BIG, 1);
    const v = put(s, 'p2', BIG, 1);
    s = resolve(attack(s, big), [v]);
    expect(s.players.p2.field).not.toContain(v);
  });

  it('เอ็กซ์พัลด์ Accel: มีจักรพรรดิเทพ = อัญเชิญไม่จ่ายคอสต์แทนการวางนอกมือได้', () => {
    let s = setup();
    put(s, 'p1', SAGITTO, 1);
    const v = put(s, 'p2', BIG, 1); // เจ็ม 2
    const x = card(s, 'p1', EXPALD, 'hand');
    s = resolve(accel(s, x), [v], 'อัญเชิญ');
    expect(s.players.p2.field).not.toContain(v);
    expect(s.players.p1.field).toContain(x);
  });

  it('ริโวลดรอว์: จั่ว 2 ใบจากใต้สุดเด็ค', () => {
    let s = setup();
    const m = card(s, 'p1', RIVOL_DRAW, 'hand');
    const bottom = s.players.p1.deck.slice(-2);
    s = act(s, { type: 'useMagic', player: 'p1', cardId: m, timing: 'main', payment: normal(s).slice(0, payableCost(s, db, 'p1', db.get(RIVOL_DRAW))) } as never);
    s = option(s, 'จั่วการ์ด 2 ใบจากใต้');
    for (const id of bottom) expect(s.players.p1.hand).toContain(id);
  });

  it('อีวิลเฟลม แฟลช: ไม่มีสปิริตของเรา = BP รวม 10000', () => {
    let s = setup();
    const v = put(s, 'p2', BIG, 1);
    const m = card(s, 'p1', EVIL, 'hand');
    s = act(s, { type: 'useMagic', player: 'p1', cardId: m, timing: 'flash', payment: normal(s).slice(0, payableCost(s, db, 'p1', db.get(EVIL))) } as never);
    s = resolve(s, [v]);
    expect(s.players.p2.field).not.toContain(v);
  });

  it('แท่นบูชาแห่งดวงดาว Lv2: BP+ ตอนรวมร่างของคู่แข่ง = 0', () => {
    let s = setup();
    put(s, 'p1', ALTAR, 1);
    const host = put(s, 'p2', SAGITTO, 1);
    const im = imagineOn(s, host, 'right', 'สุดยอด-เทพมารอัคคี');
    expect(s.cards[im]).toBeTruthy();
    expect(currentBp(s, db, host)).toBe(12000);
  });
});

const REACTIVE = no('รีแอคทีฟแบริเออร์');
const DELTA = no('เดลต้าแบริเออร์');
const DREAM = no('ดรีมรีเวนจ์');
const KIGNA = no('คิกนา-สวอน Mk-II');
const IGUA = no('อิกัว-บักกี้');
const GOODLUCK = no('No.18 กู๊ดลัคเวลล์');
const GUARD_UL = no('เรือรบสมิงลำดับที่แปด การ์ด-อูล');
const STARTLE = no('สตาร์เทิล');
const useMagic = (s: GameState, id: string, timing: 'main' | 'flash', player: PlayerId = 'p1') =>
  act(s, { type: 'useMagic', player, cardId: id, timing, payment: normal(s, player).slice(0, payableCost(s, db, player, db.get(s.cards[id]!.cardNo))) } as never);

describe('BS29 ขาว', () => {
  it('ทุกการ์ดสีขาวมีสคริปต์ (23 ใบ)', () => {
    const cards = db.all().filter((c) => c.set === 'BS29' && c.colors.includes('white') && c.cardNo.startsWith('BS38'));
    expect(cards.length).toBe(23);
  });

  it('รีแอคทีฟแบริเออร์: ไลฟ์จะลด 3 โดยเอฟเฟกต์ของคู่แข่ง → ทิ้งจากมือ = ลดเพียง 1', () => {
    let s = setup();
    const src = put(s, 'p1', DARIU, 1);
    const rb = card(s, 'p2', REACTIVE, 'hand');
    const life = s.players.p2.life.length;
    queue(s, 'p1', src, [{ do: 'opponentLifeToReserve', count: 3 }]);
    s = run(s);
    s = option(s, 'ทิ้ง รีแอคทีฟแบริเออร์');
    // ไม่จ่ายคอสต์ใช้ Flash
    expect(s.choice?.kind).toBe('payCost');
    s = choose(s, null);
    s = resolve(s);
    expect(s.players.p2.trashCards).toContain(rb);
    expect(s.players.p2.life.length).toBe(life - 1);
  });

  for (const use of [true, false])
    it(`รีแอคทีฟแบริเออร์ 2 ใบ: True - Consecutive Blade ทำลาย 2 ตัวพร้อมกัน = ไลฟ์ลดครั้งเดียว 2 เม็ด ถามครั้งเดียว (${use ? 'ทิ้ง = ลด 1' : 'ไม่ทิ้ง = ลด 2'})`, () => {
      let s = setup();
      const burning = put(s, 'p1', no('จักรพรรดิมังกรเซ็นโงคุ เบิร์นนิ่ง-โซลดราก้อน'), 5, true);
      const foes = [put(s, 'p2', DARIU, 1), put(s, 'p2', DARIU, 1)];
      const rbs = [card(s, 'p2', REACTIVE, 'hand'), card(s, 'p2', REACTIVE, 'hand')];
      const life = s.players.p2.life.length;
      s = act(s, { type: 'endMain', player: 'p1' });
      s = act(s, { type: 'declareAttack', player: 'p1', attackerId: burning });
      s = option(s, 'ส่ง Soul Core');
      let asked = 0;
      for (let i = 0; i < 40 && s.battle; i++) {
        const c = s.choice;
        if (!c) {
          s = act(s, { type: 'passFlash', player: s.battle.flash!.priority });
        } else if (c.kind === 'option' && c.options.some((o) => (typeof o === 'string' ? o : (o as { label: string }).label).includes('ทิ้ง รีแอคทีฟแบริเออร์'))) {
          asked++;
          s = option(s, use ? 'ทิ้ง รีแอคทีฟแบริเออร์' : 'ไม่ใช้');
        } else if (c.kind === 'multiCard') s = choose(s, { cards: foes });
        else if (c.kind === 'card') s = choose(s, c.candidates[0]!);
        else s = choose(s, null);
      }
      expect(s.players.p2.trashCards).toEqual(expect.arrayContaining(foes));
      expect(asked).toBe(1);
      expect(s.players.p2.life.length).toBe(life - (use ? 1 : 2));
      expect(s.players.p2.hand.filter((id) => rbs.includes(id)).length).toBe(use ? 1 : 2);
    });

  it('เดลต้าแบริเออร์: ในเทิร์นนี้ไลฟ์ไม่กลายเป็น 0 จากเอฟเฟกต์ของคู่แข่ง', () => {
    let s = setup();
    const m = card(s, 'p2', DELTA, 'hand');
    const src = put(s, 'p1', DARIU, 1);
    queue(s, 'p2', m, [{ do: 'lifeFloorThisTurn', attackMinCost: 4 }]);
    s = run(s);
    queue(s, 'p1', src, [{ do: 'opponentLifeToReserve', count: 9 }]);
    s = resolve(run(s));
    expect(s.players.p2.life.length).toBe(1);
    expect(s.winner).toBeFalsy();
  });

  it('ดรีมรีเวนจ์: สปิริตที่ฟื้นสภาพชนะการเทียบ BP (ทำลายเฉพาะคู่แข่ง) = นำสปิริต/อัลติเมทคู่แข่ง 2 ตัวกลับขึ้นมือ', () => {
    let s = setup();
    const big = put(s, 'p1', SAGITTO, 1);
    s.cards[big]!.state = 'exhausted';
    const m = card(s, 'p1', DREAM, 'hand');
    const blocker = put(s, 'p2', DARIU, 1);
    const v1 = put(s, 'p2', DARIU, 1);
    const v2 = put(s, 'p2', DARIU, 1);
    s = resolve(useMagic(s, m, 'flash'), [big]);
    expect(s.cards[big]!.state).toBe('refresh');
    s = attack(s, big);
    s = resolve(s);
    s = passFlashes(s);
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: blocker });
    s = finishBattle(resolve(passFlashes(s), [v1, v2]));
    s = resolve(s, [v1, v2]);
    expect(s.players.p2.hand).toContain(v1);
    expect(s.players.p2.hand).toContain(v2);
  });

  it('คิกนา-สวอน Mk-II นอกมือ: เด็คถูกทิ้งด้วยเอฟเฟกต์ไม่เกิน 3 ใบต่อเทิร์น', () => {
    let s = setup();
    const k = card(s, 'p2', KIGNA, 'hand');
    s.shownCards = [k];
    const src = put(s, 'p1', DARIU, 1);
    queue(s, 'p1', src, [{ do: 'millSelf', count: 5 }]);
    s = run(s);
    expect(s.players.p1.trashCards.length).toBe(3);
  });

  it('อิกัว-บักกี้: ระหว่าง Seal การ์ดในเด็คก็มีเผ่า [สิบมงกุฎ] (นับใน Bombardment ของริโวล-ทีก้า)', () => {
    let s = setup();
    const tiga = put(s, 'p1', TIGA, 3);
    seal(s, 'p1');
    const ig = card(s, 'p1', IGUA, 'deck');
    s.players.p1.deck = [ig, ...s.players.p1.deck.filter((x) => x !== ig)];
    const life = s.players.p2.life.length;
    s = resolve(attack(s, tiga), [], 'Bombard');
    expect(s.players.p2.life.length).toBe(life - 1);
  });

  it('No.18 กู๊ดลัคเวลล์ Lv2: มีโซลคอร์บนเน็กซัส เซ็ทเบิร์สในเมนสเต็ป = คอร์จากวอยด์', () => {
    let s = setup();
    const n = put(s, 'p1', GOODLUCK, 1, true);
    const b = card(s, 'p1', SETTO, 'hand');
    const cores = s.cards[n]!.cores.length;
    s = resolve(act(s, { type: 'setBurst', player: 'p1', cardId: b }));
    expect(s.cards[n]!.cores.length).toBe(cores + 1);
  });

  it('การ์ด-อูล Lv2: แอทแท็คสเต็ปของคู่แข่ง ป้องกันได้โดยไม่เสื่อมสภาพ', () => {
    let s = setup();
    const g = put(s, 'p2', GUARD_UL, 2);
    const atk = put(s, 'p1', DARIU, 1);
    s = passFlashes(resolve(attack(s, atk)));
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: g });
    expect(s.cards[g]!.state).toBe('refresh');
  });

  it('สตาร์เทิล Lv2: ขณะมีอัลติเมทของเรา BP+5000', () => {
    const s = setup();
    const st = put(s, 'p1', STARTLE, 2);
    expect(currentBp(s, db, st)).toBe(3000);
    put(s, 'p1', no('สวรรค์เหล็กกล้าสูงสุด บัฟฟาแคนนอน'), 1);
    expect(currentBp(s, db, st)).toBe(8000);
  });
});

import { canAttackWith, canBlockExhausted, cardLevel, millBoostFor } from '../src/rules';

const TSUCHI = no('ซึจิบุตะ-เกียร์');
const ASHIKA = no('อาชิกะโมชิกะ');
const CHOCHIN = no('โจจินลิซาร์ด');
const CARNAGE = no('สัตว์ดีเดือดลำดับที่แปด คาร์เนจ-เรดโบร์');
const SKID = no('นักรบทะเลนรก สคิดเมน');
const VIRU = no('ขุนพลสวรรค์ วิรูปักษ์');
const DRILL = no('สัตว์ดีเดือดลำดับที่สี่ ดริลไซแครชเชอร์');
const GENERAL = no('แม่ทัพทะเลนรก สคิดเมน-เจเนอรัล');
const DASH = no('สัตว์ดีเดือดทองคำ แดช-ยามันชี');
const ADMIRAL = no('ผู้บัญชาการทะเลนรก สคิดเมน-แอดมิรัล');
const ISLAND = no('No.36 เวอร์ทูสไอแลนด์');
const HYDRO = no('ไฮโดรลิกเวฟ');
const SCROLL = no('สโครลดรอว์');
const KAIMA = no('เทพมารทะเล');
const CEPHEUS = no('ราชาสัตว์ดำ เคเฟอุส');
const SERPENT = no('สัตว์ทะเลดาว ซี-เซอร์เพนดาร์');
const KEEL = no('เรือรบโบราณที่ยังไม่สมบูรณ์ : กระดูกงู');
const STERN = no('เรือรบโบราณที่ยังไม่สมบูรณ์ : ท้ายเรือ');
const MERCURY = no('เมอร์คิวรีก็อบเล็ต');
const ERIDANUS = no('เอริดานัสฟลัด');
const SCOR = no('อัศวินเทพพิจิก สกอร์-สเปียร์ (REVIVAL)');
const ILL = no('สี่ขุนนางมารแห่งทะเลนรก อิล-อิมาโจ');
const ULT = no('อัลติเมท แกรน-โวเดน');
const SPINO = no('สปิโนสเลกเกอร์'); // การ์ดสปิริตที่มี Accel
const SHELL_SPIRIT = db.all().find((c) => c.type === 'spirit' && c.family.includes('มนุษย์แมลง') && c.cost <= 4)!.cardNo;
const COST5 = db.all().find((c) => c.type === 'spirit' && c.cost === 5 && c.abilities.length === 0)!.cardNo;
const destroy = (filter: NonNullable<Extract<Step, { do: 'destroyChosenOpponent' }>['filter']>): Step => ({ do: 'destroyChosenOpponent', filter });
const outside = (s: GameState, player: PlayerId, cardNo: string) => {
  const id = card(s, player, cardNo, 'hand');
  s.shownCards = [...(s.shownCards ?? []), id];
  return id;
};

describe('BS29 ฟ้า', () => {
  it('การ์ดสีฟ้า 23 ใบ', () => {
    expect(db.all().filter((c) => c.set === 'BS29' && c.colors.includes('blue') && c.cardNo.startsWith('BS38')).length).toBe(23);
  });

  it('ซึจิบุตะ-เกียร์: แอทแท็คสเต็ปของเรา เอฟเฟกต์ทิ้งเด็คคู่แข่ง +1 (เมนสเต็ปไม่เพิ่ม)', () => {
    const s = setup();
    put(s, 'p1', TSUCHI, 1);
    expect(millBoostFor(s, db, 'p1').amount).toBe(0);
    s.phase = 'attack';
    expect(millBoostFor(s, db, 'p1').amount).toBe(1);
  });

  it('อาชิกะโมชิกะ: อัญเชิญขณะเซ็ทเบิร์สอยู่ = คอร์วอยด์ 1 · ไม่มีเบิร์ส = ไม่ได้', () => {
    let s = setup();
    const a = card(s, 'p1', ASHIKA, 'hand');
    s.players.p1.burst = card(s, 'p1', DARIU, 'hand');
    s.players.p1.hand.pop();
    s = resolve(summon(s, a));
    expect(s.cards[a]!.cores).toHaveLength(2);
    let t = setup();
    const b = card(t, 'p1', ASHIKA, 'hand');
    t = resolve(summon(t, b));
    expect(t.cards[b]!.cores).toHaveLength(1);
  });

  it('คาร์เนจ-เรดโบร์: เอฟเฟกต์ของสปิริตสีฟ้า [สิบมงกุฎ] ของเราที่เล็งสปิริต เล็งอัลติเมทของคู่แข่งได้ด้วย', () => {
    let s = setup();
    put(s, 'p1', CARNAGE, 1);
    const drill = put(s, 'p1', DRILL, 1);
    const ult = put(s, 'p2', ULT, 1);
    put(s, 'p2', DARIU, 1);
    queue(s, 'p1', drill, [destroy({ types: ['spirit', 'brave'] })]);
    s = run(s);
    expect(s.choice?.kind).toBe('card');
    expect((s.choice as { candidates: string[] }).candidates).toContain(ult);
    // ไม่มีคาร์เนจ = เล็งอัลติเมทไม่ได้
    let t = setup();
    const d2 = put(t, 'p1', DRILL, 1);
    const u2 = put(t, 'p2', ULT, 1);
    put(t, 'p2', DARIU, 1);
    queue(t, 'p1', d2, [destroy({ types: ['spirit', 'brave'] })]);
    t = run(t);
    const c = t.choice as { candidates?: string[] } | null;
    expect(c?.candidates ?? []).not.toContain(u2);
  });

  it('สคิดเมน: ถูกทำลายโดยคู่แข่งขณะเซ็ทเบิร์สอยู่ = คงอยู่ในรูปแบบเสื่อมสภาพได้', () => {
    let s = setup();
    const sk = put(s, 'p1', SKID, 1);
    s.players.p1.burst = card(s, 'p1', DARIU, 'hand');
    s.players.p1.hand.pop();
    const src = put(s, 'p2', DARIU, 1);
    queue(s, 'p2', src, [destroy({ types: ['spirit'] })]);
    s = option(choose(run(s), sk), 'สปิริตนี้คงอยู่');
    expect(s.players.p1.field).toContain(sk);
    expect(s.cards[sk]!.state).toBe('exhausted');
  });

  it('วิรูปักษ์: เปิด 3 ใบ การ์ดสปิริตที่มี Accel ไปวางนอกมือ ที่เหลือทิ้ง · Lv2 โจมตี: ทำลายคอสต์ ≤ จำนวนนั้น', () => {
    let s = setup();
    const a1 = card(s, 'p1', SPINO, 'deck');
    const a2 = card(s, 'p1', SPINO, 'deck');
    const v = card(s, 'p1', VIRU, 'hand');
    const trash = s.players.p1.trashCards.length;
    s = resolve(summon(s, v, 3));
    expect(shown(s, a1) && shown(s, a2)).toBe(true);
    expect(s.players.p1.trashCards.length).toBe(trash + 1);
    const c2 = put(s, 'p2', db.all().find((c) => c.type === 'spirit' && c.cost === 2 && c.abilities.length === 0)!.cardNo, 1);
    const c5 = put(s, 'p2', COST5, 1);
    s = resolve(attack(s, v), [c5, c2]);
    expect(s.players.p2.field).not.toContain(c2);
    expect(s.players.p2.field).toContain(c5);
  });

  it('ดริลไซแครชเชอร์: โจมตี ทำลายคอสต์ต่ำสุด แล้วทิ้งเด็คคู่แข่งเท่าคอสต์นั้น', () => {
    let s = setup();
    const d = put(s, 'p1', DRILL, 1);
    const low = put(s, 'p2', DARIU, 1); // คอสต์ 1
    const hi = put(s, 'p2', COST5, 1);
    const deck = s.players.p2.deck.length;
    s = resolve(attack(s, d));
    expect(s.players.p2.field).not.toContain(low);
    expect(s.players.p2.field).toContain(hi);
    expect(s.players.p2.deck.length).toBe(deck - 1);
  });

  it('สคิดเมน-เจเนอรัล (เบิร์ส): ทิ้งเด็คคู่แข่งเท่าคอสต์ผู้โจมตี เจออัลติเมท = ทำลาย 1 ตัว แล้วอัญเชิญตัวเอง', () => {
    let s = setup();
    const atk = put(s, 'p1', COST5, 3);
    const other = put(s, 'p1', DARIU, 1);
    card(s, 'p1', ULT, 'deck');
    const g = card(s, 'p2', GENERAL, 'hand');
    s.players.p2.hand.pop();
    s.players.p2.burst = g;
    s = passFlashes(attack(s, atk));
    s = act(s, { type: 'noBlock', player: 'p2' });
    s = option(s, 'เปิด');
    s = resolve(s, [other]);
    expect(s.players.p1.trashCards.length).toBeGreaterThanOrEqual(5);
    expect(s.players.p1.field.filter((x) => x === atk || x === other)).toHaveLength(1);
    expect(s.players.p2.field).toContain(g);
  });

  it('แดช-ยามันชี: U Trigger ฮิต = ในเทิร์นนี้ [จักรพรรดิเทพ]/[ครามดีเดือด] ของเรา (รวมอัลติเมท) เป็น Lv สูงสุด', () => {
    let s = setup();
    const dash = put(s, 'p1', DASH, 1);
    const drill = put(s, 'p1', DRILL, 1);
    const plain = put(s, 'p1', DARIU, 1);
    queue(s, 'p1', dash, [{ do: 'maxLevelThisTurn', target: 'allies', filter: { types: ['spirit', 'ultimate', 'brave'], anyOf: [{ family: 'จักรพรรดิเทพ' }, { family: 'ครามดีเดือด' }] } }]);
    s = run(s);
    expect(cardLevel(s, db, drill)).toBe(3);
    expect(cardLevel(s, db, dash)).toBe(5);
    expect(cardLevel(s, db, plain)).toBe(1);
  });

  it('สคิดเมน-แอดมิรัล Lv4: การ์ดที่มีคำว่า "ทะเลนรก" ของเราถูกทำลายโดยเอฟเฟกต์ของคู่แข่ง = คงอยู่ได้', () => {
    let s = setup();
    put(s, 'p1', ADMIRAL, 3);
    const sk = put(s, 'p1', SKID, 1);
    const src = put(s, 'p2', DARIU, 1);
    queue(s, 'p2', src, [destroy({ types: ['spirit'] })]);
    s = run(s);
    s = choose(s, sk);
    s = option(s, 'นักรบทะเลนรก สคิดเมน คงอยู่');
    expect(s.players.p1.field).toContain(sk);
  });

  it('เวอร์ทูสไอแลนด์: การ์ดในมือเราถูกทิ้งโดยเอฟเฟกต์ = คอร์วอยด์ 1 บนเน็กซัส (เทิร์นละ 1) · Lv2 มีโซลคอร์ แอทแท็คสเต็ป = Lv สูงสุด', () => {
    let s = setup();
    const isl = put(s, 'p1', ISLAND, 0);
    const src = put(s, 'p1', DARIU, 1);
    queue(s, 'p1', src, [{ do: 'discard', count: 1 }]);
    s = resolve(run(s));
    expect(s.cards[isl]!.cores).toHaveLength(1);
    queue(s, 'p1', src, [{ do: 'discard', count: 1 }]);
    s = resolve(run(s));
    expect(s.cards[isl]!.cores).toHaveLength(1);
    // Lv2 + โซลคอร์
    let t = setup();
    put(t, 'p1', ISLAND, 3, true);
    const d = put(t, 'p1', DARIU, 1);
    expect(cardLevel(t, db, d)).toBe(1);
    t.phase = 'attack';
    expect(cardLevel(t, db, d)).toBe(3);
  });

  it('อิล-อิมาโจ Lv4 Soul Drive: สั่งใช้เบิร์สในมือโดยไม่สนเงื่อนไข · ไฮโดรลิกเวฟจากมือ = ทิ้งน้อยลง 1 ใบ', () => {
    let s = setup();
    const ill = put(s, 'p1', ILL, 3, true);
    const h = card(s, 'p1', HYDRO, 'hand');
    const hand = s.players.p1.hand.length;
    s = attack(s, ill);
    s = option(s, 'Soul Drive');
    expect(s.choice?.kind).toBe('multiCard');
    s = choose(s, { cards: [h] });
    s = resolve(s); // ทิ้ง 1 ใบ + ไม่จ่ายคอสต์แฟลช
    // มือ: -1 (ไฮโดรลิกเวฟ) +3 จั่ว -1 ทิ้ง
    expect(s.players.p1.hand.length).toBe(hand - 1 + 3 - 1);
    expect(s.players.p1.hand).not.toContain(h);
  });

  it('สโครลดรอว์: ต่อการ์ดสปิริตที่มี Accel นอกมือ คอสต์ -1 · แฟลช ทำลายคอสต์ ≤6 แล้วจั่ว 2 ทิ้ง 2 ได้', () => {
    let s = setup();
    const sc = card(s, 'p1', SCROLL, 'hand');
    const base = costOf(s, sc);
    outside(s, 'p1', SPINO);
    outside(s, 'p1', SPINO);
    expect(costOf(s, sc)).toBe(base - 2);
    const foe = put(s, 'p2', DARIU, 1);
    const hand = s.players.p1.hand.length;
    s = act(s, { type: 'useMagic', player: 'p1', cardId: sc, timing: 'flash', payment: normal(s).slice(0, costOf(s, sc)) });
    s = resolve(s, [foe], 'จั่วการ์ด 2 ใบ');
    expect(s.players.p2.field).not.toContain(foe);
    expect(s.players.p1.hand.length).toBe(hand - 1 + 2 - 2);
  });

  it('เทพมารทะเล: อัญเชิญแล้วอัญเชิญสปิริต [ร่างประกอบ] และ [มนุษย์แมลง] ในมืออย่างละ 1 ใบไม่จ่ายคอสต์', () => {
    let s = setup();
    const f1 = card(s, 'p1', ASHIKA, 'hand');
    const f2 = card(s, 'p1', SHELL_SPIRIT, 'hand');
    const k = card(s, 'p1', KAIMA, 'hand');
    s = resolve(summon(s, k), [f1, f2]);
    expect(s.players.p1.field).toEqual(expect.arrayContaining([f1, f2]));
  });

  it('เคเฟอุส Accel: เปิด 3 ใบ อัญเชิญเบรฟ [อิมาจิน] ทั้งหมดไม่จ่ายคอสต์', () => {
    let s = setup();
    const im = card(s, 'p1', KAIMA, 'deck');
    const c = card(s, 'p1', CEPHEUS, 'hand');
    s = resolve(accel(s, c), [im]);
    expect(s.players.p1.field).toContain(im);
    expect(shown(s, c)).toBe(true);
  });

  it('ซี-เซอร์เพนดาร์ Lv2: แอทแท็คสเต็ปของคู่แข่ง สปิริตคอสต์ ≤4 ของคู่แข่งโจมตีไม่ได้', () => {
    const s = setup();
    put(s, 'p2', SERPENT, 4);
    const low = put(s, 'p1', DARIU, 1);
    const hi = put(s, 'p1', COST5, 1);
    expect(canAttackWith(s, db, low)).toBe(false);
    expect(canAttackWith(s, db, hi)).toBe(true);
  });

  it('กระดูกงู: ป้องกันผู้โจมตีคอสต์ ≤4 ได้แม้เสื่อมสภาพ (คอสต์ 5 ไม่ได้) · Lv2 Lv +1', () => {
    const s = setup();
    put(s, 'p2', KEEL, 2);
    const d = put(s, 'p2', DRILL, 1);
    s.cards[d]!.state = 'exhausted';
    expect(cardLevel(s, db, d)).toBe(2);
    const low = put(s, 'p1', DARIU, 1);
    const hi = put(s, 'p1', COST5, 1);
    s.phase = 'attack';
    s.battle = { attackerId: low } as never;
    expect(canBlockExhausted(s, db, d)).toBe(true);
    s.battle = { attackerId: hi } as never;
    expect(canBlockExhausted(s, db, d)).toBe(false);
  });

  it('ท้ายเรือ Lv2: [เมื่อสปิริต/เบรฟนี้ถูกอัญเชิญ] ไม่ทำงาน · ระหว่าง Seal เอฟเฟกต์ของสปิริตที่ถูกทำลายไม่ทำงาน', () => {
    let s = setup();
    put(s, 'p1', STERN, 2);
    const ch = card(s, 'p1', CHOCHIN, 'hand');
    const hand = s.players.p1.hand.length;
    s = resolve(summon(s, ch));
    expect(s.players.p1.hand.length).toBe(hand - 1); // ไม่จั่ว ไม่ทิ้ง
    // Seal: สคิดเมนถูกทำลาย = เอฟเฟกต์คงอยู่ไม่ทำงาน
    let t = setup();
    put(t, 'p1', STERN, 2);
    seal(t, 'p1');
    const sk = put(t, 'p1', SKID, 1);
    t.players.p1.burst = card(t, 'p1', DARIU, 'hand');
    t.players.p1.hand.pop();
    const src = put(t, 'p2', DARIU, 1);
    queue(t, 'p2', src, [destroy({ types: ['spirit'] })]);
    t = choose(run(t), sk);
    expect(t.choice).toBeNull();
    expect(t.players.p1.field).not.toContain(sk);
  });

  it('ท้ายเรือ Lv2: [เมื่อเบรฟนี้ถูกอัญเชิญ] ก็ไม่ทำงาน (เทพมารทะเลไม่อัญเชิญจากมือ)', () => {
    let s = setup();
    put(s, 'p1', STERN, 2);
    const f1 = card(s, 'p1', ASHIKA, 'hand');
    const k = card(s, 'p1', KAIMA, 'hand');
    s = resolve(summon(s, k), [f1]);
    expect(s.players.p1.field).toContain(k);
    expect(s.players.p1.field).not.toContain(f1);
  });

  it('เมอร์คิวรีก็อบเล็ต: ทำลายคอสต์ต่ำสุด · ระหว่าง Seal ทำลายคอสต์สูงสุดแทน', () => {
    let s = setup();
    const m = card(s, 'p1', MERCURY, 'hand');
    const low = put(s, 'p2', DARIU, 1);
    const hi = put(s, 'p2', COST5, 1);
    s = resolve(useMagic(s, m, 'flash'));
    expect(s.players.p2.field).not.toContain(low);
    expect(s.players.p2.field).toContain(hi);
    let t = setup();
    const m2 = card(t, 'p1', MERCURY, 'hand');
    seal(t, 'p1');
    const low2 = put(t, 'p2', DARIU, 1);
    const hi2 = put(t, 'p2', COST5, 1);
    t = resolve(useMagic(t, m2, 'flash'));
    expect(t.players.p2.field).toContain(low2);
    expect(t.players.p2.field).not.toContain(hi2);
  });

  it('เมอร์คิวรีก็อบเล็ต: ตัวคอสต์ต่ำสุดไม่รับผล (คิชูด็อก Ultra Shield ฟ้า) = ทำลายตัวคอสต์ต่ำสุดในบรรดาที่รับผลได้ (Q&A Q205/Q6149 · ผู้เล่นแจ้ง 86.8.9)', () => {
    let s = setup();
    const m = card(s, 'p1', MERCURY, 'hand');
    const kishu = put(s, 'p2', no('สุนัขเครื่องกล คิชูด็อก'), 1); // คอสต์ 2 · Ultra Shield แดง/ม่วง/ฟ้า
    const hi = put(s, 'p2', COST5, 1);
    s = resolve(useMagic(s, m, 'flash'));
    expect(s.players.p2.field).toContain(kishu);
    expect(s.players.p2.field).not.toContain(hi);
  });

  it('สกอร์-สเปียร์ REVIVAL Lv2: สปิริต [จักรพรรดิเทพ]/[สิบมงกุฎ] ของเราโจมตี = ทำลายคอสต์ ≤ คอสต์ของตัวนั้น', () => {
    let s = setup();
    put(s, 'p1', SCOR, 4);
    const d = put(s, 'p1', DRILL, 1); // [สิบมงกุฎ] คอสต์ 6
    const foe = put(s, 'p2', COST5, 1);
    s = resolve(attack(s, d), [foe]);
    expect(s.players.p2.field).not.toContain(foe);
  });
});

const MAGNA = no('สี่ขุนนางมารแห่งดินนรก แม็กนาไมเซอร์');
const PALACE = no('No.45 พาเลสเคป');
const INFECT = no('อินเฟกชันชูต');
const MARTYR = no('มาร์เทอร์สฮาร์ต');
const DINA = no('จอมเวทดินนรก ไดนาเอียล');
const DIRGAN = no('จักรพรรดิรถศึก ดิลกัน');
const BLOODY = no('เครื่องมือมารอาบเลือด');
const RUIN = no('อสรพิษซากปรักลำดับที่สี่ รูอินอีล');
const BOLT = no('โบลต์สเนก');
const ORDA = no('อัศวินใหญ่ดินนรก ออลดา-กรานาทอส');
const STEIN = no('เทพชั่วมกรมาร ชไตน์-บอร์ก (REVIVAL)');
const PURPLE_CHEAP = db.all().find((c) => c.type === 'spirit' && c.colors.includes('purple') && c.cost <= 2 && c.abilities.length === 0)!.cardNo;

describe('BS29 ม่วง', () => {
  it('การ์ดสีม่วง 23 ใบ', () => {
    expect(db.all().filter((c) => c.set === 'BS29' && c.colors.includes('purple') && c.cardNo.startsWith('BS38')).length).toBe(23);
  });

  it('แม็กนาไมเซอร์ Triple U Trigger: ฮิต 3 ครั้ง = คอร์ 2 เม็ด×3 ลงแทรช + ไลฟ์ 1 ลงแทรช + ทิ้งมือคู่แข่ง 2 ใบ · พาเลสเคปจั่วต่อครั้งที่ฮิต', () => {
    let s = setup();
    const m = put(s, 'p1', MAGNA, 1);
    put(s, 'p1', PALACE, 0);
    const big = put(s, 'p2', DARIU, 8);
    const life = s.players.p2.life.length;
    const oppHand = s.players.p2.hand.length;
    const hand = s.players.p1.hand.length;
    s = resolve(attack(s, m), [big]);
    expect(s.cards[big]!.cores).toHaveLength(2);
    expect(s.players.p2.life).toHaveLength(life - 1);
    expect(s.players.p2.hand).toHaveLength(oppHand - 2);
    expect(s.players.p1.hand.length).toBe(hand + 3);
  });

  it('อินเฟกชันชูต: สูญสลาย 1 ตัว = คอร์ 2 เม็ดอีกตัว · สูญสลาย 2 ตัว = คอร์ 3 เม็ดอีกตัว', () => {
    let s = setup();
    const a = put(s, 'p2', DARIU, 1);
    const b = put(s, 'p2', DARIU, 2);
    const c = put(s, 'p2', DARIU, 5);
    const m = card(s, 'p1', INFECT, 'hand');
    s = resolve(useMagic(s, m, 'flash'), [a, b, c]);
    expect(s.players.p2.field).not.toContain(a);
    expect(s.players.p2.field).not.toContain(b);
    expect(s.cards[c]!.cores).toHaveLength(2);
  });

  it('มาร์เทอร์สฮาร์ต: ทำลายสปิริตของเรา จั่วเท่ากับ Lv ของตัวนั้น', () => {
    let s = setup();
    const d = put(s, 'p1', DARIU, 5); // Lv3
    const m = card(s, 'p1', MARTYR, 'hand');
    const hand = s.players.p1.hand.length;
    s = resolve(useMagic(s, m, 'main'), [d]);
    expect(s.players.p1.field).not.toContain(d);
    expect(s.players.p1.hand.length).toBe(hand - 1 + 3);
  });

  it('ไดนาเอียล Soul Drive: โซลคอร์ในรีเสิร์ฟออกจากเกม คอร์ทั้งหมดของคู่แข่ง 1 ตัวไปรีเสิร์ฟ → อัญเชิญสปิริตสีม่วงในแทรชเท่าจำนวนคอร์', () => {
    let s = setup();
    while (s.players.p1.life.length > 3) s.players.p1.trashCores.push(s.players.p1.life.pop()!);
    const t1 = card(s, 'p1', PURPLE_CHEAP, 'trashCards');
    const t2 = card(s, 'p1', PURPLE_CHEAP, 'trashCards');
    const foe = put(s, 'p2', DARIU, 2);
    const d = card(s, 'p1', DINA, 'hand');
    s = summon(s, d);
    s = option(s, 'Soul Drive');
    s = resolve(s, [foe, t1, t2]);
    expect(s.players.p2.field).not.toContain(foe);
    expect(s.players.p1.field).toEqual(expect.arrayContaining([t1, t2]));
    expect(s.players.p1.reserve.some((c) => s.cores[c]!.isSoul)).toBe(false);
  });

  it('ดิลกัน ระหว่าง Seal: เริ่มแอทแท็คสเต็ปของคู่แข่ง ทำลายตัวที่มีคอร์มากที่สุดได้', () => {
    let s = setup();
    put(s, 'p1', DIRGAN, 3);
    seal(s, 'p1');
    const few = put(s, 'p2', DARIU, 1);
    const many = put(s, 'p2', DARIU, 4);
    s = endTurn(s);
    s = resolve(s);
    for (let i = 0; i < 10 && s.phase !== 'attack' && !s.choice; i++) s = act(s, s.phase === 'main' ? { type: 'endMain', player: 'p2' } : s.phase === 'draw' ? { type: 'drawStep', player: 'p2' } as never : { type: 'endMain', player: 'p2' });
    s = option(s, 'ทำลายสปิริต/อัลติเมทที่มีคอร์มากที่สุด');
    s = resolve(s, [many]);
    expect(s.players.p2.field).toContain(few);
    expect(s.players.p2.field).not.toContain(many);
  });

  it('เครื่องมือมารอาบเลือด: ตัวที่มีคอร์ไม่เกิน 2 เม็ดโจมตี = คอร์ทั้งหมดลงแทรชของเจ้าของ (3 เม็ดไม่โดน)', () => {
    let s = setup();
    put(s, 'p1', BLOODY, 0);
    const small = put(s, 'p1', DARIU, 2);
    const trash = s.players.p1.trashCores.length;
    s = attack(s, small);
    expect(s.players.p1.field).not.toContain(small);
    expect(s.players.p1.trashCores.length).toBe(trash + 2);
  });

  it('รูอินอีล (ในมือ): สปิริตคู่แข่งสูญสลายโดยเอฟเฟกต์ของสปิริต [มังกรมรณะ] ของเรา = อัญเชิญไม่จ่ายคอสต์ได้', () => {
    let s = setup();
    const bolt = put(s, 'p1', BOLT, 1);
    const r = card(s, 'p1', RUIN, 'hand');
    put(s, 'p2', DARIU, 1);
    const foe = s.players.p2.field.at(-1)!;
    queue(s, 'p1', bolt, [{ do: 'removeOpponentCores', count: 1, filter: { types: ['spirit'] } }]);
    s = run(s);
    if (s.choice?.kind === 'card') s = choose(s, foe);
    s = option(s, 'อัญเชิญการ์ดนี้');
    s = resolve(s);
    expect(s.players.p1.field).toContain(r);
  });

  it('ออลดา-กรานาทอส Lv2: อัลติเมทของเราที่โจมตีไม่มีสี', () => {
    let s = setup();
    put(s, 'p1', ORDA, 3);
    const u = put(s, 'p1', ULT, 3);
    s = resolve(attack(s, u));
    expect(s.battle?.colorless).toBe(true);
  });

  it('ชไตน์-บอร์ก REVIVAL ระหว่าง Seal: [จักรพรรดิเทพ] ของเราโจมตี คอร์ของคู่แข่งไปวอยด์แทนแทรช', () => {
    let s = setup();
    const st = put(s, 'p1', STEIN, 3);
    seal(s, 'p1');
    const foe = put(s, 'p2', DARIU, 3);
    const trash = s.players.p2.trashCores.length;
    s = resolve(attack(s, st), [foe]);
    expect(s.cards[foe]!.cores).toHaveLength(2);
    expect(s.players.p2.trashCores.length).toBe(trash);
  });

  it('ชไตน์-บอร์ก REVIVAL ระหว่าง Seal: โซลคอร์ที่ถูกส่งออกยังลงแทรช (ไม่ไปวอยด์)', () => {
    let s = setup();
    const st = put(s, 'p1', STEIN, 3);
    seal(s, 'p1');
    const foe = put(s, 'p2', DARIU, 1, true); // มีแต่โซลคอร์
    const trash = s.players.p2.trashCores.length;
    s = resolve(attack(s, st), [foe]);
    expect(s.players.p2.trashCores.length).toBe(trash + 1);
    expect(s.players.p2.trashCores.some((c) => s.cores[c]?.isSoul)).toBe(true);
  });
});

describe('BS29 ม่วง (เพิ่ม)', () => {
  it('อินเฟกชันชูต: สูญสลายแค่ 1 ตัว = ไม่ถึงขั้นคอร์ 3 เม็ด', () => {
    let s = setup();
    const a = put(s, 'p2', DARIU, 1);
    const b = put(s, 'p2', DARIU, 5);
    const c = put(s, 'p2', DARIU, 5);
    const m = card(s, 'p1', INFECT, 'hand');
    s = resolve(useMagic(s, m, 'flash'), [a, b, c]);
    expect(s.players.p2.field).not.toContain(a);
    expect(s.cards[b]!.cores).toHaveLength(3);
    expect(s.cards[c]!.cores).toHaveLength(5);
  });

  it('ตัวกรองคอร์มากที่สุด (ดิลกัน): เลือกได้เฉพาะตัวที่มีคอร์มากที่สุด', () => {
    let s = setup();
    const src = put(s, 'p1', DIRGAN, 1);
    put(s, 'p2', DARIU, 1);
    const many = put(s, 'p2', DARIU, 4);
    queue(s, 'p1', src, [destroy({ types: ['spirit', 'ultimate', 'brave'], mostCores: true })]);
    s = run(s);
    if (s.choice?.kind === 'card') expect(s.choice.candidates).toEqual([many]);
    else expect(s.players.p2.field).not.toContain(many);
  });

  it('เครื่องมือมารอาบเลือด: ผู้โจมตีของคู่แข่ง = คอร์ลงแทรชของคู่แข่ง (เจ้าของการ์ด)', () => {
    let s = setup();
    const art = put(s, 'p1', BLOODY, 0);
    const foe = put(s, 'p2', DARIU, 2);
    const t1 = s.players.p1.trashCores.length;
    const t2 = s.players.p2.trashCores.length;
    s.queue = [{ controller: 'p1', sourceId: art, subjectId: foe, steps: [{ do: 'subjectCoresToTrash', count: 99 }], paidWithSoul: false, trashWhenDone: false }];
    s = run(s);
    expect(s.players.p2.trashCores.length).toBe(t2 + 2);
    expect(s.players.p1.trashCores.length).toBe(t1);
  });
});

import { cardFamilies, effectsNegated } from '../src/rules';

describe('BS29 สกอร์-สเปียร์ REVIVAL บรรทัดแรก', () => {
  it('แอทแท็คสเต็ปของเรา: อิมาจินเบรฟเดี่ยวที่มีคอร์ = สปิริตคอสต์ 10 [จักรพรรดิเทพ] BP20000 สูญเสียเอฟเฟกต์เบรฟ โจมตีได้เทิร์นละ 1 (ไม่เสื่อมสภาพ)', () => {
    let s = setup();
    put(s, 'p1', SCOR, 1);
    const im = put(s, 'p1', KAIMA, 1);
    const noCore = put(s, 'p1', KAIMA, 0);
    expect(canAttackWith(s, db, im)).toBe(false); // เมนสเต็ป
    s = act(s, { type: 'endMain', player: 'p1' });
    expect(canAttackWith(s, db, im)).toBe(true);
    expect(canAttackWith(s, db, noCore)).toBe(false);
    expect(currentBp(s, db, im)).toBe(20000);
    expect(fieldCost(s, db, im)).toBe(10);
    expect(cardFamilies(s, db, im)).toContain('จักรพรรดิเทพ');
    expect(effectsNegated(s, db, im)).toBe(true);
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: im });
    s = finishBattle(s);
    expect(s.cards[im]!.state).toBe('refresh');
    expect(canAttackWith(s, db, im)).toBe(false); // เทิร์นละ 1 ครั้ง
  });

  it('ไม่มีสกอร์-สเปียร์ REVIVAL = อิมาจินเดี่ยวโจมตีไม่ได้ตามปกติ · สกอร์-สเปียร์ใบเดิม (BS23) ไม่ทำให้อิมาจินโจมตีได้', () => {
    let s = setup();
    const im = put(s, 'p1', KAIMA, 1);
    put(s, 'p1', no('อัศวินเทพพิจิก สกอร์-สเปียร์'), 1);
    s = act(s, { type: 'endMain', player: 'p1' });
    expect(canAttackWith(s, db, im)).toBe(false);
  });
});

const TANHOTO = no('ทันโฮโตะ');
const BLUEHEAD = no('อัศวินลำดับที่แปด บลูเฮด');
const BOOST = no('สัตว์กระโดดลำดับที่แปด บูสต์-เช็คเกอร์');
const TSUNO = no('ทหารยามลมนรก สึโนฮาสะ-ชีลเดอร์');
const CENTAUR = no('จอมเวทลมนรก เซนทอร์');
const ARLE = no('ราชินีสัตว์กระโดดลำดับที่สอง อาร์เร-ควีน');
const KURBI = no('สวรรค์ลมนรกสูงสุด คูร์บิเดนส์');
const RAICHO = no('ปีกใหญ่ทองคำ ไลโชกุส');
const NO9 = no('No.9 ฮอร์สเชสต์นัททรี');
const THUNDER = no('อัลติเมทธันเดอร์โบลต์');
const INFERNAL = no('อินเฟอร์นัลวินด์');
const FUUJIN = no('สุดยอด-เทพมารวายุ');
const KAGERO = no('ผู้สำรวจลมนรก คาเงโร่-ซีคเกอร์'); // อัลติเมทคอสต์ 3 Lv3 คอร์ 1 BP5000 (ไม่มีเอฟเฟกต์ตอนโจมตี)
const DANDE = no('แดนเดอแรบบิท');
const COROCORN = no('โคโรคอร์น');
const HERCULES = no('อัศวินดวงดาว เฮอร์คิวลี Ω');
const KACRANE = no('นกพันดาบ คาเครน');
const OCTANT = no('ศาลอ็อกแทนท์');
const CASSIO = no('แคสซิโอเปียซีล');
const CANCERD = no('เทพนักรบปูยักษ์ แคนเซิร์ด (REVIVAL)');
const ALPINE = no('อัศวินขาวลำดับที่สอง อัลไพน์-บิท');
const VANDEEL = no('สี่ขุนนางมารแห่งลมนรก แวนดีล');
const GREEN_EMPEROR = no('เทพนักรบปูยักษ์ แคนเซิร์ด'); // [ดาราจักร] (ไม่ใช่จักรพรรดิเทพ)
const SONIC = no('ผู้กล้าความเร็วลำดับที่แปด โซนิควอสป์-เอ');

/** เดินเทิร์นของ p2 จนกลับมาเมนสเต็ปของ p1 */
function roundTrip(s: GameState): GameState {
  for (let i = 0; i < 40 && !(s.turnPlayer === 'p1' && s.phase === 'main' && !s.choice && s.queue.length === 0); i++) {
    if (s.choice) s = resolve(s);
    else if (s.phase === 'main') s = act(s, { type: 'endMain', player: s.turnPlayer });
    else if (s.phase === 'attack') s = act(s, { type: 'endAttackStep', player: s.turnPlayer });
    else break;
  }
  return s;
}

describe('BS29 เขียว', () => {
  it('ทันโฮโตะ ระหว่าง Seal: BP+3000 และได้รับเผ่า [สิบมงกุฎ]', () => {
    const s = setup();
    const t = put(s, 'p1', TANHOTO, 1);
    expect(currentBp(s, db, t)).toBe(1000);
    seal(s, 'p1');
    expect(currentBp(s, db, t)).toBe(4000);
    expect(cardFamilies(s, db, t)).toContain('สิบมงกุฎ');
  });

  it('โคโรคอร์น (Flash แอทแท็คสเต็ป): นำสปิริต Quick กลับมือ ฟื้นสภาพตัวเอง → บลูเฮดอัญเชิญ [สิบมงกุฎ] จากมือฟรี + No.9 เสื่อมสภาพคู่แข่ง', () => {
    let s = setup();
    const coro = put(s, 'p1', COROCORN, 1);
    s.cards[coro]!.state = 'exhausted';
    const quick = put(s, 'p1', TANHOTO, 1);
    put(s, 'p1', BLUEHEAD, 3);
    put(s, 'p1', NO9, 0);
    const atk = put(s, 'p1', DARIU, 1);
    const foe = put(s, 'p2', DARIU, 1);
    const crown = card(s, 'p1', CANCERD, 'hand'); // [จักรพรรดิเทพ]
    s = attack(s, atk);
    s = resolve(s);
    s = act(s, { type: 'passFlash', player: 'p2' });
    s = act(s, { type: 'activate', player: 'p1', cardId: coro, source: 0 });
    s = resolve(s, [quick, foe, crown], 'อัญเชิญ');
    expect(s.players.p1.hand).toContain(quick);
    expect(s.cards[coro]!.state).toBe('refresh');
    expect(s.players.p1.field).toContain(crown);
    expect(s.cards[foe]!.state).toBe('exhausted');
  });

  /** เดินการต่อสู้จนจบ: ตัวเลือกข้อความ = อันที่ขึ้นต้นด้วย opts (ไม่มี = "ไม่…") · การ์ด = prefer ก่อน */
  const drive = (s: GameState, opts: string[], prefer: string[] = []): GameState => {
    for (let i = 0; i < 40 && !s.winner; i++) {
      const c = s.choice;
      if (c?.kind === 'option') {
        const k = c.options.findIndex((o) => opts.some((p) => o.startsWith(p)));
        s = choose(s, k >= 0 ? k : Math.max(0, c.options.findIndex((o) => o.startsWith('ไม่'))));
      } else if (c) s = resolve(s, prefer);
      else if (s.battle?.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
      else if (s.battle?.step === 'declareBlock') s = act(s, { type: 'noBlock', player: 'p2' } as Action);
      else break;
    }
    return s;
  };

  it('บลูเฮด: โซนิควอสป์-เอ นำตัวเองกลับขึ้นมือเมื่อจบการต่อสู้ = อัญเชิญ [จักรพรรดิเทพ]/[สิบมงกุฎ] จากมือฟรีได้ (ผู้เล่นรายงาน 86.10.3)', () => {
    let s = setup();
    const sonic = put(s, 'p1', SONIC, 2);
    put(s, 'p1', BLUEHEAD, 3);
    const crown = card(s, 'p1', CANCERD, 'hand');
    s = drive(attack(s, sonic), ['นำสปิริตนี้กลับขึ้นมือ', 'อัญเชิญ'], [crown]);
    expect(s.players.p1.hand).toContain(sonic);
    expect(s.players.p1.field).toContain(crown);
  });

  it('โซนิควอสป์-เอ: ถูกนำกลับขึ้นมือระหว่างการต่อสู้แล้วอัญเชิญกลับมา = "เมื่อจบการต่อสู้ นำสปิริตนี้กลับขึ้นมือ" ของร่างเดิมไม่ทำงานกับร่างใหม่ (ผู้เล่นรายงาน 86.10.3)', () => {
    let s = setup();
    const sonic = put(s, 'p1', SONIC, 2);
    const foe = put(s, 'p2', DARIU, 1);
    s = attack(s, sonic);
    s = resolve(s);
    // คู่แข่งนำผู้โจมตีกลับขึ้นมือ (แบบกำแพงผลึกขาว)
    queue(s, 'p2', foe, [{ do: 'bounceOpponent', filter: { types: ['spirit'] } }]);
    s = resolve(act(s, { type: 'passFlash', player: s.battle!.flash!.priority }), [sonic]);
    expect(s.players.p1.hand).toContain(sonic);
    // อัญเชิญใบเดิมกลับลงสนาม (แทน Quick: วางตรง ๆ)
    s.players.p1.hand.splice(s.players.p1.hand.indexOf(sonic), 1);
    s.players.p1.field.push(sonic);
    s.cards[sonic]!.cores = normal(s).slice(0, 2);
    for (const c of s.cards[sonic]!.cores) s.players.p1.reserve.splice(s.players.p1.reserve.indexOf(c), 1);
    s = drive(s, ['นำสปิริตนี้กลับขึ้นมือ']);
    expect(s.battle).toBeFalsy();
    expect(s.players.p1.field).toContain(sonic);
  });

  it('บลูเฮด / No.9: นอกแอทแท็คสเต็ปไม่ทำงาน', () => {
    let s = setup();
    const quick = put(s, 'p1', TANHOTO, 1);
    const bh = put(s, 'p1', BLUEHEAD, 3);
    put(s, 'p1', NO9, 0);
    const foe = put(s, 'p2', DARIU, 1);
    card(s, 'p1', BOOST, 'hand');
    queue(s, 'p1', bh, [{ do: 'returnOwnToHand', filter: { types: ['spirit'], textIncludes: ['Quick'] } }]);
    s = resolve(run(s), [quick]);
    expect(s.players.p1.hand).toContain(quick);
    expect(s.choice).toBeFalsy();
    expect(s.cards[foe]!.state).toBe('refresh');
  });

  it('บูสต์-เช็คเกอร์: อัญเชิญในแอทแท็คสเต็ป (Quick) = เสื่อมสภาพสปิริตคู่แข่งทั้งหมด · เมนสเต็ปไม่ทำ', () => {
    let s = setup();
    const a = put(s, 'p2', DARIU, 1);
    const b = put(s, 'p2', DARIU, 1);
    const main = card(s, 'p1', BOOST, 'hand');
    s = resolve(summon(s, main));
    expect(s.cards[a]!.state).toBe('refresh');
    s = setup();
    const c = put(s, 'p2', DARIU, 1);
    const d = put(s, 'p2', DARIU, 1);
    const atk = put(s, 'p1', DARIU, 1);
    const q = card(s, 'p1', BOOST, 'hand');
    s = resolve(attack(s, atk));
    s = act(s, { type: 'passFlash', player: 'p2' });
    const pay = normal(s).slice(0, costOf(s, q));
    s = act(s, { type: 'summon', player: 'p1', cardId: q, payment: pay, placement: normal(s).filter((x) => !pay.includes(x)).slice(0, 1) });
    s = resolve(s);
    expect(s.cards[c]!.state).toBe('exhausted');
    expect(s.cards[d]!.state).toBe('exhausted');
  });

  it('สึโนฮาสะ Lv2: คู่แข่งถอดคอร์ตัวเองและอัลติเมทของเราให้เหลือ 2 เม็ดหรือต่ำกว่าไม่ได้', () => {
    let s = setup();
    const t = put(s, 'p1', TSUNO, 3);
    const u = put(s, 'p1', KAGERO, 3);
    const foe = put(s, 'p2', DARIU, 1);
    queue(s, 'p2', foe, [{ do: 'removeOpponentCores', count: 2, filter: { types: ['spirit', 'ultimate'] } }]);
    s = resolve(run(s), [t, u]);
    expect(s.cards[t]!.cores).toHaveLength(3);
    expect(s.cards[u]!.cores).toHaveLength(3);
    // อัลติเมทเดี่ยว ๆ ก็ถูกกันด้วย
    queue(s, 'p2', foe, [{ do: 'removeOpponentCores', count: 1, filter: { types: ['ultimate'] } }]);
    s = resolve(run(s), [u]);
    expect(s.cards[u]!.cores).toHaveLength(3);
    const u4 = put(s, 'p1', KAGERO, 4);
    queue(s, 'p2', foe, [{ do: 'removeOpponentCores', count: 1, filter: { types: ['ultimate'] } }]);
    s = resolve(run(s), [u4]);
    expect(s.cards[u4]!.cores).toHaveLength(3);
  });

  it('เซนทอร์ Rush เจ็มอัลติเมท 1 เม็ด: เสื่อมสภาพแล้วนำตัวที่เสื่อมสภาพกลับมือ · 2 เม็ด: ฟื้นสภาพตัวเอง', () => {
    let s = setup();
    const c = put(s, 'p1', CENTAUR, 1);
    put(s, 'p1', KAGERO, 1);
    const foe = put(s, 'p2', DARIU, 1);
    s = resolve(attack(s, c), [foe]);
    expect(s.players.p2.hand).toContain(foe);
    expect(s.cards[c]!.state).toBe('exhausted');
    s = setup();
    const c2 = put(s, 'p1', CENTAUR, 1);
    put(s, 'p1', KAGERO, 1);
    put(s, 'p1', KAGERO, 1);
    put(s, 'p2', DARIU, 1);
    s = resolve(attack(s, c2));
    expect(s.cards[c2]!.state).toBe('refresh');
  });

  it('อาร์เร-ควีน: อัญเชิญ = สปิริต/อัลติเมทที่เสื่อมสภาพทั้งหมดของคู่แข่งไปใต้สุดเด็ค · Lv2 [สิบมงกุฎ] ตัวอื่นเสื่อมสภาพในแอทแท็คสเต็ป = ฟื้นสภาพ', () => {
    let s = setup();
    const ex = put(s, 'p2', DARIU, 1);
    s.cards[ex]!.state = 'exhausted';
    const up = put(s, 'p2', DARIU, 1);
    const q = card(s, 'p1', ARLE, 'hand');
    s = resolve(summon(s, q, 3), [ex]);
    expect(s.players.p2.deck.at(-1)).toBe(ex);
    expect(s.players.p2.field).toContain(up);
    s.cards[q]!.state = 'exhausted';
    const crown = put(s, 'p1', BOOST, 1);
    s = resolve(attack(s, crown));
    expect(s.cards[q]!.state).toBe('refresh');
  });

  it('คูร์บิเดนส์ Lv4: แอทแท็คสเต็ปของเรา อัลติเมท [เทพผู้ชั่วร้าย] ได้รับเจ็มเขียว +1', () => {
    let s = setup();
    put(s, 'p1', KURBI, 4);
    const u = put(s, 'p1', KAGERO, 1);
    const before = fieldSymbols(s, db, 'p1').green ?? 0;
    s = act(s, { type: 'endMain', player: 'p1' });
    expect((fieldSymbols(s, db, 'p1').green ?? 0) - before).toBe(2);
    expect(u).toBeTruthy();
  });

  it('ไลโชกุส: U Trigger ฮิต = เสื่อมสภาพสปิริตคู่แข่งทั้งหมด · ไลฟ์ไม่เกิน 3 = XU Trigger ฮิต ได้เจ็มอัลติเมทเท่าจำนวนตัวที่เสื่อมสภาพ', () => {
    let s = setup();
    while (s.players.p1.life.length > 3) s.players.p1.trashCores.push(s.players.p1.life.pop()!);
    const r = put(s, 'p1', RAICHO, 1);
    put(s, 'p2', DARIU, 1);
    put(s, 'p2', DARIU, 1);
    s = resolve(attack(s, r));
    expect(s.players.p2.field.every((id) => s.cards[id]!.state === 'exhausted')).toBe(true);
    expect(s.cards[r]!.battleSymbols?.reduce((n, x) => n + x.count, 0)).toBe(2);
  });

  it('ไลโชกุส: ไลฟ์มากกว่า 3 = ไม่ทำ XU Trigger', () => {
    let s = setup();
    const r = put(s, 'p1', RAICHO, 1);
    put(s, 'p2', DARIU, 1);
    const deck = s.players.p2.deck.length;
    s = resolve(attack(s, r));
    expect(s.players.p2.deck.length).toBe(deck - 1);
    expect(s.cards[r]!.battleSymbols).toBeUndefined();
  });

  it('อัลติเมทธันเดอร์โบลต์: อัลติเมทของเราชนะการต่อสู้ (ทำลายเฉพาะฝ่ายคู่แข่ง) = ไลฟ์คู่แข่ง 1 เม็ด · สปิริตชนะไม่นับ', () => {
    let s = setup();
    const m = card(s, 'p1', THUNDER, 'hand');
    const u = put(s, 'p1', KAGERO, 1);
    put(s, 'p2', DARIU, 1);
    queue(s, 'p1', m, [{ do: 'turnTrigger', on: 'allyWonBattle', filter: { types: ['ultimate'] }, steps: [{ do: 'opponentLifeToReserve', count: 1 }] }]);
    s = run(s);
    const life = s.players.p2.life.length;
    s = attack(s, u);
    s = passFlashes(s);
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: s.players.p2.field[0]! });
    s = finishBattle(s);
    expect(s.players.p2.life.length).toBe(life - 1);
  });

  it('อินเฟอร์นัลวินด์: ปกติ = เสื่อมสภาพ 2 ตัว + คอร์ 1 เม็ดบนอัลติเมททุกตัว · โซลคอร์ของเราออกจากเกมแล้ว = ทั้งหมด + 3 เม็ด', () => {
    let s = setup();
    const m = card(s, 'p1', INFERNAL, 'hand');
    const u = put(s, 'p1', KAGERO, 1);
    const foes = [put(s, 'p2', DARIU, 1), put(s, 'p2', DARIU, 1), put(s, 'p2', DARIU, 1)];
    s = act(s, { type: 'useMagic', player: 'p1', cardId: m, timing: 'flash', payment: normal(s).slice(0, payableCost(s, db, 'p1', db.get(INFERNAL))) } as never);
    s = resolve(s);
    expect(foes.filter((f) => s.cards[f]!.state === 'exhausted')).toHaveLength(2);
    expect(s.cards[u]!.cores).toHaveLength(2);
    s = setup();
    const m2 = card(s, 'p1', INFERNAL, 'hand');
    const u2 = put(s, 'p1', KAGERO, 1);
    const foes2 = [put(s, 'p2', DARIU, 1), put(s, 'p2', DARIU, 1), put(s, 'p2', DARIU, 1)];
    const sc = s.players.p1.reserve.find((c) => s.cores[c]!.isSoul)!;
    s.players.p1.reserve = s.players.p1.reserve.filter((c) => c !== sc);
    delete s.cores[sc];
    s = act(s, { type: 'useMagic', player: 'p1', cardId: m2, timing: 'flash', payment: normal(s).slice(0, payableCost(s, db, 'p1', db.get(INFERNAL))) } as never);
    s = resolve(s);
    expect(foes2.every((f) => s.cards[f]!.state === 'exhausted')).toBe(true);
    expect(s.cards[u2]!.cores).toHaveLength(4);
  });

  it('สุดยอด-เทพมารวายุ: โจมตี = คู่แข่งสั่งใช้เบิร์สไม่ได้ · Double Drive [จักรพรรดิเทพ] = ใช้การ์ดในมือไม่ได้ด้วย', () => {
    let s = setup();
    const host = put(s, 'p1', CANCERD, 1);
    imagineOn(s, host, 'right', 'สุดยอด-เทพมารวายุ');
    s = resolve(attack(s, host));
    expect(s.battle?.noBurst).toBeTruthy();
    expect(s.battle?.noHandFlash).toBeFalsy();
    s = setup();
    const h1 = put(s, 'p1', CANCERD, 1);
    const h2 = put(s, 'p1', CANCERD, 1);
    const im = imagineOn(s, h1, 'right', 'สุดยอด-เทพมารวายุ');
    (s.cards[im]!.imagine as { left?: string }).left = h2;
    s.cards[h2]!.braves.push(im);
    s = resolve(attack(s, h1));
    expect(s.battle?.noHandFlash).toBeTruthy();
  });

  it('คาเงโร่-ซีคเกอร์: อัญเชิญโดยใช้โซลคอร์จ่าย = เปิด 3 ใบ อัลติเมทขึ้นมือ ที่เหลือทิ้ง · ไม่ใช้โซลคอร์ = ไม่ทำ', () => {
    let s = setup();
    const top = [card(s, 'p1', DARIU, 'deck'), card(s, 'p1', KAGERO, 'deck'), card(s, 'p1', DARIU, 'deck')];
    const k = card(s, 'p1', KAGERO, 'hand');
    const sc = s.players.p1.reserve.find((c) => s.cores[c]!.isSoul)!;
    const pay = [sc, ...normal(s).slice(0, costOf(s, k) - 1)];
    s = act(s, { type: 'summon', player: 'p1', cardId: k, payment: pay, placement: normal(s).filter((x) => !pay.includes(x)).slice(0, 1) });
    s = resolve(s, [top[1]!]);
    expect(s.players.p1.hand).toContain(top[1]);
    expect(s.players.p1.trashCards).toEqual(expect.arrayContaining([top[0], top[2]]));
    s = setup();
    const k2 = card(s, 'p1', KAGERO, 'hand');
    const deck = s.players.p1.deck.length;
    s = resolve(summon(s, k2));
    expect(s.players.p1.deck.length).toBe(deck);
  });

  it('คาเงโร่-ซีคเกอร์ Lv4: เจ็มอัลติเมทของเราถือว่าเป็นเจ็มแดง/เขียวด้วย', () => {
    const s = setup();
    put(s, 'p1', KAGERO, 3);
    const sym = fieldSymbols(s, db, 'p1');
    expect(sym.red ?? 0).toBeGreaterThan(0);
    expect(sym.green ?? 0).toBeGreaterThan(0);
  });

  it('แดนเดอแรบบิท: อัญเชิญ = คอร์รีเสิร์ฟ +1 และบน [สิบมงกุฎ] ตัวอื่น +1 · Lv2 ถูกทำลายโดยคู่แข่ง = จ่ายคอร์รีเสิร์ฟ 1 เม็ดนำกลับมือ', () => {
    let s = setup();
    const crown = put(s, 'p1', BOOST, 1);
    const d = card(s, 'p1', DANDE, 'hand');
    const reserve = s.players.p1.reserve.length;
    const cost = costOf(s, d);
    s = resolve(summon(s, d, 3), [crown]);
    expect(s.cards[crown]!.cores).toHaveLength(2);
    expect(s.players.p1.reserve.length).toBe(reserve - cost - 3 + 1);
    const foe = put(s, 'p2', DARIU, 1);
    queue(s, 'p2', foe, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }]);
    s = resolve(run(s), [d], 'นำคอร์ในรีเสิร์ฟ');
    expect(s.players.p1.hand).toContain(d);
  });

  it('เฮอร์คิวลี Ω: โจมตี = ฟื้นสภาพสปิริต Quick 1 ตัว (เทิร์นละ 1 ครั้ง)', () => {
    let s = setup();
    const h = put(s, 'p1', HERCULES, 3);
    const q = put(s, 'p1', TANHOTO, 1);
    s.cards[q]!.state = 'exhausted';
    s = resolve(attack(s, h), [q]);
    expect(s.cards[q]!.state).toBe('refresh');
    expect(quickAbility(s, db, h)?.soul).toBe(true);
  });

  it('คาเครน ซ้าย: เสื่อมสภาพสปิริต 1 + อัลติเมท 1 ของคู่แข่ง → คอร์จากวอยด์ 2 เม็ดบนสปิริตของเรา · ขวา: นำตัวที่เสื่อมสภาพกลับมือ', () => {
    let s = setup();
    const host = put(s, 'p1', DARIU, 1);
    imagineOn(s, host, 'left', 'นกพันดาบ คาเครน');
    const sp = put(s, 'p2', DARIU, 1);
    const ul = put(s, 'p2', KAGERO, 1);
    s = resolve(attack(s, host), [host]);
    expect(s.cards[sp]!.state).toBe('exhausted');
    expect(s.cards[ul]!.state).toBe('exhausted');
    expect(s.cards[host]!.cores).toHaveLength(3);
    s = setup();
    const h2 = put(s, 'p1', DARIU, 1);
    imagineOn(s, h2, 'right', 'นกพันดาบ คาเครน');
    const sp2 = put(s, 'p2', DARIU, 1);
    const ul2 = put(s, 'p2', KAGERO, 1);
    s.cards[sp2]!.state = 'exhausted';
    s.cards[ul2]!.state = 'exhausted';
    s = resolve(attack(s, h2));
    expect(s.players.p2.hand).toEqual(expect.arrayContaining([sp2, ul2]));
  });

  it('ศาลอ็อกแทนท์ ระหว่าง Seal Lv2: เอนด์สเต็ปของเรา ฟื้นสภาพ [ดาราจักร]/[วิญญาณดวงดาว] ทั้งหมด', () => {
    let s = setup();
    put(s, 'p1', OCTANT, 1);
    seal(s, 'p1');
    const g = put(s, 'p1', GREEN_EMPEROR, 1);
    s.cards[g]!.state = 'exhausted';
    s = endTurn(s);
    s = resolve(s);
    expect(s.cards[g]!.state).toBe('refresh');
  });

  it('แคสซิโอเปียซีล: ฟื้นสภาพไม่ได้จนเอนด์สเต็ปของเราผ่านไป 5 ครั้ง · คอร์ข้างเด็ค 5 เม็ด ไปรีเสิร์ฟเอนด์สเต็ปละ 1', () => {
    let s = setup();
    const m = card(s, 'p1', CASSIO, 'hand');
    const foe = put(s, 'p2', DARIU, 1);
    s = act(s, { type: 'useMagic', player: 'p1', cardId: m, timing: 'flash', payment: normal(s).slice(0, payableCost(s, db, 'p1', db.get(CASSIO))) } as never);
    s = resolve(s, [foe]);
    expect(s.cards[foe]!.state).toBe('exhausted');
    expect(s.players.p1.sideCores).toHaveLength(5);
    const side = [...s.players.p1.sideCores!];
    for (let i = 1; i <= 5; i++) {
      s = roundTrip(endTurn(s));
      expect(s.players.p1.sideCores?.length ?? 0).toBe(5 - i);
      expect(s.players.p1.reserve).toContain(side[i - 1]);
      // เทิร์นของคู่แข่งหลังเอนด์สเต็ปของเราครั้งที่ 1–4 ยังฟื้นสภาพไม่ได้ · ครั้งที่ 5 ผ่านไปแล้ว = ฟื้นสภาพในรีเฟรชสเต็ปของคู่แข่ง
      expect(s.cards[foe]!.state).toBe(i < 5 ? 'exhausted' : 'refresh');
    }
  });

  it('แคนเซิร์ด REVIVAL: [จักรพรรดิเทพ]/[สิบมงกุฎ] ของเราโจมตี = ต้องป้องกัน 2 ตัว · Lv2 รวมร่างอิมาจิน ไลฟ์ลด = ไลฟ์ +1 และฟื้นสภาพ', () => {
    let s = setup();
    const c = put(s, 'p1', CANCERD, 4);
    imagineOn(s, c, 'right', 'นกพันดาบ คาเครน');
    put(s, 'p2', DARIU, 1);
    const life = s.players.p2.life.length;
    s = resolve(attack(s, c));
    expect(s.battle?.pairBlock).toBe(true);
    expect(blockersFor(s, db, 'p2')).toHaveLength(0);
    s = finishBattle(s);
    // เจ็ม 2 (แคนเซิร์ด + อิมาจิน) + ไลฟ์ 1 จากเอฟเฟกต์
    expect(s.players.p2.life.length).toBe(life - 3);
    expect(s.cards[c]!.state).toBe('refresh');
  });

  it('อัลไพน์-บิท: สปิริต Quick ของเราโจมตี = นำคอร์ในแทรชไปรีเสิร์ฟ/สปิริตสีเขียวกี่เม็ดก็ได้ (เทิร์นละ 1)', () => {
    let s = setup();
    const a = put(s, 'p1', ALPINE, 1);
    trashCores(s, 'p1', 3);
    const reserve = s.players.p1.reserve.length;
    s = attack(s, a);
    s = option(s, 'วางคอร์จากแทรช 3');
    s = resolve(s, [`pile:reserve:p1`]);
    expect(s.players.p1.trashCores).toHaveLength(0);
    expect(s.players.p1.reserve.length).toBe(reserve + 3);
  });

  it('แวนดีล Soul Drive: เปิดจนได้อัลติเมท 3 ใบ อัญเชิญทั้งหมดไม่สนเงื่อนไข ที่เหลือทิ้ง', () => {
    let s = setup();
    const v = put(s, 'p1', VANDEEL, 1, true);
    const ids = [KAGERO, DARIU, VANDEEL, DARIU, KAGERO, DARIU].reverse().map((c) => card(s, 'p1', c, 'deck')).reverse();
    s = attack(s, v);
    s = option(s, 'Soul Drive');
    const c = s.choice!;
    expect(c.kind).toBe('multiSummon');
    const cands = (c as { candidates: string[] }).candidates;
    expect(cands).toEqual([ids[0], ids[2], ids[4]]);
    const res = normal(s);
    s = choose(s, { summons: cands.map((id, i) => ({ cardId: id, cores: res.slice(i, i + 1) })) } as never);
    s = resolve(s);
    expect(s.players.p1.field).toEqual(expect.arrayContaining(cands));
    expect(s.players.p1.trashCards).toEqual(expect.arrayContaining([ids[1], ids[3]]));
    expect(s.players.p1.deck[0]).toBe(ids[5]);
  });
});

const MELO = no('เมโลฟูริน');
const PIT = no('พิทเพนตัน');
const TSUNA = no('สึนะวาตะรี-เมาส์');
const NANABA = no('ฟรุตเซล นานาบะ');
const TRAPEZE = no('ตัวตลกลำดับที่สาม ทราเปซ-เมาส์');
const KANDA = no('วานรทองลำดับที่เจ็ด คันดามาดัน');
const KANOKO = no('ภูตแห่งรสเลิศ คาโนโกะ');
const JUGGLING = no('ตัวตลกลำดับที่เก้า จักกลิงกาเรียน');
const HIFUMI = no('เจ้าหญิงสวรรค์สูงสุด ฮิฟุมิ');
const GHAM = no('ตัวตลกทองคำ โกลเดนแฮม');
const NO39 = no('No.39 ไฮวิสดอม');
const POTION = no('เมจิเชียนส์โพชั่น');
const DRAFT = no('ดราฟติงคอล');
const NARA = no('วานรไม้ลำดับที่สาม นารา');
const POME = no('สุนัขดวงดาว โปเมรัน');
const KOGU = no('โคกุมารุ');
const PEGA = no('ม้าดาวสวรรค์ เพกาซีดา');
const POPPOL = no('ป๊อปโปล');
const CLOCK = no('นาฬิกาดอกไม้บอกเวลา');
const CROWN_SKY = no('มงกุฎแห่งท้องฟ้าดวงดาว');
const HARP = no('เมโลเดียสฮาร์ป');
const GEMINI = no('เทพแฝดจอมเวท เจมิไนซ์ (REVIVAL)');
const MAUCHU = no('สิบสองจักรพรรดิเทพแห่งปีชวด เมาชู'); // คอสต์ 2 [จักรพรรดิเทพ]/[ตัวตลก]/[แปรรูป] Lv1 คอร์ 1
const DELPHI = no('มังกรต้นกำเนิดแห่งสีเหลือง เดลฟินิวต์');
const HANU = no('สิบสองจักรพรรดิเทพแห่งปีวอก ฮะนุมาริน');
const abSteps = (cardNo: string, kind: 'burst' | 'magic') => (db.get(cardNo).abilities.find((a) => a.kind === kind) as { steps: Step[] }).steps;

describe('BS29 เหลือง', () => {
  it('การ์ดสีเหลือง 24 ใบ', () => {
    expect(db.all().filter((c) => c.set === 'BS29' && c.colors.includes('yellow') && c.cardNo.startsWith('BS38')).length).toBe(24);
  });

  it('เมโลฟูริน: โจมตี = จบการต่อสู้ทำลายตัวเอง · Lv2 ถูกทำลาย = การ์ด [จักรพรรดิเทพ] ในแทรชขึ้นมือ', () => {
    let s = setup();
    const m = put(s, 'p1', MELO, 2);
    const emp = card(s, 'p1', MAUCHU, 'trashCards');
    s = finishBattle(resolve(attack(s, m)));
    s = resolve(s, [emp]);
    expect(s.players.p1.field).not.toContain(m);
    expect(s.players.p1.hand).toContain(emp);
  });

  it('พิทเพนตัน: แอทแท็คสเต็ป สปิริตคอสต์ 2 ของเราถูกทำลาย = จั่ว 1 · คอสต์ 3 จั่วเฉพาะระหว่าง Seal', () => {
    // ถูกทำลายจากการเทียบ BP (ผู้ป้องกัน BP สูงกว่า)
    const lose = (s: GameState, atk: string, wall: string) => {
      s = passFlashes(resolve(attack(s, atk)));
      s = act(s, { type: 'declareBlock', player: 'p2', blockerId: wall });
      return finishBattle(s);
    };
    let s = setup();
    put(s, 'p1', PIT, 1);
    const two = put(s, 'p1', MAUCHU, 1);
    const wall = put(s, 'p2', JUGGLING, 1);
    const hand = s.players.p1.hand.length;
    s = lose(s, two, wall);
    expect(s.players.p1.field).not.toContain(two);
    expect(s.players.p1.hand.length).toBe(hand + 1);
    // คอสต์ 3 (ทราเปซ) ไม่ Seal = ไม่จั่ว · Seal = จั่ว
    for (const sealed of [false, true]) {
      let t = setup();
      put(t, 'p1', PIT, 1);
      const three = put(t, 'p1', TRAPEZE, 1);
      const w2 = put(t, 'p2', JUGGLING, 1);
      if (sealed) seal(t, 'p1');
      const h = t.players.p1.hand.length;
      t = lose(t, three, w2);
      expect(t.players.p1.field).not.toContain(three);
      expect(t.players.p1.hand.length).toBe(h + (sealed ? 1 : 0));
    }
  });

  it('สึนะวาตะรี-เมาส์: BP+2000 ต่อสปิริตคอสต์ 2 ของเรา · Lv3 ระหว่าง Seal สปิริตคอสต์ 2 ได้รับเผ่า [สิบมงกุฎ]', () => {
    const s = setup();
    const t = put(s, 'p1', TSUNA, 3);
    const m = put(s, 'p1', MAUCHU, 1);
    put(s, 'p1', DARIU, 1);
    expect(currentBp(s, db, t)).toBe(4000 + 2 * 2000);
    expect(cardFamilies(s, db, m)).not.toContain('สิบมงกุฎ');
    seal(s, 'p1');
    expect(cardFamilies(s, db, m)).toContain('สิบมงกุฎ');
  });

  it('เมาชู Seal + ทราเปซ-เมาส์ในมือ/แทรช: เมื่อเรา Seal อัญเชิญตัวเองไม่จ่ายคอสต์ได้ · จักกลิงกาเรียน: นำสปิริตคู่แข่งกลับมือ', () => {
    let s = setup();
    const tr = card(s, 'p1', TRAPEZE, 'trashCards');
    put(s, 'p1', JUGGLING, 1);
    const foe = put(s, 'p2', DARIU, 1);
    const m = card(s, 'p1', MAUCHU, 'hand');
    s = summon(s, m);
    s = option(s, 'Seal');
    s = resolve(s, [foe], 'อัญเชิญการ์ดนี้');
    expect(s.players.p1.life.some((c) => s.cores[c]!.isSoul)).toBe(true);
    expect(s.players.p1.field).toContain(tr);
    expect(s.players.p2.hand).toContain(foe);
  });

  it('ทราเปซ-เมาส์: ถูกทำลายโดยคู่แข่ง = อัญเชิญ [แปรรูป] (ไม่ใช่ชื่อตัวเอง) จากมือ/แทรชได้ 2 ใบ', () => {
    let s = setup();
    const tr = put(s, 'p1', TRAPEZE, 1);
    const a = card(s, 'p1', MAUCHU, 'hand');
    const b = card(s, 'p1', MELO, 'trashCards');
    card(s, 'p1', TRAPEZE, 'hand');
    const foe = put(s, 'p2', DARIU, 1);
    queue(s, 'p2', foe, [destroy({ types: ['spirit'] })]);
    s = run(s);
    if (s.choice?.kind === 'card') s = choose(s, tr);
    s = resolve(s, [a, b]);
    expect(s.players.p1.field).toEqual(expect.arrayContaining([a, b]));
  });

  it('คันดามาดัน: สีฟ้าด้วย · ฮะนุมารินในมือ คอสต์ -1 ต่อการ์ดนอกมือ 1 ใบ', () => {
    const s = setup();
    const k = put(s, 'p1', KANDA, 1);
    expect(fieldSymbols(s, db, 'p1').blue ?? 0).toBeGreaterThan(0);
    const h = card(s, 'p1', HANU, 'hand');
    const before = baseCost(s, db, h);
    outside(s, 'p1', SPINO);
    outside(s, 'p1', SPINO);
    expect(baseCost(s, db, h)).toBe(before - 2);
    expect(k).toBeTruthy();
  });

  it('คาโนโกะ: อัญเชิญ = จั่ว 1 + ต่อ [แปรรูป] ของเรา 1 ตัว · Lv2 โจมตี: BP-6000 กลายเป็น 0 = ทำลาย', () => {
    let s = setup();
    put(s, 'p1', MAUCHU, 1);
    put(s, 'p1', MELO, 1);
    const k = card(s, 'p1', KANOKO, 'hand');
    const hand = s.players.p1.hand.length;
    s = resolve(summon(s, k, 3));
    expect(s.players.p1.hand.length).toBe(hand - 1 + 3);
    const foe = put(s, 'p2', DARIU, 1);
    s = resolve(attack(s, k), [foe]);
    expect(s.players.p2.field).not.toContain(foe);
  });

  it('จักกลิงกาเรียน: ระหว่าง Seal ถือว่าคอสต์ 2 (สนาม/มือ) · Lv2 สปิริต [แปรรูป] ของเราสู้กับคอสต์ ≥4 = ไม่เทียบ BP ไลฟ์ลด', () => {
    let s = setup();
    const j = put(s, 'p1', JUGGLING, 2);
    const inHand = card(s, 'p1', JUGGLING, 'hand');
    expect(fieldCost(s, db, j)).toBe(8);
    seal(s, 'p1');
    expect(fieldCost(s, db, j)).toBe(2);
    expect(baseCost(s, db, inHand)).toBe(2);
    const atk = put(s, 'p1', MAUCHU, 1);
    const big = put(s, 'p2', JUGGLING, 4); // คอสต์ 8 BP12000
    const life = s.players.p2.life.length;
    s = attack(s, atk);
    s = passFlashes(resolve(s));
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: big });
    s = finishBattle(s);
    expect(s.players.p1.field).toContain(atk);
    expect(s.players.p2.life.length).toBe(life - 1);
  });

  it('ฮิฟุมิ เบิร์ส: ในเทิร์นนี้สปิริต/อัลติเมทของคู่แข่งโจมตีไม่ได้ แล้วอัญเชิญตัวเอง', () => {
    let s = setup();
    put(s, 'p1', TRAPEZE, 1); // เงื่อนไขอัญเชิญ: สปิริตคอสต์ ≥3
    const h = card(s, 'p1', HIFUMI, 'hand');
    s.players.p1.hand.pop();
    s.players.p1.burst = h;
    const foe = put(s, 'p2', DARIU, 1);
    queue(s, 'p1', h, abSteps(HIFUMI, 'burst'));
    s = resolve(run(s));
    expect(s.players.p1.field).toContain(h);
    expect(s.attackBans?.some((b) => b.player === 'p2' && b.types.includes('spirit') && b.types.includes('ultimate'))).toBe(true);
    // ป้องกันไม่ได้ด้วย (เบิร์สเปิดในเทิร์นของเรา เช่น ไลฟ์ลดจากเอฟเฟกต์)
    const atk = put(s, 'p1', DARIU, 1);
    s = passFlashes(resolve(attack(s, atk)));
    expect(blockersFor(s, db, 'p2')).not.toContain(foe);
    expect(applyAction(s, { type: 'declareBlock', player: 'p2', blockerId: foe }, db).ok).toBe(false);
  });

  it('โกลเดนแฮม: Double U Trigger ฮิต 2 = อัญเชิญ [แปรรูป] จากมือ/แทรช 2 ใบ + ไม่ถูกป้องกัน', () => {
    let s = setup();
    const g = put(s, 'p1', GHAM, 1);
    const a = card(s, 'p1', MAUCHU, 'hand');
    const b = card(s, 'p1', MELO, 'trashCards');
    s = attack(s, g);
    for (let i = 0; i < 6 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'multiSummon') {
        const res = normal(s);
        s = choose(s, { summons: c.candidates.filter((x) => x === a || x === b).map((id, j) => ({ cardId: id, cores: res.slice(j, j + 1) })) } as never);
      } else {
        s = resolve(s, [a, b], 'อัญเชิญ');
      }
    }
    expect(s.players.p1.field).toEqual(expect.arrayContaining([a, b]));
    expect(s.battle?.unblockable).toBeTruthy();
  });

  it('No.39: เมนสเต็ปของเรา Seal ขณะไลฟ์ ≤5 = คอร์วอยด์ไปไลฟ์ · Lv2 สปิริตรวมร่างถือว่าคอสต์ 2 (รวมเบรฟ)', () => {
    // ไลฟ์ 4 → Seal = 5 (ไม่เกิน 5) → +1 = 6 · ไลฟ์ 5 → Seal = 6 = ไม่ได้
    let s = setup();
    put(s, 'p1', NO39, 1);
    s.players.p1.trashCores.push(s.players.p1.life.pop()!);
    const m = card(s, 'p1', MAUCHU, 'hand');
    s = summon(s, m);
    s = resolve(option(s, 'Seal'));
    expect(s.players.p1.life).toHaveLength(6);
    let s5 = setup();
    put(s5, 'p1', NO39, 1);
    const m5 = card(s5, 'p1', MAUCHU, 'hand');
    s5 = resolve(option(summon(s5, m5), 'Seal'));
    expect(s5.players.p1.life).toHaveLength(6);
    const t = setup();
    put(t, 'p1', NO39, 1);
    const host = put(t, 'p1', JUGGLING, 1);
    imagineOn(t, host, 'right', 'ป๊อปโปล');
    expect(fieldCost(t, db, host)).toBe(2);
  });

  it('เมจิเชียนส์โพชั่น: BP-2000 · ระหว่าง Seal ฟื้นสภาพ [จักรพรรดิเทพ] ด้วย', () => {
    let s = setup();
    const m = card(s, 'p1', POTION, 'hand');
    const e = put(s, 'p1', MAUCHU, 1);
    s.cards[e]!.state = 'exhausted';
    const foe = put(s, 'p2', DARIU, 1);
    seal(s, 'p1');
    queue(s, 'p1', m, abSteps(POTION, 'magic'));
    s = resolve(run(s), [foe, e]);
    expect(currentBp(s, db, foe)).toBe(1000);
    expect(s.cards[e]!.state).toBe('refresh');
  });

  it('ดราฟติงคอล: อัญเชิญ [แปรรูป] คอสต์ 2 จากแทรช = นำสปิริตคู่แข่งกลับมือ · ระหว่าง Seal ในมือคอสต์ 3', () => {
    let s = setup();
    const d = card(s, 'p1', DRAFT, 'hand');
    expect(baseCost(s, db, d)).toBe(5);
    const t = card(s, 'p1', MAUCHU, 'trashCards');
    const foe = put(s, 'p2', DARIU, 1);
    queue(s, 'p1', d, abSteps(DRAFT, 'magic'));
    s = resolve(run(s), [t, foe], 'อัญเชิญ');
    expect(s.players.p1.field).toContain(t);
    expect(s.players.p2.hand).toContain(foe);
    seal(s, 'p1');
    const d2 = card(s, 'p1', DRAFT, 'hand');
    expect(baseCost(s, db, d2)).toBe(3);
  });

  it('ดราฟติงคอล: อัญเชิญคอสต์ 0 (เมโลฟูริน) = ไม่นำกลับมือ', () => {
    let s = setup();
    const d = card(s, 'p1', DRAFT, 'hand');
    const t = card(s, 'p1', MELO, 'trashCards');
    const foe = put(s, 'p2', DARIU, 1);
    queue(s, 'p1', d, abSteps(DRAFT, 'magic'));
    s = resolve(run(s), [t], 'อัญเชิญ');
    expect(s.players.p1.field).toContain(t);
    expect(s.players.p2.field).toContain(foe);
  });

  it('นารา Accel: วางการ์ด Accel อีกใบนอกมือ = จั่ว 1 · อัญเชิญ: การ์ด Accel เขียว/เหลือง/ฟ้านอกมือกลับมือกี่ใบก็ได้', () => {
    let s = setup();
    const n = card(s, 'p1', NARA, 'hand');
    const k = card(s, 'p1', KOGU, 'hand');
    const hand = s.players.p1.hand.length;
    s = accel(s, n);
    s = resolve(s, [k]);
    expect(s.shownCards).toEqual(expect.arrayContaining([n, k]));
    expect(s.players.p1.hand.length).toBe(hand + 1);
    const n2 = card(s, 'p1', NARA, 'hand');
    s = resolve(summon(s, n2), [n, k]);
    expect(s.shownCards ?? []).not.toContain(k);
    expect(s.shownCards ?? []).not.toContain(n);
  });

  it('โปเมรัน: ถูกทำลายโดยคู่แข่ง = นำการ์ด Accel สีเหลืองนอกมือขึ้นมือ แล้วคงอยู่ (เสื่อมสภาพ)', () => {
    let s = setup();
    const p = put(s, 'p1', POME, 1);
    const k = outside(s, 'p1', KOGU);
    const foe = put(s, 'p2', DARIU, 1);
    queue(s, 'p2', foe, [destroy({ types: ['spirit'] })]);
    s = run(s);
    if (s.choice?.kind === 'card') s = choose(s, p);
    s = resolve(option(s, 'นำการ์ดสปิริตสีเหลือง'), [k]);
    expect(s.players.p1.field).toContain(p);
    expect(s.cards[p]!.state).toBe('exhausted');
    expect(s.shownCards ?? []).not.toContain(k);
  });

  it('โคกุมารุ Main Accel: เปิด 2 ใบบนสุด เรียงกลับบนสุด', () => {
    let s = setup();
    const k = card(s, 'p1', KOGU, 'hand');
    const top = [card(s, 'p1', MELO, 'deck'), card(s, 'p1', MAUCHU, 'deck')]; // top[1] อยู่บนสุด
    s = accel(s, k);
    expect(s.choice?.kind).toBe('arrange');
    s = choose(s, { order: [top[0]!, top[1]!] } as never);
    s = resolve(s);
    expect(s.players.p1.deck.slice(0, 2).sort()).toEqual([...top].sort());
    expect(s.shownCards).toContain(k);
  });

  it('เพกาซีดา Lv2: ถูกทำลายโดยคู่แข่ง = อัญเชิญ [จักรพรรดิเทพ] + จั่ว 3 · ระหว่าง Seal คงอยู่ได้', () => {
    let s = setup();
    const p = put(s, 'p1', PEGA, 3);
    const e = card(s, 'p1', MAUCHU, 'hand');
    seal(s, 'p1');
    const foe = put(s, 'p2', DARIU, 1);
    const hand = s.players.p1.hand.length;
    queue(s, 'p2', foe, [destroy({ types: ['spirit'] })]);
    s = resolve(run(s), [p, e], 'ให้สปิริตนี้คงอยู่');
    expect(s.players.p1.field).toEqual(expect.arrayContaining([p, e]));
    expect(s.cards[p]!.state).toBe('exhausted');
    expect(s.players.p1.hand.length).toBe(hand - 1 + 3);
  });

  it('ป๊อปโปล: ผู้รวมร่างถูกทำลาย = ผู้รวมร่างกลับขึ้นมือ', () => {
    let s = setup();
    const host = put(s, 'p1', MAUCHU, 1);
    imagineOn(s, host, 'left', 'ป๊อปโปล');
    const foe = put(s, 'p2', DARIU, 1);
    queue(s, 'p2', foe, [destroy({ types: ['spirit'] })]);
    s = resolve(run(s), [host]);
    expect(s.players.p1.hand).toContain(host);
  });

  it('นาฬิกาดอกไม้ ระหว่าง Seal Lv2: สปิริตที่รวมร่างกับอิมาจิน ไม่ถูกป้องกันโดยคอสต์ ≤7', () => {
    const s = setup();
    put(s, 'p1', CLOCK, 2);
    seal(s, 'p1');
    const host = put(s, 'p1', MAUCHU, 1);
    imagineOn(s, host, 'right', 'ป๊อปโปล');
    put(s, 'p2', DARIU, 1);
    put(s, 'p2', KANOKO, 1); // คอสต์ 5
    const big = put(s, 'p2', JUGGLING, 1);
    let t = attack(s, host);
    t = passFlashes(resolve(t));
    expect(blockersFor(t, db, 'p2')).toEqual([big]);
  });

  it('มงกุฎแห่งท้องฟ้าดวงดาว: ไลฟ์ลดโดยคู่แข่ง = จั่ว 1 แล้วอัญเชิญคอสต์ ≤2 จากมือ', () => {
    let s = setup();
    put(s, 'p1', CROWN_SKY, 1);
    const m = card(s, 'p1', MAUCHU, 'hand');
    const foe = put(s, 'p2', DARIU, 1);
    const hand = s.players.p1.hand.length;
    queue(s, 'p2', foe, [{ do: 'opponentLifeToReserve', count: 1 }]);
    s = resolve(run(s), [m], 'จั่ว');
    expect(s.players.p1.field).toContain(m);
    expect(s.players.p1.hand.length).toBe(hand);
  });

  it('ภูเขาไฟสวมมงกุฎ: วางเน็กซัส = Seal ด้วยโซลคอร์บนเบรฟ [วิญญาณดวงดาว] ในรูปแบบสปิริตได้ (ฟีนิกซ์-แคนนอน · ผู้เล่นแจ้ง 86.8.11)', () => {
    let s = setup();
    const fc = put(s, 'p1', no('มังกรปืนใหญ่วิหคเพลิง ฟีนิกซ์-แคนนอน (REVIVAL)'), 1, true); // เบรฟรูปแบบสปิริต + โซลคอร์
    const nx = card(s, 'p1', no('ภูเขาไฟสวมมงกุฎ'), 'hand');
    const pay = normal(s).slice(0, costOf(s, nx));
    s = act(s, { type: 'deployNexus', player: 'p1', cardId: nx, payment: pay, placement: [] });
    s = resolve(s, [], 'Seal');
    expect(s.sealBy?.p1).toBeDefined();
    expect(s.cards[fc]!.cores.some((c) => s.cores[c]!.isSoul)).toBe(false);
    expect(s.players.p1.life.some((c) => s.cores[c]!.isSoul)).toBe(true);
  });

  it('มงกุฎแห่งท้องฟ้าดวงดาว Lv2: เทิร์นคู่แข่ง สปิริตสีแดงที่ฟื้นสภาพด้วยเอฟเฟกต์ถูกทำลาย · อัลติเมทไม่โดน (ข้อความ "สปิริต")', () => {
    let s = setup();
    put(s, 'p1', CROWN_SKY, 1); // Lv2
    s.turnPlayer = 'p2';
    const sp = put(s, 'p2', DARIU, 1);
    const ult = put(s, 'p2', no('อัลติเมท อพอลโลดราก้อน'), 1); // อัลติเมทสีแดง
    s.cards[sp]!.state = 'exhausted';
    s.cards[ult]!.state = 'exhausted';
    queue(s, 'p2', sp, [{ do: 'refreshSelf' }]);
    queue(s, 'p2', ult, [{ do: 'refreshSelf' }]);
    s = resolve(run(s));
    expect(s.players.p2.field).not.toContain(sp);
    expect(s.players.p2.field).toContain(ult);
    expect(s.cards[ult]!.state).toBe('refresh');
  });

  it('เมโลเดียสฮาร์ป: สปิริตของฝ่ายไหนก็ได้ สูญเสียเอฟเฟกต์ในเทิร์นนี้', () => {
    let s = setup();
    const h = card(s, 'p1', HARP, 'hand');
    const t = put(s, 'p1', TSUNA, 1);
    put(s, 'p1', MAUCHU, 1);
    queue(s, 'p1', h, abSteps(HARP, 'magic'));
    s = resolve(run(s), [t]);
    expect(effectsNegated(s, db, t)).toBe(true);
    expect(currentBp(s, db, t)).toBe(1000);
  });

  it('เจมิไนซ์ REVIVAL: อัญเชิญ = จั่ว 1 + อัญเชิญ [จักรพรรดิเทพ] จากมือ · Lv2 [จักรพรรดิเทพ] อัญเชิญโดยจ่ายคอสต์ = อัญเชิญเผ่าเดียวกันจากมือ', () => {
    let s = setup();
    const g = card(s, 'p1', GEMINI, 'hand');
    const e = card(s, 'p1', MAUCHU, 'hand');
    s = resolve(summon(s, g, 2), [e]);
    expect(s.players.p1.field).toEqual(expect.arrayContaining([g, e]));
    const paid = card(s, 'p1', MAUCHU, 'hand');
    const same = card(s, 'p1', MELO, 'hand'); // [แปรรูป] เผ่าเดียวกับเมาชู
    const other = card(s, 'p1', DARIU, 'hand');
    s = summon(s, paid);
    s = resolve(s, [same]);
    expect(s.players.p1.field).toContain(same);
    expect(s.players.p1.hand).toContain(other);
  });

  it('เมาชู ระหว่าง Seal Lv2: [จักรพรรดิเทพ] ของเราถูกทำลายโดยเอฟเฟกต์คู่แข่งในแอทแท็คสเต็ป = คงอยู่ได้', () => {
    let s = setup();
    put(s, 'p1', MAUCHU, 2);
    const e = put(s, 'p1', MAUCHU, 1);
    seal(s, 'p1');
    const k = put(s, 'p2', KANOKO, 3);
    s = endTurn(s);
    for (let i = 0; i < 10 && !(s.turnPlayer === 'p2' && s.phase === 'main'); i++) s = resolve(s);
    s = act(act(s, { type: 'endMain', player: 'p2' }), { type: 'declareAttack', player: 'p2', attackerId: k });
    for (let i = 0; i < 8 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'card') s = choose(s, c.candidates.includes(e) ? e : c.candidates[0]!);
      else if (c.kind === 'option') s = option(s, c.options.find((o) => !o.startsWith('ไม่'))!.slice(0, 4));
      else break;
    }
    expect(s.players.p1.field).toContain(e);
  });

  it('เดลฟินิวต์: วางการ์ดในมือนอกมือ 3 ใบ จั่ว 3 แล้วใช้ Accel ของการ์ดเหล่านั้นฟรี · Lv3 ระหว่าง Seal ไม่รับผลเอฟเฟกต์คู่แข่ง', () => {
    let s = setup();
    const d = card(s, 'p1', DELPHI, 'hand');
    const k = card(s, 'p1', KOGU, 'hand');
    const m = card(s, 'p1', MELO, 'hand');
    const x = card(s, 'p1', MAUCHU, 'hand');
    card(s, 'p1', DARIU, 'deck');
    const hand = s.players.p1.hand.length;
    s = summon(s, d);
    expect((s.choice as { budget?: { max: number } }).budget?.max).toBe(3);
    s = choose(s, { cards: [k, m, x] });
    expect(s.players.p1.hand.length).toBe(hand - 1 + 3);
    s = resolve(option(s, 'ใช้ Accel'));
    // Accel ของโคกุมารุทำงาน (เปิด 2 ใบบนสุด · การ์ดเหมือนกันทั้งคู่ = ไม่ต้องเรียง)
    expect(s.log.some((l) => l.type === 'accelUsed' && (l as { cardId?: string }).cardId === k)).toBe(true);
    expect(s.log.at(-1)?.type === 'cardsRevealed' || s.log.some((l) => l.type === 'cardsRevealed')).toBe(true);
    expect(s.shownCards).toEqual(expect.arrayContaining([k, m, x]));
    const t = setup();
    const d2 = put(t, 'p1', DELPHI, 4);
    seal(t, 'p1');
    const foe = put(t, 'p2', DARIU, 1);
    let u = t;
    queue(u, 'p2', foe, [destroy({ types: ['spirit'] })]);
    u = resolve(run(u), [d2]);
    expect(u.players.p1.field).toContain(d2);
  });
});

describe('Ultra Shield ของผู้รวมร่างกันเอฟเฟกต์ที่เล็งเบรฟ (กติกา 17 ข้อ 10 · Q7 · ผู้เล่นแจ้ง 86.8.6)', () => {
  const CHRIS = no('ปลาคริสตัล คริสทีล');
  it('เทพมารมายารวมร่างขวาตัวเดียว (Shield ขาว): คริสทีล (ขาว) นำเบรฟขึ้นมือไม่ได้', () => {
    const s = setup();
    const host = put(s, 'p1', DARIU, 1);
    const im = imagineOn(s, host, 'right', 'เทพมารมายา');
    const foe = put(s, 'p2', CHRIS, 1);
    queue(s, 'p2', foe, [{ do: 'bounceOpponentBrave' }]);
    const u = run(s);
    expect(u.choice).toBeNull();
    expect(u.cards[host]!.braves).toContain(im);
    expect(u.players.p1.hand).not.toContain(im);
  });
  it('รวมร่างสองฝั่ง: ฝั่งซ้าย (Shield แดง/ม่วง/ฟ้า) ไม่กันสีขาว = เล็งผ่านฝั่งซ้ายได้', () => {
    const s = setup();
    const a = put(s, 'p1', DARIU, 1);
    const b = put(s, 'p1', DARIU, 1);
    const im = imagineOn(s, a, 'right', 'เทพมารมายา');
    s.cards[im]!.imagine = { right: a, left: b };
    s.cards[b]!.braves.push(im);
    const foe = put(s, 'p2', CHRIS, 1);
    queue(s, 'p2', foe, [{ do: 'bounceOpponentBrave' }]);
    let u = run(s);
    expect(u.choice?.kind).toBe('card');
    u = choose(u, im);
    expect(u.players.p1.hand).toContain(im);
  });
  it('เลือกเป้าได้เฉพาะเบรฟที่ผู้รวมร่างไม่มี Shield สีนั้น', () => {
    const s = setup();
    const a = put(s, 'p1', DARIU, 1);
    const b = put(s, 'p1', DARIU, 1);
    // เทพมารมายาฝั่งขวาบน a ให้ Shield ขาว · เบรฟฝั่งซ้ายบน b = ไม่มี Shield ขาว
    const im = imagineOn(s, a, 'right', 'เทพมารมายา');
    const other = imagineOn(s, b, 'left', 'สุดยอด-เทพมารอัคคี');
    const foe = put(s, 'p2', CHRIS, 1);
    queue(s, 'p2', foe, [{ do: 'bounceOpponentBrave' }]);
    const u = run(s);
    // เหลือเป้าเดียว (เบรฟบน b) = ถามเลือกเฉพาะใบนั้น
    expect(u.choice?.kind).toBe('card');
    expect((u.choice as { candidates: string[] }).candidates).toEqual([other]);
    expect(u.cards[a]!.braves).toContain(im);
  });
});

describe('ฮอร์เน็ตส์ผู้ใช้หอก: 「…で召喚されたとき」 ไม่ใช่ 【召喚時】 (ผู้เล่นแจ้ง 86.8.6)', () => {
  it('ออสเทียอยู่บนสนาม: อัญเชิญด้วย Quick ในแอทแท็คสเต็ปยังจั่ว 2 ทิ้ง 1', () => {
    let s = setup();
    put(s, 'p1', no('เมืองท่าทหาร ออสเทีย'), 0);
    const atk = put(s, 'p1', DARIU, 1);
    const h = card(s, 'p1', no('ฮอร์เน็ตส์ผู้ใช้หอก'), 'hand');
    s = attack(s, atk);
    if (s.battle!.flash!.priority === 'p2') s = act(s, { type: 'passFlash', player: 'p2' });
    const hand0 = s.players.p1.hand.length;
    s = summon(s, h);
    expect(s.choice?.kind).toBe('card'); // ทิ้งการ์ดในมือ 1 ใบ
    s = choose(s, s.players.p1.hand[0]!);
    expect(s.players.p1.hand.length).toBe(hand0 - 1 + 2 - 1);
  });
});

describe('ฟรุตเซล นานาบะ Mealtiply "คอสต์ 2/4/6" + เคียว-ฮอร์น (ถือว่าคอสต์ 4) (ผู้เล่นแจ้ง 86.8.6)', () => {
  it('เปิดเจอเคียว-ฮอร์น = อัญเชิญได้', () => {
    let s = setup();
    const nana = put(s, 'p1', no('ฟรุตเซล นานาบะ'), 1);
    const kyo = card(s, 'p1', no('ฟรุตเซล เคียว-ฮอร์น'), 'deck');
    queue(s, 'p1', nana, [{ do: 'revealSummon', count: 2, filter: { types: ['spirit'], family: 'แปรรูป', costs: [2, 4, 6] }, max: 1, rest: 'trash', mealtiply: true }]);
    s = run(s);
    s = resolve(s, [kyo]);
    expect(s.players.p1.field).toContain(kyo);
  });
});

describe('Lv สูงสุด "จนจบการต่อสู้" หมดเมื่อจบการต่อสู้ (ผู้เล่นแจ้ง 86.8.6: กรีด-ด็อก)', () => {
  it('โจมตีครั้งที่สองของตัวเดิมในเทิร์นเดียวกัน = กลับเป็นเลเวลตามคอร์', () => {
    let s = setup();
    const a = put(s, 'p1', DARIU, 1);
    s = attack(s, a);
    // เทพมารคำราม: [เมื่อโจมตี] Lv สูงสุดจนจบการต่อสู้ (ผล step maxLevelThisTurn untilBattleEnd)
    s.maxLevelTurn = [{ player: 'p1', turn: s.turn, cardId: a, battleOf: a }];
    expect(cardLevel(s, db, a)).toBe(3);
    s = finishBattle(s);
    expect(cardLevel(s, db, a)).toBe(1);
    s.cards[a]!.state = 'refresh';
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: a });
    expect(cardLevel(s, db, a)).toBe(1);
  });
});

describe('อิมาจิน [รวมร่างซ้าย] Ultra Shield ป้องกันผู้รวมร่างฝั่งซ้าย (ผู้เล่นแจ้ง 86.8.6: เทพมารเครื่องกล)', () => {
  it('มุโดเนีย (เหลือง) ส่งคอร์ออก: เล็งได้แค่ผู้รวมร่างฝั่งขวา', () => {
    let s = setup();
    const right = put(s, 'p1', DARIU, 1);
    const left = put(s, 'p1', DARIU, 1);
    const im = imagineOn(s, right, 'right', 'เทพมารเครื่องกล');
    s.cards[im]!.imagine = { right, left };
    s.cards[left]!.braves.push(im);
    const foe = put(s, 'p2', no('[หกเจ้าหญิงเซ็นโงคุ] มุโดเนีย'), 1);
    queue(s, 'p2', foe, [{ do: 'removeOpponentCores', count: 1 }]);
    s = run(s);
    if (s.choice?.kind === 'card') expect(s.choice.candidates).not.toContain(left);
    s = resolve(s);
    expect(s.cards[left]!.cores).toHaveLength(1);
  });
});

describe('อิมาจินรวมร่างสองฝั่ง: Shield แต่ละฝั่งป้องกันผู้รวมร่างฝั่งนั้นเสมอ ไม่ขึ้นกับลำดับบนสนาม (ผู้เล่นแจ้ง 86.8.6: เทพมารมายา)', () => {
  it('ผู้รวมร่างฝั่งซ้ายอยู่ก่อนบนสนาม: ฝั่งขวายังกันเมจิคสีเหลือง', () => {
    let s = setup();
    const left = put(s, 'p1', DARIU, 1);
    const right = put(s, 'p1', DARIU, 1);
    const im = imagineOn(s, right, 'right', 'เทพมารมายา');
    s.cards[im]!.imagine = { right, left };
    s.cards[left]!.braves.push(im);
    const foe = put(s, 'p2', no('โยไร สปาร์ค'), 0);
    s.players.p2.field = s.players.p2.field.filter((x) => x !== foe);
    s.players.p2.trashCards.push(foe);
    queue(s, 'p2', foe, [{ do: 'debuffChosenOpponent', amount: 5000, filter: { types: ['spirit'] }, count: 2 }]);
    s = run(s);
    if (s.choice?.kind === 'card' || s.choice?.kind === 'multiCard') expect(s.choice.candidates).not.toContain(right);
    s = resolve(s);
    expect(currentBp(s, db, right)).toBeGreaterThanOrEqual(3000);
  });
});

describe('ราบิคริสต้า "ไม่ถูกป้องกันโดยสปิริตสีแดง/ม่วง" = อัลติเมทสีแดงป้องกันได้ (ผู้เล่นแจ้ง 86.8.7)', () => {
  it('อัลติเมทสีแดงป้องกันได้ · สปิริตสีแดงป้องกันไม่ได้', () => {
    let s = setup();
    const rabbit = put(s, 'p1', no('ราบิคริสต้า'), 1);
    const redSpirit = put(s, 'p2', DARIU, 1);
    const redUlt = put(s, 'p2', no('อัลติเมท เบรดร้า'), 1);
    s = attack(s, rabbit);
    s = passFlashes(s);
    expect(s.battle?.step).toBe('declareBlock');
    const ok = blockersFor(s, db, 'p2');
    expect(ok).toContain(redUlt);
    expect(ok).not.toContain(redSpirit);
  });
});

describe('ต้นปีกสวรรค์เหนือเมฆขาว Lv2: คู่แข่งจั่วด้วยเอฟเฟกต์สปิริต = ใบละ 1 ตัวเสื่อมสภาพ (ผู้เล่นแจ้ง 86.8.7)', () => {
  it('ฮอร์เน็ตส์จั่ว 2 ใบ = เสื่อมสภาพสปิริตคู่แข่ง 2 ตัว · เมจิคจั่ว = ไม่ทำงาน', () => {
    let s = setup();
    put(s, 'p1', no('ต้นปีกสวรรค์เหนือเมฆขาว'), 2);
    const a = put(s, 'p2', DARIU, 1);
    const b = put(s, 'p2', DARIU, 1);
    const src = put(s, 'p2', no('ฮอร์เน็ตส์ผู้ใช้หอก'), 1);
    queue(s, 'p2', src, [{ do: 'draw', count: 2 }]);
    s = resolve(run(s), [a, b]);
    expect(s.cards[a]!.state).toBe('exhausted');
    expect(s.cards[b]!.state).toBe('exhausted');
    let t = setup();
    put(t, 'p1', no('ต้นปีกสวรรค์เหนือเมฆขาว'), 2);
    const c = put(t, 'p2', DARIU, 1);
    const mag = card(t, 'p2', no('อีวิลดรอว์'), 'hand');
    queue(t, 'p2', mag, [{ do: 'draw', count: 1 }]);
    t = resolve(run(t), [c]);
    expect(t.cards[c]!.state).toBe('refresh');
  });
});

describe('มุโดว Soul Drive "ต่อจำนวน Lv" นับ Lv ก่อนนำโซลคอร์ออก (Q&A ทางการ Q19432 · ผู้เล่นแจ้ง 86.8.8)', () => {
  it('4 คอร์รวมโซลคอร์ (Lv4) = ส่งคอร์คู่แข่งไปวอยด์ 8 เม็ด', () => {
    let s = setup();
    const mudou = put(s, 'p1', no('หกขุนศึกเซ็นโงคุ มุโดว'), 4, true);
    trashCores(s, 'p2', 10);
    queue(s, 'p1', mudou, [{ do: 'soulToVoid' }, { do: 'removeOpponentCores', count: 2, to: 'void', filter: { types: ['spirit'] }, withTrash: true, per: { selfLevel: true } } as Step]);
    s = resolve(run(s));
    expect(s.players.p2.trashCores).toHaveLength(2);
  });
});

describe('"ทำลายเบรฟที่รวมร่างอยู่ของคู่แข่ง" รวมเบรฟของอัลติเมทรวมร่าง (ผู้เล่นแจ้ง 86.8.9: เทพมารแดง)', () => {
  it('อัญเชิญเทพมารแดง: ทำลายเบรฟที่รวมร่างกับอัลติเมทของคู่แข่งได้', () => {
    let s = setup();
    const ult = put(s, 'p2', no('อัลติเมท เบรดร้า'), 1);
    const brave = card(s, 'p2', no('ดาบราชาดารา อัลเฟกก้า'), 'hand');
    s.players.p2.hand = s.players.p2.hand.filter((x) => x !== brave);
    s.cards[ult]!.braves.push(brave);
    const red = card(s, 'p1', no('เทพมารแดง'), 'hand');
    s = summon(s, red, 0);
    s = resolve(s, [brave]);
    expect(s.cards[ult]!.braves).not.toContain(brave);
    expect(s.players.p2.trashCards).toContain(brave);
  });
});

describe('Ultra Shield ไม่กันเอฟเฟกต์ของเบรฟ (คู่มือทางการ Q&A เบรฟ Q2 · ผู้เล่นแจ้ง 86.8.9)', () => {
  it('เทพมารเขียว (เบรฟ) นำสปิริตที่มี Ultra Shield สีเขียวกลับขึ้นมือได้', () => {
    let s = setup();
    const host = put(s, 'p2', DARIU, 1);
    s.cards[host]!.state = 'exhausted';
    imagineOn(s, host, 'right', 'เทพมารมายา'); // Ultra Shield เขียว/ขาว/เหลือง
    const green = card(s, 'p1', no('เทพมารเขียว'), 'hand');
    s = summon(s, green, 0);
    s = resolve(s, [host]);
    expect(s.players.p2.hand).toContain(host);
  });
  it('Heavy Shield (เขียนเบรฟ) ยังกันเอฟเฟกต์ของเบรฟ', () => {
    let s = setup();
    const heavy = put(s, 'p2', no('จักรกลรบลำดับที่สี่ ทรูด'), 3);
    s.cards[heavy]!.state = 'exhausted';
    const green = card(s, 'p1', no('เทพมารเขียว'), 'hand');
    s = summon(s, green, 0);
    s = resolve(s, [heavy]);
    expect(s.players.p2.field).toContain(heavy);
  });
});

describe('แจนนู คริสต์มาส: มีแค่แจนนู + เรย์-โอบะ = เรย์-โอบะเจ็มเหลือง 3 (ผู้เล่นแจ้ง 86.8.9)', () => {
  it('แอทแท็คสเต็ปของเรา: เรย์-โอบะ 3 เม็ด · ไม่ใช่ 2 จากบรรทัดแรก', async () => {
    const { symbolOverrideOf } = await import('../src/rules');
    let s = setup();
    put(s, 'p1', no('[คริสต์มาสปาร์ตี้] แจนนู-ดรานิเอส'), 5);
    const rei = put(s, 'p1', no('[คริสต์มาสปาร์ตี้] เรย์-โอบะ'), 1);
    s = attack(s, rei);
    expect(symbolOverrideOf(s, db, rei)).toMatchObject({ color: 'yellow', count: 3 });
  });
});

describe('มังกรต้นกำเนิดแห่งสีฟ้า แพนเจีย (BS36-XX02): เน็กซัสที่มีคอร์ = สปิริตในแอทแท็คสเต็ป', () => {
  it('เมนสเต็ป = เน็กซัส (ไม่รับผลเอฟเฟกต์คู่แข่ง) · แอทแท็คสเต็ป = สปิริต Lv1 BP20000 [สิบมงกุฎ] โจมตีได้', async () => {
    const R = await import('../src/rules');
    let s = setup();
    put(s, 'p1', no('มังกรต้นกำเนิดแห่งสีฟ้า แพนเจีย'), 2);
    const nx = put(s, 'p1', no('No.12 เธาซันด์ลีฟ'), 1);
    const foe = put(s, 'p2', DARIU, 1);
    // เมนสเต็ป: ยังเป็นเน็กซัส · ไม่รับผลเอฟเฟกต์ของคู่แข่ง
    expect(R.isSpiritCard(s, db, nx)).toBe(false);
    expect(R.effectBlocker(s, db, foe, nx)).not.toBeNull();
    s = act(s, { type: 'endMain', player: 'p1' });
    expect(R.isSpiritCard(s, db, nx)).toBe(true);
    expect(R.cardLevel(s, db, nx)).toBe(1);
    expect(R.currentBp(s, db, nx)).toBe(20000);
    expect(R.fieldCost(s, db, nx)).toBe(6);
    expect(R.cardFamilies(s, db, nx)).toEqual(['สิบมงกุฎ']);
    expect(R.effectsNegated(s, db, nx)).toBe(true);
    // ถือว่าเป็นสปิริตแล้ว = ไม่ใช่ "เน็กซัส" ที่ได้รับการป้องกันจากบรรทัดแรก
    expect(R.effectBlocker(s, db, foe, nx)).toBeNull();
    expect(R.canAttackWith(s, db, nx)).toBe(true);
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: nx });
    expect(s.battle?.attackerId).toBe(nx);
    expect(s.cards[nx]!.state).toBe('exhausted');
  });
  it('เน็กซัสไม่มีคอร์ = ไม่เป็นสปิริต · Lv1 (คอร์ 1 เม็ดของแพนเจีย) = ไม่ทำงาน', async () => {
    const R = await import('../src/rules');
    let s = setup();
    put(s, 'p1', no('มังกรต้นกำเนิดแห่งสีฟ้า แพนเจีย'), 2);
    const empty = put(s, 'p1', no('No.12 เธาซันด์ลีฟ'), 0);
    s = act(s, { type: 'endMain', player: 'p1' });
    expect(R.isSpiritCard(s, db, empty)).toBe(false);
    let t = setup();
    put(t, 'p1', no('มังกรต้นกำเนิดแห่งสีฟ้า แพนเจีย'), 1);
    const nx = put(t, 'p1', no('No.12 เธาซันด์ลีฟ'), 1);
    t = act(t, { type: 'endMain', player: 'p1' });
    expect(R.isSpiritCard(t, db, nx)).toBe(false);
  });
});

describe('"ในเทิร์นนี้ Lv คอสต์ +N" ถูกกันด้วย Ultra Shield (ผู้เล่นแจ้ง 86.8.8: วิสทีเรีย)', () => {
  it('วิสทีเรีย (ม่วง) Lv คอสต์ +2: สปิริตที่มี Ultra Shield ม่วงไม่สูญสลาย · ตัวอื่นสูญสลาย', () => {
    let s = setup();
    const wis = put(s, 'p1', no('จักรพรรดิจันทร์บาน อัลติเมท วิสทีเรีย'), 1);
    const plain = put(s, 'p2', DARIU, 1);
    const shielded = put(s, 'p2', no('นอร์เทิร์นเบียร์ด'), 2);
    queue(s, 'p1', wis, [{ do: 'levelCostBoostThisTurn', filter: { types: ['spirit'] }, amount: 2 } as Step]);
    s = resolve(run(s));
    expect(s.players.p2.field).not.toContain(plain);
    expect(s.players.p2.field).toContain(shielded);
  });
});

// ตรวจภาค Double Drive (docs/plans/double-drive-audit) · BS38
describe('BS38 ตรวจเทียบข้อความการ์ด', () => {
  const immune = (s: GameState, id: string) => {
    s.turnImmune = [...(s.turnImmune ?? []), { cardId: id, turn: s.turn }];
  };

  it('มังกรปีกดำ เบิร์น-โครว์ [รวมร่างซ้าย]: นำคอร์ของสปิริตคู่แข่งไม่ได้ = ไม่จั่ว', () => {
    let s = setup();
    const host = put(s, 'p1', DARIU, 1);
    imagineOn(s, host, 'left', 'มังกรปีกดำ เบิร์น-โครว์');
    immune(s, put(s, 'p2', DARIU, 3));
    const hand = s.players.p1.hand.length;
    s = resolve(attack(s, host), [], 'นำคอร์');
    expect(s.players.p1.hand.length).toBe(hand);
  });

  it('มังกรสี่อัศวินลำดับที่ห้า บลูไรเดอร์: ส่งคอร์ของสปิริตคู่แข่งลงแทรชไม่ได้ = ไลฟ์คู่แข่งไม่ลด', () => {
    let s = setup();
    put(s, 'p1', no('มังกรสี่อัศวินลำดับที่ห้า บลูไรเดอร์'), 2);
    for (const n of ['เรดไรเดอร์', 'ไวท์ไรเดอร์', 'แบล็คไรเดอร์']) put(s, 'p1', no(`มังกรสี่อัศวินลำดับที่ห้า ${n}`), 1);
    immune(s, put(s, 'p2', DARIU, 3));
    const life = s.players.p2.life.length;
    s = act(act(s, { type: 'endMain', player: 'p1' }), { type: 'endAttackStep', player: 'p1' });
    s = resolve(s, [], 'ส่งคอร์');
    expect(s.players.p2.life.length).toBe(life);
  });

  it('อัศวินลำดับที่แปด บลูเฮด: เสื่อมสภาพสปิริตคู่แข่งไม่ได้ = ไม่ได้คอร์จากวอยด์', () => {
    let s = setup();
    const a = put(s, 'p1', no('อัศวินลำดับที่แปด บลูเฮด'), 1);
    immune(s, put(s, 'p2', DARIU, 1));
    const reserve = s.players.p1.reserve.length;
    s = resolve(attack(s, a), [], 'เสื่อมสภาพ');
    expect(s.players.p1.reserve.length).toBe(reserve);
  });

  it('หอดูดาวเซ็กสแตนท์ Lv2: เบรฟเผ่า [วิญญาณดวงดาว] ที่อัญเชิญในรูปแบบสปิริต ≠ สปิริตถูกอัญเชิญ = ไม่ทำลาย (ルールマニュアル ブレイヴ · ผู้เล่นรายงาน 86.9.1)', () => {
    let s = setup();
    put(s, 'p1', no('หอดูดาวเซ็กสแตนท์'), 2);
    seal(s, 'p1');
    const ult = put(s, 'p2', no('สวรรค์เหล็กกล้าสูงสุด บัฟฟาแคนนอน'), 1);
    s.cards[ult]!.state = 'exhausted';
    const pc = card(s, 'p1', no('มังกรปืนใหญ่วิหคเพลิง ฟีนิกซ์-แคนนอน (REVIVAL)'), 'hand');
    s = resolve(summon(s, pc));
    expect(s.players.p1.field).toContain(pc);
    expect(s.players.p2.field).toContain(ult);
  });
});

describe('อวาลานช์-ไบซัน -โหมดป้อมปราการ- (ผู้เล่นรายงาน 86.8.13)', () => {
  it('Lv2 เบิร์สไบซันถูกคู่แข่งทิ้งในแอทแท็คสเต็ปของคู่แข่ง = สั่งใช้ได้ และไลฟ์ถือว่าเป็น 3 (การ์ดจริง「そのバーストが…ライフを3として発揮」) → อัญเชิญได้แม้ไลฟ์ 5', () => {
    let s = setup();
    const moa = put(s, 'p1', no('แบทเทิลชิพ-โมอา'), 1);
    put(s, 'p2', no('อวาลานช์-ไบซัน -โหมดป้อมปราการ-'), 1); // Lv2
    const bison = card(s, 'p2', no('สิบสองจักรพรรดิเทพแห่งปีฉลู อวาลานช์-ไบซัน'), 'hand');
    s.players.p2.hand.pop();
    s.players.p2.burst = bison;
    expect(s.players.p2.life.length).toBe(5);
    s = attack(s, moa);
    s = option(s, 'สั่งใช้ Burst (ไม่สนเงื่อนไข)');
    s = resolve(s);
    expect(s.players.p2.field).toContain(bison);
  });
});
