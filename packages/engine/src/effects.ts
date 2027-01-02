/**
 * Effect engine: คิวเอฟเฟกต์ + การเลือกของผู้เล่น
 *
 * เอฟเฟกต์ทำทีละ step จากหัวคิว ถ้า step ต้องให้ผู้เล่นเลือก engine จะตั้ง s.choice แล้วหยุด
 * action `choose` จะทำ step นั้นให้จบแล้วเดินคิวต่อ ระหว่างรอเลือก action อื่นถูกปฏิเสธ
 */
import type { BraveDest, CardDef, CardFilter, Condition, CountPer, Step, SubjectFilter, TriggerEvent } from '@bs/cards';
import { braveKillLife, swapFoil, syncRushEffects, syncWhileFlags, normalizeImagine, splitWaitingBraves, assertUsableCore, beginWaiting, checkDepletion, depleteToTrash, destroy, finishWaiting, flushDepleting, flushDueWaiting, queueBehind, drawCard, emit, emitStatic, endGame, handIncreasedByEffect, leaveField, lifeZeroLose, loseLife, newCore, payCost, pendBurst, sendToTrash, type Ctx } from './ctx';
import { whileSourceActive, waitingOf, grantedForHost, grantSources, isImagine, imagineOptions, gainLockSource, voidStealerOf, millBlockSources, cardColors,
  bpDestroyBoostFor,
  bounceImmuneSource,
  cardBanSource,
  millBoostFor,
  soulCostFreeSource,
  allColorOverride,
  extraSymbols,
  gemColorCount,
  indestructibleSource,
  baseCost,
  braveHostOf,
  braveFits,
  braveRoom,
  destroyImmuneSource,
  coreFloorOf,
  noLifeFromVoidSource,
  showdownBp,
  distinctTeams,
  withTeamOf,
  chargeBonus,
  millBlocked,
  noMillSources,
  millCapLeft,
  millCapAllLeft,
  noRefreshSource,
  multiDrawPunished,
  kagemushaOptions,
  kagemushaFreeNexus,
  canAttackWith,
  hasHolyLife,
  voidFromLife,
  turnLocked,
  burstBlocked,
  cardLevel,
  effectsNegated,
  freeSummonBanSource,
  handCards,
  trashImmune,
  trashLockSource,
  trashReturnBlocker,
  burstProtectSource,
  burstReplaceLocked,
  effectSummonTax,
  summonSurcharge,
  countAllies,
  mergeUnderInto,
  battleAllySource,
  underTotal,
  endStepCounter,
  magicBurstTax,
  magicBanned,
  lifeMillGuardSource,
  lifeOutsideGuardCards,
  lifeHandGuardCards,
  cardFamilies,
  cardTeams,
  timingLocked,
  effectBlocked,
  cardSymbolTotal,
  depletionSaveSource,
  dispersionCount,
  bounceBottomSource,
  costBoostSources,
  type StaticSource,
  levelBoostSources,
  effectBlocker,
  namedOnlyBlocker,
  negatedBy,
  staticSources,
  handImmune,
  handUseBanned,
  imagineSidesFor,
  braveFitsHost,
  levelOf,
  extraBurstEvents,
  burstLifeAs,
  coreRemovalImmune,
  coreRemovalImmuneSource,
  holyLifeCores,
  fieldCost,
  conditionHolds,
  currentBp,
  fail,
  isSpiritLike,
  isSpiritCard,
  nexusSpiritOf,
  matchesFilter,
  minCores,
  summonMinCores,
  nameHas,
  payableCost,
  removeCore,
  removeFrom,
  fieldSymbols,
  summonExhaustedSource,
  coreTakeLock,
  braveSpiritBanSource,
  summonConditionOk,
  exhaustIgnoreSource,
  exhaustImmuneSource,
  fieldLockSource,
  fieldVoidLockSource,
  fieldRuleSource,
  summonCapReached,
  summonBanHit,
  isSealed,
  cardGems,
  destroyOppAtZeroSource,
  oppBraveMinCostFor,
  lentAttackBraves,
  discardShieldSource,
  noBravingSource,
  trashCoreLockSource,
  exhaustOppAtZeroSource,
  mealtiplyBoostFor,
  pauseSummoning,
  bombardCountFor,
  burstCostRequiredSources,
  lv1CostZeroSource,
  onceKey,
  braveCounts,
  braveSlotsNow,
  outsideCount,
  millCostReduceAb,
  accelCostDef,
  accelAbility,
  isFirstAttackOfTurn,
} from './rules';
import { shuffle } from './rng';
import { teamHand, teamTrash } from './seats';
import { allZones } from './seats';
import { activeSeat, asSeat, itemSeat, normalizeSeats, ownField, ownerZones, seatOfCard, seatsOf, useSeat, zonesOf } from './seats';
import { PLAYERS, opponentOf, type ChoicePick, type BattleBanKind, type BattleBanSource, type GameState, type PendingChoice, type PlayerId, type QueuedEffect, type Seat } from './types';
import type { Ability, Color } from '@bs/cards';

/**
 * การ์ดบนสนามฟื้นสภาพโดยเอฟเฟกต์ (sourceId = การ์ดต้นเหตุ ถ้ารู้)
 * ประตูปราสาทแห่งแคว้นบุปผาเหลือง Lv2: ในเทิร์นของคู่แข่ง สปิริตแดง/เขียว/ฟ้าที่ฟื้นสภาพโดยเอฟเฟกต์ของสปิริต/อัลติเมท/เมจิค ถูกทำลาย
 */
export function refreshByEffect(ctx: Ctx, cardId: string, sourceId?: string): void {
  const { s, db } = ctx;
  const card = s.cards[cardId]!;
  // BS13 ก็อด-เซคส์ Six Heaven's Rush: การ์ดของคู่แข่งที่ "ฟื้นสภาพไม่ได้" (ทุกทาง)
  // BS19 ดีไวน์ฟิลด์: ผู้เล่นทุกคนฟื้นสภาพสปิริตด้วยเอฟเฟกต์ไม่ได้
  const fieldLocked = db.get(card.cardNo).type !== 'ultimate' && isSpiritCard(s, db, cardId) ? fieldRuleSource(s, db, 'noEffectRefresh') : null;
  const locked = fieldLocked ?? noRefreshSource(s, db, cardId, true);
  if (locked) {
    if (card.state === 'exhausted') emitStatic(ctx, locked);
    return;
  }
  card.state = 'refresh';
  emit(ctx, { type: 'cardRefreshed', cardId });
  // BS24 โบน-ท็อปส์: "เมื่อการ์ดของคู่แข่งฟื้นสภาพ" · ริเจลเอดจ์: "เมื่อการ์ดนี้ฟื้นสภาพด้วยเอฟเฟกต์"
  {
    const b = newBatch(ctx);
    if (s.players[card.owner].field.includes(cardId)) queueTriggers(ctx, cardId, 'refreshedByEffect', b);
    for (const id of [...s.players[opponentOf(card.owner)].field]) queueTriggers(ctx, id, 'oppRefreshed', b, { subject: cardId });
    // BS19 ฟอร์เทรสคิวบ์: "เมื่อ…ของเราฟื้นสภาพ" · หลายตัวในเอฟเฟกต์เดียว = ครั้งเดียว (Q&A ทางการ Q22471)
    const parent = s.queue[0]?.started ? s.queue[0] : undefined;
    const rb = parent ? (parent.refreshBatch ??= newBatch(ctx)) : newBatch(ctx);
    queueRightAfterCurrent(ctx, () => {
      for (const id of [...s.players[card.owner].field]) queueTriggers(ctx, id, 'allyRefreshed', rb, { subject: cardId });
    });
  }
  // เอฟเฟกต์ของเน็กซัสไม่นับ (ยกเว้นการ์ดที่ไม่จำกัด: anySource)
  const byNexus = !!sourceId && !!s.cards[sourceId] && db.get(s.cards[sourceId]!.cardNo).type === 'nexus';
  const def = db.get(card.cardNo);
  if (!isSpiritLike(def)) return;
  for (const gateOwner of PLAYERS) {
    if (s.turnPlayer === gateOwner) continue;
    for (const gateId of s.players[gateOwner].field) {
      if (effectsNegated(s, db, gateId)) continue;
      const level = cardLevel(s, db, gateId);
      const ab = db.get(s.cards[gateId]!.cardNo).abilities.find((a) => a.kind === 'destroyRefreshedByEffect' && a.levels.includes(level));
      if (!ab || ab.kind !== 'destroyRefreshedByEffect') continue;
      if (byNexus && !ab.anySource) continue;
      if (ab.colors && !cardColors(s, db, cardId).some((c) => ab.colors!.includes(c))) continue;
      if (ab.types && !ab.types.includes(def.type)) continue;
      if (ab.attackStepOnly && s.phase !== 'attack') continue;
      if (card.owner !== gateOwner) {
        const blocker = effectBlocker(s, db, gateId, cardId);
        if (blocker) {
          emitStatic(ctx, blocker);
          continue;
        }
      }
      if (!s.players[card.owner].field.includes(cardId)) return;
      emitStatic(ctx, { cardId: gateId, source: ab.source });
      destroyCard(ctx, cardId, gateOwner, { bySource: gateId, effect: true });
      return;
    }
  }
}

/** ยิง trigger ของการ์ดตามเหตุการณ์ (ตรวจเลเวล ณ ตอนนี้) แล้วประมวลผล */
export function fireTriggers(ctx: Ctx, cardId: string, on: TriggerEvent): void {
  queueTriggers(ctx, cardId, on);
  runQueue(ctx);
}

/** ใส่ trigger ที่ตรงเงื่อนไขเข้าคิวโดยไม่ประมวลผล (ใช้ได้ระหว่างที่คิวกำลังทำงาน) */
/** เงื่อนไขที่ต้องดูจากเอฟเฟกต์ในคิว (holds ใน execStep) = ตรวจล่วงหน้าไม่ได้ ถือว่าใช้ได้ */
const ITEM_COND = /"(paidOriginalCost|soulOnSelf|summonedFrom\w*|summonedBy\w*|summonBolt\w*|subject\w*|chosenIs|uTrigger\w*|lifeLost\w*|lifeAtMost|destroyedBy\w*|depletedByThis|destroyed\w*ByThis\w*|milledByThis\w*|refreshedByThis\w*|catalyzed|paidWithSoul)"/;
/**
 * trigger ที่ขั้นแรกเป็น "สามารถ…" (chooseOne ที่มีตัวเลือกไม่ทำอะไร): ตอนนี้มีตัวเลือกที่ใช้ได้ไหม
 * ใช้ตัดสินว่าจะประกาศ "เอฟเฟกต์ทำงาน" ตอนเข้าคิวหรือไม่ (ไม่กระทบผลการเล่น)
 */
function mayUsableNow(ctx: Ctx, src: string, first: Step | undefined, paidWithSoul: boolean): boolean {
  if (first?.do !== 'chooseOne' || !first.options.some((o) => o.steps.length === 0)) return true;
  const ok = (c: Condition | undefined) => !c || ITEM_COND.test(JSON.stringify(c)) || conditionHolds(ctx.s, src, c, paidWithSoul, false, ctx.db);
  // may(): เงื่อนไขอยู่ที่ step (ทั้งคำถาม) ไม่ผ่าน = ไม่ถาม
  if (!ok(first.if)) return false;
  const real = first.options.filter((o) => o.steps.length > 0);
  if (real.length === 0) return true;
  return real.some((o) => ok(o.if));
}

export function queueTriggers(
  ctx: Ctx,
  cardId: string,
  on: TriggerEvent,
  batch: number = newBatch(ctx),
  opts: {
    paidWithSoul?: boolean;
    subject?: string;
    /** oppDeckMilled: การ์ดที่ถูกทิ้ง */
    milled?: string[];
    /** BS29 โฮเกล: จำนวนการ์ดที่เอฟเฟกต์นี้อัญเชิญด้วย multiSummon */
    summonedCount?: number;
    /** oppDeckMilled: เอฟเฟกต์ที่ทิ้งเด็คเป็นเอฟเฟกต์ "เมื่อสปิริตนี้โจมตี" */
    srcFromAttack?: boolean;
    /** เลเวลก่อนออกจากสนาม (trigger ของการ์ดที่ถูกทำลายไปแล้ว) */
    level?: number;
    soulSnapshot?: boolean;
    /** allyDestroyed ของการ์ดที่ถูกทำลายเอง ("สปิริตของเรา" นับตัวเอง · เจ้าของโปรเจกต์กำหนด): เฉพาะความสามารถบนสนาม */
    selfSubject?: boolean;
    /** subject ออกจากสนามไปแล้ว: มี Soul Core อยู่ตอนนั้นหรือไม่ */
    subjectSoul?: boolean;
    /** allySummoned: subject จ่ายคอสต์อัญเชิญด้วย Soul Core */
    subjectPaidSoul?: boolean;
    /** allySummoned: subject ถูกอัญเชิญจากแทรช */
    subjectFromTrash?: boolean;
    /** allySummoned: subject เป็นเบรฟที่อัญเชิญมารวมร่างทันที (ไม่ใช่สปิริต) = ปลุกเฉพาะ "เบรฟ…ถูกอัญเชิญ" (subject.types ไม่มี spirit) */
    subjectBraved?: boolean;
    /** allyMagicUsed: ใช้จากในมือ (ไม่ใช่นอกมือ) */
    subjectFromHand?: boolean;
    /** BS23 เจมิไนซ์ allyMagicUsed: จ่ายคอสต์ใช้ (ไม่ใช่ใช้โดยไม่ต้องจ่ายคอสต์ด้วยเอฟเฟกต์) */
    subjectPaid?: boolean;
    /** oppDestroyed: ทำลายด้วยเอฟเฟกต์ */
    subjectByEffect?: boolean;
    /** BS28: ทำลาย/ทำให้สูญสลายด้วยเอฟเฟกต์ Accel */
    subjectByAccel?: boolean;
    /** oppDestroyed: การ์ดของคู่แข่งที่ถูกทำลายมี Soul Core วางอยู่ */
    victimSoul?: boolean;
    /** allyAssaultNexus: เน็กซัสที่ Assault เสื่อมสภาพมีโซลคอร์ */
    nexusSoul?: boolean;
    /** allyWonBattle: การ์ดของคู่แข่งที่แพ้การเทียบ BP เป็นสปิริตทั้งหมด (ไม่มีอัลติเมท) */
    victimsSpiritOnly?: boolean;
    /** blocked / allyBlocked: ผู้ป้องกัน */
    blockerId?: string;
    /** allyDestroyed: ถูกทำลายโดยคู่แข่ง */
    subjectByOpponent?: boolean;
    /** lifeLost: จำนวนคอร์ไลฟ์ที่ลดลง */
    lifeLost?: number;
    /** BS27 allyMealtiply: คอสต์รวมของการ์ดที่ Mealtiply เปิด */
    mealtiplyTotal?: number;
    /** SD23 allyReturnedByOpponent: ประเภทของการ์ดต้นเหตุ */
    sourceType?: string;
    /** BS27 oppSelfDepleted: จำนวนการ์ดที่อยู่ใต้ตัวที่สูญสลาย */
    underCount?: number;
    /** summon: อัญเชิญมาจากไหน */
    summonFrom?: string;
    /** BS27 oppDepleted: การ์ดต้นเหตุของเอฟเฟกต์ที่ทำให้สูญสลาย (subject.cause) */
    causeId?: string;
    /** BS27 summon: จ่ายคอสต์เดิม */
    paidOriginal?: boolean;
    /** oppHandIncreased: จำนวนการ์ดที่เพิ่มขึ้น */
    handIncrease?: number;
    /** 2VS2 oppHandIncreased: ที่นั่งที่มือเพิ่มขึ้น */
    handSeat?: Seat;
    /** BS07 allyDestroyed: การ์ดของคู่แข่งที่ทำลาย / ทำลายโดยสปิริต/อัลติเมทของคู่แข่ง */
    destroyerId?: string;
    subjectBySpirit?: boolean;
    /** BS09 allyDestroyed: ถูกทำลายโดยเอฟเฟกต์ของคู่แข่ง */
    subjectByOpponentEffect?: boolean;
    /** allyReturnedByOpponent: กลับขึ้นมือ (ไม่ใช่เด็ค) */
    subjectToHand?: boolean;
    /** BS16 เกรย์การ์ม: ถูกทำลายจากการเทียบ BP */
    subjectByBattle?: boolean;
    /** BS07 summon / allySummoned: ถูกอัญเชิญโดย On Stage / โดยเอฟเฟกต์ของการ์ดนี้ */
    byOnStage?: boolean;
    /** BSC05: ถูกอัญเชิญโดย Friend */
    byFriend?: boolean;
    /** BSC29: อัญเชิญจากนอกมือ */
    fromOutside?: boolean;
    /** BS17: ถูกอัญเชิญโดย Summon Bolt */
    bySummonBolt?: boolean;
    bySource?: string;
    /** เบรฟที่รวมร่างอยู่ก่อนการ์ดออกจากสนาม (trigger "เมื่อสปิริตนี้ถูกทำลาย" ที่เบรฟให้) */
    braves?: string[];
    /** BS10 oppVoidGain: จำนวนคอร์ที่คู่แข่งได้จากวอยด์ */
    voidGain?: number;
    /** BS11 allyBurstActivated: เบิร์สถูกสั่งใช้โดย Catalyze (allySummoned โดยเอฟเฟกต์ = subjectByEffect) */
    subjectCatalyzed?: boolean;
    /** BS12 ทรูธ-อีเด็น: เอฟเฟกต์ "เมื่อการ์ดนี้ถูกอัญเชิญ" ของการ์ดนี้ไม่ทำงาน */
    noSummonTrigger?: boolean;
    /** BS13 เจียส (oppExhausted): ผู้ควบคุมเอฟเฟกต์ที่ทำให้เสื่อมสภาพ (ไม่มี = โจมตี/ป้องกัน) */
    subjectExhaustedBy?: PlayerId;
    /** ผู้รวมร่าง/การ์ดต้นเหตุของเอฟเฟกต์ที่ทำให้เสื่อมสภาพ (subject.byThisSpirit) */
    subjectExhaustedSrc?: string;
    /** BSC02 allyOnStage: การ์ดที่ On Stage นั้นอัญเชิญ */
    onStageSummoned?: string;
    /** BS15 oppDeckMilled: ทิ้งเด็คโดยผลของ U Trigger */
    subjectUTrigger?: boolean;
    /** SD26 allyUTriggerHit: การ์ดที่ฮิต (เงื่อนไข uTriggerCard) */
    uTriggerCardId?: string;
    /** BS29 พาเลสเคป: จำนวนครั้งที่ฮิต (CountPer uTriggerHits) */
    uTriggerHits?: number;
    /** attack: ตรวจซ้ำหลังเลเวลเพิ่ม = เฉพาะเอฟเฟกต์ของการ์ดเองที่ไม่เคยเข้าเงื่อนไขในเลเวลเหล่านี้ (recheckAttackLevel) */
    levelsSeen?: number[];
    /** attack: เพิ่งเข้าสถานะ Seal = เฉพาะเอฟเฟกต์ของการ์ดเองที่มีเงื่อนไข [ระหว่าง Seal] (recheckAttackLevel) */
    sealNew?: number[] | true;
    /** Q372: เบรฟที่มารวมร่างหลังประกาศโจมตี/ป้องกัน = เฉพาะ [รวมร่าง] ของเบรฟเหล่านี้ และเฉพาะส่วนที่ไม่ใช่ผลทันที (checkLateBraves) */
    lateBraves?: string[];
    /** BS30 ไบรออน: เอฟเฟกต์ที่เพิ่งยืมมา (เฉพาะ granted ของการ์ดเหล่านี้ ไม่รวมของการ์ดเอง) */
    extraGranted?: string[];
  } = {},
): void {
  const { s, db } = ctx;
  // BS20 ปากมหึมาของเจ้าสมุทร: ยังไม่จ่ายคอร์ = เอฟเฟกต์ [เมื่อสปิริตนี้โจมตี] ของผู้โจมตีไม่ทำงาน
  if (on === 'attack' && s.battle?.attackEffectsOff && s.battle.attackerId === cardId) return;
  // PX13 คัทลียา: เอฟเฟกต์ "เมื่อสปิริตนี้โจมตี" ของสปิริตทั้งหมดไม่ทำงาน (ตัวที่ไม่รับผลเอฟเฟกต์ของการ์ดนั้นไม่โดน)
  const noAtkSrc = on === 'attack' && s.cards[cardId] && ['spirit', 'brave'].includes(db.get(s.cards[cardId]!.cardNo).type) ? staticSources(s, db, PLAYERS, 'noAttackTriggers').find((x) => s.cards[x.cardId]!.owner === s.cards[cardId]!.owner || !effectBlocked(s, db, x.cardId, cardId)) : undefined;
  const noAtk = !!noAtkSrc;
  if (noAtkSrc && db.get(s.cards[cardId]!.cardNo).abilities.some((a) => a.kind === 'trigger' && (Array.isArray(a.on) ? a.on : [a.on]).includes('attack'))) emitStatic(ctx, noAtkSrc);
  const card = s.cards[cardId]!;
  const def = db.get(card.cardNo);
  const inHand = ownerZones(s, cardId).hand.includes(cardId);
  const waitingNow = !!s.depleting?.includes(cardId);
  // รอลงแทรช (ถูกทำลาย/สูญสลาย) = ถือว่าอยู่แทรชสำหรับ trigger · รอกลับมือ/เด็ค = ไม่ใช่
  const inTrash = ownerZones(s, cardId).trashCards.includes(cardId) || (waitingNow && !card.waiting?.to);
  // เอฟเฟกต์ของการ์ดบนสนามที่ถูกปิด (เมียวโอดาบแดง / เลิฟพรินเซส): trigger ที่ควรทำงานถูกตัด → เรืองแสงการ์ดที่ปิด
  const negated = !inHand && opts.level === undefined && effectsNegated(s, db, cardId);
  const level = opts.level ?? cardLevel(s, db, cardId);
  const own = def.abilities.map((ab) => ({ ab, src: cardId }));
  // Brave ที่รวมร่างอยู่: เอฟเฟกต์ที่ผู้รวมร่างได้รับ
  const granted = inHand
    ? []
    : (opts.lateBraves ?? opts.extraGranted ?? opts.braves ?? grantSources(s, cardId)).flatMap((b) => db.get(s.cards[b]!.cardNo).abilities.filter((a) => a.kind === 'trigger' && a.granted && grantedForHost(s, a, b, cardId)).map((ab) => ({ ab, src: b })));
  // BS23 ฟินเวล: สปิริตเผ่า [อาวุธ] ที่ไม่ได้รวมร่าง ได้รับเอฟเฟกต์ "[รวมร่าง] เมื่อสปิริตนี้โจมตี" ของเบรฟของฟินเวล
  const lent =
    on === 'attack' && !inHand && !opts.lateBraves && !opts.extraGranted && !opts.braves
      ? lentAttackBraves(s, db, cardId).flatMap((b) => db.get(s.cards[b]!.cardNo).abilities.filter((a) => a.kind === 'trigger' && a.granted && (Array.isArray(a.on) ? a.on : [a.on]).includes('attack')).map((ab) => ({ ab, src: b })))
      : [];
  for (const { ab: ab0, src } of [...(opts.lateBraves || opts.extraGranted ? [] : own), ...granted, ...lent]) {
    if (ab0.kind !== 'trigger') continue;
    // Q372: เบรฟที่รวมร่างทีหลัง = เฉพาะส่วนที่ไม่ใช่ผลทันที (ไม่มีเหลือ = ไม่ทำงาน)
    const lateSteps = opts.lateBraves ? deferredSteps(ab0.steps) : null;
    if (lateSteps && lateSteps.length === 0) continue;
    const ab = lateSteps ? { ...ab0, steps: lateSteps } : ab0;
    // BSC02 คัทลียา
    if (timingLocked(s, db, src, ab)) continue;
    const isGranted = src !== cardId;
    if (!isGranted && ab.granted) continue;
    if (opts.selfSubject && ab.zone) continue;
    // [รวมร่าง] "เมื่ออัลติเมทนี้…" / "เมื่อสปิริตนี้…" = ผู้รวมร่างต้องเป็นประเภทนั้น
    if (isGranted && ab.hostType && (def.type === 'ultimate') !== (ab.hostType === 'ultimate')) continue;
    // ตรวจซ้ำหลังเลเวลเพิ่ม: เอฟเฟกต์ที่ได้รับจากเบรฟไม่มีเงื่อนไขเลเวล (ทำงานไปแล้วตอนประกาศ / เบรฟที่รวมร่างทีหลังไม่ทำงานในการโจมตีนั้น ตามคำตอบบันได)
    if (opts.levelsSeen && (isGranted || ab.levels.some((l) => opts.levelsSeen!.includes(l)))) continue;
    // เลเวลที่ไม่เคยตรวจ = ส่วนของ levelsSeen แล้ว (กันซ้ำ)
    if (opts.sealNew && (isGranted || !JSON.stringify(ab.if ?? null).includes('"sealed"') || (opts.sealNew !== true && !ab.levels.some((l) => (opts.sealNew as number[]).includes(l))))) continue;
    if (ab.zone === 'hand') {
      // การ์ดที่วางแสดงนอกมือ (shownCards: ยังอยู่ใน hand) ไม่ใช่ "การ์ดในมือ" (กติกา 14 ข้อ 1 · เน-รันเทล BSC04)
      if (!inHand || (s.shownCards ?? []).includes(cardId)) continue;
    } else if (ab.zone === 'trash') {
      if (!inTrash) continue;
      // BS09 เมียวโอสยบมาร: การ์ดในแทรชใช้เอฟเฟกต์ไม่ได้
      if (trashLockSource(s, db, cardId)) continue;
    } else {
      // การ์ดที่ออกจากฟิลด์ขึ้นมือไปแล้ว (leftByOpponentEffect ส่งเลเวลตอนอยู่บนฟิลด์มา) ยังทำงานได้
      if (inHand && opts.level === undefined) continue;
      // การ์ดในแทรช: ทำงานเฉพาะเอฟเฟกต์ zone 'trash' (เน็กซัสในแทรชมีคอร์ 0 = นับเป็น Lv1 ได้: No.1 นอร์ธซีโรด)
      // ยกเว้น "เมื่อถูกทำลาย/สูญสลาย" ที่ส่งเลเวลตอนอยู่บนสนามมา (opts.level)
      if (inTrash && opts.level === undefined) continue;
      // สถานะรอ: ทำงานได้เฉพาะเอฟเฟกต์ที่เกี่ยวกับการรอ (ผู้เรียกส่งเลเวลมา) · กฎทางการ Ver.17.0
      if (waitingNow && opts.level === undefined) continue;
      if (!isGranted && !ab.levels.includes(level)) continue;
    }
    {
      const ons = Array.isArray(ab.on) ? ab.on : [ab.on];
      // แอทแท็คชิฟท์: ในเทิร์นนี้ [เมื่อป้องกัน] ทำงานตอนโจมตีแทน (และไม่ทำงานตอนป้องกัน)
      const shift = s.attackShiftTurn === s.turn;
      // BS16 เอ็นเตอร์ไพรซ์: [เมื่อสปิริตนี้ป้องกัน] ของสปิริตเราทำงานเมื่อโจมตีด้วย
      const alsoBlock = on === 'attack' && ons.includes('block') && staticSources(s, db, [card.owner], 'blockTriggersOnAttack').some((x) => {
        const a = db.get(s.cards[x.cardId]!.cardNo).abilities.find((y) => y.kind === 'blockTriggersOnAttack' && y.source === x.source);
        return a?.kind === 'blockTriggersOnAttack' && conditionHolds(s, x.cardId, a.if, false, false, db) && (!a.filter || matchesFilter(s, db, cardId, a.filter));
      });
      // BS27 แทงก์โมบิล M6: [เมื่อสปิริตนี้โจมตีขณะรวมร่าง] ของสปิริตรวมร่างที่ตรงตัวกรองทำงานตอนป้องกันด้วย
      const bravedOnBlock =
        on === 'block' &&
        ons.includes('attack') &&
        card.braves.length > 0 &&
        (isGranted || condHasSelfBraved(ab.if)) &&
        staticSources(s, db, [card.owner], 'bravedAttackOnBlock').some((x) => {
          const a = db.get(s.cards[x.cardId]!.cardNo).abilities.find((y) => y.kind === 'bravedAttackOnBlock' && y.source === x.source);
          return a?.kind === 'bravedAttackOnBlock' && conditionHolds(s, x.cardId, a.if, false, false, db) && matchesFilter(s, db, cardId, a.filter);
        });
      // SD36 คริเก็ตส์: เทิร์นของเรา [เมื่อสปิริตนี้ถูกอัญเชิญ] ของสปิริตเราที่ตรงตัวกรอง เปลี่ยนเป็น [เมื่อสปิริตนี้โจมตี]
      const summonAsAttack =
        !isGranted &&
        ons.includes('summon') &&
        (on === 'summon' || on === 'attack') &&
        s.turnPlayer === card.owner &&
        staticSources(s, db, [card.owner], 'summonTriggersOnAttack').some((x) => {
          const a = db.get(s.cards[x.cardId]!.cardNo).abilities.find((y) => y.kind === 'summonTriggersOnAttack' && y.source === x.source);
          return a?.kind === 'summonTriggersOnAttack' && matchesFilter(s, db, cardId, a.filter);
        });
      const ok = summonAsAttack
        ? on === 'attack'
        : shift && on === 'block'
          ? false
          : (ons.includes(on) && !(on === 'attack' && noAtk)) || (shift && on === 'attack' && ons.includes('block')) || alsoBlock || bravedOnBlock;
      if (!ok) continue;
    }
    // เบรฟที่รวมร่างทันทีไม่ใช่สปิริต: ปลุกเฉพาะความสามารถที่เขียน "เบรฟ…ถูกอัญเชิญ" (BS25 แอคทีออน · ผู้เล่นรายงาน 86.7.3)
    if (opts.subjectBraved && !(ab.subject?.types && ab.subject.types.includes('brave') && !ab.subject.types.includes('spirit'))) continue;
    if (ab.subject && !(opts.subject && subjectMatches(ctx, opts.subject, ab.subject, cardId, !!opts.srcFromAttack, opts.subjectSoul, { ...opts, subjectByOnStage: opts.byOnStage }))) continue;
    if (ab.blocker && !(opts.blockerId && s.cards[opts.blockerId] && matchesFilter(s, db, opts.blockerId, ab.blocker))) continue;
    if (ab.blockerMaxBpAttacker) {
      // BS19 เควซาร์ ดราก้อน / ดามัสกัส: ผู้ป้องกัน BP ไม่เกินผู้โจมตี (เทียบตอนถูกป้องกัน)
      const atk = on === 'allyBlocked' ? opts.subject : cardId;
      if (!(opts.blockerId && atk && s.cards[opts.blockerId] && s.cards[atk] && currentBp(s, db, opts.blockerId) <= currentBp(s, db, atk))) continue;
    }
    // "ถ้าสปิริตนี้มีโซลคอร์ (ตอนถูกทำลาย/สูญสลาย)": การ์ดลงแทรชไปแล้ว คอร์กลับรีเสิร์ฟ → ใช้ค่าที่จดไว้ก่อนออกจากสนาม (โดจิ ห้ามงคล)
    if (ab.if && 'soulOnSelf' in ab.if && opts.soulSnapshot !== undefined && !isGranted) {
      if (!opts.soulSnapshot) continue;
    } else if (ab.if && !conditionHolds(s, isGranted ? cardId : src, ab.if, false, false, db)) continue;
    if (ab.milled && !(opts.milled ?? []).some((id) => matchesFilter(s, db, id, ab.milled!))) continue;
    if (ab.milledMax !== undefined && (opts.milled ?? []).length > ab.milledMax) continue;
    if (ab.attackStepOnly && s.phase !== 'attack') continue;
    if (ab.ownTurnOnly && s.turnPlayer !== card.owner) continue;
    if (ab.oppTurnOnly && s.turnPlayer === card.owner) continue;
    if (ab.mainStepOnly && s.phase !== 'main') continue;
    // BS12 ทรูธ-อีเด็น: อัญเชิญแบบ "เอฟเฟกต์ [เมื่อสปิริต/เบรฟนี้ถูกอัญเชิญ] จะไม่ทำงาน" · โดจิ ห้ามงคล: สปิริตทุกตัวของผู้เล่นทุกคน
    // BS30 ฮอร์เน็ตส์ผู้ใช้หอก: 「『お互いのアタックステップ』で召喚されたとき」 ไม่ใช่ 【召喚時】 = การ์ดที่ห้าม [เมื่อถูกอัญเชิญ] ไม่มีผล (ผู้เล่นแจ้ง 86.8.6: ออสเทีย)
    let banCheck = false;
    if (on === 'summon' && !isGranted && !(ab.kind === 'trigger' && ab.notSummonTag)) {
      if (opts.noSummonTrigger) continue;
      const ban = summonTriggerBan(s, db, cardId);
      if (ban) {
        // เอฟเฟกต์ที่อัญเชิญยังทำไม่จบ: [เมื่อถูกอัญเชิญ] ทำงานหลังจากนั้น จึงตัดสินตอนถึงคิว (Q299 / Q9011 · ผู้เล่นรายงาน 86.16.7:
        // เบิร์สอวาลานช์-ไบซัน อัญเชิญแล้ว Seal → ไม่รับผลเอฟเฟกต์ของคู่แข่ง = ผลที่ห้ามใช้กับมันไม่ได้แล้ว)
        if (!s.queue[0]?.started) {
          emitStatic(ctx, ban);
          continue;
        }
        banCheck = true;
      }
    }
    if (negated) {
      emitStatic(ctx, negatedBy(s, db, cardId));
      continue;
    }
    // "เมื่อสปิริตของเราถูกอัญเชิญ" (allySummoned ทุกใบ) / oncePerBatch: ต้นเหตุหลายใบพร้อมกันในครั้งเดียว (เช่น อัญเชิญหลายตัวพร้อมกัน) ทำงานครั้งเดียว (เจ้าของโปรเจกต์กำหนด)
    {
      const same = ab.oncePerBatch || (on === 'allySummoned' && !ab.eachSubject) ? s.queue.find((q) => !q.started && q.sourceId === src && q.source === ab.source && q.batch === batch) : undefined;
      if (same) {
        if (opts.subject && opts.subject !== same.subjectId) same.batchSubjects = [...(same.batchSubjects ?? []), opts.subject];
        continue;
      }
    }
    // BS14 สกาย ริโอ: "ไม่แสดงผลซ้ำซ้อน" = ชื่อเดียวกันทำงานใบเดียวต่อเหตุการณ์
    if (ab.noStack) {
      const name = db.get(s.cards[src]!.cardNo).name;
      if (s.queue.some((q) => !q.started && q.batch === batch && q.source === ab.source && q.controller === card.owner && s.cards[q.sourceId] && db.get(s.cards[q.sourceId]!.cardNo).name === name)) continue;
    }
    if (ab.oncePerTurnByName) {
      const key = `${card.owner}:${db.get(s.cards[src]!.cardNo).name}:${ab.source}`;
      if ((s.usedOncePerTurn ?? []).includes(key)) continue;
      s.usedOncePerTurn = [...(s.usedOncePerTurn ?? []), key];
    }
    if (ab.oncePerTurn) {
      const used = s.cards[src]!.usedThisTurn;
      if (used.includes(ab.source)) continue;
      used.push(ab.source);
    }
    // BS27 ห้าปราชญ์จักรพรรดิมังกร: "เมื่ออัญเชิญโดยจ่ายคอสต์เดิม" แต่ไม่ได้จ่าย (คอสต์ 5 / ไม่จ่ายคอสต์) = ไม่ทำงานเลย (Q5864)
    {
      const first = ab.steps[0];
      if (on === 'summon' && !opts.paidOriginal && ab.steps.length === 1 && first?.do === 'when' && !first.else && first.if && 'paidOriginalCost' in first.if) continue;
    }
    // "สามารถ…" ที่ไม่มีตัวเลือกให้ใช้เลยตอนนี้ (เดสโทรด: ไม่มีสปิริตคู่แข่งที่มีคอร์ 2 เม็ด) = ไม่ประกาศว่าทำงาน
    // (ยังเข้าคิวตามเดิม: ถ้าตัวเลือกใช้ได้ตอนถึงคิว ก็ถามและประกาศตอนเลือกใช้ · กฎ 9-1-2 · ผู้เล่นรายงาน 86.3.0)
    if (!banCheck && mayUsableNow(ctx, src, ab.steps[0], !!opts.paidWithSoul)) emit(ctx, { type: 'abilityTriggered', cardId: src, source: ab.source });
    // SD34 พระราชวังโบราณแห่งอเมทิสต์ Lv2: สปิริตที่เอฟเฟกต์ "เมื่อสปิริตนี้สูญสลาย/ถูกทำลายโดยคู่แข่ง" ทำงาน กลับขึ้นมือแทนแทรช (ตรวจตอนเอฟเฟกต์จบ)
    const deathReturn = src === cardId && (on === 'destroyedByOpponent' || on === 'depletedByOpponent') && [ab.on].flat().includes('destroyedByOpponent') && [ab.on].flat().includes('depletedByOpponent');
    enqueue(ctx, {
      controller: card.owner,
      sourceId: src,
      steps: [...ab.steps, ...(deathReturn ? [{ do: 'deathEffectReturn' as const }] : [])],
      paidWithSoul: !!opts.paidWithSoul,
      trashWhenDone: false,
      source: ab.source,
      batch,
      ...(ab.onStageSummoned && opts.onStageSummoned ? { subjectId: opts.onStageSummoned } : opts.subject ? { subjectId: opts.subject } : {}),
      ...(on === 'attack' ? { fromAttack: true } : {}),
      ...(ab.zone ? { zone: ab.zone } : {}),
      ...(src !== cardId ? { grantedHost: cardId } : {}),
      ...(!ab.zone && !waitingNow && s.players[card.owner].field.includes(cardId) ? { fromField: true as const, ...(src !== cardId && card.braves.includes(src) ? { viaBrave: true as const } : {}) } : {}),
      ...(opts.soulSnapshot !== undefined ? { soulSnapshot: opts.soulSnapshot } : {}),
      ...(opts.lifeLost !== undefined ? { lifeLost: opts.lifeLost } : {}),
      ...(opts.mealtiplyTotal !== undefined ? { mealtiplyTotal: opts.mealtiplyTotal } : {}),
      ...(opts.underCount !== undefined ? { underCount: opts.underCount } : {}),
      ...(opts.summonFrom ? { summonFrom: opts.summonFrom } : {}),
      ...(on === 'summon' && opts.paidOriginal ? { summonPaidOriginal: true } : {}),
      ...(banCheck ? { summonBanCheck: true as const } : {}),
      ...(opts.handIncrease ? { handIncrease: opts.handIncrease } : {}),
      ...(opts.handSeat !== undefined ? { handSeat: opts.handSeat } : {}),
      // เบิร์ส "หลังจาก [เมื่อสปิริต/เบรฟนี้ถูกอัญเชิญ] ของคู่แข่งทำงาน" (กติกา 06 ข้อ 3.3): ชนิดการ์ดที่เปิดได้ดูที่เบิร์สแต่ละใบ (summonedTypes)
      // ไม่นับ "เมื่อเน็กซัสนี้ถูกวาง" (trigger summon เหมือนกัน) และ 「…召喚されたとき」 ที่ไม่มีป้าย【召喚時】(ฮอร์เน็ตส์ผู้ใช้หอก · Q510 แยกสองคำนี้ · เทียบ BS38-020 ที่มีป้าย)
      ...(on === 'summon' && !(ab.kind === 'trigger' && ab.notSummonTag) && ['spirit', 'brave', 'ultimate'].includes(db.get(s.cards[src]!.cardNo).type) ? { onSummon: true } : {}),
      ...(on === 'summon' && opts.byOnStage ? { summonByOnStage: true } : {}),
      ...(on === 'summon' && opts.byFriend ? { summonByFriend: true } : {}),
      ...(on === 'summon' && opts.fromOutside ? { summonFromOutside: true } : {}),
      ...(on === 'summon' && opts.bySummonBolt ? { summonBySummonBolt: true } : {}),
      ...(on === 'summon' && opts.bySource ? { summonBySource: opts.bySource } : {}),
      ...(opts.destroyerId ? { destroyerId: opts.destroyerId } : {}),
      ...(opts.voidGain ? { voidGain: opts.voidGain } : {}),
      // BS15 แรนดอล์ฟ / ล็อบส์ อาร์มส์: การ์ดที่ถูกทิ้ง (CountPer milledByThis)
      ...(opts.milled ? { milled: opts.milled } : {}),
      ...(opts.uTriggerCardId ? { uTriggerCardId: opts.uTriggerCardId } : {}),
      ...(opts.uTriggerHits !== undefined ? { uTriggerHits: opts.uTriggerHits } : {}),
    });
  }
}

/**
 * ความสามารถถาวรที่ทำให้ [เมื่อสปิริต/เบรฟนี้ถูกอัญเชิญ] ของการ์ดใบนี้ไม่ทำงาน (ไม่มี = undefined)
 * การ์ดที่ไม่รับผลเอฟเฟกต์ของต้นเหตุ = ใช้ได้ตามปกติ (Q9011)
 */
function summonTriggerBan(s: GameState, db: Ctx['db'], cardId: string): { cardId: string; source: number } | undefined {
  const card = s.cards[cardId]!;
  const def = db.get(card.cardNo);
  const hits = (x: { cardId: string }) => !effectBlocker(s, db, x.cardId, cardId);
  // BS16 ลานล่าของมังกรติดเกราะ: เมนสเต็ปของคู่แข่ง (เจ้าของการ์ดนี้เป็นเจ้าของเทิร์น)
  if ((def.type === 'spirit' || def.type === 'brave') && s.phase === 'main' && s.turnPlayer === card.owner) {
    const ban = staticSources(s, db, [opponentOf(card.owner)], 'opponentNoSummonTriggers').find(hits);
    if (ban) return ban;
  }
  if (def.type !== 'spirit' && def.type !== 'brave' && def.type !== 'nexus') return undefined;
  return staticSources(s, db, PLAYERS, 'noSummonTriggers').find((x) => {
    const a = db.get(s.cards[x.cardId]!.cardNo).abilities.find((y) => y.kind === 'noSummonTriggers' && y.source === x.source);
    if (a?.kind !== 'noSummonTriggers') return false;
    // BS30 อุบาตะแมน: เมนสเต็ป + Rush
    if (a.if && !conditionHolds(s, x.cardId, a.if, false, false, db)) return false;
    if (a.maxCost !== undefined && def.cost > a.maxCost) return false;
    // BS29 ท้ายเรือ: [เมื่อเบรฟนี้ถูกอัญเชิญ] ด้วย
    if (def.type !== 'spirit' && !(def.type === 'brave' && a.braves) && !a.all) return false;
    return hits(x);
  });
}

/** เอฟเฟกต์นี้มาจากบรรทัดที่ไม่พูดถึงอัลติเมท (AbilityMeta.spiritsOnly) · เมจิค (ไม่มี source) = ทุกบรรทัดของการ์ด */
function itemSpiritsOnly(ctx: Ctx, item: QueuedEffect): boolean {
  const card = ctx.s.cards[item.sourceId];
  if (!card) return false;
  // เบิร์สไม่มี item.source = ดูเฉพาะบรรทัดเบิร์ส (เดิมรวมทุกบรรทัดของการ์ด: เบิร์สเมทาริเฟล "ทำลายสปิริต…" ทำลายอัลติเมทด้วย · ผู้เล่นแจ้ง 86.8.9)
  const abs = ctx.db
    .get(card.cardNo)
    .abilities.filter((a) => (item.source === undefined ? !item.isBurst || a.kind === 'burst' : a.source === item.source));
  return abs.length > 0 && abs.every((a) => a.spiritsOnly === true);
}

/** สปิริตต้นเหตุ (เช่น ผู้โจมตี / สปิริตที่ทิ้งเด็ค) ตรงเงื่อนไขของ trigger หรือไม่ */
function subjectMatches(
  ctx: Ctx,
  cardId: string,
  f: SubjectFilter,
  holderId: string,
  srcFromAttack: boolean,
  soulSnapshot?: boolean,
  extra: {
    subjectPaidSoul?: boolean;
    subjectByEffect?: boolean;
    subjectByAccel?: boolean;
    subjectFromTrash?: boolean;
    subjectByOpponent?: boolean;
    subjectFromHand?: boolean;
    subjectPaid?: boolean;
    subjectBySpirit?: boolean;
    subjectByOnStage?: boolean;
    bySummonBolt?: boolean;
    subjectByOpponentEffect?: boolean;
    /** allyReturnedByOpponent: กลับขึ้นมือ (ไม่ใช่เด็ค) */
    subjectToHand?: boolean;
    /** BS16 เกรย์การ์ม: ถูกทำลายจากการเทียบ BP */
    subjectByBattle?: boolean;
    subjectCatalyzed?: boolean;
    victimSoul?: boolean;
    victimsSpiritOnly?: boolean;
    nexusSoul?: boolean;
    subjectExhaustedBy?: PlayerId;
    /** ผู้รวมร่าง/การ์ดต้นเหตุของเอฟเฟกต์ที่ทำให้เสื่อมสภาพ (subject.byThisSpirit) */
    subjectExhaustedSrc?: string;
    subjectUTrigger?: boolean;
    sourceType?: string;
    causeId?: string;
  } = {},
): boolean {
  const card = ctx.s.cards[cardId]!;
  const def = ctx.db.get(card.cardNo);
  if (f.victimSoul && !extra.victimSoul) return false;
  if (f.spiritVictimsOnly && !extra.victimsSpiritOnly) return false;
  if (f.nexusSoul && !extra.nexusSoul) return false;
  if (f.attacker && ctx.s.battle?.attackerId !== cardId) return false;
  if (f.team && !cardTeams(ctx.s, ctx.db, cardId).includes(f.team)) return false;
  if (f.card && !matchesFilter(ctx.s, ctx.db, cardId, f.card)) return false;
  if (f.anyOf && !f.anyOf.some((x) => matchesFilter(ctx.s, ctx.db, cardId, x))) return false;
  if (f.bySpirit && !extra.subjectBySpirit) return false;
  if (f.byBattle && !extra.subjectByBattle) return false;
  if (f.sourceTypes && !(extra.sourceType && (f.sourceTypes as string[]).includes(extra.sourceType))) return false;
  if (f.cause && !(extra.causeId && ctx.s.cards[extra.causeId] && matchesFilter(ctx.s, ctx.db, extra.causeId, f.cause))) return false;
  if (f.firstAttackOfTurn && !isFirstAttackOfTurn(ctx.s, cardId)) return false;
  // SD24 อเล็กซานโดรา: การ์ดที่ถูกเลือกด้วย markChosenAlly ในเทิร์นนี้
  if (f.marked && !(ctx.s.usedOncePerTurn ?? []).includes(`${cardId}:mark:${f.marked}`)) return false;
  if (f.byOnStage && !extra.subjectByOnStage) return false;
  if (f.bySummonBolt && !extra.bySummonBolt) return false;
  if (f.inBattle) {
    const b = ctx.s.battle;
    if (!b || !(b.attackerId === cardId || b.blockers.includes(cardId))) return false;
  }
  if (f.color && !cardColors(ctx.s, ctx.db, cardId).includes(f.color)) return false;
  // แพนเจีย (BS36-XX02): เน็กซัสที่ถือว่าเป็นสปิริต = สปิริตคอสต์ตามความสามารถ (ไม่ใช่เน็กซัส)
  const nexusSp = def.type === 'nexus' ? nexusSpiritOf(ctx.s, ctx.db, cardId) : null;
  const type = nexusSp ? 'spirit' : def.type;
  const cost = nexusSp?.cost ?? def.cost;
  if (f.types && !f.types.includes(type) && !(f.orSelf && cardId === holderId)) return false;
  if (f.paidWithSoul && !extra.subjectPaidSoul) return false;
  if (f.byEffect && !extra.subjectByEffect) return false;
  if (f.fromTrash && !extra.subjectFromTrash) return false;
  if (f.fromHand && !extra.subjectFromHand) return false;
  if (f.paid && !extra.subjectPaid) return false;
  if (f.byOpponent && !extra.subjectByOpponent) return false;
  if (f.byOpponentEffect && !extra.subjectByOpponentEffect) return false;
  if (f.toHandOnly && !extra.subjectToHand) return false;
  if (f.catalyzed && !extra.subjectCatalyzed) return false;
  if (f.byOwnEffect && extra.subjectExhaustedBy !== ctx.s.cards[holderId]?.owner) return false;
  if (f.byThisSpirit && extra.subjectExhaustedSrc !== holderId) return false;
  if (f.exhaustedByOpponentEffect && (!extra.subjectExhaustedBy || extra.subjectExhaustedBy === ctx.s.cards[holderId]?.owner)) return false;
  if (f.uTriggerMill && !extra.subjectUTrigger) return false;
  if (f.firstOfTurn) {
    const fs = ctx.s.firstSummon;
    if (fs?.turn !== ctx.s.turn || fs[card.owner] !== cardId) return false;
  }
  if (f.minCost !== undefined && cost < f.minCost) return false;
  if (f.cost !== undefined && cost !== f.cost) return false;
  if (f.maxCost !== undefined && cost > f.maxCost) return false;
  if (f.self && cardId !== holderId) return false;
  if (f.other && cardId === holderId) return false;
  if (f.soul && soulSnapshot !== undefined) return soulSnapshot && subjectMatches(ctx, cardId, { ...f, soul: undefined }, holderId, srcFromAttack, undefined, extra);
  if (f.attackEffect && !srcFromAttack) return false;
  // เผ่า (รวมเผ่าที่ได้รับ: โอโทโนะซามะ)
  const fam = f.family || f.families ? cardFamilies(ctx.s, ctx.db, cardId) : def.family;
  if (f.family && !fam.includes(f.family)) return false;
  if (f.families && !f.families.some((x) => fam.includes(x))) return false;
  if (f.nameIncludes && !nameHas(def, f.nameIncludes)) return false;
  if (f.names && !f.names.includes(def.name)) return false;
  if (f.textIncludes && !matchesFilter(ctx.s, ctx.db, cardId, { textIncludes: f.textIncludes })) return false;
  if (f.braved && card.braves.length === 0) return false;
  if (f.bravedFamily && !card.braves.some((b) => ctx.db.get(ctx.s.cards[b]!.cardNo).family.includes(f.bravedFamily!))) return false;
  if (f.byAccel && !extra.subjectByAccel) return false;
  if (f.soul &&!card.cores.some((id) => ctx.s.cores[id]!.isSoul)) return false;
  if (f.holyLife && !(ctx.s.players[card.owner].field.includes(cardId) && hasHolyLife(ctx.s, ctx.db, cardId))) return false;
  return true;
}

/** "สปิริตนี้" ของเอฟเฟกต์: Brave ที่รวมร่างอยู่ = ผู้รวมร่าง (เอฟเฟกต์ที่ผู้รวมร่างได้รับ) */
/** ตัวเลือก "ไม่ให้เบรฟคงอยู่" ตามที่ร่างต้นไป (กติกา 04 ข้อ 2.1) */
const BRAVE_FOLLOW_LABEL: Record<BraveDest, string> = {
  trash: 'ส่งเบรฟลง Trash (ตามผู้รวมร่าง)',
  hand: 'ให้เบรฟกลับขึ้นมือ (ตามผู้รวมร่าง)',
  deckTop: 'ให้เบรฟไปบนสุดเด็ค (ตามผู้รวมร่าง)',
  deckBottom: 'ให้เบรฟไปใต้สุดเด็ค (ตามผู้รวมร่าง)',
};

/** BS28 บลูบลูเบอร์รี่: "เมื่อ Mealtiply ของเราไม่ได้อัญเชิญสปิริต" (subject = สปิริตที่ใช้ Mealtiply · ครั้งที่ทำงานซ้ำไม่ปลุก) */
function queueMealtiplyMissed(ctx: Ctx, player: PlayerId, item: QueuedEffect | undefined): void {
  if (!item || item.mealtiplyRetry) return;
  const src = selfOf(ctx, item);
  queueRightAfterCurrent(ctx, () => {
    const batch = newBatch(ctx);
    for (const id of [...ctx.s.players[player].field]) queueTriggers(ctx, id, 'mealtiplyMissed', batch, { subject: src });
  });
}

function selfOf(ctx: Ctx, item: QueuedEffect): string {
  // [รวมร่าง]: ผู้รวมร่างที่จดไว้ตอน trigger เกิด (ออกจากสนามไปแล้ว = step ที่ทำกับสปิริตนี้ไม่ทำอะไร)
  if (item.grantedHost) return item.grantedHost;
  return braveHostOf(ctx.s, item.sourceId) ?? item.sourceId;
}

/**
 * trigger ที่เกิดจากเอฟเฟกต์ที่กำลังทำงาน: ต่อคิวถัดจากเอฟเฟกต์นั้นทันที (ก่อนเอฟเฟกต์อื่นที่รออยู่)
 * เช่น ผู้โจมตีทิ้งเด็ค → อารามทำงาน → ค่อยถึงเอฟเฟกต์ของ Brave ที่เกิดพร้อมกันตอนโจมตี
 */
/**
 * BS35 กลอเรียส-ชีพ: ไลฟ์ของ player จะลดลงโดยคู่แข่ง (winner) ทางที่ไม่ใช่การโจมตีเข้าไลฟ์ (เอฟเฟกต์ในการต่อสู้ / ทำลายผู้ป้องกัน / Brave ฯลฯ)
 * มีเอฟเฟกต์ทิ้งเด็คแทนการเสียไลฟ์ = เลื่อนเป็นเอฟเฟกต์ "ส่งคอร์ไลฟ์คู่แข่ง" เข้าคิว (ถามเจ้าของไลฟ์ใน step opponentLifeToReserve) แล้วคืน true
 * ไม่มี = คืน false (ผู้เรียกลดไลฟ์ตามปกติ)
 */
export function guardedLifeLoss(ctx: Ctx, player: PlayerId, amount: number, winner: PlayerId, to: 'reserve' | 'trash', bySource?: string, battlerGone = false): boolean {
  const { s, db } = ctx;
  if (amount <= 0 || winner === player || s.players[player].life.length === 0 || (!lifeMillGuardSource(s, db, player) && lifeOutsideGuardCards(s, db, player).length === 0 && lifeHandGuardCards(s, db, player).length === 0)) return false;
  const item: QueuedEffect = { controller: winner, sourceId: bySource ?? s.battle?.attackerId ?? '', steps: [{ do: 'opponentLifeToReserve', count: amount, to }], paidWithSoul: false, trashWhenDone: false, announce: false, ...(battlerGone ? { battlerGoneLife: true as const } : {}) };
  if (s.queue[0]?.started) queueRightAfterCurrent(ctx, () => enqueue(ctx, item));
  else enqueue(ctx, item);
  return true;
}

/**
 * "…หลังจากเอฟเฟกต์นี้ทำงาน, …" (กติกา 13 ข้อ 4 · Q282): เอฟเฟกต์ที่เกิดจากท่อนหน้าทำงานจบ + การ์ดที่รอออกจากสนามจริง ก่อนทำท่อนหลัง
 * คืน true = เลื่อนตัวเองไปหลังเอฟเฟกต์เหล่านั้น (step เดิมถูกใส่กลับ แล้วตรวจซ้ำเมื่อถึงคิวอีกครั้ง)
 */
function yieldToDerived(ctx: Ctx, item: QueuedEffect, step: Step): boolean {
  const { s } = ctx;
  if (s.queue[0] !== item || item.behind === undefined) return false;
  const derived = s.queue.length - 1 - item.behind;
  if (derived > 0) {
    item.steps.unshift(step);
    s.queue.shift();
    s.queue.splice(derived, 0, item);
    return true;
  }
  const held = (s.depleting ?? []).filter((id) => id !== item.sourceId && (s.cards[id]?.waiting?.behind ?? -1) >= item.behind!);
  if (held.length === 0) return false;
  item.steps.unshift(step);
  for (const id of held) finishWaiting(ctx, id);
  return true;
}

function queueRightAfterCurrent(ctx: Ctx, fn: () => void): void {
  const q = ctx.s.queue;
  const before = q.length;
  fn();
  if (q.length === before || !q[0]?.started) return;
  const added = q.splice(before, q.length - before);
  q.splice(1, 0, ...added);
}

/** BS26 Trigger Counter: การ์ดในมือของผู้เล่นนี้ที่ใช้ตอบ U Trigger ที่ฮิตได้ (เมจิคต้องไม่ถูกห้ามใช้) */
function triggerCounterCards(ctx: Ctx, player: PlayerId): string[] {
  const { s, db } = ctx;
  if (handUseBanned(s, db, player, true)) return [];
  return handCards(s, player).filter((id) => {
    const def = db.get(s.cards[id]!.cardNo);
    if (!triggerCounterOf(ctx, id)) return false;
    return def.type !== 'magic' || !magicBanned(s, player, db, def);
  });
}

/**
 * ขั้นถาม Trigger Counter ก่อนผลฮิต: 2VS2 / 1VS2 ถามทีละที่นั่งของคู่แข่งที่มีการ์ด (oppSeat → คำถามไปที่นั่งนั้น)
 * ผู้เล่นรายงาน 86.10.3: เดิมดูแค่มือของคู่แข่งคนที่ 1 = คนที่ 2 ถืออิลลูชันมิเรอร์ก็ใช้ไม่ได้
 */
function triggerCounterAskSteps(ctx: Ctx, opp: PlayerId, back: 0 | 1 | null): Step[] {
  const { s } = ctx;
  if (!s.players[opp].partner) return triggerCounterCards(ctx, opp).length > 0 ? [{ do: 'triggerCounterAsk' }] : [];
  const steps: Step[] = [];
  for (const k of [0, 1] as const) if (asSeat(s, opp, k, () => triggerCounterCards(ctx, opp).length > 0)) steps.push({ do: 'oppSeat', seat: k }, { do: 'triggerCounterAsk' });
  // ที่นั่งหลังถามจบ = ที่นั่งตอนผลฮิตทำงาน (U Trigger ที่เลือกเด็คแล้ว = ผลฮิตอยู่หลัง oppSeat: null)
  if (steps.length) steps.push({ do: 'oppSeat', seat: back });
  return steps;
}

/** Trigger Counter ของการ์ดในมือ: ของการ์ดเอง หรือที่ได้รับ (BS27 โรเมด้า: เมจิคที่ไม่มี Trigger Counter) */
/** BS35 เทือกเขาซากมังกร: เบรฟของสปิริตรวมร่างของเราถูกทำลายโดยเอฟเฟกต์ของคู่แข่ง (subject = เบรฟนั้น รอลงแทรชอยู่) */
function queueBraveDestroyedByOpponent(ctx: Ctx, braveId: string): void {
  const owner = ctx.s.cards[braveId]!.owner;
  queueRightAfterCurrent(ctx, () => {
    const batch = newBatch(ctx);
    for (const id of [...ctx.s.players[owner].field]) queueTriggers(ctx, id, 'allyBraveDestroyedByOpponent', batch, { subject: braveId });
  });
}

/** BS35 เกรย์ซัส: เอฟเฟกต์ "เมื่อสปิริตนี้สูญสลาย/ถูกทำลายโดยคู่แข่ง" ของการ์ดบนสนามนี้ ที่เลเวลตอนนี้ใช้ได้ (อันแรก) */
function deathEffectOf(ctx: Ctx, cardId: string): { steps: Step[]; source: number } | null {
  const { s, db } = ctx;
  if (effectsNegated(s, db, cardId)) return null;
  const level = cardLevel(s, db, cardId);
  const DEATH = ['destroyedByOpponent', 'depletedByOpponent', 'destroyedByOpponentEffect'];
  for (const a of db.get(s.cards[cardId]!.cardNo).abilities) {
    if (a.kind !== 'trigger' || a.zone || a.granted || !a.levels.includes(level)) continue;
    if (!(Array.isArray(a.on) ? a.on : [a.on]).some((o) => DEATH.includes(o))) continue;
    if (!conditionHolds(s, cardId, a.if, false, false, db)) continue;
    return { steps: a.steps, source: a.source };
  }
  return null;
}

function triggerCounterOf(ctx: Ctx, cardId: string): { steps: Step[]; source?: number } | null {
  const { s, db } = ctx;
  const def = db.get(s.cards[cardId]!.cardNo);
  const own = def.abilities.find((a) => a.kind === 'triggerCounter');
  if (own?.kind === 'triggerCounter') return { steps: own.steps, source: own.source };
  if (def.type !== 'magic') return null;
  for (const src of staticSources(s, db, [s.cards[cardId]!.owner], 'grantTriggerCounterMagic')) {
    const a = db.get(s.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'grantTriggerCounterMagic' && x.source === src.source);
    if (a?.kind === 'grantTriggerCounterMagic' && conditionHolds(s, src.cardId, a.if, false, false, db)) return { steps: a.steps };
  }
  return null;
}

/** เราทิ้งเด็คคู่แข่ง: trigger "oppDeckMilled" ของการ์ดบนสนามและบนมือของเรา */
function queueMillTriggers(ctx: Ctx, item: QueuedEffect, milled: string[]): void {
  // 2VS2 ระหว่างทำทีละที่นั่ง: เก็บไว้ก่อน (ปลุกครั้งเดียวตอน oppSeat: null)
  if (item.oppSeat !== undefined && ctx.s.mode === '2v2') {
    item.millBuffer = [...(item.millBuffer ?? []), ...milled];
    return;
  }
  const me = item.controller;
  const subject = selfOf(ctx, item);
  const batch = newBatch(ctx);
  queueRightAfterCurrent(ctx, () => {
    for (const id of [...ctx.s.players[me].field, ...teamHand(ctx.s, me)]) {
      queueTriggers(ctx, id, 'oppDeckMilled', batch, { subject, milled, srcFromAttack: !!item.fromAttack, subjectUTrigger: item.uTriggerCost !== undefined });
    }
    // BS16 บาคูลัส: เด็คของเราถูกทิ้งโดยเอฟเฟกต์ทิ้งเด็คของคู่แข่ง
    for (const id of [...ctx.s.players[opponentOf(me)].field]) queueTriggers(ctx, id, 'allyDeckMilled', batch, { milled });
  });
}

/**
 * เอฟเฟกต์แทนที่การถูกทำลายที่ใช้ได้กับการ์ดนี้ (ถูกทำลายโดยคู่แข่ง)
 *  - โดจินกาขาว: เมียวโอ/โดจิที่ถูกทำลายโดยเอฟเฟกต์ → ทิ้งเด็คคู่แข่ง 3 ใบ อยู่ต่อแบบเสื่อมสภาพ
 *  - คัปปัปปะ: มี Soul Core → อยู่ต่อแบบเสื่อมสภาพเอง (ต่อสู้ด้วย)
 *  - อินุงามิ: ทิ้งเมจิคบนมือ 1 ใบ → อยู่ต่อแบบฟื้นสภาพ (ต่อสู้ด้วย)
 */
type Replacement = { id: string; ab: Extract<Ability, { kind: 'replaceDestroy' }>; braveId?: string };

function findReplacement(...args: Parameters<typeof findReplacements>): Replacement | null {
  return findReplacements(...args)[0] ?? null;
}

/**
 * เอฟเฟกต์ replaceDestroy ทุกอันที่ใช้กับการ์ดใบนี้ได้ตอนนี้ (เรียงตามลำดับบนสนาม)
 * มีมากกว่า 1 อัน (เช่น แอสเคลปิโอซ "กลับมาที่ฟิลด์" + วิแอร์เจ "กลับขึ้นมือ") = เจ้าของเลือกเองว่าใช้อันไหน (ดู destroyCard)
 */
/**
 * ถูกทำลายจากการเทียบ BP พร้อมกับที่ฝ่ายชนะมีผล "ชนะแล้วไลฟ์คู่แข่งลด" รออยู่ (onBattleWin): สองอย่างเกิดพร้อมกัน
 * เจ้าของเทิร์นเลือกลำดับได้ (ทางการ Q16601 ซิลเวอร์-แจ็กคัล กับ ซีคฟรีด) → เงื่อนไข "ไลฟ์ไม่เกิน N" ของผลแทนที่
 * ผ่านได้ถ้าให้ไลฟ์ลดก่อนแล้วเข้าเงื่อนไข (ผลรวมไลฟ์สุดท้ายเท่ากันทั้งสองลำดับ) · เฉพาะเงื่อนไข lifeAtMost เดี่ยว ๆ
 */
function lifeLossFirstHolds(ctx: Ctx, cardId: string, cond: Condition, byEffect: boolean): boolean {
  const { s } = ctx;
  const b = s.battle;
  const card = s.cards[cardId];
  if (byEffect || !b || !card || !('lifeAtMost' in cond) || s.turnPlayer !== card.owner) return false;
  let loss = 0;
  for (const ws of b.winSteps ?? []) {
    if (!s.cards[ws.cardId] || s.cards[ws.cardId]!.owner === card.owner) continue;
    for (const m of JSON.stringify(ws.steps).matchAll(/"do":"opponentLifeToReserve","count":(\d+)/g)) loss += Number(m[1]);
  }
  const life = s.players[card.owner].life.length;
  return loss > 0 && life - loss > 0 && life - loss <= cond.lifeAtMost;
}

function findReplacements(
  ctx: Ctx,
  cardId: string,
  byEffect: boolean,
  own = false,
  destroyerId?: string,
  /** สูญสลาย (ไม่ใช่ถูกทำลาย): เฉพาะความสามารถที่เขียน "ถูกทำลาย/สูญสลาย" (alsoDepleted) */
  depleted = false,
): Replacement[] {
  const out: Replacement[] = [];
  const { s, db } = ctx;
  const owner = s.players[s.cards[cardId]!.owner];
  const name = db.get(s.cards[cardId]!.cardNo).name;
  // BS24 เรกูลัส: เบรฟที่รวมร่างให้ผู้รวมร่าง (การ์ดที่ถูกทำลาย = ผู้รวมร่างนี้เท่านั้น)
  if (owner.field.includes(cardId) && !effectsNegated(s, db, cardId)) {
    for (const b of s.cards[cardId]!.braves) {
      for (const ab of db.get(s.cards[b]!.cardNo).abilities) {
        if (ab.kind !== 'replaceDestroy' || !ab.granted) continue;
        if (depleted && !ab.alsoDepleted) continue;
        if (!byEffect && !ab.battle) continue;
        if (byEffect && ab.battleOnly) continue;
        if (own && !ab.ownToo) continue;
        if (ab.oncePerTurn && s.cards[b]!.usedThisTurn.includes(ab.source)) continue;
        if (ab.destroyer && !(destroyerId && s.cards[destroyerId] && s.cards[destroyerId]!.owner !== s.cards[cardId]!.owner && matchesFilter(s, db, destroyerId, ab.destroyer))) continue;
        if (ab.if && !conditionHolds(s, cardId, ab.if, false, false, db)) continue;
        out.push({ id: cardId, ab, braveId: b });
      }
    }
  }
  for (const id of owner.field) {
    if (effectsNegated(s, db, id)) continue;
    const level = cardLevel(s, db, id);
    for (const ab of db.get(s.cards[id]!.cardNo).abilities) {
      if (ab.kind !== 'replaceDestroy' || ab.granted || !ab.levels.includes(level)) continue;
      if (depleted && !ab.alsoDepleted) continue;
      if (!byEffect && !ab.battle) continue;
      // BS23 แอสเคลปิโอซ: เฉพาะการถูกทำลายจากการต่อสู้
      if (byEffect && ab.battleOnly) continue;
      if (own && !ab.ownToo) continue;
      if (ab.destroySource && id === cardId) continue;
      if (ab.subject.self && id !== cardId) continue;
      if (ab.subject.inBattle && !(s.battle && (s.battle.attackerId === cardId || s.battle.blockers.includes(cardId)))) continue;
      if (ab.subject.nameIncludes && !ab.subject.nameIncludes.some((w) => name.includes(w))) continue;
      if (ab.subject.names && !ab.subject.names.includes(name)) continue;
      if (ab.subject.family && !db.get(s.cards[cardId]!.cardNo).family.includes(ab.subject.family)) continue;
      // ประเภท / เผ่า (หลายเผ่า) / สี / คอสต์ของการ์ดที่ถูกทำลาย (BSC18 โรเมด้า "สปิริตคอสต์ไม่เกิน 3": เดิมไม่ได้เช็ก = คุ้มกันทุกคอสต์)
      if (ab.subject.types && !ab.subject.types.includes(nexusSpiritOf(s, db, cardId) ? 'spirit' : db.get(s.cards[cardId]!.cardNo).type)) continue;
      if (ab.subject.families && !ab.subject.families.some((f) => cardFamilies(s, db, cardId).includes(f))) continue;
      if (ab.subject.color && !cardColors(s, db, cardId).includes(ab.subject.color)) continue;
      if (ab.subject.maxCost !== undefined && fieldCost(s, db, cardId) > ab.subject.maxCost) continue;
      if (ab.subject.minCost !== undefined && fieldCost(s, db, cardId) < ab.subject.minCost) continue;
      if (ab.subject.card && !matchesFilter(s, db, cardId, ab.subject.card)) continue;
      // BS14 Destructive Curse: ต้องมีคอร์ไลฟ์คู่แข่งพอ
      if (ab.oppLife && s.players[s.cards[cardId]!.owner === 'p1' ? 'p2' : 'p1'].life.length < ab.oppLife) continue;
      // BS15 วอตชิโน: ต้องมีสปิริตคู่แข่งที่ฟื้นสภาพและตรงตัวกรองให้เสื่อมสภาพ
      if (ab.exhaustOpp && !s.players[s.cards[cardId]!.owner === 'p1' ? 'p2' : 'p1'].field.some((x) => s.cards[x]!.state === 'refresh' && matchesFilter(s, db, x, ab.exhaustOpp!))) continue;
      if (ab.exhaustOwn && !owner.field.some((x) => x !== cardId && s.cards[x]!.state === 'refresh' && matchesFilter(s, db, x, ab.exhaustOwn!))) continue;
      if (ab.destroyOwn && !owner.field.some((x) => x !== cardId && matchesFilter(s, db, x, ab.destroyOwn!))) continue;
      if (ab.if && !conditionHolds(s, id, ab.if, false, false, db) && !lifeLossFirstHolds(ctx, cardId, ab.if, byEffect)) continue;
      if (ab.discard && owner.hand.filter((h) => matchesFilter(s, db, h, ab.discard!)).length < (ab.discardCount ?? 1)) continue;
      // มิคาเนะ: ต้องมีคอร์ไลฟ์พอให้ย้าย (ย้ายจนไลฟ์ 0 ได้ แต่แพ้ทันที)
      if (ab.life && owner.life.length < ab.life) continue;
      // จ่ายด้วยการทิ้งเด็คคู่แข่ง: ต้องทิ้งได้ครบจำนวน ("เมื่อเป็นเช่นนั้น" = ทำข้างหน้าได้ ข้างหลังถึงเกิด)
      if (ab.mill && s.players[s.cards[cardId]!.owner === 'p1' ? 'p2' : 'p1'].deck.length < ab.mill) continue;
      if (ab.millSelf && owner.deck.length < ab.millSelf) continue;
      // BS26 สม็อกชีพ: ต้องมีอัลติเมทคู่แข่งที่มีคอร์
      if (ab.oppUltCore && !s.players[opponentOf(s.cards[cardId]!.owner)].field.some((x) => db.get(s.cards[x]!.cardNo).type === 'ultimate' && s.cards[x]!.cores.length > 0)) continue;
      if (ab.millSelfIf && owner.deck.length === 0) continue;
      if (ab.millIf && s.players[opponentOf(s.cards[cardId]!.owner)].deck.length === 0) continue;
      if (ab.ownCore && s.cards[cardId]!.cores.length < ab.ownCore) continue;
      // BS19 บาร็อค บอร์โดซ์: ต้องมีการ์ดใต้ให้ทิ้ง
      if (ab.underCost && !(s.cards[cardId]!.under?.length ?? 0)) continue;
      // BS30 อัทไลอา-ไฮดรา: ต้องมีการ์ดในมือคู่แข่งให้ทิ้งได้จริง ("สามารถ X เพื่อ Y" · มือไม่รับผลเอฟเฟกต์ของคู่แข่ง เช่น สมบัติลับแห่งจักรวรรดิทะเล = ทิ้งไม่ได้ · รายงานผู้เล่น)
      if (ab.oppRandomDiscard) {
        const oppP = opponentOf(s.cards[cardId]!.owner);
        if (handCards(s, oppP).length === 0 || handImmune(s, db, oppP)) continue;
      }
      // P14 เฟิสต์สตาร์ดราก้อน: ต้องมีการ์ดในมือที่ตรงตัวกรองให้อัญเชิญ
      if (ab.summonFromHand && !handCards(s, s.cards[cardId]!.owner).some((h) => matchesFilter(s, db, h, ab.summonFromHand!))) continue;
      // PX14 กริฟฟี-โอวล์: ต้องมีการ์ดในแทรชที่ตรงตัวกรองอย่างน้อย 1 ใบ
      if (ab.returnTrashAll && !owner.trashCards.some((t) => matchesFilter(s, db, t, ab.returnTrashAll!))) continue;
      out.push({ id, ab });
    }
  }
  return out;
}

/**
 * replaceDestroy.payOnce: คำถามเดียวสำหรับการ์ดทุกใบที่ถูกทำลายพร้อมกัน
 *  - all: จ่าย 1 ครั้ง ทุกใบคงอยู่ (Q7895 / Q5323) · one: เลือกให้คงอยู่ได้ใบเดียว (Q22359 / Q12821)
 */
function saveOnceSteps(ctx: Ctx, so: NonNullable<QueuedEffect['saveOnce']>): Step[] {
  const { s, db } = ctx;
  const nm = (id: string) => db.get(s.cards[id]!.cardNo).name;
  const src = (c: (typeof so.cards)[number]) => (c.bySource ? { bySource: c.bySource } : {});
  const stay = (c: (typeof so.cards)[number]): Step => ({ do: 'destroyedButStays', cardId: c.cardId, by: c.by, state: so.state, ...src(c) });
  const die = (c: (typeof so.cards)[number]): Step => ({ do: 'destroyCard', cardId: c.cardId, by: c.by, ...src(c), ...(c.effect ? {} : { effect: false }) });
  const how = so.state === 'refresh' ? 'ฟื้นสภาพ' : 'เสื่อมสภาพ';
  const all = so.cards.map((c) => nm(c.cardId)).join(', ');
  const saves =
    so.mode === 'all'
      ? [{ label: `${so.price}: ${all} อยู่ต่อแบบ${how}`, steps: [...structuredClone(so.pay), ...so.cards.map(stay)] }]
      : so.cards.map((c) => ({ label: `${so.price}: ${nm(c.cardId)} อยู่ต่อแบบ${how}`, steps: [...structuredClone(so.pay), stay(c), ...so.cards.filter((x) => x !== c).map(die)] }));
  return [{ do: 'chooseOne', options: [...saves, { label: `ให้ ${all} ถูกทำลาย`, steps: so.cards.map(die) }] }];
}

/** replaceDestroy.afterDestroy: เอฟเฟกต์ "นำการ์ดที่ถูกทำลายจากแทรชกลับขึ้นมือ" ของการ์ดต้นเหตุ (ask = "สามารถ…") */
function afterDestroyReturn(ctx: Ctx, cardId: string, by: { id: string; source: number; ask: boolean }, batch?: number): QueuedEffect {
  const owner = ctx.s.cards[cardId]!.owner;
  const name = ctx.db.get(ctx.s.cards[cardId]!.cardNo).name;
  const steps: Step[] = by.ask ? [{ do: 'chooseOne', options: [{ label: `นำ ${name} จากแทรชกลับขึ้นมือ`, steps: [{ do: 'subjectToHand' }] }, { label: 'ไม่ใช้', steps: [] }] }] : [{ do: 'subjectToHand' }];
  return { controller: owner, sourceId: by.id, source: by.source, subjectId: cardId, steps, paidWithSoul: false, trashWhenDone: false, ...(batch !== undefined ? { batch } : {}) };
}

/** trigger หลังการ์ดถูกทำลาย: "เมื่อถูกทำลาย" / "ถูกทำลายโดยคู่แข่ง" ของการ์ดนั้น และ "เมื่อสปิริตเราถูกทำลาย" ของการ์ดอื่น (สนาม/มือ) */
function queueDestroyTriggers(
  ctx: Ctx,
  cardId: string,
  by: PlayerId,
  level: number,
  hadSoul: boolean,
  negated: boolean,
  cause: {
    bySource?: string;
    effect?: boolean;
    braves?: string[];
    /** การ์ดใต้ของการ์ดที่ถูกทำลาย (ก่อนออกจากสนาม) · BS25 เบเลียลด์ */ underCount?: number;
    /** replaceDestroy.afterDestroy: เอฟเฟกต์ "เมื่อถูกทำลาย…กลับขึ้นมือ" (การ์ดต้นเหตุ) */
    returnBy?: { id: string; source: number; ask: boolean };
    /** stayDestroyed ตอนคู่แข่งถือเทิร์น: เอฟเฟกต์ฝั่งเจ้าของการ์ดไม่ทำงาน แต่ trigger ของฝ่ายที่ทำลาย (oppDestroyed ฯลฯ) ยังทำงาน */
    destroyerOnly?: boolean;
  } = {},
): void {
  const { s, db } = ctx;
  const owner = s.cards[cardId]!.owner;
  if (cause.destroyerOnly) negated = true;
  // BS24 แฮมเมอร์อิมแพ็ค: "เอฟเฟกต์ทั้งหมดของการ์ดที่ถูกทำลายด้วยเอฟเฟกต์นี้จะไม่ทำงาน"
  if (s.queue[0]?.started && s.queue[0].destroyNoEffects && s.queue[0].controller === by) negated = true;
  // BS29 ท้ายเรือ (ระหว่าง Seal): เอฟเฟกต์ของสปิริตที่ถูกทำลายจะไม่ทำงาน
  if (!negated && ['spirit', 'brave'].includes(db.get(s.cards[cardId]!.cardNo).type)) {
    const nd = staticSources(s, db, PLAYERS, 'noDestroyedEffects').find((x) => {
      const a = db.get(s.cards[x.cardId]!.cardNo).abilities.find((y) => y.kind === 'noDestroyedEffects' && y.source === x.source);
      return a?.kind === 'noDestroyedEffects' && conditionHolds(s, x.cardId, a.if, false, false, db);
    });
    if (nd) {
      emitStatic(ctx, nd);
      negated = true;
    }
  }
  const destroyedSpirit = isSpiritCard(s, db, cardId);
  // BS16 ริวแมน ไลท์นิ่ง / วินด์เซอร์เคิล: "เมื่อสปิริตนี้ถูกทำลาย" ของสปิริตผู้เล่นนี้ไม่ทำงาน (ตรวจตอนถูกทำลาย)
  const destroyLocked = s.battle?.noDestroyTriggers === owner || (s.noDestroyTriggersTurn ?? []).some((t) => t.player === owner && t.turn === s.turn);
  // BS16 มูนโบว์ ดรากูน: ถูกทำลายโดยเอฟเฟกต์ของสปิริต/อัลติเมท (ผู้เล่นใดก็ได้)
  const effSrc = cause.effect && cause.bySource && s.cards[cause.bySource] ? (braveHostOf(s, cause.bySource) ?? cause.bySource) : undefined;
  const bySpiritEffect = !!effSrc && ['spirit', 'ultimate', 'brave'].includes(db.get(s.cards[effSrc]!.cardNo).type);
  const allyBatch = lossBatch(ctx);
  s.destroyedTogether = s.destroyedTogether?.batch === allyBatch ? { batch: allyBatch, ids: [...s.destroyedTogether.ids, cardId] } : { batch: allyBatch, ids: [cardId] };
  queueRightAfterCurrent(ctx, () => {
    const batch = newBatch(ctx);
    if (cause.returnBy) enqueue(ctx, afterDestroyReturn(ctx, cardId, cause.returnBy, batch));
    // BS19 เมจิคบนฟิลด์ (เฟลมฟิลด์ ฯลฯ): สปิริตของเราถูกทำลายโดยเอฟเฟกต์ของคู่แข่ง = หมดผล · เกิดพร้อมเอฟเฟกต์ "เมื่อถูกทำลาย" อื่น (Q25116) · สูญสลายเพราะคอร์หมดไม่นับ (Q25117)
    if (by !== owner && cause.effect && level > 0 && destroyedSpirit && db.get(s.cards[cardId]!.cardNo).type !== 'ultimate') queueFieldMagicExpire(ctx, owner, 'allyDestroyedByOppEffect', allyBatch, cardId);
    if (level > 0 && !negated && bySpiritEffect) queueTriggers(ctx, cardId, 'destroyedBySpiritEffect', batch, { level, soulSnapshot: hadSoul });
    if (level > 0 && !negated && !destroyLocked) {
      const braves = cause.braves ? { braves: cause.braves } : {};
      // BS26 ลิงซ์โมเกอร์: ผู้ทำลาย (การ์ดต้นเหตุ / คู่ต่อสู้ในการต่อสู้)
      const killer = (() => {
        const src0 = cause.bySource && s.cards[cause.bySource] ? cause.bySource : undefined;
        if (src0) return braveHostOf(s, src0) ?? src0;
        const b = s.battle;
        if (!cause.effect && b) return b.attackerId === cardId ? b.blockers.find((x) => s.cards[x]?.owner !== owner) : b.attackerId;
        return undefined;
      })();
      queueTriggers(ctx, cardId, 'destroyed', batch, { level, soulSnapshot: hadSoul, ...braves, ...(killer ? { destroyerId: killer } : {}) });
      if (by !== owner) queueTriggers(ctx, cardId, 'destroyedByOpponent', batch, { level, soulSnapshot: hadSoul, ...braves, ...(killer ? { destroyerId: killer } : {}) });
      // กติกา 10 ข้อ 1.2: ถูกทำลายด้วยเอฟเฟกต์ (ไม่ใช่แพ้เทียบ BP)
      if (by !== owner && cause.effect) queueTriggers(ctx, cardId, 'destroyedByOpponentEffect', batch, { level, soulSnapshot: hadSoul, ...braves });
    }
    // BS07: ผู้ทำลาย (การ์ดของคู่แข่ง) และทำลายโดยสปิริต/อัลติเมทของคู่แข่งหรือไม่ (มาโกะอิจิ / เซฟี่-แอริส)
    const src = cause.bySource && s.cards[cause.bySource] ? cause.bySource : undefined;
    const srcHost = src ? (braveHostOf(s, src) ?? src) : undefined;
    const bySpirit = by !== owner && !!srcHost && s.cards[srcHost]!.owner !== owner && isSpiritCard(s, db, srcHost);
    const allyOpts = {
      subject: cardId,
      subjectSoul: hadSoul,
      subjectByOpponent: by !== owner,
      subjectByOpponentEffect: by !== owner && !!cause.effect,
      subjectByBattle: !cause.effect,
      subjectBySpirit: bySpirit,
      ...(bySpirit && srcHost ? { destroyerId: srcHost } : {}),
    };
    if (!cause.destroyerOnly) for (const id of [...s.players[owner].field, ...teamHand(s, owner), ...teamTrash(s, owner)]) {
      if (id !== cardId) queueTriggers(ctx, id, 'allyDestroyed', allyBatch, allyOpts);
    }
    // "เมื่อสปิริต…ของเราถูกทำลาย" นับการ์ดที่ถูกทำลายเองด้วย (เจ้าของโปรเจกต์กำหนด 86.3.1: ซีคฟรีด้า · "ที่ไม่ใช่สปิริตนี้" = subject.other)
    // เลเวล/โซลคอร์ตอนอยู่บนสนาม · เฉพาะความสามารถบนสนาม (ไม่ใช่ของการ์ดในมือ/แทรช)
    // เฉพาะการ์ดที่ถูกทำลายเป็นสปิริต/อัลติเมท (เน็กซัสที่ถูกทำลายไม่ใช่ "สปิริตของเรา")
    if (level > 0 && !negated && !destroyLocked && destroyedSpirit) queueTriggers(ctx, cardId, 'allyDestroyed', allyBatch, { ...allyOpts, level, soulSnapshot: hadSoul, selfSubject: true, ...(cause.braves ? { braves: cause.braves } : {}) });
    // BS15 ชาร์กไฮดรา: "เมื่อสปิริตคู่แข่งถูกทำลาย" (ด้วยเหตุใดก็ได้)
    for (const id of [...s.players[owner === 'p1' ? 'p2' : 'p1'].field]) queueTriggers(ctx, id, 'oppSpiritDestroyed', batch, { subject: cardId, subjectSoul: hadSoul, subjectByBattle: !cause.effect, underCount: cause.underCount ?? 0 });
    // "ในเทิร์นนี้, เมื่อสปิริตของเราถูกทำลาย" (เมจิคที่ใช้ไปแล้ว)
    if (destroyedSpirit && !cause.destroyerOnly) {
      for (const t of s.turnTriggers ?? []) {
        if (t.player !== owner || t.turn !== s.turn || t.on !== 'allyDestroyed') continue;
        // BS20 เดธอะคอมพานี: เฉพาะถูกทำลายโดยคู่แข่ง
        if (t.byOpponent && (!by || by === owner)) continue;
        // BS21 เวโลติคัลวินด์: เฉพาะการ์ดที่ตรงตัวกรอง
        if (t.filter && !matchesFilter(s, db, cardId, t.filter)) continue;
        enqueue(ctx, { controller: owner, sourceId: t.sourceId, steps: [...t.steps], paidWithSoul: t.paidWithSoul, trashWhenDone: false, subjectId: cardId, batch });
      }
    }
    // "เมื่อสปิริต/อัลติเมทของคู่แข่งถูกทำลายโดย...ของเรา"
    // BS28 ริชาร์ดที่ 1: ทำลายด้วยเอฟเฟกต์ Accel (เอฟเฟกต์ที่กำลังทำงานมาจาก action accel ของการ์ดต้นเหตุ)
    const cur0 = s.queue[0];
    const byAccel = !!cause.effect && !!cur0?.started && !!cur0.accel && cur0.sourceId === cause.bySource;
    if (by !== owner && destroyedSpirit && cause.bySource && s.cards[cause.bySource]) {
      // เอฟเฟกต์ [รวมร่าง] ของเบรฟ = ผู้รวมร่างเป็นผู้ทำลาย (ทางการ Q3987 / Q16808 · "เมื่อเบรฟนี้ถูกอัญเชิญ" ยังเป็นของเบรฟเอง)
      const doer = (cur0?.started && cur0.viaBrave && cur0.sourceId === cause.bySource && (cur0.grantedHost ?? braveHostOf(s, cause.bySource))) || cause.bySource;
      for (const id of [...s.players[by].field]) {
        queueTriggers(ctx, id, 'oppDestroyed', allyBatch, { subject: doer, subjectByEffect: !!cause.effect, victimSoul: hadSoul, subjectByAccel: byAccel });
      }
    }
  });
}

/**
 * ถือว่าถูกทำลายแล้ว แต่ยังอยู่บนสนามในสภาพ state
 *  - Burst "ถูกทำลาย" ไม่ทำงาน: สปิริตรอด ไม่ได้ถูกส่งลงแทรช (กติกา 06 ข้อ 3.2)
 *  - เอฟเฟกต์ "เมื่อถูกทำลาย" อื่น ๆ (withTriggers):
 *    เอฟเฟกต์ "คงอยู่" กับเอฟเฟกต์ "เมื่อถูกทำลาย" อื่นเกิดพร้อมกัน เจ้าของเทิร์นเป็นผู้เรียง (กติกา 11)
 *    เจ้าของการ์ดถือเทิร์น = เรียงให้ได้ทั้งสองอย่าง (ทำงานต่อ) · คู่แข่งถือเทิร์น = เรียง "คงอยู่" ก่อน อย่างอื่นไม่ทำงาน
 *    (ตีความ: เจ้าของเทิร์นเลือกทางที่ได้เปรียบเสมอ จนกว่าจะมีระบบให้เจ้าของเทิร์นเรียงเอฟเฟกต์ของทั้งสองฝ่ายเอง)
 */
function stayDestroyed(
  ctx: Ctx,
  cardId: string,
  by: PlayerId,
  bySource: string | undefined,
  state: 'refresh' | 'exhausted',
  withTriggers = true,
): void {
  const { s, db } = ctx;
  if (!onField(ctx, cardId)) return;
  const card = s.cards[cardId]!;
  const level = cardLevel(s, db, cardId);
  const hadSoul = card.cores.some((id) => s.cores[id]!.isSoul);
  const negated = effectsNegated(s, db, cardId);
  card.state = state;
  emit(ctx, { type: 'destroyed', cardId, stays: true, cost: fieldCost(s, db, cardId), ...(bySource ? { bySource } : {}) });
  // การ์ดใต้ยังอยู่ (ไม่ได้ออกจากสนาม) แต่ถูกทำลายแล้ว = นับเป็น "สปิริตที่มีการ์ดอยู่ใต้ถูกทำลาย" (เบเลียลด์ · ผู้เล่นรายงาน 86.7.6: คัปปัปปะคงอยู่ = ไลฟ์ไม่ลด)
  // ไม่ทำงานเฉพาะฝั่งเจ้าของการ์ด · trigger "เมื่อทำลายสปิริตคู่แข่ง" ของฝ่ายที่ทำลาย (เจ้าของเทิร์น) ยังทำงาน (คาลามิตี้-โบอา ทิ้งเด็ค 8 ใบ · ผู้เล่นรายงาน 86.8.13)
  queueDestroyTriggers(ctx, cardId, by, level, hadSoul, negated, { ...(bySource ? { bySource } : {}), effect: true, underCount: card.under?.length ?? 0, ...(withTriggers ? {} : { destroyerOnly: true }) });
}

/**
 * ทำลายการ์ดบนสนาม (ต่อสู้ / เอฟเฟกต์)
 *  - มีเอฟเฟกต์แทนที่: ทำเองเลย (auto) หรือถามเจ้าของก่อน (เข้าคิวหน้าสุด ทำก่อนขั้นถัดไปของเอฟเฟกต์ที่ทำลาย)
 *  - trigger "ถูกทำลาย" ของการ์ดที่ถูกทำลาย (ใช้เลเวล/Soul Core ก่อนออกจากสนาม) และของการ์ดอื่นของเจ้าของ
 *  - คืน false = การ์ด "ไม่ถูกทำลาย" (มีผลกันไว้ ไม่ได้ถูกทำลายเลย) · เอฟเฟกต์ที่ต้องจำว่าทำลายอะไรไปใช้ destroyRecorded
 */
export function destroyCard(
  ctx: Ctx,
  cardId: string,
  by: PlayerId,
  opts: { bySource?: string; effect?: boolean; noReplace?: boolean; /** เจ้าของเลือกแล้วว่าใช้ replaceDestroy อันนี้ (มีหลายอันให้เลือก) */ only?: { id: string; source: number } } = {},
): void | false {
  const { s, db } = ctx;
  const card = s.cards[cardId]!;
  const owner = card.owner;
  // BS10 สวนลอยฟ้า: ในเทิร์นนี้ไม่ถูกทำลาย
  if ((s.noDestroyTurn ?? []).some((t) => t.cardId === cardId && t.turn === s.turn)) return false;
  // BS15 โคริสทัล: ในการต่อสู้นี้ไม่ถูกทำลาย
  if (s.battle?.noDestroy?.includes(cardId)) return false;
  // BS27 เฟลมแบริเคด: ในการต่อสู้นี้ไม่ถูกทำลายจากการเทียบ BP (ทำลายด้วยเอฟเฟกต์ยังได้)
  if (!opts.effect && s.battle?.noBpDestroy?.includes(cardId)) return false;
  // BS11 เดย์เบรค-เธิร์ด: "สปิริตนี้จะไม่ถูกทำลาย" (ทุกกรณี)
  {
    const im = indestructibleSource(s, db, cardId);
    if (im) {
      emitStatic(ctx, im);
      return false;
    }
  }
  // Solo Part / ราเควล: ไม่ถูกทำลายโดยเอฟเฟกต์ของคู่แข่ง
  if (opts.effect && by !== owner) {
    const srcType0 = opts.bySource && s.cards[opts.bySource] ? db.get(s.cards[opts.bySource]!.cardNo).type : undefined;
    // เบรฟบนสนาม (อยู่เดี่ยว/รวมร่าง) = เอฟเฟกต์สปิริต · เบรฟจากเบิร์ส/มือ = เอฟเฟกต์เบรฟ (ผู้เล่นรายงาน 86.7.4: อาร์เชียกันเบิร์สโอนิมารุ-ชินอุจิ)
    const srcOnField = !!opts.bySource && (PLAYERS.some((p) => s.players[p].field.includes(opts.bySource!)) || !!braveHostOf(s, opts.bySource));
    const srcType = srcType0 === 'brave' && srcOnField ? 'spirit' : srcType0;
    const im = destroyImmuneSource(s, db, cardId, srcType);
    if (im) {
      emitStatic(ctx, im);
      return false;
    }
  }
  if (!opts.noReplace && by !== owner && isSpiritLike(db.get(card.cardNo)) && !effectsNegated(s, db, cardId)) {
    const lv = cardLevel(s, db, cardId);
    const stayType = opts.bySource && s.cards[opts.bySource] ? db.get(s.cards[opts.bySource]!.cardNo).type : undefined;
    // BS30 anyWay: ถูกทำลายโดยคู่แข่งทุกทาง (รวมแพ้การเทียบ BP) · ที่เหลือ = เฉพาะเอฟเฟกต์
    const own = db
      .get(card.cardNo)
      .abilities.find((x) => x.kind === 'effectDestroyStay' && !x.allies && (opts.effect || x.anyWay) && x.levels.includes(lv) && (!x.fromTypes || (!!stayType && x.fromTypes.includes(stayType))) && (!x.cost?.if || conditionHolds(s, cardId, x.cost.if, false, false, db)) && conditionHolds(s, cardId, x.if, false, false, db));
    // ↑ เงื่อนไขของความสามารถเอง (ระหว่าง Seal ฯลฯ) · ผู้เล่นรายงาน 86.8.5: รีน REVIVAL ไม่ได้ Seal แต่คงอยู่ได้
    // SD26 ดินแดนศักดิ์สิทธิ์แห่งมนุษย์มังกรที่ลุกโชน: การ์ดบนสนามของเราให้การ์ดที่ตรงตัวกรอง
    const ally = own || !opts.effect
      ? null
      : s.players[owner].field
          .filter((id) => !effectsNegated(s, db, id))
          .flatMap((id) => db.get(s.cards[id]!.cardNo).abilities.filter((x) => x.kind === 'effectDestroyStay' && !!x.allies && x.levels.includes(cardLevel(s, db, id))).map((x) => ({ id, x })))
          .find(
            ({ id, x }) =>
              x.kind === 'effectDestroyStay' &&
              matchesFilter(s, db, cardId, x.allies!) &&
              (!x.fromTypes || (!!stayType && x.fromTypes.includes(stayType))) &&
              conditionHolds(s, id, x.if, false, false, db),
          );
    // "สามารถคงอยู่บนฟิลด์" (ดินแดนศักดิ์สิทธิ์ฯ / แทงค์ โมบิล เมาส์) = เจ้าของเลือก (เจ้าของโปรเจกต์กำหนด)
    const ask = !own && ally && !(ally.x.kind === 'effectDestroyStay' && ally.x.auto) ? ally : own && own.kind === 'effectDestroyStay' && own.may ? { id: cardId, x: own } : null;
    if (ask) {
      const name = db.get(card.cardNo).name;
      s.queue.unshift({
        controller: owner,
        sourceId: ask.id,
        source: ask.x.source,
        steps: [
          {
            do: 'chooseOne',
            options: [
              ask.x.kind === 'effectDestroyStay' && ask.x.payCost
                ? {
                    label: `จ่ายคอสต์ ${ask.x.payCost}: ${name} คงอยู่บนฟิลด์ในรูปแบบเสื่อมสภาพ`,
                    steps: [
                      {
                        do: 'payBurstTax',
                        cost: ask.x.payCost,
                        label: `จ่ายคอสต์ ${ask.x.payCost} เพื่อให้ ${name} คงอยู่บนฟิลด์ (ไม่จ่าย = ถูกทำลาย)`,
                        then: [{ do: 'destroyedButStays', cardId, by, state: 'exhausted', ...(opts.bySource ? { bySource: opts.bySource } : {}) }],
                        else: [{ do: 'destroyCard', cardId, by, ...(opts.bySource ? { bySource: opts.bySource } : {}), ...(opts.effect ? {} : { effect: false }) }],
                      },
                    ],
                  }
                : ask.x.kind === 'effectDestroyStay' && ask.x.cost
                ? (() => {
                    const stay: Step = { do: 'destroyedButStays', cardId, by, state: 'exhausted', ...(opts.bySource ? { bySource: opts.bySource } : {}) };
                    // "สามารถ X เพื่อคงอยู่": X ไม่สำเร็จ = ถูกทำลาย
                    const fail: Step = { do: 'destroyCard', cardId, by, ...(opts.bySource ? { bySource: opts.bySource } : {}), ...(opts.effect ? {} : { effect: false }) };
                    const cost = (ask.x as Extract<Ability, { kind: 'effectDestroyStay' }>).cost!;
                    return { label: `${cost.label}: ${name} คงอยู่บนฟิลด์ในรูปแบบเสื่อมสภาพ`, steps: [...cost.steps, cost.gate === 'bounced' ? { do: 'ifBounced', steps: [stay], else: [fail] } : stay] };
                  })()
                : ask.x.kind === 'effectDestroyStay' && ask.x.discard
                ? {
                    label: `ทิ้งการ์ดในมือ 1 ใบ: ${name} คงอยู่บนฟิลด์ในรูปแบบเสื่อมสภาพ`,
                    if: { handAtLeast: 1 },
                    steps: [{ do: 'discard', count: 1 }, { do: 'destroyedButStays', cardId, by, state: 'exhausted', ...(opts.bySource ? { bySource: opts.bySource } : {}) }],
                  }
                : ask.x.kind === 'effectDestroyStay' && ask.x.sameState
                  ? { label: `${name} คงอยู่บนฟิลด์ในสภาพเดิม`, steps: [{ do: 'destroyedButStays', cardId, by, state: card.state, ...(opts.bySource ? { bySource: opts.bySource } : {}) }] }
                  : { label: `${name} คงอยู่บนฟิลด์ในรูปแบบเสื่อมสภาพ`, steps: [{ do: 'destroyedButStays', cardId, by, state: 'exhausted', ...(opts.bySource ? { bySource: opts.bySource } : {}) }] },
              { label: `ไม่ใช้ (${name} ถูกทำลาย)`, steps: [{ do: 'destroyCard', cardId, by, ...(opts.bySource ? { bySource: opts.bySource } : {}), ...(opts.effect ? {} : { effect: false }) }] },
            ],
          },
        ],
        paidWithSoul: false,
        trashWhenDone: false,
      });
      return;
    }
    // ช็อคโกดรา: allies แบบบังคับ (auto) = คงอยู่เอง
    const a = own ? { id: cardId, x: own } : ally ?? null;
    if (a) {
      emitStatic(ctx, { cardId: a.id, source: a.x.source });
      stayDestroyed(ctx, cardId, by, opts.bySource, 'exhausted');
      return;
    }
  }
  // BS28 สุครีพ (anyWay): ถูกทำลายโดยคู่แข่งทั้งการเทียบ BP และเอฟเฟกต์
  if (!opts.noReplace && by !== owner && isSpiritLike(db.get(card.cardNo))) {
    const t = (s.turnBpStay ?? []).find((x) => x.turn === s.turn && x.player === owner && (!opts.effect || x.anyWay) && matchesFilter(s, db, cardId, x.filter));
    // BS28 สุครีพ: "สามารถคงอยู่" = เจ้าของเลือก (ไม่ใช้ = ถูกทำลายจริง)
    if (t?.may) {
      const name = db.get(card.cardNo).name;
      const bySrc = opts.bySource ? { bySource: opts.bySource } : {};
      s.queue.unshift({
        controller: owner,
        sourceId: s.cards[t.by] ? t.by : cardId,
        source: t.source,
        steps: [
          {
            do: 'chooseOne',
            options: [
              { label: `${name} คงอยู่บนฟิลด์ในรูปแบบฟื้นสภาพ`, steps: [{ do: 'destroyedButStays', cardId, by, state: 'refresh', ...bySrc }] },
              { label: `ไม่ใช้ (${name} ถูกทำลาย)`, steps: [{ do: 'destroyCard', cardId, by, ...bySrc, effect: !!opts.effect }] },
            ],
          },
        ],
        paidWithSoul: false,
        trashWhenDone: false,
      });
      return;
    }
    if (t) {
      if (s.cards[t.by]) emitStatic(ctx, { cardId: t.by, source: t.source });
      stayDestroyed(ctx, cardId, by, opts.bySource, 'refresh');
      return;
    }
  }
  if (!opts.noReplace && !opts.effect && by !== owner && isSpiritLike(db.get(card.cardNo))) {
    const stay = battleAllySource(s, db, cardId, 'bpStayExhausted');
    if (stay) {
      emitStatic(ctx, stay);
      stayDestroyed(ctx, cardId, by, opts.bySource, 'exhausted');
      return;
    }
  }
  if (!opts.noReplace && by !== owner && s.battle?.staysOnDestroy === owner && isSpiritLike(db.get(card.cardNo))) {
    stayDestroyed(ctx, cardId, by, opts.bySource, 'exhausted');
    return;
  }
  let returnBy: { id: string; source: number; ask: boolean } | undefined;
  if (!opts.noReplace) {
    const all = findReplacements(ctx, cardId, !!opts.effect, by === owner, opts.bySource);
    // การ์ดชื่อเดียวกัน บรรทัดเดียวกัน (เช่น วิแอร์เจ 2 ใบ) ผลเหมือนกัน = นับเป็นอันเดียว
    const distinct = all.filter((r, i) => all.findIndex((x) => s.cards[x.id]!.cardNo === s.cards[r.id]!.cardNo && x.ab.source === r.ab.source && x.braveId === r.braveId) === i);
    // หลายเอฟเฟกต์ใช้กับการ์ดใบนี้ได้พร้อมกัน (แอสเคลปิโอซ "กลับมาที่ฟิลด์" + วิแอร์เจ "กลับขึ้นมือ"):
    // เจ้าของเลือกว่าให้อันไหนทำงาน (อันแรกที่ทำงานย้ายการ์ดไปแล้ว อันอื่นไม่มีผล) · ผู้เล่นรายงาน 86.7.0
    if (!opts.only && distinct.length > 1) {
      const name = db.get(card.cardNo).name;
      const label = (r: Replacement) => {
        const src = db.get(s.cards[r.braveId ?? r.id]!.cardNo).name;
        const what = r.ab.toHand
          ? r.ab.afterDestroy
            ? 'ถูกทำลาย แล้วกลับขึ้นมือ'
            : 'กลับขึ้นมือแทนการถูกทำลาย'
          : `อยู่บนฟิลด์ต่อแบบ${(r.ab.state === 'same' ? card.state : (r.ab.state ?? 'exhausted')) === 'refresh' ? 'ฟื้นสภาพ' : 'เสื่อมสภาพ'}`;
        return `${src}: ${name} ${what}`;
      };
      s.queue.unshift({
        controller: owner,
        sourceId: distinct[0]!.id,
        source: distinct[0]!.ab.source,
        steps: [
          {
            do: 'chooseOne',
            prompt: `${name} ถูกทำลาย: เลือกเอฟเฟกต์ที่จะใช้`,
            options: distinct.map((r) => ({
              label: label(r),
              steps: [{ do: 'destroyCard', cardId, by, ...(opts.bySource ? { bySource: opts.bySource } : {}), effect: !!opts.effect, only: { id: r.braveId ?? r.id, source: r.ab.source } } as Step],
            })),
          },
        ],
        paidWithSoul: false,
        trashWhenDone: false,
      });
      return;
    }
    const repl = opts.only ? (distinct.find((r) => (r.braveId ?? r.id) === opts.only!.id && r.ab.source === opts.only!.source) ?? null) : (distinct[0] ?? null);
    // "เมื่อถูกทำลาย…กลับขึ้นมือ" (วิแอร์เจ ฯลฯ): ไม่ใช่การแทนที่ = ถูกทำลายจริงก่อน
    if (repl?.ab.toHand && repl.ab.afterDestroy) returnBy = { id: repl.id, source: repl.ab.source, ask: !!repl.ab.ask };
    else if (repl) {
      const { ab } = repl;
      if (repl.braveId && ab.oncePerTurn) s.cards[repl.braveId]!.usedThisTurn.push(ab.source);
      const state = ab.state === 'same' ? card.state : (ab.state ?? 'exhausted');
      // BS10 นาเดชิโกะ: กลับขึ้นมือแทนการถูกทำลาย
      // BSC02 เวียร์จ: "สามารถกลับขึ้นมือได้" = เจ้าของเลือก
      if (ab.toHand && ab.ask) {
        const name = db.get(card.cardNo).name;
        s.queue.unshift({
          controller: owner,
          sourceId: repl.id,
          source: ab.source,
          steps: [
            {
              do: 'chooseOne',
              options: [
                { label: `${name} กลับขึ้นมือแทนการถูกทำลาย`, steps: [{ do: 'returnCardsTo', cardIds: [cardId], to: 'hand' }] },
                { label: `ไม่ใช้ (${name} ถูกทำลาย)`, steps: [{ do: 'destroyCard', cardId, by, ...(opts.bySource ? { bySource: opts.bySource } : {}), ...(opts.effect ? {} : { effect: false }) }] },
              ],
            },
          ],
          paidWithSoul: false,
          trashWhenDone: false,
        });
        return;
      }
      if (ab.toHand) {
        emitStatic(ctx, { cardId: repl.id, source: ab.source });
        leaveField(ctx, cardId, 'hand', { cloneToHand: true });
        emit(ctx, { type: 'bounced', player: owner, cardId });
        // BS26 ซิลบาร์ ยันมะ: กลับขึ้นมือแล้วนำคอร์จากวอยด์ไปรีเสิร์ฟ
        if (ab.then) s.queue.unshift({ controller: owner, sourceId: repl.id, source: ab.source, steps: [...ab.then], paidWithSoul: false, trashWhenDone: false });
        return;
      }
      // BS26 โบนริตเตอร์ / เดวิด: บังคับ (ไม่ถาม) ผลออกมาแล้วค่อยตัดสินว่าอยู่ต่อหรือถูกทำลาย
      if (ab.millSelfIf || ab.millIf || ab.uTriggerStay) {
        const stay: Step = { do: 'destroyedButStays', cardId, by, state, ...(opts.bySource ? { bySource: opts.bySource } : {}) };
        const die: Step = { do: 'destroyCard', cardId, by, ...(opts.bySource ? { bySource: opts.bySource } : {}), ...(opts.effect ? {} : { effect: false }) };
        const steps: Step[] = ab.millSelfIf
          ? [{ do: 'millSelf', count: 1 }, { do: 'ifMilled', filter: ab.millSelfIf, steps: [stay], else: [die] }]
          : ab.millIf
            ? [{ do: 'mill', count: 1 }, { do: 'ifMilled', filter: ab.millIf, steps: [stay], else: [die] }]
          : [{ do: 'uTrigger', then: [] }, { do: 'when', if: { uTriggerHitsAtLeast: 1 }, steps: [...(ab.then ?? []), stay], else: [die] } as Step];
        s.queue.unshift({ controller: owner, sourceId: repl.id, source: ab.source, steps, paidWithSoul: false, trashWhenDone: false });
        return;
      }
      if (ab.auto) {
        stayDestroyed(ctx, cardId, by, opts.bySource, state);
        if (ab.then) {
          // ผล "เมื่อถูกทำลาย" ทำงานหลังเอฟเฟกต์ที่ทำลายจบทั้งข้อความ (ซาจิตโต้ RV ทำลายซีคฟรีด "เพื่อส่งคอร์ไลฟ์": ไลฟ์ 0 = แพ้ทันที
          // เอฟเฟกต์อื่นทำต่อไม่ได้ · Q31490 · Forum 1587246527951405140)
          const later: QueuedEffect = { controller: owner, sourceId: repl.id, source: ab.source, steps: [...ab.then], paidWithSoul: false, trashWhenDone: false };
          s.queue.splice(s.queue[0]?.started ? 1 : 0, 0, later);
        }
        return;
      }
      // จ่ายครั้งเดียวต่อการถูกทำลายพร้อมกัน: รวมกับคำถามของตัวก่อนหน้าในชุดเดียวกัน
      const saveBatch = ab.payOnce ? lossBatch(ctx) : 0;
      if (ab.payOnce) {
        const q = s.queue.find((x) => !x.started && x.saveOnce?.batch === saveBatch && x.sourceId === repl.id && x.source === ab.source);
        if (q) {
          q.saveOnce!.cards.push({ cardId, by, ...(opts.bySource ? { bySource: opts.bySource } : {}), effect: !!opts.effect });
          q.steps = saveOnceSteps(ctx, q.saveOnce!);
          return;
        }
      }
      const name = db.get(card.cardNo).name;
      const stay: Step = { do: 'destroyedButStays', cardId, by, state, ...(opts.bySource ? { bySource: opts.bySource } : {}) };
      const pay: Step[] = ab.underCost
        ? [{ do: 'underDiscard', cardId }]
        : ab.mill
        ? [{ do: 'mill', count: ab.mill }]
        : ab.millSelf
          ? [{ do: 'millSelf', count: ab.millSelf }]
          : ab.discard
            ? [{ do: 'discard', count: ab.discardCount ?? 1, filter: ab.discard }]
            : ab.life
              ? [{ do: 'lifeCoreOnto', cardId, count: ab.life }]
              : ab.oppLife
                ? [{ do: 'opponentLifeToReserve', count: ab.oppLife, to: 'trash' }]
                : ab.exhaustOpp
                  ? [{ do: 'exhaustOpponent', count: 1, filter: ab.exhaustOpp }]
                  : ab.destroyOwn
                    ? [{ do: 'destroyOwn', filter: ab.destroyOwn }]
                  : ab.exhaustOwn
                    ? [{ do: 'exhaustOwn', filter: { ...ab.exhaustOwn, state: 'refresh', excludeIds: [...(ab.exhaustOwn.excludeIds ?? []), cardId] } }]
                    : ab.destroySource
                      ? [{ do: 'destroyCard', cardId: repl.id, by: owner }]
                      : ab.oppUltCore
                        ? [{ do: 'removeOpponentCores', count: 1, filter: { types: ['ultimate'] }, to: 'reserve' }]
                        : ab.ownCore
                          ? [{ do: 'subjectCoresToTrash', count: ab.ownCore }]
                          : ab.braveToHand && repl.braveId
                            ? [{ do: 'braveIdToHand', braveId: repl.braveId } as Step]
                            : ab.oppRandomDiscard
                              ? [{ do: 'opponentRandomDiscard', count: 1 } as Step]
                              : ab.summonFromHand
                                ? [{ do: 'summonFromHandFree', filter: ab.summonFromHand } as Step]
                                : ab.returnTrashAll
                                  ? [{ do: 'returnFromTrash', filter: ab.returnTrashAll, all: true } as Step]
                                  : [];
      const price = ab.underCost
        ? 'ทิ้งการ์ดใต้สปิริตนี้ 1 ใบ'
        : ab.mill
        ? `ทิ้งเด็คคู่แข่ง ${ab.mill} ใบ`
        : ab.millSelf
          ? `ทิ้งใบบนสุดเด็คเรา ${ab.millSelf} ใบ`
          : ab.discard
            ? `ทิ้งการ์ดบนมือ ${ab.discardCount ?? 1} ใบ`
            : ab.life
              ? `นำคอร์ไลฟ์ ${ab.life} เม็ดมาวาง`
              : ab.oppLife
                ? `ส่งไลฟ์คู่แข่ง ${ab.oppLife} เม็ดไปแทรช`
                : ab.exhaustOpp
                  ? 'เสื่อมสภาพสปิริตคู่แข่ง 1 ตัว'
                  : ab.destroyOwn
                    ? 'ทำลายเน็กซัสของเรา 1 ใบ'
                  : ab.exhaustOwn
                    ? ab.exhaustOwn.types?.includes('nexus')
                      ? 'เสื่อมสภาพเน็กซัสของเรา 1 ใบ'
                      : 'เสื่อมสภาพสปิริตของเรา 1 ตัว'
                    : ab.destroySource
                      ? `ทำลาย${db.get(s.cards[repl.id]!.cardNo).name}`
                      : ab.oppUltCore
                        ? 'ส่งคอร์บนอัลติเมทคู่แข่ง 1 เม็ดไปรีเสิร์ฟ'
                        : ab.ownCore
                          ? `ส่งคอร์ของ${name} ${ab.ownCore} เม็ดไปแทรช`
                          : ab.braveToHand && repl.braveId
                            ? `นำ ${db.get(s.cards[repl.braveId]!.cardNo).name} กลับขึ้นมือ`
                            : ab.oppRandomDiscard
                              ? 'สุ่มทิ้งการ์ดในมือคู่แข่ง 1 ใบ'
                              : ab.summonFromHand
                                ? 'อัญเชิญการ์ดเบรฟในมือไม่จ่ายคอสต์'
                                : ab.returnTrashAll
                                  ? 'นำการ์ดในแทรชที่ตรงเงื่อนไขทั้งหมดขึ้นมือ'
                                  : 'ใช้เอฟเฟกต์';
      if (ab.payOnce) {
        const saveOnce: NonNullable<QueuedEffect['saveOnce']> = {
          batch: saveBatch, mode: ab.payOnce, price, pay, state,
          cards: [{ cardId, by, ...(opts.bySource ? { bySource: opts.bySource } : {}), effect: !!opts.effect }],
        };
        s.queue.unshift({ controller: owner, sourceId: repl.id, source: ab.source, saveOnce, steps: saveOnceSteps(ctx, saveOnce), paidWithSoul: false, trashWhenDone: false });
        return;
      }
      s.queue.unshift({
        controller: owner,
        sourceId: repl.id,
        source: ab.source,
        ...(ab.ownCore ? { subjectId: cardId } : {}),
        steps: [
          {
            do: 'chooseOne',
            options: [
              { label: `${price}: ${name} อยู่ต่อแบบ${state === 'refresh' ? 'ฟื้นสภาพ' : 'เสื่อมสภาพ'}`, steps: [...pay, stay] },
              // แพ้การเทียบ BP = ไม่ใช่เอฟเฟกต์ (ผู้เล่นรายงาน 86.13.4: ราเควล Lv3 กันเคปเพนตันที่แพ้ BP ไว้ได้)
              { label: `ให้ ${name} ถูกทำลาย`, steps: [{ do: 'destroyCard', cardId, by, ...(opts.bySource ? { bySource: opts.bySource } : {}), ...(opts.effect ? {} : { effect: false }) }] },
            ],
          },
        ],
        paidWithSoul: false,
        trashWhenDone: false,
      });
      return;
    }
  }
  const level = cardLevel(s, db, cardId);
  const hadSoul = card.cores.some((id) => s.cores[id]!.isSoul);
  const negated = effectsNegated(s, db, cardId);
  const braves = [...card.braves];
  const underCount = card.under?.length ?? 0;
  destroy(ctx, cardId, by, opts.bySource);
  queueDestroyTriggers(ctx, cardId, by, level, hadSoul, negated, { ...opts, braves, underCount, ...(returnBy ? { returnBy } : {}) });
}

/** การ์ดเสื่อมสภาพโดยเอฟเฟกต์: "เมื่อ...ของเราเสื่อมสภาพ" ของการ์ดบนสนามของเจ้าของ (ทำงานต่อจากเอฟเฟกต์ที่กำลังทำงาน) */
/** ขั้นตอนในสคริปต์มี unexhaustSelf.notExhausted (Infinite Blade ที่ไม่เสื่อมสภาพ) */
function hasBladeHold(steps: readonly Step[]): boolean {
  return JSON.stringify(steps).includes('"do":"unexhaustSelf","notExhausted":true');
}

/**
 * ตอนประกาศโจมตี: "เมื่อโจมตี" ของผู้โจมตีที่เพิ่งเข้าคิวมี Infinite Blade ที่ไม่เสื่อมสภาพ → พักการเสื่อมสภาพไว้ (battle.exhaustHeld)
 */
export function holdExhaustForBlade(ctx: Ctx, attackerId: string): boolean {
  const { s } = ctx;
  const items = s.queue.filter((q) => !q.started && q.sourceId === attackerId && hasBladeHold(q.steps));
  if (items.length === 0 || !s.battle) return false;
  for (const q of items) q.holdExhaust = true;
  s.battle.exhaustHeld = true;
  return true;
}

/** Infinite Blade ไม่ได้ระบุเป้า: ผู้โจมตีเสื่อมสภาพตอนนี้ + ปลุก "เมื่อ…เสื่อมสภาพ" (การเสื่อมสภาพจากการโจมตี ไม่ใช่เอฟเฟกต์) */
function releaseHeldExhaust(ctx: Ctx): boolean {
  const { s } = ctx;
  const b = s.battle;
  if (!b?.exhaustHeld) return false;
  delete b.exhaustHeld;
  const id = b.attackerId;
  const card = s.cards[id];
  if (!card || !s.players[card.owner].field.includes(id) || card.state !== 'refresh') return false;
  card.state = 'exhausted';
  emit(ctx, { type: 'exhausted', cardId: id });
  const before = s.queue.length;
  queueExhaustTriggers(ctx, id, false);
  return s.queue.length > before;
}

export function queueExhaustTriggers(ctx: Ctx, cardId: string, byEffect = true): void {
  const owner = ctx.s.cards[cardId]!.owner;
  // BS13 เจียส: "ที่เสื่อมสภาพโดยเอฟเฟกต์ของเรา" = ผู้ควบคุมเอฟเฟกต์ที่กำลังทำงาน
  const by = byEffect ? ctx.s.queue[0]?.controller : undefined;
  // BS20 เทือกเขาเมฆคิวมูโลนิมบัส: "โดยเอฟเฟกต์สปิริตของเรา" = ประเภทของการ์ดต้นเหตุ (subject.sourceTypes)
  const srcCard = byEffect ? ctx.s.cards[ctx.s.queue[0]?.sourceId ?? ''] : undefined;
  const sourceType = srcCard ? ctx.db.get(srcCard.cardNo).type : undefined;
  const srcHost = srcCard ? (braveHostOf(ctx.s, srcCard.id) ?? srcCard.id) : undefined;
  // เสื่อมสภาพหลายตัวด้วยเอฟเฟกต์เดียว = "เมื่อ…เสื่อมสภาพ" นับครั้งเดียว (กฎทางการ Q22669 ฯลฯ: trigger ที่ oncePerBatch รวมกันใน batch นี้)
  const parent = ctx.s.queue[0]?.started ? ctx.s.queue[0] : undefined;
  const batch = parent ? (parent.exhaustBatch ??= newBatch(ctx)) : newBatch(ctx);
  queueRightAfterCurrent(ctx, () => {
    for (const id of [...ctx.s.players[owner].field]) queueTriggers(ctx, id, 'allyExhausted', batch, { subject: cardId, ...(by ? { subjectExhaustedBy: by } : {}) });
    // BS26 อัลติเมทวินด์: "ในเทิร์นนี้ ทุกครั้งที่อัลติเมทของเราเสื่อมสภาพ"
    if (ctx.db.get(ctx.s.cards[cardId]!.cardNo).type === 'ultimate') {
      for (const t of ctx.s.turnTriggers ?? []) {
        if (t.player !== owner || t.turn !== ctx.s.turn || t.on !== 'allyUltExhausted') continue;
        enqueue(ctx, { controller: owner, sourceId: t.sourceId, steps: [...t.steps], paidWithSoul: t.paidWithSoul, trashWhenDone: false, subjectId: cardId, batch });
      }
    }
    for (const id of [...ctx.s.players[opponentOf(owner)].field]) queueTriggers(ctx, id, 'oppExhausted', batch, { subject: cardId, ...(by ? { subjectExhaustedBy: by } : {}), ...(srcHost ? { subjectExhaustedSrc: srcHost } : {}), ...(sourceType ? { sourceType } : {}) });
  });
}

/** ทิ้งการ์ดใต้การ์ดนี้ 1 ใบ (ใบที่วางก่อน) ลงแทรชของเจ้าของใบนั้น · คืน false = ไม่มีให้ทิ้ง */
function discardUnder(ctx: Ctx, hostId: string): boolean {
  const host = ctx.s.cards[hostId];
  if (!host?.under?.length) return false;
  const gone = host.under.shift()!;
  ownerZones(ctx.s, gone).trashCards.push(gone);
  emit(ctx, { type: 'underDiscarded', player: host.owner, nexusId: hostId, cardId: gone });
  return true;
}

/**
 * นำการ์ดบนสนามกลับขึ้นมือ / ไปไว้บนสุด-ใต้สุดเด็คของเจ้าของ
 * (คองโก: ของฝั่งตรงข้ามที่จะกลับขึ้นมือ ไปไว้ใต้สุดเด็คแทน)
 */
function returnCard(ctx: Ctx, cardId: string, to: 'hand' | 'deckTop' | 'deckBottom'): void {
  const { s, db } = ctx;
  const owner = s.cards[cardId]!.owner;
  const bottom = to === 'hand' ? bounceBottomSource(s, db, cardId) : null;
  emitStatic(ctx, bottom);
  const dest = bottom ? 'deckBottom' : to;
  const spirit = isSpiritCard(s, db, cardId) && db.get(s.cards[cardId]!.cardNo).type !== 'ultimate';
  // BS13 ชโตรม-ไฮด์: "เมื่อสปิริตนี้จะออกจากฟิลด์โดยเอฟเฟกต์ของคู่แข่ง" (กลับขึ้นมือ/เด็ค) · เลเวลตอนอยู่บนฟิลด์
  const leaver = s.queue[0];
  const byOppEffect = !!leaver?.started && leaver.controller !== owner && s.players[owner].field.includes(cardId);
  // BS22 พริสซิลลา: สปิริตที่ตรงตัวกรองของผู้เล่นทุกคนไม่กลับจากฟิลด์ขึ้นมือ/เด็ค (ตัวเองด้วย Q4350)
  if (s.players[owner].field.includes(cardId)) {
    const stay = staticSources(s, db, PLAYERS, 'noReturnAll').find((x) => {
      const a = db.get(s.cards[x.cardId]!.cardNo).abilities.find((y) => y.kind === 'noReturnAll' && y.source === x.source);
      return a?.kind === 'noReturnAll' && matchesFilter(s, db, cardId, a.filter) && !(s.cards[x.cardId]!.owner !== owner && effectBlocked(s, db, x.cardId, cardId));
    });
    if (stay) {
      emitStatic(ctx, stay);
      return;
    }
  }
  // BS19 เอเมอรัลด์ฟิลด์: เอฟเฟกต์ "นำกลับขึ้นมือ" ไม่เกิดผล (Q&A ทางการ Q25130)
  if (dest === 'hand' && leaver?.started) {
    const lock = fieldRuleSource(s, db, 'noHandGain');
    if (lock) {
      emitStatic(ctx, lock);
      return;
    }
  }
  // PX13 (5 ใบ): จะกลับขึ้นมือ/เด็คโดยเอฟเฟกต์ของคู่แข่ง = คงอยู่บนฟิลด์ในรูปแบบฟื้นสภาพ
  if (byOppEffect && s.players[s.cards[cardId]!.owner].field.includes(cardId) && !effectsNegated(s, db, cardId)) {
    const lv = cardLevel(s, db, cardId);
    const stay = db.get(s.cards[cardId]!.cardNo).abilities.find((a) => a.kind === 'stayOnReturn' && a.levels.includes(lv));
    if (stay) {
      s.cards[cardId]!.state = 'refresh';
      emitStatic(ctx, { cardId, source: stay.source });
      return;
    }
  }
  // BS19 บาร็อค บอร์โดซ์: จะกลับขึ้นมือ/เด็คโดยคู่แข่ง = ทิ้งการ์ดใต้ 1 ใบแล้วคงอยู่ในรูปแบบฟื้นสภาพ (จ่ายให้เอง)
  if (byOppEffect && (s.cards[cardId]!.under?.length ?? 0) > 0 && !effectsNegated(s, db, cardId)) {
    const lv = cardLevel(s, db, cardId);
    const stay = db.get(s.cards[cardId]!.cardNo).abilities.find((a) => a.kind === 'replaceDestroy' && a.underCost && a.alsoReturned && a.levels.includes(lv));
    if (stay && discardUnder(ctx, cardId)) {
      s.cards[cardId]!.state = 'refresh';
      emitStatic(ctx, { cardId, source: stay.source });
      return;
    }
  }
  // BS15 มิคาฟาร์: เทิร์นนี้ 1 ครั้ง เอฟเฟกต์เมจิคของเรานำสปิริตคู่แข่งกลับมือ/เข้าเด็ค = ไลฟ์คู่แข่ง 1 เม็ดไปรีเสิร์ฟ
  {
    const mb = s.magicBounceLife;
    if (byOppEffect && mb && !mb.used && mb.turn === s.turn && mb.player === leaver!.controller && s.cards[leaver!.sourceId] && db.get(s.cards[leaver!.sourceId]!.cardNo).type === 'magic') {
      mb.used = true;
      const ctl = leaver!.controller;
      queueRightAfterCurrent(ctx, () => enqueue(ctx, { controller: ctl, sourceId: leaver!.sourceId, steps: [{ do: 'opponentLifeToReserve', count: 1 }], paidWithSoul: false, trashWhenDone: false, announce: false }));
    }
  }
  const leftLevel = byOppEffect ? cardLevel(s, db, cardId) : 0;
  const leftTrigger = () => {
    // BS29 บลูเฮด / No.9: สปิริตของเรากลับขึ้นมือ/เด็ค (ทุกทาง)
    if (spirit) {
      queueRightAfterCurrent(ctx, () => {
        const batch = newBatch(ctx);
        for (const id of [...s.players[owner].field]) {
          queueTriggers(ctx, id, 'allyReturned', batch, { subject: cardId });
          if (dest === 'hand') queueTriggers(ctx, id, 'allyReturnedToHand', batch, { subject: cardId });
        }
      });
    }
    if (byOppEffect) queueRightAfterCurrent(ctx, () => queueTriggers(ctx, cardId, 'leftByOpponentEffect', newBatch(ctx), { level: leftLevel }));
    // SD23 ไอลีน: สปิริตของเราถูกนำกลับขึ้นมือ/เด็คโดยเอฟเฟกต์ของคู่แข่ง (บอกประเภทการ์ดต้นเหตุ)
    const by = s.queue[0];
    if (spirit && by && by.controller !== owner) {
      const srcCard = s.cards[by.sourceId];
      const sourceType = srcCard ? db.get(srcCard.cardNo).type : undefined;
      queueRightAfterCurrent(ctx, () => {
        const batch = newBatch(ctx);
        // BS28 กลอเรียส-ชีพ -โหมดมนุษย์จักรกล-: การ์ดในมือ (zone 'hand') ก็ทำงานได้
        for (const id of [...s.players[owner].field, ...teamHand(s, owner)]) queueTriggers(ctx, id, 'allyReturnedByOpponent', batch, { subject: cardId, subjectToHand: dest === 'hand', ...(sourceType ? { sourceType } : {}) });
      });
    }
  };
  // สถานะรอ (กฎทางการ Ver.17.0): ออกจากสนามทันที (trigger "เมื่อกลับขึ้นมือ" เกิดตอนนี้) แต่คอร์/เบรฟยังอยู่บนการ์ด
  // ย้ายไปมือ/เด็คจริงเมื่อเอฟเฟกต์ที่เกี่ยวข้องจบ (finishWaiting) · ร่างแยก Bunshin = ถูกทิ้งทันทีเหมือนเดิม
  const waits = !s.cards[cardId]!.realCardNo && s.players[owner].field.includes(cardId);
  if (waits) {
    const by = s.queue[0]?.started ? s.queue[0] : undefined;
    beginWaiting(ctx, cardId, { level: cardLevel(s, db, cardId), to: dest, behind: queueBehind(ctx, cardId), gainBy: by ? by.controller : null, ...(by ? { gainSrc: by.sourceId } : {}) });
  } else if (leaveField(ctx, cardId, 'hand', { braveTo: dest }) === 'trash') {
    emit(ctx, { type: 'cloneDiscarded', player: owner, cardId });
    return;
  }
  if (dest === 'hand') {
    emit(ctx, { type: 'bounced', player: owner, cardId });
    // BSC22 รีเทิร์นดรอว์: "ในเทิร์นนี้ ต่อสปิริตของเราที่กลับขึ้นมือ 1 ตัว"
    if (spirit) {
      for (const t of s.turnTriggers ?? []) {
        if (t.player !== owner || t.turn !== s.turn || t.on !== 'allySpiritToHand') continue;
        queueRightAfterCurrent(ctx, () => enqueue(ctx, { controller: owner, sourceId: t.sourceId, steps: [...t.steps], paidWithSoul: t.paidWithSoul, trashWhenDone: false, subjectId: cardId }));
      }
    }
    // BS35 No.44 บิ๊กมินิท: "เมื่อเรานำสปิริต/อัลติเมทของคู่แข่งกลับขึ้นมือ" (ผู้ควบคุมเอฟเฟกต์ที่นำกลับ)
    {
      const by = s.queue[0];
      if (by && !by.oppReturnedFired && by.controller !== owner && isSpiritCard(s, db, cardId)) {
        by.oppReturnedFired = true;
        const ctl = by.controller;
        queueRightAfterCurrent(ctx, () => {
          const batch = newBatch(ctx);
          for (const id of [...s.players[ctl].field]) queueTriggers(ctx, id, 'oppReturnedToHand', batch, { subject: cardId });
        });
      }
    }
    // BS09 ริคุโดว: "เมื่อสปิริตของเราถูก...กลับขึ้นมือโดยเอฟเฟกต์ของคู่แข่ง"
    const cur = s.queue[0];
    if (spirit && cur && cur.controller !== owner) {
      queueRightAfterCurrent(ctx, () => {
        const batch = newBatch(ctx);
        for (const id of [...s.players[owner].field]) queueTriggers(ctx, id, 'allyBouncedByOpponent', batch, { subject: cardId });
      });
    }
    leftTrigger();
    return;
  }
  if (!waits) {
    const p = ownerZones(s, cardId);
    removeFrom(p.hand, cardId);
    if (dest === 'deckTop') p.deck.unshift(cardId);
    else p.deck.push(cardId);
  }
  emit(ctx, { type: 'returnedToDeck', player: owner, cardId, where: dest === 'deckTop' ? 'top' : 'bottom' });
  leftTrigger();
}

/**
 * คอร์ที่เหลือไม่ถึง Lv1 = สูญสลาย · ยกเว้น BSC03 กิ-กาชา (คอสต์ Lv1 เป็น 0: `lv1CostZeroSource`) แบบเดียวกับ checkDepletion
 * glow = เรืองแสงกิ-กาชาเมื่อมันกันการสูญสลายจริง (ผู้เล่นรายงาน 86.2.0: โบน-วีเซลโดนถอดคอร์สูญสลายทั้งที่มีกิ-กาชา)
 */
function depletesAt(ctx: Ctx, cardId: string, def: CardDef, cores: number, glow = true): boolean {
  if (levelOf(def, cores) > 0) return false;
  const src = lv1CostZeroSource(ctx.s, ctx.db, cardId);
  if (!src) return true;
  if (glow) emitStatic(ctx, src);
  return false;
}

/** การ์ดสูญสลายเพราะเอฟเฟกต์ของคู่แข่งถอดคอร์: ลงแทรชทันที + "เมื่อสปิริตนี้สูญสลายโดยคู่แข่ง" + Burst */
function depleteByOpponent(ctx: Ctx, item: QueuedEffect, cardId: string, level: number, hadSoul: boolean, skipLifeSave = false): void {
  const owner = ctx.s.cards[cardId]!.owner;
  const underCount = ctx.s.cards[cardId]!.under?.length ?? 0;
  // BSC01 ทัวร์มาลีนดรากูน: "สามารถ" นำคอร์จากวอยด์ 1 เม็ดมาวาง อยู่ต่อแบบเสื่อมสภาพ (ได้ประโยชน์เสมอ = ทำเองไม่ถาม)
  {
    const card = ctx.s.cards[cardId]!;
    const ab = ctx.db.get(card.cardNo).abilities.find((a) => a.kind === 'depletionSave' && a.selfVoid && a.levels.includes(level));
    if (ab && !effectsNegated(ctx.s, ctx.db, cardId)) {
      emitStatic(ctx, { cardId, source: ab.source });
      addVoidCores(ctx, owner, cardId, 1);
      if (cardLevel(ctx.s, ctx.db, cardId) > 0) {
        if (card.state !== 'exhausted') {
          card.state = 'exhausted';
          emit(ctx, { type: 'exhausted', cardId });
        }
        return;
      }
    }
  }
  // P14 เบทเรเยอร์-เดมอน: "สามารถ" ทิ้งการ์ดในมือ 1 ใบ นำคอร์จากวอยด์มาวาง อยู่ต่อแบบเสื่อมสภาพ → ถามเจ้าของ (พักการสูญสลายไว้ก่อน)
  if (!skipLifeSave) {
    const card = ctx.s.cards[cardId]!;
    const ab = ctx.db.get(card.cardNo).abilities.find((a) => a.kind === 'depletionSave' && a.selfDiscardVoid && a.levels.includes(level));
    if (ab && !effectsNegated(ctx.s, ctx.db, cardId) && handCards(ctx.s, owner).length > 0 && minCores(ctx.db.get(card.cardNo)) - card.cores.length === 1) {
      ctx.s.depletionHold = [...(ctx.s.depletionHold ?? []), cardId];
      item.steps.unshift({ do: 'askDepletionSave', cardId, level, hadSoul, srcId: cardId, source: ab.source, discardVoid: true });
      return;
    }
  }
  // BS26 เนินโซลูจ: "สามารถ" นำคอร์ไลฟ์ 1 เม็ดมาวาง อยู่ต่อแบบฟื้นสภาพ → ถามเจ้าของ (พักการสูญสลายไว้ก่อน)
  if (!skipLifeSave) {
    const card = ctx.s.cards[cardId]!;
    const need = minCores(ctx.db.get(card.cardNo)) - card.cores.length;
    if (need === 1 && ctx.s.players[owner].life.length > 0) {
      for (const src of staticSources(ctx.s, ctx.db, [owner], 'depletionSave')) {
        const ab = ctx.db.get(ctx.s.cards[src.cardId]!.cardNo).abilities.find((a) => a.kind === 'depletionSave' && a.source === src.source);
        if (ab?.kind !== 'depletionSave' || !ab.lifeCore || !matchesFilter(ctx.s, ctx.db, cardId, ab.filter)) continue;
        ctx.s.depletionHold = [...(ctx.s.depletionHold ?? []), cardId];
        item.steps.unshift({ do: 'askDepletionSave', cardId, level, hadSoul, srcId: src.cardId, source: src.source });
        return;
      }
    }
  }
  // BS14 คิงฟอร์เทรส: ไม่ใช่เอฟเฟกต์ของอัลติเมทของคู่แข่ง → นำคอร์จากรีเสิร์ฟมาวางให้ถึง Lv1 อยู่ต่อแบบฟื้นสภาพ
  {
    const src = ctx.s.cards[item.sourceId];
    const fromUltimate = !!src && ctx.db.get(src.cardNo).type === 'ultimate';
    const save = fromUltimate ? null : depletionSaveSource(ctx.s, ctx.db, cardId);
    const card = ctx.s.cards[cardId]!;
    const need = minCores(ctx.db.get(card.cardNo)) - card.cores.length;
    const reserve = ctx.s.players[owner].reserve.filter((c) => !ctx.s.cores[c]!.isSoul);
    if (save && need > 0 && reserve.length >= need) {
      emitStatic(ctx, save);
      for (const c of reserve.slice(0, need)) {
        removeFrom(ctx.s.players[owner].reserve, c);
        card.cores.push(c);
      }
      card.state = 'refresh';
      emit(ctx, { type: 'cardRefreshed', cardId });
      return;
    }
  }
  // BS10 นาเดชิโกะ: ถูกทำลาย/สูญสลายโดยเอฟเฟกต์ของคู่แข่ง → กลับขึ้นมือ · การ์ดที่เขียนแค่ "ถูกทำลาย" (วิแอร์เจ แอกซ์มอธ เวียร์จ) ไม่ทำงานตอนสูญสลาย (กติกา 10 · ผู้เล่นรายงาน 86.5.4)
  const repl = findReplacement(ctx, cardId, true, false, undefined, true);
  const afterReturn = repl?.ab.toHand && repl.ab.afterDestroy ? { id: repl.id, source: repl.ab.source, ask: !!repl.ab.ask } : undefined;
  if (repl?.ab.toHand && !repl.ab.ask && !repl.ab.afterDestroy) {
    emitStatic(ctx, { cardId: repl.id, source: repl.ab.source });
    leaveField(ctx, cardId, 'hand');
    emit(ctx, { type: 'bounced', player: owner, cardId });
    return;
  }
  depleteToTrash(ctx, cardId, level);
  emit(ctx, { type: 'depleted', cardId });
  // "เมื่อถูกทำลาย/สูญสลาย…กลับขึ้นมือ" (นาเดชิโกะ): สูญสลายจริงแล้วนำจากแทรชขึ้นมือ
  if (afterReturn) enqueue(ctx, afterDestroyReturn(ctx, cardId, afterReturn));
  // BS12 มิสึรุกิ: สูญสลายโดยเอฟเฟกต์ของเบิร์สที่นับอยู่
  const bk = ctx.s.burstKills;
  if (bk && item.sourceId === bk.burstId && owner !== bk.controller) bk.count++;
  braveKillLife(ctx, cardId);
  if (hadSoul) item.depletedSoul = true;
  item.depleted = true;
  item.depletedIds = [...(item.depletedIds ?? []), cardId];
  // กติกา 10: สูญสลายไม่ใช่การถูกทำลาย → เปิดได้เฉพาะเบิร์สที่เขียน "ถูกทำลาย/สูญสลาย"
  // การ์ดที่สูญสลาย = ต้นเหตุของเบิร์ส (อินุวัชเชอร์ "อัญเชิญการ์ดที่สูญสลาย/ถูกทำลาย" · ผู้เล่นรายงาน 86.11.4)
  pendBurst(ctx, owner, 'afterAllyDepletedByOpponent', cardId, ctx.db.get(ctx.s.cards[cardId]!.cardNo).type === 'ultimate');
  queueRightAfterCurrent(ctx, () => queueTriggers(ctx, cardId, 'depletedByOpponent', newBatch(ctx), { level, soulSnapshot: hadSoul }));
  // BS16 มูนโบว์ ดรากูน: สูญสลายโดยเอฟเฟกต์ของสปิริต/อัลติเมท
  {
    const src = ctx.s.cards[item.sourceId] ? (braveHostOf(ctx.s, item.sourceId) ?? item.sourceId) : undefined;
    if (src && ['spirit', 'ultimate', 'brave'].includes(ctx.db.get(ctx.s.cards[src]!.cardNo).type))
      queueRightAfterCurrent(ctx, () => queueTriggers(ctx, cardId, 'destroyedBySpiritEffect', newBatch(ctx), { level, soulSnapshot: hadSoul }));
  }
  // BS11 โททอลซอง / โลกสีเงิน: "เมื่อสปิริตของเราถูกทำลาย/สูญสลายโดย(เอฟเฟกต์ของ)คู่แข่ง"
  const allyBatch = lossBatch(ctx);
  queueRightAfterCurrent(ctx, () => {
    const batch = allyBatch;
    for (const id of [...ctx.s.players[owner].field])
      queueTriggers(ctx, id, 'allyDepletedByOpponent', batch, { subject: cardId, subjectSoul: hadSoul, subjectByOpponent: true, subjectByOpponentEffect: true });
    // นับการ์ดที่สูญสลายเองด้วย (เหมือน allyDestroyed · เจ้าของโปรเจกต์กำหนด 86.3.1)
    if (isSpiritLike(ctx.db.get(ctx.s.cards[cardId]!.cardNo))) queueTriggers(ctx, cardId, 'allyDepletedByOpponent', batch, { subject: cardId, subjectSoul: hadSoul, subjectByOpponent: true, subjectByOpponentEffect: true, level, soulSnapshot: hadSoul, selfSubject: true });
  });
  // BS10 บิรันบะ: "เมื่อสปิริต/อัลติเมทของคู่แข่งสูญสลาย"
  queueRightAfterCurrent(ctx, () => {
    const batch = newBatch(ctx);
    // subjectByEffect: สูญสลายโดยเอฟเฟกต์ของผู้เล่นนี้ (BS24 เบรฟพิออซ) · สูญสลายเอง (จ่ายคอร์ ฯลฯ) ส่งจาก checkDepletion ไม่มีธงนี้
    // BS29 รูอินอีล: การ์ดในมือ (trigger zone 'hand') ก็ทำงานได้
    for (const id of [...ctx.s.players[opponentOf(owner)].field, ...teamHand(ctx.s, opponentOf(owner))]) queueTriggers(ctx, id, 'oppDepleted', batch, { subject: cardId, subjectByEffect: true, underCount, causeId: item.sourceId, subjectByAccel: !!item.accel });
  });
}

/** การ์ดถูกอัญเชิญ: "เมื่อสปิริตนี้ถูกอัญเชิญ" + "เมื่อสปิริตเรา...ถูกอัญเชิญ" ของการ์ดบนสนามของเจ้าของ */
/**
 * เบิร์ส "หลังจากคู่แข่งอัญเชิญสปิริต/เบรฟด้วยเอฟเฟกต์" (โกโดลฟิน · ผู้เล่นรายงาน 86.13.1: เดิมเปิดได้ตอนอัญเชิญปกติที่มีเอฟเฟกต์ "เมื่อถูกอัญเชิญ")
 * ต้นเหตุ = ทุกใบที่เอฟเฟกต์เดียวกันอัญเชิญ · ตัวที่ใบเหล่านั้นอัญเชิญต่อ (Mealtiply) ไม่นับ (Q&A ทางการ Q6224) · อัลติเมทไม่นับ
 */
function pendSummonedByEffect(ctx: Ctx, cardId: string, bySource: string): void {
  // เน็กซัสที่เบิร์ส/เอฟเฟกต์วางลงสนาม (ปราสาทมังกรใหญ่-ฮนมารุ) = การวาง ไม่ใช่การอัญเชิญ (ผู้เล่นรายงาน 86.15.0: โกโดลฟินเปิดเบิร์สมาทำลายเน็กซัสได้)
  if (!['spirit', 'brave'].includes(ctx.db.get(ctx.s.cards[cardId]!.cardNo).type)) return;
  const player = opponentOf(ctx.s.cards[cardId]!.owner);
  const on = 'afterOpponentSummonedByEffect';
  const find = () => ctx.s.pendingBursts.find((b) => b.player === player && b.on === on);
  const had = find();
  if (had && had.bySource !== bySource) return;
  pendBurst(ctx, player, on, cardId);
  if (!had) find()!.bySource = bySource;
}

export function queueSummonTriggers(
  ctx: Ctx,
  cardId: string,
  batch: number = newBatch(ctx),
  opts: {
    /** อัญเชิญจากมือตามปกติแต่ไม่ได้จ่ายคอสต์ของการ์ดใบนั้น (BS23 อัฟรีเอล: ส่งคอร์ลงแทรชแทน · Q4611) */
    unpaid?: boolean;
    paidWithSoul?: boolean;
    fromTrash?: boolean;
    from?: string;
    /** เลเวลที่ใช้ตรวจ trigger (Brave ที่อัญเชิญมารวมร่างทันทีไม่มี Core) */
    level?: number;
    /** BS07: อัญเชิญโดย On Stage / โดยเอฟเฟกต์ของการ์ดนี้ */
    byOnStage?: boolean;
    byFriend?: boolean;
    fromOutside?: boolean;
    bySource?: string;
    bySummonBolt?: boolean;
    /** BS12 ทรูธ-อีเด็น */
    noSummonTrigger?: boolean;
    /** BS27: จ่ายคอสต์เดิมของการ์ด (paidOriginalCost) */
    paidOriginal?: boolean;
  } = {},
): void {
  const owner = ctx.s.cards[cardId]!.owner;
  // ลงสนามมาโดนผล "Lv คอสต์ +N" ของคู่แข่ง (ต้องวางคอร์เพิ่ม): เรืองแสงการ์ดต้นเหตุตอนการ์ดลงสนาม (เบรฟที่รวมร่างไม่มีเลเวลจากคอร์)
  if (!braveHostOf(ctx.s, cardId)) emitStatic(ctx, levelBoostSources(ctx.s, ctx.db, cardId));
  const level = opts.level ?? cardLevel(ctx.s, ctx.db, cardId);
  if (level > 0)
    queueTriggers(ctx, cardId, 'summon', batch, {
      paidWithSoul: !!opts.paidWithSoul,
      ...(opts.from ? { summonFrom: opts.from } : {}),
      ...(opts.level !== undefined ? { level: opts.level } : {}),
      ...(opts.byOnStage ? { byOnStage: true } : {}),
      ...(opts.byFriend ? { byFriend: true } : {}),
      ...(opts.fromOutside ? { fromOutside: true } : {}),
      ...(opts.bySummonBolt ? { bySummonBolt: true } : {}),
      ...(opts.bySource ? { bySource: opts.bySource } : {}),
      ...(opts.noSummonTrigger ? { noSummonTrigger: true } : {}),
      ...(opts.paidOriginal ? { paidOriginal: true } : {}),
    });
  // การอัญเชิญการ์ดเบรฟ = อัญเชิญเบรฟ ไม่ใช่สปิริต ทั้งรวมร่างทันทีและลงในรูปแบบสปิริต
  // (ルールマニュアル エターナル「ブレイヴ」:「ブレイヴカードをスピリット状態で召喚しても、スピリットの召喚とは扱われません。」
  //  ผู้เล่นรายงาน 86.9.1: ฟีนิกซ์-แคนนอน (REVIVAL) ลงเดี่ยวแล้วแท่นบูชาแห่งดวงดาวทำงาน · เดิมนับเฉพาะเบรฟที่รวมร่างทันที)
  // → ไม่ปลุก "เมื่อสปิริตของเรา...ถูกอัญเชิญ" (ส่วน "เมื่อเบรฟนี้ถูกอัญเชิญ" ของตัวเองยังทำงานตามข้างบน)
  //   แต่ "เมื่อเบรฟ…ของเราถูกอัญเชิญ" ทำงาน (subjectBraved: กรองใน queueTriggers)
  const braved = !!braveHostOf(ctx.s, cardId) || ctx.db.get(ctx.s.cards[cardId]!.cardNo).type === 'brave';
  if (opts.bySource) pendSummonedByEffect(ctx, cardId, opts.bySource);
  // BS11 ดอน นุระริเฮียน: การ์ดในมือทำงานเมื่อสปิริตของเราถูกอัญเชิญโดยเอฟเฟกต์ (การ์ดที่เพิ่งอัญเชิญเองไม่นับ)
  for (const id of [...ctx.s.players[owner].field, ...teamTrash(ctx.s, owner), ...teamHand(ctx.s, owner)])
    queueTriggers(ctx, id, 'allySummoned', batch, {
      subject: cardId,
      subjectPaidSoul: !!opts.paidWithSoul,
      subjectFromTrash: !!opts.fromTrash,
      subjectFromHand: opts.from === 'hand',
      byOnStage: !!opts.byOnStage,
      bySummonBolt: !!opts.bySummonBolt,
      subjectByEffect: !!opts.bySource,
      // BS29 เจมิไนซ์ REVIVAL: "ถูกอัญเชิญโดยจ่ายคอสต์" (อัญเชิญปกติ / เอฟเฟกต์ที่ให้จ่ายคอสต์)
      subjectPaid: !opts.unpaid && (!opts.bySource || !!opts.paidOriginal),
      ...(braved ? { subjectBraved: true } : {}),
    });
  if (braved) return;
  // BS26 หุบเขาใหญ่ไกน่าร็อค: "เมื่ออัลติเมทของคู่แข่งถูกอัญเชิญ"
  for (const id of [...ctx.s.players[opponentOf(owner)].field]) queueTriggers(ctx, id, 'oppSummoned', batch, { subject: cardId });
}

/** เลเวลที่ใช้ตรวจ trigger อัญเชิญของเบรฟที่ลงไปรวมร่างทันที (ไม่มี Core): เลเวลต่ำสุดของการ์ด (แบบเดียวกับอัญเชิญเบรฟจากมือ) */
function braveSummonLevel(ctx: Ctx, cardId: string): number {
  const lowest = Math.min(...ctx.db.get(ctx.s.cards[cardId]!.cardNo).levels.map((l) => l.level));
  return Number.isFinite(lowest) ? lowest : 1;
}

/** นำสปิริต/เบรฟกลับไปใต้สุดเด็คเจ้าของ (เบรฟที่รวมร่างอยู่: แยกออกจากร่างต้นแล้วไปใต้เด็ค) */
function returnToDeckBottomAny(ctx: Ctx, id: string): void {
  const { s } = ctx;
  const owner = s.cards[id]!.owner;
  const host = braveHostOf(s, id);
  if (host) {
    removeFrom(s.cards[host]!.braves, id);
    s.players[owner].deck.push(id);
    emit(ctx, { type: 'returnedToDeck', player: owner, cardId: id, where: 'bottom' });
    return;
  }
  if (!PLAYERS.some((p) => s.players[p].field.includes(id))) return;
  returnCard(ctx, id, 'deckBottom');
}

/** ผู้เล่นเสียไลฟ์: trigger "เมื่อเราเสียไลฟ์" ของการ์ดบนสนามของผู้เล่นนั้น */
/**
 * bySource = การ์ดต้นเหตุ (ผู้โจมตี / การ์ดที่เอฟเฟกต์ทำงาน) → subject ของ trigger lifeLost (SD22 ต้นไม้ใหญ่ฯ: "โดยสปิริต/อัลติเมทของคู่แข่ง")
 * byAttack = ไลฟ์ลดด้วย "การโจมตี" จริง: ไม่ถูกป้องกัน → ลดตามจำนวนเจ็มในจังหวะตัดสินผล เท่านั้น (Q&A ทางการ Q189:
 *   「アタックによって相手のライフを減らしたとき」は…ブロックしなかったとき、バトル解決時にシンボル分の「ライフを減らしたとき」に発揮します。効果でライフを減らしたときには発揮しません。)
 *   ผลอื่นระหว่างการต่อสู้ (ทำลายผู้ป้องกัน → ไลฟ์ลด / ชนะการเทียบ BP → ไลฟ์ลด / ถูกป้องกัน → ไลฟ์ลด) = ไลฟ์ลดด้วยเอฟเฟกต์
 */
/** BS19 ชิงช้าสวรรค์ปีกนภา: สปิริตของ victimOwner กลายเป็น BP0 เป็นครั้งแรกของเทิร์น → ปลุกการ์ดของอีกฝ่าย */
function queueFirstBpZero(ctx: Ctx, victimOwner: PlayerId, cardId: string): void {
  queueRightAfterCurrent(ctx, () => {
    const batch = newBatch(ctx);
    for (const id of [...ctx.s.players[opponentOf(victimOwner)].field]) queueTriggers(ctx, id, 'oppFirstBpZero', batch, { subject: cardId });
  });
}

/** BS19: เมจิคบนฟิลด์ของ player ที่อยู่ "จนกว่า…" เหตุการณ์นี้ → เข้าคิวให้หมดผล (ลงแทรช) */
function queueFieldMagicExpire(ctx: Ctx, player: PlayerId, until: 'allyDestroyedByOppEffect' | 'lifeLostByOppAttack', batch: number, victim?: string): void {
  for (const z of allZones(ctx.s, player)) {
    for (const id of z.fieldMagics ?? []) {
      const ab = ctx.db.get(ctx.s.cards[id]!.cardNo).abilities.find((a) => a.kind === 'fieldMagic');
      if (ab?.kind !== 'fieldMagic' || ab.until !== until) continue;
      enqueue(ctx, { controller: player, sourceId: id, source: ab.source, steps: [{ do: 'fieldMagicExpire', ...(victim ? { victim } : {}) }], paidWithSoul: false, trashWhenDone: false, batch });
    }
  }
}

export function queueLifeLostTriggers(ctx: Ctx, player: PlayerId, amount = 1, bySource?: string, byAttack = false): void {
  if (ctx.s.winner) return;
  // นับตามที่ไลฟ์ลดจริง (เพดานความเสียหายอาจตัดเหลือน้อยกว่าที่สั่ง หรือไม่ลดเลย = ไม่มี trigger)
  if (ctx.lastLifeLost?.player === player) amount = ctx.lastLifeLost.amount;
  if (amount <= 0) return;
  // เอฟเฟกต์ของคู่แข่งกำลังทำงานอยู่ / ผลระหว่างการต่อสู้ที่ไม่ใช่ความเสียหายตามเจ็ม = ไลฟ์ลดเพราะเอฟเฟกต์ (ไม่ใช่การโจมตี · Q189)
  const cur = ctx.s.queue[0];
  const byEffect = !byAttack && ((!!cur?.started && cur.controller !== player) || (!!bySource && ctx.s.cards[bySource]?.owner !== player));
  const subject = bySource ?? (byEffect && cur ? cur.sourceId : undefined);
  // "ไลฟ์ของเราลดโดยคู่แข่ง" (SD26 เรือธงใหญ่ ดรากนิค): การโจมตีของสปิริตคู่แข่ง / เอฟเฟกต์ของคู่แข่ง (เดิมไม่ส่งค่านี้ = ไม่เคยทำงาน · รายงานผู้เล่น)
  const byOpponent = bySource ? ctx.s.cards[bySource]?.owner !== player : byEffect;
  queueRightAfterCurrent(ctx, () => {
    const batch = newBatch(ctx);
    const before = ctx.s.queue.length;
    // BS19 เอเมอรัลด์ฟิลด์ ฯลฯ: ไลฟ์เราลดด้วยการโจมตีของสปิริตคู่แข่ง = เมจิคบนฟิลด์หมดผล
    if (byAttack && bySource && ctx.s.cards[bySource] && ctx.db.get(ctx.s.cards[bySource]!.cardNo).type !== 'ultimate') queueFieldMagicExpire(ctx, player, 'lifeLostByOppAttack', batch);
    for (const id of [...ctx.s.players[player].field])
      queueTriggers(ctx, id, 'lifeLost', batch, { lifeLost: amount, subjectByOpponent: byOpponent, ...(subject && ctx.s.cards[subject] ? { subject } : {}) });
    // BS17 เหมืองแร่หายาก: ไลฟ์ของคู่แข่งลดลง
    // SD35 เฟลมมิชเบส: "การโจมตีของสปิริต...ทำให้ไลฟ์ของคู่แข่งลดลง" = subject คือผู้โจมตี (ไลฟ์ลดเพราะเอฟเฟกต์ = ไม่มี subject)
    const attacker = byAttack && bySource && ctx.s.cards[bySource] ? { subject: bySource } : {};
    for (const id of [...ctx.s.players[opponentOf(player)].field]) queueTriggers(ctx, id, 'oppLifeLost', batch, { lifeLost: amount, ...attacker });
    if (byEffect) for (const q of ctx.s.queue.slice(before)) q.lifeLostByEffect = true;
  });
}

/** ผู้เล่นใช้การ์ดเมจิค: trigger "เมื่อเราใช้งานการ์ดเมจิค" (เข้าคิวหลังเอฟเฟกต์ของเมจิค = ทำงานหลังจากนั้น) */
export function queueMagicUsedTriggers(ctx: Ctx, player: PlayerId, magicId?: string, fromHand = true, paidWithSoul = false, paid = false): void {
  const batch = newBatch(ctx);
  // BS10 คิวบิฟ็อกซ์: การ์ดในมือทำงานได้ด้วย
  for (const id of [...ctx.s.players[player].field, ...teamHand(ctx.s, player)])
    queueTriggers(ctx, id, 'allyMagicUsed', batch, magicId ? { subject: magicId, subjectFromHand: fromHand, subjectPaidSoul: paidWithSoul, subjectPaid: paid } : {});
  // SJ13 ฟอร์โมซา-101: "เมื่อคู่แข่งใช้การ์ดเมจิค…หลังเอฟเฟกต์นั้นทำงาน"
  if (magicId) for (const id of [...ctx.s.players[opponentOf(player)].field]) queueTriggers(ctx, id, 'oppMagicUsed', batch, { subject: magicId });
}

/** id ของกลุ่มเอฟเฟกต์ที่เกิดพร้อมกัน (ตำแหน่งใน log ตอนนี้: deterministic) */
export function newBatch(ctx: Ctx): number {
  return ctx.s.log.length;
}

/**
 * batch ร่วมของ trigger "เมื่อสปิริตของเราถูกทำลาย/สูญสลาย" (allyDestroyed / allyDepletedByOpponent):
 * ถูกทำลาย/สูญสลายพร้อมกันในเอฟเฟกต์เดียว (หรือการต่อสู้/action เดียวนอกเอฟเฟกต์) = batch เดียวกัน → trigger ที่ oncePerBatch ทำงานครั้งเดียว
 * (กฎทางการ Q22359: 「1度に2体以上破壊されても「破壊されたとき」は1回と数えます」 · เจ้าของโปรเจกต์สั่ง 86.9.2 · ผู้เล่นรายงาน No.16 ริชเมาน์เทน)
 */
function lossBatch(ctx: Ctx): number {
  // ตัวก่อนหน้าในชุดเดียวกันอาจแทรกคำถาม "คงอยู่" ไว้หน้าคิวแล้ว (ยังไม่เริ่ม) → ข้ามไปหาเอฟเฟกต์ที่กำลังทำลาย
  const head = ctx.s.queue.find((q) => !q.saveOnce || q.started);
  const parent = head?.started ? head : undefined;
  return parent ? (parent.destroyBatch ??= newBatch(ctx)) : (ctx.destroyBatch ??= newBatch(ctx));
}

/** [True-Rage]/[Consecutive Blade] ทำงาน → trigger "blockKeyword" ของการ์ดบนสนามของผู้ควบคุม */
function blockKeywordActivated(ctx: Ctx, player: PlayerId): void {
  const batch = newBatch(ctx);
  for (const id of [...ctx.s.players[player].field]) queueTriggers(ctx, id, 'blockKeyword', batch);
}

/**
 * เงื่อนไข Burst ที่จดไว้ (pendingBursts): ถ้า Burst ที่เซ็ทอยู่ของผู้เล่นมีเงื่อนไขตรง ให้ถามว่าจะเปิดหรือไม่
 * ฝ่ายที่ไม่ใช่ผู้เล่นเทิร์นถูกถามก่อน คืน true ถ้ามีการถามเข้าคิว
 */
/** BSC05: เบิร์สที่ระบุต้นเหตุ ("หลังจากสปิริตเผ่า [ดีว่า] ของเรา…") = มีการ์ดต้นเหตุที่ตรงตัวกรอง */
function burstSubjectFits(ctx: Ctx, p: GameState['pendingBursts'][number], f: CardFilter): boolean {
  const ids = p.subjects ?? (p.subjectId ? [p.subjectId] : []);
  return ids.some((id) => !!ctx.s.cards[id] && matchesFilter(ctx.s, ctx.db, id, f));
}

/** เบิร์ส "หลังจาก [เมื่อ…นี้ถูกอัญเชิญ] ของคู่แข่งทำงาน": การ์ดต้นเหตุที่เป็นชนิดตามข้อความเบิร์ส (ชนิดบนการ์ด: เบรฟที่ลงเดี่ยว = เบรฟ) */
function summonBurstSubject(ctx: Ctx, p: GameState['pendingBursts'][number], types: string[] = ['spirit', 'brave']): string | undefined {
  return (p.subjects ?? (p.subjectId ? [p.subjectId] : [])).find((id) => !!ctx.s.cards[id] && types.includes(ctx.db.get(ctx.s.cards[id]!.cardNo).type));
}

function flushBursts(ctx: Ctx): boolean {
  const { s } = ctx;
  const pending = s.pendingBursts;
  if (pending.length === 0) return false;
  s.pendingBursts = [];
  if (s.winner) return false;
  let queued = false;
  // Burst ของทั้งสองฝ่ายที่เงื่อนไขเกิดพร้อมกัน (กติกาเอเทอร์นัล Ver.17.0 ข้อ 6 「バーストの発動を宣言するタイミング」):
  // ประกาศได้เฉพาะตอนเงื่อนไขเกิด · ฝ่ายที่ไม่ใช่เจ้าของเทิร์นประกาศก่อน → เจ้าของเทิร์น → ทำตามลำดับที่ประกาศ (เจ้าของเทิร์นเลือกลำดับไม่ได้)
  // = แยกเป็นคำถาม "ประกาศ" ของทั้งสองฝ่ายก่อน แล้วค่อยทำ (ดูท้ายฟังก์ชัน) · ฝ่ายเดียว / 2VS2 = แบบเดิม (ถามแล้วทำทันที)
  const batch = newBatch(ctx);
  const made: QueuedEffect[] = [];
  // 2VS2: เบิร์สของทั้งสองคนในทีมเปิดได้เมื่อเงื่อนไขเกิดกับทีม (กติกา 15 ข้อ 5)
  for (const player of [opponentOf(s.turnPlayer), s.turnPlayer]) for (const seat of seatsOf(s, player)) asSeat(s, player, seat, () => {
    const events = pending.filter((p) => p.player === player).map((p) => p.on);
    if (events.length === 0) return;
    const burstOf = (cardNo: string) => {
      // เงื่อนไขเบิร์สเพิ่มเติม (อากุนิอัส / BS29 ป้อมปราการ: เฉพาะเบิร์สสีที่ระบุ)
      const extra = extraBurstEvents(s, ctx.db, player, ctx.db.get(cardNo));
      const anyExtra = events.some((e) => extra.includes(e));
      return ctx.db.get(cardNo).abilities.find((x) => {
        if (x.kind !== 'burst') return false;
        // อัลติเมทไม่ใช่สปิริต: "หลังจากสปิริต..." ต้องมีสปิริตที่ไม่ใช่อัลติเมทเป็นต้นเหตุ
        const evs = x.on === 'afterOpponentSummonEffect'
          ? pending.filter((p) => p.player === player && (p.on !== x.on || !!summonBurstSubject(ctx, p, x.summonedTypes))).map((p) => p.on)
          : x.subjectUltimatesOnly
          ? pending.filter((p) => p.player === player && !!p.ultimateSubjectId).map((p) => p.on)
          : x.subjectFilter
            ? pending.filter((p) => p.player === player && burstSubjectFits(ctx, p, x.subjectFilter!)).map((p) => p.on)
          : x.subjectSpiritsOnly
            ? pending.filter((p) => p.player === player && !p.ultimateOnly).map((p) => p.on)
            : events;
        return evs.includes(x.on) || (!!x.alsoDepleted && evs.includes('afterAllyDepletedByOpponent')) || anyExtra;
      });
    };
    // BS28 U Hand: การ์ดสีที่ระบุในมือที่เข้าเงื่อนไขเบิร์ส (เทิร์นละ 1 ครั้ง · ไม่รับผล "สั่งใช้เบิร์สไม่ได้")
    const uHandColors = (s.usedOncePerTurn ?? []).includes(`${player}:uhand`) ? [] : uHandColorsOf(s, ctx.db, player);
    const handBursts = uHandColors.length === 0 || handUseBanned(s, ctx.db, player, true) ? [] : handCards(s, player).flatMap((id) => {
      const def = ctx.db.get(s.cards[id]!.cardNo);
      if (!def.colors.some((c) => uHandColors.includes(c))) return [];
      const hb = burstOf(def.cardNo);
      return hb && hb.kind === 'burst' ? [{ id, ab: hb }] : [];
    });
    let burstId = s.players[player].burst;
    if (burstId && burstBlocked(s, ctx.db, player, ctx.db.get(s.cards[burstId]!.cardNo))) {
      emitStatic(ctx, cardBanSource(s, ctx.db, player, ctx.db.get(s.cards[burstId]!.cardNo)));
      burstId = null;
    }
    const setAb = burstId ? burstOf(s.cards[burstId]!.cardNo) : undefined;
    if ((!setAb || setAb.kind !== 'burst') && handBursts.length === 0) return;
    const ab = setAb && setAb.kind === 'burst' ? setAb : handBursts[0]!.ab;
    if (ab.kind !== 'burst') return;
    const pend = pending.find((p) => p.player === player && (p.on === ab.on || (ab.alsoDepleted && p.on === 'afterAllyDepletedByOpponent')));
    const subjectId = ab.on === 'afterOpponentSummonEffect' && pend?.on === ab.on ? summonBurstSubject(ctx, pend, ab.summonedTypes) : ab.subjectUltimatesOnly ? pend?.ultimateSubjectId : ab.subjectFilter && pend ? (pend.subjects ?? []).find((id) => !!s.cards[id] && matchesFilter(s, ctx.db, id, ab.subjectFilter!)) : pend?.subjectId;
    const handInc = ab.on === 'afterOpponentHandIncreased' ? pending.find((p) => p.player === player && p.on === ab.on)?.count : undefined;
    // 2VS2: มือเพิ่มขึ้นคนเดียว = เอฟเฟกต์เบิร์สนับ/ลงผลกับมือของคนนั้น (แบบเดียวกับ trigger oppHandIncreased)
    const handSeats = ab.on === 'afterOpponentHandIncreased' ? pending.find((p) => p.player === player && p.on === ab.on)?.handSeats : undefined;
    // BS09 จินเบร์: ต้องจ่ายคอสต์เพิ่มเพื่อสั่งใช้เบิร์ส (คอร์ไม่พอ = เปิดไม่ได้)
    const magicTax = magicBurstTax(s, ctx.db, player).amount;
    // BS27 บาบิเรเซอร์: สั่งใช้เบิร์สได้เมื่อจ่ายคอสต์ของการ์ดนั้น (บวกกับคอสต์เพิ่มของจินเบร์)
    const costReq = burstCostRequiredSources(s, ctx.db, player);
    const taxOf = (cardId: string) => magicTax + (costReq.length > 0 ? payableCost(s, ctx.db, player, ctx.db.get(s.cards[cardId]!.cardNo)) : 0);
    const tax = Math.min(...[...(burstId ? [taxOf(burstId)] : []), ...handBursts.map((h) => taxOf(h.id))]);
    if (tax > 0 && usableCores(ctx, player).length < tax) return;
    const withTax = (label: string, open: Step[], cardId: string) => {
      const t = taxOf(cardId);
      if (t > 0 && usableCores(ctx, player).length < t) return null;
      return t > 0
        ? { label: `${label} (จ่ายคอสต์${costReq.length > 0 ? '' : 'เพิ่ม'} ${t})`, steps: [{ do: 'payBurstTax' as const, cost: t, then: open, ...(costReq.length > 0 ? { label: `จ่ายคอสต์ ${t} เพื่อสั่งใช้เบิร์ส (ไม่จ่าย = ไม่เปิด)` } : {}) }] }
        : { label, steps: open };
    };
    // มี U Hand ให้เลือกด้วย: ป้ายบอกที่มาของแต่ละใบ (เบิร์สที่เซ็ท / การ์ดในมือ) · ไม่มี = ป้ายเดิม "เปิด Burst"
    const uh = handBursts.length > 0;
    const options = [
      ...(setAb && setAb.kind === 'burst' ? [withTax(uh ? `Burst ที่เซ็ทไว้: ${ctx.db.get(s.cards[burstId!]!.cardNo).name}` : 'เปิด Burst', [{ do: 'openBurst' }, ...setAb.steps], burstId!)].filter((o) => !!o) : []),
      ...handBursts.map((h) => withTax(`U Hand (จากมือ): ${ctx.db.get(s.cards[h.id]!.cardNo).name}`, [{ do: 'openHandBurst' as const, cardId: h.id, steps: h.ab.kind === 'burst' ? h.ab.steps : [] }], h.id)).filter((o) => !!o),
      { label: uh ? 'ไม่สั่งใช้เบิร์ส' : 'ไม่เปิด', steps: [] as Step[] },
    ];
    const lifeAs = burstId ? burstLifeAs(s, ctx.db, player, ctx.db.get(s.cards[burstId]!.cardNo)) : undefined;
    made.push({
      ...(subjectId ? { subjectId } : {}),
      ...(ab.on === 'afterOpponentSummonedByEffect' && pend?.subjects ? { subjectIds: [...pend.subjects] } : {}),
      ...(handInc ? { handIncrease: handInc } : {}),
      ...(handSeats?.length === 1 ? { handSeat: handSeats[0]! } : {}),
      ...(lifeAs !== undefined ? { lifeAs } : {}),
      controller: player,
      ...(seat ? { seat } : {}),
      sourceId: burstId ?? handBursts[0]!.id,
      steps: [
        {
          do: 'chooseOne',
          options,
          ...(uh ? { prompt: 'เงื่อนไขเบิร์สเกิดขึ้น: สั่งใช้ได้ 1 ใบ' } : {}),
        },
      ],
      paidWithSoul: false,
      trashWhenDone: false,
      announce: false,
      batch,
    });
    queued = true;
  });
  if (s.mode !== '2v2' && made.length === 2 && made[0]!.controller !== made[1]!.controller) {
    // made เรียง [ฝ่ายที่ไม่ใช่เจ้าของเทิร์น, เจ้าของเทิร์น] อยู่แล้ว: ประกาศ 2 คำถาม → ทำ 2 อัน
    const declares = made.map((it): QueuedEffect => {
      const ask = it.steps[0] as Extract<Step, { do: 'chooseOne' }>;
      return {
        controller: it.controller,
        sourceId: it.sourceId,
        steps: [{ ...ask, options: ask.options.map((o) => ({ ...o, steps: o.steps.length > 0 ? [{ do: 'declareBurst' as const, steps: o.steps }] : [] })) }],
        paidWithSoul: false,
        trashWhenDone: false,
        announce: false,
      };
    });
    // ไม่ใส่ batch = ไม่เข้ากลุ่มเรียงลำดับของ drainQueue (เจ้าของเทิร์นเลือกลำดับไม่ได้)
    const resolves = made.map((it): QueuedEffect => {
      const { batch: _b, ...rest } = it;
      return { ...rest, steps: [{ do: 'resolveDeclaredBurst' }] };
    });
    for (const it of [...declares, ...resolves]) enqueue(ctx, it);
  } else for (const it of made) enqueue(ctx, it);
  return queued;
}

export function enqueue(ctx: Ctx, item: QueuedEffect): void {
  // คัดลอกลำดับ step เสมอ: runQueue ใช้ shift() กับ item.steps · ถ้าเป็น array ในสคริปต์การ์ด (db ใช้ร่วมกันทั้งหน้า) จะถูกกินจนหมด
  // (ผู้เล่นแจ้ง 86.8.5–86.8.6 หลายราย: มิสทรัล-บิท [Quick Seal] ไม่ถาม Seal หลังเคยใช้ไปแล้วครั้งหนึ่งในหน้าเว็บเดียวกัน · steps: quick.then)
  item.steps = [...item.steps];
  ctx.s.queue.push(item);
}

/** เอฟเฟกต์สองอันที่ผลเหมือนกันทุกอย่าง (ใช้ตัดสินว่าต้องถามลำดับไหม) */
export function effectKey(
  q: { sourceId: string; source?: number | null; subjectId?: string; fromAttack?: boolean; soulSnapshot?: boolean; paidWithSoul?: boolean; steps?: Step[]; grantedHost?: string; controller?: PlayerId },
  s?: GameState,
): string {
  // การ์ดชื่อเดียวกันคนละใบ (บรรทัดเดียวกัน ต้นเหตุเดียวกัน) ที่ขั้นตอนไม่อ้างถึง "การ์ดนี้" เลย = ผลเหมือนกันทุกอย่าง → ใช้รหัสการ์ดแทน id
  // (เช่น ซาจิต 2 ใบที่ให้สปิริตที่โจมตีเลือกโจมตีไปที่สปิริตคู่แข่ง) · มีคำว่า self ในขั้นตอน = อาจต่างกันตามใบ ใช้ id ตามเดิม
  const card = s?.cards[q.sourceId];
  const generic = !!card && !!q.steps && !q.grantedHost && !/self/i.test(JSON.stringify(q.steps));
  return [generic ? `#${card!.cardNo}@${q.controller ?? "-"}:${card!.seat ?? 0}` : q.sourceId, q.source ?? '-', q.subjectId ?? '-', q.fromAttack ? 1 : 0, q.soulSnapshot ?? '-', q.paidWithSoul ? 1 : 0].join('|');
}

/** เดินคิวจนหมด หรือจนต้องรอผู้เล่นเลือก */
export function runQueue(ctx: Ctx): void {
  // BS27 แจ็คโอแลนเทิร์น: "ขณะถูกอัญเชิญ" จบเมื่อเอฟเฟกต์ในคิวเริ่มทำงาน
  pauseSummoning(() => runQueueOuter(ctx));
}

function runQueueOuter(ctx: Ctx): void {
  const { s } = ctx;
  // 2VS2: เอฟเฟกต์แต่ละอันทำในฐานะที่นั่งของผู้ควบคุม (drainQueue สลับให้) จบแล้วคืนที่นั่งเดิมให้โค้ดที่เรียก
  if (s.mode === '2v2') {
    const before = { p1: activeSeat(s, 'p1'), p2: activeSeat(s, 'p2') };
    try {
      runQueueInner(ctx);
    } finally {
      useSeat(s, 'p1', before.p1);
      useSeat(s, 'p2', before.p2);
    }
    return;
  }
  runQueueInner(ctx);
}

/**
 * เลเวลของผู้โจมตีเพิ่มระหว่างเอฟเฟกต์ตอนประกาศโจมตี (คาโนปุส "ถือว่าเป็นเลเวลสูงสุด" / ย้ายคอร์ด้วยเอฟเฟกต์):
 * เอฟเฟกต์ "เมื่อโจมตี" ของการ์ดนั้นที่เพิ่งเข้าเงื่อนไขเลเวลทำงาน (ครั้งเดียวต่อเอฟเฟกต์ · ก่อน Flash timing)
 * คำตอบบันได 2015: 「アタック宣言時に発揮する効果は、Lvの増減で新たに効果が発揮する場合がございます」 · เจ้าของโปรเจกต์กำหนดให้ตรงทางการ
 * คืน true = มีเอฟเฟกต์เข้าคิวเพิ่ม · ปิดช่วงนี้เมื่อคิวว่างแล้วไม่มีอะไรเพิ่ม
 */
/**
 * Q372 (Q&A ทางการ อัปเดต 2024/10/31): เบรฟที่ถูกอัญเชิญแล้วรวมร่างระหว่างการโจมตี "เมื่อสปิริตนี้โจมตี" ที่ผลเกิดทันที (ทำลาย, จั่ว)
 * ไม่ทำงาน เพราะตอนประกาศโจมตียังไม่ได้รวมร่าง · ส่วนที่เพิ่ม BP ระหว่างการโจมตี / เกิดผลในจังหวะอื่น (แฟลช, ตัดสินผล, จบการต่อสู้) ทำงานได้
 * → step ที่นับเป็น "จังหวะอื่น/มีผลตลอดการต่อสู้": ขึ้นต้นด้วย battle + รายการนี้ · chooseOne / when ต้องเป็นแบบนี้ทั้งหมด
 */
const DEFERRED_STEPS = new Set<string>(['atBattleEnd', 'atBattleResolve', 'lifeOnBlockerDestroyed', 'buffSelf', 'symbolThisTurn']);
function deferredSteps(steps: Step[]): Step[] {
  const ok = (st: Step): boolean => {
    if (st.do === 'chooseOne') return st.options.every((o) => o.steps.every(ok));
    if (st.do === 'when') return st.steps.every(ok) && (st.else ?? []).every(ok);
    return DEFERRED_STEPS.has(st.do) || /^battle[A-Z]/.test(st.do);
  };
  return steps.filter(ok);
}

/**
 * Q372: เบรฟที่มารวมร่างกับตัวที่โจมตี/ป้องกันหลังประกาศโจมตี/ป้องกัน (Flash Quick / Catalyze / Draw Blade ฯลฯ)
 * → "[รวมร่าง] เมื่อสปิริตนี้โจมตี/ป้องกัน" ทำงานเฉพาะส่วนที่ไม่ใช่ผลทันที (deferredSteps) · ตรวจเมื่อคิวว่าง ครั้งเดียวต่อเบรฟต่อการต่อสู้
 */
function checkLateBraves(ctx: Ctx): boolean {
  const { s } = ctx;
  const b = s.battle;
  if (!b?.bravesSeen) return false;
  const before = s.queue.length;
  const parts: [string, 'attack' | 'block'][] = [[b.attackerId, 'attack'], ...b.blockers.map((x) => [x, 'block'] as [string, 'block'])];
  for (const [id, on] of parts) {
    const card = s.cards[id];
    const seen = b.bravesSeen[id];
    if (!card || !seen || !s.players[card.owner].field.includes(id)) continue;
    const late = card.braves.filter((x) => !seen.includes(x));
    if (late.length === 0) continue;
    b.bravesSeen[id] = [...seen, ...late];
    queueTriggers(ctx, id, on, newBatch(ctx), { lateBraves: late });
  }
  return s.queue.length > before;
}

/** Seal ระหว่างเอฟเฟกต์ตอนประกาศโจมตี: "เมื่อสปิริตของเรา…โจมตี" [ระหว่าง Seal] ของการ์ดเราบนสนาม (เทียมาโด / เอ็กซ์ซี้ด / วาน-อีเกิล ฯลฯ · กติกา 9-4-1-3) */
function queueSealAllyAttack(ctx: Ctx, attackerId: string): void {
  const owner = ctx.s.cards[attackerId]!.owner;
  const batch = newBatch(ctx);
  for (const id of [...ctx.s.players[owner].field]) queueTriggers(ctx, id, 'allyAttack', batch, { subject: attackerId, sealNew: true });
}

function recheckAttackLevel(ctx: Ctx, mid = false): boolean {
  const { s, db } = ctx;
  const b = s.battle;
  if (!b?.attackWindow) return false;
  // mid: ระหว่างเอฟเฟกต์ตอนประกาศโจมตี (ยังมีเอฟเฟกต์รอคิว) · เอฟเฟกต์ที่เพิ่งครบเงื่อนไขทำก่อนตัวที่รออยู่ (総合ルール 9-4-1-1)
  // (ผู้เล่นรายงาน 86.9.1: ริโวล-ทีก้า Seal แล้ว No.32 ไอส์แลนด์รูทของคู่แข่งทำงานก่อน Bombardment)
  if (mid) {
    const at = s.queue.length;
    const waiting = s.queue.splice(0, at);
    const got = recheckAttackLevel(ctx, false);
    const added = s.queue.splice(0, s.queue.length);
    s.queue.push(...added, ...waiting);
    // ไม่มีอะไรใหม่ = หน้าต่างยังเปิดอยู่ (เอฟเฟกต์ที่รอคิวอาจเปลี่ยนเลเวล/Seal ต่อ)
    if (!got) b.attackWindow = true;
    return got;
  }
  const id = b.attackerId;
  const card = s.cards[id];
  const seen = b.attackLevels ?? [];
  if (!card || !s.players[card.owner].field.includes(id)) {
    delete b.attackWindow;
    return false;
  }
  const lv = cardLevel(s, db, id);
  if (seen.includes(lv)) {
    // Seal ระหว่างเอฟเฟกต์ตอนประกาศโจมตี (ริโวล-ทีก้า: Seal แล้ว Bombardment ระหว่าง Seal ในการโจมตีเดียวกัน · แนวเดียวกับเลเวลเปลี่ยน)
    if (!b.attackSealSeen && isSealed(s, card.owner)) {
      b.attackSealSeen = true;
      const at = s.queue.length;
      queueTriggers(ctx, id, 'attack', newBatch(ctx), { sealNew: seen });
      queueSealAllyAttack(ctx, id);
      if (s.queue.length > at) return true;
    }
    delete b.attackWindow;
    return false;
  }
  const before = s.queue.length;
  queueTriggers(ctx, id, 'attack', newBatch(ctx), { levelsSeen: seen });
  if (!b.attackSealSeen && isSealed(s, card.owner)) {
    b.attackSealSeen = true;
    queueTriggers(ctx, id, 'attack', newBatch(ctx), { sealNew: seen });
    queueSealAllyAttack(ctx, id);
  }
  b.attackLevels = [...seen, lv];
  if (s.queue.length === before) {
    delete b.attackWindow;
    return false;
  }
  return true;
}

/**
 * เบรฟเกินจำนวนที่รวมร่างได้ (ความสามารถ "รวมร่างได้ N ใบ" หายไป เช่น ชายนิ่ง เพนตัน โอเวอร์เลย์ออกจากสนาม):
 * เจ้าของเลือกเบรฟที่จะแยกออก → ให้อยู่ต่อเป็นสปิริต (วางคอร์จากรีเสิร์ฟ) หรือลงแทรช
 * (กฎทางการ Q17922: 「このスピリットの持ち主が、2つあるうちどちらかのブレイヴを選んで分離させてください」 · ผู้เล่นรายงาน 86.3.1)
 */
/** SD10 ดัสต์เวิร์ล: มีเบรฟที่ผู้รวมร่างไม่มีคีย์เวิร์ดตามเงื่อนไขรวมร่างแล้ว (ย้ายคอร์จนเลเวลลด = ต้องเข้า runQueue เพื่อแยกออก) */
export function keywordBraveLost(ctx: Ctx): boolean {
  const { s, db } = ctx;
  return PLAYERS.some((p) =>
    s.players[p].field.some((host) => {
      const hc = s.cards[host]!;
      if (hc.braves.length === 0) return false;
      const hd = db.get(hc.cardNo);
      return hc.braves.some((b) => {
        const bd = db.get(s.cards[b]!.cardNo);
        return !isImagine(bd) && !!bd.braveCondition?.textIncludes && !braveFits(bd, hd, { state: s, db, hostId: host, braveId: b });
      });
    }),
  );
}

function checkExcessBraves(ctx: Ctx): void {
  const { s, db } = ctx;
  for (const p of PLAYERS) {
    // BS21 ดิสต์-ลักเซียน: เบรฟที่รวมร่างกับตัวคอสต์ไม่ถึงเงื่อนไขใหม่ถูกแยกออก (Q4315 · อิมาจินเบรฟไม่นับ)
    const minCost = oppBraveMinCostFor(s, db, p);
    if (minCost !== null) {
      for (const host of s.players[p].field) {
        const hc = s.cards[host]!;
        if (hc.braves.length === 0 || s.queue.some((q) => q.excessBraveFor === host) || fieldCost(s, db, host, true) >= minCost) continue;
        const out = hc.braves.filter((b) => !isImagine(db.get(s.cards[b]!.cardNo)));
        if (out.length === 0) continue;
        enqueue(ctx, { controller: hc.owner, sourceId: host, steps: out.map((b) => ({ do: 'separateBraveId', braveId: b }) as Step), paidWithSoul: false, trashWhenDone: false, announce: false, excessBraveFor: host });
      }
    }
    for (const host of s.players[p].field) {
      const hc = s.cards[host]!;
      if (hc.braves.length === 0 || s.queue.some((q) => q.excessBraveFor === host)) continue;
      const nb = noBravingSource(s, db, host);
      if (!nb || !db.get(s.cards[nb.cardId]!.cardNo).abilities.some((a) => a.kind === 'noBraving' && a.source === nb.source && !!a.filter)) continue;
      const out = hc.braves.filter((b) => !isImagine(db.get(s.cards[b]!.cardNo)));
      if (out.length === 0) continue;
      emitStatic(ctx, nb);
      enqueue(ctx, { controller: hc.owner, sourceId: host, steps: out.map((b) => ({ do: 'separateBraveId', braveId: b }) as Step), paidWithSoul: false, trashWhenDone: false, announce: false, excessBraveFor: host });
    }
    // SD10 ดัสต์เวิร์ล: ผู้รวมร่างไม่มีคีย์เวิร์ดตามเงื่อนไขรวมร่างแล้ว (เลเวลลด) = แยกเบรฟนั้นออก (Q21585)
    for (const host of s.players[p].field) {
      const hc = s.cards[host]!;
      if (hc.braves.length === 0 || s.queue.some((q) => q.excessBraveFor === host)) continue;
      const hd = db.get(hc.cardNo);
      const out = hc.braves.filter((b) => {
        const bd = db.get(s.cards[b]!.cardNo);
        return !isImagine(bd) && !!bd.braveCondition?.textIncludes && !braveFits(bd, hd, { state: s, db, hostId: host, braveId: b });
      });
      if (out.length === 0) continue;
      enqueue(ctx, { controller: hc.owner, sourceId: host, steps: out.map((b) => ({ do: 'separateBraveId', braveId: b }) as Step), paidWithSoul: false, trashWhenDone: false, announce: false, excessBraveFor: host });
    }
    for (const host of s.players[p].field) {
      const card = s.cards[host]!;
      if (card.braves.length < 2 || s.queue.some((q) => q.excessBraveFor === host)) continue;
      const counted = card.braves.filter((b) => braveCounts(s, db, host, b));
      if (counted.length <= braveSlotsNow(s, db, host)) continue;
      enqueue(ctx, {
        controller: card.owner,
        sourceId: host,
        steps: [{ do: 'chooseOne', prompt: `${db.get(card.cardNo).name} มีเบรฟเกินจำนวนที่รวมร่างได้ (สูงสุด ${braveSlotsNow(s, db, host)} ใบ): เลือกเบรฟที่จะแยกออก`, options: counted.map((b) => ({ label: `แยก ${db.get(s.cards[b]!.cardNo).name}`, steps: [{ do: 'separateBraveId', braveId: b } as Step] })) }],
        paidWithSoul: false,
        trashWhenDone: false,
        announce: false,
        excessBraveFor: host,
      });
    }
  }
}

/**
 * กติกา 16 ข้อ 3 (Seal): ไลฟ์ลดระหว่าง Seal = เจ้าของไลฟ์เลือกเอาโซลคอร์ออกแทนคอร์ปกติได้ (ปลด Seal)
 * ถามทันทีหลังการลดไลฟ์นั้น: ก่อนเอฟเฟกต์ที่รออยู่ (trigger "เมื่อไลฟ์ลด" / เบิร์ส) · ระหว่างเอฟเฟกต์ = ต่อจากเอฟเฟกต์นั้น
 */
function checkUnsealOffer(ctx: Ctx): void {
  const { s } = ctx;
  const offers = s.unsealOffer;
  if (!offers?.length) return;
  s.unsealOffer = undefined;
  if (s.winner) return;
  for (const o of offers) {
    const src = s.sealBy?.[o.player];
    if (!src || !s.cards[src] || !s.players[o.player].life.some((c) => s.cores[c]?.isSoul)) continue;
    const item: QueuedEffect = {
      controller: o.player,
      sourceId: src,
      steps: [
        {
          do: 'chooseOne',
          prompt: 'ไลฟ์ลดระหว่าง Seal: เลือกคอร์ไลฟ์ที่จะเอาออก',
          options: [
            { label: 'ปลด Seal: เอาโซลคอร์ออกจากไลฟ์แทนคอร์ปกติ 1 ดวง', steps: [{ do: 'unsealSwap', player: o.player, coreId: o.coreId, to: o.to }] },
            { label: 'ไม่ปลด Seal (เอาคอร์ปกติออก)', steps: [] },
          ],
        },
      ],
      paidWithSoul: false,
      trashWhenDone: false,
      announce: false,
    };
    if (s.queue[0]?.started) s.queue.splice(1, 0, item);
    else s.queue.unshift(item);
  }
}

/**
 * BS35 ดอส-ไดมอส: "เมื่อการ์ดในมือของผู้เล่นคนใดมีตั้งแต่ 4 ใบ ผู้เล่นคนนั้นทิ้งจนเหลือ 3 ใบ"
 * ตรวจทุกรอบของคิว (การ์ดนอกมือไม่นับ) · ผู้ควบคุมเอฟเฟกต์ = เจ้าของดอส-ไดมอส · คู่แข่ง = opponentDiscardTo
 */
/** มีการ์ดในมือของผู้เล่นคนใดถึงเกณฑ์ของดอส-ไดมอสอยู่ (ให้ applyAction เรียก runQueue แม้คิวว่าง) */
export function handCapPending(ctx: Ctx): boolean {
  const { s, db } = ctx;
  return staticSources(s, db, PLAYERS, 'handCapDiscard').some((src) => {
    const ab = db.get(s.cards[src.cardId]!.cardNo).abilities.find((a) => a.source === src.source);
    return ab?.kind === 'handCapDiscard' && PLAYERS.some((p) => handCards(s, p).length >= ab.threshold);
  });
}

function checkHandCap(ctx: Ctx): void {
  const { s, db } = ctx;
  for (const src of staticSources(s, db, PLAYERS, 'handCapDiscard')) {
    if (s.queue.some((q) => q.handCapFor === src.cardId)) continue;
    const ab = db.get(s.cards[src.cardId]!.cardNo).abilities.find((a) => a.source === src.source);
    if (ab?.kind !== 'handCapDiscard') continue;
    const me = s.cards[src.cardId]!.owner;
    const opp = me === 'p1' ? 'p2' : 'p1';
    const steps: Step[] = [];
    if (handCards(s, me).length >= ab.threshold) steps.push({ do: 'discardTo', keep: ab.keep });
    if (handCards(s, opp).length >= ab.threshold) steps.push({ do: 'opponentDiscardTo', keep: ab.keep });
    if (steps.length === 0) continue;
    enqueue(ctx, { controller: me, sourceId: src.cardId, source: src.source, steps, paidWithSoul: false, trashWhenDone: false, handCapFor: src.cardId });
  }
}

function runQueueInner(ctx: Ctx): void {
  const { s } = ctx;
  for (;;) {
    flushDiscards(ctx);
    checkUnsealOffer(ctx);
    drainQueue(ctx);
    checkUnsealOffer(ctx);
    checkDepletion(ctx);
    checkSoulToTrash(ctx);
    checkVoidGain(ctx);
    checkExcessBraves(ctx);
    checkHandCap(ctx);
    if (s.choice || s.winner) return;
    // Infinite Blade ถูกนำออกจากคิวโดยไม่ได้ตัดสิน (ผู้โจมตีหาย/ไร้ผล) = เสื่อมสภาพตามปกติ
    if (s.queue.length === 0 && s.battle?.exhaustHeld && releaseHeldExhaust(ctx)) continue;
    // เอฟเฟกต์ตอนประกาศโจมตีทำงานจบ: เลเวลผู้โจมตีเพิ่ม = "เมื่อโจมตี" ที่เพิ่งเข้าเงื่อนไขทำงานต่อ
    if (s.queue.length === 0 && recheckAttackLevel(ctx)) continue;
    // Q372: เบรฟที่รวมร่างทีหลังระหว่างการต่อสู้
    if (s.queue.length === 0 && checkLateBraves(ctx)) continue;
    // การ์ดที่สูญสลาย/Brave ที่ต้องเลือก หรือ Burst ที่เงื่อนไขเกิดระหว่างนี้ → ทำต่อ
    // การ์ด "กำลังสูญสลาย" จากการอัญเชิญ ลงแทรชเมื่อเอฟเฟกต์ที่เกี่ยวข้องจบหมด (ก่อนเบิร์ส)
    if (s.queue.length === 0 && flushDepleting(ctx)) continue;
    if (s.queue.length === 0 && !flushBursts(ctx)) return;
  }
}

/**
 * BS09 โทวโดว (การ์ดในมือ): "เมื่อโซลคอร์ของคู่แข่งถูกนำไปวางที่แทรชของคู่แข่ง หลังจากเอฟเฟกต์นั้นทำงาน"
 * ตรวจหลังเอฟเฟกต์/การกระทำแต่ละครั้ง: โซลคอร์เพิ่งไปอยู่ในแทรชของผู้เล่นใด → การ์ดในมือของอีกฝ่ายทำงาน
 */
export function checkSoulToTrash(ctx: Ctx): void {
  const { s } = ctx;
  for (const p of PLAYERS) {
    // 2VS2: ดูแทรชของทุกที่นั่งในฝั่ง (ไม่งั้นสลับที่นั่งแล้วค่าที่จำไว้สลับไปมา = trigger ซ้ำไม่จบ)
    const now = allZones(s, p).some((z) => z.trashCores.some((c) => s.cores[c]!.isSoul));
    const seen = s.soulInTrashSeen?.[p] ?? false;
    if (now === seen) continue;
    s.soulInTrashSeen = { ...(s.soulInTrashSeen ?? {}), [p]: now };
    if (!now) continue;
    const other = opponentOf(p);
    const batch = newBatch(ctx);
    for (const id of [...teamHand(s, other)]) queueTriggers(ctx, id, 'oppSoulToTrash', batch);
  }
}

/** BS10 บิรันบะ (การ์ดในมือ): คู่แข่งได้คอร์จากวอยด์ (โดยเอฟเฟกต์) → การ์ดในมือของอีกฝ่ายทำงาน */
function checkVoidGain(ctx: Ctx): void {
  const { s } = ctx;
  const gained = s.voidGained;
  if (!gained) return;
  // เอฟเฟกต์ที่ให้คอร์ยังไม่จบ (หยุดรอผู้เล่นเลือกกลางเอฟเฟกต์ เช่น ลูริ-โอสะ วางคอร์ทีละตัว) = รอนับรวมทั้งเอฟเฟกต์ก่อน
  // "ต่อจำนวนคอร์ที่เพิ่มขึ้น" = นับต่อเอฟเฟกต์ (ผู้เล่นแจ้ง 86.8.9: บิรันบะถอดคอร์ได้แค่ 2 แทน 4)
  if (s.choice && s.queue[0]?.started) return;
  s.voidGained = undefined;
  for (const p of PLAYERS) {
    const n = gained[p] ?? 0;
    if (n <= 0) continue;
    const batch = newBatch(ctx);
    for (const id of [...teamHand(s, opponentOf(p))]) queueTriggers(ctx, id, 'oppVoidGain', batch, { voidGain: n });
  }
}

function drainQueue(ctx: Ctx): void {
  const { s } = ctx;
  flushChoiceHands(ctx);
  while (!s.choice && !s.winner && s.queue.length > 0) {
    // คำถามคอร์ที่พักไว้ให้เบรฟของร่างต้นที่รอตัดสินใจก่อน (ask): เบรฟตัดสินใจครบแล้ว = ถามต่อ
    const deferred = s.queue[0]?.deferredChoice;
    if (deferred) {
      delete s.queue[0]!.deferredChoice;
      s.choice = deferred;
      continue;
    }
    // การ์ดที่รอ: เอฟเฟกต์ที่ทำให้รอ + trigger ที่เกิดจากมันจบแล้ว = ย้ายจริง ก่อนเอฟเฟกต์อื่นที่รอคิวอยู่
    if (flushDueWaiting(ctx)) continue;
    // เอฟเฟกต์จากบนมือ/ในแทรชที่ยังไม่เริ่ม แต่การ์ดย้ายออกไปแล้ว (เช่น อัญเชิญไปด้วย trigger อันก่อน): ตัดทิ้ง
    // ไม่งั้นการ์ดใบเดียวถูกอัญเชิญซ้ำ (เมียวโอแห่งการไถ่บาป เมื่อเด็คคู่แข่งถูกทิ้งสองครั้ง)
    const stale = s.queue.filter((q) => !q.started && q.zone && !zonesOf(s, q.controller, itemSeat(s, q))[q.zone === 'hand' ? 'hand' : 'trashCards'].includes(q.sourceId));
    if (stale.length > 0) {
      s.queue = s.queue.filter((q) => !stale.includes(q));
      continue;
    }
    // ในการต่อสู้นี้ผู้เล่นใช้การ์ดในมือไม่ได้ทุกทาง (สุดยอด-เทพมารวายุ Double Drive · ดีไวน์เชน = เฉพาะช่วง Flash ไม่รวมตรงนี้): เอฟเฟกต์ที่ใช้การ์ดจากมือ (trigger โซนมือ เช่น ใช้เมจิคจากมือ "เมื่อคู่แข่งโจมตี") ที่ยังไม่เริ่ม = ใช้ไม่ได้
    // (ผู้เล่นรายงาน 86.8.6: คู่แข่งยังใช้การ์ดในมือได้)
    // ก่อนเริ่มเอฟเฟกต์ถัดไป: สูญสลายจากผลที่เพิ่งเกิด (เช่น "Lv คอสต์ +N" ในเทิร์นนี้) ทันที = กฎ 10-1-2 (Rule Processing ทำทันที)
    // ไม่งั้นการ์ดที่ควรสูญสลายยังอยู่บนสนามตอนเอฟเฟกต์ของมันถึงคิว
    if (s.queue[0] && !s.queue[0].started && checkDepletion(ctx).length > 0) continue;
    // trigger ของการ์ดบนสนามที่ยังไม่เริ่ม แต่การ์ดออกจากสนาม (หรือเข้าสถานะรอ) ไปแล้วเพราะเอฟเฟกต์ที่ทำงานก่อน = ทำงานไม่ได้
    // (Comprehensive Rules 9-1-5-5 / 9-4-1-2 · ผู้เล่นรายงาน 86.9.1: เครื่องมือมารอาบเลือดสูญสลายจาก วิสทีเรีย แล้วเอฟเฟกต์ยังทำงาน)
    const gone = s.queue.filter((q) => {
      if (q.started || !q.fromField) return false;
      const host = q.grantedHost ?? q.sourceId;
      const c = s.cards[host];
      if (!c || !s.players[c.owner].field.includes(host)) return true;
      return !!q.viaBrave && !c.braves.includes(q.sourceId);
    });
    if (gone.length > 0) {
      s.queue = s.queue.filter((q) => !gone.includes(q));
      continue;
    }
    // [เมื่อถูกอัญเชิญ] ที่ถูกห้ามตอนอัญเชิญ: เอฟเฟกต์ที่อัญเชิญจบแล้ว ยังถูกห้ามอยู่ = ไม่ทำงาน
    if (s.queue[0] && !s.queue[0].started && s.queue.some((q) => q.summonBanCheck && !q.started)) {
      const banned: QueuedEffect[] = [];
      for (const q of s.queue) {
        if (!q.summonBanCheck || q.started) continue;
        delete q.summonBanCheck;
        const ban = summonTriggerBan(s, ctx.db, q.sourceId);
        if (!ban) continue;
        emitStatic(ctx, ban);
        banned.push(q);
      }
      s.queue = s.queue.filter((q) => !banned.includes(q));
      continue;
    }
    // เอฟเฟกต์ตอนประกาศโจมตีจบไปหนึ่งอัน (ยังมีอันอื่นรอ): Seal / เลเวลเปลี่ยน = "เมื่อโจมตี" ที่เพิ่งครบเงื่อนไขแทรกหน้าคิว (9-4-1-1)
    if (s.queue[0] && !s.queue[0].started && s.battle?.attackWindow && recheckAttackLevel(ctx, true)) continue;
    const noHand = s.battle?.noHandAll && handUseBanned(s, ctx.db, s.battle.noHandAll, true) ? s.battle.noHandAll : undefined;
    const handBanned = noHand ? s.queue.filter((q) => !q.started && q.zone === 'hand' && q.controller === noHand && !(s.shownCards ?? []).includes(q.sourceId)) : [];
    if (handBanned.length > 0) {
      s.queue = s.queue.filter((q) => !handBanned.includes(q));
      continue;
    }
    const item = s.queue[0]!;
    useSeat(s, item.controller, itemSeat(s, item));
    if (s.mode === '2v2') useSeat(s, opponentOf(item.controller), item.oppSeat ?? 0);
    if (!item.started) {
      // เอฟเฟกต์ที่รอทำงาน (ที่เพิ่งเกิด + ที่ค้างจากก่อนหน้า เช่น เอฟเฟกต์ของ Brave ตอนโจมตี) ของทั้งสองฝ่าย:
      // เจ้าของเทิร์นเป็นผู้เรียงว่าอันไหนทำงานก่อน รวมถึงเอฟเฟกต์ของคู่แข่ง (กติกา 11)
      // เรียงไว้แล้วทั้งชุด (เลือกลำดับทีเดียว): ทำต่อตามนั้นโดยไม่ถามซ้ำ
      // มีเอฟเฟกต์ใหม่เกิดระหว่างนั้น (เข้าคิวหน้าสุด ต่อจากอันที่ทำให้เกิด) = ถามลำดับใหม่รวมกับอันที่เรียงไว้แต่ยังไม่ทำ (เจ้าของเทิร์นเลือกจากทั้งหมด แบบเดิม)
      const group: QueuedEffect[] = [];
      for (const q of s.queue) {
        if (q.started || q.batch === undefined || item.batch === undefined) break;
        // Accel ของเดลฟินิวต์ไม่เรียงปนกับ trigger ที่เกิดต่อจาก Accel ใบก่อน (Q6163: ผลต่อเนื่องจบก่อนแล้วค่อยใบถัดไป)
        if (q.shownAccel !== item.shownAccel) break;
        group.push(q);
      }
      if (item.preOrdered) group.length = 0;
      // เอฟเฟกต์ที่เหมือนกันทุกอย่าง (การ์ด/บรรทัด/ต้นเหตุเดียวกัน) ลำดับไม่มีผล: ไม่ต้องถาม
      // เช่น เมียวโอทะเลคราม Lv2 ที่เกิดสองครั้งจากการทิ้งเด็คของตัวเอง + ของเรือมังกรคู่ที่รวมร่าง
      const distinct = new Set(group.map((q) => effectKey(q, s)));
      if (group.length >= 2 && distinct.size >= 2) {
        for (const q of group) delete q.preOrdered;
        const both = group.some((q) => q.controller !== s.turnPlayer);
        s.choice = {
          kind: 'order',
          player: s.turnPlayer,
          sourceId: item.sourceId,
          prompt: both
            ? 'เอฟเฟกต์ของทั้งสองฝ่ายเกิดพร้อมกัน: เจ้าของเทิร์นเลือกอันที่จะทำงานก่อน'
            : 'เอฟเฟกต์เกิดพร้อมกัน: เลือกอันที่จะทำงานก่อน',
          effects: group.map((q) => ({ sourceId: q.sourceId, source: q.source ?? null, key: effectKey(q, s) })),
        };
        break;
      }
      startEffect(ctx, item);
    }
    const step = item.steps.shift();
    item.ran = (item.ran ?? 0) + 1;
    if (!step) {
      s.queue.shift();
      if (item.holdExhaust) releaseHeldExhaust(ctx);
      // "หลังจาก [เมื่อสปิริต/เบรฟนี้ถูกอัญเชิญ] ของคู่แข่งทำงาน" (เลือกไม่ใช้ "สามารถ" = ไม่นับ: กติกา 06 Q7)
      if (item.onSummon && item.started && !item.declined) pendBurst(ctx, opponentOf(item.controller), 'afterOpponentSummonEffect', item.sourceId, ctx.db.get(s.cards[item.sourceId]!.cardNo).type === 'ultimate');
      // เอฟเฟกต์อื่นสั่งให้ Bunshin ("เมื่อถูกอัญเชิญ") ของสปิริตทำงาน = นับเป็นเอฟเฟกต์เมื่อถูกอัญเชิญของตัวนั้นทำงาน (Q4503 / Q25215)
      else if (item.summonEffectOf && item.started && s.cards[item.summonEffectOf]) pendBurst(ctx, opponentOf(item.controller), 'afterOpponentSummonEffect', item.summonEffectOf, false);
      if (item.trashWhenDone) {
        s.players[item.controller].trashCards.push(item.sourceId);
        emit(ctx, { type: 'spellResolved', player: item.controller, cardId: item.sourceId });
      }
      continue;
    }
    const hands = handSnap(s);
    const flags = WHILE_STEPS.has(step.do) && s.battle ? blockFlags(s) : null;
    execStep(ctx, item, step);
    if (flags) noteWhileFlags(ctx, item, flags);
    const gainBy = item.handGainBy === undefined ? item.controller : item.handGainBy;
    if (gainBy) noteHandGains(ctx, hands, gainBy);
    flushDiscards(ctx);
    normalizeSeats(s);
    normalizeImagine(ctx);
    syncRushEffects(ctx);
    syncWhileFlags(ctx);
  }
}

/**
 * การ์ดในมือของแต่ละฝ่าย (รวมมือของเพื่อนร่วมทีม 2VS2) ณ ตอนนี้
 * ไม่รวมการ์ดนอกมือ (`shownCards`): นอกมือเป็นโซนแยก ไม่ใช่มือ (กติกา 14 ข้อ 1) = นำการ์ดจากแทรชไปวางนอกมือ (สปิก้า) ไม่นับว่ามือเพิ่ม
 * (ผู้เล่นรายงาน 86.2.0: เกาะโรงงานในทะเลปรอทบังคับทิ้งการ์ด)
 */
export function handSnap(s: GameState): Record<PlayerId, Set<string>> {
  const shown = new Set(s.shownCards ?? []);
  const of = (p: PlayerId) => new Set([...s.players[p].hand, ...(s.players[p].partner?.hand ?? [])].filter((id) => !shown.has(id)));
  return { p1: of('p1'), p2: of('p2') };
}

/**
 * มือของผู้ควบคุมเอฟเฟกต์เพิ่มขึ้นระหว่าง step นี้ = "มือเพิ่มขึ้นโดยเอฟเฟกต์ของตัวเอง" ทุกทาง (จั่ว / จากแทรช / จากเด็ค / นำกลับขึ้นมือ)
 * → Burst "หลังจากมือของคู่แข่งเพิ่มขึ้น…" + trigger oppHandIncreased ของอีกฝ่าย (ทำงานต่อจากเอฟเฟกต์นี้)
 * ดรอว์สเต็ป (รวม "ดรอว์สเต็ป จั่ว +N") ไม่ผ่านคิวเอฟเฟกต์ = ไม่นับ (เจ้าของโปรเจกต์กำหนด)
 */
export function noteHandGains(ctx: Ctx, before: Record<PlayerId, Set<string>>, controller: PlayerId, srcOverride?: string): void {
  const { s } = ctx;
  const now = handSnap(s)[controller];
  let n = 0;
  for (const id of now) if (!before[controller].has(id)) n++;
  if (n <= 0) return;
  handIncreasedByEffect(ctx, controller, n);
  const opp = opponentOf(controller);
  // การ์ดต้นเหตุ (เอฟเฟกต์ที่ทำให้มือเพิ่ม): subject ของ trigger · ตัวกรอง sourceTypes = ประเภทการ์ดต้นเหตุ (BS11 บอนโนจิเทมเพิล: เฉพาะเอฟเฟกต์สปิริต/เมจิค)
  const srcId = srcOverride ?? ctx.s.queue[0]?.sourceId;
  const sourceType = srcId && ctx.s.cards[srcId] ? ctx.db.get(ctx.s.cards[srcId]!.cardNo).type : undefined;
  queueRightAfterCurrent(ctx, () => {
    const batch = newBatch(ctx);
    // 2VS2: จดที่นั่งที่มือเพิ่มขึ้น
    const handSeat = s.players[controller].partner ? activeSeat(s, controller) : undefined;
    for (const id of [...s.players[opp].field])
      queueTriggers(ctx, id, 'oppHandIncreased', batch, { handIncrease: n, ...(handSeat !== undefined ? { handSeat } : {}), ...(srcId && sourceType ? { subject: srcId, sourceType } : {}) });
  });
}

/** BS29 เวอร์ทูสไอแลนด์: การ์ดในมือถูกทิ้ง (ทุกเอฟเฟกต์) → trigger ownHandDiscarded ของการ์ดบนสนามของเจ้าของมือ (ครั้งเดียวต่อครั้งที่ทิ้ง) */
/** BS30 แอปส์: ทิ้งการ์ดที่ผู้เล่นทั้งสองเลือกพร้อมกัน แล้วเทียบคอสต์ (คอสต์การ์ดของคู่แข่งต่ำกว่า = then) */
function discardDuelFinish(ctx: Ctx, item: QueuedEffect, step: Extract<Step, { do: 'discardDuel' }>, oppPick: string | undefined): void {
  const { s, db } = ctx;
  const me = item.controller;
  const opp = me === 'p1' ? 'p2' : 'p1';
  for (const [p, id] of [[me, step.mine], [opp, oppPick]] as [PlayerId, string | undefined][]) {
    if (!id) continue;
    const z = ownerZones(s, id);
    if (!z.hand.includes(id)) continue;
    z.hand.splice(z.hand.indexOf(id), 1);
    z.trashCards.push(id);
    emit(ctx, { type: 'discarded', player: p, cardId: id });
  }
  if (step.mine && oppPick && db.get(s.cards[oppPick]!.cardNo).cost < db.get(s.cards[step.mine]!.cardNo).cost) item.steps.unshift(...step.then);
}

function flushDiscards(ctx: Ctx): void {
  // BS30 วิหารบูชาจักรพรรดิเทพ: "เมื่อสปิริต/อัลติเมทของคู่แข่งรวมร่าง" (ทุกทาง: event braved)
  const hosts = ctx.braveds;
  if (hosts && hosts.length > 0) {
    ctx.braveds = undefined;
    queueRightAfterCurrent(ctx, () => {
      const batch = newBatch(ctx);
      for (const h of new Set(hosts)) {
        const host = ctx.s.cards[h];
        if (!host || !ctx.s.players[host.owner].field.includes(h)) continue;
        const opp = host.owner === 'p1' ? 'p2' : 'p1';
        for (const id of [...ctx.s.players[opp].field]) queueTriggers(ctx, id, 'oppBraved', batch, { subject: h });
      }
    });
  }
  const d = ctx.discards;
  if (!d || d.size === 0) return;
  ctx.discards = undefined;
  queueRightAfterCurrent(ctx, () => {
    const batch = newBatch(ctx);
    for (const p of d) for (const id of [...ctx.s.players[p].field]) queueTriggers(ctx, id, 'ownHandDiscarded', batch);
  });
}

/** มือที่เพิ่มขึ้นตอนใช้ผลการเลือก (resolveChoice) ของเอฟเฟกต์ที่ถามอยู่ */
export function flushChoiceHands(ctx: Ctx): void {
  const pending = ctx.choiceHands;
  if (!pending) return;
  ctx.choiceHands = undefined;
  noteHandGains(ctx, pending.before, pending.controller);
}

/** Charge ที่เพิ่งเกิดระหว่างเอฟเฟกต์นี้ (เช่น ไชนิ่ง-ซอร์ดที่เอฟเฟกต์เดียวกันอัญเชิญ) ไม่เพิ่มขอบเขต: ใช้ได้ไม่เกินที่มีตอนเริ่ม (Q18642) */
function boostCapped<T extends { amount: number }>(item: QueuedEffect, boost: T | null): T | null {
  if (!boost || item.boostAtStart === undefined || boost.amount <= item.boostAtStart) return boost;
  return item.boostAtStart > 0 ? { ...boost, amount: item.boostAtStart } : null;
}

/** ประกาศว่าเอฟเฟกต์นี้เริ่มทำงาน (ผลเกิดทันที ไม่ต้องรอ resolve) */
function startEffect(ctx: Ctx, item: QueuedEffect): void {
  item.started = true;
  {
    const self = braveHostOf(ctx.s, item.sourceId) ?? item.sourceId;
    item.boostAtStart = ctx.s.cards[self] && PLAYERS.some((p) => ctx.s.players[p].field.includes(self)) ? (bpDestroyBoostFor(ctx.s, ctx.db, self)?.amount ?? 0) : undefined;
  }
  item.logStart = ctx.s.log.length;
  item.behind = ctx.s.queue.length - 1;
  if (item.shownAccel) emit(ctx, { type: 'accelUsed', player: item.controller, cardId: item.sourceId, paid: 0 });
  if (item.announce === false) return;
  // trigger "สามารถ…" (ขั้นแรกเป็นคำถามที่มีตัวเลือกไม่ใช้): ประกาศเมื่อเลือกใช้ (resolveChoice) · เลือกไม่ใช้ = ไม่ได้ทำงาน (กฎ 9-1-2)
  const first = item.steps[0];
  if (item.batch !== undefined && item.source !== undefined && first?.do === 'chooseOne' && first.options.some((o) => o.steps.length === 0)) {
    item.announceOnUse = true;
    return;
  }
  // การ์ดในมือที่ถามก่อนใช้แบบอื่น (มาจิกโรป = ถามจ่ายคอสต์ · แอคทีออน = ถามเลือกการ์ด): ยังไม่ประกาศจนกว่าจะเลือกใช้
  // ไม่งั้นคู่แข่งเห็นการ์ดในมือทั้งที่เลือกไม่ใช้ / จ่ายไม่ไหว (ผู้เล่นรายงาน 86.15.2)
  if (item.source !== undefined && (first?.do === 'payToUseCounter' || (first?.do === 'summonFromHand' && first.thisCard)) && handCards(ctx.s, item.controller).includes(item.sourceId)) {
    if (first.do === 'summonFromHand') item.announceOnUse = true; // payToUseCounter ประกาศเองตอนจ่าย
    return;
  }
  emit(ctx, { type: 'effectResolving', player: item.controller, cardId: item.sourceId, source: item.source ?? null });
}

const onField = (ctx: Ctx, cardId: string) => PLAYERS.some((p) => ctx.s.players[p].field.includes(cardId));

function addTurnBp(ctx: Ctx, cardId: string, amount: number): void {
  ctx.s.cards[cardId]!.turnBp += amount;
  emit(ctx, { type: 'bpBuffed', cardId, amount });
}

function ask(ctx: Ctx, item: QueuedEffect, choice: DistributiveOmit<PendingChoice, 'player' | 'sourceId'>, player: PlayerId = item.controller): void {
  // ทาเคะนาชิ ฟอร์เทรส: ไม่รับผลเอฟเฟกต์ใด ๆ รวมของเรา (ยกเว้นการ์ดชื่อที่ระบุ) = เลือกเป็นเป้าของเอฟเฟกต์นี้ไม่ได้
  if (choice.kind === 'card' || choice.kind === 'multiCard') {
    const kept = choice.candidates.filter((id) => {
      const b = namedOnlyBlocker(ctx.s, ctx.db, item.sourceId, id);
      if (b) emitStatic(ctx, b);
      return !b;
    });
    if (kept.length === 0) return;
    if (kept.length < choice.candidates.length) {
      choice = choice.kind === 'multiCard' ? { ...choice, candidates: kept, count: Math.min(choice.count, kept.length) } : { ...choice, candidates: kept };
    }
  }
  // ข้อความการ์ดพูดถึงแค่สปิริต = คำถามต้องไม่ชวนให้เข้าใจว่าเลือกอัลติเมทได้ (ผู้เล่นรายงาน 86.16.4: เมทาริเฟล)
  if ((choice.kind === 'card' || choice.kind === 'multiCard') && choice.prompt.includes('สปิริต/อัลติเมท')) {
    const types = ('step' in choice ? (choice.step as { filter?: { types?: string[] } }).filter?.types : undefined) ?? [];
    const only = !types.includes('ultimate') && (types.includes('spirit') || itemSpiritsOnly(ctx, item));
    if (only && !choice.candidates.some((id) => ctx.s.cards[id] && ctx.db.get(ctx.s.cards[id]!.cardNo).type === 'ultimate')) {
      choice = { ...choice, prompt: choice.prompt.split('สปิริต/อัลติเมท').join('สปิริต') };
    }
  }
  // Kagemusha: การเลือกครั้งถัดไปของเอฟเฟกต์นี้ต้องเล็งการ์ด Kagemusha ที่อัญเชิญมา (ไม่อัญเชิญ = เป้าเดิม)
  const onField = (id: string) => PLAYERS.some((p) => ctx.s.players[p].field.includes(id));
  if (item.kageForce && choice.kind === 'card' && (player === item.controller || ownerPicksTarget(choice, player, item))) {
    const f = item.kageForce;
    item.kageForce = undefined;
    const forced = [f.kage, f.orig].find((id) => !!id && onField(id));
    // การ์ด Kagemusha ที่ไม่รับผลเอฟเฟกต์นี้ (ชิโมะคาเสะ: ไม่รับผลสปิริต/เมจิคของคู่แข่ง) = ดูดเอฟเฟกต์มาแล้วลบทิ้ง (กติกา 14 Kagemusha)
    if (forced && forced === f.kage) {
      const blocker = effectBlocker(ctx.s, ctx.db, item.sourceId, forced);
      if (blocker) {
        emitStatic(ctx, blocker);
        item.kageDone = [...(item.kageDone ?? []), forced];
        if ('step' in choice) item.kageAbsorb = { cardId: forced, stepDo: choice.step.do };
        return;
      }
    }
    if (forced) {
      item.kageDone = [...(item.kageDone ?? []), forced];
      // กติกา 14 Kagemusha ข้อ 2: ดูดเอฟเฟกต์มาหมด = เป้าที่เหลือของ step นี้ก็ต้องเป็นการ์ด Kagemusha
      if (forced === f.kage && 'step' in choice) item.kageAbsorb = { cardId: forced, stepDo: choice.step.do };
      choice = { ...choice, candidates: [forced], prompt: `${choice.prompt} (Kagemusha: ต้องเล็งการ์ดนี้)` };
    }
  } else if (item.kageAbsorb && choice.kind === 'card' && (player === item.controller || ownerPicksTarget(choice, player, item)) && 'step' in choice) {
    if (choice.step.do !== item.kageAbsorb.stepDo) item.kageAbsorb = undefined;
    else {
      // เป้าที่เหลือ: เล็งการ์ด Kagemusha ได้อีกก็เล็ง ไม่ได้ (เช่น เสื่อมสภาพไปแล้ว) = เอฟเฟกต์ส่วนนี้จบ
      const kage = item.kageAbsorb.cardId;
      if (!onField(kage) || !choice.candidates.includes(kage)) return;
      choice = { ...choice, candidates: [kage], prompt: `${choice.prompt} (Kagemusha: ต้องเล็งการ์ดนี้)` };
    }
  }
  // BS10 มิโคโตะ: เบิร์สที่สั่งใช้โดย Catalyze นี้ "เลือกเป้า 1 ตัว" = ทั้งหมดแทน
  if (
    item.allTargets &&
    choice.kind === 'card' &&
    player === item.controller &&
    !choice.optional &&
    !choice.revealed &&
    (MULTI_STEPS.has(choice.step.do) || ALL_TARGET_EXTRA.has(choice.step.do)) &&
    ((choice.step as { count?: number }).count ?? 1) === 1 &&
    choice.candidates.length > 1
  ) {
    item.steps.unshift({ do: 'applyPicks', picks: [...choice.candidates], step: choice.step, player, kage: true });
    return;
  }
  // เล็งหลายเป้า (เช่น ทำลาย/เสื่อมสภาพ/BP- 2 ตัว): เลือกครบทีเดียว แล้วผลเกิดกับทุกใบพร้อมกัน (เจ้าของโปรเจกต์กำหนด)
  if (choice.kind === 'card' && !choice.optional && !choice.revealed && MULTI_STEPS.has(choice.step.do)) {
    const n = Math.min((choice.step as { count?: number }).count ?? 1, choice.candidates.length);
    if (n > 1) {
      const prompt = choice.prompt.replace(/ ?\(อีก \d+ (ตัว|ใบ)\)/, '').replace('1 ใบที่จะ', `${n} ใบที่จะ`);
      choice = { kind: 'multiCard', prompt: `${prompt} (เลือก ${n} ${/มือ/.test(prompt) ? 'ใบ' : 'ตัว'}พร้อมกัน)`, candidates: choice.candidates, count: n, step: choice.step };
    }
  }
  // กติกา 04 ข้อ 2 (เบรฟแยก "ทันที"): จะให้เลือกคอร์ (วาง / จ่าย / อัญเชิญหลายใบ) ขณะร่างต้นที่รวมร่างของผู้เลือกยังอยู่ในสถานะรอ (คอร์ยังอยู่บนการ์ด)
  // = ถามเรื่องเบรฟก่อน แล้วค่อยถามคำถามนี้ ไม่งั้นคอร์ของร่างต้นถูกใช้หมดก่อนเบรฟได้เลือก (ผู้เล่นรายงาน: Summon Bolt ของคุจาคุเมียวโอ + คาโนปุส)
  if ((choice.kind === 'placeCores' || choice.kind === 'payCost' || choice.kind === 'multiSummon') && splitWaitingBraves(ctx, player)) {
    item.deferredChoice = { ...choice, player, sourceId: item.sourceId } as PendingChoice;
    return;
  }
  ctx.s.choice = { ...choice, player, sourceId: item.sourceId } as PendingChoice;
}

/** เลือกหลายตัวทีเดียวโดยค่ารวม (BP / คอสต์) ไม่เกินงบ แล้วกดยืนยัน (choice multiCard แบบ budget) */
function askBudget(ctx: Ctx, item: QueuedEffect, candidates: string[], step: Step, prompt: string, label: string, max: number, value: (id: string) => number, min?: number): void {
  const values: Record<string, number> = {};
  for (const id of candidates) values[id] = value(id);
  ask(ctx, item, { kind: 'multiCard', prompt, candidates, count: candidates.length, step, budget: { max, values, label, ...(min ? { min } : {}) } });
}

/** จำนวน Poison Blade ของการ์ดนี้ตอนนี้ (บรรทัด Poison Blade ที่เลเวลตอนนี้ใช้ได้ + [รวมร่าง] วางเพิ่ม) · 0 = ไม่มี */
function poisonCountOf(ctx: Ctx, id: string): number {
  const { s, db } = ctx;
  const card = s.cards[id];
  if (!card || effectsNegated(s, db, id)) return 0;
  const lv = cardLevel(s, db, id);
  let n = 0;
  for (const a of db.get(card.cardNo).abilities) {
    if (a.kind !== 'trigger' || !a.levels.includes(lv)) continue;
    for (const st of a.steps) if (st.do === 'poisonBlade') n = Math.max(n, st.count);
  }
  if (n === 0) return 0;
  for (const b of card.braves) for (const a of db.get(s.cards[b]!.cardNo).abilities) if (a.kind === 'poisonBladeBoost') n += a.amount;
  return n;
}

/** step ที่เลือกหลายเป้า (count > 1) ได้ทีเดียว: choice multiCard → applyPicks */
/** BS10 มิโคโตะ: step เลือกเป้า 1 ตัวที่ไม่อยู่ใน MULTI_STEPS แต่ "1 ตัว = ทั้งหมด" ได้ (BP+ ของเรา / ไม่ถูกทำลายในเทิร์นนี้) */
const ALL_TARGET_EXTRA = new Set<Step['do']>(['buffChosen', 'noDestroyChosenThisTurn']);
const MULTI_STEPS = new Set<Step['do']>([
  'destroyChosenOpponent',
  'exhaustOpponent',
  'bounceOpponent',
  'debuffChosenOpponent',
  'disableChosenOpponent',
  'unblockableThisTurn',
  'refreshChosenAlly',
  'opponentDiscards',
  'discard',
  'noLifeDamageChosen',
]);

/** step ที่เล็งการ์ดของคู่แข่ง (เปิดให้ Kagemusha ทำงาน) */
const KAGE_STEPS = new Set<Step['do']>([
  // ตีระบุ / เลือกผู้ป้องกัน
  'chooseBlockers',
  'lifeOnTargetDestroyed',
  // BS27 Poison Blade (กติกา 14 Kagemusha: การเล็งเป้า)
  'poisonBlade',
  'destroyChosenOpponent',
  'debuffChosenOpponent',
  'exhaustOpponent',
  'bounceOpponent',
  'disableChosenOpponent',
  'removeOpponentCores',
  'moveOpponentCore',
  'destroyHighestCostOpponent',
  // เล็งตามผลรวม BP/คอสต์ และบังคับโจมตี (ราชาผึ้ง ฟง-นี้ด, โควจิกิริ, อิจิโกะฮิโทฟุริ ฯลฯ)
  'exhaustOpponentTotalBp',
  'exhaustOpponentTotalCost',
  'opponentTotalBp',
  'forceAttackChosen',
  // BS11
  'noLifeDamageChosen',
  'negateChosenThisTurn',
  // เลือกระบุสปิริตคู่แข่ง 1 ตัวแล้วลงผลกับตัวนั้น (เทสต์ registry.test.ts จับ step แบบนี้ที่ยังไม่อยู่ในรายการ)
  'symbolsZeroChosen',
  'levelOneChosenThisTurn',
  'timingLockChosen',
  'forceBlockChosen',
  'destroyMoveUnder',
  // Showdown: คู่แข่งระบุสปิริตของตัวเอง = สปิริตนั้นตกเป็นเป้าของเอฟเฟกต์เรา (เจ้าของเลือกเองแล้วใช้ Kagemusha ได้)
  'showdown',
]);

/** การเลือกของ Showdown ที่คู่แข่งเป็นคนระบุสปิริตของตัวเอง */
const ownerPicksTarget = (choice: { step?: Step }, player: PlayerId, item: QueuedEffect) => choice.step?.do === 'showdown' && player !== item.controller;

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

/**
 * 2VS2: step ที่ลงผลกับโซนส่วนตัวของคู่แข่ง (เด็ค มือ เบิร์ส รีเสิร์ฟ) = ทำกับคู่แข่งทีละคน ทั้งสองคน (กติกา 15 ข้อ 8)
 * ไลฟ์ของคู่แข่ง (loseLife) ลดทั้งสองคนอยู่แล้ว ไม่ต้องอยู่ในนี้
 */
/** 2VS2: "ทิ้ง/ดูเบิร์สคู่แข่ง 1 ใบ" = รวมทั้งทีม 1 ใบ (เจ้าของเอฟเฟกต์เลือกว่าของใคร) */
const OPP_ONE_BURST_STEPS = new Set<string>(['discardOpponentBurst', 'peekOpponentBurst', 'bounceOpponentBurst']);

const OPP_ZONE_STEPS = new Set<string>([
  'mill',
  'opponentDeckDiscardOne',
  'opponentDiscardHandDraw',
  'opponentTrashSameNameToBottom',
  'peekHandDiscard',
  'opponentRandomDiscard',
  'opponentDiscards',
  'opponentDiscardTo',
  'opponentReserveToTrash',
  'discardOpponentShown',
]);

/**
 * แทรชของเรา (2VS2: แทรชของทั้งทีม · เจ้าของโปรเจกต์กำหนด "แทรชเรา = ทั้งทีม")
 * ใช้กับการเลือก/นับการ์ดใน "แทรชเรา" · นำการ์ดออกจากแทรชด้วย takeFromTrash (แทรชของเจ้าของการ์ดใบนั้น)
 */
function myTrash(s: GameState, me: PlayerId): string[] {
  return s.players[me].partner ? teamTrash(s, me) : s.players[me].trashCards;
}
/**
 * การ์ดที่รอกลับมือ/เด็ค: ย้ายไปปลายทางเลย เมื่อเอฟเฟกต์ที่นำกลับต้องจัดการการ์ดที่ปลายทางต่อทันที
 * ("…ไว้บนสุด/ใต้สุดเด็คโดยเรียงลำดับได้" = การเรียงคือการวางการ์ด)
 */
function settleWaiting(ctx: Ctx, ids: readonly string[]): void {
  for (const id of ids) if (ctx.s.depleting?.includes(id) && ctx.s.cards[id]?.waiting?.to) finishWaiting(ctx, id);
}

function takeFromTrash(ctx: Ctx, cardId: string): void {
  // การ์ดที่รอ (待機状態): ลงแทรชจริงก่อน (คอร์กลับรีเสิร์ฟ / เบรฟ) แล้วค่อยหยิบ
  if (ctx.s.depleting?.includes(cardId)) finishWaiting(ctx, cardId);
  const z = ownerZones(ctx.s, cardId);
  if (z.trashCards.includes(cardId)) removeFrom(z.trashCards, cardId);
}
/** การ์ดใบนี้อยู่ในแทรชของเรา หรือกำลัง "รอ" ลงแทรช (ถูกทำลาย/สูญสลาย) = เอฟเฟกต์ที่อ้างการ์ดใบนี้เจาะจงหยิบได้ */
function inMyTrash(s: GameState, me: PlayerId, cardId: string): boolean {
  if (myTrash(s, me).includes(cardId)) return true;
  if (!s.depleting?.includes(cardId) || s.cards[cardId]?.waiting?.to) return false;
  const owner = s.cards[cardId]?.owner;
  return owner === me;
}

/** 2VS2: step ที่ตามหลังการจั่วทันทีและทำกับมือของคนที่จั่ว (ทิ้งการ์ด) = ทำในนามคนเดียวกับที่จั่ว */
const DRAW_FOLLOW_STEPS = new Set<string>(['discard', 'discardUpTo']);

/** 2VS2: step จั่วนี้ต้องถามว่าใครจั่วไหม (เงื่อนไขไม่ผ่าน / ไม่อยู่ในดรอว์สเต็ป = ไม่ถาม ปล่อยให้ step ข้ามเอง) */
function drawAsks(ctx: Ctx, item: QueuedEffect, step: Step): boolean {
  if (step.do === 'addDrawStepDraw') return ctx.s.phase === 'draw' && (step.amount !== 0 || !!step.replace);
  if (step.do !== 'draw') return false;
  if (step.count < 1) return false;
  if (step.perLifeLost && !(item.lifeLost ?? 0)) return false;
  if (!step.if) return true;
  if ('soulOnSelf' in step.if && item.soulSnapshot !== undefined) return item.soulSnapshot;
  return conditionHolds(ctx.s, selfOf(ctx, item), step.if, item.paidWithSoul, item.catalyzed, ctx.db);
}

/** การ์ดต้นเหตุยังเป็นร่างเดิมที่ตั้งเอฟเฟกต์นี้ (ไม่ได้ออกจากสนามแล้วกลับมาใหม่) */
function sameSelf(ctx: Ctx, item: QueuedEffect): boolean {
  return item.selfLeft === undefined || (ctx.s.cards[item.sourceId]?.leftField ?? 0) === item.selfLeft;
}

/**
 * ต้นเหตุของผลที่ไม่บอกระยะเวลา (undefined = ผูกไม่ได้ / ข้อความมีระยะเวลา = มีผลจนจบการต่อสู้ตามเดิม)
 * ผูกเฉพาะ trigger ของการ์ดบนสนามที่กำลังให้ผลอยู่จริงตอนนี้ (เมจิค / เบิร์ส / เอฟเฟกต์ที่ยืมมา = ไม่ผูก)
 */
function whileSource(ctx: Ctx, item: QueuedEffect): BattleBanSource | undefined {
  const { s, db } = ctx;
  const card = s.cards[item.sourceId];
  if (!card || item.source === undefined) return undefined;
  const def = db.get(card.cardNo);
  const text = (def.effects[item.source] as { text?: string } | undefined)?.text ?? '';
  if (def.type === 'magic' || /ในการต่อสู้(?:นี้|นั้น)|ในเทิร์นนี้/.test(text)) return undefined;
  const by: BattleBanSource = { cardId: item.sourceId, cardNo: card.cardNo, source: item.source, fighter: s.battle?.attackerId ?? item.sourceId, ...(item.grantedHost ? { host: item.grantedHost } : {}) };
  return whileSourceActive(s, db, by) ? by : undefined;
}

/** step ที่ตั้งผลต่อการป้องกันของการต่อสู้นี้ (จดต้นเหตุใน battle.whileFlags) */
const WHILE_STEPS = new Set<string>(['blockTax', 'pairBlock', 'battleUnblockable', 'battleUnblockableLevel', 'battleUnblockableLowerLevel']);
const BLOCK_FLAGS = ['blockTax', 'pairBlock', 'pairUltimateFree', 'levelBlock', 'maxBlockers', 'unblockable', 'unblockMaxCost', 'unblockMaxLevel', 'unblockLevels', 'unblockLowerLevel'] as const;
const blockFlags = (s: GameState): Record<string, unknown> => JSON.parse(JSON.stringify(Object.fromEntries(BLOCK_FLAGS.map((k) => [k, s.battle?.[k]])))) as Record<string, unknown>;
function noteWhileFlags(ctx: Ctx, item: QueuedEffect, before: Record<string, unknown>): void {
  const b = ctx.s.battle;
  if (!b) return;
  const after = blockFlags(ctx.s);
  const keys = BLOCK_FLAGS.filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]));
  const by = keys.length > 0 ? whileSource(ctx, item) : undefined;
  if (!by) return;
  const pick = (from: Record<string, unknown>) => Object.fromEntries(keys.filter((k) => from[k] !== undefined).map((k) => [k, from[k]]));
  b.whileFlags = [...(b.whileFlags ?? []), { by, set: pick(after), prev: pick(before), on: true }];
}

function execStep(ctx: Ctx, item: QueuedEffect, step: Step): void {
  const { s, db } = ctx;
  const me = item.controller;
  // SD27 ไบเออร์: เทิร์นของเรา เอฟเฟกต์ของสปิริตที่ตรงตัวกรองที่เล็งสปิริตคู่แข่ง เล็งอัลติเมทคู่แข่งได้ด้วย
  if (KAGE_STEPS.has(step.do) && 'filter' in step && step.filter && 'types' in step.filter) {
    const f0 = step.filter as CardFilter;
    const by = f0.types?.includes('spirit') && !f0.types.includes('ultimate') ? oppUltimatesTargetable(ctx, item, step.do) : null;
    // ultBy: การ์ดที่ทำให้เล็งอัลติเมทได้ (ขึ้นป้ายเอฟเฟกต์ถาวรตอนเลือกอัลติเมทจริง · applyCardPick)
    if (by) step = { ...step, filter: { ...f0, types: [...(f0.types ?? []), 'ultimate'] }, ultBy: by } as unknown as Step;
  } else if (KAGE_STEPS.has(step.do) && itemSpiritsOnly(ctx, item)) {
    // สคริปต์ไม่ได้ระบุประเภท (สปิริตเพราะ spiritsOnly เช่น เมทาริเฟล "ทำลายสปิริต…BP รวม"): spiritLike ด้านล่างรับอัลติเมทเมื่อมี ultBy (ผู้เล่นรายงาน 86.16.4)
    const by = oppUltimatesTargetable(ctx, item, step.do);
    if (by) step = { ...step, ultBy: by } as unknown as Step;
  }
  if (s.mode === '2v2') {
    if (step.do === 'oppSeat') {
      if (step.seat === null) delete item.oppSeat;
      else item.oppSeat = step.seat;
      useSeat(s, opponentOf(me), step.seat ?? 0);
      // ทิ้งเด็คคู่แข่งทีละที่นั่งจบแล้ว: เป็นเอฟเฟกต์เดียว → trigger "เด็คคู่แข่งถูกทิ้ง" ทำงานครั้งเดียว (อารามคันนงพันรูป ฯลฯ)
      if (step.seat === null && item.millBuffer?.length) {
        const ids = item.millBuffer;
        delete item.millBuffer;
        queueMillTriggers(ctx, item, ids);
      }
      return;
    }
    if (step.do === 'selfSeat') {
      if (step.seat === null) {
        if (item.seatPrev !== undefined) item.seat = item.seatPrev;
        delete item.seatPrev;
      } else {
        item.seatPrev = itemSeat(s, item);
        item.seat = step.seat;
      }
      useSeat(s, me, itemSeat(s, item));
      return;
    }
    // อัญเชิญการ์ดของเพื่อนร่วมทีม (เช่น จากแทรชทีม): คอร์บนการ์ดเป็นของเจ้าของการ์ด (กติกา 15 ข้อ 2)
    // → วางคอร์จากรีเสิร์ฟ/การ์ดของเพื่อน และเพื่อนเป็นคนเลือกวาง (เดิมใช้คอร์ของเราแล้วกลายเป็นของเพื่อน)
    if (step.do === 'placeCores' && item.seatPrev === undefined) {
      const card = s.cards[step.cardId];
      if (card && card.owner === me && s.players[me].partner && seatOfCard(card) !== itemSeat(s, item)) {
        item.steps.unshift({ do: 'selfSeat', seat: seatOfCard(card) }, step, { do: 'selfSeat', seat: null });
        return;
      }
    }
    // เอฟเฟกต์จั่วการ์ดของเรา: เจ้าของเอฟเฟกต์เลือกว่าใครในทีมจั่ว (กติกา 15 ข้อ 8)
    if ((step.do === 'draw' || step.do === 'addDrawStepDraw') && item.seatPrev === undefined && s.players[me].partner && drawAsks(ctx, item, step)) {
      const mine = itemSeat(s, item);
      const other = mine === 0 ? 1 : 0;
      // จั่วแล้วทิ้ง ("จั่ว N ใบ หลังจากนั้นทิ้ง M ใบ"): คนที่จั่วเป็นคนทิ้งด้วย (เจ้าของโปรเจกต์กำหนด)
      const follow: Step[] = [];
      while (item.steps.length > 0 && DRAW_FOLLOW_STEPS.has(item.steps[0]!.do)) follow.push(item.steps.shift()!);
      const what = step.do === 'draw' ? (follow.length ? 'จั่ว (และทิ้ง)' : 'จั่ว') : step.amount >= 0 ? 'จั่วเพิ่มในดรอว์สเต็ป' : 'จั่วน้อยลงในดรอว์สเต็ป';
      item.steps.unshift({
        do: 'chooseOne',
        options: [
          { label: `เรา${what}`, steps: [{ do: 'selfSeat', seat: mine }, step, ...follow, { do: 'selfSeat', seat: null }] },
          { label: `ให้เพื่อนร่วมทีม${what}`, steps: [{ do: 'selfSeat', seat: other }, step, ...follow, { do: 'selfSeat', seat: null }] },
        ],
      });
      return;
    }
    // U Trigger: เจ้าของเอฟเฟกต์เลือกว่าจะเปิดเด็คของคู่แข่งคนไหน (เด็คหมด = ไม่มีให้เลือก · เหลือคนเดียว = ไม่ถาม)
    if (item.oppSeat === undefined && step.do === 'uTrigger' && !step.seatPicked && s.players[opponentOf(me)].partner) {
      const opp = opponentOf(me);
      const seats = ([0, 1] as const).filter((k) => zonesOf(s, opp, k).deck.length > 0);
      if (seats.length === 0) return;
      const run = (k: 0 | 1): Step[] => [{ do: 'oppSeat', seat: k }, { ...step, seatPicked: true }, { do: 'oppSeat', seat: null }];
      if (seats.length === 1) item.steps.unshift(...run(seats[0]!));
      else item.steps.unshift({ do: 'chooseOne', options: seats.map((k) => ({ label: `U Trigger: เปิดเด็คของคู่แข่งคนที่ ${k + 1}`, steps: run(k) })) });
      return;
    }
    // "ส่งโซลคอร์ในไลฟ์ของคู่แข่ง 1 เม็ดไปแทรช" (เดสเปียร์ส): โซลคอร์แยกคนละเม็ด · ทั้งทีมคู่แข่งรวม 1 เม็ด เจ้าของเอฟเฟกต์เลือกว่าของใคร
    // (ผู้เล่นรายงาน 86.8.12: เดิมดูแค่ไลฟ์คู่แข่งคนที่ 1 = คนที่ 2 Seal อยู่ก็ดึงไม่ได้)
    if (item.oppSeat === undefined && step.do === 'opponentLifeSoulToTrash' && s.players[opponentOf(me)].partner) {
      const opp = opponentOf(me);
      const seats = ([0, 1] as const).filter((k) => zonesOf(s, opp, k).life.some((c) => s.cores[c]?.isSoul));
      if (seats.length === 0) return;
      const run = (k: 0 | 1): Step[] => [{ do: 'oppSeat', seat: k }, step, { do: 'oppSeat', seat: null }];
      if (seats.length === 1) item.steps.unshift(...run(seats[0]!));
      else item.steps.unshift({ do: 'chooseOne', options: seats.map((k) => ({ label: `ส่งโซลคอร์ในไลฟ์ของคู่แข่งคนที่ ${k + 1} ไปแทรช`, steps: run(k) })) });
      return;
    }
    // "ทิ้ง/ดูเบิร์สคู่แข่ง 1 ใบ": ทั้งทีมคู่แข่งรวม 1 ใบ · เจ้าของเอฟเฟกต์เลือกว่าของใคร (มีใบเดียว = ไม่ถาม)
    if (item.oppSeat === undefined && OPP_ONE_BURST_STEPS.has(step.do) && s.players[opponentOf(me)].partner) {
      const opp = opponentOf(me);
      const seats = ([0, 1] as const).filter((k) => zonesOf(s, opp, k).burst != null);
      if (seats.length === 0) return;
      const run = (k: 0 | 1): Step[] => [{ do: 'oppSeat', seat: k }, step, { do: 'oppSeat', seat: null }];
      const verb = step.do === 'discardOpponentBurst' ? 'ทิ้ง' : 'ดู';
      if (seats.length === 1) item.steps.unshift(...run(seats[0]!));
      else item.steps.unshift({ do: 'chooseOne', options: seats.map((k) => ({ label: `${verb}เบิร์สของคู่แข่งคนที่ ${k + 1}`, steps: run(k) })) });
      return;
    }
    // "ต่อจำนวนการ์ดที่มือคู่แข่งเพิ่มขึ้น ... คู่แข่งทิ้ง": เฉพาะคนที่มือเพิ่มขึ้น
    if (item.oppSeat === undefined && item.handSeat !== undefined && OPP_ZONE_STEPS.has(step.do) && s.players[opponentOf(me)].partner) {
      item.steps.unshift({ do: 'oppSeat', seat: item.handSeat }, step, { do: 'oppSeat', seat: null });
      return;
    }
    if (item.oppSeat === undefined && OPP_ZONE_STEPS.has(step.do) && s.players[opponentOf(me)].partner) {
      // ทิ้งเด็คทีละที่นั่ง: รวมการ์ดที่ถูกทิ้งของทั้งสองคน (เบรฟลิบรา "เมื่อการ์ดสปิริตถูกวางที่แทรชโดยเอฟเฟกต์นี้" · ผู้เล่นรายงาน 86.5.4)
      if (step.do === 'mill') item.milled = [];
      item.steps.unshift({ do: 'oppSeat', seat: 0 }, step, { do: 'oppSeat', seat: 1 }, step, { do: 'oppSeat', seat: null });
      return;
    }
  }
  const self = selfOf(ctx, item);
  /** จดที่มาของการห้ามในการต่อสู้ (เรียกก่อนตั้งค่าห้าม · already = ถูกห้ามแบบเดียวกันอยู่แล้ว) · ดู battleBanActive */
  const noteBan = (kind: BattleBanKind, already: boolean, cond?: Parameters<typeof conditionHolds>[2]): void => {
    const battle = s.battle!;
    const cur = battle.banFrom?.[kind];
    if (already && !cur) return; // ห้ามจนจบการต่อสู้อยู่แล้ว
    const srcDef = db.get(s.cards[item.sourceId]!.cardNo);
    const text = item.source === undefined ? '' : ((srcDef.effects[item.source] as { text?: string } | undefined)?.text ?? '');
    if (item.source === undefined || srcDef.type === 'magic' || /ในการต่อสู้(?:นี้|นั้น)/.test(text)) {
      if (battle.banFrom) delete battle.banFrom[kind];
      return;
    }
    const ally = srcDef.abilities.some((a) => a.kind === 'trigger' && a.source === item.source && (Array.isArray(a.on) ? a.on : [a.on]).some((e) => e.startsWith('ally')));
    const entry = {
      cardId: item.sourceId,
      cardNo: srcDef.cardNo,
      source: item.source,
      fighter: ally ? (item.subjectId ?? item.sourceId) : (item.grantedHost ?? item.sourceId),
      ...(item.grantedHost ? { host: item.grantedHost } : {}),
      ...(cond ? { while: cond } : {}),
    };
    battle.banFrom = { ...battle.banFrom, [kind]: [...((already && cur) || []), entry] };
  };
  const holds = (cond: Parameters<typeof conditionHolds>[2]): boolean => {
    // การ์ดที่ออกจากสนามไปแล้ว: ใช้สภาพ Soul Core ตอนเกิด trigger
    if (cond && 'soulOnSelf' in cond && item.soulSnapshot !== undefined) return item.soulSnapshot;
    if (cond && 'not' in cond && 'soulOnSelf' in cond.not && item.soulSnapshot !== undefined) return !item.soulSnapshot;
    if (cond && 'summonedFromDeck' in cond) return item.summonFrom === 'deck';
    if (cond && 'subjectInOwnTrash' in cond) return !!item.subjectId && inMyTrash(s, me, item.subjectId);
    // BSC06 คุรุมะฮ็อปเปอร์: สปิริต 2 ตัวที่ได้คอร์รวมร่างกับเบรฟใบเดียวกัน (อิมาจินเบรฟ = อยู่ใน braves ของทั้งสองตัว)
    if (cond && 'placedShareBrave' in cond) {
      const [a, b] = item.voidPlaced ?? [];
      return !!a && !!b && a !== b && onField(ctx, a) && onField(ctx, b) && s.cards[a]!.braves.some((x) => s.cards[b]!.braves.includes(x));
    }
    if (cond && 'selfOnField' in cond && !sameSelf(ctx, item)) return false;
    // 2VS2: "มือคู่แข่งตั้งแต่ N ใบ" หลังมือคู่แข่งเพิ่มขึ้น = มือของคนที่มือเพิ่มขึ้น (ทิ้งก็คนนั้น: OPP_ZONE_STEPS + handSeat)
    if (cond && 'opponentHandAtLeast' in cond && item.handSeat !== undefined && s.players[opponentOf(item.controller)].partner) {
      const shown = s.shownCards ?? [];
      return zonesOf(s, opponentOf(item.controller), item.handSeat).hand.filter((id) => !shown.includes(id)).length >= cond.opponentHandAtLeast;
    }
    if (cond && 'burstFromHand' in cond) return !!item.fromHandBurst;
    // Double Drive: อิมาจินเบรฟที่ให้เอฟเฟกต์นี้ (ต้นเหตุ) ไม่ใช่ผู้รวมร่าง
    if (cond && 'doubleDrive' in cond) return conditionHolds(s, item.sourceId, cond, false, false, db);
    if (cond && 'summonedFromTrash' in cond) return item.summonFrom === 'trash';
    if (cond && 'paidOriginalCost' in cond) return !!item.summonPaidOriginal;
    if (cond && 'summonedByOnStage' in cond) return !!item.summonByOnStage;
    if (cond && 'summonedByFriend' in cond) return !!item.summonByFriend;
    if (cond && 'summonedFromOutside' in cond) return !!item.summonFromOutside;
    // เงื่อนไขที่ดูจากเอฟเฟกต์ในคิว (Summon Bolt ของธงโจรสลัด / subjectUsedFewerThan ของภูเขาสัตว์ร้าย ฯลฯ) ใช้ซ้อนใน all / any ได้: ไล่เช็กทีละเงื่อนไขย่อยด้วย holds
    if (cond && 'all' in cond) return cond.all.every((c) => holds(c));
    if (cond && 'any' in cond) return cond.any.some((c) => holds(c));
    if (cond && 'summonedBySummonBolt' in cond) return !!item.summonBySummonBolt;
    if (cond && 'summonBoltCandidate' in cond)
      return conditionHolds(s, self, { handHas: cond.summonBoltCandidate }, false, false, db) ||
        handCards(s, me).some((id) => boltAsSpirit(id, cond.summonBoltCandidate)) || (!!summonBoltTrashSource(ctx, me) && conditionHolds(s, self, { trashHas: cond.summonBoltCandidate }, false, false, db));
    if (cond && 'summonBoltAfterBattleLoss' in cond)
      return !!s.battle?.bpDestroyed?.includes(self) && inMyTrash(s, me, self) && staticSources(s, db, [me], 'summonBoltOnBattleLoss').some((src) => {
        const a = db.get(s.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'summonBoltOnBattleLoss' && x.source === src.source);
        return a?.kind === 'summonBoltOnBattleLoss' && conditionHolds(s, src.cardId, a.if, false, false, db);
      });
    if (cond && 'summonedBy' in cond) return !!item.summonBySource && !!s.cards[item.summonBySource] && matchesFilter(s, db, item.summonBySource, cond.summonedBy);
    if (cond && 'subjectCanRefreshOnce' in cond) {
      const id = item.subjectId;
      return (
        !!id &&
        onField(ctx, id) &&
        s.cards[id]!.state === 'exhausted' &&
        !(s.usedOncePerTurn ?? []).includes(`${id}:${cond.subjectCanRefreshOnce}`)
      );
    }
    // BS14 จัดจ์เมนต์คอล: การ์ดที่เอฟเฟกต์นี้เพิ่งเลือก (นำขึ้นมือ) ตรงตัวกรอง
    if (cond && 'chosenIs' in cond) return !!item.chosenId && !!s.cards[item.chosenId] && matchesFilter(s, db, item.chosenId, cond.chosenIs);
    if (cond && 'uTriggerHitsAtLeast' in cond) return (item.uTriggerHits ?? 0) >= cond.uTriggerHitsAtLeast;
    if (cond && 'uTriggerCard' in cond) {
      if (!item.uTriggerCardId) return false;
      // BS24 วีนัสเซเบอร์: [รวมร่าง] U Trigger ที่ฮิตของผู้รวมร่างถือว่าเป็น Critical Hit
      const host = s.cards[item.sourceId];
      const crit = host && !effectsNegated(s, db, item.sourceId) ? host.braves.find((b) => db.get(s.cards[b]!.cardNo).abilities.some((a) => a.kind === 'uTriggerCritical')) : undefined;
      if (crit) {
        const ab = db.get(s.cards[crit]!.cardNo).abilities.find((a) => a.kind === 'uTriggerCritical')!;
        emitStatic(ctx, { cardId: crit, source: ab.source });
        return true;
      }
      return matchesFilter(s, db, item.uTriggerCardId, cond.uTriggerCard);
    }
    if (cond && 'subjectIs' in cond) return !!item.subjectId && !!s.cards[item.subjectId] && matchesFilter(s, db, item.subjectId, cond.subjectIs);
    if (cond && 'lifeLostByOpponentEffect' in cond) return !!item.lifeLostByEffect;
    if (cond && 'millBlockedByOpp' in cond) return !!item.millBlockedByOpp;
    if (cond && 'lifeLostAtLeast' in cond) return (item.lifeLost ?? 0) >= cond.lifeLostAtLeast;
    if (cond && 'destroyedBy' in cond) return !!item.destroyerId && !!s.cards[item.destroyerId] && matchesFilter(s, db, item.destroyerId, cond.destroyedBy);
    if (cond && 'depletedByThis' in cond) return (item.depletedIds ?? []).filter((id) => matchesFilter(s, db, id, cond.depletedByThis)).length >= (cond.atLeast ?? 1);
    if (cond && 'destroyedByThisMatch' in cond) return (item.destroyedByThis ?? []).some((d) => !!d.id && matchesFilter(s, db, d.id, cond.destroyedByThisMatch));
    if (cond && 'discardedByThisMatch' in cond) return (item.discardedIds ?? []).some((id) => !!s.cards[id] && matchesFilter(s, db, id, cond.discardedByThisMatch));
    if (cond && 'destroyedBravedByThis' in cond) return (item.destroyedByThis ?? []).some((d) => d.opponent && !!d.braved);
    if (cond && 'refreshedByThisAtLeast' in cond) return (item.refreshedByThis ?? []).length >= cond.refreshedByThisAtLeast;
    if (cond && 'milledByThisMatch' in cond) return (item.milled ?? []).some((id) => matchesFilter(s, db, id, cond.milledByThisMatch));
    if (cond && 'subjectUsedFewerThan' in cond) {
      const key = `${item.subjectId}:${cond.subjectUsedFewerThan.key}`;
      return !!item.subjectId && (s.usedOncePerTurn ?? []).filter((k) => k === key).length < cond.subjectUsedFewerThan.max;
    }
    // BS11 สุโอว: เบิร์สที่ Catalyze สั่งใช้ ถือว่าไลฟ์เราเป็น N
    if (cond && 'lifeAtMost' in cond && item.lifeAs !== undefined) return item.lifeAs <= cond.lifeAtMost;
    // เอฟเฟกต์ของการ์ดคู่แข่งที่เราเป็นผู้ใช้ (Plunder กรีด-ด็อก ใช้ Accel/เมจิคที่ทิ้งจากมือคู่แข่ง):
    // "เรา/คู่แข่ง" ในเงื่อนไขนับจากผู้ใช้ = ตรวจโดยถือว่าการ์ดต้นเหตุเป็นของผู้ใช้ชั่วคราว (ผู้เล่นแจ้ง 86.8.9: ตัวเลือก "ทำลาย…ของคู่แข่ง" เคยหายเพราะไปดูสนามของเราเอง)
    const src = s.cards[self];
    if (src && src.owner !== me && !item.mirrored) {
      const asMe: GameState = { ...s, cards: { ...s.cards, [self]: { ...src, owner: me } } };
      return conditionHolds(asMe, self, cond, item.paidWithSoul, item.catalyzed, db);
    }
    return conditionHolds(s, self, cond, item.paidWithSoul, item.catalyzed, db);
  };
  // BS26 อิลลูชันมิเรอร์: "คู่แข่ง" ของผลฮิตเปลี่ยนเป็น "เรา"
  const opp = item.mirrored ? me : opponentOf(me);
  // อัลติเมทไม่ใช่สปิริต: บรรทัดเอฟเฟกต์ที่ไม่พูดถึงอัลติเมท "สปิริต" = สปิริต + เบรฟ (การ์ดนี้เองยังนับ เช่น "อัลติเมทนี้")
  // ตัวกรองของ step ที่ระบุ 'ultimate' เอง ("สปิริต/อัลติเมท" ในบรรทัดที่มีสปิริตเดี่ยว ๆ ด้วย) = รวมอัลติเมท
  const stepTypes = (step as { filter?: { types?: string[] } }).filter?.types;
  const spiritsOnly = !stepTypes?.includes('ultimate') && !(step as { ultBy?: StaticSource }).ultBy && itemSpiritsOnly(ctx, item);
  const spiritLike = (id: string) => {
    const d = db.get(s.cards[id]!.cardNo);
    return isSpiritCard(s, db, id) && !(spiritsOnly && d.type === 'ultimate' && id !== self);
  };
  /** เอฟเฟกต์นี้ส่งผลถึงการ์ดนี้ได้ (ไม่ติด Ultra Shield ฯลฯ) */
  // ทุกจุดเรียกหลังกรองเป้าตามเอฟเฟกต์แล้ว: ถูกกัน = การ์ดนี้ควรโดนแต่ Shield กันไว้ → เรืองแสงการ์ดที่ให้ Shield
  // BS11 โฮมุระแมนดริล: [เอฟเฟกต์ทำลาย BP] ของการ์ดที่ระบุ ขอบเขต +N และ Ultra Shield ป้องกันไม่ได้
  // P13 แฮมเมอร์เบรก: เอฟเฟกต์ BP+ ของฝ่ายนี้ไม่ทำงานในเทิร์นนี้
  if (s.noBpPlus?.turn === s.turn && s.noBpPlus.player === me && (step.do === 'buffSelf' || step.do === 'buffChosen' || step.do === 'buffAllies' || step.do === 'buffAlliesNow') && step.amount > 0) return;
  const bpBoost =
    (step.do === 'destroyChosenOpponent' || step.do === 'destroyAllOpponent') && step.filter.maxBp !== undefined && s.cards[self]
      ? boostCapped(item, bpDestroyBoostFor(s, db, self))
      : null;
  // เอฟเฟกต์ของเบรฟเอง (ไม่ใช่ [รวมร่าง] ที่ให้ผู้รวมร่าง) = เอฟเฟกต์ของเบรฟ แม้รวมร่างอยู่ (ยอร์มุนกันด์: ไม่รับผลสปิริต/เมจิค แต่ "เมื่อเบรฟนี้ถูกอัญเชิญ" ยังโดน)
  const asBrave = ownBraveEffect(ctx, item);
  const hits = (id: string) => {
    // BS19 วอล-คูกา: เบรฟที่รวมร่างกับการ์ดนั้นไม่ถูกทำลาย
    if (step.do === 'destroyOpponentBrave' || step.do === 'destroyAllOpponentBraves') {
      const host = PLAYERS.flatMap((p) => s.players[p].field).find((h) => s.cards[h]!.braves.includes(id));
      const guard = host && !effectsNegated(s, db, host) ? db.get(s.cards[host]!.cardNo).abilities.find((a) => a.kind === 'bravesIndestructible' && !a.braves && a.levels.includes(cardLevel(s, db, host))) : undefined;
      if (host && guard) {
        emitStatic(ctx, { cardId: host, source: guard.source });
        return false;
      }
      if (host && s.cards[host]!.owner !== me) {
        const g2 = staticSources(s, db, [s.cards[host]!.owner], 'bravesIndestructible').find((x) => {
          const a = db.get(s.cards[x.cardId]!.cardNo).abilities.find((y) => y.kind === 'bravesIndestructible' && y.source === x.source);
          return a?.kind === 'bravesIndestructible' && !!a.braves && conditionHolds(s, x.cardId, a.if, false, false, db) && (!a.braves.family || db.get(s.cards[id]!.cardNo).family.includes(a.braves.family));
        });
        if (g2) {
          emitStatic(ctx, g2);
          return false;
        }
      }
    }
    if (bpBoost?.pierce && s.cards[id]?.owner !== me) return true;
    const blocker = effectBlocker(s, db, item.sourceId, id, { asBrave, controller: me });
    emitStatic(ctx, blocker);
    if (blocker !== null) return false;
    // BS27 สตีมสเนค: สปิริตของคู่แข่งที่ตรงตัวกรองไม่เสื่อมสภาพโดยเอฟเฟกต์ของเรา
    if (EXHAUST_STEPS.has(step.do) || step.do === 'opponentExhaustsOwn') {
      // การ์ดของคู่แข่ง = รวม exhaustImmuneAllies · การ์ดของเราเอง = เฉพาะเมจิคบนฟิลด์ (เฟลมฟิลด์: เอฟเฟกต์ของใครก็เสื่อมสภาพไม่ได้)
      const ex = s.cards[id]?.owner !== me && step.do !== 'opponentExhaustsOwn' ? exhaustImmuneSource(s, db, id) : fieldLockSource(s, db, id, 'noExhaust');
      if (ex) {
        emitStatic(ctx, ex);
        return false;
      }
    }
    // BS12 ฮาคุไร: สปิริตเผ่าที่ระบุของคู่แข่งจะไม่กลับขึ้นมือ/เข้ากองจากบนฟิลด์โดยเอฟเฟกต์ของเรา
    if (BOUNCE_STEPS.has(step.do) && !(step.do === 'opponentTotalBp' && step.action !== 'bounce')) {
      const im = s.cards[id]?.owner !== me ? bounceImmuneSource(s, db, id, s.cards[item.sourceId] ? db.get(s.cards[item.sourceId]!.cardNo).type : undefined) : fieldLockSource(s, db, id, 'noBounce');
      if (im) {
        emitStatic(ctx, im);
        return false;
      }
    }
    return true;
  };
  /** BS23 เซฟิโร-แอรีส Lv3: คอร์บนสปิริตนี้นำออกไม่ได้ (ขึ้นป้ายเอฟเฟกต์ถาวร) */
  const coreLocked = (id: string): boolean => {
    const l = coreTakeLock(s, db, id);
    if (l) emitStatic(ctx, l);
    return !!l;
  };
  /** ตัวกรองตัวเลือก: สปิริตที่คอร์นำออกได้ (ไม่ขึ้นป้าย) */
  const coreFree = (id: string): boolean => !coreTakeLock(s, db, id);
  /** การ์ดของคู่แข่งที่เรานำคอร์ออกได้ (ไม่ใช่ "คอร์จะไม่ถูกนำออกโดยคู่แข่ง" · ไม่ขึ้นป้าย) */
  const oppCoreFree = (id: string): boolean => coreFree(id) && !coreRemovalImmune(s, db, id);
  /** การ์ดในแทรชที่เอฟเฟกต์ส่งผลได้ (เทปเปคิวอลล์ไม่รับผล) */
  // การ์ดที่อยู่ในสถานะรอ (card.waiting) ยังไม่อยู่ในแทรช = ไม่โดน "การ์ดในแทรชไม่รับผลเอฟเฟกต์" (ป่าหินหน้ายักษ์ / เมียวโอสยบมาร · ルールマニュアル Ver.17.0 待機状態)
  const inTrashOk = (id: string) => !!s.cards[id]?.waiting || !trashImmune(db, s, id);
  /** BS12 ทรูธ-อีเด็น: การ์ดที่ต้องจ่ายคอสต์อย่างน้อย N อัญเชิญไม่จ่ายคอสต์ไม่ได้ */
  /** อัลติเมทที่อัญเชิญด้วยเอฟเฟกต์ต้องผ่านเงื่อนไขอัญเชิญ เว้นแต่เอฟเฟกต์ระบุว่าไม่สนเงื่อนไข (เจ้าของโปรเจกต์กำหนด) */
  // การห้ามอัญเชิญ (summonBans / โคโตเนะ) ใช้กับทุกการอัญเชิญ รวม "โดยไม่สนเงื่อนไขอัญเชิญ"
  const conditionOk = (id: string, ignore?: boolean) => !effectSummonBanned(s, db, id) && (ignore || effectSummonConditionOk(s, db, id, !!item.isBurst));
  const freeSummonOk = (id: string, ignore?: boolean) => !db.get(s.cards[id]!.cardNo).abilities.some((a) => a.kind === 'minSummonPay' || a.kind === 'summonDiscardCost') && !freeSummonBanSource(s, db, id) && conditionOk(id, ignore);
  /**
   * Dispersion: เมจิคของเราที่เล็งเป้าการ์ดคู่แข่ง 1 ตัว ระหว่างที่ไรกะโจมตี/ป้องกัน = เล็งได้ N ตัว
   * คืน true ถ้าขยายแล้ว (step ใหม่เข้าคิวแทน)
   */
  const disperse = (count: number, st: Step & { dispersed?: true }): boolean => {
    // กติกา 14 Dispersion: เฉพาะเมจิค 1 เป้า, เอฟเฟกต์จากเบิร์สกระจายไม่ได้ (แฟลชที่จ่ายต่อจากเบิร์สกระจายได้: isBurst ถูกล้างตอนจ่าย)
    if (count !== 1 || st.dispersed || item.controller !== me || item.isBurst) return false;
    const src = s.cards[item.sourceId];
    if (!src) return false;
    const srcDef = db.get(src.cardNo);
    // เมจิค หรือสปิริตที่ใช้เป็นเมจิค (เจ้าของโปรเจกต์กำหนด)
    if (srcDef.type !== 'magic' && !item.asMagic) return false;
    // ข้อ 11: เล็งหลายเป้าพร้อมกัน ("อย่างละ 1 ตัว" / "นอกจากนั้น") กระจายไม่ได้
    if (srcDef.abilities.some((a) => a.kind === 'magic' && a.noDispersion)) return false;
    // ข้อ 1: เฉพาะเอฟเฟกต์ที่เล็งสปิริต/อัลติเมท (เบรฟที่ยืนเดี่ยวนับเป็นสปิริต) · เล็งเน็กซัส กระจายไม่ได้
    const types = 'filter' in st ? (st.filter as CardFilter | undefined)?.types : undefined;
    if (types && types.some((t) => t !== 'spirit' && t !== 'ultimate' && t !== 'brave')) return false;
    const n = dispersionCount(s, db, me);
    if (n <= 1) return false;
    item.steps.unshift({ ...st, count: n, dispersed: true } as Step);
    return true;
  };

  /** การ์ดที่เลือกได้จาก "ในมือ": ไม่รวมการ์ดนอกมือ เว้นแต่ตัวกรองระบุ withShown ("ในมือ/นอกมือ") */
  // BS24 ไบรเวอร์: การ์ดอัลติเมทในมือที่ถือว่าเป็นการ์ดสปิริตตอนใช้ Summon Bolt
  const boltAsSpirit = (id: string, f: CardFilter): boolean =>
    !!f.types?.includes('spirit') &&
    db.get(s.cards[id]!.cardNo).abilities.some((a) => a.kind === 'alsoSpiritInHand' && a.summonBoltOnly) &&
    s.players[me].hand.includes(id) &&
    matchesFilter(s, db, id, { ...f, types: [...f.types, 'ultimate'] });
  const handPool = (p: PlayerId, st: Step): string[] => ('filter' in st && st.filter && (st.filter as CardFilter).withShown ? s.players[p].hand : handCards(s, p));
  // BS27 ห้าปราชญ์จักรพรรดิมังกร: "การ์ดนี้ในมือ อัญเชิญในฐานะคอสต์ N ได้" = การอัญเชิญจากมือทุกทาง (ไม่จำกัดวิธี) ตรวจตัวกรองคอสต์ด้วยคอสต์ N ได้
  const handAsCost = (id: string): number | null => {
    const a = db.get(s.cards[id]!.cardNo).abilities.find((x) => x.kind === 'summonAsCost');
    return a?.kind === 'summonAsCost' && s.players[s.cards[id]!.owner].hand.includes(id) ? a.cost : null;
  };
  /** ตรงตัวกรองเฉพาะเมื่อใช้คอสต์ N (คอสต์เดิมไม่ตรง) */
  const onlyAsCost = (id: string, f: CardFilter): boolean => {
    const n = handAsCost(id);
    if (n === null || (f.maxCost === undefined && f.minCost === undefined && f.cost === undefined) || matchesFilter(s, db, id, f)) return false;
    if ((f.maxCost !== undefined && n > f.maxCost) || (f.minCost !== undefined && n < f.minCost) || (f.cost !== undefined && n !== f.cost)) return false;
    return matchesFilter(s, db, id, { ...f, maxCost: undefined, minCost: undefined, cost: undefined });
  };
  const handSummonMatch = (id: string, f: CardFilter): boolean => matchesFilter(s, db, id, f) || onlyAsCost(id, f);

  // BS07 "ต่อจำนวน ...": คูณจำนวน/ค่าก่อนทำ (ได้ 0 = ไม่ทำ)
  // BSC04 เน-รันเทล: "BP ไม่เกินสปิริตนี้" = BP ปัจจุบันของการ์ดนี้ตอนทำ step
  if ('filter' in step && step.filter && (step.filter as CardFilter).maxBpSelf) {
    const { maxBpSelf: _m, ...f } = step.filter as CardFilter;
    void _m;
    item.steps.unshift({ ...step, filter: { ...f, maxBp: onField(ctx, self) ? currentBp(s, db, self) : 0 } } as Step);
    return;
  }
  // BSC06 เทพมารศักดิ์สิทธิ์: "คอสต์ไม่เกินจำนวนคอร์ในไลฟ์เรา" = จำนวนตอนทำ step
  if ('filter' in step && step.filter && (step.filter as CardFilter).maxCostLife) {
    const { maxCostLife: _l, ...f } = step.filter as CardFilter;
    void _l;
    item.steps.unshift({ ...step, filter: { ...f, maxCost: s.players[me].life.length } } as Step);
    return;
  }
  if ('per' in step && step.per) {
    const k = countPer(ctx, item, step.per);
    if (k <= 0) return;
    const { per: _p, ...rest } = step;
    // BS24 อัลติเมท กริฟฟอน "U Trigger ทำงานเพิ่มตามจำนวนเจ็มม่วง": ก่อน U Trigger ที่เพิ่มแต่ละครั้ง ตรวจจำนวนเจ็มใหม่ (Q193622: 「その都度、自分の紫のシンボルの数が追加回数以上あるかを確認します」)
    // และ U Trigger ครั้งก่อน + เอฟเฟกต์ที่เกิดจากมัน (เช่น ไฮเปอร์โนวา-ดราก้อน เจ็มอัลติเมท +1) ทำจบก่อนครั้งถัดไป (Q193592) = ครั้งถัดไปเป็นเอฟเฟกต์แยกต่อท้าย
    // (ผู้เล่นรายงาน 86.9.1: เดิมนับจำนวนครั้งตอนเริ่มครั้งเดียว เจ็มที่ไฮเปอร์โนวาเพิ่มระหว่างนั้นไม่นับ)
    if (rest.do === 'uTrigger') {
      const at = (rest as { repeatAt?: number }).repeatAt ?? 1;
      if (k < at) return;
      const { repeatAt: _r, ...once } = rest as typeof rest & { repeatAt?: number };
      void _r;
      // ใส่ครั้งถัดไปไว้หลังเอฟเฟกต์นี้ก่อน: trigger ที่เกิดจาก U Trigger ครั้งนี้ (queueRightAfterCurrent) แทรกหน้ามันเอง
      s.queue.splice(1, 0, { controller: me, sourceId: item.sourceId, ...(item.source !== undefined ? { source: item.source } : {}), steps: [{ ...step, repeatAt: at + 1 } as Step], paidWithSoul: false, trashWhenDone: false, announce: false, started: true });
      item.steps.unshift(once as Step);
      return;
    }
    // BS23 เพอร์ซิอุส: เลือกทำซ้ำ k ครั้ง (ถามทีละครั้ง)
    if (rest.do === 'chooseOne') {
      item.steps.unshift(...Array.from({ length: k }, () => rest as Step));
      return;
    }
    const scaled = (
      rest.do === 'buffSelf' || rest.do === 'battleLifeIfBlocked' || rest.do === 'debuffAllOpponent' ? { ...rest, amount: rest.amount * k } : rest.do === 'summonFromHandFree' || rest.do === 'trashCoresToSelf' ? { ...rest, max: (rest.max ?? 1) * k } : { ...rest, count: ((rest as { count?: number }).count ?? 1) * k }
    ) as Step;
    item.steps.unshift(scaled);
    return;
  }
  // BS21 แบท-บันนี่เกิร์ล: ผู้เล่นทุกคนนำคอร์ในแทรชไปวางบนฟิลด์/รีเสิร์ฟไม่ได้
  if (TRASH_CORE_STEPS.has(step.do)) {
    const lock = trashCoreLockSource(s, db);
    if (lock) {
      emitStatic(ctx, lock);
      return;
    }
  }
  // BS20 เมสเซนเจอร์: "คอสต์ต่ำกว่าสปิริตนี้" = แปลงเป็น maxCost ตอนเอฟเฟกต์ทำงาน
  if ('filter' in step && step.filter && (step.filter as CardFilter).costBelowSelf) {
    const f = step.filter as CardFilter;
    if (!s.cards[self] || !onField(ctx, self)) return;
    item.steps.unshift({ ...step, filter: { ...f, costBelowSelf: undefined, maxCost: Math.min(f.maxCost ?? Infinity, fieldCost(s, db, self) - 1) } } as Step);
    return;
  }
  // "ที่ไม่ใช่สปิริตนี้"
  if ('filter' in step && step.filter && (step.filter as CardFilter).notSelf) {
    const f = step.filter as CardFilter;
    item.steps.unshift({ ...step, filter: { ...f, notSelf: undefined, excludeIds: [...(f.excludeIds ?? []), self] } } as Step);
    return;
  }
  // "ทีมเดียวกันกับสปิริตนี้/สปิริตที่...": แปลงเป็นชื่อทีมจริงก่อน
  if ('filter' in step && step.filter && ((step.filter as CardFilter).sameTeamAs || (step.filter as CardFilter).sameFamilyAs || (step.filter as CardFilter).sameColorAsSymbols)) {
    item.steps.unshift({ ...step, filter: withTeamOf(s, db, step.filter as CardFilter, self, item.subjectId, item.uTriggerCardId) } as Step);
    return;
  }

  switch (step.do) {
    case 'draw': {
      if (!holds(step.if)) return;
      if (gainLocked(ctx, item.sourceId)) return;
      // BS23 มิโนทอรอส: เราจั่วการ์ดด้วย Rush
      if ((item.inRush ?? 0) > 0 && step.count > 0 && !step.libAsked && s.players[me].deck.length > 0) {
        const batch = newBatch(ctx);
        for (const id of [...s.players[me].field]) queueTriggers(ctx, id, 'ownRushDraw', batch);
      }
      // BSC05 ฟลาม X: เทิร์นนี้จั่วการ์ดไม่ได้
      if ((s.drawBans ?? []).some((b) => b.player === me && b.turn === s.turn)) return;
      // BS15 หอสมุดคัมภีร์ Lv2: แอทแท็คสเต็ปของเรา จั่วด้วยเอฟเฟกต์เมจิคของเรา → สามารถเสื่อมสภาพเน็กซัสนี้ เพื่อจั่ว 2 เท่า (ไม่ซ้อน = ถามครั้งเดียว)
      if (!step.libAsked && step.count > 0 && s.phase === 'attack' && s.turnPlayer === me && s.cards[item.sourceId] && db.get(s.cards[item.sourceId]!.cardNo).type === 'magic') {
        const lib = staticSources(s, db, [me], 'magicDrawDouble').find((x) => s.cards[x.cardId]!.state === 'refresh');
        if (lib) {
          item.steps.unshift({
            do: 'chooseOne',
            options: [
              { label: `เสื่อมสภาพ${db.get(s.cards[lib.cardId]!.cardNo).name} เพื่อจั่ว 2 เท่า`, steps: [{ do: 'exhaustCard', cardId: lib.cardId }, { ...step, count: step.count * 2, libAsked: true }] },
              { label: 'ไม่ใช้ (จั่วตามปกติ)', steps: [{ ...step, libAsked: true }] },
            ],
          });
          return;
        }
      }
      const before = s.players[me].hand.length;
      const total = step.count * (step.perLifeLost ? (item.lifeLost ?? 0) : 1);
      for (let i = 0; i < total; i++) drawCard(ctx, me, true, !!step.fromBottom);
      const n = s.players[me].hand.length - before;
      // คิชูด็อก: จั่วตั้งแต่ 2 ใบในครั้งเดียวโดยเอฟเฟกต์ → การ์ดบนสนามและในมือทั้งหมดของฝ่ายนี้ไปใต้สุดเด็ค
      // การ์ดที่รอ (待機状態 · ถูกทำลายในเอฟเฟกต์เดียวกัน เช่น ชิฟฟอนทำลายแล้วจั่ว) ใช้ได้เฉพาะเอฟเฟกต์ที่เกี่ยวกับการถูกทำลาย/ออกจากสนาม
      // = คิชูด็อกที่รอไม่ทำงาน (กฎทางการ Ver.17.0 「待機状態の統一」 · ผู้เล่นรายงาน 86.11.1)
      if (punishMultiDraw(ctx, n, me)) return;
      // "เมื่อมือของคู่แข่งเพิ่มขึ้นโดยเอฟเฟกต์" ตรวจรวมที่ noteHandGains (ทุกทางที่การ์ดขึ้นมือ ไม่ใช่แค่การจั่ว)
      return;
    }

    case 'exhaustOpponent': {
      if (step.count < 1 || !holds(step.if)) return;
      // BS20 ชิชิกุย: BP ไม่เกิน BP ของการ์ดต้นเหตุ (ผู้โจมตี)
      if (step.maxBpFrom) {
        const sid = item.subjectId;
        if (!sid || !s.cards[sid]) return;
        item.steps.unshift({ ...step, maxBpFrom: undefined, filter: { ...(step.filter ?? {}), maxBp: currentBp(s, db, sid) } });
        return;
      }
      if (disperse(step.count, step)) return;
      // Charge: เอฟเฟกต์เสื่อมสภาพคู่แข่งของเรา จำนวนตัว + (คามุย-ฮายาเตะ)
      if (!step.charged) {
        const bonus = chargeBonus(s, db, me, 'exhaustCountBoost');
        if (bonus > 0) {
          item.steps.unshift({ ...step, count: step.count + bonus, charged: true });
          return;
        }
      }
      if (s.cards[self]?.battleExhaustUlt && onField(ctx, self) && !(step.filter?.types ?? []).includes('ultimate')) {
        item.steps.unshift({ ...step, filter: { ...(step.filter ?? {}), types: [...(step.filter?.types ?? ['spirit', 'brave']), 'ultimate'] } });
        return;
      }
      const pool = step.anySide ? [...s.players[me].field, ...s.players[opp].field] : s.players[opp].field;
      const candidates = pool.filter(
        // อิมาจินเบรฟไม่รับเอฟเฟกต์เสื่อมสภาพ (กติกา 17 ข้อ 5)
        (id) =>
          spiritLike(id) &&
          (s.cards[id]!.state === 'refresh' || !!step.designateAny) &&
          !step.exclude?.includes(id) &&
          !isImagine(db.get(s.cards[id]!.cardNo)) &&
          (!step.filter || matchesFilter(s, db, id, step.filter)) &&
          (s.cards[id]!.owner === me || hits(id)),
      );
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: `เลือกสปิริต${step.anySide ? '' : 'ของคู่แข่ง'}ที่จะเสื่อมสภาพ (${step.count} ตัว)`, candidates, step });
      return;
    }

    case 'exhaustAllOpponent': {
      if (!holds(step.if)) return;
      let pool = step.bothSides ? [...s.players[me].field, ...s.players[opp].field] : s.players[opp].field;
      {
        const g = kageAllGate(ctx, item, step, pool.filter((id) => s.cards[id]!.owner === opp && spiritLike(id) && s.cards[id]!.state === 'refresh' && matchesFilter(s, db, id, step.filter) && hits(id)));
        if (g === 'asked') return;
        if (g) pool = [g.only];
      }
      for (const id of pool) {
        if (spiritLike(id) && s.cards[id]!.state === 'refresh' && matchesFilter(s, db, id, step.filter) && (s.cards[id]!.owner === me || hits(id))) {
          s.cards[id]!.state = 'exhausted';
          emit(ctx, { type: 'exhausted', cardId: id });
          queueExhaustTriggers(ctx, id);
        }
      }
      return;
    }

    case 'millSelf': {
      if (millBlocked(s, db)) {
        if (step.count > 0 && s.players[me].deck.length > 0) emitStatic(ctx, noMillSources(s, db));
        return;
      }
      const deck = s.players[me].deck;
      const ids = deck.splice(0, Math.min(capMillAll(ctx, me, step.count), deck.length));
      if (ids.length === 0) return;
      noteMillAll(ctx, me, ids.length);
      s.players[me].trashCards.push(...ids);
      item.milled = ids;
      emit(ctx, { type: 'milled', player: me, cardIds: ids });
      queueMilledAny(ctx, ids, selfOf(ctx, item));
      queueOppSelfMilled(ctx, me);
      return;
    }

    case 'removeOpponentCores': {
      if (!holds(step.if)) return;
      // จำนวนเม็ดตามสปิริตเผ่าของเรา / ตามคอร์บนสปิริตนี้: แปลงเป็นจำนวนตายตัวก่อน
      if (step.countPerMilled) {
        const n = (item.milled ?? []).filter((id) => matchesFilter(s, db, id, step.countPerMilled!)).length;
        if (n * step.count === 0) return;
        item.steps.unshift({ ...step, count: n * step.count, countPerMilled: undefined });
        return;
      }
      if (step.countPerAllyFamily || step.countPerSelfCore) {
        const n = step.countPerAllyFamily
          ? s.players[me].field.filter((id) => spiritLike(id) && db.get(s.cards[id]!.cardNo).family.includes(step.countPerAllyFamily!)).length
          : onField(ctx, self)
            ? s.cards[self]!.cores.length
            : 0;
        if (n * step.count === 0) return;
        item.steps.unshift({ ...step, count: n * step.count, countPerAllyFamily: undefined, countPerSelfCore: undefined });
        return;
      }
      if (step.count < 1) return;
      // "…บนสปิริตของคู่แข่ง 1 ตัว" (Q28699): ตัวคูณที่เพิ่ม count = คอร์หลายเม็ดจากเป้าเดียว
      if (step.oneTarget && step.count > 1) {
        item.steps.unshift({ ...step, count: 1, perPick: (step.perPick ?? 1) * step.count });
        return;
      }
      // Charge: เอฟเฟกต์ถอดคอร์ลงรีเสิร์ฟของเรา ถอดเพิ่ม (ไลท์นิ่ง-ชิออน)
      if (!step.charged && (step.to ?? 'reserve') === 'reserve' && !step.untilOne && !step.opponentChooses) {
        const bonus = chargeBonus(s, db, me, 'coreRemovalBoost');
        if (bonus > 0) {
          item.steps.unshift((step.perPick ?? 1) > 1 || step.count === 1 ? { ...step, perPick: (step.perPick ?? 1) + bonus, charged: true } : { ...step, count: step.count + bonus, charged: true });
          return;
        }
      }
      const candidates = s.players[opp].field.filter(
        (id) =>
          (step.filter?.types ? true : spiritLike(id)) &&
          hits(id) &&
          s.cards[id]!.cores.length > (step.untilOne ? 1 : 0) &&
          // กติกา 07 ข้อ 4: โซลคอร์ไม่ถูกนำไปวอยด์ → ตัวที่เหลือแต่โซลคอร์ไม่ใช่เป้า (เคยวนเลือกไม่จบ · แอสเคลปิโอซ REVIVAL 86.8.6)
          (step.to !== 'void' || s.cards[id]!.cores.some((c) => !s.cores[c]!.isSoul)) &&
          (!step.filter || matchesFilter(s, db, id, step.filter)) &&
          !coreRemovalImmune(s, db, id),
      );
      // BS09 เฮล-สคัล / BS10 มุโดว: เลือกคอร์ในรีเสิร์ฟ / แทรชของคู่แข่งได้ด้วย (กองคอร์เป็นตัวเลือกหนึ่งในหน้าแบ่งคอร์)
      const pileFrom: 'reserve' | 'trash' | null = step.withReserve ? 'reserve' : step.withTrash ? 'trash' : null;
      // 2VS2: กองของคู่แข่งแต่ละคนเป็นตัวเลือกแยกกัน (เลือกจากของทั้งสองคนรวมกัน: กติกา 15 ข้อ 8) · id "pile:<กอง>:<ฝั่ง>[:1]"
      const piles = pileFrom
        ? seatsOf(s, opp).map((seat) => {
            const z = zonesOf(s, opp, seat);
            const cap = (pileFrom === 'reserve' ? z.reserve : z.trashCores).filter((c) => (step.to ?? 'reserve') !== 'void' || !s.cores[c]!.isSoul).length;
            return { id: `pile:${pileFrom}:${opp}${seat ? ':1' : ''}`, cap };
          })
        : [];
      const pileCap = piles.reduce((n, p) => n + p.cap, 0);
      if (candidates.length === 0 && pileCap === 0) return;
      // หลายเม็ด (ทีละ 1 เม็ดต่อการเลือก): แบ่งจำนวนให้แต่ละตัวทีเดียว แล้วส่งออกพร้อมกัน (เจ้าของโปรเจกต์กำหนด)
      if (!step.untilOne && (step.perPick ?? 1) === 1 && (step.count > 1 || pileCap > 0)) {
        const to = step.to ?? 'reserve';
        // กติกา 07 ข้อ 4: โซลคอร์ไม่ถูกนำไปวอยด์
        const caps: Record<string, number> = Object.fromEntries(
          candidates.map((id) => [id, Math.min(step.distinct ? 1 : Infinity, s.cards[id]!.cores.filter((c) => to !== 'void' || !s.cores[c]!.isSoul).length)]),
        );
        for (const p of piles) if (p.cap > 0) caps[p.id] = p.cap;
        const usable = [...candidates, ...piles.filter((p) => p.cap > 0).map((p) => p.id)].filter((id) => caps[id]! > 0);
        const total = Math.min(step.count, usable.reduce((n, id) => n + caps[id]!, 0));
        if (total === 0) return;
        const where = to === 'trash' ? 'แทรช' : to === 'void' ? 'วอยด์' : 'รีเสิร์ฟ';
        ask(
          ctx,
          item,
          {
            kind: 'distribute',
            prompt: `เลือกคอร์บนสปิริต/อัลติเมท${step.opponentChooses ? 'ของตัวเอง' : 'ของคู่แข่ง'}${pileFrom ? ` (หรือคลิกช่อง${pileFrom === 'reserve' ? 'รีเสิร์ฟ' : 'แทรช'}คู่แข่ง)` : ''}ที่จะส่งไป${where} รวม ${total} เม็ด`,
            candidates: usable,
            caps: Object.fromEntries(usable.map((id) => [id, caps[id]!])),
            total,
            to,
            step,
          },
          step.opponentChooses ? opp : me,
        );
        return;
      }
      const prompt = step.untilOne
        ? 'เลือกสปิริต/อัลติเมทของคู่แข่งที่จะส่งคอร์ไปรีเสิร์ฟจนเหลือ 1 เม็ด'
        : `เลือกสปิริต/อัลติเมท${step.opponentChooses ? 'ของตัวเอง' : 'ของคู่แข่ง'}ที่จะส่งคอร์ ${step.perPick ?? 1} เม็ดไป${step.to === 'trash' ? 'แทรช' : step.to === 'void' ? 'วอยด์' : 'รีเสิร์ฟ'} (อีก ${step.count} ครั้ง)`;
      ask(ctx, item, { kind: 'card', prompt, candidates, step }, step.opponentChooses ? opp : me);
      return;
    }

    case 'exhaustOpponentTotalBp': {
      const candidates = s.players[opp].field.filter(
        // ตัวที่ไม่รับผลเอฟเฟกต์ของการ์ดนี้ (ชิโมะคาเสะ ฯลฯ) เลือกไม่ได้
        (id) => spiritLike(id) && s.cards[id]!.state === 'refresh' && currentBp(s, db, id) <= step.maxTotal && hits(id),
      );
      if (candidates.length === 0 || step.final) return;
      askBudget(ctx, item, candidates, step, `เลือกสปิริตของคู่แข่งที่จะเสื่อมสภาพ (BP รวมไม่เกิน ${step.maxTotal.toLocaleString()})`, 'BP', step.maxTotal, (id) => currentBp(s, db, id));
      return;
    }

    case 'bounceOpponent': {
      if (!holds(step.if)) return;
      if (step.maxCostMealtiply) {
        item.steps.unshift({ ...step, maxCostMealtiply: undefined, filter: { ...step.filter, maxCost: item.mealtiplyTotal ?? 0 } });
        return;
      }
      if (step.countPerAllyFamily) {
        const n = s.players[me].field.filter((id) => spiritLike(id) && db.get(s.cards[id]!.cardNo).family.includes(step.countPerAllyFamily!)).length;
        if (n === 0) return;
        item.steps.unshift({ ...step, count: n * (step.count ?? 1), countPerAllyFamily: undefined, if: undefined });
        return;
      }
      if ((step.count ?? 1) < 1) return;
      if (!step.anySide && disperse(step.count ?? 1, step)) return;
      let filter = step.filter;
      if (step.costFrom === 'self') {
        if (!onField(ctx, self)) return;
        filter = { ...filter, maxCost: fieldCost(s, db, self) };
      } else if (step.costFrom === 'subject') {
        if (!item.subjectId || !s.cards[item.subjectId]) return;
        filter = { ...filter, maxCost: db.get(s.cards[item.subjectId]!.cardNo).cost };
      } else if (step.costFrom === 'chosen') {
        if (!item.chosenId || !s.cards[item.chosenId]) return;
        filter = { ...filter, maxCost: db.get(s.cards[item.chosenId]!.cardNo).cost };
      }
      if (step.bpFrom === 'subject') {
        if (!item.subjectId || !onField(ctx, item.subjectId)) return;
        filter = { ...filter, maxBp: currentBp(s, db, item.subjectId) };
      } else if (step.bpFrom === 'self') {
        // BS23 ลูนาเทค: BP ไม่เกิน BP ของสปิริตนี้
        if (!onField(ctx, self)) return;
        filter = { ...filter, maxBp: currentBp(s, db, self) };
      }
      const pool = step.anySide ? [...s.players[me].field, ...s.players[opp].field] : s.players[opp].field;
      const candidates = superlative(ctx, pool.filter((id) => matchesFilter(s, db, id, plainFilter(filter)) && hits(id)), filter);
      if (candidates.length === 0) return;
      const where = step.to === 'deckBottom' ? 'ไปไว้ใต้สุดเด็ค' : step.to === 'deckTop' ? 'ไปไว้บนสุดเด็ค' : 'กลับขึ้นมือ';
      ask(ctx, item, { kind: 'card', prompt: `เลือกการ์ด${step.anySide ? '' : 'ของคู่แข่ง'}ที่จะนำ${where}`, candidates, step: { ...step, filter, costFrom: undefined, bpFrom: undefined } });
      return;
    }

    case 'bounceAllOpponent':
      if (!holds(step.if)) return;
      {
        let ids = s.players[opp].field.filter((id) => matchesFilter(s, db, id, step.filter) && hits(id));
        // BSC05 นานากะ แกรนด์บลู: ของผู้เล่นทุกคน (ของเรากลับขึ้นมือเราก่อน)
        if (step.bothSides && step.to === undefined) {
          const mine = s.players[me].field.filter((id) => matchesFilter(s, db, id, step.filter));
          for (const id of mine) returnCard(ctx, id, 'hand');
        }
        // Q955–957: Kagemusha ใช้กับเอฟเฟกต์ "…ทั้งหมด" ได้
        {
          const g = kageAllGate(ctx, item, step, ids);
          if (g === 'asked') return;
          if (g) ids = [g.only].filter((id) => matchesFilter(s, db, id, step.filter) && hits(id));
        }
        if (step.to === 'deckBottom') {
          // BS11 แปดเก็นจิ: ใต้สุดเด็คโดยเรียงลำดับได้ (รวมเบิร์สที่เซ็ทอยู่) ผู้ใช้เอฟเฟกต์เรียง
          const all = [...ids];
          const burst = s.players[opp].burst;
          if (step.withBurst && burst && !burstProtectSource(s, db, opp)) {
            emit(ctx, { type: 'cardsRevealed', player: opp, cardIds: [burst] }); // Q470
            s.players[opp].burst = null;
            s.players[opp].deck.unshift(burst);
            all.push(burst);
          }
          for (const id of ids) returnCard(ctx, id, 'deckTop');
          item.bouncedCount = (item.bouncedCount ?? 0) + ids.length;
          settleWaiting(ctx, ids);
          const onTop = all.filter((id) => s.players[opp].deck.includes(id));
          if (onTop.length > 0) item.steps.unshift({ do: 'toDeckBottom', cardIds: onTop });
          return;
        }
        if (step.to !== 'deckTop' && bounceRedirect(ctx, item, me, ids, item.steps)) {
          item.bouncedCount = (item.bouncedCount ?? 0) + ids.length;
          return;
        }
        for (const id of ids) returnCard(ctx, id, step.to === 'deckTop' ? 'deckTop' : 'hand');
        item.bouncedCount = (item.bouncedCount ?? 0) + ids.length;
        // บนสุดเด็คโดยเรียงลำดับได้ (เซ็นริวดาคุ Soul Drive): ผู้ใช้เอฟเฟกต์เรียง
        if (step.to === 'deckTop') settleWaiting(ctx, ids);
        const onTop = ids.filter((id) => s.players[opp].deck.includes(id));
        if (step.to === 'deckTop' && onTop.length > 1) item.steps.unshift({ do: 'toDeckTop', cardIds: onTop });
      }
      return;

    case 'battleRushWhile': {
      // ไม่ถูกป้องกัน = เฉพาะตอนตัวนี้โจมตี · ห้ามเบิร์ส = ตอนโจมตีหรือป้องกัน
      if (!s.battle || !(s.battle.attackerId === self || (step.effect === 'noBurst' && s.battle.blockers.includes(self)))) return;
      s.battle.rushEffects = [...(s.battle.rushEffects ?? []), { src: self, color: step.color, effect: step.effect, ...(step.by ? { by: step.by } : {}), ...(step.maxLevel !== undefined ? { maxLevel: step.maxLevel } : {}), ...(step.count ? { count: step.count } : {}), player: opp }];
      // เจ็มครบตอนนี้ = Rush ทำงาน (ปลุก "เมื่อ Rush ขาว/เขียวทำงาน" แบบเดียวกับ when ของ Rush)
      if (conditionHolds(s, self, { rush: { color: step.color, count: step.count ?? 1 } }, false, false, db) && (step.color === 'white' || step.color === 'green')) {
        const batch = newBatch(ctx);
        for (const id of [...s.players[me].field]) queueTriggers(ctx, id, step.color === 'white' ? 'allyRushWhite' : 'allyRushGreen', batch, { subject: self });
      }
      syncRushEffects(ctx);
      return;
    }

    case 'battleUnblockable':
      if (s.battle && holds(step.if)) {
        if (step.maxCost !== undefined) s.battle.unblockMaxCost = step.maxCost;
        else if (step.maxLevel !== undefined) s.battle.unblockMaxLevel = step.maxLevel;
        else s.battle.unblockable = step.by ?? 'all';
      }
      return;

    case 'unblockableThisTurn': {
      const n = step.countPerNexus
        ? (['p1', 'p2'] as const).reduce((k, p) => k + s.players[p].field.filter((id) => db.get(s.cards[id]!.cardNo).type === 'nexus').length, 0)
        : (step.count ?? 1);
      if (n < 1) return;
      const candidates = s.players[me].field.filter(
        (id) => spiritLike(id) && matchesFilter(s, db, id, step.filter) && !(s.unblockableTurn ?? []).some((u) => u.cardId === id && u.turn === s.turn),
      );
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: `เลือกสปิริตเราที่จะไม่ถูกป้องกันในเทิร์นนี้ (อีก ${n} ตัว)`, candidates, step: { ...step, count: n, countPerNexus: undefined } });
      return;
    }

    case 'battleNoHandFlash':
      if (s.battle) {
        noteBan('hand', s.battle.noHandFlash === opp, step.while);
        s.battle.noHandFlash = opp;
      }
      if (s.battle && step.all) {
        noteBan('handAll', s.battle.noHandAll === opp, step.while);
        s.battle.noHandAll = opp;
      }
      return;

    case 'battleStaysOnDestroy':
      if (s.battle && holds(step.if)) s.battle.staysOnDestroy = me;
      return;

    case 'useMagicFromHandFree': {
      // กติกา 14 ห้ามเมจิค: ร่ายเมจิคจากในมือ/นอกมือไม่ได้เลย (วัดอรุณ)
      if (magicBanned(s, me, db)) return;
      const candidates = handPool(me, step).filter((id) => {
        const d = db.get(s.cards[id]!.cardNo);
        return !magicBanned(s, me, db, d, !(s.shownCards ?? []).includes(id)) && d.type === 'magic' && d.abilities.some((a) => a.kind === 'magic' && a.timing === 'flash');
      });
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกการ์ดเมจิคในมือที่จะใช้งานไม่จ่ายคอสต์ ([Flash])', candidates, optional: true, skipLabel: 'ไม่ใช้', step });
      return;
    }

    case 'allySoulToTrash': {
      const candidates = s.players[me].field.filter((id) => matchesFilter(s, db, id, step.filter) && s.cards[id]!.cores.some((c) => s.cores[c]!.isSoul) && coreFree(id));
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริตเราที่จะส่ง Soul Core ลงแทรช', candidates, step });
      return;
    }

    // ---------------- BSC02
    case 'winGame':
      endGame(ctx, me, 'effectWin');
      return;

    case 'revealTopToShown': {
      const p = s.players[me];
      const top = p.deck[0];
      if (!top) return;
      emit(ctx, { type: 'cardsRevealed', player: me, cardIds: [top] });
      // ตรงตัวกรอง = วางแสดงนอกมือ (การ์ดอยู่ใน hand + shownCards: กติกา 14 ข้อ 1) · ไม่ตรง = ใต้สุดเด็ค
      if (matchesFilter(s, db, top, step.filter) && !gainLocked(ctx, item.sourceId)) {
        removeFrom(p.deck, top);
        p.hand.push(top);
        s.shownCards = [...(s.shownCards ?? []), top];
        emit(ctx, { type: 'cardToHand', player: me, cardId: top, from: 'deck' });
        // log / หน้าเว็บ: บอกว่าไปอยู่นอกมือ (เดิมขึ้นแค่ "นำขึ้นมือ" ผู้เล่นเข้าใจว่าไม่ได้วางนอกมือ · รายงาน 86.7.3)
        emit(ctx, { type: 'cardShown', player: me, cardId: top });
      } else if (step.elseHand && !gainLocked(ctx, item.sourceId)) {
        removeFrom(p.deck, top);
        p.hand.push(top);
        emit(ctx, { type: 'cardToHand', player: me, cardId: top, from: 'deck' });
      } else item.steps.unshift({ do: 'toDeckBottom', cardIds: [top] });
      return;
    }

    case 'showFromHandAny': {
      const candidates = handCards(s, me).filter((id) => matchesFilter(s, db, id, step.filter));
      item.shownCount = 0;
      if (candidates.length === 0) return;
      askBudget(ctx, item, candidates, step, step.max ? `เลือกการ์ดในมือที่จะวางแสดงนอกมือ (ไม่เกิน ${step.max} ใบ)` : 'เลือกการ์ดในมือที่จะวางแสดงนอกมือ (กี่ใบก็ได้ · ใช้งานได้เหมือนอยู่ในมือจนจบเกม)', 'จำนวน', Math.min(candidates.length, step.max ?? candidates.length, step.maxDeck ? s.players[me].deck.length : candidates.length), () => 1);
      return;
    }

    case 'timingLockChosen': {
      const candidates = s.players[opp].field.filter((id) => spiritLike(id) && hits(id));
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกระบุสปิริตคู่แข่ง 1 ตัว: ในเทิร์นนี้ เอฟเฟกต์ "แอทแท็คสเต็ปของคู่แข่ง" / "เมื่อสปิริตนี้ป้องกัน" ไม่ทำงาน', candidates, step });
      return;
    }

    case 'battleUnblockableLevel':
      if (s.battle && s.battle.attackerId === (step.subject ? item.subjectId : self)) s.battle.unblockLevels = [...(s.battle.unblockLevels ?? []), step.level];
      return;

    // ---------------- BS16
    case 'activateHandBurst': {
      const candidates = handCards(s, me).filter((id) => {
        const d = db.get(s.cards[id]!.cardNo);
        return d.abilities.some((a) => a.kind === 'burst') && matchesFilter(s, db, id, step.filter);
      });
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'สามารถสั่งใช้เอฟเฟกต์เบิร์สของการ์ดในมือ 1 ใบ โดยไม่สนเงื่อนไขเบิร์ส', candidates, optional: true, skipLabel: 'ไม่ใช้', step });
      return;
    }

    case 'noOpponentDestroyTriggers':
      if (step.thisTurn) s.noDestroyTriggersTurn = [...(s.noDestroyTriggersTurn ?? []).filter((t) => t.turn === s.turn), { player: opp, turn: s.turn }];
      else if (s.battle) s.battle.noDestroyTriggers = opp;
      return;

    case 'rageChosenThisTurn':
      if (item.chosenId && onField(ctx, item.chosenId)) s.turnRage = [...(s.turnRage ?? []).filter((t) => t.turn === s.turn), { cardId: item.chosenId, turn: s.turn }];
      return;

    case 'allCoresToSelf': {
      if (!onField(ctx, self)) return;
      let moved = 0;
      for (const id of [...s.players[me].field]) {
        if (id === self || !spiritLike(id) || db.get(s.cards[id]!.cardNo).type === 'ultimate') continue;
        const c = s.cards[id]!;
        // BS23 เซฟิโร-แอรีส Lv3: คอร์บนสปิริตของผู้เล่นทุกคนนำออกไม่ได้ (รวมเอฟเฟกต์ของเราเอง · ผู้เล่นรายงาน 86.7.4)
        const lock = c.cores.length > 0 ? coreTakeLock(s, db, id) : null;
        if (lock) {
          emitStatic(ctx, lock);
          continue;
        }
        // ดาร์คแมทเทอร์ดราก้อน: "คอร์บนสปิริตนี้จะไม่กลายเป็น 0 เม็ดโดยเอฟเฟกต์ของผู้เล่นทุกคน" → เหลือคอร์ไว้ตามขั้นต่ำ
        const floor = coreFloorOf(s, db, id, true);
        const keep = floor ? Math.min(floor.min, c.cores.length) : 0;
        if (c.cores.length <= keep) continue;
        if (keep > 0) emitStatic(ctx, floor!.src);
        const take = c.cores.slice(keep);
        moved += take.length;
        s.cards[self]!.cores.push(...take);
        c.cores = c.cores.slice(0, keep);
      }
      if (moved > 0) {
        emit(ctx, { type: 'coresMoved', player: me, count: moved });
        checkDepletion(ctx);
        item.steps.unshift(...step.then);
      }
      return;
    }

    case 'exhaustSelf':
      if (!onField(ctx, self) || s.cards[self]!.state !== 'refresh') return;
      item.exhaustedBp = currentBp(s, db, self);
      s.cards[self]!.state = 'exhausted';
      emit(ctx, { type: 'exhausted', cardId: self });
      queueExhaustTriggers(ctx, self);
      return;

    case 'onBattleWin':
      if (s.battle && (s.battle.attackerId === self || s.battle.blockers.includes(self))) s.battle.winSteps = [...(s.battle.winSteps ?? []), { cardId: self, controller: me, steps: step.steps }];
      return;

    case 'keepBounceRest': {
      const n = countPer(ctx, item, step.keep);
      const all = s.players[opp].field.filter((id) => { const t = db.get(s.cards[id]!.cardNo).type; return t === 'spirit' || t === 'brave'; });
      const targets = all.filter((id) => hits(id));
      if (targets.length === 0) return;
      if (n <= 0) {
        item.steps.unshift({ do: 'returnCardsTo', cardIds: targets, to: 'deckBottom' });
        return;
      }
      // "คงไว้เท่ากับจำนวนคอสต์" = ต้องเลือกให้ครบ (ผู้เล่นรายงาน 86.6.1: เดิมกด "ไม่เลือก" แล้วส่งกลับทั้งสนาม)
      // การ์ดที่ไม่รับผลเอฟเฟกต์นี้ (ทาเคนาชิ ฯลฯ) เลือกไม่ได้และอยู่บนสนามต่อเอง: เลือกคงไว้จากตัวที่รับผลได้เท่านั้น
      // (ผู้เล่นรายงาน 86.7.5: เดิมนับรวมตัวที่ไม่รับผล → ต้องเลือก 3 แต่เลือกได้แค่ 2 = เกมค้าง)
      const keep = Math.min(n, targets.length);
      if (keep >= targets.length) return;
      askBudget(ctx, item, targets, step,`เลือกสปิริตของคู่แข่งที่จะคงไว้ ${keep} ตัว ที่เหลือกลับไปใต้สุดเด็ค`, 'จำนวน', keep, () => 1, keep);
      return;
    }

    case 'costBoostThisTurn':
      s.turnCostBoosts = [...(s.turnCostBoosts ?? []).filter((t) => t.turn === s.turn), { player: me, turn: s.turn, filter: step.filter, amount: step.amount }];
      return;

    case 'fireAllyDestroyedTriggers': {
      const batch = newBatch(ctx);
      for (const id of [...s.players[me].field]) {
        if (id === self || !matchesFilter(s, db, id, step.filter)) continue;
        queueTriggers(ctx, id, 'destroyed', batch, { level: cardLevel(s, db, id), soulSnapshot: s.cards[id]!.cores.some((c) => s.cores[c]!.isSoul) });
      }
      return;
    }

    case 'drawIfBravesStay': {
      const braves = item.destroyedBraves ?? [];
      if (braves.length === 0) return;
      // ตัดสินใจเรื่องเบรฟ (braveFate) ทำหลังเอฟเฟกต์นี้: ตรวจท้ายคิว
      s.queue.push({ controller: me, sourceId: item.sourceId, steps: [{ do: 'drawIfAnyOnField', cardIds: braves, count: step.count }], paidWithSoul: false, trashWhenDone: false, announce: false });
      return;
    }

    case 'drawIfAnyOnField':
      if (step.cardIds.some((id) => s.cards[id] && s.players[s.cards[id]!.owner].field.includes(id))) item.steps.unshift({ do: 'draw', count: step.count });
      return;

    case 'battleDestroyedCoresToVoid':
      if (s.battle) {
        if (step.bladeOnly) s.battle.destroyedCoresVoidBlade = me;
        else s.battle.destroyedCoresVoid = me;
      }
      return;

    case 'fieldCoreToTrash': {
      const p = s.players[me];
      const cards = ownField(s, me).filter((id) => s.cards[id]!.cores.length > 0);
      const fromReserve = () => {
        const c = [...p.reserve].sort((a, b) => Number(s.cores[a]!.isSoul) - Number(s.cores[b]!.isSoul))[0];
        if (!c) return;
        removeFrom(p.reserve, c);
        p.trashCores.push(c);
        emit(ctx, { type: 'coresPaidToBlock', player: me, count: 1 });
      };
      if (cards.length === 0) return fromReserve();
      ask(ctx, item, {
        kind: 'card',
        prompt: 'ส่งคอร์บนฟิลด์ 1 เม็ดไปแทรชเพื่อป้องกัน: เลือกการ์ดที่จะส่งคอร์' + (p.reserve.length > 0 ? ' หรือส่งจากรีเสิร์ฟ' : ''),
        candidates: cards,
        ...(p.reserve.length > 0 ? { optional: true, skipLabel: 'ส่งคอร์จากรีเสิร์ฟ' } : {}),
        step,
      });
      return;
    }

    case 'trashCoreToVoid': {
      const trash = s.players[me].trashCores;
      const pick = [...trash].sort((a, b) => Number(s.cores[a]!.isSoul) - Number(s.cores[b]!.isSoul)).slice(0, step.count);
      for (const c of pick) {
        removeFrom(trash, c);
        delete s.cores[c];
      }
      return;
    }

    case 'alliesToBottomReveal': {
      const candidates = s.players[me].field.filter((id) => spiritLike(id) && matchesFilter(s, db, id, step.filter));
      if (candidates.length === 0) return;
      askBudget(ctx, item, candidates, step, 'เลือกสปิริตของเรากี่ตัวก็ได้ที่จะกลับไปใต้สุดเด็ค (ไม่เลือก = ไม่ใช้)', 'จำนวน', candidates.length, () => 1);
      return;
    }

    case 'showFromHand': {
      const candidates = [...handCards(s, me), ...(step.fromTrash ? myTrash(s, me) : [])].filter((id) => matchesFilter(s, db, id, step.filter));
      if (candidates.length === 0) return;
      ask(ctx, item, {
        kind: 'card',
        prompt: step.fromTrash ? 'เลือกการ์ดในมือ/แทรชที่จะวางแสดงนอกมือ (ใช้งานได้เหมือนอยู่ในมือจนจบเกม)' : 'เลือกการ์ดในมือที่จะวางแสดงนอกมือ (ใช้งานได้เหมือนอยู่ในมือจนจบเกม)',
        candidates,
        step,
      });
      return;
    }

    case 'braveSummonEffect': {
      // BS24 โอลิเวียล: เบรฟของเราบนฟิลด์ (อยู่เดี่ยว + รวมร่าง) ที่มีเอฟเฟกต์ [เมื่อเบรฟนี้ถูกอัญเชิญ]
      const pool = s.players[me].field.flatMap((id) => [id, ...s.cards[id]!.braves]);
      const candidates = pool.filter((id) => {
        const d = db.get(s.cards[id]!.cardNo);
        return d.type === 'brave' && matchesFilter(s, db, id, step.filter) && d.abilities.some((a) => a.kind === 'trigger' && (a.on === 'summon' || (Array.isArray(a.on) && a.on.includes('summon'))));
      });
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกเบรฟของเรา: ให้เอฟเฟกต์ [เมื่อเบรฟนี้ถูกอัญเชิญ] ทำงาน', candidates, step });
      return;
    }

    case 'shownMagicEffect': {
      const shown = s.shownCards ?? [];
      const candidates = s.players[me].hand.filter((id) => {
        const d = db.get(s.cards[id]!.cardNo);
        return shown.includes(id) && d.type === 'magic' && matchesFilter(s, db, id, step.filter) && d.abilities.some((a) => a.kind === 'magic' && a.timing === 'flash');
      });
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกการ์ดเมจิคนอกมือ: ให้เอฟเฟกต์ [Flash] ทำงาน', candidates, optional: true, skipLabel: 'ไม่ใช้', step });
      return;
    }

    case 'revealCompareCost': {
      // BS24 เฮฟเวนส์พันนิช: ผู้เล่นทุกคนเปิดใบบนสุดเด็ค · เปิดไม่ได้ฝ่ายใดฝ่ายหนึ่ง = เทียบไม่ได้ (ไม่เกิดผล)
      const mine = s.players[me].deck[0];
      const theirs = s.players[opp].deck[0];
      if (mine) emit(ctx, { type: 'cardsRevealed', player: me, cardIds: [mine] });
      if (theirs) emit(ctx, { type: 'cardsRevealed', player: opp, cardIds: [theirs] });
      const win = !!mine && !!theirs && db.get(s.cards[mine]!.cardNo).cost >= db.get(s.cards[theirs]!.cardNo).cost;
      for (const [p, id] of [[me, mine], [opp, theirs]] as const) {
        if (!id) continue;
        s.players[p].deck.shift();
        s.players[p].deck.push(id);
      }
      if (win) item.steps.unshift(...step.then);
      return;
    }

    case 'setSymbols':
      if (s.battle && onField(ctx, self)) s.battle.symbolOverride = { cardId: self, color: step.color, count: step.count };
      return;

    case 'markSubjectOnce':
      if (item.subjectId) s.usedOncePerTurn = [...(s.usedOncePerTurn ?? []), `${item.subjectId}:${step.key}`];
      return;

    case 'ifBurstDiscarded':
      if (item.burstDiscarded) item.steps.unshift(...step.steps);
      return;

    case 'revealTakeAll': {
      const revealed = s.players[me].deck.slice(0, step.count + (step.plusPer ? countPer(ctx, item, step.plusPer) : 0));
      if (revealed.length === 0) return;
      emit(ctx, { type: 'cardsRevealed', player: me, cardIds: revealed });
      const names = new Set<string>();
      const locked = gainLocked(ctx, item.sourceId);
      const take = revealed.filter((id) => {
        if (locked) return false;
        if (!matchesFilter(s, db, id, step.filter)) return false;
        if (!step.distinctNames) return true;
        const name = db.get(s.cards[id]!.cardNo).name;
        if (names.has(name)) return false;
        names.add(name);
        return true;
      });
      for (const id of take) {
        removeFrom(s.players[me].deck, id);
        s.players[me].hand.push(id);
        emit(ctx, { type: 'cardToHand', player: me, cardId: id, from: 'deck' });
      }
      const rest = revealed.filter((id) => !take.includes(id));
      // BS26 มาริกะ: ที่เหลือ (ยังอยู่บนสุดเด็ค) อัญเชิญได้ 1 ใบ แล้วที่เหลือไว้ใต้สุดเด็ค
      if (rest.length > 0 && step.thenSummon) item.steps.unshift({ do: 'revealSummon', count: rest.length, filter: step.thenSummon, max: 1, rest: 'bottom', ...(step.ignoreCondition ? { ignoreCondition: true as const } : {}) });
      else if (rest.length > 0 && step.rest === 'bottom') item.steps.unshift({ do: 'toDeckBottom', cardIds: rest });
      // BS26 ไกเซอร์ดราก้อน: ที่เหลือคืนบนสุดเด็คเรียงลำดับได้ (ยังอยู่บนสุดอยู่แล้ว)
      else if (rest.length > 0 && step.rest === 'top') item.steps.unshift({ do: 'toDeckTop', cardIds: rest });
      else if (rest.length > 0) mill(ctx, me, rest);
      return;
    }

    case 'voidCore': {
      if (!holds(step.if)) return;
      if (step.countPerAlly) {
        const n = s.players[me].field.filter((id) => spiritLike(id)).length;
        if (n === 0) return;
        item.steps.unshift({ ...step, count: step.count * n, countPerAlly: undefined });
        return;
      }
      if (step.to === 'reserve') {
        const got = takeVoid(ctx, me, step.count);
        s.players[me].reserve.push(...got);
        if (got.length > 0) emit(ctx, { type: 'voidCore', player: me, cardId: null, count: got.length });
      } else if (step.to === 'subject') {
        if (item.subjectId && onField(ctx, item.subjectId)) addVoidCores(ctx, me, item.subjectId, step.count);
      } else if (step.to === 'trash') {
        const got = takeVoid(ctx, me, step.count);
        s.players[me].trashCores.push(...got);
        if (got.length > 0) emit(ctx, { type: 'voidCore', player: me, cardId: null, count: got.length, trash: true });
      } else if (step.to === 'self') {
        // การ์ดที่รอ (ถูกทำลาย/สูญสลาย) ยังเป็นเป้าของเอฟเฟกต์ที่เกี่ยวกับการออกจากสนามได้ (Q&A ทางการ Q31511) = วางบนตัวเองได้ คอร์กลับรีเสิร์ฟตอนย้ายจริง
        // (ผู้เล่นรายงาน 86.14.0: [ชุดนักเรียน] โซเนีย-เอ-วาสป์)
        if (onField(ctx, self) || waitingOf(s, me).includes(self)) addVoidCores(ctx, me, self, step.count);
      } else if (step.to === 'refreshedByThis') {
        for (const id of item.refreshedByThis ?? []) if (onField(ctx, id)) addVoidCores(ctx, me, id, step.count);
      } else if (step.to === 'allAllies') {
        for (const id of s.players[me].field) {
          if (spiritLike(id) && (!step.filter || matchesFilter(s, db, id, step.filter))) addVoidCores(ctx, me, id, step.count);
        }
      } else {
        // BS27 ฟ็อก: ตัวกรองระบุเน็กซัส = วางบนเน็กซัสได้ (ปกติเป้าเป็นสปิริต/อัลติเมท)
        const toNexus = !!step.filter?.types?.includes('nexus');
        const candidates = s.players[me].field.filter(
          (id) =>
            (step.to === 'ally' || id !== self) &&
            (spiritLike(id) || (toNexus && db.get(s.cards[id]!.cardNo).type === 'nexus')) &&
            (!step.filter || matchesFilter(s, db, id, step.filter)) &&
            !(step.notChosen && id === item.chosenId),
        );
        // การ์ดนี้ที่กำลังรอยังเป็นเป้าของเอฟเฟกต์ที่เกี่ยวกับการออกจากสนาม (Q31511): เลือกได้รวมกับตัวบนสนาม (หน้าเว็บ: WaitingCard คลิกได้)
        if (step.withWaitingSelf && step.to === 'ally' && waitingOf(s, me).includes(self) && (!step.filter || matchesFilter(s, db, self, step.filter))) candidates.push(self);
        if (candidates.length === 0) return;
        const onlyNexus = toNexus && candidates.every((id) => db.get(s.cards[id]!.cardNo).type === 'nexus');
        const what = onlyNexus ? 'เน็กซัส' : toNexus ? 'การ์ดบนฟิลด์' : 'สปิริต';
        // "วางบนฟิลด์เรา" = แบ่งวางได้หลายใบ (ผู้เล่นรายงาน 86.7.4 · No.2 บลูฟอเรส)
        if (step.spread && step.count > 1 && candidates.length > 1) {
          const caps: Record<string, number> = {};
          for (const id of candidates) caps[id] = step.count;
          ask(ctx, item, { kind: 'distribute', prompt: `แบ่งคอร์วอยด์ ${step.count} เม็ดวางบน${what}ของเรา`, candidates, caps, total: step.count, to: 'place', step });
          return;
        }
        ask(ctx, item, { kind: 'card', prompt: `เลือก${what}เราที่จะวางคอร์วอยด์ ${step.count} เม็ด`, candidates, step });
      }
      return;
    }

    case 'reserveToTrashAny': {
      // BS19 หอเทียนแห่งชีวิต: คอร์ในรีเสิร์ฟ N เม็ด (คอร์ปกติก่อน โซลคอร์ท้ายสุด)
      const p = s.players[me];
      const pick = [...p.reserve.filter((c) => !s.cores[c]?.isSoul), ...p.reserve.filter((c) => !!s.cores[c]?.isSoul)].slice(0, step.count);
      p.reserve = p.reserve.filter((c) => !pick.includes(c));
      p.trashCores.push(...pick);
      return;
    }

    case 'ownReserveToTrash': {
      // SD35: ผู้เล่นเลือกในสคริปต์ว่าจะส่งคอร์ปกติหรือโซลคอร์ (เจ้าของโปรเจกต์กำหนด)
      const p = s.players[me];
      const pick = p.reserve.filter((c) => !!s.cores[c]?.isSoul === !!step.soul).slice(0, step.count);
      if (pick.length === 0) return;
      p.reserve = p.reserve.filter((c) => !pick.includes(c));
      p.trashCores.push(...pick);
      return;
    }

    case 'refreshOnWinChosenThisTurn': {
      const id = item.chosenId;
      if (!id || !s.cards[id]) return;
      s.refreshOnWinCards = [...(s.refreshOnWinCards ?? []).filter((r) => r.turn === s.turn), { cardId: id, turn: s.turn }];
      return;
    }

    case 'soulToReserve': {
      const card = s.cards[self]!;
      const soul = card.cores.find((id) => s.cores[id]!.isSoul);
      if (!soul || !onField(ctx, self) || coreLocked(self)) return;
      card.cores.splice(card.cores.indexOf(soul), 1);
      s.players[me].reserve.push(soul);
      emit(ctx, { type: 'soulToReserve', cardId: self });
      return;
    }

    case 'chargePick': {
      const battle = s.battle;
      if (!battle || !onField(ctx, battle.attackerId)) return;
      // ตัวที่ออกจากการต่อสู้นี้ไปแล้ว (battle.left: ป้องกันแล้วถูกทำลายแต่คงอยู่บนสนาม เช่น โรเซตต์) = ไม่ระบุซ้ำ
      // (เดิมระบุซ้ำได้แต่ป้องกันไม่ได้ = การต่อสู้ค้าง · ผู้เล่นรายงาน 86.9.1)
      const exclude = [...(battle.chargeExclude ?? []), ...(battle.left ?? [])];
      const ultBy = oppUltimatesTargetable(ctx, item, 'chooseBlockers');
      const candidates = lowestCostOf(ctx, s.players[opp].field.filter((id) => !exclude.includes(id) && isChargeTarget(ctx, id, !!ultBy) && hits(id)));
      if (candidates.length === 0) return;
      if (candidates.length === 1) {
        battle.chargeNext = candidates[0];
        emit(ctx, { type: 'cardLocked', cardId: candidates[0]! });
        return;
      }
      ask(ctx, item, { kind: 'card', prompt: '[Stampede] เลือกสปิริตคอสต์ต่ำที่สุดของคู่แข่งที่จะป้องกันเป็นใบถัดไป', candidates, step });
      return;
    }

    case 'activateMealtiply': {
      // BS28 บลูบลูเบอร์รี่: Mealtiply ของสปิริตที่พลาด ทำงานอีกครั้ง (ครั้งนั้นพลาดอีก = ไม่ปลุกซ้ำ)
      if (step.which === 'subject') {
        const sub = item.subjectId;
        const st = sub && onField(ctx, sub) ? mealtiplyStepOf(ctx, sub) : null;
        if (st) s.queue.splice(1, 0, { controller: me, sourceId: sub!, steps: [mealtiplyAsk(st)], paidWithSoul: false, trashWhenDone: false, mealtiplyRetry: true });
        return;
      }
      if (step.which === 'self') {
        const st = mealtiplyStepOf(ctx, self);
        if (st) item.steps.unshift(mealtiplyAsk(st));
        return;
      }
      const candidates = s.players[me].field.filter((id) => spiritLike(id) && !!mealtiplyStepOf(ctx, id));
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริตของเราที่จะใช้ Mealtiply', candidates, optional: true, skipLabel: 'ไม่ใช้', step });
      return;
    }

    case 'bombard': {
      const { count, src } = bombardCountFor(s, db, me, step.count);
      if (src) emitStatic(ctx, src);
      const revealed = s.players[me].deck.slice(0, count);
      if (revealed.length === 0) return;
      emit(ctx, { type: 'cardsRevealed', player: me, cardIds: revealed });
      const hits = revealed.filter((id) => matchesFilter(s, db, id, step.filter)).length;
      const lifeBefore = s.players[opp].life.length;
      // BS29 ริงเทล / บรอส-ทีก้า: การ์ดที่ถูกเปิดโดยเอฟเฟกต์ของการ์ดชื่อนี้ อัญเชิญไม่จ่ายคอสต์ได้ (ที่เหลือขึ้นมือตามปกติ · หลังส่งไลฟ์)
      const srcName = s.cards[item.sourceId] ? db.get(s.cards[item.sourceId]!.cardNo).name : '';
      const free = revealed.filter((id) => db.get(s.cards[id]!.cardNo).abilities.some((a) => a.kind === 'revealedFreeSummon' && a.by === srcName) && effectSummonConditionOk(s, db, id, !!item.isBurst));
      if (free.length > 0 && !gainLocked(ctx, item.sourceId)) {
        item.steps.unshift(...(hits > 0 ? [{ do: 'opponentLifeToReserve' as const, count: hits }] : []), { do: 'bombardCheck', lifeBefore }, { do: 'bombardSummon', cardIds: revealed });
        return;
      }
      revealedToHand(ctx, item, me, revealed);
      // ไลฟ์คู่แข่งไม่ลด = "เมื่อ Bombard ของเราไม่ทำให้ไลฟ์คู่แข่งลดลง" (ตรวจหลังส่งไลฟ์)
      item.steps.unshift(...(hits > 0 ? [{ do: 'opponentLifeToReserve' as const, count: hits }] : []), { do: 'bombardCheck', lifeBefore });
      return;
    }

    case 'bombardSummon': {
      const left = step.cardIds.filter((id) => s.players[me].deck.includes(id));
      const srcName = s.cards[item.sourceId] ? db.get(s.cards[item.sourceId]!.cardNo).name : '';
      const candidates = left.filter((id) => db.get(s.cards[id]!.cardNo).abilities.some((a) => a.kind === 'revealedFreeSummon' && a.by === srcName) && effectSummonConditionOk(s, db, id, !!item.isBurst));
      if (candidates.length === 0) {
        revealedToHand(ctx, item, me, left);
        return;
      }
      ask(ctx, item, { kind: 'multiSummon', prompt: 'เลือกการ์ดที่จะอัญเชิญไม่จ่ายคอสต์ (กี่ใบก็ได้) ที่เหลือขึ้นมือ', revealed: left, candidates, max: null, step: { do: 'revealSummon', count: left.length, filter: {}, max: null, rest: 'hand' } });
      return;
    }

    case 'winStepsChosenThisTurn':
      // BS20 ฟินิชโบลว์: เฉพาะในการต่อสู้นี้
      if (step.untilBattleEnd) {
        if (s.battle && item.chosenId && onField(ctx, item.chosenId)) s.battle.winStepsChosen = [...(s.battle.winStepsChosen ?? []), { cardId: item.chosenId, steps: step.steps, sourceId: item.sourceId, controller: me }];
        return;
      }
      if (item.chosenId && onField(ctx, item.chosenId)) s.winStepsCards = [...(s.winStepsCards ?? []).filter((r) => r.turn === s.turn), { cardId: item.chosenId, turn: s.turn, steps: step.steps, sourceId: item.sourceId, controller: me }];
      return;

    case 'lifeFloorThisTurn':
      s.lifeFloors = [...(s.lifeFloors ?? []).filter((l) => l.turn === s.turn), { player: me, turn: s.turn, attackMinCost: step.attackMinCost }];
      return;

    case 'revealToShown': {
      const revealed = s.players[me].deck.slice(0, step.count);
      if (revealed.length === 0) return;
      emit(ctx, { type: 'cardsRevealed', player: me, cardIds: revealed });
      const hits = revealed.filter((id) => matchesFilter(s, db, id, step.filter));
      for (const id of hits) {
        removeFrom(s.players[me].deck, id);
        s.players[me].hand.push(id);
        s.shownCards = [...(s.shownCards ?? []), id];
        emit(ctx, { type: 'cardShown', player: me, cardId: id });
      }
      const rest = revealed.filter((id) => !hits.includes(id));
      if (rest.length === 0) return;
      if (step.rest === 'trash') mill(ctx, me, rest);
      else
        item.steps.unshift({
          do: 'chooseOne',
          options: [
            { label: 'การ์ดที่เหลือไว้บนสุดเด็ค', steps: [{ do: 'toDeckTop', cardIds: rest }] },
            { label: 'การ์ดที่เหลือไว้ใต้สุดเด็ค', steps: [{ do: 'toDeckBottom', cardIds: rest }] },
          ],
        });
      return;
    }

    case 'symbolLossThisTurn':
      if (!step.color) {
        const cols = ['red', 'purple', 'green', 'white', 'yellow', 'blue'] as const;
        const th = { red: 'แดง', purple: 'ม่วง', green: 'เขียว', white: 'ขาว', yellow: 'เหลือง', blue: 'ฟ้า' } as const;
        item.steps.unshift({ do: 'chooseOne', options: cols.map((c) => ({ label: `ระบุเจ็ม${th[c]}`, steps: [{ do: 'symbolLossThisTurn' as const, color: c }] })) });
        return;
      }
      s.symbolLoss = [...(s.symbolLoss ?? []).filter((l) => l.turn === s.turn), { player: opp, turn: s.turn, color: step.color }];
      return;

    case 'borrowOutsideImagine': {
      if (!onField(ctx, self)) return;
      const ids = s.players[me].hand.filter((h) => (s.shownCards ?? []).includes(h)).filter((id) => matchesFilter(s, db, id, { ...step.filter, withShown: true }));
      if (ids.length === 0) return;
      const c = s.cards[self]!;
      for (const id of ids)
        for (const [color, n] of Object.entries(db.get(s.cards[id]!.cardNo).symbols) as [string, number][]) if (n > 0) c.battleSymbols = [...(c.battleSymbols ?? []), { color, count: n }];
      item.steps.unshift({
        do: 'chooseOne',
        options: [
          { label: 'ได้รับเอฟเฟกต์ [รวมร่างซ้าย] ทั้งหมด', steps: [{ do: 'borrowSide', side: 'left', ids }] },
          { label: 'ได้รับเอฟเฟกต์ [รวมร่างขวา] ทั้งหมด', steps: [{ do: 'borrowSide', side: 'right', ids }] },
        ],
      });
      return;
    }

    case 'borrowSide': {
      if (!onField(ctx, self)) return;
      s.cards[self]!.borrowed = { ids: step.ids, side: step.side };
      // เอฟเฟกต์ "เมื่อสปิริตนี้โจมตี" ที่ได้รับระหว่างการโจมตีนี้ ทำงานต่อ
      if (s.battle?.attackerId === self) {
        const batch = newBatch(ctx);
        queueTriggers(ctx, self, 'attack', batch, { extraGranted: step.ids });
      }
      return;
    }

    case 'battleBlockExhaustedChosen': {
      if (!s.battle) return;
      const candidates = s.players[me].field.filter((id) => spiritLike(id) && matchesFilter(s, db, id, step.filter));
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริต/อัลติเมทของเรา 1 ตัว: ในการต่อสู้นี้ป้องกันในสภาพเสื่อมสภาพได้', candidates, step });
      return;
    }

    case 'plunderUse': {
      // BS30 Plunder: เอฟเฟกต์ของการ์ดคู่แข่งที่ทิ้ง (ผู้ควบคุม = เรา · การ์ดอยู่ในแทรชคู่แข่ง)
      const def = db.get(s.cards[step.cardId]!.cardNo);
      const steps: Step[] =
        step.timing === 'accel'
          ? [...(accelAbility(def)?.steps ?? [])]
          : def.abilities.flatMap((a) => (a.kind === 'magic' && a.timing === step.timing ? a.steps : []));
      if (steps.length === 0) return;
      emit(ctx, { type: 'effectResolving', player: me, cardId: step.cardId, source: null });
      queueRightAfterCurrent(ctx, () => enqueue(ctx, { controller: me, sourceId: step.cardId, steps, paidWithSoul: false, trashWhenDone: false, announce: false }));
      return;
    }

    case 'ultSummonTaxReturn': {
      const cands = s.players[me].field.filter((id) => id !== step.except && !(step.exceptIds ?? []).includes(id) && db.get(s.cards[id]!.cardNo).type === 'ultimate' && fieldCost(s, db, id) <= step.maxCost);
      if (cands.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: `เลือกอัลติเมทคอสต์ไม่เกิน ${step.maxCost} ของเรา 1 ตัวที่จะกลับไปไว้ใต้สุดเด็ค (เพื่ออัญเชิญอัลติเมทด้วยเอฟเฟกต์)`, candidates: cands, step });
      return;
    }

    case 'endBattleNow':
      if (s.battle) s.battle.endNow = true;
      return;

    case 'attackAgainSelf': {
      if (!s.players[me].field.includes(self) || s.turnPlayer !== me) return;
      // ตัวละครั้งเดียวต่อเทิร์น: การโจมตีที่ได้จาก Double Drive จบแล้วไม่ได้สิทธิ์ซ้ำ (การ์ด "続けてもう1回だけ" · ผู้เล่นแจ้ง 86.8.11 · เจ้าของโปรเจกต์กำหนด)
      const used = s.attackAgainUsed?.turn === s.turn ? s.attackAgainUsed.ids : [];
      if (used.includes(self)) return;
      s.attackAgainUsed = { turn: s.turn, ids: [...used, self] };
      s.attackAgain = { cardId: self, turn: s.turn };
      return;
    }

    case 'bombardCheck': {
      if (s.players[opp].life.length >= step.lifeBefore) {
        queueRightAfterCurrent(ctx, () => {
          const batch = newBatch(ctx);
          for (const id of [...s.players[me].field]) queueTriggers(ctx, id, 'bombardMissed', batch);
        });
      }
      return;
    }

    case 'oppBraveBpZeroNow':
      // BS22 สตาร์ดัสต์-คาลิเบิร์น: จนจบการต่อสู้นี้ (Q20310)
      if (step.battle) {
        if (s.battle) {
          s.battle.braveBpZeroBattle = opp;
          if (braveHostOf(s, item.sourceId)) s.battle.braveBpZeroBy = item.sourceId;
        }
        return;
      }
      // มีผลแค่ระหว่างเอฟเฟกต์นี้: ล้างเมื่อ step ที่เหลือของเอฟเฟกต์ทำจบ
      s.braveBpZero = [...(s.braveBpZero ?? []).filter((b) => b.turn === s.turn), { player: opp, turn: s.turn }];
      item.steps.push({ do: 'oppBraveBpZeroClear' });
      return;

    case 'oppBraveBpZeroClear':
      s.braveBpZero = (s.braveBpZero ?? []).filter((b) => b.player !== opp);
      return;

    case 'oppBraveCostZeroNow':
      // BS28 อิโบอิโนะคอง: มีผลแค่ระหว่างเอฟเฟกต์นี้
      s.braveCostZero = [...(s.braveCostZero ?? []).filter((b) => b.turn === s.turn), { player: opp, turn: s.turn }];
      item.steps.push({ do: 'oppBraveCostZeroClear' });
      return;

    case 'oppBraveCostZeroClear':
      s.braveCostZero = (s.braveCostZero ?? []).filter((b) => b.player !== opp);
      return;

    case 'accelCostDownThisBattle':
      if (!s.battle) return;
      s.battle.accelCostDown = [...(s.battle.accelCostDown ?? []), { player: me, amount: step.amount }];
      return;

    case 'endTurnIfOpponent':
      // BS28 วิชูเทน: เทิร์นของคู่แข่งจบเมื่อเอฟเฟกต์ที่ทำงานอยู่ทั้งหมดจบ (game.ts ท้าย applyAction)
      if (s.turnPlayer !== me && !s.winner) s.endTurnNow = s.turn;
      return;

    case 'outsideToHand': {
      const cands = s.players[me].hand.filter((id) => (s.shownCards ?? []).includes(id) && matchesFilter(s, db, id, { ...step.filter, withShown: true }));
      // BS28 นาซาโรค: นอกมือหรือในแทรช
      const fromTrash = step.orTrash && !gainLocked(ctx, item.sourceId) ? myTrash(s, me).filter((id) => matchesFilter(s, db, id, step.filter) && inTrashOk(id)) : [];
      if (cands.length + fromTrash.length === 0) return;
      if (step.any) {
        askBudget(ctx, item, [...cands, ...fromTrash], step, 'เลือกการ์ดนอกมือของเราที่จะนำกลับขึ้นมือ (กี่ใบก็ได้)', 'จำนวน', cands.length + fromTrash.length, () => 1);
        return;
      }
      ask(ctx, item, { kind: 'card', prompt: step.orTrash ? 'เลือกการ์ดนอกมือหรือในแทรชของเรา 1 ใบที่จะนำขึ้นมือ' : 'เลือกการ์ดนอกมือของเรา 1 ใบที่จะนำกลับขึ้นมือ', candidates: [...cands, ...fromTrash], ...(fromTrash.length > 0 ? { revealed: [...cands, ...fromTrash] } : {}), step });
      return;
    }

    case 'runShownAccels': {
      // BS29 เดลฟินิวต์: Accel ของการ์ดที่วางนอกมือด้วยเอฟเฟกต์นี้ ทำงานทีละใบ (ไม่จ่ายคอสต์ · การ์ดอยู่นอกมือแล้ว)
      const ids = (item.shownIds ?? []).filter((id) => s.players[me].hand.includes(id));
      const runs = ids.flatMap((id) => db.get(s.cards[id]!.cardNo).abilities.filter((a) => a.kind === 'accel').map((a) => ({ id, a })));
      if (runs.length === 0) return;
      if (!step.confirmed) {
        item.steps.unshift({ do: 'chooseOne', options: [{ label: `ใช้ Accel ทั้งหมดของการ์ดที่วางนอกมือ (${runs.length}) โดยไม่จ่ายคอสต์`, steps: [{ do: 'runShownAccels', confirmed: true }] }, { label: 'ไม่ใช้ Accel', steps: [] }] });
        return;
      }
      // หลายใบ = เจ้าของเทิร์นเลือกลำดับ (Q&A ทางการ Q6163 · ผู้เล่นรายงาน 86.13.3)
      const batch = newBatch(ctx);
      queueRightAfterCurrent(ctx, () => {
        for (const { id, a } of runs) {
          if (a.kind !== 'accel') continue;
          enqueue(ctx, { controller: me, sourceId: id, source: a.source, steps: [...a.steps, { do: 'accelResolved' }], paidWithSoul: false, trashWhenDone: false, accel: true, batch, shownAccel: true });
        }
      });
      return;
    }

    case 'keepDestroyRest': {
      // BS30 เดสเปียร์ส: เลือกไว้ 1 ตัว ที่เหลือทำลายทั้งหมด (ตัวที่ไม่รับผลเอฟเฟกต์ไม่นับเป็นเป้า)
      const all = s.players[opp].field.filter((id) => { const t = db.get(s.cards[id]!.cardNo).type; return (t === 'spirit' || t === 'brave' || t === 'ultimate') && hits(id); });
      if (all.length === 0) return;
      if (all.length === 1) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริต/อัลติเมทของคู่แข่ง 1 ตัวที่จะเหลือไว้ (ที่เหลือถูกทำลายทั้งหมด)', candidates: all, step });
      return;
    }

    case 'opponentLifeSoulToTrash': {
      const life = s.players[opp].life;
      // โซลคอร์ในไลฟ์ลงแทรช = ไลฟ์ลด (Q1048 / Q6216) → กลอเรียส-ชีพ ฯลฯ กันได้ (ผู้เล่นรายงาน 86.16.2)
      if (life.some((c) => s.cores[c]?.isSoul)) item.steps.unshift({ do: 'opponentLifeToReserve', count: 1, to: 'trash', soulOnly: true });
      return;
    }

    case 'handCostSetThisTurn':
      s.turnHandCostSets = [...(s.turnHandCostSets ?? []).filter((t) => t.turn === s.turn), { player: me, turn: s.turn, filter: step.filter, cost: step.cost }];
      return;

    case 'lifeSoulToAlly': {
      const soul = s.players[me].life.find((c) => s.cores[c]?.isSoul && s.cores[c]!.owner === me);
      const allies = s.players[me].field.filter((id) => spiritLike(id) && matchesFilter(s, db, id, step.filter));
      if (!soul || allies.length === 0) return;
      if (allies.length === 1) {
        removeFrom(s.players[me].life, soul);
        s.cards[allies[0]!]!.cores.push(soul);
        emit(ctx, { type: 'coresMoved', player: me, count: 1 });
        if (step.then) item.steps.unshift(...step.then);
        return;
      }
      ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริตของเราที่จะวาง (โซลคอร์) จากไลฟ์', candidates: allies, step });
      return;
    }

    case 'discardAdventSource': {
      const src = selfOf(ctx, item);
      const list = s.cards[src]?.advented ?? [];
      if (!onField(ctx, src) || list.length === 0) return;
      if (list.length === 1) {
        discardAdventSourceCard(ctx, src, list[0]!);
        if (step.then) item.steps.unshift(...step.then);
        return;
      }
      ask(ctx, item, { kind: 'card', prompt: 'เลือกการ์ด Advent ต้นทาง 1 ใบที่จะทิ้ง', candidates: [...list], revealed: [...list], step });
      return;
    }

    case 'arrangeTop': {
      const top = s.players[me].deck.slice(0, step.count);
      if (top.length === 0) return;
      emit(ctx, { type: 'cardsRevealed', player: me, cardIds: top });
      if (top.length > 1) item.steps.unshift({ do: 'toDeckTop', cardIds: top });
      return;
    }

    case 'accelResolved': {
      const batch = newBatch(ctx);
      for (const f of [...s.players[me].field]) queueTriggers(ctx, f, 'allyAccelResolved', batch, { subject: item.sourceId });
      return;
    }

    case 'accelDone': {
      // "หลังจากความสามารถนี้ทำงาน นำการ์ดนี้ไปวางนอกมือ" (ยังอยู่ในมือ = วางแสดงนอกมือ)
      const id = item.sourceId;
      if (!s.players[me].hand.includes(id) || (s.shownCards ?? []).includes(id)) return;
      s.shownCards = [...(s.shownCards ?? []), id];
      emit(ctx, { type: 'cardShown', player: me, cardId: id });
      // BS28 มิสต์แบท: "หลังจากเอฟเฟกต์ Accel ของเราทำงาน"
      const batch = newBatch(ctx);
      for (const f of [...s.players[me].field]) queueTriggers(ctx, f, 'allyAccelResolved', batch, { subject: id });
      return;
    }

    case 'milledToHand': {
      const ids = (item.milled ?? []).filter((id) => inMyTrash(s, me, id) && inTrashOk(id));
      if (ids.length === 0) return;
      for (const id of ids) {
        takeFromTrash(ctx, id);
        s.players[me].hand.push(id);
        emit(ctx, { type: 'cardToHand', player: me, cardId: id, from: 'trash' });
      }
      return;
    }

    case 'revealSummon': {
      // BS35 Mealtiply (増食): เมาท์เทนแพร์ = เปิดเพิ่ม
      // ต่อจากการถามวางเน็กซัส (No.14): ใช้การ์ดชุดเดิมที่ยังอยู่ในเด็ค
      if (step.fixed) {
        const left = step.fixed.filter((id) => s.players[me].deck.includes(id));
        if (left.length === 0) return;
        const candidates = left.filter((id) => mealtiplyMatch(ctx, id, step.filter) && conditionOk(id, step.ignoreCondition));
        if (candidates.length === 0 || step.max === 0) {
          if (step.rest === 'trash') mill(ctx, me, left);
          else if (step.rest === 'hand') revealedToHand(ctx, item, me, left);
          else if (step.rest === 'top') item.steps.unshift({ do: 'toDeckTop', cardIds: left });
          else item.steps.unshift({ do: 'toDeckBottom', cardIds: left });
          return;
        }
        const extra = step.mealtiply ? mealtiplyExtra(ctx, candidates) : [];
        ask(ctx, item, { kind: 'multiSummon', prompt: `เลือกการ์ดที่จะอัญเชิญไม่จ่ายคอสต์ (สูงสุด ${step.max} ใบ)`, revealed: left, candidates, max: step.max, ...(extra.length ? { extra } : {}), step });
        return;
      }
      const boost = step.mealtiply ? mealtiplyBoostFor(s, db, me) : null;
      if (boost) for (const src of boost.srcs) emitStatic(ctx, src);
      let revealCount = step.count + (boost?.n ?? 0);
      // BS29 แวนดีล: เปิดจนกว่าจะได้การ์ดที่ตรงตัวกรองครบ N ใบ (หมดเด็ค = เปิดทั้งหมด)
      if (step.untilMatches) {
        const deck = s.players[me].deck;
        let found = 0;
        revealCount = deck.length;
        for (let i = 0; i < deck.length; i++) {
          if (matchesFilter(s, db, deck[i]!, step.filter) && ++found >= step.untilMatches) {
            revealCount = i + 1;
            break;
          }
        }
      }
      const revealed = s.players[me].deck.slice(0, revealCount);
      if (revealed.length === 0) return;
      emit(ctx, { type: 'cardsRevealed', player: me, cardIds: revealed });
      const candidates = revealed.filter((id) => (step.mealtiply ? mealtiplyMatch(ctx, id, step.filter) : matchesFilter(s, db, id, step.filter)) && conditionOk(id, step.ignoreCondition));
      // BS27 เคียว-ฮอร์น: "เมื่อสปิริตของเราใช้ Mealtiply" (คอสต์รวมของการ์ดที่เปิด)
      if (step.mealtiply) {
        const total = revealed.reduce((n, id) => n + mealtiplyCostOf(ctx, id), 0);
        const src = selfOf(ctx, item);
        queueRightAfterCurrent(ctx, () => {
          const batch = newBatch(ctx);
          for (const id of [...s.players[me].field]) queueTriggers(ctx, id, 'allyMealtiply', batch, { mealtiplyTotal: total, ...(s.cards[src] ? { subject: src } : {}) });
        });
      }
      // BS39 No.14 ก็อดแอปเปิลริเวอร์: เน็กซัสที่ถูกเปิดโดย Mealtiply วางได้โดยไม่จ่ายคอสต์ (ถามก่อน แล้วค่อยเลือกอัญเชิญจากที่เหลือ)
      const freeNexus = step.mealtiply ? revealed.filter((id) => db.get(s.cards[id]!.cardNo).abilities.some((a) => a.kind === 'mealtiplyNexusFree')) : [];
      if (freeNexus.length > 0) {
        item.steps.unshift(
          ...freeNexus.map((id): Step => ({ do: 'chooseOne', options: [{ label: `วางเน็กซัสไม่จ่ายคอสต์: ${db.get(s.cards[id]!.cardNo).name}`, steps: [{ do: 'placeCores', cardId: id }] }, { label: 'ไม่วาง', steps: [] }] })),
          { ...step, fixed: revealed },
        );
        if (candidates.length === 0) queueMealtiplyMissed(ctx, me, item);
        return;
      }
      if (candidates.length === 0 || step.max === 0) {
        if (step.mealtiply) queueMealtiplyMissed(ctx, me, item);
        if (candidates.length === 0 && step.max !== 0) emit(ctx, { type: 'noSummonTargets', player: me, cardId: item.sourceId, count: revealed.length });
        if (step.rest === 'trash') mill(ctx, me, revealed);
        else if (step.rest === 'hand') revealedToHand(ctx, item, me, revealed);
        else if (step.rest === 'top') item.steps.unshift({ do: 'toDeckTop', cardIds: revealed });
        else item.steps.unshift({ do: 'toDeckBottom', cardIds: revealed });
        return;
      }
      ask(ctx, item, {
        kind: 'multiSummon',
        prompt:
          step.max === null
            ? 'เลือกการ์ดที่จะอัญเชิญไม่จ่ายคอสต์ (กี่ใบก็ได้ ลงพร้อมกัน) ที่เหลือไว้ใต้สุดเด็ค'
            : `เลือกการ์ดที่จะอัญเชิญไม่จ่ายคอสต์ (สูงสุด ${step.max} ใบ) ${step.rest === 'top' ? 'ไม่อัญเชิญ = ไว้บนสุดเด็คตามเดิม' : step.rest === 'trash' ? 'ที่เหลือทิ้ง' : step.rest === 'hand' ? 'ที่เหลือขึ้นมือ' : 'ที่เหลือไว้ใต้สุดเด็ค'}`,
        revealed,
        candidates,
        max: step.max,
        ...(step.mealtiply && mealtiplyExtra(ctx, candidates).length ? { extra: mealtiplyExtra(ctx, candidates) } : {}),
        step,
      });
      return;
    }

    case 'friend': {
      // BSC05 Friend (フレンド): เปิดใบบนสุดเด็คเรา 1 ใบ → ตัวเลือกตามการ์ดที่เปิด → ที่เหลือทิ้ง (friendRest)
      const deck = s.players[me].deck;
      const top = deck[0];
      if (!top) return;
      const srcId = selfOf(ctx, item);
      item.friend = true;
      item.friendSource = srcId;
      emit(ctx, { type: 'cardsRevealed', player: me, cardIds: [top] });
      const def = db.get(s.cards[top]!.cardNo);
      const opts: { label: string; steps: Step[] }[] = [];
      const rest: Step = { do: 'friendRest', cardId: top, friend: step };
      // การ์ดที่ถูกเปิดมีกฎของตัวเอง ("การ์ดนี้ที่ถูกเปิดโดย Friend ของ(สปิริตทีมเดียวกัน/เรา)…")
      const srcTeams = s.cards[srcId] ? cardTeams(s, db, srcId) : [];
      const opened = def.abilities.find(
        (a): a is Extract<typeof a, { kind: 'friendOpened' }> =>
          a.kind === 'friendOpened' && (!a.sameTeam || cardTeams(s, db, top).some((t) => srcTeams.includes(t))),
      );
      if (opened?.mode === 'soulBurst' || opened?.mode === 'steps') {
        const b = opened.mode === 'soulBurst' ? def.abilities.find((a) => a.kind === 'burst') : null;
        const steps = opened.mode === 'soulBurst' ? (b?.kind === 'burst' ? b.steps : []) : (opened.steps ?? []);
        // สั่งใช้ทันที (การ์ดยังอยู่บนสุดเด็ค) แล้วค่อยทิ้งการ์ดที่ยังเหลือ
        s.queue.splice(1, 0,
          { controller: me, sourceId: top, steps: [...(opened.mode === 'soulBurst' ? [{ do: 'openDeckBurst' } as Step] : []), ...steps], paidWithSoul: false, trashWhenDone: false, announce: opened.mode !== 'soulBurst', catalyzed: true, friend: true, friendSource: srcId },
          { controller: me, sourceId: item.sourceId, steps: [rest], paidWithSoul: false, trashWhenDone: false, announce: false },
        );
        return;
      }
      if (opened?.mode === 'hand') opts.push({ label: `ขึ้นมือ: ${def.name}`, steps: [{ do: 'friendRest', cardId: top, friend: step, again: true }] });
      // อัญเชิญ: ตรงตามเงื่อนไข Friend (ดีว่า + คอสต์) หรือการ์ดอนุญาตเอง
      const summonable = (def.type === 'spirit' || def.type === 'ultimate' || def.type === 'brave') && conditionOk(top);
      const costFits = (c: number): boolean => (step.costs ? step.costs.includes(c) : true) && (step.maxCost === undefined || c <= step.maxCost) && (step.minCost === undefined || c >= step.minCost);
      const matches = step.nameIncludes
        ? def.type === 'spirit' && def.name.includes(step.nameIncludes)
        : def.type === 'spirit' && cardFamilies(s, db, top).includes('ดีว่า');
      const cost = friendCostOf(ctx, me, srcId, top);
      const place = (state: 'refresh' | 'exhausted'): Step[] => [
        { do: 'placeCores', cardId: top, state: state === 'exhausted' && step.refreshIf && conditionHolds(s, srcId, step.refreshIf, false, false, db) ? 'refresh' : state },
        ...(step.then && def.type !== 'nexus' ? step.then : []),
      ];
      if (opened?.mode === 'summonFree' && summonable) opts.push({ label: `อัญเชิญไม่จ่ายคอสต์: ${def.name}`, steps: place('refresh') });
      else if (opened?.mode === 'summonExhausted' && summonable) opts.push({ label: `อัญเชิญไม่จ่ายคอสต์ (เสื่อมสภาพ): ${def.name}`, steps: place('exhausted') });
      else if (opened?.mode === 'nexusFree' && def.type === 'nexus') opts.push({ label: `วางเน็กซัสไม่จ่ายคอสต์: ${def.name}`, steps: place('refresh') });
      if (matches && summonable && !opts.some((o) => o.label.startsWith('อัญเชิญ'))) {
        // P16 ซาวาเอล: ถือว่ามีคอสต์ N ด้วย
        const also = def.abilities.find((a) => a.kind === 'friendAlsoCost');
        if (costFits(cost.cost) || (also?.kind === 'friendAlsoCost' && costFits(also.cost))) {
          for (const src of cost.srcs) emitStatic(ctx, src);
          opts.push({ label: `Friend: อัญเชิญ ${def.name} (เสื่อมสภาพ)`, steps: place('exhausted') });
        } else if (!step.nameIncludes) {
          // ทัศนศึกษาแห่งความทรงจำ Lv2: โซลคอร์บนเน็กซัสลงแทรช เพื่อให้คอสต์ +1/-1
          for (const sh of staticSources(s, db, [me], 'friendCostShift')) {
            const a = db.get(s.cards[sh.cardId]!.cardNo).abilities.find((x) => x.kind === 'friendCostShift' && x.source === sh.source);
            if (a?.kind !== 'friendCostShift' || (a.if && !conditionHolds(s, sh.cardId, a.if, false, false, db))) continue;
            const soul = s.cards[sh.cardId]!.cores.find((c) => s.cores[c]!.isSoul);
            if (!soul) continue;
            for (const d of [1, -1]) if (costFits(cost.cost + d))
              opts.push({ label: `Friend: โซลคอร์บน${db.get(s.cards[sh.cardId]!.cardNo).name}ลงแทรช (คอสต์ ${d > 0 ? '+1' : '-1'}) แล้วอัญเชิญ ${def.name}`, steps: [{ do: 'friendSoulPay', nexusId: sh.cardId, source: sh.source }, ...place('exhausted')] });
            break;
          }
        }
      }
      // ซาวาเอล Lv2: การ์ดที่ถูกเปิดโดย Friend ของสปิริตนี้ นำกลับไว้บนสุดเด็คได้
      const keep = staticSources(s, db, [me], 'friendKeepTop').find((sr) => {
        if (sr.cardId !== srcId) return false;
        const a = db.get(s.cards[sr.cardId]!.cardNo).abilities.find((x) => x.kind === 'friendKeepTop' && x.source === sr.source);
        return a?.kind === 'friendKeepTop' && (!a.if || conditionHolds(s, sr.cardId, a.if, false, false, db));
      });
      if (keep) opts.push({ label: `นำ ${def.name} กลับไว้บนสุดเด็ค`, steps: [{ do: 'friendRest', cardId: top, friend: step, keep: true }] });
      item.steps.unshift(...(opts.length > 0 ? [{ do: 'chooseOne', prompt: `Friend: เปิด ${def.name}`, options: [...opts, { label: 'ไม่อัญเชิญ (ทิ้งการ์ด)', steps: [] }] } as Step] : []), rest);
      return;
    }

    case 'friendRest': {
      const top = step.cardId;
      if (step.keep) {
        item.friendKept = top;
        return;
      }
      if (item.friendKept === top || !s.players[me].deck.includes(top)) return;
      const def = db.get(s.cards[top]!.cardNo);
      if (step.again) {
        // friendOpened hand: ขึ้นมือ
        revealedToHand(ctx, item, me, [top]);
        return;
      }
      // ทัศนศึกษาแห่งความทรงจำ Lv1: การ์ดที่ถูกทิ้งโดย Friend ของเรา นำขึ้นมือ
      for (const src of staticSources(s, db, [me], 'friendRestToHand')) {
        const a = db.get(s.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'friendRestToHand' && x.source === src.source);
        if (a?.kind !== 'friendRestToHand' || (a.if && !conditionHolds(s, src.cardId, a.if, false, false, db))) continue;
        emitStatic(ctx, src);
        revealedToHand(ctx, item, me, [top]);
        return;
      }
      // เนย์-แลนเทล: เมจิคที่ถูกทิ้งโดย Friend ของสปิริตทีม ทไวไลท์โกธิค นำขึ้นมือได้ → Friend นั้นทำงานอีก 1 ครั้ง (ไม่ซ้อนกัน = ถามครั้งเดียว)
      const srcId = item.friendSource ?? item.sourceId;
      if (def.type === 'magic' && !item.friendRetried && s.cards[srcId]) {
        const src = staticSources(s, db, [me], 'friendMagicRetry').find((sr) => {
          const a = db.get(s.cards[sr.cardId]!.cardNo).abilities.find((x) => x.kind === 'friendMagicRetry' && x.source === sr.source);
          return a?.kind === 'friendMagicRetry' && (!a.if || conditionHolds(s, sr.cardId, a.if, false, false, db)) && matchesFilter(s, db, srcId, a.from);
        });
        if (src) {
          item.friendRetried = true;
          item.steps.unshift({
            do: 'chooseOne',
            prompt: `${db.get(s.cards[src.cardId]!.cardNo).name}: นำ ${def.name} ขึ้นมือ แล้ว Friend ทำงานอีกครั้ง?`,
            options: [
              { label: `นำ ${def.name} ขึ้นมือ แล้ว Friend ทำงานอีกครั้ง`, steps: [{ do: 'friendRest', cardId: top, friend: step.friend, again: true }, step.friend] },
              { label: 'ไม่นำขึ้นมือ (ทิ้งการ์ด)', steps: [{ do: 'friendRest', cardId: top, friend: step.friend }] },
            ],
          });
          return;
        }
      }
      mill(ctx, me, [top]);
      return;
    }

    case 'friendSoulPay': {
      const n = s.cards[step.nexusId];
      const soul = n?.cores.find((c) => s.cores[c]!.isSoul);
      if (!n || !soul) return;
      emitStatic(ctx, { cardId: step.nexusId, source: step.source });
      removeCore(s, soul);
      s.players[me].trashCores.push(soul);
      emit(ctx, { type: 'soulToTrash', cardId: step.nexusId });
      return;
    }

    case 'ddBpSumOther': {
      const host = s.cards[self];
      if (!host) return;
      for (const b of host.braves) {
        const im = s.cards[b]?.imagine;
        if (!im?.right || !im.left) continue;
        const other = im.right === self ? im.left : im.left === self ? im.right : null;
        if (!other || !s.players[me].field.includes(other)) continue;
        host.battleBp = (host.battleBp ?? 0) + currentBp(s, db, other);
        return;
      }
      return;
    }

    case 'symbolsFromAllies': {
      const host = s.cards[self];
      if (!host || !s.players[me].field.includes(self)) return;
      for (const id of s.players[me].field) {
        if (id === self || !spiritLike(id) || !matchesFilter(s, db, id, step.filter)) continue;
        for (const g of cardGems(s, db, id).gems) if (g.count > 0) host.battleSymbols = [...(host.battleSymbols ?? []), { color: g.color, count: g.count }];
      }
      return;
    }

    case 'openDeckBurst':
      item.isBurst = true;
      emit(ctx, { type: 'burstActivated', player: me, cardId: item.sourceId });
      emit(ctx, { type: 'effectResolving', player: me, cardId: item.sourceId, source: null });
      return;

    case 'runFriendOf': {
      // Friend ของสปิริตเรา: subject (ตัวที่ถูกทำลาย = เลเวลก่อนออก) / เลือกสปิริตเราที่มี Friend 1 ตัว
      const friendOf = (id: string) => friendStepOf(ctx, id);
      if (step.which === 'subject') {
        const id = item.subjectId;
        const f = id ? friendOf(id) : null;
        if (!f || !id) return;
        // Friend ของสปิริตนั้น (เจ้าของ Friend = สปิริตนั้น: ทีมเดียวกัน / ฌาน)
        s.queue.splice(1, 0, { controller: me, sourceId: id, steps: [f], paidWithSoul: false, trashWhenDone: false, announce: false });
        return;
      }
      const cands = s.players[me].field.filter((id) => friendOf(id));
      if (cands.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริตของเราที่จะให้ Friend ทำงาน', candidates: cands, step });
      return;
    }

    case 'toDeckTop': {
      // "นำกลับไปไว้บนสุดเด็คโดยเรียงลำดับได้": การ์ดยังอยู่บนสุดเด็ค เลือกใบที่จะอยู่ล่างสุดของกลุ่มก่อน
      const deckOwner = s.cards[step.cardIds[0]!]?.owner ?? me;
      settleWaiting(ctx, step.cardIds);
      const left = step.cardIds.filter((id) => s.players[deckOwner].deck.includes(id));
      if (left.length <= 1 || left.every((id) => s.cards[id]!.cardNo === s.cards[left[0]!]!.cardNo)) return;
      ask(ctx, item, { kind: 'arrange', prompt: `เรียงลำดับการ์ดที่จะนำกลับไปไว้บนสุดเด็ค${deckOwner === me ? '' : 'คู่แข่ง'} (1 = บนสุด)`, cardIds: left, where: 'top', step });
      return;
    }

    case 'toDeckBottom': {
      // เด็คของเจ้าของการ์ด (BS11: การ์ดของคู่แข่งไปใต้สุดเด็คคู่แข่ง ผู้ใช้เอฟเฟกต์เรียง)
      const deckOwner = s.cards[step.cardIds[0]!]?.owner ?? me;
      settleWaiting(ctx, step.cardIds);
      const left = step.cardIds.filter((id) => s.players[deckOwner].deck.includes(id));
      // 2VS2: การ์ดของเพื่อนร่วมทีมไปใต้สุดเด็คของเพื่อน (เจ้าของการ์ด)
      for (const id of step.cardIds) {
        const deck = left.includes(id) ? null : ownerZones(s, id).deck;
        if (!deck?.includes(id)) continue;
        removeFrom(deck, id);
        deck.push(id);
      }
      if (left.length === 0) return;
      // ใบเดียว หรือการ์ดชื่อเดียวกันทั้งหมด: ลำดับไม่มีผล ไม่ต้องถาม
      if (left.length === 1 || left.every((id) => s.cards[id]!.cardNo === s.cards[left[0]!]!.cardNo)) {
        for (const id of left) toBottom(ctx, deckOwner, id);
        return;
      }
      ask(ctx, item, { kind: 'arrange', prompt: `เรียงลำดับการ์ดที่จะนำไปไว้ใต้สุดเด็ค${deckOwner === me ? '' : 'คู่แข่ง'} (ใบสุดท้าย = ล่างสุด)`, cardIds: left, where: 'bottom', step });
      return;
    }

    case 'summonThisFree':
      if (step.after && yieldToDerived(ctx, item, step)) return;
      item.trashWhenDone = false;
      item.steps.unshift({ do: 'placeCores', cardId: item.sourceId, ...(step.exhausted ? { state: 'exhausted' as const } : {}) });
      return;

    case 'placeCores': {
      const def = db.get(s.cards[step.cardId]!.cardNo);
      // BS30 ชุทรา: อัญเชิญอัลติเมทด้วยเอฟเฟกต์ = ต้องนำอัลติเมทคอสต์ไม่เกิน N ของตัวเองกลับใต้สุดเด็คก่อน (ไม่มี = อัญเชิญไม่ได้)
      if (def.type === 'ultimate' && !step.clone && !step.ultTaxPaid) {
        const tax = staticSources(s, db, PLAYERS, 'effectUltSummonTax')[0];
        if (tax) {
          const a = db.get(s.cards[tax.cardId]!.cardNo).abilities.find((x) => x.kind === 'effectUltSummonTax' && x.source === tax.source);
          const maxCost = a?.kind === 'effectUltSummonTax' ? a.maxCost : 6;
          emitStatic(ctx, tax);
          const has = s.players[me].field.some((id) => id !== step.cardId && db.get(s.cards[id]!.cardNo).type === 'ultimate' && fieldCost(s, db, id) <= maxCost);
          if (!has) return;
          item.steps.unshift({ do: 'ultSummonTaxReturn', maxCost, except: step.cardId }, { ...step, ultTaxPaid: true });
          return;
        }
      }
      // Bunshin: วางคอร์จากรีเสิร์ฟตั้งแต่ 1 เม็ด (ไม่ใช่การอัญเชิญ)
      if (step.clone) {
        const c = s.cards[step.cardId]!;
        // BS15 ดังกาโร: สามารถวางคอร์จากวอยด์ 1 เม็ดแทนคอร์จากรีเสิร์ฟ (ไม่แสดงผลซ้ำซ้อน = ถามครั้งเดียว)
        if (step.fromVoid && s.players[me].deck.includes(step.cardId)) {
          const got = takeVoid(ctx, me, 1);
          if (got.length > 0) {
            emitStatic(ctx, staticSources(s, db, [me], 'cloneVoidCore')[0]);
            // คอร์ใหม่ยังไม่อยู่ในโซนไหน: ผ่านรีเสิร์ฟก่อน (putOnField ดึงคอร์ออกจากที่อยู่เดิม)
            s.players[me].reserve.push(...got);
            putOnField(ctx, item, step, got);
            return;
          }
        }
        if (!step.voidAsked && !step.fromVoid && s.players[me].deck.includes(step.cardId) && staticSources(s, db, [me], 'cloneVoidCore').length > 0) {
          const rest = { ...step, voidAsked: true as const };
          item.steps.unshift({
            do: 'chooseOne',
            options: [
              { label: 'สปิริตร่างแยก: วางคอร์จากวอยด์ 1 เม็ด (ดังกาโร)', steps: [{ ...step, fromVoid: true as const }] },
              ...(s.players[me].reserve.length > 0 ? [{ label: 'สปิริตร่างแยก: วางคอร์จากรีเสิร์ฟ', steps: [rest] }] : []),
            ],
          });
          return;
        }
        if (s.players[me].reserve.length === 0 || !s.players[me].deck.includes(step.cardId)) {
          if (c.realCardNo) {
            c.cardNo = c.realCardNo;
            delete c.realCardNo;
          }
          return;
        }
        ask(ctx, item, { kind: 'placeCores', prompt: 'สปิริตร่างแยก: วาง Core จากรีเสิร์ฟ (อย่างน้อย 1 ดวง)', cardId: step.cardId, min: 1, step });
        return;
      }
      // BS12 ทรูธ-อีเด็น: อัญเชิญไม่ได้ถ้าไม่จ่ายคอสต์อย่างน้อย N (การอัญเชิญด้วยเอฟเฟกต์ทั้งหมดไม่จ่ายคอสต์) → การ์ดอยู่ที่เดิม
      // อัลติเมทไม่ผ่านเงื่อนไขอัญเชิญ (เช่น เบิร์สของเซเบอร์ "อัญเชิญไม่จ่ายคอสต์การ์ดอัลติเมทนี้" ตอนไม่มีสปิริตสีแดง) → อัญเชิญไม่ได้ การ์ดอยู่ที่เดิม
      // PX13 ไบ-เรอัน: อัญเชิญสปิริตโดยไม่จ่ายคอสต์ด้วยเอฟเฟกต์ไม่ได้ (การ์ดยังไม่อยู่บนสนาม = การอัญเชิญ ไม่ใช่การวางคอร์ของตัวที่อยู่แล้ว)
      const freeBan = !step.noSummon && !step.paidOriginal && !onField(ctx, step.cardId) ? freeSummonBanSource(s, db, step.cardId) : null;
      if (freeBan) emitStatic(ctx, freeBan);
      if (!step.noSummon && (!!freeBan || def.abilities.some((a) => a.kind === 'minSummonPay') || !conditionOk(step.cardId, step.ignoreCondition))) {
        if (step.cardId === item.sourceId && !inAnyZone(ctx, me, step.cardId)) item.trashWhenDone = true;
        return;
      }
      if (!step.noSummon && !step.ignoreCondition) exhaustForSummonCondition(ctx, step.cardId, !!item.isBurst);
      // BSC04 ไดอาน่า-เฟลอร์ X: คู่แข่งให้เบรฟอยู่ในรูปแบบสปิริตไม่ได้ (รวมการอัญเชิญ) → รวมร่างได้อย่างเดียว · ไม่มีผู้รวมร่าง = อัญเชิญไม่ได้ (การ์ดอยู่ที่เดิม)
      if (def.type === 'brave' && !step.noSummon) {
        const ban = braveSpiritBanSource(s, db, me);
        if (ban) {
          emitStatic(ctx, ban);
          if (braveHostsFor(ctx, me, step.cardId, item.sourceId).length > 0) item.steps.unshift({ do: 'braveOrSpirit', cardId: step.cardId, noSpirit: true });
          else if (step.cardId === item.sourceId && !inAnyZone(ctx, me, step.cardId)) item.trashWhenDone = true;
          else if (!inAnyZone(ctx, me, step.cardId)) s.players[me].trashCards.push(step.cardId);
          return;
        }
      }
      // BS10 สิงโตควันม่วง: "เมื่อทำการอัญเชิญการ์ดนี้ สามารถทิ้งใบบนสุดเด็คได้" (อัญเชิญไม่จ่ายคอสต์ก็ทิ้งได้)
      if (!step.noSummon && !step.millAsked) {
        const mab = millCostReduceAb(s, def, step.cardId);
        const max = mab ? Math.min(mab.max, s.players[me].deck.filter((id) => id !== step.cardId).length) : 0;
        if (max > 0) {
          item.steps.unshift({
            do: 'chooseOne',
            options: Array.from({ length: max + 1 }, (_, n) => ({
              label: n === 0 ? 'ไม่ทิ้งเด็ค' : `ทิ้งใบบนสุดเด็ค ${n} ใบ`,
              steps: [...(n > 0 ? [{ do: 'millSelfN' as const, n }] : []), { ...step, millAsked: true as const }],
            })),
          });
          return;
        }
      }
      // BS10 สิงโตควันม่วง: อัญเชิญสปิริต/เบรฟที่ไม่ใช่สีม่วงโดยเอฟเฟกต์ ต้องจ่ายคอสต์เพิ่ม
      if (!step.noSummon && !step.taxPaid) {
        const tax = { ...effectSummonTax(s, db, step.cardId) };
        // BS22 อิมป์ / แอตไลอา: อัญเชิญด้วยเอฟเฟกต์ก็ต้องส่งคอร์ไปวอยด์ / จ่ายเพิ่ม (Q4336 / Q4337 / Q22536)
        const sur = summonSurcharge(s, db, me, step.cardId);
        if (sur.toVoid > 0 && !item.surVoidDone) {
          emitStatic(ctx, sur.sources);
          const pool = s.players[me].reserve;
          const core = pool.find((c) => !s.cores[c]!.isSoul) ?? pool[0];
          // ส่งไม่ได้ / ส่งแล้ววางคอร์ Lv1 ไม่ได้ = ไม่ได้อัญเชิญ การ์ดลงแทรช (Q4336)
          if (!core || usableCores(ctx, me).length - 1 < summonMinCores(s, db, step.cardId)) {
            if (core) {
              removeFrom(pool, core);
              delete s.cores[core];
              emit(ctx, { type: 'coresRemoved', cardId: step.cardId, count: 1, to: 'void' });
              item.surVoidDone = true;
            }
            if (step.cardId === item.sourceId && !inAnyZone(ctx, me, step.cardId)) item.trashWhenDone = true;
            else if (!inAnyZone(ctx, me, step.cardId)) s.players[me].trashCards.push(step.cardId);
            return;
          }
          removeFrom(pool, core);
          delete s.cores[core];
          emit(ctx, { type: 'coresRemoved', cardId: step.cardId, count: 1, to: 'void' });
          item.surVoidDone = true;
        }
        if (sur.cost > 0) {
          tax.cost += sur.cost;
          tax.sources = [...tax.sources, ...sur.sources];
        }
        if (tax.cost > 0) {
          emitStatic(ctx, tax.sources);
          if (usableCores(ctx, me).length < tax.cost + summonMinCores(s, db, step.cardId)) {
            if (step.cardId === item.sourceId && !inAnyZone(ctx, me, step.cardId)) item.trashWhenDone = true;
            else if (!inAnyZone(ctx, me, step.cardId)) s.players[me].trashCards.push(step.cardId);
            return;
          }
          item.steps.unshift({ do: 'payBurstTax', cost: tax.cost, label: `จ่ายคอสต์เพิ่ม ${tax.cost} เพื่ออัญเชิญ ${def.name} (ไม่จ่าย = ไม่อัญเชิญ)`, then: [{ ...step, taxPaid: true }] });
          return;
        }
      }
      // Brave ที่อัญเชิญด้วยเอฟเฟกต์: เลือกได้ว่าจะรวมร่างหรือลงเป็นสปิริต
      if (def.type === 'brave' && !step.noSummon && !step.asSpirit && braveHostsFor(ctx, me, step.cardId, item.sourceId).length > 0) {
        item.steps.unshift({ do: 'braveOrSpirit', cardId: step.cardId });
        return;
      }
      // อัญเชิญด้วยเอฟเฟกต์: ใช้ Core จากรีเสิร์ฟและบนการ์ดในสนามของเราได้
      // เบรฟที่คงอยู่หลังร่างต้นออกจากสนาม: ดึงจากรีเสิร์ฟเท่านั้น (กติกา 04 ข้อ 2.2)
      const available = step.noSummon && !step.fieldCores ? braveStayCores(s, me, step.fromHost).length : usableCores(ctx, me).length;
      const need = summonMinCores(s, db, step.cardId); // รวม Lv คอสต์ +N
      if (!step.noSummon && available < need) {
        // วาง Core กำหนด Lv1 ไม่ได้ = อัญเชิญไม่ได้ (เจ้าของโปรเจกต์กำหนด) การ์ดอยู่ที่เดิม
        // การ์ดที่กำลังใช้อยู่เอง (เบิร์ส/เมจิค "อัญเชิญการ์ดนี้") ไม่ได้อยู่ในโซนไหน → ลงแทรชตามปกติของการ์ดที่ใช้แล้ว
        if (step.cardId === item.sourceId && !inAnyZone(ctx, me, step.cardId)) item.trashWhenDone = true;
        return;
      }
      // เบรฟที่คงอยู่หลังผู้รวมร่างออกจากสนาม: ไม่มี Core ให้วาง = สูญสลาย (กติกา 04 ข้อ 2.2)
      if (available === 0) {
        putOnField(ctx, item, step, []);
        return;
      }
      const min = Math.min(need, available);
      ask(ctx, item, {
        kind: 'placeCores',
        prompt: `วาง Core บน ${def.name} (อย่างน้อย ${min} ดวง จากรีเสิร์ฟหรือการ์ดบนสนาม)`,
        cardId: step.cardId,
        min,
        step,
      });
      return;
    }

    case 'braveOrSpirit': {
      const name = db.get(s.cards[step.cardId]!.cardNo).name;
      ask(ctx, item, {
        kind: 'card',
        prompt: step.noSpirit ? `${name}: เลือกสปิริตที่จะรวมร่าง (ลงเป็นสปิริตไม่ได้)` : `${name}: เลือกสปิริตที่จะรวมร่าง หรือลงสนามเป็นสปิริต`,
        candidates: braveHostsFor(ctx, me, step.cardId, item.sourceId),
        ...(step.noSpirit ? {} : { optional: true, skipLabel: 'ลงสนามเป็นสปิริต' }),
        step,
      });
      return;
    }

    case 'braveFate': {
      // BS22 พริสซิลลา / มานาที-มาโรเดอร์: เบรฟคงอยู่บนสนามไม่ได้ = ไปที่เดียวกับร่างต้น
      {
        const rec = (s.braveNoStay ?? []).find((r) => r.hostId === step.fromHost || r.hostId === step.continuesAttackOf);
        if (rec) {
          rec.left -= 1;
          if (rec.left <= 0) s.braveNoStay = s.braveNoStay!.filter((r) => r !== rec);
          if (s.braveNoStay && s.braveNoStay.length === 0) s.braveNoStay = undefined;
          item.steps.unshift({ do: 'braveTrash', cardId: step.cardId, ...(step.to ? { to: step.to } : {}) });
          return;
        }
      }
      // BSC04 ไดอาน่า-เฟลอร์ X: คู่แข่งให้เบรฟอยู่ในรูปแบบสปิริตไม่ได้ → ลงแทรช
      {
        const ban = braveSpiritBanSource(s, db, me);
        if (ban) {
          emitStatic(ctx, ban);
          item.steps.unshift({ do: 'braveTrash', cardId: step.cardId, ...(step.to ? { to: step.to } : {}) });
          return;
        }
      }
      // กติกา 04 ข้อ 2.2: คงอยู่ = กำหนดคอร์ใหม่โดยดึงจากรีเสิร์ฟ · รีเสิร์ฟไม่พอเลเวล 1 = คงอยู่ไม่ได้ ตามร่างต้นไป
      // ร่างต้นอยู่ในสถานะรอ = คอร์ของร่างต้นยังไม่กลับรีเสิร์ฟ: นับรวมด้วย
      if ((step.separated ? usableCores(ctx, me) : braveStayCores(s, me, step.fromHost)).length < summonMinCores(s, db, step.cardId)) {
        item.steps.unshift({ do: 'braveTrash', cardId: step.cardId, ...(step.to ? { to: step.to } : {}) });
        return;
      }
      item.steps.unshift({
        do: 'chooseOne',
        prompt: `${db.get(s.cards[step.cardId]!.cardNo).name} ไม่ได้รวมร่างแล้ว: ให้อยู่บนสนามต่อเป็นสปิริต หรือไม่`,
        options: [
          {
            label: 'ให้เบรฟอยู่บนสนามต่อ (วาง Core จากรีเสิร์ฟ)',
            steps: [{ do: 'placeCores', cardId: step.cardId, state: step.state, noSummon: true, ...(step.separated ? { fieldCores: true as const } : {}), ...(step.continuesAttackOf ? { continuesAttackOf: step.continuesAttackOf } : {}), ...(step.fromHost ? { fromHost: step.fromHost } : {}) }],
          },
          { label: step.to ? BRAVE_FOLLOW_LABEL[step.to] : 'ส่งเบรฟลง Trash', steps: [{ do: 'braveTrash', cardId: step.cardId, ...(step.to ? { to: step.to } : {}) }] },
        ],
      });
      return;
    }

    case 'braveTrash': {
      // กติกา 04 ข้อ 2.1: ไปที่เดียวกับร่างต้น (โซนของเจ้าของการ์ด)
      const z = ownerZones(s, step.cardId);
      const to = step.to ?? 'trash';
      if (to === 'hand') z.hand.push(step.cardId);
      else if (to === 'deckTop') z.deck.unshift(step.cardId);
      else if (to === 'deckBottom') z.deck.push(step.cardId);
      else z.trashCards.push(step.cardId);
      emit(ctx, { type: 'braveSeparated', cardId: step.cardId, stays: false, ...(to !== 'trash' ? { to } : {}) });
      return;
    }

    case 'reverseAllStates': {
      const all = [...s.players[me].field, ...s.players[opp].field].filter((id) => spiritLike(id) && db.get(s.cards[id]!.cardNo).type !== 'ultimate');
      const wasExhausted = all.filter((id) => s.cards[id]!.state === 'exhausted');
      const wasRefreshed = all.filter((id) => s.cards[id]!.state === 'refresh' && (s.cards[id]!.owner === me || hits(id)));
      for (const id of wasExhausted) {
        if (s.cards[id]!.owner !== me && !hits(id)) continue;
        if (noRefreshSource(s, db, id, true)) continue;
        s.cards[id]!.state = 'refresh';
        emit(ctx, { type: 'cardRefreshed', cardId: id });
      }
      for (const id of wasRefreshed) {
        s.cards[id]!.state = 'exhausted';
        emit(ctx, { type: 'exhausted', cardId: id });
        queueExhaustTriggers(ctx, id);
      }
      return;
    }

    case 'discardAllHand': {
      const p = s.players[me];
      for (const id of [...handCards(s, me)]) {
        removeFrom(p.hand, id);
        p.trashCards.push(id);
        emit(ctx, { type: 'discarded', player: me, cardId: id });
        offerSummonOnDiscard(ctx, item, id);
      }
      return;
    }

    case 'discardHandDrawOpponentCount': {
      const p = s.players[me];
      if (handCards(s, me).length === 0) return;
      const thrown = [...handCards(s, me)];
      for (const id of thrown) {
        removeFrom(p.hand, id);
        p.trashCards.push(id);
        emit(ctx, { type: 'discarded', player: me, cardId: id });
      }
      // "การ์ดบนมือคู่แข่ง" ไม่นับการ์ดที่วางแสดงนอกมือ (กติกา 14 ข้อ 1 · ผู้เล่นรายงาน: เท็ปโปนานะฟุชิ นับนอกมือด้วย)
      const n = handCards(s, opp).length;
      const hb = p.hand.length;
      if (!gainLocked(ctx, item.sourceId)) for (let i = 0; i < n; i++) drawCard(ctx, me, true);
      if (punishMultiDraw(ctx, p.hand.length - hb, me)) return;
      for (const id of thrown) offerSummonOnDiscard(ctx, item, id);
      return;
    }

    case 'refreshChosenAlly': {
      if (!holds(step.if)) return;
      // BS20 ทางเข้าสู่โลกกระจก: คอสต์ไม่เกินคอสต์ของการ์ดต้นเหตุ (ผู้โจมตี)
      if (step.maxCostFrom) {
        const sid = item.subjectId;
        if (!sid || !s.cards[sid]) return;
        item.steps.unshift({ ...step, maxCostFrom: undefined, filter: { ...step.filter, maxCost: fieldCost(s, db, sid) } });
        return;
      }
      // Charge: เอฟเฟกต์ฟื้นสภาพสปิริตของเรา จำนวนตัว + (คราวน์-โซลาร์)
      if (!step.charged) {
        const bonus = chargeBonus(s, db, me, 'refreshCountBoost');
        item.steps.unshift({ ...step, count: (step.count ?? 1) + bonus, charged: true });
        return;
      }
      if ((step.count ?? 1) < 1) return;
      const candidates = s.players[me].field.filter(
        (id) => spiritLike(id) && s.cards[id]!.state === 'exhausted' && matchesFilter(s, db, id, step.filter) && !(step.exclude ?? []).includes(id),
      );
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: `เลือกสปิริตเราที่จะฟื้นสภาพ (อีก ${step.count ?? 1} ตัว)`, candidates, step });
      return;
    }

    case 'opponentLifeToReserve': {
      const n = step.count * (step.per ? countPer(ctx, item, step.per) : 1);
      if (n <= 0) return;
      // BS35 กลอเรียส-ชีพ: ไลฟ์คู่แข่งจะลดโดยเอฟเฟกต์ของเรา = คู่แข่งเลือกทิ้งเด็คแทนได้ (ถามก่อน แล้วกลับมาทำ step นี้ต่อ)
      if (s.lifeGuardUsed === opp) {
        delete s.lifeGuardUsed;
        return;
      }
      // BS29 รีแอคทีฟแบริเออร์: ไลฟ์ลดเพียง 1
      if (s.lifeGuardCap === opp) {
        delete s.lifeGuardCap;
        if (n > 1) item.steps.unshift({ ...step, count: 1, per: undefined });
        else item.steps.unshift(step);
        item.lifeGuardAsked = true;
        return;
      }
      if (!item.lifeGuardAsked && s.players[opp].life.length > 0) {
        const g = lifeMillGuardSource(s, db, opp);
        // BS28 เรซซิ่งเพนตัน ฯลฯ: ทิ้งการ์ดนอกมือแทน (ชื่อเดียวกัน = ตัวเลือกเดียว)
        const outside = lifeOutsideGuardCards(s, db, opp).filter((id, i, arr) => arr.findIndex((x) => s.cards[x]!.cardNo === s.cards[id]!.cardNo) === i);
        const inHand = lifeHandGuardCards(s, db, opp).filter((id, i, arr) => arr.findIndex((x) => s.cards[x]!.cardNo === s.cards[id]!.cardNo) === i);
        if (g || outside.length > 0 || inHand.length > 0) {
          item.lifeGuardAsked = true;
          item.steps.unshift(step);
          const options: { label: string; steps: Step[] }[] = [];
          if (g) options.push({ label: `ทิ้งการ์ด ${g.count} ใบจากบนสุดเด็ค: ไลฟ์ไม่ลด (${db.get(s.cards[g.cardId]!.cardNo).name})`, steps: [{ do: 'lifeGuardMill', count: g.count }] });
          for (const id of outside) options.push({ label: `ทิ้ง ${db.get(s.cards[id]!.cardNo).name} ที่วางอยู่นอกมือ: ไลฟ์ไม่ลด`, steps: [{ do: 'lifeGuardOutside', cardId: id }] });
          for (const id of inHand) options.push({ label: `ทิ้ง ${db.get(s.cards[id]!.cardNo).name} จากมือ: ไลฟ์ลดเพียง 1`, steps: [{ do: 'lifeGuardHand', cardId: id }] });
          options.push({ label: 'ไม่ใช้: เสียไลฟ์ตามปกติ', steps: [] });
          const src = g ? { cardId: g.cardId, source: g.source } : { cardId: outside[0] ?? inHand[0]!, source: 0 };
          s.queue.unshift({
            controller: opp,
            sourceId: src.cardId,
            source: src.source,
            steps: [{ do: 'chooseOne', options }],
            paidWithSoul: false,
            trashWhenDone: false,
          });
          return;
        }
      }
      if (step.soulOnly) {
        const life = s.players[opp].life;
        const soul = life.find((c) => s.cores[c]?.isSoul);
        if (!soul) return;
        removeFrom(life, soul);
        s.players[opp].trashCores.push(soul);
        emit(ctx, { type: 'lifeLost', player: opp, amount: 1 });
        queueLifeLostTriggers(ctx, opp, 1);
        return;
      }
      // BS23 ชไตน์-บอร์ก: ไปรีเสิร์ฟคู่แข่ง → แทรชคู่แข่งแทน
      const red = !step.to ? staticSources(s, db, [me], 'oppReserveToTrash')[0] : undefined;
      if (red) emitStatic(ctx, red);
      if (!loseLife(ctx, opp, n, me, red ? 'trash' : step.to, false, { bySource: item.sourceId })) queueLifeLostTriggers(ctx, opp, n);
      return;
    }

    case 'selfCoresToTrash': {
      const card = s.cards[self]!;
      if (!onField(ctx, self) || card.cores.length < step.count) return;
      item.steps.unshift({ do: 'coresOff', cardId: self, n: step.count, to: step.to ?? 'trash', byOpponent: false });
      return;
    }

    case 'applyPicks': {
      let picks = step.picks;
      // กลับมาหลังถาม Kagemusha: อัญเชิญการ์ด Kagemusha แล้ว = เอฟเฟกต์ทั้งหมดเล็งการ์ดนั้นแทน (กติกา 14 Kagemusha ข้อ 2)
      if (item.kageForce) {
        const kage = item.kageForce.kage;
        item.kageForce = undefined;
        if (kage && onField(ctx, kage)) {
          item.kageDone = [...(item.kageDone ?? []), kage];
          // การ์ด Kagemusha ไม่รับผลเอฟเฟกต์นี้ = ดูดมาแล้วลบทิ้ง
          if (!hits(kage)) return;
          picks = [kage];
        }
      }
      // เป้าที่ยังอยู่ที่เดิม (สนาม / มือ)
      picks = picks.filter((id) => onField(ctx, id) || PLAYERS.some((p) => s.players[p].hand.includes(id)));
      if (picks.length === 0) return;
      // ถาม Kagemusha ของทุกเป้าก่อนเกิดผล
      if (step.kage) {
        for (const id of picks) {
          if (s.cards[id]!.owner === step.player || (item.kageDone ?? []).includes(id)) continue;
          if (kagemusha(ctx, item, { ...step, picks }, id, true)) return;
        }
      }
      // BS26 ซิกเฟซุล: เป้าที่ทิ้งการ์ดเพื่อไม่รับผลเอฟเฟกต์นี้
      if (s.dodged?.length) {
        const dodged = s.dodged;
        picks = picks.filter((id) => !dodged.includes(id));
        s.dodged = dodged.filter((id) => !step.picks.includes(id));
        if (s.dodged.length === 0) delete s.dodged;
        if (picks.length === 0) return;
      }
      if (KAGE_STEPS.has(step.step.do)) {
        for (const id of picks) {
          if (s.cards[id]!.owner === step.player) continue;
          if (dodgeOffer(ctx, item, id)) {
            item.steps.unshift({ ...step, picks });
            return;
          }
        }
      }
      // ทำผลทีละใบต่อกันทันที (ใบที่เหลือทำต่อหลังผลของใบนี้)
      const [first, ...rest] = picks;
      if (rest.length > 0) item.steps.unshift({ ...step, picks: rest, kage: false });
      applyCardPick(ctx, item, { kind: 'card', player: step.player, sourceId: item.sourceId, prompt: '', candidates: picks, step: step.step }, step.player, first!);
      return;
    }

    case 'coresOffBatch': {
      let alloc = step.alloc;
      // กลับมาหลังถาม Kagemusha: อัญเชิญการ์ด Kagemusha แล้ว = เอฟเฟกต์ทั้งหมดเล็งการ์ดนั้นแทน (กติกา 14 Kagemusha ข้อ 2)
      if (item.kageForce) {
        const kage = item.kageForce.kage;
        item.kageForce = undefined;
        if (kage && onField(ctx, kage)) {
          item.kageDone = [...(item.kageDone ?? []), kage];
          // การ์ด Kagemusha ไม่รับผลเอฟเฟกต์นี้ = ดูดมาแล้วลบทิ้ง
          if (!hits(kage)) return;
          alloc = [{ cardId: kage, n: alloc.reduce((n, a) => n + a.n, 0) }];
        }
      }
      alloc = alloc.filter((a) => a.n > 0 && onField(ctx, a.cardId));
      if (alloc.length === 0) return;
      // ถาม Kagemusha ของทุกเป้าก่อนส่งคอร์ออก
      if (step.kage) {
        for (const a of alloc) {
          if (s.cards[a.cardId]!.owner === me || (item.kageDone ?? []).includes(a.cardId)) continue;
          if (kagemusha(ctx, item, { ...step, alloc }, a.cardId, true)) return;
        }
      }
      // Soul Core (กติกา 07 Q2): เจ้าของการ์ดเลือกของแต่ละตัวให้ครบก่อน แล้วค่อยส่งออกพร้อมกัน
      if (step.to !== 'void') {
        for (const [i, a] of alloc.entries()) {
          if (a.soul !== undefined) continue;
          const card = s.cards[a.cardId]!;
          const n = Math.min(a.n, card.cores.length);
          const normals = card.cores.filter((c) => !s.cores[c]!.isSoul).length;
          const hasSoul = card.cores.some((c) => s.cores[c]!.isSoul);
          if (!hasSoul || n >= card.cores.length || normals < n) continue;
          const withSoul = (soul: boolean): Step => ({ ...step, alloc: alloc.map((x, j) => (j === i ? { ...x, soul } : x)) });
          const where = step.to === 'trash' ? 'แทรช' : 'รีเสิร์ฟ';
          const options = [
            { label: `ส่งคอร์ปกติ ${n} เม็ด (เก็บ Soul Core ไว้)`, steps: [withSoul(false)] },
            { label: n > 1 ? `ส่ง Soul Core + คอร์ปกติ ${n - 1} เม็ด` : 'ส่ง Soul Core', steps: [withSoul(true)] },
          ];
          ask(
            ctx,
            item,
            { kind: 'option', prompt: `${db.get(card.cardNo).name}: เลือกคอร์ที่จะส่งไป${where} ${n} เม็ด`, options: options.map((o) => o.label), step: { do: 'chooseOne', options } },
            card.owner,
          );
          return;
        }
      }
      // ส่งออกทุกตัวต่อกันทันที (ไม่มีการเลือกคั่น)
      item.steps.unshift(...alloc.map((a): Step => ({ do: 'coresOff', cardId: a.cardId, n: a.n, to: step.to, byOpponent: true, soul: a.soul ?? false, ...(step.voidExceptSoul ? { voidExceptSoul: true as const } : {}) })));
      return;
    }

    case 'coresOff': {
      // กติกา 07 Q2: เอฟเฟกต์ส่งคอร์ออก ถ้าการ์ดมี Soul Core เจ้าของการ์ดเลือกได้ว่าจะส่ง Soul Core หรือคอร์ปกติ
      const card = s.cards[step.cardId];
      if (!card || !onField(ctx, step.cardId)) return;
      // BS23 เซฟิโร-แอรีส Lv3: คอร์บนสปิริตของผู้เล่นทุกคนนำออกไม่ได้ทุกกรณี
      {
        const lock = coreTakeLock(s, db, step.cardId);
        if (lock) {
          emitStatic(ctx, lock);
          return;
        }
      }
      // "คอร์จะไม่ถูกนำออกโดยคู่แข่ง" (ทวินเฮดไลอ้อน / คานิคอง …): ตรวจที่นี่ที่เดียว = กันได้ทุกเอฟเฟกต์ รวม "ทุกตัว ตัวละ 1 เม็ด" (ผู้เล่นรายงาน 86.16.1)
      if (step.byOpponent && card.owner !== me) {
        const im = coreRemovalImmuneSource(s, db, step.cardId);
        if (im) {
          emitStatic(ctx, im);
          return;
        }
      }
      // BS23 ชไตน์-บอร์ก: คอร์ที่จะไปรีเสิร์ฟของคู่แข่งโดยเอฟเฟกต์ของเรา ลงแทรชคู่แข่งแทน
      if (step.byOpponent && step.to === 'reserve' && card.owner !== me) {
        const red = staticSources(s, db, [me], 'oppReserveToTrash')[0];
        if (red) {
          emitStatic(ctx, red);
          item.steps.unshift({ ...step, to: 'trash' });
          return;
        }
      }
      let n = Math.min(step.n, card.cores.length);
      // เจ้าแห่งน้ำ โอตโตะ: คู่แข่งทำให้คอร์เหลือต่ำกว่า N เม็ดไม่ได้
      if (n > 0) {
        const floor = coreFloorOf(s, db, step.cardId, !step.byOpponent);
        if (floor && card.cores.length - n < floor.min) {
          n = Math.max(0, card.cores.length - floor.min);
          emitStatic(ctx, floor.src);
        }
      }
      if (n <= 0) return;
      item.coresRemoved = (item.coresRemoved ?? 0) + n;
      if (s.coreOffExhaust && s.coreOffExhaust.turn === s.turn && s.coreOffExhaust.player === item.controller && card.owner !== item.controller && step.to !== 'trash' && step.to !== 'void' && card.state === 'refresh' && card.cores.length - n > 0 && isSpiritCard(s, db, step.cardId)) {
        card.state = 'exhausted';
        emit(ctx, { type: 'exhausted', cardId: step.cardId });
        queueExhaustTriggers(ctx, step.cardId, true);
      }
      const normals = card.cores.filter((c) => !s.cores[c]!.isSoul);
      const soulCore = card.cores.find((c) => s.cores[c]!.isSoul);
      const where = step.to === 'trash' ? 'แทรช' : step.to === 'void' ? 'วอยด์' : 'รีเสิร์ฟ';
      // กติกา 07 ข้อ 4: โซลคอร์ไม่ถูกนำไปวอยด์
      if (step.to === 'void') {
        const moved = normals.slice(0, n);
        if (moved.length === 0) return;
        const preLevel = cardLevel(s, db, step.cardId);
        card.cores = card.cores.filter((c) => !moved.includes(c));
        for (const c of moved) delete s.cores[c];
        emit(ctx, { type: 'coresRemoved', cardId: step.cardId, count: moved.length, to: 'void' });
        const pdef = db.get(card.cardNo);
        if (isSpiritLike(pdef) && depletesAt(ctx, step.cardId, pdef, card.cores.length)) depleteByOpponent(ctx, item, step.cardId, preLevel, !!soulCore);
        return;
      }
      if (step.soul === undefined && soulCore && n < card.cores.length && normals.length >= n) {
        const options = [
          { label: `ส่งคอร์ปกติ ${n} เม็ด (เก็บ Soul Core ไว้)`, steps: [{ ...step, soul: false }] },
          { label: n > 1 ? `ส่ง Soul Core + คอร์ปกติ ${n - 1} เม็ด` : 'ส่ง Soul Core', steps: [{ ...step, soul: true }] },
        ];
        ask(
          ctx,
          item,
          { kind: 'option', prompt: `${db.get(card.cardNo).name}: เลือกคอร์ที่จะส่งไป${where} ${n} เม็ด`, options: options.map((o) => o.label), step: { do: 'chooseOne', options } },
          card.owner,
        );
        return;
      }
      // ไม่ต้องเลือก: คอร์ปกติออกก่อน (คอร์ปกติไม่พอ = Soul Core ออกด้วย)
      const moved = step.soul && soulCore ? [soulCore, ...normals.slice(0, n - 1)] : [...normals, ...(soulCore ? [soulCore] : [])].slice(0, n);
      const owner = s.players[card.owner];
      const preLevel = cardLevel(s, db, step.cardId);
      const hadSoul = !!soulCore;
      card.cores = card.cores.filter((c) => !moved.includes(c));
      if (step.to === 'trash' && step.voidExceptSoul) {
        // BS29 ชไตน์-บอร์ก: โซลคอร์ลงแทรช คอร์ปกติไปวอยด์
        for (const c of moved) {
          if (s.cores[c]!.isSoul) owner.trashCores.push(c);
          else delete s.cores[c];
        }
      } else (step.to === 'trash' ? owner.trashCores : owner.reserve).push(...moved);
      if (step.byOpponent) {
        emit(ctx, { type: 'coresRemoved', cardId: step.cardId, count: moved.length, to: step.to });
        const pdef = db.get(card.cardNo);
        // BS26 คิลเมดีส: สูญสลายแล้วนำกลับไปไว้บนสุดเด็คแทน
        if (step.toDeckTop && isSpiritLike(pdef) && depletesAt(ctx, step.cardId, pdef, card.cores.length, false)) {
          emit(ctx, { type: 'depleted', cardId: step.cardId });
          item.depleted = true;
          item.depletedIds = [...(item.depletedIds ?? []), step.cardId];
          returnCard(ctx, step.cardId, 'deckTop');
          return;
        }
        if (isSpiritLike(pdef) && depletesAt(ctx, step.cardId, pdef, card.cores.length)) depleteByOpponent(ctx, item, step.cardId, preLevel, hadSoul);
      } else {
        emit(ctx, { type: 'coresToTrash', cardId: step.cardId, count: moved.length });
      }
      return;
    }

    case 'underBoost': {
      const nx = s.cards[step.nexusId];
      const topId = item.uTriggerCardId;
      if (!nx?.under?.length || !topId) return;
      const gone = nx.under.shift()!;
      ownerZones(s, gone).trashCards.push(gone);
      emit(ctx, { type: 'underDiscarded', player: nx.owner, nexusId: step.nexusId, cardId: gone });
      s.uTriggerExtraCost = { cardId: topId, amount: (s.uTriggerExtraCost?.cardId === topId ? s.uTriggerExtraCost.amount : 0) + step.amount };
      emitStatic(ctx, { cardId: step.nexusId, source: step.source });
      return;
    }

    case 'deckToUnder': {
      const p = s.players[me];
      const max = Math.min(step.max, p.deck.length);
      if (max <= 0 || !onField(ctx, self)) return;
      if (step.n === undefined) {
        item.steps.unshift({
          do: 'chooseOne',
          options: [
            ...Array.from({ length: max }, (_, i) => ({ label: `นำใบบนสุดเด็ค ${max - i} ใบไปวางคว่ำใต้เน็กซัสนี้`, steps: [{ do: 'deckToUnder' as const, max, n: max - i }] })),
            { label: 'ไม่ใช้', steps: [] },
          ],
        });
        return;
      }
      const ids = p.deck.splice(0, Math.min(step.n, max));
      s.cards[self]!.under = [...(s.cards[self]!.under ?? []), ...ids];
      emit(ctx, { type: 'deckToUnder', player: me, cardId: self, cardIds: ids });
      return;
    }

    case 'ownCoresToReserveUpTo': {
      const candidates = s.players[me].field.filter((id) => spiritLike(id) && s.cards[id]!.cores.length > 0);
      if (step.max <= 0 || candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: `เลือกสปิริตของเราที่จะนำคอร์ 1 เม็ดไปที่รีเสิร์ฟ (อีกไม่เกิน ${step.max} เม็ด)`, candidates, optional: true, skipLabel: 'ไม่ย้ายคอร์เพิ่ม', step });
      return;
    }

    case 'handToUnder': {
      const hand = handCards(s, me);
      if (step.max <= 0 || hand.length === 0 || !onField(ctx, self)) return;
      ask(ctx, item, { kind: 'card', prompt: `เลือกการ์ดในมือที่จะวางคว่ำใต้สปิริตนี้ (อีกไม่เกิน ${step.max} ใบ)`, candidates: hand, optional: true, skipLabel: 'ไม่วางเพิ่ม', step });
      return;
    }

    case 'underDiscard': {
      const host = step.cardId ?? self;
      if (!discardUnder(ctx, host)) return;
      if (step.then) item.steps.unshift(...step.then);
      return;
    }

    case 'allyPoisonBlade': {
      // BS28 ออร์คัส / เบิร์สเวน่อม: เลือกสปิริตของเราที่มี Poison Blade (ทำงานได้ตอนนี้) ทีละตัว
      if (step.count <= 0) return;
      const candidates = s.players[me].field.filter((id) => spiritLike(id) && !(step.exclude ?? []).includes(id) && poisonCountOf(ctx, id) > 0);
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: `เลือกสปิริตของเราที่จะให้ Poison Blade ทำงาน (เหลือ ${step.count} ตัว)`, candidates, step });
      return;
    }

    case 'poisonBlade': {
      // [รวมร่าง] เอคเลอุส: วางการ์ดเพิ่ม (นับครั้งเดียวต่อเอฟเฟกต์)
      if (!step.boosted && s.cards[self]) {
        let extra = 0;
        for (const b of s.cards[self]!.braves) for (const a of db.get(s.cards[b]!.cardNo).abilities) if (a.kind === 'poisonBladeBoost') extra += a.amount;
        item.steps.unshift({ ...step, count: step.count + extra, boosted: true });
        return;
      }
      if (step.count <= 0 || s.players[opp].deck.length === 0) return;
      // เป้าของ Poison Blade = สปิริต/อัลติเมทของคู่แข่งเสมอ (ตามคำอธิบายคีย์เวิร์ด) ไม่ขึ้นกับถ้อยคำของการ์ดที่สั่งให้ทำงาน
      // (เบิร์สเวน่อม "ให้ Poison Blade ของสปิริตของเรา…ทำงาน" = spiritsOnly → เคยเล็งอัลติเมทไม่ได้)
      const candidates = s.players[opp].field.filter((id) => isSpiritCard(s, db, id) && hits(id));
      if (candidates.length === 0) return;
      // ถามเสมอแม้มีเป้าตัวเดียว: Kagemusha / ซิกเฟซุล ของคู่แข่งดักได้ตอนเลือกเป้า
      ask(ctx, item, { kind: 'card', prompt: `Poison Blade: เลือกสปิริต/อัลติเมทของคู่แข่งที่จะวางการ์ดใบบนสุดเด็คคู่แข่งไว้ใต้ (เหลือ ${step.count} ใบ)`, candidates, step });
      return;
    }

    case 'destroyMoveUnder': {
      const candidates = s.players[opp].field.filter((id) => spiritLike(id) && matchesFilter(s, db, id, step.filter) && hits(id));
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริต/อัลติเมทของคู่แข่งที่จะทำลาย (การ์ดที่อยู่ใต้ย้ายไปใต้ตัวอื่น)', candidates, step });
      return;
    }

    case 'placeUnderOpponent': {
      const left = step.cardIds.filter((id) => s.cards[id]);
      if (left.length === 0) return;
      const candidates = s.players[opp].field.filter((id) => isSpiritCard(s, db, id) && hits(id));
      if (candidates.length === 0) {
        // ไม่มีตัวอื่นให้วาง: ลงแทรชเจ้าของ
        for (const id of left) s.players[s.cards[id]!.owner].trashCards.push(id);
        return;
      }
      if (candidates.length === 1) {
        s.cards[candidates[0]!]!.under = [...(s.cards[candidates[0]!]!.under ?? []), ...left];
        emit(ctx, { type: 'deckToUnder', player: opp, cardId: candidates[0]!, cardIds: left });
        return;
      }
      ask(ctx, item, { kind: 'card', prompt: `เลือกสปิริต/อัลติเมทของคู่แข่งที่จะวางการ์ด ${left.length} ใบไว้ใต้`, candidates, step });
      return;
    }

    case 'bpStayThisTurn':
      s.turnBpStay = [...(s.turnBpStay ?? []).filter((t) => t.turn === s.turn), { player: me, turn: s.turn, filter: step.filter, by: self, source: item.source ?? 0, ...(step.anyWay ? { anyWay: true as const } : {}), ...(step.may ? { may: true as const } : {}) }];
      return;

    case 'levelOneChosenThisTurn': {
      const candidates = s.players[opp].field.filter((id) => matchesFilter(s, db, id, step.filter) && hits(id));
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริตของคู่แข่ง: ในเทิร์นนี้ถือว่าเป็น Lv1', candidates, step });
      return;
    }

    case 'returnCoresToVoid': {
      const p = s.players[me];
      const back = step.coreIds.filter((c) => p.reserve.includes(c));
      if (back.length === 0) return;
      for (const c of back) {
        removeFrom(p.reserve, c);
        delete s.cores[c];
      }
      emit(ctx, { type: 'coresMoved', player: me, count: back.length });
      return;
    }

    case 'levelCostBoostThisTurn':
      s.turnLevelBoosts = [...(s.turnLevelBoosts ?? []).filter((t) => t.turn === s.turn), { target: opp, turn: s.turn, filter: step.filter, amount: step.amount, by: self, source: item.source ?? 0 }];
      return;

    case 'unblockableBySpiritsThisTurn':
      s.spiritUnblockTurns = [...(s.spiritUnblockTurns ?? []).filter((t) => t.turn === s.turn), { player: me, turn: s.turn, filter: step.filter }];
      return;

    case 'costSetChosenThisTurn': {
      const candidates = s.players[me].field.filter((id) => matchesFilter(s, db, id, step.filter));
      if (candidates.length === 0) return;
      if (candidates.length === 1) {
        s.turnCostSets = [...(s.turnCostSets ?? []).filter((t) => t.turn === s.turn && t.cardId !== candidates[0]), { cardId: candidates[0]!, turn: s.turn, cost: step.cost }];
        emit(ctx, { type: 'bpBuffed', cardId: candidates[0]!, amount: 0 });
        return;
      }
      ask(ctx, item, { kind: 'card', prompt: `เลือกการ์ดของเรา: ในเทิร์นนี้ถือว่ามีคอสต์ ${step.cost}`, candidates, step });
      return;
    }

    case 'unblockableByUltimatesThisTurn':
      s.ultUnblockTurns = [...(s.ultUnblockTurns ?? []).filter((t) => t.turn === s.turn), { player: me, turn: s.turn, filter: step.filter }];
      return;

    case 'bigMillLifeThisTurn':
      s.bigMillLife = [...(s.bigMillLife ?? []).filter((b) => b.turn === s.turn), { player: me, turn: s.turn, min: step.min, sourceId: self }];
      return;

    case 'peekOneHandDestroy': {
      const hand = handCards(s, opp);
      if (hand.length === 0) return;
      // เลือกการ์ดในมือคู่แข่งแบบคว่ำหน้า (สับก่อน: เหมือนทิ้งแบบสุ่ม)
      const [order, next] = shuffle(hand, s.rng);
      s.rng = next;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกการ์ดในมือคู่แข่ง (คว่ำหน้า) 1 ใบที่จะดู', candidates: order, blind: true, step });
      return;
    }

    case 'noMillThisTurn':
      s.noMillTurns = [...(s.noMillTurns ?? []).filter((t) => t.turn === s.turn), { player: me, turn: s.turn, cardId: self, source: item.source ?? 0 }];
      return;

    case 'onBattleBlocked': {
      // SJ16 อัลติเมท ดราโกนิก-ทอรัส: จดไว้กับการต่อสู้ → lifeOnBlocked (game.ts) เข้าคิวตอนถูกป้องกัน
      const b = s.battle;
      if (!b || b.attackerId !== self) return;
      // ถูกป้องกันไปแล้ว (เอฟเฟกต์ทำงานหลังประกาศป้องกัน) = ทำเลย
      if (b.blockers.length > 0) item.steps.unshift(...step.steps);
      else b.blockedSteps = [...(b.blockedSteps ?? []), { cardId: self, controller: me, steps: [...step.steps], ...(item.source !== undefined ? { source: item.source } : {}) }];
      return;
    }

    case 'ultimateSymbolsSetChosen': {
      const candidates = s.players[me].field.filter((id) => db.get(s.cards[id]!.cardNo).type === 'ultimate');
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: `เลือกอัลติเมทของเรา: ในเทิร์นนี้เจ็มอัลติเมทกลายเป็น ${step.count} เม็ด`, candidates, step });
      return;
    }

    case 'onBattleHitLife': {
      const who = step.target === 'subject' ? item.subjectId : self;
      if (who && s.battle && s.battle.attackerId === who) s.battle.hitLifeSteps = [...(s.battle.hitLifeSteps ?? []), { cardId: who, controller: me, steps: step.steps, ...(item.source !== undefined ? { source: item.source } : {}) }];
      return;
    }

    case 'battleUnblockableLowerLevel':
      if (s.battle && s.battle.attackerId === self) s.battle.unblockLowerLevel = true;
      return;

    case 'atBattleResolve':
      if (s.battle && !s.battle.resolved)
        s.battle.resolveEffects = [...(s.battle.resolveEffects ?? []), { controller: me, sourceId: item.sourceId, steps: [...step.steps], paidWithSoul: item.paidWithSoul, trashWhenDone: false, ...(item.grantedHost ? { grantedHost: item.grantedHost } : {}) }];
      return;

    case 'seal': {
      // กติกา 16 ข้อ 1: โซลคอร์ของเรา (บนการ์ดนี้ / รีเสิร์ฟ) → ไลฟ์ของเรา · วางหน้าสุด = ไลฟ์ลดเอาคอร์ปกติออกก่อน (ข้อ 3)
      const p = s.players[me];
      const isSoul = (c: string) => !!s.cores[c]?.isSoul && s.cores[c]!.owner === me;
      // SD35 มิสทรัล-บิท: โซลคอร์บนสปิริตของเราตัวไหนก็ได้
      const holder = step.from === 'allies' ? p.field.find((id) => onField(ctx, id) && s.cards[id]!.cores.some(isSoul) && coreFree(id) && (!step.filter || matchesFilter(s, db, id, step.filter))) : step.from !== 'reserve' && onField(ctx, self) && coreFree(self) ? self : undefined;
      const onSelf = holder ? s.cards[holder]!.cores.find(isSoul) : undefined;
      const inReserve = !onSelf && step.from !== 'self' && step.from !== 'allies' ? p.reserve.find(isSoul) : undefined;
      const soul = onSelf ?? inReserve;
      if (!soul) return;
      if (onSelf) s.cards[holder!]!.cores = s.cards[holder!]!.cores.filter((c) => c !== soul);
      else p.reserve = p.reserve.filter((c) => c !== soul);
      p.life.unshift(soul);
      s.sealBy = { ...(s.sealBy ?? {}), [me]: self };
      emit(ctx, { type: 'sealed', player: me, cardId: self });
      // PX16: เบิร์ส "หลังจากเราหรือคู่แข่ง Seal"
      for (const pl of PLAYERS) pendBurst(ctx, pl, 'afterSeal');
      // BS29: "เมื่อเรา Seal" (การ์ดบนสนาม + การ์ดในมือ/แทรชที่มี zone)
      queueRightAfterCurrent(ctx, () => {
        const batch = newBatch(ctx);
        for (const id of [...p.field, ...teamHand(s, me), ...teamTrash(s, me)]) queueTriggers(ctx, id, 'ownSealed', batch);
      });
      // นำโซลคอร์ออกจากสปิริตจนคอร์ไม่พอเลเวล 1 = สูญสลาย (กติกา 16 ข้อ 1 · กติกา 09)
      if (onSelf) checkDepletion(ctx);
      return;
    }

    case 'unsealSwap': {
      // กติกา 16 ข้อ 3: เลือกเอาโซลคอร์ออกจากไลฟ์แทนคอร์ปกติที่ออกไปแล้ว = สลับที่กัน (จำนวนไลฟ์ที่ลดเท่าเดิม)
      const p = s.players[step.player];
      const soul = p.life.find((c) => s.cores[c]?.isSoul);
      const pile = step.to === 'trash' ? p.trashCores : p.reserve;
      if (!soul || !pile.includes(step.coreId)) return;
      p.life = p.life.filter((c) => c !== soul);
      pile.splice(pile.indexOf(step.coreId), 1);
      p.life.push(step.coreId);
      pile.push(soul);
      emit(ctx, { type: 'unsealed', player: step.player });
      return;
    }

    case 'atBattleEnd':
      s.battle?.endEffects.push({
        controller: me,
        sourceId: item.sourceId,
        steps: [...step.steps],
        paidWithSoul: item.paidWithSoul,
        trashWhenDone: false,
        ...(item.source !== undefined ? { source: item.source } : {}),
        ...(item.subjectId ? { subjectId: item.subjectId } : {}),
        ...(item.grantedHost ? { grantedHost: item.grantedHost } : {}),
        // การ์ดต้นเหตุอยู่บนสนามตอนตั้งเอฟเฟกต์: จำไว้ว่าเป็นร่างไหน (ออกแล้วกลับมาใหม่ = "สปิริตนี้" ไม่ใช่ใบนี้)
        ...(onField(ctx, item.sourceId) ? { selfLeft: s.cards[item.sourceId]!.leftField ?? 0 } : {}),
      });
      return;

    case 'deathEffectReturn': {
      // SD34 พระราชวังโบราณแห่งอเมทิสต์ Lv2: ตรวจตอนเอฟเฟกต์ "เมื่อถูกทำลาย/สูญสลายโดยคู่แข่ง" ทำงานจบ
      const src = staticSources(s, db, [s.cards[item.sourceId]?.owner ?? me], 'deathEffectToHand')[0];
      if (!src || !s.depleting?.includes(item.sourceId)) return;
      emitStatic(ctx, src);
      item.steps.unshift({ do: 'returnSelfToHand' });
      return;
    }

    case 'returnSelfToHand': {
      // การ์ดนี้กำลังรอลงแทรช (เอฟเฟกต์ "เมื่อถูกทำลาย…สปิริตนี้กลับขึ้นมือ" เช่น เทวดา โปรติเอล):
      // เปลี่ยนสถานะรอเป็นรอขึ้นมือ (กฎทางการ Ver.17.0 ข้อ 8) · คอร์กลับรีเสิร์ฟตอนย้ายจริง
      const w = s.cards[item.sourceId]?.waiting;
      if (w && !w.detached && !w.to && s.depleting?.includes(item.sourceId)) {
        w.to = 'hand';
        w.gainBy = me;
        w.gainSrc = item.sourceId;
        emit(ctx, { type: 'bounced', player: s.cards[item.sourceId]!.owner, cardId: item.sourceId });
        if (step.then) item.steps.unshift(...step.then);
        return;
      }
    }
      if (!onField(ctx, item.sourceId) || !sameSelf(ctx, item)) return;
      const selfSpirit = isSpiritCard(s, db, item.sourceId) && db.get(s.cards[item.sourceId]!.cardNo).type !== 'ultimate';
      if (leaveField(ctx, item.sourceId, 'hand') === 'trash') return;
      emit(ctx, { type: 'bounced', player: me, cardId: item.sourceId });
      // "เมื่อสปิริตของเรากลับขึ้นมือ/เด็ค" (บลูเฮด / No.9) ทำงานกับสปิริตที่นำตัวเองกลับขึ้นมือด้วย
      // (ผู้เล่นรายงาน 86.10.3: โซนิควอสป์-เอ กลับขึ้นมือเมื่อจบการต่อสู้ บลูเฮดไม่ทำงาน · เดิมปลุกเฉพาะทาง returnCard)
      if (selfSpirit) {
        const owner = s.cards[item.sourceId]!.owner;
        const back = item.sourceId;
        queueRightAfterCurrent(ctx, () => {
          const batch = newBatch(ctx);
          for (const id of [...s.players[owner].field]) {
            queueTriggers(ctx, id, 'allyReturned', batch, { subject: back });
            queueTriggers(ctx, id, 'allyReturnedToHand', batch, { subject: back });
          }
        });
      }
      if (step.then) item.steps.unshift(...step.then);
      return;

    case 'setBurstFromHand': {
      if (burstReplaceLocked(s, db, me)) return;
      // กติกา 06 Q5: การ์ดที่วางนอกมือนำมาเซ็ทเบิร์สไม่ได้
      const candidates = (step.withShown ? s.players[me].hand : handCards(s, me)).filter((id) => db.get(s.cards[id]!.cardNo).burst);
      if (candidates.length === 0) return;
      ask(ctx, item, step.then ? { kind: 'card', prompt: 'เลือกการ์ดที่มีเอฟเฟกต์ Burst บนมือไปเซ็ท', candidates, step } : { kind: 'card', prompt: 'เลือกการ์ดที่มีเอฟเฟกต์ Burst บนมือไปเซ็ท (ไม่เลือกก็ได้)', candidates, optional: true, step });
      return;
    }

    case 'catalyze': {
      /** โซลเบิร์สที่สั่งใช้ได้ด้วย Catalyze นี้ (สีตรง) */
      const fits = (id: string | null | undefined) => {
        if (!id) return false;
        const d = db.get(s.cards[id]!.cardNo);
        const b = d.abilities.find((x) => x.kind === 'burst');
        return !!b && b.kind === 'burst' && (!!b.soul || !!step.anyBurst) && !(step.color && !d.colors.includes(step.color)) && !(step.colors && !step.colors.some((c) => d.colors.includes(c))) && !(step.maxCost !== undefined && d.cost > step.maxCost);
      };
      // 2VS2: สั่งใช้เบิร์สของเพื่อนร่วมทีมได้ (เจ้าของโปรเจกต์กำหนด) · ใช้ได้ทั้งสองใบ = เลือก
      if (step.burstSeat === undefined && s.players[me].partner) {
        const mine = activeSeat(s, me);
        const other = mine === 0 ? 1 : 0;
        const ok = [mine, other].filter((seat) => fits(zonesOf(s, me, seat as 0 | 1).burst));
        if (ok.length === 0) return;
        if (ok.length === 1) {
          item.steps.unshift({ ...step, burstSeat: ok[0] as 0 | 1 });
          return;
        }
        item.steps.unshift({
          do: 'chooseOne',
          options: [
            { label: `${step.anyBurst ? '' : 'Catalyze: '}สั่งใช้เบิร์สของเรา`, steps: [{ ...step, burstSeat: mine }] },
            { label: `${step.anyBurst ? '' : 'Catalyze: '}สั่งใช้เบิร์สของเพื่อนร่วมทีม`, steps: [{ ...step, burstSeat: other }] },
          ],
        });
        return;
      }
      const burstId = step.burstSeat === undefined ? s.players[me].burst : zonesOf(s, me, step.burstSeat).burst;
      if (!burstId || !fits(burstId)) return;
      const def = db.get(s.cards[burstId]!.cardNo);
      const ab = def.abilities.find((x) => x.kind === 'burst');
      if (!ab || ab.kind !== 'burst') return;
      emit(ctx, { type: 'catalyze', cardId: item.sourceId, burstId, ...(step.anyBurst ? { plain: true as const } : {}) });
      // BS12 มิสึรุกิ: นับสปิริตคู่แข่งที่เบิร์สนี้ทำลาย/ทำให้สูญสลาย (นับใน destroy ของ ctx.ts และ depleteByOpponent)
      if (step.countKills) s.burstKills = { burstId, controller: me, count: 0 };
      // สั่งใช้ทันทีหลังเอฟเฟกต์นี้ (afterAll = หลังเอฟเฟกต์ทั้งหมดที่รออยู่ · Q18942)
      s.queue.splice(step.afterAll ? s.queue.length : 1, 0, {
        controller: me,
        sourceId: burstId,
        steps: [{ do: 'openBurst' }, ...ab.steps],
        paidWithSoul: false,
        trashWhenDone: false,
        announce: false,
        catalyzed: true,
        ...(step.allTargets ? { allTargets: true } : {}),
        ...(step.lifeAs && nameHas(def, step.lifeAs.names) ? { lifeAs: step.lifeAs.life } : {}),
      });
      // "หลังจากเบิร์สนั้นถูกสั่งใช้": ต่อท้ายเบิร์ส (subject = เบิร์สนั้น)
      if (step.then?.length) {
        // จ่ายโซลคอร์แล้วเลเวลลดจนไม่เข้าเลเวลของ Catalyze / ออกจากสนาม = ท่อนหลังไม่ทำงาน (Q5720 降魔明王 · Q9542 · Q9522)
        const catAb = s.cards[item.sourceId] && item.source !== undefined && item.source !== null ? db.get(s.cards[item.sourceId]!.cardNo).abilities.find((a) => a.source === item.source && a.kind === 'trigger') : undefined;
        const lvCheck: Step[] = catAb?.kind === 'trigger' && catAb.levels.length > 0 ? [{ do: 'requireSelfLevel', levels: catAb.levels }] : [];
        s.queue.splice(2, 0, {
          controller: me,
          sourceId: item.sourceId,
          steps: [...lvCheck, ...step.then],
          paidWithSoul: false,
          trashWhenDone: false,
          announce: false,
          started: true,
          subjectId: burstId,
          catalyzeThenFor: burstId,
          ...(item.source !== undefined ? { source: item.source } : {}),
        });
      }
      return;
    }

    case 'buffSelf':
      if (!onField(ctx, self) || !holds(step.if)) return;
      if (step.untilBattleEnd) {
        // ไม่บอกระยะเวลา: มีผลจนจบการต่อสู้นั้น (หรือออกจากสนาม / ต้นเหตุหมดผล เช่น เลเวลตก)
        const by = s.battle ? whileSource(ctx, item) : undefined;
        if (by) s.cards[self]!.battleBpBy = [...(s.cards[self]!.battleBpBy ?? []), { amount: step.amount, by }];
        else s.cards[self]!.battleBp = (s.cards[self]!.battleBp ?? 0) + step.amount;
        emit(ctx, { type: 'bpBuffed', cardId: self, amount: step.amount });
      } else addTurnBp(ctx, self, step.amount);
      return;

    case 'buffSubject':
      if (item.subjectId && onField(ctx, item.subjectId) && step.untilBattleEnd && s.battle) {
        const c = s.cards[item.subjectId]!;
        const by = whileSource(ctx, item);
        if (by) c.battleBpBy = [...(c.battleBpBy ?? []), { amount: step.amount, by }];
        else c.battleBp = (c.battleBp ?? 0) + step.amount;
        emit(ctx, { type: 'bpBuffed', cardId: item.subjectId, amount: step.amount });
      } else if (item.subjectId && onField(ctx, item.subjectId)) addTurnBp(ctx, item.subjectId, step.amount);
      return;

    case 'buffChosen': {
      // BS20 ฟินิชโบลว์: ตัวที่ pickAlly เพิ่งเลือก
      if (step.chosen) {
        const id = item.chosenId;
        if (!id || !onField(ctx, id)) return;
        if (step.untilBattleEnd && s.battle) {
          s.cards[id]!.battleBp = (s.cards[id]!.battleBp ?? 0) + step.amount;
          emit(ctx, { type: 'bpBuffed', cardId: id, amount: step.amount });
        } else addTurnBp(ctx, id, step.amount);
        return;
      }
      // "ในเทิร์นนี้ สปิริต 1 ตัว BP-N" (เมจิคัลดรอว์ ฯลฯ) = [เอฟเฟกต์ BP-]: Charge ของเราเพิ่มให้
      const minus = step.amount < 0 && !step.untilBattleEnd;
      if (minus && !step.charged) {
        const bonus = chargeBonus(s, db, me, 'bpMinusBoost');
        item.steps.unshift({ ...step, amount: step.amount - bonus, charged: true });
        return;
      }
      const candidates = (step.ally ? s.players[me].field : PLAYERS.flatMap((p) => s.players[p].field)).filter(
        (id) => spiritLike(id) && (!step.filter || matchesFilter(s, db, id, step.filter)) && (!minus || s.cards[id]!.owner === me || hits(id)),
      );
      if (candidates.length === 0) return;
      if (minus) {
        ask(ctx, item, { kind: 'card', prompt: `เลือกสปิริต 1 ตัว BP${step.amount.toLocaleString('en-US')} ในเทิร์นนี้`, candidates, step });
        return;
      }
      // BSC02: BP+ เท่ากับ BP ของสปิริตที่เพิ่งเสื่อมสภาพ (ไม่มี = ไม่ทำ)
      if (step.amountFrom === 'exhaustedBp') {
        if (item.exhaustedBp === undefined) return;
        item.steps.unshift({ ...step, amount: item.exhaustedBp, amountFrom: undefined });
        return;
      }
      ask(ctx, item, { kind: 'card', prompt: `เลือกสปิริต 1 ตัว ได้ BP+${step.amount} ${step.untilBattleEnd ? 'ในการต่อสู้นี้' : 'ในเทิร์นนี้'}`, candidates, step });
      return;
    }

    case 'mustBlock': {
      // subject: True-Rage ที่ให้สปิริตเรา (ปราสาทมังกรระอุ) = ผู้โจมตีที่เป็นต้นเหตุ
      const who = step.subject ? item.subjectId : self;
      if (who && s.battle?.attackerId === who && holds(step.if)) {
        // Rage (spiritsOnly) ไม่ลดระดับ True-Rage ที่ทำงานไปแล้ว
        if (step.spiritsOnly && !s.battle.mustBlock) s.battle.mustBlockSpirits = true;
        if (!step.spiritsOnly) delete s.battle.mustBlockSpirits;
        s.battle.mustBlock = true;
        // True-Rage ไม่ได้ถูกยกเลิกไปด้วยเมื่อตีระบุทำให้ Consecutive Blade ไม่เกิดผล
        s.battle.mustBlockBeforeBlade = true;
        emit(ctx, { type: 'mustBlock', cardId: who });
        blockKeywordActivated(ctx, me);
      }
      return;
    }

    case 'destroyAllOpponent': {
      // BS22 อิมพีเรียล-ไฮดรา: เอฟเฟกต์ของตัวที่ถูกทำลายโดยเอฟเฟกต์นี้ไม่ทำงาน
      if (step.noEffects) item.destroyNoEffects = true;
      const f = bpBoost && step.filter.maxBp !== undefined ? { ...step.filter, maxBp: step.filter.maxBp + bpBoost.amount } : step.filter;
      if (bpBoost) emitStatic(ctx, bpBoost.src);
      // BS28 อัลติเมทเฟลม: ของผู้เล่นทุกคน (การ์ดของเราไม่ต้องผ่าน hits)
      let pool = [...(step.bothSides ? s.players[me].field : []), ...s.players[opp].field];
      // Q955–957: Kagemusha ใช้กับเอฟเฟกต์ "…ทั้งหมด" ได้ = เกิดผลกับตัว Kagemusha ตัวเดียว
      {
        const g = kageAllGate(ctx, item, step, pool.filter((id) => s.cards[id]!.owner === opp && matchesFilter(s, db, id, f) && hits(id)));
        if (g === 'asked') return;
        if (g) pool = [g.only];
      }
      for (const id of pool) {
        if (matchesFilter(s, db, id, f) && (s.cards[id]!.owner === me || hits(id))) {
          destroyRecorded(ctx, item, id, me, { bySource: item.sourceId, effect: true });
        }
      }
      return;
    }

    case 'ifDestroyed': {
      const f = step.filter;
      const hit = (item.destroyedByThis ?? []).some(
        (d) => (f.minBp === undefined || d.bp >= f.minBp) && (!f.types || f.types.includes(d.type as never)) && (!f.opponent || d.opponent),
      );
      if (hit) item.steps.unshift(...step.steps);
      else if (step.else) item.steps.unshift(...step.else);
      return;
    }

    case 'destroyOpponentBrave': {
      if (!holds(step.if)) return;
      // ข้อความ "เบรฟของสปิริตรวมร่าง" (ไม่พูดถึงอัลติเมท) = ไม่รวมเบรฟของอัลติเมทรวมร่าง (spiritLike · รายงานผู้เล่น 83.0.0: โซดิแอคซอร์ด)
      const candidates = [...new Set(s.players[opp].field.filter((id) => (step.anyHost || spiritLike(id)) && (!step.hostFilter || matchesFilter(s, db, id, step.hostFilter))).flatMap((id) => s.cards[id]!.braves))].filter((b) => step.braveMaxCost === undefined || db.get(s.cards[b]!.cardNo).cost <= step.braveMaxCost).filter(hits);
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกเบรฟที่รวมร่างอยู่ของคู่แข่ง 1 ใบที่จะทำลาย', candidates, step });
      return;
    }

    case 'opponentBottomsOwn': {
      const candidates = s.players[opp].field.filter((id) => spiritLike(id) && matchesFilter(s, db, id, step.filter) && hits(id));
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริตของตัวเอง 1 ตัวที่จะกลับไปไว้ใต้สุดเด็ค', candidates, step }, opp);
      return;
    }

    case 'opponentDestroysOwn': {
      const maxCost = step.costFrom === 'chosen' ? (item.chosenId && s.cards[item.chosenId] ? db.get(s.cards[item.chosenId]!.cardNo).cost : -1) : Infinity;
      const candidates = s.players[opp].field.filter((id) => matchesFilter(s, db, id, step.filter) && fieldCost(s, db, id) <= maxCost && hits(id));
      if (candidates.length === 0) return;
      if ((step.count ?? 1) > 1) item.steps.unshift({ ...step, count: (step.count ?? 1) - 1 });
      ask(ctx, item, { kind: 'card', prompt: 'เลือกการ์ดของตัวเอง 1 ใบที่จะถูกทำลาย', candidates, step }, opp);
      return;
    }

    case 'buffAlliesNow':
      // BS19 ชาร์จออร่า: เฉพาะตัวที่ตรงตัวกรองตอนนี้ (BP+ ติดตัวจนจบเทิร์น)
      for (const id of s.players[me].field) {
        if (!spiritLike(id) || (step.filter && !matchesFilter(s, db, id, step.filter))) continue;
        s.cards[id]!.turnBp += step.amount;
        emit(ctx, { type: 'bpBuffed', cardId: id, amount: step.amount });
      }
      return;

    case 'declareFamily': {
      // BS19 ทรานส์เฟอร์ ดราก้อน: ระบุได้ทุกเผ่า แต่เผ่าที่ไม่มีบนสนามคู่แข่งไม่เกิดผล = ให้เลือกจากเผ่าของสปิริตคู่แข่งบนสนาม
      const fams = [...new Set(s.players[opp].field.filter((id) => spiritLike(id)).flatMap((id) => cardFamilies(s, db, id)))].sort();
      if (fams.length === 0) return;
      const fill = (f: string) => JSON.parse(JSON.stringify(step.steps).split('$family').join(f)) as Step[];
      item.steps.unshift({ do: 'chooseOne', prompt: 'ระบุเผ่า 1 เผ่า', options: fams.map((f) => ({ label: `ระบุเผ่า [${f}]`, steps: fill(f) })) });
      return;
    }

    case 'unblockableLevelThisTurn':
      if (onField(ctx, self)) s.unblockLevelTurn = [...(s.unblockLevelTurn ?? []).filter((u) => u.turn === s.turn), { cardId: self, turn: s.turn, level: step.level }];
      return;

    case 'thisMagicToHand': {
      const id = item.sourceId;
      if (!item.trashWhenDone || inAnyZone(ctx, me, id) || gainLocked(ctx, undefined)) return;
      item.trashWhenDone = false;
      s.players[me].hand.push(id);
      emit(ctx, { type: 'cardToHand', player: me, cardId: id, from: 'used' });
      return;
    }

    case 'placeThisMagic': {
      // BS19 เฟลมฟิลด์ ฯลฯ: เมจิคที่ใช้เสร็จ (กำลังจะลงแทรช) → วางบนฟิลด์ มีผลต่อเนื่อง
      const id = item.sourceId;
      if (!item.trashWhenDone || inAnyZone(ctx, me, id)) return;
      item.trashWhenDone = false;
      const p = s.players[me];
      p.fieldMagics = [...(p.fieldMagics ?? []), id];
      emit(ctx, { type: 'songPlaced', player: me, cardId: id, from: 'used', fieldMagic: true });
      return;
    }

    case 'fieldMagicExpire': {
      const id = item.sourceId;
      const p = ownerZones(s, id);
      if (!(p.fieldMagics ?? []).includes(id)) return;
      // สปิริตที่ถูกทำลายคงอยู่บนสนามไปแล้ว (เจ้าของเทิร์นให้เอฟเฟกต์ "คงอยู่" ทำก่อน) = ไม่หมดผล (Q&A ทางการ Q25118)
      if (step.victim && onField(ctx, step.victim)) return;
      p.fieldMagics = (p.fieldMagics ?? []).filter((x) => x !== id);
      p.trashCards.push(id);
      emit(ctx, { type: 'songRemoved', player: s.cards[id]!.owner, cardId: id, to: 'trash', fieldMagic: true });
      return;
    }

    case 'buffAllies':
      // ตัวที่อยู่บนสนามตอนนี้: แสดงแอนิเมชัน BP+ (ค่าจริงคิดจาก turnBuffs ใน currentBp)
      for (const id of s.players[me].field) {
        const def = db.get(s.cards[id]!.cardNo);
        if ((def.type === 'spirit' || def.type === 'brave') && (!step.filter || matchesFilter(s, db, id, step.filter)))
          emit(ctx, { type: 'bpBuffed', cardId: id, amount: step.amount });
      }
      s.turnBuffs = [...(s.turnBuffs ?? []).filter((b) => b.turn === s.turn), { player: me, turn: s.turn, amount: step.amount, ...(step.filter ? { filter: step.filter } : {}), sourceId: item.sourceId }];
      return;

    case 'summonFromTrashFree': {
      // BSC04 มิเรีย: คอสต์ต่ำกว่าสปิริตต้นเหตุ (ที่ถูกทำลาย)
      if (step.belowSubjectCost) {
        const sub = item.subjectId && s.cards[item.subjectId];
        if (!sub) return;
        item.steps.unshift({ ...step, belowSubjectCost: undefined, filter: { ...step.filter, maxCost: db.get(sub.cardNo).cost - 1 } });
        return;
      }
      // BS29 ไดนาเอียล: จำนวนใบ = CountPer (ถามทีละใบ)
      if (step.maxPer) {
        const k = countPer(ctx, item, step.maxPer);
        item.steps.unshift(...Array.from({ length: k }, () => ({ ...step, maxPer: undefined, max: 1 }) as Step));
        return;
      }
      if ((step.max ?? 1) < 1) return;
      const candidates = myTrash(s, me).filter((id) => matchesFilter(s, db, id, step.filter) && inTrashOk(id) && conditionOk(id, step.ignoreCondition) && (!step.fromMilled || (item.milled ?? []).includes(id)) && (!step.fromSubject || id === item.subjectId));
      if (candidates.length === 0) return;
      if (step.mandatory) ask(ctx, item, { kind: 'card', prompt: 'เลือกการ์ดในแทรชที่จะอัญเชิญไม่จ่ายคอสต์ (ต้องอัญเชิญเท่าที่ทำได้)', candidates, step });
      else ask(ctx, item, { kind: 'card', prompt: 'เลือกการ์ดในแทรชที่จะอัญเชิญไม่จ่ายคอสต์', candidates, optional: true, skipLabel: 'ไม่อัญเชิญ', step });
      return;
    }

    case 'opponentDeckDiscardOne': {
      const revealed = s.players[opp].deck.slice(0, step.count);
      if (revealed.length === 0) return;
      emit(ctx, { type: 'cardsRevealed', player: opp, cardIds: revealed });
      ask(ctx, item, { kind: 'card', prompt: 'เลือกการ์ดของคู่แข่ง 1 ใบทิ้งลงแทรช (ที่เหลือนำกลับบนสุดเด็คโดยเรียงลำดับได้)', candidates: revealed, revealed, step });
      return;
    }

    case 'refreshBravedUltimatesNoUTrigger': {
      for (const id of [...s.players[me].field]) {
        const c = s.cards[id]!;
        if (db.get(c.cardNo).type !== 'ultimate' || c.braves.length === 0 || c.state !== 'exhausted') continue;
        refreshByEffect(ctx, id, item.sourceId);
        if (s.cards[id]!.state === 'refresh') s.uTriggerOff = [...(s.uTriggerOff ?? []).filter((x) => x.turn === s.turn), { cardId: id, turn: s.turn }];
      }
      return;
    }

    case 'markChosenAlly': {
      const candidates = s.players[me].field.filter((id) => matchesFilter(s, db, id, step.filter));
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกการ์ดของเรา 1 ใบ', candidates, step });
      return;
    }

    case 'revealPickRestTrash': {
      const revealed = s.players[me].deck.slice(0, step.count);
      if (revealed.length === 0) return;
      emit(ctx, { type: 'cardsRevealed', player: me, cardIds: revealed });
      const candidates = gainLocked(ctx, item.sourceId) ? [] : revealed.filter((id) => matchesFilter(s, db, id, step.filter));
      if (candidates.length === 0) {
        if (step.rest === 'bottom') item.steps.unshift({ do: 'toDeckBottom', cardIds: revealed });
        else if (step.rest === 'top') item.steps.unshift({ do: 'toDeckTop', cardIds: revealed });
        else mill(ctx, me, revealed);
        return;
      }
      const restText = step.rest === 'bottom' ? 'ที่เหลือไว้ใต้สุดเด็ค' : step.rest === 'top' ? 'ที่เหลือไว้บนสุดเด็คตามเดิม' : 'ที่เหลือลง Trash';
      ask(ctx, item, { kind: 'card', prompt: `เลือกการ์ด 1 ใบขึ้นมือ ${restText}`, candidates, revealed, step });
      return;
    }

    case 'returnFromTrash': {
      if (!holds(step.if)) return;
      if (gainLocked(ctx, undefined)) return;
      // BS09 วัดอรุณ: นำการ์ดในแทรชกลับขึ้นมือไม่ได้
      {
        const block = trashReturnBlocker(s, db, me);
        if (block) {
          if (myTrash(s, me).some((id) => matchesFilter(s, db, id, step.filter))) emitStatic(ctx, block);
          return;
        }
      }
      const candidates = myTrash(s, me).filter((id) => matchesFilter(s, db, id, step.filter) && inTrashOk(id));
      if (candidates.length === 0) return;
      if (step.all) {
        for (const id of candidates) {
          takeFromTrash(ctx, id);
          s.players[me].hand.push(id);
          emit(ctx, { type: 'cardToHand', player: me, cardId: id, from: 'trash' });
        }
        return;
      }
      ask(ctx, item, { kind: 'card', prompt: 'เลือกการ์ดในแทรช 1 ใบกลับขึ้นมือ', candidates, step });
      return;
    }

    case 'endAttackStepAfterBattle': {
      if (!s.battle || endAttackStepLocked(ctx, me)) return;
      // BS10 โฮเนะสุมิ: เอฟเฟกต์ "จบแอทแท็คสเต็ป" ของเมจิค → คู่แข่งส่งโซลคอร์บนโฮเนะสุมิลงแทรชได้ = ไร้ผล ถ้าเราไม่จ่ายเพิ่ม
      const srcCard = s.cards[item.sourceId];
      const isMagic = !!srcCard && (db.get(srcCard.cardNo).type === 'magic' || !!item.asMagic);
      const counter = !step.checked && isMagic ? endStepCounter(s, db, opp) : null;
      if (counter) {
        const name = db.get(s.cards[counter.cardId]!.cardNo).name;
        const done: Step = { ...step, checked: true };
        const options = [
          {
            label: `ส่ง Soul Core บน${name}ลงแทรช: เอฟเฟกต์จบแอทแท็คสเต็ปไร้ผล ถ้าคู่แข่งไม่จ่ายเพิ่ม ${counter.cost}`,
            steps: [
              { do: 'cardSoulToTrash' as const, cardId: counter.cardId },
              // กติกาเอเทอร์นัล Ver.17.0 ข้อ 5: ส่งโซลคอร์แล้วโฮเนะสุมิสูญสลาย / Lv ต่ำกว่าเลเวลของเอฟเฟกต์ = ท่อน "เมื่อเป็นเช่นนั้น" (ไร้ผล) ไม่เกิด
              { do: 'requireSelfLevel' as const, levels: counter.levels, cardId: counter.cardId, else: [done] },
              { do: 'payBurstTax' as const, cost: counter.cost, label: `จ่ายคอสต์เพิ่ม ${counter.cost} เพื่อให้เอฟเฟกต์จบแอทแท็คสเต็ปทำงาน (ไม่จ่าย = ไร้ผล)`, then: [done], negatedBy: counter.cardId },
            ],
          },
          { label: 'ไม่ใช้', steps: [done] },
        ];
        ask(ctx, item, { kind: 'option', prompt: `${name}: ทำให้เอฟเฟกต์จบแอทแท็คสเต็ปของคู่แข่งไร้ผล?`, options: options.map((o) => o.label), step: { do: 'chooseOne', options } }, opp);
        return;
      }
      s.battle.endAttackStepAfter = true;
      return;
    }

    case 'colorlessIfCatalyzed':
      if (item.catalyzed) s.colorlessTurn = [...(s.colorlessTurn ?? []).filter((t) => t.turn === s.turn), { cardId: item.sourceId, turn: s.turn }];
      return;

    case 'millSelfN': {
      const deck = s.players[me].deck;
      const ids = deck.splice(0, Math.min(step.n, deck.length));
      if (ids.length === 0) return;
      s.players[me].trashCards.push(...ids);
      emit(ctx, { type: 'milled', player: me, cardIds: ids });
      queueMilledAny(ctx, ids, selfOf(ctx, item));
      queueOppSelfMilled(ctx, me);
      return;
    }

    case 'cardSoulToTrash': {
      const c = s.cards[step.cardId];
      if (!c || !onField(ctx, step.cardId)) return;
      const soul = c.cores.find((x) => s.cores[x]!.isSoul);
      if (!soul || coreLocked(step.cardId)) return;
      c.cores = c.cores.filter((x) => x !== soul);
      s.players[c.owner].trashCores.push(soul);
      emit(ctx, { type: 'soulToTrash', cardId: step.cardId });
      return;
    }

    case 'lifeOnBlockerDestroyed':
      if (s.battle?.attackerId === self && holds(step.if)) {
        if (step.to === 'trash') s.battle.lifeOnBlockerDestroyedTrash = (s.battle.lifeOnBlockerDestroyedTrash ?? 0) + step.amount;
        else if (step.onlyConsecutiveBlade) s.battle.lifeOnBlockerDestroyedByBlade += step.amount;
        else s.battle.lifeOnBlockerDestroyed += step.amount;
      }
      return;

    case 'soulToTrash': {
      const from = step.from === 'subject' ? item.subjectId : self;
      if (!from || !s.cards[from]) return;
      // BS11 ลองฟิลด์: ถือว่าได้ส่งโซลคอร์ลงแทรชแล้ว (โซลคอร์ยังอยู่)
      {
        const free = soulCostFreeSource(s, db, from);
        if (free && onField(ctx, from)) {
          emitStatic(ctx, free);
          return;
        }
      }
      const card = s.cards[from]!;
      const soul = card.cores.find((id) => s.cores[id]!.isSoul);
      if (!soul || !onField(ctx, from) || coreLocked(from)) return;
      card.cores.splice(card.cores.indexOf(soul), 1);
      s.players[me].trashCores.push(soul);
      emit(ctx, { type: 'soulToTrash', cardId: from });
      soulTrashedByEffect(ctx, item, me);
      return;
    }

    case 'consecutiveBlade':
      // ใช้ร่วมกับตีระบุ: ไม่เกิดผล (กติกา 14 Consecutive Blade ข้อควรรู้ 4)
      if (s.battle?.attackerId === self && !s.battle.direct) {
        s.battle.mustBlockBeforeBlade = s.battle.mustBlock;
        s.battle.consecutiveBlade = true;
        s.battle.maxBlockers = 2;
        s.battle.mustBlock = true;
        emit(ctx, { type: 'consecutiveBlade', cardId: self });
        blockKeywordActivated(ctx, me);
      }
      return;

    case 'chooseBlockers': {
      const battle = s.battle;
      if (!battle || battle.step !== 'flashBeforeBlock' || s.turnPlayer !== me) return;
      // BS11 True-Consecutive Blade: เลือกระบุได้ไม่เกิน N ตัว ต่อสู้พร้อมกัน
      if (step.max && battle.chosenBlockers.length === 0) battle.maxBlockers = step.max;
      if (battle.chosenBlockers.length >= battle.maxBlockers) return;
      let candidates = s.players[opp].field.filter(
        (id) =>
          spiritLike(id) &&
          !battle.chosenBlockers.includes(id) &&
          // อิมาจินเบรฟรูปแบบสปิริต "ป้องกันไม่ได้" (กติกา 17 ข้อ 5) = ระบุให้ป้องกันไม่ได้ (กติกา 1-4-3 การห้ามชนะ · ผู้เล่นรายงาน 86.8.5)
          !isImagine(db.get(s.cards[id]!.cardNo)) &&
          (!step.filter || matchesFilter(s, db, id, step.filter)) &&
          hits(id),
      );
      // [Stampede]: สปิริตคอสต์ต่ำสุดในบรรดาตัวที่รับผลได้ (ตัวต่ำสุดไม่รับผล = เลือกตัวถัดไปที่รับผลได้)
      // BS38 คาร์เนจ-เรดโบร์ ฯลฯ (oppUltimatesTargetable): ตัวกรองถูกเติม 'ultimate' แล้ว = Stampede ระบุอัลติเมทได้ด้วย (ผู้เล่นรายงาน 86.9.1)
      if (step.charge) {
        const ult = !!step.filter?.types?.includes('ultimate');
        candidates = lowestCostOf(ctx, s.players[opp].field.filter((id) => isChargeTarget(ctx, id, ult) && hits(id)));
      }
      if (candidates.length === 0) return;
      const left = battle.maxBlockers - battle.chosenBlockers.length;
      ask(ctx, item, {
        kind: 'card',
        prompt: step.charge ? '[Stampede] เลือกสปิริตคอสต์ต่ำที่สุดของคู่แข่งที่จะระบุโจมตี' : `เลือกสปิริตของคู่แข่งที่จะป้องกัน (เหลือ ${left} ตัว, เลือกตัวที่เสื่อมสภาพได้)`,
        candidates,
        optional: !step.charge,
        step,
      });
      return;
    }

    case 'discard': {
      // BS28 สมบัติลับแห่งจักรวรรดิทะเล: แอทแท็คสเต็ปของเรา ทิ้งจากเอฟเฟกต์ของสปิริต/อัลติเมทสีที่ระบุของเรา = ลด 1 ใบ ต่อใบ
      // (ข้อความไม่มี "ไม่ซ้อนกัน" = หลายใบลดซ้อนกัน · ผู้เล่นรายงาน 86.7.2)
      if (!step.reduced && s.phase === 'attack' && s.turnPlayer === me) {
        const src = s.cards[item.sourceId] ? (braveHostOf(s, item.sourceId) ?? item.sourceId) : undefined;
        const reds =
          src && s.players[me].field.includes(src) && isSpiritCard(s, db, src)
            ? staticSources(s, db, [me], 'discardReduce').filter((x) => {
                const ab = db.get(s.cards[x.cardId]!.cardNo).abilities.find((a) => a.source === x.source);
                return ab?.kind === 'discardReduce' && cardColors(s, db, src).includes(ab.color);
              })
            : [];
        if (reds.length > 0) {
          emitStatic(ctx, reds);
          if (step.count - reds.length > 0) item.steps.unshift({ ...step, count: step.count - reds.length, reduced: true });
          return;
        }
      }
      // BS30 ชุทรา: ทิ้งการ์ดที่วางอยู่นอกมือ
      // BS36 สุเซริ: "ในมือ/นอกมือ" (filter.withShown) = ทิ้งได้ทั้งในมือและนอกมือ (ผู้เล่นรายงาน 86.9.1: เดิมเลือกได้แค่ในมือ)
      const outsideIds = s.players[me].hand.filter((id) => (s.shownCards ?? []).includes(id));
      const hand = (step.outside ? outsideIds : step.filter?.withShown ? [...handCards(s, me), ...outsideIds.filter((id) => !handCards(s, me).includes(id))] : handCards(s, me)).filter((id) => !step.filter || matchesFilter(s, db, id, step.outside ? { ...step.filter, withShown: true } : step.filter));
      if (step.count < 1 || hand.length === 0 || !holds(step.if)) return;
      ask(ctx, item, { kind: 'card', prompt: step.outside ? 'เลือกการ์ดนอกมือ 1 ใบที่จะทิ้ง' : step.filter ? 'เลือกการ์ดบนมือ 1 ใบที่จะทิ้ง (ตามเงื่อนไข)' : 'เลือกการ์ดบนมือ 1 ใบที่จะทิ้ง', candidates: hand, step });
      return;
    }

    case 'openHandBurst': {
      // U Hand: เอฟเฟกต์ใหม่ของการ์ดในมือ (ทำก่อนสิ่งอื่น)
      if (!s.players[me].hand.includes(step.cardId)) return;
      s.usedOncePerTurn = [...(s.usedOncePerTurn ?? []), `${me}:uhand`];
      const uh = staticSources(s, db, [me], 'uHand')[0];
      if (uh) emitStatic(ctx, uh);
      s.queue.unshift({
        controller: me,
        sourceId: step.cardId,
        steps: [{ do: 'openHandBurstNow' }, ...step.steps],
        paidWithSoul: false,
        trashWhenDone: false,
        fromHandBurst: true,
        ...(item.subjectId ? { subjectId: item.subjectId } : {}),
        ...(item.handIncrease ? { handIncrease: item.handIncrease } : {}),
        ...(item.seat !== undefined ? { seat: item.seat } : {}),
      });
      return;
    }

    case 'openHandBurstNow': {
      const p = s.players[me];
      if (!p.hand.includes(item.sourceId)) return;
      removeFrom(p.hand, item.sourceId);
      s.shownCards = (s.shownCards ?? []).filter((x) => x !== item.sourceId);
      item.trashWhenDone = true;
      item.isBurst = true;
      emit(ctx, { type: 'burstActivated', player: me, cardId: item.sourceId });
      emit(ctx, { type: 'effectResolving', player: me, cardId: item.sourceId, source: null });
      {
        const batch = newBatch(ctx);
        for (const id of [...teamHand(s, opp), ...s.players[opp].field]) queueTriggers(ctx, id, 'oppBurstActivated', batch);
        for (const id of [...s.players[me].field, ...teamTrash(s, me), ...teamHand(s, me)]) queueTriggers(ctx, id, 'allyBurstActivated', batch, { subject: item.sourceId });
        // BS27 เมโทรโพลิสตา: "เมื่อคู่แข่งจะใช้เอฟเฟกต์เบิร์ส" ทำงานก่อนเอฟเฟกต์ของเบิร์สนี้ (แทรกหน้าเอฟเฟกต์นี้)
        {
          const at = s.queue.length;
          for (const id of [...s.players[opp].field]) queueTriggers(ctx, id, 'oppBurstUse', newBatch(ctx), { subject: item.sourceId });
          const added = s.queue.splice(at);
          if (added.length > 0) s.queue.splice(Math.max(0, s.queue.indexOf(item)), 0, ...added);
        }
      }
      // "หลังจากเบิร์สถูกสั่งใช้" ข้างบน = ทำหลังเบิร์สจบ ไม่ใช่เอฟเฟกต์ที่เกิดจากท่อนหน้า (yieldToDerived)
      item.behind = s.queue.length - 1 - s.queue.indexOf(item);
      return;
    }

    case 'declareBurst':
      s.declaredBursts = { ...s.declaredBursts, [me]: step.steps };
      return;

    case 'resolveDeclaredBurst': {
      const st = s.declaredBursts?.[me];
      if (!st) return;
      const rest = { ...s.declaredBursts };
      delete rest[me];
      s.declaredBursts = Object.keys(rest).length ? rest : undefined;
      item.steps.unshift(...st);
      return;
    }

    case 'openBurst': {
      const p = s.players[me];
      if (p.burst !== item.sourceId) return;
      p.burst = null;
      item.trashWhenDone = true;
      item.isBurst = true;
      emit(ctx, { type: 'burstActivated', player: me, cardId: item.sourceId });
      emit(ctx, { type: 'effectResolving', player: me, cardId: item.sourceId, source: null });
      // "การ์ดนี้ในมือ, หลังจากเบิร์สของคู่แข่งถูกสั่งใช้" (ทำงานหลังเบิร์สนี้)
      {
        // BS27 เมโทรโพลิสตา: "เมื่อคู่แข่งจะใช้เอฟเฟกต์เบิร์ส" ทำงานก่อนเอฟเฟกต์ของเบิร์สนี้ (แทรกหน้าเอฟเฟกต์นี้)
        {
          const at = s.queue.length;
          for (const id of [...s.players[opp].field]) queueTriggers(ctx, id, 'oppBurstUse', newBatch(ctx), { subject: item.sourceId });
          const added = s.queue.splice(at);
          if (added.length > 0) s.queue.splice(Math.max(0, s.queue.indexOf(item)), 0, ...added);
        }
        const batch = newBatch(ctx);
        for (const id of [...teamHand(s, opp), ...s.players[opp].field]) queueTriggers(ctx, id, 'oppBurstActivated', batch);
        // "หลังจากเบิร์สของเราถูกสั่งใช้" (โฮมุแรดคอล): ทำงานหลังเบิร์สนี้
        // BSC01 ซาโตริดีมอน: การ์ดในแทรช (zone 'trash')
        const before = s.queue.length;
        for (const id of [...s.players[me].field, ...teamTrash(s, me), ...teamHand(s, me)]) queueTriggers(ctx, id, 'allyBurstActivated', batch, { subject: item.sourceId, subjectCatalyzed: !!item.catalyzed });
        // Catalyze "หลังจากเบิร์สนั้นถูกสั่งใช้" กับ trigger "เมื่อ Catalyze ทำงาน หลังจากเบิร์สนั้นถูกสั่งใช้" (บอนโนจิเทมเพิล) = เกิดพร้อมกัน
        // → ย้ายไปอยู่ชุดเดียวกันต่อท้าย trigger ให้ผู้ควบคุมเลือกลำดับ (ผู้เล่นรายงาน 86.3.1: เมียวโอสยบมารเช็กมือคู่แข่งก่อนเน็กซัสนำกลับขึ้นมือ)
        if (s.queue.length > before) {
          const ti = s.queue.findIndex((q) => q.catalyzeThenFor === item.sourceId);
          if (ti > 0) {
            const [then] = s.queue.splice(ti, 1);
            s.queue.push({ ...then!, started: false, announce: false, batch });
          }
        }
      }
      // "หลังจากเบิร์สถูกสั่งใช้" ข้างบน = ทำหลังเบิร์สจบ ไม่ใช่เอฟเฟกต์ที่เกิดจากท่อนหน้า (yieldToDerived)
      item.behind = s.queue.length - 1 - s.queue.indexOf(item);
      return;
    }

    case 'gainLifeFromVoid': {
      if (step.count > 0 && gainLocked(ctx, item.sourceId, 'void')) return;
      if (step.count > 0 && voidPunished(ctx)) return;
      // BS22 เคออส-เพกาซารอส: ไลฟ์จะเพิ่มด้วย Holy Life = ส่งคอร์ไลฟ์คู่แข่ง 1 เม็ดลงแทรชแทนได้ (หลายใบก็ครั้งเดียว Q4445)
      if (step.count > 0 && !step.noReplace && item.source !== undefined && (db.get(s.cards[item.sourceId]!.cardNo).effects[item.source] as { text?: string } | undefined)?.text?.includes('Holy Life')) {
        const rep = staticSources(s, db, [me], 'holyLifeReplace').find((x) => {
          const a = db.get(s.cards[x.cardId]!.cardNo).abilities.find((y) => y.kind === 'holyLifeReplace' && y.source === x.source);
          return a?.kind === 'holyLifeReplace' && conditionHolds(s, x.cardId, a.if, false, false, db);
        });
        if (rep && allZones(s, opp).some((z) => z.life.length > 0)) {
          emitStatic(ctx, rep);
          item.steps.unshift({
            do: 'chooseOne',
            options: [
              { label: 'ส่งคอร์ไลฟ์คู่แข่ง 1 เม็ดลงแทรชคู่แข่ง (แทนการเพิ่มไลฟ์เรา)', steps: [{ do: 'opponentLifeToReserve', count: 1, to: 'trash' }] },
              { label: 'ไม่แทน: เพิ่มไลฟ์เราตามปกติ', steps: [{ ...step, noReplace: true }] },
            ],
          });
          return;
        }
      }
      if (step.count > 0 && spiritVoidLocked(ctx, item.sourceId)) return;
      if (step.count > 0 && stealVoid(ctx, me, step.count)) return;
      // องเมียววาราชิ: คอร์มาจากไลฟ์ของเจ้าของเอฟเฟกต์เอง = ไลฟ์ไม่เปลี่ยน
      // ฟุทสึโนะมิทามะ: ผู้เล่นทุกคนนำคอร์จากวอยด์มาวางที่ไลฟ์ไม่ได้
      {
        // BS19 เดดเอนด์ฟิลด์: วางที่ไลฟ์จากวอยด์ก็ไม่ได้ (Q&A ทางการ Q25123)
        const no = noLifeFromVoidSource(s, db, me) ?? (step.count > 0 ? fieldVoidLockSource(s, db) : null);
        if (no) {
          emitStatic(ctx, no);
          return;
        }
      }
      if (voidFromLife(s, db)) {
        emitStatic(ctx, staticSources(s, db, PLAYERS, 'voidFromLife'));
        return;
      }
      // BS26 ซีคเวิร์ม โนวา: ไลฟ์มีได้สูงสุด maxLife เม็ด
      // ซึกิอุซางิ: Holy Life ของสปิริตเราวางคอร์ 2 เม็ด (บรรทัดต้นเหตุมีคำว่า Holy Life รวม Holy Life ที่ได้รับจากการ์ดอื่น)
      let count = step.count;
      if (count > 0 && item.source !== undefined && (db.get(s.cards[item.sourceId]!.cardNo).effects[item.source] as { text?: string } | undefined)?.text?.includes('Holy Life')) {
        const more = holyLifeCores(s, db, me);
        if (more && more.count > count) {
          count = more.count;
          emitStatic(ctx, more.src);
        }
      }
      const gain = step.maxLife !== undefined ? Math.max(0, Math.min(count, step.maxLife - s.players[me].life.length)) : count;
      if (gain <= 0) return;
      for (let i = 0; i < gain; i++) s.players[me].life.push(newCore(ctx, me));
      if (!item.inCoreStep) s.voidGained = { ...(s.voidGained ?? {}), [me]: (s.voidGained?.[me] ?? 0) + gain };
      emit(ctx, { type: 'lifeGained', player: me, amount: gain });
      lifeGainedTriggers(ctx, me);
      return;
    }

    case 'payToUseFlash': {
      // BS30 กันเนอร์-ฮัสกี้: ผู้เล่นทุกคนใช้เอฟเฟกต์ Main/Flash ด้วยเอฟเฟกต์เบิร์สของเมจิคไม่ได้
      if (item.isBurst && db.get(s.cards[item.sourceId]!.cardNo).type === 'magic') {
        const ban = staticSources(s, db, PLAYERS, 'noBurstMagicMainFlash');
        if (ban.length > 0) {
          emitStatic(ctx, ban);
          return;
        }
      }
      const def = db.get(s.cards[item.sourceId]!.cardNo);
      const timing = step.main ? 'main' : 'flash';
      if (!def.abilities.some((a) => a.kind === 'magic' && a.timing === timing)) return;
      const cost = payableCost(s, db, me, def);
      ask(ctx, item, { kind: 'payCost', prompt: `จ่ายคอสต์ ${cost} เพื่อใช้เอฟเฟกต์ [${step.main ? 'Main' : 'Flash'}] ของ ${def.name}?`, cost, step });
      return;
    }

    case 'refreshSelf':
      if (onField(ctx, self) && s.cards[self]!.state !== 'refresh' && holds(step.if)) refreshByEffect(ctx, self, item.sourceId);
      return;

    case 'destroyChosenOpponent': {
      if (!holds(step.if)) return;
      // BS15 แบร์เซนทอร์: คอสต์ที่ทำลายได้ +N ต่อ...
      if (step.costPlusPer) {
        const k = countPer(ctx, item, step.costPlusPer.per);
        item.steps.unshift({ ...step, costPlusPer: undefined, filter: { ...step.filter, maxCost: (step.filter.maxCost ?? 0) + step.costPlusPer.amount * k } });
        return;
      }
      if (!step.anySide && disperse(step.count ?? 1, step)) return;
      // BP ไม่เกิน BP ของสปิริตนี้ / BP ที่ Lv1 ของสปิริตต้นเหตุ
      let filter = step.filter;
      if (step.bpFrom === 'self') {
        if (!onField(ctx, self)) return;
        filter = { ...filter, maxBp: currentBp(s, db, self) };
      } else if (step.bpFrom === 'chosen') {
        // BS12 เมาท์เทนเชพ: BP ไม่เกินสปิริตที่เพิ่งรับโซลคอร์
        if (!item.chosenId || !onField(ctx, item.chosenId)) return;
        filter = { ...filter, maxBp: currentBp(s, db, item.chosenId) };
      } else if (step.bpFrom === 'subject') {
        // BS25 ฟัลชิออน: BP ไม่เกินอัลติเมทที่โจมตี
        if (!item.subjectId || !onField(ctx, item.subjectId)) return;
        filter = { ...filter, maxBp: currentBp(s, db, item.subjectId) };
        // BS19 ภูเขาไฟที่ถูกผ่าครึ่ง: BP เท่ากับการ์ดต้นเหตุ
        if (step.bpExact) filter = { ...filter, minBp: filter.maxBp };
      } else if (step.bpFrom === 'subjectLv1') {
        const subject = item.subjectId ? s.cards[item.subjectId] : undefined;
        if (!subject) return;
        filter = { ...filter, maxBp: db.get(subject.cardNo).levels[0]?.bp ?? 0 };
      }
      // "BP เท่ากับ" = ไม่ใช่ขอบเขตที่เป็นตัวเลข: Charge ไม่เพิ่ม (Q&A ทางการ Q22452)
      if (bpBoost && filter.maxBp !== undefined && !step.bpExact) {
        filter = { ...filter, maxBp: filter.maxBp + bpBoost.amount };
        emitStatic(ctx, bpBoost.src);
      }
      // BS26 ชิโซเบิร์ด: [เอฟเฟกต์ทำลาย BP] ของการ์ดนี้เลือกอัลติเมทได้ในการต่อสู้นี้
      if (filter.maxBp !== undefined && s.cards[self]?.battleBpDestroyUlt && onField(ctx, self) && filter.types && !filter.types.includes('ultimate')) {
        filter = { ...filter, types: [...filter.types, 'ultimate'] };
      }
      // คอสต์ไม่เกินคอสต์ของการ์ดอ้างอิง (ตัวนี้ / การ์ดที่เป็นเหตุ) · "คอสต์ +N" บนการ์ดนั้น (มิซึมาตะโอโรจิ) นับรวม
      // แถบด้านบนตัดข้อความยาว: เพดานคอสต์อยู่ต้นข้อความ (costCap) ที่มาของ +N อยู่ท้าย (costNote อ่านเต็มตอนกดขยาย)
      let costCap = '';
      let costNote = '';
      let boostedOnly: (cap: number) => boolean = () => false;
      let boostSrc: StaticSource[] = [];
      const capFrom = step.costFrom === 'self' ? self : step.costFrom === 'subject' ? item.subjectId : step.costFrom === 'chosen' ? item.chosenId : undefined;
      // ชามอน: คอสต์ไม่เกินผลรวมคอสต์ของสปิริต/อัลติเมทของเราที่ตรงตัวกรอง (ไม่รวมสปิริตนี้)
      if (step.costFrom === 'alliesSum') {
        const f = step.alliesFilter ?? {};
        const sum = s.players[me].field.filter((id) => id !== self && spiritLike(id) && matchesFilter(s, db, id, f)).reduce((n, id) => n + fieldCost(s, db, id), 0);
        filter = { ...filter, maxCost: sum };
        costCap = `คอสต์ไม่เกิน ${sum}`;
      } else if (step.costFrom) {
        if (!capFrom || !s.cards[capFrom] || (step.costFrom === 'self' && !onField(ctx, self))) return;
        const boosts = costBoostSources(s, db, capFrom);
        const cap = fieldCost(s, db, capFrom);
        const bonus = boosts.reduce((n, b) => n + b.amount, 0);
        filter = { ...filter, maxCost: cap, ...(step.costExact ? { minCost: cap } : {}) };
        // บิยาคี "ที่มีคอสต์เท่ากับการ์ดนั้น" (costExact) = คอสต์พอดี ไม่ใช่ "ไม่เกิน"
        costCap = step.costExact ? `คอสต์ ${cap}` : `คอสต์ไม่เกิน ${cap}`;
        if (bonus !== 0) {
          const names = [...new Set(boosts.map((b) => db.get(s.cards[b.cardId]!.cardNo).name))].join(', ');
          costNote = ` (${db.get(s.cards[capFrom]!.cardNo).name} ${cap - bonus} ${bonus > 0 ? '+' : ''}${bonus} จาก ${names})`;
          boostSrc = boosts;
          // เป้าที่เลือกได้เพราะ "คอสต์ +N" เท่านั้น (คอสต์เกินคอสต์เดิมของการ์ดอ้างอิง)
          boostedOnly = (c) => c > cap - bonus;
        }
      }
      // BS09 โกมาฟุ: [เอฟเฟกต์ทำลายคอสต์] ของสปิริตเผ่า [สมิงหัว] ของเรา ทำลายได้เพิ่ม +N คอสต์
      if (filter.maxCost !== undefined) {
        const dcb = destroyCostBoost(ctx, item);
        if (dcb.amount > 0) {
          const before = filter.maxCost;
          filter = { ...filter, maxCost: before + dcb.amount };
          if (costCap) costCap = `คอสต์ไม่เกิน ${before + dcb.amount}`;
          const prevBoosted = boostedOnly;
          boostedOnly = (c) => prevBoosted(c) || c > before;
          boostSrc = [...boostSrc, ...dcb.sources];
        }
      }
      // เลือกหลายตัว = คนละตัว (ตัวที่รอดด้วยเอฟเฟกต์แทนที่ไม่ถูกเลือกซ้ำ)
      const pool = step.anySide ? [...s.players[me].field, ...s.players[opp].field] : s.players[opp].field;
      const candidates = superlative(ctx, pool.filter((id) => matchesFilter(s, db, id, plainFilter(filter)) && !step.exclude?.includes(id) && hits(id)), filter);
      if (candidates.length === 0) return;
      // "คอสต์ +N" ทำให้มีเป้าเพิ่มจริง → เรืองแสงการ์ดต้นเหตุก่อนให้เลือก
      if (candidates.some((id) => boostedOnly(fieldCost(s, db, id)))) emitStatic(ctx, boostSrc);
      const n = step.count ?? 1;
      const whose = step.anySide ? '' : 'ของคู่แข่ง';
      // "กี่ตัวก็ได้ แต่ไม่เกิน N" = เลือก 0..N ตัวทีเดียว (ไม่เลือกเลยก็ได้) · ผู้เล่นรายงาน 86.8.6: เดิมบังคับทำลายครบ N
      if (step.upTo) {
        askBudget(ctx, item, candidates, { ...step, upTo: undefined, count: 1 }, `${costCap ? costCap + ': ' : ''}เลือกการ์ด${whose}ที่จะทำลาย (กี่ตัวก็ได้ ไม่เกิน ${n} ตัว)`, 'จำนวน', n, () => 1);
        return;
      }
      // เพดานคอสต์ขึ้นต้นประโยค (แถบด้านบนตัดท้าย) เช่น "คอสต์ไม่เกิน 6: เลือกการ์ดของคู่แข่งที่จะทำลาย (No.3 ร็อคแฮนด์ 4 +2 จาก มิซึมาตะโอโรจิแห่งเขียวคราม)"
      const base = n > 1 ? `เลือกการ์ด${whose}ที่จะทำลาย (อีก ${n} ตัว)` : costCap ? `เลือกการ์ด${whose}ที่จะทำลาย` : `เลือกการ์ด${whose} 1 ใบที่จะทำลาย`;
      const prompt = costCap ? `${costCap}: ${base}` : base;
      ask(ctx, item, { kind: 'card', prompt: prompt + costNote, candidates, step });
      return;
    }

    // ---------------- BS10 Bunshin
    // ---------------- BS34 (การ์ดพิมพ์ BS22)
    case 'rerunBraveAttack': {
      // เมสไซอาห์-ดราก้อน: เอฟเฟกต์ "[รวมร่าง] เมื่อสปิริตนี้โจมตี" ของเบรฟที่รวมร่าง 1 อย่าง ทำซ้ำอีกครั้งเดียว (Q4332)
      if (!onField(ctx, self)) return;
      const options: { label: string; steps: Step[] }[] = [];
      for (const b of s.cards[self]!.braves) {
        const bd = db.get(s.cards[b]!.cardNo);
        bd.abilities.forEach((a) => {
          if (a.kind !== 'trigger' || !a.granted || !(Array.isArray(a.on) ? a.on : [a.on]).includes('attack')) return;
          options.push({ label: `ทำเอฟเฟกต์ของ [${bd.name}] อีกครั้ง`, steps: [...a.steps] });
        });
      }
      if (options.length === 0) return;
      item.steps.unshift({ do: 'chooseOne', options: [...options, { label: 'ไม่ทำซ้ำ', steps: [] }] });
      return;
    }

    case 'separateAllBraves': {
      // บาลอร์ / สุสานหมื่นมาร: ผู้เล่นทุกคน · เจ้าของจัดคอร์เอง (Q4356 / Q4357)
      for (const p of PLAYERS) {
        for (const host of [...s.players[p].field]) {
          const hc = s.cards[host]!;
          if (hc.braves.length === 0 || !isSpiritCard(s, db, host) || db.get(hc.cardNo).type === 'ultimate' || !matchesFilter(s, db, host, step.host)) continue;
          if (p === opp && !hits(host)) continue;
          for (const b of [...hc.braves]) {
            const fam = db.get(s.cards[b]!.cardNo).family;
            if (step.braves?.notFamilies?.some((f) => fam.includes(f))) continue;
            separateBrave(ctx, b, host);
          }
        }
      }
      return;
    }

    case 'bounceAttackerBrave': {
      const a = s.battle?.attackerId;
      if (!a || !s.cards[a] || s.cards[a]!.owner !== opp || !onField(ctx, a) || !hits(a)) return;
      const braves = s.cards[a]!.braves;
      if (braves.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกเบรฟของสปิริตรวมร่างที่กำลังโจมตี ที่จะนำกลับขึ้นมือ', candidates: [...braves], step });
      return;
    }

    case 'subjectCoreToLife': {
      // โรลไมไม: สปิริตที่ถูกทำลายยังรออยู่ (คอร์ยังอยู่บนการ์ด) · โซลคอร์วางที่ไลฟ์ไม่ได้
      const c = item.subjectId ? s.cards[item.subjectId] : undefined;
      if (!c || !c.waiting) return;
      const core = c.cores.find((id) => !s.cores[id]!.isSoul);
      if (!core) return;
      removeFrom(c.cores, core);
      s.players[me].life.push(core);
      emit(ctx, { type: 'lifeGained', player: me, amount: 1 });
      lifeGainedTriggers(ctx, me);
      return;
    }

    case 'opponentMagicOwnColorsThisTurn':
      s.magicOwnColorsTurn = { turn: s.turn, player: opp };
      return;

    case 'opponentNoBpPlusThisTurn':
      s.noBpPlus = { turn: s.turn, player: opp };
      return;

    case 'battleOnce': {
      const b = s.battle;
      if (!b || b.onceKeys?.includes(step.key)) return;
      b.onceKeys = [...(b.onceKeys ?? []), step.key];
      item.steps.unshift(...step.steps);
      return;
    }

    case 'battleCoresToTrash':
      if (s.battle) s.battle.coresToTrashBy = me;
      return;

    case 'restartGame':
      if (s.restartUsed || s.restartNow) return;
      s.restartNow = item.sourceId;
      // เกมเริ่มใหม่ทั้งหมด: เอฟเฟกต์อื่นที่รอคิว / เบิร์สที่รอถาม ไม่เกิดแล้ว
      if (s.queue[0] === item) s.queue.splice(1);
      else s.queue.length = 0;
      s.pendingBursts = [];
      return;

    case 'exhaustAtZeroThisTurn':
      s.exhaustZeroTurn = { turn: s.turn, player: me, sourceId: item.sourceId };
      return;

    case 'destroyerCoresToTrash': {
      const d = item.destroyerId;
      if (!d || !s.cards[d] || s.cards[d]!.owner !== opp || !onField(ctx, d) || !hits(d)) return;
      const cores = s.cards[d]!.cores.splice(0);
      s.players[opp].trashCores.push(...cores);
      if (cores.length > 0) emit(ctx, { type: 'coresToTrash', cardId: d, count: cores.length });
      return;
    }

    case 'colorSetChosenThisTurn': {
      if (!step.color) {
        const colors: [Color, string][] = [['red', 'แดง'], ['purple', 'ม่วง'], ['green', 'เขียว'], ['white', 'ขาว'], ['yellow', 'เหลือง'], ['blue', 'ฟ้า']];
        item.steps.unshift({ do: 'chooseOne', options: colors.map(([c, th]) => ({ label: `สี${th}`, steps: [{ do: 'colorSetChosenThisTurn', filter: step.filter, color: c }] })) });
        return;
      }
      const candidates = s.players[me].field.filter((id) => matchesFilter(s, db, id, step.filter));
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริตของเรา: ในเทิร์นนี้ถือว่าเป็นสีที่ระบุ', candidates, step });
      return;
    }

    case 'destroyAttacker': {
      const a = s.battle?.attackerId;
      if (!a || !s.cards[a] || s.cards[a]!.owner !== opp || !onField(ctx, a)) return;
      if (step.filter && !matchesFilter(s, db, a, step.filter)) return;
      if (step.maxBp !== undefined) {
        const boost = s.cards[self] ? boostCapped(item, bpDestroyBoostFor(s, db, self)) : null;
        if (currentBp(s, db, a) > step.maxBp + (boost?.amount ?? 0)) return;
        if (boost && currentBp(s, db, a) > step.maxBp) for (const src of boost.src) emitStatic(ctx, src);
      }
      if (!hits(a)) return;
      destroyRecorded(ctx, item, a, me, { bySource: item.sourceId, effect: true });
      return;
    }

    case 'copyTrashSummonEffect': {
      // แกรนดิส: เอฟเฟกต์ "เมื่อสปิริตนี้ถูกอัญเชิญ" ของการ์ดสปิริตในแทรชเรา 1 อย่าง ทำเป็นเอฟเฟกต์ของการ์ดนี้
      const summonAbs = (id: string) =>
        db.get(s.cards[id]!.cardNo).abilities.filter((a) => a.kind === 'trigger' && !a.zone && !a.granted && (Array.isArray(a.on) ? a.on : [a.on]).includes('summon'));
      if (!step.cardId) {
        const candidates = myTrash(s, me).filter((id) => {
          const d = db.get(s.cards[id]!.cardNo);
          return d.type === 'spirit' && !step.excludeNames?.includes(d.name) && summonAbs(id).length > 0;
        });
        if (candidates.length === 0) return;
        ask(ctx, item, { kind: 'card', prompt: 'เลือกการ์ดสปิริตในแทรชเราที่จะใช้เอฟเฟกต์ "เมื่อสปิริตนี้ถูกอัญเชิญ"', candidates, optional: true, skipLabel: 'ไม่ใช้', step });
        return;
      }
      if (!myTrash(s, me).includes(step.cardId)) return;
      const abs = summonAbs(step.cardId);
      emit(ctx, { type: 'cardsRevealed', player: me, cardIds: [step.cardId] });
      if (abs.length === 1 && abs[0]!.kind === 'trigger') item.steps.unshift(...abs[0]!.steps);
      else if (abs.length > 1) item.steps.unshift({ do: 'chooseOne', prompt: 'เลือกเอฟเฟกต์ที่จะทำ', options: abs.map((a, i) => ({ label: `เอฟเฟกต์ที่ ${i + 1}`, steps: a.kind === 'trigger' ? [...a.steps] : [] })) });
      return;
    }

    case 'revealHandCard': {
      const candidates = handCards(s, me).filter((id) => matchesFilter(s, db, id, step.filter));
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกการ์ดในมือที่จะแสดงให้คู่แข่งเห็น', candidates, step });
      return;
    }

    case 'exhaustOnCoreOffThisTurn':
      s.coreOffExhaust = { player: me, turn: s.turn };
      return;

    case 'ownSpiritsCoresToReserve': {
      const picked = step.picked ?? [];
      if (picked.length >= step.count) {
        for (const id of picked) {
          const c = s.cards[id];
          if (!c || !onField(ctx, id) || c.cores.length === 0) continue;
          const moved = [...c.cores];
          c.cores = [];
          s.players[me].reserve.push(...moved);
          emit(ctx, { type: 'coresRemoved', cardId: id, count: moved.length, to: 'reserve' });
        }
        return;
      }
      const candidates = s.players[me].field.filter((id) => spiritLike(id) && !picked.includes(id) && coreFree(id));
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: `เลือกสปิริตของเราที่จะส่งคอร์ทั้งหมดไปรีเสิร์ฟ (${picked.length + 1}/${step.count})`, candidates, step });
      return;
    }

    case 'activateAllyBunshin': {
      const candidates = (step.host ? [self] : s.players[me].field).filter(
        (id) => onField(ctx, id) && spiritLike(id) && bunshinMaxOf(ctx, id) > 0 && (!step.names || step.names.includes(db.get(s.cards[id]!.cardNo).name)),
      );
      if (candidates.length === 0) return;
      if (candidates.length === 1) {
        emit(ctx, { type: 'abilityTriggered', cardId: candidates[0]!, source: 0 });
        item.summonEffectOf = candidates[0]!;
        item.steps.unshift({ do: 'bunshin', max: bunshinMaxOf(ctx, candidates[0]!) });
        return;
      }
      ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริตของเราที่จะให้ Bunshin ทำงาน', candidates, step });
      return;
    }

    // ---------------- BS35 (การ์ดพิมพ์ BS23)
    case 'chosenHandCostLifeThisTurn': {
      const candidates = handCards(s, me).filter((id) => matchesFilter(s, db, id, step.filter));
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกการ์ดในมือ 1 ใบ: ในเทิร์นนี้คอสต์ของใบนั้นเท่ากับจำนวนไลฟ์เรา', candidates, step });
      return;
    }

    case 'deckTopToUnder': {
      const top = s.players[me].deck[0];
      if (!top || !onField(ctx, self)) return;
      removeFrom(s.players[me].deck, top);
      s.cards[self]!.under = [...(s.cards[self]!.under ?? []), top];
      emit(ctx, { type: 'deckToUnder', player: me, cardId: self, cardIds: [top] });
      return;
    }

    case 'openTopToHand': {
      const top = s.players[me].deck[0];
      if (!top) return;
      emit(ctx, { type: 'cardsRevealed', player: me, cardIds: [top] });
      if (matchesFilter(s, db, top, step.ifMatch)) item.steps.unshift(...step.then);
      removeFrom(s.players[me].deck, top);
      // ขึ้นมือไม่ได้ = ถูกทิ้ง (Q4506)
      if (gainLocked(ctx, item.sourceId)) {
        s.players[me].trashCards.push(top);
        emit(ctx, { type: 'milled', player: me, cardIds: [top] });
        return;
      }
      s.players[me].hand.push(top);
      emit(ctx, { type: 'cardToHand', player: me, cardId: top, from: 'deck' });
      return;
    }

    case 'nexusFromHandFree': {
      const candidates = handCards(s, me).filter((id) => db.get(s.cards[id]!.cardNo).type === 'nexus');
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกการ์ดเน็กซัสในมือที่จะวางโดยไม่ต้องจ่ายคอสต์', candidates, optional: true, skipLabel: 'ไม่วาง', step });
      return;
    }

    case 'destroySelfBrave': {
      if (!onField(ctx, self)) return;
      const braves = s.cards[self]!.braves.filter((b) => !isImagine(db.get(s.cards[b]!.cardNo)));
      if (braves.length === 0) return;
      if (braves.length === 1) {
        destroyOwnBraveNow(ctx, braves[0]!, self);
        return;
      }
      ask(ctx, item, { kind: 'card', prompt: 'เลือกเบรฟของสปิริตนี้ที่จะทำลาย', candidates: braves, step });
      return;
    }

    case 'destroyOwnBrave': {
      // เดดซอร์ด: เบรฟที่รวมร่างอยู่ หรือเบรฟที่อยู่ในสถานะสปิริต ของเรา
      const attached = s.players[me].field.flatMap((id) => s.cards[id]!.braves.filter((b) => !isImagine(db.get(s.cards[b]!.cardNo))));
      const alone = s.players[me].field.filter((id) => db.get(s.cards[id]!.cardNo).type === 'brave' && !isImagine(db.get(s.cards[id]!.cardNo)));
      const candidates = [...attached, ...alone];
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกเบรฟของเราที่จะทำลาย', candidates, step });
      return;
    }

    case 'revealUntilTake': {
      const deck = s.players[me].deck;
      const shown: string[] = [];
      let hit: string | undefined;
      for (const id of deck.slice(0, step.max)) {
        shown.push(id);
        if (matchesFilter(s, db, id, step.filter)) {
          hit = id;
          break;
        }
      }
      if (shown.length === 0) return;
      emit(ctx, { type: 'cardsRevealed', player: me, cardIds: shown });
      if (hit && !gainLocked(ctx, item.sourceId)) {
        removeFrom(deck, hit);
        s.players[me].hand.push(hit);
        emit(ctx, { type: 'cardToHand', player: me, cardId: hit, from: 'deck' });
      }
      const rest = shown.filter((id) => deck.includes(id));
      if (rest.length > 0) mill(ctx, me, rest);
      return;
    }

    case 'selfCoresToTrashBuff': {
      if (!onField(ctx, self)) return;
      const c = s.cards[self]!;
      if (step.n === undefined) {
        if (c.cores.length === 0 || !coreFree(self)) return;
        item.steps.unshift({
          do: 'chooseOne',
          prompt: 'ส่งคอร์บนสปิริตนี้ลงแทรชกี่เม็ด',
          options: [...Array.from({ length: c.cores.length }, (_, i) => ({ label: `ส่งคอร์ ${i + 1} เม็ดลงแทรช: BP+${(i + 1) * step.amount}`, steps: [{ ...step, n: i + 1 } as Step] })), { label: 'ไม่ส่งคอร์', steps: [] }],
        });
        return;
      }
      // คอร์ปกติก่อน โซลคอร์ท้ายสุด
      const order = [...c.cores.filter((id) => !s.cores[id]!.isSoul), ...c.cores.filter((id) => s.cores[id]!.isSoul)].slice(0, step.n);
      for (const id of order) removeFrom(c.cores, id);
      s.players[me].trashCores.push(...order);
      if (order.length > 0) {
        emit(ctx, { type: 'coresToTrash', cardId: self, count: order.length });
        c.battleBp = (c.battleBp ?? 0) + order.length * step.amount;
        emit(ctx, { type: 'bpBuffed', cardId: self, amount: order.length * step.amount });
      }
      return;
    }

    case 'runSubjectBraveAttack': {
      // สฟีเอล: เบรฟเผ่า [ดาบกระบี่] ในสถานะสปิริตโจมตี = เอฟเฟกต์ "[รวมร่าง] เมื่อสปิริตนี้โจมตี" ของเบรฟนั้นทำงาน ("สปิริตนี้" = เบรฟใบนั้น)
      const b = item.subjectId;
      if (!b || !onField(ctx, b) || effectsNegated(s, db, b)) return;
      for (const a of db.get(s.cards[b]!.cardNo).abilities) {
        if (a.kind !== 'trigger' || !a.granted || !(Array.isArray(a.on) ? a.on : [a.on]).includes('attack')) continue;
        emit(ctx, { type: 'abilityTriggered', cardId: b, source: a.source });
        const steps = [...a.steps];
        const source = a.source;
        queueRightAfterCurrent(ctx, () => enqueue(ctx, { controller: me, sourceId: b, source, steps, paidWithSoul: false, trashWhenDone: false }));
      }
      return;
    }

    case 'opponentNoRefreshThisTurn':
      s.noRefreshTurn = [...(s.noRefreshTurn ?? []).filter((r) => r.turn === s.turn), { player: opp, turn: s.turn, by: item.sourceId }];
      return;

    case 'nexusExhaustPayThisTurn':
      s.nexusPayTurn = { player: me, turn: s.turn, by: item.sourceId };
      return;

    case 'rushEnd':
      item.inRush = Math.max(0, (item.inRush ?? 0) - 1);
      return;

    case 'bunshin': {
      const p = s.players[me];
      // BS15 ดังกาโร: วางคอร์จากวอยด์แทนรีเสิร์ฟได้ = ไม่ต้องมีคอร์ในรีเสิร์ฟ
      const max = Math.min(step.max, p.deck.length, staticSources(s, db, [me], 'cloneVoidCore').length > 0 ? Infinity : p.reserve.length);
      if (max <= 0) return;
      if (step.n === undefined) {
        item.steps.unshift({
          do: 'chooseOne',
          options: [
            ...Array.from({ length: max }, (_, i) => ({ label: `Bunshin: นำใบบนสุดเด็ค ${i + 1} ใบมาเป็นสปิริตร่างแยก`, steps: [{ do: 'bunshin' as const, max, n: i + 1 }] })),
            { label: 'ไม่ใช้', steps: [] },
          ],
        });
        return;
      }
      const ids = p.deck.slice(0, Math.min(step.n, max));
      // ใบบนสุดคว่ำเป็นสปิริตร่างแยก แล้ววางคอร์จากรีเสิร์ฟทีละใบ (ตั้งแต่ 1 เม็ด)
      for (const id of ids) {
        const card = s.cards[id]!;
        card.realCardNo = card.cardNo;
        card.cardNo = 'SMP-BUNSHIN';
        card.turnBp = 0;
        card.usedThisTurn = [];
        card.braves = [];
      }
      item.steps.unshift(...ids.map((id, i) => ({ do: 'placeCores' as const, cardId: id, clone: true as const, cloneIndex: i })));
      emit(ctx, { type: 'bunshin', player: me, cardIds: ids });
      return;
    }

    case 'flipClone': {
      const candidates = s.players[me].field.filter((id) => !!s.cards[id]!.realCardNo);
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริตร่างแยกของเราที่จะหงาย', candidates, step });
      return;
    }

    // ---------------- BS10
    case 'exhaustAllChosenColor': {
      const f = step.filter;
      if (!f.color) {
        const colors: [Color, string][] = [['red', 'แดง'], ['purple', 'ม่วง'], ['green', 'เขียว'], ['white', 'ขาว'], ['yellow', 'เหลือง'], ['blue', 'ฟ้า']];
        item.steps.unshift({ do: 'chooseOne', options: colors.map(([c, th]) => ({ label: `สี${th}`, steps: [{ do: 'exhaustAllChosenColor', filter: { ...f, color: c } }] })) });
        return;
      }
      for (const p of PLAYERS) {
        for (const id of [...s.players[p].field]) {
          if (s.cards[id]!.state !== 'refresh' || !matchesFilter(s, db, id, f) || (p !== me && !hits(id))) continue;
          s.cards[id]!.state = 'exhausted';
          emit(ctx, { type: 'exhausted', cardId: id });
          queueExhaustTriggers(ctx, id);
        }
      }
      return;
    }

    case 'blockSummonBurst':
      if (holds(step.if)) item.declined = true;
      return;

    case 'grantAttackNoBurstThisTurn':
      s.attackNoBurstGrants = [...(s.attackNoBurstGrants ?? []).filter((g) => g.turn === s.turn), { player: me, turn: s.turn, filter: step.filter }];
      return;

    case 'unblockableSelfThisTurn':
      if (!holds(step.if) || !onField(ctx, self)) return;
      s.unblockableTurn = [...(s.unblockableTurn ?? []).filter((u) => u.turn === s.turn), { cardId: self, turn: s.turn }];
      return;

    case 'symbolChosenAllyThisTurn': {
      const candidates = s.players[me].field.filter((id) => spiritLike(id) && (!step.filter || matchesFilter(s, db, id, step.filter)));
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริตของเราที่จะได้รับเจ็มเพิ่มในเทิร์นนี้', candidates, step });
      return;
    }

    case 'refreshOnBattlerGone':
      if (s.battle && onField(ctx, self)) s.battle.refreshOnGone = [...(s.battle.refreshOnGone ?? []), self];
      return;

    case 'lifeIfChosenBpAtMostSubject': {
      const chosen = item.exhaustedChosen;
      const subj = item.subjectId;
      if (!chosen || !subj || !s.cards[chosen] || !s.cards[subj] || !onField(ctx, chosen) || !onField(ctx, subj)) return;
      if (currentBp(s, db, chosen) <= currentBp(s, db, subj)) item.steps.unshift({ do: 'opponentLifeToReserve', count: 1 });
      return;
    }

    case 'flipDeckTop': {
      if (!step.whose) {
        item.steps.unshift({
          do: 'chooseOne',
          options: [
            { label: 'พลิกการ์ดบนสุดเด็คของเรา', steps: [{ do: 'flipDeckTop', whose: 'me' }], if: { deckAtLeast: 1 } },
            { label: 'พลิกการ์ดบนสุดเด็คคู่แข่ง', steps: [{ do: 'flipDeckTop', whose: 'opp' }] },
          ],
        });
        return;
      }
      const p = step.whose === 'me' ? me : opp;
      const top = s.players[p].deck[0];
      if (top) emit(ctx, { type: 'cardsRevealed', player: p, cardIds: [top] });
      return;
    }

    case 'battleCompareLevel':
      if (s.battle) s.battle.compareLevel = true;
      return;

    case 'revealToOutside': {
      // BS29 วิรูปักษ์: เปิดการ์ดจากบนสุดเด็ค · ตรงตัวกรอง = ไปวางนอกมือ (ไม่ใช่การเพิ่มการ์ดในมือ) · ที่เหลือทิ้ง
      const deck = s.players[me].deck;
      const revealed = deck.slice(0, step.count);
      if (revealed.length === 0) return;
      emit(ctx, { type: 'cardsRevealed', player: me, cardIds: revealed });
      const hit = gainLocked(ctx, item.sourceId) ? [] : revealed.filter((id) => matchesFilter(s, db, id, step.filter));
      for (const id of hit) {
        removeFrom(deck, id);
        s.players[me].hand.push(id);
        s.shownCards = [...(s.shownCards ?? []), id];
        emit(ctx, { type: 'cardShown', player: me, cardId: id });
      }
      const rest = revealed.filter((id) => !hit.includes(id));
      if (rest.length > 0) mill(ctx, me, rest);
      return;
    }

    case 'useHandBursts': {
      // BS29 อิล-อิมาโจ: การ์ดในมือที่มีเอฟเฟกต์เบิร์ส เลือกกี่ใบก็ได้ → สั่งใช้โดยไม่สนเงื่อนไข (ไม่มีการ์ดต้นเหตุของเงื่อนไข)
      const cands = handCards(s, me).filter((id) => db.get(s.cards[id]!.cardNo).abilities.some((a) => a.kind === 'burst'));
      if (cands.length === 0) return;
      askBudget(ctx, item, cands, step, 'เลือกการ์ดที่มีเอฟเฟกต์เบิร์สในมือ ที่จะสั่งใช้โดยไม่สนเงื่อนไข (กี่ใบก็ได้)', 'จำนวน', cands.length, () => 1);
      return;
    }

    case 'battleReverseBp':
      if (s.battle) s.battle.reverseBp = true;
      return;

    case 'revealOppTopThen': {
      // BS28 ปาปายัน: เปิดใบบนสุดเด็คคู่แข่ง → ตรงตัวกรอง = then · การ์ดที่เปิดกลับไปใต้สุดเด็ค
      const deck = s.players[opp].deck;
      const top = deck[0];
      if (!top) return;
      emit(ctx, { type: 'cardsRevealed', player: opp, cardIds: [top] });
      const hit = matchesFilter(s, db, top, step.filter);
      deck.shift();
      deck.push(top);
      emit(ctx, { type: 'returnedToDeck', player: opp, cardId: top, where: 'bottom' });
      if (hit) item.steps.unshift(...step.then);
      return;
    }

    case 'accelSummonSelf': {
      // BS28 ฮะนุมาริน: Accel ที่ใช้ฟรี = อัญเชิญการ์ดนี้ไม่จ่ายคอสต์แทนการวางนอกมือ ("หลังจากเอฟเฟกต์ Accel ของเราทำงาน" ยังนับ)
      const id = item.sourceId;
      if (!s.players[me].hand.includes(id) || (s.shownCards ?? []).includes(id)) return;
      const batch = newBatch(ctx);
      for (const f of [...s.players[me].field]) queueTriggers(ctx, f, 'allyAccelResolved', batch, { subject: id });
      item.steps.unshift({ do: 'placeCores', cardId: id });
      return;
    }

    case 'battleSwapBp':
      if (s.battle) {
        s.battle.swapBp = true;
        s.battle.swapBpBy = item.sourceId;
      }
      return;

    case 'symbolsZeroChosen': {
      if (step.chosen) {
        if (item.chosenId && onField(ctx, item.chosenId)) s.symbolsZeroCards = [...(s.symbolsZeroCards ?? []).filter((t) => t.turn === s.turn), { cardId: item.chosenId, turn: s.turn }];
        return;
      }
      const candidates = s.players[opp].field.filter((id) => matchesFilter(s, db, id, step.filter) && hits(id));
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริตของคู่แข่ง: ในเทิร์นนี้เจ็มกลายเป็น 0', candidates, step });
      return;
    }

    case 'trashCoreToLife': {
      const p = s.players[me];
      const room = step.maxLife !== undefined ? Math.max(0, step.maxLife - p.life.length) : step.count;
      const pick = p.trashCores.filter((c) => !s.cores[c]!.isSoul).slice(0, Math.min(step.count, room));
      if (pick.length === 0) return;
      for (const c of pick) removeFrom(p.trashCores, c);
      p.life.push(...pick);
      emit(ctx, { type: 'lifeGained', player: me, amount: pick.length });
      return;
    }

    case 'selfToDeckBottom':
      if (onField(ctx, self)) returnCard(ctx, self, 'deckBottom');
      return;

    case 'separateBraveId':
      if (s.cards[step.braveId] && braveHostOf(s, step.braveId)) separateBrave(ctx, step.braveId, step.hostId);
      return;

    case 'trashCoresSpread': {
      // BSC04 เซน่า-ริวมิน: คอร์ทั้งหมดในแทรชเราไปวางบนสปิริตของเราตามใจชอบ
      const allies = s.players[me].field.filter((id) => (step.anywhere || spiritLike(id)) && (!step.filter || matchesFilter(s, db, id, step.filter)));
      const left = step.left ?? s.players[me].trashCores.length;
      if (left <= 0) return;
      // BS35 บุเกชะ-ดราก้อน: "ได้ตามต้องการ" = เลือกจำนวนก่อน (0 = ไม่วาง)
      if (step.upTo) {
        if (allies.length === 0) return;
        const { upTo: _u, ...rest } = step;
        item.steps.unshift({
          do: 'chooseOne',
          options: Array.from({ length: left + 1 }, (_, i) => left - i).map((n) => ({ label: n === 0 ? 'ไม่วางคอร์' : `วางคอร์จากแทรช ${n} เม็ด`, steps: n === 0 ? [] : [{ ...rest, left: n }] })),
        });
        return;
      }
      // BS28 เซย์ริวบิ: รีเสิร์ฟของเราเป็นตัวเลือกหนึ่ง (กองคอร์ "pile:reserve:<เรา>" ตามที่นั่ง)
      if (step.anywhere) {
        const pile = `pile:reserve:${me}${item.seat ? ':1' : ''}`;
        const caps: Record<string, number> = { [pile]: left };
        for (const id of allies) caps[id] = left;
        ask(ctx, item, { kind: 'distribute', prompt: `แบ่งคอร์ในแทรช ${left} เม็ดวางบนการ์ดในสนาม/รีเสิร์ฟของเรา`, candidates: [...allies, pile], caps, total: left, to: 'place', step: { ...step, left } });
        return;
      }
      if (allies.length === 0) return;
      if (allies.length === 1) {
        moveTrashCores(ctx, me, allies[0]!, left);
        if (step.ifSelfGot && allies[0] === self) item.steps.unshift(...step.ifSelfGot);
        return;
      }
      const caps: Record<string, number> = {};
      for (const id of allies) caps[id] = left;
      ask(ctx, item, { kind: 'distribute', prompt: `แบ่งคอร์ในแทรช ${left} เม็ดวางบนสปิริตของเรา`, candidates: allies, caps, total: left, to: 'place', step: { ...step, left } });
      return;
    }

    case 'separateOwnBrave': {
      // BSC04 คอสตูมเชนจ์: เลือกสปิริตรวมร่างของเรา (เบรฟหลายใบ = ถามว่าแยกใบไหน)
      const candidates = s.players[me].field.filter((id) => s.cards[id]!.braves.length > 0);
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริตรวมร่างของเราที่จะแยกเบรฟออก', candidates, step });
      return;
    }

    case 'separateOpponentBraves': {
      // BS35 ทาชิงิ: เลือกเบรฟ 1 ใบของสปิริตรวมร่างของคู่แข่ง
      if (step.one) {
        const braves = [...new Set(s.players[opp].field.filter((id) => hits(id)).flatMap((id) => s.cards[id]!.braves))];
        if (braves.length === 0) return;
        ask(ctx, item, { kind: 'card', prompt: 'เลือกเบรฟของสปิริตรวมร่างของคู่แข่งที่จะแยกออก (กลายเป็นเบรฟในรูปแบบสปิริต)', candidates: braves, step });
        return;
      }
      const candidates = s.players[opp].field.filter((id) => s.cards[id]!.braves.length > 0 && hits(id));
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริต/อัลติเมทรวมร่างของคู่แข่งที่จะแยกเบรฟทั้งหมดออก', candidates, step });
      return;
    }

    case 'braveFromHandOnto': {
      const hostsFor = (braveId: string) =>
        step.ontoSelf
          ? braveHostsFor(ctx, me, braveId).filter((id) => id === self)
          : braveHostsFor(ctx, me, braveId).filter((id) => {
              const t = db.get(s.cards[id]!.cardNo).type;
              return (!step.onlyHost || id === step.onlyHost) && (t === 'spirit' ? spiritLike(id) : t === 'ultimate' && !!step.host.types?.includes('ultimate')) && matchesFilter(s, db, id, step.host);
            });
      // X13 ซอร์ดเดสทินี: เลือกสปิริตที่กำลังต่อสู้ก่อน (ตัวนั้นรวมร่างได้เพิ่ม 1 ใบในการต่อสู้นี้)
      if (step.battleHost && !step.onlyHost) {
        const b = s.battle;
        if (!b) return;
        const fighting = s.players[me].field.filter((id) => (b.attackerId === id || b.blockers.includes(id)) && spiritLike(id) && matchesFilter(s, db, id, step.host));
        if (fighting.length === 0 || !handCards(s, me).some((id) => db.get(s.cards[id]!.cardNo).type === 'brave' && matchesFilter(s, db, id, step.filter))) return;
        ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริตของเราที่กำลังต่อสู้: รวมร่างกับเบรฟได้เพิ่มอีก 1 ใบ', candidates: fighting, step });
        return;
      }
      if (step.braveId && step.hostId) {
        if (!s.players[me].hand.includes(step.braveId) || !hostsFor(step.braveId).includes(step.hostId)) return;
        braveOntoDirect(ctx, item, me, step.braveId, step.hostId, step.then, step);
        return;
      }
      if (!step.braveId) {
        const candidates = handCards(s, me).filter((id) => db.get(s.cards[id]!.cardNo).type === 'brave' && matchesFilter(s, db, id, step.filter) && hostsFor(id).length > 0);
        if (candidates.length === 0) return;
        ask(ctx, item, { kind: 'card', prompt: step.pay ? 'เลือกการ์ดเบรฟในมือที่จะอัญเชิญ (จ่ายคอสต์ · รวมร่างโดยตรง)' : 'เลือกการ์ดเบรฟในมือที่จะอัญเชิญไม่จ่ายคอสต์ (รวมร่างโดยตรง)', candidates, optional: true, skipLabel: 'ไม่อัญเชิญ', step });
        return;
      }
      if (!s.players[me].hand.includes(step.braveId)) return;
      const hosts = hostsFor(step.braveId);
      if (hosts.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: `${db.get(s.cards[step.braveId]!.cardNo).name}: เลือกสปิริตที่จะรวมร่าง`, candidates: hosts, step });
      return;
    }

    case 'voidCoresSpread': {
      const allies = s.players[me].field.filter((id) => spiritLike(id));
      let left = step.left;
      if (left === undefined) left = s.players[me].reserve.length + allies.reduce((n, id) => n + s.cards[id]!.cores.length, 0);
      if (left <= 0 || allies.length === 0) return;
      if (allies.length === 1) {
        addVoidCores(ctx, me, allies[0]!, left);
        return;
      }
      const caps: Record<string, number> = {};
      for (const id of allies) caps[id] = left;
      ask(ctx, item, { kind: 'distribute', prompt: `แบ่งคอร์วอยด์ ${left} เม็ดวางบนสปิริต/อัลติเมทของเรา`, candidates: allies, caps, total: left, to: 'place', step: { ...step, left } });
      return;
    }

    case 'lifeUpTo': {
      const need = step.max - s.players[me].life.length;
      if (need > 0) item.steps.unshift({ do: 'gainLifeFromVoid', count: need });
      return;
    }

    case 'scry': {
      const cards = step.cards ?? s.players[me].deck.slice(0, step.count);
      if (cards.length === 0) return;
      if (!step.cards) emit(ctx, { type: 'cardsRevealed', player: me, cardIds: cards });
      ask(ctx, item, {
        kind: 'card',
        prompt: 'เลือกการ์ดที่จะไว้ใต้สุดเด็ค (ทีละใบ) หรือเก็บที่เหลือไว้บนสุด',
        candidates: cards,
        revealed: cards,
        optional: true,
        skipLabel: 'ที่เหลือไว้บนสุด',
        step: { ...step, cards },
      });
      return;
    }

    case 'returnBattleMagic': {
      const p = s.players[me];
      const ids = (s.battleMagic ?? []).filter((m) => m.player === me && p.trashCards.includes(m.cardId) && inTrashOk(m.cardId)).map((m) => m.cardId);
      if (ids.length === 0) return;
      if (trashReturnBlocker(s, db, me)) return;
      for (const id of ids) {
        removeFrom(p.trashCards, id);
        p.hand.push(id);
        emit(ctx, { type: 'cardToHand', player: me, cardId: id, from: 'trash' });
      }
      return;
    }

    case 'noDestroyChosenThisTurn': {
      const candidates = s.players[me].field.filter((id) => matchesFilter(s, db, id, step.filter));
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริตของเรา: ในเทิร์นนี้จะไม่ถูกทำลาย', candidates, step });
      return;
    }

    case 'opponentLevelOneThisTurn':
      s.levelOneTurn = [...(s.levelOneTurn ?? []).filter((t) => t.turn === s.turn), { player: opp, turn: s.turn, ...(step.ultimates ? { ultimates: true as const } : {}) }];
      return;

    case 'battleCoreTaxThisTurn':
      s.coreTaxTurn = [...(s.coreTaxTurn ?? []).filter((t) => t.turn === s.turn), { player: opp, turn: s.turn }];
      return;

    case 'symbolIfUnblocked':
      if (s.battle) s.battle.symbolIfUnblocked = { player: me, family: step.family, color: step.color, count: step.count };
      return;

    case 'lifeOnHitChosenThisTurn': {
      const candidates = s.players[me].field.filter((id) => matchesFilter(s, db, id, step.filter));
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริตของเรา: ในเทิร์นนี้ทำความเสียหายไลฟ์จากการโจมตี → ส่งคอร์ไลฟ์คู่แข่งเพิ่ม 1 เม็ด', candidates, step });
      return;
    }

    case 'opponentPileCores': {
      const p = zonesOf(s, opp, step.seat ?? 0);
      const pile = step.from === 'reserve' ? p.reserve : p.trashCores;
      // คอร์ปกติก่อน · ไปวอยด์ได้เฉพาะคอร์ปกติ
      const pick = [...pile].sort((a, b) => Number(s.cores[a]!.isSoul) - Number(s.cores[b]!.isSoul)).filter((c) => step.to !== 'void' || !s.cores[c]!.isSoul).slice(0, step.n);
      for (const c of pick) removeFrom(pile, c);
      if (step.to === 'void') for (const c of pick) delete s.cores[c];
      else (step.to === 'trash' ? p.trashCores : p.reserve).push(...pick);
      if (pick.length > 0) emit(ctx, { type: 'coresMoved', player: opp, count: pick.length });
      item.coresRemoved = (item.coresRemoved ?? 0) + pick.length;
      return;
    }

    case 'subjectCoresToTrash': {
      const id = item.subjectId;
      // BS29 เครื่องมือมารอาบเลือด: การ์ดของคู่แข่งด้วย (ไปแทรชของเจ้าของการ์ด · Shield กันได้)
      if (!id || !onField(ctx, id) || coreLocked(id)) return;
      if (s.cards[id]!.owner !== me) {
        if (!hits(id)) return;
        const im = coreRemovalImmuneSource(s, db, id);
        if (im) {
          emitStatic(ctx, im);
          return;
        }
      }
      const card = s.cards[id]!;
      const pick = [...card.cores].sort((a, b) => Number(s.cores[a]!.isSoul) - Number(s.cores[b]!.isSoul)).slice(0, step.count);
      card.cores = card.cores.filter((c) => !pick.includes(c));
      s.players[card.owner].trashCores.push(...pick);
      emit(ctx, { type: 'coresRemoved', cardId: id, count: pick.length, to: 'trash' });
      return;
    }

    case 'lifeCoreOnto': {
      const p = s.players[me];
      if (!onField(ctx, step.cardId)) return;
      const moved = p.life.splice(Math.max(0, p.life.length - step.count), step.count);
      s.cards[step.cardId]!.cores.push(...moved);
      emit(ctx, { type: 'coresMoved', player: me, count: moved.length });
      // ไลฟ์เป็น 0 = แพ้ (2VS2: ไลฟ์ของทั้งทีมเป็น 0)
      if (allZones(s, me).every((z) => z.life.length === 0)) lifeZeroLose(ctx, me, opp);
      return;
    }

    // ---------------- BS09
    case 'opponentRandomDiscard': {
      if (!holds(step.if) || handImmune(s, db, opp) || step.count < 1) return;
      const hand = handCards(s, opp);
      if (hand.length === 0) return;
      // "ทิ้งแบบสุ่ม" แบบเล่นจริง: คู่แข่งสับการ์ดในมือแล้วยื่นคว่ำหน้าให้เราเลือก (เจ้าของโปรเจกต์กำหนด)
      const [order, next] = shuffle(hand, s.rng);
      s.rng = next;
      ask(ctx, item, {
        kind: 'card',
        prompt: `เลือกการ์ดในมือคู่แข่ง (คว่ำหน้า) 1 ใบที่จะทิ้ง${step.count > 1 ? ` (อีก ${step.count} ใบ)` : ''}`,
        candidates: order,
        blind: true,
        step,
      });
      return;
    }

    case 'opponentExhaustsOwn': {
      const candidates = s.players[opp].field.filter(
        (id) => spiritLike(id) && s.cards[id]!.state === 'refresh' && (!step.filter || matchesFilter(s, db, id, step.filter)) && hits(id),
      );
      if (candidates.length === 0 || step.count < 1) return;
      ask(ctx, item, { kind: 'card', prompt: `เลือกสปิริตของตัวเองที่จะเสื่อมสภาพ (อีก ${step.count} ตัว)`, candidates, step }, opp);
      return;
    }

    case 'ownSoulToTrash': {
      const onSpirits = s.players[me].field.filter((id) => s.cards[id]!.cores.some((c) => s.cores[c]!.isSoul) && coreFree(id));
      const inReserve = !step.fieldOnly && s.players[me].reserve.some((c) => s.cores[c]!.isSoul);
      if (onSpirits.length === 0) {
        if (inReserve) {
          soulReserveToTrash(ctx, me);
          soulTrashedByEffect(ctx, item, me);
        }
        return;
      }
      ask(ctx, item, {
        kind: 'card',
        prompt: 'เลือกการ์ดที่จะส่ง Soul Core ลงแทรช',
        candidates: onSpirits,
        ...(inReserve ? { optional: true, skipLabel: 'ใช้ Soul Core ในรีเสิร์ฟ' } : {}),
        step,
      });
      return;
    }

    case 'opponentNoBurstThisTurn':
      if (!holds(step.if)) return;
      s.burstBans = [...(s.burstBans ?? []).filter((b) => b.turn === s.turn), { player: opp, turn: s.turn, ...(step.whileBravedAttacking ? { whileBravedAttacking: true as const } : {}), ...(step.on ? { on: step.on } : {}) }, ...(step.both ? [{ player: me, turn: s.turn }] : [])];
      return;

    case 'lifeOnWinChosenThisTurn': {
      const cands = s.players[me].field.filter((id) => spiritLike(id) && matchesFilter(s, db, id, step.filter));
      if (cands.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริตของเรา 1 ตัวที่จะได้รับ "ทำลายเฉพาะคู่แข่งจากการเทียบ BP: ไลฟ์คู่แข่ง 1 เม็ดลงแทรช"', candidates: cands, step });
      return;
    }

    case 'accelFromHand': {
      // BS28 แอร์อีเรเซอร์: ใช้ Accel จากมือ (ไม่ใช่นอกมือ) ด้วยเอฟเฟกต์ที่ทำงานจากมือ
      const id = item.sourceId;
      if (!s.players[me].hand.includes(id) || (s.shownCards ?? []).includes(id)) return;
      // การ์ดนี้ไม่มี ability accel (ใช้ได้เฉพาะจังหวะนี้): คอสต์/ลดคอสต์ของ Accel มาจาก step (ผู้เล่นรายงาน 86.13.2: เคยคิดด้วยช่องลดคอสต์ตอนอัญเชิญ)
      const aDef = db.get(s.cards[id]!.cardNo);
      const cost = payableCost(s, db, me, { ...aDef, cardNo: aDef.cardNo + '#accel', cost: step.cost, reduction: { ...step.reduction } });
      item.steps.unshift({ do: 'payBurstTax', cost, label: `จ่ายคอสต์ Accel ${cost} (ไม่จ่าย = ไม่ใช้)`, then: [{ do: 'accelStart' }, ...step.then, { do: 'accelDone' }] });
      return;
    }

    case 'accelStart':
      item.accel = true;
      emit(ctx, { type: 'accelUsed', player: me, cardId: item.sourceId, paid: 0 });
      return;

    case 'opponentNoMagicThisTurn':
      // BSC06 เทพมารวายุ: เฉพาะสีของสปิริตที่เอฟเฟกต์นี้ทำลาย (ทำลายไม่ได้ = ไม่เกิดผล · "เพื่อ") จนจบการต่อสู้นี้
      if (step.colorsOfDestroyed) {
        const ids = (item.destroyedByThis ?? []).filter((d) => d.opponent).map((d) => d.id).filter((id): id is string => !!id && !!s.cards[id]);
        if (ids.length === 0) return;
        // Q20954: สีของสปิริตที่ถูกทำลาย = สีตอนอยู่บนสนาม (รวม "ถือว่าเป็นสี…ด้วย")
        const colors = [...new Set((item.destroyedByThis ?? []).filter((d) => d.opponent && d.id && ids.includes(d.id)).flatMap((d) => d.colors ?? db.get(s.cards[d.id!]!.cardNo).colors))];
        s.magicBans = [...(s.magicBans ?? []).filter((b) => b.turn === s.turn), { player: opp, turn: s.turn, colors, ...(s.battle ? { battle: true as const } : {}) }];
        return;
      }
      s.magicBans = [...(s.magicBans ?? []).filter((b) => b.turn === s.turn), { player: opp, turn: s.turn, ...(step.maxCost !== undefined ? { maxCost: step.maxCost } : {}) }];
      return;

    case 'discardTo': {
      const n = handCards(s, me).length - step.keep;
      if (n > 0) item.steps.unshift({ do: 'discard', count: n, reduced: true });
      return;
    }

    case 'peekOpponentBurst': {
      const burst = s.players[opp].burst;
      if (!burst) return;
      emit(ctx, { type: 'cardsRevealed', player: opp, cardIds: [burst] });
      // BS23 สปินนิ่งซอร์ด: ทิ้งเด็คคู่แข่งเท่าคอสต์ของเบิร์สนั้น (เบิร์สคว่ำกลับ Q25249)
      if (step.millByCost) {
        item.steps.unshift({ do: 'mill', count: db.get(s.cards[burst]!.cardNo).cost }, ...(step.millThen ?? []));
        return;
      }
      if (!matchesFilter(s, db, burst, step.filter)) return;
      if (step.burstOn && !db.get(s.cards[burst]!.cardNo).abilities.some((a) => a.kind === 'burst' && a.on === step.burstOn)) return;
      if (step.keep) {
        if (step.then) item.steps.unshift(...step.then);
        return;
      }
      if (step.then) item.steps.unshift(...step.then);
      {
        const prot = burstProtectSource(s, db, opp);
        if (prot) {
          emitStatic(ctx, prot);
          return;
        }
      }
      s.players[opp].burst = null;
      s.players[opp].trashCards.push(burst);
      item.burstDiscarded = true;
      emit(ctx, { type: 'burstDiscarded', player: opp, cardId: burst });
      // BS09 อิกคาคุ Lv3: สั่งใช้เอฟเฟกต์เบิร์สของเบิร์สที่ถูกทิ้งได้ (ห้ามอัญเชิญ/วาง/จ่ายแฟลช)
      if (onField(ctx, self) && !effectsNegated(s, db, self) && db.get(s.cards[self]!.cardNo).abilities.some((a) => a.kind === 'useDiscardedBurst' && a.levels.includes(cardLevel(s, db, self)))) {
        const bab = db.get(s.cards[burst]!.cardNo).abilities.find((a) => a.kind === 'burst');
        if (bab?.kind === 'burst') {
          const banned = new Set<Step['do']>(['summonThisFree', 'payToUseFlash', 'summonCardFree', 'placeThisSong', 'openBurst']);
          // ตัดทุกชั้น (chooseOne / when / then …) · ตัดคำสั่งอัญเชิญ/วางแล้ว ตัดขั้นที่ตามหลังในรายการเดียวกันด้วย
          // ("หลังจากนั้น…สปิริตนี้" หมายถึงการ์ดที่ไม่ได้ลงสนาม) ไม่งั้นทำงานกับอิกคาคุแทน
          // (ผู้เล่นรายงาน 86.7.0: เบิร์นนิ่ง-โซลดราก้อน when(ไลฟ์≤3, [อัญเชิญ, คอร์แทรช→สปิริตนี้]) → อิกคาคุถูกอัญเชิญซ้ำเป็นฟื้นสภาพ + ได้คอร์)
          const strip = (steps: Step[]): Step[] => {
            const out: Step[] = [];
            for (const x of steps) {
              if (banned.has(x.do)) break;
              const y = { ...x } as Record<string, unknown>;
              for (const k of ['steps', 'else', 'then'] as const) if (Array.isArray(y[k])) y[k] = strip(y[k] as Step[]);
              if (x.do === 'chooseOne') y.options = x.options.map((o) => ({ ...o, steps: strip(o.steps) }));
              out.push(y as Step);
            }
            return out;
          };
          const steps = strip(bab.steps);
          if (steps.length > 0) {
            const name = db.get(s.cards[burst]!.cardNo).name;
            item.steps.unshift({ do: 'chooseOne', options: [{ label: `สั่งใช้เอฟเฟกต์เบิร์สของ ${name}`, steps }, { label: 'ไม่ใช้', steps: [] }] });
          }
        }
      }
      return;
    }

    case 'opponentDiscardHandDraw': {
      if (handImmune(s, db, opp)) return;
      for (const id of handCards(s, opp)) {
        removeFrom(s.players[opp].hand, id);
        s.players[opp].trashCards.push(id);
        emit(ctx, { type: 'discarded', player: opp, cardId: id });
      }
      const hb = s.players[opp].hand.length;
      if (!gainLocked(ctx, item.sourceId)) for (let i = 0; i < step.draw; i++) drawCard(ctx, opp, true);
      // คิชูด็อก: คู่แข่งจั่ว 2 ใบโดยเอฟเฟกต์ของเรา = "ฝ่ายที่เอฟเฟกต์นั้นทำงาน" คือเรา (Forum 2026-12-22: เมียวโอสยบมาร Catalyze)
      punishMultiDraw(ctx, s.players[opp].hand.length - hb, me);
      return;
    }

    case 'opponentTrashSameNameToBottom': {
      const candidates = s.players[opp].trashCards.filter(inTrashOk);
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: `เลือกการ์ดในแทรชคู่แข่ง: ชื่อเดียวกันไม่เกิน ${step.max} ใบกลับไปไว้ใต้สุดเด็ค`, candidates, step });
      return;
    }

    case 'immuneChosenThisTurn': {
      if (step.chosen) {
        if (item.chosenId && onField(ctx, item.chosenId)) {
          s.turnImmune = [...(s.turnImmune ?? []).filter((t) => t.turn === s.turn), { cardId: item.chosenId, turn: s.turn, ...(step.fromTypes ? { fromTypes: step.fromTypes } : {}) }];
          emit(ctx, { type: 'bpBuffed', cardId: item.chosenId, amount: 0 });
        }
        return;
      }
      const candidates = s.players[me].field.filter((id) => matchesFilter(s, db, id, step.filter));
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริต/อัลติเมทของเรา: ในเทิร์นนี้ไม่รับเอฟเฟกต์ทั้งหมดของคู่แข่ง', candidates, step });
      return;
    }

    case 'trashToDeckTop': {
      const candidates = myTrash(s, me).filter((id) => s.cards[id]!.owner === me && matchesFilter(s, db, id, step.filter) && inTrashOk(id));
      if (candidates.length === 0) return;
      const n = Math.min(step.count, candidates.length);
      askBudget(ctx, item, candidates, step, `เลือกการ์ดในแทรช ${n} ใบที่จะนำไปไว้บนสุดเด็ค`, 'จำนวน', n, () => 1, n);
      return;
    }

    case 'handToDeckTop': {
      const who = step.opponent ? opp : me;
      const cands = handCards(s, who);
      if (cands.length === 0) return;
      if (step.opponent) {
        // การ์ดในมือคู่แข่ง: คว่ำหน้าให้เลือก (แบบ opponentRandomDiscard)
        if (handImmune(s, db, opp)) return;
        const [order, next] = shuffle(cands, s.rng);
        s.rng = next;
        ask(ctx, item, { kind: 'card', prompt: 'เลือกการ์ดในมือคู่แข่ง (คว่ำหน้า) 1 ใบที่จะนำกลับไปไว้บนสุดเด็ค', candidates: order, blind: true, step });
        return;
      }
      ask(ctx, item, { kind: 'card', prompt: 'เลือกการ์ดในมือที่จะนำกลับไปไว้บนสุดเด็ค', candidates: cands, step });
      return;
    }

    case 'opponentNoDrawNextTurn':
      s.drawBans = [...(s.drawBans ?? []).filter((b) => b.turn >= s.turn), { player: opp, turn: s.turn + 1 }];
      return;

    case 'lifeGuardSelfBottom': {
      if (!s.players[me].field.includes(item.sourceId)) return;
      emitStatic(ctx, { cardId: item.sourceId, source: item.source ?? 0 });
      returnCard(ctx, item.sourceId, 'deckBottom');
      if (s.battle) s.battle.lifeGuard = 'used';
      return;
    }

    case 'trashToDeckChosen': {
      const candidates = myTrash(s, me).filter((id) => s.cards[id]!.owner === me && matchesFilter(s, db, id, step.filter) && inTrashOk(id));
      if (candidates.length === 0) return;
      askBudget(ctx, item, candidates, step, `เลือกการ์ดในแทรชที่จะนำกลับเด็ค (ไม่เกิน ${step.max} ใบ)`, 'จำนวน', step.max, () => 1);
      return;
    }

    case 'copyUTrigger': {
      const candidates = (['p1', 'p2'] as const).flatMap((p) => s.players[p].field).filter((id) => id !== self && copyableUTrigger(ctx, id) !== null);
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกอัลติเมทที่จะใช้ U Trigger (ตอนโจมตี) เป็น U Trigger ของอัลติเมทนี้', candidates, optional: true, skipLabel: 'ไม่ใช้', step });
      return;
    }

    case 'destroyOwn': {
      const candidates = s.players[me].field.filter((id) => matchesFilter(s, db, id, step.filter));
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกการ์ดของเราที่จะทำลาย', candidates, step });
      return;
    }

    case 'destroyLowestCostOpponent': {
      const pool = s.players[opp].field.filter((id) => spiritLike(id) && matchesFilter(s, db, id, step.filter) && hits(id));
      if (pool.length === 0) return;
      const costOf = (id: string) => fieldCost(s, db, id);
      const min = Math.min(...pool.map(costOf));
      const candidates = pool.filter((id) => costOf(id) === min);
      if (candidates.length === 1) {
        destroyRecorded(ctx, item, candidates[0]!, me, { bySource: item.sourceId, effect: true });
        return;
      }
      ask(ctx, item, { kind: 'card', prompt: `เลือกสปิริตคอสต์น้อยที่สุด (${min}) ของคู่แข่งที่จะทำลาย`, candidates, step });
      return;
    }

    case 'noEndAttackStepThisTurn':
      s.noEndAttackStep = [...(s.noEndAttackStep ?? []).filter((x) => x.turn === s.turn), { player: me, turn: s.turn, filter: step.filter }];
      return;

    case 'pairBlock': {
      // BS15 บีฮีมอธ: ผู้โจมตี = การ์ดต้นเหตุ (allyAttack) · จีโอ/เทรนตัน: ป้องกันด้วยสปิริต 3 ตัว
      const atk = step.attacker === 'subject' ? item.subjectId : self;
      // ตีระบุแล้ว (battle.direct) = ต่อสู้กับตัวที่ระบุตัวเดียว ไม่บังคับป้องกัน 2 ตัว
      if (s.battle && s.battle.attackerId === atk && s.battle.step === 'flashBeforeBlock' && !s.battle.direct) {
        s.battle.pairBlock = true;
        if (step.ultimateFree) s.battle.pairUltimateFree = true;
        s.battle.levelBlock = Math.max(s.battle.levelBlock ?? 0, step.count ?? 2);
        s.battle.maxBlockers = 99;
      }
      return;
    }

    case 'summonFromTrashThen': {
      const candidates = myTrash(s, me).filter((id) => matchesFilter(s, db, id, step.filter) && inTrashOk(id) && conditionOk(id));
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกการ์ดในแทรชที่จะอัญเชิญ (จ่ายคอสต์)', candidates, optional: true, skipLabel: 'ไม่อัญเชิญ', step });
      return;
    }

    case 'summonFreeHandOrTrash': {
      // BS12 ครัชแอนด์บิลด์: max × จำนวน (เช่น สปิริตที่ถูกทำลายโดยเอฟเฟกต์นี้)
      if (step.per) {
        const k = countPer(ctx, item, step.per);
        const { per: _per, ...rest } = step;
        void _per;
        if (k > 0) item.steps.unshift({ ...rest, max: step.max * k });
        return;
      }
      if (step.max < 1) return;
      const zones = step.zones ?? ['hand', 'trash'];
      const shown = zones.includes('shown') && !zones.includes('hand') ? s.players[me].hand.filter((id) => (s.shownCards ?? []).includes(id)) : [];
      const candidates = [...(zones.includes('hand') ? handPool(me, step) : []), ...shown, ...(zones.includes('trash') ? myTrash(s, me).filter(inTrashOk) : [])].filter(
        (id) => handSummonMatch(id, step.filter) && freeSummonOk(id),
      );
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: `เลือกการ์ดในมือ/แทรชที่จะอัญเชิญไม่จ่ายคอสต์ (อีกไม่เกิน ${step.max} ใบ)`, candidates, optional: true, skipLabel: 'พอแล้ว', step });
      return;
    }

    case 'destroyHighestCostOpponent': {
      const pool = s.players[opp].field.filter((id) => spiritLike(id) && matchesFilter(s, db, id, step.filter) && hits(id));
      if (pool.length === 0) return;
      // คอสต์บนสนาม: สปิริตที่รวมร่างกับ Brave = คอสต์สปิริต + คอสต์ Brave
      const costOf = (id: string) => fieldCost(s, db, id);
      const max = Math.max(...pool.map(costOf));
      const candidates = pool.filter((id) => costOf(id) === max);
      if (candidates.length === 1) {
        destroyRecorded(ctx, item, candidates[0]!, me, { bySource: item.sourceId, effect: true });
        return;
      }
      ask(ctx, item, { kind: 'card', prompt: `เลือกสปิริตคอสต์สูงสุด (${max}) ของคู่แข่งที่จะทำลาย`, candidates, step });
      return;
    }

    case 'mill': {
      // BS19 หอเทียนแห่งชีวิต: เมนสเต็ปของผู้ทิ้ง ต้องส่งคอร์ในรีเสิร์ฟลงแทรชก่อน ไม่งั้นทิ้งเด็คไม่ได้
      if (!step.taxPaid && s.phase === 'main' && s.turnPlayer === me && s.players[opp].deck.length > 0) {
        const src = staticSources(s, db, [opp], 'millTax')[0];
        const tax = src ? db.get(s.cards[src.cardId]!.cardNo).abilities.find((a) => a.kind === 'millTax' && a.source === src.source) : undefined;
        if (src && tax?.kind === 'millTax') {
          emitStatic(ctx, src);
          if (s.players[me].reserve.length < tax.cores) return;
          item.steps.unshift({
            do: 'chooseOne',
            options: [
              { label: `ส่งคอร์ในรีเสิร์ฟ ${tax.cores} เม็ดลงแทรช: ทิ้งเด็คคู่แข่ง`, steps: [{ do: 'reserveToTrashAny', count: tax.cores }, { ...step, taxPaid: true }] },
              { label: 'ไม่ทิ้งเด็ค', steps: [] },
            ],
          });
          return;
        }
      }
      if (millBlocked(s, db, me)) {
        if (s.players[opp].deck.length > 0) emitStatic(ctx, millBlockSources(s, db, me));
        // BS19 เซลด์นาร์ก: ทิ้งไม่ได้เลยเพราะเอฟเฟกต์ของคู่แข่ง (Q4104)
        if (millBlockSources(s, db, me).some((x) => s.cards[x.cardId]?.owner !== me)) item.millBlockedByOpp = true;
        return;
      }
      let n =
        step.count === 'level'
          ? onField(ctx, self) ? cardLevel(s, db, self) : 0
          : step.count === 'subjectLevel'
            ? item.subjectId && onField(ctx, item.subjectId) ? cardLevel(s, db, item.subjectId) : 0
            : step.count === 'subjectCost'
              ? item.subjectId && s.cards[item.subjectId] ? db.get(s.cards[item.subjectId]!.cardNo).cost : 0
              : step.count === 'attackerCost'
                ? s.battle && s.cards[s.battle.attackerId] ? fieldCost(s, db, s.battle.attackerId) : 0
                : step.count;
      if (step.times) n *= step.times;
      // BS12 เมลสตอร์ม Charge: [เอฟเฟกต์ทิ้งเด็คคู่แข่ง] ที่ไม่ใช่ของอัลติเมทของเรา จำนวนทิ้ง +N
      // BS28 นามาเคล (anySource): นับเอฟเฟกต์ของอัลติเมทด้วย
      if (n > 0 && s.cards[self] && !step.noBoost) {
        const boost = millBoostFor(s, db, me, db.get(s.cards[self]!.cardNo).type === 'ultimate');
        if (boost.amount > 0) {
          emitStatic(ctx, boost.src);
          n += boost.amount;
        }
      }
      // BS13 สถานที่ศักดิ์สิทธิ์ต้องห้าม: ต่อเทิร์น เด็คถูกทิ้งโดยเอฟเฟกต์สปิริต/เน็กซัส/เมจิค(/เบรฟ)ของคู่แข่งได้มากสุด N ใบ (อัลติเมทไม่นับ)
      const capped = s.cards[self] && db.get(s.cards[self]!.cardNo).type !== 'ultimate' ? millCapLeft(s, db, opp) : null;
      // เพดานทิ้งเด็คต่อเทิร์นเต็มแล้ว = ทิ้งไม่ได้เลยเพราะเอฟเฟกต์ของคู่แข่ง (Q4105)
      if (capped && capped.left <= 0 && n > 0) item.millBlockedByOpp = true;
      if (capped && n > capped.left) {
        if (s.players[opp].deck.length > capped.left) emitStatic(ctx, capped.src);
        n = capped.left;
      }
      n = capMillAll(ctx, opp, n);
      let ids = s.players[opp].deck.slice(0, n);
      // เพนตัน / พาวเวอร์ดาวน์: "เมื่อถูกวางที่แทรชจากเด็คโดยเอฟเฟกต์ทิ้งเด็คของคู่แข่ง… ในเทิร์นนี้เด็คไม่ถูกทิ้ง" = การทิ้งหยุดทันทีที่การ์ดนี้ถูกทิ้ง
      // (ใบที่เหลือไม่ถูกทิ้ง · กฎทางการ Q4808 聖騎士ペンタン / Q3398 執事ペンタン · ผู้เล่นรายงาน 86.3.1)
      {
        const stop = ids.findIndex((id) => millStopper(db, s.cards[id]!.cardNo) && !trashLockSource(s, db, id));
        if (stop >= 0) ids = ids.slice(0, stop + 1);
      }
      // 2VS2 ทิ้งเด็คทีละที่นั่ง = สะสม (ล้างตอนแยกที่นั่ง)
      item.milled = item.oppSeat !== undefined ? [...(item.milled ?? []), ...ids] : ids;
      if (ids.length === 0) return;
      if (capped) {
        const rec = s.milledByOpponent?.turn === s.turn ? s.milledByOpponent : { turn: s.turn };
        s.milledByOpponent = { ...rec, [opp]: (rec[opp] ?? 0) + ids.length };
      }
      noteMillAll(ctx, opp, ids.length);
      mill(ctx, opp, ids);
      queueMillTriggers(ctx, item, ids);
      // BS17 ออริฮาลคอน โกเล็ม: ในเทิร์นนี้ ทิ้งเด็คคู่แข่งตั้งแต่ N ใบในครั้งเดียว = ไลฟ์คู่แข่ง 1 เม็ดไปรีเสิร์ฟ
      for (const b of s.bigMillLife ?? []) {
        if (b.player !== me || b.turn !== s.turn || ids.length < b.min) continue;
        enqueue(ctx, { controller: me, sourceId: b.sourceId, steps: [{ do: 'opponentLifeToReserve', count: 1 }], paidWithSoul: false, trashWhenDone: false });
      }
      // การ์ดที่ถูกทิ้ง: "เมื่อถูกทิ้งโดยเอฟเฟกต์ทิ้งเด็คของคู่แข่ง" (วันโคมะ)
      queueRightAfterCurrent(ctx, () => {
        const batch = newBatch(ctx);
        for (const id of ids) queueTriggers(ctx, id, 'milledByOpponent', batch);
      });
      queueMilledAny(ctx, ids, selfOf(ctx, item));
      return;
    }

    case 'trashToDeckBottom': {
      const p = s.players[me];
      // การ์ดที่ไม่รับผลเอฟเฟกต์ (เทปเปคิวอลล์) อยู่ในแทรชต่อ · 2VS2: แทรชทั้งทีม → ใต้สุดเด็คของเจ้าของแต่ละใบ
      const ids = myTrash(s, me).filter(inTrashOk);
      if (ids.length === 0) return;
      for (const id of ids) {
        takeFromTrash(ctx, id);
        ownerZones(s, id).deck.push(id);
      }
      const mine = ids.filter((id) => p.deck.includes(id));
      const theirs = ids.filter((id) => !mine.includes(id));
      const seat = itemSeat(s, item);
      // ของเพื่อนร่วมทีม: เรียงใต้เด็คของเพื่อน (สลับไปที่นั่งเพื่อนชั่วคราว)
      item.steps.unshift(
        ...(mine.length > 0 ? [{ do: 'toDeckBottom' as const, cardIds: mine }] : []),
        ...(theirs.length > 0
          ? [{ do: 'selfSeat' as const, seat: (seat === 1 ? 0 : 1) as 0 | 1 }, { do: 'toDeckBottom' as const, cardIds: theirs }, { do: 'selfSeat' as const, seat: null }]
          : []),
      );
      return;
    }

    case 'summonFromHandFree': {
      if (!holds(step.if)) return;
      if (step.summonBolt) item.summonBolt = true;
      const candidates = handPool(me, step).filter((id) => (handSummonMatch(id, step.filter) || (!!step.summonBolt && boltAsSpirit(id, step.filter))) && freeSummonOk(id));
      // BS27 บาร์บารอส: Summon Bolt อัญเชิญการ์ดสปิริตจากแทรชได้ด้วย (เทิร์นละ 1 ครั้ง)
      if (step.summonBolt && (step.max ?? 1) === 1) {
        const bolt = summonBoltTrashSource(ctx, me);
        if (bolt) candidates.push(...myTrash(s, me).filter((id) => matchesFilter(s, db, id, step.filter) && freeSummonOk(id)));
      }
      if (candidates.length === 0) return;
      if (step.maxTotalCost !== undefined) {
        // BS23 ไชนิ่ง-ริวแมน: กี่ใบก็ได้ คอสต์รวมไม่เกิน maxTotalCost → จำนวนสูงสุด = ใบที่ถูกที่สุดเรียงจนเต็มงบ
        const fits = candidates.filter((id) => db.get(s.cards[id]!.cardNo).cost <= step.maxTotalCost!);
        if (fits.length === 0) return;
        let budget = step.maxTotalCost;
        let max = 0;
        for (const c of fits.map((id) => db.get(s.cards[id]!.cardNo).cost).sort((a, b) => a - b)) if (c <= budget) (budget -= c), max++;
        ask(ctx, item, { kind: 'multiSummon', prompt: `อัญเชิญไม่จ่ายคอสต์จากมือ คอสต์รวมไม่เกิน ${step.maxTotalCost}`, revealed: fits, candidates: fits, max, costBudget: step.maxTotalCost, step });
        return;
      }
      if ((step.max ?? 1) > 1) {
        // อัญเชิญได้หลายใบ: เลือกทีเดียว ลงสนามพร้อมกัน
        ask(ctx, item, { kind: 'multiSummon', prompt: `อัญเชิญไม่จ่ายคอสต์จากมือได้ไม่เกิน ${step.max} ใบ`, revealed: candidates, candidates, max: step.max!, step });
        return;
      }
      ask(ctx, item, { kind: 'card', prompt: 'เลือกการ์ดบนมือที่จะอัญเชิญไม่จ่ายคอสต์', candidates, optional: true, skipLabel: 'ไม่อัญเชิญ', step });
      return;
    }

    case 'debuffChosenOpponent': {
      if (!holds(step.if)) return;
      if (step.extraPerAllies) {
        const k = s.players[me].field.filter((id) => spiritLike(id) && matchesFilter(s, db, id, step.extraPerAllies!.filter)).length;
        item.steps.unshift({ ...step, amount: step.amount + k * step.extraPerAllies.amount, extraPerAllies: undefined });
        return;
      }
      const n = step.countPerAllyFamily
        ? s.players[me].field.filter((id) => spiritLike(id) && db.get(s.cards[id]!.cardNo).family.includes(step.countPerAllyFamily!)).length
        : (step.count ?? 1);
      if (n <= 0) return;
      if (!step.countPerAllyFamily && disperse(n, step)) return;
      // Charge: เอฟเฟกต์ BP- ของเรา BP- เพิ่มขึ้น (แองเจลิคฟีเธอร์)
      if (!step.charged) {
        const bonus = chargeBonus(s, db, me, 'bpMinusBoost');
        if (bonus > 0) {
          item.steps.unshift({ ...step, amount: step.amount + bonus, charged: true });
          return;
        }
      }
      const candidates = s.players[opp].field.filter((id) => spiritLike(id) && matchesFilter(s, db, id, step.filter) && !step.exclude?.includes(id) && hits(id));
      if (candidates.length === 0) return;
      ask(ctx, item, {
        kind: 'card',
        prompt: `เลือกสปิริตของคู่แข่งที่จะ BP-${step.amount.toLocaleString()} (อีก ${n} ตัว)`,
        candidates,
        step: { ...step, count: n, countPerAllyFamily: undefined, if: undefined },
      });
      return;
    }

    case 'opponentCannotAttack':
      if (!holds(step.if)) return;
      s.attackBans = [...(s.attackBans ?? []), { player: opp, turn: s.turn, types: step.types, sourceId: item.sourceId, ...(step.filter ? { filter: step.filter } : {}), ...(step.block ? { block: true as const } : {}) }];
      emit(ctx, { type: 'attackBanned', player: opp });
      return;

    case 'ifMilled':
      if ((item.milled ?? []).some((id) => matchesFilter(s, db, id, step.filter))) item.steps.unshift(...step.steps);
      else if (step.else) item.steps.unshift(...step.else);
      return;

    case 'millPerDestroyedCost': {
      let total = 0;
      for (let i = item.logStart ?? 0; i < s.log.length; i++) {
        const e = s.log[i]!;
        if (e.type === 'destroyed' && e.bySource === item.sourceId && s.cards[e.cardId]!.owner === opp) total += e.cost ?? db.get(s.cards[e.cardId]!.cardNo).cost;
      }
      if (total > 0) item.steps.unshift({ do: 'mill', count: total });
      return;
    }

    case 'bounceOpponentBurst': {
      const id = s.players[opp].burst;
      if (!id) return;
      // เบิร์สที่ถูกนำกลับมือ/เด็คต้องเปิดให้ดู (Q470)
      emit(ctx, { type: 'cardsRevealed', player: opp, cardIds: [id] });
      s.players[opp].burst = null;
      s.players[opp].hand.push(id);
      emit(ctx, { type: 'burstToHand', player: opp, cardId: id });
      return;
    }

    case 'discardOpponentBurst': {
      const id = s.players[opp].burst;
      if (!id) return;
      // BS10 ทันโปโปะ: แอทแท็คสเต็ป เบิร์สถูกทิ้งไม่ได้
      {
        const prot = burstProtectSource(s, db, opp);
        if (prot) {
          // เบิร์สกันตัวเอง (แอสเคลปิโอซ REVIVAL): หงายให้ดูว่าไม่ถูกทิ้ง แล้วคว่ำกลับ (Q6321 / Q460)
          if (prot.cardId === id) emit(ctx, { type: 'cardsRevealed', player: opp, cardIds: [id] });
          emitStatic(ctx, prot);
          return;
        }
      }
      // เซ็นโงคุฮิเมะ ยูสึกิ: เบิร์สที่ถูกทิ้งโดยคู่แข่ง สั่งใช้ได้โดยไม่สนเงื่อนไข (ถามเจ้าของหลังเอฟเฟกต์นี้)
      const bdef = db.get(s.cards[id]!.cardNo);
      // SD24 ปโตเลไมออส: เบิร์สที่ถูกทิ้งเป็นการ์ดเมจิค = ทำต่อ
      if (step.ifMagic && bdef.type === 'magic') item.steps.unshift(...step.ifMagic);
      const bab = bdef.abilities.find((a) => a.kind === 'burst');
      // BS28 มิเรฟา: การ์ดนี้ถูกทิ้ง = ทำ steps (บังคับ) หลังเอฟเฟกต์ที่ทิ้ง
      const onDiscard = bdef.abilities.find((a) => a.kind === 'burstOnDiscard' && !!a.steps);
      if (onDiscard?.kind === 'burstOnDiscard' && onDiscard.steps) {
        emitStatic(ctx, { cardId: id, source: onDiscard.source });
        const steps = onDiscard.steps;
        queueRightAfterCurrent(ctx, () => enqueue(ctx, { controller: opp, sourceId: id, source: onDiscard.source, steps: [...steps], paidWithSoul: false, trashWhenDone: false }));
      }
      // BS28 ปริ๊นเซส ฮาจิคาซึกิ: การ์ดบนสนามของเจ้าของเบิร์สให้เบิร์สที่ตรงตัวกรองสั่งใช้ได้เมื่อถูกทิ้ง
      const grantSrc = (() => {
        for (const fid of s.players[opp].field) {
          if (effectsNegated(s, db, fid)) continue;
          const lv = cardLevel(s, db, fid);
          const a = db.get(s.cards[fid]!.cardNo).abilities.find((x) => x.kind === 'burstOnDiscardAllies' && x.levels.includes(lv) && matchesFilter(s, db, id, x.filter) && conditionHolds(s, fid, x.if, false, false, db));
          if (a) return { cardId: fid, source: a.source };
        }
        return null;
      })();
      const ownOnDiscard = bdef.abilities.find((a) => a.kind === 'burstOnDiscard' && !a.steps);
      if (bab && bab.kind === 'burst' && (ownOnDiscard || grantSrc) && !burstBlocked(s, db, opp)) {
        item.burstDiscarded = true;
        emitStatic(ctx, ownOnDiscard ? { cardId: id, source: ownOnDiscard.source } : grantSrc!);
        // อวาลานช์-ไบซัน -โหมดป้อมปราการ- (การ์ดจริง「そのバーストが…のとき、自分のライフを3として発揮できる」): ใช้กับเบิร์สไบซันในแอทแท็คสเต็ปของคู่แข่งทุกทางที่สั่งใช้ รวมถึงตอนถูกทิ้ง (ผู้เล่นรายงาน 86.8.13)
        const discardLifeAs = burstLifeAs(s, db, opp, bdef);
        queueRightAfterCurrent(ctx, () =>
          enqueue(ctx, {
            controller: opp,
            sourceId: id,
            ...(discardLifeAs !== undefined ? { lifeAs: discardLifeAs } : {}),
            steps: [
              {
                do: 'chooseOne',
                options: [
                  { label: 'สั่งใช้ Burst (ไม่สนเงื่อนไข)', steps: [{ do: 'openBurst' }, ...bab.steps] },
                  { label: 'ไม่ใช้ (ทิ้งลงแทรช)', steps: [{ do: 'trashOwnBurst' }] },
                ],
              },
            ],
            paidWithSoul: false,
            trashWhenDone: false,
            announce: false,
          }),
        );
        return;
      }
      s.players[opp].burst = null;
      s.players[opp].trashCards.push(id);
      emit(ctx, { type: 'burstDiscarded', player: opp, cardId: id, byEffect: true });
      item.burstDiscarded = true;
      return;
    }

    case 'refreshSubject': {
      const id = item.subjectId;
      if (!id || !onField(ctx, id) || !holds(step.if) || s.cards[id]!.state === 'refresh') return;
      refreshByEffect(ctx, id, item.sourceId);
      return;
    }

    case 'summonFromHand': {
      const candidates = handPool(me, step).filter((id) => (!step.thisCard || id === self) && handSummonMatch(id, step.filter) && conditionOk(id));
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกการ์ดบนมือที่จะอัญเชิญ (จ่ายคอสต์)', candidates, optional: true, skipLabel: 'ไม่อัญเชิญ', step });
      return;
    }

    case 'opponentDiscards': {
      if (!holds(step.if) || handImmune(s, db, opp)) return;
      if (step.perHandIncrease) {
        const n = step.count * (item.handIncrease ?? 0);
        if (n > 0) item.steps.unshift({ ...step, count: n, perHandIncrease: undefined });
        return;
      }
      const hand = step.withShown ? s.players[opp].hand : handCards(s, opp);
      if (step.count < 1 || hand.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: step.withShown ? 'เลือกการ์ดในมือ/นอกมือ 1 ใบที่จะทิ้ง (เอฟเฟกต์ของคู่แข่ง)' : 'เลือกการ์ดบนมือ 1 ใบที่จะทิ้ง (เอฟเฟกต์ของคู่แข่ง)', candidates: [...hand], step }, opp);
      return;
    }

    case 'ifDepletedSoul':
      if (item.depletedSoul) item.steps.unshift(...step.steps);
      return;

    case 'opponentReserveToTrash': {
      const p = s.players[opp];
      if (p.reserve.length === 0) return;
      p.trashCores.push(...p.reserve);
      p.reserve = [];
      return;
    }

    case 'opponentReserveCoresToTrash': {
      // BSC06 ดาร์คส์: กติกา 07 Q2 = เจ้าของคอร์เลือกว่าจะส่งโซลคอร์หรือคอร์ปกติ (เลือกได้เมื่อคอร์ปกติพอและส่งไม่หมด · ไม่ต้องเลือก = คอร์ปกติก่อน)
      const p = s.players[opp];
      const normal = p.reserve.filter((c) => !s.cores[c]!.isSoul);
      const soul = p.reserve.filter((c) => s.cores[c]!.isSoul);
      const n = Math.min(step.count, p.reserve.length);
      if (step.soul === undefined && soul.length > 0 && n < p.reserve.length && normal.length >= n) {
        const options = [
          { label: `ส่งคอร์ปกติ ${n} เม็ด (เก็บ Soul Core ไว้)`, steps: [{ ...step, soul: false }] },
          { label: n > 1 ? `ส่ง Soul Core + คอร์ปกติ ${n - 1} เม็ด` : 'ส่ง Soul Core', steps: [{ ...step, soul: true }] },
        ];
        ask(ctx, item, { kind: 'option', prompt: `รีเสิร์ฟ: เลือกคอร์ที่จะส่งไปแทรช ${n} เม็ด`, options: options.map((o) => o.label), step: { do: 'chooseOne', options } }, opp);
        return;
      }
      const pick = step.soul ? [...soul.slice(0, 1), ...normal].slice(0, n) : [...normal, ...soul].slice(0, n);
      if (pick.length === 0) return;
      p.reserve = p.reserve.filter((c) => !pick.includes(c));
      p.trashCores.push(...pick);
      if (step.ifSoul && pick.some((c) => s.cores[c]!.isSoul)) item.steps.unshift(...step.ifSoul);
      return;
    }

    case 'battleLifeReplaceSummon':
      if (step.used) {
        if (s.battle?.lifeReplace) s.battle.lifeReplace.used = true;
      } else if (s.battle && s.battle.attackerId === self) s.battle.lifeReplace = { sourceId: self, filter: step.filter };
      return;

    case 'imagineJoin': {
      // BSC06 แอสเซมเบิลวินด์: สปิริตที่ไม่ได้รวมร่างของเรา ที่อิมาจินเบรฟของเรา (อยู่เดี่ยว หรือรวมร่างอยู่ฝั่งเดียว) มารวมร่างได้
      const imagines = [
        ...s.players[me].field.filter((id) => isImagine(db.get(s.cards[id]!.cardNo))),
        ...new Set(s.players[me].field.flatMap((id) => s.cards[id]!.braves).filter((id) => isImagine(db.get(s.cards[id]!.cardNo)))),
      ].filter((id) => matchesFilter(s, db, id, step.filter));
      const optsFor = (hostId: string) =>
        imagines.flatMap((b) => imagineOptions(s, db, b).filter((o) => o.hostId === hostId && !(s.cards[b]!.imagine ?? {})[o.side]).map((o) => ({ braveId: b, side: o.side })));
      if (!step.hostId) {
        // Q26174: "…รวมร่าง เพื่อฟื้นสภาพ" = สปิริตที่ฟื้นสภาพอยู่ / ฟื้นสภาพไม่ได้ ใช้ไม่ได้
        const hosts = s.players[me].field.filter(
          (id) => spiritLike(id) && db.get(s.cards[id]!.cardNo).type !== 'brave' && s.cards[id]!.braves.length === 0 && s.cards[id]!.state === 'exhausted' && !noRefreshSource(s, db, id, true) && optsFor(id).length > 0,
        );
        if (hosts.length === 0) return;
        ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริตที่ไม่ได้รวมร่างของเราที่จะรวมร่างกับอิมาจินเบรฟ', candidates: hosts, optional: true, skipLabel: 'ไม่ใช้', step });
        return;
      }
      const opts = optsFor(step.hostId);
      const apply = (o: { braveId: string; side: 'right' | 'left' }): Step => ({ do: 'imagineJoinApply', braveId: o.braveId, hostId: step.hostId!, side: o.side, ...(step.then ? { then: step.then } : {}) });
      if (opts.length === 0) return;
      if (opts.length === 1) item.steps.unshift(apply(opts[0]!));
      else item.steps.unshift({ do: 'chooseOne', options: opts.map((o) => ({ label: `รวมร่างกับ ${db.get(s.cards[o.braveId]!.cardNo).name} ${o.side === 'right' ? '[รวมร่างขวา]' : '[รวมร่างซ้าย]'}`, steps: [apply(o)] })) });
      return;
    }

    case 'imagineSide': {
      const brave = s.cards[step.braveId];
      if (brave && s.cards[step.hostId]?.braves.includes(step.braveId)) brave.imagine = { [step.side]: step.hostId };
      return;
    }

    case 'imagineJoinApply': {
      const brave = s.cards[step.braveId];
      const host = s.cards[step.hostId];
      if (!brave || !host || !s.players[me].field.includes(step.hostId)) return;
      const im = brave.imagine ?? {};
      if (im[step.side] || !imagineOptions(s, db, step.braveId).some((o) => o.hostId === step.hostId && o.side === step.side)) return;
      // ย้ายอิมาจินที่อยู่เดี่ยวมารวมร่าง (ไม่ใช่การอัญเชิญ): คอร์บนเบรฟกลับรีเสิร์ฟ
      if (s.players[me].field.includes(step.braveId)) {
        removeFrom(s.players[me].field, step.braveId);
        s.players[me].reserve.push(...brave.cores);
        brave.cores = [];
      }
      if (!host.braves.includes(step.braveId)) host.braves.push(step.braveId);
      brave.imagine = { ...im, [step.side]: step.hostId };
      brave.state = 'refresh';
      emit(ctx, { type: 'braved', cardId: step.braveId, hostId: step.hostId });
      item.chosenId = step.hostId;
      if (step.then) item.steps.unshift(...step.then);
      return;
    }

    case 'deckCardToHand': {
      const p = s.players[me];
      if (!p.deck.includes(step.cardId)) return;
      removeFrom(p.deck, step.cardId);
      p.hand.push(step.cardId);
      emit(ctx, { type: 'cardToHand', player: me, cardId: step.cardId, from: 'deck' });
      return;
    }

    case 'refreshOnBattleWin':
      // BS15 โคเคทริส: ผู้ป้องกันที่ชนะก็ฟื้นสภาพได้
      if (s.battle && (s.battle.attackerId === self || s.battle.blockers.includes(self)) && holds(step.if)) {
        s.battle.refreshOnWin = [...(s.battle.refreshOnWin ?? []), self];
        if (step.ultimatesOnly) s.battle.refreshOnWinUlt = [...(s.battle.refreshOnWinUlt ?? []), self];
      }
      return;

    case 'lifeOnBattlerGone':
      if (s.battle?.attackerId === self) s.battle.lifeOnBattlerGone = { amount: step.amount, to: step.to, ...(step.soulCost ? { soulCost: true as const } : {}) };
      return;

    case 'lifeOnTargetDestroyed': {
      if (s.battle?.attackerId !== self) return;
      // ตัวที่เพิ่งเลือกโจมตีด้วยเอฟเฟกต์นี้ = เป้าเดียวกัน (Q19707) · ไม่เลือกโจมตี = ต้องระบุ 1 ตัว (Q19708)
      if (item.chosenId && s.battle.designated?.includes(item.chosenId)) {
        s.battle.lifeOnTarget = { cardId: item.chosenId, amount: step.amount, by: self };
        return;
      }
      const candidates = s.players[opp].field.filter((id) => spiritLike(id) && matchesFilter(s, db, id, step.filter ?? {}) && hits(id));
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: `เลือกสปิริตคู่แข่ง 1 ตัว: ถ้าทำลายได้ในการต่อสู้นี้ ไลฟ์คู่แข่งลด ${step.amount}`, candidates, step });
      return;
    }

    case 'addDrawStepDraw':
      if (s.phase !== 'draw') return;
      if (step.replace) {
        const seat = s.players[me].partner ? activeSeat(s, me) : 0;
        if (!(s.drawStepReplaced ?? []).includes(seat)) s.drawStepReplaced = [...(s.drawStepReplaced ?? []), seat];
        return;
      }
      if (s.players[me].partner) {
        const seat = activeSeat(s, me);
        const extra = [...(s.drawStepExtraSeats ?? [0, 0])];
        extra[seat] = (extra[seat] ?? 0) + step.amount;
        s.drawStepExtraSeats = extra;
      } else s.drawStepExtra = (s.drawStepExtra ?? 0) + step.amount;
      return;

    case 'restrictBlockers':
      if (s.battle) s.battle.blockFilter = step.filter;
      return;

    case 'battleNoFlash':
      if (s.battle) s.battle.noFlash = opp;
      return;

    case 'battleNoBurst':
      if (s.battle && holds(step.if)) {
        noteBan('burst', s.battle.noBurst === opp);
        s.battle.noBurst = opp;
      }
      return;

    case 'opponentNexusCoresToTrash':
      for (const id of s.players[opp].field) {
        const card = s.cards[id]!;
        if (db.get(card.cardNo).type !== 'nexus' || card.cores.length === 0 || !hits(id)) continue;
        const n = card.cores.length;
        s.players[opp].trashCores.push(...card.cores);
        card.cores = [];
        emit(ctx, { type: 'coresRemoved', cardId: id, count: n, to: 'trash' });
      }
      return;

    case 'turnTrigger':
      s.turnTriggers = [...(s.turnTriggers ?? []), { player: me, turn: s.turn, on: step.on, steps: step.steps, sourceId: item.sourceId, paidWithSoul: item.paidWithSoul, ...(step.chosen ? { filter: { ...(step.filter ?? {}), onlyIds: item.chosenId ? [item.chosenId] : [] } } : step.filter ? { filter: step.filter } : {}), ...(step.byOpponent ? { byOpponent: true as const } : {}) }];
      return;

    case 'battleOppNoRefresh':
      if (s.battle) s.battle.oppNoRefresh = opp;
      return;

    case 'ownLifeToReserve': {
      const p = s.players[me];
      const picked = p.life.filter((c) => !s.cores[c]?.isSoul).slice(0, step.count);
      if (picked.length === 0) return;
      p.life = p.life.filter((c) => !picked.includes(c));
      p.reserve.push(...picked);
      emit(ctx, { type: 'coresMoved', player: me, count: picked.length });
      return;
    }

    case 'revealCountThen': {
      const revealed = s.players[me].deck.slice(0, step.count);
      if (revealed.length === 0) return;
      emit(ctx, { type: 'cardsRevealed', player: me, cardIds: revealed });
      const n = revealed.filter((id) => matchesFilter(s, db, id, step.filter)).length;
      // การ์ดที่เปิดทิ้ง (ไม่ใช่การทิ้งเด็คโดยเอฟเฟกต์ทิ้งเด็ค)
      mill(ctx, me, revealed);
      for (let i = 0; i < n; i++) item.steps.unshift(...step.steps);
      return;
    }

    case 'colorlessAlliesThisTurn': {
      const ids = s.players[me].field.filter((id) => spiritLike(id) && matchesFilter(s, db, id, step.filter) && (!step.chosen || id === item.chosenId));
      if (ids.length === 0) return;
      s.turnColorless = { turn: s.turn, ids: [...(s.turnColorless?.turn === s.turn ? s.turnColorless.ids : []), ...ids] };
      for (const id of ids) emit(ctx, { type: 'bpBuffed', cardId: id, amount: 0 });
      return;
    }

    case 'attackEffectsOn': {
      const b = s.battle;
      if (!b || !b.attackEffectsOff) return;
      delete b.attackEffectsOff;
      if (onField(ctx, b.attackerId)) queueTriggers(ctx, b.attackerId, 'attack', newBatch(ctx));
      return;
    }

    case 'subjectToHand': {
      if (!holds(step.if)) return;
      // anyDestroyed (Q22476): สปิริตของเราที่ถูกทำลายพร้อมกัน (ยังรอลงแทรชอยู่) เลือกได้ทุกตัว แม้ไม่ตรงเงื่อนไขของ trigger
      const together = step.anyDestroyed ? (s.destroyedTogether?.ids ?? []).filter((id) => s.cards[id]?.owner === me && db.get(s.cards[id]!.realCardNo ?? s.cards[id]!.cardNo).type === 'spirit') : [];
      const ids = [...new Set([item.subjectId, ...(step.batch ? (item.batchSubjects ?? []) : []), ...together])].filter((id): id is string => !!id && inMyTrash(s, me, id));
      if (ids.length > 0 && gainLocked(ctx, undefined)) return;
      // BS19 หอคอยน้ำแข็งย้อยกลับหัว: หลายใบพร้อมกัน = เลือก 1 ใบ (Q22474)
      if (step.one && ids.length > 1) {
        ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริตที่ถูกทำลาย 1 ใบที่จะนำกลับขึ้นมือ', candidates: ids, step });
        return;
      }
      for (const id of ids) {
        takeFromTrash(ctx, id);
        s.players[me].hand.push(id);
        emit(ctx, { type: 'cardToHand', player: me, cardId: id, from: 'trash' });
      }
      return;
    }

    case 'exhaustOwn': {
      const f = step.filter;
      const candidates = s.players[me].field.filter(
        (id) => (f.types || spiritLike(id)) && s.cards[id]!.state === 'refresh' && matchesFilter(s, db, id, f) && !fieldLockSource(s, db, id, 'noExhaust'),
      );
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกการ์ดของเราที่จะเสื่อมสภาพ', candidates, step });
      return;
    }

    case 'summonFromTrash': {
      // ถูกห้ามอัญเชิญ (Soul Drive ของบรัม-ซันด์ ฯลฯ) = เลือกไม่ได้ ไม่งั้นจ่ายคอสต์แล้วอัญเชิญไม่ได้ (ผู้เล่นแจ้ง 86.8.9: ชิคิงามิออฟเดอะเดดเสียคอร์ 4 เม็ด)
      const candidates = myTrash(s, me).filter((id) => matchesFilter(s, db, id, step.filter) && inTrashOk(id) && conditionOk(id));
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกการ์ดในแทรชที่จะอัญเชิญ (จ่ายคอสต์)', candidates, optional: true, skipLabel: 'ไม่อัญเชิญ', step });
      return;
    }

    case 'payBurstTax': {
      emitStatic(ctx, magicBurstTax(s, db, me).sources);
      emitStatic(ctx, burstCostRequiredSources(s, db, me));
      if (usableCores(ctx, me).length < step.cost || (step.soul && !usableCores(ctx, me).some((id) => s.cores[id]?.isSoul))) {
        // โฮเนะสุมิ: จ่ายเพิ่มไม่ได้ = เอฟเฟกต์ไร้ผล
        if (step.negatedBy) emit(ctx, { type: 'magicNegated', cardId: item.sourceId, bySource: step.negatedBy });
        if (step.else) item.steps.unshift(...step.else);
        return;
      }
      ask(ctx, item, { kind: 'payCost', prompt: step.label ?? `จ่ายคอสต์เพิ่ม ${step.cost} เพื่อสั่งใช้เบิร์ส (ไม่จ่าย = ไม่เปิด)`, cost: step.cost, step });
      return;
    }

    case 'payForSummon': {
      if (!s.players[me].hand.includes(step.cardId) && !inMyTrash(s, me, step.cardId) && s.players[me].deck[0] !== step.cardId) return;
      // BS10 สิงโตควันม่วง: ทิ้งใบบนสุดเด็คลดคอสต์ (ทุกการอัญเชิญ)
      if (!step.millAsked) {
        const mab = millCostReduceAb(s, db.get(s.cards[step.cardId]!.cardNo), step.cardId);
        const max = mab ? Math.min(mab.max, s.players[me].deck.length) : 0;
        if (max > 0) {
          item.steps.unshift({
            do: 'chooseOne',
            options: Array.from({ length: max + 1 }, (_, n) => ({
              label: n === 0 ? 'ไม่ทิ้งเด็ค' : `ทิ้งใบบนสุดเด็ค ${n} ใบ: คอสต์ -${n}`,
              steps: [...(n > 0 ? [{ do: 'millSelfN' as const, n }] : []), { ...step, cost: Math.max(0, step.cost - n), millAsked: true as const }],
            })),
          });
          return;
        }
      }
      // BS10 สิงโตควันม่วง: อัญเชิญโดยเอฟเฟกต์ต้องจ่ายเพิ่ม
      if (!step.taxPaid) {
        const tax = effectSummonTax(s, db, step.cardId);
        if (tax.cost > 0) {
          emitStatic(ctx, tax.sources);
          item.steps.unshift({ ...step, cost: step.cost + tax.cost, taxPaid: true });
          return;
        }
      }
      if (step.cost === 0) {
        if (step.braveOnto) braveOntoDirect(ctx, item, me, step.cardId, step.braveOnto.hostId, step.braveOnto.then);
        else item.steps.unshift({ do: 'placeCores', cardId: step.cardId, taxPaid: true, millAsked: true, ...(step.notOriginal ? {} : { paidOriginal: true as const }), ...(step.noTriggers ? { noTriggers: true as const } : {}) });
        return;
      }
      // จ่ายคอสต์แล้วต้องเหลือ Core วางให้ถึง Lv1 ไม่งั้นไม่ถาม (จ่ายไปเปล่า ๆ แล้วอัญเชิญไม่ได้) · รวมร่าง = ไม่ต้องวางคอร์
      if (usableCores(ctx, me).length < step.cost + (step.braveOnto ? 0 : summonMinCores(s, db, step.cardId))) return;
      const name = db.get(s.cards[step.cardId]!.cardNo).name;
      ask(ctx, item, { kind: 'payCost', prompt: `จ่ายคอสต์ ${step.cost} เพื่ออัญเชิญ ${name}?`, cost: step.cost, step });
      return;
    }

    case 'destroyCard':
      // only = เจ้าของเลือกเอฟเฟกต์แทนที่แล้ว (มีหลายอัน): ทำลายโดยใช้อันนั้น · ไม่มี = ทำลายจริง (ไม่ใช้เอฟเฟกต์แทนที่)
      if (onField(ctx, step.cardId))
        destroyCard(ctx, step.cardId, step.by, { ...(step.bySource ? { bySource: step.bySource } : {}), effect: step.effect ?? true, ...(step.only ? { only: step.only } : { noReplace: true }) });
      return;

    case 'destroyedButStays': {
      // เอฟเฟกต์ "สามารถ…เพื่อคงอยู่" แยกจากเอฟเฟกต์ "เมื่อถูกทำลาย" อื่น: เจ้าของเทิร์นเรียง (ดู stayDestroyed)
      const owner = s.cards[step.cardId]!.owner;
      stayDestroyed(ctx, step.cardId, step.by, step.bySource, step.state ?? 'exhausted', owner === s.turnPlayer);
      return;
    }

    case 'exhaustCard':
      if (onField(ctx, step.cardId)) {
        s.cards[step.cardId]!.state = 'exhausted';
        emit(ctx, { type: 'exhausted', cardId: step.cardId });
      }
      return;

    // ---------------- BS05
    case 'ifReturned':
      if (item.returned && s.cards[item.returned] && matchesFilter(s, db, item.returned, step.filter)) item.steps.unshift(...step.steps);
      return;

    case 'disableChosenOpponent': {
      if (!holds(step.if)) return;
      const n = step.countPerAllyFamily
        ? s.players[me].field.filter((id) => spiritLike(id) && db.get(s.cards[id]!.cardNo).family.includes(step.countPerAllyFamily!)).length
        : (step.count ?? 1);
      if (n <= 0) return;
      if (!step.countPerAllyFamily && disperse(n, step)) return;
      const candidates = s.players[opp].field.filter((id) => matchesFilter(s, db, id, step.filter) && hits(id) && !turnLocked(s, id));
      if (candidates.length === 0) return;
      ask(ctx, item, {
        kind: 'card',
        prompt: `เลือกสปิริตของคู่แข่งที่จะโจมตี/ป้องกันไม่ได้ในเทิร์นนี้ (อีก ${n} ตัว)`,
        candidates,
        step: { ...step, count: n, countPerAllyFamily: undefined, if: undefined },
      });
      return;
    }

    case 'summonCardFree': {
      const id = step.which === 'self' ? item.sourceId : item.subjectId;
      if (!id || !s.cards[id] || s.cards[id]!.owner !== me) return;
      const p = s.players[me];
      if (!inMyTrash(s, me, id) && !p.hand.includes(id)) return;
      if (inMyTrash(s, me, id) && !inTrashOk(id)) return;
      if (step.filter && !matchesFilter(s, db, id, step.filter)) return;
      item.steps.unshift({ do: 'placeCores', cardId: id, ...(step.noTriggers ? { noTriggers: true as const } : {}) }, ...(step.then ? [{ do: 'ifOnField' as const, cardId: id, steps: step.then }] : []));
      return;
    }

    case 'discardUpTo': {
      const done = item.discardedCount ?? 0;
      if (done >= step.max) return;
      const hand = handCards(s, me).filter((id) => !step.filter || matchesFilter(s, db, id, step.filter));
      if (hand.length === 0) return;
      ask(ctx, item, {
        kind: 'card',
        prompt: `เลือกการ์ดในมือที่จะทิ้ง (ทิ้งแล้ว ${done}/${step.max} ใบ) หรือหยุด`,
        candidates: hand,
        optional: true,
        skipLabel: done > 0 ? 'พอแล้ว' : 'ไม่ทิ้ง',
        step,
      });
      return;
    }

    case 'removeCoresPerDiscarded': {
      const n = item.discardedCount ?? 0;
      if (n > 0) item.steps.unshift({ do: 'removeOpponentCores', count: n, to: step.to, ...(step.oneTarget ? { oneTarget: true as const } : {}) });
      return;
    }

    case 'summonFromTrashBudget': {
      if (step.budget <= 0) return;
      // กี่ใบก็ได้ คอสต์รวมไม่เกิน budget: เลือกทีเดียว ลงสนามพร้อมกัน (แบบคุวากะสเลเยอร์ · เจ้าของโปรเจกต์กำหนด)
      const candidates = myTrash(s, me).filter(
        (id) => matchesFilter(s, db, id, step.filter) && inTrashOk(id) && freeSummonOk(id) && baseCost(s, db, id) <= step.budget,
      );
      if (candidates.length === 0) return;
      let left = step.budget;
      let max = 0;
      for (const c of candidates.map((id) => baseCost(s, db, id)).sort((a, b) => a - b)) if (c <= left) (left -= c), max++;
      ask(ctx, item, { kind: 'multiSummon', prompt: `อัญเชิญไม่จ่ายคอสต์จากแทรช คอสต์รวมไม่เกิน ${step.budget}`, revealed: candidates, candidates, max, costBudget: step.budget, zoneCost: true, step });
      return;
    }

    case 'battleExhaustedBlock':
      if (s.battle) s.battle.exhaustedBlock = true;
      return;

    case 'battleAllowExhaustedBlock':
      if (s.battle) s.battle.exhaustedMayBlock = true;
      return;

    case 'endAttackStepIfAfterBattle':
      if (s.battle) s.battle.endAttackStepIf = { player: me, sourceId: self, cond: step.if };
      return;

    case 'showSubjectFromTrash': {
      const id = item.subjectId;
      // เมจิคที่ใช้แล้ว "ไม่ลงแทรช แต่ไปนอกมือ" (Q&A ทางการ Q5428) = ผลที่ล็อกการ์ดในแทรช (ป่าหินหน้ายักษ์) ห้ามไม่ได้
      if (!id || !inMyTrash(s, me, id)) return;
      takeFromTrash(ctx, id);
      // 2VS2: เมจิคของเพื่อนร่วมทีม = วางแสดงนอกมือของเพื่อน (เจ้าของการ์ด) · เดิมใส่มือเราก่อน แล้ว event cardToHand
      // เห็นว่าการ์ดไม่อยู่ในมือเจ้าของ จึงลบออกจาก shownCards → การ์ดกลายเป็นการ์ดในมือเพื่อนธรรมดา
      ownerZones(s, id).hand.push(id);
      s.shownCards = [...(s.shownCards ?? []), id];
      emit(ctx, { type: 'cardToHand', player: s.cards[id]!.owner, cardId: id, from: 'trash' });
      emit(ctx, { type: 'cardShown', player: s.cards[id]!.owner, cardId: id });
      return;
    }

    case 'setBurstFromShown': {
      if (burstReplaceLocked(s, db, me)) return;
      const shown = s.shownCards ?? [];
      const candidates = s.players[me].hand.filter((id) => shown.includes(id) && db.get(s.cards[id]!.cardNo).burst);
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกการ์ดที่วางแสดงนอกมือที่มีเอฟเฟกต์ Burst ไปเซ็ท (ไม่เลือกก็ได้)', candidates, optional: true, step });
      return;
    }

    case 'returnAllChosenColor': {
      if (!holds(step.if)) return;
      const pool = myTrash(s, me).filter((id) => matchesFilter(s, db, id, step.filter) && inTrashOk(id));
      const colors = [...new Set(pool.flatMap((id) => db.get(s.cards[id]!.cardNo).colors))];
      if (colors.length === 0) return;
      const label: Record<string, string> = { red: 'แดง', purple: 'ม่วง', green: 'เขียว', white: 'ขาว', yellow: 'เหลือง', blue: 'ฟ้า' };
      item.steps.unshift({
        do: 'chooseOne',
        options: colors.map((c) => ({
          label: `สี${label[c] ?? c} (${pool.filter((id) => db.get(s.cards[id]!.cardNo).colors.includes(c)).length} ใบ)`,
          steps: [{ do: 'returnAllFromTrash', filter: { ...step.filter, color: c } } as Step],
        })),
      });
      return;
    }

    case 'returnAllFromTrash': {
      const p = s.players[me];
      const ids = myTrash(s, me).filter((id) => matchesFilter(s, db, id, step.filter) && inTrashOk(id));
      if (ids.length === 0) return;
      for (const id of ids) {
        takeFromTrash(ctx, id);
        p.hand.push(id);
        emit(ctx, { type: 'cardToHand', player: me, cardId: id, from: 'trash' });
      }
      item.returnedCount = (item.returnedCount ?? 0) + ids.length;
      return;
    }

    case 'unblockableByCoresAtMostSelf':
      if (s.battle?.attackerId === self && onField(ctx, self)) {
        const prev = s.battle.blockFilter ?? {};
        s.battle.blockFilter = { ...prev, coresAboveOf: self };
      }
      return;
    case 'ownReserveTrashToVoid': {
      const p = s.players[me];
      const pick = [...p.reserve.filter((c) => !s.cores[c]!.isSoul), ...p.reserve.filter((c) => s.cores[c]!.isSoul), ...p.trashCores].slice(0, step.count);
      if (pick.length < step.count) return;
      p.reserve = p.reserve.filter((c) => !pick.includes(c));
      p.trashCores = p.trashCores.filter((c) => !pick.includes(c));
      for (const c of pick) delete s.cores[c];
      emit(ctx, { type: 'coresMoved', player: me, count: pick.length });
      return;
    }
    case 'unblockableByCostAtMostSelf':
      if (s.battle?.attackerId === self && onField(ctx, self)) {
        const prev = s.battle.blockFilter ?? {};
        // สปิริตคอสต์ไม่เกินสปิริตนี้ป้องกันไม่ได้ (อัลติเมทยังป้องกันได้) · เทียบคอสต์ตอนประกาศป้องกัน
        // (Catalyze เรียกเบรฟมารวมร่างหลังเอฟเฟกต์นี้ = คอสต์รวมเบรฟ · ผู้เล่นรายงาน 86.6.1)
        s.battle.blockFilter = { anyOf: [{ ...prev, types: ['ultimate'] }, { ...prev, costAboveOf: self }] };
      }
      return;

    case 'blockTax': {
      // BS25 ซันเดะ-มิลเลียน หลายใบทำงานในการโจมตีเดียว = ต้องทำลายรวมร่างตามจำนวนครั้ง (นับซ้อน · เจ้าของโปรเจกต์กำหนด: Q&A ทางการไม่ได้ระบุ)
      const prevBraved = s.battle?.blockTax && !s.battle.blockTax.paid ? (s.battle.blockTax.destroyBraved ?? 0) : 0;
      const bravedSrc = s.battle?.blockTax?.destroyBravedSrc ?? item.sourceId;
      if (s.battle) s.battle.blockTax = { reserveToTrash: step.reserveToTrash, ...(step.destroyBraved || step.destroyOwn ? { destroyBraved: prevBraved + 1, destroyBravedSrc: bravedSrc } : {}), ...(step.destroyOwn ? { destroyAny: true as const } : {}), ...(step.discard ? { discard: step.discard } : {}), ...(step.fieldToTrash ? { fieldToTrash: step.fieldToTrash } : {}), ...(step.spiritCoresToTrash ? { spiritCoresToTrash: step.spiritCoresToTrash } : {}), ...(step.spiritAllCores ? { spiritAllCores: true as const } : {}), ...(step.spiritCoresToTrash || step.spiritAllCores ? { spiritTaxSrc: item.sourceId } : {}), ...(step.discardFilter ? { discardFilter: step.discardFilter } : {}), ...(step.lifeToReserve ? { lifeToReserve: step.lifeToReserve } : {}), ...(step.lifeToVoid ? { lifeToVoid: true as const } : {}), ...(step.noBurst ? { noBurst: true as const } : {}), ...(step.ultimatesOnly ? { ultimatesOnly: true as const } : {}), ...(step.exhaustOwn ? { exhaustOwn: step.exhaustOwn, exhaustOwnSrc: item.sourceId } : {}) };
      return;
    }

    case 'destroySourceBrave': {
      const brave = item.sourceId;
      const host = braveHostOf(s, brave);
      if (!host || db.get(s.cards[brave]!.cardNo).type !== 'brave') return;
      removeFrom(s.cards[host]!.braves, brave);
      s.players[me].trashCards.push(brave);
      emit(ctx, { type: 'destroyed', cardId: brave, bySource: brave });
      if (step.then) item.steps.unshift(...step.then);
      return;
    }

    case 'ifFirstZeroBp':
      if (item.firstZeroBp) item.steps.unshift(...step.steps);
      return;

    case 'reserveToLife': {
      const p = s.players[step.opponent ? opp : me];
      // กติกา 07 ข้อ 5: โซลคอร์จะไม่ถูกนำไปวางที่ไลฟ์
      const normals = p.reserve.filter((c) => !s.cores[c]!.isSoul);
      const n = Math.min(step.count, normals.length);
      if (n <= 0) return;
      const pick = normals.slice(0, n);
      for (const id of pick) removeFrom(p.reserve, id);
      p.life.push(...pick);
      emit(ctx, { type: 'lifeGained', player: step.opponent ? opp : me, amount: n });
      return;
    }

    case 'exhaustOwnForBp': {
      const candidates = s.players[me].field.filter((id) => id !== self && spiritLike(id) && s.cards[id]!.state === 'refresh' && matchesFilter(s, db, id, step.filter));
      if (candidates.length === 0 || !onField(ctx, self)) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริตของเราที่จะเสื่อมสภาพ: สปิริตนี้ BP+ เท่า BP ของตัวนั้น', candidates, step });
      return;
    }

    case 'returnOwnForBurst': {
      const burstId = s.players[me].burst;
      if (!burstId) return;
      const bd = db.get(s.cards[burstId]!.cardNo);
      const candidates = s.players[me].field.filter((id) => spiritLike(id) && fieldCost(s, db, id) >= bd.cost && cardColors(s, db, id).some((c) => bd.colors.includes(c)));
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริตของเราที่จะนำกลับไปไว้ใต้สุดเด็ค: สั่งใช้เบิร์สของเรา', candidates, step });
      return;
    }

    case 'battleColorless':
      if (s.battle && s.battle.attackerId === (step.subject ? item.subjectId : self)) s.battle.colorless = true;
      return;

    case 'moveOpponentCore': {
      const pool = s.players[opp].field.filter((id) => spiritLike(id) && hits(id));
      if (!step.fromId) {
        const from = pool.filter((id) => s.cards[id]!.cores.length > 0 && oppCoreFree(id) && pool.some((o) => o !== id));
        if (from.length === 0) return;
        ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริตของคู่แข่งที่จะนำคอร์ออก 1 เม็ด', candidates: from, step });
        return;
      }
      const to = pool.filter((id) => id !== step.fromId);
      if (to.length === 0 || !onField(ctx, step.fromId)) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริตตัวอื่นของคู่แข่งที่จะวางคอร์นั้น', candidates: to, step });
      return;
    }

    case 'negateOpponentsThisTurn':
      if (step.battle && !s.battle) return;
      s.effectsLost = [...(s.effectsLost ?? []).filter((e) => e.turn === s.turn), { player: opp, turn: s.turn, ...(step.battle ? { battleOf: s.battle!.attackerId } : {}) }];
      emit(ctx, { type: 'effectsLostAll', player: opp, bySource: item.sourceId });
      return;

    case 'soulToAlly': {
      const from = step.from === 'self' ? self : item.sourceId;
      const card = s.cards[from]!;
      if (!onField(ctx, from) || !card.cores.some((c) => s.cores[c]!.isSoul) || coreLocked(from)) return;
      // ลองเคพ: ฟื้นสภาพสปิริตที่รับ = เลือกได้เฉพาะตัวที่เสื่อมสภาพ
      const candidates = s.players[me].field.filter((id) => id !== from && spiritLike(id) && (!step.refresh || s.cards[id]!.state === 'exhausted'));
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริตของเราที่จะวาง Soul Core', candidates, step });
      return;
    }

    case 'ifDepleted':
      if (item.depleted) item.steps.unshift(...step.steps);
      return;

    // ---------------- BS06
    case 'returnOwnToHand': {
      const candidates = s.players[me].field.filter(
        (id) => (!step.other || id !== self) && (step.filter.types ? true : spiritLike(id)) && matchesFilter(s, db, id, step.filter),
      );
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกการ์ดของเราที่จะนำกลับขึ้นมือ', candidates, step });
      return;
    }

    case 'moveAllySoul': {
      const soulOn = (id: string) => s.cards[id]!.cores.some((c) => s.cores[c]!.isSoul);
      const allies = s.players[me].field.filter(spiritLike);
      // BSC22 กีก้า: วางบนเน็กซัสของเราได้ด้วย
      const nexuses = step.toNexus ? s.players[me].field.filter((id) => db.get(s.cards[id]!.cardNo).type === 'nexus') : [];
      const dests = [...allies, ...nexuses];
      const reserveSoul = step.withReserve ? s.players[me].reserve.find((c) => s.cores[c]!.isSoul) : undefined;
      if (!step.fromId) {
        const candidates = allies.filter((id) => soulOn(id) && coreFree(id) && (!step.filter || matchesFilter(s, db, id, step.filter)));
        // BSC22 กีก้า: โซลคอร์อยู่ในรีเสิร์ฟ = ถามก่อนว่าย้ายจากรีเสิร์ฟหรือจากสปิริต
        if (reserveSoul && !step.asked && dests.length > 0) {
          item.steps.unshift({
            do: 'chooseOne',
            options: [
              { label: 'ย้าย Soul Core จากรีเสิร์ฟ', steps: [{ ...step, fromId: 'reserve' }] },
              ...(candidates.length > 0 && dests.length > 1 ? [{ label: 'ย้าย Soul Core จากสปิริตของเรา', steps: [{ ...step, asked: true as const }] }] : []),
              { label: 'ไม่ย้าย', steps: [] },
            ],
          });
          return;
        }
        if (candidates.length === 0 || dests.length < 2) return;
        ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริตของเราที่จะย้าย Soul Core ออก (ไม่ย้ายก็ได้)', candidates, optional: true, step });
        return;
      }
      const candidates = dests.filter((id) => id !== step.fromId);
      if (candidates.length === 0 || (step.fromId === 'reserve' ? !reserveSoul : !onField(ctx, step.fromId))) return;
      ask(ctx, item, { kind: 'card', prompt: `เลือก${step.toNexus ? 'เน็กซัสหรือ' : ''}สปิริตของเราที่จะวาง Soul Core`, candidates, step });
      return;
    }

    // ---------------- BS07
    case 'placeThisSong': {
      // เมจิคไทป์เพลงที่ใช้เสร็จ (กำลังจะลงแทรช) → วางบนฟิลด์แทน
      const id = item.sourceId;
      if (!item.trashWhenDone || inAnyZone(ctx, me, id)) return;
      item.trashWhenDone = false;
      const p = s.players[me];
      p.songs = [...(p.songs ?? []), id];
      emit(ctx, { type: 'songPlaced', player: me, cardId: id, from: 'used' });
      return;
    }

    case 'songFromHand': {
      const candidates = handCards(s, me).filter((id) => matchesFilter(s, db, id, { types: ['magic'], magicType: 'เพลง' }));
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกการ์ดเมจิคไทป์ [เพลง] ในมือที่จะวางบนฟิลด์', candidates, step });
      return;
    }

    case 'songToTrash': {
      const who = step.opponent ? opp : me;
      const list = s.players[who].songs ?? [];
      if (list.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: `เลือกการ์ดเมจิคไทป์ [เพลง] บนฟิลด์${step.opponent ? 'คู่แข่ง' : 'เรา'}ที่จะทิ้ง`, candidates: [...list], step });
      return;
    }

    case 'songToHand': {
      const p = s.players[me];
      const candidates = [
        ...(step.fieldOnly ? [] : myTrash(s, me).filter((id) => inTrashOk(id) && matchesFilter(s, db, id, { types: ['magic'], magicType: 'เพลง' }))),
        ...(p.songs ?? []),
      ];
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: step.fieldOnly ? 'เลือกการ์ดเมจิคไทป์ [เพลง] บนฟิลด์ที่จะนำขึ้นมือ' : 'เลือกการ์ดเมจิคไทป์ [เพลง] จากแทรชหรือบนฟิลด์ที่จะนำขึ้นมือ', candidates, step });
      return;
    }

    case 'myUnit': {
      const b = s.battle;
      // BSC04 ซายะ-ไชน์: My Unit ตอนป้องกันได้ด้วย (สปิริตนี้เป็นผู้ป้องกัน)
      if (!b || (b.attackerId !== self && !b.blockers.includes(self)) || !onField(ctx, self)) return;
      const picked = (step.picked ?? []).filter((id) => onField(ctx, id));
      if (picked.length >= step.count) {
        // วางชิดผู้โจมตี: ตัวแรกด้านขวา ตัวที่สองด้านซ้าย (ลำดับบนสนาม)
        const f = s.players[me].field;
        for (const id of picked) removeFrom(f, id);
        const at = f.indexOf(self);
        if (picked[0]) f.splice(at + 1, 0, picked[0]);
        if (picked[1]) f.splice(at, 0, picked[1]);
        b.unit = [...new Set([...(b.unit ?? []), ...picked])];
        emit(ctx, { type: 'myUnit', attackerId: self, cardIds: picked });
        // BSC04: "เมื่อนำ...มาวางชิดด้วย My Unit" / "เมื่อสปิริตนี้ถูกนำไปวางชิดด้วย My Unit" / "เมื่อสปิริตของเราใช้ My Unit" (ต่อจากเอฟเฟกต์นี้)
        queueRightAfterCurrent(ctx, () => {
          const batch = newBatch(ctx);
          for (const id of picked) queueTriggers(ctx, self, 'unitFormed', batch, { subject: id });
          for (const id of picked) queueTriggers(ctx, id, 'placedInUnit', batch, { subject: self });
          for (const id of [...s.players[me].field]) queueTriggers(ctx, id, 'allyUnitFormed', batch, { subject: self });
        });
        return;
      }
      const candidates = s.players[me].field.filter(
        // ตัวที่อยู่ใน unit ของการต่อสู้นี้แล้วเลือกซ้ำได้ (เจ้าของโปรเจกต์กำหนด: My Unit อีกครั้งใช้คู่เดิมได้)
        (id) => id !== self && !picked.includes(id) && spiritLike(id) && s.cards[id]!.state === 'refresh' && db.get(s.cards[id]!.cardNo).family.includes('ดีว่า'),
      );
      if (candidates.length < step.count - picked.length) return;
      ask(ctx, item, { kind: 'card', prompt: `My Unit: เลือกสปิริตเผ่า [ดีว่า] ที่ฟื้นสภาพมาวางชิด (${picked.length + 1}/${step.count})`, candidates, step: { ...step, picked } });
      return;
    }

    case 'destroySelf':
      if (onField(ctx, self)) destroyCard(ctx, self, me, { bySource: self, effect: true });
      return;

    case 'onStageLeave': {
      const id = step.cardId;
      if (!onField(ctx, id)) return;
      if (step.keyword && step.exhaust === undefined) {
        // รีเซ่-โครมเวล: เสื่อมสภาพแทนการกลับใต้สุดเด็ค
        const repl = onStageReplaceSource(ctx, me);
        if (repl) {
          ask(ctx, item, {
            kind: 'option',
            prompt: `On Stage: ${db.get(s.cards[id]!.cardNo).name} กลับไปใต้สุดเด็ค หรือเสื่อมสภาพ${db.get(s.cards[repl.cardId]!.cardNo).type === 'nexus' ? db.get(s.cards[repl.cardId]!.cardNo).name : 'สปิริตนั้น'}แทน`,
            options: ['กลับไปใต้สุดเด็ค', 'เสื่อมสภาพแทน (ถือว่ากลับใต้สุดเด็คแล้ว)'],
            step: {
              do: 'chooseOne',
              options: [
                { label: 'กลับไปใต้สุดเด็ค', steps: [{ ...step, exhaust: false }] },
                { label: 'เสื่อมสภาพแทน (ถือว่ากลับใต้สุดเด็คแล้ว)', steps: [{ ...step, exhaust: true }] },
              ],
            },
          });
          return;
        }
      }
      if (step.exhaust) {
        const repl = onStageReplaceSource(ctx, me);
        emitStatic(ctx, repl);
        const replAb = repl ? db.get(s.cards[repl.cardId]!.cardNo).abilities.find((a) => a.kind === 'onStageReplace' && a.source === repl.source) : undefined;
        if (repl && replAb?.kind === 'onStageReplace' && replAb.exhaustSelf) {
          // แบ็คสเตจ: เน็กซัสเสื่อมสภาพ สปิริตอยู่ต่อสภาพเดิม (ถือว่ากลับใต้สุดเด็คแล้ว)
          s.cards[repl.cardId]!.state = 'exhausted';
          emit(ctx, { type: 'exhausted', cardId: repl.cardId });
          emit(ctx, { type: 'onStage', player: me, cardId: id, exhaustedInstead: true });
          queueExhaustTriggers(ctx, repl.cardId);
          return;
        }
        s.cards[id]!.state = 'exhausted';
        emit(ctx, { type: 'onStage', player: me, cardId: id, exhaustedInstead: true });
        queueExhaustTriggers(ctx, id);
        return;
      }
      emit(ctx, { type: 'onStage', player: me, cardId: id });
      returnCard(ctx, id, 'deckBottom');
      return;
    }

    case 'onStageDone': {
      const batch = newBatch(ctx);
      queueTriggers(ctx, step.cardId, 'onStage', batch, { level: step.level, soulSnapshot: step.soul });
      const summoned = item.onStageSummonedId && onField(ctx, item.onStageSummonedId) ? item.onStageSummonedId : undefined;
      for (const id of [...s.players[me].field, ...teamHand(s, me)]) {
        if (id !== step.cardId) queueTriggers(ctx, id, 'allyOnStage', batch, { subject: step.cardId, subjectSoul: step.soul, ...(summoned ? { onStageSummoned: summoned } : {}) });
      }
      return;
    }

    case 'ifOnField':
      if (onField(ctx, step.cardId)) item.steps.unshift(...step.steps);
      return;

    // ---------------- BS26
    case 'ifSummoned':
      if (onField(ctx, step.cardId) || PLAYERS.some((p) => s.players[p].field.some((id) => s.cards[id]!.braves.includes(step.cardId)))) {
        // BS30 อเมทิสต์-ดราก้อน-โซนิค: "เมื่ออัญเชิญ…ด้วยเอฟเฟกต์นี้" = เงื่อนไข chosenIs ของการ์ดที่อัญเชิญ
        item.chosenId = step.cardId;
        item.steps.unshift(...step.steps);
      }
      return;

    case 'bpDestroyBoostBattle':
      if (s.battle && onField(ctx, self)) {
        const c = s.cards[self]!;
        c.battleBpDestroy = { amount: (c.battleBpDestroy?.amount ?? 0) + step.amount, source: item.source ?? 0 };
      }
      return;

    case 'summonBoltNoDestroy': {
      // หา step อัญเชิญของ Summon Bolt ในความสามารถของผู้รวมร่าง (ตัวเลือกแรกที่มี summonBolt)
      if (!onField(ctx, self)) return;
      const found: Step[] = [];
      const walk = (x: unknown): void => {
        if (found.length > 0 || !x || typeof x !== 'object') return;
        if (Array.isArray(x)) {
          for (const y of x) walk(y);
          return;
        }
        const o = x as Record<string, unknown>;
        if (o.do === 'chooseOne' && Array.isArray(o.options)) {
          for (const opt of o.options as { steps: Step[] }[]) {
            const sums = opt.steps.filter((st) => st.do === 'summonFromHandFree' && st.summonBolt);
            if (sums.length > 0 && opt.steps.some((st) => st.do === 'destroySelf')) {
              found.push(...sums);
              return;
            }
          }
        }
        for (const v of Object.values(o)) walk(v);
      };
      walk(db.get(s.cards[self]!.cardNo).abilities);
      if (found.length === 0) return;
      item.steps.unshift({ do: 'chooseOne', options: [{ label: 'Summon Bolt (ไม่ทำลายสปิริตนี้): อัญเชิญจากมือไม่จ่ายคอสต์', steps: found }, { label: 'ไม่ใช้', steps: [] }] });
      return;
    }

    case 'opponentHandColorBanMilled': {
      const colors = [...new Set((item.milled ?? []).flatMap((id) => db.get(s.cards[id]!.cardNo).colors))];
      if (colors.length === 0) return;
      s.handColorBans = [...(s.handColorBans ?? []).filter((b) => b.turn === s.turn), { player: opp, turn: s.turn, colors }];
      return;
    }

    case 'destroyBattlingUltByHitCost': {
      // เอฟเฟกต์ U Trigger ที่รอผลฮิต (Trigger Counter แทรกหน้า): คอสต์ของการ์ดที่ฮิต
      const target = s.queue.find((q) => q !== item && q.steps[0]?.do === 'uTriggerHitGate');
      if (!target || target.uTriggerCost === undefined || !s.battle) return;
      item.steps.unshift({ do: 'destroyChosenOpponent', filter: { types: ['ultimate'], inBattle: true, maxCost: target.uTriggerCost + step.plus } });
      return;
    }

    case 'opponentDestroysOwnLowest': {
      const pool = s.players[opp].field.filter((id) => spiritLike(id) && matchesFilter(s, db, id, step.filter) && hits(id));
      if (pool.length === 0) return;
      const min = Math.min(...pool.map((id) => fieldCost(s, db, id)));
      const candidates = pool.filter((id) => fieldCost(s, db, id) === min);
      ask(ctx, item, { kind: 'card', prompt: 'เลือกการ์ดของตัวเองที่คอสต์ต่ำที่สุด 1 ใบที่จะถูกทำลาย', candidates, step: { do: 'opponentDestroysOwn', filter: step.filter } }, opp);
      return;
    }

    case 'treatAsUnblocked':
      // BS26 เคทอส: ผู้ป้องกันออกจากการต่อสู้ (ไม่เทียบ BP) = ถือว่าไม่ถูกป้องกัน
      if (s.battle && s.battle.attackerId === self && s.battle.blockers.length > 0) {
        s.battle.blockers = [];
      }
      return;

    case 'battleBpSubstitute': {
      if (!s.battle) return;
      const mineIn = [s.battle.attackerId, ...s.battle.blockers].some((x) => s.cards[x]?.owner === me);
      const candidates = s.players[me].field.filter((id) => db.get(s.cards[id]!.cardNo).type === 'ultimate');
      if (!mineIn || candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกอัลติเมทของเราที่จะใช้เทียบ BP แทน', candidates, step });
      return;
    }

    case 'ownSpiritCoreToTrash': {
      const n = step.all ? 1 : (step.n ?? 1);
      const candidates = s.players[me].field.filter((id) => spiritLike(id) && s.cards[id]!.cores.length >= n && coreFree(id) && (!step.onlyIds || step.onlyIds.includes(id)));
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: step.all ? 'เลือกสปิริตของเรา 1 ตัวที่จะส่งคอร์ทั้งหมดไปแทรช' : `เลือกสปิริตของเราที่จะส่งคอร์ ${n} เม็ดไปแทรช`, candidates, step });
      return;
    }

    case 'uTriggerHitGate':
      // Trigger Counter ทำให้การ์ดที่ U Trigger ฮิตสูญเสียเอฟเฟกต์ (BS29 แอบโซลูทซีโร่: "ก่อนเอฟเฟกต์ฮิตทำงาน") = ผลฮิตไม่เกิด (รายงานผู้เล่น)
      if (effectsNegated(s, db, self) || (item.sourceId !== self && effectsNegated(s, db, item.sourceId))) return;
      // กติกา 05 ข้อ 3: Trigger Counter ทำให้อัลติเมทออกจากสนาม (ทำลาย / นำกลับ) = ผลฮิตไม่เกิด (ผู้เล่นแจ้ง: แคนนอนบอลทำลายเบลเซบีทแล้วยังอัญเชิญ + Critical Hit)
      if (step.fieldBound && !onField(ctx, self)) return;
      // Q&A ทางการ Q20390 / Q25306 (ฟลายบีท / คอร์เดรน): Trigger Counter ลดเลเวลจนไม่ตรงเลเวลของ U Trigger = ผลฮิตไม่เกิด
      if (step.fieldBound && item.sourceId === self && item.source !== undefined) {
        const ab = db.get(s.cards[self]!.cardNo).abilities.find((x) => x.kind === 'trigger' && x.source === item.source && x.steps.some((st) => st.do === 'uTrigger'));
        if (ab?.kind === 'trigger' && !ab.levels.includes(cardLevel(s, db, self))) return;
      }
      if (!step.guarded) {
        if (step.mirrored) {
          item.mirrored = true;
          item.steps.unshift(...step.steps, { do: 'mirrorEnd' });
        } else item.steps.unshift(...step.steps);
        return;
      }
      // Trigger Counter ทำให้เป็น Guard: ไม่ทำผลฮิต · "เมื่อ U Trigger ของเราถูก Guard"
      {
        const gb = newBatch(ctx);
        for (const id of [...s.players[me].field, ...teamHand(s, me)]) queueTriggers(ctx, id, 'uTriggerGuarded', gb, { subject: self });
      }
      return;

    case 'askDepletionSave': {
      const card = s.cards[step.cardId];
      const owner = card?.owner;
      if (!card || !owner || !s.players[owner].field.includes(step.cardId)) {
        s.depletionHold = (s.depletionHold ?? []).filter((x) => x !== step.cardId);
        return;
      }
      const name = db.get(card.cardNo).name;
      const opts = [
        step.discardVoid
          ? { label: `ทิ้งการ์ดในมือ 1 ใบ: นำคอร์วอยด์ 1 เม็ดมาวางบน ${name} อยู่ต่อแบบเสื่อมสภาพ`, steps: [{ do: 'depletionDiscardSave' as const, cardId: step.cardId, srcId: step.srcId, source: step.source }] }
          : { label: `นำคอร์ไลฟ์ 1 เม็ดมาวางบน ${name}: อยู่ต่อแบบฟื้นสภาพ`, steps: [{ do: 'depletionLifeSave' as const, cardId: step.cardId, srcId: step.srcId, source: step.source }] },
        { label: `ไม่ใช้ (${name} สูญสลาย)`, steps: [{ do: 'depleteHeld' as const, cardId: step.cardId, level: step.level, hadSoul: step.hadSoul }] },
      ];
      ask(ctx, item, { kind: 'option', prompt: `${name} กำลังจะสูญสลาย`, options: opts.map((o) => o.label), step: { do: 'chooseOne', options: opts } }, owner);
      return;
    }

    case 'depletionLifeSave': {
      s.depletionHold = (s.depletionHold ?? []).filter((x) => x !== step.cardId);
      const card = s.cards[step.cardId];
      if (!card) return;
      const pz = s.players[card.owner];
      if (!pz.field.includes(step.cardId) || pz.life.length === 0) return;
      emitStatic(ctx, { cardId: step.srcId, source: step.source });
      card.cores.push(pz.life.pop()!);
      emit(ctx, { type: 'lifeLost', player: card.owner, amount: 1 });
      card.state = 'refresh';
      emit(ctx, { type: 'cardRefreshed', cardId: step.cardId });
      if (pz.life.length === 0) lifeZeroLose(ctx, card.owner, opponentOf(card.owner));
      return;
    }

    case 'depletionDiscardSave': {
      const card = s.cards[step.cardId];
      const owner = card?.owner;
      const hand = owner ? handCards(s, owner) : [];
      if (!card || !owner || !s.players[owner].field.includes(step.cardId) || hand.length === 0) {
        s.depletionHold = (s.depletionHold ?? []).filter((x) => x !== step.cardId);
        return;
      }
      ask(ctx, item, { kind: 'card', prompt: 'เลือกการ์ดในมือที่จะทิ้ง', candidates: hand, step }, owner);
      return;
    }

    case 'depleteHeld': {
      s.depletionHold = (s.depletionHold ?? []).filter((x) => x !== step.cardId);
      const card = s.cards[step.cardId];
      if (!card || !s.players[card.owner].field.includes(step.cardId)) return;
      const def = db.get(card.cardNo);
      if (depletesAt(ctx, step.cardId, def, card.cores.length)) depleteByOpponent(ctx, item, step.cardId, step.level, step.hadSoul, true);
      return;
    }

    case 'mirrorEnd':
      delete item.mirrored;
      return;

    case 'mirrorUTriggerHit': {
      const target = s.queue.find((q) => q !== item && q.steps[0]?.do === 'uTriggerHitGate');
      const gate = target?.steps[0];
      if (!target || gate?.do !== 'uTriggerHitGate') return;
      // เฉพาะอัลติเมทของคู่แข่งที่กำลังต่อสู้
      if (!s.battle || ![s.battle.attackerId, ...s.battle.blockers].includes(target.sourceId)) return;
      target.steps[0] = { ...gate, mirrored: true };
      return;
    }

    case 'ifUTriggerCard': {
      // BS28 สวอลโลว์เทล: การ์ดที่ U Trigger ที่รอผลฮิตอยู่วางที่แทรช (ถูก Trigger Counter แทรกหน้า)
      const target = s.queue.find((q) => q !== item && q.steps[0]?.do === 'uTriggerHitGate');
      if (!target?.uTriggerCardId) return;
      // ฮิตหลายใบ (Double / Triple): ผู้ใช้ Trigger Counter เลือก 1 ใบที่ฮิตมาอ้างอิง (Q875) → ใบที่เข้าเงื่อนไข
      const hitIds = target.uTriggerHitIds && target.uTriggerHitIds.length > 0 ? target.uTriggerHitIds : [target.uTriggerCardId];
      const pick = hitIds.find((id) => s.cards[id] && matchesFilter(s, db, id, step.filter));
      if (!pick) return;
      target.uTriggerCardId = pick;
      item.steps.unshift(...step.steps);
      return;
    }

    case 'markOncePerGame':
      s.usedOncePerGame = [...(s.usedOncePerGame ?? []), `${me}:${step.key}`];
      return;

    case 'guardUTriggerIf': {
      // เอฟเฟกต์ U Trigger ที่รอผลฮิตอยู่ (ถูก Trigger Counter แทรกหน้า)
      const target = s.queue.find((q) => q !== item && q.steps[0]?.do === 'uTriggerHitGate');
      const gate = target?.steps[0];
      if (!target || gate?.do !== 'uTriggerHitGate' || !target.uTriggerCardId) return;
      // Double / Triple U Trigger ฮิตหลายใบ: ผู้ใช้ Trigger Counter เลือก 1 ใบที่ฮิตมาอ้างอิง (Q&A ทางการ Q875 · ใบที่ไม่ฮิตเลือกไม่ได้ Q876)
      // → เลือกใบที่เข้าเงื่อนไขให้เอง · Guard = U Trigger นั้น "ทั้งหมด" ถูก Guard: ผลฮิตและ Double Hit ไม่เกิดทั้งคู่ (Q877)
      // (ผู้เล่นรายงาน 86.7.6: มุเก็นดราก้อน + แมดโอเปอเรชัน · เดิมดูแค่ใบแรกที่ฮิต ใบแรกไม่ใช่สีฟ้า = ไม่ Guard)
      const hitIds = target.uTriggerHitIds && target.uTriggerHitIds.length > 0 ? target.uTriggerHitIds : [target.uTriggerCardId];
      const pick = hitIds.find((id) => s.cards[id] && matchesFilter(s, db, id, step.filter));
      if (!pick) return;
      target.uTriggerCardId = pick;
      target.steps[0] = { ...gate, guarded: true };
      for (const id of hitIds) emit(ctx, { type: 'uTrigger', cardId: target.sourceId, revealedId: id, cost: id === pick && target.uTriggerCost !== undefined ? target.uTriggerCost : db.get(s.cards[id]!.cardNo).cost, hit: false });
      // BS30 เคนทอรอส-โกเลม: ทิ้งเด็คคู่แข่ง (เจ้าของอัลติเมท) เท่าคอสต์ของอัลติเมทที่ใช้ U Trigger
      if (step.millPerUltCost && s.cards[target.sourceId]) item.steps.unshift({ do: 'mill', count: fieldCost(s, db, target.sourceId) });
      if (step.then) item.steps.unshift(...step.then);
      return;
    }

    case 'uTriggerHitToHand': {
      // การ์ดที่ U Trigger ของคู่แข่ง (ที่รอผลฮิต) วางที่แทรชของเรา
      const target = s.queue.find((q) => q !== item && q.steps[0]?.do === 'uTriggerHitGate');
      const id = target?.uTriggerCardId;
      if (!id || !s.cards[id]) return;
      const owner = s.cards[id]!.owner;
      if (owner !== me || !inMyTrash(s, me, id)) return;
      takeFromTrash(ctx, id);
      s.players[me].hand.push(id);
      emit(ctx, { type: 'cardToHand', player: me, cardId: id, from: 'trash' });
      return;
    }

    case 'lockRefreshOpponent': {
      const candidates = s.players[opp].field.filter((id) => matchesFilter(s, db, id, step.filter) && hits(id) && !(s.refreshLocksUntilAttack ?? []).some((l) => l.cardId === id));
      if (candidates.length === 0) return;
      if (candidates.length === 1) {
        s.refreshLocksUntilAttack = [...(s.refreshLocksUntilAttack ?? []), { cardId: candidates[0]!, by: item.sourceId, source: item.source ?? 0 }];
        return;
      }
      ask(ctx, item, { kind: 'card', prompt: 'เลือกการ์ดของคู่แข่งที่จะฟื้นสภาพไม่ได้', candidates, step });
      return;
    }

    case 'exhaustUltimateBattle':
      if (s.battle && onField(ctx, self)) s.cards[self]!.battleExhaustUlt = true;
      return;

    case 'peekOpponentDeckTop': {
      const top = s.players[opp].deck[0];
      if (top) emit(ctx, { type: 'cardsRevealed', player: opp, cardIds: [top] });
      return;
    }

    case 'revealTopSummonBelowSubject': {
      const top = s.players[me].deck[0];
      const subj = item.subjectId ? s.cards[item.subjectId] : undefined;
      if (!top || !subj) return;
      emit(ctx, { type: 'cardsRevealed', player: me, cardIds: [top] });
      const def = db.get(s.cards[top]!.cardNo);
      const ok = (def.type === 'spirit' || def.type === 'brave') && def.cost < db.get(subj.cardNo).cost;
      if (!ok) {
        item.steps.unshift({ do: 'deckCardToTrash', cardId: top });
        return;
      }
      item.steps.unshift({
        do: 'chooseOne',
        options: [
          { label: `อัญเชิญ ${def.name} (จ่ายคอสต์)`, steps: [{ do: 'payForSummon', cardId: top, cost: payableCost(s, db, me, def) }, { do: 'deckCardToTrash', cardId: top }] },
          { label: `ไม่อัญเชิญ (${def.name} ลงแทรช)`, steps: [{ do: 'deckCardToTrash', cardId: top }] },
        ],
      });
      return;
    }

    case 'deckCardToTrash':
      if (s.players[me].deck.includes(step.cardId)) mill(ctx, me, [step.cardId]);
      return;

    case 'coresOffEveryOpponent': {
      const steps: Step[] = [];
      for (const id of s.players[opp].field) {
        const okType = (step.nexus && db.get(s.cards[id]!.cardNo).type === 'nexus') || (step.filter ? isSpiritCard(s, db, id) && matchesFilter(s, db, id, step.filter) : spiritLike(id));
        if (!okType || s.cards[id]!.cores.length === 0 || !hits(id)) continue;
        const n = step.downTo !== undefined ? s.cards[id]!.cores.length - step.downTo : (step.count ?? 1);
        if (n <= 0) continue;
        steps.push({ do: 'coresOff', cardId: id, n, to: step.to ?? 'reserve', byOpponent: true });
      }
      item.steps.unshift(...steps);
      return;
    }

    case 'opponentTrashCoreLock':
      if (!(s.trashCoreLocks ?? []).includes(opp)) s.trashCoreLocks = [...(s.trashCoreLocks ?? []), opp];
      return;

    case 'opponentBpZeroThisTurn':
      s.spiritsBpZero = [...(s.spiritsBpZero ?? []).filter((z) => z.turn === s.turn), { player: opp, turn: s.turn, sourceId: item.sourceId, source: item.source ?? 0 }];
      return;

    case 'subjectEntersExhausted': {
      const id = item.subjectId;
      if (!id || !onField(ctx, id)) return;
      s.cards[id]!.state = 'exhausted';
      return;
    }

    case 'refreshBattlingUltimateNoAttack': {
      const b = s.battle;
      if (!b) return;
      const mine = [b.attackerId, ...b.blockers].filter((id) => s.players[me].field.includes(id) && db.get(s.cards[id]!.cardNo).type === 'ultimate');
      const target = mine.find((id) => s.cards[id]!.state !== 'refresh') ?? mine[0];
      if (!target) return;
      if (s.cards[target]!.state !== 'refresh') refreshByEffect(ctx, target, item.sourceId);
      s.turnLocks = [...(s.turnLocks ?? []).filter((l) => l.turn === s.turn), { cardId: target, turn: s.turn, attackOnly: true }];
      return;
    }

    case 'ownBraveToHand': {
      const hosts = step.ofSelf ? s.players[me].field.filter((id) => id === self) : s.players[me].field;
      const candidates = hosts.flatMap((id) => s.cards[id]!.braves).filter((b) => matchesFilter(s, db, b, step.filter));
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกเบรฟที่รวมร่างอยู่ของเรา 1 ใบที่จะนำกลับขึ้นมือ', candidates, step });
      return;
    }

    case 'immuneAlliesThisTurn':
      s.turnImmuneAll = [...(s.turnImmuneAll ?? []).filter((t) => t.turn === s.turn), { player: me, turn: s.turn, fromTypes: step.fromTypes, ...(step.targets ? { targets: step.targets } : {}), ...(step.filter ? { filter: step.filter } : {}) }];
      return;

    case 'dodgeSet':
      s.dodged = [...(s.dodged ?? []), step.cardId];
      return;

    case 'bpDestroyUltimateBattle':
      if (s.battle && onField(ctx, self)) s.cards[self]!.battleBpDestroyUlt = true;
      return;

    case 'handCostLifeThisTurn':
      s.turnHandCostLife = [...(s.turnHandCostLife ?? []).filter((t) => t.turn === s.turn), { player: me, turn: s.turn, filter: step.filter }];
      return;

    // Trigger Counter
    case 'triggerCounterAsk': {
      const cards = triggerCounterCards(ctx, opp);
      if (cards.length === 0) return;
      const opts = [
        ...cards.map((id) => ({ label: `ใช้ Trigger Counter: ${db.get(s.cards[id]!.cardNo).name}`, steps: [{ do: 'triggerCounterUse' as const, cardId: id }] })),
        { label: 'ไม่ใช้ Trigger Counter', steps: [] as Step[] },
      ];
      ask(ctx, item, { kind: 'option', prompt: 'U Trigger ของคู่แข่งฮิต: ใช้ Trigger Counter ก่อนผลฮิตทำงาน?', options: opts.map((o) => o.label), step: { do: 'chooseOne', options: opts } }, opp);
      return;
    }

    case 'triggerCounterUse': {
      // ผู้ควบคุม = เจ้าของการ์ด (คู่แข่งของเอฟเฟกต์ U Trigger) · ทำก่อนผลฮิตที่เหลือของเอฟเฟกต์นี้
      const owner = s.cards[step.cardId]!.owner;
      if (!handCards(s, owner).includes(step.cardId)) return;
      const def = db.get(s.cards[step.cardId]!.cardNo);
      const ab = triggerCounterOf(ctx, step.cardId);
      if (!ab) return;
      const steps: Step[] =
        def.type === 'magic'
          ? [{ do: 'payToUseCounter' }]
          : [
              {
                do: 'payForSummon',
                cardId: step.cardId,
                // BS26 เมืองแห่งความโศก โทรเมอา: เบรฟจากมือด้วย Trigger Counter ไม่ต้องจ่ายคอสต์
                cost: def.type === 'brave' && staticSources(s, db, [owner], 'triggerCounterFree').length > 0 ? 0 : payableCost(s, db, owner, def),
              },
              { do: 'ifSummoned', cardId: step.cardId, steps: [...ab.steps] },
            ];
      s.queue.unshift({ controller: owner, sourceId: step.cardId, source: ab.source, steps, paidWithSoul: false, trashWhenDone: false });
      return;
    }

    case 'payToUseCounter': {
      const def = db.get(s.cards[item.sourceId]!.cardNo);
      if (!handCards(s, me).includes(item.sourceId)) return;
      // BS35 มาจิกโรป: ใช้ [Flash] จากมือ (ห้ามใช้เมจิค = ใช้ไม่ได้)
      if (step.magicFlash) {
        if (magicBanned(s, me, db, def)) return;
        const cost = payableCost(s, db, me, def);
        if (usableCores(ctx, me).length < cost) return;
        ask(ctx, item, { kind: 'payCost', prompt: `จ่ายคอสต์ ${cost} เพื่อใช้ [Flash] ของ ${def.name}?`, cost, step });
        return;
      }
      // BS26 เอคิดนา: ใช้ได้โดยไม่ต้องจ่ายคอสต์
      const freeSrc = staticSources(s, db, [me], 'triggerCounterMagicFree').find((src) => {
        const a = db.get(s.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'triggerCounterMagicFree' && x.source === src.source);
        return a?.kind === 'triggerCounterMagicFree' && conditionHolds(s, src.cardId, a.if, false, false, db);
      });
      if (freeSrc) {
        emitStatic(ctx, freeSrc);
        removeFrom(s.players[me].hand, item.sourceId);
        item.trashWhenDone = true;
        emit(ctx, { type: 'magicUsed', player: me, cardId: item.sourceId, paid: 0, timing: 'flash' });
        noteBattleMagic(s, item.sourceId, me);
        const ab = triggerCounterOf(ctx, item.sourceId);
        if (ab) item.steps.unshift(...ab.steps);
        emit(ctx, { type: 'effectResolving', player: me, cardId: item.sourceId, source: ab?.source ?? null });
        queueMagicUsedTriggers(ctx, me, item.sourceId, true);
        return;
      }
      const cost = payableCost(s, db, me, def);
      if (usableCores(ctx, me).length < cost) return;
      ask(ctx, item, { kind: 'payCost', prompt: `จ่ายคอสต์ ${cost} เพื่อใช้ Trigger Counter ของ ${def.name}?`, cost, step });
      return;
    }

    case 'requireSelfLevel': {
      const who = step.cardId ?? self;
      if (!onField(ctx, who) || !step.levels.includes(cardLevel(s, db, who))) item.steps = step.else ? [...step.else] : [];
      return;
    }

    case 'trashOwnBurst': {
      const p = s.players[me];
      const id = step.any ? p.burst : item.sourceId;
      if (!id || p.burst !== id) return;
      if (step.any && burstReplaceLocked(s, db, me)) return;
      p.burst = null;
      p.trashCards.push(id);
      emit(ctx, { type: 'burstDiscarded', player: me, cardId: id, byEffect: true });
      return;
    }

    case 'revealPickEach': {
      const p = s.players[me];
      if (!step.revealed) {
        const revealed = p.deck.slice(0, step.count);
        if (revealed.length === 0) return;
        emit(ctx, { type: 'cardsRevealed', player: me, cardIds: revealed });
        item.steps.unshift({ ...step, revealed, index: 0 });
        return;
      }
      const left = step.revealed.filter((id) => p.deck.includes(id));
      const i = step.index ?? 0;
      if (i >= step.filters.length) {
        if (left.length > 0) mill(ctx, me, left);
        return;
      }
      const takenNames = new Set(step.revealed.filter((id) => !p.deck.includes(id)).map((id) => db.get(s.cards[id]!.cardNo).name));
      const candidates = gainLocked(ctx, item.sourceId) ? [] : left.filter((id) => matchesFilter(s, db, id, step.filters[i]!) && !(step.distinctNames && takenNames.has(db.get(s.cards[id]!.cardNo).name)));
      if (candidates.length === 0) {
        item.steps.unshift({ ...step, index: i + 1 });
        return;
      }
      ask(ctx, item, { kind: 'card', prompt: `เลือกการ์ดที่จะเพิ่มขึ้นมือ (${i + 1}/${step.filters.length}) ที่เหลือลงแทรช`, candidates, revealed: left, step });
      return;
    }

    case 'opponentTotalBp': {
      // BS12 รินโดว / กุเร็นเบรอส: "ทำลาย ... BP รวมไม่เกิน" นับเป็น [เอฟเฟกต์ทำลาย BP] → ขอบเขต +N
      if (step.action === 'destroy' && step.metric !== 'cost' && !step.boosted && s.cards[self]) {
        const boost = boostCapped(item, bpDestroyBoostFor(s, db, self));
        if (boost) {
          emitStatic(ctx, boost.src);
          item.steps.unshift({ ...step, maxTotal: step.maxTotal + boost.amount, boosted: true });
          return;
        }
      }
      // BS33 มิบร็อค-บารากัน: ยังไม่ได้นำการ์ดกลับขึ้นมือ (resolve ของ returnOwnToHand ใส่ขอบเขตให้แล้ว) = ไม่ทำ
      // BS20 เนก้า-ไนน์เทล: ขอบเขต = BP ของการ์ดนี้ตอนนี้
      if (step.maxFrom === 'selfBp') {
        if (!onField(ctx, self)) return;
        item.steps.unshift({ ...step, maxFrom: undefined, maxTotal: currentBp(s, db, self) });
        return;
      }
      if (step.maxFrom) return;
      const byCost = step.metric === 'cost';
      const value = (id: string) => (byCost ? fieldCost(s, db, id, !!step.filter?.ignoreBraveCost) : currentBp(s, db, id));
      const candidates = s.players[opp].field.filter((id) => (step.filter ? matchesFilter(s, db, id, step.filter) : spiritLike(id)) && value(id) <= step.maxTotal && hits(id));
      if (candidates.length === 0 || step.final) {
        // โลกิ: เลือกครบแล้ว (ไม่มีใบที่รอทำผลอยู่) = เรียงลำดับการ์ดที่ไปใต้สุดเด็คทีเดียว
        if (step.action === 'deckBottom' && item.deckBottomPicked?.length && !item.steps.some((x) => x.do === 'applyPicks')) {
          const ids = item.deckBottomPicked;
          item.deckBottomPicked = undefined;
          if (ids.length > 1) item.steps.unshift({ do: 'toDeckBottom', cardIds: ids });
        }
        return;
      }
      const what = byCost ? `คอสต์รวมไม่เกิน ${step.maxTotal}` : `BP รวมไม่เกิน ${step.maxTotal.toLocaleString()}`;
      const verb = step.action === 'bounce' ? 'กลับขึ้นมือ' : step.action === 'deckBottom' ? 'นำกลับไปไว้ใต้สุดเด็ค (ตามลำดับที่เลือก)' : step.action === 'noBlock' ? 'ป้องกันไม่ได้ในการต่อสู้นี้' : 'ทำลาย';
      askBudget(ctx, item, candidates, step, `เลือกสปิริต/อัลติเมทของคู่แข่งที่จะ${verb} (${what})`, byCost ? 'คอสต์' : 'BP', step.maxTotal, value);
      return;
    }

    // ---------------- BS12
    case 'trashSoulToAlly': {
      const soul = s.players[me].trashCores.find((c) => s.cores[c]!.isSoul);
      const candidates = s.players[me].field.filter((id) => spiritLike(id) && matchesFilter(s, db, id, step.filter));
      if (!soul || candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริตของเราที่จะวาง Soul Core จากแทรช', candidates, step });
      return;
    }

    case 'maxLevelThisTurn': {
      const cardId = step.target === 'chosen' ? item.chosenId : step.target === 'subject' ? item.subjectId : step.target === 'self' ? self : undefined;
      if (step.target !== 'allies' && (!cardId || !onField(ctx, cardId))) return;
      const battleOf = step.untilBattleEnd ? s.battle?.attackerId : undefined;
      if (step.untilBattleEnd && !battleOf) return;
      s.maxLevelTurn = [...(s.maxLevelTurn ?? []).filter((t) => t.turn === s.turn), { player: me, turn: s.turn, ...(cardId ? { cardId } : {}), ...(battleOf ? { battleOf } : {}), ...(step.filter ? { filter: step.filter } : {}) }];
      return;
    }

    case 'destroyAllOpponentBraves': {
      // BS28 โอเชียนร็อด: เลือกสปิริตรวมร่างของคู่แข่ง 1 ตัว แล้วทำลายเบรฟทั้งหมดของตัวนั้น
      if (step.oneHost && !step.hostId) {
        const cands = s.players[opp].field.filter((id) => db.get(s.cards[id]!.cardNo).type !== 'ultimate' && s.cards[id]!.braves.some((b) => hits(b)));
        if (cands.length === 0) return;
        ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริตรวมร่างของคู่แข่ง 1 ตัว: ทำลายเบรฟทั้งหมดของตัวนั้น', candidates: cands, step });
        return;
      }
      // "เบรฟของสปิริตรวมร่าง" = ผู้รวมร่างที่เป็นสปิริตเท่านั้น (อัลติเมทรวมร่างไม่โดน · ผู้เล่นรายงาน 86.7.2)
      const hosts = (step.hostId ? [step.hostId] : step.bothSides ? [...s.players[me].field, ...s.players[opp].field] : [...s.players[opp].field]).filter(
        (id) => !!s.cards[id] && (step.anyHost || db.get(s.cards[id]!.cardNo).type !== 'ultimate'),
      );
      for (const host of hosts) {
        const mine = s.cards[host]!.owner === me;
        for (const b of [...s.cards[host]!.braves]) {
          if (!mine && !hits(b)) continue;
          // อิมาจิน: อยู่ใน braves ของผู้รวมร่างสองตัว = เอาออกจากทุกตัว
          for (const id of PLAYERS.flatMap((p) => s.players[p].field)) if (s.cards[id]!.braves.includes(b)) removeFrom(s.cards[id]!.braves, b);
          // ลงแทรชของเจ้าของ (เดิมส่งเข้าแทรชคู่แข่งเสมอ = เบรฟของเราไปอยู่แทรชคู่แข่ง) · "รอ" แบบเดียวกับ destroyOpponentBrave
          s.cards[b]!.waiting = { level: 1, behind: queueBehind(ctx, b), detached: true };
          s.depleting = [...(s.depleting ?? []), b];
          emit(ctx, { type: 'destroyed', cardId: b, bySource: item.sourceId });
          if (!mine) queueBraveDestroyedByOpponent(ctx, b);
        }
      }
      return;
    }

    case 'peekHandDiscard': {
      // "การ์ดในมือคู่แข่ง" = ไม่รวมการ์ดนอกมือ (ผู้เล่นรายงาน 86.8.13: เบรฟของกรีด-ด็อกทิ้งการ์ดนอกมือได้)
      const hand = handCards(s, opp);
      // สมบัติลับแห่งจักรวรรดิทะเล / คานิคอง: มือไม่รับผลเอฟเฟกต์ของคู่แข่ง = ดู/ทิ้งไม่ได้ (ผู้เล่นรายงาน 86.5.4)
      if (hand.length === 0 || handImmune(s, db, opp)) return;
      // เราดูการ์ดในมือคู่แข่งทั้งหมด (แสดงให้เราเห็น) แล้วเลือกทิ้งใบที่ตรงตัวกรอง
      emit(ctx, { type: 'cardsRevealed', player: opp, cardIds: [...hand] });
      // BS30 No.41: Plunder เลือกการ์ดสปิริตได้ด้วย (ทุกใบ · มี Accel = ใช้ได้ฟรี · ผู้เล่นรายงาน 86.8.5: เคยจำกัดเฉพาะใบที่มี Accel)
      const plunderSpirit = !!step.plunder && staticSources(s, db, [me], 'plunderSpirits').length > 0;
      const candidates = hand.filter((id) => !step.filter || matchesFilter(s, db, id, step.filter) || (plunderSpirit && db.get(s.cards[id]!.cardNo).type === 'spirit'));
      if (candidates.length === 0 || step.count < 1) return;
      ask(ctx, item, { kind: 'card', prompt: `เลือกการ์ดในมือคู่แข่งที่จะทิ้ง (อีก ${step.count} ใบ)`, candidates, revealed: [...hand], step });
      return;
    }

    case 'symbolThisTurn': {
      // BSC04 ไดยะ-รูน: สปิริตต้นเหตุ (ตัวที่โจมตีอยู่) ได้รับเจ็ม
      const tgt = step.target === 'subject' ? item.subjectId : self;
      if (!tgt || !onField(ctx, tgt)) return;
      // BS23 อีเทอร์นัล ดราโกนิส (ชื่อเดียวคนละสี): สีของการ์ดใบนี้
      const color = step.color === 'own' ? db.get(s.cards[tgt]!.cardNo).colors[0]! : step.color;
      if (step.untilBattleEnd) {
        const c = s.cards[tgt]!;
        const by = s.battle ? whileSource(ctx, item) : undefined;
        c.battleSymbols = [...(c.battleSymbols ?? []), { color, count: step.count, ...(by ? { by } : {}) }];
        return;
      }
      s.turnSymbols = [...(s.turnSymbols ?? []).filter((t) => t.turn === s.turn), { cardId: tgt, turn: s.turn, color, count: step.count, ...(step.thisStep ? { phase: s.phase } : {}) }];
      return;
    }

    case 'negateSubjectBurst': {
      const q = s.queue.find((x) => x !== item && x.sourceId === item.subjectId && x.isBurst);
      if (!q) return;
      // เบิร์สจากในมือ (U Hand) ของผู้ที่ "การ์ดในมือไม่รับผลเอฟเฟกต์ของคู่แข่ง" = ทำให้ไร้ผลไม่ได้ (Q4287)
      if (q.fromHandBurst && q.controller !== me && handImmune(s, db, q.controller)) return;
      q.steps = [];
      emit(ctx, { type: 'magicNegated', cardId: q.sourceId, bySource: item.sourceId });
      return;
    }

    case 'negateSubjectMagic': {
      const q = s.queue.find((x) => x !== item && x.sourceId === item.subjectId && x.trashWhenDone && !x.started);
      if (!q) return;
      q.steps = [];
      q.announce = false;
      emit(ctx, { type: 'magicNegated', cardId: q.sourceId, bySource: item.sourceId });
      return;
    }

    case 'bounceSubject': {
      const id = item.subjectId;
      if (!id || !s.players[opp].field.includes(id) || !hits(id)) return;
      returnCard(ctx, id, 'hand');
      return;
    }

    case 'returnSubjectToDeck': {
      // มาคินะ: "เอฟเฟ็คของสปิริต/อัลติเมทของคู่แข่ง 1 ตัวจะไร้ผล, นำสปิริต/อัลติเมทนั้นกลับไปไว้ใต้สุดเด็ค"
      // ไม่เจาะจงการ์ดที่เพิ่งถูกอัญเชิญ → เลือกสปิริต/อัลติเมทของคู่แข่ง 1 ตัวเอง (ทั้งตอนเบิร์สเปิดตามเงื่อนไข และตอนสั่งใช้ด้วย Catalyze)
      // (79.0.0: เดิมข้อความในไฟล์การ์ดพิมพ์ผิดเป็น "สปิริต/เบรฟ 1 ตัว" ไม่ระบุฝ่าย → เคยเล็งทั้งสองฝ่ายและเบรฟที่รวมร่าง)
      const candidates = s.players[opp].field.filter((c) => isSpiritCard(s, db, c) && hits(c));
      if (candidates.length === 0) return;
      // BS10 มิโคโตะ: สั่งใช้โดย Catalyze ที่ "เลือกเป้า 1 ตัว = ทั้งหมด" → สปิริต/อัลติเมทของคู่แข่งทั้งหมด
      // (ทั้งหมดพร้อมกัน: ลบล้างทุกตัวก่อน แล้วค่อยนำกลับทีละตัว)
      if (item.allTargets) {
        for (const c of candidates) negateCardThisTurn(ctx, c);
        item.steps.unshift({ do: 'applyPicks', picks: candidates, step, player: me, kage: true });
        return;
      }
      ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริต/อัลติเมทของคู่แข่ง 1 ตัว: เอฟเฟกต์ไร้ผล แล้วนำกลับไปไว้ใต้สุดเด็ค', candidates, step });
      return;
    }

    case 'destroyDestroyer': {
      const id = item.destroyerId;
      if (!id || !onField(ctx, id) || s.cards[id]!.owner === me || !hits(id)) return;
      destroyCard(ctx, id, me, { bySource: item.sourceId, effect: true });
      return;
    }

    case 'braveFromField': {
      const host = item.subjectId;
      if (step.max < 1 || !host || !onField(ctx, host)) return;
      const hostDef = db.get(s.cards[host]!.cardNo);
      const candidates = [
        ...s.players[me].field.filter((id) => id !== host && db.get(s.cards[id]!.cardNo).type === 'brave'),
        ...s.players[me].field.filter((id) => id !== host).flatMap((id) => s.cards[id]!.braves),
      ].filter((b) => braveFits(db.get(s.cards[b]!.cardNo), hostDef, { state: s, db, hostId: host, braveId: b }) && braveRoom(s, db, host, b));
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: `เลือกเบรฟบนฟิลด์เราที่จะรวมร่างกับ ${hostDef.name} (อีกไม่เกิน ${step.max} ใบ)`, candidates, optional: true, skipLabel: 'พอแล้ว', step });
      return;
    }

    case 'cleanseAlly': {
      const candidates = s.players[me].field.filter(spiritLike);
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริต/อัลติเมทของเราที่เอฟเฟกต์ของคู่แข่งจะไร้ผล', candidates, step });
      return;
    }

    case 'markOnce':
      if (step.subject && !item.subjectId) return;
      s.usedOncePerTurn = [...(s.usedOncePerTurn ?? []), step.subject ? `${item.subjectId}:${step.key}` : onceKey(s, db, self, step.key)];
      return;

    case 'assaultFired': {
      const batch = newBatch(ctx);
      const nx = item.exhaustedId ? s.cards[item.exhaustedId] : undefined;
      const nexusSoul = !!nx && nx.cores.some((c) => s.cores[c]!.isSoul);
      for (const id of [...s.players[me].field]) queueTriggers(ctx, id, 'allyAssaultNexus', batch, { subject: self, nexusSoul });
      return;
    }

    case 'nextAttackerCostBoost':
      s.nextAttackCostBoost = [...(s.nextAttackCostBoost ?? []).filter((t) => t.turn === s.turn), { player: me, turn: s.turn, filter: step.filter, amount: step.amount }];
      return;

    case 'levelPlusThisTurn': {
      const one = step.target === 'chosen' ? item.chosenId : step.target === 'subject' ? item.subjectId : step.target === 'self' ? self : undefined;
      if (step.target && (!one || !onField(ctx, one))) return;
      if (step.amount <= 0) return;
      if (step.untilBattleEnd && !s.battle) return;
      s.turnLevelPlus = [...(s.turnLevelPlus ?? []).filter((t) => t.turn === s.turn), { player: me, turn: s.turn, filter: one ? { ...(step.filter ?? {}), onlyIds: [one] } : (step.filter ?? {}), amount: step.amount, ...(step.untilBattleEnd ? { battle: true as const } : {}) }];
      if (one) emit(ctx, { type: 'bpBuffed', cardId: one, amount: 0 });
      return;
    }

    case 'pickAlly': {
      const candidates = s.players[me].field.filter((id) => spiritLike(id) && matchesFilter(s, db, id, step.filter));
      delete item.chosenId;
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: step.prompt ?? 'เลือกสปิริตของเรา 1 ตัว', candidates, step });
      return;
    }

    case 'battleNoBurstColors':
      if (s.battle) s.battle.noBurstColors = { player: opp, colors: [...new Set([...(s.battle.noBurstColors?.player === opp ? s.battle.noBurstColors.colors : []), ...step.colors])] };
      return;

    case 'battleOppMagicNoReduction':
      if (s.battle) s.battle.magicNoReduction = { player: opp, ...(step.exceptText ? { exceptText: step.exceptText } : {}) };
      return;

    case 'opponentMagicBanThisBattle':
      if (s.battle) {
        const mb = s.battle.magicBan;
        noteBan('magic', !!mb && mb.player === opp && JSON.stringify(mb.filter) === JSON.stringify(step.filter));
        s.battle.magicBan = { player: opp, filter: step.filter };
      }
      return;

    case 'blockExhaustedThisTurn': {
      if (step.all) {
        s.turnBlockExhausted = [...(s.turnBlockExhausted ?? []).filter((t) => t.turn === s.turn), { cardId: '', player: me, turn: s.turn }];
        return;
      }
      const candidates = s.players[me].field.filter((id) => spiritLike(id) && matchesFilter(s, db, id, step.filter));
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริตของเราที่จะป้องกันได้แม้อยู่ในรูปแบบเสื่อมสภาพในเทิร์นนี้', candidates, step });
      return;
    }

    case 'handCostThisTurn':
      s.turnHandCost = [...(s.turnHandCost ?? []).filter((t) => t.turn === s.turn), { player: me, turn: s.turn, filter: step.filter, delta: step.delta }];
      return;

    // ---------------- BS08
    case 'showdown': {
      if (!onField(ctx, self) || !spiritLike(self)) return;
      const t = step.targetId;
      if (!t) {
        // คู่แข่งระบุสปิริตของตัวเอง 1 ตัว (ตัวที่ไม่รับผลเอฟเฟกต์นี้เลือกไม่ได้)
        const candidates = s.players[opp].field.filter((id) => ['spirit', 'brave'].includes(db.get(s.cards[id]!.cardNo).type) && hits(id));
        if (candidates.length === 0) return;
        // BS11 โกวจิน: เราเลือกระบุสปิริตของคู่แข่งเอง
        const we = staticSources(s, db, [me], 'showdownWeChoose')[0];
        if (we) {
          emitStatic(ctx, we);
          ask(ctx, item, { kind: 'card', prompt: `Showdown: เลือกสปิริตของคู่แข่ง 1 ตัวที่จะเทียบ BP กับ ${db.get(s.cards[self]!.cardNo).name}`, candidates, step });
          return;
        }
        ask(ctx, item, { kind: 'card', prompt: `Showdown: เลือกสปิริตของคุณ 1 ตัวที่จะเทียบ BP กับ ${db.get(s.cards[self]!.cardNo).name}`, candidates, step }, opp);
        return;
      }
      if (!onField(ctx, t)) return;
      const bp = showdownBp(s, db, self);
      const targetBp = currentBp(s, db, t);
      emit(ctx, { type: 'showdown', cardId: self, targetId: t, bp, targetBp });
      // ตัวที่ BP น้อยกว่าหรือเท่ากันถูกทำลาย (เท่ากัน = ทั้งคู่)
      const oppLoses = targetBp <= bp;
      const selfLoses = bp <= targetBp;
      // ถูกทำลายใน Showdown = จากการเทียบ BP ไม่ใช่โดยเอฟเฟกต์ของคู่แข่ง (Q&A ทางการ Q972 / Q973 · ผู้เล่นรายงาน 86.15.0: อัทไลอา-ไฮดราคงอยู่ + ทิ้งมือ)
      // ตัวที่ใช้ Showdown แล้วแพ้ = ถูกทำลายโดยคู่แข่ง (เปิดเบิร์ส "หลังจากสปิริตของเราถูกทำลายโดยคู่แข่ง" ได้ · Q974)
      if (oppLoses) destroyRecorded(ctx, item, t, me, { bySource: self });
      if (selfLoses) destroyCard(ctx, self, opp, { bySource: t });
      // "เมื่อทำลายเฉพาะสปิริตคู่แข่ง": เอฟเฟกต์ถัดไปทำงาน
      if (oppLoses && !selfLoses && !onField(ctx, t)) item.steps.unshift(...step.then);
      return;
    }

    case 'summonBanThisTurn':
      s.summonBans = [
        ...(s.summonBans ?? []).filter((b) => (b.untilTurn ?? b.turn) >= s.turn),
        // SD36: จนถึงสตาร์ทสเต็ปของเราครั้งถัดไป = ถึงเทิร์นถัดไป (ของคู่แข่ง)
        { player: opp, turn: s.turn, maxCost: step.maxCost, types: step.types, ...(step.untilOwnStart ? { untilTurn: s.turn + 1 } : {}) },
      ];
      return;

    case 'opponentDiscardTo': {
      const n = (step.withShown ? s.players[opp].hand : handCards(s, opp)).length - step.keep;
      if (n > 0) item.steps.unshift({ do: 'opponentDiscards', count: n, ...(step.withShown ? { withShown: true as const } : {}) });
      return;
    }

    case 'setBurstFromTrash': {
      if (burstReplaceLocked(s, db, me)) return;
      const candidates = myTrash(s, me).filter((id) => inTrashOk(id) && db.get(s.cards[id]!.cardNo).burst && matchesFilter(s, db, id, step.filter));
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกการ์ดในแทรชที่จะนำไปเซ็ทเบิร์ส (ไม่เซ็ทก็ได้)', candidates, optional: true, skipLabel: 'ไม่เซ็ท', step });
      return;
    }

    case 'opponentSymbolMinusThisTurn':
      s.turnSymbolBuffs = [...(s.turnSymbolBuffs ?? []).filter((b) => b.turn === s.turn), { player: opp, turn: s.turn, color: step.color, count: -1 }];
      return;

    case 'symbolAlliesThisTurn':
      s.turnSymbolBuffs = [...(s.turnSymbolBuffs ?? []).filter((b) => b.turn === s.turn), { player: me, turn: s.turn, filter: step.filter, color: step.color, count: step.count }];
      return;

    case 'ownCoreToVoid': {
      const p = s.players[me];
      const normal = (c: string) => !s.cores[c]!.isSoul;
      // กติกา 07 ข้อ 4: โซลคอร์ไม่ไปวอยด์
      if (step.fromId === 'trash') {
        const c = p.trashCores.find(normal);
        if (!c) return;
        removeFrom(p.trashCores, c);
        delete s.cores[c];
        emit(ctx, { type: 'coresMoved', player: me, count: 1 });
        return;
      }
      const cards = p.field.filter((id) => s.cards[id]!.cores.some(normal) && coreFree(id));
      const inTrash = p.trashCores.some(normal);
      if (cards.length === 0) {
        if (inTrash) item.steps.unshift({ do: 'ownCoreToVoid', fromId: 'trash' });
        return;
      }
      ask(ctx, item, {
        kind: 'card',
        prompt: 'เลือกการ์ดบนฟิลด์ที่จะส่งคอร์ 1 เม็ดไปวอยด์' + (inTrash ? ' หรือส่งคอร์ในแทรช' : ''),
        candidates: cards,
        ...(inTrash ? { optional: true, skipLabel: 'ส่งคอร์ในแทรช' } : {}),
        step,
      });
      return;
    }

    case 'soulToVoid': {
      // BS10 เจเน็ท: "หลังจากเอฟเฟกต์ Soul Drive ของเราทำงาน"
      queueRightAfterCurrent(ctx, () => {
        const batch = newBatch(ctx);
        for (const id of [...s.players[me].field]) queueTriggers(ctx, id, 'allySoulDrive', batch);
      });
      // BS29 ไดนาเอียล: โซลคอร์ในรีเสิร์ฟของเรา
      if (step.fromReserve) {
        const sc = s.players[me].reserve.find((c) => s.cores[c]!.isSoul);
        if (!sc) return;
        removeFrom(s.players[me].reserve, sc);
        delete s.cores[sc];
        emit(ctx, { type: 'soulDrive', cardId: self });
        return;
      }
      if (!onField(ctx, self)) return;
      const card = s.cards[self]!;
      const soul = card.cores.find((c) => s.cores[c]!.isSoul);
      if (!soul || coreLocked(self)) return;
      // Q&A ทางการ Q19432 (มุโดว): "ソウルコアを除外すると同時に相手のコアをボイドに置く" = ท่อนหลังนับ Lv ก่อนนำโซลคอร์ออก (4 คอร์รวมโซล Lv4 = 8 เม็ด · ผู้เล่นแจ้ง 86.8.8)
      item.soulDriveLevel = cardLevel(s, db, self);
      card.cores = card.cores.filter((c) => c !== soul);
      delete s.cores[soul];
      emit(ctx, { type: 'soulDrive', cardId: self });
      return;
    }

    case 'deckSideCores': {
      // BS29 แคสซิโอเปียซีล: คอร์จากวอยด์วางข้างเด็ค
      const got = takeVoid(ctx, me, step.count);
      if (got.length === 0) return;
      s.players[me].sideCores = [...(s.players[me].sideCores ?? []), ...got];
      s.players[me].sideCoresBy = item.sourceId;
      emit(ctx, { type: 'voidCore', player: me, cardId: null, count: got.length, side: true });
      return;
    }

    case 'sideCoreToReserve': {
      const side = s.players[me].sideCores;
      const c = side?.shift();
      if (!c) return;
      if (side!.length === 0) {
        delete s.players[me].sideCores;
        delete s.players[me].sideCoresBy;
      }
      s.players[me].reserve.push(c);
      emit(ctx, { type: 'coresMoved', player: me, count: 1 });
      return;
    }

    case 'opponentSkipStepsNextTurn':
      s.skipSteps = [...(s.skipSteps ?? []).filter((x) => x.turn >= s.turn), { player: opp, turn: s.turn + 1, steps: step.steps }];
      return;

    case 'battleLifeIfBlocked': {
      const b = s.battle;
      if (!b || s.cards[b.attackerId]!.owner !== me) return;
      b.lifeOnBlocked = {
        player: me,
        amount: step.amount,
        ...(step.soulAttacker ? { soul: true } : {}),
        ...(step.blocker ? { blocker: step.blocker } : {}),
        ...(step.perOpponentUnder ? { perOpponentUnder: step.perOpponentUnder } : {}),
      };
      // ถูกป้องกันอยู่แล้ว (แฟลชหลังป้องกัน): เกิดผลทันที
      const atk = s.cards[b.attackerId]!;
      if (b.blockers.length > 0 && (!step.soulAttacker || atk.cores.some((c) => s.cores[c]!.isSoul)) && (!step.blocker || b.blockers.some((x) => matchesFilter(s, db, x, step.blocker!)))) {
        b.lifeOnBlocked.done = true;
        const amount = step.perOpponentUnder ? step.amount * Math.floor(underTotal(s, opp) / step.perOpponentUnder) : step.amount;
        if (amount > 0 && !guardedLifeLoss(ctx, opp, amount, me, 'reserve', item.sourceId) && !loseLife(ctx, opp, amount, me, 'reserve', false, { bySource: item.sourceId })) queueLifeLostTriggers(ctx, opp, amount);
      }
      return;
    }

    case 'lifePerAttackCapThisTurn':
      s.lifePerAttackCap = [...(s.lifePerAttackCap ?? []).filter((l) => l.turn === s.turn), { player: me, turn: s.turn }];
      return;

    case 'allyCoreToSelf': {
      if (!onField(ctx, self)) return;
      if (!step.fromId) {
        const candidates = s.players[me].field.filter((id) => id !== self && coreFree(id) && spiritLike(id) && db.get(s.cards[id]!.cardNo).type !== 'ultimate' && s.cards[id]!.cores.length > 0);
        if (candidates.length === 0) return;
        ask(ctx, item, { kind: 'card', prompt: `เลือกสปิริตของเราที่จะนำคอร์ ${step.count} เม็ดมาวางบนการ์ดนี้`, candidates, step });
        return;
      }
      const from = s.cards[step.fromId];
      if (!from || !onField(ctx, step.fromId)) return;
      // คอร์ธรรมดาก่อน (โซลคอร์ย้ายเมื่อไม่มีคอร์ธรรมดาเหลือ)
      const picked = [...from.cores].sort((a, b) => Number(s.cores[a]!.isSoul) - Number(s.cores[b]!.isSoul)).slice(0, step.count);
      if (picked.length === 0) return;
      from.cores = from.cores.filter((c) => !picked.includes(c));
      s.cards[self]!.cores.push(...picked);
      emit(ctx, { type: 'coresMoved', player: me, count: picked.length });
      return;
    }

    case 'lifeCapOneThisTurn':
      s.lifeCapOne = [...(s.lifeCapOne ?? []).filter((l) => l.turn === s.turn), { player: me, turn: s.turn }];
      return;

    case 'refreshAllAllies':
      for (const id of [...s.players[me].field]) {
        if (!spiritLike(id) || s.cards[id]!.state !== 'exhausted') continue;
        if (step.filter && !matchesFilter(s, db, id, step.filter)) continue;
        refreshByEffect(ctx, id, item.sourceId);
        if ((s.cards[id]!.state as string) === 'refresh') item.refreshedByThis = [...(item.refreshedByThis ?? []), id];
        if (step.noAttack && onField(ctx, id) && (step.noAttackMaxCost === undefined || fieldCost(s, db, id) <= step.noAttackMaxCost)) s.turnNoAttack = [...(s.turnNoAttack ?? []).filter((t) => t.turn === s.turn), { cardId: id, turn: s.turn }];
      }
      return;

    case 'attackShiftThisTurn':
      s.attackShiftTurn = s.turn;
      return;

    case 'destroyAllBoth':
      for (const p of PLAYERS) {
        for (const id of [...s.players[p].field]) {
          if ((step.ownOnly && p !== me) || !matchesFilter(s, db, id, step.filter) || (p !== me && !hits(id))) continue;
          destroyRecorded(ctx, item, id, me, { bySource: item.sourceId, effect: true });
        }
      }
      return;

    case 'trashCoreToReserve': {
      const p = s.players[me];
      const moved = p.trashCores.filter((c) => step.withSoul || !s.cores[c]!.isSoul).slice(0, step.count);
      if (moved.length === 0) return;
      p.trashCores = p.trashCores.filter((c) => !moved.includes(c));
      p.reserve.push(...moved);
      emit(ctx, { type: 'coresMoved', player: me, count: moved.length });
      return;
    }

    case 'selfFromTrashToHand': {
      // BS29 ป๊อปโปล: [รวมร่าง] = ผู้รวมร่างที่ถูกทำลาย
      const id = item.grantedHost ?? item.sourceId;
      const p = s.players[me];
      if (!inMyTrash(s, me, id) || !inTrashOk(id) || gainLocked(ctx, undefined)) return;
      takeFromTrash(ctx, id);
      p.hand.push(id);
      emit(ctx, { type: 'cardToHand', player: me, cardId: id, from: 'trash' });
      // "…กลับขึ้นมือ. เมื่อเป็นเช่นนั้น, …" = ทำต่อเฉพาะเมื่อขึ้นมือได้จริง (ชามีราม)
      if (step.then) item.steps.unshift(...step.then);
      return;
    }

    case 'unexhaustSelf':
      // Infinite Blade ระบุเป้าแล้ว: ผู้โจมตีที่ยังไม่ได้เสื่อมสภาพ = ไม่เสื่อมสภาพเลย
      if (step.notExhausted && s.battle?.exhaustHeld && s.battle.attackerId === self) {
        delete s.battle.exhaustHeld;
        return;
      }
      if (onField(ctx, self) && s.cards[self]!.state === 'exhausted' && (step.notExhausted || !noRefreshSource(s, db, self, true))) {
        s.cards[self]!.state = 'refresh';
        emit(ctx, { type: 'cardRefreshed', cardId: self });
      }
      return;

    case 'ifBounced':
      if ((item.bouncedCount ?? 0) > 0) item.steps.unshift(...step.steps);
      else if (step.else) item.steps.unshift(...step.else);
      return;

    case 'ifCoresRemoved':
      if ((item.coresRemoved ?? 0) > 0) item.steps.unshift(...step.steps);
      return;

    // ---------------- BS11
    case 'noLifeDamageChosen': {
      const candidates = s.players[opp].field.filter((id) => spiritLike(id) && matchesFilter(s, db, id, step.filter) && hits(id));
      if (candidates.length === 0 || step.count < 1) return;
      if (disperse(step.count, step)) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกระบุสปิริต/อัลติเมทของคู่แข่ง 1 ตัว: ในเทิร์นนี้ทำความเสียหายแก่ไลฟ์เราไม่ได้', candidates, step });
      return;
    }

    case 'negateChosenThisTurn': {
      const candidates = PLAYERS.flatMap((p) => s.players[p].field).filter(
        (id) => spiritLike(id) && matchesFilter(s, db, id, step.filter) && (s.cards[id]!.owner === me ? !step.opponentOnly : hits(id)) && (!step.chosen || id === item.chosenId),
      );
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: step.lock ? 'เลือกสปิริตของคู่แข่ง 1 ตัว: ในเทิร์นนี้โจมตี/ป้องกันไม่ได้ และสูญเสียเอฟเฟกต์ทั้งหมด' : 'เลือกสปิริต/อัลติเมท 1 ตัว: ในเทิร์นนี้สูญเสียเอฟเฟกต์ทั้งหมด', candidates, step });
      return;
    }

    case 'trashCoresToSelf': {
      const to = step.toChosen ? item.chosenId : self;
      if (!to || !onField(ctx, to)) return;
      const p = s.players[me];
      const moved = p.trashCores.slice(0, step.max ?? p.trashCores.length);
      if (moved.length === 0) return;
      p.trashCores = p.trashCores.filter((c) => !moved.includes(c));
      s.cards[to]!.cores.push(...moved);
      emit(ctx, { type: 'coresMoved', player: me, count: moved.length });
      return;
    }

    case 'ownLifeToSelf': {
      // นำคอร์ไลฟ์มาวาง = ไลฟ์ลดลง แต่ไม่ใช่การเสียไลฟ์ที่ทำให้เบิร์สของเราถูกสั่งใช้ได้ (ข้อความการ์ด)
      if (!onField(ctx, self) || step.count < 1) return;
      item.steps.unshift({ do: 'lifeCoreOnto', cardId: self, count: step.count });
      return;
    }

    case 'opponentCoresDownToOne': {
      // ทำพร้อมกันทุกตัว (ไม่ใช่การเล็งเป้า): เจ้าของการ์ดเลือกเองว่าจะเหลือโซลคอร์หรือไม่ (coresOff)
      const steps: Step[] = [];
      for (const id of s.players[opp].field) {
        const def = db.get(s.cards[id]!.cardNo);
        if (!(def.type === 'spirit' || def.type === 'brave' || (step.ultimates && def.type === 'ultimate')) || s.cards[id]!.cores.length <= 1 || !hits(id) || coreRemovalImmune(s, db, id)) continue;
        steps.push({ do: 'coresOff', cardId: id, n: s.cards[id]!.cores.length - 1, to: step.to ?? 'reserve', byOpponent: true });
      }
      item.steps.unshift(...steps);
      return;
    }

    case 'coresOffEverySpirit': {
      // ส่งคอร์บนสปิริต/อัลติเมทของผู้เล่นทุกคนตัวละ 1 เม็ดลงแทรชเจ้าของ (ทำพร้อมกัน: ฝั่งคู่แข่งเลือกด้วยผู้ควบคุม)
      const steps: Step[] = [];
      let emptied = 0;
      for (const p of PLAYERS) {
        for (const id of s.players[p].field) {
          if (!spiritLike(id) || s.cards[id]!.cores.length === 0) continue;
          if (step.notSelf && id === self) continue;
          if (step.opponentOnly && p === me) continue;
          if (step.filter && !matchesFilter(s, db, id, step.filter)) continue;
          if (p !== me && !hits(id)) continue;
          // BSC22 เดสเปราโด: ฝั่งคู่แข่งส่งเพิ่ม oppExtra เม็ด
          // BS27 พอยซันเบรธ: ส่งออกจนเหลือ downTo เม็ด
          const n = step.downTo !== undefined ? s.cards[id]!.cores.length - step.downTo : 1 + (p !== me ? (step.oppExtra ?? 0) : 0);
          if (n <= 0) continue;
          // นับเฉพาะตัวที่คอร์ออกจนหมดได้จริง (คอร์นำออกไม่ได้ / มีจำนวนขั้นต่ำ = ไม่กลายเป็น 0)
          if (s.cards[id]!.cores.length <= n && (p === me ? coreFree(id) : oppCoreFree(id)) && !coreFloorOf(s, db, id, p === me)) emptied++;
          steps.push({ do: 'coresOff', cardId: id, n, to: step.to ?? 'trash', byOpponent: p !== me });
        }
      }
      // BS10 พิสเคกาเลออน: จั่วตามจำนวนสปิริตที่คอร์กลายเป็น 0 เม็ด (มีคอร์ 1 เม็ดก่อนเอฟเฟกต์)
      if (step.drawPerEmptied && emptied > 0) steps.push({ do: 'draw', count: emptied });
      if (step.voidPerEmptied && emptied > 0) steps.push({ do: 'voidCore', to: 'self', count: emptied });
      item.steps.unshift(...steps);
      return;
    }

    case 'symbolAttackerBattle': {
      const a = s.battle?.attackerId;
      if (!a || s.cards[a]!.owner !== me || !onField(ctx, a)) return;
      s.cards[a]!.battleSymbols = [...(s.cards[a]!.battleSymbols ?? []), { color: step.color, count: step.count }];
      return;
    }

    case 'millTopBranch': {
      const p = s.players[me];
      const top = p.deck[0];
      if (!top) return;
      mill(ctx, me, [top]);
      const hit = step.cases.find((c) => matchesFilter(s, db, top, c.filter));
      if (hit) {
        item.steps.unshift(...hit.steps);
        return;
      }
      if (step.otherwiseToHand && p.trashCards.includes(top) && inTrashOk(top)) {
        removeFrom(p.trashCards, top);
        p.hand.push(top);
        emit(ctx, { type: 'cardToHand', player: me, cardId: top, from: 'trash' });
      }
      return;
    }

    case 'symbolsZeroAllOpponent': {
      // "ในเทิร์นนี้ ... ทั้งหมด" = รวมตัวที่ลงสนามทีหลังในเทิร์นนี้ (กติกา 13 ข้อ 6)
      s.symbolsZeroTurn = [...(s.symbolsZeroTurn ?? []).filter((t) => t.turn === s.turn), { player: opp, turn: s.turn, filter: step.filter }];
      for (const id of s.players[opp].field) if (spiritLike(id) && matchesFilter(s, db, id, step.filter)) emit(ctx, { type: 'cardLocked', cardId: id });
      return;
    }

    case 'soulCostFreeThisTurn':
      s.soulCostFree = [...(s.soulCostFree ?? []).filter((x) => x.turn === s.turn), { player: me, turn: s.turn, names: step.nameIncludes, cardId: item.sourceId, source: item.source ?? 0 }];
      return;

    case 'returnCardsTo': {
      const ids = step.cardIds.filter((id) => onField(ctx, id));
      if (ids.length === 0) return;
      if (step.to === 'hand') {
        for (const id of ids) returnCard(ctx, id, 'hand');
        return;
      }
      // บนสุด/ใต้สุดเด็คโดยเรียงลำดับได้: ผู้ใช้เอฟเฟกต์เรียง
      for (const id of ids) returnCard(ctx, id, 'deckTop');
      const owner = s.cards[ids[0]!]!.owner;
      settleWaiting(ctx, ids);
      const onDeck = ids.filter((id) => s.cards[id]!.owner === owner && ownerZones(s, id).deck.includes(id));
      if (step.to === 'deckBottom' && onDeck.length > 0) item.steps.unshift({ do: 'toDeckBottom', cardIds: onDeck });
      else if (step.to === 'deckTop' && onDeck.length > 1) item.steps.unshift({ do: 'toDeckTop', cardIds: onDeck });
      return;
    }

    case 'battleLevelUnblock':
      if (s.battle && s.cards[s.battle.attackerId]?.owner === me) s.battle.levelUnblock = me;
      return;

    case 'when': {
      const ok = holds(step.if);
      // Critical Hit / Double Hit: แจ้งหน้าเว็บ (ไม่กระทบ state)
      if (ok && step.if && 'uTriggerCard' in step.if) emit(ctx, { type: 'uTriggerBonus', cardId: self, bonus: 'critical' });
      if (ok && step.if && 'uTriggerHitsAtLeast' in step.if) emit(ctx, { type: 'uTriggerBonus', cardId: self, bonus: 'double' });
      if (ok && step.if && 'rush' in step.if) {
        item.inRush = (item.inRush ?? 0) + 1;
        item.steps.unshift(...step.steps, { do: 'rushEnd' });
        const col = step.if.rush.color;
        const atk = s.battle?.attackerId;
        if (atk && s.turnPlayer === me && s.cards[atk]?.owner === me && (atk === self || s.cards[atk]!.braves.includes(item.sourceId)) && (col === 'white' || col === 'green')) {
          const batch = newBatch(ctx);
          for (const id of [...s.players[me].field]) queueTriggers(ctx, id, col === 'white' ? 'allyRushWhite' : 'allyRushGreen', batch, { subject: atk });
        }
        return;
      }
      // เบรฟที่ "เมื่อถูกอัญเชิญ" ทั้งบรรทัดเป็น [รวมร่าง] แต่ลงในรูปแบบสปิริต = เอฟเฟกต์ไม่ได้ทำงาน
      // → คู่แข่งเปิดเบิร์ส "หลังจากเอฟเฟกต์เมื่อถูกอัญเชิญทำงาน" ไม่ได้ (ทางการ Q20338 คาร์ดินัล-ซัน)
      if (!ok && !step.else?.length && item.onSummon && item.ran === 1 && item.steps.length === 0 && step.if && ('selfBraved' in step.if || Object.keys(step.if).some((k) => k.startsWith('summonedFrom')))) item.declined = true; // summonedFrom… = อัญเชิญจากที่อื่น เอฟเฟกต์ไม่ทำงาน (Q12098)
      item.steps.unshift(...(ok ? step.steps : (step.else ?? [])));
      return;
    }

    case 'chooseBattleBlocker': {
      const b = s.battle;
      if (!b || b.blockers.length <= 1) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริต/อัลติเมทของคู่แข่งที่จะต่อสู้ด้วย (1 ตัว)', candidates: [...b.blockers], step });
      return;
    }

    case 'exileTrashType': {
      const TYPES = [
        ['spirit', 'สปิริต'],
        ['ultimate', 'อัลติเมท'],
        ['brave', 'เบรฟ'],
        ['nexus', 'เน็กซัส'],
        ['magic', 'เมจิค'],
      ] as const;
      if (!step.type) {
        // ระบุประเภท (ระบุได้ทุกประเภท แม้ในแทรชไม่มี)
        item.steps.unshift({
          do: 'chooseOne',
          prompt: 'ระบุประเภทการ์ด: การ์ดประเภทนั้นทั้งหมดในแทรชของผู้เล่นทุกคนถูกนำออกจากเกม',
          options: TYPES.map(([t, label]) => ({ label: `ระบุ "${label}"`, steps: [{ do: 'exileTrashType' as const, type: t }] })),
        });
        return;
      }
      for (const pl of PLAYERS) {
        // การ์ดที่ไม่รับผลเอฟเฟกต์ขณะอยู่ในแทรช (เทปเปคิวอลล์ ฯลฯ) ไม่ถูกนำออก
        const ids = myTrash(s, pl).filter((id) => db.get(s.cards[id]!.cardNo).type === step.type && inTrashOk(id));
        if (ids.length === 0) continue;
        s.players[pl].trashCards = s.players[pl].trashCards.filter((id) => !ids.includes(id));
        emit(ctx, { type: 'cardsExiled', player: pl, cardIds: ids });
      }
      return;
    }

    case 'setBurstFromField': {
      if (burstReplaceLocked(s, db, me)) return;
      // BS27 อินุวัชเชอร์: "สามารถเซ็ทสปิริตนี้เป็นเบิร์ส เพื่อ…" (ถามที่ chooseOne แล้ว)
      if (step.self) {
        if (onField(ctx, self) && spiritLike(self) && setFieldBurst(ctx, me, self) && step.then) item.steps.unshift(...step.then);
        return;
      }
      const candidates = s.players[me].field.filter((id) => spiritLike(id) && matchesFilter(s, db, id, step.filter));
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริตของเราที่จะนำไปเซ็ทเบิร์ส (ไม่เซ็ทก็ได้)', candidates, optional: true, step });
      return;
    }

    case 'battleImmune':
      if (s.battle && onField(ctx, self) && (s.battle.attackerId === self || s.battle.blockers.includes(self))) {
        s.battle.immune = [...(s.battle.immune ?? []), { cardId: self, types: step.types }];
      }
      return;

    case 'unblockableByBpAtMostSubject':
      if (s.battle && s.battle.attackerId === item.subjectId) s.battle.blockBpBan = true;
      return;

    case 'ifExhaustedAtLeast':
      if ((item.exhaustedCount ?? 0) >= step.n) item.steps.unshift(...step.steps);
      return;

    case 'soulFromTrashToSelf': {
      const p = s.players[me];
      const soul = p.trashCores.find((c) => s.cores[c]!.isSoul);
      if (!soul || !onField(ctx, self)) return;
      removeFrom(p.trashCores, soul);
      s.cards[self]!.cores.push(soul);
      emit(ctx, { type: 'soulFromTrash', cardId: self });
      if (step.then) item.steps.unshift(...step.then);
      return;
    }

    case 'exhaustOpponentTotalCost': {
      const candidates = s.players[opp].field.filter(
        (id) => spiritLike(id) && s.cards[id]!.state === 'refresh' && fieldCost(s, db, id) <= step.maxTotal && hits(id),
      );
      if (candidates.length === 0 || step.final) return;
      askBudget(ctx, item, candidates, step, `เลือกสปิริตของคู่แข่งที่จะเสื่อมสภาพ (คอสต์รวมไม่เกิน ${step.maxTotal})`, 'คอสต์', step.maxTotal, (id) => fieldCost(s, db, id));
      return;
    }

    case 'opponentMagicGemColorThisTurn':
      s.magicGemColorBans = [...(s.magicGemColorBans ?? []), { player: opp, turn: s.turn }];
      return;

    case 'braveFieldOntoUltimate': {
      // อัลติเมทของเราที่ไม่ได้รวมร่าง และเบรฟใบนี้รวมร่างได้ (เงื่อนไขรวมร่างตามปกติ)
      const hostsFor = (braveId: string) =>
        s.players[me].field.filter(
          (id) =>
            id !== braveId &&
            // BS35 หอกเพลิงระเบิดพลัง: สปิริตของเราที่ตรงตัวกรอง (รวมร่างอยู่แล้วก็ได้ ถ้ายังรวมร่างเพิ่มได้)
            (step.hostFilter
              ? spiritLike(id) && matchesFilter(s, db, id, step.hostFilter)
              : (step.ontoSelf ? id === self : db.get(s.cards[id]!.cardNo).type === 'ultimate') && s.cards[id]!.braves.length === 0) &&
            braveHostsFor(ctx, me, braveId).includes(id),
        );
      if (step.thenIf && !holds(step.thenIf)) return;
      if (!step.braveId) {
        // เบรฟของเราบนฟิลด์: อยู่เดี่ยวเป็นสปิริต หรือรวมร่างกับการ์ดอื่นอยู่
        const braves = [
          ...s.players[me].field.filter((id) => db.get(s.cards[id]!.cardNo).type === 'brave'),
          ...s.players[me].field.flatMap((id) => s.cards[id]!.braves),
        ].filter((id) => matchesFilter(s, db, id, step.filter) && hostsFor(id).length > 0);
        if (braves.length === 0) return;
        ask(ctx, item, { kind: 'card', prompt: 'เลือกเบรฟของเราบนฟิลด์ที่จะย้ายไปรวมร่างกับอัลติเมท', candidates: braves, optional: true, skipLabel: 'ไม่ย้าย', step });
        return;
      }
      const hosts = hostsFor(step.braveId);
      if (hosts.length === 0) return;
      ask(ctx, item, {
        kind: 'card',
        prompt: `${db.get(s.cards[step.braveId]!.cardNo).name}: เลือก${step.hostFilter ? 'สปิริต' : 'อัลติเมท'}ที่จะรวมร่าง`,
        candidates: hosts,
        ...(step.hostOptional ? { optional: true, skipLabel: 'ไม่รวมร่าง' } : {}),
        step,
      });
      return;
    }

    case 'refreshSpiritBrave': {
      // BS35 หอกเพลิงระเบิดพลัง: เบรฟในรูปแบบสปิริต (อยู่เดี่ยวบนสนาม) ของเรา
      const braves = s.players[me].field.filter((id) => db.get(s.cards[id]!.cardNo).type === 'brave' && !isImagine(db.get(s.cards[id]!.cardNo)) && matchesFilter(s, db, id, step.filter));
      if (braves.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกเบรฟในรูปแบบสปิริตของเราที่จะฟื้นสภาพ', candidates: braves, optional: true, skipLabel: 'ไม่ใช้', step });
      return;
    }

    case 'hammerImpact': {
      // เปิดดูเบิร์สของคู่แข่ง (ไม่มีเบิร์ส = เปิดไม่ได้ ไม่เกิดผล) แล้วนำกลับไปเซ็ทตามเดิม
      const burst = s.players[opp].burst;
      if (!burst) return;
      emit(ctx, { type: 'cardsRevealed', player: opp, cardIds: [burst] });
      const colors = db.get(s.cards[burst]!.cardNo).colors;
      item.destroyNoEffects = true;
      item.steps.unshift(
        { do: 'destroyChosenOpponent', filter: { types: ['spirit', 'brave'], notColors: colors } },
        { do: 'destroyChosenOpponent', filter: { types: ['nexus'], notColors: colors } },
      );
      return;
    }

    case 'pickContinuingAttacker': {
      const cb = s.battle?.continuedBraves;
      if (!cb || cb.host !== step.host) return;
      const ids = cb.ids.filter((id) => s.players[me].field.includes(id));
      if (ids.length < 2) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกเบรฟที่จะต่อสู้ต่อ (ต่อสู้ได้ 1 ใบ · ใบอื่นอยู่บนสนามในรูปแบบเสื่อมสภาพ)', candidates: ids, step });
      return;
    }

    case 'moveSourceBrave': {
      const brave = item.sourceId;
      const host = braveHostOf(s, brave);
      if (!host) return;
      // คอสต์/เผ่า/ไม่สนเงื่อนไขรวมร่าง ตรวจใน braveFits (คอสต์บนสนาม)
      const candidates = s.players[me].field.filter(
        (id) =>
          id !== host &&
          braveFits(db.get(s.cards[brave]!.cardNo), db.get(s.cards[id]!.cardNo), { state: s, db, hostId: id, braveId: brave }) &&
          braveRoom(s, db, id, brave),
      );
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริตของเราที่จะให้เบรฟนี้ไปรวมร่าง (ไม่ย้ายก็ได้)', candidates, optional: true, step });
      return;
    }

    case 'forceAttackChosen': {
      // noHolder (ไม่ต้องโจมตีมาที่การ์ดนี้) = ใช้จากเมจิคได้ (BS35 มาจิกโรป)
      if (!step.noHolder && !onField(ctx, self)) return;
      const candidates = s.players[opp].field.filter((id) => spiritLike(id) && canAttackWith(s, db, id) && hits(id) && !(step.picked ?? []).includes(id));
      if (candidates.length === 0) return;
      if (step.any) {
        ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริตของคู่แข่งที่ต้องโจมตีถ้าทำได้ในเทิร์นนี้ (กี่ตัวก็ได้)', candidates, optional: true, skipLabel: 'พอแล้ว', step });
        return;
      }
      ask(ctx, item, { kind: 'card', prompt: step.noHolder ? 'เลือกสปิริตของคู่แข่งที่ต้องโจมตีถ้าทำได้ (ไม่เลือกก็ได้)' : 'เลือกสปิริตของคู่แข่งที่ต้องโจมตีมาที่สปิริตนี้เป็นใบแรก (ไม่เลือกก็ได้)', candidates, optional: true, step });
      return;
    }

    case 'lifeShieldThisTurn':
      s.lifeShields = [
        ...(s.lifeShields ?? []).filter((l) => l.turn === s.turn),
        { player: me, minCost: step.minCost ?? 0, turn: s.turn, ...(step.maxCost !== undefined ? { maxCost: step.maxCost } : {}), ...(step.spiritsOnly ? { spiritsOnly: true as const } : {}), ...(step.braved ? { braved: true as const } : {}), ...(step.costs ? { costs: step.costs } : {}), ...(step.refreshedOnly ? { refreshedOnly: true as const } : {}), ...(step.all ? { all: true as const } : {}), ...(step.maxAttackerCores !== undefined ? { maxAttackerCores: step.maxAttackerCores } : {}) },
      ];
      emit(ctx, {
        type: 'lifeShield',
        player: me,
        minCost: step.minCost ?? 0,
        ...(step.maxCost !== undefined ? { maxCost: step.maxCost } : {}),
        ...(step.refreshedOnly ? { refreshedOnly: true as const } : {}),
        ...(step.braved ? { braved: true as const } : {}),
        ...(step.costs ? { costs: [...step.costs] } : {}),
        ...(step.maxAttackerCores !== undefined ? { maxAttackerCores: step.maxAttackerCores } : {}),
        ...(step.all ? { all: true as const } : {}),
      });
      return;

    case 'kageSet': {
      if (!onField(ctx, step.cardId)) return;
      s.cards[step.cardId]!.kageTurn = s.turn;
      const target = s.queue.find((q) => q.kageForce && !q.kageForce.kage);
      if (target?.kageForce) target.kageForce.kage = step.cardId;
      return;
    }

    case 'symbolsZeroThisTurn':
      s.symbolsZero = { turn: s.turn, minSymbols: step.minSymbols };
      return;

    // ---------------- BS13
    case 'handCostSetBattle':
      if (s.battle) s.battle.handCostSet = [...(s.battle.handCostSet ?? []), { player: me, filter: step.filter, cost: step.cost }];
      return;

    case 'refreshChosen':
      if (item.chosenId && onField(ctx, item.chosenId) && s.cards[item.chosenId]!.state === 'exhausted') refreshByEffect(ctx, item.chosenId, self);
      return;

    case 'destroyOwnForReturn': {
      const candidates = s.players[me].field.filter((id) => spiritLike(id));
      const n = step.count ?? 0;
      // ตัวที่เอฟเฟกต์นี้ทำลายนำกลับขึ้นมือไม่ได้ (Q25428: วางลงแทรชหลังเอฟเฟกต์นำกลับขึ้นมือทำงานจบ)
      const backFilter = step.destroyed?.length ? { ...step.filter, excludeIds: [...(step.filter.excludeIds ?? []), ...step.destroyed] } : step.filter;
      const back = myTrash(s, me).filter((id) => matchesFilter(s, db, id, backFilter) && inTrashOk(id));
      if (candidates.length === 0) {
        if (n > 0) for (let i = 0; i < n; i++) item.steps.unshift(step.each ? { ...step.each } : { do: 'returnFromTrash', filter: backFilter });
        return;
      }
      ask(ctx, item, {
        kind: 'card',
        prompt: `เลือกสปิริตของเราที่จะทำลาย (ทำลายแล้ว ${n} ตัว · การ์ดสปิริตในแทรช ${back.length} ใบ) หรือหยุด`,
        candidates,
        optional: true,
        skipLabel: n > 0 ? 'พอแล้ว' : 'ไม่ทำลาย',
        step,
      });
      return;
    }

    // ---------------- BS14 ม่วง
    // ---------------- BS15 ฟ้า
    case 'doubleBpSelf':
      // จนจบการต่อสู้นี้: BP+ เท่ากับ BP ตอนนี้
      if (onField(ctx, self)) s.cards[self]!.battleBp = (s.cards[self]!.battleBp ?? 0) + currentBp(s, db, self);
      return;

    case 'forceBlockChosen': {
      const cands = s.players[opp].field.filter((id) => matchesFilter(s, db, id, step.filter) && hits(id));
      if (cands.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริตของคู่แข่ง: ในเทิร์นนี้ต้องป้องกันด้วยสปิริตนั้นถ้าทำได้', candidates: cands, optional: true, skipLabel: 'ไม่เลือก', step });
      return;
    }

    // ---------------- BS15 เหลือง
    case 'revealTopSummonOrHand':
      // BS23 เจมิไนซ์: เปิดใบบนสุด 1 ใบ สปิริต/เบรฟ = อัญเชิญไม่จ่ายคอสต์ · อื่น ๆ = ขึ้นมือ
      item.steps.unshift({ do: 'revealSummon', count: 1, filter: step.filter, max: 1, rest: 'hand' });
      return;

    case 'revealTopIf': {
      const p = s.players[me];
      const top = p.deck[0];
      if (!top) return;
      emit(ctx, { type: 'cardsRevealed', player: me, cardIds: [top] });
      if (matchesFilter(s, db, top, step.filter)) item.steps.unshift(...step.then);
      // หลังจากนั้นนำการ์ดที่เปิดขึ้นมือ (ชโตรม-ไฮด์: เอฟเฟกต์ที่ไม่ใช่สีฟ้าเพิ่มการ์ดในมือจากเด็คไม่ได้ = อยู่บนสุดเด็คตามเดิม)
      if (!gainLocked(ctx, item.sourceId)) {
        removeFrom(p.deck, top);
        p.hand.push(top);
        emit(ctx, { type: 'cardToHand', player: me, cardId: top, from: 'deck' });
      }
      return;
    }

    // ---------------- BS23
    case 'noLifeDamageWhileRefreshed':
      if (s.battle && s.battle.attackerId === self) s.battle.noLifeIfRefreshed = self;
      return;

    case 'symbolCompareLife': {
      // ดราโกนิก-ทอรัส / เบรฟทอรัส: เทียบจำนวนเจ็มกับผู้ป้องกัน ต่อเจ็มที่มากกว่า 1 เม็ด = ไลฟ์คู่แข่ง 1 เม็ดไปรีเสิร์ฟ
      const b = s.battle;
      if (!b || b.attackerId !== self || !onField(ctx, self)) return;
      const blocker = b.blockers.find((x) => onField(ctx, x));
      if (!blocker) return;
      let mine = cardSymbolTotal(s, db, self);
      if (step.bonus && (!step.bonusLevels || step.bonusLevels.includes(cardLevel(s, db, self)))) mine += countPer(ctx, item, step.bonus);
      const diff = mine - cardSymbolTotal(s, db, blocker);
      const dest = step.to ?? 'reserve';
      if (diff > 0 && !guardedLifeLoss(ctx, opp, diff, me, dest, item.sourceId) && !loseLife(ctx, opp, diff, me, dest, false, { bySource: item.sourceId })) queueLifeLostTriggers(ctx, opp, diff);
      return;
    }

    case 'battleOpponentCoresToVoid': {
      // แอสเคลปิโอซ (ป้องกัน): คอร์ทั้งหมดบนผู้โจมตีของคู่แข่งไปวอยด์ (โซลคอร์ไม่ไปวอยด์: กติกา 07)
      const atk = s.battle?.attackerId;
      if (!atk || !onField(ctx, atk) || s.cards[atk]!.owner === me || !hits(atk) || coreRemovalImmune(s, db, atk)) return;
      const n = s.cards[atk]!.cores.filter((c) => !s.cores[c]!.isSoul).length;
      if (n > 0) item.steps.unshift({ do: 'coresOff', cardId: atk, n, to: 'void', byOpponent: true, soul: false });
      return;
    }

    case 'buffSelfByChosenBp': {
      if (!onField(ctx, self) || !s.battle) return;
      const candidates = s.players[me].field.filter((id) => matchesFilter(s, db, id, step.filter));
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'ระบุการ์ดของเรา 1 ใบ: สปิริตนี้ BP+ เท่ากับ BP ของการ์ดนั้น', candidates, step });
      return;
    }

    case 'refreshStepPick': {
      const candidates = step.ids.filter((id) => s.players[me].field.includes(id) && s.cards[id]!.state === 'exhausted');
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'รีเฟรชสเต็ป: เลือกสปิริตที่ไม่ได้รวมร่าง 1 ตัวที่จะฟื้นสภาพ', candidates, step });
      return;
    }

    case 'ultBlockedLifeThisTurn':
      s.ultBlockedLife = [...(s.ultBlockedLife ?? []).filter((m) => m.turn === s.turn), { player: me, turn: s.turn, sourceId: item.sourceId }];
      return;

    case 'battleNoBpDestroyChosen': {
      if (!s.battle) return;
      const candidates = s.players[me].field.filter((id) => spiritLike(id) && matchesFilter(s, db, id, step.filter));
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริตของเรา 1 ตัวที่จะไม่ถูกทำลายจากการเทียบ BP ในการต่อสู้นี้', candidates, step });
      return;
    }

    case 'battleIndestructibleSelf':
      if (s.battle && onField(ctx, self)) s.battle.noDestroy = [...(s.battle.noDestroy ?? []), self];
      return;

    case 'uTriggerCostUnblock': {
      // สปิริตคู่แข่งคอสต์ไม่เกิน N ป้องกันไม่ได้ (อัลติเมท / สปิริตคอสต์สูงกว่ายังป้องกันได้)
      const n = item.uTriggerCost ?? 0;
      if (s.battle && s.battle.attackerId === self) s.battle.blockFilter = { anyOf: [{ types: ['ultimate'] }, { minCost: n + 1 }] };
      return;
    }

    case 'magicBounceLifeThisTurn':
      s.magicBounceLife = { player: me, turn: s.turn };
      return;

    case 'battleNoCompare':
      if (s.battle) s.battle.noCompare = true;
      return;

    case 'battleAsUnblocked':
      if (s.battle && step.belowAttackerBp) s.battle.asUnblockedBelowAtk = true;
      else if (s.battle && step.maxBlockerBp !== undefined) s.battle.asUnblockedMaxBp = Math.max(s.battle.asUnblockedMaxBp ?? 0, step.maxBlockerBp);
      else if (s.battle) s.battle.asUnblocked = true;
      return;

    case 'battleLifeShield':
      if (s.battle) s.battle.lifeShield = step.opponent ? opp : me;
      return;

    case 'markBraveUsed': {
      const bc = s.cards[step.braveId];
      if (!bc) return;
      bc.usedThisTurn.push(step.source);
      const bab = db.get(bc.cardNo).abilities.find((a) => a.kind === 'uTriggerHitReplace' && a.source === step.source);
      if (bab?.kind === 'uTriggerHitReplace' && bab.onceByName) s.usedOncePerTurn = [...(s.usedOncePerTurn ?? []), onceKey(s, db, step.braveId, '@hitrep' + step.source)];
      return;
    }

    case 'battleDestroyOnLifeHit': {
      if (!s.battle) return;
      const hitBy = s.battle.lifeHitBy;
      // เบิร์สถูกสั่งใช้หลังไลฟ์ลด (ไดเมนชันชิลด์): ทำลายผู้โจมตีที่ทำให้ไลฟ์ลดทันที
      if (hitBy && s.cards[hitBy]?.owner === opp && s.players[opp].field.includes(hitBy) && matchesFilter(s, db, hitBy, step.filter) && hits(hitBy)) {
        destroyRecorded(ctx, item, hitBy, me, { bySource: item.sourceId, effect: true });
        return;
      }
      s.battle.destroyOnLifeHit = { player: me, sourceId: item.sourceId, filter: step.filter };
      return;
    }

    case 'braveOntoSelfFromField': {
      if (!onField(ctx, self) || s.cards[self]!.braves.length > 0) return;
      const selfDef = db.get(s.cards[self]!.cardNo);
      const fits = (b: string) => {
        const bd = db.get(s.cards[b]!.cardNo);
        return bd.type === 'brave' && matchesFilter(s, db, b, step.filter) && braveFits(bd, selfDef, { state: s, db, hostId: self, braveId: b }) && braveRoom(s, db, self, b);
      };
      const candidates = [
        ...s.players[me].field.filter((id) => id !== self && fits(id)),
        ...s.players[me].field.filter((id) => id !== self).flatMap((id) => s.cards[id]!.braves.filter(fits)),
      ];
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกเบรฟของเราบนฟิลด์ที่จะนำมารวมร่างกับสปิริตนี้', candidates, optional: true, skipLabel: 'ไม่ใช้', step });
      return;
    }

    case 'attackerCoresDownToOne': {
      const atk = s.battle?.attackerId;
      if (!atk || s.cards[atk]?.owner !== opp || !s.players[opp].field.includes(atk) || !matchesFilter(s, db, atk, step.filter)) return;
      if (s.cards[atk]!.cores.length <= 1 || !hits(atk) || coreRemovalImmune(s, db, atk)) return;
      item.steps.unshift({ do: 'coresOff', cardId: atk, n: s.cards[atk]!.cores.length - 1, to: 'reserve', byOpponent: true });
      return;
    }

    case 'ownLifeToTrashAny': {
      const life = s.players[me].life.length;
      if (step.n === undefined) {
        if (life === 0) return;
        const options = [
          ...Array.from({ length: life }, (_, i) => ({ label: `นำคอร์ไลฟ์ ${i + 1} เม็ดไปแทรช`, steps: [{ ...step, n: i + 1 } as Step] })),
          { label: 'ไม่ใช้', steps: [] as Step[] },
        ];
        item.steps.unshift({ do: 'chooseOne', options });
        return;
      }
      const n = Math.min(step.n, life);
      if (n <= 0) return;
      if (loseLife(ctx, me, n, opp, 'trash', false, { selfOnly: true })) return;
      item.steps.unshift(...Array.from({ length: n }, () => step.then));
      return;
    }

    case 'battleLossRevenge':
      if (s.battle && s.battle.attackerId === self) s.battle.lossRevenge = [...(s.battle.lossRevenge ?? []), self];
      return;

    case 'skipUTriggerThisBattle':
      if (s.battle) s.battle.uTriggerSkip = self;
      return;

    case 'ownLifeToVoid': {
      // BS30 ไฟเอล: จ่ายด้วยคอร์ไลฟ์ของเราไปวอยด์
      const n = Math.min(step.count, s.players[me].life.length);
      if (n > 0) loseLife(ctx, me, n, opp, step.to ?? 'void', false, { selfOnly: true, ...(step.noBurst ? { noBurst: true } : {}) });
      return;
    }

    case 'swapOpponentCores': {
      const candidates = s.players[opp].field.filter((id) => spiritLike(id) && id !== step.first && hits(id) && oppCoreFree(id));
      if (step.first ? !onField(ctx, step.first) || candidates.length === 0 : candidates.length < 2) return;
      ask(ctx, item, { kind: 'card', prompt: step.first ? 'เลือกสปิริต/อัลติเมทของคู่แข่งตัวที่ 2 (สลับคอร์ทั้งหมด)' : 'เลือกสปิริต/อัลติเมทของคู่แข่ง 2 ตัวที่จะสลับคอร์ทั้งหมด (ตัวที่ 1)', candidates, step });
      return;
    }

    case 'triggerAllyDeathEffect': {
      // BS35 เกรย์ซัส: สปิริตของเรา (รวมตัวนี้) ที่มีเอฟเฟกต์ "เมื่อสูญสลาย/ถูกทำลายโดยคู่แข่ง" ที่เลเวลตอนนี้ใช้ได้
      const candidates = s.players[me].field.filter((id) => spiritLike(id) && deathEffectOf(ctx, id) !== null);
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริตของเราที่จะให้เอฟเฟกต์ "เมื่อสูญสลาย/ถูกทำลายโดยคู่แข่ง" ทำงาน (ไม่ต้องสูญสลาย/ถูกทำลาย)', candidates, optional: true, skipLabel: 'ไม่ใช้', step });
      return;
    }

    case 'staySelfFromWaiting': {
      // BS35 ซอน-ซาร์ก: การ์ดนี้รอลงแทรชอยู่ (ถูกทำลาย/สูญสลาย) = กลับขึ้นสนามในรูปแบบฟื้นสภาพ คอร์ที่อยู่บนการ์ดยังอยู่ + คอร์จากวอยด์
      const c = s.cards[step.subject ? (item.subjectId ?? '') : item.sourceId];
      if (!c || !c.waiting || c.waiting.detached || !(s.depleting ?? []).includes(c.id)) return;
      s.depleting = s.depleting!.filter((x) => x !== c.id);
      if (s.depleting.length === 0) s.depleting = undefined;
      delete c.waiting;
      s.players[c.owner].field.push(c.id);
      // "คงอยู่บนสนาม" = ไม่ได้ออกจากสนามจริง (ルールマニュアル エターナル よくある質問: 待機状態 → フィールドに残る) → ยังโจมตี/ป้องกันต่อ
      // (ผู้เล่นรายงาน 86.9.1 โรเซตต์ · เจ้าของโปรเจกต์สั่งให้ตรงทางการ) · ยกเว้น [Stampede] ระบุผู้ป้องกันตัวถัดไปไปแล้ว (Q59642: Stampede ทำก่อน = ตัวอื่นป้องกันแทน)
      const b = s.battle;
      if (b?.left?.includes(c.id) && !(b.chargeNext && b.blockers.includes(c.id))) {
        b.left = b.left.filter((x) => x !== c.id);
        if (b.left.length === 0) delete b.left;
      }
      if (!step.sameState) c.state = step.exhausted ? 'exhausted' : 'refresh';
      if (step.voidCores > 0) addVoidCores(ctx, me, c.id, step.voidCores);
      if (!step.exhausted && !step.sameState) emit(ctx, { type: 'cardRefreshed', cardId: c.id });
      return;
    }

    case 'opponentClearsOwnCores': {
      const candidates = s.players[opp].field.filter((id) => spiritLike(id) && !step.exclude?.includes(id) && s.cards[id]!.cores.length > 0 && matchesFilter(s, db, id, step.filter) && hits(id) && oppCoreFree(id));
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริต/อัลติเมทของตัวเอง 1 ตัว ที่จะส่งคอร์ทั้งหมดลงรีเสิร์ฟ', candidates, step }, opp);
      return;
    }

    case 'ownSpiritCoresToVoid': {
      const allies = s.players[me].field.filter((id) => spiritLike(id) && s.cards[id]!.cores.length > 0 && coreFree(id));
      const total = allies.reduce((n, id) => n + s.cards[id]!.cores.length, 0);
      const n = Math.min(step.count, total);
      if (n <= 0) return;
      const caps: Record<string, number> = {};
      for (const id of allies) caps[id] = s.cards[id]!.cores.length;
      ask(ctx, item, { kind: 'distribute', prompt: `นำคอร์ ${n} เม็ดจากสปิริต/อัลติเมทของเราไปวอยด์ (เงื่อนไขการใช้เมจิค)`, candidates: allies, caps, total: n, to: 'void', step });
      return;
    }

    case 'lifeGuardHand': {
      // BS29 รีแอคทีฟแบริเออร์: ทิ้งจากมือ → ไลฟ์ลดเพียง 1 → สามารถจ่ายคอสต์ใช้ [Flash] ของการ์ดนี้
      const id = step.cardId;
      if (!handCards(s, me).includes(id)) return;
      emitStatic(ctx, { cardId: id, source: 0 });
      removeFrom(s.players[me].hand, id);
      s.players[me].trashCards.push(id);
      emit(ctx, { type: 'discarded', player: me, cardId: id });
      s.lifeGuardCap = me;
      s.queue.splice(1, 0, { controller: me, sourceId: id, steps: [{ do: 'payToUseFlash' }], paidWithSoul: false, trashWhenDone: false });
      return;
    }

    case 'lifeGuardOutside': {
      // BS28 เรซซิ่งเพนตัน ฯลฯ: ทิ้งการ์ดนอกมือใบนี้ (ต้องยังอยู่นอกมือ) แล้วไลฟ์ไม่ลดครั้งนี้
      const id = step.cardId;
      if (!s.players[me].hand.includes(id) || !(s.shownCards ?? []).includes(id)) return;
      emitStatic(ctx, { cardId: id, source: 0 });
      removeFrom(s.players[me].hand, id);
      s.shownCards = (s.shownCards ?? []).filter((x) => x !== id);
      s.players[me].trashCards.push(id);
      emit(ctx, { type: 'discarded', player: me, cardId: id });
      s.lifeGuardUsed = me;
      return;
    }

    case 'lifeGuardMill': {
      // BS35 กลอเรียส-ชีพ: ทิ้งเด็คเรา count ใบ (โดยเอฟเฟกต์ของการ์ดนี้: trigger "ถูกทิ้งโดยเอฟเฟกต์ของ…") แล้วไลฟ์ไม่ลดครั้งนี้
      const deck = s.players[me].deck;
      if (deck.length < step.count) return;
      emitStatic(ctx, { cardId: item.sourceId, source: item.source ?? 0 });
      const ids = deck.splice(0, step.count);
      s.players[me].trashCards.push(...ids);
      emit(ctx, { type: 'milled', player: me, cardIds: ids });
      queueMilledAny(ctx, ids, item.sourceId);
      if (step.battle) {
        if (s.battle) s.battle.lifeGuard = 'used';
      } else s.lifeGuardUsed = me;
      return;
    }

    case 'swapFromHand': {
      // การ์ดต้นเหตุ (ในมือ) ต้องยังอยู่ในมือ · เป้า = สปิริตของเราที่ตรงตัวกรอง (ไม่รวมการ์ดที่รอลงแทรช)
      if (!handCards(s, me).includes(item.sourceId)) return;
      // BS19 เฟลมฟิลด์: ระหว่างมีผล สปิริตสลับกับการ์ดในมือไม่ได้ (Q25119)
      const candidates = s.players[me].field.filter((id) => spiritLike(id) && matchesFilter(s, db, id, step.filter) && !fieldLockSource(s, db, id, 'noBounce'));
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: `เลือกสปิริตของเราที่จะสลับกับ ${db.get(s.cards[item.sourceId]!.cardNo).name} (ในรูปแบบเดียวกัน)`, candidates, step });
      return;
    }

    case 'glowAllies': {
      for (const id of s.players[me].field) {
        if (effectsNegated(s, db, id) || !matchesFilter(s, db, id, step.filter)) continue;
        const t = db.get(s.cards[id]!.cardNo).abilities.find((a) => a.kind === 'textOnly');
        emitStatic(ctx, { cardId: id, source: t?.source ?? 0 });
      }
      return;
    }

    case 'eachRevealSummon': {
      // คู่แข่งก่อน แล้วเรา (ทำต่อจากเอฟเฟกต์นี้)
      const at = s.queue.indexOf(item);
      const mk = (p: PlayerId): QueuedEffect => ({ controller: p, sourceId: item.sourceId, steps: [{ do: 'revealSummon', count: 1, filter: step.filter, max: 1, rest: 'bottom' }], paidWithSoul: false, trashWhenDone: false, announce: false });
      s.queue.splice(at + 1, 0, mk(opp), mk(me));
      return;
    }

    case 'chosenAllyCoresToTrash': {
      const candidates = s.players[me].field.filter((id) => spiritLike(id) && s.cards[id]!.cores.length > 0 && matchesFilter(s, db, id, step.filter) && coreFree(id));
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริตของเราที่จะส่งคอร์ทั้งหมดไปแทรช', candidates, step });
      return;
    }

    case 'braveIdToHand': {
      const host = PLAYERS.flatMap((p) => s.players[p].field).find((id) => s.cards[id]!.braves.includes(step.braveId));
      if (!host) return;
      removeFrom(s.cards[host]!.braves, step.braveId);
      ownerZones(s, step.braveId).hand.push(step.braveId);
      emit(ctx, { type: 'bounced', player: s.cards[step.braveId]!.owner, cardId: step.braveId });
      checkDepletion(ctx);
      return;
    }

    case 'lockFilterThisTurn':
      s.filterLocks = [...(s.filterLocks ?? []).filter((l) => l.turn === s.turn), { turn: s.turn, filter: step.filter, sourceId: item.sourceId }];
      return;

    case 'debuffBattleFoes': {
      // BS30 เชดาร์: ในการต่อสู้นี้ ฝ่ายตรงข้ามที่ต่อสู้กับการ์ดนี้ BP-N (ป้องกันทีหลังก็โดน)
      if (!s.battle) return;
      s.battle.foeDebuff = [...(s.battle.foeDebuff ?? []), { player: opp, amount: step.amount }];
      return;
    }

    case 'debuffAllOpponent': {
      // BS28 คาน่อน: ในเทิร์นนี้ ทั้งหมด BP- (ไม่ใช่การเล็งเป้า) แล้วทำลายตัวที่กลายเป็น BP0
      const targets = s.players[opp].field.filter((id) => spiritLike(id) && matchesFilter(s, db, id, step.filter) && hits(id));
      const zero: string[] = [];
      // "ในเทิร์นนี้ …ทั้งหมด" = ตัวที่ลงสนามหลังเอฟเฟกต์ทำงานก็โดน (turnBuffs.opp คิดใน currentBp · ผู้เล่นรายงาน 86.9.1: เอแคลร์-ชิฟฟอน)
      const wholeTurn = !(step.untilBattleEnd && s.battle);
      if (wholeTurn) s.turnBuffs = [...(s.turnBuffs ?? []).filter((b) => b.turn === s.turn), { player: opp, turn: s.turn, amount: -step.amount, filter: step.filter, sourceId: item.sourceId, opp: true }];
      for (const id of targets) {
        if (!wholeTurn) s.cards[id]!.battleBp = (s.cards[id]!.battleBp ?? 0) - step.amount;
        emit(ctx, { type: 'bpBuffed', cardId: id, amount: -step.amount });
        if (currentBp(s, db, id) <= 0) zero.push(id);
      }
      if (zero.length > 0 && s.bpZeroTurn !== s.turn) queueFirstBpZero(ctx, opp, zero[0]!);
      if (zero.length > 0) s.bpZeroTurn = s.turn;
      // จำการ์ดที่ทำลาย (เอแคลร์-ชิฟฟอน: "ต่อสปิริตที่ถูกทำลาย 1 ตัว จั่ว 1 ใบ" = CountPer destroyedByThis · ผู้เล่นแจ้ง 86.8.4)
      if (step.destroyAtZero || destroyOppAtZeroSource(s, db, me)) destroyAllRecorded(ctx, item, zero.filter((id) => onField(ctx, id)), me, { bySource: item.sourceId, effect: true });
      exhaustAtZero(ctx, me, zero);
      deckTopAtZero(ctx, item, me, zero);
      return;
    }

    case 'rearrangeOpponentCores': {
      // BS28 บับบลี่คอนฟิวส์: ระบุ count ตัวก่อน (ทีละตัว) แล้วถามว่าจะจัดคอร์ใหม่ไหม
      const picked = (step.picked ?? []).filter((id) => onField(ctx, id));
      if (picked.length < step.count) {
        const candidates = s.players[opp].field.filter((id) => spiritLike(id) && matchesFilter(s, db, id, step.filter) && !picked.includes(id) && hits(id) && oppCoreFree(id));
        if (candidates.length > 0) {
          ask(ctx, item, { kind: 'card', prompt: `ระบุสปิริต/อัลติเมทของคู่แข่ง (${picked.length + 1}/${step.count})`, candidates, step: { ...step, picked } });
          return;
        }
      }
      if (picked.length < 2) return;
      const total = picked.reduce((n, id) => n + s.cards[id]!.cores.length, 0);
      const caps: Record<string, number> = {};
      for (const id of picked) caps[id] = total - (picked.length - 1);
      ask(ctx, item, { kind: 'distribute', prompt: `จัดคอร์ ${total} เม็ดของสปิริต/อัลติเมทที่ระบุใหม่ (ตัวละอย่างน้อย 1 เม็ด)`, candidates: picked, caps, total, to: 'place', step: { ...step, picked } });
      return;
    }

    case 'activateBunshinAll': {
      // BS17 ไนท์ไอบิส: Bunshin ของสปิริตทุกตัวของเรา (ตามลำดับบนสนาม)
      const steps: Step[] = [];
      for (const id of s.players[me].field) {
        const b = bunshinOf(ctx, id);
        if (b > 0) steps.push({ do: 'bunshin', max: b });
      }
      item.steps.unshift(...steps);
      return;
    }

    case 'cloneStack': {
      const sub = item.subjectId;
      if (!sub || !onField(ctx, sub) || !s.battle) return;
      const candidates = s.players[me].field.filter((id) => id !== sub && s.cards[id]!.cardNo === 'SMP-BUNSHIN' && s.cards[id]!.state === 'refresh');
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกสปิริตร่างแยกที่ฟื้นสภาพของเรา 1 ตัวมาซ้อน', candidates, step, optional: true, skipLabel: 'ไม่ใช้' });
      return;
    }

    case 'activateBunshin': {
      // BS15 แชโดว์ลีฟ: Bunshin ของสปิริตของเราที่เลเวลตอนนี้ใช้ได้ (ใช้จำนวนสูงสุด)
      let max = 0;
      for (const id of s.players[me].field) {
        const b = bunshinOf(ctx, id);
        if (b > max) max = b;
      }
      if (max > 0) item.steps.unshift({ do: 'bunshin', max });
      return;
    }

    case 'curseResolve': {
      // BS21 ถ้ำโลงศพมืดมิด: Curse แบบ "เมื่อป้องกัน" = ทำลายผู้โจมตีที่ยังอยู่บนสนาม
      if (step.attacker) {
        const atk = s.battle?.attackerId;
        if (!atk || s.cards[atk]?.owner !== opp || !s.players[opp].field.includes(atk) || !isSpiritCard(s, db, atk)) return;
        item.steps.unshift({ do: 'destroyChosenOpponent', filter: { types: ['spirit', 'brave'], onlyIds: [atk] } });
        return;
      }
      // Curse: ผู้ป้องกัน (สปิริต) ตอนตัดสินผลที่ยังอยู่บนสนาม เลือกทำลาย 1 ตัว
      const ids = (s.battle?.blockersAtResolve ?? []).filter((id) => s.cards[id]?.owner === opp && s.players[opp].field.includes(id) && (!step.filter || matchesFilter(s, db, id, step.filter)));
      if (ids.length === 0) return;
      item.steps.unshift({ do: 'destroyChosenOpponent', filter: { types: ['spirit', 'brave'], onlyIds: ids } });
      return;
    }

    case 'discardOpponentShown': {
      const shown = (s.shownCards ?? []).filter((id) => s.players[opp].hand.includes(id));
      if (step.count < 1 || shown.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกการ์ดที่วางแสดงนอกมือของคู่แข่ง 1 ใบที่จะทิ้ง', candidates: shown, step });
      return;
    }

    case 'allyCoreToLife': {
      // โซลคอร์ไปไลฟ์ไม่ได้ (เจ้าของโปรเจกต์กำหนด: ต้องมีเอฟเฟกต์ระบุ) = เฉพาะการ์ดที่มีคอร์ธรรมดา
      const cands = (step.self ? (onField(ctx, self) ? [self] : []) : s.players[me].field).filter((id) => s.cards[id]!.cores.some((c) => !s.cores[c]!.isSoul) && matchesFilter(s, db, id, step.filter) && coreFree(id));
      if (cands.length === 0) return;
      if (cands.length === 1) {
        coreToLife(ctx, me, cands[0]!);
        return;
      }
      ask(ctx, item, { kind: 'card', prompt: 'เลือกการ์ดที่จะนำคอร์ 1 เม็ดมาวางที่ไลฟ์', candidates: cands, step });
      return;
    }

    // ---------------- BS13 หกเทพพิสุทธิ์
    case 'opponentAllCoresToTrash': {
      // เดธ-กัล-วาดอส: คอร์ทั้งหมด (รวมโซลคอร์) บนสปิริต/อัลติเมทของคู่แข่งลงแทรชคู่แข่ง
      const steps: Step[] = [];
      for (const id of s.players[opp].field) {
        if (s.cards[id]!.cores.length === 0 || !matchesFilter(s, db, id, step.filter) || !hits(id)) continue;
        steps.push({ do: 'coresOff', cardId: id, n: s.cards[id]!.cores.length, to: 'trash', byOpponent: true, soul: true });
      }
      item.steps.unshift(...steps);
      return;
    }

    case 'swapLifeSoulSelf': {
      const p = s.players[me];
      const soul = p.life.find((c) => s.cores[c]?.isSoul);
      const card = s.cards[self];
      const norm = card && onField(ctx, self) ? card.cores.find((c) => !s.cores[c]?.isSoul) : undefined;
      if (!soul || !norm || !card) return;
      p.life[p.life.indexOf(soul)] = norm;
      card.cores[card.cores.indexOf(norm)] = soul;
      emit(ctx, { type: 'coresMoved', player: me, count: 2 });
      item.steps.unshift(...step.then);
      return;
    }
    case 'summonOppTrashFree': {
      const candidates = s.players[opp].trashCards.filter((id) => db.get(s.cards[id]!.cardNo).type === 'spirit' && matchesFilter(s, db, id, step.filter) && effectSummonConditionOk(s, db, id));
      if (candidates.length === 0) return;
      ask(ctx, item, { kind: 'card', prompt: 'เลือกการ์ดสปิริตในแทรชของคู่แข่ง 1 ใบ (คู่แข่งอัญเชิญโดยไม่จ่ายคอสต์ · คู่แข่งวางคอร์เอง)', candidates, step });
      return;
    }
    case 'battleBlockOnly':
      if (s.battle?.attackerId === self && onField(ctx, self)) s.battle.blockFilter = step.filter;
      return;
    case 'opponentBravesToHand': {
      const braves = s.players[opp].field.filter((id) => hits(id)).flatMap((id) => s.cards[id]!.braves);
      for (const b of [...new Set(braves)]) {
        const host = s.players[opp].field.find((id) => s.cards[id]!.braves.includes(b));
        if (!host) continue;
        s.cards[host]!.braves = s.cards[host]!.braves.filter((x) => x !== b);
        ownerZones(s, b).hand.push(b);
        emit(ctx, { type: 'bounced', player: opp, cardId: b });
      }
      return;
    }
    case 'exhaustSubject': {
      const id = item.subjectId;
      if (!id || !s.cards[id] || s.cards[id]!.owner === me || !s.players[s.cards[id]!.owner].field.includes(id) || s.cards[id]!.state === 'exhausted' || !hits(id)) return;
      s.cards[id]!.state = 'exhausted';
      emit(ctx, { type: 'exhausted', cardId: id });
      queueExhaustTriggers(ctx, id);
      return;
    }
    case 'discardDuel': {
      // BS30 แอปส์: เราเลือกก่อน แล้วคู่แข่งเลือก (ยังไม่ทิ้ง) → ทิ้งพร้อมกันแล้วเทียบคอสต์
      if (!step.phase) {
        const mine = handCards(s, me);
        if (mine.length === 0) {
          item.steps.unshift({ ...step, phase: 'opp' });
          return;
        }
        ask(ctx, item, { kind: 'card', prompt: 'เลือกการ์ดในมือ 1 ใบที่จะทิ้ง (ผู้เล่นทุกคนทิ้งพร้อมกัน)', candidates: [...mine], step });
        return;
      }
      const theirs = handImmune(s, db, opp) ? [] : handCards(s, opp);
      if (theirs.length === 0) {
        discardDuelFinish(ctx, item, step, undefined);
        return;
      }
      ask(ctx, item, { kind: 'card', prompt: 'เลือกการ์ดในมือ 1 ใบที่จะทิ้ง (ผู้เล่นทุกคนทิ้งพร้อมกัน · เอฟเฟกต์ของคู่แข่ง)', candidates: [...theirs], step }, opp);
      return;
    }
    case 'destroySubject': {
      if (step.all) {
        for (const x of item.subjectIds ?? (item.subjectId ? [item.subjectId] : [])) {
          const c = s.cards[x];
          if (!c || c.owner === me) continue;
          const hosts = PLAYERS.flatMap((p) => s.players[p].field).filter((h) => s.cards[h]!.braves.includes(x));
          if (hosts.length > 0) {
            // เบรฟที่ถูกอัญเชิญมารวมร่างโดยตรง: ทำลายเฉพาะเบรฟ (แบบเดียวกับ destroyAllOpponentBraves)
            if (!hits(x)) continue;
            for (const h of hosts) removeFrom(s.cards[h]!.braves, x);
            c.waiting = { level: 1, behind: queueBehind(ctx, x), detached: true };
            s.depleting = [...(s.depleting ?? []), x];
            emit(ctx, { type: 'destroyed', cardId: x, bySource: item.sourceId });
            queueBraveDestroyedByOpponent(ctx, x);
          } else if (s.players[c.owner].field.includes(x) && hits(x)) destroyRecorded(ctx, item, x, me, { bySource: item.sourceId, effect: true });
        }
        return;
      }
      const id = item.subjectId;
      if (!id || !s.cards[id] || s.cards[id]!.owner === me || !s.players[s.cards[id]!.owner].field.includes(id) || !hits(id)) return;
      destroyRecorded(ctx, item, id, me, { bySource: item.sourceId, effect: true });
      return;
    }

    // ---------------- BS14
    case 'uTrigger': {
      // SD28 อัลติเมทเกน: U Trigger ของอัลติเมทนี้ไม่ทำงานในเทิร์นนี้
      if ((s.uTriggerOff ?? []).some((x) => x.cardId === self && x.turn === s.turn)) return;
      // BS24 แกครักซ์: ไม่ใช้ U Trigger ของอัลติเมทนี้ในการต่อสู้นี้
      if (s.battle && s.battle.uTriggerSkip === self) return;
      if (s.battle) s.battle.uTriggerFired = [...(s.battle.uTriggerFired ?? []), self];
      // กติกา 05 ข้อ 4: เปิดใบบนสุดเด็คคู่แข่งไปแทรช (ไม่ใช่การทิ้งเด็ค: noMill / millCap กันไม่ได้)
      const oppP = s.players[opp];
      // BSC03 Double U Trigger: ใบบนสุด 2 ใบ แต่ละใบที่คอสต์ต่ำกว่าอัลติเมทนี้ = ฮิต 1 ครั้ง (then ทำครั้งเดียว ใช้ CountPer uTriggerHits / เงื่อนไข uTriggerHitsAtLeast)
      // BS29 แม็กนาไมเซอร์ Triple U Trigger = 3 ใบ
      if (step.double || step.triple) {
        if (!step.fromTrash && !onField(ctx, self)) return;
        const tops = oppP.deck.splice(0, step.triple ? 3 : 2);
        if (tops.length === 0) return;
        for (const t of tops) ownerZones(s, t).trashCards.push(t);
        const selfCost2 = onField(ctx, self) ? fieldCost(s, db, self) : db.get(s.cards[self]!.cardNo).cost;
        emit(ctx, { type: 'milled', player: opp, cardIds: tops });
        let hits = 0;
        let maxHitCost = 0;
        const hitIds: string[] = [];
        for (const t of tops) {
          let c = db.get(s.cards[t]!.cardNo).cost;
          for (const src of staticSources(s, db, [s.cards[t]!.owner], 'uTriggerCostBoost')) {
            const a = db.get(s.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'uTriggerCostBoost' && x.source === src.source);
            if (a?.kind !== 'uTriggerCostBoost' || !conditionHolds(s, src.cardId, a.if, false, false, db) || !matchesFilter(s, db, t, a.filter)) continue;
            c += a.amount;
            emitStatic(ctx, src);
          }
          const g = db.get(s.cards[t]!.cardNo).abilities.find((a) => a.kind === 'uTriggerGuard');
          const guarded = g?.kind === 'uTriggerGuard' && selfCost2 <= g.maxCost;
          if (guarded) emitStatic(ctx, { cardId: t, source: g.source });
          const h = !guarded && c < selfCost2;
          // กติกา 05: คอสต์ไม่ต่ำกว่าอัลติเมทนี้ = Guard (รวมการ์ดที่ Guard ด้วยเอฟเฟกต์ของตัวเอง) → "เมื่อ U Trigger ถูก Guard"
          if (!h) {
            const gb = newBatch(ctx);
            queueRightAfterCurrent(ctx, () => {
              for (const id of [...s.players[me].field, ...teamHand(s, me)]) queueTriggers(ctx, id, 'uTriggerGuarded', gb, { subject: self });
            });
          }
          if (h) {
            hits++;
            hitIds.push(t);
            item.uTriggerCardId ??= t;
            maxHitCost = Math.max(maxHitCost, c);
          }
          emit(ctx, { type: 'uTrigger', cardId: self, revealedId: t, cost: c, hit: h });
          queueRightAfterCurrent(ctx, () => queueTriggers(ctx, t, 'uTriggeredByOpponent', newBatch(ctx)));
          queueRightAfterCurrent(ctx, () => uTriggeredAllyTriggers(ctx, t));
        }
        item.uTriggerHits = hits;
        item.uTriggerHitIds = hitIds;
        if (hits > 0 && s.battle?.attackerId === self) s.battle.uTriggerHit = true;
        if (hits > 0) {
          const then2 = hitReplaced(ctx, self, maxHitCost, step.then);
          // BS26 Trigger Counter: เจ้าของเด็คตอบได้ก่อนผลฮิต
          const askTc = triggerCounterAskSteps(ctx, opp, step.seatPicked ? null : (item.oppSeat ?? null));
          const hitSteps: Step[] = askTc.length > 0 ? [...askTc, { do: 'uTriggerHitGate', steps: then2, ...(onField(ctx, self) ? { fieldBound: true as const } : {}) }] : then2;
          const back = step.seatPicked ? item.steps.findIndex((x) => x.do === 'oppSeat' && x.seat === null) : -1;
          if (back >= 0) item.steps.splice(back + 1, 0, ...hitSteps);
          else item.steps.unshift(...hitSteps);
          const batch = newBatch(ctx);
          queueRightAfterCurrent(ctx, () => {
            for (const id of [...s.players[me].field]) queueTriggers(ctx, id, 'allyUTriggerHit', batch, { subject: self, uTriggerHits: hits, ...(item.uTriggerCardId ? { uTriggerCardId: item.uTriggerCardId } : {}) });
          });
        }
        return;
      }
      const top = step.milledId ?? oppP.deck[0];
      if (!top || (!step.fromTrash && !onField(ctx, self))) return;
      if (!step.milledId) {
        oppP.deck.shift();
        ownerZones(s, top).trashCards.push(top);
        item.uTriggerCardId = top;
        // BS17 ออร์แกนปีกทองคำ: เจ้าของเด็คเลือกทิ้งการ์ดใต้เน็กซัส 1 ใบ เพื่อคอสต์ +N (ถามก่อนตัดสินฮิต)
        const organ = staticSources(s, db, [opp], 'uTriggerUnderBoost').find((src) => {
          const a = db.get(s.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'uTriggerUnderBoost' && x.source === src.source);
          return (s.cards[src.cardId]!.under?.length ?? 0) > 0 && a?.kind === 'uTriggerUnderBoost' && conditionHolds(s, src.cardId, a.if, false, false, db);
        });
        if (organ) {
          const a = db.get(s.cards[organ.cardId]!.cardNo).abilities.find((x) => x.kind === 'uTriggerUnderBoost' && x.source === organ.source);
          if (a?.kind === 'uTriggerUnderBoost') {
            item.steps.unshift({ ...step, milledId: top });
            const name = db.get(s.cards[organ.cardId]!.cardNo).name;
            const opts = [{ label: `ทิ้งการ์ดใต้${name} 1 ใบ: การ์ดที่ถูกวางที่แทรชคอสต์ +${a.amount}`, steps: [{ do: 'underBoost' as const, nexusId: organ.cardId, amount: a.amount, source: organ.source }] }, { label: 'ไม่ใช้', steps: [] as Step[] }];
            ask(ctx, item, { kind: 'option', prompt: `U Trigger ของคู่แข่ง: ${db.get(s.cards[top]!.cardNo).name}`, options: opts.map((o) => o.label), step: { do: 'chooseOne', options: opts } }, opp);
            return;
          }
        }
      }
      // BS16 เวลซันดี / ราเควล / ออร์แกนปีกทองคำ: การ์ดของคู่แข่งที่ถูกวางที่แทรชโดย U Trigger ถือว่าคอสต์ +N
      let cost = db.get(s.cards[top]!.cardNo).cost;
      for (const src of staticSources(s, db, [s.cards[top]!.owner], 'uTriggerCostBoost')) {
        const a = db.get(s.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'uTriggerCostBoost' && x.source === src.source);
        if (a?.kind !== 'uTriggerCostBoost' || !conditionHolds(s, src.cardId, a.if, false, false, db) || !matchesFilter(s, db, top, a.filter)) continue;
        cost += a.amount;
        emitStatic(ctx, src);
      }
      if (s.uTriggerExtraCost?.cardId === top) cost += s.uTriggerExtraCost.amount;
      const selfCost = onField(ctx, self) ? fieldCost(s, db, self) : db.get(s.cards[self]!.cardNo).cost;
      // BS17 เซเบอร์เซเซริ: Guard U Trigger ของอัลติเมทคอสต์ไม่เกิน N
      const guard = db.get(s.cards[top]!.cardNo).abilities.find((a) => a.kind === 'uTriggerGuard');
      const guarded = guard?.kind === 'uTriggerGuard' && db.get(s.cards[self]!.cardNo).type === 'ultimate' && selfCost <= guard.maxCost;
      if (guarded) emitStatic(ctx, { cardId: top, source: guard.source });
      const hit = !guarded && cost < selfCost;
      // กติกา 05: คอสต์ไม่ต่ำกว่าอัลติเมทนี้ = Guard (รวมการ์ดที่ Guard ด้วยเอฟเฟกต์ของตัวเอง)
      // BS26 เครื่องบินรบปเทรา / BS25 อัลเดบารัน: "เมื่อ U Trigger ของเราถูก Guard"
      if (!hit) {
        const gb = newBatch(ctx);
        queueRightAfterCurrent(ctx, () => {
          for (const id of [...s.players[me].field, ...teamHand(s, me)]) queueTriggers(ctx, id, 'uTriggerGuarded', gb, { subject: self });
        });
      }
      item.uTriggerCost = cost;
      item.uTriggerCardId = top;
      item.uTriggerHits = hit ? 1 : 0;
      if (hit && s.battle?.attackerId === self) s.battle.uTriggerHit = true;
      if (s.uTriggerExtraCost?.cardId === top) delete s.uTriggerExtraCost;
      emit(ctx, { type: 'milled', player: opp, cardIds: [top] });
      // BS17 เพนตัน / พาวเวอร์ดาวน์: "เมื่อถูกวางจากเด็คของเราที่แทรชโดย U Trigger ของคู่แข่ง"
      queueRightAfterCurrent(ctx, () => queueTriggers(ctx, top, 'uTriggeredByOpponent', newBatch(ctx)));
      queueRightAfterCurrent(ctx, () => uTriggeredAllyTriggers(ctx, top));
      emit(ctx, { type: 'uTrigger', cardId: self, revealedId: top, cost, hit });
      if (hit) {
        // 2VS2: ผลฮิตทำหลังคืนที่นั่งคู่แข่ง (เอฟเฟกต์ที่ลงผลกับเด็ค/มือคู่แข่งยังโดนทั้งสองคนตามกติกา 15)
        const then1 = hitReplaced(ctx, self, cost, step.then);
        // BS26 Trigger Counter: เจ้าของเด็คตอบได้ก่อนผลฮิต
        const askTc = triggerCounterAskSteps(ctx, opp, step.seatPicked ? null : (item.oppSeat ?? null));
        const hitSteps: Step[] = askTc.length > 0 ? [...askTc, { do: 'uTriggerHitGate', steps: then1, ...(onField(ctx, self) ? { fieldBound: true as const } : {}) }] : then1;
        const back = step.seatPicked ? item.steps.findIndex((x) => x.do === 'oppSeat' && x.seat === null) : -1;
        if (back >= 0) item.steps.splice(back + 1, 0, ...hitSteps);
        else item.steps.unshift(...hitSteps);
        // BS17 ผลของหญ้าเขี้ยวมรกต: U Trigger ของอัลติเมทของเราฮิต
        const batch = newBatch(ctx);
        // trigger ที่เกิดจาก U Trigger ทำต่อจากเอฟเฟกต์นี้ทันที (ไม่ใช่ท้ายคิว) · กริฟฟอน Q193592: ทำจบก่อน U Trigger ครั้งถัดไป
        queueRightAfterCurrent(ctx, () => {
          for (const id of [...s.players[me].field]) queueTriggers(ctx, id, 'allyUTriggerHit', batch, { subject: self, uTriggerHits: 1, ...(item.uTriggerCardId ? { uTriggerCardId: item.uTriggerCardId } : {}) });
        });
      }
      return;
    }

    case 'turnEndExtraAttack':
      s.turnEndExtra = { player: me, turn: s.turn, sourceId: self };
      return;

    case 'extraAttackEndSteps':
      s.extraAttackPending = self;
      return;

    case 'extraTurn': {
      if (step.key) s.usedOncePerGame = [...(s.usedOncePerGame ?? []), `${s.cards[self]!.owner}:${step.key}`];
      s.extraTurn = { player: me, turn: s.turn };
      emit(ctx, { type: 'extraTurn', player: me, cardId: self });
      return;
    }

    case 'noDestroyBurstThisEffect':
      item.noDestroyBurst = true;
      return;

    case 'bounceOpponentBrave': {
      const candidates = s.players[opp].field.flatMap((id) => s.cards[id]!.braves).filter(hits);
      if (candidates.length === 0) return;
      const where = step.to === 'deckTop' ? 'กลับไปไว้บนสุดเด็ค' : 'กลับขึ้นมือ';
      ask(ctx, item, { kind: 'card', prompt: `เลือกเบรฟที่รวมร่างอยู่ของคู่แข่ง 1 ใบที่จะ${where}`, candidates, step, ...(step.optional ? { optional: true, skipLabel: 'ไม่ใช้' } : {}) });
      return;
    }

    case 'soulDriveOthers': {
      // เทนคาฟุบุ: เลือกอัลติเมทสีละ 1 ตัว (ตามลำดับสี) แล้วทำ Soul Drive ของแต่ละตัวต่อจากเอฟเฟกต์นี้
      const used = step.used ?? [];
      // SD36 บรัม-ซันด์: Soul Drive 1 อย่างของอัลติเมทเราตัวไหนก็ได้
      if (step.any && used.length === 0) {
        const cands = s.players[me].field.filter((id) => {
          const d = db.get(s.cards[id]!.cardNo);
          return d.type === 'ultimate' && !nameHas(d, step.excludeNames) && (!step.names || step.names.includes(d.name)) && !!soulDriveOf(ctx, id);
        });
        if (cands.length === 0) return;
        const pickOne = (id: string): Step => ({ ...step, colorIdx: SOUL_DRIVE_COLORS.length, used: [id] });
        if (cands.length === 1) item.steps.unshift(pickOne(cands[0]!));
        else item.steps.unshift({ do: 'chooseOne', prompt: 'เลือก Soul Drive ที่จะให้ทำงาน', options: cands.map((id) => ({ label: `Soul Drive: ${db.get(s.cards[id]!.cardNo).name}`, steps: [pickOne(id)] })) });
        return;
      }
      for (let i = step.colorIdx ?? 0; i < SOUL_DRIVE_COLORS.length; i++) {
        const [color, th] = SOUL_DRIVE_COLORS[i]!;
        const cands = s.players[me].field.filter((id) => {
          const d = db.get(s.cards[id]!.cardNo);
          return !used.includes(id) && d.type === 'ultimate' && !nameHas(d, step.excludeNames) && cardColors(s, db, id).includes(color) && !!soulDriveOf(ctx, id);
        });
        if (cands.length === 0) continue;
        const next = (id: string): Step => ({ ...step, colorIdx: i + 1, used: [...used, id] });
        if (cands.length === 1) {
          item.steps.unshift(next(cands[0]!));
          return;
        }
        item.steps.unshift({ do: 'chooseOne', options: cands.map((id) => ({ label: `Soul Drive สี${th}: ${db.get(s.cards[id]!.cardNo).name}`, steps: [next(id)] })) });
        return;
      }
      if (used.length === 0) return;
      queueRightAfterCurrent(ctx, () => {
        for (const id of used) {
          const sd = onField(ctx, id) ? soulDriveOf(ctx, id) : null;
          if (!sd) continue;
          emit(ctx, { type: 'abilityTriggered', cardId: id, source: sd.source });
          enqueue(ctx, { controller: me, sourceId: id, source: sd.source, steps: [...sd.steps], paidWithSoul: false, trashWhenDone: false, batch: newBatch(ctx) });
        }
      });
      return;
    }

    case 'chooseOne': {
      // BS11 ลองฟิลด์: ตัวเลือกที่จ่ายด้วยการส่งโซลคอร์บนสปิริตนี้ ถือว่าส่งแล้ว = ไม่ต้องมีโซลคอร์
      const soulFree = onField(ctx, self) && !!soulCostFreeSource(s, db, self) && step.options.some((o) => o.steps[0]?.do === 'soulToTrash');
      const holdsFree = (cond: Condition | undefined): boolean => {
        if (!cond || !soulFree) return holds(cond);
        if ('soulOnSelf' in cond) return true;
        if ('catalyzable' in cond) {
          const b = s.players[me].burst;
          if (!b) return false;
          const d = db.get(s.cards[b]!.cardNo);
          return (cond.catalyzable === 'any' || d.colors.includes(cond.catalyzable)) && d.abilities.some((a) => a.kind === 'burst' && a.soul);
        }
        if ('all' in cond) return cond.all.every(holdsFree);
        if ('any' in cond) return cond.any.some(holdsFree);
        return holds(cond);
      };
      if (!holdsFree(step.if)) return;
      // ตัวเลือกที่ทำไม่ได้ (เช่น "สามารถ X เพื่อ Y" ที่ทำได้ไม่ครบสองท่อน) ไม่แสดง
      // "สามารถอัญเชิญไม่จ่ายคอสต์จากมือ" แต่ไม่มีการ์ดที่อัญเชิญแบบนี้ได้ (เช่น เลโอเบรฟ "อัญเชิญไม่ได้ถ้าไม่จ่ายคอสต์อย่างน้อย 1") = ไม่แสดง
      const freeHandOk = (o: (typeof step.options)[number]): boolean => {
        const f = o.steps[0];
        if (f?.do !== 'summonFromHandFree' || f.summonBolt) return true;
        return handPool(me, f).some((id) => matchesFilter(s, db, id, f.filter) && freeSummonOk(id));
      };
      // BS23 เซฟิโร-แอรีส Lv3: ท่อนแรกเป็นการนำคอร์ออกจากสปิริต (คอสต์) แต่คอร์ถูกล็อก = ทำไม่ได้
      const costLocked = (o: (typeof step.options)[number]): boolean => {
        const f = o.steps[0];
        if (!f) return false;
        const fromSelf = ['soulToTrash', 'soulToVoid', 'soulToReserve', 'soulToAlly', 'selfCoresToTrash'] as const;
        // ลองฟิลด์: ถือว่าส่งโซลคอร์แล้ว (ไม่ได้ย้ายจริง) = ล็อกไม่มีผล
        if (f.do === 'soulToTrash' && soulFree) return false;
        if ((fromSelf as readonly string[]).includes(f.do)) {
          const from = f.do === 'soulToTrash' && f.from === 'subject' ? item.subjectId : f.do === 'soulToAlly' && f.from !== 'self' ? item.sourceId : self;
          return !!from && onField(ctx, from) && !coreFree(from);
        }
        // นำคอร์ออกจากสปิริตของเราตัวไหนก็ได้: ทุกตัวที่มีคอร์ถูกล็อก
        const fromAllies = ['allySoulToTrash', 'chosenAllyCoresToTrash', 'ownSpiritCoreToTrash', 'ownSpiritCoresToVoid', 'allyCoreToSelf'];
        if (fromAllies.includes(f.do)) {
          const withCores = s.players[me].field.filter((id) => spiritLike(id) && s.cards[id]!.cores.length > 0);
          return withCores.length > 0 && withCores.every((id) => !coreFree(id));
        }
        return false;
      };
      // "สามารถทิ้งใบบนสุดเด็คเรา N ใบ เพื่อ…" แต่เด็คถูกห้ามทิ้ง (ทาเนงาชิมะ ฯลฯ) = ทำท่อนแรกไม่ได้ ท่อนหลังไม่เกิด (ผู้เล่นถาม 86.7.4: ราโชว)
      const millLocked = (o: (typeof step.options)[number]): boolean => o.steps.find((x) => x.do !== 'markOnce')?.do === 'millSelf' && millBlocked(s, db);
      if (step.options.some(millLocked)) emitStatic(ctx, noMillSources(s, db));
      const locks = step.options.filter(costLocked);
      if (locks.length > 0) {
        const src = (() => {
          for (const id of PLAYERS.flatMap((p) => s.players[p].field)) {
            const l = coreTakeLock(s, db, id);
            if (l) return l;
          }
          return null;
        })();
        if (src) emitStatic(ctx, src);
      }
      // "สามารถเลือกโจมตีไปที่สปิริตของคู่แข่ง" แต่ไม่มีตัวที่ระบุได้ (อิมาจินในรูปแบบสปิริตป้องกันไม่ได้ / ไม่รับผลเอฟเฟกต์) = ไม่แสดง
      // (ผู้เล่นแจ้ง 86.8.9: อัลติเมท ซาจิตโต้ กดตีระบุแล้วไม่มีอะไรเกิดขึ้น เพราะสปิริตเดียวของคู่แข่งคืออิมาจิน)
      const designateOk = (o: (typeof step.options)[number]): boolean => {
        const f = o.steps[0];
        if (f?.do !== 'chooseBlockers' || f.charge) return true;
        // ดูประเภทจากตัวกรองของ step ตีระบุเอง (spiritLike ของ chooseOne ไม่รู้ว่า step นั้นรวมอัลติเมท)
        const ultOk = !!f.filter?.types?.includes('ultimate') || !itemSpiritsOnly(ctx, item);
        return s.players[opp].field.some(
          (id) =>
            isSpiritCard(s, db, id) &&
            (ultOk || db.get(s.cards[id]!.cardNo).type !== 'ultimate') &&
            !isImagine(db.get(s.cards[id]!.cardNo)) &&
            (!f.filter || matchesFilter(s, db, id, f.filter)) &&
            effectBlocker(s, db, item.sourceId, id, { asBrave }) === null,
        );
      };
      // "สามารถ X เพื่อจั่วการ์ด" (เงื่อนไขมี deckAtLeast + มี step จั่ว) แต่จั่วด้วยเอฟเฟกต์ไม่ได้ (เอเมอรัลด์ฟิลด์ / ชโตรม-ไฮด์) = ทำ X ไม่ได้ด้วย
      // (ทางการ: 「ドローできない場合、…もできません」 Q21785 / Q17843 / Q21817 / Q4360 / Q25209)
      const drawLock = gainLockSource(s, db, item.sourceId) ?? fieldRuleSource(s, db, 'noHandGain');
      const drawLocked = (o: (typeof step.options)[number]): boolean => !!drawLock && !!o.if && JSON.stringify(o.if).includes('deckAtLeast') && JSON.stringify(o.steps).includes('"do":"draw"');
      if (drawLock && step.options.some(drawLocked)) emitStatic(ctx, drawLock);
      const options = step.options.filter(
        (o) => (o.steps[0]?.do === 'soulToTrash' ? holdsFree(o.if) : holds(o.if)) && freeHandOk(o) && !costLocked(o) && !millLocked(o) && designateOk(o) && !drawLocked(o),
      );
      if (!options.some((o) => o.steps.length > 0)) return;
      ask(ctx, item, { kind: 'option', prompt: step.prompt ?? 'เลือก 1 อย่าง', options: options.map((o) => o.label), step: { ...step, options } }, step.byOpponent ? opp : item.controller);
      return;
    }
  }
}

/** BS15: จำนวนใบของ Bunshin ที่การ์ดนี้มี (ใช้ได้ที่เลเวลตอนนี้) · 0 = ไม่มี */
function bunshinOf(ctx: Ctx, cardId: string): number {
  const { s, db } = ctx;
  if (effectsNegated(s, db, cardId)) return 0;
  const level = cardLevel(s, db, cardId);
  const find = (steps: Step[]): number => {
    let n = 0;
    for (const st of steps) {
      if (st.do === 'bunshin') n = Math.max(n, st.max);
      if (st.do === 'chooseOne') for (const o of st.options) n = Math.max(n, find(o.steps));
      if (st.do === 'when') n = Math.max(n, find(st.steps), st.else ? find(st.else) : 0);
    }
    return n;
  };
  let n = 0;
  for (const ab of db.get(s.cards[cardId]!.cardNo).abilities) {
    if ((ab.kind !== 'trigger' && ab.kind !== 'activated') || !ab.levels.includes(level)) continue;
    n = Math.max(n, find(ab.steps));
  }
  return n;
}

/** BS14 เธิร์ดอายส์ สเนก: คอร์ที่ player จะนำจากวอยด์มาเพิ่มด้วยเอฟเฟกต์ของตัวเอง ถูกนำไปวางบนสปิริตของคู่แข่งแทน (คืน true = ขโมยแล้ว) */
function stealVoid(ctx: Ctx, player: PlayerId, count: number): boolean {
  const { s, db } = ctx;
  if (s.queue[0]?.controller !== player) return false;
  const src = voidStealerOf(s, db, player);
  if (!src) return false;
  const owner = s.cards[src.cardId]!.owner;
  emitStatic(ctx, src);
  const ids = Array.from({ length: count }, () => newCore(ctx, owner, false, seatOfCard(s.cards[src.cardId]!)));
  s.cards[src.cardId]!.cores.push(...ids);
  emit(ctx, { type: 'voidCore', player: owner, cardId: src.cardId, count });
  return true;
}

/** BS14 เควตซัลโคอาตล์: คอร์ธรรมดา 1 เม็ดบนการ์ดนี้ไปที่ไลฟ์ของเรา (โซลคอร์ไม่ไป) */
function coreToLife(ctx: Ctx, player: PlayerId, cardId: string): void {
  const { s } = ctx;
  const card = s.cards[cardId]!;
  const core = card.cores.find((c) => !s.cores[c]!.isSoul);
  if (!core) return;
  card.cores = card.cores.filter((c) => c !== core);
  ownerZones(s, cardId).life.push(core);
  emit(ctx, { type: 'lifeGained', player, amount: 1 });
  checkDepletion(ctx);
}

/** BS13 ชโตรม-ไฮด์: เอฟเฟกต์ของการ์ดนี้เพิ่มการ์ดในมือจากเด็ค / คอร์จากวอยด์ไม่ได้ (เรืองแสงต้นเหตุ) */
function gainLocked(ctx: Ctx, sourceId: string | undefined, kind: 'hand' | 'void' = 'hand'): boolean {
  // BS19 เอเมอรัลด์ฟิลด์: การ์ดขึ้นมือนอกดรอว์สเต็ปไม่ได้ (ผู้เล่นทุกคน)
  const lock = gainLockSource(ctx.s, ctx.db, sourceId) ?? (kind === 'hand' ? fieldRuleSource(ctx.s, ctx.db, 'noHandGain') : null);
  if (lock) emitStatic(ctx, lock);
  return !!lock;
}

/** เทนคาฟุบุ: สีที่ไล่เลือก (แดง/ม่วง/เขียว/ขาว/เหลือง/ฟ้า) */
const SOUL_DRIVE_COLORS: [Color, string][] = [['red', 'แดง'], ['purple', 'ม่วง'], ['green', 'เขียว'], ['white', 'ขาว'], ['yellow', 'เหลือง'], ['blue', 'ฟ้า']];

/**
 * Soul Drive ของการ์ดนี้ (ที่ใช้ได้ที่เลเวลตอนนี้): ตัวเลือกใน chooseOne ที่ขึ้นต้นด้วย soulToVoid → steps ที่ต่อจาก soulToVoid
 * (เทนคาฟุบุ "แสดงผล Soul Drive" = ทำผลโดยไม่ต้องนำโซลคอร์ของตัวนั้นออกจากเกม)
 */
function soulDriveOf(ctx: Ctx, cardId: string): { source: number; steps: Step[] } | null {
  const { s, db } = ctx;
  if (effectsNegated(s, db, cardId)) return null;
  const level = cardLevel(s, db, cardId);
  const find = (steps: Step[]): Step[] | null => {
    for (const st of steps) {
      if (st.do === 'chooseOne') {
        for (const o of st.options) {
          if (o.steps[0]?.do === 'soulToVoid') return o.steps.slice(1);
          const r = find(o.steps);
          if (r) return r;
        }
      }
      if (st.do === 'when') {
        const r = find(st.steps) ?? (st.else ? find(st.else) : null);
        if (r) return r;
      }
    }
    return null;
  };
  for (const ab of db.get(s.cards[cardId]!.cardNo).abilities) {
    if (ab.kind !== 'trigger' && ab.kind !== 'activated') continue;
    if (!ab.levels.includes(level)) continue;
    const r = find(ab.steps);
    if (r) return { source: ab.source, steps: r };
  }
  return null;
}

/** สปิริตของผู้เล่นที่ Brave ใบนี้รวมร่างได้ (คอสต์ถึง, ยังไม่มี Brave) */
/** BSC04: แยกเบรฟออกจากผู้รวมร่างด้วยเอฟเฟกต์ → เจ้าของเลือกให้อยู่ต่อเป็นสปิริต (วางคอร์จากรีเสิร์ฟ) หรือลงแทรช (กติกา 04 ข้อ 2) */
function separateBrave(ctx: Ctx, braveId: string, fromHost?: string): void {
  const { s } = ctx;
  // อิมาจินเบรฟรวมร่างได้ 2 ตัว: แยกจากผู้รวมร่างที่ถูกเลือก (ผู้เล่นรายงาน 86.8.5: ดีว่าซิมโฟนีเลือกตัวซ้ายแต่แยกออกจากตัวขวา)
  // ไม่ระบุ = แยกจากผู้รวมร่างทุกตัว (เลือกที่ตัวเบรฟ)
  const hosts = fromHost ? [fromHost] : PLAYERS.flatMap((pl) => s.players[pl].field.filter((id) => s.cards[id]!.braves.includes(braveId)));
  const hostId = hosts.find((h) => s.cards[h]?.braves.includes(braveId));
  if (!hostId) return;
  const host = s.cards[hostId]!;
  for (const h of hosts) if (s.cards[h]) removeFrom(s.cards[h]!.braves, braveId);
  // ยังรวมร่างกับอีกฝั่งอยู่ = ยังเป็นเบรฟรวมร่าง ไม่ต้องเลือกคงอยู่/ลงแทรช (normalizeImagine จัดฝั่งให้)
  if (PLAYERS.some((pl) => s.players[pl].field.some((id) => s.cards[id]!.braves.includes(braveId)))) return;
  const at = s.queue[0]?.started ? 1 : 0;
  s.queue.splice(at, 0, {
    controller: s.cards[braveId]!.owner,
    sourceId: braveId,
    steps: [{ do: 'braveFate', cardId: braveId, state: host.state, separated: true }],
    paidWithSoul: false,
    trashWhenDone: false,
    announce: false,
    started: true,
  });
}

/** BSC04: ย้ายคอร์ n เม็ดจากแทรชของผู้เล่นไปวางบนการ์ด */
function moveTrashCores(ctx: Ctx, player: PlayerId, cardId: string, n: number): void {
  const p = ctx.s.players[player];
  const moved = p.trashCores.slice(0, n);
  if (moved.length === 0) return;
  p.trashCores = p.trashCores.filter((c) => !moved.includes(c));
  ctx.s.cards[cardId]!.cores.push(...moved);
  emit(ctx, { type: 'coresMoved', player, count: moved.length });
}

/**
 * sourceId = เอฟเฟกต์ที่อัญเชิญเบรฟ: ผู้รวมร่างที่ไม่รับผลเอฟเฟกต์นั้น (ทาเคะนาชิ ฟอร์เทรส) รวมร่างด้วยไม่ได้
 * (เดิม ask() ตัดตัวเลือกทิ้งจนว่าง = step braveOrSpirit หายไปทั้งข้อ รวมทางเลือก "ลงสนามเป็นสปิริต" → การ์ดเบิร์สหายไปจากเกม)
 */
function braveHostsFor(ctx: Ctx, player: PlayerId, braveId: string, sourceId?: string): string[] {
  return ctx.s.players[player].field.filter(
    (id) =>
      braveFitsHost(ctx.s, ctx.db, braveId, id) &&
      braveRoom(ctx.s, ctx.db, id, braveId) &&
      (!sourceId || !namedOnlyBlocker(ctx.s, ctx.db, sourceId, id)),
  );
}

/**
 * อิมาจินเบรฟที่เอฟเฟกต์เพิ่งนำมารวมร่างกับ hostId: เข้าเงื่อนไขได้ทั้งสองฝั่ง = ถามผู้เล่นว่าฝั่งไหน (ก่อนเอฟเฟกต์อื่น · ผู้เล่นขอ 86.15.2)
 * ฝั่งเดียว / อีกฝั่งมีผู้รวมร่างอยู่แล้ว = normalizeImagine จัดให้
 */
function askImagineSide(ctx: Ctx, item: QueuedEffect | undefined, braveId: string, hostId: string): void {
  const { s, db } = ctx;
  if (!item || !isImagine(db.get(s.cards[braveId]!.cardNo))) return;
  if (PLAYERS.some((p) => s.players[p].field.some((id) => id !== hostId && s.cards[id]!.braves.includes(braveId)))) return;
  const sides = imagineSidesFor(s, db, braveId, hostId);
  if (sides.length < 2) return;
  const name = db.get(s.cards[hostId]!.cardNo).name;
  item.steps.unshift({
    do: 'chooseOne',
    prompt: `${db.get(s.cards[braveId]!.cardNo).name}: เลือกฝั่งที่จะรวมร่าง`,
    options: sides.map((side) => ({ label: `รวมร่างกับ ${name} ${side === 'right' ? '[รวมร่างขวา]' : '[รวมร่างซ้าย]'}`, steps: [{ do: 'imagineSide', braveId, hostId, side }] })),
  });
}

/** Core ที่ผู้เล่นใช้วางได้: ในรีเสิร์ฟ บนการ์ดในสนามของตัวเอง และบนการ์ดของตัวเองที่รอออกจากสนาม (locateCore) */
/** เบรฟคงอยู่: คอร์ที่วางได้ = รีเสิร์ฟ + คอร์บนร่างต้นที่ยังอยู่ในสถานะรอ (fromHost) */
export function braveStayCores(s: GameState, player: PlayerId, fromHost?: string): string[] {
  const host = fromHost ? s.cards[fromHost] : undefined;
  const onHost = host && host.owner === player && (s.depleting ?? []).includes(host.id) ? host.cores : [];
  return [...s.players[player].reserve, ...onHost];
}

function usableCores(ctx: Ctx, player: PlayerId): string[] {
  const { s } = ctx;
  const p = s.players[player];
  // 2VS2: เฉพาะคอร์บนการ์ดของตัวเอง (กติกา 15 ข้อ 2)
  const seat = p.partner ? activeSeat(s, player) : null;
  const waiting = (s.depleting ?? []).filter((id) => {
    const card = s.cards[id];
    return !!card && card.owner === player && !card.waiting?.detached && (seat === null || seatOfCard(card) === seat);
  });
  // คอร์ที่ถูกล็อก (เซฟิโร-แอรีส Lv3) ใช้จ่าย/วางไม่ได้ = ไม่นับ (ผู้เล่นรายงาน 86.16.7: เบิร์สอัญเชิญ มีแต่คอร์ที่ถูกล็อก = ถามให้วางแล้วค้าง)
  const free = ownField(s, player).filter((id) => s.cards[id]!.cores.length > 0 && !coreTakeLock(s, ctx.db, id));
  return [...p.reserve, ...[...free, ...waiting].flatMap((id) => s.cards[id]!.cores)];
}

function addVoidCores(ctx: Ctx, player: PlayerId, cardId: string, count: number): void {
  // SD14 ทารันไซเดอร์: วางบนการ์ดนี้ = จำนวน +N
  const card = ctx.s.cards[cardId]!;
  if (count > 0 && ctx.s.players[card.owner].field.includes(cardId) && !effectsNegated(ctx.s, ctx.db, cardId)) {
    const lv = cardLevel(ctx.s, ctx.db, cardId);
    for (const a of ctx.db.get(card.cardNo).abilities) {
      if (a.kind !== 'voidGainPlus' || !a.levels.includes(lv)) continue;
      count += a.amount;
      emitStatic(ctx, { cardId, source: a.source });
    }
  }
  const got = takeVoid(ctx, player, count);
  ctx.s.cards[cardId]!.cores.push(...got);
  if (got.length > 0) emit(ctx, { type: 'voidCore', player, cardId, count: got.length });
}

/**
 * BSC03 ดอน ดิเอกอด: เพิ่มคอร์จากวอยด์ด้วยเอฟเฟกต์ของสปิริตไม่ได้ (ผู้เล่นทุกคน) · รวมวางคอร์จากวอยด์ที่ไลฟ์ (Q&A ทางการ Q19580)
 * ถูกห้าม = เรืองแสงต้นเหตุ + คืน true
 */
function spiritVoidLocked(ctx: Ctx, sourceId: string | undefined): boolean {
  const { s, db } = ctx;
  const src = sourceId ? s.cards[sourceId] : undefined;
  const lock = src && ['spirit', 'brave'].includes(db.get(src.cardNo).type) ? staticSources(s, db, PLAYERS, 'noVoidGainBySpirits')[0] : undefined;
  if (!lock) return false;
  emitStatic(ctx, lock);
  return true;
}

/**
 * คอร์ที่ "นำจากวอยด์" โดยเอฟเฟกต์ของผู้เล่นนี้
 * องเมียววาราชิ (เมนสเต็ปของผู้เล่นทุกคน): มาจากไลฟ์ของเจ้าของเอฟเฟกต์แทน (ไลฟ์ไม่พอ = ได้เท่าที่มี)
 * การเสียไลฟ์นี้สั่งใช้เบิร์สไม่ได้ · ไลฟ์หมด = แพ้
 */
/** BS23 ฟิแลนเดอร์ / เดดซอร์ด: ทำลายเบรฟของเราที่รวมร่างอยู่กับ host (ลงแทรชของเจ้าของ) */
function destroyOwnBraveNow(ctx: Ctx, braveId: string, hostId: string): void {
  const { s } = ctx;
  const host = s.cards[hostId];
  if (!host || !host.braves.includes(braveId)) return;
  host.braves = host.braves.filter((b) => b !== braveId);
  const moved = [...s.cards[braveId]!.cores];
  s.cards[braveId]!.cores = [];
  ownerZones(s, braveId).reserve.push(...moved);
  ownerZones(s, braveId).trashCards.push(braveId);
  emit(ctx, { type: 'destroyed', cardId: braveId, bySource: s.queue[0]?.sourceId ?? braveId });
}

/** X13 ซอร์ดเดสทินี: จบการต่อสู้ = เบรฟที่อัญเชิญด้วยเอฟเฟกต์นั้นถูกทำลาย (เบรฟที่ถูกทำลายไม่ได้ = อยู่ต่อ แล้วเบรฟเกินจำนวนถูกแยกตามปกติ Q26785 / Q26786) */
export function destroyTempBraves(ctx: Ctx): void {
  const { s, db } = ctx;
  const list = s.battle?.tempBraves ?? [];
  if (s.battle) {
    delete s.battle.tempBraves;
    delete s.battle.extraBraveSlots;
  }
  for (const b of list) {
    const host = braveHostOf(s, b);
    if (!host || !s.cards[b]) continue;
    const owner = s.cards[host]!.owner;
    const keep = staticSources(s, db, [owner], 'bravesIndestructible').some((x) => {
      const a = db.get(s.cards[x.cardId]!.cardNo).abilities.find((y) => y.kind === 'bravesIndestructible' && y.source === x.source);
      return a?.kind === 'bravesIndestructible' && conditionHolds(s, x.cardId, a.if, false, false, db);
    });
    if (!keep) destroyOwnBraveNow(ctx, b, host);
  }
}

/** BS22: จำนวนใบของ Bunshin ที่การ์ดนี้มีตอนนี้ (บรรทัด Bunshin ที่เลเวลนี้ใช้ได้ · 0 = ไม่มี) */
function bunshinMaxOf(ctx: Ctx, cardId: string): number {
  const { s, db } = ctx;
  const c = s.cards[cardId];
  if (!c || c.realCardNo || effectsNegated(s, db, cardId)) return 0;
  const lv = cardLevel(s, db, cardId);
  for (const a of db.get(c.cardNo).abilities) {
    if (a.kind !== 'trigger' || a.granted || !a.levels.includes(lv)) continue;
    const st = a.steps.find((x) => x.do === 'bunshin');
    if (st?.do === 'bunshin') return st.max;
  }
  return 0;
}

/** BS22 สวนกุหลาบย้อมชาด: "เมื่อไลฟ์เราเพิ่มขึ้น" (ทุกทางที่ไลฟ์เพิ่ม) */
function lifeGainedTriggers(ctx: Ctx, player: PlayerId): void {
  const batch = newBatch(ctx);
  for (const id of [...ctx.s.players[player].field]) queueTriggers(ctx, id, 'ownLifeGained', batch);
}

/**
 * BS22 ฮาคุจะ: คอร์กำลังจะเพิ่มจากวอยด์ด้วยเอฟเฟกต์ของ "สปิริต" สีที่ระบุ (ผู้เล่นทุกคน)
 * = คอร์ที่เพิ่มไปวอยด์ (ไม่ได้รับ) + คอร์ทั้งหมดบนสปิริตต้นเหตุไปวอยด์ (เหลือ 0 = สูญสลาย Q4346)
 * เอฟเฟกต์ของเบรฟ (Q4345) / Rush สีเขียวของสปิริตสีอื่น (Q4344) ไม่นับ: ดูสีและประเภทของการ์ดต้นเหตุ
 */
function voidPunished(ctx: Ctx): boolean {
  const { s, db } = ctx;
  const it = s.queue[0];
  if (!it || !it.started || it.inCoreStep || it.asMagic) return false;
  const src = s.cards[it.sourceId];
  if (!src || db.get(src.cardNo).type !== 'spirit' || !s.players[src.owner].field.includes(src.id)) return false;
  const hit = staticSources(s, db, PLAYERS, 'voidGainPunish').find((x) => {
    const a = db.get(s.cards[x.cardId]!.cardNo).abilities.find((y) => y.kind === 'voidGainPunish' && y.source === x.source);
    return a?.kind === 'voidGainPunish' && cardColors(s, db, src.id).includes(a.color) && !(s.cards[x.cardId]!.owner !== src.owner && effectBlocked(s, db, x.cardId, src.id));
  });
  if (!hit) return false;
  emitStatic(ctx, hit);
  const gone = src.cores.filter((c) => !s.cores[c]!.isSoul);
  const soul = src.cores.filter((c) => s.cores[c]!.isSoul);
  src.cores = [];
  for (const c of gone) delete s.cores[c];
  // กติกา 07 ข้อ 4: โซลคอร์ไม่ไปวอยด์ = กลับรีเสิร์ฟ
  if (soul.length > 0) s.players[src.owner].reserve.push(...soul);
  if (gone.length + soul.length > 0) emit(ctx, { type: 'coresRemoved', cardId: src.id, count: gone.length + soul.length, to: 'void' });
  return true;
}

function takeVoid(ctx: Ctx, player: PlayerId, count: number): string[] {
  const { s, db } = ctx;
  if (count > 0 && voidPunished(ctx)) return [];
  if (count > 0 && gainLocked(ctx, s.queue[0]?.sourceId, 'void')) return [];
  if (count > 0 && spiritVoidLocked(ctx, s.queue[0]?.sourceId)) return [];
  // BS19 เดดเอนด์ฟิลด์: ผู้เล่นทุกคนเพิ่มคอร์จากวอยด์นอกคอร์สเต็ปไม่ได้
  if (count > 0 && !s.queue[0]?.inCoreStep) {
    const lock = fieldVoidLockSource(s, db);
    if (lock) {
      emitStatic(ctx, lock);
      return [];
    }
  }
  if (count > 0 && stealVoid(ctx, player, count)) return [];
  if (!voidFromLife(s, db)) {
    // บิรันบะ "ยกเว้นในคอร์สเต็ป": คอร์ที่ได้จากเอฟเฟกต์คอร์สเต็ป (ทวีปพลิกผัน) ไม่นับ (ผู้เล่นรายงาน 86.5.3)
    if (count > 0 && !s.queue[0]?.inCoreStep) s.voidGained = { ...(s.voidGained ?? {}), [player]: (s.voidGained?.[player] ?? 0) + count };
    return Array.from({ length: count }, () => newCore(ctx, player));
  }
  if (count > 0) emitStatic(ctx, staticSources(s, db, PLAYERS, 'voidFromLife'));
  const life = s.players[player].life;
  const got = life.splice(Math.max(0, life.length - count), count);
  if (got.length > 0) emit(ctx, { type: 'lifeLost', player, amount: got.length });
  if (allZones(s, player).every((z) => z.life.length === 0)) lifeZeroLose(ctx, player, opponentOf(player));
  return got;
}

/** การ์ดถูกทิ้งจากเด็คโดยเอฟเฟกต์ทิ้งเด็ค (ของใครก็ได้): trigger "milledAny" ของการ์ดใบนั้น (อยู่ในแทรชแล้ว) */
function queueMilledAny(ctx: Ctx, ids: string[], srcId?: string): void {
  queueRightAfterCurrent(ctx, () => {
    const batch = newBatch(ctx);
    // BS35 คิงชีต้า: subject = การ์ดเจ้าของเอฟเฟกต์ที่ทิ้งเด็ค ("ถูกทิ้งโดยเอฟเฟกต์ของ <ชื่อ>")
    for (const id of ids) queueTriggers(ctx, id, 'milledAny', batch, srcId ? { subject: srcId } : {});
    // BS35 นครกำแพงเมือง: เด็คของเราถูกทิ้ง (ทุกทาง)
    const owners = [...new Set(ids.map((id) => ctx.s.cards[id]!.owner))];
    for (const p of owners) {
      const milled = ids.filter((id) => ctx.s.cards[id]!.owner === p);
      for (const id of [...ctx.s.players[p].field]) queueTriggers(ctx, id, 'ownDeckMilled', batch, { milled });
    }
  });
}

function toBottom(ctx: Ctx, player: PlayerId, cardId: string): void {
  const deck = ctx.s.players[player].deck;
  removeFrom(deck, cardId);
  deck.push(cardId);
  emit(ctx, { type: 'cardsToDeckBottom', player, cardIds: [cardId] });
}

/** นำการ์ดออกจากที่อยู่เดิม (เด็ค/มือ/แทรช/ช่อง Burst) ถ้ามี */
/** การ์ดอยู่ในโซนใดโซนหนึ่งของผู้เล่น (เด็ค/มือ/แทรช/เบิร์ส/สนาม/รวมร่าง) */
function inAnyZone(ctx: Ctx, player: PlayerId, cardId: string): boolean {
  // 2VS2: การ์ดของทีมเราอยู่ในโซนของเจ้าของการ์ด (ของเพื่อนร่วมทีมก็ได้)
  const p = ctx.s.cards[cardId]?.owner === player ? ownerZones(ctx.s, cardId) : ctx.s.players[player];
  return p.deck.includes(cardId) || p.hand.includes(cardId) || p.trashCards.includes(cardId) || p.burst === cardId || onField(ctx, cardId) || !!ctx.s.depleting?.includes(cardId) || !!p.fieldMagics?.includes(cardId);
}

function detach(ctx: Ctx, player: PlayerId, cardId: string): 'deck' | 'hand' | 'burst' | 'trash' | 'other' {
  // การ์ดที่รอ: ย้ายไปที่ปลายทางจริงก่อน แล้วหยิบจากที่นั่น
  if (ctx.s.depleting?.includes(cardId)) finishWaiting(ctx, cardId);
  const p = ctx.s.cards[cardId]?.owner === player ? ownerZones(ctx.s, cardId) : ctx.s.players[player];
  if (p.deck.includes(cardId)) {
    removeFrom(p.deck, cardId);
    return 'deck';
  }
  if (p.hand.includes(cardId)) {
    removeFrom(p.hand, cardId);
    return 'hand';
  }
  if (p.trashCards.includes(cardId)) {
    takeFromTrash(ctx, cardId);
    return 'trash';
  }
  if (p.burst === cardId) {
    p.burst = null;
    return 'burst';
  }
  return 'other';
}

/** BS25 ซาเทิร์นสเลฟ: steps ของความสามารถ "เมื่ออัลติเมทนี้โจมตี" ที่มี U Trigger ของอัลติเมทนี้ (ทำงานได้ตอนนี้) · ไม่มี = null */
function copyableUTrigger(ctx: Ctx, cardId: string): Step[] | null {
  const { s, db } = ctx;
  const card = s.cards[cardId];
  if (!card || db.get(card.cardNo).type !== 'ultimate' || effectsNegated(s, db, cardId)) return null;
  const level = cardLevel(s, db, cardId);
  for (const a of db.get(card.cardNo).abilities) {
    if (a.kind !== 'trigger' || a.granted || !a.levels.includes(level)) continue;
    const on = Array.isArray(a.on) ? a.on : [a.on];
    if (!on.includes('attack') || !a.steps.some((st) => st.do === 'uTrigger')) continue;
    return a.steps;
  }
  return null;
}

/** เอฟเฟกต์นี้มาจากความสามารถของการ์ดเบรฟเอง (ไม่ใช่ [รวมร่าง] ที่ให้ผู้รวมร่าง) */
function ownBraveEffect(ctx: Ctx, item: QueuedEffect): boolean {
  const card = ctx.s.cards[item.sourceId];
  if (!card || item.grantedHost || item.source === null || item.source === undefined) return false;
  const def = ctx.db.get(card.cardNo);
  if (def.type !== 'brave') return false;
  const abs = def.abilities.filter((a) => a.source === item.source);
  return abs.length > 0 && !abs.some((a) => 'granted' in a && a.granted);
}

/**
 * อัญเชิญเบรฟแบบรวมร่างโดยตรงขณะมีผล "อัญเชิญในรูปแบบเสื่อมสภาพ" (เซฟิโร-แอรีส ฯลฯ) = เบรฟเสื่อมสภาพก่อนรวมร่าง
 * → สปิริตรวมร่างเสื่อมสภาพ (ทางการ: ルールQ&A 合体/交換/分離 Q.6 (ปรับใหม่) / Q.17 "合体する前のスピリットとブレイヴどちらかが疲労状態の場合、合体後は疲労状態")
 * · อิมาจินเสื่อมสภาพไม่ได้ (กติกา 17 ข้อ 5) = ไม่ใช้
 */
export function exhaustHostOnBraveSummon(ctx: Ctx, braveId: string, hostId: string, byEffect: boolean): void {
  const def = ctx.db.get(ctx.s.cards[braveId]!.cardNo);
  if (isImagine(def)) return;
  const ex = summonExhaustedSource(ctx.s, ctx.db, braveId, byEffect);
  if (!ex) return;
  ctx.s.cards[hostId]!.state = 'exhausted';
  emitStatic(ctx, ex);
}

/**
 * อัญเชิญการ์ดเบรฟจากมือโดยรวมร่างกับ hostId โดยตรง (ไม่วางคอร์) · "เมื่อเบรฟนี้ถูกอัญเชิญ" ทำงานตามปกติ (กติกา 04)
 * then = ทำต่อในเอฟเฟกต์นี้ (chosenId = ผู้รวมร่าง)
 */
function braveOntoDirect(ctx: Ctx, item: QueuedEffect, player: PlayerId, braveId: string, hostId: string, then?: Step[], opts: { noTriggers?: boolean; tempBattle?: boolean } = {}): void {
  const { s } = ctx;
  const from = detach(ctx, player, braveId);
  const host = s.cards[hostId]!;
  const brave = s.cards[braveId]!;
  host.braves.push(braveId);
  mergeUnderInto(s, braveId, host.id);
  brave.cores = [];
  exhaustHostOnBraveSummon(ctx, braveId, hostId, true);
  brave.state = host.state;
  emit(ctx, { type: 'summoned', player, cardId: braveId, paid: 0, from });
  emit(ctx, { type: 'braved', cardId: braveId, hostId });
  if (!opts.noTriggers) queueSummonTriggers(ctx, braveId, newBatch(ctx), { from, bySource: item.sourceId, level: braveSummonLevel(ctx, braveId) });
  if (opts.tempBattle && s.battle) s.battle.tempBraves = [...(s.battle.tempBraves ?? []), braveId];
  if (then?.length) {
    item.chosenId = hostId;
    item.steps.unshift(...then);
  }
  askImagineSide(ctx, item, braveId, hostId);
}

/** วางการ์ดลงสนามพร้อม Core (อัญเชิญไม่จ่ายคอสต์ / Brave ที่อยู่ต่อ) แล้วยิง trigger "ถูกอัญเชิญ" */
function putOnField(ctx: Ctx, item: QueuedEffect, step: Extract<Step, { do: 'placeCores' }>, cores: string[]): void {
  const { s } = ctx;
  const me = item.controller;
  const card = s.cards[step.cardId]!;
  const from = detach(ctx, me, step.cardId);
  const held = (s.depleting ?? []).filter((id) => s.cards[id]!.cores.length > 0);
  for (const id of cores) removeCore(s, id);
  // การ์ดที่รอลงแทรชแล้วถูกดึงคอร์ไปวางจนหมด = สูญสลายลงแทรชทันที ก่อน "เมื่อถูกอัญเชิญ" ของการ์ดที่ลงใหม่
  // (Q&A ทางการ Q4826 ดูแรน-คิด นำตัวที่ใช้ Summon Bolt กลับขึ้นมือได้ / Q5076)
  for (const id of held) if (s.cards[id]!.cores.length === 0 && !s.cards[id]!.waiting?.to) finishWaiting(ctx, id);
  // กันการ์ดใบเดียวอยู่บนสนามซ้ำ
  if (!s.players[me].field.includes(step.cardId)) s.players[me].field.push(step.cardId);
  card.cores = [...cores];
  card.state = step.state ?? 'refresh';
  // BSC05 มิสตี้ X05: อัญเชิญการ์ดสปิริตด้วยเอฟเฟกต์ของเรา = รูปแบบฟื้นสภาพ
  if (card.state === 'exhausted' && !step.clone && !step.noSummon && ctx.db.get(card.cardNo).type === 'spirit') {
    const src = staticSources(s, ctx.db, [me], 'effectSummonRefreshed').find((sr) => {
      const ab = ctx.db.get(s.cards[sr.cardId]!.cardNo).abilities.find((x) => x.kind === 'effectSummonRefreshed' && x.source === sr.source);
      return ab?.kind === 'effectSummonRefreshed' && (!ab.if || conditionHolds(s, sr.cardId, ab.if, false, false, ctx.db));
    });
    if (src) {
      card.state = 'refresh';
      emitStatic(ctx, src);
    }
  }
  // Bunshin: กลายเป็นสปิริตร่างแยก (ไม่ใช่การอัญเชิญ)
  if (step.clone) {
    // ร่างแยกวางข้างร่างต้น: ใบแรกขวา ใบที่สองซ้าย สลับกันขยายออกไป (ร่างต้นอยู่กลาง · เจ้าของโปรเจกต์กำหนด)
    const field = s.players[me].field;
    if (field.includes(item.sourceId) && item.sourceId !== step.cardId) {
      field.splice(field.indexOf(step.cardId), 1);
      const i = step.cloneIndex ?? 0;
      const src = field.indexOf(item.sourceId);
      field.splice(i % 2 === 0 ? src + 1 + i / 2 : src - (i - 1) / 2, 0, step.cardId);
    }
    emit(ctx, { type: 'bunshinPlaced', player: me, cardId: step.cardId, sourceId: item.sourceId, index: step.cloneIndex ?? 0 });
    {
      const batch = newBatch(ctx);
      for (const id of [...s.players[me].field]) if (id !== step.cardId) queueTriggers(ctx, id, 'allyBunshin', batch, { subject: step.cardId });
    }
    return;
  }
  if (step.noSummon) {
    emit(ctx, { type: 'braveSeparated', cardId: step.cardId, stays: true });
    // สปิริตรวมร่างที่โจมตีหายไปในแฟลชหลังโจมตี แล้วเลือกให้เบรฟอยู่ต่อ: เบรฟโจมตีต่อในรูปแบบเสื่อมสภาพ (กติกา 04 ข้อ 3)
    const battle = s.battle;
    if (step.continuesAttackOf && battle && battle.attackerId === step.continuesAttackOf && battle.step === 'flashBeforeBlock' && battle.flash) {
      battle.attackerId = step.cardId;
      battle.continuedBraves = { host: step.continuesAttackOf, ids: [step.cardId] };
      card.state = 'exhausted';
      // ผลกันป้องกันที่ผูกกับผู้โจมตีเดิม ("อัลติเมทนี้จะไม่ถูกป้องกัน…") ไม่ติดมากับเบรฟที่โจมตีต่อ
      // (รายงานผู้เล่น 83.0.0: บลิซซา-ไลก้า U Trigger ฮิตแล้วถูกทำลาย ไกอาโนะโฮโกะโจมตีต่อแบบป้องกันไม่ได้)
      delete battle.unblockable;
      delete battle.unblockLevels;
      delete battle.unblockLowerLevel;
      delete battle.blockBpBan;
      // "ต้องป้องกันด้วย 2 ตัว / Lv รวม N" ของผู้โจมตีเดิม (เบรฟแคนเซอร์ [รวมร่าง] / ไดบีท ฯลฯ) ก็ไม่ติดมา: ไม่ได้รวมร่างแล้ว = เงื่อนไขไม่ครบ (ผู้เล่นแจ้ง 86.7.6)
      if (battle.pairBlock || battle.levelBlock) {
        delete battle.pairBlock;
        delete battle.levelBlock;
        battle.maxBlockers = 1;
      }
      // ผลของการโจมตีที่ผู้โจมตีเดิมใส่ให้ตัวเอง (True Consecutive Blade / Consecutive Blade / ตีระบุ + "ต่อจำนวนที่ถูกทำลาย ส่งไลฟ์") ไม่ติดมากับเบรฟที่โจมตีต่อ
      // (ผู้เล่นรายงาน 86.9.1: เบิร์นนิ่ง-โซลดราก้อนถูกส่งกลับใต้เด็ค โอนิมารุโจมตีต่อแต่ยังต้องป้องกันได้ 2 ตัว + ส่งไลฟ์)
      if (battle.consecutiveBlade || battle.direct || battle.maxBlockers > 1) {
        battle.consecutiveBlade = false;
        battle.mustBlock = !!battle.mustBlockBeforeBlade && battle.mustBlock;
        delete battle.direct;
        delete battle.designated;
        battle.maxBlockers = 1;
      }
      delete battle.lifeOnBattlerGone;
      delete battle.lifeOnTarget;
    } else if (step.continuesAttackOf && battle?.continuedBraves?.host === step.continuesAttackOf) {
      // เบรฟใบที่ 2 ขึ้นไปจากผู้โจมตีเดียวกัน: เป็นตัวเลือกให้เจ้าของเลือกใบที่ต่อสู้ต่อ (pickContinuingAttacker)
      battle.continuedBraves.ids.push(step.cardId);
      card.state = 'exhausted';
    }
    return;
  }
  // BSC04 เซฟี่-แอริส: เมนสเต็ป ลงสนามในรูปแบบเสื่อมสภาพ
  {
    const ex = summonExhaustedSource(s, ctx.db, step.cardId, true);
    if (ex) {
      card.state = 'exhausted';
      emitStatic(ctx, ex);
    }
  }
  emit(ctx, { type: 'summoned', player: me, cardId: step.cardId, paid: 0, from: from === 'other' && item.sourceId === step.cardId ? 'burst' : from, ...(item.onStage ? { onStage: true as const } : {}) });
  if (item.onStage) item.onStageSummonedId = step.cardId;
  // กติกา 03: ดึงคอร์จากสปิริตบนสนามมาวาง = สปิริตนั้นสูญสลายทันที (เป็นส่วนของการอัญเชิญ ก่อน "เมื่อสปิริตนี้ถูกอัญเชิญ" ทำงาน)
  // กติกา 04 ข้อ 2: ร่างต้นที่สูญสลาย → ถามเรื่องเบรฟที่รวมร่างก่อน (แบบเดียวกับการอัญเชิญจากมือใน game.ts)
  checkDepletion(ctx);
  if (!s.players[me].field.includes(step.cardId)) return;
  // trigger ของการ์ดที่ลงสนามทำงานหลังเอฟเฟกต์นี้จบ
  queueSummonTriggers(ctx, step.cardId, step.batch ?? newBatch(ctx), { fromTrash: from === 'trash', from, byOnStage: !!item.onStage, byFriend: !!item.friend, bySummonBolt: !!item.summonBolt, bySource: item.sourceId, ...(step.noTriggers ? { noSummonTrigger: true } : {}), ...(step.paidOriginal ? { paidOriginal: true } : {}) });
}

/**
 * อัญเชิญการ์ดที่แสดงจากเด็คหลายใบพร้อมกัน: ตรวจทั้งหมดก่อน แล้วลงสนามพร้อมกัน
 * trigger "ถูกอัญเชิญ" ของทุกใบ (ที่ไม่ได้รวมร่าง) อยู่ในกลุ่มเดียวกัน เจ้าของเลือกลำดับได้
 */
/** BS27 บาร์บารอส: การ์ดของเราที่ให้ Summon Bolt อัญเชิญจากแทรชได้ (ยังไม่ได้ใช้ในเทิร์นนี้) */
function summonBoltTrashSource(ctx: Ctx, player: PlayerId): StaticSource | null {
  const { s, db } = ctx;
  if (s.phase !== 'attack') return null;
  for (const src of staticSources(s, db, [player], 'summonBoltFromTrash')) {
    const a = db.get(s.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'summonBoltFromTrash' && x.source === src.source);
    if (a?.kind !== 'summonBoltFromTrash' || !conditionHolds(s, src.cardId, a.if, false, false, db)) continue;
    if ((s.usedOncePerTurn ?? []).includes(onceKey(s, db, src.cardId, a.onceByName ? '@bolt-trash' : 'bolt-trash'))) continue;
    return src;
  }
  return null;
}

/** Poison Blade: การ์ดใบบนสุดเด็คของ deckOwner 1 ใบไปวางคว่ำใต้ targetId */
function poisonOne(ctx: Ctx, deckOwner: PlayerId, targetId: string): void {
  const p = ctx.s.players[deckOwner];
  const top = p.deck.shift();
  if (!top) return;
  const t = ctx.s.cards[targetId]!;
  t.under = [...(t.under ?? []), top];
  emit(ctx, { type: 'deckToUnder', player: deckOwner, cardId: targetId, cardIds: [top] });
  // BS24 ป่าเสียบหอก: "เมื่อการ์ดถูกวางใต้สปิริต/อัลติเมทของคู่แข่ง"
  const placer = opponentOf(t.owner);
  queueRightAfterCurrent(ctx, () => {
    const b = newBatch(ctx);
    for (const id of [...ctx.s.players[placer].field]) queueTriggers(ctx, id, 'oppUnderPlaced', b, { subject: targetId });
  });
}

/** เงื่อนไขมี selfBraved (บรรทัด [รวมร่าง] ของสปิริต) */
function condHasSelfBraved(c: Condition | undefined): boolean {
  if (!c) return false;
  if ('selfBraved' in c) return true;
  if ('all' in c) return c.all.some(condHasSelfBraved);
  return false;
}

function multiSummon(ctx: Ctx, player: PlayerId, choice: Extract<PendingChoice, { kind: 'multiSummon' }>, pick: ChoicePick): void {
  const { s, db } = ctx;
  const picks = typeof pick === 'object' && pick !== null && 'summons' in pick ? pick.summons : null;
  if (!picks) fail('INVALID_PICK', 'ต้องส่งรายการการ์ดที่จะอัญเชิญ');
  // ใบใน extra (ฟรอมาจ) ไม่นับใน max
  if (choice.max !== null && picks.filter((pk) => !choice.extra?.includes(pk.cardId)).length > choice.max) fail('TOO_MANY', `อัญเชิญได้สูงสุด ${choice.max} ใบ`);
  const usedCards = new Set<string>();
  const usedCores = new Set<string>();
  const usedHosts = new Set<string>();
  const taxOf = new Map<string, number>();
  for (const pk of picks) {
    if (!choice.candidates.includes(pk.cardId) || usedCards.has(pk.cardId)) fail('INVALID_PICK', 'เลือกการ์ดนี้ไม่ได้');
    usedCards.add(pk.cardId);
    const def = db.get(s.cards[pk.cardId]!.cardNo);
    const tax = effectSummonTax(s, db, pk.cardId).cost;
    if (tax > 0) taxOf.set(pk.cardId, tax);
    if (freeSummonBanSource(s, ctx.db, pk.cardId)) fail('INVALID_PICK', `${def.name} อัญเชิญไม่จ่ายคอสต์ไม่ได้`);
    if (def.abilities.some((a) => a.kind === 'minSummonPay')) fail('INVALID_PICK', `${def.name} อัญเชิญไม่จ่ายคอสต์ไม่ได้`);
    const ignoreCond = (choice.step as { ignoreCondition?: true } | undefined)?.ignoreCondition;
    if (effectSummonBanned(s, db, pk.cardId)) fail('SUMMON_BANNED', `ในเทิร์นนี้อัญเชิญ ${def.name} ไม่ได้ (เอฟเฟกต์ของคู่แข่ง)`);
    if (!ignoreCond && !effectSummonConditionOk(s, db, pk.cardId, !!s.queue[0]?.isBurst)) fail('SUMMON_CONDITION', `${def.name} ยังไม่ครบเงื่อนไขอัญเชิญ`);
    if (!ignoreCond) exhaustForSummonCondition(ctx, pk.cardId, !!s.queue[0]?.isBurst);
    if (pk.braveOnto) {
      if (def.type !== 'brave') fail('WRONG_CARD_TYPE', 'รวมร่างได้เฉพาะ Brave');
      if (usedHosts.has(pk.braveOnto) || !braveHostsFor(ctx, player, pk.cardId).includes(pk.braveOnto)) {
        fail('INVALID_HOST', `${def.name} รวมร่างกับสปิริตนี้ไม่ได้`);
      }
      usedHosts.add(pk.braveOnto);
    }
    const cores = pk.cores ?? [];
    for (const id of cores) {
      if (usedCores.has(id)) fail('DUPLICATE_CORE', 'ใช้ Core ดวงเดียวกันซ้ำ');
      assertUsableCore(ctx, player, id);
      usedCores.add(id);
    }
    if (pk.braveOnto) {
      if (cores.length !== tax) fail('WRONG_PAYMENT', `${def.name} ต้องจ่ายคอสต์เพิ่ม ${tax}`);
      continue;
    }
    const need = summonMinCores(s, db, pk.cardId) + tax;
    if (cores.length < need) fail('NOT_ENOUGH_CORES', tax > 0 ? `${def.name} ต้องใช้ Core อย่างน้อย ${need} ดวง (จ่ายคอสต์เพิ่ม ${tax} + วาง)` : `${def.name} ต้องวาง Core อย่างน้อย ${need} ดวง`);
  }

  // BS11 ริวเซ็น: สีละ 1 ใบ (การ์ดหลายสีนับเป็นสีใดสีหนึ่งของมัน: ต้องจับคู่การ์ด→สีที่ไม่ซ้ำกันได้)
  if (choice.step.do === 'summonFromHandFree' && choice.step.distinctColors) {
    const colorsOf = picks.map((pk) => db.get(s.cards[pk.cardId]!.cardNo).colors as string[]);
    const used = new Set<string>();
    const fit = (i: number): boolean => i >= colorsOf.length || colorsOf[i]!.some((c) => !used.has(c) && (used.add(c), fit(i + 1) || (used.delete(c), false)));
    if (!fit(0)) fail('INVALID_PICK', 'อัญเชิญได้สีละ 1 ใบ');
  }
  // คอสต์รวมไม่เกินค่าที่กำหนด (BS23 ไชนิ่ง-ริวแมน / BS05 ยาคุโมะ / BS28 อิชู-บารัม)
  if (choice.costBudget !== undefined) {
    const total = picks.reduce((n, pk) => n + (choice.zoneCost ? baseCost(s, db, pk.cardId) : db.get(s.cards[pk.cardId]!.cardNo).cost), 0);
    if (total > choice.costBudget) fail('TOO_MANY', `คอสต์รวมต้องไม่เกิน ${choice.costBudget}`);
  }
  // BSC04 ไดอาน่า-เฟลอร์ X: เบรฟต้องรวมร่าง
  if (braveSpiritBanSource(s, ctx.db, player) && picks.some((pk) => !pk.braveOnto && ctx.db.get(s.cards[pk.cardId]!.cardNo).type === 'brave'))
    fail('SUMMON_BANNED', 'อัญเชิญเบรฟในรูปแบบสปิริตไม่ได้ (เอฟเฟกต์ของคู่แข่ง)');
  // BS30 ชุทรา: อัญเชิญอัลติเมทด้วยเอฟเฟกต์ (หลายใบพร้อมกัน) = ต้องคืนอัลติเมทคอสต์ ≤N ของตัวเองใบละ 1 ตัว · มีไม่พอ = อัญเชิญไม่ได้
  const ultPicks = picks.filter((pk) => ctx.db.get(s.cards[pk.cardId]!.cardNo).type === 'ultimate').map((pk) => pk.cardId);
  let ultTax: { maxCost: number } | null = null;
  if (ultPicks.length > 0) {
    const tax = staticSources(s, ctx.db, PLAYERS, 'effectUltSummonTax')[0];
    if (tax) {
      const a = ctx.db.get(s.cards[tax.cardId]!.cardNo).abilities.find((x) => x.kind === 'effectUltSummonTax' && x.source === tax.source);
      ultTax = { maxCost: a?.kind === 'effectUltSummonTax' ? a.maxCost : 6 };
      const avail = s.players[player].field.filter((id) => ctx.db.get(s.cards[id]!.cardNo).type === 'ultimate' && fieldCost(s, ctx.db, id) <= ultTax!.maxCost).length;
      if (avail < ultPicks.length) fail('SUMMON_BANNED', `ต้องนำอัลติเมทคอสต์ไม่เกิน ${ultTax.maxCost} ของเรากลับใต้สุดเด็คใบละ 1 ตัว (มี ${avail} ตัว · ${ctx.db.get(s.cards[tax.cardId]!.cardNo).name})`);
      emitStatic(ctx, tax);
    }
  }
  const summoned: string[] = [];
  const fromHand = choice.step.do === 'summonFromHandFree';
  const fromTrash = choice.step.do === 'summonFromTrashBudget';
  const from = fromHand ? 'hand' : fromTrash ? 'trash' : 'deck';
  for (const pk of picks) {
    const card = s.cards[pk.cardId]!;
    // BS10 สิงโตควันม่วง: Core ที่ส่งมา = จ่ายคอสต์เพิ่มก่อน (Core ธรรมดาก่อน Soul Core) ที่เหลือวางบนการ์ด
    const tax = taxOf.get(pk.cardId) ?? 0;
    let place = pk.cores ?? [];
    if (tax > 0) {
      const all = pk.cores ?? [];
      const pay = [...all.filter((id) => !s.cores[id]!.isSoul), ...all.filter((id) => s.cores[id]!.isSoul)].slice(0, tax);
      for (const id of pay) {
        removeCore(s, id);
        s.players[player].trashCores.push(id);
      }
      emitStatic(ctx, effectSummonTax(s, ctx.db, pk.cardId).sources);
      place = all.filter((id) => !pay.includes(id));
    }
    if (fromTrash) takeFromTrash(ctx, pk.cardId);
    else removeFrom(s.players[player][fromHand ? 'hand' : 'deck'], pk.cardId);
    if (pk.braveOnto) {
      const host = s.cards[pk.braveOnto]!;
      host.braves.push(pk.cardId);
      card.cores = [];
      exhaustHostOnBraveSummon(ctx, pk.cardId, pk.braveOnto, true);
      card.state = host.state;
      emit(ctx, { type: 'summoned', player, cardId: pk.cardId, paid: 0, from });
      emit(ctx, { type: 'braved', cardId: pk.cardId, hostId: pk.braveOnto });
      summoned.push(pk.cardId);
      continue;
    }
    for (const id of place) removeCore(s, id);
    s.players[player].field.push(pk.cardId);
    card.cores = [...place];
    card.state = choice.step.do === 'revealSummon' && choice.step.exhausted ? 'exhausted' : 'refresh';
    {
      const ex = summonExhaustedSource(s, ctx.db, pk.cardId, true);
      if (ex) {
        card.state = 'exhausted';
        emitStatic(ctx, ex);
      }
    }
    emit(ctx, { type: 'summoned', player, cardId: pk.cardId, paid: 0, from });
    summoned.push(pk.cardId);
  }
  // กติกา 03: ดึงคอร์จากสปิริตบนสนามมาวาง = สปิริตนั้นสูญสลายทันที ก่อน "เมื่อสปิริตนี้ถูกอัญเชิญ" ทำงาน (แบบเดียวกับ placeCores)
  // (ผู้เล่นรายงาน: โซดิแอคอัญเชิญหลายใบ ดึงคอร์จากพิกซิสลิซาร์ด → เอฟเฟกต์อัญเชิญที่ให้ทำลายสปิริตของเราเลือกตัวที่ควรสูญสลายไปแล้วได้)
  checkDepletion(ctx);
  const batch = newBatch(ctx);
  const cur = s.queue[0];
  for (const pk of [...picks].reverse()) if (pk.braveOnto && s.cards[pk.braveOnto]?.braves.includes(pk.cardId)) askImagineSide(ctx, cur, pk.cardId, pk.braveOnto);
  for (const id of summoned.filter((x) => s.players[player].field.includes(x) || braveHostOf(s, x)))
    queueSummonTriggers(ctx, id, batch, {
      from,
      ...(fromTrash ? { fromTrash: true } : {}),
      byOnStage: !!cur?.onStage,
      byFriend: !!cur?.friend,
      bySummonBolt: !!cur?.summonBolt,
      ...(cur ? { bySource: cur.sourceId } : {}),
      ...(braveHostOf(s, id) ? { level: braveSummonLevel(ctx, id) } : {}),
      ...((choice.step.do === 'summonFromHandFree' || choice.step.do === 'revealSummon' || choice.step.do === 'summonFromTrashBudget') && choice.step.noTriggers ? { noSummonTrigger: true } : {}),
    });
  if (cur) cur.summonedCount = (cur.summonedCount ?? 0) + summoned.length;
  // BS30 ชุทรา: คืนอัลติเมทใบละ 1 ตัว (ไม่นับอัลติเมทที่เพิ่งอัญเชิญ)
  if (ultTax && cur) for (let i = 0; i < ultPicks.length; i++) cur.steps.unshift({ do: 'ultSummonTaxReturn', maxCost: ultTax.maxCost, exceptIds: ultPicks });
  // BS23 ไชนิ่ง-ริวแมน: "เมื่ออัญเชิญโดยเอฟเฟกต์นี้" ทำต่อครั้งเดียว
  if (fromHand && choice.step.do === 'summonFromHandFree' && choice.step.then && summoned.length > 0 && cur) cur.steps.unshift(...choice.step.then);
  if (fromHand || fromTrash) return;
  const rest = choice.revealed.filter((id) => !usedCards.has(id));
  const restStep = choice.step.do === 'revealSummon' ? choice.step.rest : undefined;
  if (rest.length > 0 && restStep === 'trash') mill(ctx, player, rest);
  // BS27 ฟรอมาจ: "เมื่ออัญเชิญสปิริตด้วย Mealtiply" (การ์ดที่ Mealtiply นั้นทิ้ง)
  if (choice.step.do === 'revealSummon' && choice.step.mealtiply && summoned.length === 0) queueMealtiplyMissed(ctx, player, cur);
  if (choice.step.do === 'revealSummon' && choice.step.mealtiply && summoned.length > 0) {
    const trashed = restStep === 'trash' ? rest : [];
    const b2 = newBatch(ctx);
    // Q&A ทางการ Q5952: ฟรอมาจที่ถูกอัญเชิญด้วย Mealtiply นั้นเอง (Lv2) นำการ์ดที่ทิ้งขึ้นมือไม่ได้ = การ์ดที่เพิ่งอัญเชิญไม่ทำงาน
    for (const id of [...s.players[player].field]) if (!summoned.includes(id)) queueTriggers(ctx, id, 'mealtiplySummoned', b2, { milled: trashed, subject: summoned[0] });
  }
  else if (rest.length > 0 && restStep === 'hand' && cur) revealedToHand(ctx, cur, player, rest);
  else if (rest.length > 0 && restStep === 'top') s.queue[0]!.steps.unshift({ do: 'toDeckTop', cardIds: rest });
  else if (rest.length > 0) s.queue[0]!.steps.unshift({ do: 'toDeckBottom', cardIds: rest });
}

/** BS29 คิกนา-สวอน Mk-II: จำกัดจำนวนใบที่ทิ้งจากเด็คด้วยเอฟเฟกต์ต่อเทิร์น */
function capMillAll(ctx: Ctx, player: PlayerId, n: number): number {
  const cap = millCapAllLeft(ctx.s, ctx.db, player);
  if (!cap || n <= cap.left) return n;
  if (ctx.s.players[player].deck.length > cap.left) emitStatic(ctx, cap.src);
  return cap.left;
}
function noteMillAll(ctx: Ctx, player: PlayerId, n: number): void {
  const rec = ctx.s.milledAll?.turn === ctx.s.turn ? ctx.s.milledAll : { turn: ctx.s.turn };
  ctx.s.milledAll = { ...rec, [player]: (rec[player] ?? 0) + n };
}

/** BS23 เจมิไนซ์: การ์ดที่เปิดจากเด็คที่ไม่ได้อัญเชิญ ขึ้นมือ (ชโตรม-ไฮด์ล็อก = อยู่บนสุดเด็คตามเดิม) */
function revealedToHand(ctx: Ctx, item: QueuedEffect, player: PlayerId, ids: string[]): void {
  if (gainLocked(ctx, item.sourceId)) return;
  const p = ctx.s.players[player];
  for (const id of ids) {
    if (!p.deck.includes(id)) continue;
    removeFrom(p.deck, id);
    p.hand.push(id);
    emit(ctx, { type: 'cardToHand', player, cardId: id, from: 'deck' });
  }
}

/** BS12 ฮาคุไร: step ที่นำการ์ดบนสนามกลับขึ้นมือ/เข้ากอง */
// returnSubjectToDeck (มาคินะ) ไม่อยู่ในนี้: ลบล้างเอฟเฟกต์ของเป้าก่อน แล้วค่อยตรวจกันเด้งตอนนำกลับ (resolveChoice)
const BOUNCE_STEPS = new Set<string>(['bounceSubject', 'bounceOpponent', 'bounceAllOpponent', 'returnAllChosenColor', 'opponentTotalBp']);
/** step ที่เสื่อมสภาพการ์ดของคู่แข่ง (BS27 สตีมสเนค: exhaustImmuneAllies) */
const EXHAUST_STEPS = new Set<string>(['exhaustSubject', 'exhaustOpponent', 'exhaustAllOpponent', 'exhaustOpponentTotalBp', 'exhaustOpponentTotalCost', 'exhaustAllChosenColor']);

/** "ต่อจำนวน ..." ของ step */
function countPer(ctx: Ctx, item: QueuedEffect, per: CountPer): number {
  // BSC04 แคธี่-เรม: จำนวนเจ็มสีนี้บนฟิลด์เรา
  if (per.ownSymbols) return fieldSymbols(ctx.s, ctx.db, item.controller)[per.ownSymbols] ?? 0;
  const { s, db } = ctx;
  const me = item.controller;
  const self = selfOf(ctx, item);
  let n = 0;
  if (per.allies) {
    const f = withTeamOf(s, db, per.allies, self, item.subjectId);
    const field = per.anySide ? [...s.players.p1.field, ...s.players.p2.field] : s.players[me].field;
    void field;
    n = countAllies(s, db, me, f, field.filter((id) => f.types || isSpiritCard(s, db, id)));
    // เมื่อถูกทำลาย: การ์ดนี้ลงแทรชไปแล้ว แต่ข้อความนับตอนยังอยู่บนสนาม
    if (per.withSelf && s.cards[self] && !field.includes(self) && matchesFilter(s, db, self, f)) n++;
    // BS24 ฟลิก: "เมื่อสปิริต…ถูกทำลาย, ต่อสปิริต…" นับตัวที่ถูกทำลาย (ต้นเหตุ) ตามจังหวะที่ยังอยู่บนสนาม
    const sub = item.subjectId;
    if (per.withSubject && sub && sub !== (per.withSelf ? self : '') && s.cards[sub] && !field.includes(sub) && matchesFilter(s, db, sub, f)) n++;
  } else if (per.trashCards) n = myTrash(s, me).filter((id) => matchesFilter(s, db, id, per.trashCards!)).length;
  // BS28 (ฟ้า): การ์ดนอกมือของเรา
  else if (per.outsideCards) n = outsideCount(s, db, me, per.outsideCards);
  else if (per.reserveCores) n = s.players[me].reserve.length;
  else if (per.songs) n = (s.players[me].songs ?? []).length;
  else if (per.subjectBraves) n = item.subjectId && s.cards[item.subjectId] ? s.cards[item.subjectId]!.braves.length : 0;
  // BS23 ซาจิตโต้-อพอลโลดราก้อน: เบรฟที่รวมร่างอยู่กับการ์ดนี้
  else if (per.selfBraves) n = s.cards[self] && s.players[s.cards[self]!.owner].field.includes(self) ? s.cards[self]!.braves.length : 0;
  else if (per.distinctTeams) n = distinctTeams(s, db, me);
  else if (per.destroyedByThis) n = (item.destroyedByThis ?? []).filter((d) => d.opponent).length;
  else if (per.destroyedToTrashByThis) {
    // ลงแทรชแล้ว หรือรอลงแทรชโดยไม่มีเอฟเฟกต์ที่รอคิวอยู่ซึ่งจะพาใบนั้นกลับขึ้นมือ/คงอยู่บนสนาม
    const rescued = (id: string) => s.queue.some((q) => q !== item && (q.sourceId === id || q.subjectId === id) && /ToHand|staySelfFromWaiting|summonSubject|summonThis/.test(JSON.stringify(q.steps)));
    n = (item.destroyedByThis ?? []).filter((d) => {
      if (!d.opponent || !d.id || !s.cards[d.id]) return false;
      const owner = s.cards[d.id]!.owner;
      if (allZones(s, owner).some((z) => z.trashCards.includes(d.id!))) return true;
      return !!s.depleting?.includes(d.id) && !s.cards[d.id]!.waiting?.to && !rescued(d.id);
    }).length;
  }
  else if (per.destroyedSpiritsByThis) n = (item.destroyedByThis ?? []).filter((d) => d.opponent && (d.type === 'spirit' || d.type === 'brave')).length;
  else if (per.destroyedByThisAll) n = (item.destroyedByThis ?? []).length;
  else if (per.opponents) n = s.players[opponentOf(me)].field.filter((id) => matchesFilter(s, db, id, per.opponents!)).length;
  else if (per.voidGained) n = item.voidGain ?? 0;
  else if (per.selfLevel) n = item.soulDriveLevel ?? (s.players[s.cards[self]!.owner].field.includes(self) ? cardLevel(s, db, self) : 0);
  else if (per.destroyedSymbolsByThis) n = (item.destroyedByThis ?? []).filter((d) => d.opponent).reduce((k, d) => k + (d.symbols ?? 0), 0);
  // ---------------- BS11
  else if (per.handIncrease) n = item.handIncrease ?? 0;
  // SD28 เอ็กซอสต์เอนด์: จำนวนการ์ดในมือคู่แข่ง
  else if (per.opponentHand) n = handCards(s, opponentOf(me)).length; // ไม่นับนอกมือ (กติกา 14 ข้อ 1)
  else if (per.bouncedByThis) n = item.bouncedCount ?? 0;
  // ---------------- BS12
  else if (per.burstKills) n = s.burstKills && s.burstKills.burstId === item.subjectId ? s.burstKills.count : 0;
  else if (per.milledByThis) n = (item.milled ?? []).filter((id) => matchesFilter(s, db, id, per.milledByThis!)).length;
  else if (per.summonedByThis) n = item.summonedCount ?? 0;
  else if (per.discardedByThis) n = item.discardedCount ?? 0;
  else if (per.discardedCostByThis) n = item.discardedCost ?? 0;
  else if (per.alliesDistinctNames) n = new Set(s.players[me].field.filter((id) => spiritLikeId(ctx, id) && matchesFilter(s, db, id, per.alliesDistinctNames!)).map((id) => db.get(s.cards[id]!.cardNo).name)).size;
  // ---------------- BS14
  else if (per.uTriggerCost) n = item.uTriggerCost ?? 0;
  // BS26 เบรฟพิสเกส / ควีนไนท์แมร์
  else if (per.depletedByThis) n = (item.depletedIds ?? []).filter((id) => matchesFilter(s, db, id, per.depletedByThis!)).length;
  else if (per.returnedByThis) n = item.returnedCount ?? 0;
  // BS27 Poison Blade
  else if (per.underCount) n = item.underCount ?? 0;
  else if (per.underAny) n = (item.underCount ?? 0) > 0 ? 1 : 0;
  else if (per.opponentUnder) n = underTotal(s, opponentOf(me));
  // BS26 เบอร์แมน: ผลรวม BP
  else if (per.bpSum) n = s.players[me].field.filter((id) => matchesFilter(s, db, id, per.bpSum!)).reduce((k, id) => k + currentBp(s, db, id), 0);
  else if (per.uTriggerHits) n = item.uTriggerHits ?? 0;
  else if (per.coresRemovedByThis) n = item.coresRemoved ?? 0;
  else if (per.destroyedLevelByThis) n = (item.destroyedByThis ?? []).reduce((k, d) => k + (d.level ?? 0), 0);
  else if (per.refreshedByThis) n = (item.refreshedByThis ?? []).length;
  else if (per.exhaustedByThis) n = item.exhaustedCount ?? 0;
  else if (per.battleKills) n = s.battle?.attackerKills ?? 0;
  else if (per.shownByThis) n = item.shownCount ?? 0;
  else if (per.selfCores) n = s.players[s.cards[self]!.owner].field.includes(self) ? s.cards[self]!.cores.length : 0;
  else if (per.opponentLife) n = allZones(s, opponentOf(me)).reduce((k, z) => Math.max(k, z.life.length), 0);
  else if (per.selfSymbols) n = s.players[s.cards[self]!.owner].field.includes(self) ? cardSymbolTotal(s, db, self) : 0;
  // SD33 Run The Distance: เจ็มของตัวที่โจมตี (subject) · ออกจากสนามแล้ว = 0
  else if (per.subjectSymbols) n = item.subjectId && s.cards[item.subjectId] && s.players[s.cards[item.subjectId]!.owner].field.includes(item.subjectId) ? cardSymbolTotal(s, db, item.subjectId) : 0;
  else if (per.gemColors) {
    if (per.gemColors === true) n = gemColorCount(s, db, me);
    else {
      const f = per.gemColors;
      const colors = new Set<string>();
      for (const id of s.players[me].field) {
        if (!isSpiritCard(s, db, id) || !matchesFilter(s, db, id, f)) continue;
        const all = allColorOverride(s, db);
        for (const x of [id, ...s.cards[id]!.braves]) for (const [c, k] of Object.entries(db.get(s.cards[x]!.cardNo).symbols)) if ((k ?? 0) > 0 && c !== 'ultimate') colors.add(all ?? c);
        for (const [c, k] of Object.entries(extraSymbols(s, db, id)) as [string, number | undefined][]) if ((k ?? 0) > 0 && c !== 'ultimate') colors.add(all ?? c);
      }
      n = colors.size;
    }
  }
  const k = Math.floor(n / (per.div ?? 1));
  return per.max !== undefined ? Math.min(per.max, k) : k;
}

/** รีเซ่-โครมเวล: การ์ดของเราที่ให้ On Stage เสื่อมสภาพแทนกลับใต้เด็คได้ */
function onStageReplaceSource(ctx: Ctx, player: PlayerId): StaticSource | null {
  const { s, db } = ctx;
  for (const id of s.players[player].field) {
    if (effectsNegated(s, db, id)) continue;
    const lv = cardLevel(s, db, id);
    for (const ab of db.get(s.cards[id]!.cardNo).abilities) {
      if (ab.kind !== 'onStageReplace' || !ab.levels.includes(lv) || !conditionHolds(s, id, ab.if, false, false, db)) continue;
      // แบ็คสเตจ: เสื่อมสภาพเน็กซัสนี้แทน = ต้องฟื้นสภาพอยู่
      if (ab.exhaustSelf && s.cards[id]!.state !== 'refresh') continue;
      return { cardId: id, source: ab.source };
    }
  }
  return null;
}

/** การ์ดที่ถูกทิ้งจากเด็คโดยคู่แข่งแล้วทำให้ "ในเทิร์นนี้เด็คไม่ถูกทิ้ง" ทันที (trigger ในแทรช milledByOpponent + noMillThisTurn) */
function millStopper(db: Ctx["db"], cardNo: string): boolean {
  return db.get(cardNo).abilities.some((a) => a.kind === 'trigger' && a.zone === 'trash' && (Array.isArray(a.on) ? a.on : [a.on]).includes('milledByOpponent') && a.steps.some((st) => st.do === 'noMillThisTurn'));
}

function mill(ctx: Ctx, player: PlayerId, cardIds: string[]): void {
  const p = ctx.s.players[player];
  for (const id of cardIds) {
    removeFrom(p.deck, id);
    p.trashCards.push(id);
  }
  emit(ctx, { type: 'milled', player, cardIds });
}

/** action `choose`: ทำ step ที่รออยู่ให้จบด้วยตัวเลือกของผู้เล่น แล้วเดินคิวต่อ */
export function resolveChoice(ctx: Ctx, player: PlayerId, pick: ChoicePick): void {
  const { s } = ctx;
  const choice = s.choice;
  if (!choice) fail('NO_CHOICE', 'ไม่มีอะไรให้เลือก');
  if (choice.player !== player) fail('NOT_YOUR_CHOICE', 'ยังไม่ถึงตาคุณเลือก');
  // ผลการเลือกอาจนำการ์ดขึ้นมือ: เทียบมือตอนคิวเดินต่อ (drainQueue → flushChoiceHands)
  if (s.queue[0]?.started) {
    const gainBy = s.queue[0].handGainBy === undefined ? s.queue[0].controller : s.queue[0].handGainBy;
    if (gainBy) ctx.choiceHands = { before: handSnap(s), controller: gainBy };
  }
  if (choice.kind === 'order') {
    // เรียงทั้งหมดทีเดียว: { order: [index…] } ครบทุกอันไม่ซ้ำ → จัดคิวตามนั้น แล้วทำงานต่อกันโดยไม่ถามซ้ำ
    if (pick && typeof pick === 'object' && 'order' in pick) {
      const idx = pick.order.map(Number);
      const n = choice.effects.length;
      if (idx.length !== n || new Set(idx).size !== n || idx.some((i) => !Number.isInteger(i) || i < 0 || i >= n)) fail('INVALID_PICK', 'ลำดับไม่ถูกต้อง');
      const group = s.queue.splice(0, n);
      const ordered = idx.map((i) => group[i]!);
      for (const q of ordered) q.preOrdered = true;
      s.queue.unshift(...ordered);
      s.choice = null;
      startEffect(ctx, ordered[0]!);
      runQueue(ctx);
      return;
    }
    if (typeof pick !== 'number' || !choice.effects[pick]) fail('INVALID_PICK', 'ตัวเลือกไม่ถูกต้อง');
    const [chosen] = s.queue.splice(pick, 1);
    s.queue.unshift(chosen!);
    s.choice = null;
    startEffect(ctx, chosen!);
    runQueue(ctx);
    return;
  }
  const step = choice.step;
  /** เอฟเฟกต์ที่ถามอยู่ (ต้องจับไว้ก่อน: การทำลายอาจแทรกเอฟเฟกต์แทนที่ไว้หน้าคิว) */
  const cur = s.queue[0]!;
  if (cur) {
    useSeat(s, cur.controller, itemSeat(s, cur));
    if (s.mode === '2v2') useSeat(s, opponentOf(cur.controller), cur.oppSeat ?? 0);
  }

  if (choice.kind === 'multiSummon') {
    multiSummon(ctx, player, choice, pick);
    s.choice = null;
    runQueue(ctx);
    return;
  }

  if (choice.kind === 'arrange') {
    const order = typeof pick === 'object' && pick !== null && 'order' in pick ? pick.order : null;
    if (!order || order.length !== choice.cardIds.length || new Set(order).size !== order.length || !order.every((id) => choice.cardIds.includes(id))) {
      fail('INVALID_PICK', 'ต้องเรียงลำดับการ์ดให้ครบทุกใบ');
    }
    const deck = s.players[s.cards[order[0]!]!.owner].deck;
    for (const id of order) removeFrom(deck, id);
    if (choice.where === 'top') deck.unshift(...order);
    else deck.push(...order);
    if (choice.where === 'bottom') emit(ctx, { type: 'cardsToDeckBottom', player, cardIds: order });
    s.choice = null;
    runQueue(ctx);
    return;
  }

  if (choice.kind === 'multiCard' && choice.budget) {
    // ฟง-นีด: เลือกกี่ตัวก็ได้ ค่ารวมไม่เกินงบ แล้วผลเกิดกับทุกตัวพร้อมกัน
    const cards = typeof pick === 'object' && pick !== null && 'cards' in pick ? pick.cards : null;
    if (!cards || new Set(cards).size !== cards.length || !cards.every((id) => choice.candidates.includes(id))) fail('INVALID_PICK', 'เลือกการ์ดไม่ถูกต้อง');
    const budget = choice.budget;
    const sum = cards.reduce((n, id) => n + (budget.values[id] ?? 0), 0);
    if (sum > budget.max) fail('INVALID_PICK', `${budget.label} รวมเกิน ${budget.max}`);
    if (budget.min && cards.length < budget.min) fail('INVALID_PICK', `ต้องเลือก ${budget.min} ใบ`);
    const picks = choice.candidates.filter((id) => cards.includes(id));
    // BS16 แกรน-โวเดน: ที่ไม่ได้เลือกคงไว้ กลับไปใต้สุดเด็ค (เฉพาะตัวที่รับผลเอฟเฟกต์นี้ได้)
    if (choice.step.do === 'keepBounceRest') {
      const rest = choice.candidates.filter((id) => !picks.includes(id) && !effectBlocked(s, ctx.db, cur.sourceId, id));
      if (rest.length > 0) cur.steps.unshift({ do: 'returnCardsTo', cardIds: rest, to: 'deckBottom' });
      s.choice = null;
      runQueue(ctx);
      return;
    }
    // BSC05 บันริ X: การ์ดที่เลือกจากแทรช → บนสุดเด็คโดยเรียงลำดับได้
    if (choice.step.do === 'trashToDeckTop') {
      for (const id of picks) {
        takeFromTrash(ctx, id);
        ownerZones(s, id).deck.unshift(id);
      }
      if (picks.length > 0) cur.steps.unshift({ do: 'toDeckTop', cardIds: picks });
      s.choice = null;
      runQueue(ctx);
      return;
    }
    // BS25 ดาร์คแมทเทอร์: การ์ดที่เลือกจากแทรช → บนสุดเด็ค แล้วเลือกว่าจะไว้บนสุดหรือใต้สุด (เรียงลำดับได้)
    if (choice.step.do === 'trashToDeckChosen') {
      if (picks.length > 0) {
        // 2VS2: การ์ดในแทรชของเพื่อนกลับเด็คของเจ้าของการ์ด
        for (const id of picks) {
          takeFromTrash(ctx, id);
          ownerZones(s, id).deck.unshift(id);
        }
        cur.steps.unshift({
          do: 'chooseOne',
          options: [
            { label: `นำ ${picks.length} ใบไปไว้บนสุดเด็ค`, steps: [{ do: 'toDeckTop', cardIds: picks }] },
            { label: `นำ ${picks.length} ใบไปไว้ใต้สุดเด็ค`, steps: [{ do: 'toDeckBottom', cardIds: picks }] },
          ],
        });
      }
      s.choice = null;
      runQueue(ctx);
      return;
    }
    // BSC02 ทริคสเตอร์: วางแสดงนอกมือทุกใบที่เลือก แล้วทำต่อ (จั่วต่อใบ)
    if (choice.step.do === 'showFromHandAny') {
      s.shownCards = [...(s.shownCards ?? []), ...picks];
      for (const id of picks) emit(ctx, { type: 'cardShown', player, cardId: id });
      cur.shownCount = picks.length;
      cur.shownIds = [...picks];
      if (picks.length > 0) cur.steps.unshift(...choice.step.then);
      s.choice = null;
      runQueue(ctx);
      return;
    }
    // BSC02 ฮาร์ดบีท: กลับใต้สุดเด็คทุกตัวที่เลือก → เปิดใบบนสุดเท่าจำนวนนั้น อัญเชิญไม่จ่ายคอสต์กี่ใบก็ได้ (ไม่ทำงาน "เมื่อถูกอัญเชิญ") ที่เหลือทิ้ง
    if (choice.step.do === 'alliesToBottomReveal') {
      for (const id of picks) returnCard(ctx, id, 'deckBottom');
      if (picks.length > 0) cur.steps.unshift({ do: 'revealSummon', count: picks.length, filter: choice.step.summon, max: null, rest: 'trash', noTriggers: true });
      s.choice = null;
      runQueue(ctx);
      return;
    }
    if (picks.length > 0) cur.steps.unshift({ do: 'applyPicks', picks, step: { ...choice.step, final: true } as Step, player, kage: player === cur.controller && KAGE_STEPS.has(choice.step.do) });
    s.choice = null;
    runQueue(ctx);
    return;
  }
  if (choice.kind === 'multiCard') {
    const cards = typeof pick === 'object' && pick !== null && 'cards' in pick ? pick.cards : null;
    if (!cards || cards.length !== choice.count || new Set(cards).size !== cards.length || !cards.every((id) => choice.candidates.includes(id))) {
      fail('INVALID_PICK', `ต้องเลือก ${choice.count} ใบ (ไม่ซ้ำ)`);
    }
    // เรียงตามลำดับตัวเลือก (deterministic ไม่ขึ้นกับลำดับที่คลิก)
    const picks = choice.candidates.filter((id) => cards.includes(id));
    cur.steps.unshift({ do: 'applyPicks', picks, step: { ...choice.step, count: 1 } as Step, player, kage: player === cur.controller && KAGE_STEPS.has(choice.step.do) });
    s.choice = null;
    runQueue(ctx);
    return;
  }

  if (choice.kind === 'distribute') {
    const alloc = typeof pick === 'object' && pick !== null && 'alloc' in pick ? pick.alloc : null;
    if (!alloc) fail('INVALID_PICK', 'ต้องส่งจำนวนคอร์ของแต่ละตัว');
    let sum = 0;
    for (const [id, n] of Object.entries(alloc)) {
      if (!choice.candidates.includes(id) || !Number.isInteger(n) || n < 0 || n > choice.caps[id]!) fail('INVALID_PICK', 'จำนวนคอร์ไม่ถูกต้อง');
      sum += n;
    }
    if (sum !== choice.total) fail('INVALID_PICK', `ต้องเลือกคอร์รวม ${choice.total} เม็ด`);
    // เรียงตามลำดับตัวเลือก (deterministic ไม่ขึ้นกับลำดับคีย์ที่ส่งมา)
    const entries = choice.candidates.filter((id) => (alloc[id] ?? 0) > 0).map((id) => ({ cardId: id, n: alloc[id]! }));
    // กองคอร์ในรีเสิร์ฟ/แทรชของคู่แข่ง (มุโดว / เฮล-สคัล)
    // BS28 บับบลี่คอนฟิวส์: จัดคอร์ของการ์ดที่ระบุใหม่ (ตัวละอย่างน้อย 1 เม็ด · โซลคอร์ย้ายไปด้วยตามลำดับ)
    if (step.do === 'rearrangeOpponentCores') {
      const ids = choice.candidates.filter((id) => onField(ctx, id));
      if (ids.some((id) => (alloc[id] ?? 0) < 1)) fail('INVALID_PICK', 'ทำให้คอร์เป็น 0 เม็ดไม่ได้');
      const pool = ids.flatMap((id) => s.cards[id]!.cores);
      let at = 0;
      for (const id of ids) {
        const n = alloc[id] ?? 0;
        s.cards[id]!.cores = pool.slice(at, at + n);
        at += n;
      }
      emit(ctx, { type: 'coresMoved', player, count: pool.length });
      s.choice = null;
      runQueue(ctx);
      return;
    }
    // BS28 เซย์ริวบิ: คอร์ในแทรชไปรีเสิร์ฟของเราเอง
    if (step.do === 'trashCoresSpread') {
      for (const e of entries.filter((x) => x.cardId.startsWith('pile:reserve:'))) {
        const p = s.players[player];
        const moved = p.trashCores.slice(0, e.n);
        p.trashCores = p.trashCores.filter((c) => !moved.includes(c));
        p.reserve.push(...moved);
        if (moved.length > 0) emit(ctx, { type: 'coresMoved', player, count: moved.length });
      }
      const rest = entries.filter((x) => !x.cardId.startsWith('pile:'));
      entries.length = 0;
      entries.push(...rest);
    }
    for (const e of entries.filter((x) => x.cardId.startsWith('pile:'))) {
      const [, from, , seat] = e.cardId.split(':') as [string, 'reserve' | 'trash', string, string | undefined];
      cur.steps.unshift({ do: 'opponentPileCores', from, n: e.n, to: choice.to === 'place' ? 'reserve' : choice.to, ...(seat === '1' ? { seat: 1 as const } : {}) });
    }
    const cardEntries = entries.filter((x) => !x.cardId.startsWith('pile:'));
    entries.length = 0;
    entries.push(...cardEntries);
    if (choice.to === 'place') {
      // เทนเซย์: วางคอร์วอยด์ตามที่แบ่ง
      for (const e of entries) {
        if (!s.players[player].field.includes(e.cardId)) continue;
        // BSC04 เซน่า-ริวมิน: คอร์จากแทรช
        if (step.do === 'trashCoresSpread') moveTrashCores(ctx, player, e.cardId, e.n);
        else addVoidCores(ctx, player, e.cardId, e.n);
      }
      // BS35 บุเกชะ-ดราก้อน: การ์ดนี้ได้รับคอร์จากเอฟเฟกต์นี้
      if (step.do === 'trashCoresSpread' && step.ifSelfGot && entries.some((e) => e.cardId === selfOf(ctx, cur) && e.n > 0)) cur.steps.unshift(...step.ifSelfGot);
    } else cur.steps.unshift({ do: 'coresOffBatch', alloc: entries, to: choice.to, kage: player === cur.controller, ...(step.do === 'removeOpponentCores' && step.voidExceptSoul ? { voidExceptSoul: true as const } : {}) });
    s.choice = null;
    runQueue(ctx);
    return;
  }

  if (choice.kind === 'placeCores') {
    const cores = typeof pick === 'object' && pick !== null && 'pay' in pick ? pick.pay : null;
    if (!cores) fail('INVALID_PICK', 'ต้องส่ง Core ที่จะวาง');
    if (new Set(cores).size !== cores.length) fail('DUPLICATE_CORE', 'ใช้ Core ดวงเดียวกันซ้ำ');
    for (const id of cores) assertUsableCore(ctx, player, id);
    if (cores.length < choice.min) fail('NOT_ENOUGH_CORES', `ต้องวาง Core อย่างน้อย ${choice.min} ดวง`);
    if (step.do !== 'placeCores') throw new Error('placeCores');
    // เบรฟที่คงอยู่หลังร่างต้นออกจากสนาม: คอร์ต้องมาจากรีเสิร์ฟ (กติกา 04 ข้อ 2.2)
    const stayOk = step.noSummon ? braveStayCores(s, player, step.fromHost) : s.players[player].reserve;
    if (((step.noSummon && !step.fieldCores) || step.clone) && cores.some((id) => !stayOk.includes(id))) fail('RESERVE_ONLY', step.clone ? 'สปิริตร่างแยกต้องวาง Core จากรีเสิร์ฟ' : 'เบรฟที่คงอยู่ต้องวาง Core จากรีเสิร์ฟ');
    putOnField(ctx, s.queue[0]!, step, cores);
    s.choice = null;
    runQueue(ctx);
    return;
  }

  if (choice.kind === 'payCost' && step.do === 'payBurstTax') {
    // จินเบร์: จ่ายแล้วเปิดเบิร์ส · ไม่จ่าย = ไม่เปิด (เบิร์สยังเซ็ทอยู่)
    if (pick !== null) {
      if (typeof pick !== 'object' || !('pay' in pick)) fail('INVALID_PICK', 'ต้องส่ง Core ที่จะจ่าย หรือ null เพื่อไม่จ่าย');
      if (pick.pay.length !== step.cost) fail('WRONG_PAYMENT', `ต้องจ่าย Core ${step.cost} ดวง`);
      if (new Set(pick.pay).size !== pick.pay.length) fail('DUPLICATE_CORE', 'ใช้ Core ดวงเดียวกันซ้ำ');
      for (const id of pick.pay) assertUsableCore(ctx, player, id);
      if (step.soul && !pick.pay.some((id) => s.cores[id]?.isSoul)) fail('SOUL_REQUIRED', 'ต้องใช้ (โซลคอร์) ร่วมในการจ่าย');
      for (const id of pick.pay) {
        removeCore(s, id);
        s.players[player].trashCores.push(id);
      }
      emit(ctx, { type: 'costPaid', player, cardId: choice.sourceId, paid: step.cost });
      checkDepletion(ctx);
      cur.steps.unshift(...step.then);
    } else {
      if (step.else) cur.steps.unshift(...step.else);
      // โฮเนะสุมิ: ไม่จ่ายเพิ่ม = เอฟเฟกต์ไร้ผล
      if (step.negatedBy) emit(ctx, { type: 'magicNegated', cardId: cur.sourceId, bySource: step.negatedBy });
      // สิงโตควันม่วง: ไม่จ่าย = ไม่อัญเชิญ · การ์ดที่ไม่ได้อยู่ในโซนใด (เบิร์ส/ร่างแยกที่หงาย) ลงแทรช
      const ps = step.then[0];
      if (ps?.do === 'placeCores' && !inAnyZone(ctx, cur.controller, ps.cardId)) {
        if (ps.cardId === cur.sourceId) cur.trashWhenDone = true;
        else s.players[s.cards[ps.cardId]!.owner].trashCards.push(ps.cardId);
      }
    }
  } else if (choice.kind === 'payCost' && step.do === 'payForSummon') {
    if (pick !== null) {
      if (typeof pick !== 'object' || !('pay' in pick)) fail('INVALID_PICK', 'ต้องส่ง Core ที่จะจ่าย หรือ null เพื่อไม่จ่าย');
      if (pick.pay.length !== step.cost) fail('WRONG_PAYMENT', `ต้องจ่าย Core ${step.cost} ดวง`);
      if (new Set(pick.pay).size !== pick.pay.length) fail('DUPLICATE_CORE', 'ใช้ Core ดวงเดียวกันซ้ำ');
      for (const id of pick.pay) assertUsableCore(ctx, player, id);
      for (const id of pick.pay) {
        removeCore(s, id);
        s.players[player].trashCores.push(id);
      }
      emit(ctx, { type: 'costPaid', player, cardId: step.cardId, paid: step.cost });
      checkDepletion(ctx);
      if (step.braveOnto) {
        if (s.players[player].hand.includes(step.cardId) && onField(ctx, step.braveOnto.hostId)) braveOntoDirect(ctx, cur, player, step.cardId, step.braveOnto.hostId, step.braveOnto.then);
      } else cur.steps.unshift({ do: 'placeCores', cardId: step.cardId, taxPaid: true, millAsked: true, ...(step.notOriginal ? {} : { paidOriginal: true as const }) });
    }
  } else if (choice.kind === 'payCost') {
    const item = cur;
    if (pick !== null) {
      if (typeof pick !== 'object' || !('pay' in pick)) fail('INVALID_PICK', 'ต้องส่ง Core ที่จะจ่าย หรือ null เพื่อไม่จ่าย');
      const def = ctx.db.get(s.cards[choice.sourceId]!.cardNo);
      const { paid } = payCost(ctx, player, def, pick.pay, []);
      emit(ctx, { type: 'costPaid', player, cardId: choice.sourceId, paid });
      // จ่ายคอสต์จนสปิริตไม่มีคอร์ = สูญสลายตอนจ่าย (Q31611) · ไม่งั้นเอฟเฟกต์ที่ทำต่อ (แกรน-โวเดน ฯลฯ) ยังเห็นตัวนั้นบนสนาม
      // แล้วถามเลือกเป้าที่หายไปก่อนตอบได้ = ค้าง (ผู้เล่นรายงาน 86.6.2: Trigger Counter สวอลโลว์เทล)
      checkDepletion(ctx);
      item.paidWithSoul = pick.pay.some((id) => s.cores[id]!.isSoul);
      // แฟลชที่จ่ายคอสต์ต่อจากเบิร์ส ไม่ใช่ "เอฟเฟกต์จากเบิร์ส" แล้ว: กระจายด้วย Dispersion ได้ (เจ้าของโปรเจกต์กำหนด)
      item.isBurst = false;
      // BS26 Trigger Counter (เมจิค): การ์ดออกจากมือ ทำเอฟเฟกต์ Trigger Counter แล้วลงแทรช
      if (step.do === 'payToUseCounter') {
        removeFrom(s.players[player].hand, choice.sourceId);
        item.trashWhenDone = true;
        emit(ctx, { type: 'magicUsed', player, cardId: choice.sourceId, paid, timing: 'flash' });
        noteBattleMagic(s, choice.sourceId, player);
        // BS35 มาจิกโรป: เอฟเฟกต์ [Flash] ของเมจิคใบนี้
        const flashAb = step.magicFlash ? def.abilities.find((a) => a.kind === 'magic' && a.timing === 'flash') : undefined;
        const ab = flashAb?.kind === 'magic' ? { steps: flashAb.steps, source: flashAb.source } : triggerCounterOf(ctx, choice.sourceId);
        if (ab) item.steps.unshift(...ab.steps);
        emit(ctx, { type: 'effectResolving', player, cardId: choice.sourceId, source: ab?.source ?? null });
        queueMagicUsedTriggers(ctx, player, choice.sourceId, true);
      } else {
        // BS11 ระบำวิญญาณมังกร: "เอฟเฟกต์เมน" ของการ์ดนี้
        const timing = step.do === 'payToUseFlash' && step.main ? 'main' : 'flash';
        const flash = def.abilities.flatMap((a) => (a.kind === 'magic' && a.timing === timing ? a.steps : []));
        item.steps.unshift(...flash);
        // จ่าย Flash ของการ์ดนี้ (เช่น หลังเปิด Burst) = ต่อ Chain อีกข้อ
        const flashText = (def.effects as { timing?: string }[]).findIndex((x) => x.timing === timing);
        emit(ctx, { type: 'effectResolving', player, cardId: choice.sourceId, source: flashText >= 0 ? flashText : null });
      }
    }
  } else if (choice.kind === 'option') {
    if (step.do !== 'chooseOne' || typeof pick !== 'number' || !step.options[pick]) fail('INVALID_PICK', 'ตัวเลือกไม่ถูกต้อง');
    const option = step.options[pick]!;
    // trigger "สามารถ…": เลือกใช้ = เอฟเฟกต์ทำงานตอนนี้ (แอนิเมชันเริ่มหลังเลือก) · เลือกไม่ใช้ = ไม่ประกาศ
    if (cur.announceOnUse) {
      cur.announceOnUse = undefined;
      if (option.steps.length > 0) emit(ctx, { type: 'effectResolving', player: cur.controller, cardId: cur.sourceId, source: cur.source ?? null });
    }
    // เลือกไม่ใช้เอฟเฟกต์ "สามารถ" (できる) ทั้งเอฟเฟกต์ = เอฟเฟกต์ไม่ได้ทำงาน (กฎทางการ 9-1-2 + Q411 · กติกา 06 Q7)
    // → เบิร์ส "หลังจาก [เมื่อสปิริต/เบรฟนี้ถูกอัญเชิญ] ของคู่แข่งทำงาน" (คุจาคุเมียวโอ) เปิดไม่ได้
    if (option.steps.length === 0 && cur.steps.length === 0) cur.declined = true;
    cur.steps.unshift(...option.steps);
    emit(ctx, { type: 'optionChosen', player, option: option.label });
  } else {
    if (pick === null && choice.optional) {
      // ไม่อัญเชิญเพิ่ม: ที่เหลือไว้ใต้สุดเด็ค
      if (step.do === 'braveOrSpirit') cur.steps.unshift({ do: 'placeCores', cardId: step.cardId, asSpirit: true });
      // ไม่ทำลายเพิ่ม: นำการ์ดกลับขึ้นมือตามจำนวนที่ทำลาย
      if (step.do === 'destroyOwnForReturn') {
        const filter = step.destroyed?.length ? { ...step.filter, excludeIds: [...(step.filter.excludeIds ?? []), ...step.destroyed] } : step.filter;
        for (let i = 0; i < (step.count ?? 0); i++) cur.steps.unshift(step.each ? { ...step.each } : { do: 'returnFromTrash', filter });
      }
      if (step.do === 'ownCoreToVoid') cur.steps.unshift({ do: 'ownCoreToVoid', fromId: 'trash' });
      // BSC02 มิเรีย: ส่งคอร์จากรีเสิร์ฟ (คอร์ปกติก่อน)
      if (step.do === 'fieldCoreToTrash') {
        const p = s.players[player];
        const c = [...p.reserve].sort((a, b) => Number(s.cores[a]!.isSoul) - Number(s.cores[b]!.isSoul))[0];
        if (c) {
          removeFrom(p.reserve, c);
          p.trashCores.push(c);
          emit(ctx, { type: 'coresPaidToBlock', player, count: 1 });
        }
      }
      if (step.do === 'ownSoulToTrash') {
        soulReserveToTrash(ctx, player);
        soulTrashedByEffect(ctx, cur, player);
      }
      // เทนเซย์: วางที่เหลือบนการ์ดนี้
      if (step.do === 'voidCoresSpread' && step.left) {
        const self = braveHostOf(s, cur.sourceId) ?? cur.sourceId;
        if (s.players[player].field.includes(self)) addVoidCores(ctx, player, self, step.left);
      }
      // เธาซันด์ลีฟ: ที่เหลือไว้บนสุดเด็คโดยเรียงลำดับได้
      if (step.do === 'scry' && (step.cards?.length ?? 0) > 1) cur.steps.unshift({ do: 'toDeckTop', cardIds: step.cards! });
      s.choice = null;
      runQueue(ctx);
      return;
    }
    if (typeof pick !== 'string' || !choice.candidates.includes(pick)) fail('INVALID_PICK', 'เลือกการ์ดนี้ไม่ได้');
    // Kagemusha: สปิริตของคู่แข่ง (ที่มี Soul Core) ตกเป็นเป้า → คู่แข่งอัญเชิญการ์ด Kagemusha จากมือได้ แล้วเอฟเฟกต์ต้องเล็งการ์ดนั้นแทน
    const targeted = player === cur.controller ? s.cards[pick]!.owner !== player : step.do === 'showdown' && s.cards[pick]!.owner === player;
    if (KAGE_STEPS.has(step.do) && targeted && !(cur.kageDone ?? []).includes(pick) && kagemusha(ctx, cur, step, pick)) return;
    // BS26 ซิกเฟซุล: ถามเจ้าของการ์ดก่อน (ทิ้งการ์ดในมือเพื่อไม่รับผล) แล้วค่อยลงผลด้วย applyPicks
    if (KAGE_STEPS.has(step.do) && targeted && dodgeOffer(ctx, cur, pick)) {
      cur.steps.unshift({ do: 'applyPicks', picks: [pick], step, player, kage: false });
      s.choice = null;
      runQueue(ctx);
      return;
    }
    applyCardPick(ctx, cur, choice, player, pick);
  }

  s.choice = null;
  runQueue(ctx);
}

/**
 * ผลของการเลือกการ์ด 1 ใบ (choice kind card) · ใช้ทั้งการเลือกทีละใบ และการเลือกหลายใบทีเดียว (applyPicks: ส่ง step ที่ count = 1)
 */
function applyCardPick(ctx: Ctx, cur: QueuedEffect, choice: Extract<PendingChoice, { kind: 'card' }>, player: PlayerId, pick: string): void {
  const { s } = ctx;
  const step = choice.step;
  const p = s.players[player];
  // SD27 ไบเออร์ / BS24 ริวแมน ลุคซ์: เลือกอัลติเมทได้เพราะการ์ดนั้น = เรืองแสง + ป้ายเอฟเฟกต์ถาวร (ผู้เล่นสับสนว่าทำไมทำลายอัลติเมทได้ · 86.7.5)
  if (s.cards[pick] && s.cards[pick]!.owner !== cur.controller && !cur.shieldAsked?.includes(pick)) {
    const sh = discardShieldSource(s, ctx.db, pick, cur.sourceId);
    if (sh) {
      cur.shieldAsked = [...(cur.shieldAsked ?? []), pick];
      emitStatic(ctx, sh);
      const name = ctx.db.get(s.cards[pick]!.cardNo).name;
      cur.steps.unshift({
        do: 'chooseOne',
        byOpponent: true,
        prompt: `${name} ตกเป็นเป้าของเอฟเฟกต์: ทิ้งการ์ดในมือ 1 ใบเพื่อไม่รับผล?`,
        options: [
          { label: 'ทิ้งการ์ดในมือ 1 ใบ: ไม่รับผลเอฟเฟกต์นี้', steps: [{ do: 'opponentDiscards', count: 1 }] },
          { label: 'ไม่ทิ้ง: รับผลเอฟเฟกต์', steps: [{ do: 'applyPicks', picks: [pick], step: choice.step, player, kage: false }] },
        ],
      });
      return;
    }
  }
  const ultBy = (step as { ultBy?: StaticSource }).ultBy;
  if (ultBy && s.cards[pick] && ctx.db.get(s.cards[pick]!.cardNo).type === 'ultimate') emitStatic(ctx, ultBy);
  switch (step.do) {
    case 'chooseBlockers':
      s.battle!.chosenBlockers.push(pick);
      // SD33 Run The Distance: จำตัวที่ผู้โจมตีเลือกระบุ (เงื่อนไข blockedByDesignated)
      s.battle!.designated = [...(s.battle!.designated ?? []), pick];
      // BS30 ชูตติ้งซีบรา: "เมื่อระบุอัลติเมทด้วยเอฟเฟกต์นี้" (chosenIs)
      cur.chosenId = pick;
      if (step.charge) s.battle!.chargeChain = true;
      if (step.direct) {
        const b = s.battle!;
        b.skipFlash1 = true;
        b.direct = true;
        // ตีระบุหลัง [Consecutive Blade]: Consecutive Blade ไม่เกิดผล (ป้องกันตัวเดียวตามปกติ)
        if (b.consecutiveBlade) {
          b.consecutiveBlade = false;
          b.maxBlockers = 1;
          b.mustBlock = b.mustBlockBeforeBlade ?? false;
        }
        // ตีระบุ "สปิริต 1 ตัว" (ไม่มี max) = ระบุได้ตัวเดียว ต่อสู้กับตัวนั้น: "ต้องป้องกันด้วยสปิริต 2 ตัว" (แคนเซิร์ด pairBlock ตั้ง maxBlockers 99 ไว้ก่อน) ไม่มีผล
        // (ผู้เล่นรายงาน 86.9.1: ซาจิตโต้ + แคนเซิร์ด เลือกระบุได้ทั้งสนามแล้วทำลายทั้งหมด)
        if (!step.max) {
          b.maxBlockers = 1;
          if (b.pairBlock) {
            b.pairBlock = false;
            b.levelBlock = undefined;
          }
        }
      }
      emit(ctx, { type: 'blockerChosen', cardId: pick });
      cur.steps.unshift({ do: 'chooseBlockers', ...(step.filter ? { filter: step.filter } : {}) }); // เลือกตัวถัดไปถ้ายังเลือกได้
      break;
    case 'refreshStepPick':
      s.cards[pick]!.state = 'refresh';
      emit(ctx, { type: 'cardRefreshed', cardId: pick });
      break;
    case 'buffSelfByChosenBp': {
      // BS23 นีโอ เคลเบโรด: BP ของการ์ดที่ระบุตอนนี้ บวกให้สปิริตนี้จนจบการต่อสู้
      const me2 = selfOf(ctx, cur);
      if (!s.players[s.cards[me2]!.owner].field.includes(me2)) break;
      const amount = currentBp(s, ctx.db, pick);
      s.cards[me2]!.battleBp = (s.cards[me2]!.battleBp ?? 0) + amount;
      emit(ctx, { type: 'bpBuffed', cardId: me2, amount });
      break;
    }
    case 'buffChosen': {
      // [เอฟเฟกต์ BP-] ที่เล็งตัวของคู่แข่ง: "กลายเป็น BP0" และผลที่ตามมาเหมือนเอฟเฟกต์ BP- อื่น
      if (step.amount < 0 && !step.untilBattleEnd && s.cards[pick]!.owner !== cur.controller) {
        applyCardPick(ctx, cur, { ...choice, step: { do: 'debuffChosenOpponent', amount: -step.amount, filter: step.filter ?? {}, charged: true } }, player, pick);
        return;
      }
      cur.chosenId = pick;
      // BS30 นีดเดิลไรด์: ต่อสู้กับอัลติเมทของคู่แข่งอยู่ = BP+ เพิ่ม
      const b = s.battle;
      const foes = !b ? [] : b.attackerId === pick ? b.blockers : b.blockers.includes(pick) ? [b.attackerId] : [];
      const vsUlt = !!step.vsUltimateBonus && foes.some((id) => s.cards[id] && ctx.db.get(s.cards[id]!.cardNo).type === 'ultimate');
      const amount = step.amount + (vsUlt ? step.vsUltimateBonus! : 0);
      // BS35 เทพมารมังกรยุทธ์: เจ็มเพิ่มเฉพาะตัวที่คอสต์ (บนสนาม) ตั้งแต่ N
      const symbol = step.symbol && (step.symbolIfMinCost === undefined || fieldCost(s, ctx.db, pick) >= step.symbolIfMinCost) ? step.symbol : undefined;
      if (step.untilBattleEnd && s.battle) {
        s.cards[pick]!.battleBp = (s.cards[pick]!.battleBp ?? 0) + amount;
        emit(ctx, { type: 'bpBuffed', cardId: pick, amount });
        // BS23 มหาดาราจักรเปล่งประกาย: ได้รับเจ็มเพิ่มด้วย
        if (symbol) s.cards[pick]!.battleSymbols = [...(s.cards[pick]!.battleSymbols ?? []), { color: symbol, count: 1 }];
      } else {
        addTurnBp(ctx, pick, amount);
        if (symbol) s.turnSymbols = [...(s.turnSymbols ?? []).filter((t) => t.turn === s.turn), { cardId: pick, turn: s.turn, color: symbol, count: 1 }];
      }
      // นีดเดิลเกลียวสว่าน: หลังจากนั้น BP ตั้งแต่ N → ฟื้นสภาพ
      if (step.refreshIfMinBp !== undefined && s.cards[pick]!.state === 'exhausted' && currentBp(s, ctx.db, pick) >= step.refreshIfMinBp) refreshByEffect(ctx, pick, cur.sourceId);
      break;
    }
    case 'opponentDeckDiscardOne':
      mill(ctx, s.cards[pick]!.owner, [pick]);
      {
        const rest = (choice.revealed ?? []).filter((id) => id !== pick);
        if (rest.length > 0) cur.steps.unshift({ do: 'toDeckTop', cardIds: rest });
      }
      break;
    case 'destroyAllOpponentBraves':
      cur.steps.unshift({ ...step, hostId: pick });
      break;
    case 'markChosenAlly':
      s.usedOncePerTurn = [...(s.usedOncePerTurn ?? []), `${pick}:mark:${step.key}`];
      break;
    case 'rearrangeOpponentCores':
      cur.steps.unshift({ ...step, picked: [...(step.picked ?? []), pick] });
      break;
    case 'revealPickRestTrash':
      cur.chosenId = pick;
      // BSC06 อันดาลูเซีย: การ์ดที่เลือกตรงตัวกรอง = เลือกอัญเชิญไม่จ่ายคอสต์แทนนำขึ้นมือได้ (การ์ดยังอยู่ในเด็คระหว่างถาม · ที่เหลือลงก่อน)
      if (step.summonInstead && matchesFilter(s, ctx.db, pick, step.summonInstead)) {
        const nm = ctx.db.get(s.cards[pick]!.cardNo).name;
        cur.steps.unshift({ do: 'chooseOne', options: [{ label: `อัญเชิญ ${nm} ไม่จ่ายคอสต์ (แทนนำขึ้นมือ)`, steps: [{ do: 'placeCores', cardId: pick }] }, { label: `ไม่อัญเชิญ: นำ ${nm} ขึ้นมือ`, steps: [{ do: 'deckCardToHand', cardId: pick }] }] });
      } else {
        removeFrom(p.deck, pick);
        p.hand.push(pick);
        emit(ctx, { type: 'cardToHand', player, cardId: pick, from: 'deck' });
      }
      if (step.rest === 'bottom') cur.steps.unshift({ do: 'toDeckBottom', cardIds: (choice.revealed ?? []).filter((id) => id !== pick) });
      else if (step.rest === 'top') cur.steps.unshift({ do: 'toDeckTop', cardIds: (choice.revealed ?? []).filter((id) => id !== pick) });
      else mill(ctx, player, (choice.revealed ?? []).filter((id) => id !== pick));
      break;
    case 'destroyChosenOpponent':
      if (step.braveGoes && s.cards[pick]!.braves.length > 0) s.braveNoStay = [...(s.braveNoStay ?? []), { hostId: pick, left: s.cards[pick]!.braves.length }];
      if (step.coreToVoid) {
        // BS19 บาร็อค บอร์โดซ์: คอร์ (ไม่ใช่โซลคอร์) ไปวอยด์พร้อมกับการทำลาย · คอร์หมด = สูญสลาย (Q4086 / Q4087)
        const tc = s.cards[pick]!;
        const lvl = cardLevel(s, ctx.db, pick);
        const hadSoul = tc.cores.some((c) => s.cores[c]!.isSoul);
        const gone = tc.cores.filter((c) => !s.cores[c]!.isSoul).slice(0, step.coreToVoid);
        tc.cores = tc.cores.filter((c) => !gone.includes(c));
        for (const c of gone) delete s.cores[c];
        if (gone.length > 0) emit(ctx, { type: 'coresRemoved', cardId: pick, count: gone.length, to: 'void' });
        if (tc.cores.length === 0) {
          depleteByOpponent(ctx, cur, pick, lvl, hadSoul);
          break;
        }
      }
      cur.destroyedBraves = [...s.cards[pick]!.braves];
      if (destroyRecorded(ctx, cur, pick, player, { bySource: cur.sourceId, effect: true }) === false) cur.destroyedBraves = [];
      if ((step.count ?? 1) > 1) cur.steps.unshift({ ...step, count: (step.count ?? 1) - 1, exclude: [...(step.exclude ?? []), pick] });
      break;
    case 'destroyHighestCostOpponent':
      destroyRecorded(ctx, cur, pick, player, { bySource: cur.sourceId, effect: true });
      break;
    // ---------------- BS10 Bunshin
    case 'flipClone': {
      const c = s.cards[pick]!;
      if (!c.realCardNo) break;
      const real = c.realCardNo;
      emit(ctx, { type: 'cardsRevealed', player, cardIds: [pick] });
      if (ctx.db.get(real).type === 'spirit') {
        // การ์ดสปิริต: อัญเชิญไม่จ่ายคอสต์ (คอร์บนร่างแยกกลับรีเสิร์ฟ แล้ววางคอร์ใหม่แบบอัญเชิญด้วยเอฟเฟกต์)
        c.cardNo = real;
        delete c.realCardNo;
        removeFrom(s.players[player].field, pick);
        s.players[player].reserve.push(...c.cores);
        c.cores = [];
        c.state = 'refresh';
        cur.steps.unshift({ do: 'placeCores', cardId: pick });
      } else {
        leaveField(ctx, pick, 'trash');
        emit(ctx, { type: 'cloneDiscarded', player, cardId: pick });
      }
      break;
    }
    // ---------------- BS09 ทิ้งการ์ดในมือคู่แข่งแบบสุ่ม (เลือกคว่ำหน้า)
    case 'opponentRandomDiscard': {
      const owner = s.cards[pick]!.owner;
      removeFrom(ownerZones(s, pick).hand, pick);
      ownerZones(s, pick).trashCards.push(pick);
      emit(ctx, { type: 'discarded', player: owner, cardId: pick });
      cur.discardedIds = [...(cur.discardedIds ?? []), pick];
      if (step.count > 1) cur.steps.unshift({ ...step, count: step.count - 1, if: undefined });
      break;
    }
    // ---------------- BS10
    case 'symbolChosenAllyThisTurn':
      s.turnSymbols = [...(s.turnSymbols ?? []).filter((t) => t.turn === s.turn), { cardId: pick, turn: s.turn, color: step.color, count: step.count }];
      break;
    case 'symbolsZeroChosen':
      s.symbolsZeroCards = [...(s.symbolsZeroCards ?? []).filter((t) => t.turn === s.turn), { cardId: pick, turn: s.turn }];
      break;
    case 'ultimateSymbolsSetChosen':
      cur.chosenId = pick;
      s.ultSymbolSet = [...(s.ultSymbolSet ?? []).filter((t) => t.turn === s.turn && t.cardId !== pick), { cardId: pick, turn: s.turn, count: step.count }];
      break;
    case 'voidCoresSpread':
      addVoidCores(ctx, player, pick, 1);
      if ((step.left ?? 1) > 1) cur.steps.unshift({ ...step, left: (step.left ?? 1) - 1 });
      break;
    case 'scry': {
      const p2 = s.players[player];
      removeFrom(p2.deck, pick);
      p2.deck.push(pick);
      emit(ctx, { type: 'returnedToDeck', player, cardId: pick, where: 'bottom' });
      const rest = (step.cards ?? []).filter((id) => id !== pick);
      if (rest.length > 0) cur.steps.unshift({ ...step, cards: rest });
      break;
    }
    case 'noLifeDamageChosen':
      s.noLifeDamageCards = [...(s.noLifeDamageCards ?? []).filter((t) => t.turn === s.turn), { cardId: pick, player, turn: s.turn }];
      emit(ctx, { type: 'cardLocked', cardId: pick });
      break;
    case 'negateChosenThisTurn':
      s.negatedCards = [...(s.negatedCards ?? []).filter((t) => t.turn === s.turn), { cardId: pick, turn: s.turn, ...(step.do === 'negateChosenThisTurn' && step.untilBattleEnd && s.battle ? { battle: true } : {}) }];
      if (step.do === 'negateChosenThisTurn' && step.lock) s.turnLocks = [...(s.turnLocks ?? []).filter((t) => t.turn === s.turn), { cardId: pick, turn: s.turn }];
      emit(ctx, { type: 'cardLocked', cardId: pick, negated: step.do === 'negateChosenThisTurn' && step.lock ? 'locked' : 'only' });
      break;
    case 'noDestroyChosenThisTurn':
      s.noDestroyTurn = [...(s.noDestroyTurn ?? []).filter((t) => t.turn === s.turn), { cardId: pick, turn: s.turn }];
      break;
    case 'lifeOnHitChosenThisTurn':
      s.hitLifeTurn = [...(s.hitLifeTurn ?? []).filter((t) => t.turn === s.turn), { cardId: pick, turn: s.turn }];
      break;
    // ---------------- BS09
    case 'destroyLowestCostOpponent':
      destroyRecorded(ctx, cur, pick, player, { bySource: cur.sourceId, effect: true });
      break;
    case 'opponentExhaustsOwn':
      // คู่แข่งเป็นคนเลือก แต่เสื่อมสภาพโดยเอฟเฟกต์ของเรา
      cur.exhaustedChosen = pick;
      cur.exhaustedCount = (cur.exhaustedCount ?? 0) + 1;
      s.cards[pick]!.state = 'exhausted';
      emit(ctx, { type: 'exhausted', cardId: pick });
      queueExhaustTriggers(ctx, pick);
      if (step.count > 1) cur.steps.unshift({ ...step, count: step.count - 1 });
      break;
    case 'ownSoulToTrash': {
      const card = s.cards[pick]!;
      const soul = card.cores.find((c) => s.cores[c]!.isSoul);
      if (soul) {
        card.cores = card.cores.filter((c) => c !== soul);
        p.trashCores.push(soul);
        emit(ctx, { type: 'soulToTrash', cardId: pick });
        soulTrashedByEffect(ctx, cur, player);
      }
      break;
    }
    case 'opponentTrashSameNameToBottom': {
      const owner = s.cards[pick]!.owner;
      const op = ownerZones(s, pick);
      const name = ctx.db.get(s.cards[pick]!.cardNo).name;
      const ids = [pick, ...op.trashCards.filter((id) => id !== pick && ctx.db.get(s.cards[id]!.cardNo).name === name && !trashImmune(ctx.db, s, id))].slice(0, step.max);
      for (const id of ids) {
        removeFrom(op.trashCards, id);
        op.deck.push(id);
        emit(ctx, { type: 'returnedToDeck', player: owner, cardId: id, where: 'bottom' });
      }
      break;
    }
    case 'colorSetChosenThisTurn':
      s.turnColorSet = { turn: s.turn, colors: { ...(s.turnColorSet?.turn === s.turn ? s.turnColorSet.colors : {}), [pick]: step.color! } };
      emit(ctx, { type: 'bpBuffed', cardId: pick, amount: 0 });
      break;
    case 'levelOneChosenThisTurn':
      s.levelOneCards = [...(s.levelOneCards ?? []).filter((t) => t.turn === s.turn), { cardId: pick, turn: s.turn }];
      emit(ctx, { type: 'bpBuffed', cardId: pick, amount: 0 });
      break;
    case 'allyPoisonBlade': {
      // Poison Blade ของตัวที่เลือก (จำนวนตามเลเวลตอนนี้ + เบรฟ) ทำงานก่อน แล้วเลือกตัวถัดไป
      const n = poisonCountOf(ctx, pick);
      if (step.count > 1) cur.steps.unshift({ ...step, count: step.count - 1, exclude: [...(step.exclude ?? []), pick] });
      if (n > 0) cur.steps.unshift({ do: 'poisonBlade', count: n, boosted: true });
      break;
    }
    case 'poisonBlade':
      poisonOne(ctx, opponentOf(player), pick);
      if (step.count > 1) cur.steps.unshift({ ...step, count: step.count - 1 });
      break;
    case 'destroyMoveUnder': {
      const target = s.cards[pick]!;
      const under = target.under ?? [];
      delete target.under;
      destroyCard(ctx, pick, player, { bySource: cur.sourceId, effect: true });
      // ไม่ถูกทำลาย (อยู่บนสนามต่อ) = การ์ดที่อยู่ใต้คงอยู่ที่เดิม
      if (s.players[target.owner].field.includes(pick)) {
        if (under.length) target.under = [...under, ...(target.under ?? [])];
      } else if (under.length) cur.steps.unshift({ do: 'placeUnderOpponent', cardIds: under });
      break;
    }
    case 'placeUnderOpponent':
      s.cards[pick]!.under = [...(s.cards[pick]!.under ?? []), ...step.cardIds];
      emit(ctx, { type: 'deckToUnder', player: opponentOf(player), cardId: pick, cardIds: step.cardIds });
      break;
    case 'costSetChosenThisTurn':
      s.turnCostSets = [...(s.turnCostSets ?? []).filter((t) => t.turn === s.turn && t.cardId !== pick), { cardId: pick, turn: s.turn, cost: step.cost }];
      emit(ctx, { type: 'bpBuffed', cardId: pick, amount: 0 });
      break;
    case 'immuneChosenThisTurn':
      s.turnImmune = [...(s.turnImmune ?? []).filter((t) => t.turn === s.turn), { cardId: pick, turn: s.turn }];
      emit(ctx, { type: 'bpBuffed', cardId: pick, amount: 0 });
      break;
    case 'exhaustOwnForBp': {
      const bp = currentBp(s, ctx.db, pick);
      s.cards[pick]!.state = 'exhausted';
      emit(ctx, { type: 'exhausted', cardId: pick });
      queueExhaustTriggers(ctx, pick);
      const me2 = s.cards[cur.sourceId];
      const host = me2 && braveHostOf(s, cur.sourceId) ? s.cards[braveHostOf(s, cur.sourceId)!] : me2;
      // BP+ ตาม BP ปัจจุบันของตัวที่เสื่อมสภาพ (เปลี่ยนตามทีหลังได้ · Q18915) = จดการ์ดไว้ ไม่ใช่ค่าตายตัว
      if (host && bp > 0) {
        host.battleBpFrom = [...(host.battleBpFrom ?? []), pick];
        emit(ctx, { type: 'bpBuffed', cardId: host.id, amount: bp });
      }
      break;
    }
    case 'returnOwnForBurst': {
      const cost = fieldCost(s, ctx.db, pick);
      const colors = cardColors(s, ctx.db, pick);
      returnCard(ctx, pick, 'deckBottom');
      cur.steps.unshift({ do: 'catalyze', anyBurst: true, colors, maxCost: cost, afterAll: true });
      break;
    }
    case 'destroyOwn': {
      if (step.noEffects) cur.destroyNoEffects = true;
      // BS30 เดดลี่แอช: ตัวที่ตรง stayIf คงอยู่ในรูปแบบเสื่อมสภาพ (ตรวจก่อนทำลาย: เผ่าตอนอยู่บนสนาม)
      const stay = step.stayIf && matchesFilter(s, ctx.db, pick, step.stayIf);
      // ทำลายของตัวเองเพราะเอฟเฟกต์ของการ์ดคู่แข่ง (ซันเด-มิลเลียน "ป้องกันไม่ได้ถ้าไม่ทำลาย…ของตัวเอง") = ถูกทำลายโดยเอฟเฟกต์ของการ์ดนั้น = โดยคู่แข่ง
      // (Q&A ทางการ BS51 ซันเด-มิลเลียน: "このスピリットの効果で破壊" · ผู้เล่นแจ้ง 86.8.11: วิแอร์เจ (REVIVAL) ไม่นำเจมิไนซ์กลับขึ้นมือ)
      const destroyer = s.cards[cur.sourceId]?.owner ?? player;
      // BS22 เรโซลูชัน: step ถัดไปอ้างคอสต์ของตัวที่ทำลาย (costFrom chosen)
      if (step.then) cur.chosenId = pick;
      destroyRecorded(ctx, cur, pick, destroyer, { bySource: cur.sourceId, effect: true });
      if (stay) {
        cur.subjectId = pick;
        cur.steps.unshift({ do: 'staySelfFromWaiting', voidCores: 0, subject: true, exhausted: true });
      }
      if (step.then) cur.steps.unshift(...step.then);
      break;
    }
    case 'summonOppTrashFree': {
      const owner = s.cards[pick]!.owner;
      s.queue.unshift({ controller: owner, sourceId: pick, steps: [{ do: 'placeCores', cardId: pick }], paidWithSoul: false, trashWhenDone: false, announce: false });
      break;
    }
    case 'discardDuel':
      if (!step.phase) cur.steps.unshift({ ...step, phase: 'opp', mine: pick });
      else discardDuelFinish(ctx, cur, step, pick);
      break;
    case 'summonFromTrashThen': {
      const def = ctx.db.get(s.cards[pick]!.cardNo);
      const cost = payableCost(s, ctx.db, player, def, baseCost(s, ctx.db, pick));
      cur.steps.unshift({ do: 'payForSummon', cardId: pick, cost }, { do: 'ifOnField', cardId: pick, steps: step.then });
      break;
    }
    case 'summonFreeHandOrTrash': {
      // อัญเชิญ "ไม่เกิน N ใบ" ทีละใบ แต่เป็นการอัญเชิญครั้งเดียวกัน = trigger อัญเชิญอยู่ batch เดียว
      // (No.35 เมาท์เท่นเมาท์ "เมื่อสปิริต…ของเราถูกอัญเชิญ" ทำงานครั้งเดียว · ผู้เล่นรายงาน 86.6.2)
      const batch = step.batch ?? newBatch(ctx);
      cur.steps.unshift({ do: 'placeCores', cardId: pick, batch }, ...(step.then ? [{ do: 'ifSummoned' as const, cardId: pick, steps: step.then }] : []), ...(step.max > 1 ? [{ ...step, max: step.max - 1, batch }] : []));
      break;
    }
    case 'summonFromHandFree':
      // BS30 อิมาจ-ฟ็อกซ์: "การ์ดที่อัญเชิญด้วยเอฟเฟกต์นี้" (chosenIs)
      cur.chosenId = pick;
      // BS27 บาร์บารอส: เลือกจากแทรช = ใช้สิทธิ์เทิร์นนี้แล้ว
      if (myTrash(s, player).includes(pick)) {
        const bolt = summonBoltTrashSource(ctx, player);
        if (bolt) {
          emitStatic(ctx, bolt);
          const boltAb = ctx.db.get(s.cards[bolt.cardId]!.cardNo).abilities.find((x) => x.kind === 'summonBoltFromTrash' && x.source === bolt.source);
          s.usedOncePerTurn = [...(s.usedOncePerTurn ?? []), onceKey(s, ctx.db, bolt.cardId, boltAb?.kind === 'summonBoltFromTrash' && boltAb.onceByName ? '@bolt-trash' : 'bolt-trash')];
        }
      }
      // ฮิสุย แคนนอน ดราก้อน / ทรูธ-อีเด็น: "เอฟเฟกต์ [เมื่อ...ถูกอัญเชิญ] ของการ์ดนั้นจะไม่ทำงาน" (อัญเชิญ 1 ใบ)
      cur.steps.unshift(
        { do: 'placeCores', cardId: pick, ...(step.noTriggers ? { noTriggers: true as const } : {}) },
        ...(step.then ? [{ do: 'ifSummoned' as const, cardId: pick, steps: step.then }] : []),
      );
      break;
    case 'summonFromTrashFree':
      // BS29 ดราฟติงคอล: "สปิริตที่อัญเชิญด้วยเอฟเฟกต์นี้" (chosenIs) = ตั้งหลังลงสนามจริงเท่านั้น (ifSummoned)
      // (ผู้เล่นรายงาน 86.16.8: อัญเชิญไม่สำเร็จแต่ยังนำสปิริตคู่แข่งกลับมือ)
      delete cur.chosenId;
      // SD34 เนโครรีเบิร์ธ: เมื่อจบการต่อสู้ ทำลายสปิริตที่อัญเชิญด้วยเอฟเฟกต์นี้
      if (step.destroyAtBattleEnd && s.battle) s.battle.endEffects.push({ controller: player, sourceId: cur.sourceId, steps: [{ do: 'destroyCard', cardId: pick, by: player }], paidWithSoul: false, trashWhenDone: false });
      {
        // "อัญเชิญ…กี่ใบก็ได้ / N ใบ" = คำสั่งเดียว: ทุกใบ batch เดียวกัน → "เมื่อสปิริตของเราถูกอัญเชิญ" ทำงานครั้งเดียว
        // (ผู้เล่นรายงาน 86.8.12: ออเรลิอุสอัญเชิญจากแทรช 2 ใบ = เนโร-ดรากดิอุสจั่ว 2 ใบ)
        const batch = step.batch ?? ((step.max ?? 1) > 1 ? newBatch(ctx) : undefined);
        cur.steps.unshift(
          { do: 'placeCores', cardId: pick, ...(batch !== undefined ? { batch } : {}), ...(step.noTriggers ? { noTriggers: true as const } : {}), ...(step.ignoreCondition ? { ignoreCondition: true as const } : {}), ...(step.asPaidOriginal ? { paidOriginal: true as const } : {}) },
          { do: 'ifSummoned', cardId: pick, steps: [] },
          // BSC04 ชูว: อัญเชิญต่ออีก (สูงสุด max ใบ)
          ...((step.max ?? 1) > 1 ? [{ ...step, max: (step.max ?? 1) - 1, ...(batch !== undefined ? { batch } : {}) }] : []),
        );
      }
      break;
    case 'battleBpSubstitute':
      if (s.battle) s.battle.bpSub = { player, cardId: pick };
      break;
    case 'battleNoBpDestroyChosen':
      if (s.battle) s.battle.noBpDestroy = [...(s.battle.noBpDestroy ?? []), pick];
      break;
    case 'ownSpiritCoreToTrash':
      cur.steps.unshift({ do: 'coresOff', cardId: pick, n: step.all ? s.cards[pick]!.cores.length : (step.n ?? 1), to: 'trash', byOpponent: false });
      break;
    case 'lockRefreshOpponent':
      s.refreshLocksUntilAttack = [...(s.refreshLocksUntilAttack ?? []), { cardId: pick, by: cur.sourceId, source: cur.source ?? 0 }];
      break;
    case 'ownBraveToHand': {
      for (const id of s.players[player].field) if (s.cards[id]!.braves.includes(pick)) removeFrom(s.cards[id]!.braves, pick);
      ownerZones(s, pick).hand.push(pick);
      emit(ctx, { type: 'bounced', player, cardId: pick });
      checkDepletion(ctx);
      if (step.then) cur.steps.unshift(...step.then);
      break;
    }
    case 'bounceOpponentBrave': {
      // BS14: เบรฟออกจากผู้รวมร่าง (ผู้รวมร่างอยู่ต่อ) → มือ / บนสุดเด็คของเจ้าของ
      const owner = s.cards[pick]!.owner;
      for (const id of s.players[owner].field) if (s.cards[id]!.braves.includes(pick)) removeFrom(s.cards[id]!.braves, pick);
      const zones = ownerZones(s, pick);
      if (step.to === 'deckTop') {
        zones.deck.unshift(pick);
        emit(ctx, { type: 'returnedToDeck', player: owner, cardId: pick, where: 'top' });
      } else if (step.to === 'deckBottom') {
        zones.deck.push(pick);
        emit(ctx, { type: 'returnedToDeck', player: owner, cardId: pick, where: 'bottom' });
      } else {
        zones.hand.push(pick);
        emit(ctx, { type: 'bounced', player: owner, cardId: pick });
      }
      checkDepletion(ctx);
      break;
    }
    case 'destroyOpponentBrave': {
      // Brave ที่รวมร่างอยู่: ออกจากผู้รวมร่างลง Trash ของเจ้าของ (ผู้รวมร่างอยู่ต่อ)
      const owner = s.cards[pick]!.owner;
      // เอาออกเฉพาะจากผู้รวมร่างที่มีเบรฟใบนี้ (removeFrom โยน error ถ้าไม่มี: เดิมวนทุกการ์ด = พังเมื่อคู่แข่งมีการ์ดบนสนามหลายใบ)
      for (const id of s.players[owner].field)
        if (s.cards[id]!.braves.includes(pick)) {
          removeFrom(s.cards[id]!.braves, pick);
          // BS28 โกลด์เดียสเวฟ: ผู้รวมร่างที่เบรฟถูกทำลาย
          cur.chosenId = id;
        }
      // เบรฟที่ถูกทำลายก็ "รอ" ลงแทรชเหมือนสปิริต (กฎทางการ Ver.7.0)
      s.cards[pick]!.waiting = { level: 1, behind: queueBehind(ctx, pick), detached: true };
      s.depleting = [...(s.depleting ?? []), pick];
      emit(ctx, { type: 'destroyed', cardId: pick, bySource: cur.sourceId });
      if (owner !== cur.controller) queueBraveDestroyedByOpponent(ctx, pick);
      // เบรฟที่รวมร่างอยู่ไม่ใช่สปิริต: ไม่เปิดเบิร์ส "หลังจากสปิริตของเราถูกทำลายโดยคู่แข่ง" (เจ้าของโปรเจกต์กำหนด)
      break;
    }
    case 'opponentBottomsOwn':
      returnCard(ctx, pick, 'deckBottom');
      break;
    case 'triggerAllyDeathEffect': {
      const ab = deathEffectOf(ctx, pick);
      if (!ab) break;
      emit(ctx, { type: 'abilityTriggered', cardId: pick, source: ab.source });
      queueRightAfterCurrent(ctx, () => enqueue(ctx, { controller: player, sourceId: pick, source: ab.source, steps: [...ab.steps], paidWithSoul: false, trashWhenDone: false }));
      break;
    }
    case 'opponentClearsOwnCores': {
      // คู่แข่งเลือก · ส่งคอร์ทั้งหมดลงรีเสิร์ฟของเจ้าของ (โดยเอฟเฟกต์ของเรา = สูญสลายโดยคู่แข่ง)
      if ((step.count ?? 1) > 1) cur.steps.unshift({ ...step, count: (step.count ?? 1) - 1, exclude: [...(step.exclude ?? []), pick] });
      cur.steps.unshift({ do: 'coresOff', cardId: pick, n: s.cards[pick]!.cores.length, to: 'reserve', byOpponent: true });
      break;
    }
    // ---------------- BS35 (การ์ดพิมพ์ BS23)
    case 'chosenHandCostLifeThisTurn':
      emit(ctx, { type: 'cardsRevealed', player, cardIds: [pick] });
      s.handCostTurn = [...(s.handCostTurn ?? []).filter((h) => h.turn === s.turn && h.cardId !== pick), { cardId: pick, turn: s.turn, cost: s.players[player].life.length }];
      break;
    case 'nexusFromHandFree':
      cur.steps.unshift({ do: 'placeCores', cardId: pick });
      break;
    case 'destroySelfBrave':
      destroyOwnBraveNow(ctx, pick, cur.sourceId);
      break;
    case 'destroyOwnBrave': {
      const host = s.players[player].field.find((id) => s.cards[id]!.braves.includes(pick));
      cur.chosenId = pick;
      if (host) destroyOwnBraveNow(ctx, pick, host);
      else destroyCard(ctx, pick, player, { bySource: cur.sourceId, effect: true });
      if (step.then) cur.steps.unshift(...step.then);
      break;
    }
    case 'bounceAttackerBrave': {
      const host = s.players[s.cards[pick]!.owner].field.find((id) => s.cards[id]!.braves.includes(pick));
      if (!host) break;
      s.cards[host]!.braves = s.cards[host]!.braves.filter((x) => x !== pick);
      const moved = [...s.cards[pick]!.cores];
      s.cards[pick]!.cores = [];
      ownerZones(s, pick).reserve.push(...moved);
      ownerZones(s, pick).hand.push(pick);
      emit(ctx, { type: 'bounced', player: s.cards[pick]!.owner, cardId: pick });
      break;
    }
    case 'copyTrashSummonEffect':
      cur.steps.unshift({ ...step, cardId: pick });
      break;
    case 'revealHandCard':
      emit(ctx, { type: 'cardsRevealed', player, cardIds: [pick] });
      cur.chosenId = pick;
      if (step.then) cur.steps.unshift(...step.then);
      break;
    case 'ownSpiritsCoresToReserve':
      cur.steps.unshift({ ...step, picked: [...(step.picked ?? []), pick] });
      break;
    case 'activateAllyBunshin':
      emit(ctx, { type: 'abilityTriggered', cardId: pick, source: 0 });
      cur.summonEffectOf = pick;
      cur.steps.unshift({ do: 'bunshin', max: bunshinMaxOf(ctx, pick) });
      break;
    case 'opponentDestroysOwn':
      // คู่แข่งเป็นคนเลือก แต่ถูกทำลายโดยเอฟเฟกต์ของเรา
      destroyCard(ctx, pick, cur.controller, { bySource: cur.sourceId, effect: true });
      break;
    case 'debuffChosenOpponent': {
      cur.chosenId = pick;
      // "กลายเป็น BP0" = จากมากกว่า 0 เป็น 0 ด้วยเอฟเฟกต์นี้ · ตัวที่เป็น BP0 อยู่แล้วไม่นับ (ทางการ Q4610 / Q26733)
      const wasZero = currentBp(s, ctx.db, pick) <= 0;
      if (step.untilBattleEnd && s.battle) s.cards[pick]!.battleBp = (s.cards[pick]!.battleBp ?? 0) - step.amount;
      else s.cards[pick]!.turnBp -= step.amount;
      emit(ctx, { type: 'bpBuffed', cardId: pick, amount: -step.amount });
      const rest = (step.count ?? 1) - 1;
      if (rest > 0) cur.steps.unshift({ ...step, count: rest, exclude: [...(step.exclude ?? []), pick] });
      if (!wasZero && currentBp(s, ctx.db, pick) <= 0) {
        // "กลายเป็น BP0 เป็นใบแรกสุดของเทิร์น" (แองเจลิคฟีเธอร์)
        if (s.bpZeroTurn !== s.turn) {
          cur.firstZeroBp = true;
          queueFirstBpZero(ctx, s.cards[pick]!.owner, pick);
        }
        s.bpZeroTurn = s.turn;
        // SD23: ครั้งแรกในเทิร์นนี้ของสปิริตใบนี้
        const seen = s.bpZeroCards?.turn === s.turn ? s.bpZeroCards.ids : [];
        const firstForCard = !seen.includes(pick);
        if (firstForCard) {
          s.bpZeroCards = { turn: s.turn, ids: [...seen, pick] };
          if (step.zeroFirstThen?.length) cur.steps.unshift(...step.zeroFirstThen);
          // ไอลีน: สปิริตของคู่แข่งที่กำลังต่อสู้อยู่กลายเป็น BP0
          const b = s.battle;
          if (b && (b.attackerId === pick || b.blockers.includes(pick))) {
            const victimOwner = s.cards[pick]!.owner;
            queueRightAfterCurrent(ctx, () => {
              const batch = newBatch(ctx);
              for (const id of [...s.players[opponentOf(victimOwner)].field]) queueTriggers(ctx, id, 'oppBattlerBpZero', batch, { subject: pick });
            });
          }
        }
        // BP0 ไม่ถูกทำลายเอง: ทำลายเฉพาะเอฟเฟกต์ที่เขียนว่า "ทำลาย…ที่กลายเป็น BP0 โดยเอฟเฟกต์นี้"
        const zeroKiller = !step.destroyAtZero ? destroyOppAtZeroSource(s, ctx.db, player) : null;
        if (zeroKiller) emitStatic(ctx, zeroKiller);
        // BS30 เอเลเมนทัลเบิร์น: ทำลายเฉพาะอัลติเมทที่กลายเป็น BP0
        const killType = !step.destroyAtZeroTypes || step.destroyAtZeroTypes.includes(ctx.db.get(s.cards[pick]!.cardNo).type);
        if ((step.destroyAtZero && killType) || zeroKiller) destroyCard(ctx, pick, player, { bySource: cur.sourceId, effect: true });
        // BS11 บุปผาร่ายรำดรอว์: "ทำลายสปิริตนั้นและเราจั่ว" = จั่วเมื่อกลายเป็น BP0 แม้ทำลายไม่ได้
        if (step.zeroThen?.length) cur.steps.unshift(...step.zeroThen);
        exhaustAtZero(ctx, player, [pick]);
        deckTopAtZero(ctx, cur, player, [pick]);
        if (!step.destroyAtZero && step.exhaustAtZero && s.cards[pick]!.state === 'refresh') {
          s.cards[pick]!.state = 'exhausted';
          emit(ctx, { type: 'exhausted', cardId: pick });
          queueExhaustTriggers(ctx, pick);
        }
      }
      break;
    }
    case 'summonFromHand': {
      if (cur.announceOnUse) {
        cur.announceOnUse = undefined;
        emit(ctx, { type: 'effectResolving', player: cur.controller, cardId: cur.sourceId, source: cur.source ?? null });
      }
      const def = ctx.db.get(s.cards[pick]!.cardNo);
      const full = step.fullReductionIf && conditionHoldsFor(ctx, cur, step.fullReductionIf);
      const reduce = Object.values(def.reduction).reduce<number>((n, v) => n + (v ?? 0), 0);
      // BS27 ห้าปราชญ์จักรพรรดิมังกร: ตรงตัวกรองเฉพาะในฐานะคอสต์ N = จ่ายคอสต์ N (ไม่ใช่คอสต์เดิม)
      const asN = !step.asCost && !matchesFilter(s, ctx.db, pick, step.filter) ? def.abilities.find((x) => x.kind === 'summonAsCost') : undefined;
      const base = step.asCost ?? (asN?.kind === 'summonAsCost' ? asN.cost : def.cost);
      const prepaid = step.prepaidPer ? countPer(ctx, cur, step.prepaidPer) : 0;
      const cost = Math.max(0, (full ? Math.max(0, base - reduce) : payableCost(s, ctx.db, player, def, base)) - prepaid);
      cur.steps.unshift({ do: 'payForSummon', cardId: pick, cost, ...(asN || base !== def.cost ? { notOriginal: true as const } : {}) });
      break;
    }
    case 'peekOneHandDestroy': {
      emit(ctx, { type: 'cardsRevealed', player: s.cards[pick]!.owner, cardIds: [pick] });
      const cost = ctx.db.get(s.cards[pick]!.cardNo).cost;
      cur.steps.unshift({ do: 'destroyChosenOpponent', filter: { ...step.filter, maxCost: cost } });
      break;
    }
    case 'cloneStack': {
      // ร่างแยกที่ซ้อน = แยกออกมาในรูปแบบเสื่อมสภาพ (ตีความ: เสื่อมสภาพทันที)
      s.cards[pick]!.state = 'exhausted';
      emit(ctx, { type: 'exhausted', cardId: pick });
      const sub = cur.subjectId!;
      const c = s.cards[sub]!;
      const extra = step.symbols - 1;
      if (extra > 0) c.battleSymbols = [...(c.battleSymbols ?? []), { color: 'green', count: extra }];
      const before = currentBp(s, ctx.db, sub);
      c.battleStack = { cost: step.cost, bp: step.bp };
      emit(ctx, { type: 'bpBuffed', cardId: sub, amount: currentBp(s, ctx.db, sub) - before });
      break;
    }
    case 'exhaustOwn':
      cur.exhaustedBp = currentBp(s, ctx.db, pick);
      cur.exhaustedId = pick;
      s.cards[pick]!.state = 'exhausted';
      emit(ctx, { type: 'exhausted', cardId: pick });
      queueExhaustTriggers(ctx, pick);
      break;
    case 'summonFromTrash': {
      const def = ctx.db.get(s.cards[pick]!.cardNo);
      const base = baseCost(s, ctx.db, pick);
      const fullRed = step.fullReductionIf && conditionHoldsFor(ctx, cur, step.fullReductionIf);
      const cost = fullRed ? Math.max(0, base - Object.values(def.reduction).reduce<number>((n, v) => n + (v ?? 0), 0)) : payableCost(s, ctx.db, player, def, base);
      cur.steps.unshift({ do: 'payForSummon', cardId: pick, cost, ...(step.noTriggers ? { noTriggers: true as const } : {}) }, ...(step.repeat ? [step] : []));
      break;
    }
    case 'exhaustOpponent': {
      // SD36 เมทาริเฟล: ระบุตัวที่เสื่อมสภาพอยู่แล้ว = ไม่เสื่อมสภาพซ้ำ (ไม่นับ / ไม่ปลุก trigger) แต่ล็อกการฟื้นสภาพ
      const already = s.cards[pick]!.state === 'exhausted';
      s.cards[pick]!.state = 'exhausted';
      if (!already) {
        cur.exhaustedId = pick;
        emit(ctx, { type: 'exhausted', cardId: pick });
      }
      if (step.lockRefresh && (!step.lockRefreshTypes || step.lockRefreshTypes.includes(ctx.db.get(s.cards[pick]!.cardNo).type))) s.refreshLocks = [...(s.refreshLocks ?? []), pick];
      if (step.lockUntilAttack) s.refreshLocksUntilAttack = [...(s.refreshLocksUntilAttack ?? []), { cardId: pick, by: cur.sourceId, source: cur.source ?? 0 }];
      if (step.lockGame) s.refreshLocksGame = [...(s.refreshLocksGame ?? []), { cardId: pick, by: cur.sourceId, source: cur.source ?? 0 }];
      if (step.lockEndSteps) s.refreshLocksGame = [...(s.refreshLocksGame ?? []), { cardId: pick, by: cur.sourceId, source: cur.source ?? 0, endSteps: step.lockEndSteps, player }];
      if (!already) {
        cur.exhaustedCount = (cur.exhaustedCount ?? 0) + 1;
        queueExhaustTriggers(ctx, pick);
      }
      if (step.count > 1) cur.steps.unshift({ ...step, count: step.count - 1, if: undefined, ...(step.designateAny ? { exclude: [...(step.exclude ?? []), pick] } : {}) });
      break;
    }
    case 'removeOpponentCores': {
      // ส่งคอร์ออก (เจ้าของการ์ดเลือกได้ว่าจะส่ง Soul Core หรือไม่: coresOff) แล้วค่อยเลือกตัวถัดไป
      const card = s.cards[pick]!;
      const n = step.untilOne ? Math.max(0, card.cores.length - 1) : Math.min(step.perPick ?? 1, card.cores.length);
      if (step.count > 1) cur.steps.unshift({ ...step, count: step.count - 1, if: undefined });
      const off: Step = { do: 'coresOff', cardId: pick, n, to: step.to ?? 'reserve', byOpponent: true, ...(step.voidExceptSoul ? { voidExceptSoul: true as const } : {}) };
      // BS26 คิลเมดีส: เป้าจะสูญสลาย → เลือกนำกลับไปไว้บนสุดเด็คแทนแทรชได้
      const pdef = ctx.db.get(card.cardNo);
      if (step.depletedToDeckTop && isSpiritLike(pdef) && pdef.type !== 'ultimate' && depletesAt(ctx, pick, pdef, card.cores.length - n, false)) {
        const nm = pdef.name;
        cur.steps.unshift({
          do: 'chooseOne',
          options: [
            { label: `${nm} สูญสลาย: นำกลับไปไว้บนสุดเด็ค`, steps: [{ ...off, toDeckTop: true } as Step] },
            { label: `ไม่นำกลับ (${nm} ลงแทรช)`, steps: [off] },
          ],
        });
      } else cur.steps.unshift(off);
      break;
    }
    case 'exhaustOpponentTotalBp': {
      const bp = currentBp(s, ctx.db, pick);
      s.cards[pick]!.state = 'exhausted';
      emit(ctx, { type: 'exhausted', cardId: pick });
      if (!step.final) cur.steps.unshift({ do: 'exhaustOpponentTotalBp', maxTotal: step.maxTotal - bp });
      break;
    }
    case 'bounceOpponent': {
      // BS13 ดาร์คเนส-กริฟฟอน: ใช้โซลคอร์จ่ายคอสต์อัญเชิญ = คอร์บนการ์ดที่กลับขึ้นมือลงแทรชของเจ้าของแทนรีเสิร์ฟ
      if (step.coresToTrashIf && conditionHolds(s, cur.sourceId, step.coresToTrashIf, cur.paidWithSoul, !!cur.catalyzed, ctx.db)) {
        const card = s.cards[pick]!;
        const moved = [...card.cores, ...card.braves.flatMap((b) => s.cards[b]!.cores)];
        if (moved.length > 0) {
          card.cores = [];
          for (const b of card.braves) s.cards[b]!.cores = [];
          s.players[card.owner].trashCores.push(...moved);
          emit(ctx, { type: 'coresToTrash', cardId: pick, count: moved.length });
        }
      }
      if (step.braveGoes && s.cards[pick]!.braves.length > 0) s.braveNoStay = [...(s.braveNoStay ?? []), { hostId: pick, left: s.cards[pick]!.braves.length }];
      const redirected = !step.to || step.to === 'hand' ? bounceRedirect(ctx, cur, player, [pick], null) : false;
      if (!redirected) returnCard(ctx, pick, step.to === 'deckBottom' ? 'deckBottom' : step.to === 'deckTop' ? 'deckTop' : 'hand');
      cur.bouncedCount = (cur.bouncedCount ?? 0) + 1;
      if ((step.count ?? 1) > 1) cur.steps.unshift({ ...step, count: (step.count ?? 1) - 1, if: undefined });
      // ถามเรื่องกู๊ดลัคฮิลก่อนเป้าถัดไป
      if (redirected) bounceRedirect(ctx, cur, player, [pick], cur.steps);
      break;
    }
    case 'ownCoresToReserveUpTo': {
      const c = s.cards[pick]!;
      const core = c.cores.find((x) => !s.cores[x]!.isSoul) ?? c.cores[0];
      if (core) {
        c.cores = c.cores.filter((x) => x !== core);
        p.reserve.push(core);
        emit(ctx, { type: 'coresMoved', player, count: 1 });
        checkDepletion(ctx);
      }
      if (step.max > 1) cur.steps.unshift({ ...step, max: step.max - 1 });
      break;
    }
    case 'subjectToHand':
      if (inMyTrash(s, player, pick)) {
        takeFromTrash(ctx, pick);
        p.hand.push(pick);
        emit(ctx, { type: 'cardToHand', player, cardId: pick, from: 'trash' });
      }
      break;
    case 'pickAlly':
      cur.chosenId = pick;
      break;
    case 'lifeOnTargetDestroyed':
      if (s.battle) s.battle.lifeOnTarget = { cardId: pick, amount: step.amount, by: cur.sourceId };
      break;
    case 'handToUnder': {
      removeFrom(p.hand, pick);
      const host = s.cards[cur.sourceId]!;
      host.under = [...(host.under ?? []), pick];
      emit(ctx, { type: 'deckToUnder', player, cardId: cur.sourceId, cardIds: [pick], fromHand: true });
      if (step.max > 1) cur.steps.unshift({ ...step, max: step.max - 1 });
      break;
    }
    case 'unblockableThisTurn':
      s.unblockableTurn = [...(s.unblockableTurn ?? []).filter((u) => u.turn === s.turn), { cardId: pick, turn: s.turn }];
      if ((step.count ?? 1) > 1) cur.steps.unshift({ ...step, count: (step.count ?? 1) - 1 });
      break;
    case 'chargePick':
      if (s.battle) s.battle.chargeNext = pick;
      break;
    case 'useHandBursts': {
      const ab = ctx.db.get(s.cards[pick]!.cardNo).abilities.find((a) => a.kind === 'burst');
      if (ab?.kind === 'burst' && handCards(s, player).includes(pick)) {
        s.queue.splice(1, 0, { controller: player, sourceId: pick, steps: [{ do: 'openHandBurstNow' }, ...ab.steps], paidWithSoul: false, trashWhenDone: false, catalyzed: true, fromHandBurst: true });
      }
      break;
    }
    case 'activateMealtiply': {
      const st = mealtiplyStepOf(ctx, pick);
      if (st) s.queue.splice(1, 0, { controller: player, sourceId: pick, steps: [mealtiplyAsk(st)], paidWithSoul: false, trashWhenDone: false });
      break;
    }
    case 'useMagicFromHandFree': {
      const def = ctx.db.get(s.cards[pick]!.cardNo);
      const fromShown = (s.shownCards ?? []).includes(pick);
      removeFrom(p.hand, pick);
      emit(ctx, { type: 'magicUsed', player, cardId: pick, paid: 0, timing: 'flash' });
      noteBattleMagic(s, pick, player);
      let steps: Step[] = def.abilities.flatMap((a) => (a.kind === 'magic' && a.timing === 'flash' ? a.steps : []));
      // BS27 สุเซริ: การ์ดที่มีเอฟเฟกต์เบิร์ส = เลือกใช้เอฟเฟกต์เบิร์สแทนเอฟเฟกต์ Flash ได้
      const burstAb = step.burstInstead ? def.abilities.find((a) => a.kind === 'burst') : undefined;
      if (burstAb?.kind === 'burst') {
        steps = [
          {
            do: 'chooseOne',
            prompt: `${def.name}: ใช้เอฟเฟกต์ไหน`,
            options: [
              { label: 'ใช้เอฟเฟกต์ Flash', steps },
              { label: 'ใช้เอฟเฟกต์เบิร์สแทน', steps: [...burstAb.steps] },
            ],
          },
        ];
      }
      // ทำงานต่อจากเอฟเฟกต์นี้ทันที แล้วเมจิคลงแทรช
      s.queue.splice(1, 0, { controller: player, sourceId: pick, steps: [...steps], paidWithSoul: false, trashWhenDone: true });
      queueMagicUsedTriggers(ctx, player, pick, !fromShown);
      break;
    }
      // ---------------- BS08
      case 'showdown':
        cur.steps.unshift({ ...step, targetId: pick });
        break;
      case 'setBurstFromTrash': {
        const old = p.burst;
        if (old) p.trashCards.push(old);
        takeFromTrash(ctx, pick);
        p.burst = pick;
        emit(ctx, { type: 'burstSet', player, replacedCardId: old ?? null });
        queueBurstSetTriggers(ctx, player);
        break;
      }
      case 'ownCoreToVoid': {
        const card = s.cards[pick]!;
        const c = card.cores.find((x) => !s.cores[x]!.isSoul);
        if (c) {
          card.cores = card.cores.filter((x) => x !== c);
          delete s.cores[c];
          emit(ctx, { type: 'coresRemoved', cardId: pick, count: 1, to: 'void' });
        }
        break;
      }

    case 'activateHandBurst': {
      // เบิร์สในมือ: นำออกจากมือ แล้วทำเอฟเฟกต์เบิร์สเป็นการ์ดนั้น (ไม่มีการ์ดต้นเหตุของเงื่อนไข เหมือน Catalyze) แล้วลงแทรช
      const def = ctx.db.get(s.cards[pick]!.cardNo);
      const ab = def.abilities.find((a) => a.kind === 'burst');
      if (!ab || ab.kind !== 'burst') break;
      removeFrom(ownerZones(s, pick).hand, pick);
      emit(ctx, { type: 'burstActivated', player, cardId: pick });
      enqueue(ctx, { controller: player, sourceId: pick, steps: [...ab.steps], paidWithSoul: false, trashWhenDone: true, isBurst: true, catalyzed: true });
      break;
    }
    case 'fieldCoreToTrash':
      // บนการ์ดที่มีโซลคอร์: เจ้าของเลือกเองว่าจะส่งโซลคอร์หรือคอร์ปกติ (coresOff)
      cur.steps.unshift({ do: 'coresOff', cardId: pick, n: 1, to: 'trash', byOpponent: false });
      break;
    case 'timingLockChosen':
      s.timingLocks = [...(s.timingLocks ?? []).filter((l) => l.turn === s.turn), { cardId: pick, turn: s.turn, ...(step.own ? { own: true as const } : {}) }];
      emit(ctx, { type: 'cardLocked', cardId: pick });
      break;
    case 'showFromHand':
      // BS24 สปิก้า: จากแทรช = เข้ามือแล้ววางแสดงนอกมือ
      if (myTrash(s, player).includes(pick)) {
        takeFromTrash(ctx, pick);
        p.hand.push(pick);
        emit(ctx, { type: 'cardToHand', player, cardId: pick, from: 'trash' });
      }
      s.shownCards = [...(s.shownCards ?? []), pick];
      emit(ctx, { type: 'cardShown', player, cardId: pick });
      break;
    case 'braveSummonEffect':
      // เลเวลของเบรฟที่รวมร่าง (ไม่มีคอร์) = Lv ต่ำสุด เหมือนตอนรวมร่าง
      queueTriggers(ctx, pick, 'summon', newBatch(ctx), braveHostOf(s, pick) ? { level: braveSummonLevel(ctx, pick) } : {});
      break;
    case 'shownMagicEffect': {
      const def = ctx.db.get(s.cards[pick]!.cardNo);
      const steps = def.abilities.flatMap((a) => (a.kind === 'magic' && a.timing === 'flash' ? a.steps : []));
      // ทำงานต่อจากเอฟเฟกต์นี้ทันที · การ์ดอยู่นอกมือต่อ (ไม่ใช่การใช้งานเมจิค)
      s.queue.splice(1, 0, { controller: player, sourceId: pick, steps: [...steps], paidWithSoul: false, trashWhenDone: false });
      break;
    }
    case 'allySoulToTrash': {
      cur.chosenId = pick;
      const card = s.cards[pick]!;
      const soul = card.cores.find((c) => s.cores[c]!.isSoul);
      if (soul) {
        card.cores = card.cores.filter((c) => c !== soul);
        p.trashCores.push(soul);
        emit(ctx, { type: 'soulToTrash', cardId: pick });
        soulTrashedByEffect(ctx, cur, player);
      }
      break;
    }
    case 'voidCore':
      addVoidCores(ctx, player, pick, step.count);
      (cur.voidPlaced ??= []).push(pick);
      // BS13 เนก้า-ไทฟอน: "...วางบนสปิริตสีม่วงของเรา, ฟื้นสภาพสปิริตนั้น" (refreshChosen)
      cur.chosenId = pick;
      break;
    case 'returnSubjectToDeck': {
      // มาคินะ: "เอฟเฟ็คของ…จะไร้ผล, นำ…นั้นกลับไปไว้ใต้สุดเด็ค" = ลบล้างก่อน (ฮาคุไรที่ถูกเลือกเสียความสามารถกันเด้งของตัวเอง · ผู้เล่นรายงาน 86.7.3)
      negateCardThisTurn(ctx, pick);
      // ยังมีการ์ดอื่นกันไว้ (ฮาคุไรอีกใบ) = ไม่กลับเด็ค
      const im = bounceImmuneSource(s, ctx.db, pick, s.cards[cur.sourceId] ? ctx.db.get(s.cards[cur.sourceId]!.cardNo).type : undefined);
      if (im) emitStatic(ctx, im);
      else returnToDeckBottomAny(ctx, pick);
      break;
    }
    case 'separateOwnBrave': {
      const braves = s.cards[pick]!.braves;
      if (braves.length === 1) separateBrave(ctx, braves[0]!, pick);
      else if (braves.length > 1)
        cur.steps.unshift({
          do: 'chooseOne',
          options: braves.map((b) => ({ label: `แยก ${ctx.db.get(s.cards[b]!.cardNo).name}`, steps: [{ do: 'separateBraveId', braveId: b, hostId: pick } as Step] })),
        });
      break;
    }
    case 'separateOpponentBraves':
      if (step.one) separateBrave(ctx, pick);
      else for (const b of [...s.cards[pick]!.braves]) separateBrave(ctx, b, pick);
      break;
    case 'copyUTrigger': {
      // ใช้ steps ของความสามารถนั้นในเอฟเฟกต์นี้ ("อัลติเมทนี้" = อัลติเมทที่รวมร่างกับเบรฟ)
      const ab = copyableUTrigger(ctx, pick);
      if (ab) cur.steps.unshift(...ab);
      break;
    }
    case 'braveFromHandOnto': {
      if (step.battleHost && !step.onlyHost) {
        if (s.battle) s.battle.extraBraveSlots = { ...(s.battle.extraBraveSlots ?? {}), [pick]: (s.battle.extraBraveSlots?.[pick] ?? 0) + 1 };
        cur.steps.unshift({ ...step, onlyHost: pick });
        break;
      }
      if (!step.braveId) {
        cur.steps.unshift({ ...step, braveId: pick });
        break;
      }
      // BS25 เบิร์นนิ่งซอร์ด: จ่ายคอสต์ก่อน แล้วค่อยรวมร่าง (ไม่จ่าย = ไม่อัญเชิญ)
      if (step.pay) {
        const bdef = ctx.db.get(s.cards[step.braveId]!.cardNo);
        cur.steps.unshift({ do: 'payForSummon', cardId: step.braveId, cost: payableCost(s, ctx.db, player, bdef), braveOnto: { hostId: pick, ...(step.then ? { then: step.then } : {}) } });
        break;
      }
      braveOntoDirect(ctx, cur, player, step.braveId, pick, step.then, step);
      break;
    }
    case 'braveOrSpirit': {
      // รวมร่างทันที: ไม่วาง Core · กติกา 04: อัญเชิญแบบรวมร่างโดยตรง "เมื่อเบรฟนี้ถูกอัญเชิญ" ก็ทำงานตามปกติ
      const from = detach(ctx, player, step.cardId);
      const host = s.cards[pick]!;
      const brave = s.cards[step.cardId]!;
      host.braves.push(step.cardId);
      mergeUnderInto(s, step.cardId, host.id);
      brave.cores = [];
      exhaustHostOnBraveSummon(ctx, step.cardId, pick, true);
      brave.state = host.state;
      emit(ctx, { type: 'summoned', player, cardId: step.cardId, paid: 0, from });
      emit(ctx, { type: 'braved', cardId: step.cardId, hostId: pick });
      queueSummonTriggers(ctx, step.cardId, newBatch(ctx), { from, bySource: cur.sourceId, level: braveSummonLevel(ctx, step.cardId) });
      askImagineSide(ctx, cur, step.cardId, pick);
      break;
    }
    case 'toDeckTop': {
      // วางใบนี้บนสุด แล้วใบที่เลือกต่อไปจะวางทับ (ใบสุดท้ายที่เหลืออยู่บนสุด)
      const rest = step.cardIds.filter((id) => id !== pick && p.deck.includes(id));
      removeFrom(p.deck, pick);
      for (const id of rest) removeFrom(p.deck, id);
      p.deck.unshift(pick);
      p.deck.unshift(...rest);
      if (rest.length > 1) cur.steps.unshift({ do: 'toDeckTop', cardIds: rest });
      break;
    }
    case 'toDeckBottom':
      toBottom(ctx, player, pick);
      cur.steps.unshift({ do: 'toDeckBottom', cardIds: step.cardIds.filter((id) => id !== pick) });
      break;
    case 'refreshChosenAlly': {
      cur.chosenId = pick;
      const wasExhausted = s.cards[pick]!.state === 'exhausted';
      refreshByEffect(ctx, pick, cur.sourceId);
      // BS20 เพอร์เฟกต์รีแพร์: ตัวที่ฟื้นสภาพด้วยเอฟเฟกต์นี้ ในเทิร์นนี้ไม่รับผลเอฟเฟกต์ของการ์ดประเภทนั้นของคู่แข่ง
      if (step.thenImmune && wasExhausted && s.cards[pick]!.state === 'refresh') {
        s.turnImmune = [...(s.turnImmune ?? []).filter((t) => t.turn === s.turn), { cardId: pick, turn: s.turn, fromTypes: step.thenImmune }];
        emit(ctx, { type: 'bpBuffed', cardId: pick, amount: 0 });
      }
      if ((step.count ?? 1) > 1) cur.steps.unshift({ ...step, count: (step.count ?? 1) - 1, exclude: [...(step.exclude ?? []), pick], if: undefined });
      if (step.sameNameIf && conditionHoldsFor(ctx, cur, step.sameNameIf)) {
        const name = ctx.db.get(s.cards[pick]!.cardNo).name;
        for (const id of p.field) {
          if (id === pick || s.cards[id]!.state !== 'exhausted' || ctx.db.get(s.cards[id]!.cardNo).name !== name) continue;
          refreshByEffect(ctx, id, cur.sourceId);
        }
      }
      break;
    }
    case 'setBurstFromHand': {
      const replaced = p.burst;
      if (replaced) p.trashCards.push(replaced);
      removeFrom(p.hand, pick);
      p.burst = pick;
      emit(ctx, { type: 'burstSet', player, replacedCardId: replaced });
      queueBurstSetTriggers(ctx, player);
      if (step.then) cur.steps.unshift(...step.then);
      break;
    }
    case 'opponentDiscards':
      removeFrom(p.hand, pick);
      s.shownCards = (s.shownCards ?? []).filter((x) => x !== pick);
      p.trashCards.push(pick);
      emit(ctx, { type: 'discarded', player, cardId: pick });
      if (step.count > 1) cur.steps.unshift({ ...step, count: step.count - 1, if: undefined });
      break;
    case 'lifeOnWinChosenThisTurn':
      s.lifeOnWinCards = [...(s.lifeOnWinCards ?? []).filter((r) => r.turn === s.turn), { cardId: pick, turn: s.turn, ...(step.toReserve ? { toReserve: true as const } : {}) }];
      break;
    case 'keepDestroyRest': {
      const opp = player === 'p1' ? 'p2' : 'p1';
      const rest = s.players[opp].field.filter((id) => id !== pick && (choice.candidates as string[]).includes(id));
      for (const id of rest) {
        destroyRecorded(ctx, cur, id, player, { bySource: cur.sourceId, effect: true });
      }
      break;
    }
    case 'lifeSoulToAlly': {
      const soul = p.life.find((c) => s.cores[c]?.isSoul && s.cores[c]!.owner === player);
      if (soul) {
        removeFrom(p.life, soul);
        s.cards[pick]!.cores.push(soul);
        emit(ctx, { type: 'coresMoved', player, count: 1 });
        if (step.then) cur.steps.unshift(...step.then);
      }
      break;
    }
    case 'discardAdventSource': {
      const src = selfOf(ctx, cur);
      if (s.cards[src]?.advented?.includes(pick)) {
        discardAdventSourceCard(ctx, src, pick);
        if (step.then) cur.steps.unshift(...step.then);
      }
      break;
    }
    case 'outsideToHand':
      cur.chosenId = pick;
      if ((s.shownCards ?? []).includes(pick)) {
        s.shownCards = (s.shownCards ?? []).filter((x) => x !== pick);
        emit(ctx, { type: 'cardUnshown', player, cardId: pick });
      } else {
        takeFromTrash(ctx, pick);
        p.hand.push(pick);
        emit(ctx, { type: 'cardToHand', player, cardId: pick, from: 'trash' });
      }
      break;
    case 'discardOpponentShown': {
      const owner = s.cards[pick]!.owner;
      removeFrom(ownerZones(s, pick).hand, pick);
      s.shownCards = (s.shownCards ?? []).filter((x) => x !== pick);
      ownerZones(s, pick).trashCards.push(pick);
      emit(ctx, { type: 'discarded', player: owner, cardId: pick });
      if (step.count > 1) cur.steps.unshift({ do: 'discardOpponentShown', count: step.count - 1 });
      break;
    }
    case 'allyCoreToLife':
      coreToLife(ctx, player, pick);
      break;
    case 'forceBlockChosen':
      s.forcedBlockers = [...(s.forcedBlockers ?? []).filter((f) => f.turn === s.turn), { cardId: pick, turn: s.turn }];
      emit(ctx, { type: 'cardLocked', cardId: pick });
      break;
    case 'discard':
      removeFrom(p.hand, pick);
      // นอกมือ (step.outside / สุเซริ filter.withShown) = ออกจากรายการนอกมือด้วย
      if (step.outside || step.filter?.withShown) s.shownCards = (s.shownCards ?? []).filter((x) => x !== pick);
      p.trashCards.push(pick);
      emit(ctx, { type: 'discarded', player, cardId: pick });
      cur.discardedCost = (cur.discardedCost ?? 0) + ctx.db.get(s.cards[pick]!.cardNo).cost;
      offerSummonOnDiscard(ctx, cur, pick);
      if (step.count > 1) cur.steps.unshift({ do: 'discard', count: step.count - 1, ...(step.filter ? { filter: step.filter } : {}), reduced: true });
      break;
    case 'returnFromTrash':
      takeFromTrash(ctx, pick);
      p.hand.push(pick);
      cur.returned = pick;
      emit(ctx, { type: 'cardToHand', player, cardId: pick, from: 'trash' });
      if ((step.count ?? 1) > 1) cur.steps.unshift({ ...step, count: step.count! - 1 });
      break;
    case 'disableChosenOpponent': {
      s.turnLocks = [...(s.turnLocks ?? []).filter((l) => l.turn === s.turn), { cardId: pick, turn: s.turn, ...(step.blockOnly ? { blockOnly: true } : {}), ...(step.attackOnly ? { attackOnly: true } : {}) }];
      emit(ctx, { type: 'cardLocked', cardId: pick });
      const rest = (step.count ?? 1) - 1;
      if (rest > 0) cur.steps.unshift({ ...step, count: rest });
      break;
    }
    case 'discardUpTo':
      removeFrom(p.hand, pick);
      p.trashCards.push(pick);
      emit(ctx, { type: 'discarded', player, cardId: pick });
      cur.discardedCount = (cur.discardedCount ?? 0) + 1;
      cur.steps.unshift(step);
      offerSummonOnDiscard(ctx, cur, pick);
      break;
    case 'summonFromTrashBudget': {
      const cost = baseCost(s, ctx.db, pick);
      cur.steps.unshift({ do: 'placeCores', cardId: pick, ...(step.noTriggers ? { noTriggers: true as const } : {}) }, { ...step, budget: step.budget - cost });
      break;
    }
    case 'setBurstFromShown': {
      const replaced = p.burst;
      if (replaced) p.trashCards.push(replaced);
      removeFrom(p.hand, pick);
      s.shownCards = (s.shownCards ?? []).filter((id) => id !== pick);
      p.burst = pick;
      emit(ctx, { type: 'burstSet', player, replacedCardId: replaced });
      queueBurstSetTriggers(ctx, player);
      break;
    }
    case 'moveOpponentCore': {
      if (!step.fromId) {
        cur.steps.unshift({ do: 'moveOpponentCore', fromId: pick, ...(step.then ? { then: step.then } : {}) });
        break;
      }
      const from = s.cards[step.fromId]!;
      // คอร์ปกติก่อน
      const core = from.cores.find((c) => !s.cores[c]!.isSoul) ?? from.cores[0];
      if (!core) break;
      from.cores = from.cores.filter((c) => c !== core);
      s.cards[pick]!.cores.push(core);
      emit(ctx, { type: 'coresRemoved', cardId: step.fromId, count: 1, to: 'reserve' });
      if (step.then) cur.steps.unshift(...step.then);
      break;
    }
    case 'soulToAlly': {
      const from = step.from === 'self' ? selfOf(ctx, cur) : cur.sourceId;
      const card = s.cards[from]!;
      const soul = card.cores.find((c) => s.cores[c]!.isSoul);
      if (soul) {
        cur.chosenId = pick;
        card.cores = card.cores.filter((c) => c !== soul);
        s.cards[pick]!.cores.push(soul);
        emit(ctx, { type: 'soulToReserve', cardId: from });
        if (step.refresh && s.cards[pick]!.state === 'exhausted') refreshByEffect(ctx, pick, cur.sourceId);
        if (step.then) cur.steps.unshift(...step.then);
      }
      break;
    }
    case 'swapOpponentCores': {
      if (!step.first) {
        cur.steps.unshift({ ...step, first: pick });
        break;
      }
      const a = s.cards[step.first]!;
      const b = s.cards[pick]!;
      const tmp = a.cores;
      a.cores = b.cores;
      b.cores = tmp;
      emit(ctx, { type: 'coresMoved', player: s.cards[pick]!.owner, count: a.cores.length + b.cores.length });
      checkDepletion(ctx);
      break;
    }
    case 'swapFromHand': {
      // สลับรหัสการ์ดระหว่างใบบนสนามกับใบในมือ: ทุกอย่างที่อ้างด้วย id บนสนาม (คอร์ เบรฟ สถานะ ผลที่ได้รับ การโจมตี/ป้องกัน) ติดไปกับการ์ดใบใหม่
      // ใบเดิมกลับขึ้นมือ (ไม่ใช่การอัญเชิญ: ไม่มี trigger อัญเชิญ · ไม่ใช่ "นำกลับขึ้นมือ" โดยเอฟเฟกต์)
      const handId = cur.sourceId;
      if (!s.players[player].hand.includes(handId) || !s.players[player].field.includes(pick)) break;
      const f = s.cards[pick]!;
      const h = s.cards[handId]!;
      [f.cardNo, h.cardNo] = [h.cardNo, f.cardNo];
      swapFoil(f, h);
      const fr = f.realCardNo;
      if (h.realCardNo) f.realCardNo = h.realCardNo;
      else delete f.realCardNo;
      if (fr) h.realCardNo = fr;
      else delete h.realCardNo;
      emit(ctx, { type: 'cardSwapped', player, fieldId: pick, handId });
      checkDepletion(ctx);
      break;
    }
    case 'chosenAllyCoresToTrash': {
      const c = s.cards[pick]!;
      const moved = c.cores.splice(0);
      zonesOf(s, c.owner).trashCores.push(...moved);
      emit(ctx, { type: 'coresRemoved', cardId: pick, count: moved.length, to: 'trash' });
      checkDepletion(ctx);
      if (step.then) cur.steps.unshift(...step.then);
      break;
    }
    case 'depletionDiscardSave': {
      // P14 เบทเรเยอร์-เดมอน: ทิ้งการ์ดในมือแล้ว คอร์วอยด์ 1 เม็ด อยู่ต่อแบบเสื่อมสภาพ
      s.depletionHold = (s.depletionHold ?? []).filter((x) => x !== step.cardId);
      const card = s.cards[step.cardId];
      if (!card) break;
      const pz = s.players[card.owner];
      removeFrom(pz.hand, pick);
      s.shownCards = (s.shownCards ?? []).filter((x) => x !== pick);
      pz.trashCards.push(pick);
      emit(ctx, { type: 'discarded', player: card.owner, cardId: pick });
      if (!pz.field.includes(step.cardId)) break;
      emitStatic(ctx, { cardId: step.srcId, source: step.source });
      addVoidCores(ctx, card.owner, step.cardId, 1);
      if (card.state !== 'exhausted') {
        card.state = 'exhausted';
        emit(ctx, { type: 'exhausted', cardId: step.cardId });
      }
      break;
    }
    case 'returnOwnToHand': {
      // BS33 มิบร็อค-บารากัน: ขอบเขต = คอสต์บนการ์ดของตัวที่นำกลับ + คอสต์บนการ์ดของเบรฟที่รวมร่าง (เจ้าของโปรเจกต์กำหนด) · จดก่อนออกจากสนาม
      const back = s.cards[pick]!;
      const total = ctx.db.get(back.cardNo).cost + back.braves.reduce((n, b) => n + ctx.db.get(s.cards[b]!.cardNo).cost, 0);
      // BS27 ปิอุส: ขอบเขต = BP ของตัวที่นำกลับตอนนำกลับ (รวมเบรฟที่รวมร่าง · Q5874)
      const bp = currentBp(s, ctx.db, pick);
      returnCard(ctx, pick, 'hand');
      cur.chosenId = pick;
      // เบรฟที่ตามร่างต้นอาจแทรก step ไว้ก่อน: หา step ขอบเขตตัวแรกในเอฟเฟกต์นี้
      const i = cur.steps.findIndex((x) => x.do === 'opponentTotalBp' && !!x.maxFrom);
      const next = cur.steps[i];
      if (next?.do === 'opponentTotalBp') cur.steps[i] = { ...next, maxFrom: undefined, maxTotal: next.maxFrom === 'chosenBp' ? bp : total };
      break;
    }
      break;
    // ---------------- BS12
    case 'trashSoulToAlly': {
      const soul = p.trashCores.find((c) => s.cores[c]!.isSoul);
      if (!soul) break;
      removeFrom(p.trashCores, soul);
      s.cards[pick]!.cores.push(soul);
      emit(ctx, { type: 'coresMoved', player, count: 1 });
      break;
    }
    case 'peekHandDiscard': {
      const opp = opponentOf(player);
      removeFrom(s.players[opp].hand, pick);
      s.players[opp].trashCards.push(pick);
      emit(ctx, { type: 'discarded', player: opp, cardId: pick });
      if (step.count > 1) cur.steps.unshift({ ...step, count: step.count - 1 });
      // BS30 Plunder (強奪): ใช้เอฟเฟกต์ของการ์ดที่ทิ้งได้ทันทีโดยไม่จ่ายคอสต์
      // การ์ดอยู่ในแทรชตอนใช้เอฟเฟกต์ (Q6304) → "การ์ดในแทรชใช้เอฟเฟกต์ไม่ได้" (ป่าหินหน้ายักษ์ ฯลฯ) = ใช้ไม่ได้ (Q&A ทางการ Q6300 · ผู้เล่นรายงาน 86.14.1)
      const plunderLock = step.plunder ? trashLockSource(s, ctx.db, pick) : null;
      if (plunderLock) emitStatic(ctx, plunderLock);
      if (step.plunder && !plunderLock) {
        const def = ctx.db.get(s.cards[pick]!.cardNo);
        const opts: { label: string; steps: Step[] }[] = [];
        for (const t of ['main', 'flash'] as const) if (def.abilities.some((a) => a.kind === 'magic' && a.timing === t)) opts.push({ label: `ใช้เอฟเฟกต์ [${t === 'main' ? 'Main' : 'Flash'}] ของ ${def.name} (ไม่จ่ายคอสต์)`, steps: [{ do: 'plunderUse', cardId: pick, timing: t }] });
        if (def.type === 'spirit' && accelAbility(def)) opts.push({ label: `ใช้ Accel ของ ${def.name} (ไม่จ่ายคอสต์)`, steps: [{ do: 'plunderUse', cardId: pick, timing: 'accel' }] });
        if (opts.length) cur.steps.unshift({ do: 'chooseOne', options: [...opts, { label: 'ไม่ใช้', steps: [] }] });
      }
      break;
    }
    // ---------------- BS07
    case 'songFromHand': {
      removeFrom(p.hand, pick);
      p.songs = [...(p.songs ?? []), pick];
      emit(ctx, { type: 'songPlaced', player, cardId: pick, from: 'hand' });
      break;
    }
    case 'songToTrash': {
      const owner = s.players[s.cards[pick]!.owner];
      owner.songs = (owner.songs ?? []).filter((id) => id !== pick);
      owner.trashCards.push(pick);
      emit(ctx, { type: 'songRemoved', player: s.cards[pick]!.owner, cardId: pick, to: 'trash' });
      break;
    }
    case 'songToHand': {
      if (myTrash(s, player).includes(pick)) {
        takeFromTrash(ctx, pick);
        p.hand.push(pick);
        emit(ctx, { type: 'cardToHand', player, cardId: pick, from: 'trash' });
      } else {
        p.songs = (p.songs ?? []).filter((id) => id !== pick);
        p.hand.push(pick);
        emit(ctx, { type: 'songRemoved', player, cardId: pick, to: 'hand' });
      }
      break;
    }
    case 'myUnit':
      cur.steps.unshift({ ...step, picked: [...(step.picked ?? []), pick] });
      break;
    case 'handToDeckTop': {
      const owner = s.cards[pick]!.owner;
      removeFrom(s.players[owner].hand, pick);
      s.players[owner].deck.unshift(pick);
      break;
    }
    case 'runFriendOf': {
      const f = friendStepOf(ctx, pick);
      if (f) s.queue.splice(1, 0, { controller: player, sourceId: pick, steps: [f], paidWithSoul: false, trashWhenDone: false, announce: false });
      break;
    }
    case 'revealPickEach':
      removeFrom(p.deck, pick);
      p.hand.push(pick);
      emit(ctx, { type: 'cardToHand', player, cardId: pick, from: 'deck' });
      cur.steps.unshift({ ...step, index: (step.index ?? 0) + 1 });
      break;
    case 'opponentTotalBp': {
      const bp = step.metric === 'cost' ? fieldCost(s, ctx.db, pick, !!step.filter?.ignoreBraveCost) : currentBp(s, ctx.db, pick);
      if (step.action === 'exhaust') {
        // PX14 ฟง-นี้ด: เสื่อมสภาพตัวที่เลือก
        if (s.cards[pick]!.state !== 'exhausted') {
          s.cards[pick]!.state = 'exhausted';
          emit(ctx, { type: 'exhausted', cardId: pick });
          queueExhaustTriggers(ctx, pick, true);
        }
      } else if (step.action === 'noBlock') {
        // BSC04 ฟงนีน่า: ในการต่อสู้นี้ตัวที่ถูกระบุป้องกันไม่ได้
        if (s.battle) s.battle.noBlockIds = [...(s.battle.noBlockIds ?? []), pick];
        emit(ctx, { type: 'cardLocked', cardId: pick });
      } else if (step.action === 'deckBottom') {
        returnCard(ctx, pick, 'deckBottom');
        cur.deckBottomPicked = [...(cur.deckBottomPicked ?? []), pick];
        // เลือกทีเดียว (final): ให้ step กลับมาตรวจเพื่อเรียงลำดับตอนจบ
        if (step.final) cur.steps.unshift({ ...step, maxTotal: step.maxTotal - bp });
      } else if (step.action === 'bounce' && !bounceRedirect(ctx, cur, player, [pick], cur.steps)) {
        returnCard(ctx, pick, 'hand');
        cur.bouncedCount = (cur.bouncedCount ?? 0) + 1;
      }
      else {
        destroyRecorded(ctx, cur, pick, player, { bySource: cur.sourceId, effect: true });
      }
      if (!step.final) cur.steps.unshift({ ...step, maxTotal: step.maxTotal - bp });
      break;
    }
    case 'braveFromField': {
      const host = cur.subjectId!;
      const from = braveHostOf(s, pick);
      const brave = s.cards[pick]!;
      // สภาพที่เบรฟพามา: รวมร่างอยู่ = สภาพของร่างเดิม · ยืนเดี่ยว = สภาพของเบรฟเอง
      const carried = from ? s.cards[from]!.state : brave.state;
      if (from) removeFrom(s.cards[from]!.braves, pick);
      else {
        // เบรฟที่ยืนเดี่ยว: Core บนเบรฟกลับรีเสิร์ฟ
        removeFrom(p.field, pick);
        p.reserve.push(...brave.cores);
        brave.cores = [];
      }
      s.cards[host]!.braves.push(pick);
      mergeUnderInto(s, pick, host);
      // กติกา 04 ข้อ 1: ฝ่ายใดเสื่อมสภาพ = ร่างที่รวมแล้วเสื่อมสภาพ (ผู้เล่นรายงาน 86.9.1: เรย์-โอบะ On Stage รวมร่างกับมิคาซึกิที่นอนอยู่แล้วยังตั้งอยู่)
      if (carried === 'exhausted') s.cards[host]!.state = 'exhausted';
      brave.state = s.cards[host]!.state;
      emit(ctx, { type: 'braved', cardId: pick, hostId: host });
      if (step.max > 1) cur.steps.unshift({ ...step, max: step.max - 1 });
      break;
    }
    case 'cleanseAlly': {
      const c = s.cards[pick]!;
      if (c.turnBp < 0) c.turnBp = 0;
      s.turnLocks = (s.turnLocks ?? []).filter((l) => l.cardId !== pick);
      s.refreshLocks = (s.refreshLocks ?? []).filter((id) => id !== pick);
      emit(ctx, { type: 'cleansed', cardId: pick });
      break;
    }
    case 'ultSummonTaxReturn':
      returnCard(ctx, pick, 'deckBottom');
      break;
    case 'battleBlockExhaustedChosen':
      if (s.battle) {
        s.battle.exhaustedBlockIds = [...(s.battle.exhaustedBlockIds ?? []), pick];
        s.battle.winStepsChosen = [...(s.battle.winStepsChosen ?? []), { cardId: pick, steps: step.winSteps, sourceId: cur.sourceId, controller: cur.controller }];
      }
      break;
    case 'blockExhaustedThisTurn':
      cur.chosenId = pick;
      s.turnBlockExhausted = [...(s.turnBlockExhausted ?? []).filter((t) => t.turn === s.turn), { cardId: pick, turn: s.turn }];
      break;
    case 'chooseBattleBlocker':
      if (s.battle) s.battle.blockers = [pick];
      emit(ctx, { type: 'blockerChosen', cardId: pick });
      // "เมื่อป้องกัน" ของตัวที่ถูกเลือกสู้เท่านั้น (Q16632 / Q18724 · game.ts declareBlock ไม่ปลุกตอนประกาศ)
      if (s.battle && onField(ctx, pick)) queueTriggers(ctx, pick, 'block', newBatch(ctx));
      break;

    case 'allyCoreToSelf':
      cur.steps.unshift({ ...step, fromId: pick });
      break;
    case 'moveAllySoul': {
      if (!step.fromId) {
        cur.steps.unshift({ ...step, fromId: pick });
        break;
      }
      // BSC22 กีก้า: ย้ายจากรีเสิร์ฟ
      if (step.fromId === 'reserve') {
        const soul = p.reserve.find((c) => s.cores[c]!.isSoul);
        if (!soul) break;
        removeFrom(p.reserve, soul);
        s.cards[pick]!.cores.push(soul);
        emit(ctx, { type: 'coresMoved', player, count: 1 });
        break;
      }
      const from = s.cards[step.fromId]!;
      const soul = from.cores.find((c) => s.cores[c]!.isSoul);
      if (!soul) break;
      from.cores = from.cores.filter((c) => c !== soul);
      s.cards[pick]!.cores.push(soul);
      emit(ctx, { type: 'soulToReserve', cardId: step.fromId });
      if (step.then) cur.steps.unshift(...step.then);
      break;
    }
    case 'setBurstFromField':
      if (setFieldBurst(ctx, player, pick) && step.then) cur.steps.unshift(...step.then);
      break;
    case 'exhaustOpponentTotalCost': {
      const cost = fieldCost(s, ctx.db, pick);
      s.cards[pick]!.state = 'exhausted';
      emit(ctx, { type: 'exhausted', cardId: pick });
      queueExhaustTriggers(ctx, pick);
      if (!step.final) cur.steps.unshift({ do: 'exhaustOpponentTotalCost', maxTotal: step.maxTotal - cost });
      break;
    }
    case 'braveOntoSelfFromField': {
      const hostId = selfOf(ctx, cur);
      const host = s.cards[hostId]!;
      const brave = s.cards[pick]!;
      const from = braveHostOf(s, pick);
      const carried = from ? s.cards[from]!.state : brave.state;
      if (from) removeFrom(s.cards[from]!.braves, pick);
      else {
        removeFrom(s.players[player].field, pick);
        s.players[player].reserve.push(...brave.cores);
        brave.cores = [];
      }
      host.braves.push(pick);
      mergeUnderInto(s, pick, hostId);
      const merged = host.state === 'exhausted' || carried === 'exhausted' ? 'exhausted' : 'refresh';
      host.state = merged;
      brave.state = merged;
      emit(ctx, { type: 'braved', cardId: pick, hostId });
      if (step.then) cur.steps.unshift(...step.then);
      break;
    }
    case 'pickContinuingAttacker':
      if (s.battle) s.battle.attackerId = pick;
      break;
    case 'braveFieldOntoUltimate': {
      if (!step.braveId) {
        cur.steps.unshift({ ...step, braveId: pick });
        break;
      }
      // ย้ายเบรฟบนฟิลด์ไปรวมร่าง (ไม่ใช่การอัญเชิญ): อยู่เดี่ยว = คอร์บนเบรฟกลับรีเสิร์ฟ · รวมร่างอยู่ = ถอดจากผู้รวมร่างเดิม
      const braveId = step.braveId;
      const brave = s.cards[braveId]!;
      const oldHost = braveHostOf(s, braveId);
      if (oldHost) removeFrom(s.cards[oldHost]!.braves, braveId);
      else if (p.field.includes(braveId)) {
        removeFrom(p.field, braveId);
        p.reserve.push(...brave.cores);
        brave.cores = [];
      } else break;
      const host = s.cards[pick]!;
      // กติกา 04 ข้อ 1: ฝ่ายใดเสื่อมสภาพ = ร่างที่รวมแล้วเสื่อมสภาพ
      if (brave.state === 'exhausted') host.state = 'exhausted';
      host.braves.push(braveId);
      mergeUnderInto(s, braveId, host.id);
      brave.state = host.state;
      emit(ctx, { type: 'braved', cardId: braveId, hostId: pick });
      cur.chosenId = pick;
      if (step.then) cur.steps.unshift(...step.then);
      askImagineSide(ctx, cur, braveId, pick);
      break;
    }
    case 'imagineJoin':
      cur.steps.unshift({ ...step, hostId: pick });
      break;
    case 'refreshSpiritBrave': {
      if (s.cards[pick]!.state === 'exhausted') refreshByEffect(ctx, pick, cur.sourceId);
      // หลังจากนั้น: รวมร่างเบรฟใบนี้ (ยังอยู่บนสนามในรูปแบบสปิริต)
      if (s.players[player].field.includes(pick)) cur.steps.unshift({ ...step.then, braveId: pick });
      break;
    }
    case 'moveSourceBrave': {
      const brave = cur.sourceId;
      const host = braveHostOf(s, brave);
      if (!host) break;
      const to = s.cards[pick]!;
      removeFrom(s.cards[host]!.braves, brave);
      to.braves.push(brave);
      mergeUnderInto(s, brave, to.id);
      // กติกา 04 ข้อ 1: ฝ่ายใดเสื่อมสภาพ = ร่างที่รวมแล้วเสื่อมสภาพ
      if (s.cards[host]!.state === 'exhausted') to.state = 'exhausted';
      s.cards[brave]!.state = to.state;
      emit(ctx, { type: 'braved', cardId: brave, hostId: pick });
      break;
    }
    case 'forceAttackChosen':
      if (step.any) {
        s.mustAttackTurn = { turn: s.turn, ids: [...(s.mustAttackTurn?.turn === s.turn ? s.mustAttackTurn.ids : []), pick] };
        emit(ctx, { type: 'forcedAttack', cardId: pick, holderId: '' });
        cur.steps.unshift({ ...step, picked: [...(step.picked ?? []), pick] });
        break;
      }
      s.forcedAttack = { turn: s.turn, attackerId: pick, holderId: step.noHolder ? '' : selfOf(ctx, cur) };
      emit(ctx, { type: 'forcedAttack', cardId: pick, holderId: step.noHolder ? '' : selfOf(ctx, cur) });
      break;
    case 'destroyOwnForReturn':
      destroyCard(ctx, pick, player, { bySource: cur.sourceId, effect: true });
      cur.steps.unshift({ ...step, count: (step.count ?? 0) + 1, destroyed: [...(step.destroyed ?? []), pick] });
      break;
    default:
      throw new Error(`step ${step.do} ไม่ได้ใช้การเลือกการ์ด`);
  }
}

/**
 * Kagemusha: ถ้าเป้า (สปิริตของคู่แข่งของผู้เลือก) เปิดให้ Kagemusha ได้ → ถามเจ้าของเป้าก่อน แล้วค่อยให้เอฟเฟกต์เล็งใหม่
 * คืน true ถ้าเข้าคิวถามแล้ว (การเลือกครั้งนี้ยังไม่มีผล)
 */
/**
 * BS26 ซิกเฟซุล: การ์ดที่ตกเป็นเป้ามี targetDodge ที่ใช้ได้ → แทรกเอฟเฟกต์ของเจ้าของไว้หน้าคิว (ทิ้งการ์ดในมือ 1 ใบ = ไม่รับผล)
 * ผู้เรียกต้องแทรก applyPicks ของเป้านี้ไว้ใน cur เพื่อลงผลต่อหลังถาม (applyPicks ตัดเป้าที่อยู่ใน s.dodged)
 */
function dodgeOffer(ctx: Ctx, cur: QueuedEffect, pick: string): boolean {
  const { s, db } = ctx;
  const card = s.cards[pick];
  if (!card || (cur.dodgeAsked ?? []).includes(pick) || card.owner === cur.controller) return false;
  if (!s.players[card.owner].field.includes(pick) || effectsNegated(s, db, pick)) return false;
  const level = cardLevel(s, db, pick);
  const ab = db.get(card.cardNo).abilities.find((a) => a.kind === 'targetDodge' && a.levels.includes(level) && conditionHolds(s, pick, a.if, false, false, db));
  if (ab?.kind !== 'targetDodge' || (ab.exhaust ? card.state !== 'refresh' : handCards(s, card.owner).length === 0)) return false;
  cur.dodgeAsked = [...(cur.dodgeAsked ?? []), pick];
  const name = db.get(card.cardNo).name;
  s.queue.unshift({
    controller: card.owner,
    sourceId: pick,
    source: ab.source,
    steps: [
      {
        do: 'chooseOne',
        options: [
          ab.exhaust
            ? { label: `เสื่อมสภาพ ${name}: ไม่รับผลเอฟเฟกต์นี้`, steps: [{ do: 'exhaustCard', cardId: pick }, { do: 'dodgeSet', cardId: pick }] }
            : { label: `ทิ้งการ์ดในมือ 1 ใบ: ${name} ไม่รับผลเอฟเฟกต์นี้`, steps: [{ do: 'discard', count: 1 }, ...(ab.key ? [{ do: 'markOnce' as const, key: ab.key }] : []), { do: 'dodgeSet', cardId: pick }] },
          { label: ab.exhaust ? 'ไม่ใช้' : 'ไม่ทิ้งการ์ด', steps: [] },
        ],
      },
    ],
    paidWithSoul: false,
    trashWhenDone: false,
  });
  return true;
}

/**
 * Q&A ทางการ Q955–957 (【影武者】 2024/10/31): เอฟเฟกต์ "…ทั้งหมด" ที่สปิริตของคู่แข่ง (มีโซลคอร์) อยู่ในกลุ่มที่โดน = ใช้ Kagemusha ได้
 * แล้วเอฟเฟกต์นั้นเกิดผลกับสปิริต Kagemusha ตัวเดียว (ไม่เข้าเงื่อนไข = ไม่เกิดผลกับใครเลย · Q957)
 * คืน 'asked' = ถามแล้ว (step ถูกแทรกให้ทำใหม่) · { only } = เกิดผลกับตัวนี้ตัวเดียว · null = ทำตามปกติ
 * (Q958: เอฟเฟกต์ที่มีผลต่อเนื่องตลอดสเต็ปใช้ไม่ได้ = ไม่เรียกตัวนี้)
 */
function kageAllGate(ctx: Ctx, item: QueuedEffect, step: Step, affected: string[]): 'asked' | { only: string } | null {
  const { s } = ctx;
  if (item.kageForce) {
    const f = item.kageForce;
    item.kageForce = undefined;
    if (f.kage && s.cards[f.kage] && PLAYERS.some((p) => s.players[p].field.includes(f.kage!))) {
      item.kageDone = [...(item.kageDone ?? []), f.kage];
      return { only: f.kage };
    }
    return null;
  }
  if (affected.some((id) => (item.kageDone ?? []).includes(id))) return null;
  for (const id of affected) {
    if (s.cards[id]!.owner === item.controller) continue;
    if (kagemusha(ctx, item, step, id, true)) return 'asked';
  }
  return null;
}

function kagemusha(ctx: Ctx, cur: QueuedEffect, step: Step, pick: string, fromExec = false): boolean {
  const { s, db } = ctx;
  const owner = s.cards[pick]!.owner;
  const name = (id: string) => db.get(s.cards[id]!.cardNo).name;
  // 2VS2: Kagemusha ในมือของทั้งสองคนในทีม · ถามเจ้าของสปิริตที่ถูกเล็งก่อน แล้วอีกคน (เลือก "ไม่ใช้" = ถามคนถัดไป)
  const seats = s.players[owner].partner ? [seatOfCard(s.cards[pick]), seatOfCard(s.cards[pick]) ? 0 : 1] as Seat[] : [activeSeat(s, owner)];
  const per = seats
    .map((seat) =>
      asSeat(s, owner, seat, () => {
        const free = kagemushaFreeNexus(s, db, owner);
        const usable = kagemushaOptions(s, db, pick).filter((o) => o.payable || (free && o.placeable));
        return { seat, free, usable };
      }),
    )
    .filter((x) => x.usable.length > 0);
  if (per.length === 0) return false;
  const optionsOf = ({ free, usable }: (typeof per)[number]) => usable.flatMap((o) => [
    ...(o.payable
      ? [{ label: `Kagemusha: อัญเชิญ ${name(o.cardId)} (จ่ายคอสต์ ${o.cost})`, steps: [{ do: 'payForSummon', cardId: o.cardId, cost: o.cost }, { do: 'kageSet', cardId: o.cardId }] as Step[] }]
      : []),
    ...(free && o.placeable
      ? [{ label: `Kagemusha: เสื่อมสภาพ ${name(free)} เพื่ออัญเชิญ ${name(o.cardId)} ไม่จ่ายคอสต์`, steps: [{ do: 'exhaustCard', cardId: free }, { do: 'placeCores', cardId: o.cardId }, { do: 'kageSet', cardId: o.cardId }] as Step[] }]
      : []),
  ]);
  const [first, second] = per;
  const noUse: Step[] = second
    ? [{ do: 'selfSeat', seat: second.seat }, { do: 'chooseOne', options: [...optionsOf(second), { label: 'ไม่ใช้ Kagemusha', steps: [] }] }, { do: 'selfSeat', seat: null }]
    : [];
  cur.kageDone = [...(cur.kageDone ?? []), pick];
  cur.kageForce = { orig: pick };
  // เอฟเฟกต์ที่เล็งอยู่เลือกใหม่หลัง Kagemusha (ครั้งนั้นบังคับเป้า)
  cur.steps.unshift(step);
  s.queue.unshift({
    controller: owner,
    sourceId: first!.usable[0]!.cardId,
    ...(s.players[owner].partner ? { seat: first!.seat } : {}),
    steps: [{ do: 'chooseOne', options: [...optionsOf(first!), { label: 'ไม่ใช้ Kagemusha', steps: noUse }] }],
    paidWithSoul: false,
    trashWhenDone: false,
    started: true,
    announce: false,
  });
  emit(ctx, { type: 'kagemushaChance', player: owner, targetId: pick });
  // เรียกจาก execStep (coresOffBatch): อยู่ใน runQueue อยู่แล้ว คิวที่แทรกไว้หน้าสุดจะทำงานต่อเอง
  if (fromExec) return true;
  s.choice = null;
  runQueue(ctx);
  return true;
}

/** คิชูด็อก: การ์ดบนสนาม (รวมเบรฟ) และในมือทั้งหมดของผู้เล่นนี้ไปใต้สุดเด็ค (Core บนการ์ดกลับรีเสิร์ฟ) */
/** คิชูด็อก: จั่วตั้งแต่ 2 ใบในครั้งเดียวโดยเอฟเฟกต์ → การ์ดบนสนามและในมือทั้งหมดของฝ่ายที่เอฟเฟกต์นั้นทำงาน (side) ไปใต้สุดเด็ค
 * การ์ดที่รอ (待機状態 · ถูกทำลายในเอฟเฟกต์เดียวกัน เช่น ชิฟฟอนทำลายแล้วจั่ว) ใช้ได้เฉพาะเอฟเฟกต์ที่เกี่ยวกับการถูกทำลาย/ออกจากสนาม
 * = คิชูด็อกที่รอไม่ทำงาน (กฎทางการ Ver.17.0 「待機状態の統一」 · ผู้เล่นรายงาน 86.11.1) · ทุกทางที่จั่วด้วยเอฟเฟกต์ต้องเรียกตัวนี้ · คืน true ถ้าเกิดผล */
function punishMultiDraw(ctx: Ctx, drawn: number, side: PlayerId): boolean {
  const { s, db } = ctx;
  const punishers = drawn >= 2 && multiDrawPunished(s, db) ? staticSources(s, db, PLAYERS, 'multiDrawPunish').filter((x) => !s.cards[x.cardId]?.waiting) : [];
  if (punishers.length === 0) return false;
  emitStatic(ctx, punishers);
  massToDeckBottom(ctx, side, punishers.map((x) => x.cardId));
  return true;
}

function massToDeckBottom(ctx: Ctx, player: PlayerId, sources: string[] = []): void {
  const { s, db } = ctx;
  const p = s.players[player];
  // การ์ดบนสนามที่ไม่รับผลเอฟเฟกต์ของการ์ดต้นเหตุ (ทาเคะนาชิ ฟอร์เทรส / Ultra Shield) อยู่ต่อ พร้อมเบรฟที่รวมร่าง (ผู้เล่นรายงาน 86.6.1: คิชูด็อก)
  const fromOpp = sources.length > 0 && sources.every((src) => s.cards[src]?.owner !== player);
  // "จะไม่ถูกนำกลับขึ้นมือ/เด็คจากสนามโดยเอฟเฟกต์ของคู่แข่ง" (ชีลด์-โพลาร์แบร์ / ฮาคุไร ฯลฯ) ก็อยู่ต่อ (ผู้เล่นรายงาน 86.13.3: คิชูด็อก)
  const srcType = sources[0] && s.cards[sources[0]] ? db.get(s.cards[sources[0]]!.cardNo).type : undefined;
  const bounceSafe = (f: string) => (fromOpp ? bounceImmuneSource(s, db, f, srcType) : fieldLockSource(s, db, f, 'noBounce'));
  const staying = sources.length === 0 ? [] : p.field.filter((f) => sources.every((src) => effectBlocked(s, db, src, f)) || !!bounceSafe(f));
  for (const f of staying) {
    const im = bounceSafe(f);
    emitStatic(ctx, im && !sources.every((src) => effectBlocked(s, db, src, f)) ? im : effectBlocker(s, db, sources[0]!, f));
  }
  // ตรวจ "การ์ดในมือไม่รับผล" ก่อนถอดคอร์จากสนาม (ถอดก่อน = ผู้ให้ผลกลายเป็น Lv0 แล้วผลหาย · ผู้เล่นรายงาน 86.13.3)
  const handSafe = fromOpp && handImmune(s, db, player);
  const savedField = p.field;
  p.field = p.field.filter((f) => !staying.includes(f));
  // Bunshin: สปิริตร่างแยกจะเข้าเด็ค = ถูกทิ้งแทน
  const clones = p.field.filter((f) => s.cards[f]!.realCardNo);
  for (const f of clones) {
    const c = s.cards[f]!;
    c.cardNo = c.realCardNo!;
    delete c.realCardNo;
    p.reserve.push(...c.cores);
    c.cores = [];
    c.state = 'refresh';
    removeFrom(p.field, f);
    p.trashCards.push(f);
  }
  const fieldIds = p.field.flatMap((f) => [f, ...s.cards[f]!.braves]);
  for (const f of p.field) {
    const c = s.cards[f]!;
    p.reserve.push(...c.cores);
    c.cores = [];
    c.braves = [];
    c.state = 'refresh';
    c.turnBp = 0;
    c.usedThisTurn = [];
  }
  // การ์ดในมือไม่รับผลเอฟเฟกต์ของคู่แข่ง (สมบัติลับแห่งจักรวรรดิทะเล ฯลฯ) และต้นเหตุเป็นการ์ดของคู่แข่ง = การ์ดในมืออยู่ต่อ (ผู้เล่นรายงาน 86.7.5: คิชูด็อก)
  if (handSafe) emitStatic(ctx, staticSources(s, db, [player], 'handImmune'));
  // การ์ดนอกมือ (วางแสดง · กติกา 14 ข้อ 1) ไม่ใช่ "การ์ดในมือ" = อยู่ต่อ (ผู้เล่นรายงาน 86.11.1)
  const shownNow = s.shownCards ?? [];
  const handOut = handSafe ? [] : p.hand.filter((id) => !shownNow.includes(id));
  const all = [...fieldIds, ...handOut];
  if (s.battle) {
    const b = s.battle;
    const hit = all.filter((id) => id === b.attackerId || b.blockers.includes(id) || b.chosenBlockers.includes(id));
    if (hit.length > 0) b.left = [...(b.left ?? []), ...hit];
  }
  s.shownCards = (s.shownCards ?? []).filter((id) => !handOut.includes(id));
  p.field = savedField.filter((f) => staying.includes(f));
  if (!handSafe) p.hand = p.hand.filter((id) => !handOut.includes(id));
  p.deck.push(...all);
  emit(ctx, { type: 'cardsToDeckBottom', player, cardIds: all, mass: { sourceIds: sources, handCount: handOut.length, fieldCount: fieldIds.length } });
}

/** ส่งโซลคอร์ในรีเสิร์ฟของผู้เล่นลงแทรช */
/**
 * BS11 กู๊ดลัคฮิล Lv2: แอทแท็คสเต็ป สปิริตคู่แข่งที่จะกลับขึ้นมือโดยเอฟเฟกต์ของ player
 * → ถามว่าจะส่งโซลคอร์ (บนสปิริต/รีเสิร์ฟ) ลงแทรช เพื่อไปไว้บนสุด/ใต้สุดเด็คแทนไหม
 * steps = ที่ใส่ตัวเลือก (null = แค่ตรวจว่าใช้ได้) · คืน true = ใช้ได้ (ผู้เรียกไม่ต้องนำกลับขึ้นมือเอง)
 */
function bounceRedirect(ctx: Ctx, item: QueuedEffect, player: PlayerId, ids: string[], steps: Step[] | null): boolean {
  const { s, db } = ctx;
  if (s.phase !== 'attack') return false;
  const spirits = ids.filter((id) => {
    const c = s.cards[id];
    if (!c || c.owner === player || !s.players[c.owner].field.includes(id)) return false;
    const t = db.get(c.cardNo).type;
    return (t === 'spirit' || t === 'brave') && !bounceBottomSource(s, db, id);
  });
  if (spirits.length !== ids.length || spirits.length === 0) return false;
  const src = staticSources(s, db, [player], 'bounceRedirect')[0];
  if (!src) return false;
  const p = s.players[player];
  const hasSoul = p.reserve.some((c) => s.cores[c]!.isSoul) || p.field.some((id) => s.cards[id]!.cores.some((c) => s.cores[c]!.isSoul));
  if (!hasSoul) return false;
  if (steps) {
    void item;
    steps.unshift({
      do: 'chooseOne',
      options: [
        { label: 'กู๊ดลัคฮิล: ส่ง Soul Core ลงแทรช → ไปไว้บนสุดเด็คแทน', steps: [{ do: 'ownSoulToTrash' }, { do: 'returnCardsTo', cardIds: spirits, to: 'deckTop' }] },
        { label: 'กู๊ดลัคฮิล: ส่ง Soul Core ลงแทรช → ไปไว้ใต้สุดเด็คแทน', steps: [{ do: 'ownSoulToTrash' }, { do: 'returnCardsTo', cardIds: spirits, to: 'deckBottom' }] },
        { label: 'กลับขึ้นมือตามปกติ', steps: [{ do: 'returnCardsTo', cardIds: spirits, to: 'hand' }] },
      ],
    });
  }
  return true;
}

/** BS11 ชุยฮะ: โซลคอร์ของ player ถูกนำไปวางที่แทรชโดยเอฟเฟกต์ของสปิริตของ player → trigger allySoulTrashed */
function soulTrashedByEffect(ctx: Ctx, item: QueuedEffect, player: PlayerId): void {
  const { s, db } = ctx;
  const src = braveHostOf(s, item.sourceId) ?? item.sourceId;
  const card = s.cards[src];
  if (!card || card.owner !== player || item.controller !== player || !isSpiritLike(db.get(card.cardNo))) return;
  queueRightAfterCurrent(ctx, () => {
    const batch = newBatch(ctx);
    for (const id of [...s.players[player].field]) queueTriggers(ctx, id, 'allySoulTrashed', batch, { subject: src });
  });
}

function soulReserveToTrash(ctx: Ctx, player: PlayerId): void {
  const p = ctx.s.players[player];
  const soul = p.reserve.find((c) => ctx.s.cores[c]!.isSoul);
  if (!soul) return;
  removeFrom(p.reserve, soul);
  p.trashCores.push(soul);
  emit(ctx, { type: 'coresMoved', player, count: 1 });
}

/** BS09 เมาท์เท่นเมาท์: ขณะสปิริตของคู่แข่ง (ของผู้เล่นที่ไม่ใช่ me) ที่ตรงตัวกรองโจมตีอยู่ เอฟเฟกต์ของ me จบแอทแท็คสเต็ปไม่ได้ */
function endAttackStepLocked(ctx: Ctx, me: PlayerId): boolean {
  const { s, db } = ctx;
  const b = s.battle;
  if (!b) return false;
  const attackerOwner = s.cards[b.attackerId]!.owner;
  if (attackerOwner === me) return false;
  return (s.noEndAttackStep ?? []).some((x) => x.turn === s.turn && x.player === attackerOwner && matchesFilter(s, db, b.attackerId, x.filter));
}

/** BS09 โกมาฟุ: [เอฟเฟกต์ทำลายคอสต์] ของสปิริต/อัลติเมทของเราที่ตรงตัวกรอง ทำลายได้เพิ่ม +N คอสต์ */
function destroyCostBoost(ctx: Ctx, item: QueuedEffect): { amount: number; sources: StaticSource[] } {
  const { s, db } = ctx;
  const out = { amount: 0, sources: [] as StaticSource[] };
  const src = s.cards[item.sourceId];
  if (!src) return out;
  const host = braveHostOf(s, item.sourceId) ?? item.sourceId;
  if (!s.players[src.owner].field.includes(host) || !isSpiritCard(s, db, host)) return out;
  for (const id of s.players[src.owner].field) {
    if (effectsNegated(s, db, id)) continue;
    const lv = cardLevel(s, db, id);
    for (const ab of db.get(s.cards[id]!.cardNo).abilities) {
      if (ab.kind !== 'destroyCostBoost' || !ab.levels.includes(lv) || !conditionHolds(s, id, ab.if, false, false, db)) continue;
      if (!matchesFilter(s, db, host, ab.filter)) continue;
      out.amount += ab.amount;
      out.sources.push({ cardId: id, source: ab.source });
    }
  }
  return out;
}

/**
 * ทำลายด้วยเอฟเฟกต์ + จำไว้ใน item.destroyedByThis (ifDestroyed / "ต่อสปิริตที่ถูกทำลาย…")
 * การ์ดที่ "ไม่ถูกทำลาย" (Solo Part / No.14 ระหว่าง Seal ฯลฯ) = ไม่นับว่าถูกทำลาย (ผู้เล่นรายงาน 86.13.0: บัสเตอร์สเปียร์ทำลายไม่ได้แต่ยังจั่ว 2)
 */
function destroyRecorded(ctx: Ctx, item: QueuedEffect, cardId: string, by: PlayerId, opts: Parameters<typeof destroyCard>[3]): void | false {
  recordDestroyed(ctx, item, cardId);
  const rec = item.destroyedByThis![item.destroyedByThis!.length - 1]!;
  if (destroyCard(ctx, cardId, by, opts) !== false) return;
  item.destroyedByThis = item.destroyedByThis!.filter((d) => d !== rec);
  return false;
}

/**
 * ทำลายหลายใบพร้อมกัน: จำสภาพทุกใบก่อนเริ่มทำลาย (แพนเจียถูกทำลายในชุดเดียวกัน = เน็กซัสยังนับเป็นสปิริต · ผู้เล่นรายงาน 86.13.3: เอแคลร์-ชิฟฟอน)
 * ใบที่ "ไม่ถูกทำลาย" = ไม่นับ (เหมือน destroyRecorded)
 */
function destroyAllRecorded(ctx: Ctx, item: QueuedEffect, ids: string[], by: PlayerId, opts: Parameters<typeof destroyCard>[3]): void {
  const recs = ids.map((id) => {
    recordDestroyed(ctx, item, id);
    return item.destroyedByThis![item.destroyedByThis!.length - 1]!;
  });
  ids.forEach((id, i) => {
    if (!onField(ctx, id) || destroyCard(ctx, id, by, opts) === false) item.destroyedByThis = item.destroyedByThis!.filter((d) => d !== recs[i]);
  });
}

/** จำการ์ดที่เอฟเฟกต์นี้ทำลาย (BP ก่อนออกจากสนาม) */
function recordDestroyed(ctx: Ctx, item: QueuedEffect, cardId: string): void {
  const def = ctx.db.get(ctx.s.cards[cardId]!.cardNo);
  (item.destroyedByThis ??= []).push({
    bp: currentBp(ctx.s, ctx.db, cardId),
    // เน็กซัสที่ถือว่าเป็นสปิริต (แพนเจีย) = นับเป็นสปิริต (ผู้เล่นแจ้ง 86.13.3: เอแคลร์-ชิฟฟอนทำลายเน็กซัสที่เป็นสปิริตแล้วไม่ได้จั่ว)
    type: def.type === 'nexus' && nexusSpiritOf(ctx.s, ctx.db, cardId) ? 'spirit' : def.type,
    opponent: ctx.s.cards[cardId]!.owner !== item.controller,
    symbols: cardSymbolTotal(ctx.s, ctx.db, cardId),
    id: cardId,
    braved: ctx.s.cards[cardId]!.braves.length > 0,
    colors: cardColors(ctx.s, ctx.db, cardId),
    level: cardLevel(ctx.s, ctx.db, cardId),
  });
}

/** ตรวจเงื่อนไขในบริบทของเอฟเฟกต์ (การ์ดที่ออกจากสนามแล้วใช้สภาพ Soul Core ตอนเกิด trigger) */
function conditionHoldsFor(ctx: Ctx, item: QueuedEffect, cond: Parameters<typeof conditionHolds>[2]): boolean {
  if (cond && 'soulOnSelf' in cond && item.soulSnapshot !== undefined) return item.soulSnapshot;
  return conditionHolds(ctx.s, selfOf(ctx, item), cond, item.paidWithSoul, item.catalyzed, ctx.db);
}

/** อัลติเมทที่อัญเชิญด้วยเอฟเฟกต์ต้องผ่านเงื่อนไขอัญเชิญด้วย (การ์ดประเภทอื่นไม่มีเงื่อนไข · การอัญเชิญด้วยเอฟเฟกต์ไม่ได้จ่ายด้วยโซลคอร์) */
/** อัญเชิญด้วยเอฟเฟกต์ไม่ได้: ถูกห้ามอัญเชิญในเทิร์นนี้ (summonBans) / P14 โคโตเนะ: อัญเชิญครบจำนวนที่คู่แข่งจำกัดแล้ว */
function effectSummonBanned(s: GameState, db: Ctx['db'], cardId: string): boolean {
  const def = db.get(s.cards[cardId]!.cardNo);
  const owner = s.cards[cardId]!.owner;
  return summonBanHit(s, owner, def) || summonCapReached(s, db, owner, def);
}

function effectSummonConditionOk(s: GameState, db: Ctx['db'], cardId: string, byBurst = false): boolean {
  if (effectSummonBanned(s, db, cardId)) return false;
  if (db.get(s.cards[cardId]!.cardNo).type !== 'ultimate') return true;
  // BS28 ดาบเทพเพลิงเจิดจ้า: อัญเชิญด้วยเอฟเฟกต์เบิร์ส = ไม่สนเงื่อนไขอัญเชิญ
  if (byBurst && staticSources(s, db, [s.cards[cardId]!.owner], 'burstSummonIgnoreCondition').length > 0) return true;
  // อัญเชิญตัวเองจากเบิร์ส: การ์ดที่ให้ "ไม่สนเงื่อนไขอัญเชิญ" ใช้ไม่ได้ เพราะการ์ดเบิร์สไม่ใช่เป้าของผลนั้น (Q19187 / Q24211 / Q19740)
  return summonConditionOk(s, db, cardId, { paidWithSoul: false, ownBurst: byBurst && s.queue[0]?.sourceId === cardId });
}

/** SD36 อาณาเขตเทพผู้ชั่วร้าย: อัญเชิญด้วยเอฟเฟกต์ที่ผ่านเงื่อนไขเพราะเสื่อมสภาพเน็กซัส = เสื่อมสภาพเน็กซัสนั้นตอนนี้ (นับการอัญเชิญทุกรูปแบบ · เจ้าของโปรเจกต์กำหนด) */
function exhaustForSummonCondition(ctx: Ctx, cardId: string, byBurst: boolean): void {
  const { s, db } = ctx;
  if (db.get(s.cards[cardId]!.cardNo).type !== 'ultimate') return;
  if (byBurst && staticSources(s, db, [s.cards[cardId]!.owner], 'burstSummonIgnoreCondition').length > 0) return;
  if (summonConditionOk(s, db, cardId, { paidWithSoul: false, exhaust: false })) return;
  const ex = exhaustIgnoreSource(s, db, cardId);
  if (!ex) return;
  s.cards[ex.cardId]!.state = 'exhausted';
  emit(ctx, { type: 'exhausted', cardId: ex.cardId });
  emitStatic(ctx, ex);
}

/** BS28 U Hand: สีของการ์ดในมือที่สั่งใช้เบิร์สจากมือได้ตอนนี้ */
function uHandColorsOf(s: GameState, db: Ctx['db'], player: PlayerId): string[] {
  return staticSources(s, db, [player], 'uHand').flatMap((x) => {
    const a = db.get(s.cards[x.cardId]!.cardNo).abilities.find((y) => y.kind === 'uHand' && y.source === x.source);
    return a?.kind === 'uHand' ? (a.color === 'all' ? ['red', 'purple', 'green', 'white', 'yellow', 'blue'] : [a.color]) : [];
  });
}

/** BS28: "เมื่อเราเซ็ทเบิร์ส" (การ์ดบนสนามของผู้เซ็ท) */
/** ในเทิร์นนี้การ์ดนี้สูญเสียเอฟเฟกต์ (state.negatedCards ใน effectsNegated) */
function negateCardThisTurn(ctx: Ctx, cardId: string): void {
  const s = ctx.s;
  if ((s.negatedCards ?? []).some((t) => t.cardId === cardId && t.turn === s.turn && !t.battle)) return;
  s.negatedCards = [...(s.negatedCards ?? []).filter((t) => t.turn === s.turn), { cardId, turn: s.turn }];
  emit(ctx, { type: 'cardLocked', cardId, negated: 'only' });
}

/** BS35 ดูเรียลบาที่ 27: สปิริต/อัลติเมทของคู่แข่งที่กลายเป็น BP0 โดยเอฟเฟกต์ของเรา = เสื่อมสภาพ */
/** BS21 แบท-บันนี่เกิร์ล: step ที่นำคอร์ในแทรชไปวางบนฟิลด์/รีเสิร์ฟ (step ใหม่แบบนี้ต้องเพิ่มที่นี่) */
const TRASH_CORE_STEPS = new Set<string>(['trashCoreToReserve', 'trashCoresToSelf', 'trashCoresSpread', 'trashSoulToAlly', 'soulFromTrashToSelf']);

/** BS20 ลาลาฟาเอล: สปิริตของคู่แข่งที่เพิ่งกลายเป็น BP0 = ถามนำกลับไปไว้บนสุดเด็ค (ต่อจากเอฟเฟกต์ BP- ที่กำลังทำงาน) */
function deckTopAtZero(ctx: Ctx, item: QueuedEffect, player: PlayerId, ids: string[]): void {
  const src = destroyOppAtZeroSource(ctx.s, ctx.db, player, true);
  if (!src) return;
  const hit = ids.filter((id) => onField(ctx, id) && ctx.s.cards[id]!.owner !== player && currentBp(ctx.s, ctx.db, id) <= 0 && !effectBlocked(ctx.s, ctx.db, src.cardId, id));
  if (hit.length === 0) return;
  emitStatic(ctx, src);
  item.steps.unshift({ do: 'chooseOne', options: [{ label: 'นำสปิริตที่กลายเป็น BP0 กลับไปไว้บนสุดเด็ค', steps: [{ do: 'returnCardsTo', cardIds: hit, to: 'deckTop' }] }, { label: 'ไม่นำกลับ', steps: [] }] });
}

function exhaustAtZero(ctx: Ctx, player: PlayerId, ids: string[]): void {
  // SD15 แอสเซนชันซีโร่: ผลตลอดเทิร์นของเมจิค (ไม่มีการ์ดบนสนาม)
  const turnSrc = ctx.s.exhaustZeroTurn?.turn === ctx.s.turn && ctx.s.exhaustZeroTurn.player === player ? ctx.s.exhaustZeroTurn.sourceId : undefined;
  const src = exhaustOppAtZeroSource(ctx.s, ctx.db, player);
  if (!src && !turnSrc) return;
  const by = src?.cardId ?? turnSrc!;
  const hit = ids.filter((id) => onField(ctx, id) && ctx.s.cards[id]!.owner !== player && ctx.s.cards[id]!.state === 'refresh' && currentBp(ctx.s, ctx.db, id) <= 0 && !(ctx.s.cards[by] && effectBlocked(ctx.s, ctx.db, by, id)));
  if (hit.length === 0) return;
  if (src) emitStatic(ctx, src);
  for (const id of hit) {
    ctx.s.cards[id]!.state = 'exhausted';
    emit(ctx, { type: 'exhausted', cardId: id });
  }
  for (const id of hit) queueExhaustTriggers(ctx, id);
}

export function queueBurstSetTriggers(ctx: Ctx, player: PlayerId): void {
  const batch = newBatch(ctx);
  for (const id of [...ctx.s.players[player].field]) queueTriggers(ctx, id, 'allyBurstSet', batch);
}

/**
 * BS24 มาร์สบริงเกอร์ (uTriggerHitReplace ที่เบรฟให้ผู้รวมร่าง): อัลติเมทนี้โจมตีอยู่ และการ์ดที่ฮิตคอสต์ไม่เกิน maxCost ทั้งหมด
 * = ผลฮิตกลายเป็นตัวเลือก [ผลแทน (เทิร์นละครั้ง), ผลฮิตตามปกติ]
 */
function hitReplaced(ctx: Ctx, self: string, maxHitCost: number, then: Step[]): Step[] {
  const { s, db } = ctx;
  const card = s.cards[self];
  if (!card || s.battle?.attackerId !== self || effectsNegated(s, db, self)) return then;
  for (const b of card.braves) {
    const ab = db.get(s.cards[b]!.cardNo).abilities.find((a) => a.kind === 'uTriggerHitReplace');
    if (ab?.kind !== 'uTriggerHitReplace' || maxHitCost > ab.maxCost || s.cards[b]!.usedThisTurn.includes(ab.source)) continue;
    if (ab.onceByName && (s.usedOncePerTurn ?? []).includes(onceKey(s, db, b, '@hitrep' + ab.source))) continue;
    return [
      {
        do: 'chooseOne',
        options: [
          { label: ab.label, steps: [{ do: 'markBraveUsed', braveId: b, source: ab.source }, ...ab.steps] },
          { label: 'ไม่ใช้ (ใช้ผลฮิตตามปกติ)', steps: then },
        ],
      },
    ];
  }
  return then;
}

/** SD27 ไบเออร์: เอฟเฟกต์นี้มาจากสปิริตของเรา (ในเทิร์นเรา) ที่ตรงตัวกรองของ oppUltimatesTargetable บนสนามเรา */
function oppUltimatesTargetable(ctx: Ctx, item: QueuedEffect, stepDo: string): StaticSource | null {
  const { s, db } = ctx;
  const me = item.controller;
  // BS29 ฮิกัน: เบิร์สที่สั่งใช้ด้วย Catalyze ของเรา
  if (item.catalyzed && item.isBurst) {
    const c = staticSources(s, db, [me], 'oppUltimatesTargetable').find((x) => {
      const a = db.get(s.cards[x.cardId]!.cardNo).abilities.find((y) => y.kind === 'oppUltimatesTargetable' && y.source === x.source);
      return a?.kind === 'oppUltimatesTargetable' && !!a.catalyzedOnly && conditionHolds(s, x.cardId, a.if, false, false, db);
    });
    if (c) return c;
  }
  const src = s.cards[item.sourceId];
  if (!src || !s.players[me].field.includes(item.sourceId)) return null;
  const srcType = db.get(src.cardNo).type;
  return staticSources(s, db, [me], 'oppUltimatesTargetable').find((x) => {
    const a = db.get(s.cards[x.cardId]!.cardNo).abilities.find((y) => y.kind === 'oppUltimatesTargetable' && y.source === x.source);
    if (a?.kind !== 'oppUltimatesTargetable' || a.catalyzedOnly) return false;
    if (!['spirit', 'brave', ...(a.sourceUltimates ? ['ultimate'] : [])].includes(srcType)) return false;
    // BS24 ริวแมน ลุคซ์: เฉพาะผลฮิตของ U Trigger (เอฟเฟกต์ที่เปิด U Trigger แล้ว)
    if (a.uTriggerOnly && !item.uTriggerCardId) return false;
    if (!a.anyTurn && s.turnPlayer !== me) return false;
    if (a.selfOnly && x.cardId !== item.sourceId) return false;
    if (a.steps && !a.steps.includes(stepDo)) return false;
    return matchesFilter(s, db, item.sourceId, a.filter) && conditionHolds(s, x.cardId, a.if, false, false, db);
  }) ?? null;
}

/** SD28 อะคะกะเนะ: การ์ด t ของเจ้าของถูกวางที่แทรชโดย U Trigger ของคู่แข่ง → trigger บนสนามของเจ้าของการ์ด (หลัง U Trigger) */
function uTriggeredAllyTriggers(ctx: Ctx, t: string): void {
  const owner = ctx.s.cards[t]?.owner;
  if (!owner) return;
  const batch = newBatch(ctx);
  for (const id of [...ctx.s.players[owner].field]) queueTriggers(ctx, id, 'allyUTriggeredByOpponent', batch, { subject: t });
}

/** เมจิคที่ใช้งานด้วยเอฟเฟกต์ระหว่างการต่อสู้ (Brilliance / เฟรกรันส์รีเวอร์: "เมจิคที่เราใช้งานในการต่อสู้นี้") · ใช้จากมือตามปกติจดใน game.ts useMagic */
export function noteBattleMagic(s: GameState, cardId: string, player: PlayerId): void {
  if (s.battle) s.battleMagic = [...(s.battleMagic ?? []), { cardId, player }];
}

/** นำสปิริตของเราบนสนามไปเซ็ทเป็นเบิร์ส (เบิร์สเดิมลงแทรช) · คืน true ถ้าเซ็ทสำเร็จ */
function setFieldBurst(ctx: Ctx, player: PlayerId, cardId: string): boolean {
  const p = ctx.s.players[player];
  if (burstReplaceLocked(ctx.s, ctx.db, player)) return false;
  // เบรฟที่ไม่คงอยู่: ช่อง Burst รับการ์ดได้ใบเดียว = ลงแทรช
  if (leaveField(ctx, cardId, 'hand', { braveTo: 'trash' }) === 'trash') return false;
  removeFrom(p.hand, cardId);
  const replaced = p.burst;
  if (replaced) p.trashCards.push(replaced);
  p.burst = cardId;
  emit(ctx, { type: 'burstSet', player, replacedCardId: replaced });
  queueBurstSetTriggers(ctx, player);
  return true;
}

/** Mealtiply (revealSummon.mealtiply) ของการ์ดนี้ที่ใช้ได้ที่เลเวลตอนนี้ (BS27 ชูเซ็ต / บอนตัน: "ใช้ Mealtiply ของสปิริต…") */
/** Mealtiply ที่ถูกสั่งให้ทำงาน (ชูเซ็ต / บอนตัน / บลูบลูเบอร์รี่): ข้อความ Mealtiply "สามารถเปิด…" = ถามก่อนเปิดเสมอ (เจ้าของโปรเจกต์กำหนด) */
function mealtiplyAsk(st: Extract<Step, { do: 'revealSummon' }>): Step {
  return { do: 'chooseOne', options: [{ label: `Mealtiply: เปิดการ์ดจากบนสุดเด็ค ${st.count} ใบ`, if: { deckAtLeast: 1 }, steps: [{ ...st }] }, { label: 'ไม่ใช้', steps: [] }] };
}

function mealtiplyStepOf(ctx: Ctx, cardId: string): Extract<Step, { do: 'revealSummon' }> | null {
  const { s, db } = ctx;
  const card = s.cards[cardId];
  if (!card) return null;
  const onField = PLAYERS.some((p) => s.players[p].field.includes(cardId));
  if (onField && effectsNegated(s, db, cardId)) return null;
  // ถูกทำลายแล้ว (บอนตัน "เมื่อถูกทำลาย…ใช้ Mealtiply ของสปิริตนี้") = เลเวลตอนอยู่บนสนาม (cardLevel อ่าน waiting.level)
  const level = cardLevel(s, db, cardId);
  const find = (steps: Step[]): Extract<Step, { do: 'revealSummon' }> | null => {
    for (const st of steps) {
      if (st.do === 'revealSummon' && st.mealtiply) return st;
      if (st.do === 'chooseOne') for (const o of st.options) {
        const r = find(o.steps);
        if (r) return r;
      }
      if (st.do === 'when') {
        const r = find(st.steps) ?? (st.else ? find(st.else) : null);
        if (r) return r;
      }
    }
    return null;
  };
  for (const ab of db.get(card.cardNo).abilities) {
    if (ab.kind !== 'trigger' || !ab.levels.includes(level)) continue;
    const r = find(ab.steps);
    if (r) return r;
  }
  return null;
}

/** BSC05: step Friend ของการ์ดนี้ที่เลเวลตอนนี้ (การ์ดที่รอลงแทรช = เลเวลก่อนออก) */
function friendStepOf(ctx: Ctx, id: string): Extract<Step, { do: 'friend' }> | null {
  const { s, db } = ctx;
  const c = s.cards[id];
  if (!c) return null;
  const lv = c.waiting?.level ?? cardLevel(s, db, id);
  const find = (steps: Step[]): Extract<Step, { do: 'friend' }> | null => {
    for (const st of steps) {
      if (st.do === 'friend') return st;
      if (st.do === 'chooseOne') for (const o of st.options) { const r = find(o.steps); if (r) return r; }
      if (st.do === 'when') { const r = find(st.steps) ?? (st.else ? find(st.else) : null); if (r) return r; }
    }
    return null;
  };
  for (const ab of db.get(c.cardNo).abilities) if (ab.kind === 'trigger' && ab.levels.includes(lv)) { const r = find(ab.steps); if (r) return r; }
  return null;
}

/** BSC05 Friend: คอสต์ที่ใช้เทียบของการ์ดที่ Friend เปิด (ฌาน / เซฟี่: ถือว่ามีคอสต์ N) */
function friendCostOf(ctx: Ctx, me: PlayerId, srcId: string, cardId: string): { cost: number; srcs: StaticSource[] } {
  const { s, db } = ctx;
  for (const src of staticSources(s, db, [me], 'friendCostAs')) {
    const a = db.get(s.cards[src.cardId]!.cardNo).abilities.find((x) => x.kind === 'friendCostAs' && x.source === src.source);
    if (a?.kind !== 'friendCostAs' || (a.selfOnly && src.cardId !== srcId)) continue;
    if (a.if && !conditionHolds(s, src.cardId, a.if, false, false, db)) continue;
    if (!matchesFilter(s, db, cardId, a.filter)) continue;
    return { cost: a.cost, srcs: [src] };
  }
  return { cost: db.get(s.cards[cardId]!.cardNo).cost, srcs: [] };
}

/** คอสต์ของการ์ดที่ Mealtiply เปิด (BS27 เคียว-ฮอร์น: ถือว่ามีคอสต์ N) */
function mealtiplyCostOf(ctx: Ctx, cardId: string): number {
  const def = ctx.db.get(ctx.s.cards[cardId]!.cardNo);
  const a = def.abilities.find((x) => x.kind === 'mealtiplyCost');
  return a?.kind === 'mealtiplyCost' ? a.cost : baseCost(ctx.s, ctx.db, cardId);
}

/** การ์ดที่ Mealtiply เปิดอัญเชิญได้: ตรงตัวกรอง (คอสต์ = mealtiplyCostOf) หรือ "อัญเชิญไม่จ่ายคอสต์ได้" (BS27 ฟรอมาจ) */
/**
 * BS36 ฟรอมาจ: "การ์ดสปิริตนี้ที่ถูกเปิดด้วย Mealtiply สามารถอัญเชิญได้โดยไม่จ่ายคอสต์" = อัญเชิญเพิ่มได้นอกเหนือจาก 1 ใบของ Mealtiply
 * (Q&A ทางการ Q5951: ฟรอมาจกับสปิริต [แปรรูป] ที่ตรงเงื่อนไข "อัญเชิญพร้อมกัน" · ผู้เล่นแจ้ง 86.8.9)
 */
function mealtiplyExtra(ctx: Ctx, candidates: string[]): string[] {
  return candidates.filter((id) => ctx.db.get(ctx.s.cards[id]!.cardNo).abilities.some((x) => x.kind === 'mealtiplyFree'));
}

function mealtiplyMatch(ctx: Ctx, cardId: string, filter: CardFilter): boolean {
  const { s, db } = ctx;
  const def = db.get(s.cards[cardId]!.cardNo);
  if (def.abilities.some((x) => x.kind === 'mealtiplyFree')) return def.type === 'spirit' || def.type === 'ultimate';
  if (!def.abilities.some((x) => x.kind === 'mealtiplyCost')) return matchesFilter(s, db, cardId, filter);
  const c = mealtiplyCostOf(ctx, cardId);
  if (filter.maxCost !== undefined && c > filter.maxCost) return false;
  if (filter.minCost !== undefined && c < filter.minCost) return false;
  // "คอสต์ 2/4/6" (ฟรุตเซล นานาบะ) ก็ใช้คอสต์ที่ถือว่ามีด้วย (ผู้เล่นแจ้ง 86.8.6: เคียว-ฮอร์นถือว่าคอสต์ 4 แต่อัญเชิญไม่ได้)
  if (filter.costs && !filter.costs.includes(c)) return false;
  if (filter.cost !== undefined && c !== filter.cost) return false;
  return matchesFilter(s, db, cardId, { ...filter, maxCost: undefined, minCost: undefined, costs: undefined, cost: undefined });
}

/** BS27 กริซแครช: การ์ดที่ถูกทิ้งจากมือโดยเอฟเฟกต์ของเจ้าของ = อัญเชิญไม่จ่ายคอสต์แทนการลงแทรชได้ (ถามทันที) */
function offerSummonOnDiscard(ctx: Ctx, cur: QueuedEffect, cardId: string): void {
  const card = ctx.s.cards[cardId];
  const src = ctx.s.cards[cur.sourceId];
  if (!card || cur.controller !== card.owner || (src && src.owner !== card.owner)) return;
  const def = ctx.db.get(card.cardNo);
  if (!def.abilities.some((a) => a.kind === 'summonOnOwnDiscard')) return;
  cur.steps.unshift({
    do: 'chooseOne',
    prompt: `${def.name} ถูกทิ้งจากมือ: อัญเชิญแทนการลงแทรช?`,
    options: [
      { label: `อัญเชิญ ${def.name} ไม่จ่ายคอสต์ (แทนการลงแทรช)`, steps: [{ do: 'placeCores', cardId }] },
      { label: 'ไม่อัญเชิญ', steps: [] },
    ],
  });
}

/** [Stampede]: สปิริตของคู่แข่งที่ระบุได้ (สปิริต ไม่ใช่อัลติเมท) */
function isChargeTarget(ctx: Ctx, id: string, ultimate = false): boolean {
  const def = ctx.db.get(ctx.s.cards[id]!.cardNo);
  // อิมาจินเบรฟรูปแบบสปิริต "ป้องกันไม่ได้" (กติกา 17 ข้อ 5) = Stampede ระบุให้ป้องกันไม่ได้ (เหมือนการระบุทั่วไป · ผู้เล่นรายงาน 86.8.13 คาลามิตี้-โบอา)
  if (isImagine(def)) return false;
  return def.type === 'spirit' || def.type === 'brave' || !!nexusSpiritOf(ctx.s, ctx.db, id) || (ultimate && def.type === 'ultimate');
}

/** การ์ดที่คอสต์ (บนสนาม) ต่ำที่สุด (เท่ากันหลายใบ = ทุกใบ) */
/** ตัวกรองที่ตัด "มากที่สุด/น้อยที่สุด" ออก (ตรวจทีหลังด้วย superlative ในกลุ่มที่รับผลได้) */
function plainFilter(f: CardFilter): CardFilter {
  if (!f.lowestCost && !f.highestCost && !f.highestBp && !f.mostCores && !f.highestLevel) return f;
  return { ...f, lowestCost: undefined, highestCost: undefined, highestBp: undefined, mostCores: undefined, highestLevel: undefined };
}

/**
 * "…ที่มีคอสต์ต่ำที่สุด/สูงที่สุด / BP สูงที่สุด / คอร์มากที่สุด" = เทียบเฉพาะการ์ดที่รับผลเอฟเฟกต์นี้ได้ (ids ผ่าน hits แล้ว)
 * Q&A ทางการ Q205 / Q6149: ตัวที่ต่ำ/สูงที่สุดไม่รับผลเอฟเฟกต์ (Ultra Shield ฯลฯ) = เลือกจากตัวที่รับผลได้แทน ไม่ใช่ไม่เกิดผล
 * (ผู้เล่นแจ้ง 86.8.9: เมอร์คิวรีก็อบเล็ต ไม่ทำลายอะไรเพราะคิชูด็อกคอสต์ต่ำสุดกันสีฟ้า)
 */
function superlative(ctx: Ctx, ids: string[], f: CardFilter): string[] {
  if (ids.length === 0) return ids;
  const { s, db } = ctx;
  const pick = (val: (id: string) => number, hi: boolean) => {
    const best = hi ? Math.max(...ids.map(val)) : Math.min(...ids.map(val));
    ids = ids.filter((id) => val(id) === best);
  };
  if (f.lowestCost) pick((id) => fieldCost(s, db, id), false);
  if (f.highestCost) pick((id) => fieldCost(s, db, id), true);
  if (f.highestBp) pick((id) => currentBp(s, db, id), true);
  if (f.highestLevel) pick((id) => cardLevel(s, db, id), true);
  if (f.mostCores) pick((id) => s.cards[id]!.cores.length, true);
  return ids;
}

function lowestCostOf(ctx: Ctx, ids: string[]): string[] {
  if (ids.length === 0) return [];
  const min = Math.min(...ids.map((id) => fieldCost(ctx.s, ctx.db, id)));
  return ids.filter((id) => fieldCost(ctx.s, ctx.db, id) === min);
}

/** BS27 คาโมโนะ: เด็คของ player ถูกทิ้งโดยเอฟเฟกต์ของ player เอง → trigger oppSelfMilled ของการ์ดฝั่งตรงข้าม */
function queueOppSelfMilled(ctx: Ctx, player: PlayerId): void {
  queueRightAfterCurrent(ctx, () => {
    const batch = newBatch(ctx);
    for (const id of [...ctx.s.players[opponentOf(player)].field]) queueTriggers(ctx, id, 'oppSelfMilled', batch);
  });
}

/** การ์ดบนสนามเป็นสปิริต/อัลติเมท (ใช้ใน CountPer) */
function spiritLikeId(ctx: Ctx, id: string): boolean {
  return isSpiritCard(ctx.s, ctx.db, id);
}

/** BS30 Advent: ทิ้งการ์ดต้นทาง sourceId ของ cardId ลงแทรชของเจ้าของ */
function discardAdventSourceCard(ctx: Ctx, cardId: string, sourceId: string): void {
  const card = ctx.s.cards[cardId]!;
  card.advented = (card.advented ?? []).filter((x) => x !== sourceId);
  if (card.advented.length === 0) delete card.advented;
  ownerZones(ctx.s, sourceId).trashCards.push(sourceId);
  emit(ctx, { type: 'adventSourceDiscarded', player: card.owner, cardId, sourceId });
}

