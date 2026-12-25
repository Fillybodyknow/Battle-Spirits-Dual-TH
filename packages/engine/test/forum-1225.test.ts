// เคสจาก Forum 2026-12-25 (86.15.0)
import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src';
import { accelCostDef, coreRemovalImmune, coreTakeLock, payableCost } from '../src/rules';

const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const DARIU = no('มุฉะดาริว');
const USAGI = no('ซึกิอุซางิ');
const ARIES = no('เทพพฤกษาแกะขาว เซฟิโร-แอรีส (REVIVAL)');

function setup(): GameState {
  const deck = Array<string>(40).fill(DARIU);
  return createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 12, firstPlayerSkipsAttackStep: false } }).state;
}
let seq = 0;
function put(s: GameState, player: PlayerId, cardNo: string, cores: number, soul = false): string {
  const id = `fd-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, (_, i) => {
    const coreId = `fd-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: soul && i === 0 };
    return coreId;
  });
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function act(s: GameState, action: Action): GameState {
  const r = applyAction(s, action, db);
  if (!r.ok) throw new Error(`${action.type}: ${r.error.code} ${r.error.message}`);
  return r.state;
}
/** โจมตีไม่ถูกป้องกัน เล่นจนจบ · คืนไลฟ์ที่ p1 ได้เพิ่ม */
function lifeGain(s: GameState, attackerId: string): number {
  s.players.p1.life.splice(0, 3);
  const before = s.players.p1.life.length;
  s = act(act(s, { type: 'endMain', player: 'p1' }), { type: 'declareAttack', player: 'p1', attackerId });
  for (let i = 0; i < 40 && s.battle; i++) {
    if (s.choice) s = act(s, { type: 'choose', player: s.choice.player, pick: s.choice.kind === 'order' ? 0 : null });
    else if (s.battle.step === 'declareBlock') s = act(s, { type: 'noBlock', player: 'p2' });
    else {
      const r = applyAction(s, { type: 'passFlash', player: 'p2' }, db);
      s = r.ok ? r.state : act(s, { type: 'passFlash', player: 'p1' });
    }
  }
  return s.players.p1.life.length - before;
}

describe('ซึกิอุซางิ Lv2: Holy Life ของสปิริตเราทุกตัววางคอร์ 2 เม็ด (BSC20-016 / Q11689)', () => {
  it('ตัวอื่นที่มี Holy Life โจมตี (เคสที่รายงาน: ซึกิอุซางิ Lv1 อีกใบ / คินชาจิ) = 2 เม็ด', () => {
    for (const other of [USAGI, no('คินชาจิ')]) {
      const s = setup();
      put(s, 'p1', USAGI, 3, true);
      expect(lifeGain(s, put(s, 'p1', other, 1))).toBe(2);
    }
  });
  it('Holy Life ที่จดไว้ตอนโจมตี (onBattleHitLife) ก็นับ', () => {
    const s = setup();
    put(s, 'p1', USAGI, 3, true);
    const card = db.all().find((c) => c.cardNo.startsWith('BS39-') && c.effects.some((e) => (e as { text?: string }).text?.includes('Holy Life')))!;
    expect(lifeGain(s, put(s, 'p1', card.cardNo, 3))).toBe(2);
  });
  it('ตัวเอง = 2 · มีซึกิอุซางิ Lv2 สองใบ = ยัง 2 (ไม่ซ้อน)', () => {
    let s = setup();
    expect(lifeGain(s, put(s, 'p1', USAGI, 3, true))).toBe(2);
    s = setup();
    put(s, 'p1', USAGI, 3, true);
    expect(lifeGain(s, put(s, 'p1', USAGI, 3, true))).toBe(2);
  });
  it('ไม่มีโซลคอร์ / Lv1 = 1 เม็ดตามเดิม', () => {
    for (const [cores, soul] of [[3, false], [1, true]] as const) {
      const s = setup();
      put(s, 'p1', USAGI, cores, soul);
      expect(lifeGain(s, put(s, 'p1', USAGI, 1))).toBe(1);
    }
  });
});

describe('เซฟิโร-แอรีส (REVIVAL) Lv3 + Ultra Shield เขียว (Q13452)', () => {
  /** p1: ทวินเฮดไลอ้อน (ขวา = Shield เขียว/ขาว/เหลือง) + ชาร์กา (ซ้าย = Shield แดง/ม่วง/ฟ้า) รวมร่างกับเทพมารมายา */
  function board(ariesOwner: PlayerId) {
    const s = setup();
    const aries = put(s, ariesOwner, ARIES, 4);
    const right = put(s, 'p1', no('สัตว์แปลกประหลาดลำดับที่แปด ทวินเฮดไลอ้อน'), 2);
    const left = put(s, 'p1', no('กองทหารรับจ้างทะเล ชาร์กา'), 2);
    const maya = put(s, 'p1', no('เทพมารมายา'), 0);
    s.players.p1.field = s.players.p1.field.filter((x) => x !== maya);
    s.cards[right]!.braves = [maya];
    s.cards[left]!.braves = [maya];
    s.cards[maya]!.imagine = { right, left };
    return { s, aries, right, left };
  }
  const move = (s: GameState, card: string) => applyAction(s, { type: 'moveCores', player: 'p1', moves: [{ coreId: s.cards[card]!.cores[1]!, to: { area: 'reserve' } }] } as Action, db);
  it('ฝั่งที่มี Shield เขียวย้ายคอร์ออกได้ · ฝั่งที่ Shield สีอื่นยังนำออกไม่ได้', () => {
    const { s, right, left } = board('p2');
    expect(coreTakeLock(s, db, right)).toBeNull();
    expect(move(s, right).ok).toBe(true);
    const r = move(s, left);
    expect(!r.ok && r.error.code).toBe('CORE_LOCKED');
    expect(coreRemovalImmune(s, db, left)).toBe(true);
  });
  it('เซฟิโร-แอรีสของเราเอง: Shield ไม่กันเอฟเฟกต์ฝ่ายเดียวกัน = ยังล็อก', () => {
    const { s, right } = board('p1');
    expect(coreTakeLock(s, db, right)).not.toBeNull();
  });
});

describe('ป้องกันแล้วไม่ได้เสื่อมสภาพจริง = "เมื่อสปิริตคู่แข่งเสื่อมสภาพ" ไม่ทำงาน (สมรภูมิโบราณหมื่นหอก BS24-088 · การ์ด-อูล BS38-026)', () => {
  /** p1 โจมตี p2 ป้องกันด้วย cardNo · คืนจำนวนการ์ดที่ p1 จั่วจากเน็กซัส */
  function drawn(cardNo: string, cores: number, state: 'refresh' | 'exhausted' = 'refresh'): number {
    let s = setup();
    put(s, 'p1', no('สมรภูมิโบราณหมื่นหอก'), 0);
    const atk = put(s, 'p1', DARIU, 1);
    const blk = put(s, 'p2', cardNo, cores);
    s = act(act(s, { type: 'endMain', player: 'p1' }), { type: 'declareAttack', player: 'p1', attackerId: atk });
    s.cards[blk]!.state = state;
    for (let i = 0; i < 6 && s.battle!.step !== 'declareBlock'; i++) {
      const r = applyAction(s, { type: 'passFlash', player: 'p2' }, db);
      s = r.ok ? r.state : act(s, { type: 'passFlash', player: 'p1' });
    }
    const hand = s.players.p1.hand.length;
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: blk });
    return s.players.p1.hand.length - hand;
  }
  it('การ์ด-อูล Lv2 ป้องกันโดยไม่เสื่อมสภาพ = ไม่จั่ว · Lv1 (เสื่อมสภาพ) = จั่ว 1', () => {
    const guard = no('เรือรบสมิงลำดับที่แปด การ์ด-อูล');
    expect(drawn(guard, 2)).toBe(0);
    expect(drawn(guard, 1)).toBe(1);
  });
  it('สปิริตทั่วไปป้องกัน = จั่ว 1 (Q21890)', () => {
    expect(drawn(DARIU, 1)).toBe(1);
  });
  it('ป้องกันทั้งที่เสื่อมสภาพอยู่แล้ว = ไม่ได้เสื่อมสภาพใหม่ = ไม่จั่ว', () => {
    const c = db.all().find((x) => x.type === 'spirit' && x.set === 'BS04' && x.abilities.some((a) => a.kind === 'blockWhileExhausted' && !a.allies && !a.if && !a.vsAttacker))!;
    expect(drawn(c.cardNo, 5, 'exhausted')).toBe(0);
    expect(drawn(c.cardNo, 5)).toBe(1);
  });
});

// Forum 1586006338591395932 · ทางการ Q14986 / Q1005 / Q307 / Q30311
describe('คอสต์ Accel ไม่รับผลที่ว่าด้วยการอัญเชิญ / สัญลักษณ์ลดคอสต์ของการ์ด', () => {
  const SHEPHERD = no('มนุษย์จักรกลลำดับที่หก เชพเพิร์ดดอล'); // Accel 5 (ขาว2 แดง1)
  const TRIPLE = no('No.24 ทริปเปิลเฮฟวี่');
  const accel = (s: GameState, cardNo: string) => payableCost(s, db, 'p1', accelCostDef(db.get(cardNo)));
  const summon = (s: GameState, cardNo: string) => payableCost(s, db, 'p1', db.get(cardNo));

  it('No.24 ทริปเปิลเฮฟวี่ Lv2 + โซลคอร์: อัญเชิญ = เจ็มขาว 3 เม็ด · Accel = เจ็มขาว 1 เม็ด', () => {
    const plain = setup();
    put(plain, 'p1', TRIPLE, 1);
    const s = setup();
    put(s, 'p1', TRIPLE, 1, true);
    expect(accel(s, SHEPHERD)).toBe(4);
    expect(accel(s, SHEPHERD)).toBe(accel(plain, SHEPHERD));
    expect(summon(s, SHEPHERD)).toBeLessThan(summon(plain, SHEPHERD));
  });

  it('แพนกอน (การ์ดคอสต์ ≤3 ใช้สัญลักษณ์ลดคอสต์ไม่ได้) ไม่ห้ามการลดคอสต์ของ Accel คอสต์ 3', () => {
    const LAKSH = no('เจ้าชายยักษ์ ลักษมณะ'); // Accel 3 (ฟ้า2)
    const blue = db.all().find((c) => c.type === 'nexus' && c.colors.length === 1 && c.colors[0] === 'blue' && c.symbols.blue === 1)!.cardNo;
    const s = setup();
    put(s, 'p1', blue, 0);
    const before = accel(s, LAKSH);
    expect(before).toBe(2);
    put(s, 'p1', no('แพนกอน'), 1);
    expect(accel(s, LAKSH)).toBe(before);
  });
});

// 起導者 = ผู้ปลุกกระตุ้น (เดิมบางใบแปลเป็น "ผู้ชี้นำ" = เกมมองเป็นคนละเผ่า) · 先導者 (รูทิล / ลาพิส) = ผู้ชี้นำ คนละเผ่า
describe('เผ่า ผู้ปลุกกระตุ้น (起導者)', () => {
  it('การ์ดเผ่า 起導者 ใช้ชื่อเผ่าเดียวกัน', () => {
    for (const c of ['BS38-C005', 'BS38-R048', 'BS38-R049', 'BS35-R022', 'BS32-R005']) expect(db.get(c).family, c).toContain('ผู้ปลุกกระตุ้น');
    for (const c of ['P14-X05', 'P14-X06']) expect(db.get(c).family, c).toEqual(['ผู้ชี้นำ']);
  });

  it('No.5 ออทัมไรซ์ฟิลด์: มุรามาสะตัวสปิริตถูกป้องกัน = ไลฟ์คู่แข่งลด 1', () => {
    let s = setup();
    put(s, 'p1', no('No.5 ออทัมไรซ์ฟิลด์'), 0);
    const atk = put(s, 'p1', 'BS32-R005', 1);
    const blk = put(s, 'p2', DARIU, 1);
    const before = s.players.p2.life.length;
    s = act(act(s, { type: 'endMain', player: 'p1' }), { type: 'declareAttack', player: 'p1', attackerId: atk });
    for (let i = 0; i < 40 && s.battle; i++) {
      if (s.choice) s = act(s, { type: 'choose', player: s.choice.player, pick: s.choice.kind === 'order' ? 0 : null });
      else if (s.battle.step === 'declareBlock') s = act(s, { type: 'declareBlock', player: 'p2', blockerId: blk });
      else {
        const r = applyAction(s, { type: 'passFlash', player: 'p2' }, db);
        s = r.ok ? r.state : act(s, { type: 'passFlash', player: 'p1' });
      }
    }
    expect(s.players.p2.life.length).toBe(before - 1);
  });
});
