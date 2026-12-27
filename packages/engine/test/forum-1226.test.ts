import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import { applyAction, createGame, payableCost, type Action, type GameState, type PlayerId } from '../src';
import { burstBlocked, burstSealOf, handUseBanned, magicBanned, matchesFilter } from '../src/rules';

/** รายงานจากผู้เล่น 86.15.2 (Forum 2026-12-26) */
const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const DARIU = no('มุฉะดาริว'); // แดง คอสต์ 1 BP 3000 ไม่มีเอฟเฟกต์
const CLAW = no('เดธคลอว์ดราก้อน'); // ม่วง คอสต์ 4
const CANNON = no('มังกรปืนใหญ่วิหคเพลิง ฟีนิกซ์-แคนนอน (REVIVAL)'); // ขวาคอสต์ 5+ / ซ้ายคอสต์ 3+
const TREASURE = no('สมบัติลับแห่งจักรวรรดิทะเล');
const DRAW = no('โซลดรอว์');
const BIG = db.all().find((c) => c.type === 'spirit' && c.cost >= 6 && c.cost <= 8 && c.effects.length === 0)!.cardNo;

function setup(): GameState {
  const deck = Array<string>(40).fill(DARIU);
  return createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 14, firstPlayerSkipsAttackStep: false } }).state;
}
let seq = 0;
function put(s: GameState, player: PlayerId, cardNo: string, cores: number): string {
  const id = `t26-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const c = `t26-core-${++seq}`;
    s.cores[c] = { id: c, owner: player, isSoul: false };
    return c;
  });
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function card(s: GameState, player: PlayerId, cardNo: string, zone: 'hand' | 'trashCards'): string {
  const id = `t26-card-${++seq}`;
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
const reserveFree = (s: GameState, p: PlayerId) => s.players[p].reserve.filter((c) => !s.cores[c]!.isSoul);
/** อัญเชิญฟีนิกซ์-แคนนอนใบแรก แล้วใช้เอฟเฟกต์อัญเชิญใบที่สองจากมือ */
function cannonFromHand(hostNo: string): { s: GameState; host: string; im: string } {
  let s = setup();
  const host = put(s, 'p1', hostNo, 1);
  const first = card(s, 'p1', CANNON, 'hand');
  const im = card(s, 'p1', CANNON, 'hand');
  const cost = payableCost(s, db, 'p1', db.get(CANNON));
  s = act(s, { type: 'summon', player: 'p1', cardId: first, payment: reserveFree(s, 'p1').slice(0, cost), placement: [] });
  expect(s.choice?.kind).toBe('option');
  s = choose(s, 1);
  if (s.choice?.kind === 'card' && s.choice.candidates.includes(im)) s = choose(s, im);
  return { s, host, im };
}

describe('อิมาจินที่เอฟเฟกต์อัญเชิญมารวมร่าง: เลือกฝั่งได้', () => {
  it.each([[0, 'right'], [1, 'left']] as const)('เข้าเงื่อนไขทั้งสองฝั่ง = ถาม (ตัวเลือก %i = %s)', (pick, side) => {
    const r = cannonFromHand(BIG);
    let s = choose(r.s, r.host);
    expect(s.choice?.kind).toBe('option');
    s = choose(s, pick);
    expect(s.cards[r.im]!.imagine).toEqual({ [side]: r.host });
    expect(s.cards[r.host]!.braves).toEqual([r.im]);
  });
  it('เข้าเงื่อนไขแค่ฝั่งซ้าย = เลือกผู้รวมร่างได้ และลงฝั่งซ้ายเอง', () => {
    const r = cannonFromHand(CLAW);
    expect(r.s.choice).toMatchObject({ kind: 'card', candidates: [r.host] });
    const s = choose(r.s, r.host);
    expect(s.cards[r.im]!.imagine).toEqual({ left: r.host });
  });
});

describe('การ์ดในมือไม่รับผลเอฟเฟกต์ของคู่แข่ง = คู่แข่งห้ามใช้การ์ดในมือไม่ได้ (Q7632 / Q20746 / Q25635 / Q22639)', () => {
  const battle = (withNexus: boolean) => {
    let s = setup();
    const atk = put(s, 'p1', CLAW, 2);
    if (withNexus) put(s, 'p2', TREASURE, 0);
    const flashMagic = db.all().find((c) => c.type === 'magic' && c.cost <= 3 && c.abilities.some((a) => a.kind === 'magic' && a.timing === 'flash' && a.steps[0]?.do === 'buffChosen'))!.cardNo;
    put(s, 'p2', DARIU, 1);
    const m = card(s, 'p2', flashMagic, 'hand');
    s = act(s, { type: 'endMain', player: 'p1' });
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: atk });
    s = structuredClone(s);
    s.battle!.noHandFlash = 'p2';
    s.battle!.noHandAll = 'p2';
    return applyAction(s, { type: 'useMagic', player: 'p2', cardId: m, payment: reserveFree(s, 'p2').slice(0, payableCost(s, db, 'p2', db.get(flashMagic))), timing: 'flash' }, db);
  };
  it('มีสมบัติลับแห่งจักรวรรดิทะเล = ใช้ได้', () => expect(battle(true).ok).toBe(true));
  it('ไม่มี = ใช้ไม่ได้', () => expect(battle(false).ok).toBe(false));
  it('ห้ามใช้เมจิคในเทิร์นนี้: เมจิคในมือใช้ได้ · นอกมือใช้ไม่ได้', () => {
    const s = setup();
    s.magicBans = [{ player: 'p2', turn: s.turn }];
    expect(magicBanned(s, 'p2', db, db.get(DRAW))).toBe(true);
    put(s, 'p2', TREASURE, 0);
    expect(magicBanned(s, 'p2', db, db.get(DRAW))).toBe(false);
    expect(magicBanned(s, 'p2', db, db.get(DRAW), false)).toBe(true);
  });
});

describe('คาลามิตี้-โบอา Lv2: "เมื่อสปิริตที่ป้องกัน…สูญสลาย/ถูกทำลาย" = ดูตัวที่ถูกทำลาย ไม่ใช่ตัวที่ทำลาย', () => {
  const BOAR = no('สิบสองจักรพรรดิเทพแห่งปีกุน คาลามิตี้-โบอา');
  const BEAGLE = no('ทหารปีจอลำดับที่เก้า ทวินเฮด-บีเกิล');
  const start = () => {
    const s = setup();
    put(s, 'p1', BOAR, 4);
    return { s, atk: put(s, 'p1', BEAGLE, 1), deck: s.players.p2.deck.length };
  };
  it('บีเกิลโจมตีแล้วทำลายตัวที่ไม่ได้ป้องกัน = ไม่ทิ้งเด็ค', () => {
    const r = start();
    const v = put(r.s, 'p2', DARIU, 1);
    let s = act(r.s, { type: 'endMain', player: 'p1' });
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: r.atk });
    if (s.choice?.kind === 'card') s = choose(s, v);
    expect(s.players.p2.field).not.toContain(v);
    expect(s.players.p2.deck.length).toBe(r.deck);
  });
  it.each([
    ['แพ้เทียบ BP', false],
    ['ถูกเอฟเฟกต์ของการ์ดที่ไม่ได้ต่อสู้ทำลาย', true],
  ])('ผู้ป้องกัน%s = ทิ้งเด็ค 8 ใบ', (_n, byMagic) => {
    const r = start();
    const blocker = put(r.s, 'p2', BIG, 1);
    if (!byMagic) r.s.cards[blocker]!.turnBp = 1000 - db.get(BIG).levels[0]!.bp!;
    const kill = db.all().find((c) => c.type === 'magic' && c.cost <= 6 && c.abilities.some((a) => a.kind === 'magic' && a.timing === 'flash' && a.steps.length === 1 && a.steps[0]?.do === 'destroyChosenOpponent' && (a.steps[0].filter as { maxBp?: number } | undefined)?.maxBp !== undefined && Object.keys(a.steps[0].filter ?? {}).every((k) => ['types', 'maxBp'].includes(k))))!;
    const m = card(r.s, 'p1', kill.cardNo, 'hand');
    let s = act(r.s, { type: 'endMain', player: 'p1' });
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: r.atk });
    const pass = () => {
      const f = s.battle?.flash;
      if (f) s = act(s, { type: 'passFlash', player: f.priority });
    };
    pass();
    pass();
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: blocker });
    if (byMagic) {
      pass();
      s = structuredClone(s);
      s.cards[blocker]!.turnBp = 1000 - db.get(BIG).levels[0]!.bp!;
      s = act(s, { type: 'useMagic', player: 'p1', cardId: m, payment: reserveFree(s, 'p1').slice(0, payableCost(s, db, 'p1', db.get(kill.cardNo))), timing: 'flash' });
      if (s.choice?.kind === 'card') s = choose(s, blocker);
    }
    for (let i = 0; i < 6 && s.battle; i++) pass();
    expect(s.players.p2.field).not.toContain(blocker);
    expect(s.players.p2.deck.length).toBe(r.deck - 8);
  });
});

describe('ห้ามเบิร์ส/การ์ดในมือที่ไม่เขียนระยะเวลา = หมดผลทันทีที่ต้นเหตุไม่ให้ผลแล้ว (Q7633 / Q29563) · "ในการต่อสู้นี้" = อยู่จนจบ (Q31518)', () => {
  const WIND = no('สุดยอด-เทพมารวายุ');
  const CANCERD = db.all().find((c) => c.type === 'spirit' && c.cost >= 6 && c.family.includes('จักรพรรดิเทพ') && !c.abilities.some((a) => a.kind === 'trigger'))?.cardNo ?? BIG;
  const BRAVE_KILL = no('กระสุนปราณแสงคู่');
  const attach = (s: GameState, hosts: { right?: string; left?: string }) => {
    const id = card(s, 'p1', WIND, 'trashCards');
    s.players.p1.trashCards = s.players.p1.trashCards.filter((x) => x !== id);
    s.cards[id]!.imagine = { right: hosts.right, left: hosts.left } as never;
    for (const h of [hosts.right, hosts.left]) if (h) s.cards[h]!.braves.push(id);
    return id;
  };
  const attack = (s: GameState, id: string) => {
    let n = act(s, { type: 'endMain', player: 'p1' });
    n = act(n, { type: 'declareAttack', player: 'p1', attackerId: id });
    for (let i = 0; i < 6 && n.choice?.kind === 'option'; i++) n = choose(n, 0);
    return n;
  };
  it('เบรฟที่ให้ผลถูกทำลายใน Flash = คู่แข่งสั่งใช้เบิร์สได้', () => {
    let s = setup();
    const host = put(s, 'p1', BIG, 1);
    const im = attach(s, { right: host });
    const m = card(s, 'p2', BRAVE_KILL, 'hand');
    s = attack(s, host);
    expect(burstBlocked(s, db, 'p2')).toBe(true);
    expect(burstSealOf(s, db, 'p2')?.scope).toBe('battle');
    s = act(s, { type: 'useMagic', player: 'p2', cardId: m, payment: reserveFree(s, 'p2').slice(0, payableCost(s, db, 'p2', db.get(BRAVE_KILL))), timing: 'flash' });
    for (let i = 0; i < 6 && s.choice; i++) s = s.choice.kind === 'card' ? choose(s, im) : choose(s, 0);
    expect(s.cards[host]!.braves).not.toContain(im);
    expect(s.battle).toBeTruthy();
    expect(burstBlocked(s, db, 'p2')).toBe(false);
    expect(burstSealOf(s, db, 'p2')).toBeNull();
  });
  it('Double Drive: ผู้รวมร่างอีกฝั่งออกจากสนาม = ใช้การ์ดในมือได้ แต่ยังสั่งใช้เบิร์สไม่ได้', () => {
    let s = setup();
    const fam = db.all().find((c) => c.type === 'spirit' && c.family.includes('จักรพรรดิเทพ') && c.effects.length > 0 && !c.abilities.some((a) => a.kind === 'trigger')) ?? db.get(CANCERD);
    const h1 = put(s, 'p1', fam.cardNo, 1);
    const h2 = put(s, 'p1', fam.cardNo, 1);
    const im = attach(s, { right: h1, left: h2 });
    s = structuredClone(attack(s, h1));
    expect(handUseBanned(s, db, 'p2', true)).toBe(true);
    s.players.p1.field = s.players.p1.field.filter((x) => x !== h2);
    s.cards[im]!.imagine = { right: h1 } as never;
    expect(handUseBanned(s, db, 'p2', true)).toBe(false);
    expect(burstBlocked(s, db, 'p2')).toBe(true);
  });
  it('Lv ลดจนไม่มีเอฟเฟกต์ = หมดผล · กลับมา Lv เดิมในการต่อสู้เดียวกัน = มีผลอีก', () => {
    const s0 = setup();
    const id = put(s0, 'p1', no('ซอว์กริซลี่'), 6);
    const s = structuredClone(attack(s0, id));
    expect(burstBlocked(s, db, 'p2')).toBe(true);
    const cores = s.cards[id]!.cores;
    s.cards[id]!.cores = cores.slice(0, 1);
    expect(burstBlocked(s, db, 'p2')).toBe(false);
    s.cards[id]!.cores = cores;
    expect(burstBlocked(s, db, 'p2')).toBe(true);
  });
  it('ข้อความ "ในการต่อสู้นี้" = มีผลแม้เบรฟออกไปแล้ว', () => {
    const s0 = setup();
    const host = put(s0, 'p1', BIG, 3);
    const b = card(s0, 'p1', no('เกราะดาวเมษ เบรฟแอรีส'), 'trashCards');
    s0.players.p1.trashCards = s0.players.p1.trashCards.filter((x) => x !== b);
    s0.cards[host]!.braves.push(b);
    const s = structuredClone(attack(s0, host));
    expect(burstBlocked(s, db, 'p2')).toBe(true);
    s.cards[host]!.braves = [];
    expect(burstBlocked(s, db, 'p2')).toBe(true);
  });
});

describe('เอฟเฟกต์ "สามารถ" ของการ์ดในมือ: ไม่ประกาศให้คู่แข่งเห็นจนกว่าจะเลือกใช้ (ผู้เล่นเสนอ 86.15.2)', () => {
  const ROPE = no('มาจิกโรป');
  const start = (reserve: number) => {
    const s = setup();
    put(s, 'p1', DARIU, 1);
    const rope = card(s, 'p2', ROPE, 'hand');
    s.players.p2.reserve = s.players.p2.reserve.slice(0, reserve);
    return { rope, s: act(s, { type: 'endMain', player: 'p1' }) };
  };
  const told = (s: GameState, id: string) => s.log.some((e) => (e.type === 'effectResolving' || e.type === 'magicUsed') && e.cardId === id);
  it('มาจิกโรป: ตอนถาม / เลือกไม่ใช้ = ไม่ประกาศ · จ่าย = ประกาศ', () => {
    const { s, rope } = start(5);
    expect(s.choice?.kind).toBe('payCost');
    expect(told(s, rope)).toBe(false);
    expect(told(choose(s, null), rope)).toBe(false);
    expect(told(choose(s, { pay: reserveFree(s, 'p2').slice(0, (s.choice as { cost: number }).cost) }), rope)).toBe(true);
  });
  it('มาจิกโรป: จ่ายไม่ไหว = ไม่ถามและไม่ประกาศ', () => {
    const { s, rope } = start(0);
    expect(s.choice).toBeNull();
    expect(told(s, rope)).toBe(false);
  });
  it('การ์ดทุกใบที่ทำงานจากในมือโดย "สามารถ": ขั้นแรกเป็นคำถามแบบที่ engine ยังไม่ประกาศ', () => {
    const bad = db.all().filter((c) =>
      c.abilities.some((a) => {
        if (a.kind !== 'trigger' || a.zone !== 'hand') return false;
        const f = a.steps[0]!;
        return !(f.do === 'payToUseCounter' || (f.do === 'summonFromHand' && f.thisCard) || (f.do === 'chooseOne' && f.options.some((o) => o.steps.length === 0)));
      }),
    );
    expect(bad.map((c) => c.name)).toEqual([]);
  });
});

describe('เทพมารสายฟ้า "ที่มี Shield/Ultra Shield" (faizter 1586327627835117620 / 1586327900708409476)', () => {
  const THUNDER = no('เทพมารสายฟ้า');
  const COLEON = no('สมิงปีขาลลำดับที่หนึ่ง ริโวล-โคเลออน');
  const link = (s: GameState, host: string, braveNo: string, side?: 'left' | 'right') => {
    const b = put(s, s.cards[host]!.owner, braveNo, 0);
    s.players[s.cards[host]!.owner].field = s.players[s.cards[host]!.owner].field.filter((x) => x !== b);
    s.cards[host]!.braves.push(b);
    if (side) s.cards[b]!.imagine = { [side]: host };
    return b;
  };
  const play = (s: GameState) => {
    const t = card(s, 'p1', THUNDER, 'hand');
    const pay = s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul).slice(0, payableCost(s, db, 'p1', db.get(THUNDER)));
    return act(s, { type: 'summon', player: 'p1', cardId: t, payment: pay, placement: [] } as never);
  };

  it.each(['left', 'right'] as const)('ชิลด์ที่ได้จากเทพมารมายา (ฝั่ง %s) นับว่ามี Ultra Shield = ถูกทำลาย แม้ชิลด์สีแดง (Ultra Shield ไม่กันเบรฟ)', (side) => {
    const s0 = setup();
    const c = put(s0, 'p2', COLEON, 1);
    link(s0, c, no('เทพมารมายา'), side);
    let s = play(s0);
    while (s.choice?.kind === 'option' && s.choice.player === 'p1') s = act(s, { type: 'choose', player: 'p1', pick: s.choice.options.findIndex((o) => o.includes('Shield')) } as never);
    expect(s.players.p2.field).not.toContain(c);
  });

  it('เบรฟที่ไม่ให้ชิลด์ / "ไม่รับผลเอฟเฟกต์" เฉย ๆ / ชิลด์ "ระหว่าง Seal" ที่ยังไม่ Seal = ไม่นับ', () => {
    const s = setup();
    const a = put(s, 'p2', COLEON, 1);
    link(s, a, no('เทพมารขาว'), 'left');
    const b = put(s, 'p2', no('ม้าดาว โคลุตโต'), 1);
    const c = put(s, 'p2', no('เอพิการ์อุรุส'), 1);
    const d = put(s, 'p2', BIG, 3);
    link(s, d, no('เกราะดาวโล่ ชิลด์แทงก์'));
    expect([a, b, c, d].map((x) => matchesFilter(s, db, x, { hasShield: true }))).toEqual([false, false, false, true]);
  });
});

describe('"เมื่อป้องกัน/โจมตี: เมื่อจบการต่อสู้" ของตัวที่ออกจากสนามแล้ว = ไม่ทำงาน (Q8737 / Q15748 · faizter 1586568620904026193)', () => {
  const GERM = no('เทพยักษ์จักรกล สไลด์-เกิร์ม');
  const passAll = (s: GameState): GameState => {
    let n = s;
    for (let i = 0; i < 6 && n.battle?.flash; i++) n = act(n, { type: 'passFlash', player: n.battle.flash.priority });
    return n;
  };
  const fight = (attackerCores: number): { s: GameState; germ: string; atk: string } => {
    let s = setup();
    const atk = put(s, 'p1', BIG, attackerCores);
    const germ = put(s, 'p2', GERM, 2);
    s = act(s, { type: 'endMain', player: 'p1' });
    if (attackerCores > 1) s.cards[atk]!.turnBp = 50000;
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: atk });
    s = passAll(s);
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: germ });
    return { s: passAll(s), germ, atk };
  };
  it('แพ้การเทียบ BP = ไม่นำสปิริตของคู่แข่งกลับขึ้นมือ', () => {
    const { s, germ, atk } = fight(2);
    expect(s.players.p2.field).not.toContain(germ);
    expect(s.choice).toBeNull();
    expect(s.battle).toBeNull();
    expect(s.players.p1.field).toContain(atk);
  });
  it('ยังอยู่บนสนาม = ทำงานตามเดิม', () => {
    let s = setup();
    const atk = put(s, 'p1', DARIU, 1);
    const other = put(s, 'p1', DARIU, 1);
    const germ = put(s, 'p2', GERM, 2);
    s = act(s, { type: 'endMain', player: 'p1' });
    s = passAll(act(s, { type: 'declareAttack', player: 'p1', attackerId: atk }));
    s = passAll(act(s, { type: 'declareBlock', player: 'p2', blockerId: germ }));
    if (s.choice) s = choose(s, other);
    expect(s.players.p1.hand).toContain(other);
  });
});

describe('ภูตแห่งรสเลิศ โรเซตต์ + วิแอร์เจ (REVIVAL) (1586570432302153760)', () => {
  const ROSE = no('ภูตแห่งรสเลิศ โรเซตต์');
  const VIERGE = no('เทพสงครามกันย์ วิแอร์เจ (REVIVAL)');
  const run = (cores: number, vierge: boolean) => {
    let s = setup();
    const rose = put(s, 'p1', ROSE, cores);
    if (vierge) put(s, 'p1', VIERGE, 2);
    const big = put(s, 'p2', BIG, 2);
    s.cards[big]!.turnBp = 50000;
    const pass = (x: GameState) => {
      let n = x;
      for (let i = 0; i < 6 && n.battle?.flash; i++) { const r = applyAction(n, { type: 'passFlash', player: n.battle.flash.priority }, db); if (r.ok) n = r.state; }
      return n;
    };
    s = act(s, { type: 'endMain', player: 'p1' });
    s = pass(act(s, { type: 'declareAttack', player: 'p1', attackerId: rose }));
    s = pass(act(s, { type: 'declareBlock', player: 'p2', blockerId: big }));
    return { s, rose };
  };
  it('Lv2 = จั่วและคงอยู่บนสนาม · Lv1 = ถูกทำลาย', () => {
    const a = run(2, false);
    expect(a.s.players.p1.field).toContain(a.rose);
    const b = run(1, false);
    expect(b.s.players.p1.field).not.toContain(b.rose);
  });
  it('Lv2 พร้อมวิแอร์เจ = เจ้าของเลือกลำดับได้', () => {
    const { s } = run(2, true);
    expect(s.choice?.kind).toBe('order');
    expect(s.choice?.player).toBe('p1');
  });
});

describe('คอร์จะไม่ถูกนำออกโดยคู่แข่ง กันเอฟเฟกต์ "ทุกตัว" ด้วย (1586595588156424258)', () => {
  const TWIN = no('สัตว์แปลกประหลาดลำดับที่แปด ทวินเฮดไลอ้อน');
  const run = (pisces: string, hand: number) => {
    let s = setup();
    const twin = put(s, 'p2', TWIN, 1);
    const plain = put(s, 'p2', DARIU, 1);
    s.players.p2.hand = s.players.p2.hand.slice(0, hand);
    while (s.players.p2.hand.length < hand) s.players.p2.hand.push(s.players.p2.deck.shift()!);
    const id = s.players.p1.hand[0]!;
    s.cards[id]!.cardNo = no(pisces);
    const free = reserveFree(s, 'p1');
    const cost = payableCost(s, db, 'p1', db.get(s.cards[id]!.cardNo));
    const before = s.players.p1.hand.length;
    s = act(s, { type: 'summon', player: 'p1', cardId: id, payment: free.slice(0, cost), placement: free.slice(cost, cost + 1) });
    return { s, twin, plain, drawn: s.players.p1.hand.length - (before - 1) };
  };
  it('พิสเคกาเลออน (REVIVAL): มือ 3 ใบ = คอร์ไม่ออก · มือ 4 ใบ = ถูกถอดตามปกติ', () => {
    const a = run('เทพโจรมัจฉาคู่ พิสเคกาเลออน (REVIVAL)', 3);
    expect(a.s.players.p2.field).toContain(a.twin);
    expect(a.s.cards[a.twin]!.cores).toHaveLength(1);
    expect(a.s.players.p2.field).not.toContain(a.plain);
    expect(a.s.log.some((e) => e.type === 'staticApplied' && e.cardId === a.twin)).toBe(true);
    const b = run('เทพโจรมัจฉาคู่ พิสเคกาเลออน (REVIVAL)', 4);
    expect(b.s.players.p2.field).not.toContain(b.twin);
  });
  it('พิสเคกาเลออน (ใบเดิม): จั่วเฉพาะตัวที่คอร์กลายเป็น 0 จริง', () => {
    const a = run('เทพโจรมัจฉาคู่ พิสเคกาเลออน', 3);
    expect(a.s.players.p2.field).toContain(a.twin);
    expect(a.drawn).toBe(1);
  });
});
