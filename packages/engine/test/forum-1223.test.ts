// เคสจาก Forum 2026-12-23 (86.13.5)
import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src';
import { cardSymbolTotal, hasUltraShield, matchesFilter } from '../src/rules';

const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const DARIU = no('มุฉะดาริว');

function setup(): GameState {
  const deck = Array<string>(40).fill(DARIU);
  return createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 12, firstPlayerSkipsAttackStep: false } }).state;
}
let seq = 0;
function put(s: GameState, player: PlayerId, cardNo: string, cores: number): string {
  const id = `fc-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `fc-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: false };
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
/** ประกาศโจมตีแล้วเล่นการต่อสู้จนจบ (ไม่มีใครใช้ Flash · คู่แข่งไม่ป้องกัน) */
function attack(s: GameState, attackerId: string): GameState {
  s = act(s, { type: 'declareAttack', player: 'p1', attackerId });
  for (let i = 0; i < 30 && s.battle; i++) {
    if (s.choice) s = act(s, { type: 'choose', player: s.choice.player, pick: null });
    else if (s.battle.step === 'declareBlock') s = act(s, { type: 'noBlock', player: 'p2' });
    else {
      const r = applyAction(s, { type: 'passFlash', player: 'p2' }, db);
      s = r.ok ? r.state : act(s, { type: 'passFlash', player: 'p1' });
    }
  }
  return s;
}

describe('Forum 2026-12-23', () => {
  it('"เมื่อเป็นการโจมตีครั้งแรกในเทิร์น ฟื้นสภาพ" ทำงานแค่การโจมตีครั้งแรก (การ์ดที่ฟื้นสภาพแล้วโจมตีซ้ำไม่ฟื้นสภาพอีก)', () => {
    let s = setup();
    // SD35 ร็อคเก็ต-เร็กกิส Lv2: เมื่อสปิริตนี้โจมตี ถ้าเป็นการโจมตีครั้งแรกในเทิร์น ฟื้นสภาพ (เงื่อนไขเดียวกับทวินเฮด-คอลลี่)
    const rocket = put(s, 'p1', no('สัตว์กระโดดลำดับที่สี่ ร็อคเก็ต-เร็กกิส'), 3);
    s = act(s, { type: 'endMain', player: 'p1' });
    s = attack(s, rocket);
    expect(s.cards[rocket]!.state).toBe('refresh');
    s = attack(s, rocket);
    expect(s.cards[rocket]!.state).toBe('exhausted');
    expect(s.attackedThisTurn?.ids).toHaveLength(2);
  });
  it('วอลชีพส์ Lv2: การ์ดที่ถูกทิ้งจากเด็คในเทิร์นคู่แข่ง อัญเชิญได้เฉพาะ "การ์ดสปิริต" (การ์ดเบรฟ เช่น เทพมารขาว อัญเชิญไม่ได้)', () => {
    let s = setup();
    put(s, 'p2', no('นครกำแพงเมือง วอลชีพส์'), 1);
    const src = put(s, 'p1', DARIU, 1);
    // บนสุดเด็คของ p2 = เทพมารขาว (เบรฟ) 3 ใบ
    const ids = [0, 1, 2].map(() => {
      const id = `fc-card-${++seq}`;
      s.cards[id] = { id, cardNo: no('เทพมารขาว'), owner: 'p2', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
      s.players.p2.deck.unshift(id);
      return id;
    });
    s.queue.push({ controller: 'p1', sourceId: src, steps: [{ do: 'mill', count: 3 }], paidWithSoul: false, trashWhenDone: false });
    s = act(s, { type: 'moveCores', player: 'p1', moves: [] });
    for (let i = 0; i < 5 && s.choice; i++) s = act(s, { type: 'choose', player: s.choice.player, pick: s.choice.kind === 'option' ? 0 : null });
    expect(ids.every((id) => !s.players.p2.field.includes(id))).toBe(true);
    expect(s.players.p2.trashCards).toEqual(expect.arrayContaining(ids));
  });
});

describe('Forum 2026-12-23 (รอบเย็น)', () => {
  it('เบรฟที่อยู่เดี่ยวบนสนามนับเป็นสปิริต (ตัวกรอง types spirit) · เบรฟในมือไม่นับ', () => {
    const s = setup();
    const phoenix = no('มังกรปืนใหญ่วิหคเพลิง ฟีนิกซ์-แคนนอน (REVIVAL)');
    const onField = put(s, 'p2', phoenix, 0);
    expect(matchesFilter(s, db, onField, { types: ['spirit'], maxBp: 4000 })).toBe(true);
    const inHand = 'fc-hand-brave';
    s.cards[inHand] = { id: inHand, cardNo: phoenix, owner: 'p2', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s.players.p2.hand.push(inHand);
    expect(matchesFilter(s, db, inHand, { types: ['spirit'] })).toBe(false);
  });
  it('แมมโม-อีจิส Lv3 มี Ultra Shield (เทพมารเครื่องกลฝั่งขวาทำลายได้เมื่อมันเสื่อมสภาพ)', () => {
    const s = setup();
    const id = put(s, 'p1', no('เทพรวมร่างจักรกลลำดับที่หก แมมโม-อีจิส'), 4);
    expect(hasUltraShield(s, db, id)).toBe(true);
  });
  it('เทพมารสายฟ้ารวมร่างทันทีโดยจ่ายคอสต์ด้วยคอร์ของผู้รวมร่างจนสูญสลาย: "เมื่อเบรฟนี้ถูกอัญเชิญ" ยังทำงาน และ Ultra Shield (สปิริต/อัลติเมท/เน็กซัส/เมจิค) ไม่กันเอฟเฟกต์ของเบรฟ', () => {
    let s = setup();
    const host = put(s, 'p1', no('ยาชิอุม'), 1);
    const shiranui = put(s, 'p2', no('นักรบเครื่องกล ชิรานุอิ'), 1);
    const th = s.players.p1.deck.shift()!;
    s.cards[th]!.cardNo = no('เทพมารสายฟ้า');
    s.players.p1.hand.push(th);
    const reserve = s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul);
    s = act(s, { type: 'summon', player: 'p1', cardId: th, payment: [...reserve.slice(0, 2), s.cards[host]!.cores[0]!], placement: [], braveOnto: host });
    expect(s.choice?.kind).toBe('option');
    // ตัวเลือกแรก = ทำลายสปิริตทั้งหมดที่มี Shield/Ultra Shield
    s = act(s, { type: 'choose', player: 'p1', pick: 0 });
    expect(s.players.p2.field).not.toContain(shiranui);
    // แล้วจึงถามว่าให้เบรฟอยู่บนสนามต่อหรือไม่
    expect(s.choice?.prompt).toContain('ไม่ได้รวมร่างแล้ว');
  });
  it('[ชุดนักเรียน] โซเนีย-เอ-วาสป์ ถูกทำลายโดยคู่แข่ง: วางคอร์จากวอยด์บนตัวเองได้ (Q31511) แล้วกลับขึ้นมือ คอร์ไปรีเสิร์ฟ', () => {
    let s = setup();
    const sonia = put(s, 'p1', no('[ชุดนักเรียน] โซเนีย-เอ-วาสป์'), 1);
    const blocker = put(s, 'p2', DARIU, 1);
    s = act(s, { type: 'endMain', player: 'p1' });
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: sonia });
    const before = s.players.p1.reserve.length;
    for (let i = 0; i < 30 && s.battle; i++) {
      if (s.choice) {
        const c = s.choice as { kind: string; options?: string[]; candidates?: string[] };
        if (c.kind === 'card') {
          // เป้า = ตัวที่รอ (ไม่มีสปิริตทีมอื่นบนสนาม)
          expect(c.candidates).toEqual([sonia]);
          s = act(s, { type: 'choose', player: s.choice.player, pick: sonia });
          continue;
        }
        const opts = c.options ?? [];
        // ตัวเลือกเดียวตามข้อความการ์ด (+ ไม่ใช้)
        if (opts.some((o) => o.includes('ทไวไลท์โกธิค'))) expect(opts.length).toBe(2);
        const idx = opts.findIndex((o) => o.includes('วางคอร์จากวอยด์'));
        s = act(s, { type: 'choose', player: s.choice.player, pick: idx >= 0 ? idx : null });
      } else if (s.battle.step === 'declareBlock') s = act(s, { type: 'declareBlock', player: 'p2', blockerId: blocker });
      else {
        const r = applyAction(s, { type: 'passFlash', player: 'p2' }, db);
        s = r.ok ? r.state : act(s, { type: 'passFlash', player: 'p1' });
      }
    }
    expect(s.players.p1.hand).toContain(sonia);
    // คอร์เดิม 1 + จากวอยด์ 1 กลับรีเสิร์ฟ
    expect(s.players.p1.reserve.length).toBe(before + 2);
  });
  for (const locked of [false, true]) {
    it(`กรีด-ด็อก Plunder: ${locked ? 'มีป่าหินหน้ายักษ์ (การ์ดในแทรชใช้เอฟเฟกต์ไม่ได้) = ใช้เอฟเฟกต์เมจิคที่ทิ้งไม่ได้ (Q6300)' : 'ไม่มีเน็กซัส = ใช้เอฟเฟกต์เมจิคที่ทิ้งได้'}`, () => {
      let s = setup();
      const dog = put(s, 'p1', no('สิบสองจักรพรรดิเทพแห่งปีจอ กรีด-ด็อก'), 3);
      // ระหว่าง Seal: โซลคอร์อยู่ที่ไลฟ์เรา
      const soul = 'pl-soul';
      s.cores[soul] = { id: soul, owner: 'p1', isSoul: true };
      s.players.p1.life.push(soul);
      if (locked) put(s, 'p2', no('ป่าหินหน้ายักษ์'), 1);
      const magic = s.players.p2.deck.shift()!;
      s.cards[magic]!.cardNo = no('โอเชียนเอนเนอร์จี');
      s.players.p2.hand = [magic];
      s = act(s, { type: 'endMain', player: 'p1' });
      s = act(s, { type: 'declareAttack', player: 'p1', attackerId: dog });
      const seen: string[] = [];
      for (let i = 0; i < 12 && s.choice; i++) {
        const c = s.choice as { kind: string; options?: string[]; candidates?: string[] };
        if (c.options) seen.push(...c.options);
        const pick = c.kind === 'order' ? 0 : c.kind === 'card' ? (c.candidates?.includes(magic) ? magic : (c.candidates?.[0] ?? null)) : c.options ? Math.max(0, c.options.findIndex((o) => o.includes('โอเชียนเอนเนอร์จี'))) : null;
        s = act(s, { type: 'choose', player: s.choice.player, pick });
      }
      expect(s.players.p2.trashCards).toContain(magic);
      expect(seen.some((o) => o.includes('โอเชียนเอนเนอร์จี'))).toBe(!locked);
    });
  }
  it('แอบโซลูทซีโร่ "ในเทิร์นนี้เจ็มเป็น 0": ตัวนับเจ็มของการ์ด (Run The Distance ต่อจำนวนเจ็ม ฯลฯ) = 0 · เทิร์นถัดไปกลับปกติ', () => {
    const s = setup();
    const ex = put(s, 'p1', no('สิบสองจักรพรรดิเทพแห่งปีมะเมีย เอ็กซ์ซี้ด'), 3);
    expect(cardSymbolTotal(s, db, ex)).toBe(2);
    s.symbolsZeroCards = [{ cardId: ex, turn: s.turn }];
    expect(cardSymbolTotal(s, db, ex)).toBe(0);
    s.turn += 1;
    expect(cardSymbolTotal(s, db, ex)).toBe(2);
  });
});
