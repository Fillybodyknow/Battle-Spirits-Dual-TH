import { describe, expect, it } from 'vitest';
import { loadAllCards, loadSD27Cards } from '@bs/cards';
import type { Step } from '@bs/cards';
import { applyAction, baseCost, braveFits, createGame, payableCost, type Action, type GameState, type PlayerId } from '../src';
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
  const id = `t27-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `t27-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: false };
    return coreId;
  });
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function card(s: GameState, player: PlayerId, cardNo: string, zone: 'hand' | 'trashCards'): string {
  const id = `t27-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player][zone].push(id);
  return id;
}
/** เบรฟร่วมร่างกับ host */
function brave(s: GameState, host: string, cardNo: string): string {
  const id = `t27-card-${++seq}`;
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
describe('SD27 (Starter Deck อัลติเมท โซดิแอค)', () => {
  it('การ์ดทุกใบผูกสคริปต์ได้ และทุกบรรทัดมีสคริปต์', () => {
    const cards = loadSD27Cards().all();
    expect(cards.length).toBe(8);
    for (const c of cards) {
      const covered = new Set(c.abilities.map((a) => a.source));
      c.effects.forEach((_, i) => expect(covered.has(i), `${c.name} บรรทัด ${i + 1}`).toBe(true));
    }
  });

  // ยังไม่มีการ์ดสปิริตเผ่าดาราจักรในเกม (มีแต่เบรฟ): ยืมสปิริตคอสต์ 4+ ที่มีสัญลักษณ์ลดคอสต์ ติดเผ่าดาราจักร (เฉพาะไฟล์เทสต์นี้)
  const GAL = db.all().find((c) => c.type === 'spirit' && c.cost >= 4 && c.cost <= 6 && c.effects.length === 0 && Object.values(c.reduction).reduce<number>((n, v) => n + (v ?? 0), 0) >= 2)!;
  if (!GAL.family.includes('ดาราจักร')) GAL.family.push('ดาราจักร');
  const galaxy = () => GAL;

  it('โซดิแอคซอร์ด: ร่วมร่างกับสปิริตเผ่าดาราจักร หรืออัลติเมทคอสต์ 6+ (สปิริตอื่นคอสต์สูงไม่ได้)', () => {
    const sword = db.get(no('ดาบดาราจักร โซดิแอคซอร์ด'));
    expect(braveFits(sword, galaxy())).toBe(true);
    const bigOther = db.all().find((c) => c.type === 'spirit' && c.cost >= 8 && !c.family.includes('ดาราจักร'))!;
    expect(braveFits(sword, bigOther)).toBe(false);
    expect(braveFits(sword, db.get(no('มังกรสร้างดารา โทเลมี')))).toBe(true); // คอสต์ 7
    expect(braveFits(sword, db.get(no('มังกรสร้างดารา ไบเออร์')))).toBe(false); // คอสต์ 3
  });

  it('โฮโรโร-กิอุม ในมือ: คอสต์เท่ากับไลฟ์ · พิกซิสลิซาร์ด Lv2: สปิริตดาราจักรในมือคอสต์ 5', () => {
    const s = setup();
    const horo = card(s, 'p1', no('ผู้เฝ้ามองกาลเวลา โฮโรโร-กิอุม'), 'hand');
    expect(baseCost(s, db, horo)).toBe(s.players.p1.life.length);
    // ไลฟ์ 2 (รายงานผู้เล่น: เคยต้องจ่ายคอสต์เต็ม 5)
    s.players.p1.life = s.players.p1.life.slice(0, 2);
    expect(baseCost(s, db, horo)).toBe(2);
    const g = card(s, 'p1', galaxy().cardNo, 'hand');
    put(s, 'p1', no('พิกซิสลิซาร์ด'), 2); // Lv2
    expect(baseCost(s, db, g)).toBe(5);
  });

  it('โฮโรโร-กิอุม อัญเชิญ: เบรฟดาราจักรในมือมีแต่เลโอเบรฟ (อัญเชิญไม่ได้ถ้าไม่จ่ายคอสต์) = ไม่ถาม (ผู้เล่นรายงาน 86.7.0)', () => {
    const summonHoro = (extra: string) => {
      let s = setup();
      const horo = card(s, 'p1', no('ผู้เฝ้ามองกาลเวลา โฮโรโร-กิอุม'), 'hand');
      const b = card(s, 'p1', no(extra), 'hand');
      const r = s.players.p1.reserve;
      const cost = baseCost(s, db, horo);
      s = act(s, { type: 'summon', player: 'p1', cardId: horo, payment: r.slice(0, cost), placement: r.slice(cost, cost + 1) });
      return { s, b };
    };
    const leo = summonHoro('เกราะดาวสิงห์ เลโอเบรฟ');
    expect(leo.s.choice).toBeNull();
    expect(leo.s.players.p1.hand).toContain(leo.b);
    // เบรฟดาราจักรที่อัญเชิญไม่จ่ายคอสต์ได้ = ยังถามตามปกติ
    const sword = summonHoro('ดาบดาราจักร โซดิแอคซอร์ด');
    expect(sword.s.choice?.kind).toBe('option');
  });

  it('เอริดานัส Lv2: อัญเชิญสปิริตดาราจักร + เสื่อมสภาพเอริดานัส = ลดคอสต์ครบทุกช่อง', () => {
    let s = setup();
    const eri = put(s, 'p1', no('เอริดานัส-ดราก้อน'), 3); // Lv2
    const def = galaxy();
    const g = card(s, 'p1', def.cardNo, 'hand');
    const red = Object.values(def.reduction).reduce<number>((n, v) => n + (v ?? 0), 0);
    const need = Math.max(0, def.cost - red);
    const normal = payableCost(s, db, 'p1', def);
    expect(normal).toBeGreaterThan(need);
    const reserve = s.players.p1.reserve;
    s = act(s, { type: 'summon', player: 'p1', cardId: g, payment: reserve.slice(0, need), placement: reserve.slice(need, need + (def.levels[0]?.cores ?? 1)), exhaustForReduction: eri });
    expect(s.players.p1.field).toContain(g);
    expect(s.cards[eri]!.state).toBe('exhausted');
  });

  it('ไบเออร์: เทิร์นเรา เอฟเฟกต์ของสปิริตดาราจักรที่เล็งสปิริตคู่แข่ง เล็งอัลติเมทคู่แข่งได้', () => {
    const run = (withByer: boolean) => {
      let s = setup();
      if (withByer) put(s, 'p1', no('มังกรสร้างดารา ไบเออร์'), 1);
      const src = put(s, 'p1', galaxy().cardNo, 1);
      const ult = put(s, 'p2', no('มังกรสร้างดารา โทเลมี'), 1);
      s.queue = [{ controller: 'p1', sourceId: src, steps: [{ do: 'destroyChosenOpponent', filter: { types: ['spirit', 'brave'] } }], paidWithSoul: false, trashWhenDone: false }];
      s = settle(act(s, { type: 'endMain', player: 'p1' }), [ult]);
      return s.players.p2.field.includes(ult);
    };
    expect(run(false)).toBe(true);
    expect(run(true)).toBe(false);
  });
});

describe('SD27 รายงานผู้เล่น', () => {
  it('โซดิแอค อัญเชิญหลายใบจากเด็คโดยดึงคอร์จากพิกซิสลิซาร์ด: พิกซิสลิซาร์ดสูญสลายก่อน "เมื่ออัญเชิญ" ของแอสเคลปิโอซ (เลือกทำลายตัวที่สูญสลายไปแล้วไม่ได้)', () => {
    let s = setup();
    s.phase = 'main';
    s.players.p1.reserve = [];
    const zod = put(s, 'p1', no('ดาราสูงสุด อัลติเมท โซดิแอค'), 1);
    const pixis = put(s, 'p1', no('พิกซิสลิซาร์ด'), 1);
    const ascl = top(s, 'p1', no('เทพจักรพรรดิราชันอสรพิษ แอสเคลปิโอซ'));
    s = toAttack(s);
    s = attack(s, zod);
    for (let i = 0; i < 10 && s.choice && s.choice.kind !== 'multiSummon'; i++) s = choose(s, 0);
    expect(s.choice?.kind).toBe('multiSummon');
    s = choose(s, { summons: [{ cardId: ascl, cores: [...s.cards[pixis]!.cores] }] } as never);
    expect(s.players.p1.field).toContain(ascl);
    expect(s.players.p1.field).not.toContain(pixis);
    expect(s.players.p1.trashCards).toContain(pixis);
    // ไม่มีตัวเลือกที่ชี้ไปการ์ดในแทรช
    const c = s.choice;
    if (c && 'candidates' in c) expect(c.candidates).not.toContain(pixis);
  });
});
