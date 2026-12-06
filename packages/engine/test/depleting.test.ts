/**
 * การ์ดที่สูญสลายเพราะจ่ายคอสต์ / ดึงคอร์มาวางตอนอัญเชิญ = "กำลังสูญสลาย" ลงแทรชหลังเอฟเฟกต์ที่เกี่ยวกับการอัญเชิญทำงานจบ
 * Q&A ทางการ 消滅に関して Q5: 「召喚したスピリットの召喚時効果や召喚されたときなど召喚に関する効果をすべて解決した後です。」
 * (ผู้เล่นรายงาน 86.6.1: เบรฟลิบราวางเน็กซัสที่เพิ่งสูญสลายจากการจ่ายคอสต์อัญเชิญเบรฟลิบราเองกลับมาได้)
 */
import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src';
import { cardLevel, countAllies, fieldSymbols } from '../src/rules';

const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const DARIU = no('มุฉะดาริว');

function setup(): GameState {
  const deck = Array<string>(40).fill(DARIU);
  return createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 1 } }).state;
}
let seq = 0;
function put(s: GameState, p: PlayerId, cardNo: string, cores: number): string {
  const id = `dp-${++seq}`;
  const cs = Array.from({ length: cores }, () => {
    const c = `dp-core-${++seq}`;
    s.cores[c] = { id: c, owner: p, isSoul: false };
    return c;
  });
  s.cards[id] = { id, cardNo, owner: p, state: 'refresh', cores: cs, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[p].field.push(id);
  return id;
}
function act(s: GameState, a: Action): GameState {
  const r = applyAction(s, a, db);
  if (!r.ok) throw new Error(`${a.type}: ${r.error.code} ${r.error.message}`);
  return r.state;
}

describe('สูญสลายจากการอัญเชิญ ลงแทรชหลังเอฟเฟกต์อัญเชิญจบ', () => {
  it('เบรฟลิบรา: จ่ายคอสต์ด้วยคอร์ของอารามคันนงพันรูป (โดนราโชว Lv คอสต์ +2) → อารามยังไม่อยู่ในแทรชตอน "เมื่อเบรฟนี้ถูกอัญเชิญ" = เลือกวางไม่ได้', () => {
    let s = setup();
    // ราโชว Lv2 ฝั่ง p2 + โซลคอร์ในแทรช p2 = เน็กซัสของ p1 Lv คอสต์ +2
    put(s, 'p2', no('ยักษ์นักสู้สวมเกราะ ราโชว'), 3);
    s.cores['dp-soul'] = { id: 'dp-soul', owner: 'p2', isSoul: true };
    s.players.p2.trashCores.push('dp-soul');
    const host = put(s, 'p1', no('เทพสร้างตุลย์ ลิบรา-โกเล็ม'), 1);
    const nexus = put(s, 'p1', no('อารามคันนงพันรูป'), 2);
    const libra = `dp-${++seq}`;
    s.cards[libra] = { id: libra, cardNo: no('เกราะดาวตุลย์ เบรฟลิบรา'), owner: 'p1', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s.players.p1.hand.push(libra);
    // คอสต์ 5 ลดฟ้า 2 (เจ็มของลิบรา-โกเล็ม + อาราม) = 3: คอร์ 2 ดวงจากอาราม + รีเสิร์ฟ 1
    const payment = [...s.cards[nexus]!.cores, s.players.p1.reserve.find((c) => !s.cores[c]!.isSoul)!];
    s = act(s, { type: 'summon', player: 'p1', cardId: libra, payment, placement: [], braveOnto: host });
    expect(s.cards[host]!.braves).toEqual([libra]);
    // ไม่มีเน็กซัสในมือ/แทรชตอนเอฟเฟกต์ทำงาน = ไม่ถาม · จบแล้วอารามลงแทรช
    expect(s.choice).toBeNull();
    expect(s.players.p1.field).not.toContain(nexus);
    expect(s.players.p1.trashCards).toContain(nexus);
    expect(s.depleting).toBeUndefined();
    expect(s.log.some((e) => e.type === 'depleted' && e.cardId === nexus)).toBe(true);
  });
});

describe('สถานะรอ (待機状態 · กฎทางการ Ver.17.0): การ์ดที่ถูกทำลายรอจนเอฟเฟกต์ที่เกี่ยวข้องจบ', () => {
  it('ระหว่างรอ: คอร์ยังอยู่บนการ์ด, Lv ก่อนรอ, เจ็มยังนับ, นับเป็นจำนวนสปิริต แต่ไม่อยู่บนสนาม · ลงแทรชแล้วคอร์กลับรีเสิร์ฟ', () => {
    let s = setup();
    const self = put(s, 'p1', DARIU, 3);
    put(s, 'p2', DARIU, 3);
    const lv = cardLevel(s, db, self);
    const sym = fieldSymbols(s, db, 'p1');
    const allies = countAllies(s, db, 'p1', {});
    const cores = [...s.cards[self]!.cores];
    // ทำลายตัวเอง แล้วเอฟเฟกต์เดียวกันถามเป้าต่อ (การ์ดยังรอระหว่างนั้น)
    s.queue.push({ controller: 'p1', sourceId: self, steps: [{ do: 'destroySelf' }, { do: 'removeOpponentCores', count: 1 }], paidWithSoul: false, trashWhenDone: false, started: true });
    s = act(s, { type: 'moveCores', player: 'p1', moves: [] });
    expect(s.choice).toMatchObject({ kind: 'card', player: 'p1' });
    expect(s.players.p1.field).not.toContain(self);
    expect(s.players.p1.trashCards).not.toContain(self);
    expect(s.depleting).toContain(self);
    expect(s.cards[self]!.cores).toEqual(cores);
    expect(cardLevel(s, db, self)).toBe(lv);
    expect(fieldSymbols(s, db, 'p1')).toEqual(sym);
    expect(countAllies(s, db, 'p1', {})).toBe(allies);
    s = act(s, { type: 'choose', player: 'p1', pick: (s.choice as { candidates: string[] }).candidates[0]! });
    expect(s.depleting ?? []).not.toContain(self);
    expect(s.players.p1.trashCards).toContain(self);
    expect(s.cards[self]!.cores).toEqual([]);
    expect(s.cards[self]!.waiting).toBeUndefined();
    expect(s.players.p1.reserve).toEqual(expect.arrayContaining(cores));
  });
});

describe('สถานะรอ: กลับขึ้นมือ/เด็ค (ระยะ 3)', () => {
  it('นำสปิริตกลับขึ้นมือ: ระหว่างเอฟเฟกต์ยังรอ (คอร์อยู่บนการ์ด ไม่อยู่ในมือ) · เอฟเฟกต์จบ = ขึ้นมือ คอร์กลับรีเสิร์ฟ', () => {
    let s = setup();
    const src = put(s, 'p1', DARIU, 1);
    const foe = put(s, 'p2', DARIU, 3);
    put(s, 'p2', DARIU, 3);
    const cores = [...s.cards[foe]!.cores];
    s.queue.push({ controller: 'p1', sourceId: src, steps: [{ do: 'bounceOpponent', filter: {} }, { do: 'removeOpponentCores', count: 1 }], paidWithSoul: false, trashWhenDone: false, started: true });
    s = act(s, { type: 'moveCores', player: 'p1', moves: [] });
    s = act(s, { type: 'choose', player: 'p1', pick: foe });
    expect(s.choice).toMatchObject({ kind: 'card', player: 'p1' });
    expect(s.players.p2.field).not.toContain(foe);
    expect(s.players.p2.hand).not.toContain(foe);
    expect(s.cards[foe]!.waiting?.to).toBe('hand');
    expect(s.cards[foe]!.cores).toEqual(cores);
    expect((s.choice as { candidates: string[] }).candidates).not.toContain(foe);
    s = act(s, { type: 'choose', player: 'p1', pick: (s.choice as { candidates: string[] }).candidates[0]! });
    expect(s.players.p2.hand).toContain(foe);
    expect(s.cards[foe]!.cores).toEqual([]);
    expect(s.cards[foe]!.waiting).toBeUndefined();
    expect(s.players.p2.reserve).toEqual(expect.arrayContaining(cores));
  });

  it('นำสปิริตของตัวเองกลับขึ้นมือ = มือเพิ่มโดยเอฟเฟกต์ของเรา (นับตอนขึ้นมือจริง) → เบิร์ส "หลังจากมือของคู่แข่งเพิ่มขึ้น" ของคู่แข่งเปิดได้', () => {
    let s = setup();
    const src = put(s, 'p1', DARIU, 1);
    const mine = put(s, 'p1', DARIU, 1);
    const burst = `dp-burst-${++seq}`;
    s.cards[burst] = { id: burst, cardNo: no('นินจาเขี้ยวพิศวง จากัน'), owner: 'p2', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s.players.p2.burst = burst;
    s.queue.push({ controller: 'p1', sourceId: src, steps: [{ do: 'bounceOpponent', anySide: true, filter: {} }], paidWithSoul: false, trashWhenDone: false, started: true });
    s = act(s, { type: 'moveCores', player: 'p1', moves: [] });
    s = act(s, { type: 'choose', player: 'p1', pick: mine });
    expect(s.players.p1.hand).toContain(mine);
    expect(s.choice).toMatchObject({ kind: 'option', player: 'p2' });
  });
});

describe('สถานะรอ: ตรวจการ์ด (ระยะ 5)', () => {
  it('เทวดา โปรติเอล: ถูกทำลายโดยคู่แข่ง + มีอัลติเมทของเรา = จั่ว 1 แล้วสปิริตนี้กลับขึ้นมือ (เปลี่ยนจากรอลงแทรชเป็นรอขึ้นมือ) · คอร์กลับรีเสิร์ฟ', () => {
    for (const withUlt of [true, false]) {
      let s = setup();
      const noel = put(s, 'p2', no('เทวดา โปรติเอล'), 2);
      if (withUlt) put(s, 'p2', db.all().find((c) => c.type === 'ultimate')!.cardNo, 3);
      const cores = [...s.cards[noel]!.cores];
      const hand = s.players.p2.hand.length;
      const src = put(s, 'p1', DARIU, 1);
      s.queue.push({ controller: 'p1', sourceId: src, steps: [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }], paidWithSoul: false, trashWhenDone: false, started: true });
      s = act(s, { type: 'moveCores', player: 'p1', moves: [] });
      if (s.choice?.kind === 'card') s = act(s, { type: 'choose', player: 'p1', pick: noel });
      for (let i = 0; i < 5 && s.choice; i++) s = act(s, { type: 'choose', player: s.choice.player, pick: s.choice.kind === 'option' ? 0 : (s.choice as { candidates: string[] }).candidates[0]! });
      expect(s.log.some((e) => e.type === 'destroyed' && e.cardId === noel)).toBe(true);
      expect(s.players.p2.hand.includes(noel)).toBe(withUlt);
      expect(s.players.p2.trashCards.includes(noel)).toBe(!withUlt);
      expect(s.players.p2.hand.length).toBe(hand + 1 + (withUlt ? 1 : 0));
      expect(s.cards[noel]!.cores).toEqual([]);
      expect(s.players.p2.reserve).toEqual(expect.arrayContaining(cores));
    }
  });
});

describe('สถานะรอ: คอร์บนการ์ดที่รอใช้วาง/จ่ายได้ (เจ้าของโปรเจกต์กำหนด 86.7.0)', () => {
  it('คอร์ทั้งหมดอยู่บนตัวที่ถูกนำกลับขึ้นมือ (รีเสิร์ฟว่าง) → อัญเชิญด้วยเอฟเฟกต์ต่อในเอฟเฟกต์เดียวกัน ดึงคอร์จากตัวที่รอมาวางได้', () => {
    let s = setup();
    const src = put(s, 'p1', DARIU, 3); // ตัวที่ถูกนำกลับขึ้นมือ
    const cores = [...s.cards[src]!.cores];
    const user = 'dp-hand-src';
    s.cards[user] = { id: user, cardNo: DARIU, owner: 'p1', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s.players.p1.trashCores.push(...s.players.p1.reserve);
    s.players.p1.reserve = [];
    const inHand = 'dp-hand-1';
    s.cards[inHand] = { id: inHand, cardNo: DARIU, owner: 'p1', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s.players.p1.hand.push(inHand);
    s.queue.push({ controller: 'p1', sourceId: user, steps: [{ do: 'bounceOpponent', filter: {}, anySide: true }, { do: 'summonFromHandFree', filter: {} }], paidWithSoul: false, trashWhenDone: false, started: true });
    s = act(s, { type: 'moveCores', player: 'p1', moves: [] });
    s = act(s, { type: 'choose', player: 'p1', pick: src });
    expect(s.cards[src]!.waiting?.to).toBe('hand');
    if (s.choice?.kind === 'card') s = act(s, { type: 'choose', player: 'p1', pick: inHand });
    expect(s.choice).toMatchObject({ kind: 'placeCores', player: 'p1' });
    s = act(s, { type: 'choose', player: 'p1', pick: { pay: cores.slice(0, 2) } });
    expect(s.players.p1.field).toContain(inHand);
    expect(s.cards[inHand]!.cores).toEqual(cores.slice(0, 2));
    expect(s.players.p1.hand).toContain(src);
    expect(s.players.p1.reserve).toEqual([cores[2]]);
  });
});
