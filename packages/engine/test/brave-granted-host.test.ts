import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src';
import { payableCost } from '../src/rules';

/**
 * [ร่วมร่าง] ที่ตั้ง "เมื่อจบการต่อสู้" ไว้ แล้วผู้ร่วมร่างออกจากสนามกลางการต่อสู้:
 * เอฟเฟกต์ต้องไม่ไปตกที่เบรฟที่เหลือเดี่ยวบนสนาม (รายงานบั๊ก DreamS: ชิซุรุ + ฮิเมะสึรุอิจิมอนจิ + มิคาซึกิ โดนกำแพงผลึกขาว)
 */
const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const SHIZURU = no('เจ้าหญิงดาบศักดิ์สิทธิ์ ชิซุรุ');
const HIMETSURU = no('ฮิเมะสึรุอิจิมอนจิ');
const MIKAZUKI = no('ดาบชีพอัสนี มิคาซึกิ');
const WALL = no('กำแพงผลึกขาว');
const DARIU = no('มุฉะดาริว');

let seq = 0;
function setup(): GameState {
  const deck = Array<string>(40).fill(DARIU);
  return createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 12, firstPlayerSkipsAttackStep: false } }).state;
}
function card(s: GameState, p: PlayerId, cardNo: string, cores: number): string {
  const id = `gh-${++seq}`;
  const cs = Array.from({ length: cores }, () => {
    const c = `gh-core-${++seq}`;
    s.cores[c] = { id: c, owner: p, isSoul: false };
    return c;
  });
  s.cards[id] = { id, cardNo, owner: p, state: 'refresh', cores: cs, turnBp: 0, usedThisTurn: [], braves: [] };
  return id;
}
function act(s: GameState, a: Action): GameState {
  const r = applyAction(s, a, db);
  if (!r.ok) throw new Error(`${a.type}: ${r.error.code} ${r.error.message}`);
  return r.state;
}
function answerOne(x: GameState, asked: string[]): GameState {
  const c = x.choice!;
  if (c.kind === 'option') {
    asked.push(...c.options);
    return act(x, { type: 'choose', player: c.player, pick: c.options.length - 1 });
  }
  if (c.kind === 'order') return act(x, { type: 'choose', player: c.player, pick: 0 });
  throw new Error('choice ' + c.kind);
}
/** ตอบทุกตัวเลือกด้วย "ไม่ใช้" (ตัวเลือกท้าย) / เลือกลำดับแรก · ผ่าน Flash · ไม่ป้องกัน จนจบการต่อสู้ — จดคำถามที่เจอ */
function settle(s: GameState, asked: string[]): GameState {
  let x = s;
  for (let i = 0; i < 60; i++) {
    const c = x.choice;
    if (c) {
      if (c.kind === 'option') {
        asked.push(...c.options);
        x = act(x, { type: 'choose', player: c.player, pick: c.options.length - 1 });
      } else if (c.kind === 'order') x = act(x, { type: 'choose', player: c.player, pick: 0 });
      else if (c.kind === 'placeCores') x = act(x, { type: 'choose', player: c.player, pick: { pay: x.players[c.player].reserve.slice(0, 1) } });
      else throw new Error('choice ' + c.kind);
      continue;
    }
    if (x.battle?.flash) {
      x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
      continue;
    }
    if (x.battle && x.battle.step === 'declareBlock') {
      x = act(x, { type: 'noBlock', player: 'p2' } as Action);
      continue;
    }
    break;
  }
  return x;
}

describe('[ร่วมร่าง] เมื่อผู้ร่วมร่างออกจากสนามกลางการต่อสู้', () => {
  function attackWithShizuru(bounce: boolean) {
    const s = setup();
    const host = card(s, 'p1', SHIZURU, 3);
    const hime = card(s, 'p1', HIMETSURU, 0);
    const mika = card(s, 'p1', MIKAZUKI, 0);
    s.cards[host]!.braves.push(hime, mika);
    s.players.p1.field.push(host);
    // การ์ดที่มีเอฟเฟกต์เบิร์สในมือ (ให้ "เซ็ทเบิร์ส → ฟื้นสภาพ" ของมิคาซึกิมีโอกาสถูกถาม)
    s.players.p1.hand.push(card(s, 'p1', MIKAZUKI, 0));
    const wall = card(s, 'p2', WALL, 0);
    s.players.p2.hand.push(wall);
    let x = act(s, { type: 'endMain', player: 'p1' });
    x = act(x, { type: 'declareAttack', player: 'p1', attackerId: host });
    const asked: string[] = [];
    if (bounce) {
      // ตอบเอฟเฟกต์ตอนโจมตีให้จบก่อน แล้วรอจังหวะ Flash ของ p2
      for (let i = 0; i < 20 && (x.choice || !(x.battle?.flash && x.battle.flash.priority === 'p2')); i++) {
        if (x.choice) x = answerOne(x, asked);
        else if (x.battle?.flash) x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
      }
      const pay = x.players.p2.reserve.slice(0, payableCost(x, db, 'p2', db.get(WALL)));
      x = act(x, { type: 'useMagic', player: 'p2', cardId: wall, payment: pay, timing: 'flash' });
      if (x.choice?.kind === 'card') x = act(x, { type: 'choose', player: 'p2', pick: host });
    }
    x = settle(x, asked);
    return { x, host, mika, asked };
  }

  it('ไม่โดนนำกลับมือ: จบการต่อสู้ มิคาซึกิถาม "เซ็ทเบิร์ส → สปิริตนี้ฟื้นสภาพ" ตามปกติ', () => {
    const { asked } = attackWithShizuru(false);
    expect(asked.some((l) => l.includes('เซ็ทการ์ดที่มีเอฟเฟกต์ Burst'))).toBe(true);
  });

  it('ชิซุรุโดนกำแพงผลึกขาวนำกลับมือ: เอฟเฟกต์ "เมื่อจบการต่อสู้" ของมิคาซึกิไม่ทำงานกับเบรฟที่เหลือ', () => {
    const { x, host, mika, asked } = attackWithShizuru(true);
    expect(x.players.p1.hand).toContain(host);
    expect(asked.some((l) => l.includes('เซ็ทการ์ดที่มีเอฟเฟกต์ Burst'))).toBe(false);
    // เบรฟที่อยู่ต่อบนสนามไม่ถูกฟื้นสภาพด้วยเอฟเฟกต์ของผู้ร่วมร่าง
    if (x.players.p1.field.includes(mika)) expect(x.cards[mika]!.state).toBe('exhausted');
    expect(x.battle).toBeNull();
  });
  it('เบรฟอยู่ต่อทั้ง 2 ใบ: เจ้าของเลือกเบรฟ 1 ใบที่ต่อสู้ต่อ (Q&A ทางการ Q3321) อีกใบอยู่ในรูปแบบเสื่อมสภาพ', () => {
    const s = setup();
    const host = card(s, 'p1', SHIZURU, 3);
    const hime = card(s, 'p1', HIMETSURU, 0);
    const mika = card(s, 'p1', MIKAZUKI, 0);
    s.cards[host]!.braves.push(hime, mika);
    s.players.p1.field.push(host);
    const wall = card(s, 'p2', WALL, 0);
    s.players.p2.hand.push(wall);
    let x = act(s, { type: 'endMain', player: 'p1' });
    x = act(x, { type: 'declareAttack', player: 'p1', attackerId: host });
    const asked: string[] = [];
    for (let i = 0; i < 20 && (x.choice || !(x.battle?.flash && x.battle.flash.priority === 'p2')); i++) {
      if (x.choice) x = answerOne(x, asked);
      else if (x.battle?.flash) x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
    }
    x = act(x, { type: 'useMagic', player: 'p2', cardId: wall, payment: x.players.p2.reserve.slice(0, payableCost(x, db, 'p2', db.get(WALL))), timing: 'flash' });
    if (x.choice?.kind === 'card') x = act(x, { type: 'choose', player: 'p2', pick: host });
    // ให้เบรฟอยู่ต่อทั้ง 2 ใบ
    let picked = false;
    for (let i = 0; i < 10 && x.choice; i++) {
      const c = x.choice;
      if (c.kind === 'option') x = act(x, { type: 'choose', player: c.player, pick: c.options.findIndex((o) => o.startsWith('ให้เบรฟอยู่บนสนามต่อ')) });
      else if (c.kind === 'placeCores') x = act(x, { type: 'choose', player: c.player, pick: { pay: x.players.p1.reserve.slice(0, 1) } });
      else if (c.kind === 'card' && c.player === 'p1') {
        expect([...c.candidates].sort()).toEqual([hime, mika].sort());
        x = act(x, { type: 'choose', player: 'p1', pick: mika });
        picked = true;
      } else break;
    }
    expect(picked).toBe(true);
    expect(x.players.p1.field).toEqual(expect.arrayContaining([hime, mika]));
    expect(x.battle?.attackerId).toBe(mika);
    expect(x.cards[hime]!.state).toBe('exhausted');
    expect(x.cards[mika]!.state).toBe('exhausted');
  });
});
