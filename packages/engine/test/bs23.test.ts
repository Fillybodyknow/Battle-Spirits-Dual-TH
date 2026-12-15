import { describe, expect, it } from 'vitest';
import { loadAllCards, loadBS23Cards } from '@bs/cards';
import type { Step } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src';
import { enqueue, runQueue } from '../src/effects';
import { braveFits, canAttackWith, cardColors, cardFamilies, cardSymbolTotal, fieldSymbols, coreFloorOf, currentBp, effectBlocked, fieldCost, matchesFilter, payableCost, summonExhaustedSource } from '../src/rules';

const db = loadAllCards();
const no = (name: string, i = 0) => db.all().filter((c) => c.name === name)[i]!.cardNo;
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
  const id = `t23-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `t23-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: false };
    return coreId;
  });
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function card(s: GameState, player: PlayerId, cardNo: string, zone: 'hand' | 'trashCards'): string {
  const id = `t23-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player][zone].push(id);
  return id;
}
function brave(s: GameState, host: string, cardNo: string): string {
  const id = `t23-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: s.cards[host]!.owner, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.cards[host]!.braves.push(id);
  return id;
}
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
const option = (s: GameState, prefix: string) => {
  const c = s.choice!;
  if (c.kind !== 'option') throw new Error(`ไม่ใช่ตัวเลือก: ${c.kind} ${c.prompt}`);
  const i = c.options.findIndex((o) => o.startsWith(prefix));
  if (i < 0) throw new Error(`ไม่มีตัวเลือก "${prefix}": ${c.options.join(' | ')}`);
  return choose(s, i);
};
const toAttack = (s: GameState) => act(s, { type: 'endMain', player: 'p1' });
const attack = (s: GameState, attackerId: string) => act(s, { type: 'declareAttack', player: 'p1', attackerId });
/** ผ่านแฟลช / ไม่ป้องกัน จนจบการต่อสู้ */
function finishBattle(s: GameState): GameState {
  for (let i = 0; i < 30 && s.battle; i++) {
    if (s.choice) s = choose(s, s.choice.kind === 'card' ? s.choice.candidates[0]! : 0);
    else if (s.battle.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    else if (s.battle.step === 'declareBlock') s = act(s, { type: 'noBlock', player: 'p2' });
  }
  return s;
}

describe('Booster Set 23 (X ยุค 12 ราศี + CP14)', () => {
  it('การ์ดทุกใบผูกสคริปต์ได้ และทุกบรรทัดมีสคริปต์', () => {
    const cards = loadBS23Cards().all();
    expect(cards.length).toBe(119);
    expect(new Set(cards.map((c) => c.name)).size).toBe(104);
    for (const c of cards) {
      const covered = new Set(c.abilities.map((a) => a.source));
      c.effects.forEach((_, i) => expect(covered.has(i), `${c.name} บรรทัด ${i + 1}`).toBe(true));
    }
  });

  it('การ์ดชื่อเดียวคนละสี: ใช้ชื่อเดียวกัน คนละสี และเงื่อนไขอัญเชิญตามสีของใบนั้น', () => {
    const vars = db.all().filter((c) => c.name === 'จักรพรรดิมังกรมาร อัลติเมท ซีคฟรีด');
    expect(vars.map((c) => c.colors[0]).sort()).toEqual(['blue', 'green', 'purple', 'red', 'white', 'yellow']);
    const purple = vars.find((c) => c.colors[0] === 'purple')!;
    expect(JSON.stringify(purple.summonCondition)).toContain('purple');
  });

  it('อีเทอร์นัล ดราโกนิส: Lv3 โจมตีขณะมีอัลติเมท = เจ็มสีของใบนั้น +1', () => {
    for (const [i, color] of [
      [0, 'purple'],
      [1, 'white'],
    ] as const) {
      let s = setup();
      const nis = put(s, 'p1', no('มังกรอมตะ อีเทอร์นัล ดราโกนิส', i), 4);
      put(s, 'p2', no('อัลติเมท ซีคฟรีด เบบี้'), 1);
      expect(db.get(s.cards[nis]!.cardNo).colors[0]).toBe(color);
      const before = cardSymbolTotal(s, db, nis);
      s = attack(toAttack(s), nis);
      expect(cardSymbolTotal(s, db, nis)).toBe(before + 1);
      expect(s.cards[nis]!.battleSymbols?.[0]?.color).toBe(color);
    }
  });

  it('เพนดรากอน: ถอดคอร์ 2 เม็ดจนสูญสลาย = จั่ว 1 ใบ', () => {
    let s = setup();
    const victim = put(s, 'p2', DARIU, 2);
    const hand = s.players.p1.hand.length;
    const pen = card(s, 'p1', no('ราชาอสรพิษอัศวิน เพนดรากอน'), 'hand');
    s = act(s, { type: 'summon', player: 'p1', cardId: pen, payment: s.players.p1.reserve.slice(0, 5), placement: s.players.p1.reserve.slice(5, 6) } as Action);
    for (let i = 0; i < 6 && s.choice; i++) s = choose(s, s.choice.kind === 'card' ? victim : 0);
    expect(s.players.p2.field.includes(victim)).toBe(false);
    expect(s.players.p1.hand.length).toBe(hand + 1); // +1 (เพนดรากอนเข้ามือ) -1 (อัญเชิญ) +1 (จั่ว)
  });

  it('สกอร์-สเปียร์: เบรฟที่อยู่เดี่ยวของเรา = คอสต์ 5 / เผ่า [ดาราจักร] / BP 7000', () => {
    const s = setup();
    const lone = put(s, 'p1', no('เกราะเปลือกกระดูก โบน-โลดเดอร์'), 1);
    expect(currentBp(s, db, lone)).toBe(3000);
    put(s, 'p1', no('อัศวินเทพพิจิก สกอร์-สเปียร์'), 1);
    expect(currentBp(s, db, lone)).toBe(7000);
    expect(fieldCost(s, db, lone)).toBe(5);
    expect(cardFamilies(s, db, lone)).toContain('ดาราจักร');
  });

  it('ลิบรา-โกเล็ม Lv3: Crush ทิ้งการ์ดสปิริตได้ = ฟื้นสภาพ และขณะฟื้นสภาพไลฟ์คู่แข่งไม่ลด', () => {
    let s = setup();
    const libra = put(s, 'p1', no('เทพสร้างตุลย์ ลิบรา-โกเล็ม'), 4);
    const life = s.players.p2.life.length;
    s = attack(toAttack(s), libra);
    s = finishBattle(s);
    expect(s.cards[libra]!.state).toBe('refresh');
    expect(s.players.p2.life.length).toBe(life);
  });

  it('ดราโกนิก-ทอรัส: ถูกป้องกัน = ต่อเจ็มที่มากกว่าผู้ป้องกัน 1 เม็ด ไลฟ์คู่แข่ง 1 เม็ดไปรีเสิร์ฟ (Lv3 +เจ็มต่อเผ่า)', () => {
    let s = setup();
    const tau = put(s, 'p1', no('เทพมังกรพฤษภทอง ดราโกนิก-ทอรัส'), 5); // Lv3 เจ็ม 1 + โบนัส (ตัวเอง 1 = ดาราจักร)
    const blocker = put(s, 'p2', DARIU, 1);
    const life = s.players.p2.life.length;
    s = attack(toAttack(s), tau);
    while (s.battle?.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: blocker });
    expect(s.players.p2.life.length).toBe(life - (cardSymbolTotal(s, db, tau) + 1 - 1));
  });

  it('ชไตน์-บอร์ก Lv2: คอร์ที่ส่งไปรีเสิร์ฟคู่แข่งโดยเอฟเฟกต์ของเรา ลงแทรชคู่แข่งแทน', () => {
    let s = setup();
    const borg = put(s, 'p1', no('เทพชั่วมกรมาร ชไตน์-บอร์ก'), 3);
    const victim = put(s, 'p2', DARIU, 3);
    const trash = s.players.p2.trashCores.length;
    s = attack(toAttack(s), borg);
    for (let i = 0; i < 4 && s.choice; i++) s = choose(s, s.choice.kind === 'card' ? victim : s.choice.kind === 'distribute' ? ({ alloc: { [victim]: 1 } } as never) : 0);
    expect(s.cards[victim]!.cores.length).toBe(2);
    expect(s.players.p2.trashCores.length).toBe(trash + 1);
  });

  it('อควา-เอลิซิออน: รีเฟรชสเต็ป สปิริตไม่รวมร่างฟื้นสภาพแค่ 1 ตัว (เจ้าของเทิร์นเลือก) เน็กซัสฟื้นไม่ได้', () => {
    let s = setup();
    put(s, 'p2', no('จักรกลเทพคนโท อควา-เอลิซิออน'), 1);
    const big = put(s, 'p1', no('เทพมังกรพฤษภทอง ดราโกนิก-ทอรัส'), 1);
    const small = put(s, 'p1', DARIU, 1);
    const nexus = put(s, 'p1', no('มหาดาราจักรเปล่งประกาย'), 0);
    for (const id of [big, small, nexus]) s.cards[id]!.state = 'exhausted';
    s = act(s, { type: 'endMain', player: 'p1' });
    s = act(s, { type: 'endAttackStep', player: 'p1' });
    // เทิร์น p2 → จบ → เทิร์น p1 รีเฟรชสเต็ป
    for (let i = 0; i < 6 && s.turnPlayer !== 'p1'; i++) s = act(s, { type: s.phase === 'attack' ? 'endAttackStep' : 'endMain', player: s.turnPlayer } as Action);
    const c = s.choice!;
    expect(c.kind === 'card' && c.player === 'p1' && c.candidates.sort()).toEqual([big, small].sort());
    s = choose(s, small);
    expect(s.cards[small]!.state).toBe('refresh');
    expect(s.cards[big]!.state).toBe('exhausted');
    expect(s.cards[nexus]!.state).toBe('exhausted');
  });

  it('เลเวียดัน: ทำลายสปิริตคู่แข่งทั้งหมดที่คอสต์เท่ากับสปิริตเผ่า [สมิงหัว] ของเรา', () => {
    const s = setup();
    put(s, 'p1', no('เด็กสมิง แพนเซอร์'), 1); // [สมิงหัว] คอสต์ 3
    const three = put(s, 'p2', no('มังกรไฟน้อย ฮิโนโกะ'), 1); // คอสต์ 3
    const one = put(s, 'p2', DARIU, 1);
    const f = { types: ['spirit', 'brave'] as ('spirit' | 'brave')[], costMatchesAlly: { types: ['spirit', 'brave'] as ('spirit' | 'brave')[], family: 'สมิงหัว' } };
    expect(matchesFilter(s, db, three, f)).toBe(true);
    expect(matchesFilter(s, db, one, f)).toBe(false);
  });

  it('ลูนาเทค (Heavy Shield : เปลี่ยนแปลง): ไม่รับผลเอฟเฟกต์ของคู่แข่งสีเดียวกับตัวเอง', () => {
    const s = setup();
    const luna = put(s, 'p2', no('เทพมังกรแสงจันทร์ ลูนาเทค-สไตรค์เวิร์ม'), 1); // สีขาว
    const white = put(s, 'p1', no('มนุษย์สายฟ้า เทรน'), 1);
    const red = put(s, 'p1', DARIU, 1);
    expect(effectBlocked(s, db, white, luna)).toBe(true);
    expect(effectBlocked(s, db, red, luna)).toBe(false);
  });

  it('แมนติกส์-มาซามุเนะ: แอทแท็คสเต็ป คอร์บนสปิริตของผู้เล่นทุกคนไม่ลดต่ำกว่า Lv1', () => {
    const s = setup();
    put(s, 'p1', no('เทพนักรบตาเดียว แมนติกส์-มาซามุเนะ'), 1);
    const theirs = put(s, 'p2', DARIU, 2);
    expect(coreFloorOf(s, db, theirs)).toBeNull();
    s.phase = 'attack';
    expect(coreFloorOf(s, db, theirs)?.min).toBe(1);
  });

  it('เซฟิโร-แอรีส: เมนสเต็ป ผู้เล่นทุกคนอัญเชิญสปิริตที่ไม่ใช่ [หมู่ภมร] / เบรฟ แบบเสื่อมสภาพ', () => {
    const s = setup();
    put(s, 'p2', no('เทพพฤกษาแกะขาว เซฟิโร-แอรีส'), 1);
    const sp = card(s, 'p1', DARIU, 'hand');
    const br = card(s, 'p1', no('ทเรส-เบลูก้า'), 'hand');
    expect(summonExhaustedSource(s, db, sp)).not.toBeNull();
    expect(summonExhaustedSource(s, db, br)).not.toBeNull();
  });

  it('เซฟิโร-แอรีส (REVIVAL): อัญเชิญเบรฟแบบรวมร่างโดยตรง = เบรฟเสื่อมสภาพก่อนรวมร่าง → สปิริตรวมร่างเสื่อมสภาพ (ทางการ Q.6/Q.17 · ผู้เล่นรายงาน 86.9.1)', () => {
    for (const aries of [false, true]) {
      const s = setup();
      if (aries) put(s, 'p2', no('เทพพฤกษาแกะขาว เซฟิโร-แอรีส (REVIVAL)'), 1);
      const host = put(s, 'p1', no('เทพอัศวินมังกรแสง ซาจิตโต้-อพอลโลดราก้อน (REVIVAL)'), 1);
      const br = card(s, 'p1', no('เกราะดาวพลธนู เบรฟซาจิทาเรียส'), 'hand');
      const r = applyAction(s, { type: 'summon', player: 'p1', cardId: br, payment: s.players.p1.reserve.slice(0, payableCost(s, db, 'p1', db.get(s.cards[br]!.cardNo))), placement: [], braveOnto: host } as Action, db);
      if (!r.ok) throw new Error(r.error.message);
      expect(r.state.cards[host]!.braves).toContain(br);
      expect(r.state.cards[host]!.state).toBe(aries ? 'exhausted' : 'refresh');    }
  });

  it('เซฟิโร-แอรีส Lv3: คอร์บนสปิริตของผู้เล่นทุกคนนำออกไม่ได้ (เอฟเฟกต์ / จ่ายคอสต์ / ย้ายคอร์)', () => {
    let s = setup();
    put(s, 'p2', no('เทพพฤกษาแกะขาว เซฟิโร-แอรีส'), 4);
    const mine = put(s, 'p1', DARIU, 3);
    const r = applyAction(s, { type: 'moveCores', player: 'p1', moves: [{ coreId: s.cards[mine]!.cores[0]!, to: { area: 'reserve' } }] } as Action, db);
    expect(!r.ok && r.error.code).toBe('CORE_LOCKED');
    // เอฟเฟกต์ของคู่แข่งก็ถอดไม่ได้ (ชไตน์-บอร์ก p2 โจมตี… ใช้ coresOff ตรง ๆ แทน)
    const borg = put(s, 'p1', no('เทพชั่วมกรมาร ชไตน์-บอร์ก'), 1);
    const victim = put(s, 'p2', DARIU, 2);
    s = attack(toAttack(s), borg);
    for (let i = 0; i < 4 && s.choice; i++) s = choose(s, s.choice.kind === 'card' ? victim : 0);
    expect(s.cards[victim]!.cores.length).toBe(2);
  });

  describe('เซฟิโร-แอรีส Lv3: เอฟเฟกต์ที่นำคอร์ออกจากสปิริตเองก็ทำไม่ได้ (ไล่แก้ทุก step · 86.7.5)', () => {
    /** สปิริตของ p1 ที่มีโซลคอร์ 1 + คอร์ธรรมดา 2 · lock = มีเซฟิโร-แอรีส Lv3 ของ p2 */
    function base(lock: boolean) {
      const s = setup();
      if (lock) put(s, 'p2', no('เทพพฤกษาแกะขาว เซฟิโร-แอรีส'), 4);
      const sp = put(s, 'p1', DARIU, 2);
      const sc = s.players.p1.reserve.find((c) => s.cores[c]!.isSoul)!;
      s.players.p1.reserve = s.players.p1.reserve.filter((c) => c !== sc);
      s.cards[sp]!.cores.unshift(sc);
      return { s, sp, sc };
    }
    const queue = (s: GameState, src: string, steps: Step[]) => {
      s.queue = [...s.queue, { controller: 'p1', sourceId: src, steps, paidWithSoul: false, trashWhenDone: false }];
    };
    const run = (s: GameState) => act(s, { type: 'moveCores', player: 'p1', moves: [] });

    it('"สามารถส่งโซลคอร์ลงแทรช เพื่อ…" = ล็อก → ไม่ถาม และไม่ได้ผลท่อนหลัง · ไม่ล็อก → ถาม', () => {
      for (const lock of [false, true]) {
        let { s, sp } = base(lock);
        const hand = s.players.p1.hand.length;
        queue(s, sp, [{ do: 'chooseOne', options: [{ label: 'ส่งโซลคอร์ลงแทรช: จั่ว 1 ใบ', steps: [{ do: 'soulToTrash' }, { do: 'draw', count: 1 }] }, { label: 'ไม่ใช้', steps: [] }] }]);
        s = run(s);
        expect(s.choice?.kind === 'option').toBe(!lock);
        if (s.choice) s = choose(s, 0);
        expect(s.players.p1.hand.length).toBe(lock ? hand : hand + 1);
      }
    });

    it('Soul Drive (soulToVoid) / ส่งโซลคอร์ลงรีเสิร์ฟ / ย้ายโซลคอร์ไปสปิริตอื่น = โซลคอร์อยู่ที่เดิม', () => {
      for (const steps of [[{ do: 'soulToVoid' }], [{ do: 'soulToReserve' }], [{ do: 'soulToAlly', from: 'self' }]] as Step[][]) {
        let { s, sp, sc } = base(true);
        put(s, 'p1', DARIU, 1);
        queue(s, sp, steps);
        s = run(s);
        if (s.choice?.kind === 'card') s = choose(s, s.choice.candidates[0]!);
        expect(s.cards[sp]!.cores).toContain(sc);
        expect(s.cores[sc]).toBeTruthy();
      }
    });

    it('นำคอร์จากสปิริตเรามาวาง / ส่งคอร์ทั้งหมดของสปิริตเราลงแทรช = ไม่มีตัวให้เลือก', () => {
      for (const step of [{ do: 'allyCoreToSelf', count: 1 }, { do: 'chosenAllyCoresToTrash', filter: {} }] as Step[]) {
        let { s, sp } = base(true);
        const other = put(s, 'p1', DARIU, 2);
        queue(s, sp, [step]);
        s = run(s);
        expect(s.choice).toBeFalsy();
        expect(s.cards[other]!.cores).toHaveLength(2);
      }
    });

    it('Seal จากโซลคอร์บนสปิริตนี้ = ไม่ย้าย (ไลฟ์ไม่เพิ่ม)', () => {
      let { s, sp, sc } = base(true);
      const life = s.players.p1.life.length;
      queue(s, sp, [{ do: 'seal', from: 'self' }]);
      s = run(s);
      expect(s.cards[sp]!.cores).toContain(sc);
      expect(s.players.p1.life.length).toBe(life);
    });

    it('[Evolution] ดึงคอร์จากสปิริตที่ถูกล็อกไม่ได้', () => {
      const s = setup();
      put(s, 'p2', no('เทพพฤกษาแกะขาว เซฟิโร-แอรีส'), 4);
      const evo = db.all().find((c) => c.type === 'spirit' && c.abilities.some((a) => a.kind === 'evolution' && a.levels.includes(1)))!;
      const host = put(s, 'p1', evo.cardNo, 1);
      const from = put(s, 'p1', DARIU, 2);
      const r = applyAction(s, { type: 'evolve', player: 'p1', cardId: host, cores: [s.cards[from]!.cores[0]!] } as Action, db);
      expect(!r.ok && r.error.code).toBe('CORE_LOCKED');
    });
  });

  it('เซฟิโร-แอรีส Lv3 + สุสานของจักรพรรดิมาร Lv2: ส่งคอร์บนตัวที่โจมตีลงแทรชไม่ได้ = โจมตีไม่ได้ (Q3335 · ผู้เล่นรายงาน 86.3.1)', () => {
    let s = setup();
    put(s, 'p2', no('เทพพฤกษาแกะขาว เซฟิโร-แอรีส'), 4);
    const tomb = put(s, 'p2', no('สุสานของจักรพรรดิมาร'), 3);
    const mine = put(s, 'p1', DARIU, 3);
    s = toAttack(s);
    expect(canAttackWith(s, db, mine)).toBe(false);
    const r = applyAction(s, { type: 'declareAttack', player: 'p1', attackerId: mine }, db);
    expect(r.ok).toBe(false);
    // ไม่มีสุสาน = โจมตีได้ตามปกติ
    s.players.p2.field = s.players.p2.field.filter((x) => x !== tomb);
    expect(canAttackWith(s, db, mine)).toBe(true);
  });

  it('อัลติเมท โซดิแอค (SD27): เปิดเจอแต่เบรฟ [ดาราจักร] = แจ้งว่าไม่มีการ์ดที่อัญเชิญได้ · เจอสปิริต [ดาราจักร] BS23 = อัญเชิญได้', () => {
    for (const [topNo, summonable] of [
      [no('เกราะดาวตุลย์ เบรฟลิบรา'), false],
      [no('เทพมังกรพฤษภทอง ดราโกนิก-ทอรัส'), true],
    ] as const) {
      let s = setup();
      put(s, 'p1', DARIU, 1); // เงื่อนไขอัญเชิญ: สปิริตสีแดง
      const zod = put(s, 'p1', no('ดาราสูงสุด อัลติเมท โซดิแอค'), 1);
      top(s, 'p1', topNo);
      s = attack(toAttack(s), zod); // ใบบนสุดเด็คคู่แข่ง = มุฉะดาริว คอสต์ 1 = ฮิต
      s = option(s, 'เปิดการ์ดจากบนสุดเด็ค 1 ใบ');
      if (summonable) expect(s.choice?.kind).toBe('multiSummon');
      else {
        expect(s.choice?.kind).not.toBe('multiSummon');
        expect(s.log.some((e) => e.type === 'noSummonTargets')).toBe(true);
      }
    }
  });

  it('รีน [รวมร่าง][Lv3]: ได้รับเผ่าทั้งหมดของสปิริตเรา · ไลรา: นับเป็นสปิริต 2 ตัว', async () => {
    const { countAllies } = await import('../src/rules');
    const s = setup();
    const rean = put(s, 'p1', no('สัตว์ดวงดาวกิเลน รีน'), 4);
    put(s, 'p1', no('เด็กสมิง แพนเซอร์'), 1);
    // [รวมร่าง]: ต้องมีเบรฟรวมร่าง
    s.cards['rean-brave'] = { id: 'rean-brave', cardNo: db.all().find((c) => c.type === 'brave')!.cardNo, owner: 'p1', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s.cards[rean]!.braves.push('rean-brave');
    expect(cardFamilies(s, db, rean)).toContain('สมิงหัว');
    const s2 = setup();
    put(s2, 'p1', no('นักร้องดาวคู่ พี่น้องไลรา'), 1);
    expect(countAllies(s2, db, 'p1', { family: 'ดีว่า' })).toBe(2);
  });

  it('ไชนิ่ง-ริวแมน (U Draw Blade): อัญเชิญเบรฟ [ดาบกระบี่] จากมือ คอสต์รวมไม่เกิน 7 แล้วจั่ว 1 ใบ', () => {
    let s = setup();
    const blades = ['กำปั้นเพลิงชาด ฮิโนโกะนัคเคิล', 'ดาบปีศาจ เดวิดซิซเซอร์', 'ธนูหงส์มรกต นิกซ์โบว์', 'หอกเทพสายฟ้า เทรนแลนซ์'].map((n) => card(s, 'p1', no(n), 'hand'));
    put(s, 'p1', no('มังกรไฟน้อย ฮิโนโกะ'), 1); // คอสต์ 3 (เงื่อนไขอัญเชิญ)
    const ryu = card(s, 'p1', no('จักรพรรดิมังกรดาบเจิดจรัส ไชนิ่ง-ริวแมน', 3), 'hand'); // สีแดง
    const cost = payableCost(s, db, 'p1', db.get(s.cards[ryu]!.cardNo));
    s = act(s, { type: 'summon', player: 'p1', cardId: ryu, payment: s.players.p1.reserve.slice(0, cost), placement: s.players.p1.reserve.slice(cost, cost + 1) } as Action);
    s = option(s, '[U Draw Blade]');
    const c = s.choice!;
    expect(c.kind).toBe('multiSummon');
    if (c.kind !== 'multiSummon') return;
    expect(c.max).toBe(3);
    const r = applyAction(s, { type: 'choose', player: 'p1', pick: { summons: blades.slice(0, 4).map((id) => ({ cardId: id })) } } as Action, db);
    expect(r.ok).toBe(false); // 4 ใบ = คอสต์ 8
    const hand = s.players.p1.hand.length;
    s = choose(s, { summons: blades.slice(0, 3).map((id) => ({ cardId: id, cores: [s.players.p1.reserve[0]!] })).map((x, i) => ({ ...x, cores: [s.players.p1.reserve[i]!] })) } as never);
    expect(blades.slice(0, 3).every((id) => s.players.p1.field.includes(id))).toBe(true);
    expect(s.players.p1.hand.length).toBe(hand - 3 + 1);
  });
});

describe('BS23 พริซมอร์โฟ', () => {
  it('สีและเจ็มของสปิริตนี้ถือว่าเป็นสีแดง/ม่วง/ขาว/เหลือง/ฟ้าด้วย', () => {
    const s = setup();
    const id = put(s, 'p1', no('พริซมอร์โฟ'), 1);
    expect(cardColors(s, db, id)).toEqual(expect.arrayContaining(['green', 'red', 'purple', 'white', 'yellow', 'blue']));
    expect(fieldSymbols(s, db, 'p1')).toMatchObject({ green: 1, red: 1, purple: 1, white: 1, yellow: 1, blue: 1 });
  });
});

describe('ตีระบุ: ตัวที่ถูกระบุออกจากสนามก่อนป้องกัน = การโจมตีจบ (เจ้าของโปรเจกต์กำหนด)', () => {
  it('ซาจิตโต้-อพอลโลดราก้อน Lv3 รวมร่าง: ตีระบุแล้วทำลายตัวที่ระบุเอง → ตีระบุไม่สำเร็จ กลายเป็นการโจมตีปกติ ไม่ป้องกัน = ไลฟ์คู่แข่งลดตามเจ็ม (Q&A ทางการ Q24506 · เดิมจบการโจมตี)', () => {
    let s = setup();
    const sagi = put(s, 'p1', no('เทพอัศวินมังกรแสง ซาจิตโต้-อพอลโลดราก้อน'), 5); // Lv3
    brave(s, sagi, no('เกราะดาวกระทิงทอง เบรฟทอรัส'));
    const foe = put(s, 'p2', DARIU, 1); // BP 3000
    const life = s.players.p2.life.length;
    s = toAttack(s);
    {
      // เรียงลำดับเอง: ตีระบุ (บรรทัด 2) ก่อน แล้วค่อยทำลาย (บรรทัด 3)
      const r = applyAction(s, { type: 'declareAttack', player: 'p1', attackerId: sagi }, db);
      if (!r.ok) throw new Error(r.error.message);
      s = r.state;
      while (s.choice?.kind === 'order') {
        const c = s.choice;
        const i = c.effects.findIndex((e) => e.sourceId === sagi && e.source === 1);
        s = act(s, { type: 'choose', player: c.player, pick: Math.max(0, i) });
      }
    }
    const log: string[] = [];
    // ทำตามลำดับ: ตีระบุก่อน แล้วค่อยทำลาย (เลือกตัวที่ถูกระบุ)
    for (let i = 0; i < 20 && s.choice; i++) {
      const c = s.choice;
      log.push(`${c.kind}: ${c.prompt}`);
      if (c.kind === 'option') s = choose(s, c.options.findIndex((o) => o.startsWith('เลือกโจมตี')) >= 0 ? c.options.findIndex((o) => o.startsWith('เลือกโจมตี')) : 0);
      else if (c.kind === 'card') s = choose(s, foe);
      else s = choose(s, 0);
    }
    expect(s.players.p2.field).not.toContain(foe);
    s = finishBattle(s);
    log.push(...s.log.slice(-25).map((e) => JSON.stringify(e)));
    expect(s.battle, log.join('\n')).toBeNull();
    expect(s.players.p2.life.length, log.join('\n')).toBeLessThan(life);
  });
});

describe('บรรทัด [รวมร่าง] ของสปิริต = มีผลเฉพาะตอนมีเบรฟรวมร่าง', () => {
  it('สไตรค์เวิร์ม-เลโอ [รวมร่าง][Lv3]: สปิริต [ดาราจักร] ของเราได้รับเจ็มขาว +1 เฉพาะตอนเลโอมีเบรฟรวมร่าง (รายงานผู้เล่น: เคยแจกโดยไม่ได้รวมร่าง)', () => {
    const s = setup();
    const leo = put(s, 'p1', no('เทพมังกรจักรกลสิงห์ สไตรค์เวิร์ม-เลโอ'), 4); // Lv3
    const white = () => fieldSymbols(s, db, 'p1').white ?? 0;
    const alone = white();
    const bv = db.all().find((c) => c.type === 'brave')!.cardNo;
    const id = 'leo-brave';
    s.cards[id] = { id, cardNo: bv, owner: 'p1', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s.cards[leo]!.braves.push(id);
    // รวมร่างแล้ว: เลโอ (ดาราจักร) ได้เจ็มขาวเพิ่ม 1 เม็ด
    expect(white()).toBe(alone + 1);
  });

  it('กิเลน รีน [รวมร่าง][Lv3]: ได้รับเผ่าของสปิริตอื่นเฉพาะตอนมีเบรฟรวมร่าง', () => {
    const s = setup();
    const rin = put(s, 'p1', no('สัตว์ดวงดาวกิเลน รีน'), 5); // Lv3
    put(s, 'p1', DARIU, 1);
    const dariuFam = db.get(DARIU).family[0]!;
    expect(cardFamilies(s, db, rin)).not.toContain(dariuFam);
    const bv = db.all().find((c) => c.type === 'brave')!.cardNo;
    s.cards['rin-brave'] = { id: 'rin-brave', cardNo: bv, owner: 'p1', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s.cards[rin]!.braves.push('rin-brave');
    expect(cardFamilies(s, db, rin)).toContain(dariuFam);
  });
});

describe('BS10-X02 เทพโจรมัจฉาคู่ พิสเคกาเลออน', () => {
  it('เมื่อถูกอัญเชิญ: คอร์บนสปิริตอื่นทุกตัว (ทั้งสองฝ่าย) ตัวละ 1 เม็ดไปรีเสิร์ฟเจ้าของ · จั่วต่อสปิริตที่คอร์เหลือ 0', () => {
    let s = setup();
    const pis = put(s, 'p1', no('เทพโจรมัจฉาคู่ พิสเคกาเลออน'), 1);
    const mine = put(s, 'p1', DARIU, 1); // เหลือ 0
    const foe1 = put(s, 'p2', DARIU, 1); // เหลือ 0
    const foe2 = put(s, 'p2', DARIU, 3); // เหลือ 2
    const hand = s.players.p1.hand.length;
    const r1 = s.players.p1.reserve.length;
    const r2 = s.players.p2.reserve.length;
    s.queue = [{ controller: 'p1', sourceId: pis, steps: [{ do: 'coresOffEverySpirit', to: 'reserve', notSelf: true, drawPerEmptied: true } as Step], paidWithSoul: false, trashWhenDone: false }];
    s = act(s, { type: 'endMain', player: 'p1' });
    for (let i = 0; i < 10 && s.choice; i++) s = choose(s, s.choice.kind === 'card' ? s.choice.candidates[0]! : 0);
    expect(s.cards[pis]!.cores.length).toBe(1);
    expect(s.players.p1.field).not.toContain(mine);
    expect(s.players.p2.field).not.toContain(foe1);
    expect(s.cards[foe2]!.cores.length).toBe(2);
    expect(s.players.p1.reserve.length).toBe(r1 + 1);
    expect(s.players.p2.reserve.length).toBe(r2 + 2);
    expect(s.players.p1.hand.length).toBe(hand + 2);
  });

  it('[Lv2] เมื่อถูกทำลาย: นับตัวเองด้วย (นับตอนยังอยู่บนสนาม) · อยู่ตัวเดียว = ผู้เล่นทุกคนทิ้ง 1 ใบ (รายงานผู้เล่น: เคยไม่ทิ้ง)', () => {
    let s = setup();
    const pis = put(s, 'p1', no('เทพโจรมัจฉาคู่ พิสเคกาเลออน'), 3); // Lv2
    const foe = put(s, 'p2', DARIU, 1);
    const h1 = s.players.p1.hand.length;
    const h2 = s.players.p2.hand.length;
    s.queue = [{ controller: 'p2', sourceId: foe, steps: [{ do: 'destroyChosenOpponent', filter: {} } as Step], paidWithSoul: false, trashWhenDone: false }];
    s = act(s, { type: 'endMain', player: 'p1' });
    for (let i = 0; i < 10 && s.choice; i++) s = choose(s, s.choice.kind === 'card' ? s.choice.candidates[0]! : 0);
    expect(s.players.p1.field).not.toContain(pis);
    expect(s.players.p1.hand.length).toBe(h1 - 1);
    expect(s.players.p2.hand.length).toBe(h2 - 1);
  });
});

describe('[รวมร่าง] เมื่ออัลติเมทนี้… (ผู้เล่นรายงาน 86.3.1)', () => {
  const HAMMER = no('ค้อนสมิงน้ำเงิน แพนเซอร์แฮมเมอร์');
  const run = (hostNo: string, cores: number) => {
    let s = setup();
    const host = put(s, 'p1', hostNo, cores);
    brave(s, host, HAMMER);
    const victim = put(s, 'p2', DARIU, 1);
    s = attack(toAttack(s), host);
    for (let i = 0; i < 5 && s.choice; i++) s = choose(s, s.choice.kind === 'card' ? s.choice.candidates[0]! : 0);
    return { s, victim };
  };
  it('แพนเซอร์แฮมเมอร์รวมร่างกับสปิริต: โจมตีแล้วไม่ทำลาย', () => {
    const { s, victim } = run(no('เด็กสมิง แพนเซอร์'), 1);
    expect(s.players.p2.field).toContain(victim);
  });
  it('แพนเซอร์แฮมเมอร์รวมร่างกับอัลติเมท: โจมตีแล้วทำลายสปิริตคอสต์ไม่เกิน 3', () => {
    const ult = db.all().find((c) => c.type === 'ultimate' && c.cost >= 3 && c.abilities.every((a) => a.kind !== 'trigger' && a.kind !== 'staticBp'))!;
    const { s, victim } = run(ult.cardNo, 6);
    expect(s.players.p2.field).not.toContain(victim);
  });
});

describe('เบรฟเกินจำนวนเมื่อ "รวมร่างได้ 2 ใบ" หายไป (Q17922 · ผู้เล่นรายงาน 86.3.1)', () => {
  it('ชายนิ่ง เพนตัน โอเวอร์เลย์ถูกทำลาย: เจ้าของเพนตันเลือกแยกเบรฟ 1 ใบ', () => {
    let s = setup();
    s.phase = 'main';
    const overlay = put(s, 'p2', no('ชายนิ่ง เพนตัน โอเวอร์เลย์'), 1);
    const penton = put(s, 'p2', no('อัศวินศักดิ์สิทธิ์ เพนตัน'), 2);
    const b1 = brave(s, penton, 'BS31-R074');
    const b2 = brave(s, penton, 'BS31-C082');
    const ctx = { s, db, events: [] } as never;
    enqueue(ctx, { controller: 'p1', sourceId: s.players.p1.deck[0]!, steps: [{ do: 'destroyChosenOpponent', count: 1, filter: { nameIncludes: ['โอเวอร์เลย์'] } } as never], paidWithSoul: false, trashWhenDone: false } as never);
    runQueue(ctx);
    for (let i = 0; i < 4 && s.choice?.kind === 'card'; i++) s = choose(s, s.choice.candidates.includes(overlay) ? overlay : s.choice.candidates[0]!);
    expect(s.players.p2.field).not.toContain(overlay);
    expect(s.choice?.player).toBe('p2');
    s = option(s, 'แยก โอคิดาคุ');
    for (let i = 0; i < 4 && s.choice; i++) s = choose(s, s.choice.kind === 'option' ? s.choice.options.length - 1 : null);
    expect(s.cards[penton]!.braves).toEqual([b1]);
    expect(s.cards[penton]!.braves).not.toContain(b2);
  });
  it('มีโอเวอร์เลย์อยู่ = รวมร่าง 2 ใบได้ ไม่ถาม', () => {
    let s = setup();
    s.phase = 'main';
    put(s, 'p2', no('ชายนิ่ง เพนตัน โอเวอร์เลย์'), 1);
    const penton = put(s, 'p2', no('อัศวินศักดิ์สิทธิ์ เพนตัน'), 2);
    brave(s, penton, 'BS31-R074');
    brave(s, penton, 'BS31-C082');
    const ctx = { s, db, events: [] } as never;
    enqueue(ctx, { controller: 'p1', sourceId: s.players.p1.deck[0]!, steps: [{ do: 'draw', count: 1 } as never], paidWithSoul: false, trashWhenDone: false } as never);
    runQueue(ctx);
    expect(s.choice).toBeFalsy();
    expect(s.cards[penton]!.braves.length).toBe(2);
  });
  it('เกราะดาวกระทิงทอง เบรฟทอรัส: รวมร่างกับเผ่า [ขุนพลดวงดาว] หรือสปิริตคอสต์ 8 พอดี (การ์ดญี่ปุ่น コスト8 ไม่มี 以上 · ผู้เล่นรายงาน 86.5.4)', () => {
    const taurus = db.get(no('เกราะดาวกระทิงทอง เบรฟทอรัส'));
    const spirits = db.all().filter((c) => c.type === 'spirit' && !c.family.includes('ขุนพลดวงดาว'));
    const c8 = spirits.find((c) => c.cost === 8)!;
    const c9 = spirits.find((c) => c.cost === 9)!;
    const star = db.all().find((c) => c.type === 'spirit' && c.family.includes('ขุนพลดวงดาว') && c.cost !== 8)!;
    expect(braveFits(taurus, c8)).toBe(true);
    expect(braveFits(taurus, c9)).toBe(false);
    expect(braveFits(taurus, star)).toBe(true);
    // เลโอเบรฟ (コスト8以上) ยังเป็น "ตั้งแต่ 8"
    expect(braveFits(db.get(no('เกราะดาวสิงห์ เลโอเบรฟ')), c9)).toBe(true);
  });
});

describe('เอฟเฟกต์ "เมื่อถูกทำลาย" หลายอันใช้กับการ์ดใบเดียว = เจ้าของเลือก (ผู้เล่นรายงาน 86.7.0)', () => {
  const BIG = db.all().find((c) => c.type === 'spirit' && c.effects.length === 0 && c.levels[0]?.bp !== undefined && c.levels[0].bp >= 20000 && c.levels[0].cores === 1)!.cardNo;
  /** วิแอร์เจ Lv2 อยู่บนสนามก่อน แอสเคลปิโอซ Lv2 · สปิริตดาราจักรอีกตัวโจมตีแล้วแพ้การเทียบ BP ในแอทแท็คสเต็ปของเรา */
  function lose(): { s: GameState; atk: string } {
    let s = setup();
    put(s, 'p1', no('เทพสงครามกันย์ วิแอร์เจ'), 2);
    put(s, 'p1', no('เทพจักรพรรดิราชันอสรพิษ แอสเคลปิโอซ'), 4);
    const atk = put(s, 'p1', no('เทพจักรพรรดิราชันอสรพิษ แอสเคลปิโอซ'), 1);
    const big = put(s, 'p2', BIG, 1);
    s = attack(toAttack(s), atk);
    while (s.battle?.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: big });
    while (s.battle?.flash && !s.choice) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    return { s, atk };
  }

  it('ถามเจ้าของ: แอสเคลปิโอซ (กลับมาที่ฟิลด์แบบฟื้นสภาพ) หรือ วิแอร์เจ (ถูกทำลายแล้วกลับขึ้นมือ)', () => {
    const { s } = lose();
    expect(s.choice?.kind).toBe('option');
    const opts = (s.choice as { options: string[] }).options;
    expect(opts.some((o) => o.startsWith('เทพจักรพรรดิราชันอสรพิษ แอสเคลปิโอซ:') && o.includes('ฟื้นสภาพ'))).toBe(true);
    expect(opts.some((o) => o.startsWith('เทพสงครามกันย์ วิแอร์เจ:') && o.includes('กลับขึ้นมือ'))).toBe(true);
  });

  it('เลือกแอสเคลปิโอซ = อยู่บนฟิลด์แบบฟื้นสภาพ', () => {
    let { s, atk } = lose();
    s = option(s, 'เทพจักรพรรดิราชันอสรพิษ แอสเคลปิโอซ:');
    s = finishBattle(s);
    expect(s.players.p1.field).toContain(atk);
    expect(s.cards[atk]!.state).toBe('refresh');
  });

  it('เลือกวิแอร์เจ = ถูกทำลายแล้วกลับขึ้นมือ', () => {
    let { s, atk } = lose();
    s = option(s, 'เทพสงครามกันย์ วิแอร์เจ:');
    s = finishBattle(s);
    expect(s.players.p1.field).not.toContain(atk);
    expect(s.players.p1.hand).toContain(atk);
    expect(s.log.some((e) => e.type === 'destroyed' && e.cardId === atk)).toBe(true);
  });
});
