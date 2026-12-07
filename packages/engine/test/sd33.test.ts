import { describe, expect, it } from 'vitest';
import { loadAllCards, loadSD33Cards } from '@bs/cards';
import type { Step } from '@bs/cards';
import { applyAction, createGame, currentBp, type Action, type GameState, type PlayerId } from '../src';
import { isSealed } from '../src/rules';

const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const DARIU = no('มุฉะดาริว'); // สีแดง คอสต์ 1 BP 3000 (Core 1/3/5) ไม่มีเอฟเฟกต์
const EXCEED = 'สิบสองจักรพรรดิเทพแห่งปีมะเมีย เอ็กซ์ซี้ด';

function setup(): GameState {
  const deck = Array<string>(40).fill(DARIU);
  return createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 12, firstPlayerSkipsAttackStep: false } }).state;
}
let seq = 0;
/** วางการ์ดบนสนาม · soul = คอร์เม็ดแรกเป็นโซลคอร์ของผู้เล่น (ย้ายโซลคอร์เดิมจากรีเสิร์ฟมาใช้) */
function put(s: GameState, player: PlayerId, cardNo: string, cores: number, soul = false): string {
  const id = `t33-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `t33-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: false };
    return coreId;
  });
  if (soul) {
    const sc = s.players[player].reserve.find((c) => s.cores[c]!.isSoul)!;
    s.players[player].reserve = s.players[player].reserve.filter((c) => c !== sc);
    coreIds[0] = sc;
  }
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function card(s: GameState, player: PlayerId, cardNo: string, zone: 'hand' | 'trashCards'): string {
  const id = `t33-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player][zone].push(id);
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
/** ตอบตัวเลือกที่เหลือด้วย "ไม่ใช้" / ตัวแรก */
function decline(s: GameState): GameState {
  for (let i = 0; i < 10 && s.choice; i++) {
    const c = s.choice;
    if (c.kind === 'option') {
      const j = c.options.findIndex((o) => o.startsWith('ไม่'));
      s = choose(s, j >= 0 ? j : 0);
    } else if (c.kind === 'card') s = choose(s, c.candidates[0]!);
    else break;
  }
  return s;
}
const queue = (s: GameState, controller: PlayerId, sourceId: string, steps: Step[]) => {
  s.queue = [...s.queue, { controller, sourceId, steps, paidWithSoul: false, trashWhenDone: false }];
};
const soulOf = (s: GameState, p: PlayerId) => Object.values(s.cores).find((c) => c.owner === p && c.isSoul)!.id;

describe('SD33 (Starter Deck สิบสองจักรพรรดิเทพแห่งปีมะเมีย เอ็กซ์ซี้ด · Seal)', () => {
  it('การ์ดทุกใบผูกสคริปต์ได้ และทุกบรรทัดมีสคริปต์ · ครบ 15 ใบ', () => {
    const cards = loadSD33Cards().all();
    expect(cards).toHaveLength(15);
    for (const c of cards) {
      const covered = new Set(c.abilities.map((a) => a.source));
      c.effects.forEach((_, i) => expect(covered.has(i), `${c.name} บรรทัด ${i + 1}`).toBe(true));
    }
  });

  it('เอ็กซ์ซี้ด Seal เมื่อโจมตี: โซลคอร์ของสปิริตนี้ไปไลฟ์ (ไลฟ์ +1, ระหว่าง Seal) · กติกา 16 ข้อ 1, 2, 5', () => {
    let s = setup();
    const ex = put(s, 'p1', no(EXCEED), 4, true); // Lv3 (โซล 1 + คอร์ 3)
    const life = s.players.p1.life.length;
    s = act(act(s, { type: 'endMain', player: 'p1' }), { type: 'declareAttack', player: 'p1', attackerId: ex });
    s = option(s, 'Seal');
    s = decline(s);
    expect(s.players.p1.life).toHaveLength(life + 1);
    expect(s.players.p1.life[0]).toBe(soulOf(s, 'p1'));
    expect(s.cards[ex]!.cores).not.toContain(soulOf(s, 'p1'));
    expect(isSealed(s, 'p1')).toBe(true);
    expect(s.log.some((e) => e.type === 'sealed')).toBe(true);
  });

  it('Seal เลือกไม่ทำได้ · ไม่มีโซลคอร์บนสปิริตนี้ = ไม่ถาม', () => {
    let s = setup();
    const ex = put(s, 'p1', no(EXCEED), 4, true);
    s = act(act(s, { type: 'endMain', player: 'p1' }), { type: 'declareAttack', player: 'p1', attackerId: ex });
    s = option(s, 'ไม่ใช้');
    expect(isSealed(s, 'p1')).toBe(false);
    let t = setup();
    const ex2 = put(t, 'p1', no(EXCEED), 4); // ไม่มีโซลคอร์
    t = act(act(t, { type: 'endMain', player: 'p1' }), { type: 'declareAttack', player: 'p1', attackerId: ex2 });
    const opts = t.choice?.kind === 'option' ? t.choice.options : [];
    expect(opts.some((o) => o.startsWith('Seal'))).toBe(false);
  });

  it('ไลฟ์ลดระหว่าง Seal: คอร์ปกติออกก่อน โซลคอร์ออกเม็ดสุดท้าย (กติกา 16 ข้อ 3) · ไปวอยด์ไม่ได้ = ไปรีเสิร์ฟ (ข้อ 4)', () => {
    let s = setup();
    const src = put(s, 'p2', DARIU, 1);
    const soul = soulOf(s, 'p1');
    s.players.p1.reserve = s.players.p1.reserve.filter((c) => c !== soul);
    s.players.p1.life.unshift(soul);
    const life = s.players.p1.life.length; // 6
    queue(s, 'p2', src, [{ do: 'opponentLifeToReserve', count: life - 1 }]);
    s = act(s, { type: 'endMain', player: 'p1' });
    expect(s.players.p1.life).toEqual([soul]);
    expect(isSealed(s, 'p1')).toBe(true);
    // เม็ดสุดท้าย (โซลคอร์) ไปวอยด์ไม่ได้ = รีเสิร์ฟ · ไลฟ์ 0 = แพ้
    let t = setup();
    const src2 = put(t, 'p2', DARIU, 1);
    const soul2 = soulOf(t, 'p1');
    t.players.p1.reserve = t.players.p1.reserve.filter((c) => c !== soul2);
    t.players.p1.life = [soul2];
    queue(t, 'p2', src2, [{ do: 'opponentLifeToReserve', count: 1, to: 'void' }]);
    t = act(t, { type: 'endMain', player: 'p1' });
    expect(t.cores[soul2]).toBeDefined();
    expect(t.players.p1.reserve).toContain(soul2);
    expect(t.winner).toBe('p2');
  });

  it('โคจู ไซโอ ระหว่าง Seal: เจ้าสมิงทั้งหมด BP+10000 · 2 ใบไม่ซ้อน (ไม่มีโซลคอร์บนตัว = ไม่ได้ +5000)', () => {
    const s = setup();
    put(s, 'p1', no('โคจู ไซโอ'), 1);
    put(s, 'p1', no('โคจู ไซโอ'), 1);
    const pony = put(s, 'p1', no('โพนีซีด'), 1); // เจ้าสมิง BP 6000
    expect(currentBp(s, db, pony)).toBe(6000);
    const soul = soulOf(s, 'p1');
    s.players.p1.reserve = s.players.p1.reserve.filter((c) => c !== soul);
    s.players.p1.life.unshift(soul);
    expect(currentBp(s, db, pony)).toBe(16000);
  });

  it('เอ็มเพอเรอร์เฟลม: ปกติทำลาย BP ไม่เกิน 5000 · ระหว่าง Seal ไม่เกิน 15000 แทน', () => {
    for (const seal of [false, true]) {
      let s = setup();
      const big = put(s, 'p2', no('โพนีซีด'), 3); // BP 10000
      if (seal) {
        const soul = soulOf(s, 'p1');
        s.players.p1.reserve = s.players.p1.reserve.filter((c) => c !== soul);
        s.players.p1.life.unshift(soul);
      }
      const m = card(s, 'p1', no('เอ็มเพอเรอร์เฟลม'), 'hand');
      queue(s, 'p1', m, db.get(no('เอ็มเพอเรอร์เฟลม')).abilities.find((a) => a.kind === 'magic')!.kind === 'magic' ? (db.get(no('เอ็มเพอเรอร์เฟลม')).abilities.find((a) => a.kind === 'magic') as { steps: Step[] }).steps : []);
      s = act(s, { type: 'endMain', player: 'p1' });
      s = decline(s);
      expect(s.players.p2.field.includes(big)).toBe(!seal);
    }
  });

  it('Run The Distance (ระหว่าง Seal): ตีระบุตัวที่เลือก · จบการต่อสู้ = คอร์ไลฟ์คู่แข่งลงรีเสิร์ฟเท่าเจ็มของตัวที่โจมตี (เอ็กซ์ซี้ด เจ็ม 2)', () => {
    let s = setup();
    const ex = put(s, 'p1', no(EXCEED), 3); // Lv2 BP 20000 (ไม่มีโซลคอร์บนตัว)
    const soul = soulOf(s, 'p1');
    s.players.p1.reserve = s.players.p1.reserve.filter((c) => c !== soul);
    s.players.p1.life.unshift(soul); // ระหว่าง Seal อยู่แล้ว
    const target = put(s, 'p2', no('โพนีซีด'), 1); // BP 6000
    const oppLife = s.players.p2.life.length;
    s = act(act(s, { type: 'endMain', player: 'p1' }), { type: 'declareAttack', player: 'p1', attackerId: ex });
    for (let i = 0; i < 10 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'option') {
        const rtd = c.options.findIndex((o) => o.startsWith('Run The Distance'));
        s = choose(s, rtd >= 0 ? rtd : c.options.findIndex((o) => o.startsWith('ไม่')));
      } else if (c.kind === 'card') s = choose(s, c.candidates.includes(target) ? target : c.candidates[0]!);
      else break;
    }
    for (let i = 0; i < 20 && s.battle; i++) {
      if (s.choice) s = decline(s);
      else if (s.battle.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
      else break;
    }
    expect(s.players.p2.field).not.toContain(target);
    expect(s.players.p2.life).toHaveLength(oppLife - 2);
  });
});
