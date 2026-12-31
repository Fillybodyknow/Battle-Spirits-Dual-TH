/**
 * ตรรกะ "ตอนนี้ผู้เล่นทำอะไรได้บ้างใน Flash / ป้องกัน" และการกดผ่านให้อัตโนมัติ (Auto Pass)
 * ใช้ร่วมกันทั้งหน้าเว็บ (store.ts) และเซิร์ฟเวอร์ห้องเกม (apps/server): ต้องตัดสินจาก state เท่านั้น
 * ห้ามขึ้นกับเครื่อง/มุมมองของผู้เล่น ไม่งั้นเดินไม่ตรงกัน
 */
import type { CardDatabase } from '@bs/cards';
import { actorOf, actorSeats } from './bot';
import { applyAction } from './game';
import { accelCostDef, accelFreeSource, accelUsable, activatableAbilities, adventUsable, baseCost, blockersFor, conditionHolds, coreTakeLock, fieldCost, freezeForCache, handCards, handFreeCostSource, handMagic, handUseBanned, hasEvolutionNow, isSpiritLike, magicBanned, magicBurstTax, magicUsedUp, payableCost, quickAbility, quickAnyCores, quickExtraCores, quickSummonExhaust, summonConditionOk, summonMinCores, trashSummonRule } from './rules';
import { activeSeat, ownField, seatOfCard, useSeat } from './seats';
import { opponentOf } from './types';
import type { Action, GameEvent, GameState, PlayerId } from './types';

export type MagicTiming = 'main' | 'flash';

export const inMain = (s: GameState) => !s.winner && !s.choice && s.phase === 'main' && !s.battle;

/** ผู้เล่นที่ใช้ Magic [Flash] ได้ตอนนี้ (ถือ priority ใน Flash timing) */
export const flashPlayer = (s: GameState): PlayerId | null => (!s.winner && !s.choice && s.battle?.flash ? s.battle.flash.priority : null);

/** สปิริตบนสนามนี้ใช้ Flash [Evolution] ได้ตอนนี้หรือไม่ */
export function canEvolve(s: GameState, db: CardDatabase, cardId: string): boolean {
  const card = s.cards[cardId]!;
  const timingOk = inMain(s) ? card.owner === s.turnPlayer : flashPlayer(s) === card.owner;
  if (!timingOk) return false;
  // รวม Evolution ที่ได้รับจากการ์ดอื่น (BS08 อามาสึ)
  return hasEvolutionNow(s, db, cardId);
}

/** จังหวะที่ Magic ใบนี้มีตามข้อความเอฟเฟกต์ */
export function magicTimings(db: CardDatabase, cardNo: string): MagicTiming[] {
  return (db.get(cardNo).effects as { timing?: string }[])
    .map((e) => e.timing)
    .filter((t): t is MagicTiming => t === 'main' || t === 'flash');
}

/**
 * การ์ดในมือนี้ใช้เป็นเมจิคได้จังหวะไหน: เมจิค (ตามข้อความ) / สปิริตที่ "ถือว่าเป็นการ์ดเมจิคด้วย" /
 * การ์ดสปิริตที่ได้รับเอฟเฟกต์เมจิคจากการ์ดบนสนาม (คาฉะเนโกะ-อิคุสะ)
 */
export function handMagicTimings(s: GameState, db: CardDatabase, cardId: string): MagicTiming[] {
  const def = db.get(s.cards[cardId]!.cardNo);
  // BS13 เดรมาซาดาร์: "เอฟเฟกต์นี้ ทำงานในเมนสเต็ปไม่ได้" (notMain)
  const notMainNow = (t: MagicTiming) => s.phase === 'main' && def.abilities.some((a) => a.kind === 'magic' && a.timing === t && a.notMain);
  // BS15 อัลติเมทพลาสมา: ใช้ได้เฉพาะเมื่อเงื่อนไขของการ์ดจริง (useIf)
  const blockedNow = (t: MagicTiming) => def.abilities.some((a) => a.kind === 'magic' && a.timing === t && a.useIf && !conditionHolds(s, cardId, a.useIf, false, false, db));
  if (def.type === 'magic') return magicTimings(db, def.cardNo).filter((t) => !notMainNow(t) && !blockedNow(t));
  return [...new Set(handMagic(s, db, cardId).map((m) => m.timing))].filter((t) => !notMainNow(t));
}

/** การ์ดบนมือนี้อัญเชิญด้วย [Quick]/[Soul Quick] ได้ตอนนี้หรือไม่ (ถือ priority ใน Flash timing + Core ในรีเสิร์ฟพอ) */
export function canQuickSummon(s: GameState, db: CardDatabase, cardId: string): boolean {
  const card = s.cards[cardId];
  if (!card || flashPlayer(s) !== card.owner || !s.players[card.owner].hand.includes(cardId)) return false;
  const def = db.get(card.cardNo);
  // [Quick] ของตัวเอง หรือที่ได้รับจากการ์ดบนสนาม (เกรย์ไนท์)
  const quick = quickAbility(s, db, cardId);
  if (!quick) return false;
  const reserve = s.players[card.owner].reserve;
  const normal = reserve.filter((id) => !s.cores[id]!.isSoul).length;
  if (quick.soul) return normal >= summonMinCores(s, db, cardId) && reserve.some((id) => s.cores[id]!.isSoul);
  // BS28 เซย์ริวบิ [Intense Quick]: คอร์ในแทรชครบ = แบ่งคอร์ในแทรชวาง แล้วอัญเชิญไม่จ่ายคอสต์
  if (quick.intense) return s.players[card.owner].trashCores.length >= quick.intense && summonConditionOk(s, db, cardId);
  // ไซเลนท์ฮิล: ใช้คอร์บนการ์ดในสนามได้ด้วย
  const extra = quick.anyCores || quickAnyCores(s, db, card.owner) ? s.players[card.owner].field.reduce((n, id) => n + s.cards[id]!.cores.length, 0) : quickExtraCores(s, db, card.owner).length;
  // BS30 คราวน์-เครน: คอสต์ลดตามตัวคอสต์สูงสุดของคู่แข่งที่เลือกเสื่อมสภาพได้
  const qx = quickSummonExhaust(s, db, card.owner, cardId);
  const qxCut = qx ? [...qx.candidates].map((id) => fieldCost(s, db, id)).sort((a, b) => b - a).slice(0, qx.need).reduce((n, c) => n + c, 0) : 0;
  return reserve.length + extra >= payableCost(s, db, card.owner, def, Math.max(0, (quick.asCost ?? baseCost(s, db, cardId)) - qxCut)) + summonMinCores(s, db, cardId);
}

/**
 * ตัวเลือกที่ผู้เล่นใช้ได้ใน Flash timing ตอนนี้: Magic [Flash] ที่จ่ายไหว, สปิริตที่ใช้ [Evolution] ได้, การ์ด [Quick],
 * การ์ดบนสนามที่มีเอฟเฟกต์ Flash กดใช้ได้ (activate) และการ์ดในแทรชที่อัญเชิญได้ (trash)
 */
export type ResponseOptions = { magic: string[]; evolve: string[]; quick: string[]; activate: string[]; trash: string[] };

/**
 * จำผลต่อ state (state ในหน้าเว็บไม่ถูกแก้ซ้ำ: engine สร้างก้อนใหม่ทุก action)
 * ถูกเรียกใน selector ของการ์ดบนสนามทุกใบ / PromptBar ฯลฯ ทุกครั้งที่ store เปลี่ยน (รวมตอนแอนิเมชันจบ) = เดิมคำนวณซ้ำหลายสิบรอบต่อการอัปเดต
 */
const responseMemo = new WeakMap<GameState, Partial<Record<PlayerId, ResponseOptions>>>();

export function responseOptions(s: GameState, db: CardDatabase, player: PlayerId): ResponseOptions {
  let m = responseMemo.get(s);
  if (!m) responseMemo.set(s, (m = {}));
  const r = (m[player] ??= responseOptionsRaw(s, db, player));
  return { magic: [...r.magic], evolve: [...r.evolve], quick: [...r.quick], activate: [...r.activate], trash: [...r.trash] };
}

function responseOptionsRaw(s: GameState, db: CardDatabase, player: PlayerId): ResponseOptions {
  // ในการต่อสู้นี้ใช้เอฟเฟกต์แฟลชไม่ได้ (ดุ๊คคิงเทารอส)
  if (flashPlayer(s) !== player || s.battle?.noFlash === player) return { magic: [], evolve: [], quick: [], activate: [], trash: [] };
  const p = s.players[player];
  // 2VS2: การ์ด/คอร์ของตัวเอง (ที่นั่งที่อยู่ที่ players[p] ตอนนี้)
  const own = ownField(s, player);
  const cores = p.reserve.length + own.reduce((n, id) => n + s.cards[id]!.cores.length, 0);
  const magic = p.hand.filter((id) => {
    const def = db.get(s.cards[id]!.cardNo);
    return (
      handMagicTimings(s, db, id).includes('flash') &&
      // วัดอรุณ: ในเทิร์นนี้ใช้งานการ์ดเมจิคไม่ได้
      !magicBanned(s, player, db, def, !(s.shownCards ?? []).includes(id)) &&
      // คอสต์ในมือ (ทริคสเตอร์ -1) + จ่ายเพิ่ม (จินเบร์) ตรงกับที่ engine เรียกเก็บตอนใช้จริง
      (payableCost(s, db, player, def, baseCost(s, db, id)) + magicBurstTax(s, db, player).amount <= cores || !!handFreeCostSource(s, db, player, id)) &&
      !magicUsedUp(s, db, player, def.cardNo, 'flash')
    );
  });
  const evolve = own.filter(
    (id) =>
      canEvolve(s, db, id) &&
      // เซฟิโร-แอรีส Lv3: คอร์บนสปิริตที่ถูกล็อกใช้ Evolution ไม่ได้
      own.some((o) => o !== id && isSpiritLike(db.get(s.cards[o]!.cardNo)) && s.cards[o]!.cores.length > 0 && !coreTakeLock(s, db, o)),
  );
  // ดีไวน์เชน: ในการต่อสู้นี้ใช้การ์ดในมือในช่วง Flash ไม่ได้
  const noHand = handUseBanned(s, db, player);
  // การ์ดนอกมือไม่ใช่การ์ดในมือ = ยังใช้ได้ (engine ยอมอยู่แล้ว · ผู้เล่นรายงาน 86.16.7: เดิมหน้าเว็บตัดทิ้ง แล้ว AUTO กดผ่านให้)
  const usable = (id: string) => !noHand || (s.shownCards ?? []).includes(id);
  const quick = p.hand.filter((id) => usable(id) && canQuickSummon(s, db, id));
  // BS35 ก็อด-เซคส์ -รูปแบบจุดจบ-: Flash ที่ใช้จากการ์ดในมือ (activated zone 'hand')
  const activate = [...own, ...(noHand ? [] : handCards(s, player))].filter((id) => activatableAbilities(s, db, player, id).length > 0);
  // BS28 Accel จังหวะ Flash (ในมือเท่านั้น ไม่ใช่นอกมือ · จ่ายคอสต์ Accel ไหว) = นับรวมกับ Flash จากการ์ดในมือ
  if (!noHand) for (const id of p.hand) if (accelUsable(s, db, player, id) && (payableCost(s, db, player, accelCostDef(db.get(s.cards[id]!.cardNo))) <= cores || accelFreeSource(s, db, player) || handFreeCostSource(s, db, player, id))) activate.push(id);
  // BS30 Advent (煌臨): การ์ดในมือวางซ้อนบนสปิริตของเรา (จังหวะ Flash ของแอทแท็คสเต็ป)
  if (!noHand) for (const id of p.hand) if (adventUsable(s, db, player, id) && !activate.includes(id)) activate.push(id);
  const trash = p.trashCards.filter((id) => trashSummonRule(s, db, player, id) !== null);
  return { magic: magic.filter(usable), evolve, quick, activate, trash };
}

/** สปิริตของฝ่ายป้องกันที่ประกาศป้องกันได้ตอนนี้ */
export function blockCandidates(s: GameState, db: CardDatabase): string[] {
  if (!s.battle || s.battle.step !== 'declareBlock' || s.choice || s.winner) return [];
  const def = opponentOf(s.turnPlayer);
  // 2VS2: ป้องกันได้เฉพาะสปิริตของตัวเอง (ที่นั่งที่อยู่ที่ players[p] ตอนนี้)
  return blockersFor(s, db, def).filter((id) => s.mode !== '2v2' || seatOfCard(s.cards[id]) === activeSeat(s, def));
}

/**
 * Auto Pass: Pass Flash ให้ผู้เล่นที่ไม่มีอะไรใช้ได้ และไม่ป้องกันให้เมื่อไม่มีสปิริตที่ป้องกันได้
 * (หยุดเมื่อมีตัวเลือกจริง ต้องเลือกเอฟเฟกต์ หรือเกมจบ)
 */
export function autoAdvance(s: GameState, events: GameEvent[], db: CardDatabase): GameState {
  // state จาก engine ไม่ถูกแก้อีกแล้ว: ให้ rules จำผลคำนวณได้ (ใช้ต่อตอนวาดจอด้วย เพราะเป็นก้อนเดียวกับที่ store เก็บ)
  freezeForCache(s);
  for (let i = 0; i < 20; i++) {
    if (s.winner || s.choice) return s;
    const fp = flashPlayer(s);
    let action: Action | null = null;
    // 2VS2: ดูจากมุมของที่นั่งที่ต้องตัดสินใจ (คนแรกที่ยังไม่กด) แล้วกดในนามที่นั่งนั้น
    // ออนไลน์ทุกเครื่องต้องเดิน state เหมือนกัน: ห้ามขึ้นกับว่า state เก็บในมุมของใคร
    const actor = actorOf(s);
    if (s.mode === '2v2' && actor && (fp || (s.battle?.step === 'declareBlock' && !s.choice))) {
      for (const seat of actorSeats(s)) {
        const view = structuredClone(s);
        useSeat(view, actor, seat);
        if (fp) {
          const o = responseOptions(view, db, fp);
          if (o.magic.length + o.evolve.length + o.quick.length + o.activate.length + o.trash.length === 0) action = { type: 'passFlash', player: fp, ...(seat ? { seat } : {}) };
        } else if (blockCandidates(view, db).length === 0) action = { type: 'noBlock', player: actor, ...(seat ? { seat } : {}) };
        break;
      }
      if (!action) return s;
      const r = applyAction(s, action, db);
      if (!r.ok) return s;
      events.push(...r.events);
      s = r.state;
      freezeForCache(s);
      continue;
    }
    if (fp) {
      const o = responseOptions(s, db, fp);
      if (o.magic.length + o.evolve.length + o.quick.length + o.activate.length + o.trash.length === 0) action = { type: 'passFlash', player: fp };
    } else if (s.battle?.step === 'declareBlock' && blockCandidates(s, db).length === 0) {
      action = { type: 'noBlock', player: opponentOf(s.turnPlayer) };
    }
    if (!action) return s;
    const r = applyAction(s, action, db);
    if (!r.ok) return s;
    events.push(...r.events);
    s = r.state;
    freezeForCache(s);
  }
  return s;
}
