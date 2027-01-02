/**
 * ห้องเกมหนึ่งห้อง (ตรรกะล้วน ไม่รู้จัก Cloudflare: เทสต์ด้วย vitest ได้)
 *
 * เซิร์ฟเวอร์เป็นเจ้าของ state จริง: สับเด็คเอง ตรวจทุก action ด้วย engine แล้วส่งให้แต่ละคนเฉพาะสิ่งที่มองเห็นได้
 * ข้อมูลทั้งหมดอยู่ใน RoomData (JSON ล้วน) → Durable Object เก็บลง storage หลังทุกข้อความ แล้วหลับ/ตื่นได้โดยไม่เสียอะไร
 */
import { decodeDeck, DEFAULT_DECK_RULES, expandFoilDeck, splitFoil, HIDDEN_SETS, loadAllCards, createCardDatabase, SD01_DECK, SD02_DECK, SD03_DECK, SD04_DECK, validateDeck, type CardDatabase, type DeckEntry } from '@bs/cards';
import { actorOf, applyAction, autoAdvance, createGame, knownAfter, opponentOf, redactEvents, redactState, type Action, type GameEvent, type GameState, type PlayerId, type Viewer } from '@bs/engine';
import { clockMin, CLOCK_GRACE_MS, newTally, tallyClock, type ClockTally } from '../../web/src/online/clock';
import { addStats, COLOR_CARDS, MISSION_COLORS, type ActStat, type Stats } from '../../web/src/packs/missions';
import { keySeat, keySide, seatKey, TEAM_SEATS, todayMMDD, type ClockConfig, type TableSeat } from '../../web/src/online/transport';
import { ENGINE_VERSION } from './engine-version';
import { pressSpot } from './protocol';
import type { ClientMsg, RankChange, ReplaySource, RoomInit, RoomStatus, SeatInfo, SeatInit, ServerMsg } from './protocol';

/** เลือกเริ่มก่อน/หลัง: ฉากเปิด ~7 วิ + เลือก 10 วิ (เครื่องผู้เล่นส่งเองเมื่อหมดเวลา) + เผื่อเข้าห้อง/เน็ตช้า */
export const CHOOSE_MS = 25_000;
/** ไม่มีการกระทำ + ไม่แตะหน้าจอ = แพ้ (เตือนที่ 30 วิ แล้วอีก 30 วิ) */
export const AFK_MS = 60_000;
/** ค้างหน้าต่างเรียงลำดับการ์ดนานเท่านี้ (แม้ยังแตะจอ) = เรียงตามลำดับที่แสดงให้ (กันถ่วงเวลา · เจ้าของโปรเจกต์กำหนด) */
export const ARRANGE_MS = 90_000;
/** เวลาแอนิเมชันที่ยอมให้หักจากเวลาคิดได้มากสุดต่อครั้ง (กันเครื่องที่แก้โค้ดบอกว่าไม่ได้ใช้เวลาเลย) */
export const ANIM_MAX_MS = 30_000;
/** action ต่อข้อความ (จัดคอร์ + action หลัก) */
const MAX_ACTIONS = 4;

export interface RoomData {
  code: string;
  kind: RoomInit['kind'];
  seats: Partial<Record<TableSeat, SeatInit>>;
  clockConfig?: ClockConfig;
  watch: boolean;
  noBanlist: boolean;
  /** ห้องดวลที่สร้างเกมนี้ */
  room?: string;
  /** แรงก์: ซีซันของเกมนี้ */
  season?: number;
  /** แรงก์จบแล้วแต่ยังไม่ได้บันทึกผล (จำนวนครั้งที่ลองแล้ว) */
  unsaved?: number;
  /** รอบนี้เริ่มเล่นเมื่อ (สถิติ) */
  startedAt?: number;
  /** บันทึกล่าสุดเมื่อ (ห้องเงียบนาน = ลบ) */
  savedAt?: number;
  /** ผลแรงก์ที่บันทึกแล้ว */
  ranks?: Record<PlayerId, RankChange>;
  status: RoomStatus;
  round: number;
  /** ลำดับของการเปลี่ยนแปลงในรอบนี้ */
  seq: number;
  choiceNo: number;
  coin: PlayerId;
  first: PlayerId | null;
  /** เด็คที่สับแล้วของรอบนี้ + seed (สร้าง Replay หลังจบเกม) */
  start: { seed: number; date: number; decks: Partial<Record<TableSeat, string[]>> };
  state: GameState | null;
  /** action ทั้งหมดของรอบนี้ (Replay หลังจบเกม) */
  actions: Action[];
  known: Record<PlayerId | 'watch', string[]>;
  tally: ClockTally;
  /** ตั้งแต่เมื่อไรที่เกมรอผู้เล่นคนปัจจุบัน */
  waitSince: number;
  activeAt: Partial<Record<TableSeat, number>>;
  /** สิ่งที่แต่ละคนทำในรอบนี้ (ภารกิจ) */
  stats: Partial<Record<TableSeat, Stats>>;
  acted: Partial<Record<TableSeat, true>>;
  rematch: Partial<Record<TableSeat, true>>;
}

/** ที่นั่งที่ต่ออยู่ (get = แพลตฟอร์มของเครื่อง) */
export interface Online {
  has(k: TableSeat): boolean;
  get?(k: TableSeat): string | undefined;
  /** จุดของ Cloudflare ที่เครื่องนั้นเข้ามา */
  colo?(k: TableSeat): string | undefined;
}
/** to: ที่นั่ง / ผู้ชม (watch) */
export interface Out {
  to: TableSeat | 'watch';
  msg: ServerMsg;
}
export class RoomError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
export interface RoomDeps {
  db: CardDatabase;
  /** เลขสุ่ม 32 บิต (จริง = crypto) */
  random: () => number;
}

let sharedDb: CardDatabase | null = null;
/** การ์ดที่เปิดให้เล่นแล้วเท่านั้น */
export const serverDb = (): CardDatabase => (sharedDb ??= createCardDatabase(loadAllCards().all().filter((c) => !HIDDEN_SETS.includes(c.set ?? ''))));
export const cryptoRandom = (): number => crypto.getRandomValues(new Uint32Array(1))[0]!;

const STARTERS: Record<string, readonly DeckEntry[]> = { sd01: SD01_DECK, sd02: SD02_DECK, sd03: SD03_DECK, sd04: SD04_DECK };
const VIEWERS = ['p1', 'p2', 'watch'] as const;
const asViewer = (v: (typeof VIEWERS)[number]): Viewer => (v === 'watch' ? null : v);

const noCache = new WeakMap<CardDatabase, Set<string>>();
function cardNos(db: CardDatabase): Set<string> {
  let set = noCache.get(db);
  if (!set) noCache.set(db, (set = new Set(db.all().map((c) => c.cardNo))));
  return set;
}

/** รายการการ์ดทีละใบ (มีป้ายฟอย: อ่านรหัสการ์ดด้วย splitFoil) */
export function readDeck(db: CardDatabase, token: string, noBanlist: boolean): string[] {
  const entries = Object.hasOwn(STARTERS, token) ? STARTERS[token]! : token.length < 20_000 ? decodeDeck(token)?.entries : null;
  if (!entries) throw new RoomError('BAD_DECK', 'อ่านรหัสเด็คไม่ได้');
  if (entries.some((e) => !cardNos(db).has(e.cardNo))) throw new RoomError('BAD_DECK', 'เด็คมีการ์ดที่ยังไม่เปิดให้เล่น');
  if (!validateDeck([...entries], db, noBanlist ? { ...DEFAULT_DECK_RULES, restricted: {} } : undefined).valid) throw new RoomError('BAD_DECK', 'เด็คไม่ถูกกติกา');
  return expandFoilDeck(entries);
}

/** สับด้วยเลขสุ่มของเซิร์ฟเวอร์ก่อนส่งเข้า engine: rng ของ engine มีแค่ 32 บิต ไล่ลองทุกค่าเทียบกับมือตัวเองได้ */
function shuffled(list: string[], random: () => number): string[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const n = i + 1;
    const limit = Math.floor(0x1_0000_0000 / n) * n;
    let r = random();
    while (r >= limit) r = random();
    const j = r % n;
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

export class GameRoom {
  constructor(
    readonly data: RoomData,
    private readonly deps: RoomDeps,
  ) {}

  static create(init: RoomInit, deps: RoomDeps, now: number): GameRoom {
    const seats = TEAM_SEATS.filter((k) => init.seats[k]);
    if (!init.seats.p1 || !init.seats.p2) throw new RoomError('BAD_ROOM', 'ต้องมีผู้เล่นทั้งสองฝั่ง');
    if (new Set(seats.map((k) => init.seats[k]!.uid)).size !== seats.length) throw new RoomError('BAD_ROOM', 'ผู้เล่นซ้ำกัน');
    for (const k of seats) readDeck(deps.db, init.seats[k]!.deck, init.kind === 'duel' && !!init.noBanlist);
    const room = new GameRoom(
      {
        code: init.code,
        kind: init.kind,
        seats: init.seats,
        // Team Battle ยังไม่ใช้นาฬิกา (เหมือนเดิม)
        ...(init.clock && seats.length === 2 ? { clockConfig: init.clock } : {}),
        watch: init.kind === 'duel' && !!init.watch,
        noBanlist: init.kind === 'duel' && !!init.noBanlist,
        ...(init.room ? { room: init.room } : {}),
        ...(init.kind === 'ranked' && init.season ? { season: init.season } : {}),
        round: 0,
        ...blankRound(),
      },
      deps,
    );
    room.startRound(now);
    return room;
  }

  seatKeys(): TableSeat[] {
    return TEAM_SEATS.filter((k) => this.data.seats[k]);
  }
  seatOf(uid: string): TableSeat | null {
    return this.seatKeys().find((k) => this.data.seats[k]!.uid === uid) ?? null;
  }

  private startRound(now: number): void {
    const d = this.data;
    const { random, db } = this.deps;
    Object.assign(d, blankRound());
    d.round += 1;
    d.coin = random() & 1 ? 'p1' : 'p2';
    d.start = { seed: random(), date: todayMMDD(now), decks: Object.fromEntries(this.seatKeys().map((k) => [k, shuffled(readDeck(db, d.seats[k]!.deck, d.noBanlist), random)])) };
    d.waitSince = now;
    // กระดานระหว่างฉากเปิด: มือเริ่มต้นไม่ขึ้นกับผู้เริ่มก่อน (เห็นมือตัวเองก่อนเลือกได้ตามกติกา)
    this.deal(d.coin);
  }

  private begin(first: PlayerId, now: number): void {
    const d = this.data;
    d.first = first;
    d.status = 'playing';
    d.choiceNo += 1;
    d.waitSince = now;
    this.deal(first);
  }

  private deal(first: PlayerId): void {
    const d = this.data;
    const { decks, seed, date } = d.start;
    const partners = decks.p1b || decks.p2b ? { ...(decks.p1b ? { p1: decks.p1b } : {}), ...(decks.p2b ? { p2: decks.p2b } : {}) } : null;
    d.state = createGame({
      db: this.deps.db,
      seed,
      decks: { p1: decks.p1!, p2: decks.p2! },
      ...(partners ? { partnerDecks: partners } : {}),
      firstPlayer: first,
      config: { manualDraw: true, mulligan: !partners, date },
    }).state;
    for (const v of VIEWERS) d.known[v] = knownAfter(null, [], d.state, [], asViewer(v));
  }

  // ---------------------------------------------------------------- ข้อความขาออก

  seatInfo(online: Online): Partial<Record<TableSeat, SeatInfo>> {
    return Object.fromEntries(
      this.seatKeys().map((k) => {
        const s = this.data.seats[k]!;
        const field = decodeDeck(s.deck)?.field;
        const pf = online.get?.(k);
        return [k, { uid: s.uid, name: s.name, ...(s.avatar ? { avatar: s.avatar } : {}), ...(s.level ? { level: s.level } : {}), ...(s.pts === undefined ? {} : { pts: s.pts }), ...(field ? { field } : {}), ...(pf ? { pf } : {}), ...(online.colo?.(k) ? { colo: online.colo(k)! } : {}), online: online.has(k), ...(this.data.rematch[k] ? { rematch: true as const } : {}) }];
      }),
    );
  }

  snapshot(to: TableSeat | 'watch', online: Online): ServerMsg {
    const d = this.data;
    const v = to === 'watch' ? 'watch' : keySide(to);
    return {
      t: 'snap',
      you: to === 'watch' ? null : to,
      kind: d.kind,
      status: d.status,
      round: d.round,
      seq: d.seq,
      choiceNo: d.choiceNo,
      seats: this.seatInfo(online),
      coin: d.coin,
      first: d.first,
      engine: ENGINE_VERSION,
      acted: this.seatKeys().filter((k) => d.acted[k]),
      decks: this.shownDecks(to),
      state: d.state && redactState(d.state, this.deps.db, asViewer(v), d.known[v]),
      log: d.state ? redactEvents(d.state.log, d.state, this.deps.db, asViewer(v), d.known[v]) : [],
      ...(d.clockConfig ? { clock: { config: d.clockConfig, tally: d.tally } } : {}),
      ...(d.season ? { season: d.season } : {}),
      ...(to !== 'watch' ? this.replay() : {}),
      ...(to !== 'watch' && d.ranks ? { rank: d.ranks[keySide(to)] } : {}),
    };
  }

  /** ข้อมูลเล่นซ้ำ: เฉพาะเกม Casual / Ranked ที่จบแล้ว (มีลำดับเด็คของทั้งสองฝ่าย ห้ามส่งก่อนจบ) */
  private replay(): { replay?: ReplaySource } {
    const { kind, status, start, first, actions } = this.data;
    if (kind === 'duel' || status !== 'over' || !first) return {};
    return { replay: { seed: start.seed, date: start.date, lists: { p1: start.decks.p1!, p2: start.decks.p2! }, first, actions } };
  }

  /** รหัสเด็คที่คนนี้รู้ได้: ของตัวเอง · จบเกมแล้ว = ทุกคน (ประวัติ / หน้าผลการดวล) */
  private shownDecks(to: TableSeat | 'watch'): Partial<Record<TableSeat, string>> {
    const d = this.data;
    return Object.fromEntries(this.seatKeys().flatMap((k) => (k === to || d.status === 'over' ? [[k, d.seats[k]!.deck]] : [])));
  }
  private everyone(msg: ServerMsg): Out[] {
    return [...this.seatKeys(), 'watch' as const].map((to) => ({ to, msg }));
  }

  private snapAll(online: Online): Out[] {
    return [...this.seatKeys(), 'watch' as const].map((to) => ({ to, msg: this.snapshot(to, online) }));
  }

  // ---------------------------------------------------------------- ข้อความขาเข้า

  /** ข้อความจากผู้เล่นที่นั่ง seat (ผู้ชมส่งอะไรไม่ได้นอกจาก sync) */
  handle(seat: TableSeat, msg: ClientMsg, now: number, online: Online): Out[] {
    const d = this.data;
    d.activeAt[seat] = now;
    switch (msg.t) {
      case 'active':
        // คนที่เกมรออยู่ยังอยู่หน้าจอ: บอกคนอื่น (ป้าย "ไม่ตอบสนอง" จะได้ไม่ขึ้น)
        return d.status === 'playing' ? this.everyone({ t: 'alive', seat, ...(typeof msg.ms === 'number' && msg.ms >= 0 && msg.ms < 60_000 ? { ms: Math.round(msg.ms) } : {}) }) : [];
      case 'leave':
        // ออกจากเกมเอง: ยังไม่เริ่ม = ไม่นับผล · กำลังเล่น = ยอมแพ้ทันที (อีกฝ่ายไม่ต้องรอตัวจับหลุด)
        if (d.status === 'choosing') {
          if (d.kind !== 'ranked') return this.voidGame();
          // แรงก์: เห็นคู่แข่งแล้วหนีก่อนเริ่ม = แพ้
          this.begin(d.coin, now);
          return [...this.snapAll(online), ...this.apply({ type: 'concede', player: keySide(seat) }, now)];
        }
        return d.status === 'playing' ? this.apply({ type: 'concede', player: keySide(seat) }, now) : [];
      case 'sync':
        return [{ to: seat, msg: this.snapshot(seat, online) }];
      case 'first':
        if (d.status !== 'choosing' || seat !== d.coin || (msg.first !== 'p1' && msg.first !== 'p2')) return [{ to: seat, msg: { t: 'err', code: 'NOT_NOW', message: 'เลือกผู้เริ่มก่อนไม่ได้ตอนนี้' } }];
        this.begin(msg.first, now);
        return this.snapAll(online);
      case 'timeout':
        // บอกได้แค่ว่าเวลาของตัวเองหมด (ของอีกฝ่ายเซิร์ฟเวอร์ตัดสินเอง: tick)
        if (d.status !== 'playing' || !d.clockConfig) return [];
        return this.apply({ type: 'concede', player: keySide(seat), timeout: true }, now);
      case 'rematch': {
        if ((d.status !== 'over' && d.status !== 'void') || d.kind !== 'duel') return [{ to: seat, msg: { t: 'err', code: 'NOT_NOW', message: 'เล่นอีกรอบไม่ได้ตอนนี้' } }];
        d.rematch[seat] = true;
        if (!this.seatKeys().every((k) => d.rematch[k])) return this.everyone({ t: 'seats', seats: this.seatInfo(online) });
        this.startRound(now);
        return this.snapAll(online);
      }
      case 'act':
        return this.act(seat, msg, now);
      default:
        return [{ to: seat, msg: { t: 'err', code: 'BAD_MESSAGE', message: 'ข้อความไม่ถูกต้อง' } }];
    }
  }

  private act(seat: TableSeat, msg: Extract<ClientMsg, { t: 'act' }>, now: number): Out[] {
    const d = this.data;
    const err = (code: string, message: string): Out => ({ to: seat, msg: { t: 'err', id: msg.id, code, message } });
    if (d.status !== 'playing' || !d.state) return [err('NOT_PLAYING', 'เกมนี้ไม่ได้กำลังเล่นอยู่')];
    if (!Array.isArray(msg.actions) || msg.actions.length === 0 || msg.actions.length > MAX_ACTIONS) return [err('BAD_MESSAGE', 'ข้อความไม่ถูกต้อง')];
    const out: Out[] = [];
    let spent = this.acceptedSpent(seat, msg.spent, now);
    for (const raw of msg.actions) {
      if (!raw || typeof raw !== 'object' || typeof raw.type !== 'string') return [...out, err('BAD_MESSAGE', 'ข้อความไม่ถูกต้อง')];
      // ที่นั่งมาจากการเชื่อมต่อเสมอ ไม่เชื่อค่าที่ส่งมา
      const rest: Record<string, unknown> = { ...raw };
      for (const k of ['seat', 'timeout', '_t']) delete rest[k];
      const action = { ...rest, player: keySide(seat), ...(keySeat(seat) ? { seat: keySeat(seat) } : {}) } as unknown as Action;
      // ตอบคำถามเก่า (กดซ้ำ / เน็ตช้า) ห้ามกลายเป็นคำตอบของคำถามถัดไป
      if (action.type === 'choose' && msg.choiceNo !== d.choiceNo) return [...out, err('STALE', 'คำถามนี้ถูกตอบไปแล้ว')];
      if (typeof msg.at === 'string' && d.state.mode === '2v2' && (action.type === 'passFlash' || action.type === 'noBlock') && msg.at !== pressSpot(d.state)) return [...out, err('STALE', 'จังหวะนี้ผ่านไปแล้ว')];
      const res = this.tryApply(action, now, spent);
      if (!res.ok) return [...out, err(res.code, res.message)];
      out.push(...res.out);
      spent = 0;
    }
    d.acted[seat] = true;
    out.push({ to: seat, msg: { t: 'ok', id: msg.id, seq: d.seq } });
    return out;
  }

  /** เวลาคิดที่ยอมรับ: เชื่อค่าที่เครื่องผู้เล่นบอก (ไม่รวมแอนิเมชัน) แต่ต่างจากเวลาจริงที่เซิร์ฟเวอร์จับได้ไม่เกิน ANIM_MAX_MS */
  private acceptedSpent(seat: TableSeat, claimed: number | undefined, now: number): number {
    const d = this.data;
    if (!d.clockConfig || !d.state || actorOf(d.state) !== keySide(seat)) return 0;
    const real = Math.max(0, now - d.waitSince);
    const c = typeof claimed === 'number' && Number.isFinite(claimed) ? claimed : real;
    return Math.round(Math.min(real, Math.max(c, real - ANIM_MAX_MS, 0)));
  }

  private apply(action: Action, now: number): Out[] {
    const r = this.tryApply(action, now, 0);
    return r.ok ? r.out : [];
  }

  private tryApply(action: Action, now: number, spent: number): { ok: true; out: Out[] } | { ok: false; code: string; message: string } {
    const d = this.data;
    const { db } = this.deps;
    const prev = d.state!;
    let next: GameState;
    let events: GameEvent[];
    try {
      const r = applyAction(prev, action, db);
      if (!r.ok) return { ok: false, code: r.error.code, message: r.error.message };
      events = [...r.events];
      next = autoAdvance(r.state, events, db);
    } catch {
      // action ที่รูปแบบเพี้ยน (เครื่องที่แก้โค้ด) ห้ามทำให้ห้องล้ม · state เดิมไม่ถูกแก้
      return { ok: false, code: 'BAD_ACTION', message: 'ทำ action นี้ไม่ได้' };
    }
    if (d.clockConfig) d.tally = tallyClock(d.tally, d.clockConfig, timed(action, spent), { turn: prev.turn, turnPlayer: prev.turnPlayer }, next.turn);
    this.count(events, next);
    d.state = next;
    d.actions.push(d.clockConfig ? timed(action, spent) : action);
    d.seq += 1;
    if (next.choice && JSON.stringify(next.choice) !== JSON.stringify(prev.choice)) d.choiceNo += 1;
    // ตอบแล้วถูกถามแบบเดิมอีกครั้ง = คำถามใหม่
    else if (action.type === 'choose') d.choiceNo += 1;
    d.waitSince = now;
    if (next.winner) {
      d.status = 'over';
      if (d.kind === 'ranked') d.unsaved = 0;
    }
    const logFrom = next.log.length >= prev.log.length ? prev.log.length : 0;
    const views = {} as Record<(typeof VIEWERS)[number], ServerMsg>;
    for (const v of VIEWERS) {
      const viewer = asViewer(v);
      d.known[v] = knownAfter(prev, d.known[v], next, events, viewer);
      views[v] = {
        t: 'upd',
        seq: d.seq,
        choiceNo: d.choiceNo,
        status: d.status,
        action,
        state: redactState(next, db, viewer, d.known[v]),
        events: redactEvents(events, next, db, viewer, d.known[v]),
        log: redactEvents(next.log.slice(logFrom), next, db, viewer, d.known[v]),
        logFrom,
        ...(d.clockConfig ? { clock: d.tally } : {}),
        ...(d.status === 'over' ? { decks: this.shownDecks('watch') } : {}),
        ...(v === 'watch' ? {} : this.replay()),
      };
    }
    return { ok: true, out: [...this.seatKeys().map((to) => ({ to, msg: views[keySide(to)] })), { to: 'watch', msg: views.watch }] };
  }

  // ---------------------------------------------------------------- เวลา

  /** เวลาที่ต้องตื่นมาตรวจครั้งถัดไป (null = ไม่ต้อง) */
  nextDeadline(): number | null {
    const d = this.data;
    if (d.status === 'choosing') return d.waitSince + CHOOSE_MS;
    const w = d.status === 'playing' && d.state ? this.waiting() : null;
    return w ? Math.min(w.afkAt, w.clockAt, w.arrangeAt) : null;
  }

  private waiting(): { player: PlayerId; afkAt: number; clockAt: number; arrangeAt: number } | null {
    const d = this.data;
    // Team Battle ยังไม่ใช้กติกาหลุด/จับเวลา
    if (this.seatKeys().length !== 2) return null;
    const player = actorOf(d.state!);
    if (!player) return null;
    return {
      player,
      afkAt: Math.max(d.waitSince, d.activeAt[player] ?? 0) + AFK_MS,
      clockAt: d.clockConfig ? d.waitSince + Math.max(0, clockMin(d.clockConfig, d.tally, player, d.state!.turnPlayer)) + CLOCK_GRACE_MS : Infinity,
      arrangeAt: d.state!.choice?.kind === 'arrange' ? d.waitSince + ARRANGE_MS : Infinity,
    };
  }

  /** ถึงเวลาตรวจ: หมดเวลาเลือกเริ่มก่อน / หลุด / หมดเวลา */
  tick(now: number, online: Online): Out[] {
    const d = this.data;
    if (d.status === 'choosing') {
      if (now < d.waitSince + CHOOSE_MS) return [];
      this.begin(this.deps.random() & 1 ? 'p1' : 'p2', now);
      return this.snapAll(online);
    }
    if (d.status !== 'playing' || !d.state) return [];
    const w = this.waiting();
    if (!w || now < Math.min(w.afkAt, w.clockAt, w.arrangeAt)) return [];
    const c = d.state.choice;
    if (now >= w.arrangeAt && now < Math.min(w.afkAt, w.clockAt) && c?.kind === 'arrange') return this.apply({ type: 'choose', player: c.player, pick: { order: c.cardIds } }, now);
    // หลุดก่อนได้เล่น: แรงก์ = คนที่รอชนะ · Casual / ห้องดวล = ไม่นับผล (เจ้าของโปรเจกต์กำหนด 2026-12-21)
    // แรงก์ที่ไม่เคยต่อเข้าห้องเลย (ยังไม่เห็นคู่แข่ง) = ไม่นับผลเหมือนกัน
    if (now < w.clockAt && !d.acted[w.player] && (d.kind !== 'ranked' || d.activeAt[w.player] === undefined)) {
      return this.voidGame();
    }
    return this.apply({ type: 'concede', player: w.player, timeout: true }, now);
  }

  private voidGame(): Out[] {
    this.data.status = 'void';
    return this.everyone({ t: 'status', status: 'void' });
  }

  /** นับสิ่งที่เกิดขึ้นเข้าภารกิจของแต่ละคน (Team Battle: ทำลาย / ลดไลฟ์ นับให้ทั้งทีม) */
  private count(events: GameEvent[], s: GameState): void {
    // ห้องที่สร้างก่อนมีภารกิจยังไม่มีช่องนี้
    const stats = (this.data.stats ??= {});
    const add = (k: TableSeat, stat: ActStat, n = 1) => this.data.seats[k] && addStats((stats[k] ??= {}), { [stat]: n });
    const by = (cardId: string, stat: ActStat, player = s.cards[cardId]?.owner) => player && add(seatKey(player, s.cards[cardId]?.seat ?? 0), stat);
    const against = (player: PlayerId, stat: ActStat, n = 1) => this.seatKeys().filter((k) => keySide(k) !== player).forEach((k) => add(k, stat, n));
    for (const e of events) {
      if (e.type === 'summoned') by(e.cardId, 'summon', e.player);
      else if (e.type === 'burstActivated') by(e.cardId, 'burst', e.player);
      else if (e.type === 'magicUsed') by(e.cardId, 'magic', e.player);
      else if (e.type === 'nexusDeployed') by(e.cardId, 'nexus', e.player);
      else if (e.type === 'braved') by(e.cardId, 'brave');
      else if (e.type === 'lifeLost') against(e.player, 'life', e.amount);
      else if (e.type === 'destroyed') {
        const c = s.cards[e.cardId];
        const type = c && this.deps.db.find(c.realCardNo ?? c.cardNo)?.type;
        // ทำลายการ์ดของตัวเองไม่นับให้คู่แข่ง
        if (c && (type === 'spirit' || type === 'ultimate') && (!e.bySource || s.cards[e.bySource]?.owner !== c.owner)) against(c.owner, 'destroy');
      }
    }
  }
  /** ของคนนี้ในเกมที่จบ + สีของเด็คที่ใช้ */
  statsOf(k: TableSeat): Stats {
    const out: Stats = { ...this.data.stats?.[k] };
    const deck = (this.data.start.decks[k] ?? []).map((no) => this.deps.db.get(splitFoil(no).cardNo).colors as readonly string[]);
    for (const c of MISSION_COLORS) if (deck.filter((x) => x.includes(c)).length >= COLOR_CARDS) out[`c:${c}`] = 1;
    return out;
  }

  winner(): PlayerId | null {
    return this.data.state?.winner ?? null;
  }
  loser(): PlayerId | null {
    const w = this.winner();
    return w ? opponentOf(w) : null;
  }
}

/** แนบเวลาคิดไว้กับ action (นาฬิกา + Replay อ่าน · engine ไม่อ่าน) */
const timed = (a: Action, ms: number): Action => Object.assign({}, a, { _t: ms });

function blankRound(): Pick<RoomData, 'status' | 'seq' | 'choiceNo' | 'coin' | 'first' | 'start' | 'state' | 'actions' | 'known' | 'tally' | 'waitSince' | 'activeAt' | 'stats' | 'acted' | 'rematch'> {
  return {
    status: 'choosing',
    seq: 0,
    choiceNo: 0,
    coin: 'p1',
    first: null,
    start: { seed: 0, date: 0, decks: {} },
    state: null,
    actions: [],
    known: { p1: [], p2: [], watch: [] },
    tally: newTally(),
    waitSince: 0,
    activeAt: {},
    stats: {},
    acted: {},
    rematch: {},
  };
}
