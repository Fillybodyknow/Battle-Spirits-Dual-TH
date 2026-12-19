import { describe, expect, it } from 'vitest';
import { loadAllCards, loadBSC06Cards } from '@bs/cards';
import type { Step } from '@bs/cards';
import { applyAction, blockersFor, createGame, magicBanned, type Action, type GameState, type PlayerId } from '../src';

const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const DARIU = no('มุฉะดาริว'); // สีแดง คอสต์ 1 BP 3000 (Core 1/3/5) ไม่มีเอฟเฟกต์

function setup(): GameState {
  const deck = Array<string>(40).fill(DARIU);
  return createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 12, firstPlayerSkipsAttackStep: false } }).state;
}
let seq = 0;
function put(s: GameState, player: PlayerId, cardNo: string, cores: number): string {
  const id = `t06-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `t06-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: false };
    return coreId;
  });
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function card(s: GameState, player: PlayerId, cardNo: string, zone: 'hand' | 'trashCards' | 'deck'): string {
  const id = `t06-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  if (zone === 'deck') s.players[player].deck.unshift(id);
  else s.players[player][zone].push(id);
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
const run = (s: GameState) => act(s, { type: 'moveCores', player: s.turnPlayer, moves: [] });
const normal = (s: GameState, p: PlayerId = 'p1') => s.players[p].reserve.filter((c) => !s.cores[c]!.isSoul);
/** ตอบคำถามที่เหลือ: การ์ดใน prefer ก่อน · ตัวเลือกข้อความขึ้นต้นด้วย opt ไม่งั้น "ไม่…" */
function resolve(s: GameState, prefer: string[] = [], opt?: string): GameState {
  for (let i = 0; i < 30 && s.choice && !s.winner; i++) {
    const c = s.choice;
    if (c.kind === 'card') {
      const hit = c.candidates.find((x) => prefer.includes(x));
      s = choose(s, hit ?? (c.optional ? null : c.candidates[0]!));
    } else if (c.kind === 'multiCard') {
      if (c.budget) {
        let sum = 0;
        const want: string[] = [];
        for (const x of prefer) if (c.candidates.includes(x) && sum + (c.budget.values[x] ?? 0) <= c.budget.max) (want.push(x), (sum += c.budget.values[x] ?? 0));
        s = choose(s, { cards: want });
      } else s = choose(s, { cards: [...c.candidates.filter((x) => prefer.includes(x)), ...c.candidates.filter((x) => !prefer.includes(x))].slice(0, c.count) });
    } else if (c.kind === 'multiSummon') {
      s = choose(s, { summons: c.candidates.filter((x) => prefer.length === 0 || prefer.includes(x)).map((cardId) => ({ cardId, cores: [] })) } as never);
    } else if (c.kind === 'placeCores') {
      s = choose(s, { pay: normal(s, c.player).slice(0, Math.max(1, c.min)) });
    } else if (c.kind === 'distribute') {
      s = choose(s, { alloc: { [c.candidates.find((x) => prefer.includes(x)) ?? c.candidates[0]!]: c.total } });
    } else if (c.kind === 'option') {
      const k = opt ? c.options.findIndex((o) => o.startsWith(opt)) : -1;
      s = choose(s, k >= 0 ? k : Math.max(0, c.options.findIndex((o) => o.startsWith('ไม่'))));
    } else break;
  }
  return s;
}
const stepsOf = (name: string, line: number) => {
  const ab = db.get(no(name)).abilities.find((a) => a.source === line) as { steps: Step[] };
  return ab.steps;
};

describe('BSC06 (BSC25 อิมาจินเบรฟ)', () => {
  it('ชุดมีการ์ด 54 ใบ และทุกบรรทัดมีช่องสคริปต์ (attachScripts ไม่โยน error)', () => {
    const set = loadBSC06Cards().all();
    expect(set).toHaveLength(54);
    expect(set.filter((c) => c.type === 'brave')).toHaveLength(12);
    for (const c of set) {
      const covered = new Set(c.abilities.map((a) => a.source));
      c.effects.forEach((_, i) => expect(covered.has(i), `${c.name} บรรทัด ${i + 1}`).toBe(true));
    }
  });

  it('มังกรมหาสงคราม วอร์มองเกอร์: ทำลายกี่ตัวก็ได้ BP รวม ≤10000 แล้วจั่วตามจำนวนที่ทำลาย', () => {
    let s = setup();
    const self = put(s, 'p1', no('มังกรมหาสงคราม วอร์มองเกอร์'), 1);
    const a = put(s, 'p2', DARIU, 1); // 3000
    const b = put(s, 'p2', DARIU, 3); // Lv2
    const hand = s.players.p1.hand.length;
    queue(s, 'p1', self, stepsOf('มังกรมหาสงคราม วอร์มองเกอร์', 0));
    s = resolve(run(s), [a, b]);
    expect(s.players.p2.field).not.toContain(a);
    expect(s.players.p2.field).not.toContain(b);
    expect(s.players.p1.hand.length).toBe(hand + 2);
  });

  it('อสูรศักดิ์สิทธิ์ เอสเปรันซา: สปิริตเผ่า [อสูรราตรี] ของเราถูกเอฟเฟกต์คู่แข่งทำลาย = อัญเชิญจากแทรชได้', () => {
    let s = setup();
    const ally = put(s, 'p1', no('อสูรศักดิ์สิทธิ์ เดสเปเรีย'), 1);
    const esp = card(s, 'p1', no('อสูรศักดิ์สิทธิ์ เอสเปรันซา'), 'trashCards');
    const src = put(s, 'p2', DARIU, 1);
    queue(s, 'p2', src, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }]);
    s = run(s);
    s = resolve(s, [ally], 'อัญเชิญการ์ดนี้');
    expect(s.players.p1.field).toContain(esp);
  });

  it('อิมาจินเบรฟถูกอัญเชิญ: กัลเดียในแทรชอัญเชิญได้ + เน็กซัสเปลวเพลิงทำลาย BP ≤5000', () => {
    let s = setup();
    put(s, 'p1', no('อิมาจินแห่งเปลวเพลิงที่ตื่นขึ้น'), 0);
    const host = put(s, 'p1', no('มังกรมหาสงคราม วอร์มองเกอร์'), 1);
    const galdea = card(s, 'p1', no('อัศวินมังกรเทพมาร กัลเดีย'), 'trashCards');
    const im = card(s, 'p1', no('เทพมารวายุ'), 'hand');
    const foe = put(s, 'p2', DARIU, 1);
    s = act(s, { type: 'summon', player: 'p1', cardId: im, payment: normal(s).slice(0, 5), placement: [], braveOnto: host });
    s = resolve(s, [foe], 'อัญเชิญการ์ดนี้');
    expect(s.players.p2.field).not.toContain(foe);
    expect(s.players.p1.field).toContain(galdea);
  });

  it('นกยูงหงส์ขาว ซิลเวียส: เปิด 6 ใบ อัญเชิญอิมาจินเบรฟไม่จ่ายคอสต์ ที่เหลือทิ้ง', () => {
    let s = setup();
    const self = put(s, 'p1', no('นกยูงหงส์ขาว ซิลเวียส'), 1);
    const im = card(s, 'p1', no('เทพมารอินทรี'), 'deck');
    queue(s, 'p1', self, stepsOf('นกยูงหงส์ขาว ซิลเวียส', 0));
    s = run(s);
    s = option(s, 'เปิดการ์ดบนสุดเด็ค 6 ใบ');
    s = resolve(s, [im]);
    expect(s.players.p1.field).toContain(im);
    expect(s.players.p1.trashCards.length).toBe(5);
  });

  it('ดับเบิลโซนิค: ไม่มีสปิริตรวมร่างกับอิมาจิน = คู่แข่งเลือกเสื่อมสภาพเอง', () => {
    let s = setup();
    const a = put(s, 'p2', DARIU, 1);
    const b = put(s, 'p2', DARIU, 1);
    put(s, 'p2', DARIU, 1);
    const src = card(s, 'p1', no('ดับเบิลโซนิค'), 'hand');
    queue(s, 'p1', src, stepsOf('ดับเบิลโซนิค', 0));
    s = run(s);
    expect(s.choice?.player).toBe('p2');
    s = resolve(s, [a, b]);
    expect(s.cards[a]!.state).toBe('exhausted');
    expect(s.cards[b]!.state).toBe('exhausted');
  });

  // ---------------------------------------------------------------- กลไกใหม่ (บรรทัดที่เคยเป็น null)
  /** ผูกอิมาจินเบรฟ braveNo ฝั่ง side กับ host โดยตรง (รูปแบบเดียวกับ engine: id อยู่ใน braves ของผู้รวมร่าง + card.imagine) */
  const imagineOn = (s: GameState, braveNo: string, sides: Partial<Record<'right' | 'left', string>>): string => {
    const id = `t06-card-${++seq}`;
    s.cards[id] = { id, cardNo: braveNo, owner: 'p1', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [], imagine: sides };
    for (const host of Object.values(sides)) s.cards[host!]!.braves.push(id);
    return id;
  };
  const toAttack = (s: GameState) => act(s, { type: 'endMain', player: 'p1' });
  const attack = (s: GameState, id: string) => act(s, { type: 'declareAttack', player: 'p1', attackerId: id });
  const passAll = (s: GameState) => {
    let x = s;
    while (x.battle?.flash && !x.choice) x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
    return x;
  };
  const tryBlock = (s: GameState, blockerId: string) => applyAction(s, { type: 'declareBlock', player: 'p2', blockerId }, db);

  it('โคริโทซอเรอร์ + เคราโทซอเรอร์: โจมตีแล้วจั่ว 1 และสปิริตของคู่แข่งต้องป้องกัน', () => {
    let s = setup();
    put(s, 'p1', no('เคราโทซอเรอร์'), 1);
    const kor = put(s, 'p1', no('โคริโทซอเรอร์'), 1);
    const hand = s.players.p1.hand.length;
    s = attack(toAttack(s), kor);
    expect(s.players.p1.hand.length).toBe(hand + 1);
    expect(s.battle?.mustBlock).toBe(true);
  });

  it('มังกรสันติ พีซเมกเกอร์: ไลฟ์คู่แข่งจะลด = อัญเชิญมังกรโบราณจากมือไม่จ่ายคอสต์แทน (ไลฟ์ไม่ลด)', () => {
    let s = setup();
    const pm = put(s, 'p1', no('มังกรสันติ พีซเมกเกอร์'), 1);
    const mod = card(s, 'p1', no('โมดานิก-ดราก้อน'), 'hand');
    const life = s.players.p2.life.length;
    s = passAll(attack(toAttack(s), pm));
    s = act(s, { type: 'noBlock', player: 'p2' });
    s = resolve(passAll(s), [mod], 'อัญเชิญการ์ดในมือ');
    s = passAll(s);
    expect(s.players.p2.life.length).toBe(life);
    expect(s.players.p1.field).toContain(mod);
  });

  it('นินจามอดเกราะ โนโคกิริ: คู่แข่งต้องเสื่อมสภาพสปิริตตัวอื่น 1 ตัวจึงป้องกันได้', () => {
    let s = setup();
    const nk = put(s, 'p1', no('นินจามอดเกราะ โนโคกิริ'), 1);
    const a = put(s, 'p2', DARIU, 1);
    s = passAll(attack(toAttack(s), nk));
    expect(blockersFor(s, db, 'p2')).toEqual([]); // ตัวเดียว = ไม่มีตัวให้เสื่อมสภาพ
    let t = setup();
    const nk2 = put(t, 'p1', no('นินจามอดเกราะ โนโคกิริ'), 1);
    const b1 = put(t, 'p2', DARIU, 1);
    const b2 = put(t, 'p2', DARIU, 1);
    t = passAll(attack(toAttack(t), nk2));
    t = act(t, { type: 'declareBlock', player: 'p2', blockerId: b1 });
    t = resolve(t, [b2]);
    expect(t.cards[b2]!.state).toBe('exhausted');
    expect(a).toBeTruthy();
  });

  it('เทพมารแมลงเกราะ [รวมร่างขวา]: ไม่ถูกป้องกันโดยสปิริตคอสต์ไม่เกิน 4', () => {
    let s = setup();
    const host = put(s, 'p1', no('เคราโทซอเรอร์'), 1);
    imagineOn(s, no('เทพมารแมลงเกราะ'), { right: host });
    const low = put(s, 'p2', DARIU, 1);
    const high = put(s, 'p2', no('มังกรสันติ พีซเมกเกอร์'), 1);
    s = resolve(passAll(attack(toAttack(s), host)));
    s = passAll(s);
    expect(tryBlock(s, low).ok).toBe(false);
    expect(tryBlock(s, high).ok).toBe(true);
  });

  it('เทพมารวายุ [รวมร่างซ้าย]: ทำลายสปิริตคอสต์ ≤4 → คู่แข่งใช้เมจิคสีเดียวกันไม่ได้จนจบการต่อสู้', () => {
    let s = setup();
    const host = put(s, 'p1', no('เคราโทซอเรอร์'), 1);
    imagineOn(s, no('เทพมารวายุ'), { left: host });
    const foe = put(s, 'p2', DARIU, 1);
    s = resolve(attack(toAttack(s), host), [foe], 'ทำลายสปิริตคอสต์ไม่เกิน 4');
    expect(s.players.p2.field).not.toContain(foe);
    expect(magicBanned(s, 'p2', db, db.get(no('เฟลมโบลว์')))).toBe(true); // แดง
    expect(magicBanned(s, 'p2', db, db.get(no('ดับเบิลโซนิค')))).toBe(false); // เขียว
  });

  it('เทพมารศักดิ์สิทธิ์ [รวมร่างซ้าย]: ไลฟ์ไม่เกิน 5 → นำคอร์ 1 เม็ดจากผู้รวมร่างไปไลฟ์', () => {
    let s = setup();
    const host = put(s, 'p1', no('เคราโทซอเรอร์'), 3);
    imagineOn(s, no('เทพมารศักดิ์สิทธิ์'), { left: host });
    s.players.p1.trashCores.push(...s.players.p1.life.splice(0, 2)); // ไลฟ์ 3
    s = resolve(attack(toAttack(s), host));
    expect(s.players.p1.life.length).toBe(4);
    expect(s.cards[host]!.cores.length).toBe(2);
  });

  it('เทพมารคำสาป [รวมร่างซ้าย]: ต่อมังกรมรณะ/มังกรโบราณ 1 ตัว ส่งคอร์สปิริตคู่แข่ง 1 ตัวจนเหลือ 1 เม็ด', () => {
    let s = setup();
    const host = put(s, 'p1', no('เคราโทซอเรอร์'), 1);
    imagineOn(s, no('เทพมารคำสาป'), { left: host });
    put(s, 'p1', no('นักบวชงู ไลโนรา'), 1);
    put(s, 'p1', no('โมดานิก-ดราก้อน'), 1);
    const a = put(s, 'p2', DARIU, 3);
    const b = put(s, 'p2', DARIU, 3);
    s = resolve(attack(toAttack(s), host), [a, b]);
    expect(s.cards[a]!.cores.length).toBe(1);
    expect(s.cards[b]!.cores.length).toBe(1);
  });

  it('อัศวินมังกรทมิฬ ดาร์คส์: ทิ้งการ์ดคอสต์ 3 → ส่งคอร์สปิริตคู่แข่ง 3 เม็ด · โจมตี: คอร์รีเสิร์ฟคู่แข่งมีโซลคอร์ลงแทรช → ทำลาย', () => {
    let s = setup();
    const dk = put(s, 'p1', no('อัศวินมังกรทมิฬ ดาร์คส์'), 3);
    s.players.p1.hand = [];
    card(s, 'p1', no('โมดานิก-ดราก้อน'), 'hand'); // คอสต์ 3
    const foe = put(s, 'p2', DARIU, 5);
    queue(s, 'p1', dk, stepsOf('อัศวินมังกรทมิฬ ดาร์คส์', 0));
    s = resolve(run(s), [foe]);
    expect(s.cards[foe]!.cores.length).toBe(2);
    // บรรทัด 2: รีเสิร์ฟคู่แข่ง = โซลคอร์ 1 + คอร์ปกติ 1 → ส่ง 3 เม็ด = โซลคอร์ไปด้วย → ทำลาย
    const soul = s.players.p2.reserve.find((c) => s.cores[c]!.isSoul) ?? (() => {
      const id = `t06-core-${++seq}`;
      s.cores[id] = { id, owner: 'p2', isSoul: true };
      return id;
    })();
    s.players.p2.reserve = [soul, s.players.p2.reserve.find((c) => !s.cores[c]!.isSoul)!];
    queue(s, 'p1', dk, stepsOf('อัศวินมังกรทมิฬ ดาร์คส์', 1));
    s = resolve(run(s), [foe]);
    expect(s.players.p2.trashCores).toContain(soul);
    expect(s.players.p2.field).not.toContain(foe);
  });

  it('คุรุมะฮ็อปเปอร์: วางคอร์บนสปิริตรวมร่าง 2 ตัวที่รวมร่างกับอิมาจินใบเดียวกัน → รีเสิร์ฟ +1', () => {
    let s = setup();
    const kh = put(s, 'p1', no('คุรุมะฮ็อปเปอร์'), 1);
    const a = put(s, 'p1', no('เคราโทซอเรอร์'), 1);
    const b = put(s, 'p1', no('มังกรสันติ พีซเมกเกอร์'), 1);
    imagineOn(s, no('เทพมารวายุ'), { right: a, left: b });
    const reserve = s.players.p1.reserve.length;
    queue(s, 'p1', kh, stepsOf('คุรุมะฮ็อปเปอร์', 0));
    s = resolve(run(s), [a, b]);
    expect(s.cards[a]!.cores.length).toBe(2);
    expect(s.cards[b]!.cores.length).toBe(2);
    expect(s.players.p1.reserve.length).toBe(reserve + 1);
  });

  it('แอสเซมเบิลวินด์: สปิริตที่ไม่ได้รวมร่างรวมร่างกับอิมาจินเบรฟที่อยู่เดี่ยว แล้วฟื้นสภาพ', () => {
    let s = setup();
    const im = put(s, 'p1', no('เทพมารวายุ'), 1);
    const host = put(s, 'p1', no('เคราโทซอเรอร์'), 1);
    s.cards[host]!.state = 'exhausted';
    const src = card(s, 'p1', no('แอสเซมเบิลวินด์'), 'hand');
    queue(s, 'p1', src, stepsOf('แอสเซมเบิลวินด์', 0));
    s = resolve(run(s), [host], 'รวมร่างกับ');
    expect(s.cards[host]!.braves).toContain(im);
    expect(s.players.p1.field).not.toContain(im);
    expect(s.cards[host]!.state).toBe('refresh');
  });

  it('อันดาลูเซีย: เปิดเจอริปปิตซ์เนอร์ = อัญเชิญไม่จ่ายคอสต์แทนนำขึ้นมือได้', () => {
    let s = setup();
    const an = put(s, 'p1', no('ม้าจักรพรรดิดำลำดับที่สาม อันดาลูเซีย'), 1);
    const rip = card(s, 'p1', no('ม้าจักรพรรดิขาวลำดับที่สาม ริปปิตซ์เนอร์'), 'deck');
    queue(s, 'p1', an, stepsOf('ม้าจักรพรรดิดำลำดับที่สาม อันดาลูเซีย', 0));
    s = option(run(s), 'เปิดการ์ดบนสุดเด็ค 3 ใบ');
    s = resolve(s, [rip], 'อัญเชิญ');
    expect(s.players.p1.field).toContain(rip);
    expect(s.players.p1.hand).not.toContain(rip);
  });

  it('ริปปิตซ์เนอร์ [รวมร่าง]: เอฟเฟกต์เมจิคของเราทำลายสปิริตคู่แข่งในแอทแท็คสเต็ป → ไลฟ์คู่แข่ง 1 เม็ดไปรีเสิร์ฟ', () => {
    let s = setup();
    const rip = put(s, 'p1', no('ม้าจักรพรรดิขาวลำดับที่สาม ริปปิตซ์เนอร์'), 3);
    imagineOn(s, no('เทพมารเขาเดียว'), { right: rip });
    const foe = put(s, 'p2', DARIU, 1);
    const mg = card(s, 'p1', no('เฟลมโบลว์'), 'trashCards');
    const atk = put(s, 'p1', DARIU, 1);
    s = toAttack(s);
    const life = s.players.p2.life.length;
    // เอฟเฟกต์ของเมจิคในคิว (แอทแท็คสเต็ปของเรา) · คิวเดินตอนประกาศโจมตีของสปิริตธรรมดา
    queue(s, 'p1', mg, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }]);
    s = resolve(attack(s, atk), [foe]);
    expect(s.players.p2.field).not.toContain(foe);
    expect(s.players.p2.life.length).toBe(life - 1);
  });

  // ---------------------------------------------------------------- เทียบ Q&A ทางการ (BSC25)
  it('ดาร์คส์ (กติกา 07 Q2): คอร์ปกติพอ = เจ้าของคอร์เลือกว่าจะส่งโซลคอร์ไหม · เลือกส่ง = ทำลาย', () => {
    let s = setup();
    const dk = put(s, 'p1', no('อัศวินมังกรทมิฬ ดาร์คส์'), 3);
    const foe = put(s, 'p2', DARIU, 1);
    const soulId = `t06-core-${++seq}`;
    s.cores[soulId] = { id: soulId, owner: 'p2', isSoul: true };
    s.players.p2.reserve = [soulId, ...s.players.p2.reserve.filter((c) => !s.cores[c]!.isSoul).slice(0, 3)];
    queue(s, 'p1', dk, stepsOf('อัศวินมังกรทมิฬ ดาร์คส์', 1));
    s = run(s);
    expect(s.choice?.player).toBe('p2');
    s = option(s, 'ส่ง Soul Core');
    s = resolve(s, [foe]);
    expect(s.players.p2.trashCores).toContain(soulId);
    expect(s.players.p2.field).not.toContain(foe);
  });

  it('แอสเซมเบิลวินด์ (Q26174): สปิริตที่ฟื้นสภาพอยู่ = รวมร่างไม่ได้', () => {
    let s = setup();
    put(s, 'p1', no('เทพมารวายุ'), 1);
    const host = put(s, 'p1', no('เคราโทซอเรอร์'), 1);
    const src = card(s, 'p1', no('แอสเซมเบิลวินด์'), 'hand');
    queue(s, 'p1', src, stepsOf('แอสเซมเบิลวินด์', 0));
    s = run(s);
    expect(s.choice).toBeNull();
    expect(s.cards[host]!.braves).toEqual([]);
  });

  it('กัลเดีย (Q11960): ถูกทิ้งจากเด็คด้วยเอฟเฟกต์ที่อัญเชิญอิมาจินเบรฟ = อัญเชิญไม่ได้', () => {
    let s = setup();
    const src = card(s, 'p1', no('อิมาจินดรอว์'), 'hand');
    // จั่ว 2 แล้วเปิด 3: [อิมาจิน, กัลเดีย, ดาริว]
    const x = card(s, 'p1', DARIU, 'deck');
    const gal = card(s, 'p1', no('อัศวินมังกรเทพมาร กัลเดีย'), 'deck');
    const im = card(s, 'p1', no('เทพมารวายุ'), 'deck');
    card(s, 'p1', DARIU, 'deck');
    card(s, 'p1', DARIU, 'deck');
    queue(s, 'p1', src, stepsOf('อิมาจินดรอว์', 0));
    s = resolve(run(s), [im], 'อัญเชิญการ์ดนี้');
    expect(s.players.p1.field).toContain(im);
    expect(s.players.p1.trashCards).toContain(gal);
    expect(s.players.p1.field).not.toContain(gal);
    expect(x).toBeTruthy();
  });

  it('อัลบา-เซฟิรอส (Q11951 · ยึดชื่อญี่ปุ่น): "騎士" = ไม่นับอัศวินมังกร (竜騎) อย่างพาลาเดียม', () => {
    let s = setup();
    const al = put(s, 'p1', no('อัศวินลำดับที่แปด อัลบา-เซฟิรอส'), 1);
    card(s, 'p1', DARIU, 'deck');
    const pal = card(s, 'p1', no('อัศวินมังกรศักดิ์สิทธิ์ พาลาเดียม'), 'deck');
    queue(s, 'p1', al, stepsOf('อัศวินลำดับที่แปด อัลบา-เซฟิรอส', 0));
    s = resolve(option(run(s), 'เปิดการ์ดบนสุดเด็ค 2 ใบ'), [pal]);
    expect(s.players.p1.field).not.toContain(pal);
  });

  it('เดธฮาซาร์ด + อิมาจิน: ส่งคอร์ 4 เม็ด คู่แข่งเป็นคนเลือก', () => {
    let s = setup();
    const host = put(s, 'p1', no('เคราโทซอเรอร์'), 1);
    imagineOn(s, no('เทพมารวายุ'), { right: host });
    const foe = put(s, 'p2', DARIU, 6);
    put(s, 'p2', DARIU, 6);
    const src = card(s, 'p1', no('เดธฮาซาร์ด'), 'hand');
    queue(s, 'p1', src, stepsOf('เดธฮาซาร์ด', 0));
    s = run(s);
    expect(s.choice?.player).toBe('p2');
    const before = s.players.p2.reserve.length;
    s = resolve(s, [foe]);
    expect(s.players.p2.reserve.length).toBe(before + 4);
  });

  it('โนโคกิริ: ใบที่รวมร่างอยู่เป็นอีกใบ (ไม่ใช่ตัวที่โจมตี) ก็เข้าเงื่อนไข', () => {
    let s = setup();
    const atk = put(s, 'p1', no('นินจามอดเกราะ โนโคกิริ'), 3);
    const other = put(s, 'p1', no('นินจามอดเกราะ โนโคกิริ'), 1);
    put(s, 'p1', no('นินจามอดเกราะ ฮิเงนากะ'), 1);
    imagineOn(s, no('เทพมารวายุ'), { right: other });
    const foe = put(s, 'p2', DARIU, 1);
    s = resolve(attack(toAttack(s), atk));
    expect(s.cards[foe]!.state).toBe('exhausted');
  });
});
