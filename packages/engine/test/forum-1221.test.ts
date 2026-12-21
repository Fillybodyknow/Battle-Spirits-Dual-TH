// เคสจาก Forum 2026-12-21 (86.13.3)
import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src';

const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const DARIU = no('มุฉะดาริว');

function setup(): GameState {
  const deck = Array<string>(40).fill(DARIU);
  return createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 12, firstPlayerSkipsAttackStep: false } }).state;
}
let seq = 0;
function put(s: GameState, player: PlayerId, cardNo: string, cores: number): string {
  const id = `tf-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `tf-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: false };
    return coreId;
  });
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function card(s: GameState, player: PlayerId, cardNo: string): string {
  const id = `tf-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].hand.push(id);
  return id;
}
function act(s: GameState, action: Action): GameState {
  const r = applyAction(s, action, db);
  if (!r.ok) throw new Error(`${action.type}: ${r.error.code} ${r.error.message}`);
  let next = r.state;
  while (next.choice?.kind === 'order') next = act(next, { type: 'choose', player: next.choice.player, pick: 0 });
  return next;
}
function toMain(s: GameState): GameState {
  expect(s.phase).toBe('main');
  return s;
}

describe('Forum 2026-12-21', () => {
  it('คิชูด็อก: ชีลด์-โพลาร์แบร์บนสนามไม่กลับเด็ค และการ์ดในมือไม่รับผล', () => {
    let s = setup();
    s = toMain(s);
    const me = s.turnPlayer;
    const opp: PlayerId = me === 'p1' ? 'p2' : 'p1';
    put(s, opp, no('สุนัขเครื่องกล คิชูด็อก'), 1);
    const bear = put(s, me, no('ช่างซ่อมบำรุงลำดับที่หก ชีลด์-โพลาร์แบร์'), 1);
    const other = put(s, me, DARIU, 1);
    const magic = card(s, me, no('มนตราดรอว์'));
    const keep = card(s, me, DARIU);
    const pay = s.players[me].reserve.filter((c) => !s.cores[c]!.isSoul).slice(0, 3);
    s = act(s, { type: 'useMagic', player: me, cardId: magic, timing: 'main', payment: pay });
    let guard = 0;
    while (s.choice && guard++ < 10) {
      const c = s.choice as { kind: string; player: PlayerId; candidates?: string[]; min?: number; count?: number };
      if (c.kind === 'discard' || c.kind === 'multiCard') s = act(s, { type: 'choose', player: c.player, pick: { cards: c.candidates!.filter((id) => id !== keep).slice(0, c.count ?? 2) } } as Action);
      else if (c.candidates) s = act(s, { type: 'choose', player: c.player, pick: c.candidates[0]! } as Action);
      else s = act(s, { type: 'choose', player: c.player, pick: 0 } as Action);
    }
    expect(s.players[me].field).toContain(bear);
    expect(s.players[me].field).not.toContain(other);
    expect(s.players[me].hand).toContain(keep);
  });
});

describe('Forum 2026-12-21 เซ็นจู', () => {
  it('เซ็นจู Catalyze → ทำลายคอสต์รวมไม่เกิน 10 ได้หลายตัว แม้คู่แข่งเปิดเบิร์ส', () => {
    let s = createGame({ db, decks: { p1: Array(40).fill(DARIU), p2: Array(40).fill(DARIU) }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 12, firstPlayerSkipsAttackStep: false } }).state;
    const senju = put(s, 'p1', no('ราชันดอกบัว เซ็นจู'), 3);
    s.cores[s.cards[senju]!.cores[0]!]!.isSoul = true;
    const b = card(s, 'p1', no('เมียวโอหมัดเหล็ก'));
    s.players.p1.hand = s.players.p1.hand.filter((x) => x !== b);
    s.players.p1.burst = b;
    const ck1 = put(s, 'p2', no('ชิกเก้นไนท์'), 1);
    const ck2 = put(s, 'p2', no('ชิกเก้นไนท์'), 1);
    const yf = put(s, 'p2', no('อัศวินลำดับที่สอง ยูรอส-ฟัลคอน'), 1);
    const ob = card(s, 'p2', no('อัศวินลำดับที่สี่ เฮฟวี่ควิก'));
    s.players.p2.hand = s.players.p2.hand.filter((x) => x !== ob);
    s.players.p2.burst = ob;
    s = act(s, { type: 'endMain', player: 'p1' });
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: senju });
    for (let i = 0; i < 20 && s.choice; i++) {
      const c = s.choice as { kind: string; player: PlayerId; candidates?: string[]; budget?: unknown };
      if (c.kind === 'multiCard' && c.budget) s = act(s, { type: 'choose', player: c.player, pick: { cards: c.candidates! } } as Action);
      else if (c.kind === 'option') s = act(s, { type: 'choose', player: c.player, pick: 0 } as Action);
      else if (c.kind === 'placeCores') s = act(s, { type: 'choose', player: c.player, pick: { pay: s.players[c.player].reserve.slice(0, 1) } } as Action);
      else if (c.candidates) s = act(s, { type: 'choose', player: c.player, pick: c.candidates[0]! } as Action);
      else break;
    }
    expect(s.players.p2.field).not.toContain(ck1);
    expect(s.players.p2.field).not.toContain(ck2);
    expect(s.players.p2.field).not.toContain(yf);
  });
});

describe('Forum 2026-12-21 ไวท์ไรเดอร์ / เอแคลร์-ชิฟฟอน', () => {
  it('ไวท์ไรเดอร์: อัญเชิญเบรฟ [มังกรมรณะ] แบบรวมร่างทันที จ่ายด้วยคอร์ในรีเสิร์ฟคู่แข่งได้', () => {
    let s = setup();
    put(s, 'p1', no('มังกรสี่อัศวินลำดับที่ห้า ไวท์ไรเดอร์'), 2);
    const host = put(s, 'p1', no('มังกรสี่อัศวินลำดับที่ห้า ไวท์ไรเดอร์'), 2);
    const md = card(s, 'p1', no('เทพมารมังกร'));
    const oppPay = s.players.p2.reserve.filter((c) => !s.cores[c]!.isSoul).slice(0, 3);
    const before = s.players.p1.reserve.length;
    s = act(s, { type: 'summon', player: 'p1', cardId: md, payment: oppPay, placement: [], braveOnto: host, braveSide: 'right' });
    expect(s.cards[host]!.braves).toContain(md);
    expect(s.players.p1.reserve.length).toBe(before);
    expect(s.players.p2.reserve.some((c) => oppPay.includes(c))).toBe(false);
  });

  it('เอแคลร์-ชิฟฟอน: ทำลายเน็กซัสที่ถือว่าเป็นสปิริต (แพนเจีย) = นับเป็นสปิริตที่ถูกทำลาย ได้จั่ว', () => {
    let s = setup();
    const atk = put(s, 'p1', DARIU, 1);
    // เน็กซัสที่เป็นสปิริต BP20000 โดน -13000 มาแล้วรอบหนึ่งในเทิร์นนี้ (ในเกมจริงใช้ชิฟฟอน 2 ใบ) · แพนเจียถูกทำลายด้วย = 2 ตัว
    put(s, 'p2', no('มังกรต้นกำเนิดแห่งสีฟ้า แพนเจีย'), 4);
    const nx = put(s, 'p2', no('สมบัติลับแห่งจักรวรรดิทะเล'), 1);
    const ch = card(s, 'p1', no('เทพภูตอาหารเลิศรส เอแคลร์-ชิฟฟอน'));
    s = act(s, { type: 'endMain', player: 'p1' });
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: atk });
    if (s.battle?.flash?.priority === 'p2') s = act(s, { type: 'passFlash', player: 'p2' });
    s.turnBuffs = [{ player: 'p2', turn: s.turn, amount: -13000, filter: { types: ['spirit', 'brave', 'ultimate'] }, sourceId: atk, opp: true }];
    const hand = s.players.p1.hand.length;
    s = act(s, { type: 'accel', player: 'p1', cardId: ch, payment: s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul).slice(0, 8) });
    for (let i = 0; i < 5 && s.choice; i++) s = act(s, { type: 'choose', player: s.choice.player, pick: 0 } as Action);
    expect(s.players.p2.field).not.toContain(nx);
    // ชิฟฟอนไปนอกมือ (ยังอยู่ใน hand) + จั่ว 2 (แพนเจีย + เน็กซัสที่ถือว่าเป็นสปิริต)
    expect(s.players.p1.hand.length).toBe(hand + 2);
  });
});
