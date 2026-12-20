import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import type { Step } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src';
import { extraSymbols, accelCostDef, accelUsable, baseCost, blockersFor, burstBlocked, currentBp, fieldCost, fieldSymbols, magicBanned, payableCost, quickAbility } from '../src/rules';

const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const DARIU = no('มุฉะดาริว'); // สีแดง คอสต์ 1 BP 3000 (Core 1/3/5) ไม่มีเอฟเฟกต์

function setup(): GameState {
  const deck = Array<string>(40).fill(DARIU);
  return createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 12, firstPlayerSkipsAttackStep: false } }).state;
}
let seq = 0;
function put(s: GameState, player: PlayerId, cardNo: string, cores: number, soul = false): string {
  const id = `t05-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `t05-core-${++seq}`;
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
  const id = `t05-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  if (zone === 'deck') s.players[player].deck.unshift(id);
  else s.players[player][zone].push(id);
  return id;
}
/** คอร์ธรรมดาในแทรชของผู้เล่น n เม็ด */
function trashCores(s: GameState, player: PlayerId, n: number): void {
  for (let i = 0; i < n; i++) {
    const id = `t05-core-${++seq}`;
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

/** ผ่าน Flash จนถึงจังหวะประกาศป้องกัน */
function toBlock(s: GameState): GameState {
  for (let i = 0; i < 10 && s.battle && s.battle.step !== 'declareBlock'; i++) {
    if (s.choice) s = resolve(s);
    else if (s.battle.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    else break;
  }
  return s;
}

const ANN = no('[ชุดนักเรียน] อัน'); // Friend 2/3/4/5 เมื่อโจมตี (Lv1-3) · ทีม PA/ABS
const FUGA = no('[ชุดนักเรียน] ฟูกะ-ริน'); // คอสต์ 1 · ถูกเปิดโดย Friend ของเรา = ขึ้นมือได้
const REI = no('[ชุดนักเรียน] เรย์-โอบะ'); // คอสต์ 4 ดีว่า
const SHOKO = no('[ชุดนักเรียน] โชโกะ'); // คอสต์ 3 ดีว่า
const FRIDA_X = no('[เน็กซ์ดีว่า] ฟรีดา-ไลฟา'); // ทีม ABS · ถูกเปิดโดย Friend ทีมเดียวกัน = Soul Burst ทันที
const GRIFIA = no('[ชุดนักเรียน] กรีเฟีย-ดาร์ค'); // เมื่ออัญเชิญโดย Friend: นำสปิริตคู่แข่งกลับขึ้นมือ + จั่ว 2
const TRIP = no('ทัศนศึกษาแห่งความทรงจำ');

describe('BSC05 Friend', () => {
  it('Friend เปิดสปิริตดีว่าคอสต์ตรง → อัญเชิญไม่จ่ายคอสต์ในรูปแบบเสื่อมสภาพ (ไม่เลือก = ทิ้ง)', () => {
    let s = setup();
    const ann = put(s, 'p1', ANN, 1);
    const shoko = card(s, 'p1', SHOKO, 'deck');
    s = attack(s, ann);
    s = option(s, 'Friend');
    s = option(s, 'Friend: อัญเชิญ');
    s = resolve(s);
    expect(s.players.p1.field).toContain(shoko);
    expect(s.cards[shoko]!.state).toBe('exhausted');

    // ไม่อัญเชิญ = ทิ้ง
    let t = setup();
    const ann2 = put(t, 'p1', ANN, 1);
    const rei = card(t, 'p1', REI, 'deck');
    t = attack(t, ann2);
    t = option(t, 'Friend');
    t = option(t, 'ไม่อัญเชิญ');
    expect(t.players.p1.trashCards).toContain(rei);
  });

  it('คอสต์ไม่ตรง / ไม่ใช่ดีว่า = ทิ้งทันที · การ์ดที่ "ถูกเปิดโดย Friend ขึ้นมือได้" (ฟูกะ-ริน คอสต์ 1)', () => {
    let s = setup();
    const ann = put(s, 'p1', ANN, 1);
    const top = s.players.p1.deck[0]!; // มุฉะดาริว (ไม่ใช่ดีว่า)
    s = attack(s, ann);
    s = option(s, 'Friend');
    expect(s.players.p1.trashCards).toContain(top);

    let t = setup();
    const ann2 = put(t, 'p1', ANN, 1);
    const fuga = card(t, 'p1', FUGA, 'deck');
    t = attack(t, ann2);
    t = option(t, 'Friend');
    t = option(t, 'ขึ้นมือ');
    expect(t.players.p1.hand).toContain(fuga);
  });

  it('เน็กซ์ดีว่า ฟรีดา-ไลฟา ถูกเปิดโดย Friend ทีมเดียวกัน = Soul Burst ทันที (อัญเชิญ + นำสปิริตคู่แข่ง BP ไม่เกิน 8000 กลับขึ้นมือ)', () => {
    let s = setup();
    const ann = put(s, 'p1', ANN, 1);
    const opp = put(s, 'p2', DARIU, 1);
    const frida = card(s, 'p1', FRIDA_X, 'deck');
    s = attack(s, ann);
    s = option(s, 'Friend');
    s = resolve(s, [opp]);
    expect(s.players.p1.field).toContain(frida);
    expect(s.cards[frida]!.state).toBe('exhausted');
    expect(s.players.p2.hand).toContain(opp);
  });

  it('กรีเฟีย-ดาร์ค ที่อัญเชิญโดย Friend: เอฟเฟกต์ "เมื่อถูกอัญเชิญโดย On Stage / Friend" ทำงาน', () => {
    let s = setup();
    const ann = put(s, 'p1', ANN, 1);
    const opp = put(s, 'p2', DARIU, 1);
    card(s, 'p1', GRIFIA, 'deck');
    const hand = s.players.p1.hand.length;
    s = attack(s, ann);
    s = option(s, 'Friend');
    s = option(s, 'Friend: อัญเชิญ');
    s = resolve(s, [opp]);
    expect(s.players.p2.hand).toContain(opp);
    expect(s.players.p1.hand.length).toBe(hand + 2);
  });

  it('ทัศนศึกษาแห่งความทรงจำ Lv1: การ์ดที่ Friend ทิ้ง → ขึ้นมือแทน', () => {
    let s = setup();
    const ann = put(s, 'p1', ANN, 1);
    put(s, 'p1', TRIP, 0);
    const top = s.players.p1.deck[0]!;
    s = attack(s, ann);
    s = option(s, 'Friend');
    expect(s.players.p1.hand).toContain(top);
  });
});

const NANAKA_GB = no('[แกรนด์บลู] นานากะ-ชิโรนากะ');
const RAQUEL = no('[ชุดนักเรียน] ราเควลกระเป๋าเพนตัน');
const PENTAN = db.all().find((c) => c.type === 'spirit' && c.name.includes('เพนตัน') && !c.family.includes('ดีว่า'))!.cardNo;
const HOKUTO_RS = no('[เรดสตาร์] โฮคุโตะ-อพอลโลเนีย');
const LORIA_SG = no('[ไชเกิร์ล] ลอเรีย-ชีปส์');
const SEXIA_X = no('[เทพดีว่า] เซ็กเซีย-เท็นมะ');
const FLAM_X = no('[สี่แม่มดแห่งสถาบัน] ฟลาม-แซนดรีอา');
const SAWAEL = no('[นักเรียนย้ายใหม่ปริศนา] ซาวาเอล');
const CASSIE = no('[ชุดนักเรียน] แคธี่-เรม');
const NEY = no('[ชุดนักเรียน] เน-รันเทล'); // ทีม TG
const RIOL = no('[ชุดนักเรียน] ริโอล-ทีดา'); // ทีม PA/SH
const LOVE = no('เลิฟวินด์ส');

describe('BSC05 การ์ดอื่น', () => {
  it('นานากะ แกรนด์บลู (Soul Burst ผ่าน Friend): นำสปิริตที่ไม่มีทีม แอปโซลูท ของผู้เล่นทุกคนกลับขึ้นมือ', () => {
    let s = setup();
    const ann = put(s, 'p1', ANN, 1); // ทีม PA/ABS = อยู่ต่อ
    const mine = put(s, 'p1', DARIU, 1);
    const opp = put(s, 'p2', DARIU, 1);
    const gb = card(s, 'p1', NANAKA_GB, 'deck');
    s = attack(s, ann);
    s = option(s, 'Friend');
    s = resolve(s);
    expect(s.players.p1.field).toContain(gb);
    expect(s.players.p1.field).toContain(ann);
    expect(s.players.p1.hand).toContain(mine);
    expect(s.players.p2.hand).toContain(opp);
  });

  it('ราเควลกระเป๋าเพนตัน: เปิดใบบนสุด สปิริต "เพนตัน" อัญเชิญเสื่อมสภาพ (ไม่ใช่ Friend)', () => {
    let s = setup();
    const r = put(s, 'p1', RAQUEL, 1);
    const p = card(s, 'p1', PENTAN, 'deck');
    s = attack(s, r);
    s = option(s, 'เปิดการ์ด');
    s = resolve(s, [p]);
    expect(s.players.p1.field).toContain(p);
    expect(s.cards[p]!.state).toBe('exhausted');
  });

  it('โฮคุโตะ เรดสตาร์: BP-5000 + 2000 ต่อสปิริตทีม ไชนี่ฮาร์ท', () => {
    let s = setup();
    const h = put(s, 'p1', HOKUTO_RS, 3); // Lv2 ทีม SH (1 ตัว)
    put(s, 'p1', RIOL, 1); // SH อีก 1 ตัว
    // สปิริต BP สูง (Lv1 ≥ 12000 · ไม่มีเอฟเฟกต์) = เหลือ BP หลังโดน
    const BIG = db.all().find((c) => c.type === 'spirit' && (c.levels[0]?.bp ?? 0) >= 12000 && c.abilities.length === 0)!;
    const big = put(s, 'p2', BIG.cardNo, BIG.levels[0]!.cores);
    const before = currentBp(s, db, big);
    s = attack(s, h);
    s = resolve(s, [big]);
    // 5000 + 2 ตัว (โฮคุโตะ + ริโอล) × 2000 = 9000
    expect(currentBp(s, db, big)).toBe(before - 9000);
  });

  it('ลอเรีย ไชเกิร์ล: ไลฟ์จะลดจากการโจมตี = กลับใต้สุดเด็คแทนได้', () => {
    let s = setup();
    const atk = put(s, 'p1', DARIU, 1);
    const loria = put(s, 'p2', LORIA_SG, 1);
    const life = s.players.p2.life.length;
    s = attack(s, atk);
    for (let i = 0; i < 25 && s.battle; i++) {
      const c = s.choice;
      if (c?.kind === 'option') s = choose(s, Math.max(0, c.options.findIndex((o) => o.startsWith('นำ'))));
      else if (s.battle.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
      else if (s.battle.step === 'declareBlock') s = act(s, { type: 'noBlock', player: 'p2' });
      else break;
    }
    expect(s.players.p2.life.length).toBe(life);
    expect(s.players.p2.deck.at(-1)).toBe(loria);
  });

  it("เซ็กเซีย X Diva's Rush: สปิริตเราทีมต่างกัน 3 ตัว = คู่แข่งป้องกันไม่ได้", () => {
    let s = setup();
    const x = put(s, 'p1', SEXIA_X, 3); // ABS Lv2
    put(s, 'p1', NEY, 1); // TG
    put(s, 'p1', RIOL, 1); // PA/SH
    put(s, 'p2', DARIU, 1);
    expect(blockersFor(toBlock(attack(s, x)), db, 'p2').length).toBe(0);
    const t = setup();
    const x2 = put(t, 'p1', SEXIA_X, 3);
    put(t, 'p1', NEY, 1);
    put(t, 'p2', DARIU, 1);
    expect(blockersFor(toBlock(attack(t, x2)), db, 'p2').length).toBe(1);
  });

  it('ฟลาม X: ต่อเพลง 1 ใบ นำสปิริตคู่แข่งไปใต้สุดเด็ค → เทิร์นถัดไปคู่แข่งจั่วไม่ได้', () => {
    let s = setup();
    const love = card(s, 'p1', LOVE, 'hand');
    s.players.p1.hand = s.players.p1.hand.filter((x) => x !== love);
    s.players.p1.songs = [love];
    const opp = put(s, 'p2', DARIU, 1);
    const f = card(s, 'p1', FLAM_X, 'hand');
    s = summon(s, f);
    s = resolve(s, [opp]);
    expect(s.players.p2.deck.at(-1)).toBe(opp);
    expect(s.drawBans?.some((b) => b.player === 'p2' && b.turn === s.turn + 1)).toBe(true);
  });

  it('ซาวาเอล Lv2: การ์ดที่ Friend ของสปิริตนี้เปิด นำกลับไว้บนสุดเด็คได้', () => {
    let s = setup();
    const sw = put(s, 'p1', SAWAEL, 2);
    const top = s.players.p1.deck[0]!;
    s = attack(s, sw);
    s = option(s, 'Friend');
    s = option(s, 'นำ');
    expect(s.players.p1.deck[0]).toBe(top);
  });

  it('แคธี่-เรม Lv2: แอทแท็คสเต็ปของเรา สปิริตทีม ทไวไลท์โกธิค ได้เจ็มเหลืองต่อเพลง 1 ใบ (ไม่ซ้อนกัน)', () => {
    let s = setup();
    put(s, 'p1', CASSIE, 4);
    put(s, 'p1', CASSIE, 4);
    const ney = put(s, 'p1', NEY, 1);
    const a = card(s, 'p1', LOVE, 'hand');
    const b = card(s, 'p1', LOVE, 'hand');
    s.players.p1.hand = s.players.p1.hand.filter((x) => x !== a && x !== b);
    s.players.p1.songs = [a, b];
    s = act(s, { type: 'endMain', player: 'p1' });
    expect(extraSymbols(s, db, ney).yellow).toBe(2);
  });
});

describe('การห้ามอัญเชิญใช้กับการอัญเชิญด้วยเอฟเฟกต์ (ผู้เล่นแจ้ง 86.8.2)', () => {
  it('SD36 บลัมชันด์ Soul Drive: คู่แข่งอัญเชิญสปิริตจากเด็คด้วยเอฟเฟกต์เมจิคไม่ได้ (การ์ดที่เปิดทิ้งหมด)', () => {
    let s = setup();
    const st = no('[ชุดนักเรียน] โชโกะ');
    s.summonBans = [{ player: 'p1', turn: s.turn, maxCost: 99, types: ['spirit'], untilTurn: s.turn + 1 }];
    const top = card(s, 'p1', st, 'deck');
    queue(s, 'p1', top, [{ do: 'revealSummon', count: 1, filter: { types: ['spirit'] }, max: 1, rest: 'trash' }]);
    s = run(s);
    expect(s.choice).toBeNull();
    expect(s.players.p1.field).not.toContain(top);
    expect(s.players.p1.trashCards).toContain(top);
    // หมดเวลาห้าม = อัญเชิญได้
    let t = setup();
    t.summonBans = [{ player: 'p1', turn: t.turn - 2, maxCost: 99, types: ['spirit'], untilTurn: t.turn - 1 }];
    const top2 = card(t, 'p1', st, 'deck');
    queue(t, 'p1', top2, [{ do: 'revealSummon', count: 1, filter: { types: ['spirit'] }, max: 1, rest: 'trash' }]);
    t = run(t);
    expect(t.choice?.kind).toBe('multiSummon');
  });
});

describe('โปรโม BSC29 / LM16 / PB16', () => {
  const RACOON = no('จักรกลปีมะแมลำดับที่สี่ กลอเรียส-แรคคูน');
  const IMAGINE = db.all().find((c) => c.type === 'brave' && c.family.includes('อิมาจิน') && c.cost <= 5)!.cardNo;
  it('BSC29 Accel: อัญเชิญจากนอกมือ = อัญเชิญเบรฟ [อิมาจิน] ในมือฟรีได้ · จากในมือ = ไม่ถาม', () => {
    let s = setup();
    const r = card(s, 'p1', RACOON, 'hand');
    card(s, 'p1', IMAGINE, 'hand');
    s.shownCards = [r];
    s = summon(s, r);
    expect(s.choice?.kind).toBe('option');
    expect((s.choice as { options: string[] }).options.some((o) => o.includes('อิมาจิน'))).toBe(true);

    let t = setup();
    const r2 = card(t, 'p1', RACOON, 'hand');
    card(t, 'p1', IMAGINE, 'hand');
    t = summon(t, r2);
    expect(t.choice).toBeNull();
  });

  it('LM16 [สาวดาบศักดิ์สิทธิ์] เรย์-โอบะ: แอทแท็คสเต็ปของเรา ไม่ถูกป้องกันโดยสปิริต BP ไม่เกิน 10000', () => {
    let s = setup();
    const rei = put(s, 'p1', no('[สาวดาบศักดิ์สิทธิ์] เรย์-โอบะ'), 1);
    put(s, 'p2', DARIU, 1);
    expect(blockersFor(toBlock(attack(s, rei)), db, 'p2').length).toBe(0);
  });

  it('PB16 เทพมารแสง: รูปแบบสปิริตป้องกันไม่ได้ (การ์ดจริง アタックとブロックができず)', () => {
    let s = setup();
    const atk = put(s, 'p1', DARIU, 1);
    const kou = put(s, 'p2', no('เทพมารแสง'), 1);
    expect(blockersFor(toBlock(attack(s, atk)), db, 'p2')).not.toContain(kou);
  });
});

describe('Seal ตอนโจมตี → เอฟเฟกต์ [ระหว่าง Seal] ในการโจมตีเดียวกัน (กติกา 9-4-1-3 · ผู้เล่นแจ้ง 86.8.3)', () => {
  it('เอ็กซ์ซี้ด: Seal แล้ว Run The Distance ("เมื่อสปิริตของเราโจมตี" ระหว่าง Seal) ทำงานต่อ', () => {
    let s = setup();
    const ex = put(s, 'p1', no('สิบสองจักรพรรดิเทพแห่งปีมะเมีย เอ็กซ์ซี้ด'), 3, true);
    put(s, 'p2', DARIU, 1);
    s = attack(s, ex);
    const seen: string[] = [];
    for (let i = 0; i < 6 && s.choice?.kind === 'option'; i++) {
      const opts = (s.choice as { options: string[] }).options;
      seen.push(...opts);
      const k = opts.findIndex((o) => o.startsWith('Seal'));
      s = choose(s, k >= 0 ? k : Math.max(0, opts.findIndex((o) => o.startsWith('ไม่'))));
    }
    expect(seen.some((o) => o.includes('Run The Distance'))).toBe(true);
  });
});

describe('เอแคลร์-ชิฟฟอน Accel (ผู้เล่นแจ้ง 86.8.4)', () => {
  it('BP-13000 ทั้งหมด ทำลายตัวที่ BP0 → จั่วต่อสปิริตที่ถูกทำลาย', () => {
    let s = setup();
    put(s, 'p2', DARIU, 1);
    put(s, 'p2', DARIU, 1);
    const src = put(s, 'p1', DARIU, 1);
    const hand = s.players.p1.hand.length;
    const def = db.get(no('เทพภูตอาหารเลิศรส เอแคลร์-ชิฟฟอน'));
    const ac = def.abilities.find((a) => a.kind === 'accel');
    if (ac?.kind !== 'accel') throw new Error('no accel');
    queue(s, 'p1', src, ac.steps);
    s = run(s);
    expect(s.players.p2.field.length).toBe(0);
    expect(s.players.p1.hand.length).toBe(hand + 2);
  });

  it('อัลติเมทที่ถูกทำลายไม่นับจั่ว ("ต่อสปิริตที่ถูกทำลาย" · ผู้เล่นแจ้ง 86.8.6)', () => {
    let s = setup();
    put(s, 'p2', DARIU, 1);
    const ult = put(s, 'p2', no('บีทเทิลกอน'), 3);
    const src = put(s, 'p1', DARIU, 1);
    const hand = s.players.p1.hand.length;
    const ac = db.get(no('เทพภูตอาหารเลิศรส เอแคลร์-ชิฟฟอน')).abilities.find((a) => a.kind === 'accel');
    if (ac?.kind !== 'accel') throw new Error('no accel');
    queue(s, 'p1', src, ac.steps);
    s = run(s);
    expect(s.players.p2.field).not.toContain(ult);
    expect(s.players.p1.hand.length).toBe(hand + 1);
  });
});

describe('BSC05 [ทูตเชียร์] มาริโมะ-อีดิส', () => {
  it('อัญเชิญ: ต่อดีว่า 1 ตัว วางคอร์จากวอยด์ 1 เม็ด สูงสุด 5 เม็ด (ผู้เล่นรายงาน 86.9.1: เดิมไม่มีเพดาน)', () => {
    let s = setup();
    const marimo = put(s, 'p1', no('[ทูตเชียร์] มาริโมะ-อีดิส'), 1);
    const diva = db.all().find((c) => c.type === 'spirit' && (c.family ?? []).includes('ดีว่า') && c.name !== '[ทูตเชียร์] มาริโมะ-อีดิส')!.cardNo;
    for (let i = 0; i < 7; i++) put(s, 'p1', diva, 1);
    const before = s.cards[marimo]!.cores.length;
    const ab = db.get(s.cards[marimo]!.cardNo).abilities.find((a) => a.kind === 'trigger' && a.on === 'summon')!;
    queue(s, 'p1', marimo, [...(ab as { steps: Step[] }).steps]);
    s = run(s);
    // ดีว่า 8 ตัว (รวมตัวเอง) แต่สูงสุด 5 เม็ด
    expect(s.cards[marimo]!.cores.length - before).toBe(5);
  });
});
