/**
 * เล่นเกมด้วยการสุ่มท่า / บอท แล้วตรวจกฎพื้นฐานหลังทุก action (invariants.ts)
 * + applyAction ไม่แก้ state เดิม + เล่นซ้ำด้วย action เดิมได้ state เดิม (ออนไลน์/Replay พึ่งข้อนี้)
 * ใช้หาเอฟเฟกต์ของการ์ดที่ทำให้คอร์/การ์ดหาย ซ้ำ ค้าง หรือเดินไม่ตรงกัน เมื่อเจอกับการ์ดใบอื่น
 */
import { actorOf, applyAction, botDecide, createGame, legalActions, type Action, type GameState, type PlayerId } from '../src';
import { db } from './bot-helpers';
import { checkInvariants } from './invariants';

/** ชุดที่ยังไม่เปิดให้เล่น (ตรงกับ apps/web/src/hiddenSets.ts) = การ์ดใหม่ที่ต้องตรวจหนักก่อนเปิด */
export const NEW_SETS = ['PR01', 'BS31', 'BS32', 'BS33', 'BS34', 'BS35', 'SD17', 'SD10', 'SD11', 'SD13', 'SD14', 'SD15', 'SD16', 'PR02'];

const PLAYABLE = ['spirit', 'brave', 'nexus', 'magic', 'ultimate'];
const unique = (cards: { name: string; cardNo: string; set?: string; type: string }[]) => [...new Map(cards.filter((c) => PLAYABLE.includes(c.type)).map((c) => [c.name, c.cardNo])).values()];
export const NEW_POOL = unique(db.all().filter((c) => !!c.set && NEW_SETS.includes(c.set)));
export const OLD_POOL = unique(db.all().filter((c) => !!c.set && !NEW_SETS.includes(c.set) && c.cardNo !== 'SMP-BUNSHIN'));

function rng(seed: number): () => number {
  let x = (seed * 2654435761) >>> 0 || 1;
  return () => ((x = (x * 1103515245 + 12345) >>> 0) / 2 ** 32);
}
const pick = <T>(list: readonly T[], rnd: () => number) => list[Math.floor(rnd() * list.length)]!;

/** เด็ค 40 ใบ: การ์ดใหม่ `share` ส่วน ที่เหลือการ์ดเดิม (สุ่มตาม seed · ใบละไม่เกิน 3) */
export function mixedDeck(seed: number, share = 0.7, newPool: readonly string[] = NEW_POOL): string[] {
  const rnd = rng(seed);
  const out: string[] = [];
  const count = new Map<string, number>();
  while (out.length < 40) {
    const no = pick(rnd() < share ? newPool : OLD_POOL, rnd);
    if ((count.get(no) ?? 0) >= 3 && newPool.length >= 14) continue;
    count.set(no, (count.get(no) ?? 0) + 1);
    out.push(no);
  }
  return out;
}

export interface FuzzResult {
  seed: number;
  actions: number;
  turns: number;
  winner: PlayerId | null;
  /** ข้อที่ผิด (ข้อความ + บริบท) · ว่าง = ผ่าน */
  problems: string[];
  /** บรรทัดเอฟเฟกต์ที่ได้ทำงานในเกมนี้ (`ชื่อการ์ด#บรรทัด`) */
  fired: Set<string>;
}

export interface FuzzOptions {
  policy?: 'random' | 'bot';
  maxActions?: number;
  /** ตรวจว่า applyAction ไม่แก้ state เดิม ทุกกี่ action (0 = ไม่ตรวจ) */
  immutableEvery?: number;
  /** ค่าเริ่มเกม (คอร์/มือมากขึ้น = การ์ดได้ลงสนามและเอฟเฟกต์ทำงานถี่ขึ้น) */
  config?: Parameters<typeof createGame>[0]['config'];
  /** 2VS2 / 1VS2: เด็คของคนที่สองของแต่ละฝั่ง */
  partners?: Partial<Record<PlayerId, string[]>>;
}

/** ความสามารถที่ต้องเห็น event ถึงนับว่าทำงาน (ที่เหลือ = ผลถาวร นับเมื่อการ์ดลงสนาม) */
const EVENTFUL = new Set(['trigger', 'activated', 'magic', 'burst', 'accel', 'quick', 'evolution', 'advent', 'onStage', 'trashSummon']);
type Ab = { kind: string; source?: number };
const abilitiesOf = (cardNo: string) => (db.get(cardNo) as unknown as { abilities: Ab[] }).abilities ?? [];
/** บรรทัดเอฟเฟกต์ทั้งหมด (ที่มีสคริปต์) ของการ์ดในรายการ */
export function allLines(cardNos: readonly string[]): Set<string> {
  const out = new Set<string>();
  for (const no of cardNos) for (const ab of abilitiesOf(no)) out.add(`${db.get(no).name}#${ab.source ?? 0}`);
  return out;
}

const describeAction = (s: GameState, a: Action): string => {
  const nm = (id?: string) => (id && s.cards[id] ? db.get(s.cards[id]!.cardNo).name : (id ?? ''));
  const r = a as unknown as Record<string, unknown>;
  const id = (r.cardId ?? r.attackerId ?? r.blockerId) as string | undefined;
  return `${a.type}${id ? ` ${nm(id)}` : ''}${a.type === 'choose' ? ` ${JSON.stringify(r.pick)}` : ''}`;
};
/** เอฟเฟกต์ที่กำลังทำ (ไว้บอกว่าการ์ดใบไหนเป็นต้นเหตุ) */
const context = (s: GameState): string => {
  const q = s.queue[0];
  const src = q && s.cards[q.sourceId] ? db.get(s.cards[q.sourceId]!.cardNo).name : '';
  const c = s.choice as { kind?: string; prompt?: string } | null;
  return `T${s.turn} ${s.phase}${src ? ` · เอฟเฟกต์ของ ${src}` : ''}${c ? ` · คำถาม ${c.kind} "${c.prompt ?? ''}"` : ''}`;
};

export function fuzzGame(decks: Record<PlayerId, string[]>, seed: number, opts: FuzzOptions = {}): FuzzResult {
  const policy = opts.policy ?? 'random';
  const max = opts.maxActions ?? 2500;
  const immutableEvery = opts.immutableEvery ?? 25;
  const start = () => createGame({ db, decks, seed, firstPlayer: seed % 2 ? 'p1' : 'p2', ...(opts.config ? { config: opts.config } : {}), ...(opts.partners ? { partnerDecks: opts.partners } : {}) }).state;
  const fired = new Set<string>();
  let s = start();
  const rnd = rng(seed + 7919);
  const done: Action[] = [];
  const problems: string[] = [];
  const recent: string[] = [];
  const note = (msg: string) => {
    if (problems.length < 6) problems.push(`[seed ${seed} · action ${done.length}] ${msg} ← ${recent.slice(-4).join(' → ')}`);
  };
  for (const b of checkInvariants(s, db)) note(`เริ่มเกม: ${b}`);
  while (!s.winner && done.length < max && problems.length < 6) {
    const who = actorOf(s);
    if (!who) {
      note(`ไม่มีใครต้องทำอะไรแต่เกมยังไม่จบ (${context(s)})`);
      break;
    }
    let a: Action | null = null;
    let r: ReturnType<typeof applyAction> | null = null;
    try {
      if (policy === 'bot') a = botDecide(s, db, who, { level: 3 })?.action ?? null;
      else {
        const acts = legalActions(s, db, who).filter((x) => applyAction(s, x, db).ok);
        a = acts.length ? pick(acts, rnd) : null;
      }
      r = a ? applyAction(s, a, db) : null;
      if (!r || !r.ok) {
        // ทางสำรองแบบเดียวกับ bot-helpers: ท่าปฏิเสธของจังหวะนั้น
        a = s.choice
          ? { type: 'choose', player: who, pick: null }
          : s.battle?.flash
            ? { type: 'passFlash', player: who }
            : s.battle?.step === 'declareBlock'
              ? { type: 'noBlock', player: who }
              : s.phase === 'main'
                ? { type: 'endMain', player: who }
                : s.phase === 'attack'
                  ? { type: 'endAttackStep', player: who }
                  : ({ type: 'drawStep', player: who } as Action);
        r = applyAction(s, a, db);
        if (!r.ok) {
          note(`ค้าง: ไม่มีท่าที่ทำได้ (${context(s)}) ${r.error.code} ${r.error.message}`);
          break;
        }
      }
    } catch (e) {
      note(`โยน error: ${(e as Error).message.slice(0, 200)} (${context(s)}) ท่า ${a ? describeAction(s, a) : '-'}`);
      break;
    }
    if (!r || !r.ok || !a) break;
    if (immutableEvery && done.length % immutableEvery === 0) {
      const before = JSON.stringify(s);
      applyAction(s, a, db);
      if (JSON.stringify(s) !== before) note(`applyAction แก้ state เดิม: ${describeAction(s, a)} (${context(s)})`);
    }
    recent.push(describeAction(s, a));
    if (recent.length > 8) recent.shift();
    const ctxBefore = context(s);
    done.push(a);
    s = r.state;
    for (const e of r.events) {
      const ev = e as unknown as { type: string; cardId?: string; source?: number | null };
      const card = ev.cardId ? s.cards[ev.cardId] : undefined;
      if (!card) continue;
      const nm = db.get(card.realCardNo ?? card.cardNo).name;
      const abs = abilitiesOf(card.realCardNo ?? card.cardNo);
      if (ev.type === 'effectResolving' || ev.type === 'abilityTriggered' || ev.type === 'staticApplied' || ev.type === 'activated') {
        if (typeof ev.source === 'number') fired.add(`${nm}#${ev.source}`);
      } else if (ev.type === 'magicUsed' || ev.type === 'accelUsed' || ev.type === 'burstActivated') {
        const kind = ev.type === 'magicUsed' ? 'magic' : ev.type === 'accelUsed' ? 'accel' : 'burst';
        for (const ab of abs) if (ab.kind === kind) fired.add(`${nm}#${ab.source ?? 0}`);
      } else if (ev.type === 'summoned' || ev.type === 'nexusDeployed' || ev.type === 'braved') {
        for (const ab of abs) if (!EVENTFUL.has(ab.kind)) fired.add(`${nm}#${ab.source ?? 0}`);
      }
    }
    for (const b of checkInvariants(s, db)) note(`${b} (ก่อนหน้า: ${ctxBefore})`);
  }
  // เล่นซ้ำด้วย action เดิม = state เดิม
  if (problems.length === 0) {
    let t = start();
    let ok = true;
    for (const a of done) {
      const r = applyAction(t, a, db);
      if (!r.ok) {
        ok = false;
        break;
      }
      t = r.state;
    }
    if (!ok || JSON.stringify(t) !== JSON.stringify(s)) problems.push(`[seed ${seed}] เล่นซ้ำด้วย action เดิมแล้วได้ state ไม่ตรงกัน`);
  }
  return { seed, actions: done.length, turns: s.turn, winner: s.winner ?? null, problems, fired };
}
