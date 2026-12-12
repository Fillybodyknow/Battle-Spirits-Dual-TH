import { describe, expect, it } from 'vitest';
import { loadAllCards, loadSD35Cards } from '@bs/cards';
import type { Step } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src';
import { isSealed } from '../src/rules';

const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const DARIU = no('มุฉะดาริว'); // สีแดง คอสต์ 1 BP 3000 (Core 1/3/5) ไม่มีเอฟเฟกต์
const MISTRAL = 'สิบสองจักรพรรดิเทพแห่งปีเถาะ มิสทรัล-บิท';

function setup(): GameState {
  const deck = Array<string>(40).fill(DARIU);
  return createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 12, firstPlayerSkipsAttackStep: false } }).state;
}
let seq = 0;
/** วางการ์ดบนสนาม · soul = คอร์เม็ดแรกเป็นโซลคอร์ของผู้เล่น (ย้ายโซลคอร์เดิมจากรีเสิร์ฟมาใช้) */
function put(s: GameState, player: PlayerId, cardNo: string, cores: number, soul = false): string {
  const id = `t35-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `t35-core-${++seq}`;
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
function card(s: GameState, player: PlayerId, cardNo: string, zone: 'hand' | 'trashCards'): string {
  const id = `t35-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player][zone].push(id);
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
/** ให้คิวเอฟเฟกต์ทำงาน (action ว่างในเมนสเต็ป) */
const run = (s: GameState) => act(s, { type: 'moveCores', player: s.turnPlayer, moves: [] });
const soulOf = (s: GameState, p: PlayerId) => Object.values(s.cores).find((c) => c.owner === p && c.isSoul)!.id;
/** ผ่าน Flash / ไม่ป้องกัน / ไม่ใช้ตัวเลือก จนการต่อสู้จบ */
function finishBattle(s: GameState): GameState {
  for (let i = 0; i < 20 && s.battle; i++) {
    const c = s.choice;
    if (c?.kind === 'option') s = choose(s, Math.max(0, c.options.findIndex((o) => o.startsWith('ไม่'))));
    else if (c) s = choose(s, null);
    else if (s.battle.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    else if (s.battle.step === 'declareBlock') s = act(s, { type: 'noBlock', player: 'p2' });
    else break;
  }
  return s;
}

describe('SD35 (Starter Deck สิบสองจักรพรรดิเทพแห่งปีเถาะ มิสทรัล-บิท · Quick Seal / Leap)', () => {
  it('การ์ดทุกใบผูกสคริปต์ได้ และทุกบรรทัดมีสคริปต์ · ครบ 16 ใบ', () => {
    const cards = loadSD35Cards().all();
    expect(cards).toHaveLength(16);
    for (const c of cards) {
      const covered = new Set(c.abilities.map((a) => a.source));
      c.effects.forEach((_, i) => expect(covered.has(i), `${c.name} บรรทัด ${i + 1}`).toBe(true));
    }
  });

  it('เนซาโดวะ Lv2 ถูกทำลายโดยคู่แข่ง: ส่งคอร์รีเสิร์ฟ 1 เม็ดลงแทรช แล้วกลับขึ้นมือ', () => {
    let s = setup();
    const nz = put(s, 'p1', no('เนซาโดวะ'), 2);
    const foe = put(s, 'p2', DARIU, 1);
    const reserve = s.players.p1.reserve.length;
    const trash = s.players.p1.trashCores.length;
    queue(s, 'p2', foe, [{ do: 'destroyAllOpponent', filter: { types: ['spirit'] } }]);
    s = run(s);
    s = option(s, 'ส่งคอร์ปกติ');
    expect(s.players.p1.hand).toContain(nz);
    expect(s.players.p1.trashCards).not.toContain(nz);
    expect(s.players.p1.reserve.length).toBe(reserve + 2 - 1); // คอร์บนการ์ด 2 กลับรีเสิร์ฟ แล้วจ่าย 1
    expect(s.players.p1.trashCores.length).toBe(trash + 1);
  });

  it('มิสทรัล-บิท [Quick Seal]: อัญเชิญด้วย Quick (วางโซลคอร์จากรีเสิร์ฟ) แล้วนำโซลคอร์บนสปิริตนี้ไปวางที่ไลฟ์ได้', () => {
    let s = setup();
    const atk = put(s, 'p1', DARIU, 1);
    const mb = card(s, 'p1', no(MISTRAL), 'hand');
    const life = s.players.p1.life.length;
    s = act(act(s, { type: 'endMain', player: 'p1' }), { type: 'declareAttack', player: 'p1', attackerId: atk });
    if (s.battle?.flash?.priority === 'p2') s = act(s, { type: 'passFlash', player: 'p2' });
    const res = s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul);
    const soul = soulOf(s, 'p1');
    s = act(s, { type: 'summon', player: 'p1', cardId: mb, payment: res.slice(0, 5), placement: [soul, res[5]!] });
    s = option(s, 'Seal');
    expect(s.players.p1.field).toContain(mb);
    expect(s.cards[mb]!.cores).toHaveLength(1);
    expect(s.players.p1.life).toHaveLength(life + 1);
    expect(s.players.p1.life[0]).toBe(soul);
    expect(isSealed(s, 'p1')).toBe(true);
  });

  it('มิสทรัล-บิท [Quick Seal] ในเมนสเต็ป: อัญเชิญด้วยคอร์จากรีเสิร์ฟเท่านั้น = ใช้ Quick → Seal ได้ (ผู้เล่นแจ้ง 86.8.6)', () => {
    let s = setup();
    const mb = card(s, 'p1', no(MISTRAL), 'hand');
    const life = s.players.p1.life.length;
    const res = s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul);
    const soul = soulOf(s, 'p1');
    s = act(s, { type: 'summon', player: 'p1', cardId: mb, payment: res.slice(0, 5), placement: [soul, res[5]!] });
    s = option(s, 'Seal');
    expect(s.players.p1.life).toHaveLength(life + 1);
    expect(isSealed(s, 'p1')).toBe(true);
  });

  it('มิสทรัล-บิท [Quick Seal] ใช้ซ้ำในหน้าเดียวกัน (db ใช้ร่วมกัน): สคริปต์ในฐานข้อมูลการ์ดไม่ถูกกิน · เกมถัดไปยังถาม Seal (ผู้เล่นแจ้งหลายราย)', () => {
    const quickOf = () => db.get(no(MISTRAL)).abilities.find((a) => a.kind === 'quick') as { then?: unknown[] };
    for (let round = 0; round < 2; round++) {
      let s = setup();
      const mb = card(s, 'p1', no(MISTRAL), 'hand');
      const res = s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul);
      s = act(s, { type: 'summon', player: 'p1', cardId: mb, payment: res.slice(0, 5), placement: [soulOf(s, 'p1'), res[5]!] });
      s = option(s, 'Seal');
      expect(isSealed(s, 'p1')).toBe(true);
      expect(quickOf().then).toHaveLength(1);
    }
  });

  it('มิสทรัล-บิท ในเมนสเต็ป: ใช้คอร์จากสนามร่วมจ่าย = อัญเชิญปกติ ไม่ถาม Seal', () => {
    let s = setup();
    const other = put(s, 'p1', DARIU, 3);
    const mb = card(s, 'p1', no(MISTRAL), 'hand');
    const res = s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul);
    const soul = soulOf(s, 'p1');
    const fieldCore = s.cards[other]!.cores[0]!;
    s = act(s, { type: 'summon', player: 'p1', cardId: mb, payment: [fieldCore, ...res.slice(0, 4)], placement: [soul, res[4]!] });
    expect(s.choice?.kind === 'option' && s.choice.options.some((o) => o.startsWith('Seal'))).toBe(false);
    expect(isSealed(s, 'p1')).toBe(false);
  });

  it('มิสทรัล-บิท [Quick Seal]: ไม่มีโซลคอร์บนสปิริตนี้ = ไม่ถาม Seal', () => {
    let s = setup();
    const atk = put(s, 'p1', DARIU, 2, true); // โซลคอร์อยู่บนตัวอื่น
    const mb = card(s, 'p1', no(MISTRAL), 'hand');
    s = act(act(s, { type: 'endMain', player: 'p1' }), { type: 'declareAttack', player: 'p1', attackerId: atk });
    if (s.battle?.flash?.priority === 'p2') s = act(s, { type: 'passFlash', player: 'p2' });
    const res = s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul);
    s = act(s, { type: 'summon', player: 'p1', cardId: mb, payment: res.slice(0, 5), placement: res.slice(5, 6) });
    expect(s.choice?.kind === 'option' && s.choice.options.some((o) => o.startsWith('Seal'))).toBe(false);
    expect(isSealed(s, 'p1')).toBe(false);
  });

  it('เนซาโดวะ: เลือกส่งโซลคอร์ในรีเสิร์ฟแทนคอร์ปกติได้', () => {
    let s = setup();
    const nz = put(s, 'p1', no('เนซาโดวะ'), 2);
    const foe = put(s, 'p2', DARIU, 1);
    const soul = soulOf(s, 'p1');
    queue(s, 'p2', foe, [{ do: 'destroyAllOpponent', filter: { types: ['spirit'] } }]);
    s = run(s);
    s = option(s, 'ส่ง (โซลคอร์)');
    expect(s.players.p1.hand).toContain(nz);
    expect(s.players.p1.trashCores).toContain(soul);
  });

  it('มิสทรัล-บิท Leap (ระหว่าง Seal · Lv2): นำสปิริตเสื่อมสภาพของคู่แข่งขึ้นมือ → ไลฟ์คู่แข่ง 1 ไปรีเสิร์ฟ + วางคอร์บนจักรพรรดิเทพ/สิบมงกุฎทุกตัว', () => {
    let s = setup();
    const mb = put(s, 'p1', no(MISTRAL), 2);
    const crown = put(s, 'p1', no('สัตว์กระโดดลำดับที่สอง ดร็อปล็อป'), 1);
    const foe = put(s, 'p2', DARIU, 1);
    s.cards[foe]!.state = 'exhausted';
    // ระหว่าง Seal: โซลคอร์ของ p1 อยู่ในไลฟ์
    const sc = soulOf(s, 'p1');
    s.players.p1.reserve = s.players.p1.reserve.filter((c) => c !== sc);
    s.players.p1.life.unshift(sc);
    const oppLife = s.players.p2.life.length;
    s = act(act(s, { type: 'endMain', player: 'p1' }), { type: 'declareAttack', player: 'p1', attackerId: mb });
    s = option(s, 'Leap');
    s = choose(s, foe);
    expect(s.players.p2.hand).toContain(foe);
    expect(s.players.p2.life).toHaveLength(oppLife - 1);
    expect(s.cards[mb]!.cores).toHaveLength(3);
    expect(s.cards[crown]!.cores).toHaveLength(2);
  });

  it('เฟลมมิชเบส Lv2: การโจมตีของสปิริตเผ่า [หมู่ภมร] ทำให้ไลฟ์คู่แข่งลด = คอร์ไลฟ์คู่แข่งอีก 1 เม็ดไปรีเสิร์ฟ', () => {
    let s = setup();
    put(s, 'p1', no('สัตว์กระโดดยักษ์ เฟลมมิชเบส'), 3);
    const atk = put(s, 'p1', no('มุซาซาบี'), 1);
    const oppLife = s.players.p2.life.length;
    s = act(act(s, { type: 'endMain', player: 'p1' }), { type: 'declareAttack', player: 'p1', attackerId: atk });
    s = finishBattle(s);
    expect(s.players.p2.life).toHaveLength(oppLife - 2);
  });

  it('เฟลมมิชเบส: ผู้โจมตีที่ไม่ใช่เผ่า [หมู่ภมร]/[กรงเล็บวิหค] ไม่ทำงาน', () => {
    let s = setup();
    put(s, 'p1', no('สัตว์กระโดดยักษ์ เฟลมมิชเบส'), 3);
    const atk = put(s, 'p1', DARIU, 1);
    const oppLife = s.players.p2.life.length;
    s = act(act(s, { type: 'endMain', player: 'p1' }), { type: 'declareAttack', player: 'p1', attackerId: atk });
    s = finishBattle(s);
    expect(s.players.p2.life).toHaveLength(oppLife - 1);
  });

  it('ไวลด์ไรด์: ในเทิร์นนี้ สปิริตที่เลือก BP+3000 และทำลายเฉพาะสปิริตคู่แข่งด้วยการเทียบ BP = ฟื้นสภาพ', () => {
    let s = setup();
    const atk = put(s, 'p1', DARIU, 1); // BP 3000
    const blocker = put(s, 'p2', DARIU, 3); // Lv2 BP 5000
    const wr = card(s, 'p1', no('ไวลด์ไรด์'), 'hand');
    queue(s, 'p1', wr, [{ do: 'buffChosen', amount: 3000, ally: true }, { do: 'refreshOnWinChosenThisTurn' }]);
    s = run(s);
    if (s.choice?.kind === 'card') s = choose(s, atk);
    s = act(act(s, { type: 'endMain', player: 'p1' }), { type: 'declareAttack', player: 'p1', attackerId: atk });
    for (let i = 0; i < 5 && s.battle?.flash; i++) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: blocker });
    s = finishBattle(s);
    expect(s.players.p2.field).not.toContain(blocker);
    expect(s.cards[atk]!.state).toBe('refresh');
  });

  it('เกาะเดียร์ไชลด์: สปิริตคอสต์ไม่เกิน 5 ที่ไม่มีเผ่า [หมู่ภมร]/[กรงเล็บวิหค] ลงสนามในรูปแบบเสื่อมสภาพ', () => {
    let s = setup();
    put(s, 'p2', no('No.46 เกาะเดียร์ไชลด์'), 0);
    const d = card(s, 'p1', DARIU, 'hand');
    const m = card(s, 'p1', no('มุซาซาบี'), 'hand');
    const res = s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul);
    s = act(s, { type: 'summon', player: 'p1', cardId: d, payment: res.slice(0, 1), placement: res.slice(1, 2) });
    expect(s.cards[d]!.state).toBe('exhausted');
    s = act(s, { type: 'summon', player: 'p1', cardId: m, payment: res.slice(2, 5), placement: res.slice(5, 6) });
    expect(s.cards[m]!.state).toBe('refresh');
  });
});
