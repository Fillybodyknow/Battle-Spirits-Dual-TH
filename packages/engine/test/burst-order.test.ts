import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src';

const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const DARIU = no('มุฉะดาริว'); // สีแดง คอสต์ 1 BP 3000 ไม่มีเอฟเฟกต์
const FORT = no('ป้อมปราการเครื่องกล ฮาคุเกอิน'); // เบิร์ส: หลังจากสปิริตของเราถูกทำลายโดยคู่แข่ง → อัญเชิญการ์ดนี้

function setup(): GameState {
  const deck = Array<string>(40).fill(DARIU);
  return createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 12, firstPlayerSkipsAttackStep: false } }).state;
}
let seq = 0;
function put(s: GameState, player: PlayerId, cardNo: string, cores: number): string {
  const id = `bo-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `bo-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: false };
    return coreId;
  });
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function setBurst(s: GameState, player: PlayerId, cardNo: string): string {
  const id = `bo-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].burst = id;
  return id;
}
function act(s: GameState, a: Action): GameState {
  const r = applyAction(s, a, db);
  if (!r.ok) throw new Error(r.error.message);
  return r.state;
}
const choose = (s: GameState, pick: Extract<Action, { type: 'choose' }>['pick']) => act(s, { type: 'choose', player: s.choice!.player, pick });
const optionIndex = (s: GameState, text: string) => (s.choice as { options: string[] }).options.findIndex((o) => o.includes(text));

// กติกาเอเทอร์นัล Ver.17.0 ข้อ 6「バーストの発動を宣言するタイミング」: ประกาศได้เฉพาะตอนเงื่อนไขเกิด · ฝ่ายที่ไม่ใช่เจ้าของเทิร์นประกาศก่อน
// → เจ้าของเทิร์น → ทำตามลำดับที่ประกาศ (= เบิร์สของฝ่ายที่ไม่ใช่เจ้าของเทิร์นทำก่อน · เจ้าของเทิร์นเลือกลำดับไม่ได้)
describe('เบิร์สของทั้งสองฝ่ายเกิดพร้อมกัน', () => {
  it('ทำลายกันเองจากการเทียบ BP: คู่แข่งประกาศก่อน → เราประกาศ → เบิร์สของคู่แข่งทำก่อน (ไม่มีคำถามเรียงลำดับ)', () => {
    let s = setup();
    s.phase = 'attack';
    const atk = put(s, 'p1', DARIU, 1);
    const blk = put(s, 'p2', DARIU, 1);
    const b1 = setBurst(s, 'p1', FORT);
    const b2 = setBurst(s, 'p2', FORT);
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: atk });
    for (let i = 0; i < 4 && s.battle?.flash; i++) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: blk });
    for (let i = 0; i < 4 && s.battle?.flash; i++) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    // ประกาศ: คู่แข่ง (ไม่ใช่เจ้าของเทิร์น) ก่อน
    expect(s.choice).toMatchObject({ kind: 'option', player: 'p2' });
    s = choose(s, optionIndex(s, 'เปิด'));
    // แล้วเจ้าของเทิร์นประกาศ (ก่อนเบิร์สของคู่แข่งทำงาน)
    expect(s.choice).toMatchObject({ kind: 'option', player: 'p1' });
    expect(s.players.p2.burst).toBe(b2);
    s = choose(s, optionIndex(s, 'เปิด'));
    // ทำตามลำดับที่ประกาศ: เบิร์สของคู่แข่งก่อน (อัญเชิญ = วางคอร์ของ p2)
    expect(s.choice?.kind).not.toBe('order');
    expect(s.choice).toMatchObject({ player: 'p2' });
    expect(s.players.p2.burst).toBe(null);
    expect(s.players.p1.burst).toBe(b1);
  });

  it('ฝ่ายหนึ่งไม่ประกาศ = อีกฝ่ายทำตามปกติ', () => {
    let s = setup();
    s.phase = 'attack';
    const atk = put(s, 'p1', DARIU, 1);
    const blk = put(s, 'p2', DARIU, 1);
    const b1 = setBurst(s, 'p1', FORT);
    const b2 = setBurst(s, 'p2', FORT);
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: atk });
    for (let i = 0; i < 4 && s.battle?.flash; i++) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: blk });
    for (let i = 0; i < 4 && s.battle?.flash; i++) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    s = choose(s, optionIndex(s, 'ไม่เปิด'));
    expect(s.choice).toMatchObject({ kind: 'option', player: 'p1' });
    s = choose(s, optionIndex(s, 'เปิด'));
    expect(s.choice).toMatchObject({ player: 'p1' });
    expect(s.players.p2.burst).toBe(b2);
    expect(s.players.p1.burst).toBe(null);
    void b1;
  });
});
