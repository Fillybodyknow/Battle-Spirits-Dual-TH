import { splitFoil, type CardDatabase, type CardDef, type Step } from '@bs/cards';
import { attackEffectTaxSource } from './rules';
import { normalizeImagine, syncRushEffects, syncWhileFlags, assertUsableCore, checkDepletion, checkLifeZero, destroy, flushDepleting, drawCard, emit, emitStatic, endGame, lifeDamageLeft, loseLife, newCore, payCost, pendBurst, setPhase, swapFoil, trashBannedBraves, type Ctx } from './ctx';
import { destroyCard, destroyTempBraves, enqueue, keywordBraveLost, exhaustHostOnBraveSummon, guardedLifeLoss, flushChoiceHands, queueBurstSetTriggers, fireTriggers, refreshByEffect, newBatch, queueExhaustTriggers, holdExhaustForBlade, queueLifeLostTriggers, queueMagicUsedTriggers, queueSummonTriggers, queueTriggers, resolveChoice, runQueue, handCapPending, handSnap } from './effects';
import { nextRandom, shuffle } from './rng';
import { normalizeSeats } from './seats';
import { burstSetDone } from './seats';
import { activeSeat, allZones, asSeat, ownField, restoreSeats, seatOfCard, seatsOf, teamHand, teamTrash, useSeat, zonesOf } from './seats';
import {
  bravedTaxPool,
  spiritTaxPool,
  handCards,
  lifeShielded,
  attackTaxFor,
  symbolOverrideOf,
  lifeVoidSource,
  lifeMillGuardSource,
  magicCoreTax,
  forcedBlocker,
  attackReserveTaxFor,
  nexusExhaustPayMax,
  summonSurcharge,
  oppReservePaySource,
  fullReductionExhaustSources,
  effectSummonTax,
  coreTaxed,
  coreTaxedCard,
  mergeUnderInto,
  underTaxSource,
  underTotal,
  symbolsZeroCard,
  effectBlocked,
  fieldLockSource,
  fieldRuleSource,
  quickFreeSource,
  magicExhaustPaySources,
  magicBanned,
  magicBurstTax,
  magicSoulPaySource,
  ignoreSummonConditionSource,
  exhaustIgnoreSource,
  hasEvolutionNow,
  summonBanned,
  isSealed,
  summonConditionOk,
  onStageAbilities,
  effectsNegated,
  RuleError,
  activatedSourceCard,
  handMagic,
  activeForcedAttack,
  quickAbility,
  quickSummonExhaust,
  handFreeCostSource,
  summonDestroyReduce,
  lifeDamageCapped,
  lifeDamageCapTotal,
  perAttackLifeCapped,
  lifeImmuneLowCostSource,
  lifeImmuneFromAttackerSource,
  staticSources,
  handCostDeltaSources,
  noReductionBlocked,
  levelBoostSources,
  fieldCost,
  braveBanUnderSource,
  braveFits,
  imagineFreeSides,
  oppSummonLimitFor,
  firstAttackNoExhaustSource,
  blockNoExhaustSource,
  attackAgainOk,
  hostSideTaken,
  imagineSideDef,
  handUseBanned,
  imagineSide,
  isImagine,
  braveIgnoreSource,
  braveRoom,
  noBravingSource,
  braveToSwap,
  blockersFor,
  blockForced,
  canAttackWith,
  magicUsedUp,
  baseCost,
  braveHostOf,
  cardLevel,
  conditionHolds,
  currentBp,
  extraSymbols,
  fail,
  fieldCard,
  isSpiritLike,
  isSpiritCard,
  locateCore,
  minCores,
  summonMinCores,
  payableCost,
  removeCore,
  removeFrom,
  symbolCount,
  forcedAttackers,
  forceAttackHolders,
  attackerUnblockable,
  canBlockExhausted,
  matchesFilter,
  exhaustTaxPool,
  quickAnyCores,
  trashSummonRule,
  activatableAbilities,
  activatableOptions,
  noRefreshSource,
  summonExhaustedSource,
  coreLocked,
  braveSpiritBanSource,
  onceKey,
  coreTakeLock,
  accelAbility,
  accelFreeSource,
  exhaustPaySources,
  accelCostDef,
  accelUsable,
  whileSummoning,
  summonNegatesOppDef,
  millCostReduceAb,
  unblockedVsCostSource,
  adventAbility,
  adventSoulCores,
  adventTargets,
  effectBlocker,
  burstReplaceLocked,
} from './rules';
import {
  DEFAULT_CONFIG,
  PLAYERS,
  opponentOf,
  type Action,
  type ActionResult,
  type GameConfig,
  type GameEvent,
  type GameState,
  type PlayerId,
  type PlayerState,
} from './types';

// ---------------------------------------------------------------- setup

export interface CreateGameOptions {
  db: CardDatabase;
  /** รายการ cardNo ทีละใบ (expandDeck หรือ expandFoilDeck = มีป้ายฟอย) */
  decks: Record<PlayerId, string[]>;
  seed: number;
  config?: Partial<GameConfig>;
  /** ถ้าไม่ระบุ สุ่มด้วย seed (แทนเป่ายิ้งฉุบ) */
  firstPlayer?: PlayerId;
  /** false = ใช้ลำดับเด็คตามที่ส่งมา (ใช้ในเทส); ค่าเริ่มต้น true */
  shuffleDecks?: boolean;
  /** โหมด 2VS2 (กติกา 15): เด็คของคนที่สองในแต่ละทีม (ที่นั่ง 1) · ไม่ระบุ = 1VS1 · ระบุฝั่งเดียว = 1VS2 (อีกฝั่งเล่นคนเดียว) */
  partnerDecks?: Partial<Record<PlayerId, string[]>>;
}

/** 1VS2: ไลฟ์เริ่มต้นของฝั่งที่เล่นคนเดียว */
export const SOLO_LIFE = 10;

const emptyPlayer = (): PlayerState => ({
  deck: [],
  hand: [],
  field: [],
  trashCards: [],
  burst: null,
  life: [],
  reserve: [],
  trashCores: [],
  songs: [],
});

/** เตรียมเกมตามหมวด 5 แล้วเริ่มเทิร์นแรกจนถึง Main Step */
export function createGame(options: CreateGameOptions): { state: GameState; events: GameEvent[] } {
  const { db, decks, seed } = options;
  const config = { ...DEFAULT_CONFIG, ...options.config };

  const s: GameState = {
    config,
    rng: seed | 0,
    turn: 1,
    firstPlayer: 'p1',
    turnPlayer: 'p1',
    phase: 'start',
    battle: null,
    queue: [],
    choice: null,
    pendingBursts: [],
    resume: null,
    burstSetThisTurn: false,
    players: { p1: emptyPlayer(), p2: emptyPlayer() },
    cards: {},
    cores: {},
    nextCoreId: 1,
    winner: null,
    endReason: null,
    log: [],
  };
  const ctx: Ctx = { s, db, events: [] };
  const partners = options.partnerDecks;
  if (partners) {
    s.mode = '2v2';
    for (const player of PLAYERS) {
      if (partners[player]) s.players[player].partner = { deck: [], hand: [], trashCards: [], burst: null, life: [], reserve: [], trashCores: [] };
      else s.solo = player;
    }
  }

  for (const player of PLAYERS) {
    for (const seat of seatsOf(s, player)) {
      const list = seat === 1 ? partners![player]! : decks[player];
      useSeat(s, player, seat);
      for (const x of list) db.get(splitFoil(x).cardNo); // โยน error ถ้าไม่มีการ์ดนี้
      let shuffled = list;
      if (options.shuffleDecks !== false) [shuffled, s.rng] = shuffle(list, s.rng);
      // สร้าง id หลังสับ เพื่อไม่ให้ id เผยลำดับในเด็คลิสต์
      shuffled.forEach((x, i) => {
        const { cardNo, foil } = splitFoil(x);
        const id = seat === 1 ? `${player}b-${i + 1}` : `${player}-${i + 1}`;
        s.cards[id] = { id, cardNo, owner: player, ...(foil ? { foil } : {}), ...(seat ? { seat } : {}), state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
        s.players[player].deck.push(id);
      });

      const p = s.players[player];
      // 1VS2: ฝั่งที่เล่นคนเดียวไลฟ์ 10
      for (let i = 0; i < (s.solo === player ? SOLO_LIFE : config.initialLife); i++) p.life.push(newCore(ctx, player));
      for (let i = 0; i < config.initialReserve; i++) p.reserve.push(newCore(ctx, player));
      p.reserve.push(newCore(ctx, player, true));
      for (let i = 0; i < config.initialHand; i++) drawCard(ctx, player);
    }
    useSeat(s, player, 0);
  }

  let first = options.firstPlayer;
  if (!first) {
    const [r, next] = nextRandom(s.rng);
    s.rng = next;
    first = r < 0.5 ? 'p1' : 'p2';
  }
  s.firstPlayer = first;
  s.turnPlayer = first;
  emit(ctx, { type: 'gameStarted', firstPlayer: first });
  // รีมือ (กติกาเอเทอร์นัล Ver.17.0): ผู้เริ่มก่อน → ผู้เริ่มหลัง ตัดสินใจก่อนเริ่มเทิร์นแรก · โหมดมีเพื่อนร่วมทีมยังไม่รองรับ
  if (config.mulligan && !partners) {
    s.mulligan = [first, opponentOf(first)];
    return { state: s, events: ctx.events };
  }
  beginTurn(ctx);
  return { state: s, events: ctx.events };
}

// ---------------------------------------------------------------- turn flow

/** Start → Core → Draw → Refresh → Main (ยังไม่มีเอฟเฟกต์ จึงเดินอัตโนมัติ) */
function beginTurn(ctx: Ctx): void {
  const { s } = ctx;
  const player = s.turnPlayer;
  const p = s.players[player];
  emit(ctx, { type: 'turnStarted', turn: s.turn, player });
  if (s.lifeDamagedThisTurn?.length) s.lifeDamagedThisTurn = [];

  setPhase(ctx, 'start');
  if (allZones(s, player).every((z) => z.deck.length === 0)) {
    endGame(ctx, opponentOf(player), 'deckOut');
    return;
  }
  // "สตาร์ทสเต็ปของเรา" (ประตูปราสาทแห่งแคว้นบุปผาเหลือง)
  {
    const batch = newBatch(ctx);
    for (const id of [...p.field]) queueTriggers(ctx, id, 'startStep', batch);
    // "สตาร์ทสเต็ปของคู่แข่ง" (BS08 Showdown)
    for (const id of [...s.players[opponentOf(player)].field]) queueTriggers(ctx, id, 'oppStartStep', batch);
    queueOppStepStart(ctx, batch);
  }
  if (s.queue.length > 0) {
    runQueue(ctx);
    if (s.winner) return;
    if (s.choice) {
      s.resume = 'afterStart';
      return;
    }
  }
  afterStart(ctx);
}

/** ('ownStepStart' = P16 อุโรโวเรียส-สการ์เล็ต "เมื่อเริ่มแต่ละสเต็ปของเรา") */
/** BS27 อุโรโวเรียส: "เมื่อเริ่มแต่ละสเต็ปของคู่แข่ง" (การ์ดบนสนามของฝ่ายที่ไม่ใช่เจ้าของเทิร์น) */
function queueOppStepStart(ctx: Ctx, batch: number = newBatch(ctx)): void {
  for (const id of [...ctx.s.players[ctx.s.turnPlayer].field]) queueTriggers(ctx, id, 'ownStepStart', batch);
  for (const id of [...ctx.s.players[opponentOf(ctx.s.turnPlayer)].field]) queueTriggers(ctx, id, 'oppStepStart', batch);
}

/** Core Step → Draw Step (ต่อจาก Start Step) */
function afterStart(ctx: Ctx): void {
  const { s } = ctx;
  const player = s.turnPlayer;
  const p = s.players[player];
  setPhase(ctx, 'core');
  queueOppStepStart(ctx);
  // "เมื่อเริ่มแต่ละสเต็ปของคู่แข่ง" ทำงานในคอร์สเต็ป (เดิมเลื่อนไปดรอว์สเต็ป · ผู้เล่นรายงาน 86.8.5: อุโรโวเรียสทำงาน 2 ครั้งติดกัน)
  if (s.queue.length > 0) {
    runQueue(ctx);
    if (s.winner) return;
    if (s.choice) {
      s.resume = 'coreStepBody';
      return;
    }
  }
  coreStepBody(ctx);
}

/** คอร์สเต็ป (หลังเอฟเฟกต์ "เมื่อเริ่มสเต็ป") → ดรอว์สเต็ป */
function coreStepBody(ctx: Ctx): void {
  const { s } = ctx;
  const player = s.turnPlayer;
  const p = s.players[player];
  const coresBefore = new Set(p.reserve);
  if (!(s.turn === 1 && s.config.firstPlayerSkipsCoreStep)) {
    // 2VS2: ทั้งสองคนในทีมได้คอร์ (กติกา 15 ข้อ 3)
    for (const seat of seatsOf(s, player)) {
      asSeat(s, player, seat, () => {
        // 1VS2: ฝั่งที่เล่นคนเดียวได้คอร์ +2
        for (let i = 0; i < (s.solo === player ? 2 : 1); i++) {
          const coreId = newCore(ctx, player);
          p.reserve.push(coreId);
          emit(ctx, { type: 'coreGained', player, coreId });
        }
      });
    }
  }

  // BS13 เจียส: "คอร์สเต็ปของเรา: คอร์ที่ได้รับ +N" (คอร์ไปที่รีเสิร์ฟของเจ้าของการ์ด)
  const coreStackSeen = new Set<string>();
  if (!(s.turn === 1 && s.config.firstPlayerSkipsCoreStep)) {
    for (const id of [...p.field]) {
      if (effectsNegated(s, ctx.db, id)) continue;
      const level = cardLevel(s, ctx.db, id);
      for (const ab of ctx.db.get(s.cards[id]!.cardNo).abilities) {
        if (ab.kind !== 'coreStepBonus' || !ab.levels.includes(level) || !conditionHolds(s, id, ab.if, false, false, ctx.db)) continue;
        // BS17 อาร์เชีย: ไม่แสดงผลซ้ำซ้อน
        if (ab.noStack) {
          const key = ctx.db.get(s.cards[id]!.cardNo).name + '|' + ab.source;
          if (coreStackSeen.has(key)) continue;
          coreStackSeen.add(key);
        }
        emitStatic(ctx, { cardId: id, source: ab.source });
        asSeat(s, player, seatOfCard(s.cards[id]!), () => {
          for (let i = 0; i < ab.amount; i++) {
            const coreId = newCore(ctx, player);
            p.reserve.push(coreId);
            emit(ctx, { type: 'coreGained', player, coreId });
          }
        });
      }
    }
  }

  // BS19 งานเลี้ยงแห่งป่าขนม: ไลฟ์ไม่เกิน N = นำคอร์ที่ได้ 1 เม็ดไปวางไลฟ์แทนรีเสิร์ฟได้
  if (!(s.turn === 1 && s.config.firstPlayerSkipsCoreStep)) {
    const src = p.reserve.some((c) => !coresBefore.has(c)) ? staticSources(s, ctx.db, [player], 'coreStepToLife')[0] : undefined;
    const ab = src ? ctx.db.get(s.cards[src.cardId]!.cardNo).abilities.find((a) => a.kind === 'coreStepToLife' && a.source === src.source) : undefined;
    if (src && ab?.kind === 'coreStepToLife' && p.life.length <= ab.maxLife) {
      enqueue(ctx, {
        controller: player,
        sourceId: src.cardId,
        source: src.source,
        steps: [{ do: 'chooseOne', options: [{ label: 'นำคอร์ที่ได้จากคอร์สเต็ป 1 เม็ดไปวางที่ไลฟ์แทนรีเสิร์ฟ', steps: [{ do: 'reserveToLife', count: 1 }] }, { label: 'ไม่ใช้ (รับคอร์ตามปกติ)', steps: [] }] }],
        paidWithSoul: false,
        trashWhenDone: false,
      });
    }
  }

  // BS27 ป่าแห่งสายลมไม่หยุดพัด: สามารถไม่รับคอร์จากคอร์สเต็ปนี้ เพื่อจั่วการ์ด 1 ใบ (ไม่ซ้ำซ้อน = ใบเดียว)
  if (!(s.turn === 1 && s.config.firstPlayerSkipsCoreStep)) {
    const gained = p.reserve.filter((c) => !coresBefore.has(c));
    const src = gained.length > 0 ? staticSources(s, ctx.db, [player], 'coreStepDraw')[0] : undefined;
    if (src) {
      enqueue(ctx, {
        controller: player,
        sourceId: src.cardId,
        source: src.source,
        steps: [
          {
            do: 'chooseOne',
            options: [
              { label: `ไม่รับคอร์จากคอร์สเต็ป (${gained.length} เม็ดกลับวอยด์): เราจั่วการ์ด 1 ใบ`, steps: [{ do: 'returnCoresToVoid', coreIds: gained }, { do: 'draw', count: 1 }] },
              { label: 'ไม่ใช้ (รับคอร์ตามปกติ)', steps: [] },
            ],
          },
        ],
        paidWithSoul: false,
        trashWhenDone: false,
      });
    }
  }

  // BS25 ทวีปพลิกผัน: "คอร์สเต็ปของเรา: …" (ข้ามคอร์สเต็ปในเทิร์นแรก = ไม่ทำงาน)
  if (!(s.turn === 1 && s.config.firstPlayerSkipsCoreStep)) {
    const batch = newBatch(ctx);
    const before = s.queue.length;
    for (const id of [...p.field]) queueTriggers(ctx, id, 'coreStep', batch);
    for (const q of s.queue.slice(before)) q.inCoreStep = true;
  }

  setPhase(ctx, 'draw');
  queueOppStepStart(ctx);
  queueBeforeDraw(ctx);
  if (s.queue.length > 0) {
    runQueue(ctx);
    if (s.winner) return;
    if (s.choice) {
      s.resume = 'drawStepStart';
      return;
    }
  }
  startDraw(ctx);
}

/** เอฟเฟกต์ที่ทำก่อนจั่วของ Draw Step (ทิ้งการ์ดในมือเพื่อจั่วเพิ่ม / "แทนการจั่ว" / 2VS2 จั่วเพิ่ม) · ใช้กับดรอว์สเต็ปเพิ่มด้วย */
function queueBeforeDraw(ctx: Ctx): void {
  const { s } = ctx;
  const player = s.turnPlayer;
  const p = s.players[player];
  // เกิดพร้อมกันทั้งหมด = ผู้เล่นเลือกลำดับ (เช่น "แทนการจั่ว" ก่อน แล้วจั่วเพิ่มของร็อคแฮนด์ใช้ไม่ได้)
  const batch = newBatch(ctx);
  // BS16 ไอนี่: การ์ดในมือที่ทิ้งเพื่อจำนวนจั่ว +N
  for (const id of [...p.hand]) {
    if ((s.shownCards ?? []).includes(id)) continue;
    const d = ctx.db.get(s.cards[id]!.cardNo);
    const ab = d.abilities.find((a) => a.kind === 'handDrawBoost');
    if (ab?.kind !== 'handDrawBoost') continue;
    enqueue(ctx, {
      controller: player,
      sourceId: id,
      source: ab.source,
      steps: [{ do: 'chooseOne', options: [{ label: `ทิ้ง ${d.name}: จำนวนจั่ว +${ab.amount}`, if: { not: { drawStepReplaced: true } }, steps: [{ do: 'discard', count: 1, filter: { names: [d.name] } }, { do: 'addDrawStepDraw', amount: ab.amount }] }, { label: 'ไม่ใช้', steps: [] }] }],
      paidWithSoul: false,
      trashWhenDone: false,
      batch,
    });
  }
  // เอฟเฟกต์ "ดรอว์สเต็ปของเรา" ที่ทำก่อนจั่ว (ร็อคแฮนด์: ทิ้งการ์ดเพื่อจั่วเพิ่ม)
  for (const id of p.field) {
    // การ์ดที่ถูกปิดเอฟเฟกต์ (No.38 เลิฟพรินเซส ฯลฯ) = เอฟเฟกต์ดรอว์สเต็ปไม่ทำงาน (ผู้เล่นรายงาน 86.0.0)
    if (effectsNegated(s, ctx.db, id)) continue;
    const level = cardLevel(s, ctx.db, id);
    for (const ab of ctx.db.get(s.cards[id]!.cardNo).abilities) {
      if (ab.kind !== 'drawStep' || !ab.before || !ab.levels.includes(level)) continue;
      enqueue(ctx, { controller: player, sourceId: id, source: ab.source, steps: [...ab.before], paidWithSoul: false, trashWhenDone: false, batch });
    }
  }
  // 2VS2: จั่วเพิ่มของดรอว์สเต็ปจากการ์ดบนสนาม = เจ้าของการ์ดเลือกว่าใครในทีมจั่ว (ถามก่อนจั่ว: step addDrawStepDraw)
  if (p.partner) {
    const stacked = new Set<string>();
    for (const id of p.field) {
      if (effectsNegated(s, ctx.db, id)) continue;
      const level = cardLevel(s, ctx.db, id);
      for (const ab of ctx.db.get(s.cards[id]!.cardNo).abilities) {
        if (ab.kind !== 'drawStep' || !ab.levels.includes(level) || ab.extraDraw.length === 0) continue;
        if (ab.noStack) {
          const key = `${ctx.db.get(s.cards[id]!.cardNo).name}:${ab.source}`;
          if (stacked.has(key)) continue;
          stacked.add(key);
        }
        const amount = ab.extraDraw.filter((x) => conditionHolds(s, id, x.if, false, false, ctx.db)).reduce((n, x) => n + x.amount, 0);
        if (amount !== 0) enqueue(ctx, { controller: player, sourceId: id, source: ab.source, steps: [{ do: 'addDrawStepDraw', amount }], paidWithSoul: false, trashWhenDone: false });
      }
    }
  }
}

/** Draw Step: รอกดจั่ว (หน้าเว็บ) หรือจั่วเลย */
function startDraw(ctx: Ctx): void {
  const { s } = ctx;
  const player = s.turnPlayer;
  // 2VS2 (ฝั่งที่มีเพื่อนร่วมทีม): จั่วอัตโนมัติ ไม่ต้องรอใครกด (เจ้าของโปรเจกต์กำหนด) · 1VS2 ฝั่งที่เล่นคนเดียวยังกดจั่วเอง
  // ไม่มีอะไรให้จั่ว (สลากสืบทอดบัลลังก์: ทิ้งใบบนสุดเด็ค "แทนการจั่ว") = ไม่ต้องรอกดจั่ว
  const base = s.drawStepReplaced?.includes(0) && !s.players[player].partner ? 0 : (s.solo === player ? 2 : 1) + (s.drawStepExtra ?? 0);
  const extraDraw = !s.drawStepReplaced?.length && s.players[player].field.some((id) => {
    if (effectsNegated(s, ctx.db, id)) return false;
    const level = cardLevel(s, ctx.db, id);
    return ctx.db.get(s.cards[id]!.cardNo).abilities.some((ab) => ab.kind === 'drawStep' && ab.levels.includes(level) && ab.extraDraw.length > 0);
  });
  if (s.config.manualDraw && !s.players[player].partner && (base > 0 || extraDraw)) {
    // รอผู้เล่นกดจั่ว (action 'drawStep')
    s.awaitingDraw = player;
    return;
  }
  continueDraw(ctx);
}

/** จั่วของ Draw Step แล้วเดินต่อไป Refresh → Main */
function continueDraw(ctx: Ctx): void {
  const { s } = ctx;
  drawStep(ctx);
  if (s.choice) {
    s.resume = 'afterDraw'; // เดินต่อเมื่อผู้เล่นเลือกเสร็จ (ดู applyAction)
    return;
  }
  afterDraw(ctx);
}

/** Draw Step: จั่ว 1 ใบ + เอฟเฟกต์ "ดรอว์สเต็ปของเรา" ของการ์ดบนสนาม แล้วทำ after (ถ้ามี) */
function drawStep(ctx: Ctx): void {
  const { s, db } = ctx;
  const player = s.turnPlayer;
  // 1VS2: ฝั่งที่เล่นคนเดียวจั่ว 2 ใบ
  let count = (s.solo === player ? 2 : 1) + (s.drawStepExtra ?? 0);
  // BSC05 ฟลาม X: เทิร์นนี้จั่วการ์ดไม่ได้
  if ((s.drawBans ?? []).some((b) => b.player === player && b.turn === s.turn)) count = -99;
  delete s.drawStepExtra;
  const team = !!s.players[player].partner;
  const perSeat = s.drawStepExtraSeats ?? [0, 0];
  delete s.drawStepExtraSeats;
  // "แทนการจั่ว": ที่นั่งนั้นไม่จั่วเลยในดรอว์สเต็ปนี้ (รวมจั่วเพิ่ม)
  const replaced = s.drawStepReplaced ?? [];
  delete s.drawStepReplaced;
  const after: { sourceId: string; steps: Step[] }[] = [];
  const stacked = new Set<string>();
  for (const id of s.players[player].field) {
    if (effectsNegated(s, db, id)) continue;
    const level = cardLevel(s, db, id);
    for (const ab of db.get(s.cards[id]!.cardNo).abilities) {
      if (ab.kind !== 'drawStep' || !ab.levels.includes(level)) continue;
      // "เอฟเฟกต์นี้ไม่แสดงผลซ้ำซ้อน" (เลิฟวิสต้อม): ชื่อเดียวกันนับครั้งเดียว
      if (ab.noStack) {
        const key = `${db.get(s.cards[id]!.cardNo).name}:${ab.source}`;
        if (stacked.has(key)) continue;
        stacked.add(key);
      }
      // 2VS2: จั่วเพิ่มถามไปแล้วก่อนจั่ว (afterStart) อยู่ใน drawStepExtraSeats
      if (team && ab.extraDraw.length > 0 && !ab.after) continue;
      const gained = team ? 0 : ab.extraDraw.filter((x) => conditionHolds(s, id, x.if, false, false, db)).reduce((n, x) => n + x.amount, 0);
      // จั่วเพิ่มแบบมีเงื่อนไขที่ไม่ครบ (เลิฟวิสต้อม: แทรชไม่ถึง 10 ใบ) = ไม่ทำงาน ไม่ต้องประกาศ (ผู้เล่นรายงาน 86.2.0)
      if (!team && ab.extraDraw.length > 0 && gained === 0 && !ab.after) continue;
      emit(ctx, { type: 'abilityTriggered', cardId: id, source: ab.source });
      count += gained;
      if (ab.after) after.push({ sourceId: id, steps: ab.after });
    }
  }
  // 2VS2: ทั้งสองคนจั่ว 1 ใบ + จั่วเพิ่มที่เจ้าของเอฟเฟกต์เลือกให้ที่นั่งนั้น
  for (const seat of seatsOf(s, player)) asSeat(s, player, seat, () => {
    const n = replaced.includes(team ? seat : 0) ? 0 : team ? count + (perSeat[seat] ?? 0) : count;
    for (let i = 0; i < n; i++) drawCard(ctx, player);
  });
  for (const a of after) {
    enqueue(ctx, { controller: player, sourceId: a.sourceId, steps: [...a.steps], paidWithSoul: false, trashWhenDone: false });
  }
  runQueue(ctx);
}

/** Refresh Step → Main Step */
function afterDraw(ctx: Ctx): void {
  const { s } = ctx;
  const player = s.turnPlayer;
  // ไทดัล-บลู (Soul Drive): เทิร์นนี้ข้ามรีเฟรชสเต็ป / เมนสเต็ป
  const skip = (s.skipSteps ?? []).filter((x) => x.player === player && x.turn === s.turn).flatMap((x) => x.steps);
  if (skip.includes('refresh')) setPhase(ctx, 'refresh');
  else {
    // "เมื่อเริ่มแต่ละสเต็ปของคู่แข่ง" ทำงานในรีเฟรชสเต็ปก่อนฟื้นสภาพ (เดิมเลื่อนไปเมนสเต็ป)
    setPhase(ctx, 'refresh');
    queueOppStepStart(ctx);
    if (s.queue.length > 0) {
      runQueue(ctx);
      if (s.winner) return;
      if (s.choice) {
        s.resume = 'refreshStepBody';
        return;
      }
    }
    refreshStep(ctx, true);
  }
  afterRefresh(ctx);
}

/** หลังรีเฟรชสเต็ป → เมนสเต็ป */
function afterRefresh(ctx: Ctx): void {
  const { s } = ctx;
  const player = s.turnPlayer;
  const skip = (s.skipSteps ?? []).filter((x) => x.player === player && x.turn === s.turn).flatMap((x) => x.steps);
  if (skip.includes('main')) {
    enterAttackStep(ctx, player);
    return;
  }
  setPhase(ctx, 'main');
  // "เมื่อเริ่มเมนสเต็ปของเรา" (BS08 No.15 นิวลากูน)
  const batch = newBatch(ctx);
  for (const id of [...s.players[player].field]) queueTriggers(ctx, id, 'ownMainStepStart', batch);
  // BS11 โททอลซอง: "เมื่อเริ่มเมนสเต็ปของคู่แข่ง"
  for (const id of [...s.players[player === 'p1' ? 'p2' : 'p1'].field]) queueTriggers(ctx, id, 'oppMainStepStart', batch);
  queueOppStepStart(ctx, batch);
  runQueue(ctx);
}

/** Refresh Step ของผู้เล่นเทิร์น (ใช้ซ้ำกับ "เข้า [รีเฟรชสเต็ปของเรา] อีก 1 ครั้ง") */
function refreshStep(ctx: Ctx, started = false): void {
  const { s } = ctx;
  const player = s.turnPlayer;
  const p = s.players[player];
  // started = เข้าสเต็ปและทำเอฟเฟกต์ "เมื่อเริ่มสเต็ป" ไปแล้ว (afterDraw)
  if (!started) {
    setPhase(ctx, 'refresh');
    queueOppStepStart(ctx);
  }
  // ฟื้นสภาพไม่ได้: ถูกล็อกด้วยเอฟเฟกต์ (เคล็ดวิชาปลดปล่อยพสุธา) / เอฟเฟกต์ของคู่แข่งบนสนาม (โซอุม)
  const locks = s.refreshLocks ?? [];
  const opp = s.players[opponentOf(player)];
  /** การ์ดของคู่แข่งที่ทำให้การ์ดนี้ฟื้นสภาพไม่ได้ (โซอุม) */
  // BS13: ตรวจเงื่อนไข (Six Heaven's Rush) และเอฟเฟกต์ที่ถูกลบล้างด้วย
  const noRefreshBy = (id: string) => noRefreshSource(s, ctx.db, id, false);
  // BS23 อควา-เอลิซิออน: สปิริตที่ไม่ได้รวมร่างฟื้นสภาพได้เพียง 1 ตัว และเน็กซัสฟื้นสภาพไม่ได้
  const limit = staticSources(s, ctx.db, ['p1', 'p2'], 'refreshStepLimit').find((src) => {
    if (s.cards[src.cardId]!.owner === player) return true;
    const a = ctx.db.get(s.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'refreshStepLimit' && x.source === src.source);
    return a?.kind === 'refreshStepLimit' && !!a.bothPlayers;
  });
  const unbraved = (id: string) => ['spirit', 'brave'].includes(ctx.db.get(s.cards[id]!.cardNo).type) && s.cards[id]!.braves.length === 0;
  // ตัวที่ได้ฟื้นสภาพ 1 ตัว: เจ้าของเทิร์นเลือกเอง (มีตัวเดียว = ฟื้นทันที · หลายตัว = ถามด้วย step refreshStepPick)
  const pickable = limit ? p.field.filter((id) => unbraved(id) && s.cards[id]!.state === 'exhausted' && !locks.includes(id) && !noRefreshBy(id)) : [];
  const allowed = pickable.length === 1 ? pickable[0] : undefined;
  if (limit && pickable.length > 1) enqueue(ctx, { controller: player, sourceId: limit.cardId, steps: [{ do: 'refreshStepPick', ids: pickable }], paidWithSoul: false, trashWhenDone: false });
  for (const id of p.field) {
    if (locks.includes(id)) continue;
    if (limit && s.cards[id]!.state === 'exhausted' && (ctx.db.get(s.cards[id]!.cardNo).type === 'nexus' || (unbraved(id) && id !== allowed))) {
      emitStatic(ctx, limit);
      continue;
    }
    const by = noRefreshBy(id);
    // เสื่อมสภาพอยู่แล้วฟื้นไม่ได้เพราะโซอุม → เรืองแสงโซอุม
    if (by) {
      if (s.cards[id]!.state === 'exhausted') emitStatic(ctx, by);
      continue;
    }
    s.cards[id]!.state = 'refresh';
  }
  if (locks.length > 0) s.refreshLocks = locks.filter((id) => s.cards[id]!.owner !== player);
  // P16 บรัม-ซันด์-นัวร์: รีเฟรชสเต็ปนี้คอร์ในแทรชกลับรีเสิร์ฟไม่ได้ (ครั้งเดียว)
  if (s.trashCoreLocks?.includes(player)) s.trashCoreLocks = s.trashCoreLocks.filter((x) => x !== player);
  else
    for (const z of allZones(s, player)) {
      z.reserve.push(...z.trashCores);
      z.trashCores = [];
    }
  emit(ctx, { type: 'refreshed', player });
  // BS16 เวลซันดี: รีเฟรชสเต็ปของคู่แข่ง เราก็ทำรีเฟรชสเต็ปด้วย
  const other = opponentOf(player);
  const withOpp = staticSources(s, ctx.db, [other], 'refreshWithOpponent')[0];
  if (withOpp) {
    emitStatic(ctx, withOpp);
    for (const id of s.players[other].field) {
      if ((s.refreshLocks ?? []).includes(id) || noRefreshSource(s, ctx.db, id, false)) continue;
      s.cards[id]!.state = 'refresh';
    }
    for (const z of allZones(s, other)) {
      z.reserve.push(...z.trashCores);
      z.trashCores = [];
    }
    emit(ctx, { type: 'refreshed', player: other });
  }
}

/** เข้าแอทแท็คสเต็ป: "เมื่อเริ่มแอทแท็คสเต็ปของเรา/คู่แข่ง" */
function enterAttackStep(ctx: Ctx, player: PlayerId): void {
  setPhase(ctx, 'attack');
  // BS26 ไฮเพรสเชอร์ / อีเกรต: ล็อกหมดเมื่อเริ่มแอทแท็คสเต็ปของเจ้าของการ์ด
  if (ctx.s.refreshLocksUntilAttack?.length) {
    ctx.s.refreshLocksUntilAttack = ctx.s.refreshLocksUntilAttack.filter((l) => ctx.s.cards[l.cardId]?.owner !== player);
    if (ctx.s.refreshLocksUntilAttack.length === 0) delete ctx.s.refreshLocksUntilAttack;
  }
  const batch = newBatch(ctx);
  // BSC22 รีเทิร์นดรอว์: การ์ดในแทรชที่มี trigger zone 'trash' ทำงานด้วย
  for (const id of [...ctx.s.players[player].field, ...teamTrash(ctx.s, player)]) queueTriggers(ctx, id, 'ownAttackStepStart', batch);
  // BS35 มาจิกโรป: การ์ดในมือที่มี trigger zone 'hand' ทำงานด้วย (ใช้เมจิคจากมือ)
  for (const id of [...ctx.s.players[opponentOf(player)].field, ...teamHand(ctx.s, opponentOf(player))]) queueTriggers(ctx, id, 'oppAttackStepStart', batch);
  queueOppStepStart(ctx, batch);
  runQueue(ctx);
}

/**
 * จบแอทแท็คสเต็ปของเรา: "หลังจากจบสเต็ป เข้า [รีเฟรชสเต็ป]/[แอทแท็คสเต็ป] อีก 1 ครั้ง" (แจนนู-ดรานิเอส) แล้วไปเอนด์สเต็ป
 */
function afterAttackStep(ctx: Ctx): void {
  const { s, db } = ctx;
  const player = s.turnPlayer;
  for (const id of [...s.players[player].field]) {
    if (!s.players[player].field.includes(id) || effectsNegated(s, db, id)) continue;
    const lv = cardLevel(s, db, id);
    const def = db.get(s.cards[id]!.cardNo);
    for (const ab of def.abilities) {
      if (ab.kind !== 'extraSteps' || !ab.levels.includes(lv) || !conditionHolds(s, id, ab.if, false, false, db)) continue;
      const key = `${player}:${def.name}:${ab.source}`;
      const nameKey = onceKey(s, db, id, '@extra' + ab.source);
      const used = ab.once === 'turn' ? s.cards[id]!.usedThisTurn.includes(ab.source) || (!!ab.onceByName && (s.usedOncePerTurn ?? []).includes(nameKey)) : (s.usedOncePerGame ?? []).includes(key);
      if (used) continue;
      if (ab.once === 'turn') {
        s.cards[id]!.usedThisTurn.push(ab.source);
        if (ab.onceByName) s.usedOncePerTurn = [...(s.usedOncePerTurn ?? []), nameKey];
      }
      else s.usedOncePerGame = [...(s.usedOncePerGame ?? []), key];
      emit(ctx, { type: 'abilityTriggered', cardId: id, source: ab.source });
      for (const st of ab.steps) {
        emit(ctx, { type: 'extraStep', player, step: st, cardId: id });
        if (st === 'refresh') refreshStep(ctx);
        if (st === 'draw') {
          // ดรอว์สเต็ปเพิ่ม: เอฟเฟกต์ก่อนจั่ว ("แทนการจั่ว" ทุ่งหญ้าเหล็กกล้าซิกซาร์ล ฯลฯ · รายงานผู้เล่น 83.0.0) + จั่ว + เอฟเฟกต์ "ดรอว์สเต็ปของเรา" แล้วไปเอนด์สเต็ป
          setPhase(ctx, 'draw');
          queueBeforeDraw(ctx);
          if (s.queue.length > 0) {
            runQueue(ctx);
            if (s.winner) return;
            if (s.choice) {
              s.resume = 'extraDrawBefore';
              return;
            }
          }
          drawStep(ctx);
          if (s.winner) return;
          if (s.choice) {
            s.resume = 'extraDraw';
            return;
          }
        }
      }
      if (ab.steps.includes('attack')) {
        enterAttackStep(ctx, player);
        return;
      }
    }
  }
  endTurn(ctx);
}

function endTurn(ctx: Ctx): void {
  const { s } = ctx;
  setPhase(ctx, 'end');
  // "เอนด์สเต็ปของเรา"
  const batch = newBatch(ctx);
  for (const id of [...s.players[s.turnPlayer].field, ...teamTrash(s, s.turnPlayer)]) queueTriggers(ctx, id, 'endStep', batch);
  for (const id of [...s.players[opponentOf(s.turnPlayer)].field]) queueTriggers(ctx, id, 'oppEndStep', batch);
  queueOppStepStart(ctx, batch);
  // BS29 แคสซิโอเปียซีล: คอร์ข้างเด็ค 1 เม็ดไปรีเสิร์ฟ
  if (s.players[s.turnPlayer].sideCores?.length) enqueue(ctx, { controller: s.turnPlayer, sourceId: s.players[s.turnPlayer].sideCoresBy!, steps: [{ do: 'sideCoreToReserve' }], paidWithSoul: false, trashWhenDone: false, announce: false, batch });
  // BS14 เฟรยา: "เมื่อจบเทิร์นนี้, ..." (เอฟเฟกต์ที่ทำงานไปแล้วในเทิร์นนี้)
  for (const t of s.turnTriggers ?? []) {
    if (t.on !== 'turnEnd' || t.turn !== s.turn) continue;
    enqueue(ctx, { controller: t.player, sourceId: t.sourceId, steps: [...t.steps], paidWithSoul: t.paidWithSoul, trashWhenDone: false, batch });
  }
  if (s.queue.length > 0) {
    runQueue(ctx);
    if (s.winner) return;
    if (s.choice) {
      s.resume = 'endTurn';
      return;
    }
  }
  finishTurn(ctx);
}

/** ส่งเทิร์นให้อีกฝ่าย */
function finishTurn(ctx: Ctx): void {
  const { s } = ctx;
  // PB13 กราวนด์-ออฟ-โรโร: เริ่มเกมใหม่ก่อนผลท้ายเทิร์นอื่น
  if (s.restartNow) {
    restartGame(ctx);
    return;
  }
  // BS29 แคสซิโอเปียซีล: เอนด์สเต็ปของผู้ควบคุมผ่านไป 1 ครั้ง
  if (s.refreshLocksGame?.some((l) => l.endSteps && l.player === s.turnPlayer)) {
    s.refreshLocksGame = s.refreshLocksGame.map((l) => (l.endSteps && l.player === s.turnPlayer ? { ...l, endSteps: l.endSteps - 1 } : l)).filter((l) => l.endSteps !== 0);
    if (s.refreshLocksGame.length === 0) delete s.refreshLocksGame;
  }
  // BS24 มาร์สบริงเกอร์: เมื่อจบเทิร์นของเรา ฟื้นสภาพอัลติเมท 3 ตัว แล้วทำแอทแท็คสเต็ป + เอนด์สเต็ปอีกครั้งได้
  const ex = s.turnEndExtra;
  if (ex && ex.turn === s.turn && ex.player === s.turnPlayer) {
    delete s.turnEndExtra;
    enqueue(ctx, {
      controller: ex.player,
      sourceId: ex.sourceId,
      steps: [
        { do: 'refreshChosenAlly', filter: { types: ['ultimate'] }, count: 3 },
        { do: 'chooseOne', options: [{ label: 'ทำแอทแท็คสเต็ปและเอนด์สเต็ปอีกครั้ง', steps: [{ do: 'extraAttackEndSteps' }] }, { label: 'ไม่ทำ', steps: [] }] },
      ],
      paidWithSoul: false,
      trashWhenDone: false,
    });
    runQueue(ctx);
    if (s.winner) return;
    if (s.choice) {
      s.resume = 'turnEndExtra';
      return;
    }
    turnEndExtraDone(ctx);
    return;
  }
  passTurn(ctx);
}

/** BS24 มาร์สบริงเกอร์: เลือกทำแอทแท็คสเต็ปเพิ่ม = เข้าแอทแท็คสเต็ป (จบแล้วไปเอนด์สเต็ปตามปกติ) ไม่งั้นส่งเทิร์น */
function turnEndExtraDone(ctx: Ctx): void {
  const { s } = ctx;
  if (s.extraAttackPending) {
    const src = s.extraAttackPending;
    delete s.extraAttackPending;
    emit(ctx, { type: 'extraStep', player: s.turnPlayer, step: 'attack', cardId: src });
    enterAttackStep(ctx, s.turnPlayer);
    return;
  }
  passTurn(ctx);
}

/**
 * PB13 กราวนด์-ออฟ-โรโร: เริ่มเกมใหม่ตั้งแต่เทิร์น 1 (Q&A ทางการ Q24452–24456)
 *  - การ์ดทุกใบในทุกโซน (มือ/นอกมือ/แทรช/เบิร์ส/สนาม/เบรฟ/การ์ดใต้) กลับเข้าเด็คของเจ้าของแล้วสับ · การ์ดที่ออกจากเกมคงเดิม
 *  - คอร์ที่ไม่ใช่ไลฟ์กลับวอยด์ · ทุกคนได้คอร์ 6 เม็ดในรีเสิร์ฟ (มีโซลคอร์ = โซลคอร์ 1 + คอร์ปกติ 5) · ไลฟ์คงเดิม
 *  - จั่ว 2 ใบ · สุ่มผู้เล่นก่อน · เทิร์น 1 (ข้ามคอร์สเต็ป/แอทแท็คสเต็ปตามปกติของเทิร์นแรก) · ผลค้างทั้งหมดของเกมเดิมหาย
 */
function restartGame(ctx: Ctx): void {
  const { s } = ctx;
  const sourceId = s.restartNow!;
  restoreSeats(s);
  // การ์ดที่อยู่ในโซนใดโซนหนึ่ง (ไล่เบรฟ / การ์ดใต้ / การ์ดต้นทาง Advent ด้วย)
  const ids = new Set<string>();
  const add = (id?: string | null) => {
    if (!id || ids.has(id) || !s.cards[id]) return;
    ids.add(id);
    const c = s.cards[id]!;
    for (const x of [...c.braves, ...(c.under ?? []), ...(c.advented ?? [])]) add(x);
  };
  for (const p of PLAYERS) {
    for (const z of allZones(s, p)) for (const id of [...z.deck, ...z.hand, ...z.trashCards, z.burst, ...(z.songs ?? []), ...(z.fieldMagics ?? [])]) add(id);
    s.players[p].field.forEach(add);
  }
  (s.depleting ?? []).forEach(add);
  // คอร์: ไลฟ์คงเดิม ที่เหลือกลับวอยด์ (จำโซลคอร์ของแต่ละที่นั่งไว้คืนให้)
  const life = new Set(PLAYERS.flatMap((p) => allZones(s, p).flatMap((z) => z.life)));
  const souls = new Map<string, (typeof s.cores)[string]>();
  for (const c of Object.values(s.cores)) {
    if (life.has(c.id)) continue;
    if (c.isSoul) souls.set(c.owner + ':' + (c.seat ?? 0), c);
    delete s.cores[c.id];
  }
  // การ์ด: คืนเป็นการ์ดจริง สภาพเริ่มต้น
  const decks = new Map<string, string[]>();
  for (const id of ids) {
    const c = s.cards[id]!;
    s.cards[id] = { id, cardNo: c.realCardNo ?? c.cardNo, owner: c.owner, ...(c.foil ? { foil: c.foil } : {}), ...(c.seat ? { seat: c.seat } : {}), state: 'refresh', cores: [], turnBp: 0, usedThisTurn: [], braves: [] };
    const key = c.owner + ':' + (c.seat ?? 0);
    decks.set(key, [...(decks.get(key) ?? []), id]);
  }
  // ล้างสถานะของเกมเดิมทั้งหมด (ผลในเทิร์น/ในเกม การต่อสู้ คิว ฯลฯ)
  const keep = new Set(['config', 'rng', 'cards', 'cores', 'nextCoreId', 'log', 'mode', 'solo', 'players']);
  for (const k of Object.keys(s)) if (!keep.has(k)) delete (s as unknown as Record<string, unknown>)[k];
  Object.assign(s, { turn: 1, phase: 'start', battle: null, queue: [], choice: null, pendingBursts: [], resume: null, burstSetThisTurn: false, winner: null, endReason: null, restartUsed: true });
  for (const p of PLAYERS) {
    s.players[p].field = [];
    for (const seat of seatsOf(s, p)) {
      const z = zonesOf(s, p, seat);
      const key = p + ':' + seat;
      [z.deck, s.rng] = shuffle([...(decks.get(key) ?? [])].sort(), s.rng);
      z.hand = [];
      z.trashCards = [];
      z.burst = null;
      z.trashCores = [];
      delete z.sideCores;
      delete z.sideCoresBy;
      delete z.songs;
      delete z.fieldMagics;
      const soul = souls.get(key);
      z.reserve = [];
      if (soul) {
        s.cores[soul.id] = soul;
        z.reserve.push(soul.id);
      }
      while (z.reserve.length < 6) z.reserve.push(newCore(ctx, p, false, seat));
      useSeat(s, p, seat);
      for (let i = 0; i < 2; i++) drawCard(ctx, p);
    }
    useSeat(s, p, 0);
  }
  // "เป่ายิ้งฉุบตัดสินผู้เล่นก่อน" = สุ่มด้วย seed ของเกม
  const [r, next] = nextRandom(s.rng);
  s.rng = next;
  const first: PlayerId = r < 0.5 ? 'p1' : 'p2';
  s.firstPlayer = first;
  s.turnPlayer = first;
  emit(ctx, { type: 'gameRestarted', firstPlayer: first, cardId: sourceId });
  beginTurn(ctx);
}

function passTurn(ctx: Ctx): void {
  const { s } = ctx;
  if (s.restartNow) {
    restartGame(ctx);
    return;
  }
  for (const card of Object.values(s.cards)) {
    card.turnBp = 0;
    card.usedThisTurn = [];
  }
  s.usedOncePerTurn = [];
  if (s.turnTriggers?.length) s.turnTriggers = [];
  s.turn += 1;
  // BS14 จัดจ์เมนต์ ดราโกนิส: ได้เล่นเทิร์นของตัวเองอีก 1 เทิร์น
  if (s.extraTurn && s.extraTurn.turn === s.turn - 1 && s.extraTurn.player === s.turnPlayer) delete s.extraTurn;
  else {
    delete s.extraTurn;
    s.turnPlayer = opponentOf(s.turnPlayer);
  }
  s.burstSetThisTurn = false;
  delete s.burstSetSeats;
  beginTurn(ctx);
}

// ---------------------------------------------------------------- field helpers

/** 2VS2: การ์ดใบนี้ต้องเป็นของที่นั่งที่ทำ action (โจมตี/ป้องกัน/จัดคอร์/ใช้เอฟเฟกต์ได้เฉพาะของตัวเอง: กติกา 15 ข้อ 2, 4) */
function requireOwnSeat(ctx: Ctx, player: PlayerId, cardId: string): void {
  if (ctx.s.mode === '2v2' && seatOfCard(ctx.s.cards[cardId]) !== activeSeat(ctx.s, player)) fail('NOT_YOUR_CARD', 'การ์ดนี้เป็นของเพื่อนร่วมทีม');
}

/**
 * 2VS2: จบเมนสเต็ป/แอทแท็คสเต็ปเมื่อทั้งสองคนในทีมกดพร้อม (กติกา 15 ข้อ 3)
 * คืน false = จดว่าที่นั่งนี้พร้อมแล้ว ยังรอเพื่อน
 */
function teamReady(ctx: Ctx, player: PlayerId, what: 'main' | 'attack'): boolean {
  const { s } = ctx;
  if (s.mode !== '2v2') return true;
  const seat = activeSeat(s, player);
  const ready = new Set(s.seatsReady ?? []);
  ready.add(seat);
  if (ready.size < seatsOf(s, player).length) {
    s.seatsReady = [...ready];
    emit(ctx, { type: 'seatReady', player, seat, what });
    return false;
  }
  delete s.seatsReady;
  return true;
}

/** BS23 อัฟรีเอล: ส่งคอร์ในรีเสิร์ฟ 1 เม็ด (ที่ไม่ได้ใช้จ่าย/วาง · คอร์ปกติก่อน) ลงแทรช แทนการจ่ายคอสต์อัญเชิญ */
function reserveTrashPay(ctx: Ctx, player: PlayerId, payment: string[], placement: string[]): void {
  const p = ctx.s.players[player];
  const pool = p.reserve.filter((c) => !payment.includes(c) && !placement.includes(c));
  const core = pool.find((c) => !ctx.s.cores[c]!.isSoul) ?? pool[0];
  if (!core) fail('NOT_ENOUGH_CORES', 'ต้องมีคอร์ในรีเสิร์ฟ 1 เม็ดเพื่อส่งลงแทรช');
  removeFrom(p.reserve, core!);
  p.trashCores.push(core!);
  emit(ctx, { type: 'coresToTrash', cardId: '', count: 1 } as never);
}

function requireMain(ctx: Ctx, player: PlayerId): void {
  const { s } = ctx;
  if (s.turnPlayer !== player) fail('NOT_YOUR_TURN', 'ไม่ใช่เทิร์นของคุณ');
  if (s.phase !== 'main' || s.battle) fail('WRONG_PHASE', 'ทำได้เฉพาะ Main Step');
}

function cardInHand(ctx: Ctx, player: PlayerId, cardId: string): CardDef {
  if (!ctx.s.players[player].hand.includes(cardId)) fail('NOT_IN_HAND', `การ์ด ${cardId} ไม่ได้อยู่บนมือ`);
  return ctx.db.get(ctx.s.cards[cardId]!.cardNo);
}

// ---------------------------------------------------------------- actions

type Handler<T extends Action['type']> = (ctx: Ctx, action: Extract<Action, { type: T }>) => void;

const handlers: { [T in Action['type']]: Handler<T> } = {
  summon(ctx, { player, cardId, payment, placement, braveOnto, braveSide, mill, exhaustNexus, exhaustForReduction, exhaustForPay, exhaustForPayMore, asCost, quickExhaust, destroyForReduction, noQuick }) {
    const { s, db } = ctx;
    const flash = s.battle?.flash;
    if (!flash) requireMain(ctx, player);
    // อัญเชิญจากแทรช (ร็อคแฮนด์ / มุเมอิ): ต้องมีเอฟเฟกต์อนุญาตในจังหวะนี้
    const inTrash = s.players[player].trashCards.includes(cardId);
    const fromOutside = !inTrash && (s.shownCards ?? []).includes(cardId);
    // X13 รี-เจเนซิส: ต้องทิ้งการ์ดในมือที่ตรงตัวกรอง 1 ใบ ไม่งั้นอัญเชิญไม่ได้ (เลือกใบที่จะทิ้งหลังอัญเชิญ)
    {
      const c0 = s.cards[cardId];
      const dc = c0 ? db.get(c0.cardNo).abilities.find((a) => a.kind === 'summonDiscardCost') : undefined;
      if (dc?.kind === 'summonDiscardCost') {
        if (!handCards(s, player).some((id) => id !== cardId && matchesFilter(s, db, id, dc.filter))) fail('CANNOT_SUMMON', `${db.get(c0!.cardNo).name} อัญเชิญไม่ได้ถ้าไม่ทิ้งการ์ดในมือตามที่กำหนด`);
        enqueue(ctx, { controller: player, sourceId: cardId, steps: [{ do: 'discard', count: 1, filter: dc.filter }], paidWithSoul: false, trashWhenDone: false, announce: false });
      }
    }
    const trashRule = inTrash ? trashSummonRule(s, db, player, cardId) : null;
    if (inTrash && !trashRule) fail('NOT_IN_HAND', 'อัญเชิญการ์ดนี้จากแทรชไม่ได้ในตอนนี้');
    if (inTrash && braveOnto) fail('WRONG_PHASE', 'การ์ดจากแทรชรวมร่างทันทีไม่ได้');
    const def = inTrash ? db.get(s.cards[cardId]!.cardNo) : cardInHand(ctx, player, cardId);
    const quick = inTrash ? undefined : quickAbility(s, db, cardId);
    // BS30 ใบเรือ: คู่แข่งจำกัดจำนวนการอัญเชิญจากมือ/นอกมือต่อเทิร์น
    if (!inTrash) {
      const lim = oppSummonLimitFor(s, db, player, cardId);
      if (lim) {
        const used = s.limitedSummons?.turn === s.turn ? (s.limitedSummons[player] ?? 0) : 0;
        if (used >= lim.max) fail('SUMMON_BANNED', `อัญเชิญการ์ดนี้ได้เทิร์นละ ${lim.max} ใบ (เอฟเฟกต์ของคู่แข่ง)`);
        const rec = s.limitedSummons?.turn === s.turn ? s.limitedSummons : { turn: s.turn };
        s.limitedSummons = { ...rec, [player]: used + 1 };
      }
    }
    if (flash) {
      if (flash.priority !== player) fail('NOT_YOUR_PRIORITY', 'ยังไม่ถึงตาคุณใน Flash timing');
      if (!quick && !trashRule) fail('WRONG_PHASE', 'อัญเชิญใน Flash timing ได้เฉพาะการ์ดที่มี [Quick]');
      if (quick?.intense && s.players[player].trashCores.length < quick.intense) fail('NOT_ENOUGH_CORES', `[Intense Quick] ต้องมีคอร์ในแทรชตั้งแต่ ${quick.intense} เม็ด`);
      if (s.battle?.noFlash === player) fail('NO_FLASH', 'ในการต่อสู้นี้ใช้เอฟเฟกต์แฟลชไม่ได้');
      if (!inTrash && handUseBanned(s, ctx.db, player) && !(s.shownCards ?? []).includes(cardId)) fail('NO_FLASH', 'ในการต่อสู้นี้ใช้การ์ดในมือในช่วง Flash ไม่ได้');
      // เบรฟที่มี [Quick] อัญเชิญมารวมร่างทันทีในแอทแท็คสเต็ปได้ (กติกา 04)
      if (braveOnto && !quick) fail('WRONG_PHASE', 'รวมร่าง Brave ได้เฉพาะ Main Step');
    }
    if (def.type !== 'spirit' && def.type !== 'brave' && def.type !== 'ultimate') fail('WRONG_CARD_TYPE', 'อัญเชิญได้เฉพาะ Spirit/Ultimate/Brave');
    // อัลติเมท: ตรวจเงื่อนไขอัญเชิญก่อน (กติกา 03 ข้อ 2.2)
    const soulPay = payment.some((id) => s.cores[id]?.isSoul);
    if (def.type === 'ultimate' && !summonConditionOk(s, db, cardId, { paidWithSoul: soulPay })) fail('SUMMON_CONDITION', `ยังไม่ครบเงื่อนไขอัญเชิญ: ${(def.summonCondition as { text?: string })?.text ?? ''}`);
    if (def.type === 'ultimate' && braveOnto) fail('WRONG_CARD_TYPE', 'อัลติเมทรวมร่างไม่ได้');
    // เงื่อนไขไม่ครบแต่อัญเชิญได้เพราะจ่ายด้วยโซลคอร์: เรืองแสงการ์ดที่ให้ผล
    if (def.type === 'ultimate' && soulPay && !summonConditionOk(s, db, cardId, { paidWithSoul: false, exhaust: false })) emitStatic(ctx, ignoreSummonConditionSource(s, db, cardId));
    // SD36 อาณาเขตเทพอสูร: เงื่อนไขไม่ครบ (ไม่นับทางนี้) = เสื่อมสภาพเน็กซัสนั้นแทน
    if (def.type === 'ultimate' && !summonConditionOk(s, db, cardId, { paidWithSoul: soulPay, exhaust: false })) {
      const ex = exhaustIgnoreSource(s, db, cardId);
      if (ex) {
        s.cards[ex.cardId]!.state = 'exhausted';
        emit(ctx, { type: 'exhausted', cardId: ex.cardId });
        emitStatic(ctx, ex);
      }
    }
    // เฮียวจินดราก้อน: ในเทิร์นนี้อัญเชิญคอสต์ไม่เกิน N ไม่ได้
    if (summonBanned(s, db, player, def)) fail('SUMMON_BANNED', 'ในเทิร์นนี้อัญเชิญการ์ดนี้ไม่ได้ (เอฟเฟกต์ของคู่แข่ง)');
    // BSC04 ไดอาน่า-เฟลอร์ X: คู่แข่งอัญเชิญเบรฟในรูปแบบสปิริตไม่ได้ (รวมร่างโดยตรงได้)
    if (def.type === 'brave' && !braveOnto && braveSpiritBanSource(s, db, player)) fail('SUMMON_BANNED', 'ให้เบรฟอยู่ในรูปแบบสปิริตไม่ได้ (เอฟเฟกต์ของคู่แข่ง)');

    // BS28 เซย์ริวบิ [Intense Quick]: แบ่งคอร์ทั้งหมดในแทรชวางบนการ์ดในสนาม/รีเสิร์ฟของเราตามต้องการ แล้วอัญเชิญไม่จ่ายคอสต์ (วางคอร์แบบอัญเชิญด้วยเอฟเฟกต์)
    if (flash && !inTrash && quick?.intense) {
      flash.consecutivePasses = 0;
      flash.priority = opponentOf(player);
      delete flash.seatsPassed;
      emit(ctx, { type: 'activated', player, cardId, source: quick.source });
      enqueue(ctx, {
        controller: player,
        sourceId: cardId,
        source: quick.source,
        steps: [{ do: 'trashCoresSpread', anywhere: true }, { do: 'summonCardFree', which: 'self' }],
        paidWithSoul: false,
        trashWhenDone: false,
      });
      runQueue(ctx);
      return;
    }

    const p = s.players[player];
    const card = s.cards[cardId]!;
    const paidWithSoul = payment.some((id) => s.cores[id]?.isSoul);
    // SD35 [Quick Seal] ในเมนสเต็ป: Flash ใช้ในเมนสเต็ปได้ = อัญเชิญด้วยคอร์จากรีเสิร์ฟเท่านั้น ถือว่าใช้ Quick → "หลังจากนั้น" ทำงาน (ผู้เล่นแจ้ง 86.8.6: มิสทรัล-บิท Seal ในเมนไม่ได้)
    // ผู้เล่นเลือกอัญเชิญตามปกติได้ (noQuick · Q4135 / Q4498: ผลหลัง Quick ทำงานเฉพาะตอนอัญเชิญด้วย Quick)
    const quickInMain = !noQuick && !flash && !inTrash && !braveOnto && !!quick?.then && [...payment, ...placement].every((id) => p.reserve.includes(id));
    // BS27 ห้าปราชญ์จักรพรรดิมังกร: อัญเชิญจากมือเป็นคอสต์ N (ไม่ใช่การจ่ายคอสต์เดิม)
    const asCostAb = asCost ? def.abilities.find((a) => a.kind === 'summonAsCost') : undefined;
    if (asCost && (asCostAb?.kind !== 'summonAsCost' || inTrash || braveOnto || quick?.soul)) fail('NO_SUCH_EFFECT', 'การ์ดนี้อัญเชิญเป็นคอสต์อื่นไม่ได้');
    // BS30 คราวน์-เครน: เสื่อมสภาพสปิริตของคู่แข่ง (ผู้เล่นเลือก) ก่อนจ่าย แล้วคอสต์ -คอสต์ของตัวนั้น
    let qxCut = 0;
    const qx = inTrash ? null : quickSummonExhaust(s, db, player, cardId);
    if (qx && qx.need > 0) {
      const picks = [...new Set(quickExhaust ?? [])];
      if (picks.length !== qx.need || picks.some((x) => !qx.candidates.includes(x))) fail('INVALID_TARGET', `ต้องเลือกสปิริตของคู่แข่งที่จะเสื่อมสภาพ ${qx.need} ตัว (คราวน์-เครน)`);
      emitStatic(ctx, qx.sources.slice(0, qx.need));
      for (const x of picks) {
        qxCut += fieldCost(s, db, x);
        s.cards[x]!.state = 'exhausted';
        emit(ctx, { type: 'exhausted', cardId: x });
        queueExhaustTriggers(ctx, x);
      }
    }
    // BS30 พิทาย่า: ทำลายสปิริตของเรา (ผู้เล่นเลือก ≤ max) ก่อนจ่าย · ตัวละคอสต์ -per
    if (destroyForReduction && destroyForReduction.length > 0) {
      const sdr = inTrash ? null : summonDestroyReduce(s, db, player, cardId);
      const picks = [...new Set(destroyForReduction)];
      if (!sdr || picks.length > sdr.max || picks.some((x) => !sdr.candidates.includes(x))) fail('INVALID_TARGET', 'ทำลายสปิริตเพื่อลดคอสต์ไม่ได้');
      emitStatic(ctx, { cardId, source: sdr!.source });
      for (const x of picks) {
        destroyCard(ctx, x, player, { bySource: cardId, effect: true });
        qxCut += sdr!.per;
      }
    }
    // BS30 เกล-ฟีนิกซ์ Z (Thunder Quick): อัญเชิญด้วย Quick ในฐานะคอสต์ N
    // BS19 รังของราชาแมลงมาร: อัญเชิญด้วย Quick ใบแรกของเทิร์น (แอทแท็คสเต็ป) ไม่จ่ายคอสต์ (baseCost คืน 0 ให้แล้ว)
    const quickFree = flash && !inTrash && quick ? quickFreeSource(s, db, player) : null;
    const summonBase = Math.max(0, (asCostAb?.kind === 'summonAsCost' ? asCostAb.cost : flash && quick?.asCost !== undefined ? quick.asCost : baseCost(s, db, cardId)) - qxCut);
    // "เมื่ออัญเชิญโดยจ่ายคอสต์เดิม": คอสต์ถูกเปลี่ยนด้วยเอฟเฟกต์ใด ๆ = ไม่ใช่คอสต์เดิม (Q6084 อามาเทราสึ / Q5864 ห้าปราชญ์) · ลดคอสต์ด้วยเจ็มยังนับ
    const originalCost = !asCost && summonBase === def.cost && !(mill && mill > 0);
    if (quickFree) {
      s.quickFreeUsed = [...(s.quickFreeUsed ?? []).filter((u) => u.turn === s.turn), { player, turn: s.turn }];
      emitStatic(ctx, quickFree);
    }
    // BS10 สิงโตควันม่วง: อัญเชิญโดยเอฟเฟกต์ ([Quick] / [Soul Quick] / อัญเชิญจากแทรชด้วยเอฟเฟกต์) ต้องจ่ายคอสต์เพิ่ม
    let altNoTrigger = false;
    const effTax = flash || trashRule ? effectSummonTax(s, db, cardId) : { cost: 0, sources: [] as { cardId: string; source: number }[] };
    emitStatic(ctx, effTax.sources);
    // BS22 อิมป์ / จักรวรรดิสมุทรแอตไลอา: อัญเชิญการ์ดคอสต์ที่ระบุ ต้องส่งคอร์รีเสิร์ฟไปวอยด์ก่อน / จ่ายคอสต์เพิ่ม (ลดไม่ได้)
    {
      const sur = summonSurcharge(s, db, player, cardId);
      if (sur.toVoid > 0 || sur.cost > 0) {
        emitStatic(ctx, sur.sources);
        for (let i = 0; i < sur.toVoid; i++) {
          const pool = s.players[player].reserve.filter((c) => !payment.includes(c) && !placement.includes(c));
          const core = pool.find((c) => !s.cores[c]!.isSoul);
          if (!core) fail('NOT_ENOUGH_CORES', 'ต้องส่งคอร์ในรีเสิร์ฟ 1 เม็ดไปวอยด์ก่อนจึงจะอัญเชิญการ์ดนี้ได้ (เอฟเฟกต์บนสนาม)');
          removeFrom(s.players[player].reserve, core!);
          delete s.cores[core!];
          emit(ctx, { type: 'coresRemoved', cardId, count: 1, to: 'void' });
        }
        effTax.cost += sur.cost;
      }
    }
    if (trashRule?.soulPayment && !paidWithSoul) fail('SOUL_REQUIRED', 'ต้องใช้ Soul Core ร่วมจ่ายคอสต์เพื่ออัญเชิญจากแทรช');

    if (braveOnto) {
      // อัญเชิญเพื่อรวมร่างทันที: จ่ายคอสต์ ไม่วาง Core บน Brave
      // "เมื่อเบรฟนี้ถูกอัญเชิญ" ทำงานเหมือนอัญเชิญเป็นสปิริต (กติกา 03 ข้อ 3, 04) โดยถือเป็นเลเวลต่ำสุดของการ์ด
      // (ตีความ: เบรฟที่รวมร่างไม่มี Core จึงใช้ [Lv1])
      if (def.type !== 'brave' || !def.braveCondition) fail('WRONG_CARD_TYPE', 'รวมร่างได้เฉพาะ Brave');
      // อิมาจินเบรฟ (กติกา 17 ข้อ 2): อัญเชิญแล้วรวมร่างโดยตรงได้ทีละตัว (ระบุฝั่ง)
      const side = isImagine(def) ? (braveSide ?? imagineAutoSide(ctx, def, braveOnto, cardId)) : undefined;
      const host = braveHost(ctx, player, def, braveOnto, cardId, false, side);
      // [Quick] ใน Flash timing: คอร์ที่จ่ายต้องมาจากรีเสิร์ฟ
      // BS27 ไวท์ไรเดอร์: "อัญเชิญการ์ดเบรฟเผ่า [มังกรมรณะ]" รวมถึงอัญเชิญแล้วรวมร่างทันที (ผู้เล่นรายงาน 86.13.3: เทพมารมังกร)
      const oppPay = !flash ? oppReservePaySource(s, db, player, cardId) : null;
      if (oppPay && payment.some((id) => s.players[opponentOf(player)].reserve.includes(id))) emitStatic(ctx, oppPay);
      // BS23 อัฟรีเอล: อัญเชิญเบรฟมารวมร่างโดยตรงก็ใช้ได้
      let braveBase: number | undefined;
      if (exhaustForPay) {
        const src = flash ? undefined : exhaustPaySources(s, db, player, cardId).find((x) => x.cardId === exhaustForPay && x.reserveTrash);
        if (!src) fail('NO_SUCH_EFFECT', 'ใช้เอฟเฟกต์นี้แทนการจ่ายคอสต์ไม่ได้');
        reserveTrashPay(ctx, player, payment, placement);
        emitStatic(ctx, { cardId: exhaustForPay, source: src!.source });
        altNoTrigger = true;
        braveBase = Math.max(0, summonBase - src!.amount);
      }
      const { paid } = payCost(ctx, player, def, payment, placement, { noPlacement: true, reserveOnly: !!flash && !quick?.anyCores && !quickAnyCores(s, db, player), extra: effTax.cost, ...(braveBase !== undefined ? { baseCost: braveBase } : {}), ...(oppPay ? { oppReserve: true } : {}) });
      removeFrom(p.hand, cardId);
      host.braves.push(cardId);
      if (!side) exhaustHostOnBraveSummon(ctx, cardId, braveOnto, false);
      // อิมาจินเสื่อมสภาพไม่ได้ (กติกา 17 ข้อ 5)
      card.state = side ? 'refresh' : host.state;
      if (side) card.imagine = { [side]: braveOnto };
      card.cores = [];
      emit(ctx, { type: 'summoned', player, cardId, paid, ...(flash ? { quick: true } : {}) });
      emit(ctx, { type: 'braved', cardId, hostId: braveOnto });
      if (flash) {
        flash.consecutivePasses = 0;
        flash.priority = opponentOf(player);
        delete flash.seatsPassed;
      }
      checkDepletion(ctx);
      // ผู้รวมร่างสูญสลายเพราะจ่ายคอสต์ด้วยคอร์ของตัวเอง = "เมื่อเบรฟนี้ถูกอัญเชิญ" ยังทำงาน (ต่อจากการเลือกให้เบรฟอยู่ต่อ)
      // หน้ากติกาเบรฟทางการ Q.2: เอฟเฟกต์นี้เกิดก่อนถือเป็นสปิริตรวมร่าง (ผู้เล่นรายงาน 86.14.0: เทพมารสายฟ้า + ยาชิอุม)
      if (host.braves.includes(cardId)) {
        const lowest = Math.min(...def.levels.map((l) => l.level));
        queueSummonTriggers(ctx, cardId, newBatch(ctx), { paidWithSoul, from: 'hand', level: Number.isFinite(lowest) ? lowest : 1, ...(altNoTrigger ? { noSummonTrigger: true, unpaid: true } : {}) });
        runQueue(ctx);
      }
      return;
    }

    let paid: number;
    let placed: string[];
    if (flash && quick?.soul) {
      // [Soul Quick]: จ่ายคอสต์ทั้งหมดด้วย Soul Core ในรีเสิร์ฟ 1 ดวง, วาง Core จากรีเสิร์ฟ
      const soul = payment[0];
      // สิงโตควันม่วง: จ่ายเพิ่มด้วยคอร์ปกติในรีเสิร์ฟ
      const extra = payment.slice(1);
      if (payment.length !== 1 + effTax.cost || !soul || !s.cores[soul]?.isSoul || !p.reserve.includes(soul) || extra.some((id) => s.cores[id]?.isSoul || !p.reserve.includes(id))) {
        fail('WRONG_PAYMENT', effTax.cost > 0 ? `[Soul Quick] ต้องจ่ายด้วย Soul Core 1 ดวง + คอร์ในรีเสิร์ฟอีก ${effTax.cost} ดวง` : '[Soul Quick] ต้องจ่ายด้วย Soul Core ในรีเสิร์ฟ 1 ดวง');
      }
      if (new Set(placement).size !== placement.length || placement.includes(soul) || placement.some((id) => !p.reserve.includes(id))) {
        fail('RESERVE_ONLY', '[Soul Quick] วางได้เฉพาะ Core จากรีเสิร์ฟ');
      }
      const need = summonMinCores(s, db, cardId);
      if (placement.length < need) fail('NOT_ENOUGH_CORES', `ต้องวาง Core อย่างน้อย ${need} ดวง`);
      if (new Set(payment).size !== payment.length || placement.some((id) => payment.includes(id))) fail('DUPLICATE_CORE', 'ใช้ Core ดวงเดียวกันซ้ำ');
      for (const id of payment) {
        removeCore(s, id);
        p.trashCores.push(id);
      }
      for (const id of placement) removeCore(s, id);
      paid = payment.length;
      placed = placement;
    } else {
      // BS10 สิงโตควันม่วง: ทิ้งใบบนสุดเด็คเราไม่เกิน N ใบ ใบละคอสต์ -1
      let milled = 0;
      if (mill && mill > 0) {
        const ab = millCostReduceAb(ctx.s, def, cardId);
        if (!ab) fail('NO_SUCH_EFFECT', 'การ์ดนี้ทิ้งเด็คเพื่อลดคอสต์ไม่ได้');
        const ids = p.deck.slice(0, Math.min(mill, ab!.max));
        for (const id of ids) removeFrom(p.deck, id);
        p.trashCards.push(...ids);
        milled = ids.length;
        if (ids.length > 0) emit(ctx, { type: 'milled', player, cardIds: ids });
      }
      // BS12 คาเมะมิสึ: เสื่อมสภาพเน็กซัสของเรา ใบละ = จ่ายแล้ว 1 คอสต์
      const nexusCount = Array.isArray(exhaustNexus) ? exhaustNexus.length : (exhaustNexus ?? 0);
      if (nexusCount > 0) {
        if (inTrash || flash) fail('NO_SUCH_EFFECT', 'เสื่อมสภาพเน็กซัสแทนการจ่ายคอสต์ได้เฉพาะตอนอัญเชิญจากมือในเมนสเต็ป');
        const { max, src } = nexusExhaustPayMax(s, db, player, cardId, Math.max(0, summonBase - milled));
        if (nexusCount > max) fail('NO_SUCH_EFFECT', `เสื่อมสภาพเน็กซัสแทนการจ่ายคอสต์ได้ไม่เกิน ${max} ใบ`);
        const ready = p.field.filter((id) => db.get(s.cards[id]!.cardNo).type === 'nexus' && s.cards[id]!.state === 'refresh');
        // ผู้เล่นเลือกใบเอง: ต้องเป็นเน็กซัสของเราที่ฟื้นสภาพ ไม่ซ้ำ
        if (Array.isArray(exhaustNexus) && (new Set(exhaustNexus).size !== exhaustNexus.length || exhaustNexus.some((id) => !ready.includes(id) || (s.cards[id]!.seat ?? 0) !== activeSeat(s, player))))
          fail('INVALID_NEXUS', 'เลือกเน็กซัสที่จะเสื่อมสภาพไม่ถูกต้อง');
        const ids = Array.isArray(exhaustNexus) ? exhaustNexus : ready.slice(0, nexusCount);
        for (const id of ids) {
          s.cards[id]!.state = 'exhausted';
          emit(ctx, { type: 'exhausted', cardId: id });
        }
        emitStatic(ctx, src);
        milled += ids.length;
        if (s.nexusPayTurn && s.nexusPayTurn.player === player && s.nexusPayTurn.turn === s.turn) delete s.nexusPayTurn;
      }
      // SD27 เอริดานัส: เสื่อมสภาพการ์ดนี้ = ถือว่าลดคอสต์ครบทุกช่อง
      let payDef = def;
      if (exhaustForReduction) {
        if (inTrash || flash || !fullReductionExhaustSources(s, db, player, cardId).includes(exhaustForReduction)) fail('NO_SUCH_EFFECT', 'เสื่อมสภาพการ์ดนี้เพื่อลดคอสต์ครบไม่ได้');
        const ex = s.cards[exhaustForReduction]!;
        const abx = db.get(ex.cardNo).abilities.find((a) => a.kind === 'exhaustFullReduction');
        if (abx) emitStatic(ctx, { cardId: exhaustForReduction, source: abx.source });
        if (abx?.kind === 'exhaustFullReduction' && abx.destroy) destroyCard(ctx, exhaustForReduction, player, { bySource: exhaustForReduction, effect: true });
        else {
          ex.state = 'exhausted';
          emit(ctx, { type: 'exhausted', cardId: exhaustForReduction });
        }
        milled += Object.values(def.reduction).reduce<number>((n, v) => n + (v ?? 0), 0);
        payDef = { ...def, reduction: {} };
      }
      // BS28 เนโร-ดรากดิอุส: เสื่อมสภาพการ์ดนี้ = ถือว่าจ่ายคอสต์จากรีเสิร์ฟแล้วสูงสุด N
      if (exhaustForPay) {
        const src = inTrash || flash ? undefined : exhaustPaySources(s, db, player, cardId).find((x) => x.cardId === exhaustForPay);
        if (!src) fail('NO_SUCH_EFFECT', 'เสื่อมสภาพการ์ดนี้แทนการจ่ายคอสต์ไม่ได้');
        if (src!.reserveTrash) reserveTrashPay(ctx, player, payment, placement);
        else if (src!.destroyBrave) {
          const b = src!.destroyBrave;
          const host = s.cards[exhaustForPay]!;
          host.braves = host.braves.filter((x) => x !== b);
          const moved = [...s.cards[b]!.cores];
          s.cards[b]!.cores = [];
          p.reserve.push(...moved);
          p.trashCards.push(b);
          emit(ctx, { type: 'destroyed', cardId: b, bySource: exhaustForPay });
        } else {
          s.cards[exhaustForPay]!.state = 'exhausted';
          emit(ctx, { type: 'exhausted', cardId: exhaustForPay });
        }
        if (src!.reserveTrash) altNoTrigger = true;
        emitStatic(ctx, { cardId: exhaustForPay, source: src!.source });
        milled += src!.amount;
        // เสื่อมสภาพใบอื่นเพิ่มได้ ลดคอสต์รวมกัน (ทางการ Q4460 / Q4470 / Q4534) · เฉพาะแบบเสื่อมสภาพธรรมดา
        for (const more of [...new Set(exhaustForPayMore ?? [])]) {
          const ms = more === exhaustForPay || src!.reserveTrash || src!.destroyBrave ? undefined : exhaustPaySources(s, db, player, cardId).find((x) => x.cardId === more && !x.reserveTrash && !x.destroyBrave);
          if (!ms) fail('NO_SUCH_EFFECT', 'เสื่อมสภาพการ์ดนี้แทนการจ่ายคอสต์ไม่ได้');
          s.cards[more]!.state = 'exhausted';
          emit(ctx, { type: 'exhausted', cardId: more });
          emitStatic(ctx, { cardId: more, source: ms!.source });
          milled += ms!.amount;
        }
      }
      // ฮาคุโดวโทคาเงะ: สัญลักษณ์บนสนามลดคอสต์ได้แต่ถูกห้าม = จ่ายแพงขึ้นจริง → เรืองแสงก่อนการ์ดลงสนาม
      if (!exhaustForReduction) emitStatic(ctx, noReductionBlocked(s, db, player, def, summonBase));
      // BS27 ไวท์ไรเดอร์: จ่ายด้วยคอร์ในรีเสิร์ฟของคู่แข่ง (เมนสเต็ปของเรา การ์ดที่ตรงตัวกรอง)
      const oppPay = !flash && !inTrash ? oppReservePaySource(s, db, player, cardId) : null;
      if (oppPay && payment.some((id) => s.players[opponentOf(player)].reserve.includes(id))) emitStatic(ctx, oppPay);
      ({ paid, placed } = payCost(ctx, player, payDef, payment, placement, {
        reserveOnly: !!flash && !trashRule && !quick?.anyCores && !quickAnyCores(s, db, player),
        baseCost: Math.max(0, summonBase - milled),
        minPlacement: summonMinCores(s, db, cardId),
        extra: effTax.cost,
        ...(oppPay ? { oppReserve: true } : {}),
      }));
    }
    removeFrom(inTrash ? p.trashCards : p.hand, cardId);
    p.field.push(cardId);
    card.state = 'refresh';
    card.cores = [...placed];
    // BSC04 เซฟี่-แอริส: ลงสนามในรูปแบบเสื่อมสภาพ
    {
      const ex = summonExhaustedSource(s, db, cardId);
      if (ex) {
        card.state = 'exhausted';
        emitStatic(ctx, ex);
      }
    }
    emit(ctx, { type: 'summoned', player, cardId, paid, ...(flash && !inTrash ? { quick: true } : {}), ...(inTrash ? { fromTrash: true as const } : {}) });
    if (flash) {
      flash.consecutivePasses = 0;
      flash.priority = opponentOf(player);
      delete flash.seatsPassed;
    }
    checkDepletion(ctx);
    // SD35 [Quick Seal]: "หลังจากนั้น..." ของ Quick ทำก่อน "เมื่อถูกอัญเชิญ"
    if ((flash || quickInMain) && !inTrash && quick?.then && p.field.includes(cardId)) {
      enqueue(ctx, { controller: player, sourceId: cardId, source: quick.source, steps: [...quick.then], paidWithSoul: false, trashWhenDone: false });
    }
    if (p.field.includes(cardId)) queueSummonTriggers(ctx, cardId, newBatch(ctx), { ...(altNoTrigger ? { noSummonTrigger: true, unpaid: true } : {}), paidWithSoul, fromTrash: inTrash, from: inTrash ? 'trash' : 'hand', ...(fromOutside ? { fromOutside: true } : {}), ...(originalCost ? { paidOriginal: true } : {}) });
    runQueue(ctx);
  },

  deployNexus(ctx, { player, cardId, payment, placement }) {
    requireMain(ctx, player);
    const def = cardInHand(ctx, player, cardId);
    if (def.type !== 'nexus') fail('WRONG_CARD_TYPE', 'วางได้เฉพาะ Nexus');

    // BSC04 กาแล็กซี่เอ็กซ์โป: วางคอร์ตอนวางเน็กซัสนี้ไม่ได้
    if (placement.length > 0 && def.abilities.some((a) => a.kind === 'coreLock')) fail('CORE_LOCKED', 'การ์ดนี้วางคอร์ไม่ได้ (นอกจากเอฟเฟกต์ของการ์ดนี้)');
    const { paid, placed } = payCost(ctx, player, def, payment, placement);
    const p = ctx.s.players[player];
    const card = ctx.s.cards[cardId]!;
    removeFrom(p.hand, cardId);
    p.field.push(cardId);
    card.state = 'refresh';
    card.cores = [...placed];
    emit(ctx, { type: 'nexusDeployed', player, cardId, paid });
    checkDepletion(ctx);
    // "เมื่อเน็กซัสนี้ถูกวาง" (BS27 No.28: จ่ายคอสต์วางด้วยโซลคอร์ = paidWithSoul)
    queueTriggers(ctx, cardId, 'summon', newBatch(ctx), { paidWithSoul: payment.some((id) => ctx.s.cores[id]?.isSoul) });
    runQueue(ctx);
  },

  /** BS28 Accel: เอฟเฟกต์ของสปิริตจากมือ (ไม่ใช่การใช้เมจิค) · จ่ายคอสต์ Accel · จบแล้วการ์ดไปวางนอกมือ */
  /** BS30 Advent (煌臨 · คู่มือกติกาทางการ "ADVENT"): ไม่ใช่การอัญเชิญ · คอร์/สถานะ/ผลที่ได้รับ/การต่อสู้ ติดไปกับการ์ดใบใหม่ */
  advent(ctx, { player, cardId, targetId, soulCoreId }) {
    const { s, db } = ctx;
    const flash = s.battle?.flash;
    if (!flash || s.phase !== 'attack') fail('WRONG_TIMING', 'Advent ใช้ได้ในจังหวะ Flash ของแอทแท็คสเต็ป');
    if (flash!.priority !== player) fail('NOT_YOUR_PRIORITY', 'ยังไม่ถึงตาคุณใน Flash timing');
    if (s.battle?.noFlash === player) fail('NO_FLASH', 'ในการต่อสู้นี้ใช้เอฟเฟกต์แฟลชไม่ได้');
    if (handUseBanned(s, ctx.db, player)) fail('NO_FLASH', 'ในการต่อสู้นี้ใช้การ์ดในมือในช่วง Flash ไม่ได้');
    const def = cardInHand(ctx, player, cardId);
    if ((s.shownCards ?? []).includes(cardId)) fail('NOT_IN_HAND', 'Advent จากการ์ดที่วางนอกมือไม่ได้');
    if (!adventAbility(def)) fail('NO_SUCH_EFFECT', 'การ์ดนี้ไม่มี Advent');
    if (!adventTargets(s, db, player, cardId).includes(targetId)) fail('INVALID_TARGET', 'สปิริตนี้ไม่ตรงเงื่อนไข Advent');
    // โซลคอร์ไปแทรช (สนาม/รีเสิร์ฟ/ไลฟ์ของเรา)
    const souls = adventSoulCores(s, player);
    const soul = soulCoreId ?? souls[0];
    if (!soul || !souls.includes(soul)) fail('NO_SOUL', 'ไม่มีโซลคอร์ที่ใช้ Advent ได้');
    const p = s.players[player];
    const holder = p.field.find((id) => s.cards[id]!.cores.includes(soul!));
    if (holder) {
      removeFrom(s.cards[holder]!.cores, soul!);
      emit(ctx, { type: 'coresRemoved', cardId: holder, count: 1, to: 'trash' });
    } else if (p.reserve.includes(soul!)) removeFrom(p.reserve, soul!);
    else {
      removeFrom(p.life, soul!);
      emit(ctx, { type: 'lifeLost', player, amount: 1 });
    }
    p.trashCores.push(soul!);
    // สลับรหัสการ์ด: id บนสนามคงเดิม (คอร์ เบรฟ สถานะ ผลที่ได้รับ การโจมตี/ป้องกัน ติดไป) · ใบเดิมไปอยู่ใต้ (煌臨元)
    const f = s.cards[targetId]!;
    const h = s.cards[cardId]!;
    [f.cardNo, h.cardNo] = [h.cardNo, f.cardNo];
    swapFoil(f, h);
    removeFrom(p.hand, cardId);
    f.advented = [...(f.advented ?? []), cardId];
    f.usedThisTurn = [];
    emit(ctx, { type: 'advented', player, cardId: targetId, sourceId: cardId });
    flash!.consecutivePasses = 0;
    flash!.priority = opponentOf(player);
    delete flash!.seatsPassed;
    // เบรฟที่ไม่ตรงเงื่อนไขรวมร่างแล้ว = แยกทันที
    for (const b of [...f.braves]) {
      if (!braveFits(db.get(s.cards[b]!.cardNo), db.get(f.cardNo), { state: s, db, hostId: targetId, braveId: b }))
        enqueue(ctx, { controller: player, sourceId: b, steps: [{ do: 'separateBraveId', braveId: b } as Step], paidWithSoul: false, trashWhenDone: false, announce: false });
    }
    checkDepletion(ctx);
    if (s.players[player].field.includes(targetId)) queueTriggers(ctx, targetId, 'advent', newBatch(ctx));
    runQueue(ctx);
  },

  accel(ctx, { player, cardId, payment, free }) {
    const { s, db } = ctx;
    const flash = s.battle?.flash;
    if (flash) {
      if (flash.priority !== player) fail('NOT_YOUR_PRIORITY', 'ยังไม่ถึงตาคุณใน Flash timing');
    } else requireMain(ctx, player);
    const def = cardInHand(ctx, player, cardId);
    const ab = accelAbility(def);
    if (!ab) fail('NO_SUCH_EFFECT', 'การ์ดนี้ไม่มี Accel');
    if ((s.shownCards ?? []).includes(cardId)) fail('NOT_IN_HAND', 'ใช้ Accel จากการ์ดที่วางนอกมือไม่ได้');
    if (!accelUsable(s, db, player, cardId)) fail('WRONG_TIMING', ab!.timing === 'flash' ? 'ใช้ Accel นี้ได้ในจังหวะ Flash' : 'ใช้ Accel นี้ได้เฉพาะเมนสเต็ปของเรา');
    // BS28 ฮะนุมาริน: ใช้โดยไม่จ่ายคอสต์ แล้วอัญเชิญการ์ดนี้แทนการวางนอกมือ
    const freeSrc = free ? accelFreeSource(s, db, player) : null;
    if (free && !freeSrc) fail('WRONG_TIMING', 'ตอนนี้ใช้ Accel โดยไม่จ่ายคอสต์ไม่ได้');
    if (freeSrc) emitStatic(ctx, freeSrc);
    // BS30 เอแคลร์-ชิฟฟอน: Accel ในมือใช้ได้โดยไม่จ่ายคอสต์
    const handFree = !freeSrc && payment.length === 0 ? handFreeCostSource(s, db, player, cardId) : null;
    if (handFree) emitStatic(ctx, handFree);
    const { paid } = freeSrc || handFree ? { paid: 0 } : payCost(ctx, player, accelCostDef(def), payment, [], { noPlacement: true });
    emit(ctx, { type: 'accelUsed', player, cardId, paid });
    checkDepletion(ctx);
    if (flash) {
      flash.consecutivePasses = 0;
      flash.priority = opponentOf(player);
      delete flash.seatsPassed;
    }
    enqueue(ctx, { controller: player, sourceId: cardId, source: ab!.source, steps: [...ab!.steps, freeSrc ? { do: 'chooseOne', options: [{ label: 'อัญเชิญการ์ดนี้ไม่จ่ายคอสต์ (แทนการวางนอกมือ)', steps: [{ do: 'accelSummonSelf' }] }, { label: 'ไม่อัญเชิญ (วางนอกมือ)', steps: [{ do: 'accelDone' }] }] } : ab!.summonInsteadIf ? { do: 'when', if: ab!.summonInsteadIf, steps: [{ do: 'chooseOne', options: [{ label: 'อัญเชิญการ์ดนี้ไม่จ่ายคอสต์ (แทนการวางนอกมือ)', steps: [{ do: 'accelSummonSelf' }] }, { label: 'ไม่อัญเชิญ (วางนอกมือ)', steps: [{ do: 'accelDone' }] }] }], else: [{ do: 'accelDone' }] } : { do: 'accelDone' }], paidWithSoul: !freeSrc && payment.some((id) => s.cores[id]?.isSoul), trashWhenDone: false, accel: true });
    runQueue(ctx);
  },

  useMagic(ctx, { player, cardId, payment, timing, exhaustForPay }) {
    const { s } = ctx;
    const flash = s.battle?.flash;
    if (flash) {
      if (flash.priority !== player) fail('NOT_YOUR_PRIORITY', 'ยังไม่ถึงตาคุณใน Flash timing');
      if (s.battle?.noFlash === player) fail('NO_FLASH', 'ในการต่อสู้นี้ใช้เอฟเฟกต์แฟลชไม่ได้');
      if (handUseBanned(s, ctx.db, player) && !(s.shownCards ?? []).includes(cardId)) fail('NO_FLASH', 'ในการต่อสู้นี้ใช้การ์ดในมือในช่วง Flash ไม่ได้');
    } else {
      requireMain(ctx, player);
    }
    const def = cardInHand(ctx, player, cardId);
    // BS09 วัดอรุณ: ในเทิร์นนี้ใช้งานการ์ดเมจิคไม่ได้
    if (magicBanned(s, player, ctx.db, undefined, !(s.shownCards ?? []).includes(cardId))) fail('MAGIC_BANNED', 'ในเทิร์นนี้ใช้งานการ์ดเมจิคไม่ได้ (เอฟเฟกต์ของคู่แข่ง)');
    // BS12 เมียวโอบัวม่วง / อาบิส-อโพคาลิพส์: ห้ามเมจิคตามคอสต์/สี
    if (magicBanned(s, player, ctx.db, def, !(s.shownCards ?? []).includes(cardId))) fail('MAGIC_BANNED', 'ใช้งานการ์ดเมจิคนี้ไม่ได้ (เอฟเฟกต์ของคู่แข่ง)');
    // เมจิค / การ์ดสปิริตที่ "ถือว่าเป็นการ์ดเมจิคด้วย" / การ์ดที่ได้รับเอฟเฟกต์เมจิคจากการ์ดบนสนาม (คาฉะเนโกะ-อิคุสะ)
    const asMagic = handMagic(s, ctx.db, cardId);
    if (def.type !== 'magic' && asMagic.length === 0) fail('WRONG_CARD_TYPE', 'ใช้ได้เฉพาะ Magic');

    const has = (t: 'main' | 'flash') => (def.type === 'magic' ? magicTimings(def).includes(t) : asMagic.some((m) => m.timing === t));
    const use = timing ?? (flash || !has('main') ? 'flash' : 'main');
    if (flash && use !== 'flash') fail('WRONG_TIMING', 'ระหว่าง Flash timing ใช้ได้เฉพาะเอฟเฟกต์ [Flash]');
    // การ์ดที่ไม่มีข้อความเอฟเฟกต์เลย (ชุดตัวอย่าง) ใช้ใน Main Step ได้ตามเดิม
    if ((def.effects.length > 0 || def.type !== 'magic') && !has(use)) fail('NO_SUCH_EFFECT', `การ์ดนี้ไม่มีเอฟเฟกต์ [${use === 'main' ? 'Main' : 'Flash'}]`);
    if (flash && def.type === 'magic' && def.effects.length === 0) fail('NO_SUCH_EFFECT', 'การ์ดนี้ไม่มีเอฟเฟกต์ [Flash]');

    // BS13 เดรมาซาดาร์: "เอฟเฟกต์นี้ ทำงานในเมนสเต็ปไม่ได้"
    if (s.phase === 'main' && def.abilities.some((a) => a.kind === 'magic' && a.timing === use && a.notMain)) fail('WRONG_TIMING', 'เอฟเฟกต์นี้ใช้ในเมนสเต็ปไม่ได้');
    // BS15 อัลติเมทพลาสมา: ใช้ได้เฉพาะเมื่อเงื่อนไขจริง
    if (def.abilities.some((a) => a.kind === 'magic' && a.timing === use && a.useIf && !conditionHolds(s, cardId, a.useIf, false, false, ctx.db))) fail('WRONG_TIMING', 'ตอนนี้ใช้การ์ดเมจิคนี้ไม่ได้ (เงื่อนไขของการ์ด)');
    if (magicUsedUp(s, ctx.db, player, def.cardNo, use)) fail('ONCE_PER_TURN', 'เอฟเฟกต์นี้ใช้ได้เทิร์นละ 1 ครั้ง');
    const paidWithSoul = payment.some((id) => s.cores[id]?.isSoul);
    // ใช้เป็นเมจิค: จ่ายคอสต์อย่างเดียว ไม่วาง Core (การ์ดสปิริตที่ใช้เป็นเมจิคก็เช่นกัน)
    // คอสต์ในมือ (ทริคสเตอร์: แอทแท็คสเต็ปของเรา เมจิคในมือคอสต์ -1) ต้องใช้ตอนจ่ายจริงด้วย ไม่ใช่แค่ตอนแสดง
    const handCost = baseCost(s, ctx.db, cardId);
    emitStatic(ctx, handCost !== def.cost ? handCostDeltaSources(s, ctx.db, cardId) : []);
    // BS09 จินเบร์: แอทแท็คสเต็ปของคู่แข่ง ต้องจ่ายคอสต์เพิ่ม
    const tax = magicBurstTax(s, ctx.db, player);
    emitStatic(ctx, tax.sources);
    // PX15 นางกำนัลมิคาฟาร์: จ่ายคอสต์ทั้งหมดด้วยโซลคอร์ของเรา 1 เม็ด
    const soulPay = payment.length === 1 && s.cores[payment[0]!]?.isSoul ? magicSoulPaySource(s, ctx.db, player) : null;
    // BS19 นักปราชญ์เพนตัน: เสื่อมสภาพการ์ดนั้น = ถือว่าจ่ายคอสต์จากรีเสิร์ฟแล้วสูงสุด N (หลายใบรวมกันได้ Q4067)
    let exPaid = 0;
    for (const id of [...new Set(exhaustForPay ?? [])]) {
      const src = magicExhaustPaySources(s, ctx.db, player).find((x) => x.cardId === id);
      if (!src) fail('NO_SUCH_EFFECT', 'เสื่อมสภาพการ์ดนี้แทนการจ่ายคอสต์ไม่ได้');
      s.cards[id]!.state = 'exhausted';
      emit(ctx, { type: 'exhausted', cardId: id });
      emitStatic(ctx, { cardId: id, source: src!.source });
      exPaid += src!.amount;
    }
    let paid: number;
    // BS30 เอแคลร์-ชิฟฟอน: การ์ดเมจิคในมือใช้ได้โดยไม่จ่ายคอสต์ (ภาษีจินเบร์ยังต้องจ่าย = ไม่ฟรี)
    const handFree = payment.length === 0 && tax.amount === 0 ? handFreeCostSource(s, ctx.db, player, cardId) : null;
    if (handFree) {
      emitStatic(ctx, handFree);
      paid = 0;
    } else if (soulPay) {
      assertUsableCore(ctx, player, payment[0]!);
      removeCore(s, payment[0]!);
      s.players[player].trashCores.push(payment[0]!);
      emitStatic(ctx, soulPay);
      paid = 1;
    } else paid = payCost(ctx, player, def, payment, [], { noPlacement: true, baseCost: Math.max(0, handCost - exPaid), extra: tax.amount }).paid;
    const once = def.abilities.find((a) => a.kind === 'magic' && a.timing === use && a.oncePerTurn);
    if (once) s.usedOncePerTurn = [...(s.usedOncePerTurn ?? []), `${player}:${def.name}:${once.source}`];
    // ใช้จากการ์ดที่วางแสดงนอกมือ (ไม่ใช่ "จากในมือ")
    const fromShown = (s.shownCards ?? []).includes(cardId);
    removeFrom(s.players[player].hand, cardId);
    emit(ctx, { type: 'magicUsed', player, cardId, paid, timing: use });
    checkDepletion(ctx);

    if (flash) {
      flash.consecutivePasses = 0;
      flash.priority = opponentOf(player);
      delete flash.seatsPassed;
    }
    const effects = asMagic.filter((m) => m.timing === use);
    const source = effects.find((m) => m.source >= 0)?.source;
    // กติกา 03 ข้อ 5: เมจิคหนึ่งใบมีหลายความสามารถ เลือกใช้ได้เพียงความสามารถเดียว
    // (เช่น ยูคิเกิร์ลมี Flash ของตัวเอง + ได้รับ Flash จากคาฉะเนโกะ-อิคุสะ)
    const steps: Step[] =
      effects.length > 1
        ? [
            {
              do: 'chooseOne',
              options: effects.map((m) => ({
                label: m.label ?? `ใช้เอฟเฟกต์ [${use === 'main' ? 'Main' : 'Flash'}] ของ${def.name}`,
                steps: m.steps,
              })),
            },
          ]
        : effects.flatMap((m) => m.steps);
    // BS35 ดีเอส-เรย์ส: ใช้การ์ดเมจิค = นำคอร์ของสปิริตตัวเองไปวอยด์ก่อน (ภาษี · บังคับ)
    const coreTax = def.type === 'magic' ? magicCoreTax(s, ctx.db, player) : { count: 0, src: null };
    if (coreTax.count > 0) {
      emitStatic(ctx, coreTax.src);
      steps.unshift({ do: 'ownSpiritCoresToVoid', count: coreTax.count });
    }
    enqueue(ctx, {
      controller: player,
      sourceId: cardId,
      ...(def.type !== 'magic' && source !== undefined ? { source } : {}),
      ...(def.type !== 'magic' ? { asMagic: true } : {}),
      steps,
      paidWithSoul,
      trashWhenDone: true,
    });
    {
      const at = s.queue.length - 1;
      const batch = newBatch(ctx);
      // BS28 แอร์อีเรเซอร์: การ์ดในมือ (zone 'hand') ก็ทำงานได้
      for (const id of [...s.players[opponentOf(player)].field, ...teamHand(s, opponentOf(player))]) queueTriggers(ctx, id, 'oppMagicUse', batch, { subject: cardId });
      const added = s.queue.splice(at + 1);
      s.queue.splice(at, 0, ...added);
    }
    // BS10 เฟรกรันส์รีเวอร์: จดเมจิคที่ใช้งานในการต่อสู้นี้
    if (s.battle) s.battleMagic = [...(s.battleMagic ?? []), { cardId, player }];
    queueMagicUsedTriggers(ctx, player, cardId, !fromShown, paidWithSoul, true);
    runQueue(ctx);
  },

  moveCores(ctx, { player, moves }) {
    requireMain(ctx, player);
    const p = ctx.s.players[player];
    for (const { coreId, to } of moves) {
      assertUsableCore(ctx, player, coreId);
      if ('cardId' in to) {
        fieldCard(ctx.s, player, to.cardId);
        requireOwnSeat(ctx, player, to.cardId);
        if (coreLocked(ctx.s, ctx.db, to.cardId) && !ctx.s.cards[to.cardId]!.cores.includes(coreId)) fail('CORE_LOCKED', 'การ์ดนี้วางคอร์ไม่ได้ (นอกจากเอฟเฟกต์ของการ์ดนี้)');
      }
      removeCore(ctx.s, coreId);
      if ('cardId' in to) ctx.s.cards[to.cardId]!.cores.push(coreId);
      else p.reserve.push(coreId);
    }
    emit(ctx, { type: 'coresMoved', player, count: moves.length });
    checkDepletion(ctx);
    // ย้ายคอร์เอง (ไม่ใช่เอฟเฟกต์ / การอัญเชิญ) = ลงแทรชทันที
    flushDepleting(ctx);
  },

  setBurst(ctx, { player, cardId }) {
    requireMain(ctx, player);
    if (burstSetDone(ctx.s, player)) fail('BURST_ALREADY_SET', 'เซ็ท Burst ได้เทิร์นละครั้ง');
    const def = cardInHand(ctx, player, cardId);
    if (!def.burst) fail('NO_BURST_EFFECT', 'การ์ดที่ไม่มีเอฟเฟกต์ Burst เซ็ทไม่ได้');
    if ((ctx.s.shownCards ?? []).includes(cardId)) fail('SHOWN_CARD', 'การ์ดที่วางแสดงนอกมือเซ็ทเป็น Burst ไม่ได้ (กติกา 06 Q&A 5)');

    if (burstReplaceLocked(ctx.s, ctx.db, player)) fail('BURST_PROTECTED', 'เบิร์สที่เซ็ทอยู่ถูกทิ้งไม่ได้ จึงเซ็ทใบใหม่ทับไม่ได้');
    const p = ctx.s.players[player];
    const replaced = p.burst;
    if (replaced) p.trashCards.push(replaced);
    removeFrom(p.hand, cardId);
    p.burst = cardId;
    ctx.s.burstSetThisTurn = true;
    if (ctx.s.mode === '2v2') ctx.s.burstSetSeats = [...(ctx.s.burstSetSeats ?? []), activeSeat(ctx.s, player)];
    emit(ctx, { type: 'burstSet', player, replacedCardId: replaced });
    queueBurstSetTriggers(ctx, player);
  },

  /** ทิ้ง Burst ที่เซ็ทอยู่เองไม่ได้ (คู่มือกติกาทางการ Eternal "Setting a Burst":
   *  "nor can you discard it without setting a replacement") · เซ็ทใบใหม่ทับ = ใบเดิมลงแทรช (setBurst) */
  discardBurst() {
    fail('BURST_NO_DISCARD', 'ทิ้ง Burst ที่เซ็ทอยู่เองไม่ได้ (เซ็ทใบใหม่ทับได้เท่านั้น)');
  },

  endMain(ctx, { player }) {
    requireMain(ctx, player);
    if (!teamReady(ctx, player, 'main')) return;
    if (ctx.s.turn === 1 && ctx.s.config.firstPlayerSkipsAttackStep) {
      setPhase(ctx, 'attack');
      endTurn(ctx);
      return;
    }
    enterAttackStep(ctx, player);
  },

  declareAttack(ctx, { player, attackerId }) {
    const { s } = ctx;
    if (s.turnPlayer !== player) fail('NOT_YOUR_TURN', 'ไม่ใช่เทิร์นของคุณ');
    if (s.phase !== 'attack' || s.battle) fail('WRONG_PHASE', 'ประกาศโจมตีได้เฉพาะ Attack Step');
    const card = fieldCard(s, player, attackerId);
    requireOwnSeat(ctx, player, attackerId);
    if (!isSpiritCard(s, ctx.db, attackerId)) fail('CANNOT_ATTACK', 'การ์ดนี้โจมตีไม่ได้');
    if (card.state !== 'refresh' && !attackAgainOk(s, attackerId)) fail('EXHAUSTED', 'การ์ดเสื่อมสภาพอยู่');
    if (!canAttackWith(s, ctx.db, attackerId)) fail('CANNOT_ATTACK', 'การ์ดนี้โจมตีไม่ได้ในเทิร์นนี้');
    // Double Drive: สิทธิ์โจมตีต่อใช้ได้กับการโจมตีครั้งถัดไปทันทีเท่านั้น
    delete s.attackAgain;
    // อิจิโกะฮิโทฟุริ: ตัวที่ถูกระบุต้องโจมตีเป็นใบแรกของสเต็ป
    const fa = activeForcedAttack(s, ctx.db, player);
    if (fa && fa.attackerId !== attackerId) fail('MUST_ATTACK', `ต้องโจมตีด้วย ${ctx.db.get(s.cards[fa.attackerId]!.cardNo).name} ก่อน`);
    s.forcedAttack = undefined;
    if (s.firstAttack?.turn !== s.turn) s.firstAttack = { turn: s.turn, cardId: attackerId };
    // BS15 ร็อคโกเล็ม: จดการ์ดที่โจมตีแล้วในเทิร์นนี้
    s.attackedThisTurn = { turn: s.turn, ids: [...(s.attackedThisTurn?.turn === s.turn ? s.attackedThisTurn.ids : []), attackerId] };

    // BS09 สุสานของจักรพรรดิมาร: ต้องส่งคอร์ N เม็ดบนตัวที่สั่งโจมตีลงแทรชก่อนโจมตี · สูญสลาย = ไม่ได้โจมตี
    const tax = attackTaxFor(s, ctx.db, player);
    if (tax > 0) {
      emitStatic(ctx, staticSources(s, ctx.db, [opponentOf(player)], 'attackTax'));
      const normals = card.cores.filter((c) => !s.cores[c]!.isSoul);
      const hasSoul = card.cores.some((c) => s.cores[c]!.isSoul);
      // มีโซลคอร์และเลือกได้ (ส่งไม่หมด และคอร์ปกติพอ): ผู้เล่นเลือกว่าจะส่งโซลคอร์ด้วยหรือไม่ แล้วโจมตีต่อ (resume)
      if (hasSoul && tax < card.cores.length && normals.length >= tax) {
        enqueue(ctx, { controller: player, sourceId: attackerId, steps: [{ do: 'coresOff', cardId: attackerId, n: tax, to: 'trash', byOpponent: false }], paidWithSoul: false, trashWhenDone: false, announce: false });
        s.pendingAttack = { attackerId, ...(fa ? { fa } : {}) };
        s.resume = 'declareAttack';
        runQueue(ctx);
        return;
      }
      const pay = [...card.cores].sort((x, y) => Number(s.cores[x]!.isSoul) - Number(s.cores[y]!.isSoul)).slice(0, tax);
      card.cores = card.cores.filter((c) => !pay.includes(c));
      s.players[player].trashCores.push(...pay);
      emit(ctx, { type: 'coresRemoved', cardId: attackerId, count: pay.length, to: 'trash' });
      checkDepletion(ctx);
      if (!s.players[player].field.includes(attackerId)) {
        runQueue(ctx);
        return;
      }
    }
    if (coreTaxedCard(s, ctx.db, attackerId) && !payCoreTax(ctx, attackerId)) {
      runQueue(ctx);
      return;
    }
    // BS12 แคพิทัลแคพิทัล: ตัวที่ไม่มีโซลคอร์ ต้องส่งคอร์ในรีเสิร์ฟลงแทรช (คอร์ธรรมดาก่อน)
    {
      const rtax = attackReserveTaxFor(s, ctx.db, attackerId);
      if (rtax.cores > 0) {
        const reserve = s.players[player].reserve;
        if (reserve.length < rtax.cores) fail('CANNOT_ATTACK', `ต้องส่งคอร์ในรีเสิร์ฟ ${rtax.cores} เม็ดลงแทรชเพื่อโจมตี`);
        emitStatic(ctx, rtax.src);
        const pay = [...reserve].sort((x, y) => Number(s.cores[x]!.isSoul) - Number(s.cores[y]!.isSoul)).slice(0, rtax.cores);
        s.players[player].reserve = reserve.filter((c) => !pay.includes(c));
        s.players[player].trashCores.push(...pay);
        emit(ctx, { type: 'coresMoved', player, count: pay.length });
      }
    }
    beginAttack(ctx, player, attackerId, fa);
  },

  passFlash(ctx, { player }) {
    const battle = ctx.s.battle;
    if (!battle?.flash) fail('NO_FLASH_WINDOW', 'ไม่อยู่ในช่วง Flash');
    if (battle.flash.priority !== player) fail('NOT_YOUR_PRIORITY', 'ยังไม่ถึงตาคุณใน Flash timing');
    // 2VS2: ทุกคนในทีมต้องกดผ่าน ทีมจึงนับว่าผ่าน (กติกา 15 ข้อ 5)
    if (ctx.s.mode === '2v2') {
      const seat = activeSeat(ctx.s, player);
      const passed = new Set(battle.flash.seatsPassed ?? []);
      passed.add(seat);
      if (passed.size < seatsOf(ctx.s, player).length) {
        battle.flash.seatsPassed = [...passed];
        emit(ctx, { type: 'seatReady', player, seat, what: 'flash' });
        return;
      }
    }

    emit(ctx, { type: 'flashPassed', player });
    battle.flash.consecutivePasses += 1;
    battle.flash.priority = opponentOf(player);
    delete battle.flash.seatsPassed;
    if (battle.flash.consecutivePasses < 2) return;

    battle.flash = null;
    // ผู้โจมตีออกจากสนามไประหว่าง Flash1: จบ Flash1 แล้วจบการต่อสู้ทันที ไม่มีการป้องกัน (กติกา 02 Q&A 3)
    if (battle.step === 'flashBeforeBlock' && !inBattle(ctx.s, battle.attackerId)) {
      endBattle(ctx);
      return;
    }
    if (battle.step === 'flashBeforeBlock') {
      battle.step = 'declareBlock';
      applyChosenBlockers(ctx);
    } else {
      resolveBattle(ctx);
    }
  },

  declareBlock(ctx, { player, blockerId }) {
    const battle = requireBlockStep(ctx, player);
    const card = fieldCard(ctx.s, player, blockerId);
    {
      const rec = ctx.s.blocksThisTurn?.turn === ctx.s.turn ? ctx.s.blocksThisTurn : { turn: ctx.s.turn };
      ctx.s.blocksThisTurn = { ...rec, [player]: (rec[player] ?? 0) + 1 };
    }
    requireOwnSeat(ctx, player, blockerId);
    if (!isSpiritCard(ctx.s, ctx.db, blockerId)) fail('CANNOT_BLOCK', 'การ์ดนี้ป้องกันไม่ได้');
    if (card.state !== 'refresh' && !canBlockExhausted(ctx.s, ctx.db, blockerId)) fail('EXHAUSTED', 'การ์ดเสื่อมสภาพอยู่');
    if (attackerUnblockable(ctx.s, battle.attackerId, ctx.db.get(card.cardNo).type, cardLevel(ctx.s, ctx.db, card.id))) fail('CANNOT_BLOCK', 'การโจมตีนี้ป้องกันไม่ได้');
    if (battle.blockFilter && !matchesFilter(ctx.s, ctx.db, blockerId, battle.blockFilter)) fail('CANNOT_BLOCK', 'การต่อสู้นี้ป้องกันด้วยการ์ดนี้ไม่ได้');
    // BS15 แกลเลียน โกเล็ม: ต้องป้องกันด้วยสปิริตที่ถูกระบุ
    {
      const fb = forcedBlocker(ctx.s, ctx.db);
      if (fb && fb !== blockerId) fail('MUST_BLOCK', 'ต้องป้องกันด้วยสปิริตที่ถูกระบุ (เอฟเฟกต์ของคู่แข่ง)');
    }
    if (!canBlockWith(ctx, player).includes(blockerId)) {
      fail('CANNOT_BLOCK', battle.consecutiveBlade ? 'ต้องป้องกันด้วยสปิริตที่ไม่มีชีลด์ให้ครบก่อน ([Consecutive Blade])' : 'ป้องกันด้วยการ์ดนี้ไม่ได้');
    }

    if (coreTaxedCard(ctx.s, ctx.db, blockerId) && !payCoreTax(ctx, blockerId)) {
      runQueue(ctx);
      return;
    }
    payBlockTax(ctx, player, battle.attackerId, blockerId);
    delete battle.noBlockVotes;
    // BS29 การ์ด-อูล: ป้องกันโดยไม่เสื่อมสภาพ
    const noEx = battle.exhaustedBlock ? null : blockNoExhaustSource(ctx.s, ctx.db, blockerId);
    if (noEx) emitStatic(ctx, noEx);
    const wasRefresh = card.state === 'refresh';
    card.state = battle.exhaustedBlock ? 'refresh' : noEx ? card.state : 'exhausted';
    battle.blockers.push(blockerId);
    emit(ctx, { type: 'blockDeclared', blockerId });
    if (battle.exhaustedBlock) refreshByEffect(ctx, blockerId);
    const batch = newBatch(ctx);
    // ต้องป้องกันหลายตัว (pairBlock / Lv รวม): "เมื่อป้องกัน" ทำงานเฉพาะตัวที่ผู้โจมตีเลือกสู้ด้วย (Q16632 / Q18724)
    // = ยังไม่ปลุกตอนประกาศ · ป้องกันครบด้วยตัวเดียว = ปลุกตอนนี้ · หลายตัว = ปลุกหลังเลือก (chooseBattleBlocker)
    const blockLater = !!battle.levelBlock && !(blockLevelTotal(ctx) >= battle.levelBlock && battle.blockers.length === 1);
    if (battle.levelBlock) {
      // แคนดี้-ซาร์ด: Lv รวมถึงแล้ว = ป้องกันครบ ผู้โจมตีเลือกสู้ 1 ตัว (ยังไม่ถึง = ต้องประกาศตัวถัดไป)
      if (blockLevelTotal(ctx) >= battle.levelBlock) {
        openFlashAfterBlock(battle, player);
        if (battle.blockers.length > 1) {
          enqueue(ctx, { controller: opponentOf(player), sourceId: battle.attackerId, steps: [{ do: 'chooseBattleBlocker' }], paidWithSoul: false, trashWhenDone: false, announce: false });
        }
      }
    } else if (!(battle.blockers.length < battle.maxBlockers && canBlockWith(ctx, player).length > 0)) {
      // [Consecutive Blade]: ประกาศตัวถัดไปได้ (บังคับถ้าทำได้)
      openFlashAfterBlock(battle, player);
    }
    // Q372: จำเบรฟที่รวมร่างอยู่ตอนประกาศป้องกัน
    if (battle.bravesSeen) battle.bravesSeen[blockerId] = [...ctx.s.cards[blockerId]!.braves];
    if (!blockLater) queueTriggers(ctx, blockerId, 'block', batch);
    for (const id of [...ctx.s.players[player].field]) if (id !== blockerId) queueTriggers(ctx, id, 'allyBlock', batch, { subject: blockerId });
    queueTriggers(ctx, blockerId, 'allyBlock', batch, { subject: blockerId });
    queueBlockedTriggers(ctx, battle.attackerId, blockerId, batch);
    lifeOnBlocked(ctx);
    // "เมื่อเสื่อมสภาพ" เฉพาะตัวที่เปลี่ยนจากฟื้นสภาพเป็นเสื่อมสภาพจริง (ป้องกันโดยไม่เสื่อมสภาพ / ป้องกันทั้งที่เสื่อมสภาพอยู่ = ไม่ทำงาน)
    if (wasRefresh && card.state === 'exhausted') queueExhaustTriggers(ctx, blockerId, false);
    runQueue(ctx);
  },

  /** ไม่บล็อก หรือ (เมื่อบล็อกได้หลายตัว) ไม่บล็อกเพิ่ม */
  noBlock(ctx, { player }) {
    const battle = requireBlockStep(ctx, player);
    if (blockForced(ctx.s, ctx.db)) {
      fail('MUST_BLOCK', battle.consecutiveBlade ? 'ต้องป้องกัน 2 ตัวถ้าทำได้ ([Consecutive Blade])' : 'ต้องป้องกันถ้าทำได้ ([True-Rage])');
    }
    if (battle.levelBlock && battle.blockers.length > 0 && blockLevelTotal(ctx) < battle.levelBlock) {
      fail('MUST_BLOCK', `ต้องป้องกันเพิ่มให้ Lv รวมถึง ${battle.levelBlock}`);
    }
    // 2VS2: ไม่ป้องกัน = ทุกคนในทีมโหวต (กติกา 15 ข้อ 4)
    if (ctx.s.mode === '2v2') {
      const seat = activeSeat(ctx.s, player);
      const votes = new Set(battle.noBlockVotes ?? []);
      votes.add(seat);
      if (votes.size < seatsOf(ctx.s, player).length) {
        battle.noBlockVotes = [...votes];
        emit(ctx, { type: 'seatReady', player, seat, what: 'block' });
        return;
      }
      delete battle.noBlockVotes;
    }
    if (battle.blockers.length > 0) {
      openFlashAfterBlock(battle, player);
      return;
    }
    resolveUnblocked(ctx);
  },

  endAttackStep(ctx, { player }) {
    const { s } = ctx;
    if (s.turnPlayer !== player) fail('NOT_YOUR_TURN', 'ไม่ใช่เทิร์นของคุณ');
    if (s.phase !== 'attack' || s.battle) fail('WRONG_PHASE', 'จบ Attack Step ได้เมื่อไม่มีการต่อสู้ค้างอยู่');
    // 2VS2: ตรวจเฉพาะสปิริตของที่นั่งที่กดจบ (โจมตีด้วยของเพื่อนไม่ได้)
    const forced = forcedAttackers(s, ctx.db, player).filter((id) => s.mode !== '2v2' || seatOfCard(s.cards[id]) === activeSeat(s, player));
    if (forced.length > 0) {
      // BS16 ซันสโตน ดรากูน: บังคับโจมตีแบบไม่มีการ์ดผู้ถือ (holderId ว่าง)
      const holder = activeForcedAttack(s, ctx.db, player)?.holderId || forceAttackHolders(s, ctx.db, player)[0]?.id;
      const by = holder && s.cards[holder] ? ` (เอฟเฟกต์ของ ${ctx.db.get(s.cards[holder]!.cardNo).name})` : '';
      fail('MUST_ATTACK', `ต้องโจมตีก่อนจบ Attack Step${by}: ${forced.map((id) => ctx.db.get(s.cards[id]!.cardNo).name).join(', ')}`);
    }
    if (!teamReady(ctx, player, 'attack')) return;
    afterAttackStep(ctx);
  },

  onStage(ctx, { player, cardId, source }) {
    const { s, db } = ctx;
    if (s.turnPlayer !== player) fail('NOT_YOUR_TURN', 'ไม่ใช่เทิร์นของคุณ');
    if (s.phase !== 'attack' || s.battle) fail('WRONG_PHASE', 'On Stage ได้เฉพาะแอทแท็คสเต็ปของเรา ตอนที่ไม่มีการต่อสู้ค้างอยู่');
    fieldCard(s, player, cardId);
    requireOwnSeat(ctx, player, cardId);
    const fa = activeForcedAttack(s, db, player);
    if (fa) fail('MUST_ATTACK', `ต้องโจมตีด้วย ${db.get(s.cards[fa.attackerId]!.cardNo).name} ก่อน`);
    const ab = onStageAbilities(s, db, player, cardId).find((a) => a.source === source);
    if (!ab) fail('CANNOT_ON_STAGE', 'ใช้ความสามารถนี้ไม่ได้ตอนนี้ (สปิริตต้องสั่งโจมตีได้ และทำได้ครบตามเงื่อนไข)');
    const card = s.cards[cardId]!;
    const level = cardLevel(s, db, cardId);
    const soul = card.cores.some((id) => s.cores[id]!.isSoul);
    emit(ctx, { type: 'activated', player, cardId, source });
    const done: Step[] = ab.keyword ? [{ do: 'onStageDone', cardId, level, soul }] : [];
    enqueue(ctx, {
      controller: player,
      sourceId: cardId,
      source,
      steps: [{ do: 'onStageLeave', cardId, keyword: !!ab.keyword }, ...ab.steps, ...done],
      paidWithSoul: false,
      trashWhenDone: false,
      onStage: !!ab.keyword,
      soulSnapshot: soul,
    });
    runQueue(ctx);
  },

  activate(ctx, { player, cardId, source, from }) {
    const { s, db } = ctx;
    const flash = s.battle?.flash;
    // เอฟเฟกต์ Flash ใช้ได้ใน Flash timing และในเมนสเต็ปของเรา (เหมือนเมจิค [Flash] · ผู้เล่นรายงาน: อบิสชาร์คกดในเมนไม่ได้)
    const mainNow = !flash && s.phase === 'main' && s.turnPlayer === player && !s.battle && s.queue.length === 0;
    if (!flash && !mainNow) fail('WRONG_PHASE', 'ใช้เอฟเฟกต์ Flash ได้ใน Flash timing หรือเมนสเต็ปของเรา');
    if (flash && flash.priority !== player) fail('NOT_YOUR_PRIORITY', 'ยังไม่ถึงตาคุณใน Flash timing');
    if (s.battle?.noFlash === player) fail('NO_FLASH', 'ในการต่อสู้นี้ใช้เอฟเฟกต์แฟลชไม่ได้');
    // BS35 ก็อด-เซคส์ -รูปแบบจุดจบ-: Flash ที่ใช้จากการ์ดในมือ (activated zone: 'hand')
    if (!handCards(s, player).includes(cardId)) fieldCard(s, player, cardId);
    // from = การ์ดเจ้าของเอฟเฟกต์ (ผู้รวมร่างกับ Brave อาจมีเอฟเฟกต์บรรทัดเดียวกัน)
    const opt = activatableOptions(s, db, player, cardId).find((o) => o.ability.source === source && (from === undefined || o.from === from));
    if (!opt) fail('CANNOT_ACTIVATE', 'ใช้เอฟเฟกต์นี้ไม่ได้ตอนนี้');
    // 2VS2: เอฟเฟกต์ของการ์ดเพื่อน (รวมเบรฟของเราที่รวมร่างกับสปิริตเพื่อน = เราใช้ได้)
    requireOwnSeat(ctx, player, opt.from);
    const ab = opt.ability;
    // นับ "เทิร์นละ N ครั้ง" ที่การ์ดเจ้าของเอฟเฟกต์
    s.cards[opt.from]!.usedThisTurn.push(source);
    if (ab.onceByName) s.usedOncePerTurn = [...(s.usedOncePerTurn ?? []), onceKey(s, db, opt.from, '@act' + source)];
    emit(ctx, { type: 'activated', player, cardId, source, ...(opt.from !== cardId ? { from: opt.from } : {}) });
    if (flash) {
      flash.consecutivePasses = 0;
      flash.priority = opponentOf(player);
      delete flash.seatsPassed;
    }
    enqueue(ctx, { controller: player, sourceId: ab.granted ? opt.from : cardId, steps: [...ab.steps], paidWithSoul: false, trashWhenDone: false, source });
    runQueue(ctx);
  },

  evolve(ctx, { player, cardId, cores }) {
    const { s, db } = ctx;
    const flash = s.battle?.flash;
    if (flash) {
      if (flash.priority !== player) fail('NOT_YOUR_PRIORITY', 'ยังไม่ถึงตาคุณใน Flash timing');
    } else {
      requireMain(ctx, player);
    }
    const card = fieldCard(s, player, cardId);
    const level = cardLevel(s, db, cardId);
    void level;
    if (!hasEvolutionNow(s, db, cardId)) {
      fail('NO_EVOLUTION', 'สปิริตนี้ใช้ [Evolution] ไม่ได้ (ที่เลเวลนี้)');
    }
    if (cores.length === 0) fail('NO_CORES', 'ต้องเลือก Core อย่างน้อย 1 ดวง');
    if (new Set(cores).size !== cores.length) fail('DUPLICATE_CORE', 'ใช้ Core ดวงเดียวกันซ้ำ');
    for (const id of cores) {
      const loc = locateCore(s, id);
      const ok = loc?.area === 'card' && loc.player === player && loc.cardId !== cardId && isSpiritCard(s, db, loc.cardId);
      if (!ok) fail('CORE_NOT_USABLE', '[Evolution] ใช้ได้เฉพาะ Core บนสปิริตอื่นของเรา');
      // BS23 เซฟิโร-แอรีส Lv3: คอร์บนสปิริตนำออกไม่ได้
      if (loc?.area === 'card' && coreTakeLock(s, db, loc.cardId)) fail('CORE_LOCKED', 'คอร์บนสปิริตนี้นำออกไม่ได้ (เอฟเฟกต์ของเซฟิโร-แอรีส)');
    }

    const soul = cores.some((id) => s.cores[id]!.isSoul);
    // เลเวล/โซลคอร์ของการ์ดที่ถูกดึงคอร์ก่อนย้าย: สูญสลายด้วย Evolution = สูญสลายโดยเอฟเฟกต์ของสปิริต (มูนโบว์ ดรากูน)
    const evoBefore = new Map<string, { level: number; soul: boolean }>();
    for (const id of cores) {
      const from = locateCore(s, id)!;
      if (from.area === 'card' && !evoBefore.has(from.cardId)) {
        evoBefore.set(from.cardId, { level: cardLevel(s, db, from.cardId), soul: s.cards[from.cardId]!.cores.some((c) => s.cores[c]!.isSoul) });
      }
    }
    for (const id of cores) {
      removeCore(s, id);
      card.cores.push(id);
    }
    emit(ctx, { type: 'evolved', cardId, count: cores.length, soul });
    if (flash) {
      flash.consecutivePasses = 0;
      flash.priority = opponentOf(player);
      delete flash.seatsPassed;
    }

    const depleted = checkDepletion(ctx);
    if (soul) {
      // "เมื่อโซลคอร์ถูกวางบนสปิริตของเราโดย Evolution" (สุเมรากิ-ดราก้อน) เกิดพร้อมกับของตัวเอง
      const batch = newBatch(ctx);
      queueTriggers(ctx, cardId, 'soulEvolvedOnto', batch);
      for (const id of [...s.players[player].field]) queueTriggers(ctx, id, 'allySoulEvolvedOnto', batch, { subject: cardId });
      runQueue(ctx);
    }
    if (depleted.length > 0) {
      const batch = newBatch(ctx);
      // การ์ดในมือก็ทำงาน (สุเมรากิ-ดราก้อน: อัญเชิญไม่จ่ายคอสต์)
      for (const id of [...s.players[player].field, ...teamHand(s, player)]) queueTriggers(ctx, id, 'allyDepletedByEvolution', batch);
      // BS16 มูนโบว์ ดรากูน: "เมื่อสปิริตนี้สูญสลาย…โดยเอฟเฟกต์ของสปิริต/อัลติเมท" (Evolution = เอฟเฟกต์ของสปิริต ของผู้เล่นใดก็ได้)
      for (const id of depleted) {
        const b = evoBefore.get(id);
        if (b && b.level > 0) queueTriggers(ctx, id, 'destroyedBySpiritEffect', batch, { level: b.level, soulSnapshot: b.soul });
      }
      runQueue(ctx);
    }
  },

  brave(ctx, { player, braveId, hostId, placement = [], side, from: fromHost }) {
    // 2VS2: เจ้าของเบรฟเป็นคนสั่งรวมร่าง/แยกร่าง (รวมร่างกับสปิริตของเพื่อนได้: กติกา 15 ข้อ 6)
    requireOwnSeat(ctx, player, braveId);
    requireMain(ctx, player);
    const { s, db } = ctx;
    const brave = s.cards[braveId];
    if (!brave || brave.owner !== player) fail('NOT_ON_FIELD', 'ไม่ใช่ Brave ของคุณ');
    const def = db.get(brave.cardNo);
    if (def.type !== 'brave' || !def.braveCondition) fail('WRONG_CARD_TYPE', 'ใช้ได้เฉพาะ Brave');
    const p = s.players[player];
    if (isImagine(def)) {
      imagineBrave(ctx, player, braveId, hostId, placement, side, fromHost);
      checkDepletion(ctx);
      return;
    }
    const from = braveHostOf(s, braveId);
    if (!from && !p.field.includes(braveId)) fail('NOT_ON_FIELD', 'Brave ต้องอยู่บนสนาม');

    if (hostId === null) {
      // แยกร่าง: Brave อยู่บนสนามเดี่ยว ๆ สภาพเดียวกับผู้รวมร่าง
      if (!from) fail('NOT_BRAVED', 'Brave นี้ไม่ได้รวมร่างอยู่');
      // BSC04 ไดอาน่า-เฟลอร์ X: คู่แข่งให้เบรฟอยู่ในรูปแบบสปิริตไม่ได้ = แยกร่างไม่ได้
      if (braveSpiritBanSource(s, db, player)) fail('BRAVE_SPIRIT_BANNED', 'ให้เบรฟอยู่ในรูปแบบสปิริตไม่ได้ (เอฟเฟกต์ของคู่แข่ง)');
      if (new Set(placement).size !== placement.length) fail('DUPLICATE_CORE', 'ใช้ Core ดวงเดียวกันซ้ำ');
      for (const id of placement) assertUsableCore(ctx, player, id);
      const need = summonMinCores(s, db, braveId);
      if (placement.length < need) fail('NOT_ENOUGH_CORES', `ต้องวาง Core อย่างน้อย ${need} ดวง`);
      const host = s.cards[from]!;
      removeFrom(host.braves, braveId);
      for (const id of placement) removeCore(s, id);
      brave.cores = [...placement];
      brave.state = host.state;
      p.field.push(braveId);
      emit(ctx, { type: 'braveSeparated', cardId: braveId, stays: true });
    } else {
      if (hostId === from) fail('INVALID_HOST', 'รวมร่างกับสปิริตนี้อยู่แล้ว');
      // สลับเบรฟบนสปิริตรวมร่างสองตัวได้เลย ไม่ต้องแยกร่างก่อน (กติกา 04 ข้อ 3)
      const target = from ? s.cards[hostId] : undefined;
      const swapOut = from && target && target.owner === player && p.field.includes(hostId) ? braveToSwap(s, db, hostId, braveId) : undefined;
      if (from && swapOut) {
        const host = braveHost(ctx, player, def, hostId, braveId, true);
        const otherId = swapOut;
        const other = s.cards[otherId]!;
        const fromHost = s.cards[from]!;
        if (!braveFits(db.get(other.cardNo), db.get(fromHost.cardNo), { state: s, db, hostId: from, braveId: otherId })) fail('INVALID_HOST', `${db.get(other.cardNo).name} รวมร่างกับสปิริตนั้นไม่ได้`);
        // สภาพหลังสลับ: เบรฟติดสภาพของร่างเดิมมาด้วย ฝ่ายใดเสื่อมสภาพ = ร่างที่รวมแล้วเสื่อมสภาพ
        const anyExhausted = fromHost.state === 'exhausted' || host.state === 'exhausted' ? 'exhausted' : 'refresh';
        removeFrom(fromHost.braves, braveId);
        removeFrom(host.braves, otherId);
        host.braves.push(braveId);
        mergeUnderInto(s, braveId, host.id);
        fromHost.braves.push(otherId);
        host.state = anyExhausted;
        fromHost.state = anyExhausted;
        brave.state = anyExhausted;
        other.state = anyExhausted;
        emit(ctx, { type: 'braved', cardId: braveId, hostId });
        emit(ctx, { type: 'braved', cardId: otherId, hostId: from });
        checkDepletion(ctx);
        return;
      }
      const host = braveHost(ctx, player, def, hostId, braveId);
      // สภาพที่ติดไปด้วย: Brave เดี่ยว = สภาพของ Brave, ย้ายจากผู้รวมร่างเดิม = สภาพของผู้รวมร่างเดิม
      const carried = from ? s.cards[from]!.state : brave.state;
      if (from) removeFrom(s.cards[from]!.braves, braveId);
      else {
        removeFrom(p.field, braveId);
        p.reserve.push(...brave.cores);
        brave.cores = [];
      }
      host.braves.push(braveId);
      mergeUnderInto(ctx.s, braveId, host.id);
      // ฝ่ายใดฝ่ายหนึ่งเสื่อมสภาพ = ร่างที่รวมแล้วเสื่อมสภาพ (กติกา 04 สปิริตรวมร่าง ข้อ 1)
      // (เดิมใช้สภาพของเบรฟทับ ทำให้แปะเบรฟที่ฟื้นสภาพบนสปิริตที่โจมตีไปแล้ว = ฟื้นสภาพโจมตีซ้ำได้)
      const merged = host.state === 'exhausted' || carried === 'exhausted' ? 'exhausted' : 'refresh';
      host.state = merged;
      brave.state = merged;
      emit(ctx, { type: 'braved', cardId: braveId, hostId });
    }
    checkDepletion(ctx);
  },

  choose(ctx, { player, pick }) {
    resolveChoice(ctx, player, pick);
    // ผลการเลือกที่ไม่ได้เดินคิวต่อ: ยังต้องตรวจมือที่เพิ่มขึ้น
    if (ctx.choiceHands) {
      flushChoiceHands(ctx);
      runQueue(ctx);
    }
  },

  mulligan(ctx, { player, redraw }) {
    const { s } = ctx;
    if (!s.mulligan?.length) fail('NO_MULLIGAN', 'ตอนนี้รีมือไม่ได้');
    if (s.mulligan![0] !== player) fail('NOT_YOUR_TURN', 'ยังไม่ถึงตาตัดสินใจรีมือ');
    const p = s.players[player];
    emit(ctx, { type: 'mulliganDecided', player, redraw });
    if (redraw) {
      // คืนมือทั้งหมดเข้าเด็ค → สับ → จั่วใหม่เท่ามือเริ่ม (รีได้ครั้งเดียว)
      const n = p.hand.length;
      const [deck, next] = shuffle([...p.deck, ...p.hand], s.rng);
      s.rng = next;
      p.hand = [];
      p.deck = deck;
      for (let i = 0; i < n; i++) drawCard(ctx, player);
    }
    s.mulligan = s.mulligan!.slice(1);
    if (s.mulligan.length === 0) {
      delete s.mulligan;
      beginTurn(ctx);
    }
  },

  drawStep(ctx, { player }) {
    const { s } = ctx;
    if (s.awaitingDraw !== player || s.phase !== 'draw') fail('NOT_DRAW_STEP', 'ตอนนี้ไม่ใช่ Draw Step ของผู้เล่นนี้');
    delete s.awaitingDraw;
    continueDraw(ctx);
  },
  concede(ctx, { player, timeout }) {
    endGame(ctx, opponentOf(player), timeout ? 'timeout' : 'concede');
  },
};

/** ตรวจว่าสปิริตนี้เป็นผู้รวมร่างของ Brave ได้ (สปิริตของเรา, คอสต์ถึง, ยังไม่มี Brave ยกเว้นตอนสลับเบรฟ) */
/** อิมาจินเบรฟ (กติกา 17) ในเมนสเต็ป: รวมร่างฝั่งหนึ่ง (จากรูปแบบสปิริต / ย้ายฝั่ง) หรือแยกร่างจากผู้รวมร่างตัวหนึ่ง */
function imagineBrave(ctx: Ctx, player: PlayerId, braveId: string, hostId: string | null, placement: string[], side: 'right' | 'left' | undefined, fromHost: string | undefined) {
  const { s, db } = ctx;
  const p = s.players[player];
  const brave = s.cards[braveId]!;
  const def = db.get(brave.cardNo);
  const im = brave.imagine ?? {};
  const hosts = (['right', 'left'] as const).filter((x) => im[x]);
  const onField = p.field.includes(braveId);
  if (!onField && hosts.length === 0) fail('NOT_ON_FIELD', 'Brave ต้องอยู่บนสนาม');
  if (hostId === null) {
    const sideOut = fromHost ? hosts.find((x) => im[x] === fromHost) : hosts.length === 1 ? hosts[0] : undefined;
    if (!sideOut) fail('NOT_BRAVED', hosts.length > 1 ? 'เลือกผู้รวมร่างที่จะแยกร่าง' : 'Brave นี้ไม่ได้รวมร่างอยู่');
    const last = hosts.length === 1;
    if (last && braveSpiritBanSource(s, db, player)) fail('BRAVE_SPIRIT_BANNED', 'ให้เบรฟอยู่ในรูปแบบสปิริตไม่ได้ (เอฟเฟกต์ของคู่แข่ง)');
    if (new Set(placement).size !== placement.length) fail('DUPLICATE_CORE', 'ใช้ Core ดวงเดียวกันซ้ำ');
    for (const id of placement) assertUsableCore(ctx, player, id);
    if (last && placement.length < summonMinCores(s, db, braveId)) fail('NOT_ENOUGH_CORES', `ต้องวาง Core อย่างน้อย ${summonMinCores(s, db, braveId)} ดวง`);
    removeFrom(s.cards[im[sideOut]!]!.braves, braveId);
    delete im[sideOut];
    if (last) {
      delete brave.imagine;
      for (const id of placement) removeCore(s, id);
      brave.cores = [...placement];
      brave.state = 'refresh';
      p.field.push(braveId);
    } else brave.imagine = im;
    emit(ctx, { type: 'braveSeparated', cardId: braveId, stays: true });
    return;
  }
  const sideIn = side ?? imagineAutoSide(ctx, def, hostId, braveId);
  const host = braveHost(ctx, player, def, hostId, braveId, false, sideIn);
  // ย้ายฝั่งนี้จากผู้รวมร่างเดิม
  const old = im[sideIn];
  if (old && old !== hostId) removeFrom(s.cards[old]!.braves, braveId);
  if (onField) {
    removeFrom(p.field, braveId);
    p.reserve.push(...brave.cores);
    brave.cores = [];
  }
  if (!host.braves.includes(braveId)) host.braves.push(braveId);
  brave.imagine = { ...im, [sideIn]: hostId };
  brave.state = 'refresh';
  emit(ctx, { type: 'braved', cardId: braveId, hostId });
}

/** อิมาจินเบรฟ: ฝั่งแรกที่ว่างและผู้รวมร่างตัวนี้เข้าเงื่อนไข (ไม่มี = ฝั่งขวา ให้ braveHost แจ้งเหตุผล) */
function imagineAutoSide(ctx: Ctx, def: CardDef, hostId: string, braveId: string): 'right' | 'left' {
  const host = ctx.s.cards[hostId];
  const free = ctx.s.cards[braveId] ? imagineFreeSides(ctx.s, braveId) : (['right', 'left'] as const);
  for (const side of free) if (host && !hostSideTaken(ctx.s, hostId, braveId, side) && braveFits(imagineSideDef(def, side), ctx.db.get(host.cardNo), { state: ctx.s, db: ctx.db, hostId, braveId })) return side;
  return free[0] ?? 'right';
}

function braveHost(ctx: Ctx, player: PlayerId, def0: CardDef, hostId: string, braveId: string, swapping = false, side?: 'right' | 'left') {
  const host = fieldCard(ctx.s, player, hostId);
  // อิมาจินเบรฟ (กติกา 17): ฝั่งต้องว่าง · ตรวจเงื่อนไขของฝั่งนั้น · สปิริตตัวเดียวรวมร่างได้ฝั่งเดียว
  if (side) {
    const im = ctx.s.cards[braveId]?.imagine;
    const other = side === 'right' ? 'left' : 'right';
    if (im?.[other] === hostId) fail('INVALID_HOST', 'สปิริตนี้รวมร่างกับเบรฟนี้อีกฝั่งอยู่แล้ว');
    if (hostSideTaken(ctx.s, hostId, braveId, side)) fail('INVALID_HOST', 'สปิริตนี้รวมร่างกับอิมาจินใบอื่นฝั่งนี้อยู่แล้ว');
  }
  const def = side ? imagineSideDef(def0, side) : def0;
  const hostDef = ctx.db.get(host.cardNo);
  // เบรฟที่รวมร่างกับอัลติเมทได้ ("สปิริต/อัลติเมท" / "อัลติเมท") = ตรวจใน braveFits
  const c0 = def.braveCondition;
  if (hostDef.type !== 'spirit' && !(hostDef.type === 'ultimate' && c0?.ultimate)) fail('INVALID_HOST', c0?.ultimate ? 'รวมร่างได้กับสปิริต/อัลติเมทเท่านั้น' : 'รวมร่างได้กับสปิริตเท่านั้น');
  // ไม่สนเงื่อนไขรวมร่าง (BS24 เบอร์ซิคาร่า / BS29 โอลิเวียล) = ไม่สนว่าต้องเป็นอัลติเมทด้วย (แบบเดียวกับ braveFits · ผู้เล่นรายงาน: ไกอาโนะโฮโกะบนสนามรวมร่างกับโอลิเวียลไม่ได้)
  const ignored = hostDef.type === 'spirit' && !def.abilities.some((a) => a.kind === 'braveNoIgnore') && !!braveIgnoreSource(ctx.s, ctx.db, hostId, def);
  if (hostDef.type !== 'ultimate' && c0?.ultimateOnly && !ignored) fail('INVALID_HOST', 'รวมร่างได้กับอัลติเมทเท่านั้น');
  // BS16 โนวา-เรมแนนต์: บอกต้นเหตุ (เดิมขึ้นว่า "มี Brave รวมร่างอยู่แล้ว" · รายงานผู้เล่น 83.0.0)
  {
    const ban = noBravingSource(ctx.s, ctx.db, hostId);
    if (ban) fail('INVALID_HOST', `${ctx.db.get(ctx.s.cards[ban.cardId]!.cardNo).name}: สปิริตทั้งหมดรวมร่างไม่ได้`);
  }
  if (!swapping && !braveRoom(ctx.s, ctx.db, hostId, braveId)) fail('INVALID_HOST', 'สปิริตนี้มี Brave รวมร่างอยู่แล้ว');
  if (braveBanUnderSource(ctx.s, ctx.db, hostId) || braveBanUnderSource(ctx.s, ctx.db, braveId)) fail('INVALID_HOST', 'สปิริตที่มีการ์ดอยู่ใต้ รวมร่างไม่ได้ (เอฟเฟกต์ของคู่แข่ง)');
  if (!braveFits(def, hostDef, { state: ctx.s, db: ctx.db, hostId, braveId })) {
    const c = def.braveCondition;
    const min = c?.minCost ?? 0;
    const costTxt = c?.exactCost !== undefined ? `คอสต์ ${c.exactCost}` : min ? `คอสต์ตั้งแต่ ${min}` : '';
    fail('INVALID_HOST', c?.family || c?.families ? `ผู้รวมร่างต้องเป็นสปิริตเผ่า ${(c.families ?? [c.family]).join('/')}${costTxt ? ` ${c.orMinCost ? 'หรือ' : 'และ'}${costTxt}` : ''}` : c?.exactCost !== undefined ? `ผู้รวมร่างต้องมีคอสต์ ${c.exactCost}` : `ผู้รวมร่างต้องมีคอสต์ตั้งแต่ ${min} ขึ้นไป`);
  }
  return host;
}

/** จังหวะใช้ Magic ที่การ์ดมี ตามข้อความเอฟเฟกต์ */
function magicTimings(def: CardDef): ('main' | 'flash')[] {
  const out: ('main' | 'flash')[] = [];
  for (const e of def.effects as { timing?: string }[]) {
    if ((e.timing === 'main' || e.timing === 'flash') && !out.includes(e.timing)) out.push(e.timing);
  }
  return out;
}

/** Spirit/Ultimate ที่ฟื้นสภาพของผู้เล่น (ใช้ป้องกันได้) */
function canBlockWith(ctx: Ctx, player: PlayerId): string[] {
  return blockersFor(ctx.s, ctx.db, player);
}

/** ผู้ป้องกันที่ฝ่ายโจมตีเลือกไว้ (ฮากาเนะวูม) ประกาศบล็อกอัตโนมัติ ตัวที่ออกจากสนามไปแล้วไม่นับ */
/** ไม่ถูกป้องกัน: "เมื่อสปิริตนี้ไม่ถูกป้องกัน" แล้วตัดสินการต่อสู้ (ไลฟ์ลดตามเจ็ม) */
function resolveUnblocked(ctx: Ctx): void {
  const battle = ctx.s.battle!;
  emit(ctx, { type: 'noBlock' });
  // "เมื่อสปิริตนี้ไม่ถูกป้องกัน" (ทไวไลท์-แฟนตาเซีย) ทำงานก่อนตัดสินการต่อสู้
  queueTriggers(ctx, battle.attackerId, 'unblocked', newBatch(ctx));
  if (ctx.s.queue.length > 0) {
    runQueue(ctx);
    if (ctx.s.winner || !ctx.s.battle) return;
    if (ctx.s.choice) {
      ctx.s.resume = 'resolveBattle';
      return;
    }
  }
  resolveBattle(ctx);
}

/**
 * ตีระบุ (สปิริตของคู่แข่งที่ถูกระบุต้องป้องกัน) ขณะฝ่ายป้องกันอยู่ใต้ผล "…ไม่งั้นป้องกันไม่ได้" = ตีระบุไม่สำเร็จ กลายเป็นการโจมตีปกติ
 * (ภาษีป้องกันที่ยังไม่จ่าย เช่น Divine Strike / ชามีราม · ต้องป้องกันด้วย 2 ตัว (แคนเซิร์ด) · Lv รวม (แคนดี้-ซาร์ด))
 * Q&A ทางการ Q330: 「相手のスピリットはブロックできない状態なので、指定アタックできません」 · Q1468: จ่ายหรือไม่ ฝ่ายป้องกันเลือกเอง
 * (ผู้เล่นรายงาน 86.9.2: Run The Distance ของเอ็กซ์ซี้ดบังคับตัวที่ถูกระบุป้องกันทั้งที่แคนเซิร์ด (REVIVAL) ทำงาน) · ไม่รวมการป้องกันต่อของ [Stampede]
 */
function designationBlocked(s: GameState, db: CardDatabase): boolean {
  const b = s.battle;
  if (!b?.direct || b.chargeChain) return false;
  if (b.pairBlock || b.levelBlock) return true;
  const tax = b.blockTax;
  if (!tax || tax.paid) return false;
  return !tax.ultimatesOnly || b.chosenBlockers.some((id) => s.cards[id] && db.get(s.cards[id]!.cardNo).type === 'ultimate');
}

function applyChosenBlockers(ctx: Ctx): void {
  const { s } = ctx;
  const battle = s.battle!;
  const defender = opponentOf(s.turnPlayer);
  if (battle.chosenBlockers.length > 0 && designationBlocked(s, ctx.db)) {
    battle.direct = false;
    battle.chosenBlockers = [];
    return;
  }
  const chosen = battle.chosenBlockers.filter((id) => inBattle(s, id));
  // ตีระบุ: ตัวที่ถูกระบุออกจากสนามไปหมดก่อนป้องกัน = ตีระบุไม่สำเร็จ กลายเป็นการโจมตีปกติ: ฝ่ายป้องกันเลือกป้องกันด้วยตัวอื่นได้ / ไม่ป้องกัน = เข้าไลฟ์
  // (Q&A ทางการ Q24506 キラーテレスコープ: "他のスピリットでブロックできます…指定アタックは成立しません" · Q16802 走破: ไม่ถูกป้องกัน = 走破 ไม่ลดไลฟ์)
  if (chosen.length === 0 && battle.direct && battle.chosenBlockers.length > 0) {
    battle.direct = false;
    battle.chosenBlockers = [];
    return;
  }
  if (chosen.length === 0) return;
  payBlockTax(ctx, defender, battle.attackerId, chosen[0]);
  const newlyExhausted: string[] = [];
  for (const id of chosen) {
    const wasExhausted = s.cards[id]!.state === 'exhausted';
    const noEx = battle.exhaustedBlock ? null : blockNoExhaustSource(s, ctx.db, id);
    if (noEx) emitStatic(ctx, noEx);
    s.cards[id]!.state = battle.exhaustedBlock ? 'refresh' : noEx ? s.cards[id]!.state : 'exhausted';
    if (!wasExhausted && s.cards[id]!.state === 'exhausted') newlyExhausted.push(id);
    battle.blockers.push(id);
    emit(ctx, { type: 'blockDeclared', blockerId: id });
    if (battle.exhaustedBlock && wasExhausted) refreshByEffect(ctx, id);
  }
  // [Consecutive Blade] แต่ฝ่ายโจมตีเลือกไม่ครบ: ฝ่ายป้องกันประกาศตัวที่เหลือเอง
  if (!(battle.blockers.length < battle.maxBlockers && canBlockWith(ctx, defender).length > 0)) openFlashAfterBlock(battle, defender);
  const batch = newBatch(ctx);
  // Q372: จำเบรฟที่รวมร่างอยู่ตอนเริ่มป้องกัน
  for (const id of chosen) if (battle.bravesSeen) battle.bravesSeen[id] = [...s.cards[id]!.braves];
  for (const id of chosen) queueTriggers(ctx, id, 'block', batch);
  // เหมือนประกาศป้องกันเอง (declareBlock): "เมื่อสปิริตเราป้องกัน" + "เมื่อสปิริตคู่แข่งเสื่อมสภาพ"
  // (ผู้เล่นรายงาน: อพอลโลดราก้อนเลือกตัวที่จะสู้ → เลโอเบรฟ "สปิริต Lv3 ลงมาของคู่แข่งเสื่อมสภาพ = ฟื้นสภาพ" ไม่ทำงาน)
  for (const id of chosen) for (const a of [...s.players[defender].field]) queueTriggers(ctx, a, 'allyBlock', batch, { subject: id });
  for (const id of chosen) queueBlockedTriggers(ctx, battle.attackerId, id, batch);
  lifeOnBlocked(ctx);
  for (const id of newlyExhausted) queueExhaustTriggers(ctx, id, false);
  runQueue(ctx);
}

/** เฟลมมังกรคลั่ง: ผู้โจมตีของเรา (มีโซลคอร์) ถูกป้องกัน → ส่งคอร์ไลฟ์ฝ่ายป้องกันลงรีเสิร์ฟ */
function lifeOnBlocked(ctx: Ctx): void {
  const { s } = ctx;
  const b = s.battle;
  // BS23 ยามาโตะ: ในเทิร์นนี้ อัลติเมทของเราถูกป้องกันโดยสปิริตของคู่แข่ง
  if (b && !b.ultBlockedLifeDone && b.blockers.length > 0) {
    const atk = s.cards[b.attackerId]!;
    const marks = (s.ultBlockedLife ?? []).filter((m) => m.turn === s.turn && m.player === atk.owner);
    if (marks.length > 0 && ctx.db.get(atk.cardNo).type === 'ultimate' && b.blockers.some((x) => ['spirit', 'brave'].includes(ctx.db.get(s.cards[x]!.cardNo).type))) {
      b.ultBlockedLifeDone = true;
      const defender = opponentOf(atk.owner);
      for (const m of marks) if (!guardedLifeLoss(ctx, defender, 1, atk.owner, 'reserve', m.sourceId) && !loseLife(ctx, defender, 1, atk.owner, 'reserve', false, { bySource: m.sourceId })) queueLifeLostTriggers(ctx, defender, 1, b.attackerId);
    }
  }
  // SJ16 อัลติเมท ดราโกนิก-ทอรัส: "ในการต่อสู้นี้ เมื่อถูกป้องกัน" ที่จดไว้ (step onBattleBlocked) เข้าคิวครั้งเดียว
  if (b && b.blockers.length > 0) {
    for (const bs of b.blockedSteps ?? []) {
      if (bs.done || bs.cardId !== b.attackerId) continue;
      bs.done = true;
      enqueue(ctx, { controller: bs.controller, sourceId: bs.cardId, ...(bs.source !== undefined ? { source: bs.source } : {}), steps: [...bs.steps], paidWithSoul: false, trashWhenDone: false });
    }
  }
  const lb = b?.lifeOnBlocked;
  if (!b || !lb || lb.done || b.blockers.length === 0) return;
  const attacker = s.cards[b.attackerId]!;
  if (attacker.owner !== lb.player || (lb.soul && !attacker.cores.some((c) => s.cores[c]!.isSoul))) return;
  if (lb.blocker && !b.blockers.some((x) => matchesFilter(s, ctx.db, x, lb.blocker!))) return;
  lb.done = true;
  const defender = opponentOf(lb.player);
  const amount = lb.perOpponentUnder ? lb.amount * Math.floor(underTotal(s, defender) / lb.perOpponentUnder) : lb.amount;
  if (amount > 0 && !guardedLifeLoss(ctx, defender, amount, lb.player, 'reserve', b.attackerId) && !loseLife(ctx, defender, amount, lb.player, 'reserve', false, { bySource: b.attackerId })) queueLifeLostTriggers(ctx, defender, amount, b.attackerId);
}

function openFlashAfterBlock(battle: NonNullable<GameState['battle']>, defender: PlayerId): void {
  battle.step = 'flashAfterBlock';
  battle.flash = { priority: defender, consecutivePasses: 0 };
}

function requireBlockStep(ctx: Ctx, player: PlayerId) {
  const battle = ctx.s.battle;
  if (!battle || battle.step !== 'declareBlock') fail('WRONG_PHASE', 'ไม่อยู่ในช่วงประกาศบล็อก');
  if (player === ctx.s.turnPlayer) fail('NOT_DEFENDER', 'ฝ่ายป้องกันเท่านั้นที่บล็อกได้');
  return battle;
}

/** BS10 ผ่าวิบัติไร้ผนึก: ส่งคอร์ปกติ 1 เม็ดบนตัวที่โจมตี/ป้องกันไปวอยด์ (โซลคอร์ไปวอยด์ไม่ได้) · คืน false ถ้าตัวนั้นสูญสลาย */
/**
 * BS19 เอเมอรัลด์ฟิลด์: ผู้เล่นทำให้คอร์บนสปิริตเหลือ 0 เองไม่ได้ (ย้ายคอร์ / จ่ายคอสต์ / วางคอร์จากสปิริต) · ด้วยเอฟเฟกต์ยังทำได้
 * = action ของผู้เล่น (ไม่ใช่การตอบตัวเลือกของเอฟเฟกต์) ที่ทำให้สปิริตบนสนามสูญสลาย ถูกปฏิเสธ
 */
function selfDepleteGuard(ctx: Ctx, action: Action): void {
  const { s, db } = ctx;
  if (!ctx.start || action.type === 'choose' || ctx.start.queue.length > 0) return;
  if (!fieldRuleSource(s, db, 'noSelfDeplete')) return;
  // เฉพาะการสูญสลาย (คอร์หมด) ที่เกิดก่อนเอฟเฟกต์ใด ๆ ของ action นี้ทำงาน = ผู้เล่นทำเอง (ถูกทำลาย / สูญสลายด้วยเอฟเฟกต์ ไม่นับ)
  for (const e of ctx.events) {
    if (e.type === 'effectResolving' || e.type === 'destroyed') return;
    if (e.type !== 'depleted') continue;
    const before = ctx.start.cards[e.cardId];
    if (!before || !PLAYERS.some((p) => ctx.start!.players[p].field.includes(e.cardId))) continue;
    if (db.get(before.cardNo).type === 'ultimate' || !isSpiritCard(ctx.start, db, e.cardId)) continue;
    fail('CORE_LOCKED', 'เอเมอรัลด์ฟิลด์: ทำให้คอร์บนสปิริตเหลือ 0 เองไม่ได้');
  }
}

/**
 * BS19 ประตูปราสาทงูยักษ์: เมนสเต็ปของเจ้าของเทิร์น สปิริตของเจ้าของเทิร์นที่ถูกวางคอร์เพิ่ม (ไม่ใช่ตอนอัญเชิญ) เสื่อมสภาพ
 * เทียบจำนวนคอร์กับก่อน action (ctx.start): ตัวที่เพิ่งลงสนามใน action นี้ = วางคอร์เพื่ออัญเชิญ ไม่นับ
 */
function coreGainExhaust(ctx: Ctx): void {
  const { s, db } = ctx;
  if (s.phase !== 'main' || !ctx.start || s.winner || s.choice) return;
  const tp = s.turnPlayer;
  const src = staticSources(s, db, [opponentOf(tp)], 'oppCoreGainExhaust')[0];
  if (!src) return;
  for (const id of [...s.players[tp].field]) {
    const c = s.cards[id]!;
    const before = ctx.start.cards[id];
    if (!before || !ctx.start.players[tp].field.includes(id) || c.state !== 'refresh' || c.cores.length <= before.cores.length) continue;
    if (db.get(c.cardNo).type === 'ultimate' || !isSpiritCard(s, db, id)) continue;
    if (effectBlocked(s, db, src.cardId, id) || fieldLockSource(s, db, id, 'noExhaust')) continue;
    c.state = 'exhausted';
    emitStatic(ctx, src);
    emit(ctx, { type: 'exhausted', cardId: id });
    queueExhaustTriggers(ctx, id);
  }
  if (s.queue.length > 0 && !s.choice) runQueue(ctx);
}

function payCoreTax(ctx: Ctx, cardId: string): boolean {
  const { s } = ctx;
  const card = s.cards[cardId]!;
  const core = card.cores.find((c) => !s.cores[c]!.isSoul);
  if (!core) return true;
  card.cores = card.cores.filter((c) => c !== core);
  // BS10 = ไปวอยด์ · BS27 อาริอค (มีการ์ดอยู่ใต้) = ไปแทรชเจ้าของ
  if (coreTaxed(s, card.owner)) {
    delete s.cores[core];
    emit(ctx, { type: 'coresRemoved', cardId, count: 1, to: 'void' });
  } else {
    const src = underTaxSource(s, ctx.db, cardId);
    if (src) emitStatic(ctx, src);
    s.players[card.owner].trashCores.push(core);
    emit(ctx, { type: 'coresRemoved', cardId, count: 1, to: 'trash' });
  }
  checkDepletion(ctx);
  return s.players[card.owner].field.includes(cardId);
}

/** ประกาศโจมตีต่อหลังผ่านเงื่อนไข (และจ่ายคอร์ของสุสานของจักรพรรดิมารแล้ว): เสื่อมสภาพผู้โจมตี + เริ่มการต่อสู้ */
function beginAttack(ctx: Ctx, player: PlayerId, attackerId: string, fa: { attackerId: string; holderId: string } | null | undefined): void {
  const { s } = ctx;
  const card = s.cards[attackerId]!;
  // BS27 ชีดัส: "อัลติเมท…ที่โจมตีครั้งถัดไป คอสต์ +N" (ในเทิร์นนี้)
  {
    const next = (s.nextAttackCostBoost ?? []).filter((t) => t.turn === s.turn && t.player === player);
    const hit = next.filter((t) => matchesFilter(s, ctx.db, attackerId, t.filter));
    if (hit.length) {
      s.nextAttackCostBoost = (s.nextAttackCostBoost ?? []).filter((t) => !hit.includes(t));
      s.cardCostBoosts = [...(s.cardCostBoosts ?? []).filter((t) => t.turn === s.turn), ...hit.map((t) => ({ cardId: attackerId, turn: s.turn, amount: t.amount }))];
    }
  }
    // Double Drive: โจมตีต่อขณะเสื่อมสภาพอยู่แล้ว = ไม่ใช่การเสื่อมสภาพใหม่ (ไม่ปลุก trigger เสื่อมสภาพ)
    const wasRefresh = card.state === 'refresh';
    // BS30 คิงอ็อกซ์ที่ 5: โจมตีครั้งแรกของเทิร์นโดยไม่เสื่อมสภาพ
    const noEx = wasRefresh ? firstAttackNoExhaustSource(s, ctx.db, attackerId) : null;
    if (noEx) emitStatic(ctx, noEx);
    else card.state = 'exhausted';
    // BS14 "การต่อสู้ครั้งแรกในเทิร์น" (สตีม ไทรเซรา)
    s.battlesThisTurn = { turn: s.turn, count: (s.battlesThisTurn?.turn === s.turn ? s.battlesThisTurn.count : 0) + 1 };
    s.battle = {
      attackerId,
      blockers: [],
      maxBlockers: 1,
      consecutiveBlade: false,
      chosenBlockers: [],
      step: 'flashBeforeBlock',
      flash: { priority: opponentOf(player), consecutivePasses: 0 },
      mustBlock: false,
      endAttackStepAfter: false,
      endEffects: [],
      lifeOnBlockerDestroyed: 0,
      lifeOnBlockerDestroyedByBlade: 0,
    };
    // แคนดี้-ซาร์ด: ป้องกันได้ด้วยสปิริต/อัลติเมทตั้งแต่ 1 ตัวที่ Lv รวมตั้งแต่ N (ป้องกันหลายตัวได้)
    const lb = levelBlockFor(ctx, attackerId);
    if (lb) {
      s.battle.levelBlock = lb;
      s.battle.maxBlockers = 99;
    }
    s.battleMagic = [];
    // BS10 เฮียคุเตะ: ในเทิร์นนี้สปิริตที่ได้รับ "[เมื่อสปิริตนี้โจมตี] คู่แข่งสั่งใช้เบิร์สไม่ได้"
    if ((s.attackNoBurstGrants ?? []).some((g) => g.player === player && g.turn === s.turn && matchesFilter(s, ctx.db, attackerId, g.filter))) s.battle.noBurst = opponentOf(player);
    // BS16 นีโอ แอกเกรสซีฟเรจ: True-Rage ที่ได้รับในเทิร์นนี้
    if ((s.turnRage ?? []).some((t) => t.cardId === attackerId && t.turn === s.turn)) s.battle.mustBlock = true;
    emit(ctx, { type: 'attackDeclared', attackerId });
    // อิจิโกะฮิโทฟุริ: ผู้รวมร่างที่ระบุไว้เข้าป้องกันเองถ้าป้องกันได้
    if (fa) {
      const hc = fa.holderId ? s.cards[fa.holderId]! : null;
      if (hc)
      if ((hc.state === 'refresh' || canBlockExhausted(s, ctx.db, fa.holderId)) && !attackerUnblockable(s, attackerId, ctx.db.get(hc.cardNo).type)) {
        s.battle.chosenBlockers.push(fa.holderId);
        s.battle.skipFlash1 = true;
      }
    }
    // "ต้องโจมตีมาที่สปิริตนี้" (ราดัน): สปิริตนั้นเข้าป้องกันเองถ้าป้องกันได้
    for (const h of fa ? [] : forceAttackHolders(s, ctx.db, player)) {
      if (!matchesFilter(s, ctx.db, attackerId, h.filter)) continue;
      const hc = s.cards[h.id]!;
      const ok = (hc.state === 'refresh' || canBlockExhausted(s, ctx.db, h.id)) && !attackerUnblockable(s, attackerId, ctx.db.get(hc.cardNo).type);
      if (ok) {
        s.battle.chosenBlockers.push(h.id);
        s.battle.skipFlash1 = true;
        break;
      }
    }
    // เอฟเฟกต์ "เมื่อสปิริตนี้โจมตี" + "เมื่อสปิริตเรา...โจมตี" (เกิดพร้อมกัน) ประมวลผลก่อนเปิด Flash timing
    // Q372: จำเบรฟที่รวมร่างอยู่ตอนประกาศโจมตี (เบรฟที่มาทีหลัง = checkLateBraves)
    s.battle.bravesSeen = { [attackerId]: [...s.cards[attackerId]!.braves] };
    const batch = newBatch(ctx);
    // BS20 ปากมหึมาของเจ้าสมุทร: ผู้โจมตีต้องส่งคอร์ในรีเสิร์ฟ 1 เม็ดลงแทรช เอฟเฟกต์ [เมื่อสปิริตนี้โจมตี] ถึงทำงาน (จ่ายครั้งเดียวได้ทุกอัน Q22503)
    const effectTax = attackEffectTaxSource(s, ctx.db, attackerId);
    if (effectTax) {
      s.battle.attackEffectsOff = true;
      emitStatic(ctx, effectTax);
      if (s.players[player].reserve.some((c) => !s.cores[c]?.isSoul)) {
        enqueue(ctx, {
          controller: player,
          sourceId: effectTax.cardId,
          steps: [
            {
              do: 'chooseOne',
              options: [
                { label: 'ส่งคอร์ในรีเสิร์ฟ 1 เม็ดลงแทรช: เอฟเฟกต์ [เมื่อสปิริตนี้โจมตี] ทำงาน', steps: [{ do: 'ownReserveToTrash', count: 1 }, { do: 'attackEffectsOn' }] },
                { label: 'ไม่จ่าย (เอฟเฟกต์เมื่อโจมตีไม่ทำงาน)', steps: [] },
              ],
            },
          ],
          paidWithSoul: false,
          trashWhenDone: false,
          batch,
        });
      }
    }
    queueTriggers(ctx, attackerId, 'attack', batch);
    // Infinite Blade ที่ไม่เสื่อมสภาพเมื่อระบุเป้า: ยังไม่เสื่อมสภาพจนกว่าเอฟเฟกต์นั้นตัดสิน (releaseHeldExhaust ใน effects.ts)
    const held = wasRefresh && !noEx && holdExhaustForBlade(ctx, attackerId);
    if (held) card.state = 'refresh';
    // เลเวลเพิ่มระหว่างเอฟเฟกต์ตอนประกาศโจมตี = "เมื่อโจมตี" ที่เพิ่งเข้าเงื่อนไขทำงานได้ (recheckAttackLevel ใน effects.ts)
    s.battle.attackWindow = true;
    s.battle.attackLevels = [cardLevel(s, ctx.db, attackerId)];
    s.battle.attackSealSeen = isSealed(s, player);
    for (const id of [...s.players[player].field]) queueTriggers(ctx, id, 'allyAttack', batch, { subject: attackerId });
    // BS30 โบอาอัป: "ในเทิร์นนี้ สปิริต…ของเราได้รับ [เมื่อสปิริตนี้โจมตี] …"
    for (const t of s.turnTriggers ?? []) {
      if (t.on !== 'allyAttack' || t.player !== player || t.turn !== s.turn || (t.filter && !matchesFilter(s, ctx.db, attackerId, t.filter))) continue;
      enqueue(ctx, { controller: player, sourceId: attackerId, steps: [...t.steps], paidWithSoul: false, trashWhenDone: false, subjectId: attackerId, batch });
    }
    for (const id of [...s.players[opponentOf(player)].field]) queueTriggers(ctx, id, 'oppAttack', batch, { subject: attackerId });
    if (wasRefresh && !noEx && !held) queueExhaustTriggers(ctx, attackerId, false);
    // Burst "หลังจากสปิริต/อัลติเมทคู่แข่งโจมตี" (เซ็นโงคุฮิเมะ คุอง)
    pendBurst(ctx, opponentOf(player), 'afterOpponentAttack', undefined, ctx.db.get(s.cards[attackerId]!.cardNo).type === 'ultimate');
    runQueue(ctx);
}

/** ผู้โจมตีถูกป้องกัน: "เมื่อสปิริตนี้ถูกป้องกัน" + "เมื่อสปิริตเราถูกป้องกัน" */
function queueBlockedTriggers(ctx: Ctx, attackerId: string, blockerId: string, batch: number): void {
  const attacker = ctx.s.cards[attackerId];
  if (!attacker || !inBattle(ctx.s, attackerId)) return;
  queueTriggers(ctx, attackerId, 'blocked', batch, { blockerId });
  for (const id of [...ctx.s.players[attacker.owner].field]) queueTriggers(ctx, id, 'allyBlocked', batch, { subject: attackerId, blockerId });
  // BS27 ไวลด์แครช: "ในเทิร์นนี้ เมื่อสปิริต…ของเราถูกป้องกัน"
  for (const t of ctx.s.turnTriggers ?? []) {
    if (t.player !== attacker.owner || t.turn !== ctx.s.turn || t.on !== 'allyBlocked') continue;
    if (t.filter && !matchesFilter(ctx.s, ctx.db, attackerId, t.filter)) continue;
    enqueue(ctx, { controller: attacker.owner, sourceId: t.sourceId, steps: [...t.steps], paidWithSoul: t.paidWithSoul, trashWhenDone: false, subjectId: attackerId, batch });
  }
}

/** ต่อสู้ตัดสิน (หมวด 7 ข้อ 5-7) */
function resolveBattle(ctx: Ctx): void {
  const { s, db } = ctx;
  const battle = s.battle!;
  // SD23 โมนา / แอคทิเอ / ไรเอล: trigger "ตอนตัดสินผลการต่อสู้" (subject = การ์ดของคู่แข่งที่กำลังต่อสู้อยู่) · ครั้งเดียวต่อการต่อสู้
  let resolveTriggers = false;
  if (!battle.resolveTriggersQueued) {
    battle.resolveTriggersQueued = true;
    const before = s.queue.length;
    const batch = newBatch(ctx);
    const battlers = [battle.attackerId, ...battle.blockers].filter((id) => s.cards[id] && inBattle(s, id));
    for (const p of PLAYERS) {
      for (const id of [...s.players[p].field]) {
        for (const b of battlers) if (s.cards[b]!.owner !== p) queueTriggers(ctx, id, 'battleResolve', batch, { subject: b });
      }
    }
    resolveTriggers = s.queue.length > before;
  }
  // BS17 เบียคุ-กาโร: เอฟเฟกต์ "เมื่อตัดสินผลการต่อสู้" ทำก่อนเทียบ BP
  if (battle.resolveEffects?.length || resolveTriggers) {
    s.queue.push(...(battle.resolveEffects ?? []).filter((e) => !e.grantedHost || onFieldAny(s, e.grantedHost)));
    battle.resolveEffects = [];
    runQueue(ctx);
    if (s.winner || !s.battle) return;
    if (s.choice) {
      s.resume = 'resolveBattle';
      return;
    }
    // ผู้โจมตีออกจากสนาม / ผู้ป้องกันหายหมด = จบการต่อสู้ (ไม่เทียบ BP ไม่ลดไลฟ์)
    if (!inBattle(s, battle.attackerId) || (battle.blockers.length > 0 && !battle.blockers.some((id) => inBattle(s, id)))) {
      endBattle(ctx);
      return;
    }
  }
  battle.resolved = true;
  const attacker = s.cards[battle.attackerId]!;
  const attackerDef = db.get(attacker.cardNo);
  const defender = opponentOf(attacker.owner);

  let lostLife = false;
  let blockers = battle.blockers.filter((id) => inBattle(s, id));
  // BS14 Curse: จดผู้ป้องกันตอนตัดสินผล (ทำลายตอนจบการต่อสู้)
  battle.blockersAtResolve = [...blockers];
  // BS11 อิตทัน โมเมน: ผู้โจมตีมี Lv เท่ากับหรือมากกว่าผู้ป้องกัน = ไม่เทียบ BP และถือว่าไม่ถูกป้องกัน
  if (battle.levelUnblock === attacker.owner && blockers.length > 0 && blockers.every((id) => cardLevel(s, db, attacker.id) >= cardLevel(s, db, id))) blockers = [];
  // BS28 โลกจันทราฯ: ไม่เทียบ BP และถือว่าไม่ถูกป้องกัน
  if (battle.asUnblocked) blockers = [];
  // SD15 แอกเซลา: ผู้ป้องกันทุกตัว BP ต่ำกว่าผู้โจมตี = ไม่เทียบ BP ถือว่าไม่ถูกป้องกัน
  if (battle.asUnblockedBelowAtk && blockers.length > 0 && blockers.every((id) => currentBp(s, db, id) < currentBp(s, db, attacker.id))) blockers = [];
  // BS19 กาเบรียลเลน: ผู้ป้องกัน BP ไม่เกิน N ตอนตัดสินผล = ไม่เทียบ BP ถือว่าไม่ถูกป้องกัน (ผู้ป้องกันไม่ฟื้นสภาพ Q4100)
  if (battle.asUnblockedMaxBp !== undefined && blockers.length > 0 && blockers.every((id) => db.get(s.cards[id]!.cardNo).type !== 'ultimate' && currentBp(s, db, id) <= battle.asUnblockedMaxBp!)) blockers = [];
  // BS29 จักกลิงกาเรียน: เทียบ BP กับผู้ป้องกันคอสต์ตั้งแต่ N = ไม่เทียบ BP ถือว่าไม่ถูกป้องกัน
  if (blockers.length > 0) {
    const src = unblockedVsCostSource(s, db, attacker.id, blockers);
    if (src) {
      emitStatic(ctx, src);
      blockers = [];
    }
  }
  if (blockers.length === 0) {
    // BS10 เพลิงจิ้งจอกอิมแพ็ค: สปิริตเผ่าที่ระบุของผู้ใช้ไม่ถูกป้องกัน → เจ็มกลายเป็นสีนั้น N เม็ด
    const siu = battle.symbolIfUnblocked;
    if (siu && siu.player === attacker.owner && attackerDef.family.includes(siu.family)) battle.symbolOverride = { cardId: attacker.id, color: siu.color as never, count: siu.count };
    const extra = Object.values(extraSymbols(s, db, attacker.id)).reduce<number>((n, v) => n + (v ?? 0), 0);
    const override = symbolOverrideOf(s, db, attacker.id)?.count ?? null;
    let dmg = override ?? symbolCount(attackerDef) + braveSymbols(ctx, attacker.id) + extra;
    // ทิพบอล: ในเทิร์นนี้การ์ดที่มีเจ็มตั้งแต่ N เม็ดถือว่ามีเจ็ม 0
    if (s.symbolsZero?.turn === s.turn && dmg >= s.symbolsZero.minSymbols) dmg = 0;
    if (symbolsZeroCard(s, attacker.id, db)) dmg = 0;
    // BS30 ซิเบลซ่าหอกแรก: การโจมตีของตัวที่มีเจ็มตั้งแต่ N เม็ด ไม่ทำให้ไลฟ์ลด
    if (dmg > 0) {
      const noLife = staticSources(s, db, ['p1', 'p2'], 'symbolsNoLife').find((src) => {
        const a2 = db.get(s.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'symbolsNoLife' && x.source === src.source);
        return a2?.kind === 'symbolsNoLife' && dmg >= a2.minSymbols && (!a2.ownOnly || s.cards[src.cardId]!.owner !== attacker.owner);
      });
      if (noLife) {
        emitStatic(ctx, noLife);
        dmg = 0;
      }
    }
    // BS14 เอคลิปส์ ดราก้อน: การโจมตีของสปิริตคอสต์ไม่เกิน N ไลฟ์ของผู้เล่นทุกคนไม่ลดลง
    {
      const low = lifeImmuneLowCostSource(s, db, attacker.id);
      if (low && dmg > 0) {
        emitStatic(ctx, low);
        dmg = 0;
      }
    }
    // BS04 No.1 นอร์ธซีโรด: ไลฟ์ไม่ได้รับความเสียหายจากอัลติเมท BP ไม่เกิน N ของคู่แข่ง
    {
      const imm = dmg > 0 ? lifeImmuneFromAttackerSource(s, db, defender, attacker.id) : null;
      if (imm) {
        emitStatic(ctx, imm);
        dmg = 0;
      }
    }
    // ลิมิเต็ดบาเรีย: ไลฟ์ไม่ได้รับความเสียหายจากการโจมตีของสปิริตคอสต์ตั้งแต่ N
    if (lifeShielded(s, db, defender, attacker.id)) dmg = 0;
    // BS23 ลิบรา-โกเล็ม: ขณะที่สปิริตนี้อยู่ในรูปแบบฟื้นสภาพ ไลฟ์ของคู่แข่งไม่ลดลง
    if (s.battle?.noLifeIfRefreshed === attacker.id && attacker.state === 'refresh') dmg = 0;
    // BS28 บับบลี่คอนฟิวส์: ในการต่อสู้นี้ ไลฟ์ของผู้ป้องกันไม่ลดจากการโจมตี
    if (s.battle?.lifeShield === defender) dmg = 0;
    // BS11 หิมะน้ำแข็ง เซอร์เคิล: การ์ดที่ถูกระบุทำความเสียหายแก่ไลฟ์ไม่ได้ในเทิร์นนี้
    if ((s.noLifeDamageCards ?? []).some((l) => l.cardId === attacker.id && l.player === defender && l.turn === s.turn)) dmg = 0;
    // BS08 กำแพงผลึกขาว (โซลคอร์): ในเทิร์นนี้ไลฟ์เสียหายรวมได้ไม่เกิน 1 (loseLife ตัดซ้ำอีกชั้นสำหรับความเสียหายทุกแบบ)
    dmg = Math.min(dmg, lifeDamageLeft(s, defender));
    // SD19 เบลซซิ่งเบิร์ส: ในเทิร์นนี้ การโจมตีของสปิริตคู่แข่งทำให้ไลฟ์ลดลงได้ครั้งละ 1
    if (dmg > 1 && perAttackLifeCapped(s, db, defender, attacker.id)) dmg = 1;
    // BS35 กลอเรียส-ชีพ: ไลฟ์จะลดโดยคู่แข่ง = เจ้าของไลฟ์เลือกทิ้งเด็คแทนได้ (ถามครั้งเดียวต่อการต่อสู้ · พักการตัดสินผลไว้ระหว่างถาม)
    if (dmg > 0 && !battle.lifeGuard) {
      const g = lifeMillGuardSource(s, db, defender);
      // BSC05 ลอเรีย ไชเกิร์ล: นำสปิริตนี้กลับไปใต้สุดเด็คแทนไลฟ์ลด
      const sb = g ? null : staticSources(s, db, [defender], 'lifeLossSelfBottomGuard').find((src) => {
        const a = db.get(s.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'lifeLossSelfBottomGuard' && x.source === src.source);
        return a?.kind === 'lifeLossSelfBottomGuard' && conditionHolds(s, src.cardId, a.if, false, false, db) && s.players[defender].field.includes(src.cardId);
      });
      if (sb) {
        battle.lifeGuard = 'asked';
        const name = db.get(s.cards[sb.cardId]!.cardNo).name;
        enqueue(ctx, {
          controller: defender,
          sourceId: sb.cardId,
          source: sb.source,
          steps: [{ do: 'chooseOne', options: [{ label: `นำ${name}กลับไปใต้สุดเด็ค: ไลฟ์ไม่ลด`, steps: [{ do: 'lifeGuardSelfBottom' }] }, { label: 'ไม่ใช้: เสียไลฟ์ตามปกติ', steps: [] }] }],
          paidWithSoul: false,
          trashWhenDone: false,
        });
        runQueue(ctx);
        if (s.winner || !s.battle) return;
        if (s.choice) {
          s.resume = 'resolveBattle';
          return;
        }
        if (!inBattle(s, battle.attackerId)) {
          endBattle(ctx);
          return;
        }
      }
      if (g) {
        battle.lifeGuard = 'asked';
        const name = db.get(s.cards[g.cardId]!.cardNo).name;
        enqueue(ctx, {
          controller: defender,
          sourceId: g.cardId,
          source: g.source,
          steps: [{ do: 'chooseOne', options: [{ label: `ทิ้งการ์ด ${g.count} ใบจากบนสุดเด็ค: ไลฟ์ไม่ลด (${name})`, steps: [{ do: 'lifeGuardMill', count: g.count, battle: true }] }, { label: 'ไม่ใช้: เสียไลฟ์ตามปกติ', steps: [] }] }],
          paidWithSoul: false,
          trashWhenDone: false,
        });
        runQueue(ctx);
        if (s.winner || !s.battle) return;
        if (s.choice) {
          s.resume = 'resolveBattle';
          return;
        }
        if (!inBattle(s, battle.attackerId)) {
          endBattle(ctx);
          return;
        }
      }
    }
    // BSC06 มังกรสันติ: การโจมตีนี้จะลดไลฟ์คู่แข่ง = ผู้โจมตีเลือกอัญเชิญการ์ดในมือที่ตรงตัวกรองไม่จ่ายคอสต์แทนได้ (ถามครั้งเดียว · พักการตัดสินผลไว้ระหว่างถาม)
    {
      const lr = battle.lifeReplace;
      if (dmg > 0 && battle.lifeGuard !== 'used' && lr && !lr.asked && lr.sourceId === attacker.id) {
        lr.asked = true;
        if (handCards(s, attacker.owner).some((id) => matchesFilter(s, db, id, lr.filter))) {
          enqueue(ctx, {
            controller: attacker.owner,
            sourceId: lr.sourceId,
            steps: [{ do: 'chooseOne', options: [{ label: 'อัญเชิญการ์ดในมือไม่จ่ายคอสต์แทนการลดไลฟ์ของคู่แข่ง', steps: [{ do: 'battleLifeReplaceSummon', filter: lr.filter, used: true }, { do: 'summonFromHandFree', filter: lr.filter }] }, { label: 'ไม่ใช้: ลดไลฟ์ของคู่แข่งตามปกติ', steps: [] }] }],
            paidWithSoul: false,
            trashWhenDone: false,
          });
          runQueue(ctx);
          if (s.winner || !s.battle) return;
          if (s.choice) {
            s.resume = 'resolveBattle';
            return;
          }
          if (!inBattle(s, battle.attackerId)) {
            endBattle(ctx);
            return;
          }
        }
      }
      if (lr?.used) dmg = 0;
    }
    if (battle.lifeGuard === 'used') dmg = 0;
    // ลองเคพ: เสียหายได้ 1 เม็ดต่อสปิริต 1 ตัวต่อเทิร์น
    if (dmg > 0 && lifeDamageCapped(s, db, defender, attacker.id)) {
      const rec = s.lifeDamageBy?.turn === s.turn && s.lifeDamageBy.player === defender ? s.lifeDamageBy : { turn: s.turn, player: defender, ids: [] as string[] };
      // BS30 ทริปเปิลเฮฟวี่: รวมทุกการโจมตีในเทิร์นไม่เกิน 1
      const capped = rec.ids.includes(attacker.id) || (lifeDamageCapTotal(s, db, defender, attacker.id) && rec.ids.length > 0) ? 0 : 1;
      if (capped < dmg) emitStatic(ctx, staticSources(s, db, [defender], 'lifeDamageCap'));
      dmg = capped;
      s.lifeDamageBy = { ...rec, ids: [...rec.ids, attacker.id] };
    }
    if (dmg > 0) {
      // BS14 ควีน เมดูค: สปิริตที่มี Destructive Curse ทำให้ไลฟ์ลด = คอร์ไลฟ์ไปวอยด์
      const toVoid = lifeVoidSource(s, db, attacker.id);
      if (toVoid && dmg > 0) emitStatic(ctx, toVoid);
      if (loseLife(ctx, defender, dmg, attacker.owner, toVoid ? 'void' : battle.coresToTrashBy === attacker.owner ? 'trash' : 'reserve', true)) return;
      lostLife = true;
      battle.lifeHitBy = attacker.id;
      // BS24 ไดเมนชันชิลด์: ไลฟ์ลดจากผู้โจมตีที่ตรงตัวกรอง = ทำลายผู้โจมตีนั้น
      const dh = battle.destroyOnLifeHit;
      if (dh && dh.player === defender && s.players[attacker.owner].field.includes(attacker.id) && matchesFilter(s, db, attacker.id, dh.filter)) {
        destroyCard(ctx, attacker.id, defender, { bySource: dh.sourceId, effect: true });
      }
      // ไลฟ์ลดด้วยการโจมตี (ไม่ถูกป้องกัน · ตามเจ็ม) = ทางเดียวที่นับเป็น "การโจมตีทำให้ไลฟ์ลด" (Q189)
      queueLifeLostTriggers(ctx, defender, dmg, attacker.id, true);
    }
  } else if (battle.noCompare) {
    // BS15 แบทเทิลแคนเซิล: จบการต่อสู้โดยไม่เทียบ BP (ไม่มีใครถูกทำลายจากการต่อสู้)
    emit(ctx, { type: 'battleCancelled' });
  } else {
    // เทียบ BP กับผู้ป้องกันทีละตัว โดยใช้ BP ก่อนมีใครถูกทำลาย (ต่อสู้พร้อมกัน)
    // BS10 เจเนอรัล เซโตะไดโช: ในการต่อสู้นี้เทียบ Lv แทน BP
    // BS26 เชนจ์ลิง: ฝั่งที่เลือกเทียบ BP ด้วยอัลติเมทที่ระบุแทน
    const sub = battle.bpSub && s.players[battle.bpSub.player].field.includes(battle.bpSub.cardId) ? battle.bpSub : null;
    const power = (id: string) => {
      const who = sub && s.cards[id]!.owner === sub.player ? sub.cardId : id;
      return battle.compareLevel ? cardLevel(s, db, who) : currentBp(s, db, who);
    };
    const bpA = power(attacker.id);
    // BS35 ฟรุตเชนจ์: เมื่อเทียบ BP สลับ BP ของทั้งสองฝ่าย (atk = BP ของผู้โจมตีที่ใช้เทียบกับผู้ป้องกันตัวนั้น)
    // สลับ BP = มีผลกับทั้งสองตัว: ตัวไหนไม่รับผลเอฟเฟกต์ของการ์ดต้นเหตุ (Ultra Shield ฯลฯ) = ไม่สลับคู่นั้น
    // (ผู้เล่นรายงาน 86.11.1: ฟรุตเชนจ์ (เหลือง) สลับ BP สไตรค์เวิร์ม-เลโอ RV ที่มี Ultra Shield เหลือง · ตีความ: สลับไม่ได้ทั้งคู่)
    const swapOk = (id: string) => {
      if (!battle.swapBp || battle.compareLevel) return false;
      const by = battle.swapBpBy;
      if (!by || !s.cards[by]) return true;
      for (const x of [attacker.id, id]) {
        const blk = effectBlocker(s, db, by, x);
        if (blk) {
          if (blk !== 'battle') emitStatic(ctx, blk);
          return false;
        }
      }
      return true;
    };
    const results = blockers.map((id) => (swapOk(id) ? { id, bp: bpA, atk: power(id) } : { id, bp: power(id), atk: bpA }));
    // BS28 นีลา: ตัวที่ BP สูงกว่าถูกทำลายแทน (เท่ากัน = ทั้งคู่)
    const rev = !!battle.reverseBp;
    const blockerLost = (r: { bp: number; atk: number }) => (rev ? r.bp >= r.atk : r.bp <= r.atk);
    const attackerLost = (r: { bp: number; atk: number }) => (rev ? r.atk >= r.bp : r.atk <= r.bp);
    const destroyedBlockers = results.filter(blockerLost).map((r) => r.id);
    const attackerLoses = results.some(attackerLost);
    // BS17 ธงโจรสลัดมังกรสามหัว: จดการ์ดที่ถูกทำลายจากการเทียบ BP
    battle.bpDestroyed = [...destroyedBlockers, ...(attackerLoses ? [attacker.id] : [])];
    battle.bpDestroying = true;
    for (const id of destroyedBlockers) destroyCard(ctx, id, attacker.owner, { bySource: attacker.id });
    delete battle.bpDestroying;
    if (s.winner) return;
    if (attackerLoses) destroyCard(ctx, attacker.id, defender, { bySource: results.find(attackerLost)!.id });
    if (s.winner) return;
    boltOnBattleLoss(ctx);
    // BS24 อัลฟาร์ด: อัลติเมทนี้ถูกทำลายจากการเทียบ BP เพียงฝ่ายเดียว = ทำลายการ์ดคู่แข่งที่ต่อสู้อยู่ 1 ตัว
    if (attackerLoses && destroyedBlockers.length === 0 && (battle.lossRevenge ?? []).includes(attacker.id)) {
      const foe = blockers.find((id) => s.players[defender].field.includes(id));
      if (foe) destroyCard(ctx, foe, attacker.owner, { bySource: attacker.id, effect: true });
      if (s.winner) return;
    }
    // BS09 "เมื่อสปิริตของเราชนะและทำลายสปิริตคู่แข่งจากการต่อสู้เทียบ BP"
    {
      const batch = newBatch(ctx);
      const winners: string[] = [];
      // BS22 คีรีเอล: เทียบ Lv แทน BP = ไม่ใช่ "ทำลายด้วยการเทียบ BP" เอฟเฟกต์แบบนั้นไม่ทำงาน (Q4402)
      if (!battle.compareLevel) {
        if (!attackerLoses && destroyedBlockers.length > 0) winners.push(attacker.id);
        for (const r of results) if (!blockerLost(r) && attackerLost(r)) winners.push(r.id);
      }
      for (const w of winners) {
        if (!s.cards[w] || !s.players[s.cards[w]!.owner].field.includes(w)) continue;
        // BS16 เอ็นเตอร์ไพรซ์: "เมื่อทำลายได้ด้วยการเทียบ BP เท่านั้น"
        for (const ws of battle.winSteps ?? []) if (ws.cardId === w) enqueue(ctx, { controller: ws.controller, sourceId: w, steps: [...ws.steps], paidWithSoul: false, trashWhenDone: false });
        // P15 โครพาร์ด: "ทำลายเฉพาะสปิริตของคู่แข่ง" = การ์ดที่แพ้เป็นสปิริตทั้งหมด
        const victims = w === attacker.id ? destroyedBlockers : [attacker.id];
        const victimsSpiritOnly = victims.every((v) => ctx.db.get(s.cards[v]!.cardNo).type !== 'ultimate');
        for (const id of [...s.players[s.cards[w]!.owner].field]) queueTriggers(ctx, id, 'allyWonBattle', batch, { subject: w, victimsSpiritOnly });
        // BS29 อัลติเมทธันเดอร์โบลต์: "ในเทิร์นนี้ เมื่ออัลติเมทของเราทำลายเฉพาะสปิริต/อัลติเมทของคู่แข่งจากการเทียบ BP"
        {
          const owner = s.cards[w]!.owner;
          for (const t of s.turnTriggers ?? []) {
            if (t.player !== owner || t.turn !== s.turn || t.on !== 'allyWonBattle' || (t.filter && !matchesFilter(s, ctx.db, w, t.filter))) continue;
            enqueue(ctx, { controller: owner, sourceId: t.sourceId, steps: [...t.steps], paidWithSoul: t.paidWithSoul, trashWhenDone: false, subjectId: w, batch });
          }
        }
        // SD26 ซันเบรกเกอร์: "ในเทิร์นนี้ เมื่อสปิริต/อัลติเมทรวมร่างของเราทำลายเฉพาะฝ่ายคู่แข่งจากการเทียบ BP"
        if (s.cards[w]!.braves.length > 0) {
          const owner = s.cards[w]!.owner;
          for (const t of s.turnTriggers ?? []) {
            if (t.player !== owner || t.turn !== s.turn || t.on !== 'allyBravedWonBattle') continue;
            enqueue(ctx, { controller: owner, sourceId: t.sourceId, steps: [...t.steps], paidWithSoul: t.paidWithSoul, trashWhenDone: false, subjectId: w, batch });
          }
        }
        // ไลฟ์คู่แข่งที่ลดจากเอฟเฟกต์ "ชนะการเทียบ BP" เหล่านี้ = ไลฟ์ลดด้วยเอฟเฟกต์ ไม่ใช่การโจมตี (Q&A ทางการ Q189)
      }
    }
    // "ชนะและทำลายสปิริตคู่แข่งจากการเทียบ BP → ฟื้นสภาพ" (คาราคุริโอโอคามิ)
    const ultOnlyOk = (id: string, victims: string[]) => !(battle.refreshOnWinUlt ?? []).includes(id) || (victims.length > 0 && victims.every((v) => ctx.db.get(s.cards[v]!.cardNo).type === 'ultimate'));
    // SD35 ไวลด์ไรด์ (ในเทิร์นนี้): ทำลาย "เฉพาะสปิริต" ของคู่แข่ง (ไม่ใช่อัลติเมท)
    const turnWin = (id: string, victims: string[]) =>
      (s.refreshOnWinCards ?? []).some((r) => r.cardId === id && r.turn === s.turn) && victims.length > 0 && victims.every((v) => ctx.db.get(s.cards[v]!.cardNo).type !== 'ultimate');
    const winRefresh = (id: string, victims: string[]) => (battle.refreshOnWin?.includes(id) && ultOnlyOk(id, victims)) || turnWin(id, victims);
    if (!attackerLoses && destroyedBlockers.length > 0 && inBattle(s, attacker.id) && winRefresh(attacker.id, destroyedBlockers)) {
      refreshByEffect(ctx, attacker.id, attacker.id);
    }
    // BS28 บาร์บาริฮอปเปอร์ (ในเทิร์นนี้): ผู้โจมตีทำลายเฉพาะสปิริต/อัลติเมทคู่แข่งจากการเทียบ BP (ตัวเองไม่ถูกทำลาย) = ไลฟ์คู่แข่ง 1 เม็ดลงแทรช
    if (!attackerLoses && destroyedBlockers.length > 0 && inBattle(s, attacker.id) && (s.lifeOnWinCards ?? []).some((r) => r.cardId === attacker.id && r.turn === s.turn)) {
      const toRes = (s.lifeOnWinCards ?? []).some((r) => r.cardId === attacker.id && r.turn === s.turn && r.toReserve);
      enqueue(ctx, { controller: attacker.owner, sourceId: attacker.id, steps: [{ do: 'opponentLifeToReserve', count: 1, ...(toRes ? {} : { to: 'trash' as const }) }], paidWithSoul: false, trashWhenDone: false });
    }
    // BS29 ดรีมรีเวนจ์: สปิริตที่ฟื้นสภาพด้วยเมจิคนี้ทำลายเฉพาะฝ่ายคู่แข่งด้วยการเทียบ BP (โจมตี/ป้องกัน)
    {
      const winSteps = (id: string) => {
        for (const r of [...(s.winStepsCards ?? []).filter((x) => x.cardId === id && x.turn === s.turn), ...(battle.winStepsChosen ?? []).filter((x) => x.cardId === id)])
          enqueue(ctx, { controller: r.controller, sourceId: r.sourceId, steps: [...r.steps], paidWithSoul: false, trashWhenDone: false });
      };
      if (!battle.compareLevel && !attackerLoses && destroyedBlockers.length > 0 && inBattle(s, attacker.id)) winSteps(attacker.id);
      if (!battle.compareLevel) for (const r of results) if (!blockerLost(r) && attackerLost(r) && inBattle(s, r.id)) winSteps(r.id);
    }
    // BS15 โคเคทริส: ผู้ป้องกันที่ชนะและทำลายผู้โจมตีจากการเทียบ BP → ฟื้นสภาพ
    for (const r of results) if (!blockerLost(r) && attackerLost(r) && inBattle(s, r.id) && winRefresh(r.id, [attacker.id])) refreshByEffect(ctx, r.id, r.id);

    // BS27 [Stampede]: ทำลายผู้ป้องกันได้ทั้งหมด = ป้องกันต่อด้วยตัวถัดไป (ทำใน endBattle)
    // (ข้อควรทราบ: ทำลาย → เลือกเป้าใหม่ → ลงแทรช → เบิร์ส → ประกาศป้องกัน = เลือกก่อนเอฟเฟกต์/เบิร์สอื่น)
    if (battle.chargeChain && !attackerLoses && destroyedBlockers.length > 0 && destroyedBlockers.length === blockers.length && inBattle(s, attacker.id)) {
      battle.chargeExclude = [...destroyedBlockers, ...destroyedBlockers.flatMap((id) => [...(battle.bravesSeen?.[id] ?? []), ...(s.cards[id]?.braves ?? [])])];
      s.queue.unshift({ controller: attacker.owner, sourceId: attacker.id, steps: [{ do: 'chargePick' }], paidWithSoul: false, trashWhenDone: false, announce: false });
    }
    const perBlocker = battle.lifeOnBlockerDestroyed + (battle.consecutiveBlade ? battle.lifeOnBlockerDestroyedByBlade : 0);
    if (destroyedBlockers.length > 0 && perBlocker > 0 && !guardedLifeLoss(ctx, defender, perBlocker * destroyedBlockers.length, attacker.owner, 'reserve', attacker.id)) {
      // ทำลายผู้ป้องกัน → ไลฟ์ลด = เอฟเฟกต์ (ไม่ใช่ "การโจมตีทำให้ไลฟ์ลด" · Q&A ทางการ Q189)
      if (loseLife(ctx, defender, perBlocker * destroyedBlockers.length, attacker.owner)) return;
      queueLifeLostTriggers(ctx, defender, perBlocker * destroyedBlockers.length, attacker.id);
    }
    // อุสึบะคาเงโร่: ชนะและทำลายจากการเทียบ BP → ส่งคอร์ไลฟ์คู่แข่งลงแทรช
    // [Consecutive Blade] ทำลายผู้ป้องกันได้ 2 ตัว ก็เกิดผลครั้งเดียว (กติกา 14 Consecutive Blade ข้อควรรู้ 2: เบรฟแบบเบโอวูฟ)
    const toTrash = !attackerLoses ? (battle.lifeOnBlockerDestroyedTrash ?? 0) : 0;
    if (destroyedBlockers.length > 0 && toTrash > 0 && !guardedLifeLoss(ctx, defender, toTrash, attacker.owner, 'trash', attacker.id)) {
      // อุสึบะคาเงโร่: เอฟเฟกต์ ไม่ใช่ "การโจมตีทำให้ไลฟ์ลด" (Q189 · ผู้เล่นรายงาน 86.7.6: แคนเซิร์ด Lv2 เคยทำงาน)
      if (loseLife(ctx, defender, toTrash, attacker.owner, 'trash')) return;
      queueLifeLostTriggers(ctx, defender, toTrash, attacker.id);
    }
  }

  // เอฟเฟกต์ "เมื่อการโจมตีทำให้คู่แข่งเสียไลฟ์" (ผู้โจมตียังอยู่บนสนาม)
  if (lostLife && inBattle(s, attacker.id)) {
    if ((s.hitLifeTurn ?? []).some((t) => t.cardId === attacker.id && t.turn === s.turn)) {
      enqueue(ctx, { controller: attacker.owner, sourceId: attacker.id, steps: [{ do: 'opponentLifeToReserve', count: 1 }], paidWithSoul: false, trashWhenDone: false, announce: false });
    }
    // BS17 ซาราตี: "ในการต่อสู้นี้ เมื่อการโจมตีของอัลติเมทนี้ทำให้ไลฟ์คู่แข่งลดลง"
    for (const hs of battle.hitLifeSteps ?? []) if (hs.cardId === attacker.id) enqueue(ctx, { controller: hs.controller, sourceId: attacker.id, ...(hs.source !== undefined ? { source: hs.source } : {}), steps: [...hs.steps], paidWithSoul: false, trashWhenDone: false });
    const batch = newBatch(ctx);
    queueTriggers(ctx, attacker.id, 'attackHitLife', batch);
    // BS24 แมนทิส: "ในเทิร์นนี้ เมื่อการโจมตีของสปิริต/อัลติเมท…ของเราทำให้ไลฟ์ของคู่แข่งลดลง"
    for (const t of s.turnTriggers ?? []) {
      if (t.player !== attacker.owner || t.turn !== s.turn || t.on !== 'allyAttackHitLife') continue;
      if (t.filter && !matchesFilter(s, ctx.db, attacker.id, t.filter)) continue;
      enqueue(ctx, { controller: attacker.owner, sourceId: t.sourceId, steps: [...t.steps], paidWithSoul: t.paidWithSoul, trashWhenDone: false, subjectId: attacker.id, batch });
    }
    for (const id of [...s.players[attacker.owner].field]) queueTriggers(ctx, id, 'allyAttackHitLife', batch, { subject: attacker.id });
  }
  // Burst (เช่น "หลังจากเราเสียไลฟ์") ทำงานก่อนการต่อสู้จบ (เอฟเฟกต์ [Flash] ของมันอ้างถึง "การต่อสู้นี้")
  runQueue(ctx);
  if (s.winner) return;
  if (s.choice) {
    s.resume = 'endBattle';
    return;
  }
  endBattle(ctx);
}

/** gem symbol ที่ผู้รวมร่างได้รับจาก Brave */
function braveSymbols(ctx: Ctx, cardId: string): number {
  return ctx.s.cards[cardId]!.braves.reduce((n, b) => n + symbolCount(ctx.db.get(ctx.s.cards[b]!.cardNo)), 0);
}

/**
 * BS17 ธงโจรสลัดมังกรสามหัว: Summon Bolt ของสปิริตที่ถูกทำลายจากการเทียบ BP ทำงาน "ตอนถูกทำลาย" ไม่ใช่ตอนจบการต่อสู้
 * (Q&A ทางการ Q22595 · ไม่ทำลายซ้ำ Q22596) = ยกเอฟเฟกต์ที่ตั้งไว้ตอนโจมตี/ป้องกันขึ้นมาอยู่กลุ่มเดียวกับ "เมื่อถูกทำลาย" ของตัวนั้น
 */
function boltOnBattleLoss(ctx: Ctx): void {
  const { s, db } = ctx;
  const battle = s.battle!;
  battle.endEffects = battle.endEffects.filter((e) => {
    if (!battle.bpDestroyed?.includes(e.sourceId) || !s.depleting?.includes(e.sourceId) || !JSON.stringify(e.steps).includes('summonBoltAfterBattleLoss')) return true;
    const on = staticSources(s, db, [e.controller], 'summonBoltOnBattleLoss').some((src) => {
      const a = db.get(s.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'summonBoltOnBattleLoss' && x.source === src.source);
      return a?.kind === 'summonBoltOnBattleLoss' && conditionHolds(s, src.cardId, a.if, false, false, db);
    });
    if (!on) return true;
    // ถูกทำลายไปแล้ว: เหลือเฉพาะตัวเลือกที่ไม่ต้องทำลายตัวเอง
    const steps = e.steps.map((st) => (st.do === 'chooseOne' ? { ...st, options: st.options.filter((o) => !o.steps.some((x) => x.do === 'destroySelf')) } : st));
    const own = s.queue.find((q) => q.sourceId === e.sourceId && q.batch !== undefined && !q.started);
    enqueue(ctx, { ...e, steps, batch: own?.batch ?? newBatch(ctx) });
    return false;
  });
}

/**
 * "เมื่อสปิริต/อัลติเมทนี้โจมตี/ป้องกัน: เมื่อจบการต่อสู้, …" ของการ์ดที่ออกจากสนามไปก่อนจบการต่อสู้ = ไม่ทำงาน
 * (Q&A ทางการ Q8737 / Q15748 / Q3211 · ผู้เล่นรายงาน สไลด์-เกิร์ม 1586568620904026193)
 * ยกเว้น Curse (ทำลายผู้ป้องกันเมื่อจบการต่อสู้): ทางการไม่ได้ตอบตรง ๆ คงแบบเดิม
 */
function fighterGone(ctx: Ctx, e: NonNullable<GameState['battle']>['endEffects'][number]): boolean {
  if (e.grantedHost || e.selfLeft === undefined) return false;
  const { s, db } = ctx;
  const c = s.cards[e.sourceId];
  if (!c || (onFieldAny(s, e.sourceId) && (c.leftField ?? 0) === e.selfLeft)) return false;
  const own = db.get(c.cardNo).abilities.some((a) => a.kind === 'trigger' && a.source === e.source && !a.granted && [a.on].flat().some((on) => on === 'attack' || on === 'block'));
  return own && !e.steps.some((st) => st.do === 'curseResolve');
}

function endBattle(ctx: Ctx): void {
  const battle = ctx.s.battle!;
  // X13 ซอร์ดเดสทินี: เบรฟชั่วคราวถูกทำลายเมื่อจบการต่อสู้ (ไม่ใช่ตอนป้องกันต่อของ Stampede)
  if (battle.tempBraves && !battle.chargeNext) destroyTempBraves(ctx);
  // BS27 [Stampede]: ทำลายผู้ป้องกันได้ = ระบุสปิริตคอสต์ต่ำที่สุดตัวถัดไปของคู่แข่งให้ป้องกัน (การต่อสู้ยังไม่จบ)
  if (battle.chargeNext) {
    const next = battle.chargeNext;
    delete battle.chargeNext;
    const s = ctx.s;
    // ข้อควรทราบ 7: เป้าใหม่หายไปก่อนประกาศป้องกัน = ไม่ป้องกัน จบการต่อสู้ · ผู้โจมตีหาย = จบ
    if (inBattle(s, battle.attackerId) && s.players[opponentOf(s.cards[battle.attackerId]!.owner)].field.includes(next) && inBattle(s, next)) {
      battle.blockers = [];
      battle.chosenBlockers = [next];
      battle.maxBlockers = 1;
      battle.direct = true;
      // จบการต่อสู้ที่พักไว้ (resume) = ถูกแทนด้วยการป้องกันต่อนี้แล้ว
      if (s.resume === 'endBattle') s.resume = null;
      applyChosenBlockers(ctx);
      return;
    }
  }
  // BS09 อุซชน: "เมื่อจบการต่อสู้ของสปิริต/อัลติเมทของเรา" (ตัวที่ต่อสู้และยังอยู่บนสนาม)
  let ended = false;
  if (!battle.endTriggersDone) {
    battle.endTriggersDone = true;
    const batch = newBatch(ctx);
    const before = ctx.s.queue.length;
    for (const id of [battle.attackerId, ...battle.blockers]) {
      const c = ctx.s.cards[id];
      if (!c || !inBattle(ctx.s, id)) continue;
      const pl = ctx.s.players[c.owner];
      for (const f of [...pl.field, ...teamHand(ctx.s, c.owner), ...teamTrash(ctx.s, c.owner)]) queueTriggers(ctx, f, 'allyBattleEnd', batch, { subject: id });
    }
    ended = ctx.s.queue.length > before;
  }
  // เอฟเฟกต์ "เมื่อจบการต่อสู้นี้" (ไฮวินด์)
  if (battle.endEffects.length > 0 || ended) {
    // [รวมร่าง] "เมื่อจบการต่อสู้" ของผู้รวมร่างที่ออกจากสนามไปแล้ว = ไม่ทำงาน (สปิริตนี้ไม่อยู่แล้ว · ไม่ตกไปที่เบรฟที่เหลือเดี่ยว)
    ctx.s.queue.push(...battle.endEffects.filter((e) => (!e.grantedHost || onFieldAny(ctx.s, e.grantedHost)) && !fighterGone(ctx, e)));
    battle.endEffects = [];
    runQueue(ctx);
    if (ctx.s.winner) return;
    if (ctx.s.choice) {
      ctx.s.resume = 'endBattle';
      return;
    }
  }
  // BSC06 เทพมารวายุ: ห้ามใช้เมจิคที่มีผลจนจบการต่อสู้นี้
  if (ctx.s.magicBans?.some((b) => b.battle)) ctx.s.magicBans = ctx.s.magicBans.filter((b) => !b.battle);
  // BS20: Lv +1 ที่มีผลจนจบการต่อสู้นี้
  if (ctx.s.turnLevelPlus?.some((t) => t.battle)) ctx.s.turnLevelPlus = ctx.s.turnLevelPlus.filter((t) => !t.battle);
  ctx.s.battle = null;
  // BP+ / เจ็มที่มีผล "จนจบช่วงนั้น" ([เมื่อสปิริตนี้โจมตี/ป้องกัน] ที่ไม่บอกระยะเวลา) หมดลง
  for (const c of Object.values(ctx.s.cards)) {
    delete c.battleBp;
    delete c.battleBpBy;
    delete c.battleBpFrom;
    delete c.battleSymbols;
    delete c.borrowed;
    delete c.battleBpDestroy;
    delete c.battleBpDestroyUlt;
    delete c.battleExhaustUlt;
    delete c.battleStack;
  }
  // BS26 ราบิตต้า: เอฟเฟกต์หายเฉพาะในการต่อสู้นี้
  if (ctx.s.negatedCards?.some((n) => n.battle)) ctx.s.negatedCards = ctx.s.negatedCards.filter((n) => !n.battle);
  // Lv สูงสุด "จนจบการต่อสู้" (เทพมารคำราม / คาโนปุส) หมดลง · เดิมค้างทั้งเทิร์น = ผู้โจมตีตัวเดิมโจมตีอีกครั้งยังเป็น Lv สูงสุด (ผู้เล่นแจ้ง 86.8.6: กรีด-ด็อก Lv1 ฟื้นสภาพ)
  if (ctx.s.maxLevelTurn?.some((t) => t.battleOf)) ctx.s.maxLevelTurn = ctx.s.maxLevelTurn.filter((t) => !t.battleOf);
  emit(ctx, { type: 'battleEnded' });
  const cond = battle.endAttackStepIf;
  const endIf = !!cond && !!ctx.s.cards[cond.sourceId] && conditionHolds(ctx.s, cond.sourceId, cond.cond, false, false, ctx.db);
  if (battle.endAttackStepAfter || endIf) afterAttackStep(ctx);
}

/** แคนดี้-ซาร์ด: Lv รวมที่ฝ่ายป้องกันต้องใช้ป้องกันผู้โจมตีนี้ (null = ป้องกันตามปกติ) */
function levelBlockFor(ctx: Ctx, attackerId: string): number | null {
  const { s, db } = ctx;
  const owner = s.cards[attackerId]!.owner;
  let need: number | null = null;
  for (const id of s.players[owner].field) {
    if (effectsNegated(s, db, id)) continue;
    const lv = cardLevel(s, db, id);
    for (const ab of db.get(s.cards[id]!.cardNo).abilities) {
      if (ab.kind !== 'blockLevelSum' || !ab.levels.includes(lv) || !conditionHolds(s, id, ab.if, false, false, db)) continue;
      if (!matchesFilter(s, db, attackerId, ab.attacker)) continue;
      emit(ctx, { type: 'staticApplied', player: owner, cardId: id, source: ab.source });
      need = Math.max(need ?? 0, ab.minLevel);
    }
  }
  return need;
}

/** Lv รวมของผู้ป้องกันที่ประกาศแล้ว */
function blockLevelTotal(ctx: Ctx): number {
  const b = ctx.s.battle;
  if (b?.pairBlock && b.pairUltimateFree && b.blockers[0] && ctx.db.get(ctx.s.cards[b.blockers[0]]!.cardNo).type === 'ultimate') return b.levelBlock ?? 2;
  if (ctx.s.battle?.pairBlock) return ctx.s.battle.blockers.length;
  return (ctx.s.battle?.blockers ?? []).reduce((n, id) => n + cardLevel(ctx.s, ctx.db, id), 0);
}

/** ฮิเมะเนโกะ: การป้องกันครั้งแรกของการต่อสู้นี้ ฝ่ายป้องกันส่งคอร์รีเสิร์ฟลงแทรช (คอร์ปกติก่อน) */
function payBlockTax(ctx: Ctx, defender: PlayerId, attackerId: string, blockerId?: string): void {
  const tax = ctx.s.battle?.blockTax;
  if (!tax || tax.paid) return;
  // BS26 ควีนไนท์แมร์: เฉพาะการป้องกันด้วยอัลติเมท
  if (tax.ultimatesOnly && (!blockerId || ctx.db.get(ctx.s.cards[blockerId]!.cardNo).type !== 'ultimate')) return;
  if (tax.lifeToReserve) {
    tax.paid = true;
    // เปิดเบิร์ส "หลังจากเสียไลฟ์" ได้ เว้นแต่การ์ดเขียนห้าม (ควีนไนท์แมร์ · เทียมาโด Divine Strike ไม่ห้าม = ผู้เล่นรายงาน 86.11.3: เบิร์สไม่ถามหลังจ่ายไลฟ์ป้องกัน)
    loseLife(ctx, defender, tax.lifeToReserve, opponentOf(defender), tax.lifeToVoid ? 'void' : 'reserve', false, { selfOnly: true, noBurst: !!tax.noBurst });
    return;
  }
  // BS25 ซันเดะ-มิลเลียน: ฝ่ายป้องกันเลือกทำลายสปิริต/อัลติเมทรวมร่างของตัวเอง 1 ตัว (ไม่ใช่ตัวที่ป้องกัน ถ้ามีตัวอื่น)
  if (tax.destroyBraved) {
    tax.paid = true;
    // Q&A ทางการ Q194072: ไม่ใช่ตัวที่ป้องกัน · Q194092: ตัวที่มี Ultra Shield กันเอฟเฟกต์นี้ทำลายไม่ได้ · หลายใบ = ทำลายตามจำนวน (คนละตัว)
    const onlyIds = bravedTaxPool(ctx.s, ctx.db, defender, tax.destroyBravedSrc, blockerId);
    const steps: Step[] = Array.from({ length: tax.destroyBraved }, () => ({ do: 'destroyOwn' as const, filter: { onlyIds } }));
    enqueue(ctx, { controller: defender, sourceId: tax.destroyBravedSrc ?? attackerId, steps, paidWithSoul: false, trashWhenDone: false, announce: false });
    return;
  }
  // BSC06 โนโคกิริ: ฝ่ายป้องกันเสื่อมสภาพสปิริตของตัวเอง N ตัว (ไม่ใช่ตัวที่ป้องกัน)
  if (tax.exhaustOwn) {
    tax.paid = true;
    const onlyIds = exhaustTaxPool(ctx.s, ctx.db, defender, tax.exhaustOwnSrc, blockerId);
    const steps: Step[] = Array.from({ length: tax.exhaustOwn }, () => ({ do: 'exhaustOwn' as const, filter: { onlyIds } }));
    enqueue(ctx, { controller: defender, sourceId: tax.exhaustOwnSrc ?? attackerId, steps, paidWithSoul: false, trashWhenDone: false, announce: false });
    return;
  }
  // อาคิตะ-ด็อก: ทิ้งการ์ดบนมือ (ฝ่ายป้องกันเลือก) แทนการส่งคอร์
  if (tax.discard) {
    tax.paid = true;
    enqueue(ctx, { controller: defender, sourceId: attackerId, steps: [{ do: 'discard', count: tax.discard, ...(tax.discardFilter ? { filter: tax.discardFilter } : {}) }], paidWithSoul: false, trashWhenDone: false, announce: false });
    return;
  }
  const p = ctx.s.players[defender];
  // BSC02 มิเรีย: ฝ่ายป้องกันเลือกเองว่าจะส่งคอร์จากรีเสิร์ฟ หรือจากการ์ดใบไหนบนฟิลด์ของตัวเอง
  // SD34 บาสคาร์ล: ฝ่ายป้องกันเลือกสปิริตของตัวเอง 1 ตัว ส่งคอร์ N เม็ดไปแทรช
  // BS28 ชามีราม: คอร์ทั้งหมดของสปิริตตัวเอง 1 ตัว
  if (tax.spiritAllCores) {
    tax.paid = true;
    enqueue(ctx, { controller: defender, sourceId: attackerId, steps: [{ do: 'ownSpiritCoreToTrash', all: true, onlyIds: spiritTaxPool(ctx.s, ctx.db, defender, 1, tax.spiritTaxSrc, true) }], paidWithSoul: false, trashWhenDone: false, announce: false });
    return;
  }
  if (tax.spiritCoresToTrash) {
    tax.paid = true;
    enqueue(ctx, { controller: defender, sourceId: attackerId, steps: [{ do: 'ownSpiritCoreToTrash', n: tax.spiritCoresToTrash, onlyIds: spiritTaxPool(ctx.s, ctx.db, defender, tax.spiritCoresToTrash, tax.spiritTaxSrc) }], paidWithSoul: false, trashWhenDone: false, announce: false });
    return;
  }
  if (tax.fieldToTrash) {
    tax.paid = true;
    const steps: Step[] = Array.from({ length: tax.fieldToTrash }, () => ({ do: 'fieldCoreToTrash' as const }));
    enqueue(ctx, { controller: defender, sourceId: attackerId, steps, paidWithSoul: false, trashWhenDone: false, announce: false });
    return;
  }
  const pay = [...p.reserve].sort((a, b) => Number(ctx.s.cores[a]!.isSoul) - Number(ctx.s.cores[b]!.isSoul)).slice(0, tax.reserveToTrash);
  for (const id of pay) removeFrom(p.reserve, id);
  p.trashCores.push(...pay);
  tax.paid = true;
  emit(ctx, { type: 'coresPaidToBlock', player: defender, count: pay.length });
}

/** การ์ดนี้ยังอยู่ในการต่อสู้: อยู่บนสนาม และไม่เคยออกจากสนามระหว่างการต่อสู้นี้ */
function inBattle(s: GameState, id: string): boolean {
  return s.players[s.cards[id]!.owner].field.includes(id) && !(s.battle?.left ?? []).includes(id);
}

/** ผู้โจมตีหรือผู้ป้องกันออกจากสนามระหว่างการต่อสู้ (สูญสลาย/ถูกทำลายโดยเอฟเฟกต์) → การต่อสู้จบทันที */
function checkBattleParticipants(ctx: Ctx): void {
  const { s } = ctx;
  const battle = s.battle;
  // แพนเจีย: ผลที่ทำให้เน็กซัสเป็นสปิริตหมดลงระหว่างต่อสู้ = กลับเป็นเน็กซัส ไม่ได้ต่อสู้อยู่แล้ว (ผลกลับมาก็ไม่กลับเข้าการต่อสู้ · Q28703)
  if (battle && !s.winner) {
    const back = [battle.attackerId, ...battle.blockers].filter((id) => ctx.db.get(s.cards[id]!.cardNo).type === 'nexus' && inBattle(s, id) && !isSpiritCard(s, ctx.db, id));
    if (back.length > 0) battle.left = [...(battle.left ?? []), ...back];
  }
  if (!battle || s.choice || s.winner) return;
  const onField = (id: string) => inBattle(s, id);
  const blockersGone = battle.blockers.length > 0 && !battle.blockers.some(onField);
  // ผู้โจมตีหายก่อน/ระหว่าง Flash1: ยังมี Flash1 ต่อจนจบ แล้วค่อยจบการต่อสู้ (กติกา 02 Q&A 3 · ดู passFlash)
  if (!onField(battle.attackerId) && battle.step === 'flashBeforeBlock' && battle.flash) return;
  if (!onField(battle.attackerId) || blockersGone) endBattle(ctx);
}

/**
 * ฟังก์ชันหลักของ engine: ตรวจกติกาแล้วคืน state ใหม่ (ไม่แก้ state เดิม)
 * action ที่ผิดกติกาจะได้ { ok: false } และ state เดิมไม่เปลี่ยน
 */
export function applyAction(state: GameState, input: Action, db: CardDatabase): ActionResult {
  // คัดลอก action: engine ห้ามแก้ object ของผู้เรียก (array ใน action ถูกใช้เป็นข้อมูลใน state เช่น Core บนการ์ด)
  const action = structuredClone(input);
  if (state.winner) return { ok: false, error: { code: 'GAME_OVER', message: 'เกมจบแล้ว' } };
  const ctx: Ctx = { s: structuredClone(state), db, events: [], start: state };
  // 2VS2: รับ state ที่สลับที่นั่งไว้ได้ (หน้าเว็บเก็บ state ในมุมของที่นั่งตัวเอง) → คืนเป็นที่นั่ง 0 ก่อนทำ action เสมอ
  restoreSeats(ctx.s);
  try {
    if (state.choice && action.type !== 'choose' && action.type !== 'concede') {
      fail('CHOICE_PENDING', 'ต้องเลือกให้เสร็จก่อน');
    }
    if (state.mulligan?.length && action.type !== 'mulligan' && action.type !== 'concede') {
      fail('MULLIGAN_PENDING', 'ต้องตัดสินใจรีมือก่อน');
    }
    if (state.awaitingDraw && action.type !== 'drawStep' && action.type !== 'concede') {
      fail('DRAW_PENDING', 'ต้องจั่วการ์ดใน Draw Step ก่อน');
    }
    if (action.seat) {
      if (!ctx.s.players[action.player].partner) fail('NO_SEAT', 'เกมนี้ไม่มีที่นั่งนี้');
      useSeat(ctx.s, action.player, action.seat);
    }
    // BS27 แจ็คโอแลนเทิร์น: action อัญเชิญ / วางคอร์ตอนอัญเชิญด้วยเอฟเฟกต์ = "ขณะการ์ดนี้ถูกอัญเชิญ"
    whileSummoning(action.player, summoningDef(ctx, action), () => (handlers[action.type] as Handler<Action['type']>)(ctx, action));
    // งานค้าง (Brave ที่ผู้รวมร่างสูญสลายจากการย้าย Core, Burst ที่เงื่อนไขเกิด)
    // + trigger ที่จดไว้รอปลุกใน runQueue (รวมร่าง = วิหารบูชาจักรพรรดิเทพ / ทิ้งการ์ดในมือ): action ที่ไม่มีเอฟเฟกต์อื่นในคิว เช่น action brave
    //   นำเบรฟบนสนามมารวมร่าง เดิมไม่เข้า runQueue = trigger หายไป (ผู้เล่นรายงาน 86.9.2)
    if (!ctx.s.choice && !ctx.s.winner && (ctx.s.queue.length > 0 || ctx.s.pendingBursts.length > 0 || handCapPending(ctx) || keywordBraveLost(ctx) || (ctx.braveds?.length ?? 0) > 0 || (ctx.discards?.size ?? 0) > 0)) runQueue(ctx);
    selfDepleteGuard(ctx, action);
    coreGainExhaust(ctx);
    checkBattleParticipants(ctx);
    // ตีระบุ / ราดัน: ไม่มีแฟลชหลังโจมตี ตัวที่ถูกเลือกป้องกันทันที (กติกา 14 ตีระบุ ข้อ 3-4)
    {
      const b = ctx.s.battle;
      if (b && b.skipFlash1 && b.step === 'flashBeforeBlock' && b.flash && !ctx.s.choice && !ctx.s.winner && ctx.s.queue.length === 0) {
        b.skipFlash1 = false;
        // ตัวที่ถูกระบุหายไปตอนประกาศโจมตี (เอฟเฟกต์เมื่อโจมตีทำลาย ฯลฯ) = ตีระบุไม่สำเร็จ: แฟลชก่อนป้องกันเกิดตามปกติ แล้วฝ่ายป้องกันเลือกป้องกันเอง
        // (batspi ルールQ&A Q324 · Q&A ทางการ Q24506)
        if (b.direct && b.chosenBlockers.length > 0 && (!b.chosenBlockers.some((id) => inBattle(ctx.s, id)) || designationBlocked(ctx.s, ctx.db))) {
          b.direct = false;
          b.chosenBlockers = [];
        } else {
          b.flash = null;
          b.step = 'declareBlock';
          applyChosenBlockers(ctx);
        }
      }
    }
    if (ctx.s.resume && !ctx.s.choice && !ctx.s.winner) {
      const resume = ctx.s.resume;
      ctx.s.resume = null;
      if (resume === 'afterDraw') afterDraw(ctx);
      else if (resume === 'afterStart') afterStart(ctx);
      else if (resume === 'coreStepBody') coreStepBody(ctx);
      else if (resume === 'refreshStepBody') {
        refreshStep(ctx, true);
        afterRefresh(ctx);
      }
      else if (resume === 'resolveBattle') {
        if (ctx.s.battle) resolveBattle(ctx);
      } else if (resume === 'endTurn') finishTurn(ctx);
      else if (resume === 'drawStepStart') startDraw(ctx);
      else if (resume === 'extraDraw') endTurn(ctx);
      else if (resume === 'extraDrawBefore') {
        drawStep(ctx);
        if (ctx.s.choice) ctx.s.resume = 'extraDraw';
        else if (!ctx.s.winner) endTurn(ctx);
      }
      else if (resume === 'turnEndExtra') turnEndExtraDone(ctx);
      else if (resume === 'declareAttack') {
        // สุสานของจักรพรรดิมาร: จ่ายคอร์แล้ว ผู้โจมตียังอยู่ = โจมตีต่อ
        const pa = ctx.s.pendingAttack;
        ctx.s.pendingAttack = undefined;
        const owner = pa && ctx.s.cards[pa.attackerId]?.owner;
        if (pa && owner && ctx.s.players[owner].field.includes(pa.attackerId) && ctx.s.phase === 'attack' && !ctx.s.battle) beginAttack(ctx, owner, pa.attackerId, pa.fa);
      }
      else if (ctx.s.battle) endBattle(ctx);
    }
    // BS30 กรีด-ด็อก: "เมื่อการ์ดในมือของคู่แข่งลดลง" (เทียบจำนวนการ์ดในมือก่อน/หลัง action)
    // การ์ดนอกมือไม่ใช่มือ (กติกา 14 ข้อ 1): ทิ้งการ์ดนอกมือ ≠ มือลด (ผู้เล่นรายงาน 86.8.13)
    // ดูว่ามีการ์ดที่อยู่ในมือตอนเริ่ม action หายไปจากมือไหม (ไม่ใช่เทียบจำนวน: ทิ้ง 1 แล้วเบิร์สจั่ว 2 ใน action เดียวกัน
    //  = จำนวนไม่ลด แต่มือ "ลดลง" แล้วจริง · ผู้เล่นรายงาน 86.10.1: หมาคอส 4 + เทพมารคำรามทิ้งสปิริตในมือคู่แข่ง แต่กรีด-ด็อกไม่ทำงาน)
    if (!ctx.s.winner && ctx.start) {
      // 2VS2: รวมมือของทั้งสองที่นั่ง (handSnap) · players[pl].hand สลับตามที่นั่งที่กำลังทำ action = เทียบคนละมือ
      // (Forum 1586066650363596993: ที่นั่งที่สองแค่ PASS กรีด-ด็อกก็ฟื้นสภาพ)
      const start = handSnap(ctx.start);
      const now = handSnap(ctx.s);
      for (const pl of ['p1', 'p2'] as const) {
        if (![...start[pl]].some((id) => !now[pl].has(id))) continue;
        const other = pl === 'p1' ? 'p2' : 'p1';
        const n0 = ctx.s.queue.length;
        const batch = newBatch(ctx);
        for (const id of [...ctx.s.players[other].field]) queueTriggers(ctx, id, 'oppHandDecreased', batch);
        if (ctx.s.queue.length > n0 && !ctx.s.choice) runQueue(ctx);
      }
    }
    // BS29 กำแพงยาวแห่งโล่ขาว: "จบการต่อสู้ทันที" (เอฟเฟกต์ที่ทำงานอยู่จบหมดแล้ว)
    {
      const s = ctx.s;
      if (s.battle?.endNow && !s.battle.endTriggersDone && !s.choice && !s.winner && s.queue.length === 0 && s.pendingBursts.length === 0 && !s.resume) {
        delete s.battle.endNow;
        s.battle.flash = null;
        endBattle(ctx);
      }
    }
    // BS28 วิชูเทน: "ทำให้เทิร์นนั้นจบ" = เมื่อเอฟเฟกต์ทั้งหมดจบ เทิร์นจบทันที (ไม่มีเอนด์สเต็ป · การต่อสู้ที่ค้างอยู่จบ)
    if (ctx.s.endTurnNow !== undefined) {
      const s = ctx.s;
      if (s.endTurnNow !== s.turn) delete s.endTurnNow;
      else if (!s.choice && !s.winner && s.queue.length === 0 && s.pendingBursts.length === 0 && !s.resume) {
        delete s.endTurnNow;
        flushDepleting(ctx);
        s.battle = null;
        emit(ctx, { type: 'phaseChanged', phase: 'end' });
        passTurn(ctx);
      }
    }
    // BSC04 ไดอาน่า-เฟลอร์ X: เบรฟของคู่แข่งที่อยู่ในรูปแบบสปิริตลงแทรช (ตรวจท้ายทุก action)
    if (!ctx.s.winner) trashBannedBraves(ctx);
    // BS13 เอล-ราฟิล: ไลฟ์ 0 อยู่แล้วไม่มีผล "ไม่แพ้" แล้ว = แพ้
    if (!ctx.s.winner && !ctx.s.choice) checkLifeZero(ctx);
    // การ์ด "กำลังสูญสลาย" ที่ค้าง (ไม่มีเอฟเฟกต์รอทำงาน) ลงแทรช
    if (!ctx.s.choice && ctx.s.queue.length === 0) flushDepleting(ctx);
  } catch (e) {
    if (e instanceof RuleError) return { ok: false, error: { code: e.code, message: e.message } };
    throw e;
  }
  normalizeSeats(ctx.s);
  normalizeImagine(ctx);
  syncRushEffects(ctx);
  syncWhileFlags(ctx);
  restoreSeats(ctx.s);
  return { ok: true, state: ctx.s, events: ctx.events };
}

/** การ์ดอยู่บนสนามของผู้เล่นคนใดคนหนึ่ง */
function onFieldAny(s: GameState, cardId: string): boolean {
  return s.players.p1.field.includes(cardId) || s.players.p2.field.includes(cardId);
}

/** การ์ดที่ action นี้กำลังอัญเชิญ ถ้ามี "ขณะถูกอัญเชิญ…" (BS27 แจ็คโอแลนเทิร์น) */
function summoningDef(ctx: Ctx, action: Action): CardDef | null {
  const { s, db } = ctx;
  const ids: string[] = [];
  if (action.type === 'summon') ids.push(action.cardId);
  else if (action.type === 'choose' && s.choice) {
    const c = s.choice;
    if (c.kind === 'placeCores' && c.step && 'cardId' in c.step && typeof c.step.cardId === 'string') ids.push(c.step.cardId);
    if (c.kind === 'multiSummon' && action.pick && typeof action.pick === 'object' && 'summons' in action.pick) ids.push(...action.pick.summons.map((x) => x.cardId));
  }
  for (const id of ids) {
    const card = s.cards[id];
    if (card && summonNegatesOppDef(db.get(card.cardNo))) return db.get(card.cardNo);
  }
  return null;
}
