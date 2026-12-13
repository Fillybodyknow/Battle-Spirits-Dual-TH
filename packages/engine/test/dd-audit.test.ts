// ตรวจสคริปต์การ์ดภาค Double Drive เทียบข้อความการ์ด (docs/plans/double-drive-audit) · 2026-12-14
// "สามารถ X เพื่อ Y" = ทำ X ไม่สำเร็จ (เป้าไม่รับผลเอฟเฟกต์ของคู่แข่ง) → Y ไม่เกิด
import { describe, expect, it } from 'vitest';
import { loadAllCards } from '@bs/cards';
import { applyAction, createGame, type Action, type GameState, type PlayerId } from '../src';

const db = loadAllCards();
const no = (name: string) => db.all().find((c) => c.name === name)!.cardNo;
const DARIU = no('มุฉะดาริว'); // สีแดง คอสต์ 1 BP 3000 ไม่มีเอฟเฟกต์
const NEXUS = no('ทวีปแห่งหุบผาหินแหลมคม');

function setup(): GameState {
  const deck = Array<string>(40).fill(DARIU);
  return createGame({ db, decks: { p1: deck, p2: deck }, seed: 1, firstPlayer: 'p1', shuffleDecks: false, config: { initialReserve: 12, firstPlayerSkipsAttackStep: false } }).state;
}
let seq = 0;
function put(s: GameState, player: PlayerId, cardNo: string, cores: number): string {
  const id = `tdd-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const coreId = `tdd-core-${++seq}`;
    s.cores[coreId] = { id: coreId, owner: player, isSoul: false };
    return coreId;
  });
  s.cards[id] = { id, cardNo, owner: player, state: 'refresh', cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[player].field.push(id);
  return id;
}
function act(s: GameState, action: Action): GameState {
  const r = applyAction(s, action, db);
  if (!r.ok) throw new Error(`${action.type}: ${r.error.code} ${r.error.message}`);
  let next = r.state;
  while (next.choice?.kind === 'order') next = act(next, { type: 'choose', player: next.choice.player, pick: 0 });
  return next;
}
/** ตอบทุกคำถาม: ตัวเลือกที่ขึ้นต้นด้วย opt ก่อน (ไม่มี = "ไม่…") · เลือกการ์ดใบแรก */
function resolve(s: GameState, opt: string): GameState {
  for (let i = 0; i < 20 && s.choice && !s.winner; i++) {
    const c = s.choice;
    if (c.kind === 'option') {
      const k = c.options.findIndex((o) => o.startsWith(opt));
      s = act(s, { type: 'choose', player: c.player, pick: k >= 0 ? k : Math.max(0, c.options.findIndex((o) => o.startsWith('ไม่'))) });
    } else if (c.kind === 'card') s = act(s, { type: 'choose', player: c.player, pick: c.optional ? null : c.candidates[0]! });
    else if (c.kind === 'multiCard') s = act(s, { type: 'choose', player: c.player, pick: { cards: c.candidates.slice(0, c.count) } });
    else break;
  }
  return s;
}
const attack = (s: GameState, atk: string) => act(act(s, { type: 'endMain', player: 'p1' }), { type: 'declareAttack', player: 'p1', attackerId: atk });
/** สปิริตของคู่แข่งที่ไม่รับผลเอฟเฟกต์ของคู่แข่งในเทิร์นนี้ */
const immune = (s: GameState, id: string) => {
  s.turnImmune = [...(s.turnImmune ?? []), { cardId: id, turn: s.turn }];
};

describe('ภาค Double Drive: "สามารถ X เพื่อ Y" ทำ X ไม่ได้ = ไม่ได้ Y', () => {
  it('สัตว์ทะเลดาว ซี-เซอร์เพนดาร์: ทำลายไม่ได้ = ไม่กลับขึ้นมือ', () => {
    let s = setup();
    const a = put(s, 'p1', no('สัตว์ทะเลดาว ซี-เซอร์เพนดาร์'), 1);
    immune(s, put(s, 'p2', DARIU, 1));
    s = resolve(attack(s, a), 'ทำลาย');
    expect(s.players.p1.field).toContain(a);
  });

  it('ทหารปีจอลำดับที่หนึ่ง ทวินเฮด-คอลลี่: ทำลายไม่ได้ = ไม่ได้คอร์จากวอยด์', () => {
    let s = setup();
    const a = put(s, 'p1', no('ทหารปีจอลำดับที่หนึ่ง ทวินเฮด-คอลลี่'), 1);
    const foe = put(s, 'p2', db.all().find((c) => c.type === 'spirit' && c.cost === 2 && c.abilities.length === 0)!.cardNo, 1);
    immune(s, foe);
    s = resolve(attack(s, a), 'ทำลาย');
    expect(s.players.p2.field).toContain(foe);
    expect(s.cards[a]!.cores).toHaveLength(1);
  });

  it('[ชุดนักเรียน] เอมะ-จีน: นำเน็กซัสคู่แข่งใต้เด็คไม่ได้ = ไม่ฟื้นสภาพ', () => {
    let s = setup();
    const nx = put(s, 'p2', NEXUS, 0);
    immune(s, nx);
    const e = db.all().find((c) => c.name === '[ชุดนักเรียน] เอมะ-จีน')!;
    const id = `tdd-card-${++seq}`;
    s.cards[id] = { id, cardNo: e.cardNo, owner: 'p1', state: 'exhausted', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s.players.p1.hand.push(id);
    const pay = s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul);
    s = act(s, { type: 'summon', player: 'p1', cardId: id, payment: pay.slice(0, e.cost), placement: pay.slice(e.cost, e.cost + 1) } as never);
    s.cards[id]!.state = 'exhausted';
    s = resolve(s, 'นำเน็กซัส');
    expect(s.players.p2.field).toContain(nx);
    expect(s.cards[id]!.state).toBe('exhausted');
  });
});

// BS37 (ชุด BS28)
const KABUTO = no('อสูรเกราะกระดอง คาบุโตะกาเมะ'); // เบรฟ ไม่มีเอฟเฟกต์ Lv1 1 คอร์
function braveOn(s: GameState, host: string): string {
  const id = `tdd-card-${++seq}`;
  s.cards[id] = { id, cardNo: KABUTO, owner: s.cards[host]!.owner, state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
  s.cards[host]!.braves.push(id);
  return id;
}

describe('ภาค Double Drive: BS37', () => {
  it('สมิงลำดับที่เจ็ด โกลเด้น-แอคเซล-ไทเกอร์ [รวมร่าง]: ทำลายไม่ได้ = ไม่ฟื้นสภาพ', () => {
    let s = setup();
    const a = put(s, 'p1', no('สมิงลำดับที่เจ็ด โกลเด้น-แอคเซล-ไทเกอร์'), 3);
    braveOn(s, a);
    immune(s, put(s, 'p2', DARIU, 1));
    s = resolve(attack(s, a), 'ทำลาย');
    expect(s.cards[a]!.state).toBe('exhausted');
  });

  it('ราชามังกรสิงห์มรณะ ริชาร์ดที่ 1: ไม่มีคอร์บนสปิริต/รีเสิร์ฟคู่แข่งให้นำไปแทรช = ไม่คงอยู่', () => {
    let s = setup();
    const r = put(s, 'p1', no('ราชามังกรสิงห์มรณะ ริชาร์ดที่ 1'), 1);
    const src = put(s, 'p2', NEXUS, 0);
    s.players.p2.trashCores.push(...s.players.p2.reserve.splice(0));
    s.turnPlayer = 'p1';
    s.phase = 'main';
    s.queue = [{ controller: 'p2', sourceId: src, steps: [{ do: 'destroyChosenOpponent', filter: { types: ['spirit'] } }], paidWithSoul: false, trashWhenDone: false }];
    s = resolve(act(s, { type: 'endMain', player: 'p1' }), 'นำคอร์');
    expect(s.players.p1.field).not.toContain(r);
    expect(s.players.p1.trashCards).toContain(r);
  });

  it('นักรบสมิงจักรกลลำดับที่หก บล็อกเคด-ไทเกอร์: เบรฟรูปแบบสปิริตของคู่แข่งโจมตี = ฟื้นสภาพได้', () => {
    let s = setup();
    const b = put(s, 'p1', no('นักรบสมิงจักรกลลำดับที่หก บล็อกเคด-ไทเกอร์'), 1);
    s.cards[b]!.state = 'exhausted';
    const kb = put(s, 'p2', KABUTO, 1);
    s.turnPlayer = 'p2';
    s.phase = 'main';
    s = act(act(s, { type: 'endMain', player: 'p2' }), { type: 'declareAttack', player: 'p2', attackerId: kb });
    s = resolve(s, 'ฟื้นสภาพ');
    expect(s.cards[b]!.state).toBe('refresh');
  });
});

describe('ภาค Double Drive: BSC28', () => {
  it('[ชุดนักเรียน] ฟงนีน่า Lv2: เลือกไม่อัญเชิญ [ไพรเวทแวร์] = ไม่ฟื้นสภาพ', () => {
    let s = setup();
    const f = put(s, 'p1', no('[ชุดนักเรียน] ฟงนีน่า'), 3);
    const pw = db.all().find((c) => c.type === 'spirit' && c.family.includes('ไพรเวทแวร์') && c.cost <= 4)!;
    const id = `tdd-card-${++seq}`;
    s.cards[id] = { id, cardNo: pw.cardNo, owner: 'p1', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s.players.p1.hand.push(id);
    s = resolve(attack(s, f), 'อัญเชิญ');
    expect(s.players.p1.hand).toContain(id);
    expect(s.cards[f]!.state).toBe('exhausted');
  });
});

describe('ภาค Double Drive: ตัดสินโดยเจ้าของโปรเจกต์ (86.8.13)', () => {
  it('เคานต์เปลือกแข็ง เมทาริเฟล U Trigger: ระบุสปิริตที่เสื่อมสภาพอยู่แล้วได้ = ล็อกการฟื้นสภาพ', () => {
    let s = setup();
    const m = put(s, 'p1', no('เคานต์เปลือกแข็ง เมทาริเฟล'), 3);
    const a = put(s, 'p2', DARIU, 1);
    const b = put(s, 'p2', DARIU, 1);
    s.cards[a]!.state = 'exhausted';
    s.cards[b]!.state = 'exhausted';
    s = resolve(attack(s, m), 'ไม่');
    expect(s.refreshLocks ?? []).toEqual(expect.arrayContaining([a, b]));
  });

  it('เทพมารสายฟ้า: "ทำลายทั้งหมดที่มี Shield/Ultra Shield" นับ Shield ธรรมดาที่ได้รับจากการ์ดอื่นด้วย', () => {
    let s = setup();
    put(s, 'p1', no('สถานที่ศักดิ์สิทธิ์ต้องห้าม'), 0);
    const big = db.all().find((c) => c.type === 'spirit' && c.cost >= 8 && c.abilities.length === 0)!;
    const shielded = put(s, 'p1', big.cardNo, 1);
    const plain = put(s, 'p2', DARIU, 1);
    const id = `tdd-card-${++seq}`;
    const t = db.all().find((c) => c.name === 'เทพมารสายฟ้า')!;
    s.cards[id] = { id, cardNo: t.cardNo, owner: 'p1', state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    s.players.p1.hand.push(id);
    const pay = s.players.p1.reserve.filter((c) => !s.cores[c]!.isSoul);
    // จ่ายเท่าคอสต์หลังลดคอสต์ (เจ็มบนสนาม)
    const r = [t.cost, 4, 3, 2, 1, 0].map((n) => applyAction(s, { type: 'summon', player: 'p1', cardId: id, payment: pay.slice(0, n), placement: [] } as never, db)).find((x) => x.ok)!;
    s = r.ok ? r.state : s;
    s = resolve(s, 'ทำลายสปิริต/อัลติเมททั้งหมด');
    expect(s.players.p1.field).not.toContain(shielded);
    expect(s.players.p2.field).toContain(plain);
  });
});
