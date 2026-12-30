// เคสจาก Forum 2026-12-30 (1587478547876937783): การ์ดที่ไม่รับผลเอฟเฟกต์ของคู่แข่งใช้ [เมื่อถูกอัญเชิญ] ได้แม้มีผลห้าม (Q9011 / Q299)
import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src';

const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const DARIU = no('มุฉะดาริว');
const HYDRA = no('อัทไลอา-ไฮดรา');
const BISON = no('สิบสองจักรพรรดิเทพแห่งปีฉลู อวาลานช์-ไบซัน');

let seq = 0;
function setup(): GameState {
  const deck = Array<string>(40).fill(DARIU);
  return structuredClone(createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 12, firstPlayerSkipsAttackStep: false } }).state);
}
function put(s: GameState, player: PlayerId, cardNo: string, cores: number, soul = false): string {
  const id = `f30-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `f30-core-${++seq}`;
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
function act(s: GameState, action: Action): GameState {
  const r = applyAction(s, action, db);
  if (!r.ok) throw new Error(`${action.type}: ${r.error.code} ${r.error.message}`);
  return r.state;
}

/** p1 โจมตีเข้าไลฟ์ (เหลือ 3) → p2 เปิดเบิร์สไบซัน · doSeal = นำโซลคอร์ของสปิริตไปไลฟ์ */
function burstBison(doSeal: boolean, banner: string) {
  const s0 = setup();
  const atk = put(s0, 'p1', DARIU, 1);
  const ban = put(s0, 'p1', banner, 1);
  put(s0, 'p2', DARIU, 1, true);
  const bison = `f30-card-${++seq}`;
  s0.cards[bison] = { id: bison, cardNo: BISON, owner: 'p2', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s0.players.p2.burst = bison;
  s0.players.p2.reserve.push(...s0.players.p2.life.splice(0, 1));
  let s = act(act(s0, { type: 'endMain', player: 'p1' }), { type: 'declareAttack', player: 'p1', attackerId: atk });
  const seen: string[] = [];
  let sealed = false;
  let bottom = false;
  for (let i = 0; i < 40 && s.battle; i++) {
    const c = s.choice as { kind: string; player: PlayerId; options?: string[]; candidates?: string[]; prompt?: string } | null;
    if (!c) {
      const who = s.battle.flash?.priority;
      seen.push(`step ${s.battle.step} flash ${who ?? '-'} life ${s.players.p2.life.length}`);
      if (who) s = act(s, { type: 'passFlash', player: who } as Action);
      else if (s.battle.step === 'declareBlock') s = act(s, { type: 'noBlock', player: 'p2' });
      else throw new Error(seen.join('\n'));
      continue;
    }
    seen.push(`${c.player}:${c.kind}:${c.prompt ?? ''}[${c.options?.join('|') ?? c.candidates?.join('|') ?? ''}]`);
    let pick: unknown = 0;
    if (c.kind === 'placeCores') pick = { pay: s.players.p2.reserve.filter((x) => !s.cores[x]!.isSoul).slice(0, 4) };
    else if (c.candidates?.includes(atk) || c.candidates?.includes(ban)) {
      bottom = true;
      pick = ban;
    } else if (c.options) {
      const no2 = c.options.findIndex((o) => o.startsWith('ไม่'));
      const yes = c.options.findIndex((o) => !o.startsWith('ไม่'));
      const isSeal = c.options.some((o) => /Seal|โซลคอร์/.test(o));
      if (isSeal && doSeal) sealed = true;
      pick = isSeal && !doSeal ? no2 : yes;
    } else if (c.candidates) pick = c.candidates[0];
    s = act(s, { type: 'choose', player: c.player, pick } as Action);
  }
  return { s, bison, ban, sealed, bottom, seen: seen.join('\n') };
}

describe('อวาลานช์-ไบซัน + ผลที่ห้าม [เมื่อถูกอัญเชิญ] ของคู่แข่ง', () => {
  for (const [name, banner] of [['อัทไลอา-ไฮดรา', HYDRA]] as const) {
    it(`${name}: เบิร์สแล้ว Seal = ไม่รับผลของคู่แข่ง → [เมื่อถูกอัญเชิญ] ทำงาน`, () => {
      const r = burstBison(true, banner);
      expect(r.s.players.p2.field, r.seen).toContain(r.bison);
      expect(r.sealed, r.seen).toBe(true);
      expect(r.bottom, r.seen).toBe(true);
      expect(r.s.players.p1.deck.at(-1)).toBe(r.ban);
    });
    it(`${name}: ไม่ Seal = ยังถูกห้าม`, () => {
      const r = burstBison(false, banner);
      expect(r.s.players.p2.field, r.seen).toContain(r.bison);
      expect(r.bottom, r.seen).toBe(false);
      expect(r.s.players.p1.field).toContain(r.ban);
    });
  }
});

describe('1587703260788166720: เบิร์สอัญเชิญ มีแต่คอร์ที่เซฟิโร-แอรีส Lv3 ล็อก', () => {
  const run = (reserve: number) => {
    const s0 = setup();
    put(s0, 'p2', no('เทพพฤกษาแกะขาว เซฟิโร-แอรีส (REVIVAL)'), 4);
    s0.players.p2.reserve = s0.players.p2.reserve.filter((c) => !s0.cores[c]!.isSoul).slice(0, reserve);
    const vishnu = `f30-card-${++seq}`;
    s0.cards[vishnu] = { id: vishnu, cardNo: no('เทพผู้พิทักษ์ วิชูเทน'), owner: 'p2', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s0.players.p2.burst = vishnu;
    const nega = `f30-card-${++seq}`;
    s0.cards[nega] = { id: nega, cardNo: no('เนก้า-ไทฟอน'), owner: 'p1', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s0.players.p1.hand.push(nega);
    const res = s0.players.p1.reserve;
    let s = act(s0, { type: 'summon', player: 'p1', cardId: nega, payment: res.slice(0, 5), placement: res.slice(5, 6) } as Action);
    for (let i = 0; i < 20 && s.choice; i++) {
      const c = s.choice as { kind: string; player: PlayerId; min?: number; options?: string[] };
      if (c.kind === 'placeCores') s = act(s, { type: 'choose', player: c.player, pick: { pay: s.players.p2.reserve.slice(0, c.min) } } as Action);
      else if (c.kind === 'option') s = act(s, { type: 'choose', player: c.player, pick: 0 } as Action);
      else s = act(s, { type: 'choose', player: c.player, pick: null } as Action);
    }
    return { s, vishnu };
  };
  it('ไม่มีคอร์ที่ใช้ได้ = ไม่ถามให้วางคอร์ การ์ดลงแทรช เกมเดินต่อ', () => {
    const { s, vishnu } = run(0);
    expect(s.choice).toBeNull();
    expect(s.players.p2.trashCards).toContain(vishnu);
    expect(s.turnPlayer).toBe('p2');
  });
  it('มีคอร์ในรีเสิร์ฟ = อัญเชิญได้ตามปกติ', () => {
    const { s, vishnu } = run(1);
    expect(s.players.p2.field).toContain(vishnu);
  });
});
