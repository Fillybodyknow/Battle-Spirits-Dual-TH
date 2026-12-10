import { describe, expect, it } from 'vitest';
import { loadStarterCards, SD03_DECK } from '@bs/cards';
import { applyAction, createGame, currentBp, effectsNegated, payableCost, type Action, type GameState, type PlayerId } from '../src';

const db = loadStarterCards();
// ชื่อการ์ดไม่ซ้ำกันทั้งฐานข้อมูล (การ์ดของ Starter Deck ส่วนใหญ่เขียนไว้ใน Booster Set)
const no = (name: string, _set?: string) => db.all().find((c) => c.name === name)!.cardNo;

const WING = no('โดจิวิหคเขียว'); // คอสต์ 0 BP 1000/2000 (1/3)
const SEA = no('โดจิทะเลฟ้า'); // [Crush] BP 5000/6000/8000 (1/2/4)
const WHITE = no('โดจินกาขาว'); // เอฟเฟกต์แทนที่การถูกทำลาย คอสต์ 3
const SQUID = no('ยาริสควิด'); // ไม่มีเอฟเฟกต์ คอสต์ 3 BP 7000/14000 (1/4)
const WATER = no('เมียวโอญาณวารี'); // BP 4000/5000/6000 (1/2/4)
const HYDRA = no('เรือมังกรคู่ ไฮดร้าชิพ'); // Brave คอสต์ 4: ผู้รวมร่าง BP+4000
const TEMPLE = no('อารามคันนงพันรูป'); // Nexus Lv1 Core 0, Lv2 Core 1
const BLESS = no('โซเกคิ เบลส'); // Magic [Flash] ทำลาย 2 ตัว
const DEEP = no('เมียวโอทะเลคราม'); // คอสต์ 6 BP 5000/10000 (1/4)
const RED = no('เมียวโอดาบแดง'); // BP 4000/7000/9000 (1/2/4)
const MANTRA = no('มนตราดรอว์'); // Magic [Main] จั่ว 3 ทิ้ง 2
const REDEEM = no('เมียวโอแห่งการไถ่บาป'); // คอสต์ 10 BP 10000/15000/18000 (1/3/6)
const NIRVANA = no('ฮะไดเมียวโอ เนอวาน่า'); // คอสต์ 9 BP 7000/11000/13000/35000 (1/3/4/10)
const BLUE = no('เมียวโอดาบฟ้า'); // BP 4000/8000 (1/3)
const BURST_WALL = no('เบิร์สวอลล์', 'SD01'); // Magic คอสต์ 4 มีเอฟเฟกต์ Burst
const DARIU = no('มุฉะดาริว', 'BS01'); // คอสต์ 1 ไม่มีเอฟเฟกต์ BP 3000/6000/8000 (1/3/5)
const FONG = no('ราชาผึ้ง ฟง-นี้ด', 'SD02'); // คอสต์ 7
const PANTHER = no('นินจาเขี้ยวพิศวง รับแพนเธอร์', 'SD02'); // คอสต์ 3: Lv2 BP+4000 ถ้ารีเสิร์ฟมีโซลคอร์
const SOULDRAW = no('โซลดรอว์', 'BS01'); // Magic คอสต์ 5

/** เกมไม่สับเด็ค p1 เริ่มก่อนและโจมตีได้เทิร์นแรก ที่เหลือในเด็คเป็นมุฉะดาริว (คอสต์ 1)
 *  top = ใบบนสุดของเด็คหลังจั่วมือเริ่มต้น 4 ใบ (ใบที่จะถูกทิ้งก่อน) */
function setup(p1: string[] = [], p2: string[] = []): GameState {
  const filler = Array<string>(4).fill(DARIU);
  const build = (top: string[]) => [...filler, ...top, ...Array<string>(36 - top.length).fill(DARIU)];
  return createGame({
    db,
    decks: { p1: build(p1), p2: build(p2) },
    seed: 1,
    firstPlayer: 'p1',
    shuffleDecks: false,
    config: { initialReserve: 12, firstPlayerSkipsAttackStep: false },
  }).state;
}

let seq = 0;
function put(s: GameState, player: PlayerId, cardNo: string, cores: number, soul = false): string {
  const id = `t-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, (_, i) => {
    const coreId = `t-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: soul && i === 0 };
    return coreId;
  });
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
/** การ์ดใหม่บนมือ */
function inHand(s: GameState, player: PlayerId, cardNo: string): string {
  const id = `t-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].hand.push(id);
  return id;
}

function actRaw(s: GameState, action: Action): GameState {
  const r = applyAction(s, action, db);
  if (!r.ok) throw new Error(`${action.type}: ${r.error.code} ${r.error.message}`);
  return r.state;
}
function act(s: GameState, action: Action): GameState {
  let next = actRaw(s, action);
  while (next.choice?.kind === 'order') next = actRaw(next, { type: 'choose', player: next.choice.player, pick: 0 });
  return next;
}
const choose = (s: GameState, pick: Extract<Action, { type: 'choose' }>['pick']) => act(s, { type: 'choose', player: s.choice!.player, pick });
const normalReserve = (s: GameState, player: PlayerId) => s.players[player].reserve.filter((id) => !s.cores[id]!.isSoul);
const toAttack = (s: GameState) => act(s, { type: 'endMain', player: 'p1' });
const attack = (s: GameState, attackerId: string) => act(s, { type: 'declareAttack', player: 'p1', attackerId });
const trashCount = (s: GameState, p: PlayerId) => s.players[p].trashCards.length;
const pay = (s: GameState, player: PlayerId, cardNo: string) => normalReserve(s, player).slice(0, payableCost(s, db, player, db.get(cardNo)));

describe('SD03 ข้อมูล', () => {
  it('ทุกบรรทัดเอฟเฟกต์มีสคริปต์ และเด็คครบ 40 ใบ', () => {
    for (const card of db.all().filter((c) => c.cardNo.startsWith('SD03'))) {
      expect(card.abilities.length, card.name).toBe(card.effects.length);
    }
    expect(SD03_DECK.reduce((n, e) => n + e.count, 0)).toBe(40);
  });
});

describe('SD03 ทิ้งเด็คคู่แข่ง', () => {
  it('โดจิทะเลฟ้า [Crush]: ทิ้งเด็คคู่แข่งเท่าเลเวล', () => {
    const s = setup();
    const id = put(s, 'p1', SEA, 2); // Lv2
    const after = attack(toAttack(s), id);
    expect(trashCount(after, 'p2')).toBe(2);
  });

  it('เมียวโอทะเลคราม Lv2: ทิ้ง 7 แล้วส่ง Soul Core ลงแทรชเพื่อทิ้งอีก 7', () => {
    const s = setup();
    const id = put(s, 'p1', DEEP, 4, true);
    let x = attack(toAttack(s), id);
    expect(trashCount(x, 'p2')).toBe(7);
    expect(x.choice?.kind).toBe('option');
    x = choose(x, 0);
    expect(trashCount(x, 'p2')).toBe(14);
    expect(x.cards[id]!.cores.some((c) => x.cores[c]!.isSoul)).toBe(false);
    expect(x.choice).toBeNull();
  });

  it('เมียวโอดาบแดง Lv2: ทิ้งเจอเมจิค → ทำลายสปิริตคอสต์ไม่เกิน 5 ของคู่แข่ง', () => {
    const s = setup([], [DARIU, SOULDRAW, DARIU]);
    const target = put(s, 'p2', SQUID, 1);
    const id = put(s, 'p1', RED, 2);
    let x = attack(toAttack(s), id);
    expect(x.choice?.kind).toBe('card');
    x = choose(x, target);
    expect(x.players.p2.field).not.toContain(target);
  });

  it('เมียวโอดาบแดง: แอทแท็คสเต็ปของเรา เอฟเฟกต์สปิริตคอสต์ไม่เกิน 4 ของคู่แข่งไม่ทำงาน', () => {
    const s = setup();
    const panther = put(s, 'p2', PANTHER, 2); // BP 3000 + 4000 (รีเสิร์ฟมีโซลคอร์)
    put(s, 'p1', RED, 1);
    expect(currentBp(s, db, panther)).toBe(7000);
    const x = toAttack(s);
    expect(currentBp(x, db, panther)).toBe(3000);
  });

  it('เมียวโอดาบแดง: "คอสต์ไม่เกิน 4" นับคอสต์บนสนาม (รวมเบรฟที่รวมร่าง) · ผู้เล่นรายงาน 86.7.5: จูปิเตอร์เซเบอร์คอสต์ +2', () => {
    const s = setup();
    const panther = put(s, 'p2', PANTHER, 2); // คอสต์ 3 · Lv2 BP+4000 (รีเสิร์ฟมีโซลคอร์)
    const brave = `t-card-${++seq}`;
    s.cards[brave] = { id: brave, cardNo: HYDRA, owner: 'p2', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s.cards[panther]!.braves.push(brave); // + เบรฟคอสต์ 4 = คอสต์บนสนาม 7
    const lone = put(s, 'p2', PANTHER, 2); // คอสต์ 3 ไม่มีเบรฟ = ยังถูกปิด
    put(s, 'p1', RED, 1);
    const x = toAttack(s);
    expect(effectsNegated(x, db, panther)).toBe(false);
    expect(currentBp(x, db, panther)).toBe(11000); // 3000 + เบรฟ 4000 + เอฟเฟกต์ตัวเอง 4000
    expect(effectsNegated(x, db, lone)).toBe(true);
  });

  it('เมียวโอดาบแดง: สปิริตที่มี Ultra Shield ฟ้าไม่ถูกปิดเอฟเฟกต์ → ไม่ถูกทำลาย (ผู้เล่นรายงาน: ฮิดาสุดีเฟนเดอร์)', () => {
    const s = setup([], [DARIU, SOULDRAW, DARIU]);
    const hidasu = put(s, 'p2', no('แปดอัศวินเก็นจิ ฮิดาสุดีเฟนเดอร์'), 1); // คอสต์ 3 Ultra Shield ม่วง/ฟ้า
    const squid = put(s, 'p2', SQUID, 1);
    const id = put(s, 'p1', RED, 2);
    let x = attack(toAttack(s), id);
    expect(effectsNegated(x, db, hidasu)).toBe(false);
    expect(effectsNegated(x, db, squid)).toBe(true);
    // เป้าทำลายเหลือแค่ยาริสควิด (ฮิดาสุไม่รับผล)
    if (x.choice?.kind === 'card') {
      expect(x.choice.candidates).not.toContain(hidasu);
      x = choose(x, squid);
    }
    expect(x.players.p2.field).toContain(hidasu);
    expect(x.players.p2.field).not.toContain(squid);
  });

  it('เรือมังกรคู่ ไฮดร้าชิพ: ผู้รวมร่าง BP+4000, โจมตีทิ้ง 1 ใบ เจอคอสต์ 6+ → ฟื้นสภาพ', () => {
    const s = setup([], [FONG]);
    const host = put(s, 'p1', SQUID, 1);
    const brave = `t-card-${++seq}`;
    s.cards[brave] = { id: brave, cardNo: HYDRA, owner: 'p1', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s.cards[host]!.braves.push(brave);
    expect(currentBp(s, db, host)).toBe(11000);
    const x = attack(toAttack(s), host);
    expect(trashCount(x, 'p2')).toBe(1);
    expect(x.cards[host]!.state).toBe('refresh');
  });

  it('ลำดับ Chain: ดาบแดงทิ้งเด็ค → อาราม → ไฮดร้าชิพ (เกิดพร้อมกันตอนโจมตี) → อาราม', () => {
    const s = setup();
    const temple = put(s, 'p1', TEMPLE, 1);
    const red = put(s, 'p1', RED, 2, true);
    const brave = `t-card-${++seq}`;
    s.cards[brave] = { id: brave, cardNo: HYDRA, owner: 'p1', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s.cards[red]!.braves.push(brave);
    const x = attack(toAttack(s), red);
    const order = x.log.flatMap((e) => (e.type === 'effectResolving' ? [e.cardId] : []));
    expect(order).toEqual([red, temple, brave, temple]);
    expect(trashCount(x, 'p2')).toBe(3 + 5 + 1 + 5);
  });

  it('ลำดับ Chain: หน้าเลือกเอฟเฟกต์มีเอฟเฟกต์ของ Brave ที่ยังค้างอยู่ด้วย (ทะเลคราม Lv2 + ไฮดร้าชิพ + อาราม)', () => {
    const s = setup();
    put(s, 'p1', TEMPLE, 1);
    const deep = put(s, 'p1', DEEP, 4, true);
    const brave = `t-card-${++seq}`;
    s.cards[brave] = { id: brave, cardNo: HYDRA, owner: 'p1', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s.cards[deep]!.braves.push(brave);
    let x = actRaw(toAttack(s), { type: 'declareAttack', player: 'p1', attackerId: deep });
    expect(x.choice?.kind).toBe('order');
    x = actRaw(x, { type: 'choose', player: 'p1', pick: 0 }); // ทะเลคราม ทิ้ง 7 → อาราม + ทะเลคราม Lv2 เกิด
    expect(x.choice?.kind === 'order' && x.choice.effects.map((e) => e.sourceId)).toContain(brave);
  });

  it('ทะเลคราม Lv2 เกิดสองครั้ง (ทิ้ง 7 ของตัวเอง + ทิ้ง 1 ของไฮดร้าชิพ): หน้าเลือกรวมเป็นอันเดียว และใช้ Soul Core ได้ครั้งเดียว', () => {
    const s = setup();
    put(s, 'p1', TEMPLE, 1);
    const deep = put(s, 'p1', DEEP, 4, true);
    const brave = `t-card-${++seq}`;
    s.cards[brave] = { id: brave, cardNo: HYDRA, owner: 'p1', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s.cards[deep]!.braves.push(brave);
    let x = actRaw(toAttack(s), { type: 'declareAttack', player: 'p1', attackerId: deep });
    const pickSource = (st: GameState, sourceId: string) => {
      if (st.choice?.kind !== 'order') throw new Error('ไม่ใช่หน้าเลือกลำดับ');
      return actRaw(st, { type: 'choose', player: 'p1', pick: st.choice.effects.findIndex((e) => e.sourceId === sourceId) });
    };
    x = pickSource(x, deep); // ทะเลคราม ทิ้ง 7 → ทะเลคราม Lv2 + อาราม เกิด
    x = pickSource(x, brave); // ไฮดร้าชิพ (ให้ทะเลคราม) ทิ้ง 1 → ทะเลคราม Lv2 เกิดอีกครั้ง + อาราม
    expect(x.choice?.kind).toBe('order');
    if (x.choice?.kind !== 'order') return;
    // ทะเลคราม Lv2 สองอันมี key เดียวกัน (หน้าจอรวมเป็น ×2)
    const deepKeys = x.choice.effects.filter((e) => e.sourceId === deep).map((e) => e.key);
    expect(deepKeys).toHaveLength(2);
    expect(new Set(deepKeys).size).toBe(1);

    // ใช้ Soul Core ครั้งแรก → ครั้งที่สองไม่มี Soul Core แล้ว จึงไม่ถามอีก
    x = pickSource(x, deep);
    expect(x.choice?.kind).toBe('option');
    const before = trashCount(x, 'p2');
    x = choose(x, 0);
    expect(trashCount(x, 'p2')).toBeGreaterThanOrEqual(before + 7);
    expect(x.cards[deep]!.cores.some((id) => x.cores[id]!.isSoul)).toBe(false);
    while (x.choice?.kind === 'order') x = actRaw(x, { type: 'choose', player: 'p1', pick: 0 });
    expect(x.choice?.kind === 'option' && x.choice.sourceId === deep).toBe(false);
  });

  it('เอฟเฟกต์ที่เหมือนกันทุกอย่างค้างอยู่สองอัน (ไม่มีอันอื่น): ไม่ต้องถามลำดับ', () => {
    const s = setup();
    const deep = put(s, 'p1', DEEP, 4, true);
    const brave = `t-card-${++seq}`;
    s.cards[brave] = { id: brave, cardNo: HYDRA, owner: 'p1', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s.cards[deep]!.braves.push(brave);
    let x = actRaw(toAttack(s), { type: 'declareAttack', player: 'p1', attackerId: deep });
    if (x.choice?.kind !== 'order') throw new Error('ต้องเลือกลำดับตอนโจมตี');
    x = actRaw(x, { type: 'choose', player: 'p1', pick: x.choice.effects.findIndex((e) => e.sourceId === deep) }); // ทิ้ง 7 → Lv2
    if (x.choice?.kind !== 'order') throw new Error('ต้องเลือกระหว่าง Lv2 กับไฮดร้าชิพ');
    x = actRaw(x, { type: 'choose', player: 'p1', pick: x.choice.effects.findIndex((e) => e.sourceId === brave) }); // ทิ้ง 1 → Lv2 อีกอัน
    // เหลือทะเลคราม Lv2 สองอันที่เหมือนกัน: ไปที่ตัวเลือกใช้ Soul Core เลย
    expect(x.choice?.kind).toBe('option');
  });

  it('เมียวโอญาณวารี Lv2: เมจิคถูกทิ้งในแอทแท็คสเต็ปของเรา → คอร์วอยด์ 1 เม็ดบนสปิริตเรา', () => {
    const s = setup([], [SOULDRAW]);
    const water = put(s, 'p1', WATER, 2);
    const sea = put(s, 'p1', SEA, 1);
    let x = attack(toAttack(s), sea);
    expect(x.choice?.kind).toBe('card');
    x = choose(x, water);
    expect(x.cards[water]!.cores).toHaveLength(3);
  });

  it('อารามคันนงพันรูป Lv2: สปิริตที่มีโซลคอร์ทิ้งเด็คด้วยเอฟเฟกต์เมื่อโจมตี → ทิ้งเพิ่ม 5', () => {
    const s = setup();
    put(s, 'p1', TEMPLE, 1);
    const sea = put(s, 'p1', SEA, 1, true);
    const x = attack(toAttack(s), sea);
    expect(trashCount(x, 'p2')).toBe(1 + 5);
  });

  it('อารามคันนงพันรูป Lv2: อัลติเมทที่มีโซลคอร์ทิ้งเด็คตอนโจมตี = ไม่ทิ้งเพิ่ม ("ของสปิริตเรา")', () => {
    const s = setup();
    put(s, 'p1', TEMPLE, 1);
    const golem = put(s, 'p1', db.all().find((c) => c.cardNo === 'BS24-X08')!.cardNo, 1, true);
    const before = s.players.p2.deck.length;
    let x = attack(toAttack(s), golem);
    while (x.choice) x = act(x, { type: 'choose', player: x.choice.player, pick: 0 });
    const milled = before - x.players.p2.deck.length;
    expect(milled % 3 === 1 || milled === 1).toBe(true); // U Trigger 1 + ฮิต 3×คอสต์ · ไม่มี +5
  });

  it('ฮะไดเมียวโอ เนอวาน่า: ทำลายสปิริตคอสต์สูงสุด แล้วทิ้งเด็คเท่าคอสต์', () => {
    const s = setup();
    const big = put(s, 'p2', FONG, 1); // คอสต์ 7
    put(s, 'p2', SQUID, 1);
    const id = put(s, 'p1', NIRVANA, 1);
    const x = attack(toAttack(s), id);
    expect(x.players.p2.field).not.toContain(big);
    expect(trashCount(x, 'p2')).toBe(1 + 7); // ฟง-นี้ด + ทิ้งเด็ค 7
  });

  /** Brave รวมร่างกับ host (ไม่อยู่ในแถวสนามเอง) */
  function fuse(s: GameState, host: string, cardNo: string): string {
    const owner = s.cards[host]!.owner;
    const id = inHand(s, owner, cardNo);
    s.players[owner].hand = s.players[owner].hand.filter((x) => x !== id);
    s.cards[host]!.braves.push(id);
    return id;
  }

  it('เนอวาน่า: สปิริตที่รวมร่างกับ Brave คอสต์ = สปิริต + Brave → ทิ้งเด็คตามคอสต์รวม', () => {
    // ฟง-นี้ด (7) + เท็ปโปนานะฟุชิ (4) = 11
    const s = setup();
    const big = put(s, 'p2', FONG, 1);
    fuse(s, big, no('เท็ปโปนานะฟุชิ'));
    const id = put(s, 'p1', NIRVANA, 1);
    const before = s.players.p2.deck.length;
    const x = attack(toAttack(s), id);
    expect(x.players.p2.field).not.toContain(big);
    expect(before - x.players.p2.deck.length).toBe(11);
  });

  it('เนอวาน่า: "คอสต์สูงสุด" นับคอสต์ Brave ที่รวมร่างด้วย', () => {
    // ยาริสควิด (3) + เท็ปโปนานะฟุชิ (4) = 7 สูงกว่ารับแพนเธอร์ (3) ตัวเดียว → ไม่ต้องถามเลือก ทำลายตัวที่รวมร่าง
    const s = setup();
    const fused = put(s, 'p2', SQUID, 1);
    fuse(s, fused, no('เท็ปโปนานะฟุชิ'));
    const lone = put(s, 'p2', PANTHER, 1);
    const id = put(s, 'p1', NIRVANA, 1);
    const x = attack(toAttack(s), id);
    expect(x.players.p2.field).not.toContain(fused);
    expect(x.players.p2.field).toContain(lone);
  });

  it('เนอวาน่า Lv2: คอสต์ 3 ถูกทิ้งโดยเอฟเฟกต์ของอารามคันนงพันรูป (ไม่ใช่ของสปิริตเมียวโอ) → ไม่ฟื้นสภาพ', () => {
    // เนอวาน่า (โซลคอร์) โจมตี: ทำลายมุฉะดาริว (คอสต์ 1) → ทิ้ง 1 ใบ (ดาริว ไม่เจอคอสต์ 3)
    // → อาราม Lv2 ทิ้งอีก 5 ใบ เจอยาริสควิด (คอสต์ 3)
    const s = setup([], [DARIU, DARIU, SQUID]);
    put(s, 'p1', TEMPLE, 1);
    put(s, 'p2', DARIU, 1);
    const id = put(s, 'p1', NIRVANA, 3, true);
    let x = attack(toAttack(s), id);
    for (let i = 0; i < 5 && x.choice; i++) x = choose(x, 0);
    expect(trashCount(x, 'p2')).toBe(1 + 1 + 5); // ดาริวที่ถูกทำลาย + เนอวาน่าทิ้ง 1 + อารามทิ้ง 5
    expect(x.players.p2.trashCards.some((c) => x.cards[c]!.cardNo === SQUID)).toBe(true);
    expect(x.cards[id]!.state).toBe('exhausted');
  });

  it('เนอวาน่า Lv2 (โซลคอร์): คอสต์ 3 ถูกทิ้งโดยเอฟเฟกต์ของเมียวโอ → สปิริตนั้นฟื้นสภาพ', () => {
    const s = setup([], [SQUID]);
    put(s, 'p1', NIRVANA, 3, true);
    const deep = put(s, 'p1', DEEP, 1);
    const x = attack(toAttack(s), deep);
    expect(x.cards[deep]!.state).toBe('refresh');
  });

  it('เมียวโอแห่งการไถ่บาป: การ์ดที่มีเบิร์สถูกทิ้ง → อัญเชิญจากมือไม่จ่ายคอสต์', () => {
    const s = setup([], [BURST_WALL]);
    const card = inHand(s, 'p1', REDEEM);
    const deep = put(s, 'p1', DEEP, 1);
    let x = attack(toAttack(s), deep);
    expect(x.choice?.kind).toBe('option');
    x = choose(x, 0);
    expect(x.choice?.kind).toBe('placeCores');
    x = choose(x, { pay: normalReserve(x, 'p1').slice(0, 1) });
    expect(x.players.p1.field).toContain(card);
  });

  it('เมียวโอแห่งการไถ่บาป: ทิ้งเด็คสองครั้ง (ทะเลคราม Lv1 + Lv2) อัญเชิญได้ครั้งเดียว ไม่ซ้ำบนสนาม', () => {
    // เด็คคู่แข่ง: ใบที่ 1 และใบที่ 8 มีเบิร์ส → การทิ้ง 7 ใบแต่ละครั้งเจอเบิร์ส
    const s = setup([], [BURST_WALL, DARIU, DARIU, DARIU, DARIU, DARIU, DARIU, BURST_WALL]);
    const card = inHand(s, 'p1', REDEEM);
    const deep = put(s, 'p1', DEEP, 4, true);
    // ไม่ใช้ act/choose (เลือกลำดับอัตโนมัติ): ต้องเลือกลำดับเองให้เกิดสถานการณ์เดียวกับในเกม
    const pickRaw = (st: GameState, pick: Extract<Action, { type: 'choose' }>['pick']) => actRaw(st, { type: 'choose', player: st.choice!.player, pick });
    let x = actRaw(toAttack(s), { type: 'declareAttack', player: 'p1', attackerId: deep }); // ทิ้ง 7 → ไถ่บาป (บนมือ) + ทะเลคราม Lv2
    let summoned = 0;
    let pendingRedeem = 0;
    for (let guard = 0; guard < 20 && x.choice; guard++) {
      const c = x.choice;
      pendingRedeem = Math.max(pendingRedeem, x.queue.filter((q) => q.sourceId === card).length);
      if (c.kind === 'order') {
        // ให้ทะเคราม Lv2 (ทิ้งเพิ่ม) ทำงานก่อนการไถ่บาป: การไถ่บาปจะค้างอยู่สองอัน
        const i = c.effects.findIndex((e) => e.sourceId === deep);
        x = actRaw(x, { type: 'choose', player: c.player, pick: i >= 0 ? i : 0 });
      } else if (c.kind === 'option') {
        x = pickRaw(x, 0); // ใช้ทุกตัวเลือก (ส่ง Soul Core ทิ้ง 7 / อัญเชิญ)
      } else if (c.kind === 'placeCores') {
        summoned++;
        x = pickRaw(x, { pay: normalReserve(x, 'p1').slice(0, 1) });
      } else break;
    }
    expect(pendingRedeem).toBe(2); // สถานการณ์ที่เกิดบั๊ก: เอฟเฟกต์ไถ่บาปค้างสองอัน
    expect(summoned).toBe(1);
    expect(x.players.p1.field.filter((id) => id === card)).toHaveLength(1);
    expect(x.players.p1.hand).not.toContain(card);
  });

  it('เมียวโอดาบฟ้า: ทิ้ง 3 + (โซลคอร์) นำสปิริตวิญญาณนักรบในแทรชกลับขึ้นมือ', () => {
    const s = setup();
    const old = `t-card-${++seq}`;
    s.cards[old] = { id: old, cardNo: DEEP, owner: 'p1', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s.players.p1.trashCards.push(old);
    const id = put(s, 'p1', BLUE, 1, true);
    let x = attack(toAttack(s), id);
    expect(trashCount(x, 'p2')).toBe(3);
    x = choose(x, old);
    expect(x.players.p1.hand).toContain(old);
  });
});

describe('SD03 ถูกทำลาย', () => {
  it('โซเกคิ เบลส: ทำลาย 2 ตัว แล้วทิ้งเด็คเท่าคอสต์รวม', () => {
    const s = setup();
    const a = put(s, 'p2', SQUID, 1); // คอสต์ 3
    const b = put(s, 'p2', PANTHER, 1); // คอสต์ 3
    const magic = inHand(s, 'p1', BLESS);
    let x = act(s, { type: 'useMagic', player: 'p1', cardId: magic, payment: pay(s, 'p1', BLESS), timing: 'flash' });
    x = choose(x, { cards: [a, b] });
    expect(x.players.p2.field).toHaveLength(0);
    expect(trashCount(x, 'p2')).toBe(2 + 6);
  });

  it('โดจินกาขาว: เมื่อถูกทำลายโดยเอฟเฟกต์คู่แข่ง ทิ้งเด็คคู่แข่ง 3 ใบแล้วอยู่ต่อแบบเสื่อมสภาพ', () => {
    const s = setup();
    const white = put(s, 'p2', WHITE, 1);
    const magic = inHand(s, 'p1', BLESS);
    let x = act(s, { type: 'useMagic', player: 'p1', cardId: magic, payment: pay(s, 'p1', BLESS), timing: 'flash' });
    x = choose(x, white);
    expect(x.choice?.kind).toBe('option');
    expect(x.choice?.player).toBe('p2');
    x = choose(x, 0);
    expect(x.players.p2.field).toContain(white);
    expect(x.cards[white]!.state).toBe('exhausted');
    expect(trashCount(x, 'p1')).toBe(3 + 1); // เด็ค p1 ถูกทิ้ง 3 + โซเกคิ เบลส
    // ถือว่าถูกทำลายแล้ว: ทิ้งเด็คคู่แข่งตามคอสต์ของตัวนี้ (3)
    expect(trashCount(x, 'p2')).toBe(3);
  });

  it('โดจินกาขาว: รอดในเทิร์นคู่แข่ง → เจ้าของเทิร์นเรียง "คงอยู่" ก่อน เอฟเฟกต์ "เมื่อถูกทำลายโดยคู่แข่ง" ไม่ทำงาน (กติกา 11)', () => {
    const s = setup();
    const white = put(s, 'p2', WHITE, 1);
    const wing = put(s, 'p2', WING, 1);
    const magic = inHand(s, 'p1', BLESS);
    let x = act(s, { type: 'useMagic', player: 'p1', cardId: magic, payment: pay(s, 'p1', BLESS), timing: 'flash' });
    // ทำลาย 2 ตัว: เลือกทีเดียว (โดจินกาขาวก่อน แล้วโดจิวิหคเขียว)
    x = choose(x, { cards: [white, wing] });
    // โดจินกาขาว: ทิ้งเด็ค p1 3 ใบ ให้ตัวที่ถูกทำลายอยู่ต่อ (ถามทีละตัว)
    while (x.choice?.kind === 'option' && x.choice.player === 'p2') x = choose(x, 0);
    expect(x.players.p2.field).toContain(wing);
    // p1 ถือเทิร์นและเป็นฝ่ายทำลาย: เรียงให้ "คงอยู่" เกิดก่อน → เอฟเฟกต์เมื่อถูกทำลายของโดจิวิหคเขียวไม่ทันเห็นการถูกทำลาย
    expect(x.log.some((e) => e.type === 'abilityTriggered' && e.cardId === wing)).toBe(false);
  });

  it('โดจิวิหคเขียว: ถูกทำลายโดยคู่แข่ง → อัญเชิญเมียวโอจากมือ (มีโซลคอร์ = ลดคอสต์ครบ)', () => {
    const s = setup();
    const wing = put(s, 'p1', WING, 1, true);
    const deep = inHand(s, 'p1', DEEP); // คอสต์ 6 ลด ฟ้า 3 → จ่าย 3
    put(s, 'p2', SQUID, 1); // BP 7000 ป้องกัน
    let x = attack(toAttack(s), wing);
    while (x.battle?.flash) x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
    x = act(x, { type: 'declareBlock', player: 'p2', blockerId: x.players.p2.field[0]! });
    while (x.battle?.flash) x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
    expect(x.players.p1.field).not.toContain(wing);
    expect(x.choice?.kind).toBe('card');
    x = choose(x, deep);
    expect(x.choice?.kind).toBe('payCost');
    expect(x.choice?.kind === 'payCost' && x.choice.cost).toBe(3);
    x = choose(x, { pay: normalReserve(x, 'p1').slice(0, 3) });
    x = choose(x, { pay: normalReserve(x, 'p1').slice(0, 1) });
    expect(x.players.p1.field).toContain(deep);
  });

  it('มนตราดรอว์: จั่ว 3 ทิ้ง 2 (มีโซลคอร์บนเมียวโอ/โดจิ = ทิ้ง 1)', () => {
    const s = setup();
    const m1 = inHand(s, 'p1', MANTRA);
    let x = act(s, { type: 'useMagic', player: 'p1', cardId: m1, payment: pay(s, 'p1', MANTRA), timing: 'main' });
    const before = x.players.p1.hand.length;
    // ทิ้ง 2 ใบ: เลือกทีเดียว
    x = choose(x, { cards: x.players.p1.hand.slice(0, 2) });
    expect(x.players.p1.hand.length).toBe(before - 2);
    expect(x.choice).toBeNull();

    const t = setup();
    put(t, 'p1', SEA, 1, true);
    const m2 = inHand(t, 'p1', MANTRA);
    let y = act(t, { type: 'useMagic', player: 'p1', cardId: m2, payment: pay(t, 'p1', MANTRA), timing: 'main' });
    y = choose(y, y.players.p1.hand[0]!);
    expect(y.choice).toBeNull();

    // BS34 โดจิ คลื่นเล็ก (เดิมพิมพ์ชื่อผิดเป็น "โคจิ" → เคยต้องทิ้ง 2 ใบ · รายงานผู้เล่น 83.0.0)
    const u = setup();
    put(u, 'p1', no('โดจิ คลื่นเล็ก'), 1, true);
    const m3 = inHand(u, 'p1', MANTRA);
    let z = act(u, { type: 'useMagic', player: 'p1', cardId: m3, payment: pay(u, 'p1', MANTRA), timing: 'main' });
    z = choose(z, z.players.p1.hand[0]!);
    expect(z.choice).toBeNull();
  });
});
