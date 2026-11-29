import { describe, expect, it } from 'vitest';
import { loadAllCards, loadSD24Cards } from '@bs/cards';
import type { Step } from '@bs/cards';
import { applyAction, attackLifeDamage, createGame, fieldCost, payableCost, type Action, type GameState, type PlayerId } from '../src';
import { lifeShielded } from '../src/rules';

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
function put(s: GameState, player: PlayerId, cardNo: string, cores: number): string {
  const id = `t24-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `t24-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: false };
    return coreId;
  });
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function card(s: GameState, player: PlayerId, cardNo: string, zone: 'hand' | 'trashCards'): string {
  const id = `t24-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player][zone].push(id);
  return id;
}
/** เบรฟร่วมร่างกับ host */
function brave(s: GameState, host: string, cardNo: string): string {
  const id = `t24-card-${++seq}`;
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
    else if (c.kind === 'placeCores') s = choose(s, { pay: s.players[c.player].reserve.slice(0, 1) } as never);
    else if (c.kind === 'payCost') s = pay(s);
    else if (c.kind === 'multiSummon') s = choose(s, { summons: [{ cardId: c.candidates.find((x) => prefer.includes(x)) ?? c.candidates[0]!, cores: s.players[c.player].reserve.slice(0, 1) }] } as never);
    else s = choose(s, 0);
  }
  return s;
}
const toAttack = (s: GameState) => act(s, { type: 'endMain', player: 'p1' });
const attack = (s: GameState, attackerId: string) => act(s, { type: 'declareAttack', player: 'p1', attackerId });
/** โจมตี แล้วเลือกให้เอฟเฟกต์ที่ตรง first ทำงานก่อน (ที่เหลือตามลำดับ) */
function attackFirst(s: GameState, attackerId: string, first: (e: { sourceId: string; source: number | null }) => boolean): GameState {
  const r = applyAction(s, { type: 'declareAttack', player: 'p1', attackerId }, db);
  if (!r.ok) throw new Error(r.error.message);
  let x = r.state;
  if (x.choice?.kind === 'order') {
    const i = x.choice.effects.findIndex(first);
    x = act(x, { type: 'choose', player: x.choice.player, pick: Math.max(0, i) });
  }
  return x;
}
describe('SD24 (Starter Deck อัลติเมท อเล็กซานเดอร์)', () => {
  it('การ์ดทุกใบผูกสคริปต์ได้ และทุกบรรทัดมีสคริปต์', () => {
    const cards = loadSD24Cards().all();
    expect(cards.length).toBe(17);
    for (const c of cards) {
      const covered = new Set(c.abilities.map((a) => a.source));
      c.effects.forEach((_, i) => expect(covered.has(i), `${c.name} บรรทัด ${i + 1}`).toBe(true));
    }
  });

  /** เอฟเฟกต์ของ p1 จาก sourceId ทำงาน (เข้าแอทแท็คสเต็ป) */
  const p1Effect = (s: GameState, sourceId: string, steps: Step[], prefer: string[] = []) => {
    s.queue = [{ controller: 'p1', sourceId, steps, paidWithSoul: false, trashWhenDone: false }];
    return settle(act(s, { type: 'endMain', player: 'p1' }), prefer);
  };

  it('มุเก็นดราก้อน โนวา ในมือ: สัญลักษณ์ลดคอสต์ (แดง) ถือว่าเป็นสีอื่นด้วย = เจ็มฟ้าลดคอสต์ได้', () => {
    const s = setup();
    for (let i = 0; i < 3; i++) put(s, 'p1', no('ทหารยักษ์ มาคิอุส'), 1); // เจ็มฟ้า 1 × 3
    expect(payableCost(s, db, 'p1', db.get(no('มุเก็นดราก้อน โนวา')))).toBe(2);
  });

  it('มุเก็นดราก้อน โนวา Spirit Soul ∞: อัญเชิญอัลติเมทสีฟ้า = เจ็มฟ้า 2 เม็ด (ลดคอสต์)', () => {
    const s = setup();
    put(s, 'p1', no('มุเก็นดราก้อน โนวา'), 1);
    // อัลติเมท อเล็กซานเดอร์ คอสต์ 6 ลดคอสต์ ฟ้า2: เจ็มของโนวา (ฟ้าด้วย) 1 + Spirit Soul 2 = ลดเต็ม 2
    expect(payableCost(s, db, 'p1', db.get(no('อัลติเมท อเล็กซานเดอร์')))).toBe(4);
    // อัลติเมทสีเหลือง: Spirit Soul ให้เจ็มเหลือง (ไม่ใช่ฟ้า)
    const yellowUlt = db.all().find((c) => c.type === 'ultimate' && c.colors.length === 1 && c.colors[0] === 'yellow' && (c.reduction.yellow ?? 0) >= 3)!;
    expect(payableCost(s, db, 'p1', yellowUlt)).toBe(Math.max(0, yellowUlt.cost - 3));
  });

  it('ขุนพลเพลิง แอนติโกนอส: เบรฟของสปิริตร่วมร่างของผู้เล่นทุกคนถือว่ามีคอสต์ 0', () => {
    const s = setup();
    const host = put(s, 'p2', DARIU, 1);
    const b = db.all().find((c) => c.type === 'brave' && c.cost >= 2)!;
    brave(s, host, b.cardNo);
    expect(fieldCost(s, db, host)).toBeGreaterThan(1);
    put(s, 'p1', no('ขุนพลเพลิง แอนติโกนอส'), 1); // Lv3
    expect(fieldCost(s, db, host)).toBe(1);
  });

  it('ประตูเมืองแห่งการ์กันด์: การโจมตีของสปิริตเจ็ม 2 เม็ด ลดไลฟ์ได้ไม่เกิน 1 (ทั้งสองฝ่าย)', () => {
    const s = setup();
    const two = db.all().find((c) => c.type === 'spirit' && Object.values(c.symbols).reduce<number>((n, v) => n + (v ?? 0), 0) >= 2 && c.effects.length === 0)!;
    const atk = put(s, 'p2', two.cardNo, 1);
    expect(attackLifeDamage(s, db, atk)).toBeGreaterThanOrEqual(2);
    put(s, 'p1', no('ประตูเมืองแห่งการ์กันด์'), 0);
    expect(attackLifeDamage(s, db, atk)).toBe(1);
  });

  it('มัสเซิลวอลล์: ไลฟ์ไม่ลดจากการโจมตีของสปิริตคู่แข่งที่ฟื้นสภาพอยู่เท่านั้น', () => {
    let s = setup();
    const wall = card(s, 'p1', no('มัสเซิลวอลล์'), 'hand');
    const foe = put(s, 'p2', DARIU, 1);
    s = p1Effect(s, wall, [{ do: 'lifeShieldThisTurn', spiritsOnly: true, refreshedOnly: true }]);
    expect(lifeShielded(s, db, 'p1', foe)).toBe(true);
    s.cards[foe]!.state = 'exhausted';
    expect(lifeShielded(s, db, 'p1', foe)).toBe(false);
  });

  it('ขุนพลปัญญา ปโตเลไมออส: เปิด 3 ใบบนสุดเด็คคู่แข่ง ทิ้ง 1 ใบ ที่เหลือกลับบนสุดเด็ค', () => {
    let s = setup();
    const pto = put(s, 'p1', no('ขุนพลปัญญา ปโตเลไมออส'), 1);
    const a = top(s, 'p2', DARIU);
    const b = top(s, 'p2', DARIU);
    const c = top(s, 'p2', DARIU); // บนสุด = c, b, a
    s = p1Effect(s, pto, [{ do: 'opponentDeckDiscardOne', count: 3 }], [b]);
    expect(s.players.p2.trashCards).toContain(b);
    expect(s.players.p2.deck.slice(0, 2).sort()).toEqual([a, c].sort());
  });

  it('ขุนพลปัญญา ปโตเลไมออส Lv4: U Trigger ฮิต = ทิ้งเบิร์สคู่แข่ง · เป็นเมจิค = ไลฟ์คู่แข่ง 1 เม็ดไปรีเสิร์ฟ', () => {
    let s = setup();
    const pto = put(s, 'p1', no('ขุนพลปัญญา ปโตเลไมออส'), 3); // Lv4
    const burst = card(s, 'p2', no('ฟลัดสตรีม'), 'hand');
    s.players.p2.hand.pop();
    s.players.p2.burst = burst;
    top(s, 'p2', DARIU); // คอสต์ 1 = ฮิต
    const life = s.players.p2.life.length;
    s = settle(attack(toAttack(s), pto));
    expect(s.players.p2.trashCards).toContain(burst);
    expect(s.players.p2.life.length).toBe(life - 1);
  });

  it('เมืองหลวงอเล็กซานโดรา: อัลติเมทวิญญาณนักรบที่เลือกได้รับ Assault: 1 ในเทิร์นนี้', () => {
    let s = setup();
    const alex = put(s, 'p1', no('อัลติเมท อเล็กซานเดอร์'), 1); // Lv3
    const city = put(s, 'p1', no('เมืองหลวงอเล็กซานโดรา'), 0);
    s = p1Effect(s, city, [{ do: 'markChosenAlly', key: 'alexandora', filter: { types: ['ultimate'], family: 'วิญญาณนักรบ' } }]);
    s = attackFirst(s, alex, (e) => e.sourceId === city);
    expect((s.choice as { options?: string[] } | null)?.options?.some((o) => o.startsWith('[Assault: 1 จากเมืองหลวงอเล็กซานโดรา]'))).toBe(true);
    s = settle(option(s, '[Assault'), [city]);
    expect(s.cards[alex]!.state).toBe('refresh');
    expect(s.cards[city]!.state).toBe('exhausted');
  });
});
