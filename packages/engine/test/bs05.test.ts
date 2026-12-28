import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import { accelCostDef, cardGems, fieldSymbols, activatableAbilities, applyAction, blockersFor, canAttackWith, cardColors, cardLevel, matchesFilter, createGame, currentBp, effectsNegated, payableCost, summonLevelCostBoost, summonMinCores, type Action, type GameState, type PlayerId } from '../src';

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
function put(s: GameState, player: PlayerId, cardNo: string, cores: number, soul = false, state: 'refresh' | 'exhausted' = 'refresh'): string {
  const id = `t5-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, (_, i) => {
    const coreId = `t5-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: soul && i === 0 };
    return coreId;
  });
  s.cards[id] = { id, cardNo, owner: player, state, cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function inHand(s: GameState, player: PlayerId, cardNo: string): string {
  const id = `t5-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].hand.push(id);
  return id;
}
function inTrash(s: GameState, player: PlayerId, cardNo: string): string {
  const id = `t5-card-${++seq}`;
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].trashCards.push(id);
  return id;
}
function brave(s: GameState, host: string, name: string): string {
  const owner = s.cards[host]!.owner;
  const id = inHand(s, owner, no(name));
  s.players[owner].hand = s.players[owner].hand.filter((x) => x !== id);
  s.cards[host]!.braves.push(id);
  return id;
}
function act(s: GameState, action: Action): GameState {
  const r = applyAction(s, action, db);
  if (!r.ok) throw new Error(`${action.type}: ${r.error.code} ${r.error.message}`);
  let next = r.state;
  while (next.choice?.kind === 'order') next = act(next, { type: 'choose', player: next.choice.player, pick: 0 });
  return next;
}
const fails = (s: GameState, action: Action) => {
  const r = applyAction(s, action, db);
  return r.ok ? 'ok' : r.error.code;
};
const choose = (s: GameState, pick: Extract<Action, { type: 'choose' }>['pick']) => act(s, { type: 'choose', player: s.choice!.player, pick });
const passFlashes = (s: GameState) => {
  let x = s;
  while (x.battle?.flash) x = act(x, { type: 'passFlash', player: x.battle.flash.priority });
  return x;
};
const normalCores = (s: GameState, p: PlayerId = 'p1') => s.players[p].reserve.filter((id) => !s.cores[id]!.isSoul);
const attack = (s: GameState, attackerId: string) => act(act(s, { type: 'endMain', player: 'p1' }), { type: 'declareAttack', player: 'p1', attackerId });

describe('Booster Set 05', () => {
  it('ชีรุ Catalyze โอนิมารุ-ชินอุจิ มารวมร่าง: "คอสต์ไม่เกินสปิริตนี้" เทียบคอสต์ตอนป้องกัน (5+6 = 11) จัดจ์เมนต์คอสต์ 10 ป้องกันไม่ได้ (ผู้เล่นรายงาน 86.6.1)', () => {
    let s = setup();
    const chi = put(s, 'p1', no('เจ้าหญิงดาบศักดิ์สิทธิ์ ชีรุ'), 3, true);
    const oni = inHand(s, 'p1', no('ดาบมังกรเพลิง โอนิมารุ-ชินอุจิ'));
    s.players.p1.hand = s.players.p1.hand.filter((x) => x !== oni);
    s.players.p1.burst = oni;
    const jd = put(s, 'p2', no('มังกรล้างสังหารแห่งการตัดสินโทษ จัดจ์เมนต์ ดราโกนิส'), 1);
    s = act(s, { type: 'endMain', player: 'p1' });
    s = choose(s, s.choice!.kind === 'option' ? s.choice!.options.length - 1 : 0); // จัดจ์เมนต์ เริ่มแอทแท็คสเต็ป: ไม่ใช้
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: chi });
    s = choose(s, 0); // Catalyze
    s = choose(s, chi); // โอนิมารุรวมร่างกับชีรุ
    expect(s.cards[chi]!.braves).toEqual([oni]);
    expect(blockersFor(s, db, 'p2')).not.toContain(jd);
  });

  it('อาเมะโอชิโนะมิโคโตะ (มี Soul Core): สปิริตคู่แข่งคอสต์ 0/2/4/7 Lv คอสต์ +3', () => {
    const s = setup();
    put(s, 'p1', no('ราชาวิญญาณเทพ อาเมะโอชิโนะมิโคโตะ'), 1, true);
    const dariu = put(s, 'p2', DARIU, 3); // คอสต์ 1: ไม่โดน
    const yakshi = put(s, 'p2', no('ยักษ์วิญญาณ'), 3); // คอสต์ 0: 3 Core - 3 = Lv0 (ต้องการ 1)
    expect(cardLevel(s, db, dariu)).toBe(2);
    expect(cardLevel(s, db, yakshi)).toBe(0);
  });

  it('อาเมะโอชิโนะมิโคโตะ: อัญเชิญการ์ดที่โดน Lv คอสต์ +3 ต้องวาง Core ให้ถึง Lv1 จริง (วางไม่พอ = อัญเชิญไม่ได้)', () => {
    let s = setup();
    const ame = put(s, 'p2', no('ราชาวิญญาณเทพ อาเมะโอชิโนะมิโคโตะ'), 1, true);
    const yakshi = inHand(s, 'p1', no('ยักษ์วิญญาณ')); // คอสต์ 0: โดน
    const dariu = inHand(s, 'p1', DARIU); // คอสต์ 1: ไม่โดน
    expect(summonLevelCostBoost(s, db, yakshi)).toBe(3);
    expect(summonMinCores(s, db, yakshi)).toBe(4);
    expect(summonMinCores(s, db, dariu)).toBe(1);
    // วาง 1 ดวงตามที่พิมพ์บนการ์ด = ไม่ยอมให้อัญเชิญ (การ์ดยังอยู่ในมือ)
    expect(fails(s, { type: 'summon', player: 'p1', cardId: yakshi, payment: [], placement: normalCores(s).slice(0, 3) })).toBe('NOT_ENOUGH_CORES');
    expect(s.players.p1.hand).toContain(yakshi);
    // วาง 4 ดวง = Lv1
    s = act(s, { type: 'summon', player: 'p1', cardId: yakshi, payment: [], placement: normalCores(s).slice(0, 4) });
    expect(cardLevel(s, db, yakshi)).toBe(1);
    // ลงสนามมาโดนผล: หน้าเว็บเรืองแสงอาเมะ · อัญเชิญดาริว (ไม่โดน) ไม่เรืองแสง
    expect(s.log.filter((e) => e.type === 'staticApplied' && e.cardId === ame)).toHaveLength(1);
    s = act(s, { type: 'summon', player: 'p1', cardId: dariu, payment: normalCores(s).slice(0, 1), placement: normalCores(s).slice(1, 2) });
    expect(s.log.filter((e) => e.type === 'staticApplied' && e.cardId === ame)).toHaveLength(1);
  });

  describe('อาเมะได้โซลคอร์ระหว่างเกม: Lv คอสต์ +3 เริ่มมีผลกับสปิริตคู่แข่งที่อยู่บนสนามอยู่แล้ว', () => {
    /** อาเมะ (ไม่มีโซลคอร์) ฝั่ง p1 · ยักษ์วิญญาณฝั่ง p2 วางคอร์ n ดวง → p1 ย้ายโซลคอร์ขึ้นอาเมะ */
    const run = (n: number) => {
      let s = setup();
      const ame = put(s, 'p1', no('ราชาวิญญาณเทพ อาเมะโอชิโนะมิโคโตะ'), 1);
      const yakshi = put(s, 'p2', no('ยักษ์วิญญาณ'), n); // Lv1 1 / Lv2 3 / Lv3 5
      const soul = 't5-soul-ame';
      s.cores[soul] = { id: soul, owner: 'p1', isSoul: true };
      s.players.p1.reserve.push(soul);
      s = act(s, { type: 'moveCores', player: 'p1', moves: [{ coreId: soul, to: { cardId: ame } }] });
      const glow = s.log.findIndex((e) => e.type === 'staticApplied' && e.cardId === ame);
      return { s, ame, yakshi, glow };
    };

    it('คอร์ 5 ดวง: Lv3 → Lv1 (ยังอยู่) · อาเมะเรืองแสง', () => {
      const { s, yakshi, glow } = run(5);
      expect(cardLevel(s, db, yakshi)).toBe(1);
      expect(glow).toBeGreaterThanOrEqual(0);
    });

    it('คอร์ 3 ดวง: Lv2 → สูญสลาย · อาเมะเรืองแสงก่อนสูญสลาย', () => {
      const { s, yakshi, glow } = run(3);
      expect(s.players.p2.trashCards).toContain(yakshi);
      const depleted = s.log.findIndex((e) => e.type === 'depleted' && e.cardId === yakshi);
      expect(glow).toBeGreaterThanOrEqual(0);
      expect(glow).toBeLessThan(depleted);
    });

    it('คู่แข่งไม่มีสปิริตที่โดนผล (ดาริว คอสต์ 1): ไม่เรืองแสง', () => {
      let s = setup();
      const ame = put(s, 'p1', no('ราชาวิญญาณเทพ อาเมะโอชิโนะมิโคโตะ'), 1);
      put(s, 'p2', DARIU, 3);
      const soul = 't5-soul-ame2';
      s.cores[soul] = { id: soul, owner: 'p1', isSoul: true };
      s.players.p1.reserve.push(soul);
      s = act(s, { type: 'moveCores', player: 'p1', moves: [{ coreId: soul, to: { cardId: ame } }] });
      expect(s.log.some((e) => e.type === 'staticApplied')).toBe(false);
    });
  });

  it('อาเมะโอชิโนะมิโคโตะ Lv2 โจมตี: นำการ์ดม่วงในแทรชขึ้นมือ · ถ้าเป็นข้ารับใช้ คู่แข่งเลือกทำลายสปิริตตนเอง', () => {
    let s = setup();
    const ame = put(s, 'p1', no('ราชาวิญญาณเทพ อาเมะโอชิโนะมิโคโตะ'), 2);
    const servant = inTrash(s, 'p1', no('หมูป่าควันม่วง')); // ข้ารับใช้
    const victim = put(s, 'p2', DARIU, 1);
    s = attack(s, ame);
    expect(s.choice).toMatchObject({ kind: 'card', player: 'p1' });
    s = choose(s, servant);
    expect(s.players.p1.hand).toContain(servant);
    expect(s.choice).toMatchObject({ kind: 'card', player: 'p2' });
    s = choose(s, victim);
    expect(s.players.p2.trashCards).toContain(victim);
  });

  it('คาฉะเนโกะ-อิคุสะ: การ์ดสปิริตข้ารับใช้/โยวไคในมือใช้เป็นเมจิค [Flash] ได้ → สปิริตคู่แข่งป้องกันไม่ได้ · Lv2 + Soul Core อัญเชิญการ์ดนั้นไม่จ่ายคอสต์', () => {
    let s = setup();
    put(s, 'p1', no('แม่ทัพโยวไค คาฉะเนโกะ-อิคุสะ'), 3, true); // Lv2
    const atk = put(s, 'p1', DARIU, 1);
    const blocker = put(s, 'p2', DARIU, 1);
    const yuki = inHand(s, 'p1', no('ยูคิเกิร์ล')); // ข้ารับใช้/โยวไค
    s = attack(s, atk);
    // ฝ่ายป้องกันได้สิทธิ์ก่อน: ผ่าน
    s = act(s, { type: 'passFlash', player: 'p2' });
    const cost = payableCost(s, db, 'p1', db.get(no('ยูคิเกิร์ล')));
    s = act(s, { type: 'useMagic', player: 'p1', cardId: yuki, payment: normalCores(s).slice(0, cost), timing: 'flash' });
    // มี 2 ความสามารถ (Flash ของตัวเอง + ที่ได้รับ): เลือกได้อย่างเดียว (กติกา 03 ข้อ 5) → เลือกอันที่ได้รับ
    expect(s.choice).toMatchObject({ kind: 'option' });
    expect((s.choice as { options: string[] }).options).toHaveLength(2);
    s = choose(s, 1);
    expect(s.choice).toMatchObject({ kind: 'card', candidates: [blocker] });
    s = choose(s, blocker);
    // Lv2: อัญเชิญการ์ดสปิริตที่ใช้เป็นเมจิคไม่จ่ายคอสต์
    expect(s.choice).toMatchObject({ kind: 'option' });
    s = choose(s, 0);
    expect(s.choice?.kind).toBe('placeCores');
    s = choose(s, { pay: normalCores(s).slice(0, 1) });
    expect(s.players.p1.field).toContain(yuki);
    expect(blockersFor(s, db, 'p2')).not.toContain(blocker);
  });

  it('ยูคิเกิร์ล ใช้เป็นเมจิค: ไลฟ์เราไม่เกิน 2 → จบแอทแท็คสเต็ปเมื่อจบการต่อสู้', () => {
    let s = setup();
    s.players.p2.life = s.players.p2.life.slice(0, 2);
    s.turnPlayer = 'p1';
    const atk = put(s, 'p1', DARIU, 1);
    const yuki = inHand(s, 'p2', no('ยูคิเกิร์ล'));
    s = attack(s, atk);
    const cost = payableCost(s, db, 'p2', db.get(no('ยูคิเกิร์ล')));
    s = act(s, { type: 'useMagic', player: 'p2', cardId: yuki, payment: normalCores(s, 'p2').slice(0, cost), timing: 'flash' });
    expect(s.players.p2.trashCards).toContain(yuki);
    s = passFlashes(s);
    s = act(s, { type: 'noBlock', player: 'p2' });
    // ตีเข้าไลฟ์ 1 ดวง เหลือ 1 → จบการต่อสู้แล้วจบแอทแท็คสเต็ป (เทิร์นเปลี่ยน)
    expect(s.turnPlayer).toBe('p2');
  });

  it('รินเนะ Lv2 + Soul Core: ข้ารับใช้ของเราโจมตี → ตัวที่ฟื้นสภาพป้องกันไม่ได้ ตัวที่เสื่อมสภาพป้องกันได้และฟื้นสภาพ', () => {
    let s = setup();
    const rinne = put(s, 'p1', no('มิโกะเบื้องหลัง รินเนะ'), 2, true); // ข้ารับใช้
    const fresh = put(s, 'p2', DARIU, 1);
    const tired = put(s, 'p2', DARIU, 1, false, 'exhausted');
    s = attack(s, rinne);
    // เมื่อโจมตี: ส่งคอร์บนสปิริตคู่แข่ง 2 เม็ด (แบ่งทีเดียว: ตัวละ 1 เม็ด)
    if (s.choice?.kind === 'distribute') s = choose(s, { alloc: { [fresh]: 1, [tired]: 1 } });
    s = passFlashes(s);
    const can = blockersFor(s, db, 'p2');
    expect(can).not.toContain(fresh);
    if (s.players.p2.field.includes(tired)) {
      expect(can).toContain(tired);
      s = act(s, { type: 'declareBlock', player: 'p2', blockerId: tired });
      expect(s.cards[tired]!.state).toBe('refresh');
    }
  });

  it('ฮิเมะเนโกะ: คู่แข่งต้องส่งคอร์รีเสิร์ฟ 2 เม็ดลงแทรชเพื่อป้องกัน (ไม่พอ = ป้องกันไม่ได้)', () => {
    let s = setup();
    const host = put(s, 'p1', no('แม่ทัพโยวไค คาฉะเนโกะ-อิคุสะ'), 1); // คอสต์ 5
    brave(s, host, 'ฮิเมะเนโกะ');
    const blocker = put(s, 'p2', DARIU, 1);
    s = passFlashes(attack(s, host));
    const before = s.players.p2.reserve.length;
    s = act(s, { type: 'declareBlock', player: 'p2', blockerId: blocker });
    expect(s.players.p2.reserve.length).toBe(before - 2);

    let t = setup();
    const host2 = put(t, 'p1', no('แม่ทัพโยวไค คาฉะเนโกะ-อิคุสะ'), 1);
    brave(t, host2, 'ฮิเมะเนโกะ');
    put(t, 'p2', DARIU, 1);
    t.players.p2.reserve = t.players.p2.reserve.slice(0, 1);
    t = passFlashes(attack(t, host2));
    expect(blockersFor(t, db, 'p2')).toEqual([]);
  });

  it('ทไวไลท์-แฟนตาเซีย ถูกอัญเชิญ: รีเสิร์ฟเหลือแต่โซลคอร์ = ไม่ถาม (โซลคอร์วางไลฟ์ด้วยเอฟเฟกต์ทั่วไปไม่ได้ · Q519)', () => {
    for (const extra of [0, 1]) {
      let s = setup();
      const id = inHand(s, 'p1', no('ดาบสวรรค์แห่งจินตนาการ ทไวไลท์-แฟนตาเซีย'));
      const cost = payableCost(s, db, 'p1', db.get(no('ดาบสวรรค์แห่งจินตนาการ ทไวไลท์-แฟนตาเซีย')));
      const soul = s.players.p1.reserve.find((c) => s.cores[c]!.isSoul)!;
      const normal = normalCores(s);
      s.players.p1.reserve = [soul, ...normal.slice(0, cost + 1 + extra)];
      s.players.p1.life = s.players.p1.life.slice(0, 5);
      s = act(s, { type: 'summon', player: 'p1', cardId: id, payment: normal.slice(0, cost), placement: normal.slice(cost, cost + 1) });
      expect(!!s.choice).toBe(extra === 1);
    }
  });

  it('ทไวไลท์-แฟนตาเซีย: ไม่ถูกป้องกัน → คอร์วอยด์วางไลฟ์เรา', () => {
    let s = setup();
    const host = put(s, 'p1', no('แม่ทัพโยวไค คาฉะเนโกะ-อิคุสะ'), 1);
    brave(s, host, 'ดาบสวรรค์แห่งจินตนาการ ทไวไลท์-แฟนตาเซีย');
    put(s, 'p2', DARIU, 1);
    const life = s.players.p1.life.length;
    s = passFlashes(attack(s, host));
    s = act(s, { type: 'noBlock', player: 'p2' });
    expect(s.players.p1.life.length).toBe(life + 1);
  });

  it('องเมียววาราชิ: มี Soul Core โจมตีไม่ได้ · เมนสเต็ป: คอร์วอยด์จากเอฟเฟกต์มาจากไลฟ์ของเจ้าของเอฟเฟกต์', () => {
    let s = setup();
    const om = put(s, 'p2', no('องเมียววาราชิ'), 1, true);
    s.turnPlayer = 'p2';
    expect(canAttackWith(s, db, om)).toBe(false);
    s.turnPlayer = 'p1';
    // ฮานุรุกามะ: เมื่ออัญเชิญ นำคอร์วอยด์ 1 เม็ดไปรีเสิร์ฟ → มาจากไลฟ์เราแทน
    const hanu = inHand(s, 'p1', no('ฮานุรุกามะ'));
    const cost = payableCost(s, db, 'p1', db.get(no('ฮานุรุกามะ')));
    const life = s.players.p1.life.length;
    const normal = normalCores(s);
    s = act(s, { type: 'summon', player: 'p1', cardId: hanu, payment: normal.slice(0, cost), placement: normal.slice(cost, cost + 1) });
    expect(s.players.p1.life.length).toBe(life - 1);
    expect(s.pendingBursts).toEqual([]);
    expect(s.log.some((e) => e.type === 'staticApplied' && e.cardId === om)).toBe(true);
  });

  it('พยัคฆ์ควันม่วง: ถูกทิ้งจากเด็คโดยเอฟเฟกต์ทิ้งเด็ค → อัญเชิญไม่จ่ายคอสต์ได้', () => {
    let s = setup();
    const tiger = `t5-card-${++seq}`;
    s.cards[tiger] = { id: tiger, cardNo: no('พยัคฆ์ควันม่วง'), owner: 'p2', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s.players.p2.deck.unshift(tiger);
    // เซ็นโกคุ-มิทสึคุริ ฯลฯ: ใช้สเต็ป mill ผ่านเอฟเฟกต์ทดสอบโดยตรง
    s.queue.push({ controller: 'p1', sourceId: put(s, 'p1', DARIU, 1), steps: [{ do: 'mill', count: 1 }], paidWithSoul: false, trashWhenDone: false });
    s = act(s, { type: 'moveCores', player: 'p1', moves: [] });
    expect(s.players.p2.trashCards).toContain(tiger);
    expect(s.choice).toMatchObject({ kind: 'option', player: 'p2' });
    s = choose(s, 0);
    s = choose(s, { pay: normalCores(s, 'p2').slice(0, 1) });
    expect(s.players.p2.field).toContain(tiger);
  });

  it('ยาคุโมะ อัญเชิญด้วย Soul Core: อัญเชิญการ์ดสปิริตในแทรชไม่จ่ายคอสต์ คอสต์รวมไม่เกิน 6', () => {
    let s = setup();
    const a = inTrash(s, 'p1', no('ชิคิงามิ ชูวไค')); // คอสต์ในแทรช 2
    const b = inTrash(s, 'p1', no('ราชาวิญญาณเทพ อาเมะโอชิโนะมิโคโตะ')); // คอสต์ในแทรช 4
    const c = inTrash(s, 'p1', no('ชิคิงามิ การัน')); // คอสต์ 5
    const yaku = inHand(s, 'p1', no('โยวจุทสึชิ ยาคุโมะ'));
    const cost = payableCost(s, db, 'p1', db.get(no('โยวจุทสึชิ ยาคุโมะ')));
    const soul = s.players.p1.reserve.find((id) => s.cores[id]!.isSoul)!;
    const normal = normalCores(s);
    s = act(s, { type: 'summon', player: 'p1', cardId: yaku, payment: [soul, ...normal.slice(0, cost - 1)], placement: normal.slice(cost - 1, cost) });
    s = choose(s, 0); // ใช้
    // เลือกทีเดียว ลงพร้อมกัน (คอสต์ในแทรช 2 + 4 = 6 · 4 + 5 เกิน)
    expect(s.choice).toMatchObject({ kind: 'multiSummon', candidates: expect.arrayContaining([a, b, c]), costBudget: 6 });
    const cores = normalCores(s);
    expect(() => choose(s, { summons: [{ cardId: b, cores: cores.slice(0, 1) }, { cardId: c, cores: cores.slice(1, 2) }] } as never)).toThrow();
    s = choose(s, { summons: [{ cardId: b, cores: cores.slice(0, 1) }, { cardId: a, cores: cores.slice(1, 2) }] } as never);
    expect(s.players.p1.field).toEqual(expect.arrayContaining([a, b]));
    expect(s.players.p1.trashCards).toContain(c);
  });

  it('แองเจลิคฟีเธอร์ (Charge): เอฟเฟกต์ BP- ของเรา -1000 เพิ่ม · ทำให้ BP0 ตัวแรกของเทิร์น = ผู้รวมร่างฟื้นสภาพ', () => {
    let s = setup();
    const host = put(s, 'p1', no('แม่ทัพโยวไค คาฉะเนโกะ-อิคุสะ'), 1);
    brave(s, host, 'ดาบเทพแห่งปีกแสง แองเจลิคฟีเธอร์');
    const target = put(s, 'p2', DARIU, 3); // BP 6000
    const small = put(s, 'p2', DARIU, 1); // BP 3000
    s = attack(s, host);
    expect(s.choice).toMatchObject({ kind: 'card' });
    s = choose(s, small); // 3000 + 1000 → BP0 (ไม่ได้สั่งทำลาย: ยังอยู่บนสนาม)
    expect(currentBp(s, db, small)).toBe(0);
    expect(s.players.p2.field).toContain(small);
    expect(s.cards[host]!.state).toBe('refresh');
    expect(currentBp(s, db, target)).toBe(6000);
  });

  it('ไลท์นิ่ง-ชิออน (Charge): เอฟเฟกต์ถอดคอร์ลงรีเสิร์ฟของเรา ถอดเพิ่ม 1 เม็ด', () => {
    let s = setup();
    const host = put(s, 'p1', no('แม่ทัพโยวไค คาฉะเนโกะ-อิคุสะ'), 1);
    brave(s, host, 'ดาบวิญญาณประกายม่วง ไลท์นิ่ง-ชิออน');
    const target = put(s, 'p2', DARIU, 5);
    const shimon = inHand(s, 'p1', no('ผู้ใช้ศาสตร์มายา ชิมอน')); // เมื่ออัญเชิญ: ส่งคอร์ 2 เม็ดบนสปิริตคู่แข่ง 1 ตัว
    const cost = payableCost(s, db, 'p1', db.get(no('ผู้ใช้ศาสตร์มายา ชิมอน')));
    const normal = normalCores(s);
    s = act(s, { type: 'summon', player: 'p1', cardId: shimon, payment: normal.slice(0, cost), placement: normal.slice(cost, cost + 1) });
    s = choose(s, target);
    expect(s.cards[target]!.cores).toHaveLength(2);
  });

  it('คุอง (Soul Burst): หลังคู่แข่งโจมตี → คอร์วอยด์วางไลฟ์ แล้วอัญเชิญการ์ดนี้ไม่จ่ายคอสต์', () => {
    let s = setup();
    const kuon = inHand(s, 'p2', no('เซ็นโงคุฮิเมะ คุอง'));
    s.players.p2.hand = s.players.p2.hand.filter((id) => id !== kuon);
    s.players.p2.burst = kuon;
    const atk = put(s, 'p1', DARIU, 1);
    const life = s.players.p2.life.length;
    s = attack(s, atk);
    expect(s.choice).toMatchObject({ kind: 'option', player: 'p2' });
    s = choose(s, 0); // เปิด Burst
    expect(s.players.p2.life.length).toBe(life + 1);
    expect(s.choice?.kind).toBe('placeCores');
  });

  describe('คุองอัญเชิญตัวเองตอนคู่แข่งมีอาเมะโอชิโนะมิโคโตะ (คอสต์ 7 = Lv คอสต์ +3 → Lv1 ต้องวาง 4)', () => {
    const burstWithReserve = (n: number) => {
      let s = setup();
      put(s, 'p1', no('ราชาวิญญาณเทพ อาเมะโอชิโนะมิโคโตะ'), 1, true);
      const kuon = inHand(s, 'p2', no('เซ็นโงคุฮิเมะ คุอง'));
      s.players.p2.hand = s.players.p2.hand.filter((id) => id !== kuon);
      s.players.p2.burst = kuon;
      s.players.p2.reserve = s.players.p2.reserve.slice(0, n);
      const atk = put(s, 'p1', DARIU, 1);
      s = attack(s, atk);
      s = choose(s, 0); // เปิด Burst
      return { s, kuon };
    };

    it('Core ที่ใช้ได้ 3 ดวง (ไม่ถึง 4): อัญเชิญไม่ได้ การ์ดลงแทรช ไม่สูญสลาย', () => {
      const { s, kuon } = burstWithReserve(3);
      expect(s.choice?.kind).not.toBe('placeCores');
      expect(s.players.p2.field).not.toContain(kuon);
      expect(s.players.p2.trashCards).toContain(kuon);
      expect(s.log.some((e) => (e.type === 'summoned' || e.type === 'depleted') && e.cardId === kuon)).toBe(false);
      expect(s.players.p2.reserve).toHaveLength(3); // ไม่เสีย Core
    });

    it('Core ที่ใช้ได้ 4 ดวง: ให้วาง Core โดยขั้นต่ำ 4', () => {
      const { s } = burstWithReserve(4);
      expect(s.choice).toMatchObject({ kind: 'placeCores', min: 4 });
    });
  });

  it('ดาร์คอินิทิเอชัน: ทำลายสปิริตเรากี่ตัวก็ได้ → นำการ์ดสปิริตในแทรชขึ้นมือตามจำนวน · ตัวที่ทำลายนำกลับไม่ได้ (Q25428)', () => {
    let s = setup();
    const a = put(s, 'p1', DARIU, 1);
    const b = put(s, 'p1', DARIU, 1);
    const old1 = inTrash(s, 'p1', DARIU);
    const old2 = inTrash(s, 'p1', DARIU);
    const card = inHand(s, 'p1', no('ดาร์คอินิทิเอชัน'));
    const cost = payableCost(s, db, 'p1', db.get(no('ดาร์คอินิทิเอชัน')));
    s = act(s, { type: 'useMagic', player: 'p1', cardId: card, payment: normalCores(s).slice(0, cost), timing: 'main' });
    s = choose(s, a);
    s = choose(s, b); // ไม่มีสปิริตเหลือให้ทำลาย → เลือกการ์ดขึ้นมือ 2 ครั้ง
    s = choose(s, s.choice?.kind === 'card' ? s.choice.candidates[0]! : null);
    s = choose(s, s.choice?.kind === 'card' ? s.choice.candidates[0]! : null);
    expect(s.players.p1.hand).toEqual(expect.arrayContaining([old1, old2]));
    expect(s.players.p1.trashCards).toEqual(expect.arrayContaining([a, b]));
  });

  it('No.32 ไอส์แลนด์รูท: เมื่อเน็กซัสนี้ถูกวาง จั่วการ์ด 1 ใบ', () => {
    let s = setup();
    const nx = inHand(s, 'p1', no('No.32 ไอส์แลนด์รูท'));
    const cost = payableCost(s, db, 'p1', db.get(no('No.32 ไอส์แลนด์รูท')));
    const hand = s.players.p1.hand.length;
    s = act(s, { type: 'deployNexus', player: 'p1', cardId: nx, payment: normalCores(s).slice(0, cost), placement: [] });
    expect(s.players.p1.hand.length).toBe(hand); // วางไป 1 จั่วมา 1
  });

  it('No.32 ไอส์แลนด์รูท Lv2: "สปิริต" ไม่รวมอัลติเมท (อัลติเมทโจมตี = ไม่ทำงาน, เลือกเป้าได้เฉพาะสปิริต)', () => {
    const ULT = no('อัลติเมท เบรดร้า'); // อัลติเมท Lv3 ใช้คอร์ 1 (Lv3 ไม่มีเอฟเฟกต์ตอนโจมตี)
    const board = () => {
      const s = setup();
      put(s, 'p2', no('No.32 ไอส์แลนด์รูท'), 3, true); // Lv2 มีโซลคอร์
      const allySpirit = put(s, 'p2', DARIU, 1);
      const allyUlt = put(s, 'p2', ULT, 1);
      const oppSpirit = put(s, 'p1', DARIU, 3);
      const oppUlt = put(s, 'p1', ULT, 3);
      return { s, allySpirit, allyUlt, oppSpirit, oppUlt };
    };
    const islandAsked = (s: GameState) => s.choice?.kind === 'option' && (s.choice as { options: string[] }).options.some((o) => o.includes('Soul Core'));
    // อัลติเมทของคู่แข่งโจมตี: "เมื่อสปิริตของคู่แข่งโจมตี" ไม่ทำงาน
    {
      const b = board();
      const s = attack(b.s, b.oppUlt);
      expect(islandAsked(s)).toBe(false);
    }
    // สปิริตโจมตี: วางโซลคอร์ได้เฉพาะสปิริตเรา · ถอดคอร์ได้เฉพาะสปิริตคู่แข่ง
    {
      const b = board();
      let s = attack(b.s, b.oppSpirit);
      expect(islandAsked(s)).toBe(true);
      s = choose(s, (s.choice as { options: string[] }).options.findIndex((o) => o.includes('Soul Core')));
      // สปิริตเราตัวเดียว (อัลติเมทเราไม่ใช่ตัวเลือก) = วางให้เองไม่ถาม
      if (s.choice?.kind === 'card') {
        expect(s.choice.candidates).not.toContain(b.allyUlt);
        s = choose(s, b.allySpirit);
      }
      expect(s.cards[b.allySpirit]!.cores.some((x) => s.cores[x]!.isSoul)).toBe(true);
      expect(s.cards[b.allyUlt]!.cores.some((x) => s.cores[x]!.isSoul)).toBe(false);
      const c = s.choice as { kind: string; candidates?: string[] } | null;
      if (c?.candidates) {
        expect(c.candidates).not.toContain(b.oppUlt);
      } else {
        // มีเป้าเดียว = ทำเองไม่ถาม: อัลติเมทคู่แข่งต้องไม่ถูกถอดคอร์
        expect(s.cards[b.oppUlt]!.cores.length).toBe(3);
        expect(s.cards[b.oppSpirit]!.cores.length).toBe(1);
      }
    }
  });

  it('ทิพบอล Lv2: เริ่มแอทแท็คสเต็ปคู่แข่ง ย้าย Soul Core → ในเทิร์นนี้การ์ดที่มีเจ็มตั้งแต่ 2 เม็ดถือว่าไม่มีเจ็ม', () => {
    let s = setup();
    put(s, 'p2', no('No.11 ทิพบอล'), 1, true); // Lv2 ใช้ Core 1
    const ally = put(s, 'p2', DARIU, 1);
    const host = put(s, 'p1', no('แม่ทัพโยวไค คาฉะเนโกะ-อิคุสะ'), 1);
    brave(s, host, 'ฮิเมะเนโกะ'); // เจ็ม 2 เม็ด
    s = act(s, { type: 'endMain', player: 'p1' });
    s = choose(s, 0);
    s = choose(s, ally);
    const life = s.players.p2.life.length;
    s = passFlashes(act(s, { type: 'declareAttack', player: 'p1', attackerId: host }));
    if (s.battle?.step === 'declareBlock') s = act(s, { type: 'noBlock', player: 'p2' });
    expect(s.players.p2.life.length).toBe(life);
  });

  it('ทิพบอล Lv2: สปิริตของเราที่เจ็ม 2 เม็ดก็เป็น 0 (Accel เทวดา โคม่า ลดได้แค่ 1) · เน็กซัสเจ็ม 2 เม็ดยังนับ (Forum 1584485033098612829)', () => {
    let s = setup();
    put(s, 'p2', no('No.11 ทิพบอล'), 1, true);
    const koma = put(s, 'p2', no('เทวดา โคม่า'), 1);
    brave(s, koma, 'เทพมารวานร');
    const nexus = put(s, 'p1', no('ยานรบเครื่องกล ฟุทสึโนะมิทามะ'), 0);
    const cost = () => payableCost(s, db, 'p2', accelCostDef(db.get(no('เทวดา โคม่า'))));
    const sum = () => Object.values(fieldSymbols(s, db, 'p1')).reduce((n, v) => n + v, 0);
    const [before, nexusGems] = [cost(), cardGems(s, db, nexus).gems.reduce((n, g) => n + g.count, 0)];
    const all = sum();
    expect(before).toBe(5);
    expect(nexusGems).toBe(2);
    s = act(s, { type: 'endMain', player: 'p1' });
    s = choose(s, 0);
    if (s.choice) s = choose(s, koma);
    expect(s.symbolsZero?.turn).toBe(s.turn);
    expect(cost()).toBe(6);
    expect(cardGems(s, db, nexus).zeroed).toBe(false);
    expect(sum()).toBe(all);
  });

  it('เบรฟคงอยู่หลังร่างต้นออกจากสนาม: วางคอร์จากรีเสิร์ฟเท่านั้น · รีเสิร์ฟว่าง = ลงแทรชเลยไม่ถาม (กติกา 04 ข้อ 2.2)', () => {
    // รีเสิร์ฟว่าง (คอร์ร่างต้นไปแทรช): ไม่มีตัวเลือกให้คงอยู่
    let s = setup();
    let host = put(s, 'p1', no('แม่ทัพโยวไค คาฉะเนโกะ-อิคุสะ'), 1);
    let shion = brave(s, host, 'ดาบวิญญาณประกายม่วง ไลท์นิ่ง-ชิออน');
    s.players.p1.trashCores.push(...s.players.p1.reserve);
    s.players.p1.reserve = [];
    s.players.p1.trashCores.push(...s.cards[host]!.cores);
    s.cards[host]!.cores = [];
    s = act(s, { type: 'moveCores', player: 'p1', moves: [] }); // เช็กสูญสลาย
    expect(s.choice).toBeNull();
    expect(s.players.p1.trashCards).toEqual(expect.arrayContaining([host, shion]));
    // มีคอร์ในรีเสิร์ฟ: เลือกคงอยู่ได้ แต่ใช้คอร์จากสปิริตตัวอื่นบนสนามไม่ได้
    s = setup();
    host = put(s, 'p1', no('แม่ทัพโยวไค คาฉะเนโกะ-อิคุสะ'), 1);
    shion = brave(s, host, 'ดาบวิญญาณประกายม่วง ไลท์นิ่ง-ชิออน');
    const other = put(s, 'p1', DARIU, 3);
    s.queue.push({ controller: 'p1', sourceId: host, steps: [{ do: 'destroySelf' }], paidWithSoul: false, trashWhenDone: false, started: true });
    s = act(s, { type: 'moveCores', player: 'p1', moves: [] });
    expect(s.choice).toMatchObject({ kind: 'option' });
    s = choose(s, 0);
    expect(s.choice).toMatchObject({ kind: 'placeCores', cardId: shion });
    expect(fails(s, { type: 'choose', player: 'p1', pick: { pay: [s.cards[other]!.cores[0]!] } })).toBe('RESERVE_ONLY');
    s = choose(s, { pay: normalCores(s).slice(0, 1) });
    expect(s.players.p1.field).toContain(shion);
  });

  it('สีจากเบรฟ: สปิริตที่รวมร่างเบรฟสีม่วง นับเป็นสปิริตสีม่วงด้วย (กติกา 04)', () => {
    const s = setup();
    const host = put(s, 'p1', no('แม่ทัพโยวไค คาฉะเนโกะ-อิคุสะ'), 1);
    const def = db.get(s.cards[host]!.cardNo);
    expect(def.colors).not.toContain('purple');
    expect(matchesFilter(s, db, host, { color: 'purple' })).toBe(false);
    brave(s, host, 'ดาบวิญญาณประกายม่วง ไลท์นิ่ง-ชิออน');
    expect(matchesFilter(s, db, host, { color: 'purple' })).toBe(true);
    expect(cardColors(s, db, host)).toEqual(expect.arrayContaining([...def.colors, 'purple']));
  });

  it('ร่างต้นถูกทำลายขณะมีเอฟเฟกต์อื่นรอคิว: ร่างต้นลงแทรชเมื่อเอฟเฟกต์ที่ทำลายจบ = ถามเรื่องเบรฟก่อนเอฟเฟกต์ที่รออยู่ (กติกา 04 ข้อ 2 + 待機状態: เอฟเฟกต์ที่ไม่เกี่ยวไม่ต้องรอ)', () => {
    let s = setup();
    const host = put(s, 'p1', no('แม่ทัพโยวไค คาฉะเนโกะ-อิคุสะ'), 3);
    brave(s, host, 'ดาบวิญญาณประกายม่วง ไลท์นิ่ง-ชิออน');
    const hand = s.players.p1.hand.length;
    // เอฟเฟกต์ที่ทำลายร่างต้น (กำลังทำงาน) + เอฟเฟกต์อื่นที่รอคิวอยู่ (จั่ว 1)
    s.queue.push({ controller: 'p1', sourceId: host, steps: [{ do: 'destroySelf' }], paidWithSoul: false, trashWhenDone: false, started: true });
    s.queue.push({ controller: 'p1', sourceId: host, steps: [{ do: 'draw', count: 1 }], paidWithSoul: false, trashWhenDone: false });
    s = act(s, { type: 'moveCores', player: 'p1', moves: [] });
    expect(s.players.p1.field).not.toContain(host);
    // ถามเรื่องเบรฟก่อน ยังไม่จั่ว
    expect(s.choice).toMatchObject({ kind: 'option', player: 'p1' });
    expect(s.players.p1.hand.length).toBe(hand);
    s = choose(s, 1);
    expect(s.players.p1.trashCards).toContain(host);
    expect(s.players.p1.hand.length).toBe(hand + 1);
  });

  it('อัญเชิญด้วยเอฟเฟกต์ ดึงคอร์จากร่างที่รวมร่างไลท์นิ่ง-ชิออนจนสูญสลาย: เทพยักษ์บาซาระนับคอร์ 3 = ส่ง 3 (Charge ของชิออนให้แค่ร่างต้น) แล้วร่างต้นลงแทรชจึงถามเรื่องเบรฟ · กติกา 03 / 04 + 待機状態', () => {
    for (const keep of [false, true]) {
      let s = setup();
      const host = put(s, 'p1', no('แม่ทัพโยวไค คาฉะเนโกะ-อิคุสะ'), 3); // คอสต์ 5
      const shion = brave(s, host, 'ดาบวิญญาณประกายม่วง ไลท์นิ่ง-ชิออน');
      put(s, 'p2', DARIU, 3);
      put(s, 'p2', DARIU, 3);
      const basara = inHand(s, 'p1', no('เทพยักษ์บาซาระ'));
      s.queue.push({ controller: 'p1', sourceId: basara, steps: [{ do: 'placeCores', cardId: basara }], paidWithSoul: false, trashWhenDone: false });
      s = act(s, { type: 'moveCores', player: 'p1', moves: [] });
      expect(s.choice).toMatchObject({ kind: 'placeCores' });
      // วางคอร์ทั้ง 3 เม็ดของร่างที่รวมร่าง → ร่างนั้นสูญสลายทันที
      s = choose(s, { pay: [...s.cards[host]!.cores] });
      expect(s.players.p1.field).not.toContain(host);
      // เอฟเฟกต์บาซาระ: คอร์บนบาซาระ 3 เม็ด = ส่ง 3 · "1 ตัว" = เป้าเดียว 3 เม็ด (Q28699)
      expect(s.choice).toMatchObject({ kind: 'card', step: { do: 'removeOpponentCores', count: 1, perPick: 3 } });
      s = choose(s, (s.choice as { candidates: string[] }).candidates[0]!);
      // ร่างต้นที่รอลงแทรช = ถามเรื่องเบรฟ
      expect(s.choice).toMatchObject({ kind: 'option', player: 'p1' });
      s = choose(s, keep ? 0 : 1);
      if (keep) s = choose(s, { pay: normalCores(s).slice(0, 1) });
      expect(s.players.p1.field.includes(shion)).toBe(keep);
    }
  });

  it('ดาบชีพอัสนี มิคาซึกิ [รวมร่าง]: จบการต่อสู้ เซ็ทเบิร์สจากในมือ (ไม่รวมนอกมือ) เพื่อฟื้นสภาพ · ไม่ใช้ = ไม่ฟื้นสภาพ', () => {
    const run = (use: boolean) => {
      let s = setup();
      const host = put(s, 'p1', no('แม่ทัพโยวไค คาฉะเนโกะ-อิคุสะ'), 1); // คอสต์ 5
      brave(s, host, 'ดาบชีพอัสนี มิคาซึกิ');
      const inside = inHand(s, 'p1', no('ไยมายากระชากวิญญาณ'));
      const shown = inHand(s, 'p1', no('ไยมายากระชากวิญญาณ'));
      s.shownCards = [shown];
      s = passFlashes(attack(s, host));
      s = act(s, { type: 'noBlock', player: 'p2' });
      s = passFlashes(s);
      expect(s.choice).toMatchObject({ kind: 'option', player: 'p1' });
      if (!use) return { s: choose(s, (s.choice as { options: string[] }).options.length - 1), host, inside, shown };
      s = choose(s, 0);
      // ต้องเลือก 1 ใบ (ไม่มีปุ่มไม่เลือก) และเลือกได้เฉพาะในมือ
      expect(s.choice).toMatchObject({ kind: 'card', candidates: [inside] });
      expect((s.choice as { optional?: boolean }).optional).toBeFalsy();
      return { s: choose(s, inside), host, inside, shown };
    };
    const used = run(true);
    expect(used.s.players.p1.burst).toBe(used.inside);
    expect(used.s.cards[used.host]!.state).toBe('refresh');
    const skipped = run(false);
    expect(skipped.s.players.p1.burst).toBeNull();
    expect(skipped.s.cards[skipped.host]!.state).toBe('exhausted');
  });

  it('ดาบชีพอัสนี มิคาซึกิ (Soul Burst): สปิริตคู่แข่งทั้งหมดสูญเสียเอฟเฟกต์ในเทิร์นนี้', () => {
    let s = setup();
    const mika = inHand(s, 'p2', no('ดาบชีพอัสนี มิคาซึกิ'));
    s.players.p2.hand = s.players.p2.hand.filter((id) => id !== mika);
    s.players.p2.burst = mika;
    const om = put(s, 'p1', no('องเมียววาราชิ'), 1, true);
    const victim = put(s, 'p2', DARIU, 1);
    // p1 ทำลายสปิริตของ p2 ด้วยเอฟเฟกต์
    s.queue.push({ controller: 'p1', sourceId: om, steps: [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }], paidWithSoul: false, trashWhenDone: false });
    s = act(s, { type: 'moveCores', player: 'p1', moves: [] });
    s = choose(s, victim);
    expect(s.choice).toMatchObject({ kind: 'option', player: 'p2' });
    s = choose(s, 0); // เปิด
    expect(s.effectsLost).toEqual([{ player: 'p1', turn: s.turn }]);
    // องเมียววาราชิเสียเอฟเฟกต์: โจมตีได้แล้ว (เอฟเฟกต์ "โจมตีไม่ได้" หายไป)
    expect(effectsNegated(s, db, om)).toBe(true);
    expect(canAttackWith(s, db, om)).toBe(true);
    // หลังเอฟเฟกต์: อัญเชิญมิคาซึกิไม่จ่ายคอสต์
    expect(s.choice?.kind).toBe('placeCores');
  });

  it('ประตูปราสาทแห่งแคว้นบุปผาเหลือง Lv2: เทิร์นคู่แข่ง สปิริตแดงที่ฟื้นสภาพโดยเอฟเฟกต์เมจิคถูกทำลาย · Lv1 ไม่มีผล', () => {
    const run = (gateCores: number) => {
      let s = setup();
      const gate = put(s, 'p2', no('ประตูปราสาทแห่งแคว้นบุปผาเหลือง'), gateCores);
      const red = put(s, 'p1', DARIU, 1, false, 'exhausted');
      const soul = 't5-soul';
      s.cores[soul] = { id: soul, owner: 'p1', isSoul: true };
      s.players.p1.reserve.push(soul);
      const magic = inHand(s, 'p1', no('ไทม์รีวินด์'));
      const cost = payableCost(s, db, 'p1', db.get(no('ไทม์รีวินด์')));
      s = act(s, { type: 'useMagic', player: 'p1', cardId: magic, payment: [soul, ...normalCores(s).slice(0, cost - 1)], timing: 'flash' });
      if (s.choice?.kind === 'card') s = choose(s, red);
      return { s, red, gate };
    };
    const glows = (r: { s: GameState; gate: string }) => r.s.log.some((e) => e.type === 'staticApplied' && e.cardId === r.gate);
    const lv2 = run(2);
    expect(lv2.s.players.p1.field).not.toContain(lv2.red);
    expect(lv2.s.players.p1.trashCards).toContain(lv2.red);
    expect(glows(lv2)).toBe(true);
    const lv1 = run(0);
    expect(lv1.s.players.p1.field).toContain(lv1.red);
    expect(lv1.s.cards[lv1.red]!.state).toBe('refresh');
    expect(glows(lv1)).toBe(false); // Lv1 ไม่มีผล = ไม่เรืองแสง
  });

  it('ฮิเมะสึรุอิจิมอนจิ: ไม่ถูกนับในจำนวนเบรฟของชีรุ → ชีรุมีเบรฟอื่น + ฮิเมะสึรุได้ · สปิริตอื่นมีได้ 1 ใบตามปกติ', () => {
    const SHIZURU = no('เจ้าหญิงดาบศักดิ์สิทธิ์ ชีรุ');
    const other = db.all().find((c) => c.type === 'spirit' && c.cost >= 5 && c.name !== 'เจ้าหญิงดาบศักดิ์สิทธิ์ ชีรุ')!.cardNo;
    let s = setup();
    const shizuru = put(s, 'p1', SHIZURU, 3);
    brave(s, shizuru, 'ดาบภูต มุราซาเมะ');
    const plain = put(s, 'p1', other, 3);
    brave(s, plain, 'ดาบภูต มุราซาเมะ');
    const hime = put(s, 'p1', no('ฮิเมะสึรุอิจิมอนจิ'), 1);
    expect(fails(s, { type: 'brave', player: 'p1', braveId: hime, hostId: plain })).not.toBe('ok');
    const bpBefore = currentBp(s, db, shizuru);
    s = act(s, { type: 'brave', player: 'p1', braveId: hime, hostId: shizuru });
    expect(s.cards[shizuru]!.braves).toHaveLength(2);
    expect(currentBp(s, db, shizuru)).toBe(bpBefore + 3000);
    // ชีรุที่มีแค่ฮิเมะสึรุ: รับเบรฟอื่นเพิ่มได้อีก 1 ใบ
    let t = setup();
    const sz = put(t, 'p1', SHIZURU, 3);
    brave(t, sz, 'ฮิเมะสึรุอิจิมอนจิ');
    const mura = put(t, 'p1', no('ดาบภูต มุราซาเมะ'), 1);
    t = act(t, { type: 'brave', player: 'p1', braveId: mura, hostId: sz });
    expect(t.cards[sz]!.braves).toHaveLength(2);
  });

  it('มุราซาเมะ: [รวมร่าง] Flash ใช้ได้เฉพาะตอนรวมร่าง · อยู่เดี่ยวเป็นสปิริตแล้วโจมตี = ใช้ไม่ได้ (ผู้เล่นรายงาน 86.3.0)', () => {
    const flashOf = (s: GameState, id: string) => {
      let x = s;
      if (x.battle?.flash?.priority === 'p2') x = act(x, { type: 'passFlash', player: 'p2' });
      return activatableAbilities(x, db, 'p1', id).map((a) => a.source);
    };
    // เดี่ยว
    let s = setup();
    const mura = put(s, 'p1', no('ดาบภูต มุราซาเมะ'), 1);
    put(s, 'p2', DARIU, 1);
    put(s, 'p2', DARIU, 1);
    s = attack(s, mura);
    expect(flashOf(s, mura)).toEqual([]);
    // รวมร่าง: ผู้รวมร่างใช้ได้
    let t = setup();
    const host = put(t, 'p1', DARIU, 1);
    brave(t, host, 'ดาบภูต มุราซาเมะ');
    put(t, 'p2', DARIU, 1);
    put(t, 'p2', DARIU, 1);
    t = attack(t, host);
    expect(flashOf(t, host)).toEqual([1]);
  });

  it('ชาร์ล: ใช้เมจิคจากในมือ → ถามวางแสดงนอกมือ · ใช้เมจิคจากนอกมือ → ไม่ทำงาน', () => {
    let s = setup();
    put(s, 'p1', no('เซ็นโงคุฮิเมะ ชาร์ล'), 1);
    const atk = put(s, 'p1', DARIU, 1);
    const magic = inHand(s, 'p1', no('ไทม์รีวินด์'));
    s.shownCards = [magic];
    s = attack(s, atk);
    s = act(s, { type: 'passFlash', player: 'p2' });
    const cost = payableCost(s, db, 'p1', db.get(no('ไทม์รีวินด์')));
    s = act(s, { type: 'useMagic', player: 'p1', cardId: magic, payment: normalCores(s).slice(0, cost), timing: 'flash' });
    expect(s.choice).toBeFalsy();
    expect(s.players.p1.trashCards).toContain(magic);
    // จากในมือ: ถาม
    let t = setup();
    put(t, 'p1', no('เซ็นโงคุฮิเมะ ชาร์ล'), 1);
    const atk2 = put(t, 'p1', DARIU, 1);
    const m2 = inHand(t, 'p1', no('ไทม์รีวินด์'));
    t = attack(t, atk2);
    t = act(t, { type: 'passFlash', player: 'p2' });
    t = act(t, { type: 'useMagic', player: 'p1', cardId: m2, payment: normalCores(t).slice(0, cost), timing: 'flash' });
    expect(t.choice).toMatchObject({ kind: 'option' });
  });

  it('คุอง Lv2: ใช้เมจิคในแอทแท็คสเต็ป → สปิริตคู่แข่ง 1 ตัว BP-10000 ในเทิร์นนี้', () => {
    let s = setup();
    put(s, 'p1', no('เซ็นโงคุฮิเมะ คุอง'), 2);
    const atk = put(s, 'p1', DARIU, 1);
    const target = put(s, 'p2', DARIU, 1);
    const magic = inHand(s, 'p1', no('ไทม์รีวินด์'));
    s = attack(s, atk);
    s = act(s, { type: 'passFlash', player: 'p2' });
    const cost = payableCost(s, db, 'p1', db.get(no('ไทม์รีวินด์')));
    s = act(s, { type: 'useMagic', player: 'p1', cardId: magic, payment: normalCores(s).slice(0, cost), timing: 'flash' });
    expect(s.choice).toMatchObject({ kind: 'card', candidates: [target] });
    s = choose(s, target);
    // BP เหลือ 0 แต่คุองไม่ได้สั่งทำลาย: ยังอยู่บนสนาม
    expect(currentBp(s, db, target)).toBe(0);
    expect(s.players.p2.field).toContain(target);
  });
});

describe('True-Rage + ป้องกันที่ต้องจ่ายก่อน (กติกา 14 Rage Q&A 10)', () => {
  it('ฮิเมะเนโกะ (ป้องกันต้องส่งคอร์ลงแทรช) + True-Rage: ไม่ป้องกันก็ได้ · ไม่มีเงื่อนไขจ่าย = ต้องป้องกัน', () => {
    let s = setup();
    const host = put(s, 'p1', no('แม่ทัพโยวไค คาฉะเนโกะ-อิคุสะ'), 1);
    brave(s, host, 'ฮิเมะเนโกะ');
    put(s, 'p2', DARIU, 1);
    s = passFlashes(attack(s, host));
    s.battle!.mustBlock = true; // ได้รับ True-Rage
    expect(fails(s, { type: 'noBlock', player: 'p2' })).toBe('ok');

    let t = setup();
    const host2 = put(t, 'p1', no('แม่ทัพโยวไค คาฉะเนโกะ-อิคุสะ'), 1);
    put(t, 'p2', DARIU, 1);
    t = passFlashes(attack(t, host2));
    t.battle!.mustBlock = true;
    expect(fails(t, { type: 'noBlock', player: 'p2' })).toBe('MUST_BLOCK');
  });
});
