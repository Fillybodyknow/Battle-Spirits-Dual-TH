import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import { applyAction, baseCost, createGame, payableCost, type Action, type GameState, type PlayerId } from '../src';

/** รายงานผู้เล่นใน Forum 2026-12-21 (86.13.3) */
const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const DARIU = no('มุฉะดาริว');
let seq = 0;
const setup = () => createGame({ db, decks: { p1: Array<string>(40).fill(DARIU), p2: Array<string>(40).fill(DARIU) }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 12, firstPlayerSkipsAttackStep: false } }).state;
function put(s: GameState, owner: PlayerId, name: string, n: number, soul = false): string {
  const id = `f21-${++seq}`;
  const cores = Array.from({ length: n }, (_, i) => {
    const c = `f21-core-${++seq}`;
    s.cores[c] = { id: c, owner, isSoul: soul && i === 0 };
    return c;
  });
  s.cards[id] = { id, cardNo: no(name), owner, state: 'refresh', cores, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[owner].field.push(id);
  return id;
}
/** เบรฟที่รวมร่างอยู่กับ host (ไม่อยู่ใน field) */
function brave(s: GameState, host: string, name: string): string {
  const owner = s.cards[host]!.owner;
  const id = `f21-${++seq}`;
  s.cards[id] = { id, cardNo: no(name), owner, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.cards[host]!.braves.push(id);
  return id;
}
function act(s: GameState, a: Action): GameState {
  const r = applyAction(s, a, db);
  if (!r.ok) throw new Error(`${a.type}: ${r.error.message}`);
  return r.state;
}
const where = (s: GameState, id: string) => {
  const p = s.players[s.cards[id]!.owner];
  return p.hand.includes(id) ? 'hand' : p.field.includes(id) ? 'field' : p.trashCards.includes(id) ? 'trash' : 'other';
};
const optionIndex = (s: GameState, re: RegExp) => (s.choice as { options: string[] }).options.findIndex((o) => re.test(o));

describe('เบรฟของร่างต้นที่ "เมื่อถูกทำลาย: นำสปิริตนี้กลับขึ้นมือ" (Q27523 / Q31071: เลือกเรื่องเบรฟตอนร่างต้นย้ายจริง)', () => {
  /**
   * บรัม-ซันด์ Soul Drive ทำลายสปิริตคู่แข่งทั้งหมด: ดร็อปล็อป (+ แกครักซ์) และมุฉะดาริว (+ ซิเรียส)
   * ซิเรียสเลือกคงอยู่ = ถามวางคอร์ · เดิม: แยกเบรฟของทุกร่างที่รอไปพร้อมกัน → แกครักซ์ถูกถามก่อนดร็อปล็อปกลับขึ้นมือ = ตามลงแทรช
   */
  it('เบรฟอีกใบเลือกคงอยู่ (ถามวางคอร์) แล้ว: แกครักซ์ยังตามดร็อปล็อปขึ้นมือได้', () => {
    let s = setup();
    const bram = put(s, 'p1', 'สี่ขุนมารแห่งเพลิงนรก บรัม-ซันด์', 6, true);
    const rabbit = put(s, 'p2', 'สัตว์กระโดดลำดับที่สอง ดร็อปล็อป', 2);
    const gacrux = brave(s, rabbit, 'หอกอัศวินดวงดาว แกครักซ์');
    const other = put(s, 'p2', 'มุฉะดาริว', 1);
    const sirius = brave(s, other, 'หอกอสูรดารา ซิเรียส');
    s = act(s, { type: 'endMain', player: 'p1' });
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: bram });
    while (s.choice && s.choice.kind !== 'option') s = act(s, { type: 'choose', player: s.choice.player, pick: 0 });
    s = act(s, { type: 'choose', player: 'p1', pick: optionIndex(s, /^Soul Drive/) });
    const asked: string[] = [];
    for (let i = 0; i < 10 && s.choice; i++) {
      const c = s.choice;
      if (c.kind === 'placeCores') {
        asked.push('placeCores');
        s = act(s, { type: 'choose', player: c.player, pick: { pay: s.players.p2.reserve.slice(0, 1) } });
        continue;
      }
      if (c.kind !== 'option') { s = act(s, { type: 'choose', player: c.player, pick: 0 }); continue; }
      const prompt = c.prompt;
      if (/ซิเรียส/.test(prompt)) {
        asked.push('sirius');
        s = act(s, { type: 'choose', player: c.player, pick: optionIndex(s, /อยู่บนสนามต่อ/) });
      } else if (/แกครักซ์/.test(prompt)) {
        asked.push('gacrux');
        // ร่างต้นกลับขึ้นมือแล้ว = ตัวเลือก "ไม่คงอยู่" คือกลับขึ้นมือตามร่างต้น
        s = act(s, { type: 'choose', player: c.player, pick: optionIndex(s, /กลับขึ้นมือ/) });
      } else {
        asked.push('rabbit');
        s = act(s, { type: 'choose', player: c.player, pick: optionIndex(s, /คอร์ปกติ.*กลับขึ้นมือ/) });
      }
    }
    // แกครักซ์ถูกถามหลังดร็อปล็อปเลือกกลับขึ้นมือ
    expect(asked.indexOf('gacrux')).toBeGreaterThan(asked.indexOf('rabbit'));
    expect(where(s, rabbit)).toBe('hand');
    expect(where(s, gacrux)).toBe('hand');
    expect(where(s, sirius)).toBe('field');
  });
});

/** การ์ดในมือ */
function hand(s: GameState, owner: PlayerId, name: string): string {
  const id = `f21-${++seq}`;
  s.cards[id] = { id, cardNo: no(name), owner, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[owner].hand.push(id);
  return id;
}

describe('คาเมเลโอปุส: เจ็มแดง +2 ตอนอัญเชิญคอสต์ 7 ขึ้นไป ถือว่าเป็นสีขาวด้วย (Q30324)', () => {
  const cost = (s: GameState, cardNo: string) => {
    const id = `f21-${++seq}`;
    s.cards[id] = { id, cardNo, owner: 'p1', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s.players.p1.hand.push(id);
    return payableCost(s, db, 'p1', db.get(cardNo), baseCost(s, db, id));
  };
  const pick = (test: (r: Partial<Record<string, number>>) => boolean) =>
    db.all().find((c) => c.type === 'spirit' && c.cost >= 7 && c.abilities.length === 0 && test(c.reduction as Partial<Record<string, number>>)) ??
    db.all().find((c) => c.type === 'spirit' && c.cost >= 7 && !c.abilities.some((a) => /cost|reduc/i.test(a.kind)) && test(c.reduction as Partial<Record<string, number>>))!;
  it('ลดช่องขาวได้ 3 · ช่องแดงได้ 3 · ช่องสีอื่นไม่ได้', () => {
    const s = setup();
    put(s, 'p1', 'คาเมเลโอปุส', 1);
    const white = pick((r) => (r.white ?? 0) >= 3 && !r.red);
    const red = pick((r) => (r.red ?? 0) >= 3 && !r.white);
    const green = pick((r) => (r.green ?? 0) >= 3 && !r.white && !r.red);
    expect(cost(s, white.cardNo)).toBe(white.cost - 3);
    expect(cost(s, red.cardNo)).toBe(red.cost - 3);
    expect(cost(s, green.cardNo)).toBe(green.cost);
  });
});

describe('เดลฟินิวต์: Accel หลายใบ เจ้าของเทิร์นเลือกลำดับ (Q6163)', () => {
  const start = () => {
    let s = setup();
    s.players.p1.reserve.push(...s.players.p2.reserve.splice(0));
    for (const c of s.players.p1.reserve) s.cores[c]!.owner = 'p1';
    const radia = put(s, 'p2', 'มุฉะดาริว', 1);
    const d = hand(s, 'p1', 'มังกรต้นกำเนิดแห่งสีเหลือง เดลฟินิวต์');
    const valin = hand(s, 'p1', 'ราชาวานรลำดับที่เจ็ด วาลิน');
    const chiffon = hand(s, 'p1', 'เทพภูตอาหารเลิศรส เอแคลร์-ชิฟฟอน');
    const cost = payableCost(s, db, 'p1', db.get(s.cards[d]!.cardNo));
    const r = [...s.players.p1.reserve];
    s = act(s, { type: 'summon', player: 'p1', cardId: d, payment: r.slice(0, cost), placement: r.slice(cost, cost + 1) });
    s = act(s, { type: 'choose', player: 'p1', pick: { cards: [valin, chiffon] } });
    s = act(s, { type: 'choose', player: 'p1', pick: optionIndex(s, /ใช้ Accel/) });
    return { s, foe: radia, valin, chiffon };
  };
  it('วางวาลินก่อนชิฟฟอน แต่เลือกให้ชิฟฟอนทำงานก่อนได้: ทำลายแล้วจั่ว จากนั้นวาลินค่อยทำงาน', () => {
    const { s: s0, foe, valin, chiffon } = start();
    let s = s0;
    const c = s.choice as { kind: string; player: string; effects: { sourceId: string }[] };
    expect(c.kind).toBe('order');
    expect(c.player).toBe('p1');
    expect(c.effects.map((e) => e.sourceId)).toEqual([valin, chiffon]);
    const n = s.players.p1.hand.length;
    s = act(s, { type: 'choose', player: 'p1', pick: { order: ['1', '0'] } });
    expect(where(s, foe)).toBe('trash');
    expect(s.players.p1.hand.length).toBe(n + 1);
    // วาลินทำงานต่อ (ถามการ์ดนอกมือที่จะนำขึ้นมือ) โดยไม่ถามลำดับซ้ำ
    expect(s.choice?.kind).toBe('card');
    expect(s.choice?.sourceId).toBe(valin);
    expect(s.log.filter((l) => l.type === 'accelUsed').map((l) => (l as { cardId: string }).cardId)).toEqual([chiffon, valin]);
  });
});

describe('เอแคลร์-ชิฟฟอน: สปิริตที่คงอยู่ด้วยเรเดียยังนับว่า "ถูกทำลาย" = จั่ว (Q244 · Q6108)', () => {
  it('ทำลายเรเดียที่คงอยู่ = เจ้าของชิฟฟอนยังจั่ว 1', () => {
    let s = setup();
    const radia = put(s, 'p2', 'สาวกลำดับที่หนึ่ง เรเดีย', 1);
    const sc = s.players.p2.reserve.find((c) => s.cores[c]!.isSoul)!;
    s.players.p2.reserve = s.players.p2.reserve.filter((c) => c !== sc);
    s.players.p2.life.unshift(sc);
    const chiffon = hand(s, 'p1', 'เทพภูตอาหารเลิศรส เอแคลร์-ชิฟฟอน');
    s = act(s, { type: 'endMain', player: 'p1' });
    const atk = put(s, 'p1', 'มุฉะดาริว', 1);
    s = act(s, { type: 'declareAttack', player: 'p1', attackerId: atk });
    while (s.battle?.flash && s.battle.flash.priority !== 'p1' && !s.choice) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
    const n = s.players.p1.hand.length;
    s = act(s, { type: 'accel', player: 'p1', cardId: chiffon, payment: s.players.p1.reserve.slice(0, 8) });
    s = act(s, { type: 'choose', player: 'p2', pick: optionIndex(s, /คงอยู่/) });
    expect(where(s, radia)).toBe('field');
    expect(s.cards[radia]!.state).toBe('exhausted');
    // ชิฟฟอนไปนอกมือ (ยังอยู่ใน hand ของ state) + จั่ว 1
    expect(s.players.p1.hand.length).toBe(n + 1);
  });
});

/** ตอบคำถามไปเรื่อย ๆ: ตัวเลือกที่ตรง opts ก่อน · การ์ด/คอร์ที่อยู่ใน picks ก่อน */
function play(s: GameState, opts: RegExp[], picks: string[] = [], coresFrom?: string, stop?: (s: GameState) => boolean): GameState {
  for (let i = 0; i < 40 && s.choice && !stop?.(s); i++) {
    const c = s.choice;
    if (c.kind === 'option') {
      const k = c.options.findIndex((o) => opts.some((r) => r.test(o)));
      s = act(s, { type: 'choose', player: c.player, pick: k >= 0 ? k : c.options.length - 1 });
    } else if (c.kind === 'placeCores') {
      const pay = coresFrom ? [...s.cards[coresFrom]!.cores] : s.players[c.player].reserve.slice(0, 2);
      s = act(s, { type: 'choose', player: c.player, pick: { pay } });
    } else if (c.kind === 'card') s = act(s, { type: 'choose', player: c.player, pick: c.candidates.find((x) => picks.includes(x)) ?? c.candidates[0]! });
    else throw new Error(`choice ${c.kind}`);
  }
  return s;
}
const passAll = (s: GameState) => {
  while (s.battle?.flash && !s.choice) s = act(s, { type: 'passFlash', player: s.battle.flash.priority });
  return s;
};
const inHand = (s: GameState, name: string) => {
  const id = put(s, 'p1', name, 0);
  s.players.p1.field = s.players.p1.field.filter((x) => x !== id);
  s.players.p1.hand.push(id);
  return id;
};

describe('แพนเจีย: เน็กซัสที่ถือว่าเป็นสปิริต [สิบมงกุฎ] โจมตี = "เมื่อสปิริตของเราโจมตี" ทำงาน', () => {
  it('เทอร์โบเร็กซ์ Lv2 ส่งสปิริตคู่แข่งไปบนสุดเด็ค', () => {
    let s = setup();
    put(s, 'p1', 'มังกรต้นกำเนิดแห่งสีฟ้า แพนเจีย', 2);
    const nx = put(s, 'p1', 'No.32 ไอส์แลนด์รูท', 1);
    put(s, 'p1', 'ไดโนเสาร์จักรกลลำดับที่แปด เทอร์โบเร็กซ์', 3);
    const foe = put(s, 'p2', 'มุฉะดาริว', 1);
    s = act(s, { type: 'endMain', player: 'p1' });
    s = play(act(s, { type: 'declareAttack', player: 'p1', attackerId: nx }), [], [foe]);
    expect(s.players.p2.field).not.toContain(foe);
    expect(s.players.p2.deck[0]).toBe(foe);
  });
});

describe('แพนเจีย: เน็กซัสที่ถือว่าเป็นสปิริตระหว่างแอทแท็คสเต็ป (Q5973 / Q28703)', () => {
  const start = () => {
    let s = setup();
    const pan = put(s, 'p1', 'มังกรต้นกำเนิดแห่งสีฟ้า แพนเจีย', 2);
    const nx = put(s, 'p1', 'No.32 ไอส์แลนด์รูท', 1);
    s = act(s, { type: 'endMain', player: 'p1' });
    return { s, pan, nx };
  };
  /** เอฟเฟกต์ของ p2: ส่งคอร์ของการ์ดคู่แข่ง 1 ใบ */
  const strip = (s0: GameState, target: string) => {
    const s = structuredClone(s0);
    const src = put(s, 'p2', 'มุฉะดาริว', 1);
    s.queue.push({ controller: 'p2', sourceId: src, steps: [{ do: 'removeOpponentCores', count: 1, filter: {} }], paidWithSoul: false, trashWhenDone: false });
    const r = act(s, { type: 'passFlash', player: s.battle!.flash!.priority });
    return play(r, [], [target]);
  };
  it('คอร์หมด = สูญสลายลงแทรช (ไม่กลับเป็นเน็กซัส)', () => {
    const { s: s0, nx } = start();
    const s = strip(act(s0, { type: 'declareAttack', player: 'p1', attackerId: nx }), nx);
    expect(where(s, nx)).toBe('trash');
  });
  it('แพนเจียตกเป็น Lv1 ระหว่างเน็กซัสโจมตี = เน็กซัสกลับเป็นเน็กซัส ไม่มีผู้โจมตี ไลฟ์ไม่ลด', () => {
    const { s: s0, pan, nx } = start();
    let s = strip(act(s0, { type: 'declareAttack', player: 'p1', attackerId: nx }), pan);
    expect(s.cards[pan]!.cores).toHaveLength(1);
    const life = s.players.p2.life.length;
    for (let i = 0; i < 10 && s.battle; i++) s = s.battle.flash ? act(s, { type: 'passFlash', player: s.battle.flash.priority }) : act(s, { type: 'noBlock', player: 'p2' });
    expect(s.battle).toBeNull();
    expect(where(s, nx)).toBe('field');
    expect(s.players.p2.life.length).toBe(life);
  });
});

describe('ธงโจรสลัดมังกรสามหัว: Summon Bolt ตอนถูกทำลายจากการเทียบ BP (Q22594–22596, Q4826)', () => {
  const battle = (flag: boolean) => {
    let s = setup();
    if (flag) put(s, 'p1', 'ธงโจรสลัดมังกรสามหัว', 0);
    const harvey = put(s, 'p1', 'พลปืนใหญ่โจรสลัด ฮาร์วีย์', 2);
    const duran = inHand(s, 'เทพยักษ์จ้าวสมุทร ดูแรน-คิด');
    const foe = put(s, 'p2', 'มุฉะดาริว', 1);
    s.cards[foe]!.turnBp = 20000;
    s = act(s, { type: 'endMain', player: 'p1' });
    s = passAll(act(s, { type: 'declareAttack', player: 'p1', attackerId: harvey }));
    s = passAll(act(s, { type: 'declareBlock', player: 'p2', blockerId: foe }));
    return { s, harvey, duran };
  };
  it('ถามขณะยังรอลงแทรช (ไม่ถามทำลายตัวเองซ้ำ) · ดึงคอร์ทั้งหมดของตัวนั้นไปวาง = ดูแรน-คิดนำกลับขึ้นมือได้', () => {
    const { s: s0, harvey, duran } = battle(true);
    expect(s0.depleting).toContain(harvey);
    expect(s0.choice?.kind === 'option' && s0.choice.options.filter((o) => /Summon Bolt/.test(o))).toHaveLength(1);
    const s = play(s0, [/Summon Bolt/], [], harvey);
    expect(s.players.p1.field).toContain(duran);
    expect(where(s, harvey)).toBe('hand');
  });
  it('ใช้คอร์จากรีเสิร์ฟ (ตัวที่ถูกทำลายยังรออยู่) = ยังไม่อยู่ในแทรช ดูแรน-คิดนำกลับไม่ได้', () => {
    const { s: s0, harvey, duran } = battle(true);
    const s = play(s0, [/Summon Bolt/]);
    expect(s.players.p1.field).toContain(duran);
    expect(where(s, harvey)).toBe('trash');
  });
  it('ไม่มีธง: แพ้การเทียบ BP แล้ว Summon Bolt ไม่ทำงาน', () => {
    const { s, harvey, duran } = battle(false);
    expect(s.choice).toBeNull();
    expect(where(s, harvey)).toBe('trash');
    expect(where(s, duran)).toBe('hand');
  });
  it('Summon Bolt ปกติ (ทำลายตัวเอง): ดึงคอร์ทั้งหมดไปวาง = นำกลับขึ้นมือได้', () => {
    let s = setup();
    const harvey = put(s, 'p1', 'พลปืนใหญ่โจรสลัด ฮาร์วีย์', 2);
    const duran = inHand(s, 'เทพยักษ์จ้าวสมุทร ดูแรน-คิด');
    s = act(s, { type: 'endMain', player: 'p1' });
    s = passAll(act(s, { type: 'declareAttack', player: 'p1', attackerId: harvey }));
    s = play(passAll(act(s, { type: 'noBlock', player: 'p2' })), [/Summon Bolt/], [], harvey);
    expect(s.players.p1.field).toContain(duran);
    expect(where(s, harvey)).toBe('hand');
  });
});
