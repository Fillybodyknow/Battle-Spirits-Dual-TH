/**
 * การ์ดที่สูญสลายเพราะจ่ายคอสต์ / ดึงคอร์มาวางตอนอัญเชิญ = "กำลังสูญสลาย" ลงแทรชหลังเอฟเฟกต์ที่เกี่ยวกับการอัญเชิญทำงานจบ
 * Q&A ทางการ 消滅に関して Q5: 「召喚したスピリットの召喚時効果や召喚されたときなど召喚に関する効果をすべて解決した後です。」
 * (ผู้เล่นรายงาน 86.6.1: เบรฟลิบราวางเน็กซัสที่เพิ่งสูญสลายจากการจ่ายคอสต์อัญเชิญเบรฟลิบราเองกลับมาได้)
 */
import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src';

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
