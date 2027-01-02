import type { BraveDest, CardDatabase, CardDef } from '@bs/cards';
import { whileSourceActive, conditionHolds, effectLifeCapSource, minPayBlocked, fieldRuleSource, quickExtraCores, soulPaysTwoSource, oppLifeVoidSource, symbolLifeShieldSource, ultEffectLifeCapSource, cardLevel, currentBp, destroyBurstBanSource, fail, noLoseSource, noRefreshSource, fieldCost, isSpiritLike, nexusSpiritOf, levelOf, locateCore, minCores, levelBoostSources, lv1CostZeroSource, coreTakeLock, braveSpiritBanSource, isImagine, imagineSidesFor, payableCost, removeCore, removeFrom, summonLevelCostBoost, staticSources, type StaticSource } from './rules';
import { PLAYERS, opponentOf, type CardInstance, type EndReason, type GameEvent, type GameState, type Phase, type PlayerId } from './types';
import { enqueue, guardedLifeLoss, handSnap, newBatch, noteHandGains, queueLifeLostTriggers, queueTriggers } from './effects';
import { activeSeat, allZones, ownerZones, seatOfCard, zonesOf } from './seats';

/** สถานะระหว่างประมวลผล action หนึ่งครั้ง (s เป็นสำเนาที่แก้ได้) */
export interface Ctx {
  s: GameState;
  db: CardDatabase;
  events: GameEvent[];
  /** state ก่อน action นี้ (อ่านอย่างเดียว): ใช้เทียบว่าความสามารถถาวรเพิ่งมีผลใน action นี้หรือไม่ */
  start?: GameState;
  /** loseLife ครั้งล่าสุด: ไลฟ์ลดจริงเท่าไร (หลังเพดานความเสียหาย) · queueLifeLostTriggers ใช้ค่านี้ */
  lastLifeLost?: { player: PlayerId; amount: number };
  /** batch ของ trigger "เมื่อสปิริตของเราถูกทำลาย/สูญสลาย" นอกเอฟเฟกต์ (การต่อสู้ ฯลฯ) ใน action นี้ = ถูกทำลายพร้อมกัน (Q22359 · effects.ts lossBatch) */
  destroyBatch?: number;
  /** มือก่อนเลือก (resolveChoice): ตรวจว่ามือเพิ่มขึ้นโดยเอฟเฟกต์ระหว่างใช้ผลการเลือก (effects.ts flushChoiceHands) */
  choiceHands?: { before: Record<PlayerId, Set<string>>; controller: PlayerId };
  /** BS29 เวอร์ทูสไอแลนด์: ผู้เล่นที่การ์ดในมือถูกทิ้ง (event discarded) ที่ยังไม่ได้ปลุก trigger ownHandDiscarded */
  discards?: Set<PlayerId>;
  /** BS30 วิหารบูชาจักรพรรดิเทพ: ผู้รวมร่างที่เพิ่งรวมร่าง (event braved) ที่ยังไม่ได้ปลุก trigger oppBraved */
  braveds?: string[];
}

/** ไลฟ์เสียได้อีกเท่าไรในเทิร์นนี้ (กำแพงผลึกขาว: รวมทั้งเทิร์นไม่เกิน 1) · ไม่มีเพดาน = Infinity */
export function lifeDamageLeft(s: GameState, player: PlayerId): number {
  const cap = (s.lifeCapOne ?? []).find((l) => l.player === player && l.turn === s.turn);
  return cap ? Math.max(0, 1 - (cap.used ?? 0)) : Infinity;
}

/**
 * ความสามารถถาวรของการ์ดบนสนามลงมือ: ให้หน้าเว็บเรืองแสงการ์ดต้นเหตุ (ไม่เปลี่ยน state)
 * บรรทัดเอฟเฟกต์เดียวกันแจ้งครั้งเดียวต่อ action (เช่น Shield กันหลายเอฟเฟกต์ติดกัน)
 */
/**
 * Rush ที่ให้ผลต่อเนื่องในการต่อสู้ (battle.rushEffects): ปรับ unblockable / unblockMaxLevel / noBurst ตามเจ็มตอนนี้
 * (เรียกหลังทุก step ของเอฟเฟกต์ และท้าย applyAction · ไม่แตะค่าที่เอฟเฟกต์อื่นตั้งไว้)
 */
export function syncRushEffects(ctx: Ctx): void {
  const b = ctx.s.battle;
  if (!b?.rushEffects?.length) return;
  for (const e of b.rushEffects) {
    const src = ctx.s.cards[e.src];
    const active = !!src && ctx.s.players[src.owner].field.includes(e.src) && (b.attackerId === e.src || (e.effect === 'noBurst' && b.blockers.includes(e.src))) && conditionHolds(ctx.s, e.src, { rush: { color: e.color, count: e.count ?? 1 } }, false, false, ctx.db);
    if (active && !e.on) {
      if (e.effect === 'noBurst') {
        if (b.noBurst === undefined) (b.noBurst = e.player), (e.on = true);
      } else if (e.maxLevel !== undefined) {
        if (b.unblockMaxLevel === undefined) (b.unblockMaxLevel = e.maxLevel), (e.on = true);
      } else if (!b.unblockable) (b.unblockable = e.by ?? 'all'), (e.on = true);
    } else if (!active && e.on) {
      if (e.effect === 'noBurst') delete b.noBurst;
      else if (e.maxLevel !== undefined) delete b.unblockMaxLevel;
      else delete b.unblockable;
      e.on = false;
    }
  }
}

/** ผลต่อการป้องกันที่ผูกกับต้นเหตุ (battle.whileFlags): ต้นเหตุหมดผลก่อนประกาศป้องกัน = คืนค่าเดิม · กลับมามีผล = ตั้งใหม่ */
export function syncWhileFlags(ctx: Ctx): void {
  const b = ctx.s.battle;
  if (!b?.whileFlags?.length || b.blockers.length > 0) return;
  const cur = b as unknown as Record<string, unknown>;
  const same = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y);
  const assign = (k: string, v: unknown) => {
    if (v === undefined) delete cur[k];
    else cur[k] = v;
  };
  // ตัวหลังทับตัวก่อน: ไล่จากอันล่าสุด
  for (const e of [...b.whileFlags].reverse()) {
    const active = whileSourceActive(ctx.s, ctx.db, e.by);
    if (active === e.on) continue;
    const [from, to] = active ? [e.prev, e.set] : [e.set, e.prev];
    // ค่าถูกเอฟเฟกต์อื่นยกเลิก/ทับไปแล้ว = ไม่แตะ และไม่ตั้งกลับ
    if (!Object.keys(e.set).every((k) => same(cur[k], from[k]))) {
      if (!active) b.whileFlags = b.whileFlags.filter((x) => x !== e);
      continue;
    }
    for (const k of Object.keys(e.set)) assign(k, to[k]);
    e.on = active;
  }
}

export function emitStatic(ctx: Ctx, src: StaticSource | StaticSource[] | 'battle' | null | undefined): void {
  if (!src || src === 'battle') return;
  for (const { cardId, source } of Array.isArray(src) ? src : [src]) {
    const card = ctx.s.cards[cardId];
    if (!card) continue;
    if (ctx.events.some((e) => e.type === 'staticApplied' && e.cardId === cardId && e.source === source)) continue;
    emit(ctx, { type: 'staticApplied', player: card.owner, cardId, source });
  }
}

export function emit(ctx: Ctx, event: GameEvent): void {
  ctx.events.push(event);
  ctx.s.log.push(event);
  if (event.type === 'discarded') (ctx.discards ??= new Set()).add(event.player);
  if (event.type === 'braved') (ctx.braveds ??= []).push(event.hostId);
  // P14 โคโตเนะ: นับสปิริต/อัลติเมทที่อัญเชิญในเทิร์นนี้
  if (event.type === 'summoned' && ctx.s.cards[event.cardId]) {
    const t = ctx.db.get(ctx.s.cards[event.cardId]!.cardNo).type;
    if (t === 'spirit' || t === 'ultimate') {
      const c = ctx.s.summonCount?.turn === ctx.s.turn ? ctx.s.summonCount : { turn: ctx.s.turn, p1: 0, p2: 0 };
      ctx.s.summonCount = { ...c, [event.player]: c[event.player] + 1 };
    }
  }
  // การ์ดที่วางแสดงนอกมือ ถูกนำไปใช้แล้ว (ออกจากมือ) = เลิกแสดง
  if (ctx.s.shownCards?.length && event.type !== 'cardShown' && 'cardId' in event) {
    const id = (event as { cardId: string }).cardId;
    const c = ctx.s.cards[id];
    if (c && ctx.s.shownCards.includes(id) && !ownerZones(ctx.s, id).hand.includes(id)) ctx.s.shownCards = ctx.s.shownCards.filter((x) => x !== id);
  }
  // จดการอัญเชิญใบแรกสุดของเทิร์น (นอร์ธซีโรด)
  if (event.type === 'summoned') {
    const s = ctx.s;
    if (s.firstSummon?.turn !== s.turn) s.firstSummon = { turn: s.turn };
    if (!s.firstSummon[event.player]) s.firstSummon[event.player] = event.cardId;
  }
}

/** seat ไม่ระบุ = ที่นั่งที่ทำงานอยู่ของฝั่งนั้น (2VS2) */
export function newCore(ctx: Ctx, owner: PlayerId, isSoul = false, seat = activeSeat(ctx.s, owner)): string {
  const id = `core-${ctx.s.nextCoreId++}`;
  ctx.s.cores[id] = { id, owner, isSoul, ...(seat ? { seat } : {}) };
  return id;
}

/** byEffect = จั่วด้วยเอฟเฟกต์ (มือเพิ่มขึ้นโดยเอฟเฟกต์ → เงื่อนไข Burst ของคู่แข่ง) */
export function drawCard(ctx: Ctx, player: PlayerId, byEffect = false, fromBottom = false): void {
  // BS19 เอเมอรัลด์ฟิลด์: เพิ่มการ์ดในมือนอกดรอว์สเต็ปไม่ได้
  if (byEffect) {
    const lock = fieldRuleSource(ctx.s, ctx.db, 'noHandGain');
    if (lock) {
      emitStatic(ctx, lock);
      return;
    }
  }
  // BS24 สุสานที่จักรพรรดิดาบหลับใหล: จั่วด้วยเอฟเฟกต์เบิร์สของการ์ดที่ไม่ใช่สีฟ้าไม่ได้ (ผู้เล่นทุกคน)
  if (byEffect) {
    const item = ctx.s.queue[0]?.started ? ctx.s.queue[0] : undefined;
    if (item?.isBurst && ctx.s.cards[item.sourceId]) {
      const colors = ctx.db.get(ctx.s.cards[item.sourceId]!.cardNo).colors;
      for (const src of staticSources(ctx.s, ctx.db, PLAYERS, 'burstDrawBan')) {
        const ab = ctx.db.get(ctx.s.cards[src.cardId]!.cardNo).abilities.find((a) => a.kind === 'burstDrawBan' && a.source === src.source);
        if (ab?.kind === 'burstDrawBan' && !colors.includes(ab.exceptColor)) {
          emitStatic(ctx, src);
          return;
        }
      }
    }
  }
  // BS24 ต้นไม้เฒ่าสีหยก (เน็กซัสของคู่แข่ง): จั่วด้วยเอฟเฟกต์ได้ไม่เกิน cap ใบต่อ 1 เอฟเฟกต์ (Q&A ทางการ Q22646 / Q22648 / Q22650)
  // นับรวมทั้งเอฟเฟกต์ (เบิร์ส + เอฟเฟกต์ที่จ่ายคอสต์ต่อ) · จั่วในดรอว์สเต็ป (รวมที่ +1 ใบ) ไม่ใช่การจั่วด้วยเอฟเฟกต์ = ไม่จำกัด (Q22647)
  if (byEffect) {
    const capSrc = staticSources(ctx.s, ctx.db, [opponentOf(player)], 'opponentDrawCap')[0];
    if (capSrc) {
      const ab = ctx.db.get(ctx.s.cards[capSrc.cardId]!.cardNo).abilities.find((a) => a.kind === 'opponentDrawCap' && a.source === capSrc.source);
      const cap = ab?.kind === 'opponentDrawCap' ? ab.cap : 1;
      const item = ctx.s.queue[0]?.started ? ctx.s.queue[0] : undefined;
      const used = item?.capDraws?.[player] ?? 0;
      if (used >= cap) {
        emitStatic(ctx, capSrc);
        return;
      }
      if (item) item.capDraws = { ...(item.capDraws ?? {}), [player]: used + 1 };
    }
  }
  const p = ctx.s.players[player];
  // BS29 ริโวลดรอว์: จั่วจากใต้สุดเด็ค
  const id = fromBottom ? p.deck.pop() : p.deck.shift();
  if (!id) return;
  p.hand.push(id);
  emit(ctx, { type: 'cardDrawn', player, cardId: id });
  // BS14 "เมื่อเราจั่วการ์ด" (สมรภูมิโบราณหมื่นหอก)
  {
    const own = ctx.s.players[player].field;
    if (own.length > 0) {
      const batch = newBatch(ctx);
      for (const fid of [...own]) queueTriggers(ctx, fid, 'selfDrew', batch);
    }
  }
  // "เมื่อคู่แข่งจั่วการ์ด"
  const opp = ctx.s.players[opponentOf(player)];
  if (opp.field.length > 0) {
    const batch = newBatch(ctx);
    // BS35 ต้นปีกสวรรค์: ประเภทการ์ดต้นเหตุของการจั่ว (subject.sourceTypes)
    const by = ctx.s.queue[0]?.started ? ctx.s.queue[0] : undefined;
    const srcCard = by ? ctx.s.cards[by.sourceId] : undefined;
    const sourceType = srcCard ? ctx.db.get(srcCard.cardNo).type : undefined;
    // subject = การ์ดต้นเหตุ: trigger ที่มีตัวกรอง subject ต้องมี subject ไม่งั้นถูกข้าม (ผู้เล่นแจ้ง 86.8.7: ต้นปีกสวรรค์ Lv2 ไม่เคยทำงาน)
    for (const fid of [...opp.field]) queueTriggers(ctx, fid, 'oppDrew', batch, sourceType && srcCard ? { sourceType, subject: srcCard.id } : {});
  }
}

/**
 * มือของผู้เล่นเพิ่มขึ้นโดยเอฟเฟกต์ของตัวเอง → Burst "หลังจากมือของคู่แข่งเพิ่มขึ้น" ของอีกฝ่าย
 * เรียกจากที่เดียว: noteHandGains ใน effects.ts (เทียบมือก่อน/หลังทุก step ของเอฟเฟกต์) ห้ามเรียกเพิ่มที่ step เอง (นับซ้ำ)
 */
export function handIncreasedByEffect(ctx: Ctx, player: PlayerId, n = 1): void {
  pendBurst(ctx, opponentOf(player), 'afterOpponentHandIncreased');
  // SD28 เอ็กซอสต์เอนด์: นับจำนวนการ์ดที่เพิ่ม (CountPer handIncrease ของเบิร์ส)
  const p = ctx.s.pendingBursts.find((b) => b.player === opponentOf(player) && b.on === 'afterOpponentHandIncreased');
  if (p) p.count = (p.count ?? 0) + n;
  // 2VS2: จดว่ามือของใครในทีมเพิ่มขึ้น (ผู้เล่นรายงาน 86.8.12: กรีดธันเดอร์นับมือคนที่ 1 ทั้งที่คนที่ 2 จั่ว)
  if (p && ctx.s.players[player].partner) {
    const seat = activeSeat(ctx.s, player);
    if (!(p.handSeats ??= []).includes(seat)) p.handSeats.push(seat);
  }
}

/** จดเงื่อนไข Burst ไว้ ถามเจ้าของเมื่อเอฟเฟกต์ที่กำลังทำงานจบ (ดู flushBursts) */
export function pendBurst(ctx: Ctx, player: PlayerId, on: GameState['pendingBursts'][number]['on'], subjectId?: string, ultimate?: boolean): void {
  const list = ctx.s.pendingBursts;
  const had = list.find((b) => b.player === player && b.on === on);
  // อัลติเมทไม่ใช่สปิริต: จดว่าต้นเหตุเป็นอัลติเมทล้วนหรือไม่ (มีสปิริตร่วมด้วย = เบิร์ส "หลังจากสปิริต..." เปิดได้)
  if (had) {
    if (subjectId) had.subjects = [...(had.subjects ?? (had.subjectId ? [had.subjectId] : [])), subjectId];
    if (ultimate && subjectId && !had.ultimateSubjectId) had.ultimateSubjectId = subjectId;
    // ต้นเหตุเดิมเป็นอัลติเมทล้วน แล้วมีสปิริตตามมา: ใช้สปิริตเป็นต้นเหตุ
    if (!ultimate && had.ultimateOnly) {
      delete had.ultimateOnly;
      if (subjectId) had.subjectId = subjectId;
    }
    return;
  }
  list.push({ player, on, ...(subjectId ? { subjectId, subjects: [subjectId] } : {}), ...(ultimate ? { ultimateOnly: true as const, ...(subjectId ? { ultimateSubjectId: subjectId } : {}) } : {}) });
}

export function setPhase(ctx: Ctx, phase: Phase): void {
  ctx.s.phase = phase;
  emit(ctx, { type: 'phaseChanged', phase });
}

export function endGame(ctx: Ctx, winner: PlayerId, reason: EndReason): void {
  ctx.s.winner = winner;
  ctx.s.endReason = reason;
  ctx.s.battle = null;
  ctx.s.queue = [];
  ctx.s.choice = null;
  emit(ctx, { type: 'gameOver', winner, reason });
}

/**
 * การ์ดออกจากสนามไป Trash หรือมือ: Core บนการ์ดกลับ Reserve ของเจ้าของ
 * Brave ที่รวมร่างอยู่: เจ้าของเลือกให้อยู่บนสนามต่อหรือลง Trash (เข้าคิวเอฟเฟกต์)
 */
/**
 * อิมาจินเบรฟ (กติกา 17): จัดข้อมูลฝั่งขวา/ซ้ายให้ตรงกับ braves ของผู้รวมร่างหลังทุก step
 * (เอฟเฟกต์เดิมหลายจุดย้าย/นำเบรฟออกจากผู้รวมร่างตัวเดียวด้วย braveHostOf · อัญเชิญเบรฟด้วยเอฟเฟกต์ไม่ได้ตั้งฝั่ง)
 * - อิมาจินอยู่ในโซนใดโซนหนึ่ง (สนามในรูปแบบสปิริต / มือ / แทรช …) = ไม่ได้รวมร่าง → นำออกจากผู้รวมร่างทุกตัว
 * - ผู้รวมร่างที่มีอิมาจินใน braves แต่ไม่มีฝั่ง = ใส่ฝั่งที่ว่าง (ขวาก่อน) · ฝั่งที่ผู้รวมร่างไม่อยู่แล้ว = ลบ
 * - อิมาจินเสื่อมสภาพไม่ได้ (ข้อ 5) = ฟื้นสภาพเสมอ
 */
export function normalizeImagine(ctx: Ctx): void {
  const { s, db } = ctx;
  const hostsOf = new Map<string, string[]>();
  for (const p of PLAYERS) {
    for (const id of s.players[p].field) {
      const card = s.cards[id]!;
      if (isImagine(db.get(card.cardNo))) {
        if (card.state !== 'refresh') card.state = 'refresh';
        if (card.imagine) delete card.imagine;
      }
      for (const b of card.braves) {
        if (!isImagine(db.get(s.cards[b]!.cardNo))) continue;
        hostsOf.set(b, [...(hostsOf.get(b) ?? []), id]);
      }
    }
  }
  for (const [b, hosts] of hostsOf) {
    const brave = s.cards[b]!;
    if (s.players.p1.field.includes(b) || s.players.p2.field.includes(b)) {
      for (const h of hosts) removeFrom(s.cards[h]!.braves, b);
      continue;
    }
    const im = brave.imagine ?? {};
    for (const side of ['right', 'left'] as const) if (im[side] && !hosts.includes(im[side]!)) delete im[side];
    for (const h of hosts) {
      if (im.right === h || im.left === h) continue;
      // BS29 ซาจิตโต้ REVIVAL: ผู้รวมร่างที่อยู่ฝั่งหนึ่งของอิมาจินอีกใบแล้ว = ใช้อีกฝั่ง
      const taken = (side: 'right' | 'left') => s.cards[h]!.braves.some((o) => o !== b && s.cards[o]?.imagine?.[side] === h);
      // ฝั่งขวาก่อน · เข้าเงื่อนไขแค่ฝั่งซ้าย (ฟีนิกซ์-แคนนอน REVIVAL: ขวาคอสต์ 5+ / ซ้ายคอสต์ 3+) = ฝั่งซ้าย
      const fits = imagineSidesFor(s, db, b, h);
      const leftOnly = fits.includes('left') && !fits.includes('right');
      if (!im.right && !taken('right') && !(leftOnly && !im.left)) im.right = h;
      else if (!im.left && !taken('left')) im.left = h;
      else removeFrom(s.cards[h]!.braves, b);
    }
    brave.imagine = im;
    if (brave.state !== 'refresh') brave.state = 'refresh';
  }
}

export function leaveField(ctx: Ctx, cardId: string, to: 'trash' | 'hand', opts: { cloneToHand?: boolean; /** ที่ที่ร่างต้นไปจริง (กลับเด็ค = ผ่านมือก่อน) · เบรฟที่ไม่คงอยู่ตามไปที่นี่ */ braveTo?: BraveDest; /** สถานะรอ: ผู้ควบคุมเอฟเฟกต์ที่นำร่างต้นออก (ตอนย้ายจริงคิวว่างแล้ว) */ handGainBy?: PlayerId | null } = {}): 'trash' | 'hand' {
  const card = ctx.s.cards[cardId]!;
  const field = ctx.s.players[card.owner].field;
  card.leftField = (card.leftField ?? 0) + 1;
  // BS35 วิริจิโอรัส: ล็อกฟื้นสภาพตลอดเกม หมดเมื่อออกจากสนาม (กลับมาใหม่ = การ์ดใบใหม่)
  if (ctx.s.refreshLocksGame?.some((l) => l.cardId === cardId)) {
    ctx.s.refreshLocksGame = ctx.s.refreshLocksGame.filter((l) => l.cardId !== cardId);
    if (ctx.s.refreshLocksGame.length === 0) delete ctx.s.refreshLocksGame;
  }
  // 2VS2: การ์ดและคอร์บนการ์ดกลับไปโซนของเจ้าของการ์ด (กติกา 15 ข้อ 2)
  const p = zonesOf(ctx.s, card.owner, seatOfCard(card));
  // Bunshin: สปิริตร่างแยกออกจากสนาม = กลับเป็นการ์ดจริง · จะกลับขึ้นมือ/เข้าเด็ค = ถูกทิ้งแทน (กติกา 14 Bunshin ข้อ 2)
  if (card.realCardNo) {
    card.cardNo = card.realCardNo;
    delete card.realCardNo;
    if (!opts.cloneToHand) to = 'trash';
  }
  const hostState = card.state;
  removeFrom(field, cardId);
  // ออกจากสนามระหว่างการต่อสู้: ถ้าถูกอัญเชิญกลับมา (เช่น ชิคิงามิออฟเดอะเดด) ถือเป็นการ์ดใหม่ ไม่ได้โจมตี/ป้องกันอยู่
  const battle = ctx.s.battle;
  if (battle && !battle.left?.includes(cardId) && (battle.attackerId === cardId || battle.blockers.includes(cardId) || battle.chosenBlockers.includes(cardId))) {
    battle.left = [...(battle.left ?? []), cardId];
  }
  p.reserve.push(...card.cores);
  if (card.seat) for (const c of card.cores) ctx.s.cores[c]!.seat = card.seat;
  card.cores = [];
  card.state = 'refresh';
  card.turnBp = 0;
  delete card.battleBp;
  delete card.battleBpBy;
  delete card.battleBpFrom;
  delete card.battleSymbols;
  delete card.borrowed;
  delete card.battleBpDestroy;
  delete card.battleBpDestroyUlt;
  delete card.battleExhaustUlt;
  delete card.battleStack;
  // BS30 Advent: การ์ดต้นทาง (煌臨元) ไปที่เดียวกับการ์ดนี้ (กฎทางการ: 同じ場所に移動する)
  if (card.advented?.length) {
    const dest: BraveDest = to === 'trash' ? 'trash' : (opts.braveTo ?? to);
    for (const src of card.advented) {
      if (dest === 'trash') p.trashCards.push(src);
      else if (dest === 'deckTop') p.deck.unshift(src);
      else if (dest === 'deckBottom') p.deck.push(src);
      else p.hand.push(src);
    }
    delete card.advented;
  }
  // BS17 ออร์แกนปีกทองคำ: การ์ดใต้เน็กซัสถูกทิ้งเมื่อเน็กซัสออกจากฟิลด์
  if (card.under?.length) {
    p.trashCards.push(...card.under);
    delete card.under;
  }
  card.usedThisTurn = [];
  (to === 'trash' ? p.trashCards : p.hand).push(cardId);
  // กติกา 04 ข้อ 2: ร่างต้นออกจากสนาม (ถูกทำลาย / สูญสลาย / กลับขึ้นมือ / กลับใต้กอง) → เลือกเรื่องเบรฟทันที
  // ไม่คงอยู่ = ไปที่เดียวกับร่างต้น (กฎทางการ: 合体していたスピリットと同じ場所に移動する)
  const braveTo: BraveDest = to === 'trash' ? 'trash' : (opts.braveTo ?? to);
  // แทรกต่อจากเอฟเฟกต์ที่กำลังทำงาน ก่อนเอฟเฟกต์อื่นที่รอคิวอยู่ (เดิมต่อท้ายคิว = เอฟเฟกต์ที่รออยู่ทำงานก่อน ระหว่างนั้นเบรฟไม่อยู่บนสนาม)
  // เบรฟตามร่างต้นขึ้นมือ = ผลของเอฟเฟกต์ที่นำร่างต้นออก (ไม่ใช่เอฟเฟกต์ของเจ้าของเบรฟ) · ไม่ได้ออกเพราะเอฟเฟกต์ = ไม่นับ
  const handGainBy = opts.handGainBy !== undefined ? opts.handGainBy : ctx.s.queue[0]?.started ? ctx.s.queue[0].controller : null;
  separateBraves(ctx, cardId, hostState, braveTo, handGainBy, ctx.s.queue[0]?.started ? 1 : 0);
  return to;
}

/**
 * ร่างต้นออกจากสนาม: เบรฟทุกใบแยกออก → ถามว่าจะคงอยู่ไหม (step braveFate) แทรกที่ตำแหน่ง at ของคิว
 * `fromHost` = ร่างต้นอยู่ในสถานะรอ (คอร์ยังอยู่บนการ์ด): เบรฟวางคอร์จากรีเสิร์ฟหรือคอร์บนร่างต้นได้ (คอร์ชุดนี้จะกลับรีเสิร์ฟอยู่แล้ว)
 */
export function separateBraves(ctx: Ctx, cardId: string, hostState: CardInstance['state'], braveTo: BraveDest, handGainBy: PlayerId | null, at: number, fromHost?: boolean): void {
  const card = ctx.s.cards[cardId]!;
  const braves = card.braves;
  const host = fromHost ? { fromHost: cardId } : {};
  for (const braveId of braves) {
    // อิมาจินเบรฟ (กติกา 17 ข้อ 8): ยังรวมร่างอีกฝั่งอยู่ = ไม่ตามไป · ไม่เหลือผู้รวมร่าง = ตามกติกาเบรฟปกติ แต่โจมตีต่อไม่ได้ (การต่อสู้จบ) และไม่เสื่อมสภาพ
    const im = ctx.s.cards[braveId]?.imagine;
    if (im) {
      if (im.right === cardId) delete im.right;
      if (im.left === cardId) delete im.left;
      if (im.right || im.left) continue;
      delete ctx.s.cards[braveId]!.imagine;
      ctx.s.queue.splice(at++, 0, {
        controller: card.owner,
        sourceId: braveId,
        steps: [{ do: 'braveFate', cardId: braveId, state: 'refresh', to: braveTo, ...host }],
        paidWithSoul: false,
        trashWhenDone: false,
        announce: false,
        handGainBy,
        started: true,
      });
      continue;
    }
    // เบรฟใบสุดท้าย: ถามเรื่องเบรฟครบแล้ว ถ้าอยู่ต่อตั้งแต่ 2 ใบและผู้รวมร่างกำลังโจมตี = เลือกใบที่ต่อสู้ต่อ
    const last = braves.length >= 2 && braveId === braves[braves.length - 1];
    ctx.s.queue.splice(at++, 0, {
      controller: card.owner,
      sourceId: braveId,
      steps: [{ do: 'braveFate', cardId: braveId, state: hostState, continuesAttackOf: cardId, to: braveTo, ...host }, ...(last ? [{ do: 'pickContinuingAttacker' as const, host: cardId }] : [])],
      paidWithSoul: false,
      trashWhenDone: false,
      announce: false,
      handGainBy,
      // ทำทันที ไม่รวมกลุ่มให้ถามลำดับกับเอฟเฟกต์อื่น
      started: true,
    });
  }
  card.braves = [];
}

/**
 * ร่างต้นที่รวมร่างอยู่ในสถานะรอ (ถูกทำลาย / สูญสลาย / กลับขึ้นมือ-เด็ค) แล้วเจ้าของกำลังจะถูกถามให้เลือกคอร์: แยกเบรฟก่อน (ask ใน effects.ts)
 * (กติกา 04 ข้อ 2 "ทันที" · ผู้เล่นรายงาน: Summon Bolt ของคุจาคุเมียวโอ อัญเชิญตัวใหม่ใช้คอร์ของร่างต้นหมด
 * แล้วค่อยถามเรื่องเบรฟ = เบรฟคงอยู่ไม่ได้ · เจ้าของโปรเจกต์เลือก) · ร่างต้นที่มีเอฟเฟกต์ "คงอยู่บนสนาม" จากสถานะรอ = รอแบบเดิม (อาจไม่ได้ออกจากสนาม)
 */
export function splitWaitingBraves(ctx: Ctx, player: PlayerId): boolean {
  const { s } = ctx;
  // ร่างต้นที่เอฟเฟกต์ของตัวเองยังรอคิว ("เมื่อถูกทำลาย: นำสปิริตนี้กลับขึ้นมือ" ฯลฯ) = ยังไม่แยก: ปลายทางอาจเปลี่ยน
  // กฎทางการ: เบรฟเลือกคงอยู่/ตามร่างต้นตอนร่างต้นย้ายจริง หลังเอฟเฟกต์ที่เกิดต่อจบ (Q27523 / Q31071 · Q389 รวมร่างอยู่ระหว่างรอ)
  // → finishWaiting แยกให้ทีหลังด้วยปลายทางจริง (ผู้เล่นรายงาน 86.13.3: ดร็อปล็อปกลับขึ้นมือ แต่แกครักซ์ที่รวมร่างอยู่ถูกส่งลงแทรช
  // เพราะเบรฟอีกใบบนสปิริตตัวอื่นเลือกคงอยู่ → ถามวางคอร์ → แยกเบรฟของทุกร่างที่รอไปก่อน)
  const ownPending = (id: string) => s.queue.some((q) => q.sourceId === id && !q.started);
  const ids = (s.depleting ?? []).filter((id) => {
    const c = s.cards[id];
    return !!c?.waiting && c.owner === player && !c.waiting.detached && c.braves.length > 0 && !c.waiting.braveHold && !ownPending(id);
  });
  if (ids.length === 0) return false;
  for (const id of [...ids].reverse()) {
    const c = s.cards[id]!;
    separateBraves(ctx, id, c.state, c.waiting!.to ?? 'trash', c.waiting!.gainBy ?? null, 0, true);
  }
  return true;
}

export function sendToTrash(ctx: Ctx, cardId: string): void {
  const after = battleGoneEffects(ctx, cardId);
  leaveField(ctx, cardId, 'trash');
  after();
}

/** ผลต่อการต่อสู้เมื่อตัวที่ต่อสู้อยู่ออกจากสนาม (ตรวจก่อนนำออก · ทำหลังนำออก) */
function battleGoneEffects(ctx: Ctx, cardId: string): () => void {
  const battle = ctx.s.battle;
  const gone = !!battle?.lifeOnBattlerGone && battle.blockers.includes(cardId) && ctx.s.players[ctx.s.cards[cardId]!.owner].field.includes(cardId);
  // BS10 บลานโบอา: ตัวที่ต่อสู้กับสปิริตนี้ถูกทำลาย/สูญสลาย → สปิริตนี้ฟื้นสภาพ
  const fighting = battle && ctx.s.players[ctx.s.cards[cardId]!.owner].field.includes(cardId) && (battle.attackerId === cardId || battle.blockers.includes(cardId));
  const refresh = fighting
    ? (battle!.refreshOnGone ?? []).filter((id) => id !== cardId && ctx.s.cards[id] && ctx.s.cards[id]!.owner !== ctx.s.cards[cardId]!.owner && ctx.s.players[ctx.s.cards[id]!.owner].field.includes(id))
    : [];
  return () => {
  for (const id of refresh) {
    if (ctx.s.cards[id]!.state !== 'exhausted' || noRefreshSource(ctx.s, ctx.db, id, true)) continue;
    ctx.s.cards[id]!.state = 'refresh';
    emit(ctx, { type: 'cardRefreshed', cardId: id });
  }
  // "เมื่อสปิริตของคู่แข่งที่ต่อสู้อยู่ถูกทำลาย/สูญสลาย" (ดุ๊คคิงเทารอส)
  if (gone && battle?.lifeOnBattlerGone && !ctx.s.winner) {
    const owner = ctx.s.cards[cardId]!.owner;
    const { amount, to } = battle.lifeOnBattlerGone;
    // BS35 ลามินิเฟนเซอร์: ถามผู้โจมตีว่าจะนำโซลคอร์ลงแทรชเพื่อส่งคอร์ไลฟ์ไหม (เอฟเฟกต์ของผู้โจมตีเข้าคิว)
    if (battle.lifeOnBattlerGone.soulCost) {
      const atk = battle.attackerId;
      enqueue(ctx, {
        controller: opponentOf(owner),
        sourceId: atk,
        steps: [{ do: 'chooseOne', if: { soulOnSelf: true }, options: [{ label: `นำ (โซลคอร์) ของสปิริตนี้ลงแทรช: ส่งคอร์ไลฟ์คู่แข่ง ${amount} เม็ดลงรีเสิร์ฟ`, steps: [{ do: 'soulToTrash' }, { do: 'opponentLifeToReserve', count: amount }] }, { label: 'ไม่ใช้', steps: [] }] }],
        paidWithSoul: false,
        trashWhenDone: false,
      });
      return;
    }
    // "ต่อจำนวนตัวที่ถูกทำลาย 1 ตัว ส่งคอร์ไลฟ์ 1 เม็ด" (เบิร์นนิ่ง-โซลดราก้อน): ถูกทำลายพร้อมกันหลายตัว = ไลฟ์ลดครั้งเดียวรวมกัน
    // (รีแอคทีฟแบริเออร์ 1 ใบ = ลดเพียง 1 ทั้งก้อน ไม่ถามแยกทีละตัว · ผู้เล่นรายงาน 86.16.4)
    const pending = ctx.s.queue.find((q) => q.battlerGoneLife && !q.started && q.sourceId === battle.attackerId);
    const life = pending?.steps[0];
    if (life?.do === 'opponentLifeToReserve') {
      life.count += amount;
      return;
    }
    if (guardedLifeLoss(ctx, owner, amount, opponentOf(owner), to === 'trash' ? 'trash' : 'reserve', battle.attackerId, true)) return;
    if (!loseLife(ctx, owner, amount, opponentOf(owner), to)) queueLifeLostTriggers(ctx, owner, amount, battle.attackerId); // เอฟเฟกต์ ไม่ใช่การโจมตี (Q189)
  }
  };
}

/**
 * SD34 อเมทิสต์-ดราก้อน (Q16808): เอฟเฟกต์ [รวมร่าง] ของเบรฟที่รวมร่างกับสปิริตที่กำลังโจมตี (เอฟเฟกต์ที่ทำงานอยู่ = หัวคิว · grantedHost)
 * ทำลาย/ทำให้สปิริตคู่แข่งสูญสลาย → ส่งคอร์ไลฟ์คู่แข่ง 1 เม็ดลงรีเสิร์ฟ (ครั้งละ 1 ต่อการ์ดที่ถูกทำลาย)
 */
export function braveKillLife(ctx: Ctx, victimId: string): void {
  const { s, db } = ctx;
  const item = s.queue[0]?.started ? s.queue[0] : undefined;
  const hostId = item?.grantedHost;
  if (!hostId || !s.battle || s.battle.attackerId !== hostId) return;
  const host = s.cards[hostId];
  const victim = s.cards[victimId];
  if (!host || !victim || victim.owner === host.owner || !host.braves.includes(item.sourceId)) return;
  if (!s.players[host.owner].field.includes(hostId)) return;
  const src = staticSources(s, db, [host.owner], 'braveKillLife').find((x) => x.cardId === hostId);
  if (!src) return;
  emitStatic(ctx, src);
  if (guardedLifeLoss(ctx, victim.owner, 1, host.owner, 'reserve', hostId)) return;
  loseLife(ctx, victim.owner, 1, host.owner, 'reserve', false, { bySource: hostId });
}

/** by = ผู้เล่นที่ทำลาย (การต่อสู้ / เอฟเฟกต์) ใช้ตรวจ Burst "ถูกทำลายโดยคู่แข่ง" */
export function destroy(ctx: Ctx, cardId: string, by?: PlayerId, bySource?: string): void {
  const owner = ctx.s.cards[cardId]!.owner;
  const cost = fieldCost(ctx.s, ctx.db, cardId);
  // เบิร์ส "หลังจากสปิริต(/อัลติเมท)ของเราถูกทำลายโดยคู่แข่ง": เฉพาะสปิริต/อัลติเมท (รวมเบรฟที่อยู่เป็นสปิริตเอง) ไม่ใช่เน็กซัส
  // ตรวจก่อนลงแทรช (ร่างแยก Bunshin ถูกคืนเป็นการ์ดจริงตอนออกจากสนาม)
  const spirit = isSpiritLike(ctx.db.get(ctx.s.cards[cardId]!.cardNo));
  // BS14 คิงรู: สปิริต BP ไม่เกิน N ถูกทำลาย = ห้ามเบิร์สนั้น · เฟลมบรีซ: ในเอฟเฟกต์นี้ห้ามเบิร์สนั้น (เอฟเฟกต์ที่กำลังทำงาน = หัวคิว)
  const bpBan = spirit && by && by !== owner ? destroyBurstBanSource(ctx.s, ctx.db, currentBp(ctx.s, ctx.db, cardId)) : null;
  const effectBan = !!ctx.s.queue[0]?.started && !!ctx.s.queue[0]?.noDestroyBurst && ctx.s.queue[0]?.controller === by;
  // BS16 ไก-อสุรา: ในการต่อสู้นี้ คอร์บนสปิริตคู่แข่งที่ถูกทำลายไปวอยด์ (โซลคอร์ไม่ไปวอยด์: กติกา 07 ข้อ 4)
  const b = ctx.s.battle;
  if (by && by !== owner && b && (b.destroyedCoresVoid === by || (b.destroyedCoresVoidBlade === by && b.consecutiveBlade && bySource === b.attackerId))) {
    const card = ctx.s.cards[cardId]!;
    const gone = card.cores.filter((c) => !ctx.s.cores[c]!.isSoul);
    card.cores = card.cores.filter((c) => ctx.s.cores[c]!.isSoul);
    for (const c of gone) delete ctx.s.cores[c];
    if (gone.length > 0) emit(ctx, { type: 'coresRemoved', cardId, count: gone.length, to: 'void' });
  }
  // SJ13 เดธ-ซิสเซอร์: คอร์บนสปิริตคู่แข่งที่ถูกทำลายจากการเทียบ BP ไปแทรชของเจ้าของ
  if (by && by !== owner && b?.coresToTrashBy === by && b.bpDestroying) {
    const card = ctx.s.cards[cardId]!;
    const moved = card.cores.splice(0);
    ownerZones(ctx.s, cardId).trashCores.push(...moved);
    if (moved.length > 0) emit(ctx, { type: 'coresToTrash', cardId, count: moved.length });
  }
  // ถูกทำลาย = รอ (待機状態) ลงแทรชหลังเอฟเฟกต์ที่เกี่ยวข้องจบ (กฎทางการ Ver.7.0 / Ver.11)
  depleteToTrash(ctx, cardId);
  // BS20 ดิเอนด์ ดราโกนิส: จำว่ารอเพราะถูกทำลาย (คอร์ไปวางบนตัวนั้นตอนลงแทรชจริง)
  if (ctx.s.cards[cardId]?.waiting && !ctx.s.cards[cardId]!.waiting!.to) ctx.s.cards[cardId]!.waiting!.destroyed = true;
  // BS12 มิสึรุกิ: ถูกทำลายโดยเอฟเฟกต์ของเบิร์สที่นับอยู่
  const bk = ctx.s.burstKills;
  if (bk && spirit && bySource === bk.burstId && owner !== bk.controller) bk.count++;
  // BS30 เอ็กซ์ซี้ด ฟอร์มูล่า: สปิริต/อัลติเมทของคู่แข่งที่ฝ่ายโจมตีทำลายในการต่อสู้นี้ ("โดยเรา" = เอฟเฟกต์ใดก็ได้ของเรา + เทียบ BP)
  if (spirit && b && by && by !== owner && ctx.s.cards[b.attackerId]?.owner === by) b.attackerKills = (b.attackerKills ?? 0) + 1;
  if (spirit) braveKillLife(ctx, cardId);
  // SD25 ซาจิตโต้: ตัวที่ระบุถูกทำลายโดยเรา (ถูกทำลายด้วยเอฟเฟกต์ของเจ้าของเอง / สูญสลาย = ไม่นับ · Q19711)
  const hitLife = b?.lifeOnTarget?.cardId === cardId && by && by !== owner ? b.lifeOnTarget : undefined;
  if (hitLife) delete b!.lifeOnTarget;
  emit(ctx, { type: 'destroyed', cardId, cost, ...(bySource ? { bySource } : {}) });
  if (bpBan) emitStatic(ctx, bpBan);
  // ต้นเหตุ = สปิริตที่ถูกทำลาย (วินด์เซอร์เคิล / คอสตูมเชนจ์: นำการ์ดที่ถูกทำลายขึ้นมือ)
  if (by && by !== owner && spirit && !bpBan && !effectBan) pendBurst(ctx, owner, 'afterAllyDestroyedByOpponent', cardId, ctx.db.get(ctx.s.cards[cardId]!.cardNo).type === 'ultimate');
  if (hitLife && !ctx.s.winner && !guardedLifeLoss(ctx, owner, hitLife.amount, opponentOf(owner), 'reserve', hitLife.by)) {
    if (!loseLife(ctx, owner, hitLife.amount, opponentOf(owner), 'reserve', false, { bySource: hitLife.by })) queueLifeLostTriggers(ctx, owner, hitLife.amount, hitLife.by);
  }
}

/** ไลฟ์ไปรีเสิร์ฟของเจ้าของ; คืน true ถ้าไลฟ์หมดแล้วจบเกม */
export function loseLife(ctx: Ctx, player: PlayerId, amount: number, winner: PlayerId, to: 'reserve' | 'trash' | 'void' = 'reserve', attack = false, opts: { selfOnly?: boolean; /** BS26 ควีนไนท์แมร์ */ noBurst?: boolean; /** การ์ดต้นเหตุ (เอฟเฟกต์ ไม่ใช่การโจมตี) */ bySource?: string } = {}): boolean {
  // ผู้ที่ไลฟ์เป็น 0 แพ้เสมอ: เอฟเฟกต์ที่ "คู่แข่ง" ถูกเปลี่ยนเป็น "เรา" (BS26 อิลลูชันมิเรอร์) ส่งผู้ชนะ = ผู้ควบคุมเอฟเฟกต์ = ผู้เสียไลฟ์เอง
  // (Forum 2026-12-22: ลีฟ-ซีดรา U Trigger ฮิตโดนมิเรอร์ ไลฟ์เจ้าของอัลติเมทหมด แต่เจ้าของอัลติเมทชนะ)
  if (winner === player) winner = opponentOf(player);
  // SD20 โลการ์ด: เอฟเฟกต์ของอัลติเมทคู่แข่งทำให้ไลฟ์ลดรวมได้ไม่เกิน 1 ต่อเทิร์น
  const src = opts.bySource ? ctx.s.cards[opts.bySource] : undefined;
  const ultCap =
    src && !attack && src.owner !== player && ctx.db.get(src.cardNo).type === 'ultimate' ? ultEffectLifeCapSource(ctx.s, ctx.db, player) : null;
  let ultRec: { player: PlayerId; turn: number; used: number } | undefined;
  if (ultCap) {
    ultRec = (ctx.s.ultEffectLifeLost ?? []).find((l) => l.player === player && l.turn === ctx.s.turn);
    if (!ultRec) {
      ultRec = { player, turn: ctx.s.turn, used: 0 };
      ctx.s.ultEffectLifeLost = [...(ctx.s.ultEffectLifeLost ?? []).filter((l) => l.turn === ctx.s.turn), ultRec];
    }
    const left = Math.max(0, 1 - ultRec.used);
    if (amount > left) emitStatic(ctx, ultCap);
    amount = Math.min(amount, left);
    ultRec.used += amount;
  }
  // BS22 ซิลลิมาไนต์: ไลฟ์ลดจากเอฟเฟกต์ของสปิริตที่มีเจ็มตั้งแต่ 2 เม็ดก็ได้ไม่เกิน 1 (Q4377)
  if (src && !attack && opts.bySource && amount > 1) {
    const cap = effectLifeCapSource(ctx.s, ctx.db, player, opts.bySource);
    if (cap) {
      emitStatic(ctx, cap);
      amount = 1;
    }
  }
  // BS24 ซิลลิมาไนต์: เอฟเฟกต์ของสปิริตคู่แข่งที่มีเจ็ม N เม็ด ทำให้ไลฟ์ลดไม่ได้
  if (src && !attack && opts.bySource) {
    const sh = symbolLifeShieldSource(ctx.s, ctx.db, player, opts.bySource);
    if (sh) {
      emitStatic(ctx, sh);
      amount = 0;
    }
  }
  // กำแพงผลึกขาว: ทั้งเทิร์นไลฟ์เสียรวมไม่เกิน 1 (ทุกความเสียหาย ทั้งโจมตีและเอฟเฟกต์ · ไม่นับการจ่ายไลฟ์ของเราเอง)
  const cap = opts.selfOnly ? undefined : (ctx.s.lifeCapOne ?? []).find((l) => l.player === player && l.turn === ctx.s.turn);
  if (cap) amount = Math.min(amount, Math.max(0, 1 - (cap.used ?? 0)));
  // BS27 ดรีมแบริเออร์: ในเทิร์นนี้ไลฟ์ของเราไม่ลดลง (ทุกกรณี · ไม่นับการจ่ายไลฟ์ของเราเอง)
  if (!opts.selfOnly && (ctx.s.lifeShields ?? []).some((l) => l.all && l.player === player && l.turn === ctx.s.turn)) amount = 0;
  // BS29 เดลต้าแบริเออร์: ไลฟ์ไม่กลายเป็น 0 จากเอฟเฟกต์ของคู่แข่ง / การโจมตีของคอสต์ตั้งแต่ N
  if (!opts.selfOnly && winner !== player && amount > 0) {
    const atk = attack && ctx.s.battle ? ctx.s.battle.attackerId : undefined;
    const floor = (ctx.s.lifeFloors ?? []).find((l) => l.player === player && l.turn === ctx.s.turn && (!attack || (!!atk && !!ctx.s.cards[atk] && fieldCost(ctx.s, ctx.db, atk) >= l.attackMinCost)));
    if (floor) amount = Math.min(amount, Math.max(0, ctx.s.players[player].life.length - 1));
  }
  if (amount <= 0) {
    ctx.lastLifeLost = { player, amount: 0 };
    return false;
  }
  const lostNow = (n: number) => {
    if (cap) cap.used = (cap.used ?? 0) + n;
    ctx.lastLifeLost = { player, amount: n };
  };
  // BS35 No.7 เกาะกู๊ดลัค: คอร์ไลฟ์ที่จะไปรีเสิร์ฟ ไปวอยด์แทน (โซลคอร์ไปวอยด์ไม่ได้ = รีเสิร์ฟตามเดิม ด้านล่าง)
  if (to === 'reserve') {
    const lv = oppLifeVoidSource(ctx.s, ctx.db, player, opts.bySource ?? ctx.s.battle?.attackerId);
    if (lv) {
      emitStatic(ctx, lv);
      to = 'void';
    }
  }
  // 2VS2: ไลฟ์ของคู่แข่งลดพร้อมกันทั้งสองคน · ทีมแพ้เมื่อไลฟ์เป็น 0 ทั้งคู่ (กติกา 15 ข้อ 4, 7) · selfOnly = เฉพาะที่นั่งที่ทำอยู่ (จ่ายไลฟ์ของเราเอง)
  if (ctx.s.players[player].partner) {
    const zones = opts.selfOnly ? [ctx.s.players[player]] : allZones(ctx.s, player);
    let lost = 0;
    for (const z of zones) {
      const k = Math.min(amount, z.life.length);
      const gone = z.life.splice(z.life.length - k, k);
      if (to === 'void') for (const c of gone) delete ctx.s.cores[c];
      else (to === 'trash' ? z.trashCores : z.reserve).push(...gone);
      lost = Math.max(lost, k);
    }
    lostNow(lost);
    emit(ctx, { type: 'lifeLost', player, amount: lost, ...(attack ? { attack: true } : {}) });
    if (lost > 0 && !(ctx.s.lifeDamagedThisTurn ?? []).includes(player)) ctx.s.lifeDamagedThisTurn = [...(ctx.s.lifeDamagedThisTurn ?? []), player];
    if (lost > 0 && !opts.noBurst) pendBurst(ctx, player, 'afterLifeLost');
    if (allZones(ctx.s, player).some((z) => z.life.length > 0)) return false;
    return lifeZeroLose(ctx, player, winner);
  }
  const p = ctx.s.players[player];
  const n = Math.min(amount, p.life.length);
  const gone = p.life.splice(p.life.length - n, n);
  // BS14 ควีน เมดูค: คอร์ไลฟ์ไปวอยด์ · โซลคอร์ (ระหว่าง Seal) ไปวอยด์ไม่ได้ = ไปรีเสิร์ฟแทน (กติกา 16 ข้อ 4 · กติกา 07 ข้อ 4)
  if (to === 'void')
    for (const c of gone) {
      if (ctx.s.cores[c]?.isSoul) p.reserve.push(c);
      else delete ctx.s.cores[c];
    }
  else (to === 'trash' ? p.trashCores : p.reserve).push(...gone);
  // กติกา 16 ข้อ 3: ระหว่าง Seal ไลฟ์ลดแล้วโซลคอร์ยังอยู่ (เอาคอร์ปกติออกก่อน) = ให้เจ้าของไลฟ์เลือกเอาโซลคอร์ออกแทนได้ (ถามใน runQueue)
  // ไปวอยด์ = คอร์ปกติหายไปแล้ว สลับคืนไม่ได้ (ไม่ถาม)
  if (to !== 'void' && ctx.s.sealBy?.[player] && p.life.some((c) => ctx.s.cores[c]?.isSoul)) {
    const normal = [...gone].reverse().find((c) => !ctx.s.cores[c]?.isSoul);
    if (normal) ctx.s.unsealOffer = [...(ctx.s.unsealOffer ?? []), { player, coreId: normal, to }];
  }
  lostNow(n);
  emit(ctx, { type: 'lifeLost', player, amount: n, ...(attack ? { attack: true } : {}) });
  if (n > 0 && !(ctx.s.lifeDamagedThisTurn ?? []).includes(player)) ctx.s.lifeDamagedThisTurn = [...(ctx.s.lifeDamagedThisTurn ?? []), player];
  if (n > 0 && !opts.noBurst) pendBurst(ctx, player, 'afterLifeLost');
  if (p.life.length > 0) return false;
  return lifeZeroLose(ctx, player, winner);
}

/** ไลฟ์ (ทั้งทีม) เป็น 0: แพ้ เว้นแต่มี "ไลฟ์ 0 แล้วไม่แพ้" (BS13 เอล-ราฟิล) · คืน true ถ้าจบเกม */
export function lifeZeroLose(ctx: Ctx, player: PlayerId, winner: PlayerId): boolean {
  if (winner === player) winner = opponentOf(player);
  const keep = noLoseSource(ctx.s, ctx.db, player);
  if (keep) {
    emitStatic(ctx, keep);
    return false;
  }
  endGame(ctx, winner, 'lifeZero');
  return true;
}

/** จบ action: ผู้เล่นที่ไลฟ์ 0 อยู่แต่ไม่มี "ไลฟ์ 0 แล้วไม่แพ้" แล้ว (เอล-ราฟิลออกจากสนาม / เงื่อนไขหาย) = แพ้ */
export function checkLifeZero(ctx: Ctx): void {
  for (const p of PLAYERS) {
    if (ctx.s.winner) return;
    if (allZones(ctx.s, p).every((z) => z.life.length === 0) && !noLoseSource(ctx.s, ctx.db, p)) endGame(ctx, opponentOf(p), 'lifeZero');
  }
}

/** สูญสลาย: Spirit/Ultimate/Brave ที่ Core ต่ำกว่าเลเวลต่ำสุด; คืน id ที่สูญสลาย */
/**
 * BSC04 ไดอาน่า-เฟลอร์ X: "คู่แข่งจะให้เบรฟอยู่ในรูปแบบสปิริตไม่ได้" → เบรฟของคู่แข่งที่ยืนเดี่ยวเป็นสปิริตอยู่ (รวมตัวที่อยู่ก่อน) ลงแทรช
 * ไม่ใช่การถูกทำลาย/สูญสลาย (trigger "เมื่อถูกทำลาย" ไม่ทำงาน)
 */
export function trashBannedBraves(ctx: Ctx): void {
  for (const player of PLAYERS) {
    const field = ctx.s.players[player].field;
    if (!field.some((id) => ctx.db.get(ctx.s.cards[id]!.cardNo).type === 'brave')) continue;
    const ban = braveSpiritBanSource(ctx.s, ctx.db, player);
    if (!ban) continue;
    for (const cardId of [...field]) {
      if (ctx.db.get(ctx.s.cards[cardId]!.cardNo).type !== 'brave') continue;
      emitStatic(ctx, ban);
      sendToTrash(ctx, cardId);
      emit(ctx, { type: 'depleted', cardId, braveBan: true });
    }
  }
}

/** การ์ดสองใบสลับ cardNo กัน (Advent / สลับจากมือ): ฟอยติดไปกับการ์ดจริง */
export function swapFoil(a: CardInstance, b: CardInstance): void {
  const [fa, fb] = [a.foil, b.foil];
  if (fb) a.foil = fb;
  else delete a.foil;
  if (fa) b.foil = fa;
  else delete b.foil;
}

export function checkDepletion(ctx: Ctx): string[] {
  trashBannedBraves(ctx);
  const depleted: string[] = [];
  for (const player of PLAYERS) {
    for (const cardId of [...ctx.s.players[player].field]) {
      // BS26 เนินโซลูจ: รอเจ้าของเลือกอยู่
      if (ctx.s.depletionHold?.includes(cardId)) continue;
      const card = ctx.s.cards[cardId]!;
      const def = ctx.db.get(card.cardNo);
      // คอร์ไม่ถึงเลเวลต่ำสุด (รวม "Lv คอสต์ +N" จากเอฟเฟกต์ เช่นราโชว) = สูญสลาย ทั้งสปิริตและเน็กซัส
      const counts = isSpiritLike(def) || (def.type === 'nexus' && def.levels.length > 0);
      // แพนเจีย: เน็กซัสที่ถือว่าเป็นสปิริตอยู่แล้วคอร์หมด = สูญสลายในฐานะสปิริต (Q&A ทางการ Q5973)
      if (
        def.type === 'nexus' &&
        card.cores.length === 0 &&
        ctx.start?.players[player].field.includes(cardId) &&
        nexusSpiritOf(ctx.start, ctx.db, cardId) &&
        nexusSpiritOf(ctx.s, ctx.db, cardId, true)
      ) {
        depleteToTrash(ctx, cardId, 1);
        emit(ctx, { type: 'depleted', cardId });
        depleted.push(cardId);
        const batch = newBatch(ctx);
        for (const id of [...ctx.s.players[opponentOf(player)].field]) {
          queueTriggers(ctx, id, 'oppDepleted', batch, { subject: cardId, underCount: 0 });
          queueTriggers(ctx, id, 'oppSelfDepleted', batch, { subject: cardId, underCount: 0 });
        }
        continue;
      }
      // BSC03 กิ-กาชา: คอสต์ Lv1 เป็น 0 = ไม่สูญสลาย
      if (counts && (levelOf(def, card.cores.length) === 0 || cardLevel(ctx.s, ctx.db, cardId) === 0) && !lv1CostZeroSource(ctx.s, ctx.db, cardId)) {
        // สูญสลายเพราะ "Lv คอสต์ +N" (คอร์ถึง Lv1 ตามที่พิมพ์ แต่ไม่ถึงเมื่อรวม +N) → เรืองแสงการ์ดต้นเหตุก่อน
        if (levelOf(def, card.cores.length) > 0) emitStatic(ctx, levelBoostSources(ctx.s, ctx.db, cardId));
        const underCount = card.under?.length ?? 0;
        depleteToTrash(ctx, cardId);
        emit(ctx, { type: 'depleted', cardId });
        depleted.push(cardId);
        // BS27 เบรฟแคปริคอร์น / จูเดคก้า: "เมื่อสปิริต/อัลติเมทของคู่แข่งสูญสลาย" (สูญสลายเอง เช่น จ่ายคอร์ / Lv คอสต์ +N)
        if (isSpiritLike(def)) {
          const batch = newBatch(ctx);
          for (const id of [...ctx.s.players[opponentOf(player)].field]) {
            queueTriggers(ctx, id, 'oppDepleted', batch, { subject: cardId, underCount });
            queueTriggers(ctx, id, 'oppSelfDepleted', batch, { subject: cardId, underCount });
          }
        }
      } else if (counts && ctx.start?.players[player].field.includes(cardId)) {
        // "Lv คอสต์ +N" เพิ่งมีผลกับการ์ดที่อยู่บนสนามอยู่แล้วใน action นี้ จนเลเวลตก (อาเมะลงสนาม / ได้โซลคอร์)
        const was = summonLevelCostBoost(ctx.start, ctx.db, cardId);
        const now = summonLevelCostBoost(ctx.s, ctx.db, cardId);
        const n = card.cores.length;
        if (now > was && levelOf(def, n - now) < levelOf(def, n - was)) emitStatic(ctx, levelBoostSources(ctx.s, ctx.db, cardId));
      }
    }
  }
  return depleted;
}

/**
 * สูญสลาย / ถูกทำลาย: ออกจากสนามทันที แต่ "รอ" (待機状態) ยังไม่อยู่ในแทรช → ลงแทรชเมื่อเอฟเฟกต์ที่ทำงานอยู่ (และที่เกิดต่อจากมัน) จบ (flushDepleting)
 * กฎทางการ (rule/revised.html Ver.7.0 / Ver.11): 「同時に発揮する効果とそれによる派生効果をすべて解決してから、カードをトラッシュに置く」 + Q&A 消滅に関して Q5
 * ระหว่างรอ: เอฟเฟกต์ที่อ้างการ์ดใบนั้นเจาะจง (ตัวเอง / การ์ดที่ถูกทำลาย) ยังหยิบได้ (`inMyTrash` ใน effects.ts) · การเลือกจากแทรชทั่วไปไม่เห็น
 * นอกเอฟเฟกต์ (ย้ายคอร์เอง) = ลงแทรชทันที
 */
export function depleteToTrash(ctx: Ctx, cardId: string, level?: number): void {
  const { s } = ctx;
  const card = s.cards[cardId]!;
  const field = s.players[card.owner].field;
  if (!field.includes(cardId)) return sendToTrash(ctx, cardId);
  // Lv ก่อนรอ: สูญสลาย = Lv ก่อนคอร์หาย (ผู้เรียกส่งมา / สถานะก่อน action) · ถูกทำลาย = Lv ตอนนี้
  const lv = level ?? (levelOf(ctx.db.get(card.cardNo), card.cores.length) > 0 ? cardLevel(s, ctx.db, cardId) : ctx.start?.players[card.owner].field.includes(cardId) ? cardLevel(ctx.start, ctx.db, cardId) : 1);
  const after = battleGoneEffects(ctx, cardId);
  beginWaiting(ctx, cardId, { level: Math.max(1, lv), behind: queueBehind(ctx, cardId) });
  after();
}

/** จำนวนเอฟเฟกต์ที่รออยู่หลังเอฟเฟกต์ที่กำลังทำงาน (ไม่เกี่ยวกับการรอที่เพิ่งเกิด) */
export function queueBehind(ctx: Ctx, cardId: string): number {
  const q = ctx.s.queue;
  for (const x of q) forgetApart(x, cardId);
  // นับจากเอฟเฟกต์ที่กำลังทำงาน (อาจมีคำถาม "คงอยู่บนฟิลด์" แทรกอยู่ข้างหน้า) ·
  // ไม่มีเอฟเฟกต์ทำงานอยู่ (ถูกทำลายจากการเทียบ BP พร้อมกันทั้งสองฝ่าย) = ทุกอย่างในคิวเกิดพร้อมกัน → รอจนจบทั้งหมด
  // (Forum 1587274147816538246: โซเนีย-เอ-วาสป์ลงแทรชก่อนเอฟเฟกต์ของตัวเองทำงาน เลยไม่กลับขึ้นมือ)
  const at = q.findIndex((x) => x.started);
  if (at < 0) return 0;
  // จำว่าเอฟเฟกต์ไหน "ไม่เกี่ยว" กับการ์ดที่รอใบนี้ (flushDueWaiting) · นับแค่จำนวนไม่พอ: ผู้เล่นเลือกให้อันที่รออยู่ก่อนทำก่อนได้
  // (Forum 1587361769536618568: โซเนีย-เอ-วาสป์สูญสลาย แล้วเอฟเฟกต์ถอดคอร์อีกอันทำก่อน = ลงแทรชก่อนเอฟเฟกต์ของตัวเอง)
  for (const x of q.slice(at + 1)) x.apart = [...(x.apart ?? []), cardId];
  return q.length - 1 - at;
}

function forgetApart(x: GameState['queue'][number], cardId: string): void {
  if (!x.apart?.includes(cardId)) return;
  x.apart = x.apart.filter((id) => id !== cardId);
  if (x.apart.length === 0) delete x.apart;
}

/** การ์ดที่รอซึ่งเอฟเฟกต์ต้นเหตุ + trigger ที่เกิดจากมันจบแล้ว: ย้ายจริง · คืน true ถ้ามีการ์ดย้าย */
export function flushDueWaiting(ctx: Ctx): boolean {
  const held = ctx.s.depleting;
  if (!held || held.length === 0) return false;
  // เหลือแต่เอฟเฟกต์ที่ไม่เกี่ยวกับการ์ดใบนี้ = ย้ายได้
  const due = held.filter((id) => ctx.s.queue.every((q) => q.apart?.includes(id)));
  for (const id of due) finishWaiting(ctx, id);
  return due.length > 0;
}

/** เข้าสถานะรอ: ออกจาก field (เอฟเฟกต์ใหม่เล็งไม่ได้ · ถ้าต่อสู้อยู่ = ออกจากการต่อสู้) แต่คอร์/เบรฟยังอยู่บนการ์ด จนกว่า finishWaiting */
export function beginWaiting(ctx: Ctx, cardId: string, waiting: NonNullable<CardInstance['waiting']>): void {
  const { s } = ctx;
  const card = s.cards[cardId]!;
  removeFrom(s.players[card.owner].field, cardId);
  const battle = s.battle;
  if (battle && !battle.left?.includes(cardId) && (battle.attackerId === cardId || battle.blockers.includes(cardId) || battle.chosenBlockers.includes(cardId))) {
    battle.left = [...(battle.left ?? []), cardId];
  }
  // ร่างต้นที่ "คงอยู่บนสนาม" จากสถานะรอได้ด้วยเอฟเฟกต์ของตัวเอง (ซอน-ซาร์ก / โรเซตต์ ฯลฯ): ยังไม่แยกเบรฟ (คงอยู่ = ไม่ได้ออกจากสนาม)
  const braveHold = card.braves.length > 0 && JSON.stringify(ctx.db.get(card.cardNo).abilities).includes('staySelfFromWaiting');
  card.waiting = { ...waiting, ...(braveHold ? { braveHold: true as const } : {}) };
  s.depleting = [...(s.depleting ?? []), cardId];
}

/** การ์ดที่รอ: ลงแทรชจริง (คอร์ไปรีเสิร์ฟ, เบรฟเลือกคงอยู่/ตาม · งานของ leaveField) */
export function finishWaiting(ctx: Ctx, cardId: string): void {
  const { s } = ctx;
  const card = s.cards[cardId];
  if (!card || !s.depleting?.includes(cardId)) return;
  s.depleting = s.depleting.filter((x) => x !== cardId);
  if (s.depleting.length === 0) s.depleting = undefined;
  for (const x of s.queue) forgetApart(x, cardId);
  if (!card.waiting || card.waiting.detached) {
    // เบรฟที่รวมร่างอยู่ถูกทำลาย: ไม่ได้อยู่บนสนามในรูปแบบสปิริต
    delete card.waiting;
    ownerZones(s, cardId).trashCards.push(cardId);
    return;
  }
  const w = card.waiting;
  delete card.waiting;
  s.players[card.owner].field.push(cardId);
  if (!w.to) {
    // BS20 ดิเอนด์ ดราโกนิส: คอร์ของสปิริตของเราที่ถูกทำลาย วางบนตัวนั้นแทนรีเสิร์ฟ (ตัวนั้นเองถูกทำลาย = ไปรีเสิร์ฟตามปกติ)
    if (w.destroyed && card.cores.length > 0 && isSpiritLike(ctx.db.get(card.cardNo))) {
      const keeper = staticSources(s, ctx.db, [card.owner], 'destroyedCoresToSelf').find((x) => x.cardId !== cardId && s.players[card.owner].field.includes(x.cardId));
      if (keeper) {
        const moved = card.cores.length;
        s.cards[keeper.cardId]!.cores.push(...card.cores);
        card.cores = [];
        emitStatic(ctx, keeper);
        emit(ctx, { type: 'coresMoved', player: card.owner, count: moved });
      }
    }
    leaveField(ctx, cardId, 'trash');
    return;
  }
  // กลับขึ้นมือ/เด็ค (ผ่านมือก่อน เหมือน returnCard เดิม) · มือเพิ่ม = ผลของเอฟเฟกต์ที่นำกลับ
  const before = w.gainBy ? handSnap(s) : null;
  leaveField(ctx, cardId, 'hand', { braveTo: w.to, handGainBy: w.gainBy ?? null });
  if (w.to !== 'hand') {
    const z = ownerZones(s, cardId);
    removeFrom(z.hand, cardId);
    if (w.to === 'deckTop') z.deck.unshift(cardId);
    else z.deck.push(cardId);
  }
  if (before && w.gainBy) noteHandGains(ctx, before, w.gainBy, w.gainSrc);
}

/** การ์ดที่รอ (state.depleting) ลงแทรชของเจ้าของ · คืน true ถ้ามีการ์ดย้าย */
export function flushDepleting(ctx: Ctx): boolean {
  const held = ctx.s.depleting;
  if (!held || held.length === 0) return false;
  for (const id of [...held]) finishWaiting(ctx, id);
  return true;
}

/** Core ที่ใช้จ่าย/วางได้ ต้องเป็นของเรา และอยู่ใน Reserve หรือบนการ์ดในสนามเรา (ห้ามใช้จาก Trash) */
export function assertUsableCore(ctx: Ctx, player: PlayerId, coreId: string): void {
  const core = ctx.s.cores[coreId];
  if (!core || core.owner !== player) fail('CORE_NOT_OWNED', `Core ${coreId} ไม่ใช่ของคุณ`);
  // 2VS2: ใช้ได้เฉพาะคอร์ของตัวเอง (กติกา 15 ข้อ 2)
  if (ctx.s.mode === '2v2' && (core.seat ?? 0) !== activeSeat(ctx.s, player)) fail('CORE_NOT_OWNED', 'คอร์นี้เป็นของเพื่อนร่วมทีม');
  const loc = locateCore(ctx.s, coreId);
  if (!loc || loc.player !== player || (loc.area !== 'reserve' && loc.area !== 'card')) {
    fail('CORE_NOT_USABLE', `Core ${coreId} ต้องอยู่ใน Reserve หรือบนการ์ดในสนาม`);
  }
  // BS23 เซฟิโร-แอรีส Lv3: คอร์บนสปิริตนำออกไม่ได้ (จ่ายคอสต์ / ย้ายคอร์)
  if (loc.area === 'card' && loc.cardId && coreTakeLock(ctx.s, ctx.db, loc.cardId)) fail('CORE_LOCKED', 'คอร์บนสปิริตนี้นำออกไม่ได้ (เอฟเฟกต์ของเซฟิโร-แอรีส)');
}

/**
 * จ่ายคอสต์และดึง Core ที่จะวางบนการ์ด (หมวด 3 ข้อ 4-6)
 * คืนค่า id ของ Core ที่ต้องวางบนการ์ดใหม่
 */
export function payCost(
  ctx: Ctx,
  player: PlayerId,
  def: CardDef,
  payment: string[],
  placement: string[],
  opts: { noPlacement?: boolean; reserveOnly?: boolean; /** คอสต์ก่อนลด (การ์ดในแทรช) */ baseCost?: number; /** Core ขั้นต่ำที่ต้องวาง (รวม Lv คอสต์ +N) */ minPlacement?: number; /** คอสต์ที่ต้องจ่ายเพิ่ม (จินเบร์) */ extra?: number; /** BS27 ไวท์ไรเดอร์: จ่ายด้วยคอร์ในรีเสิร์ฟของคู่แข่ง (ไม่ใช่โซลคอร์) ได้ */ oppReserve?: boolean } = {},
): { paid: number; placed: string[] } {
  if (minPayBlocked(ctx.s, ctx.db, player, def, opts.baseCost ?? def.cost)) fail('CANNOT_PAY', `${def.name}: คอสต์ถูกลดจนไม่ต้องจ่ายตามที่การ์ดกำหนด = อัญเชิญ/วางไม่ได้`);
  const cost = payableCost(ctx.s, ctx.db, player, def, opts.baseCost ?? def.cost) + (opts.extra ?? 0);
  // BS35 เทือกเขาซากมังกร: โซลคอร์ 1 เม็ดนับเป็นคอสต์ 2 (จ่ายน้อยกว่าคอสต์ 1 เม็ดเมื่อมีโซลคอร์ในที่จ่าย)
  const soulTwo = !opts.noPlacement && payment.length === cost - 1 && cost >= 2 && payment.some((id) => ctx.s.cores[id]?.isSoul) ? soulPaysTwoSource(ctx.s, ctx.db, player, def) : null;
  if (soulTwo) emitStatic(ctx, soulTwo);
  else if (payment.length !== cost) {
    fail('WRONG_PAYMENT', `ต้องจ่าย Core ${cost} ดวง แต่ส่งมา ${payment.length} ดวง`);
  }
  const all = [...payment, ...placement];
  if (new Set(all).size !== all.length) fail('DUPLICATE_CORE', 'ใช้ Core ดวงเดียวกันซ้ำ');
  const opp = player === 'p1' ? 'p2' : 'p1';
  const fromOpp = (id: string) => !!opts.oppReserve && payment.includes(id) && ctx.s.players[opp].reserve.includes(id) && !ctx.s.cores[id]?.isSoul;
  for (const id of all) if (!fromOpp(id)) assertUsableCore(ctx, player, id);
  const quickExtra = opts.reserveOnly ? quickExtraCores(ctx.s, ctx.db, player) : [];
  if (opts.reserveOnly && all.some((id) => !ctx.s.players[player].reserve.includes(id) && !quickExtra.includes(id))) {
    fail('RESERVE_ONLY', '[Quick] ใช้ได้เฉพาะ Core จากรีเสิร์ฟ');
  }
  if (opts.noPlacement) {
    if (placement.length > 0) fail('NO_PLACEMENT', 'Brave ที่รวมร่างไม่ต้องวาง Core');
  } else {
    const min = opts.minPlacement ?? minCores(def);
    if (placement.length < min) fail('NOT_ENOUGH_CORES', `ต้องวาง Core อย่างน้อย ${min} ดวง`);
  }

  const p = ctx.s.players[player];
  for (const id of payment) {
    // คอร์ของคู่แข่ง (ไวท์ไรเดอร์) = ลงแทรชของเจ้าของคอร์
    const toOpp = fromOpp(id);
    removeCore(ctx.s, id);
    (toOpp ? ctx.s.players[opp] : p).trashCores.push(id);
  }
  for (const id of placement) removeCore(ctx.s, id);
  return { paid: cost, placed: [...placement] };
}
