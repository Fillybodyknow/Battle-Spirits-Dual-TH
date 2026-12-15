/**
 * ไฮเปอร์โนวา-ดราก้อน + อัลติเมท กริฟฟอน + ดาบปีศาจ เดวิดซิซเซอร์ (รายงานผู้เล่น 86.6.2: "เจ็มไม่งอก")
 * เดิมเงื่อนไข "การ์ดที่ฮิตคอสต์ไม่เกิน 6" อยู่ที่ trigger = ตรวจตอนเข้าคิวไม่ได้ → ไฮเปอร์โนวาไม่เคยทำงาน
 */
import { expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState } from '../src';
import { fieldSymbols } from '../src/rules';

const db = loadAllCards();
const no = (n: string) => db.all().find((c) => c.name === n)!.cardNo;
const DARIU = no('มุฉะดาริว');
let seq = 0;
function put(s: GameState, p: 'p1' | 'p2', cardNo: string, cores: number): string {
  const id = `hn-${++seq}`;
  const cs = Array.from({ length: cores }, () => {
    const c = `hn-c${++seq}`;
    s.cores[c] = { id: c, owner: p, isSoul: false };
    return c;
  });
  s.cards[id] = { id, cardNo, owner: p, state: 'refresh', cores: cs, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[p].field.push(id);
  return id;
}

it('ไฮเปอร์โนวา-ดราก้อน: U Trigger ของอัลติเมทเราฮิตการ์ดคอสต์ไม่เกิน 6 = อัลติเมทนั้นได้เจ็มอัลติเมท +1 · เดวิดซิซเซอร์ทำให้เป็นเจ็มม่วงด้วย → กริฟฟอนได้ U Trigger เพิ่มตามเจ็มม่วงที่งอก', () => {
  let s = createGame({ db, decks: { p1: Array(40).fill(DARIU), p2: Array(40).fill(DARIU) }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 5, firstPlayerSkipsAttackStep: false } }).state;
  const ult = put(s, 'p1', no('อัลติเมท กริฟฟอน'), 2); // Lv4
  const dv = 'hn-devid';
  s.cards[dv] = { id: dv, cardNo: no('ดาบปีศาจ เดวิดซิซเซอร์'), owner: 'p1', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.cards[ult]!.braves.push(dv);
  put(s, 'p1', no('ไฮเปอร์โนวา-ดราก้อน'), 1);
  put(s, 'p2', DARIU, 3);
  expect(fieldSymbols(s, db, 'p1').purple).toBe(1);
  // ใบบนสุดเด็คคู่แข่ง: ฮิต 3 ใบ (คอสต์ ≤6 = เจ็มงอก) แล้วกริฟฟอนคอสต์ 8 อีก 2 ใบ (ไม่ต่ำกว่า = Guard · ไม่งอก)
  for (let i = 0; i < 2; i++) {
    const g = `hn-guard-${i}`;
    s.cards[g] = { id: g, cardNo: no('อัลติเมท กริฟฟอน'), owner: 'p2', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s.players.p2.deck.splice(3, 0, g);
  }
  const deck = s.players.p2.deck.length;
  const act = (a: Action) => {
    const r = applyAction(s, a, db);
    if (!r.ok) throw new Error(r.error.message);
    s = r.state;
  };
  act({ type: 'endMain', player: 'p1' });
  act({ type: 'declareAttack', player: 'p1', attackerId: ult });
  let maxPurple = 1;
  for (let i = 0; i < 20 && s.choice; i++) {
    const c = s.choice;
    maxPurple = Math.max(maxPurple, fieldSymbols(s, db, 'p1').purple ?? 0);
    // เรียงให้ไฮเปอร์โนวาทำงานก่อน U Trigger ที่ทำงานเพิ่มของกริฟฟอน
    const pick = c.kind === 'order' ? Math.max(0, s.queue.findIndex((q) => db.get(s.cards[q.sourceId]!.cardNo).name === 'ไฮเปอร์โนวา-ดราก้อน')) : c.kind === 'option' ? 0 : (c as { candidates: string[] }).candidates[0]!;
    act({ type: 'choose', player: c.player, pick } as Action);
  }
  expect(maxPurple).toBeGreaterThanOrEqual(2);
  // ตรวจจำนวนเจ็มม่วงใหม่ก่อน U Trigger ที่เพิ่มทุกครั้ง (Q193622 · ผู้เล่นรายงาน 86.9.1) · ไฮเปอร์โนวาทำจบก่อนครั้งถัดไป (Q193592)
  // ม่วง 1 → ปกติฮิต (2) → เพิ่มครั้งที่ 1 ฮิต (3) → 2 ฮิต (4) → 3 Guard (4) → 4 Guard (4) → ครั้งที่ 5 ต้องมี 5 = หยุด
  expect(deck - s.players.p2.deck.length).toBe(5);
});

it('trigger ห้ามใส่เงื่อนไขที่ต้องดูจากเอฟเฟกต์ในคิวไว้ที่ระดับ trigger (ตรวจตอนเข้าคิวไม่ได้ = ไม่เคยทำงาน) · ใส่ที่ step แทน', () => {
  const ITEM_ONLY = /"(uTriggerCard|uTriggerHitsAtLeast|chosenIs|subjectIs|lifeLostByOpponentEffect)"/;
  const bad = db.all().flatMap((c) => c.abilities.filter((a) => a.kind === 'trigger' && a.if && ITEM_ONLY.test(JSON.stringify(a.if))).map(() => c.name));
  expect(bad).toEqual([]);
});
