// รายงานผู้เล่น 86.8.5 (แก้ใน 86.8.6): ลดคอสต์ / Run The Distance / subject anyOf / Accel / เบิร์สดีว่า ฯลฯ
import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import type { Step } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src';
import { accelCostDef, baseCost, payableCost } from '../src/rules';

const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const DARIU = no('มุฉะดาริว'); // สีแดง คอสต์ 1 BP 3000 (Core 1/3/5) ไม่มีเอฟเฟกต์

function setup(): GameState {
  const deck = Array<string>(40).fill(DARIU);
  return createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 12, firstPlayerSkipsAttackStep: false } }).state;
}
let seq = 0;
function put(s: GameState, player: PlayerId, cardNo: string, cores: number, soulOnly = false): string {
  const id = `t868-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `t868-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: false };
    return coreId;
  });
  if (soulOnly) {
    const sc = s.players[player].reserve.find((c) => s.cores[c]!.isSoul)!;
    s.players[player].reserve = s.players[player].reserve.filter((c) => c !== sc);
    coreIds.splice(0, coreIds.length, sc);
  }
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function card(s: GameState, player: PlayerId, cardNo: string, zone: 'hand' | 'trashCards' = 'hand'): string {
  const id = `t868-card-${++seq}`;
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
const queue = (s: GameState, controller: PlayerId, sourceId: string, steps: Step[]) => {
  s.queue = [...s.queue, { controller, sourceId, steps, paidWithSoul: false, trashWhenDone: false }];
};
const run = (s: GameState) => act(s, { type: 'moveCores', player: s.turnPlayer, moves: [] });
const normal = (s: GameState, p: PlayerId = 'p1') => s.players[p].reserve.filter((c) => !s.cores[c]!.isSoul);
const costOf = (s: GameState, id: string) => payableCost(s, db, s.cards[id]!.owner, db.get(s.cards[id]!.cardNo), baseCost(s, db, id));
const sealP1 = (s: GameState) => {
  const sc = s.players.p1.reserve.find((c) => s.cores[c]!.isSoul)!;
  s.players.p1.reserve = s.players.p1.reserve.filter((c) => c !== sc);
  s.players.p1.life.unshift(sc);
};
/** เอ็กซ์ซี้ด (ระหว่าง Seal) โจมตี แล้วตอบตัวเลือก: Run The Distance ก่อน · เลือกการ์ด = target ถ้ามี */
function rtdAttack(s: GameState, ex: string, target?: string): { s: GameState; seen: string[] } {
  s = act(s, { type: 'endMain', player: 'p1' });
  s = act(s, { type: 'declareAttack', player: 'p1', attackerId: ex });
  const seen: string[] = [];
  for (let i = 0; i < 10 && s.choice; i++) {
    const c = s.choice;
    if (c.kind === 'option') {
      seen.push(...c.options);
      const rtd = c.options.findIndex((o) => o.startsWith('Run The Distance'));
      const nope = c.options.findIndex((o) => o.startsWith('ไม่'));
      s = choose(s, rtd >= 0 ? rtd : Math.max(0, nope));
    } else if (c.kind === 'card') {
      seen.push(...c.candidates.map((x) => 'card:' + x));
      s = choose(s, target && c.candidates.includes(target) ? target : c.candidates[0]!);
    } else break;
  }
  return { s, seen };
}

describe('รายงานผู้เล่น 86.8.5', () => {
  it('ข้อมูลลดคอสต์ตามภาพการ์ดจริง (ช่องซ้ายข้างแสงแฟลร์เคยตกหล่น)', () => {
    const red = (n: string) => db.get(no(n)).reduction;
    expect(red('เทพมารแดง')).toEqual({ red: 3 });
    expect(red('สุดยอด-สิบสองจักรพรรดิเทพ เอ็กซ์ซี้ด ฟอร์มูล่า')).toEqual({ red: 4, blue: 1 });
    expect(red('คาเมเลโอปุส')).toEqual({ red: 2, white: 1 });
    expect(red('เทพมารโขกหัว')).toEqual({ white: 2, blue: 2 });
    expect(red('มนุษย์จักรกลลำดับที่หก กันส์-ฟ็อกซ์')).toEqual({ white: 2, green: 1 });
    // เจ็ม: อิมาจินเบรฟที่ภาพไม่มีเจ็ม
    expect(db.get(no('เทพมารมายากล')).symbols).toEqual({});
    expect(db.get(no('ราชาอสรพิษอัศวิน เพนดรากอน (REVIVAL)')).symbols).toEqual({});
  });

  it('ลักษมณะนอกมือ: เจ็มนับลดคอสต์ได้แม้มีการ์ด "เจ็มถือว่าเป็นสี...ด้วย" บนสนาม', () => {
    const s = setup();
    put(s, 'p1', no('คาเมเลโอปุส'), 1); // เจ็มแดงถือว่าเป็นขาวด้วย (ทางคำนวณเจ็มทีละเม็ด)
    const lak = card(s, 'p1', no('เจ้าชายยักษ์ ลักษมณะ'));
    s.shownCards = [lak];
    const draw = card(s, 'p1', no('สตรองดรอว์'));
    expect(costOf(s, draw)).toBe(2); // คอสต์ 3 ลดฟ้า 1 จากลักษมณะนอกมือ
  });

  it('คาเมเลโอปุส: เจ็มแดง +2 ตอนอัญเชิญเฉพาะการ์ดคอสต์เดิมตั้งแต่ 7', () => {
    const s = setup();
    put(s, 'p1', no('คาเมเลโอปุส'), 1);
    const small = card(s, 'p1', no('สาวกลำดับที่หนึ่ง เรเดีย')); // คอสต์ 4 ลดแดง 3
    const big = card(s, 'p1', no('สิบสองจักรพรรดิเทพแห่งปีมะเมีย เอ็กซ์ซี้ด')); // คอสต์ 8 ลดแดง 4
    expect(costOf(s, small)).toBe(3);
    expect(costOf(s, big)).toBe(5);
  });

  it('แอสเคลปิโอซ REVIVAL: เป้าที่เหลือแต่โซลคอร์ไม่ใช่ตัวเลือกส่งไปวอยด์ (เคยวนเลือกไม่จบ)', () => {
    let s = setup();
    const src = put(s, 'p1', DARIU, 1);
    put(s, 'p2', DARIU, 1, true);
    queue(s, 'p1', src, [{ do: 'removeOpponentCores', count: 1, perPick: 99, filter: { types: ['spirit', 'ultimate', 'brave'] }, to: 'void' } as Step]);
    s = run(s);
    expect(s.choice).toBeNull();
  });

  it('Run The Distance: คู่แข่งมีแต่อัลติเมท = ระบุได้ · อิมาจินเบรฟ (ป้องกันไม่ได้) ระบุไม่ได้', () => {
    {
      const s = setup();
      const ex = put(s, 'p1', no('สิบสองจักรพรรดิเทพแห่งปีมะเมีย เอ็กซ์ซี้ด'), 4);
      sealP1(s);
      const ult = put(s, 'p2', no('บีทเทิลกอน'), 3);
      const r = rtdAttack(s, ex, ult);
      expect(r.seen.some((x) => x.startsWith('Run The Distance'))).toBe(true);
      expect(r.s.battle?.chosenBlockers).toEqual([ult]);
    }
    {
      const s = setup();
      const ex = put(s, 'p1', no('สิบสองจักรพรรดิเทพแห่งปีมะเมีย เอ็กซ์ซี้ด'), 4);
      sealP1(s);
      const imb = put(s, 'p2', no('เทพมารแดง'), 0);
      const other = put(s, 'p2', DARIU, 1);
      const r = rtdAttack(s, ex, other);
      expect(r.seen).not.toContain('card:' + imb);
    }
  });

  it('Run The Distance ที่เอ็กซ์ซี้ดให้: เอ็กซ์ซี้ดออกจากสนามก่อนจบการต่อสู้ = ไม่ส่งคอร์ไลฟ์', () => {
    let s = setup();
    const ex = put(s, 'p1', no('สิบสองจักรพรรดิเทพแห่งปีมะเมีย เอ็กซ์ซี้ด'), 4);
    sealP1(s);
    const atk = put(s, 'p1', no('สิบสองจักรพรรดิเทพแห่งปีขาล ริโวล-ทีก้า'), 5);
    const target = put(s, 'p2', DARIU, 1);
    const life = s.players.p2.life.length;
    s = rtdAttack(s, atk, target).s;
    // เอ็กซ์ซี้ดออกจากสนามระหว่างการต่อสู้ (เด้งขึ้นมือ)
    queue(s, 'p2', target, [{ do: 'bounceOpponent', filter: { names: [db.get(s.cards[ex]!.cardNo).name] } }]);
    for (let i = 0; i < 20 && s.battle; i++) {
      if (s.choice?.kind === 'card') s = choose(s, s.choice.candidates.includes(ex) ? ex : s.choice.candidates[0]!);
      else if (s.choice?.kind === 'option') s = choose(s, Math.max(0, s.choice.options.findIndex((o) => o.startsWith('ไม่'))));
      else if (s.battle.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
      else if (s.battle.step === 'declareBlock') s = act(s, { type: 'declareBlock', player: 'p2', blockerId: target });
      else break;
    }
    expect(s.players.p1.field).not.toContain(ex);
    expect(s.players.p2.life).toHaveLength(life);
  });

  it('subject anyOf: อิมาจินเบรฟ (ไม่ใช่ [จักรพรรดิเทพ]/[สิบมงกุฎ]) ถูกอัญเชิญ = คาบาคูดะไม่ได้คอร์', () => {
    let s = setup();
    const kab = put(s, 'p1', no('สัตว์ดีเดือดลำดับที่สอง คาบาคูดะ'), 1);
    const imb = card(s, 'p1', no('เทพมารแดง'));
    const pay = normal(s).slice(0, costOf(s, imb));
    s = act(s, { type: 'summon', player: 'p1', cardId: imb, payment: pay, placement: [] });
    for (let i = 0; i < 5 && s.choice; i++) s = choose(s, s.choice.kind === 'option' ? Math.max(0, s.choice.options.findIndex((o) => o.startsWith('ไม่'))) : 0);
    expect(s.cards[kab]!.cores).toHaveLength(1);
  });

  it('การ์ดที่กำลังใช้ Accel ทิ้งตัวเองจากมือไม่ได้ (ลักษมณะ)', () => {
    let s = setup();
    const lak = card(s, 'p1', no('เจ้าชายยักษ์ ลักษมณะ'));
    const def = db.get(s.cards[lak]!.cardNo);
    s = act(s, { type: 'accel', player: 'p1', cardId: lak, payment: normal(s).slice(0, payableCost(s, db, 'p1', accelCostDef(def))) });
    for (let i = 0; i < 4 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'card' || c.kind === 'multiCard') {
        expect(c.candidates).not.toContain(lak);
        s = c.kind === 'multiCard' ? choose(s, { cards: c.candidates.slice(0, c.count) }) : choose(s, c.candidates[0]!);
      } else break;
    }
    expect((s.shownCards ?? []).includes(lak)).toBe(true);
  });

  it('รีน REVIVAL: ไม่ได้อยู่ระหว่าง Seal = คงอยู่บนสนามไม่ได้', () => {
    let s = setup();
    const rin = put(s, 'p1', no('สัตว์ดวงดาวกิเลน รีน (REVIVAL)'), 3);
    put(s, 'p2', DARIU, 1);
    const foe = put(s, 'p2', DARIU, 1);
    queue(s, 'p2', foe, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }]);
    s = run(s);
    if (s.choice?.kind === 'card') s = choose(s, rin);
    expect(s.choice?.kind === 'option' && s.choice.options.some((o) => o.includes('กลับขึ้นมือ'))).toBe(false);
    expect(s.players.p1.field).not.toContain(rin);
  });

  it('เบิร์ส "หลังจากสปิริตเผ่า [ดีว่า] ของเราถูกทำลาย": สปิริตที่ไม่ใช่ดีว่าถูกทำลาย = เปิดไม่ได้', () => {
    let s = setup();
    const b = card(s, 'p1', no('[เจ้าหญิงเซ็นโงคุเพลิงร้อน] บันริ-โซระ'));
    s.players.p1.hand = s.players.p1.hand.filter((x) => x !== b);
    s.players.p1.burst = b;
    const victim = put(s, 'p1', DARIU, 1);
    const foe = put(s, 'p2', DARIU, 1);
    queue(s, 'p2', foe, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }]);
    s = run(s);
    if (s.choice?.kind === 'card') s = choose(s, victim);
    expect(s.choice?.kind === 'option' && s.choice.options.some((o) => o.startsWith('เปิด'))).toBe(false);
  });

  it('ไบรบัสเตอร์ในแทรช: เอนด์สเต็ปนำการ์ดนี้ขึ้นมือ (เคยไม่ขึ้น)', () => {
    let s = setup();
    const bb = card(s, 'p1', no('ไบรบัสเตอร์'), 'trashCards');
    card(s, 'p1', no('เทพมารแดง'));
    s = act(s, { type: 'endMain', player: 'p1' });
    s = act(s, { type: 'endAttackStep', player: 'p1' });
    for (let i = 0; i < 4 && s.choice && s.choice.player === 'p1'; i++) s = choose(s, s.choice.kind === 'option' ? 0 : (s.choice as { candidates: string[] }).candidates[0]!);
    expect(s.players.p1.hand).toContain(bb);
  });

  it('อุโรโวเรียส Curse Bind: ถามในแต่ละสเต็ปของคู่แข่งเอง (คอร์/รีเฟรชสเต็ป ไม่เลื่อนไปสเต็ปถัดไป)', () => {
    let s = setup();
    // p2 อยู่ระหว่าง Seal และมีอุโรโวเรียส · เทิร์นของ p1 ถัดไป
    put(s, 'p2', no('สิบสองจักรพรรดิเทพแห่งปีมะโรง อุโรโวเรียส'), 1);
    const sc = s.players.p2.reserve.find((c) => s.cores[c]!.isSoul)!;
    s.players.p2.reserve = s.players.p2.reserve.filter((c) => c !== sc);
    s.players.p2.life.unshift(sc);
    put(s, 'p1', DARIU, 3);
    // เดินจากเมนสเต็ป p1 → เทิร์น p2 → เมนสเต็ปเทิร์นถัดไปของ p1 · จดสเต็ปที่ p2 ถูกถาม Curse Bind
    const phases: string[] = [];
    const startTurn = s.turn;
    for (let i = 0; i < 60 && !(s.turn === startTurn + 2 && s.phase === 'main' && !s.choice); i++) {
      if (s.choice?.kind === 'option' && s.choice.player === 'p2' && s.choice.options.some((o) => o.startsWith('Curse Bind'))) {
        phases.push(s.turnPlayer + ':' + s.phase);
        s = choose(s, Math.max(0, s.choice.options.findIndex((o) => o.startsWith('ไม่'))));
      } else if (s.choice) s = choose(s, 0);
      else if (s.phase === 'main') s = act(s, { type: 'endMain', player: s.turnPlayer });
      else if (s.phase === 'attack') s = act(s, { type: 'endAttackStep', player: s.turnPlayer });
      else if (s.phase === 'draw') s = act(s, { type: 'drawStep', player: s.turnPlayer });
      else break;
    }
    expect(phases).toEqual(['p1:attack', 'p1:end', 'p1:start', 'p1:core', 'p1:draw', 'p1:refresh', 'p1:main']);

  });

  it('สุดยอด-เทพมารวายุ Double Drive: คู่แข่งใช้การ์ดในมือที่ทำงานด้วย trigger ไม่ได้ (เน-รันเทล อัญเชิญจากมือ)', () => {
    const NE = no('[สาวดาบศักดิ์สิทธิ์] เน-รันเทล');
    const setupDD = (dd: boolean) => {
      let s = setup();
      const h1 = put(s, 'p1', no('เทพนักรบปูยักษ์ แคนเซิร์ด (REVIVAL)'), 1);
      const im = `t868-im-${++seq}`;
      s.cards[im] = { id: im, cardNo: no('สุดยอด-เทพมารวายุ'), owner: 'p1', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [], imagine: { right: h1 } } as never;
      s.cards[h1]!.braves.push(im);
      if (dd) {
        const h2 = put(s, 'p1', no('เทพนักรบปูยักษ์ แคนเซิร์ด (REVIVAL)'), 1);
        (s.cards[im] as unknown as { imagine: { left?: string } }).imagine.left = h2;
        s.cards[h2]!.braves.push(im);
      }
      const victim = put(s, 'p2', NE, 1);
      card(s, 'p2', NE);
      s = act(s, { type: 'endMain', player: 'p1' });
      s = act(s, { type: 'declareAttack', player: 'p1', attackerId: h1 });
      for (let i = 0; i < 6 && s.choice; i++) s = choose(s, 0);
      queue(s, 'p1', h1, [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }]);
      s = act(s, { type: 'passFlash', player: s.battle!.flash!.priority });
      if (s.choice?.kind === 'card') s = choose(s, victim);
      return s;
    };
    const asked = (s: GameState) => s.choice?.kind === 'option' && s.choice.options.some((o) => o.startsWith('อัญเชิญการ์ดนี้จากในมือ'));
    expect(asked(setupDD(false))).toBe(true);
    expect(asked(setupDD(true))).toBe(false);
  });

  it('เอ็กซ์ซี้ด ฟอร์มูล่า Flaming Run The Distance: ทำลายกี่ตัวก็ได้ (0..จำนวน [จักรพรรดิเทพ]/[สิบมงกุฎ] ของเรา)', () => {
    const run1 = (pickN: number) => {
      let s = setup();
      const fx = put(s, 'p1', no('สุดยอด-สิบสองจักรพรรดิเทพ เอ็กซ์ซี้ด ฟอร์มูล่า'), 4);
      put(s, 'p1', no('สิบสองจักรพรรดิเทพแห่งปีขาล ริโวล-ทีก้า'), 1);
      sealP1(s);
      const foes = [put(s, 'p2', DARIU, 1), put(s, 'p2', DARIU, 1), put(s, 'p2', DARIU, 1)];
      s = act(s, { type: 'endMain', player: 'p1' });
      s = act(s, { type: 'declareAttack', player: 'p1', attackerId: fx });
      let budgetMax = -1;
      for (let i = 0; i < 10 && s.choice; i++) {
        const c = s.choice;
        if (c.kind === 'multiCard' && c.budget) {
          budgetMax = c.budget.max;
          s = choose(s, { cards: foes.slice(0, pickN) });
        } else if (c.kind === 'option') s = choose(s, Math.max(0, c.options.findIndex((o) => o.startsWith('ไม่'))));
        else if (c.kind === 'card') s = choose(s, c.candidates[0]!);
        else break;
      }
      return { budgetMax, left: foes.filter((id) => s.players.p2.field.includes(id)).length };
    };
    expect(run1(1)).toEqual({ budgetMax: 2, left: 2 });
    expect(run1(0)).toEqual({ budgetMax: 2, left: 3 });
    expect(run1(2)).toEqual({ budgetMax: 2, left: 1 });
  });

  it('ดีว่าซิมโฟนี: แยกเบรฟจากผู้รวมร่างที่เลือก (อิมาจินเบรฟรวมร่าง 2 ตัว · เคยแยกจากอีกตัว)', () => {
    for (const pickSide of ['right', 'left'] as const) {
      let s = setup();
      const src = put(s, 'p1', DARIU, 1);
      const r = put(s, 'p2', DARIU, 3);
      const l = put(s, 'p2', DARIU, 3);
      const im = `t868-im-${++seq}`;
      s.cards[im] = { id: im, cardNo: no('สุดยอด-เทพมารอัคคี'), owner: 'p2', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [], imagine: { right: r, left: l } } as never;
      s.cards[r]!.braves.push(im);
      s.cards[l]!.braves.push(im);
      queue(s, 'p1', src, [{ do: 'separateOpponentBraves' }]);
      s = run(s);
      const chosen = pickSide === 'right' ? r : l;
      const other = pickSide === 'right' ? l : r;
      s = choose(s, chosen);
      expect(s.cards[chosen]!.braves).not.toContain(im);
      expect(s.cards[other]!.braves).toContain(im);
      // ยังรวมร่างกับอีกตัว = ไม่ถามคงอยู่/ลงแทรช และไม่ลงสนามเป็นสปิริต
      expect(s.choice).toBeNull();
      expect(s.players.p2.field).not.toContain(im);
    }
  });
});
