/**
 * บทเรียนพื้นฐาน (Tutorial): จัดสถานการณ์บนกระดานจริงด้วย engine แล้วให้ผู้เล่นทำตามทีละขั้น
 * การ์ดใช้ Starter Deck 01 (สีแดง) · ผู้เล่น = p1 (ล่าง) · คู่แข่ง = p2 ทำตามบอทของบท
 *
 * ขั้นหนึ่ง (TutorialStep):
 *  - focus = จุดที่ส่องไฟ (selector) และกดได้ · allow = สิ่งที่เปิดตามมา (เมนูการ์ด / แผงยืนยัน) ส่องไฟและกดได้เมื่อปรากฏ
 *  - expect = รอ action นี้ (กดผิดขั้นตอน = ไม่เกิดอะไร) · ไม่มี expect / until = แตะที่ไหนก็ได้เพื่อไปต่อ
 *  - text = สั้นที่สุด (1–2 บรรทัด) ใส่สัญลักษณ์ได้ (Rich.tsx) · วิธีกดไม่ต้องเขียน: คอร์นำทางชี้ + บอกเองทีละจุด (TutorialOverlay TAPS)
 *  - scene = ภาพเคลื่อนไหวแทนคำอธิบาย (Scenes.tsx) · labels = ชื่อติดบนจุดที่ส่องไฟ ตามลำดับ focus
 *  - until = รอจน state เป็นแบบนี้ (และแอนิเมชันเล่นจบ) แล้วไปขั้นถัดไปเอง
 */
import { applyAction, createGame, type Action, type GameConfig, type GameState, type PlayerId } from '@bs/engine';
import { db, useGame } from '../store';
import { t } from '../i18n';
import type { Scene } from './Scenes';

export type Ids = Record<string, string>;

export interface TutorialStep {
  text: string | ((s: GameState, ids: Ids) => string);
  /** ฟังก์ชัน: ไฟล์นี้ถูกโหลดก่อน db พร้อม (import วนกับ store) ห้ามเรียก card() ตอนโหลด */
  scene?: () => Scene;
  labels?: string[];
  /** การ์ดที่มีหลายคำสั่งในเมนู: ต้องเลือกอันที่มีคำนี้ (อันอื่นกดไม่ได้ · คำนี้เหมือนกันทั้งสองภาษา) */
  menu?: 'Main' | 'Flash' | 'Burst';
  focus?: (ids: Ids) => string[];
  allow?: (ids: Ids) => string[];
  expect?: (a: Action, ids: Ids) => boolean;
  until?: (s: GameState, ids: Ids) => boolean;
  /** ให้หน้ากดจั่ว (Draw Step) แสดงในขั้นนี้ (ขั้นอื่นซ่อนไว้ ไม่บังคำอธิบาย) */
  draw?: boolean;
  /** เล่นอิสระ: ทำ action ของฝั่งเราได้ทุกอย่าง ไม่มีจอมืด กล่องข้อความย่อไว้ด้านบน (ใช้คู่กับ until) */
  free?: boolean;
}

export interface Lesson {
  id: string;
  title: string;
  sub: string;
  setup(): { state: GameState; ids: Ids };
  steps: TutorialStep[];
  /** สรุปตอนจบบท (สั้น ๆ 2–3 ข้อ) */
  recap?: string[];
  /** ภาพการ์ดของบทในหน้ารายการ */
  art?: string;
  /** คู่แข่งตัดสินใจ (คืน null = ใช้บอทพื้นฐาน smartBot: จั่ว · โจมตี · ป้องกันเมื่อ BP สูงกว่า · ผ่าน Flash) */
  bot?(s: GameState, ids: Ids): Action | null;
  /** บอทพื้นฐานอัญเชิญสปิริตใน Main Step ด้วย */
  botSummons?: boolean;
  /** ด่านที่ต้องชนะ: false ตอนจบ = ไม่ผ่าน ให้ลองใหม่ */
  passed?(s: GameState): boolean;
}

export const card = (name: string): string => {
  const c = db.all().find((x) => x.name === name);
  if (!c) throw new Error(`บทเรียน: ไม่พบการ์ด ${name}`);
  return c.cardNo;
};

// การ์ดจาก Starter Deck 01 ที่ไม่มีเอฟเฟกต์ซับซ้อน (ไม่มี Flash ไม่ถามอะไรระหว่างบทเรียน)
const DARIU = () => card('มุฉะดาริว'); // คอสต์ 1 · ลดคอสต์แดง 1 · Lv1 1 ดวง 3000 / Lv2 3 ดวง 6000 · ไม่มีเอฟเฟกต์
const JINRAI = () => card('จินไรดราก้อน'); // คอสต์ 3 · ลดคอสต์แดง 2
const HIEN = () => card('ฮิเอ็นดราก้อน');
const HAGANE = () => card('ฮากาเนะวูม');
const SOUL = () => card('โซลดรอว์'); // เมจิค [Main] จั่ว 2 · [Flash] BP+4000
const KABU = () => card('คาบุริว ดรอว์'); // เมจิค [Main] จั่ว 2 · [Flash] BP+2000
const NEXUS = () => card('หุบเหวร้อยปราชญ์'); // เน็กซัส: Draw Step จั่วเพิ่ม
const WALL = () => card('เบิร์สวอลล์'); // เบิร์ส: หลังเสียไลฟ์ ได้ไลฟ์คืน + [Flash] จบ Attack Step

/** เกมตั้งต้น: p1 เริ่มก่อน · เด็คไม่สับ (ใบบนสุด = ต้นรายการ) · ที่เหลือเป็นมุฉะดาริว */
export function game(p1Top: string[], config: Partial<GameConfig> = {}): GameState {
  const pad = (top: string[]) => [...top, ...Array<string>(40 - top.length).fill(DARIU())];
  return createGame({
    db,
    decks: { p1: pad(p1Top), p2: pad([]) },
    seed: 20261119,
    firstPlayer: 'p1',
    shuffleDecks: false,
    config: { manualDraw: true, ...config },
  }).state;
}

export function act(s: GameState, a: Action): GameState {
  const r = applyAction(s, a, db);
  if (!r.ok) throw new Error(`บทเรียน: ${a.type} ${r.error.message}`);
  return r.state;
}

let seq = 0;
/** วางการ์ดลงสนามพร้อม Core (Core ใหม่ ไม่ได้มาจาก Reserve) */
export function put(s: GameState, owner: PlayerId, cardNo: string, cores: number): string {
  const id = `tut-card-${++seq}`;
  const coreIds = Array.from({ length: cores }, () => {
    const c = `tut-core-${++seq}`;
    s.cores[c] = { id: c, owner, isSoul: false };
    return c;
  });
  s.cards[id] = { id, cardNo, owner, state: 'refresh', cores: coreIds, turnBp: 0, usedThisTurn: [], braves: [] };
  s.players[owner].field.push(id);
  return id;
}

export const handCard = (s: GameState, cardNo: string) => s.players.p1.hand.find((id) => s.cards[id]!.cardNo === cardNo)!;
export const field = (id: string) => `[data-field-card="${id}"]`;
export const hand = (id: string) => `[data-hand-card="${id}"]`;
/** แผงอัญเชิญ + เมนูของการ์ดในมือ (คลิกการ์ด = ยกขึ้นพร้อมเมนู "อัญเชิญ") */
export const PLAY = ['[data-tutorial="play-panel"]', '[data-tutorial="hand-menu"]'];
export const SWORD = '[data-tutorial="attack-btn"]';

export const LESSONS: Lesson[] = [
  {
    id: 'basics',
    title: t('รู้จักสนาม'),
    sub: t('เป้าหมาย · สนาม · ลำดับเทิร์น'),
    art: 'มังกรเซ็นโงคุ โซลดราก้อน',
    recap: [t('ทำ [[life]] คู่แข่งให้หมด = ชนะ'), t('[[core]] คือพลังงานของทุกอย่าง')],
    setup: () => ({ state: game([DARIU(), JINRAI(), HIEN(), HAGANE()]), ids: {} }),
    steps: [
      { scene: () => ({ kind: 'goal', card: JINRAI() }), text: t('ทำ [[life]] *ไลฟ์* คู่แข่งให้หมด = ชนะ!') },
      { text: t('[[life]] *ไลฟ์ของเรา*\nหมดเมื่อไร = แพ้'), focus: () => ['[data-life="p1"]'] },
      { text: t('[[core]] *คอร์* = พลังงาน\nใช้ลงการ์ด และเพิ่มพลังสปิริต'), focus: () => ['[data-reserve="p1"]'] },
      { text: t('กองการ์ดสองกองของเรา'), focus: () => ['[data-deck="p1"]', '[data-trash="p1"]'], labels: [t('เด็ค: จั่ว'), t('แทรช: ใช้แล้ว')] },
      { scene: () => ({ kind: 'turn' }), text: t('หนึ่งเทิร์นเดินตามนี้\nที่เราต้องทำมีแค่ *3 ช่อง*') },
      {
        text: t('เริ่มเทิร์น: จั่ว 1 ใบ'),
        focus: () => ['[data-draw-prompt]'],
        expect: (a) => a.type === 'drawStep',
        until: (s) => s.phase === 'main',
        draw: true,
      },
    ],
  },
  {
    id: 'summon',
    title: t('อัญเชิญสปิริต'),
    sub: t('จ่ายคอร์ · เลเวล · ลดคอสต์'),
    art: 'จินไรดราก้อน',
    recap: [t('จ่าย [[core]] แล้ววาง [[core]] = ลงสนาม'), t('[[core]] มาก = เลเวลสูง'), t('[[gem]] สีตรงกัน = ถูกลง')],
    setup: () => {
      let s = game([DARIU(), JINRAI(), HIEN(), HAGANE()], { initialReserve: 6 });
      s = act(s, { type: 'drawStep', player: 'p1' });
      return { state: s, ids: { dariu: handCard(s, DARIU()), jinrai: handCard(s, JINRAI()) } };
    },
    steps: [
      { scene: () => ({ kind: 'summon', card: DARIU() }), text: t('เลขมุมซ้ายบน = *คอสต์*') },
      {
        text: t('อัญเชิญ *มุฉะดาริว*'),
        focus: (ids) => [hand(ids.dariu!)],
        allow: () => PLAY,
        expect: (a, ids) => a.type === 'summon' && a.cardId === ids.dariu,
      },
      { scene: () => ({ kind: 'level', card: DARIU() }), text: t('[[core]] ยิ่งมาก *เลเวล* ยิ่งสูง\n[[core]] หมด = สปิริตหายไป') },
      { scene: () => ({ kind: 'reduce', field: DARIU(), card: JINRAI() }), text: t('[[gem]] บนสนามสีตรงกับ [[reduce]]\n= *ลดคอสต์*') },
      {
        text: t('*จินไรดราก้อน* คอสต์ 3 ลดเหลือ 2'),
        focus: (ids) => [hand(ids.jinrai!)],
        allow: () => PLAY,
        expect: (a, ids) => a.type === 'summon' && a.cardId === ids.jinrai,
      },
      { text: t('[[core]] ที่จ่ายพักอยู่ที่นี่\n*เทิร์นหน้าได้คืน*'), focus: () => ['[data-trash="p1"]'] },
    ],
  },
  {
    id: 'battle',
    title: t('โจมตี'),
    sub: t('โจมตี · ป้องกัน · เทียบ BP'),
    art: 'มุฉะดาริว',
    recap: [t('BP สูงกว่าชนะ'), t('ไม่มีใครป้องกัน = [[life]] ลด')],
    setup: () => {
      let s = game([DARIU(), DARIU(), DARIU(), DARIU()], { firstPlayerSkipsAttackStep: false });
      s = act(s, { type: 'drawStep', player: 'p1' });
      s = structuredClone(s);
      const big = put(s, 'p1', DARIU(), 3); // Lv2 BP 6000
      const small = put(s, 'p1', DARIU(), 1); // Lv1 BP 3000
      const guard = put(s, 'p2', DARIU(), 1); // Lv1 BP 3000
      s.players.p2.life = s.players.p2.life.slice(0, 1);
      return { state: s, ids: { big, small, guard } };
    },
    bot: (s, ids) =>
      s.battle?.step === 'declareBlock' && s.players.p2.field.includes(ids.guard!) && s.cards[ids.guard!]!.state === 'refresh'
        ? { type: 'declareBlock', player: 'p2', blockerId: ids.guard! }
        : null,
    steps: [
      {
        text: t('ไปที่ *Attack Step*'),
        focus: () => ['[data-tutorial="turn-badge"]', '[data-tutorial="step-attack"]'],
        expect: (a) => a.type === 'endMain',
        until: (s) => s.phase === 'attack',
      },
      {
        text: t('โจมตีด้วยตัวที่ *BP 6,000*'),
        focus: (ids) => [field(ids.big!), SWORD],
        expect: (a, ids) => a.type === 'declareAttack' && a.attackerId === ids.big,
        until: (s) => !s.battle,
      },
      { scene: () => ({ kind: 'clash', card: DARIU(), mine: 6000, theirs: 3000 }), text: t('คู่แข่งป้องกัน = เทียบ BP\n*BP สูงกว่าชนะ* · เท่ากันแตกทั้งคู่') },
      { text: t('โจมตีแล้ว *นอน*\nเทิร์นนี้โจมตีอีกไม่ได้'), focus: (ids) => [field(ids.big!)] },
      {
        text: t('ไม่มีใครป้องกันแล้ว\nลด [[life]] ดวงสุดท้าย!'),
        focus: (ids) => [field(ids.small!), SWORD],
        expect: (a, ids) => a.type === 'declareAttack' && a.attackerId === ids.small,
        until: (s) => !!s.winner,
      },
    ],
  },
  {
    id: 'magic',
    title: t('เมจิคและ Flash'),
    sub: t('ใช้เวทย์พลิกการต่อสู้'),
    art: 'คาบุริว ดรอว์',
    recap: [t('[[main]] ใช้ใน Main Step'), t('[[flash]] ใช้ระหว่างต่อสู้')],
    setup: () => {
      let s = game([SOUL(), KABU(), DARIU(), DARIU()], { firstPlayerSkipsAttackStep: false, initialReserve: 7 });
      s = act(s, { type: 'drawStep', player: 'p1' });
      s = structuredClone(s);
      const big = put(s, 'p1', DARIU(), 3); // Lv2 BP 6000
      put(s, 'p1', DARIU(), 1);
      const guard = put(s, 'p2', DARIU(), 3); // Lv2 BP 6000 (เท่ากัน)
      return { state: s, ids: { big, guard, soul: handCard(s, SOUL()), kabu: handCard(s, KABU()) } };
    },
    bot: (s, ids) =>
      s.battle?.step === 'declareBlock' && s.players.p2.field.includes(ids.guard!) && s.cards[ids.guard!]!.state === 'refresh'
        ? { type: 'declareBlock', player: 'p2', blockerId: ids.guard! }
        : null,
    steps: [
      { scene: () => ({ kind: 'magic', card: KABU() }), text: t('*เมจิค* ใช้ครั้งเดียวแล้วลงแทรช') },
      {
        text: t('ใช้ [[main]] จั่ว 2 ใบ'),
        focus: (ids) => [hand(ids.soul!)],
        allow: () => PLAY,
        menu: 'Main',
        expect: (a, ids) => a.type === 'useMagic' && a.cardId === ids.soul,
      },
      {
        text: t('ไปที่ *Attack Step*'),
        focus: () => ['[data-tutorial="turn-badge"]', '[data-tutorial="step-attack"]'],
        expect: (a) => a.type === 'endMain',
        until: (s) => s.phase === 'attack',
      },
      {
        text: t('โจมตีด้วยตัวที่ *BP 6,000*'),
        focus: (ids) => [field(ids.big!), SWORD],
        expect: (a, ids) => a.type === 'declareAttack' && a.attackerId === ids.big,
        until: (s) => s.battle?.flash?.priority === 'p1',
      },
      {
        text: t('จังหวะ [[flash]] มาแล้ว\nยังไม่ใช้ = *PASS*'),
        focus: () => ['[data-tutorial="phase-btn"]'],
        expect: (a) => a.type === 'passFlash' && a.player === 'p1',
        until: (s) => !!s.battle && s.battle.blockers.length > 0 && s.battle.flash?.priority === 'p1',
      },
      {
        text: t('BP เท่ากัน จะแตกทั้งคู่!\nใช้ [[flash]] *BP +2,000*'),
        focus: (ids) => [hand(ids.kabu!)],
        allow: () => PLAY,
        menu: 'Flash',
        expect: (a, ids) => a.type === 'useMagic' && a.cardId === ids.kabu,
        until: (s) => s.choice?.kind === 'card',
      },
      {
        text: t('เลือกตัวที่กำลังโจมตี'),
        focus: (ids) => [field(ids.big!)],
        expect: (a, ids) => a.type === 'choose' && a.pick === ids.big,
        until: (s) => !s.battle,
      },
      { scene: () => ({ kind: 'clash', card: DARIU(), mine: 6000, theirs: 6000, boost: 2000 }), text: t('[[flash]] พลิกผลได้แบบนี้!') },
    ],
  },
  {
    id: 'burst',
    title: t('เน็กซัสและเบิร์ส'),
    sub: t('ผลต่อเนื่อง · การ์ดดักรอ'),
    art: 'เบิร์สวอลล์',
    recap: [t('เน็กซัส = ให้ผลทุกเทิร์น'), t('[[burst]] = คว่ำรอ เปิดใช้ฟรี')],
    setup: () => {
      let s = game([NEXUS(), WALL(), DARIU(), DARIU()], { initialReserve: 8 });
      s = act(s, { type: 'drawStep', player: 'p1' });
      s = structuredClone(s);
      put(s, 'p2', DARIU(), 3);
      put(s, 'p2', DARIU(), 3);
      return { state: s, ids: { nexus: handCard(s, NEXUS()), wall: handCard(s, WALL()) } };
    },
    steps: [
      {
        text: t('*เน็กซัส* วางแล้วให้ผลทุกเทิร์น\nใบนี้: จั่วเพิ่ม 1 ใบ'),
        focus: (ids) => [hand(ids.nexus!)],
        allow: () => PLAY,
        expect: (a, ids) => a.type === 'deployNexus' && a.cardId === ids.nexus,
      },
      { scene: () => ({ kind: 'burst', card: WALL() }), text: t('[[burst]] คว่ำรอไว้\nเงื่อนไขเกิด = *เปิดใช้ฟรี*') },
      {
        text: t('คว่ำ *เบิร์สวอลล์* ดักไว้'),
        focus: (ids) => [hand(ids.wall!)],
        allow: () => PLAY,
        menu: 'Burst',
        expect: (a, ids) => a.type === 'setBurst' && a.cardId === ids.wall,
      },
      {
        text: t('จบเทิร์นของเรา'),
        focus: () => ['[data-tutorial="turn-badge"]', '[data-tutorial="step-end"]'],
        expect: (a) => a.type === 'endMain' || a.type === 'endAttackStep',
        until: (s) => s.turnPlayer === 'p2',
      },
      { text: t('คู่แข่งกำลังโจมตี…'), until: (s) => s.choice?.kind === 'option' && s.choice.player === 'p1' },
      {
        text: t('เสีย [[life]] แล้ว = เงื่อนไขเกิด!'),
        focus: () => ['[data-tutorial="prompt-opt0"]'],
        expect: (a) => a.type === 'choose' && a.pick === 0,
        until: (s) => s.choice?.kind === 'payCost',
      },
      {
        text: t('ได้ [[life]] คืน!\nจ่ายเพิ่ม = *หยุดการโจมตี* ที่เหลือ'),
        focus: () => ['[data-tutorial="prompt-pay"]'],
        expect: (a) => a.type === 'choose' && !!a.pick && typeof a.pick === 'object' && 'pay' in a.pick,
        until: (s) => s.turnPlayer === 'p1' && s.awaitingDraw === 'p1',
      },
      {
        text: t('เน็กซัสทำงาน: จั่ว *2 ใบ*'),
        focus: () => ['[data-draw-prompt]'],
        expect: (a) => a.type === 'drawStep',
        until: (s) => s.choice?.kind === 'card' && s.choice.player === 'p1',
        draw: true,
      },
      {
        text: t('แล้วทิ้ง 1 ใบ ใบไหนก็ได้'),
        focus: () => useGame.getState().state.players.p1.hand.map(hand),
        allow: () => PLAY,
        expect: (a) => a.type === 'choose',
        until: (s) => !s.choice,
      },
    ],
  },
  {
    id: 'final',
    title: t('ด่านสุดท้าย'),
    sub: t('ดวลจริง เล่นเองทั้งหมด'),
    art: 'เซ็นโกคุ-กุเร็นดราก้อน',
    recap: [t('พร้อมดวลจริงแล้ว!')],
    botSummons: true,
    passed: (s) => s.winner === 'p1',
    setup: () => {
      let s = game([SOUL(), HIEN(), KABU(), DARIU()], { firstPlayerSkipsAttackStep: false, initialReserve: 5 });
      s = act(s, { type: 'drawStep', player: 'p1' });
      s = structuredClone(s);
      put(s, 'p1', DARIU(), 3); // Lv2 BP 6000
      put(s, 'p1', JINRAI(), 1); // Lv1
      put(s, 'p2', DARIU(), 1); // Lv1 BP 3000
      s.players.p2.life = s.players.p2.life.slice(0, 3);
      return { state: s, ids: {} };
    },
    steps: [
      { scene: () => ({ kind: 'goal', card: card('เซ็นโกคุ-กุเร็นดราก้อน') }), text: t('คู่แข่งเหลือ [[life]] 3 ดวง\n*เล่นเองได้เต็มที่!*') },
      { text: t('ทำ [[life]] คู่แข่งให้หมด'), free: true, draw: true, until: (s) => !!s.winner },
    ],
  },
];
