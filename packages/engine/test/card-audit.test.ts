/** การ์ดที่แก้หลังเทียบกับเว็บทางการ (2026-12-29 · docs/plans/card-audit) */
import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src';
import { payableCost } from '../src/rules';

const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const DARIU = no('มุฉะดาริว'); // สีแดง คอสต์ 1 BP 3000 (Core 1/3/5) ไม่มีเอฟเฟกต์

function setup(): GameState {
  const deck = Array<string>(40).fill(DARIU);
  return createGame({
    db,
    decks: { p1: deck, p2: deck },
    seed: 1,
    firstPlayer: 'p1',
    shuffleDecks: false,
    config: { initialReserve: 12, firstPlayerSkipsAttackStep: false },
  }).state;
}

let seq = 0;
function put(s: GameState, player: PlayerId, cardNo: string, cores: number, state: 'refresh' | 'exhausted' = 'refresh'): string {
  const id = `ta-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `ta-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: false };
    return coreId;
  });
  s.cards[id] = { id, cardNo, owner: player, state, cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function card(s: GameState, player: PlayerId, cardNo: string, zone: 'hand' | 'trashCards'): string {
  const id = `ta-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player][zone].push(id);
  return id;
}
/** เบรฟรวมร่างกับ host */
function brave(s: GameState, host: string, cardNo: string): string {
  const id = `ta-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: s.cards[host]!.owner, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.cards[host]!.braves.push(id);
  return id;
}
/** การ์ดใบบนสุดเด็คของ player */
function top(s: GameState, player: PlayerId, cardNo: string): string {
  const id = card(s, player, cardNo, 'hand');
  s.players[player].hand.pop();
  s.players[player].deck.unshift(id);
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
/** จ่ายคอสต์ที่ถามด้วยคอร์ในรีเสิร์ฟ */
const pay = (s: GameState) => {
  const c = s.choice!;
  const cost = c.kind === 'payCost' ? c.cost : 0;
  return choose(s, { pay: s.players[c.player].reserve.slice(0, cost) });
};
/** ตัวเลือกที่ข้อความขึ้นต้นด้วย prefix */
const option = (s: GameState, prefix: string) => {
  const c = s.choice!;
  if (c.kind !== 'option') throw new Error(`ไม่ใช่ตัวเลือก: ${c.kind} ${c.prompt}`);
  const i = c.options.findIndex((o) => o.startsWith(prefix));
  if (i < 0) throw new Error(`ไม่มีตัวเลือก "${prefix}": ${c.options.join(' | ')}`);
  return choose(s, i);
};
/** ตอบตัวเลือกที่ค้างด้วยตัวแรก (การ์ด = prefer ถ้ามี) */
function settle(s: GameState, prefer: string[] = []): GameState {
  for (let i = 0; i < 20 && s.choice; i++) {
    const c = s.choice;
    if (c.kind === 'card') s = choose(s, c.candidates.find((x) => prefer.includes(x)) ?? c.candidates[0]!);
    else if (c.kind === 'arrange') s = choose(s, { order: c.cardIds } as never);
    else if (c.kind === 'multiCard') s = choose(s, { cards: [...c.candidates.filter((x) => prefer.includes(x)), ...c.candidates.filter((x) => !prefer.includes(x))].slice(0, c.count) } as never);
    else if (c.kind === 'placeCores') s = choose(s, { pay: s.players[c.player].reserve.slice(0, 1) } as never);
    else if (c.kind === 'payCost') s = pay(s);
    else s = choose(s, 0);
  }
  return s;
}
const toAttack = (s: GameState) => act(s, { type: 'endMain', player: 'p1' });
const attack = (s: GameState, attackerId: string) => act(s, { type: 'declareAttack', player: 'p1', attackerId });
const passFlash = (s: GameState) => {
  let x = s;
  while (x.battle?.flash) x = settle(act(x, { type: 'passFlash', player: x.battle.flash.priority }));
  return x;
};

const by = (cardNo: string) => db.get(cardNo);
const SWORDWING = no('ปรมาจารย์ดาบเพลิง ริวแมน ซอร์ดวิง'); // อัลติเมท คอสต์ 3
const summon = (s: GameState, id: string) => {
  const reserve = s.players.p1.reserve;
  const n = payableCost(s, db, 'p1', by(s.cards[id]!.cardNo));
  return act(s, { type: 'summon', player: 'p1', cardId: id, payment: reserve.slice(0, n), placement: reserve.slice(n, n + 1) });
};
function burst(s: GameState, player: PlayerId): string {
  const id = card(s, player, DARIU, 'hand');
  s.players[player].hand.pop();
  s.players[player].burst = id;
  return id;
}

describe('ข้อมูลการ์ดตรงกับเว็บทางการ', () => {
  it('ลดคอสต์ / คอร์ / สี ที่เคยถอดผิด', () => {
    expect(by('BS24-X03').reduction).toEqual({ red: 2, white: 2 });
    expect(by('BS39-C017').reduction).toEqual({ green: 1, red: 1, ultimate: 1 });
    expect(by('BS38-CRV019').reduction).toEqual({ blue: 2, green: 1 });
    expect(by('BS35-C046').levels[1]!.cores).toBe(2);
    expect([...by('SD32-X01').colors].sort()).toEqual(['purple', 'white']);
    expect(by('P15-P19').colors).toHaveLength(6);
  });

  it('เผ่าที่การ์ดอ้างต้องมีการ์ดใช้จริง (แมนติกส์-มาซามุเนะเคยอ้างเผ่าที่ไม่มีอยู่)', () => {
    const known = new Set(db.all().flatMap((c) => c.family ?? []));
    const dead: string[] = [];
    for (const c of db.all())
      for (const e of c.effects as { text: string }[])
        for (const m of e.text.matchAll(/เผ่า ?((?:\[[^\]]+\]\/?)+)/g))
          for (const f of m[1]!.matchAll(/\[([^\]]+)\]/g)) if (!known.has(f[1]!)) dead.push(`${c.cardNo} ${f[1]}`);
    expect(dead).toEqual([]);
  });
});

describe('「〜することで」 = เลือกไม่ใช้ได้', () => {
  /** จัดสนามจนถึงคำถาม · used = เอฟเฟกต์เกิดแล้วหรือไม่ */
  const CASES: [string, () => { s: GameState; used: (s: GameState) => boolean; pick?: string[] }][] = [
    ['ทเรส-เบลูก้า', () => {
      const s = setup();
      const host = put(s, 'p1', no('อัศวินเทพพิจิก สกอร์-สเปียร์'), 1);
      brave(s, host, no('ทเรส-เบลูก้า'));
      const deck = s.players.p1.deck.length;
      return { s: attack(toAttack(s), host), used: (x) => x.players.p1.deck.length <= deck - 6 };
    }],
    ['แอสเคลปิโอซ', () => {
      const s = setup();
      const own = put(s, 'p1', no('พิกซิสลิซาร์ด'), 1);
      const id = card(s, 'p1', no('เทพจักรพรรดิราชันอสรพิษ แอสเคลปิโอซ'), 'hand');
      return { s: summon(s, id), used: (x) => x.players.p1.trashCards.includes(own), pick: [own] };
    }],
    ['แพนเซอร์', () => {
      const s = setup();
      const id = put(s, 'p1', no('จักรพรรดิสมิงน้ำเงิน แพนเซอร์'), 2);
      const foe = put(s, 'p2', DARIU, 1);
      top(s, 'p2', DARIU);
      return { s: attack(toAttack(s), id), used: (x) => x.players.p2.trashCards.includes(foe), pick: [foe] };
    }],
    ['โทสะซิริอุส', () => {
      const s = setup();
      const host = put(s, 'p1', no('อัศวินเทพพิจิก สกอร์-สเปียร์'), 1);
      brave(s, host, no('เกราะดาวสุนัข โทสะซิริอุส'));
      const foe = put(s, 'p2', DARIU, 1);
      return { s: attack(toAttack(s), host), used: (x) => x.players.p2.trashCards.includes(foe), pick: [foe] };
    }],
    ['ไครอน', () => {
      const s = setup();
      const foe = put(s, 'p2', DARIU, 1);
      const id = card(s, 'p1', no('มังกรปราชญ์ ไครอน'), 'hand');
      return { s: summon(s, id), used: (x) => x.players.p2.trashCards.includes(foe), pick: [foe] };
    }],
    ['แทงก์โมบิล ทีเกอร์', () => {
      const s = setup();
      const host = put(s, 'p1', no('แทงก์โมบิล ทีเกอร์'), 2);
      brave(s, host, no('เกราะดาวสุนัข โทสะซิริอุส'));
      const foe = put(s, 'p2', SWORDWING, 1);
      burst(s, 'p2');
      return { s: attack(toAttack(s), host), used: (x) => x.players.p2.hand.includes(foe), pick: [foe] };
    }],
    ['ฟาฟเนอร์', () => {
      const s = setup();
      const id = put(s, 'p1', no('มังกรมารเกราะ ฟาฟเนอร์'), 2);
      const b = burst(s, 'p2');
      return { s: attack(toAttack(s), id), used: (x) => x.players.p2.trashCards.includes(b) };
    }],
    ['ฟอร์มูลาร์ (U Trigger)', () => {
      const s = setup();
      const id = put(s, 'p1', no('ริวแมน เดอะ ฟอร์มูลาร์'), 1);
      const foe = put(s, 'p2', SWORDWING, 1);
      top(s, 'p2', DARIU);
      return { s: attack(toAttack(s), id), used: (x) => x.players.p2.trashCards.includes(foe), pick: [foe] };
    }],
    ['ไวท์ฟ็อกซ์ (XU Trigger)', () => {
      const s = setup();
      const id = put(s, 'p1', no('ไวท์ฟ็อกซ์'), 2);
      s.players.p1.life = s.players.p1.life.slice(0, 3);
      const foe = put(s, 'p2', SWORDWING, 1);
      top(s, 'p2', DARIU);
      return { s: attack(toAttack(s), id), used: (x) => x.players.p2.hand.includes(foe), pick: [foe] };
    }],
    ['ชินชิลล่า', () => {
      const s = setup();
      const foe = put(s, 'p2', DARIU, 1);
      card(s, 'p2', DARIU, 'trashCards');
      const id = card(s, 'p1', no('ตัวตลกลำดับที่เก้า ชินชิลล่า'), 'hand');
      return { s: summon(s, id), used: (x) => x.players.p2.deck.at(-1) === foe, pick: [foe] };
    }],
  ];
  it.each(CASES)('%s', (_, make) => {
    const a = make();
    expect(a.s.choice?.kind).toBe('option');
    expect(a.s.choice?.player).toBe('p1');
    const n = (a.s.choice as { options: string[] }).options.length;
    expect(a.used(choose(a.s, n - 1))).toBe(false); // ไม่ใช้
    expect(a.used(settle(choose(a.s, 0), a.pick))).toBe(true);
  });
});

describe('เผ่าในเอฟเฟกต์', () => {
  it.each([['พริซมอร์โฟ', true], ['คานาบูน', true], ['มุฉะดาริว', false]])('แมนติกส์-มาซามุเนะ Lv2 รวมร่าง: %s ชนะการเทียบ BP → ไลฟ์คู่แข่งลด = %s', (name, hit) => {
    let s = setup();
    const m = put(s, 'p1', no('เทพนักรบตาเดียว แมนติกส์-มาซามุเนะ'), 4);
    brave(s, m, no('เกราะดาวสุนัข โทสะซิริอุส'));
    const atk = put(s, 'p1', no(name), 1);
    s.cards[atk]!.turnBp = 9000;
    const foe = put(s, 'p2', DARIU, 1);
    const life = s.players.p2.life.length;
    s = attack(toAttack(s), atk);
    while (s.battle?.flash) s = settle(act(s, { type: 'passFlash', player: s.battle.flash.priority }));
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: foe });
    s = passFlash(settle(s));
    expect(s.players.p2.trashCards).toContain(foe);
    expect(s.players.p2.life.length).toBe(hit ? life - 1 : life);
  });

  it.each([['อัศวินลำดับที่สี่ ชวาลิเย่ร์', true], ['มุฉะดาริว', false]])('เทพมารระเบิด Double Drive: %s = %s', (name, dd) => {
    let s = setup();
    const a = put(s, 'p1', no(name), 1);
    const b = put(s, 'p1', no(name), 1);
    const im = brave(s, a, no('เทพมารระเบิด'));
    s.cards[b]!.braves.push(im);
    s.cards[im]!.imagine = { right: a, left: b };
    const foe = put(s, 'p2', DARIU, 1);
    const hand = s.players.p1.hand.length;
    s = settle(attack(toAttack(s), a), [foe]);
    expect(s.players.p2.trashCards).toContain(foe);
    expect(s.players.p1.hand.length - hand).toBe(dd ? 1 : 0);
  });

  it('อัลติเมท แกรน-ทอร์ทัส: U Trigger ฮิต = ฟื้นสภาพเฉพาะ [มังกรติดเกราะ]', () => {
    let s = setup();
    const atk = put(s, 'p1', DARIU, 1);
    const tor = put(s, 'p2', no('อัลติเมท แกรน-ทอร์ทัส'), 1);
    const dragon = put(s, 'p2', no('ดีเฟนซาร์ด'), 1, 'exhausted');
    const other = put(s, 'p2', DARIU, 1, 'exhausted');
    top(s, 'p1', DARIU);
    s = attack(toAttack(s), atk);
    while (s.battle?.flash) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    s = settle(act(s, { type: 'declareBlock', player: 'p2', blockerId: tor }));
    expect(s.cards[dragon]!.state).toBe('refresh');
    expect(s.cards[other]!.state).toBe('exhausted');
  });
});
