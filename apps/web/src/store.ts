import { burnFinisherOf, FINISHER_MS, finisherOf, isBowFinisher, MAGNA_MS, PIERCE_MS, SAGITTO_MS, STAR_MS, type FinisherId, SAGITTO_HIT, slowLead } from './finishers';
import * as i18n from './i18n';
import { cardName as shownName, effectText as cardEffectText } from './i18n/cards';
import { create } from 'zustand';
import { setSeatNames } from './format';
import { isNewGen } from './gfx';
import { BRAVE_DOCK, BRAVE_MS, BRAVE_SNAP, braveSettle, type BraveMotion } from './components/newgen/bravePose';
import { ATTACK_CUES, attackBoomLag, attackBoomShape, type BoomShape, attackElementOf, attackSfxName, cancelSfx, cutinSfxName, hasSfxFile, sfx, sfx as playSfx, sfxHit as playSfxHit, type AttackElement, type AttackSfx, type SfxName } from './sfx';
import { levelOf, useLevel } from './progression/level';
import { FAST, fxNow, fxRate, setFxRate } from './fxClock';
import { primeCoreMotion, snapCores } from './motion';
import { prefs, setPrefs, type HandSort } from './prefs';
import { firebaseConfigured, firebaseTransport } from './online/firebase';
import { localTransport } from './online/local';
import { addWatcher, liveTables, MAX_WATCHERS, watchAllowed, watchEntries, type LiveInfo, type WatchEntry } from './online/watchList';
import type { DuelMember, DuelRoom, DuelTable, LobbyEntry, RoomInfo, RoomSetup, TableSeat, Transport } from './online/transport';
import { CASUAL_CLOCK, clockConfig, gameSeats, keySeat, keySide, seatKey, TEAM_SEATS, todayMMDD, type ClockConfig } from './online/transport';
import { CHAT_MAX, DUEL_MAX, gameSeatOf, seatOf, seatUid, tableIds, tablePlayers, tableSeats, vacate, type ChatMsg } from './online/duelRoom';
import { newTally, resetPending, spentOf, tallyClock, takeSpent, type ClockTally } from './online/clock';
import { clearPending, markEchoed, markSent, startLinkNet, startNet, useNet, type PeerPing } from './online/net';
import { gotCoins, useCollection } from './packs/collection';
import { SERVER_URL, ServerError, serverCall } from './online/server';
import { openLink, type Link } from './online/link';
import { inOrder, newFaces, preloadFaces, waitFaces } from './online/faces';
import { asPlatform, detectPlatform } from './platform';
import { pressSpot } from '../../server/src/protocol';
import type { ClientMsg, DuelClientMsg, DuelServerMsg, QueueClientMsg, QueueServerMsg, RankChange, ReplaySource, SeatInfo, ServerMsg } from '../../server/src/protocol';
import { createCardDatabase, DEFAULT_DECK_RULES, encodeDeck, expandFoilDeck, loadAllCards, validateDeck } from '@bs/cards';
import { HIDDEN_SETS, showHiddenSets } from './hiddenSets';
import { deckChoices, deckInfo, deckToken, STARTER_DECKS, type DeckId } from './decks';
import { rarityOf, type Foil, type TextEffect } from '@bs/cards';
import { ENGINE_VERSION, WIRE_VERSION, engineOf, showVersion } from './changelog';
import { acceptMatch, createMatch, currentSeason, loadMyRank, opponentAccepted, reportLoss, useRanked, type RankedDeps } from './ranked/ranked';
import { facesIn, keepFaces, stampFaces, type Faces } from './logFaces';
import { rankIndex, sameMajor as sameRankTier, seasonKey } from './ranked/rank';
import { avoidRepeats, noteOpponent, recentOpponents, type QueueMode } from './online/recentOpponents';
import {
  activatableAbilities,
  activeSeat,
  actorOf,
  actorSeats,
  seatFree,
  burstReplaceLocked,
  burstSetDone,
  ownField,
  seatOfCard,
  handMagic,
  quickAbility,
  braveFits,
  isImagine,
  imagineOptions,
  imagineSide,
  braveBpFor,
  noBravingSource,
  braveRoom,
  braveToSwap,
  baseCost,
  quickAnyCores,
  quickExtraCores,
  quickSummonExhaust,
  handFreeCostSource,
  summonDestroyReduce,
  trashSummonRule,
  applyAction,
  attackLifeDamage,
  cardGems,
  onStageAbilities,
  blockersFor,
  magicUsedUp,
  cardLevel,
  currentBp,
  minCores,
  summonMinCores,
  summonConditionOk,
  effectSummonTax,
  payableCost,
  magicBanned,
  handUseBanned,
  braveFitsHost,
  magicBurstTax,
  createGame,
  isSpiritLike,
  isSpiritCard,
  locateCore,
  opponentOf,
  PLAYERS,
  type Action,
  type ChoicePick,
  type CoreTarget,
  type EndReason,
  type GameEvent,
  type GameState,
  type PlayerId,
  type Seat,
  useSeat,
  hasEvolutionNow,
  coreTakeLock,
  freezeForCache,
  conditionHolds,
  fieldCost,
  handCards,
  effectsNegated,
  negatedBy,
  accelCostDef,
  accelUsable,
  adventUsable,
  adventTargets,
  accelFreeSource,
  canAttackWith,
  nexusSpiritOf,
  teamTrash,
  autoAdvance as engAutoAdvance,
  blockCandidates as engBlockCandidates,
  canEvolve as engCanEvolve,
  canQuickSummon as engCanQuickSummon,
  handMagicTimings as engHandMagicTimings,
  magicTimings as engMagicTimings,
  responseOptions as engResponseOptions,
  flashPlayer,
  inMain,
  type MagicTiming,
  type ResponseOptions,
} from '@bs/engine';
export { flashPlayer, inMain };

/** การ์ดทุกชุดที่ UI ใช้: Starter Deck 01–04 (SD01-…SD04-) */
// ชุดที่ยังไม่เปิดให้เล่น (hiddenSets.ts): เว็บจริงไม่โหลดเข้าฐานข้อมูลการ์ดของหน้าเว็บ
export const db = (() => {
  const all = loadAllCards();
  return showHiddenSets() ? all : createCardDatabase(all.all().filter((c) => !HIDDEN_SETS.includes(c.set ?? '')));
})();

/** กติกาเด็คที่ไม่ใช้ Banlist (ห้องดวลที่ตั้ง "ไม่ใช้ Banlist") */
const NO_BANLIST_RULES = { ...DEFAULT_DECK_RULES, restricted: {} };
/** เด็คนี้ถูกกติกาไหม · noBanlist = ไม่ตรวจ Banlist */
export const deckPlayable = (id: DeckId, noBanlist = false): boolean => validateDeck(deckInfo(id).entries, db, noBanlist ? NO_BANLIST_RULES : undefined).valid;
/** เด็คที่เลือกเล่นได้ (Starter + เด็คที่จัดเองซึ่งถูกกติกา) · noBanlist = รวมเด็คที่ผิดแค่ Banlist */
export const playableDecks = (opts: { noBanlist?: boolean } = {}): DeckId[] => deckChoices().filter((id) => deckPlayable(id, !!opts.noBanlist));
/** ห้องดวลที่อยู่ตอนนี้ไม่ใช้ Banlist */
export const duelNoBanlist = (): boolean => !!useGame.getState().duel?.room?.meta.noBanlist;

/** Starter Deck (เด็คที่จัดเองดู decks.ts) */
export const DECKS = STARTER_DECKS;
export type { DeckId };
type DeckChoice = Record<PlayerId, DeckId>;

export type PlayKind = 'summon' | 'deployNexus' | 'useMagic' | /** BS28 Accel (เอฟเฟกต์จากการ์ดในมือ จ่ายคอสต์ Accel ไม่วางคอร์) */ 'accel';
/** Core ที่เลือกไว้ตอนเล่นการ์ด: pay = จ่ายคอสต์, place = วางบนการ์ด · manual = ผู้เล่นปรับเอง (ไม่งั้นจัดให้อัตโนมัติ) · pool = Core ที่คลิกได้ */
export type PlayCores = {
  marks: Record<string, 'pay' | 'place'>;
  manual: boolean;
  allowPlace: boolean;
  pool: string[];
  /** BS27 ไวท์ไรเดอร์: คอร์ในรีเสิร์ฟของคู่แข่ง = ใช้จ่ายได้อย่างเดียว (คลิกวน จ่าย ↔ ว่าง ไม่มี "วาง") */
  payOnly?: string[];
  /** BS12 คาเมะมิสึ: เน็กซัสของเราที่คลิกเลือกได้ (ใบละ = จ่าย 1 คอสต์) · picked = ที่เลือกไว้ · max = เลือกได้สูงสุด · touched = ผู้เล่นคลิกเองแล้ว (ไม่เลือกให้อัตโนมัติอีก) */
  nexus?: { pickable: string[]; picked: string[]; max: number; touched?: boolean };
};
export type { MagicTiming };

// ---------------------------------------------------------------- บทเรียน (tutorial)

/**
 * ตัวกั้น action ระหว่างเล่นบทเรียน (src/tutorial): guard คืน false = ไม่ให้ทำ action นี้ (ผู้เล่นทำนอกขั้นตอน)
 * after = แจ้งหลัง action ทำสำเร็จ (ใช้เลื่อนขั้นบทเรียน) · null = ไม่ได้เล่นบทเรียน
 */
export interface TutorialHooks {
  guard(action: Action): boolean;
  after(action: Action): void;
  /** บทเรียนจริง (ดวลกับบอทก็ใช้ hooks นี้กั้น action ของบอท แต่ไม่ใช่บทเรียน) */
  lesson?: boolean;
}
let tutorialHooks: TutorialHooks | null = null;
/** กำลังเล่นบทเรียน (ทางลัดปฏิเสธ / ตอบอัตโนมัติไม่ทำงาน) */
export const tutorialRunning = () => tutorialHooks !== null;
/** กำลังเล่นบทเรียนจริง (ไม่รวมดวลกับบอท) · มือมุมขวาล่างปิดเฉพาะบทเรียน: บทเรียนส่องไฟตามตำแหน่งพัดกลางจอ */
export const lessonRunning = () => !!tutorialHooks?.lesson;

/** การปฏิเสธที่ผู้เล่นสั่งให้จำ (ทำในเครื่องนี้เท่านั้น) */
export interface AutoDecline {
  /** ไม่เปิดเบิร์สใบนี้จนจบเทิร์นนี้ (เบิร์สเปลี่ยนใบ = เลิกจำ) */
  burst: { player: PlayerId; cardId: string; turn: number } | null;
  /** PASS แฟลชจนจบแอทแท็คสเต็ปของเทิร์นนี้ */
  flash: { player: PlayerId; turn: number } | null;
}
export function setTutorialHooks(h: TutorialHooks | null) {
  tutorialHooks = h;
}

// ---------------------------------------------------------------- selectors (pure)

/** ผู้เล่นที่ต้องตัดสินใจตอนนี้ */
export function actingPlayer(s: GameState): PlayerId | null {
  if (s.winner) return null;
  if (s.choice) return s.choice.player;
  if (s.battle?.flash) return s.battle.flash.priority;
  if (s.battle?.step === 'declareBlock') return opponentOf(s.turnPlayer);
  return s.turnPlayer;
}



/** สปิริตบนสนามนี้ใช้ Flash [Evolution] ได้ตอนนี้หรือไม่ */
export const canEvolve = (s: GameState, cardId: string): boolean => engCanEvolve(s, db, cardId);

/** จังหวะที่ Magic ใบนี้มีตามข้อความเอฟเฟกต์ */
export const magicTimings = (cardNo: string): MagicTiming[] => engMagicTimings(db, cardNo);

/** การ์ดในมือนี้ใช้เป็นเมจิคได้จังหวะไหน (engine/advance.ts) */
export const handMagicTimings = (s: GameState, cardId: string): MagicTiming[] => engHandMagicTimings(s, db, cardId);

/** Core นี้ลาก/ย้ายได้ตอนนี้หรือไม่ (Main Step ของเจ้าของ, อยู่ใน Reserve หรือบนการ์ดในสนาม) */
export function canMoveCore(s: GameState, coreId: string): boolean {
  const core = s.cores[coreId];
  if (!core || !inMain(s) || core.owner !== s.turnPlayer || !mine(core.owner)) return false;
  const loc = locateCore(s, coreId);
  return !!loc && loc.player === core.owner && (loc.area === 'reserve' || loc.area === 'card');
}

/** ตำแหน่งปัจจุบันของ Core เทียบกับปลายทาง */
function alreadyAt(s: GameState, coreId: string, to: CoreTarget): boolean {
  const loc = locateCore(s, coreId);
  if (!loc) return false;
  return 'cardId' in to ? loc.area === 'card' && loc.cardId === to.cardId : loc.area === 'reserve';
}

/** จำลองการย้าย Core (ไม่แก้ state จริง) คืน null ถ้าย้ายไม่ได้ */
export function simulateMove(s: GameState, cores: string[], to: CoreTarget): GameState | null {
  const moving = cores.filter((id) => !alreadyAt(s, id, to));
  if (moving.length === 0) return null;
  const r = applyAction(s, { type: 'moveCores', player: s.turnPlayer, moves: moving.map((coreId) => ({ coreId, to })) }, db);
  return r.ok ? r.state : null;
}

/** การ์ด [Quick] ในมือที่อัญเชิญได้ตอนนี้ (engine/advance.ts) */
export const canQuickSummon = (s: GameState, cardId: string): boolean => engCanQuickSummon(s, db, cardId);

/** ผู้รวมร่างปัจจุบันของ Brave (null = ไม่ได้รวมร่าง) */
export function braveHostOf(s: GameState, braveId: string): string | null {
  for (const p of PLAYERS) for (const id of s.players[p].field) if (s.cards[id]!.braves.includes(braveId)) return id;
  return null;
}

/** สปิริตบนสนามที่ Brave ใบนี้ (บนมือ / บนสนาม / รวมร่างอยู่) รวมร่างได้ตอนนี้ใน Main Step */
export function braveHosts(s: GameState, cardId: string): string[] {
  const card = s.cards[cardId];
  if (!card || !mine(card.owner)) return [];
  // Main Step ของเรา หรือ Flash timing ที่เบรฟ [Quick] บนมืออัญเชิญได้ (รวมร่างทันทีในแอทแท็คสเต็ป: กติกา 04)
  const quickNow = canQuickSummon(s, cardId) && s.players[card.owner].hand.includes(cardId);
  if (!(inMain(s) && card.owner === s.turnPlayer) && !quickNow) return [];
  const def = db.get(card.cardNo);
  const p = s.players[card.owner];
  const current = braveHostOf(s, cardId);
  if (def.type !== 'brave' || !def.braveCondition) return [];
  if (!p.hand.includes(cardId) && !p.field.includes(cardId) && !current) return [];
  // อิมาจินเบรฟ (กติกา 17): สปิริตที่รวมร่างได้อย่างน้อย 1 ฝั่ง
  if (isImagine(def)) return [...new Set(imagineOptions(s, db, cardId).map((o) => o.hostId))];
  return p.field.filter((id) => {
    const host = s.cards[id]!;
    const hd = db.get(host.cardNo);
    if (id === current || !braveFits(def, hd, { state: s, db, hostId: id, braveId: cardId })) return false;
    // BS16 โนวา-เรมแนนต์: สปิริตทั้งหมดรวมร่างไม่ได้ (ไม่แสดงเป็นตัวเลือก)
    if (noBravingSource(s, db, id)) return false;
    const swapOut = braveToSwap(s, db, id, cardId);
    if (!swapOut) return true;
    // สปิริตที่มีเบรฟอยู่แล้ว: สลับเบรฟได้ถ้าเบรฟนี้รวมร่างอยู่ และเบรฟอีกตัวรวมร่างกับร่างเดิมของเบรฟนี้ได้ (กติกา 04)
    if (!current) return false;
    return braveFits(db.get(s.cards[swapOut]!.cardNo), db.get(s.cards[current]!.cardNo), { state: s, db, hostId: current, braveId: swapOut });
  });
}

/** Core ที่จะวางบน Brave ตอนแยกร่าง (จากรีเสิร์ฟ: Core ธรรมดาก่อน) null = ไม่พอ */
export function separatePlacement(s: GameState, braveId: string): string[] | null {
  const card = s.cards[braveId]!;
  const need = summonMinCores(s, db, braveId);
  const reserve = [...s.players[card.owner].reserve].sort((a, b) => Number(s.cores[a]!.isSoul) - Number(s.cores[b]!.isSoul));
  return reserve.length >= need ? reserve.slice(0, need) : null;
}

/** ตัวเลือกที่ผู้เล่นใช้ได้ใน Flash timing ตอนนี้ (engine/advance.ts) */
export const responseOptions = (s: GameState, player: PlayerId): ResponseOptions => engResponseOptions(s, db, player);

/**
 * การเลือกการ์ดที่ทำบนกระดานได้: ตัวเลือกทุกใบอยู่บนสนาม หรือบนมือของผู้เลือก
 * (การ์ดที่เปิดจากเด็ค / ใน Trash ยังใช้หน้าต่าง)
 */
export function isInlineChoice(s: GameState): boolean {
  const c = s.choice;
  if (!c || c.kind !== 'card' || c.revealed) return false;
  // Brave ที่รวมร่างอยู่ (ไม่อยู่ใน field) ก็เลือกบนกระดานได้
  // การ์ดที่รอ (ถูกทำลาย/สูญสลาย · ยังแสดงจางบนสนาม = WaitingCard) ก็เลือกบนกระดานได้ (โซเนีย Q31511 · เจ้าของโปรเจกต์ 2026-12-24)
  const waiting = (id: string) => (s.depleting ?? []).includes(id) && !!s.cards[id]?.waiting && !s.cards[id]!.waiting!.detached;
  const onBoard = (id: string) => waiting(id) || PLAYERS.some((p) => s.players[p].field.some((f) => f === id || s.cards[f]!.braves.includes(id)));
  return c.candidates.every((id) => onBoard(id) || s.players[c.player].hand.includes(id));
}

/** ตัวระบุ choice distribute (ใช้แยกว่าจำนวนที่แบ่งไว้เป็นของ choice ไหน) */
function distributeKey(c: Extract<GameState['choice'], { kind: 'distribute' }>): string {
  return `${c.sourceId}|${c.player}|${c.total}|${c.candidates.join(',')}`;
}

/** จำนวนคอร์ที่แบ่งไว้ของ choice distribute ตอนนี้ (choice อื่น = ว่าง) */
export function allocOf(s: { state: GameState; alloc: { key: string; n: Record<string, number> } | null }): Record<string, number> {
  const c = s.state.choice;
  return c?.kind === 'distribute' && s.alloc?.key === distributeKey(c) ? s.alloc.n : NO_ALLOC;
}
/** ค่าว่างคงที่ (ใช้เป็น selector ของ zustand ได้: ไม่สร้าง object ใหม่ทุกครั้ง) */
const NO_ALLOC: Record<string, number> = Object.freeze({}) as Record<string, number>;

/** การโจมตีแบบ Big เมื่อ BP ของผู้โจมตีตอนชนตั้งแต่ค่านี้ (แม้ไม่ใช่ Master Rare) */
const ATTACK_BIG_BP = 15000;
/**
 * ธาตุของการโจมตี (สีแรกของการ์ด) · Big = Master Rare ขึ้นไป (เกณฑ์เดียวกับฉากลงสนามแบบหนัก) หรือ BP ตอนชน ≥ ATTACK_BIG_BP (เจ้าของโปรเจกต์กำหนด: ผสมทั้งสองแบบ)
 * ใช้ทั้ง FX ธาตุ (ทุกการโจมตี) และเสียงวิ่งชน (ถูกป้องกันเท่านั้น)
 */
/** ธาตุของเสียง Cut-in: สีแรกของการ์ด (เผ่าดีว่ามีฉากเวทีของตัวเอง = ใช้เสียงกลาง) */
export function cutinElement(cardNo: string): { element?: AttackElement; idol?: true } {
  const def = db.get(cardNo);
  if (def.family.includes('ดีว่า')) return { idol: true };
  const element = attackElementOf(def.colors[0]);
  return element ? { element } : {};
}

function attackStyle(s: GameState, attackerId: string): { element: AttackElement; big: boolean } | null {
  const def = db.get(s.cards[attackerId]!.cardNo);
  const element = attackElementOf(def.colors[0]);
  if (!element) return null;
  return { element, big: (rarityOf(def.rarity)?.rank ?? 0) >= 4 || currentBp(s, db, attackerId) >= ATTACK_BIG_BP };
}

/**
 * สีของ Gem Symbol ทั้งหมดของผู้โจมตี สูงสุด 12 เม็ด = ตัวเดียวกับเจ็มที่แสดงบนการ์ด (cardGems: เบรฟ, เจ็มจากเอฟเฟกต์,
 * "เจ็มกลายเป็น…" เช่น Six Heaven Rush ของก็อด-เซคส์ -รูปแบบจุดจบ- = 6 สี, เจ็มเป็น 0)
 * (เจ้าของโปรเจกต์แจ้ง 86.14.2: Six Heaven Rush โจมตีเป็น 6 เจ็ม แต่แอนิเมชันลอยไปแค่เจ็มเดียว · เดิมนับแค่เจ็มที่พิมพ์บนการ์ด/เบรฟ/เจ็มเพิ่ม)
 */
const soulInLife = (s: GameState, p: PlayerId) => s.players[p].life.some((c) => s.cores[c]?.isSoul);
/** สีของอิมาจินที่รวมร่างแต่ละฝั่ง (ปีกคันธนูของท่าซาจิตโต้) */
function imagineLimbs(prev: GameState, hostId: string): { left?: string; right?: string } {
  const limbs: { left?: string; right?: string } = {};
  for (const b of prev.cards[hostId]?.braves ?? []) {
    const im = prev.cards[b];
    if (!im || !isImagine(db.get(im.cardNo))) continue;
    const side = imagineSide(prev, b, hostId);
    if (side) limbs[side] = POWER_HEX[db.get(im.cardNo).colors[0] ?? 'yellow'] ?? '#facc15';
  }
  return limbs;
}

/** ท่าปิดเกมเฉพาะใบ: ไลฟ์หมดเพราะการโจมตีนี้เอง (ไม่มีไลฟ์ลดด้วยเอฟเฟกต์ต่อจากนั้น) แล้วจบเกม */
function finisherFor(prev: GameState, events: GameEvent[], attackerId: string, defender: PlayerId): { finisher?: { id: FinisherId; limbs: { left?: string; right?: string }; life: number; soulLife: boolean } } {
  const host = prev.cards[attackerId];
  const id = host && finisherOf(db.get(host.cardNo).name);
  if (!id || !events.some((e) => e.type === 'gameOver' && e.reason === 'lifeZero' && e.winner !== defender)) return {};
  const lost = events.filter((e): e is Extract<GameEvent, { type: 'lifeLost' }> => e.type === 'lifeLost' && e.player === defender && e.amount > 0);
  const end = lost[lost.length - 1];
  if (!end?.attack) return {};
  return { finisher: { id, limbs: imagineLimbs(prev, attackerId), life: end.amount, soulLife: soulInLife(prev, defender) } };
}

/**
 * ท่าปิดเกมด้วยเอฟเฟกต์: ไลฟ์ที่หายใน event ลำดับ idx คือเม็ดสุดท้าย และต้นเหตุ = เอฟเฟกต์ของการ์ดที่มีท่า ซึ่งยังอยู่บนสนาม
 * อ่านต้นเหตุจาก log (เอฟเฟกต์อาจเริ่มตั้งแต่ action ก่อน: รอผู้เล่นเลือกเป้าถอดคอร์)
 */
function burnFinisherFor(s: GameState, events: GameEvent[], idx: number): { cardId: string; id: FinisherId; hits: number } | null {
  const e = events[idx]!;
  if (e.type !== 'lifeLost' || e.attack) return null;
  if (!events.some((x) => x.type === 'gameOver' && x.reason === 'lifeZero' && x.winner !== e.player)) return null;
  if (events.some((x, i) => i > idx && x.type === 'lifeLost' && x.player === e.player && x.amount > 0)) return null;
  let hits = 0;
  for (let i = s.log.length - events.length + idx; i >= 0; i--) {
    const x = s.log[i]!;
    if (x.type === 'uTrigger' && x.hit) hits++;
    if (x.type !== 'effectResolving') continue;
    const card = s.cards[x.cardId];
    const id = card && card.owner !== e.player && s.players[card.owner].field.includes(x.cardId) ? burnFinisherOf(db.get(card.cardNo).name) : undefined;
    return id ? { cardId: x.cardId, id, hits } : null;
  }
  return null;
}

function attackGemColors(prev: GameState, attackerId: string): string[] {
  if (!prev.cards[attackerId]) return [];
  // ประกาศโจมตีแล้วตัดสินจบใน action เดียว (ไม่มี Flash / ไม่มีตัวป้องกัน): state ก่อน action ยังไม่มีการต่อสู้
  // → ผลที่ขึ้นกับ "สปิริตที่กำลังโจมตี" (Six Heaven Rush ฯลฯ) ไม่ทำงาน = ใส่การต่อสู้แบบตอนเพิ่งประกาศโจมตี (game.ts declareAttack) ให้ก่อนนับ
  // (ผู้เล่นรายงาน 2026-12-24: อิจิบันสเปียโจมตีขณะก็อด-เซคส์ -รูปแบบจุดจบ- Lv3 อยู่ = เจ็มลอยแค่เม็ดเดียว)
  const s: GameState =
    prev.battle?.attackerId === attackerId
      ? prev
      : {
          ...prev,
          battle: {
            attackerId,
            blockers: [],
            maxBlockers: 1,
            consecutiveBlade: false,
            chosenBlockers: [],
            step: 'flashBeforeBlock',
            flash: { priority: opponentOf(prev.cards[attackerId]!.owner), consecutivePasses: 0 },
            mustBlock: false,
            endAttackStepAfter: false,
            endEffects: [],
            lifeOnBlockerDestroyed: 0,
            lifeOnBlockerDestroyedByBlade: 0,
          },
        };
  const out: string[] = [];
  for (const g of cardGems(s, db, attackerId).gems) for (let i = 0; i < g.count; i++) out.push(g.color);
  return out.slice(0, 12);
}

/** ตัวระบุ choice multiCard */
function multiCardKey(c: Extract<GameState['choice'], { kind: 'multiCard' }>): string {
  return `${c.sourceId}|${c.player}|${c.count}|${c.candidates.join(',')}`;
}
const NO_PICKS: string[] = Object.freeze([]) as unknown as string[];
/** การ์ดที่เลือกไว้ของ choice multiCard ตอนนี้ (choice อื่น = ว่าง) */
export function pickedOf(s: { state: GameState; picked: { key: string; ids: string[] } | null }): string[] {
  const c = s.state.choice;
  return c?.kind === 'multiCard' && s.picked?.key === multiCardKey(c) ? s.picked.ids : NO_PICKS;
}
/** การ์ดนี้เป็นตัวเลือกของการเลือกหลายใบทีเดียว (choice multiCard ของเรา) */
export function isMultiCardCandidate(s: GameState, cardId: string): boolean {
  return s.choice?.kind === 'multiCard' && mine(s.choice.player) && s.choice.candidates.includes(cardId);
}

/** การ์ดนี้เป็นตัวเลือกของการแบ่งคอร์ (choice distribute ของเรา) */
export function isDistributeCandidate(s: GameState, cardId: string): boolean {
  return s.choice?.kind === 'distribute' && mine(s.choice.player) && s.choice.candidates.includes(cardId);
}

/** การ์ดนี้เป็นตัวเลือกของการเลือกบนกระดานตอนนี้หรือไม่ */
/** ตัวเลือก Kagemusha ของการ์ดใบหนึ่งในมือ: index ใน choice · free = เสื่อมสภาพเน็กซัสแล้วอัญเชิญไม่จ่ายคอสต์ */
export type KageOption = { index: number; label: string; free: boolean };
/**
 * choice Kagemusha (chooseOne ที่ตัวเลือกมี step kageSet): ให้เลือกจากการ์ดในมือโดยตรง
 * byCard = การ์ดในมือ → ตัวเลือกของใบนั้น · decline = "ไม่ใช้ Kagemusha" · target = สปิริตของเราที่ถูกเล็ง
 */
export function kagemushaChoice(s: GameState): { player: PlayerId; byCard: Record<string, KageOption[]>; decline: number; target: string | null } | null {
  const c = s.choice;
  if (!c || c.kind !== 'option' || c.step.do !== 'chooseOne') return null;
  const byCard: Record<string, KageOption[]> = {};
  let decline = -1;
  c.step.options.forEach((o, index) => {
    const set = o.steps.find((st) => st.do === 'kageSet');
    if (set && set.do === 'kageSet') (byCard[set.cardId] ??= []).push({ index, label: o.label, free: o.steps[0]?.do === 'exhaustCard' });
    else decline = index;
  });
  if (Object.keys(byCard).length === 0) return null;
  return { player: c.player, byCard, decline, target: s.queue.find((q) => q.kageForce)?.kageForce?.orig ?? null };
}

/**
 * BS28 U Hand: เงื่อนไขเบิร์สเกิดขึ้นพร้อมกันทั้งเบิร์สที่เซ็ทและการ์ดในมือ (U Hand) = เลือกแบบ "Selected"
 *  - ค่าเริ่มต้น = เบิร์สที่เซ็ท · การ์ด U Hand ในมือเรืองแสง คลิกเพื่อเลือก · คลิกช่อง Burst = กลับไปเลือกเบิร์สที่เซ็ท
 *  - แผงคำสั่งแสดงใบที่เลือกอยู่ + ปุ่มสั่งใช้ (store.burstPick = ใบที่เลือก)
 */
export function burstUseChoice(s: GameState): { player: PlayerId; set: { cardId: string; index: number } | null; hand: Record<string, number>; decline: number } | null {
  const c = s.choice;
  if (!c || c.kind !== 'option' || c.step.do !== 'chooseOne' || !c.prompt.startsWith('เงื่อนไขเบิร์สเกิดขึ้น')) return null;
  let set: { cardId: string; index: number } | null = null;
  const hand: Record<string, number> = {};
  let decline = -1;
  c.step.options.forEach((o, index) => {
    const first = o.steps[0]?.do === 'payBurstTax' ? (o.steps[0] as { then: { do: string; cardId?: string }[] }).then[0] : o.steps[0];
    if (!first) decline = index;
    else if (first.do === 'openBurst') set = { cardId: s.players[c.player].burst ?? c.sourceId, index };
    else if (first.do === 'openHandBurst' && first.cardId) hand[first.cardId] ??= index;
  });
  return { player: c.player, set, hand, decline };
}

/** กำลังถามผู้เล่นนี้ว่าจะสั่งใช้เบิร์สที่เซ็ทไว้ไหม (ปกติ / U Hand) */
export function burstPrompted(s: GameState, player: PlayerId): boolean {
  const c = s.choice;
  if (!c || c.kind !== 'option' || c.player !== player || c.step.do !== 'chooseOne' || !s.players[player].burst) return false;
  return c.step.options.some((o) => {
    const first = o.steps[0]?.do === 'payBurstTax' ? (o.steps[0] as { then: { do: string }[] }).then[0] : o.steps[0];
    return first?.do === 'openBurst';
  });
}

/** ใบที่เลือกอยู่ในการเลือกเบิร์ส (U Hand): ค่าที่ผู้เล่นคลิก ถ้ายังใช้ได้ ไม่งั้น = เบิร์สที่เซ็ท / U Hand ใบแรก */
export function burstUsePicked(s: { state: GameState; burstPick: string | null }): { cardId: string; index: number; fromHand: boolean } | null {
  const b = burstUseChoice(s.state);
  if (!b) return null;
  if (s.burstPick && s.burstPick in b.hand) return { cardId: s.burstPick, index: b.hand[s.burstPick]!, fromHand: true };
  if (b.set) return { ...b.set, fromHand: false };
  const first = Object.keys(b.hand)[0];
  return first ? { cardId: first, index: b.hand[first]!, fromHand: true } : null;
}

export function isChoiceCandidate(s: GameState, cardId: string): boolean {
  return isInlineChoice(s) && s.choice?.kind === 'card' && mine(s.choice.player) && s.choice.candidates.includes(cardId);
}

/**
 * Core นี้คลิกเลือกได้ตอนนี้หรือไม่
 *  - โหมด Evolution: Core บนสปิริตอื่นของเจ้าของ
 *  - จ่ายคอสต์ระหว่างเอฟเฟกต์: Core ใน Reserve หรือบนการ์ดของผู้จ่าย
 *  - ปกติ: Core ที่ย้ายได้ใน Main Step
 */
/**
 * อัญเชิญหลายใบจากที่แสดง (choice multiSummon) บนกระดาน: เลือกการ์ดจากพัด → วาง Core / เลือกผู้รวมร่างทีละใบ → ลงพร้อมกัน
 *  - pick: กำลังเลือกการ์ด · place: กำลังจัดใบที่ index
 *  - plans: ใบที่จัดเสร็จแล้ว (cores = วางเป็นสปิริต, host = Brave รวมร่าง) · asSpirit: Brave ที่เลือกลงเป็นสปิริต
 */
export interface MultiPlan {
  phase: 'pick' | 'place';
  picks: string[];
  index: number;
  plans: Record<string, { cores: string[] } | { host: string }>;
  asSpirit: string[];
}
export const EMPTY_MULTI: MultiPlan = { phase: 'pick', picks: [], index: 0, plans: {}, asSpirit: [] };

/** ใบที่กำลังจัดในขั้น place (null = ไม่ได้จัดอยู่) */
export function multiCurrent(s: GameState, m: MultiPlan | null): string | null {
  if (s.choice?.kind !== 'multiSummon' || !m || m.phase !== 'place') return null;
  return m.picks[m.index] ?? null;
}

/** Core ที่วางให้ใบอื่นที่จัดไปแล้ว */
export function multiAssigned(s: GameState, m: MultiPlan | null): string[] {
  if (s.choice?.kind !== 'multiSummon' || !m) return [];
  const cur = multiCurrent(s, m);
  return Object.entries(m.plans).flatMap(([id, p]) => (id !== cur && 'cores' in p ? p.cores : []));
}

/** สปิริตที่ Brave ใบนี้รวมร่างได้ (ไม่ซ้ำกับใบอื่นที่จัดไว้) */
export function multiHosts(s: GameState, m: MultiPlan | null, braveId: string): string[] {
  const c = s.choice;
  if (c?.kind !== 'multiSummon' || !m) return [];
  const def = db.get(s.cards[braveId]!.cardNo);
  if (def.type !== 'brave') return [];
  const taken = new Set(Object.entries(m.plans).flatMap(([id, p]) => (id !== braveId && 'host' in p ? [p.host] : [])));
  return s.players[c.player].field.filter((id) => {
    return braveFitsHost(s, db, braveId, id) && braveRoom(s, db, id, braveId) && !taken.has(id);
  });
}

/** ใบที่กำลังจัดเป็น Brave ที่รอเลือกผู้รวมร่าง (ยังไม่ได้เลือกลงเป็นสปิริต) */
export function multiNeedsHost(s: GameState, m: MultiPlan | null): boolean {
  const cur = multiCurrent(s, m);
  // ต้องจ่ายคอสต์เพิ่ม (สิงโตควันม่วง): ลงเป็นสปิริตพร้อมเลือก Core (ไม่ถามผู้รวมร่าง)
  return !!cur && !m!.asSpirit.includes(cur) && multiTax(s, cur) === 0 && multiHosts(s, m, cur).length > 0;
}

/** BS10 สิงโตควันม่วง: Core ที่ต้องจ่ายเพิ่มก่อนวาง เมื่ออัญเชิญการ์ดนี้หลายใบพร้อมกันด้วยเอฟเฟกต์ */
export function multiTax(s: GameState, cardId: string): number {
  return effectSummonTax(s, db, cardId).cost;
}

/** สปิริตบนสนามนี้เป็นผู้รวมร่างที่คลิกได้ของ Brave ที่กำลังจัด */
export function isMultiHostCandidate(st: { state: GameState; multi: MultiPlan | null }, cardId: string): boolean {
  const cur = multiCurrent(st.state, st.multi);
  return !!cur && mine(st.state.choice?.player) && multiNeedsHost(st.state, st.multi) && multiHosts(st.state, st.multi, cur).includes(cardId);
}

/** Core ในรีเสิร์ฟสำหรับวางอัตโนมัติ n ดวง: Core ธรรมดาก่อน Soul Core (ไม่เอาที่ใช้ไปแล้ว) */
export function autoCores(s: GameState, player: PlayerId, n: number, exclude: string[] = []): string[] {
  const soulLast = (a: string, b: string) => Number(s.cores[a]!.isSoul) - Number(s.cores[b]!.isSoul);
  const reserve = [...s.players[player].reserve].filter((id) => !exclude.includes(id)).sort(soulLast);
  // ต่อด้วยคอร์บนการ์ดของเราที่รอออกจากสนาม (待機状態: จะกลับรีเสิร์ฟอยู่แล้ว · On Stage Q862 วางบนร่างที่อัญเชิญได้)
  // เบรฟคงอยู่ / ร่างแยก = รีเสิร์ฟเท่านั้น
  const c = s.choice;
  const reserveOnly = c?.kind === 'placeCores' && c.step.do === 'placeCores' && ((c.step.noSummon && !c.step.fieldCores) || c.step.clone);
  const seat = s.players[player].partner ? activeSeat(s, player) : null;
  // เบรฟคงอยู่ที่ร่างต้นอยู่ในสถานะรอ: ใช้คอร์บนร่างต้นนั้นได้ด้วย
  const stayHost = c?.kind === 'placeCores' && c.step.do === 'placeCores' && c.step.noSummon ? c.step.fromHost : undefined;
  const waiting = reserveOnly
    ? (stayHost && (s.depleting ?? []).includes(stayHost) ? s.cards[stayHost]!.cores.filter((id) => !exclude.includes(id)).sort(soulLast) : [])
    : (s.depleting ?? [])
        .filter((id) => {
          const card = s.cards[id];
          return !!card && card.owner === player && !card.waiting?.detached && (seat === null || seatOfCard(card) === seat);
        })
        .flatMap((id) => s.cards[id]!.cores)
        .filter((id) => !exclude.includes(id))
        .sort(soulLast);
  return [...reserve, ...waiting].slice(0, n);
}

export function canSelectCore(s: GameState, evolveCard: string | null, coreId: string, multi: MultiPlan | null = null): boolean {
  const core = s.cores[coreId];
  const loc = core ? locateCore(s, coreId) : null;
  if (!core || !loc || !mine(core.owner)) return false;
  // เซฟิโร-แอรีส Lv3: คอร์บนการ์ดที่ถูกล็อกใช้จ่าย/วางไม่ได้ (engine ปฏิเสธ)
  if ((s.choice || evolveCard) && loc.area === 'card' && coreTakeLock(s, db, loc.cardId)) return false;
  if (s.choice?.kind === 'multiSummon') {
    if (!multiCurrent(s, multi) || multiNeedsHost(s, multi) || multiAssigned(s, multi).includes(coreId)) return false;
    return core.owner === s.choice.player && loc.player === s.choice.player && (loc.area === 'reserve' || loc.area === 'card');
  }
  if (evolveCard) {
    const owner = s.cards[evolveCard]!.owner;
    return loc.area === 'card' && loc.player === owner && loc.cardId !== evolveCard && isSpiritLike(db.get(s.cards[loc.cardId]!.cardNo));
  }
  if (s.choice?.kind === 'payCost') {
    return core.owner === s.choice.player && loc.player === s.choice.player && (loc.area === 'reserve' || loc.area === 'card');
  }
  // อัญเชิญด้วยเอฟเฟกต์: Core ในรีเสิร์ฟ หรือบนการ์ดในสนามของผู้เลือก
  // เบรฟที่คงอยู่หลังร่างต้นออกจากสนาม: วาง Core จากรีเสิร์ฟเท่านั้น (กติกา 04 ข้อ 2.2)
  if (s.choice?.kind === 'placeCores') {
    const st = s.choice.step;
    const reserveOnly = st.do === 'placeCores' && !!((st.noSummon && !st.fieldCores) || st.clone);
    // เบรฟคงอยู่ที่ร่างต้นอยู่ในสถานะรอ: คอร์บนร่างต้นนั้นวางได้ด้วย
    const fromHost = st.do === 'placeCores' && !!st.noSummon && loc.area === 'card' && st.fromHost === loc.cardId;
    return core.owner === s.choice.player && loc.player === s.choice.player && (loc.area === 'reserve' || (loc.area === 'card' && (!reserveOnly || fromHost)));
  }
  return canMoveCore(s, coreId);
}

/** จำลอง [Evolution] (ไม่แก้ state จริง) */
export function simulateEvolve(s: GameState, cardId: string, cores: string[]): GameState | null {
  if (cores.length === 0) return null;
  const r = applyAction(s, { type: 'evolve', player: s.cards[cardId]!.owner, cardId, cores }, db);
  return r.ok ? r.state : null;
}

/** สปิริตของฝ่ายป้องกันที่ประกาศป้องกันได้ตอนนี้ (engine/advance.ts) */
export const blockCandidates = (s: GameState): string[] => engBlockCandidates(s, db);

/** Auto Pass (engine/advance.ts · เซิร์ฟเวอร์ห้องเกมใช้ตัวเดียวกัน) */
const autoAdvance = (s: GameState, events: GameEvent[]): GameState => engAutoAdvance(s, events, db);

// ---------------------------------------------------------------- FX

export type Fx =
  /** delay: ป้ายผู้ชนะรอให้แอนิเมชันทั้งหมดเล่นจบก่อน (ระหว่างรอนับเป็นแอนิเมชันที่ต้องเล่นให้จบ) */
  | {
      id: number;
      kind: 'banner';
      title: string;
      sub?: string;
      tone: 'turn' | 'step' | 'burst' | 'win' | 'mini';
      delay?: number;
      /** เจ้าของสเต็ป (ป้ายเล็ก / ป้ายสเต็ป: ฝั่งเราสีฟ้า / คู่แข่งสีแดง) */
      player?: PlayerId;
      /** ห้ามพลิกกระดานจนกว่าป้ายนี้จะแสดงจบ (END STEP) */
      holdView?: boolean;
    }
  /** ฉากจบเกม: สนามผู้แพ้แตก → VICTORY/DEFEAT → แผงสรุปผล (delay = รอแอนิเมชันก่อนหน้า, ระหว่างรอนับเป็นแอนิเมชันที่ต้องเล่นให้จบ) */
  | { id: number; kind: 'result'; winner: PlayerId; reason: EndReason; delay: number }
  /** BS30 Advent (煌臨): การ์ดจากมือ (from) ลอยขึ้นแล้วกระแทกลงซ้อนบนสปิริต cardId · oldCardNo = ร่างต้นที่ค้างให้เห็นจนกระแทก */
  | {
      id: number;
      kind: 'advent';
      cardId: string;
      cardNo: string;
      oldCardNo: string;
      foil?: Foil | undefined;
      oldFoil?: Foil | undefined;
      owner: PlayerId;
      delay: number;
      /** ช่วงกลาง (ms): การ์ด Advent กลางจอ (ADVENT_CENTER_MS) หรือเวลา Cut-in ของ X-Rare */
      mid: number;
      /** X-Rare ขึ้นไปที่เล่น Cut-in: ช่วงกลางไม่แสดงอะไร (Cut-in เล่นแทน) */
      cut?: boolean;
      /** X-Rare ขึ้นไป: แสงสีรุ้ง */
      xrare?: boolean;
    }
  /** BS30 Advent: ทิ้งการ์ดต้นทาง (ถอดการ์ดข้างใต้) → การ์ดเลื่อนออกจากใต้การ์ดบนสนาม แล้วบินลงแทรช */
  | { id: number; kind: 'advDetach'; cardId: string; hostNo: string; sourceNo: string; hostFoil?: Foil | undefined; sourceFoil?: Foil | undefined; owner: PlayerId; delay: number }
  /** ฉากเปิดเกม: READY → VS → โยนเหรียญ (heads = ด้านทอง: คนที่ดูจอนี้เริ่มก่อน) → วาร์ป → DUEL */
  | { id: number; kind: 'intro'; heads: boolean; left: IntroSide; right: IntroSide }
  /** กดจั่วใน Draw Step: การ์ดที่ลอยกลางจอพลิกเปิดหน้า (ลีลาตามระดับความหายาก DRAW_TIER[tier]) ก่อนบินเข้ามือ */
  | {
      id: number;
      kind: 'drawReveal';
      cardId: string;
      cardNo: string;
      rect: Rect;
      tier: number;
      delay: number;
      /** จั่วหลายใบใน Draw Step: ใบแรกถือพื้นมืดไว้ตลอดทั้งชุด (dimMs) · ใบถัดไปไม่วาดพื้นมืดซ้ำ (noDim) */
      dimMs?: number;
      noDim?: boolean;
    }
  /** FINAL BLOW: จังหวะที่ Life เป็น 0 (สโลว์โมชัน แสงวาบ รอยฟัน ฝั่งที่แพ้ร้าว) */
  | { id: number; kind: 'finalBlow'; loser: PlayerId; winner: PlayerId; delay: number; /** ไลฟ์หมดเพราะโจมตีตรง (มีจุดชน) · ไม่ใช่ = เอฟเฟกต์ → ฉากอยู่ที่ช่อง Life ของคนแพ้ */ direct?: boolean; /** ท่าปิดเกมเฉพาะใบ: ไม่มีรอยฟัน / เส้นความเร็ว / แสงขาวเต็มจอ */ finisher?: FinisherId }
  /**
   * แถบ "Final Blow !" สองข้างจอ: ประกาศโจมตีที่ถ้าไม่ถูกป้องกัน Life ของคู่แข่งจะเป็น 0 (นับเฉพาะความเสียหายจากการโจมตี)
   * ค้างไว้จนการต่อสู้นี้จบ (ถูกป้องกัน / ชนเข้า Life / ฉาก FINAL BLOW เล่นจบ)
   */
  | { id: number; kind: 'finalBlowBanner'; attackerId: string; delay: number }
  /** ธีมไอดอล (เผ่าดีว่า BS07): ON STAGE! / MY UNIT! / SOLO PART / โน้ตดนตรีตอนวาง-ทิ้งเพลง (ดู IdolFx.tsx) */
  | {
      id: number;
      kind: 'idol';
      variant: 'onStage' | 'myUnit' | 'soloPart' | 'notes' | 'notesBurst' | 'soulDrive' | 'seal' | 'unseal';
      /** seal / unseal: ผู้เล่นเจ้าของช่องไลฟ์ */
      lifeOf?: PlayerId;
      /** onStage: การ์ดที่ขึ้นเวทีเป็น X-Rare ขึ้นไป (ฉากฉบับ X-Rare แทน Cut-in) */
      special?: boolean;
      /** onStage (NewGen): ฉากขึ้นเวทีรวม Cut-in (เวลา ON_STAGE_CUT) */
      cutin?: boolean;
      cardId?: string;
      cardIds?: string[];
      title?: string;
      anchor?: string;
      rect?: Rect;
      delay: number;
      duration: number;
    }
  | {
      id: number;
      kind: 'summon';
      cardId: string;
      level: number;
      bp: number;
      /** เวลาบนไทม์ไลน์ของชุด (เสียง / จุดจบ) */
      delay: number;
      /** Cut-in ที่ตามหลัง Cut-in อื่นในชุดเดียวกัน: เวลารอนับจากตอนขึ้นเป็นอันแรกของคิว (อันก่อนหน้าเล่นจบ) · ไม่มี = ใช้ delay */
      wait?: number;
      special?: boolean;
      /** เบรฟที่อัญเชิญไปรวมร่างทันที: ชื่อผู้รวมร่าง (bp = BP+ ที่ให้) */
      braveOnto?: string;
      /** BS30 Advent (X-Rare ขึ้นไป): ชื่อการ์ดต้น Advent ที่ถูกซ้อนทับ */
      advent?: string;
      /** BS35 ก็อด-เซคส์ -รูปแบบจุดจบ-: สลับจากมือ (ไม่ใช่การอัญเชิญ) · ชื่อการ์ดบนสนามที่ถูกสลับออก */
      swapFrom?: string;
      /** ธาตุของเสียง Cut-in (สีแรกของการ์ด · เผ่าดีว่า = ไม่มี) */
      element?: AttackElement;
      /** เผ่าดีว่า: เสียง Cut-in ธีมเวทีไอดอล (cutinIdol) */
      idol?: true;
    }
  | { id: number; kind: 'activate'; cardId: string; label: string; text: string; delay: number }
  /** การ์ดบนสนามที่เอฟเฟกต์ทำงาน: ยกขึ้น + เรืองแสง ก่อนผลของเอฟเฟกต์จะเกิด */
  | {
      id: number;
      kind: 'cardActivate';
      cardId: string;
      delay: number;
      duration: number;
      hand?: boolean;
      brave?: boolean;
      /** เอฟเฟกต์ของการ์ดใน Trash (เช่น เมื่อถูกทำลาย): ยกขึ้นจากช่อง Trash */
      trash?: PlayerId;
      /**
       * ตำแหน่งบนสนามก่อน action นี้: การ์ดที่ยังอยู่บนสนามตอนเอฟเฟกต์ทำงาน แต่ออกจากสนามทีหลังในชุดเดียวกัน
       * (เช่น ผู้ป้องกันที่ "เมื่อป้องกัน" ทำงานแล้วแพ้การต่อสู้) ใน DOM ไม่มีการ์ดใบนี้แล้ว จึงยกขึ้นจากตำแหน่งนี้แทน
       */
      rect?: Rect;
      /** การ์ดที่ออกจากสนามแล้วแต่ยังรอลงแทรช: ยกขึ้นจาก WaitingCard (ไม่มีบนจอ = ใช้ rect) */
      waiting?: boolean;
      /** การ์ดบนสนามนอนอยู่ (เสื่อมสภาพ) ณ จังหวะที่เอฟเฟกต์ทำงาน */
      lying?: boolean;
      /** ไร้ผล (สูญเสียเอฟเฟกต์): ท่าเดียวกับเอฟเฟกต์ทำงาน แต่ไฟช็อตภายในการ์ด + เป็นสีเทา (NegateFx.tsx) */
      negated?: boolean;
      /** หลายใบพร้อมกัน: ยกน้อย (การ์ดข้างกันไม่ทับกัน) */
      group?: boolean;
    }
  /**
   * เมจิก / เบิร์ส (Spell Stage): ยกขึ้นจากมือเหนือการ์ดใบอื่น (มือที่คว่ำ = พลิกหงายก่อน) หรือพลิกหงายที่ช่อง Burst
   * → ไปค้างที่เวทีข้างกระดาน (ตำแหน่งเดียวกับใบล่าสุดของกอง Chain) เรืองแสงทุกครั้งที่เอฟเฟกต์ทำงาน (pulses)
   * → ค้างจนผลของการ์ดเล่นจบ (end) แล้วค่อยลง Trash / ลงสนาม (field: การ์ดบินจากเวทีลงสนามแทน) / ค้างรอผู้เล่นเลือก (stay: SpellStage แสดงต่อ)
   * เวลาทั้งหมดนับจากต้นไทม์ไลน์ของ action นี้
   */
  | {
      id: number;
      kind: 'spell';
      cardId: string;
      owner: PlayerId;
      tone: 'main' | 'flash' | 'burst';
      from: 'hand' | 'burst' | 'stage';
      fromRect?: Rect;
      delay: number;
      pulses: number[];
      end: number;
      /** outside = BS28 Accel จบ: ไปวางโซนนอกมือ */
      exit: 'trash' | 'field' | 'stay' | 'song' | 'outside';
      /** BS28 Accel: การ์ดยังอยู่ในมือ (จบแล้วอาจไปอยู่นอกมือแล้ว) = ร่ายตรงช่องเดิมในมือ (fromRect) */
      accel?: boolean;
    }
  /** เอฟเฟกต์หลายอันทำงานพร้อมกัน: แสดงการ์ดเรียงพร้อมเลขลำดับและโซ่ (CHAIN → RESOLVE) */
  | { id: number; kind: 'chain'; cardIds: string[]; delay: number; duration: number }
  /** การ์ดที่เอฟเฟกต์ทำงานเสร็จ บินเข้าไปต่อท้ายแถบ Chain (index = ลำดับใน Chain) */
  | { id: number; kind: 'chainAdd'; cardId: string; index: number; delay: number; /** กอง Chain ณ จังหวะนั้น (Chain 1 ถึงใบนี้) */ stack: { cardId: string; player: PlayerId }[] }
  /** การ์ดที่เปิดจากเด็คเรียงเป็นพัด (หลังเลือก: ใบที่เลือกยกขึ้นก่อนบินขึ้นมือ / ที่เหลือบินลง Trash) */
  | { id: number; kind: 'reveal'; owner: PlayerId; cardIds: string[]; chosen: string | null; delay: number; duration: number; title?: string; /** หน้าการ์ดตอนเปิด (เซิร์ฟเวอร์ปิดหน้าใน state ถัดไป) */ faces?: Faces }
  /**
   * ฉาก U Trigger: อัลติเมทต้นเหตุทางซ้าย → การ์ดใบบนสุดเด็คคู่แข่งบินมาพลิกหงาย → เทียบคอสต์ → ตรา HIT!/GUARD
   * (Double U Trigger = 2 ใบ) → ป้าย CRITICAL HIT / DOUBLE HIT → การ์ดบินลงแทรช (owner = เจ้าของเด็ค)
   */
  | {
      id: number;
      kind: 'uTrigger';
      cardId: string;
      cardNo: string;
      ultCost: number;
      owner: PlayerId;
      cards: { cardId: string; cardNo: string; cost: number; hit: boolean }[];
      bonus?: 'critical' | 'double';
      delay: number;
    }
  /** การ์ดถูกทิ้งจากเด็ค: บินออกมาเรียงหงายทีละใบ ค้างไว้ครู่หนึ่ง แล้วแตกทีละใบลง Trash (owner = เจ้าของเด็ค) */
  | { id: number; kind: 'mill'; owner: PlayerId; cardIds: string[]; delay: number; /** ทิ้งจากมือ: บินออกจากตำแหน่งในมือ (ไม่ใช่เด็ค) */ fromHand?: Record<string, Rect>; title?: string }
  /** เส้นเล็งจากการ์ดต้นเอฟเฟกต์ไปยังเป้าหมายที่เลือก */
  | { id: number; kind: 'target'; sourceId: string; targetId: string; delay: number; duration: number }
  /**
   * เอฟเฟกต์ถูกทำให้ไร้ผล (Negate) · ดู NegateFx.tsx
   * เมจิค/เบิร์สไร้ผล: ไฟช็อตภายในการ์ดที่เวที แล้วการ์ดเป็นสีเทา (การ์ดบนสนามสูญเสียเอฟเฟกต์ = cardActivate.negated)
   */
  | { id: number; kind: 'negate'; cardId: string; bySource?: string; delay: number; duration: number }
  /** ตัวเลขดาเมจใหญ่กลางฝั่งที่เสียไลฟ์ (big = โดนโจมตีตรง มีรัศมีแตกกระจาย) */
  /** big = โจมตีตรงเข้า Life (ระเบิด) · lethal = ครั้งที่ทำให้ Life หมด (ระเบิดใหญ่มาก ไม่ว่าจากการโจมตีหรือเอฟเฟกต์) */
  | { id: number; kind: 'damage'; player: PlayerId; amount: number; big: boolean; lethal?: boolean; /** ท่าปิดเกมเฉพาะใบ: โทนระเบิด + จังหวะตาม FINISHER_BLAST */ finisher?: FinisherId; delay: number }
  | { id: number; kind: 'float'; anchor: string; /** ตำแหน่งก่อน action: ใช้เมื่อการ์ดที่ป้ายเกาะออกจากสนามไปในชุดเดียวกัน */ rect?: Rect; /** ป้าย BP หลายใบขึ้นพร้อมกัน: ตัวเล็กลง ไม่ทับกัน */ small?: true; text: string; tone: 'bad' | 'good'; delay?: number; /** เสียงแทนเสียงประจำ tone */ sound?: SfxName }
  /**
   * การ์ดบินจากจุดหนึ่งไปอีกจุด: from = ตำแหน่งที่จับไว้ก่อน action (หรือ selector), to = selector ปลายทาง หรือ 'center'
   * ระหว่างบิน การ์ดจริงที่ปลายทางถูกซ่อน (hideTarget)
   */
  | {
      id: number;
      kind: 'fly';
      cardId: string;
      from: Rect | string | null;
      to: string;
      /** ตำแหน่งปลายทางสำรองเมื่อหา to ไม่เจอ (การ์ดที่ลงสนามแล้วออกไปใน action เดียวกัน เช่น Kagemusha) */
      toRect?: Rect;
      /** move = ย้ายโซน (ลง Trash / ขึ้นมือ / เซ็ท Burst), shrink = ย่อลงกลางปลายทาง (ช่อง Trash) */
      /** equip / detach / link / unlink / glide = สวม-ถอดเบรฟ และอิมาจิน (ท่าใน newgen/bravePose.ts) · via = ผู้รวมร่าง / อิมาจินที่เส้นพลังผูกอยู่ */
      /** split = Bunshin: ร่างแยกหลุดออกจากสปิริตต้นทาง (from) เป็นเงาโปร่งแสงแล้วกลายเป็นการ์ดคว่ำที่ช่องใหม่ */
      mode: 'draw' | 'play' | 'magic' | 'burst' | 'move' | 'split' | BraveMotion;
      /** (split) การ์ดต้นทางที่ใช้ Bunshin: ภาพเงาตอนหลุดออกมา */
      sourceId?: string;
      /** (split) ด้านที่ร่างแยกหลุดออกจากร่างต้น (บนจอ): 1 = ขวา, -1 = ซ้าย */
      side?: 1 | -1;
      /** (equip ฯลฯ) ผู้รวมร่าง / อิมาจิน */
      via?: string;
      /** (equip ฯลฯ) เบรฟที่กำหนดสีเส้นพลัง (ไม่ระบุ = การ์ดที่เคลื่อน) */
      braveId?: string;
      /** มุมหมุนตอนเริ่ม (การ์ดที่นอนอยู่บนสนาม = 90) แล้วค่อยตั้งตรงระหว่างบิน */
      fromRotate?: number;
      shrink?: boolean;
      /** บินแบบคว่ำ (เซ็ท Burst) */
      faceDown?: boolean;
      /** ลงสนามแบบหนักหน่วงเป็นพิเศษ (M ขึ้นไป) */
      heavy?: boolean;
      /** R: แสงสีฟ้าแวบตอนกระแทกพื้น */
      rare?: boolean;
      timing?: 'main' | 'flash';
      /** เสียงตอนการ์ดถึงปลายทาง (แทนเสียงประจำ mode) */
      landSound?: SfxName;
      /** ออกจากสนามแบบหงาย แล้วค่อยพลิกคว่ำกลางทาง (กลับขึ้นมือที่อีกฝ่ายมองไม่เห็น) */
      revealFirst?: boolean;
      /** revealFirst: หงายเกือบตลอดทาง พลิกคว่ำตอนใกล้ถึงมือ (การ์ดจากแทรช = ข้อมูลเปิด) */
      revealLate?: boolean;
      /** (draw) ต่อจากการ์ดที่พลิกเปิดหน้ากลางจอ: เริ่มทึบเต็มที่ */
      fromReveal?: boolean;
      /** faceDown: เริ่มหงาย (เฉพาะคนที่เห็นการ์ดใบนี้ในมือ) แล้วพลิกคว่ำกลางทาง (เซ็ท Burst) */
      flipMid?: boolean;
      delay: number;
      hideTarget: boolean;
    }
  /** การ์ดขยับเข้าหาเป้าหมายเล็กน้อยแล้วกลับ (ตอนประกาศโจมตี) */
  | { id: number; kind: 'lunge'; cardId: string; target: string; delay: number; max: number }
  /**
   * ตัดสินการต่อสู้: ผู้โจมตีวิ่งไปชนเป้าหมาย (ผู้ป้องกัน หรือตัวผู้เล่นเมื่อโจมตีเข้า Life) แล้ววิ่งกลับ
   * dies = ผู้โจมตีแพ้: กระเด็นกลับที่เดิม แล้วค่อยเล่นภาพถูกทำลายที่ช่องของตัวเอง
   */
  | {
      id: number;
      kind: 'charge';
      cardId: string;
      cardNo: string;
      from: Rect;
      target: Rect | string;
      /** ท่าของการ์ดก่อนวิ่ง / หลังกลับ (นอน = เสื่อมสภาพ) */
      fromExhausted: boolean;
      /** เริ่มจากท่านอนแต่กรอบ from เป็นกรอบตั้งตรง (นอนลงไปแล้วตอนประกาศโจมตีใน action เดียวกัน) */
      startLying?: boolean;
      toExhausted: boolean;
      dies: boolean;
      /** โจมตีเข้า Life ตรง ๆ: สีของ Gem Symbol ทั้งหมด (ตัวเอง + Brave + ที่ได้เพิ่ม) ลอยออกมาพุ่งชนไปพร้อมกัน */
      gems?: string[];
      /** เสียงวิ่งชนตามสีผู้โจมตี (ถูกป้องกันเท่านั้น) · explode = มีผู้ป้องกันถูกทำลายจากการชน (เล่นเสียงระเบิดท้ายไฟล์ ไม่งั้นตัดทิ้ง) */
      sound?: { name: AttackSfx; explode: boolean };
      /** FX ธาตุของการโจมตี (ElementFx.tsx) · ไม่มี = ไม่มีสี (FX แบบเดิม) */
      element?: AttackElement;
      big?: boolean;
      /** ผู้ป้องกันถูกทำลายจากการชน (Big = ภาพการ์ดถูกทำลายเฉพาะธาตุ) */
      kill?: boolean;
      /** ท่าปิดเกมเฉพาะใบ (finishers.ts) แทนท่าพุ่งชน · limbs = สีอิมาจินที่รวมร่างแต่ละฝั่ง */
      finisher?: { id: FinisherId; limbs: { left?: string; right?: string }; hits?: number; /** ไลฟ์ที่เหลือก่อนโดน (เป้าของฉาก: LifeTarget) */ life: number; soulLife: boolean; /** ศรทะลวงดารา: การ์ดที่เอฟเฟกต์เดียวกันทำลาย = เป้าแรกของศร (ฉากวาดการ์ดนี้เองแทนภาพถูกทำลาย) */ victim?: { cardNo: string; foil?: Foil | undefined; owner: PlayerId; rect: Rect } };
      delay: number;
    }
  /**
   * อิมาจินเบรฟส่งพลังให้ผู้รวมร่างที่โจมตี (ก่อนวิ่งชน): อิมาจินเรืองแสงอยู่ที่เดิม สายพลัง + ลูกแสงไหลไปหาผู้โจมตี
   * strong = เอฟเฟกต์ของอิมาจินทำงานในการโจมตีนี้ (ลูกแสงมากขึ้น/สว่างขึ้น)
   */
  | { id: number; kind: 'imaginePower'; imagineId: string; hostId: string; side: 'left' | 'right'; color: string; bp: number; strong: boolean; delay: number }
  /** การ์ดในแถวสนามขยับจากที่เดิมไปที่ใหม่ (สวม/ถอดเบรฟทำให้แถวกว้างขึ้น/แคบลง) · from = ตำแหน่งก่อน action ต่อรหัสการ์ด */
  | { id: number; kind: 'fieldShift'; from: Record<string, Rect>; except: string[]; delay: number }
  /** ภาพการ์ดที่ออกจากสนามไปแล้ว: แตกกระจาย (ถูกทำลาย) หรือจางหาย (สูญสลาย) */
  | {
      id: number;
      kind: 'ghost';
      cardId: string;
      owner: PlayerId;
      /** ลำดับในแถว Spirit เดิม (เว้นช่องว่างไว้จนภาพแตกจบ การ์ดอื่นจะได้ไม่เลื่อนมาทับ) */
      slot: number;
      cardNo: string;
      rect: Rect;
      mode: 'destroy' | 'deplete';
      /** ไม่แสดงอะไรจนถึงเวลาเริ่ม (ผู้โจมตีที่แพ้: ระหว่างนั้นภาพวิ่งชนยังเล่นอยู่) */
      hiddenUntilStart?: boolean;
      /** แสดงตั้งตรงเสมอ (ภาพการ์ดถูกทิ้งจากเด็ค: ให้อ่านง่ายไม่ว่าฝั่งไหน) */
      upright?: true;
      /** การ์ดที่นอนอยู่ถูกฟื้นสภาพก่อนออกจากสนามใน action เดียวกัน (เช่น ประตูปราสาทบุปผาเหลือง): ลุกขึ้นตั้งตรงตอนนี้ (ms) แล้วค่อยแตก */
      refreshAt?: number;
      /** ผู้ป้องกันที่ถูกการโจมตีแบบ Big ทำลาย: ภาพการ์ดถูกทำลายเฉพาะธาตุ (ElementFx.tsx · ธาตุที่ยังไม่มี = ภาพแตกแบบเดิม) */
      element?: AttackElement;
      /** รูปทรงเสียงระเบิดในไฟล์เสียงวิ่งชน (ms นับจากจังหวะแตก GHOST_MS.destroyBreak): ภาพเดินตามเสียง · ดู elementGhostTimes */
      boom?: BoomShape;
      /** ทิศที่ถูกชน (เวกเตอร์หน่วยบนจอ: จากผู้โจมตีไปผู้ป้องกัน) · การ์ดกระเด็น/เอียงตามทิศนี้ */
      push?: [number, number];
      /** ผู้ป้องกันที่แพ้: ภาพแตกเริ่มช้ากว่าจังหวะชนกี่ ms (เลื่อนให้ตรงเสียงระเบิด) · รอยร้าวขึ้นตอนชน = ก่อนเริ่มภาพเท่านี้ */
      hitLead?: number;
      /** ไม่เล่นเสียงแตก (impact/shatter): เสียงวิ่งชนมีเสียงแตกในตัวแล้ว (ATTACK_CUES.noShatter) */
      noShatter?: true;
      delay: number;
    };
type FxInput = Fx extends infer T ? (T extends Fx ? Omit<T, 'id'> : never) : never;

export type Rect = { x: number; y: number; w: number; h: number };

/** จับตำแหน่งการ์ด/ช่องบนจอก่อน action เพื่อให้แอนิเมชันบินจากที่เดิมได้แม้การ์ดย้ายโซนไปแล้ว */
/**
 * ตำแหน่งบนจอของการ์ด: จุดกึ่งกลางตามที่เห็นจริง แต่ขนาดตาม layout (ไม่นับ transform)
 * การ์ดในมือแบบพัดถูกหมุน/ยก ขนาดจาก getBoundingClientRect จะเป็นกรอบรอบการ์ดที่เอียง ทำให้สัดส่วนเพี้ยน
 */
export function layoutRect(el: Element | null): Rect | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width <= 0) return null;
  // กล่องที่บินด้วย transform (placeBox ใน Fx.tsx): offsetWidth = ขนาดอ้างอิง ไม่ใช่ขนาดที่เห็น → ใช้กรอบที่เห็นจริง
  if (el instanceof HTMLElement && el.dataset.fxBox) return { x: r.left, y: r.top, w: r.width, h: r.height };
  let k = fieldScaleOf(el);
  // กระดานเอียง (ตั้งค่า → เอียงกระดาน): ฝั่งไกลดูเล็กลง ฝั่งใกล้ดูใหญ่ขึ้น → ปรับขนาดตามที่เห็นจริง
  // ใช้อัตราส่วนพื้นที่กรอบ (ไม่ขึ้นกับการหมุน 90° ของการ์ดเสื่อมสภาพ) จำกัดช่วงกันค่าแปลกตอนการ์ดหมุนเฉียง
  if (el instanceof HTMLElement && el.offsetWidth > 0 && el.offsetHeight > 0 && el.closest('.board-tilt.tilted')) {
    const ratio = Math.sqrt((r.width * r.height) / (el.offsetWidth * el.offsetHeight * k * k));
    k *= Math.min(1.1, Math.max(0.85, ratio));
  }
  const w = el instanceof HTMLElement && el.offsetWidth > 0 ? el.offsetWidth * k : r.width;
  const h = el instanceof HTMLElement && el.offsetHeight > 0 ? el.offsetHeight * k : r.height;
  return { x: r.left + r.width / 2 - w / 2, y: r.top + r.height / 2 - h / 2, w, h };
}

/** อัตราย่อของการ์ดบนกระดาน (offsetWidth ไม่นับ transform): แถว Spirit ที่การ์ดเยอะ × กระดานที่ย่อให้พอดีจอ (BoardFit ใน App.tsx) */
export function fieldScaleOf(el: Element): number {
  const k = Number(el.closest<HTMLElement>('[data-field-scale]')?.dataset.fieldScale);
  const fit = Number(el.closest<HTMLElement>('[data-board-fit]')?.dataset.boardFit);
  return (k > 0 ? k : 1) * (fit > 0 ? fit : 1);
}

/**
 * ช่องสมมติบนสนามของการ์ดที่ลงสนามแล้วออกจากสนามไปใน action เดียวกัน (เช่น Kagemusha ที่ลงมารับเอฟเฟกต์แล้วถูกทำลาย)
 * ใน state สุดท้ายไม่มีช่องของการ์ดใบนี้ → วางต่อท้ายสปิริตตัวสุดท้ายของเจ้าของ (ฝั่งคู่แข่งหมุน 180° = ต่อไปทางซ้ายของจอ)
 */
function virtualFieldRect(prev: GameState, owner: PlayerId, rects: Record<string, Rect>): Rect | null {
  if (typeof document === 'undefined') return null;
  const mat = layoutRect(document.querySelector(`[data-mat="${owner}"]`));
  const anyCard = Object.entries(rects).find(([k]) => k.startsWith('field:'))?.[1];
  const w = anyCard?.w ?? 112;
  const h = anyCard?.h ?? 156;
  const spirits = prev.players[owner].field.filter((id) => db.get(prev.cards[id]!.cardNo).type !== 'nexus' || !!nexusSpiritOf(prev, db, id)).map((id) => rects[`field:${id}`]).filter((r): r is Rect => !!r);
  const top = mat ? mat.y + mat.h / 2 < window.innerHeight / 2 : false;
  if (spirits.length === 0) return mat ? { x: mat.x + mat.w / 2 - w / 2, y: mat.y + mat.h / 2 - h / 2, w, h } : null;
  const dir = top ? -1 : 1;
  const edge = dir > 0 ? spirits.reduce((a, b) => (b.x > a.x ? b : a)) : spirits.reduce((a, b) => (b.x < a.x ? b : a));
  return { x: edge.x + dir * (edge.w + 12), y: edge.y, w, h };
}

/** ช่อง Burst ของที่นั่งเจ้าของการ์ด (2VS2 แต่ละคนมีช่องของตัวเอง) */
export const burstSeatSel = (s: GameState, player: PlayerId, cardId?: string) => `[data-burst-seat="${player}:${(cardId && s.cards[cardId]?.seat) || 0}"]`;
const burstRect = (rects: Record<string, Rect>, s: GameState, player: PlayerId, cardId?: string): Rect | undefined =>
  rects[`burstSeat:${player}:${(cardId && s.cards[cardId]?.seat) || 0}`] ?? rects[`burst:${player}`];

function snapRects(): Record<string, Rect> {
  const out: Record<string, Rect> = {};
  if (typeof document === 'undefined') return out;
  const grab = (sel: string, key: (el: HTMLElement) => string) => {
    document.querySelectorAll<HTMLElement>(sel).forEach((el) => {
      const r = layoutRect(el);
      if (r) out[key(el)] = r;
    });
  };
  grab('[data-hand-card]', (el) => `hand:${el.dataset.handCard}`);
  grab('[data-song-card]', (el) => `song:${el.dataset.songCard}`);
  grab('[data-field-card] > div:first-child', (el) => `field:${el.parentElement!.dataset.fieldCard}`);
  grab('[data-burst-card]', (el) => `burst:${el.dataset.burstCard}`);
  grab('[data-burst-seat]', (el) => `burstSeat:${el.dataset.burstSeat}`);
  grab('[data-brave-card]', (el) => `brave:${el.dataset.braveCard}`);
  grab('[data-trash]', (el) => `trash:${el.dataset.trash}`);
  return out;
}

let fxSeq = 0;
const who = (p: PlayerId) => (p === 'p1' ? i18n.t('ผู้เล่น 1') : i18n.t('ผู้เล่น 2'));
const effectText = (cardNo: string, i: number) => {
  const def = db.get(cardNo);
  return cardEffectText(def, i, (def.effects as TextEffect[])[i]?.text ?? '');
};

/** เวลาของแต่ละช่วงในไทม์ไลน์ (ms) */
/**
 * ผู้โจมตีที่แพ้: ถูกกระแทกกระเด็นกลับมาหยุดที่สัดส่วนนี้ของระยะวิ่ง แล้วแตกตรงนั้น (Charge ใน Fx ใช้ค่าเดียวกัน)
 * 0 = เด้งกลับถึงช่องเดิมบนสนาม (เดิม 0.5 หยุดค้างกลางทางทับแถบกลางจอ)
 */
export const CHARGE_KNOCK = 0;

/** ตำแหน่งที่ผู้โจมตีที่แพ้แตก: การ์ดตั้งตรง ณ จุดที่กระเด็นกลับมาหยุด */
export function chargeKnockRect(from: Rect, fromExhausted: boolean, target: Rect): Rect {
  const w = fromExhausted ? from.h : from.w;
  const h = fromExhausted ? from.w : from.h;
  const cx = from.x + from.w / 2;
  const cy = from.y + from.h / 2;
  const tx = target.x + target.w / 2 - cx;
  const ty = target.y + target.h / 2 - cy;
  const len = Math.hypot(tx, ty) || 1;
  const k = (CHARGE_KNOCK * Math.max(0, len - h * 0.45)) / len;
  return { x: cx + tx * k - w / 2, y: cy + ty * k - h / 2, w, h };
}

/** Spell Stage (ms): intro = ยก/พลิก→เวที→เรืองแสง, glow = จังหวะเรืองแสงครั้งแรก, pulse = เรืองแสงซ้ำ, exit = ลงจากเวทีเข้า Trash */
/** Spell (ms): ยก/พลิกตรงที่เดิม → เรืองแสงตรงนั้น (ไม่วิ่งไปกลางจอ) */
export const CAST_MS = { intro: 1150, lift: 420, arrive: 420, glow: 450, pulse: 1100, exit: 520, rise: 300, rest: 450 } as const;

/** ความยาว cut-in อัญเชิญ (X / XX·XV) ใช้ทั้งไทม์ไลน์และตัวแอนิเมชันใน Fx */
/** สัดส่วนจังหวะทุบของฉาก Cut-in (ดู CUTIN_SLAM) */
const CUTIN_SLAM_RATIO = 0.1;
/** ฉากนำก่อน Cut-in (เจ้าของโปรเจกต์ 2026-12-19 เลือกแบบ A): เจ็มสีของการ์ดก่อตัวกลางจอ เต้น 2 จังหวะ แล้วแตกเข้าฉาก (Fx.tsx CutInLead) · ความยาวของชั้นฉากนำ */
export const CUTIN_LEAD = 560;
/** จังหวะที่เจ็มแตก (ms นับจากต้นฉากนำ) = จังหวะที่การ์ดทุบในฉาก Cut-in (เจ้าของโปรเจกต์: เจ็มแตกแล้วการ์ดต้องมาทันที) */
export const CUTIN_SHATTER = Math.round(CUTIN_LEAD * 0.74);
/** ความยาวฉาก Cut-in เอง (ไม่รวมฉากนำ) */
export const CUTIN_SCENE = { normal: 2500, special: 3300 } as const;
/** ฉาก Cut-in เริ่มใต้ชั้นฉากนำ (ซ่อนหลังจอมืด) เร็วพอให้จังหวะทุบตรงกับเจ็มแตก */
export function cutinLeadIn(special?: boolean): number {
  return Math.max(0, CUTIN_SHATTER - Math.round((special ? CUTIN_SCENE.special : CUTIN_SCENE.normal) * CUTIN_SLAM_RATIO));
}
/** จังหวะเสียงของฉากนำ (ms นับจากต้นฉากนำ · ตรงกับคีย์เฟรมเจ็มใน CutInLead: โผล่ 0 · เต้นครั้งที่ 1 / 2 เริ่มพองที่ 0.28 / 0.46 · แตก = CUTIN_SHATTER) */
export const CUTIN_GEM_CUES = { form: 0, pulse1: Math.round(CUTIN_LEAD * 0.29), pulse2: Math.round(CUTIN_LEAD * 0.47) } as const;
/** เสียงเจ็มแตก: ดังก่อนจังหวะทุบกี่ ms · หยุดที่วินาทีนี้ของไฟล์ (เฟดออก 0.1 วิก่อนถึง = เงียบราว 90ms หลังทุบ) */
const CUTIN_GEM_SHATTER_LEAD = 60;
const CUTIN_GEM_SHATTER_STOP = 0.22;
/** ความยาวทั้งหมด = ช่วงก่อนฉาก Cut-in เริ่ม + ฉาก Cut-in */
export const CUTIN_MS = { normal: cutinLeadIn(false) + CUTIN_SCENE.normal, special: cutinLeadIn(true) + CUTIN_SCENE.special } as const;
/** จังหวะที่การ์ดทุบกลางจอใน cut-in (สัดส่วนของความยาว): ก่อนหน้า = ชาร์จพลัง, ตรงนี้ = แสงวาบ/คลื่น/จอสั่น */
// 0.17 → 0.1 → 0.06 (เจ้าของโปรเจกต์ 2026-12-18 สองรอบ): ช่วงชาร์จสั้นลง = ทุบ + SFX ธาตุเริ่มเร็วขึ้น (ปกติ 425 → 250 → 150ms · XX/XV 200ms)
// → 0.1 (เจ้าของโปรเจกต์ 2026-12-19: ช่วงต้นเร็วไป ให้ช้าลงหน่อย · ปกติ 250ms · XX/XV 330ms)
export const CUTIN_SLAM = CUTIN_SLAM_RATIO;
/** เวลาที่การ์ดทุบ นับจากต้น Cut-in (รวมฉากนำ) · ใช้กับเสียง/เพลง ace/จอสั่น */
export function cutinSlamAt(special?: boolean): number {
  return cutinLeadIn(special) + Math.round((special ? CUTIN_SCENE.special : CUTIN_SCENE.normal) * CUTIN_SLAM);
}

/**
 * ตำแหน่งเบรฟที่รวมร่าง (ใบที่ bi จากทั้งหมด n ใบ): สลับขวา/ซ้าย แล้วเรียงเป็นแถวลงมา
 * (ชีรุรวมร่างได้ 3 ใบขึ้นไป: ใบที่ 3 ไม่ซ้อนทับใบแรก) · top = ระยะจากขอบบนการ์ด (rem)
 */
/**
 * ตำแหน่งเบรฟที่รวมร่าง (เจ้าของโปรเจกต์กำหนด): การ์ดเบรฟตั้งตรงอยู่ "หลัง" ผู้รวมร่าง จุดศูนย์กลางอยู่ที่มุม/ขอบของการ์ดตามที่เห็นบนจอ
 *  1 = บนขวา · 2 = บนซ้าย · 3 = ล่างขวา · 4 = ล่างซ้าย · 5 = กลางขวา · 6 = กลางซ้าย (7 ขึ้นไป = วนซ้ำ เยื้องเข้าด้านใน)
 *  เสื่อมสภาพ = เบรฟนอนอยู่ที่ตำแหน่งเดิมบนจอ (ไม่ย้ายตามมุมของผู้รวมร่าง) · มากกว่า 4 ใบ = การ์ดเล็กลงตามจำนวน
 * ax / ay = จุดศูนย์กลางเป็น % ของกรอบการ์ดที่เห็น, scale = ขนาดเทียบการ์ด, z = ลำดับซ้อน
 */
export function braveScale(n: number): number {
  return n <= 4 ? 0.8 : Math.max(0.52, 0.8 - 0.07 * (n - 4));
}
const BRAVE_ANCHORS: [number, number][] = [[100, 0], [0, 0], [100, 100], [0, 100], [100, 50], [0, 50]];
export function braveSlot(bi: number, n: number): { ax: number; ay: number; right: boolean; scale: number; z: number } {
  const [x, y] = BRAVE_ANCHORS[bi % 6]!;
  const layer = Math.floor(bi / 6);
  const inX = x === 0 ? layer * 12 : -layer * 12;
  return { ax: x + inX, ay: y, right: x > 50, scale: braveScale(n), z: bi < 4 ? 0 : -1 };
}
/** ที่ที่เบรฟยื่นออกนอกกรอบการ์ดที่เห็น (rem): ซ้าย / ขวา / บน / ล่าง · การ์ดตั้ง 7×10rem, นอน 10×7rem */
export function braveExtent(n: number, exhausted = false): { left: number; right: number; top: number; bottom: number } {
  if (n <= 0) return { left: 0, right: 0, top: 0, bottom: 0 };
  const s = braveScale(n);
  const bw = s * (exhausted ? 10 : 7);
  const bh = s * (exhausted ? 7 : 10);
  const used = Array.from({ length: Math.min(n, 6) }, (_, i) => BRAVE_ANCHORS[i]!);
  return {
    left: used.some(([x]) => x === 0) ? bw / 2 : 0,
    right: used.some(([x]) => x === 100) ? bw / 2 : 0,
    top: used.some(([, y]) => y === 0) ? bh / 2 : 0,
    bottom: used.some(([, y]) => y === 100) ? bh / 2 : 0,
  };
}

/**
 * ระยะเวลาวิ่งชนทั้งหมด (ลุกขึ้น → ค่อย ๆ ถอยชาร์จพลัง → พุ่งเร็ว → ชน → กลับ)
 * CHARGE_WIND = สัดส่วนเวลาที่ถอยสุดแล้วเริ่มพุ่ง · CHARGE_HIT = สัดส่วนเวลาที่ชน (เวลาจริง: ไทม์ไลน์ของการ์ดเป็นเส้นตรง แต่ละช่วงมี easing ของตัวเอง)
 */
export const CHARGE_MS = 1700;
export const CHARGE_WIND = 0.44;
export const CHARGE_HIT = 0.49;

/** กดจั่วใน Draw Step: เวลาพลิกเปิดหน้าการ์ด (ms) · 420 → 300 → 200 (เจ้าของโปรเจกต์ขอเร็วขึ้นสองรอบ 2026-12-17) */
export const DRAW_FLIP_MS = 200;
/**
 * ลีลาเปิดหน้าการ์ดที่จั่วตามระดับความหายาก (index = drawTier(rank))
 * ms = เวลาทั้งหมดก่อนบินเข้ามือ · scale = ขยายจากการ์ดที่ลอยอยู่ · glow/rings = วงแสง · rays = รัศมีหมุน · sparkles = ประกาย
 */
export interface DrawTierFx {
  ms: number;
  scale: number;
  glow?: string;
  rings: number;
  rays?: string;
  sparkles: number;
  rainbow?: boolean;
  flash?: boolean;
  sound?: SfxName;
}
export const DRAW_TIER: DrawTierFx[] = [
  // C / U · พลิกเร็ว (DRAW_FLIP_MS 200) แต่ค้างให้ดูนานขึ้น (เจ้าของโปรเจกต์ 2026-12-17: 440… จบไวไป → 650… ยืดอีก → ชุดนี้ · เดิมสุด 760 / 1000 / 1250 / 1600)
  { ms: 850, scale: 1.25, rings: 0, sparkles: 0 },
  // R
  { ms: 1080, scale: 1.3, glow: '#7dd3fc', rings: 1, sparkles: 0, sound: 'flash' },
  // M
  { ms: 1330, scale: 1.35, glow: '#fde047', rings: 2, rays: 'repeating-conic-gradient(from 0deg, rgba(253,224,71,0.55) 0deg 4deg, transparent 4deg 14deg)', sparkles: 10, sound: 'destinyDraw' },
  // X ขึ้นไป
  {
    ms: 1700,
    scale: 1.45,
    glow: '#f0abfc',
    rings: 3,
    rays: 'repeating-conic-gradient(from 0deg, #f43f5e 0deg 3deg, transparent 3deg 9deg, #facc15 9deg 12deg, transparent 12deg 18deg, #22c55e 18deg 21deg, transparent 21deg 27deg, #38bdf8 27deg 30deg, transparent 30deg 36deg, #a855f7 36deg 39deg, transparent 39deg 45deg)',
    sparkles: 16,
    rainbow: true,
    flash: true,
    sound: 'xrare',
  },
];
export const drawTier = (rank: number) => (rank >= 5 ? 3 : rank === 4 ? 2 : rank === 3 ? 1 : 0);

/**
 * สโลว์โมชันตอน Life เป็น 0: ทุกแอนิเมชันบนจอเล่นที่ความเร็ว rate ค้างไว้ hold ms แล้วค่อย ๆ เร่งกลับปกติใน ramp ms
 * จอสั่น + เสียงระเบิดเกิดตอนปล่อย (RELEASE)
 */
export const LETHAL_SLOW = { rate: 0.12, hold: 3600, ramp: 1600 };
/** เวลาจริงที่ยืดออกเพราะสโลว์ (แอนิเมชันตามหลังเวลาจริงเท่านี้) */
// ช่วงเร่งกลับใช้ความเร็ว rate + (1 - rate)·u² → เฉลี่ยเสียไป (1 - rate)·2/3 ของช่วงนั้น
export const LETHAL_SLOW_EXTRA = Math.round(LETHAL_SLOW.hold * (1 - LETHAL_SLOW.rate) + LETHAL_SLOW.ramp * (1 - LETHAL_SLOW.rate) * (2 / 3));
/** จังหวะ "ปล่อย" หลังสโลว์ (นับจากจังหวะที่ Life เป็น 0) */
export const LETHAL_RELEASE = LETHAL_SLOW.hold + Math.round(LETHAL_SLOW.ramp * 0.4);

/**
 * ฉากขึ้นเวที On Stage (IdolFx): สัดส่วนเวลาของแต่ละจังหวะ (ใช้ทั้งแอนิเมชันและเสียง)
 * ม่านเปิด → การ์ดพลิกขึ้นจากพื้นเวที (เผยหน้า) → ค้างโชว์ → ส่งต่อให้การ์ดบินลงสนาม
 */
/** ฉาก Soul Drive: สัดส่วนของเวลาฉากที่โซลคอร์เริ่มถูกบีบ / โซลคอร์แตก (ตรงกับ keyframes sd-* ใน index.css) */
export const SOUL_DRIVE_SQUEEZE = 0.18;
export const SOUL_DRIVE_BREAK = 0.46;
/** ฉาก Seal (กติกา 16): วงอักขระกางเสร็จ / โซลคอร์ผนึกลงช่องไลฟ์ (ตรงกับ keyframes seal-* ใน index.css) */
/** เวลาฉากอิมาจินเบรฟส่งพลัง (ms) */
export const IMAGINE_POWER_MS = 820;
export const SEAL_OPEN = 0.34;
export const SEAL_LAND = 0.72;
export const ON_STAGE_CURTAIN = 0.24;
export const ON_STAGE_REVEAL = 0.46;
export const ON_STAGE_HANDOFF = 0.86;
/**
 * NewGen + X-Rare ขึ้นไป: ฉากขึ้นเวทีเป็น Cut-in ไปในตัว (เจ้าของโปรเจกต์ 2026-12-19 "รวมเป็นฉากเดียว" · เดิมขึ้นเวทีแล้วต่อ Cut-in แยก = เวทีซ้ำสองรอบ)
 * ช่วงก่อนเผยหน้ายาวเท่าฉบับ X-Rare เดิม · punch = ไฟดับแล้วสปอตไลต์ดวงเดียวติด → การ์ดกระโดดหมุนโพส (เสียง Cut-in ดีว่า · เจ้าของโปรเจกต์เลือกแบบ A)
 */
// punch = สปอตไลต์ติด (ไฟดับก่อน 280ms) · reveal = ลงโพสเผยหน้า (หมุน 560ms ตาม HOP_MS ใน OnStage3D) · มาเร็ว (เจ้าของโปรเจกต์ 2026-12-19 "มาช้าไป")
export const ON_STAGE_CUT = { ms: 3700, curtain: 0.07, punch: 0.3, reveal: 0.3 + 560 / 3700, handoff: 0.86 } as const;
/** สัดส่วนเวลาของฉาก onStage (ฉบับ Cut-in ใช้ ON_STAGE_CUT) */
export const onStageCues = (cutin: boolean) =>
  cutin ? ON_STAGE_CUT : { ms: 0, curtain: ON_STAGE_CURTAIN, reveal: ON_STAGE_REVEAL, punch: ON_STAGE_REVEAL, handoff: ON_STAGE_HANDOFF };

const T = {
  /** ฉาก Soul Drive: บีบโซลคอร์จนแตก (จังหวะแตก = SOUL_DRIVE_BREAK) */
  soulDrive: 2100,
  /** ฉาก Seal: โซลคอร์ลอย → วงอักขระกาง → พุ่งผนึกลงช่องไลฟ์ (จังหวะลง = SEAL_LAND) */
  seal: 1800,
  /** ฉาก Seal สลาย: วงอักขระที่ช่องไลฟ์แตก */
  unseal: 1000,
  /** ฉากขึ้นเวที On Stage ทั้งฉาก (ms) · ฉบับ X-Rare ยาวขึ้น (ค้างโชว์นานขึ้น) */
  onStage: 2700,
  onStageX: 3200,
  /** ป้ายสเต็ปเล็ก (Start/Core/Draw/Refresh/Main/End) */
  miniBanner: 900,
  /** ป้ายเทิร์นขึ้นจริง 1.4 วินาที (ป้ายสเต็ปที่ตามมาต้องรอจนจบ) */
  turnBannerFull: 1400,
  /** การ์ดบินลงสนาม + กระแทก */
  land: 1080,
  /** X-Rare ลอยค้างแล้วทุบลงสนาม + แรงกระแทก */
  landHeavy: 1550,
  /** การ์ดบนสนามยกขึ้นเรืองแสงก่อนเอฟเฟกต์ทำงาน */
  activate: 1500,
  /** พุ่ง (ประกาศโจมตี/ป้องกัน) */
  lunge: 520,
  /** อิมาจินเบรฟส่งพลังให้ผู้โจมตี (ก่อนวิ่งชน · วิ่งเริ่มก่อนฉากนี้จบเล็กน้อย) */
  imaginePower: IMAGINE_POWER_MS,
  /** Bunshin: ร่างแยกหลุดออกจากต้นทางจนลงช่อง */
  split: 1300,
  /** Magic / Burst ค้างกลางจอก่อนผลเกิด (แบบเดิม) */
  spell: 1250,
  /** Spell Stage: ยก/พลิก → ไปที่เวที → เรืองแสง ก่อนผลของการ์ดเริ่ม */
  cast: CAST_MS.intro,
  /** จังหวะเรืองแสงครั้งแรก (นับจากเริ่ม) */
  castGlow: CAST_MS.glow,
  /** เรืองแสงซ้ำที่เวที (เช่น จ่ายคอสต์ใช้ Flash ของเบิร์ส) ก่อนผลเกิด */
  castPulse: CAST_MS.pulse,
  /** ลงจากเวทีเข้า Trash */
  castExit: CAST_MS.exit,
  /** ผู้โจมตีวิ่งถึงเป้าหมาย */
  hit: CHARGE_MS * CHARGE_HIT,
  /** ผู้โจมตีวิ่งชนแล้ววิ่งกลับถึงที่เดิม */
  chargeEnd: CHARGE_MS,
  /** ห่างระหว่างการ์ดที่จั่วต่อเนื่อง */
  drawGap: 160,
  /** ภาพการ์ดสูญสลาย (ก่อนขั้นถัดไปเริ่ม) */
  ghost: 950,
  /** ภาพการ์ดถูกทำลาย (ก่อนขั้นถัดไปเริ่ม): ร้าวค้างนานกว่าสูญสลาย (GHOST_MS.destroyBreak) */
  ghostDestroy: 1170,
  /** แสดง chain: เวลาพื้นฐาน + ต่อการ์ด 1 ใบ */
  chainBase: 1100,
  /** ภาพต่อ Chain กลางจอ ก่อนผลของเอฟเฟกต์เกิด (การ์ดบินลงแถบต่อระหว่างที่ผลเกิด) */
  chainLink: 2300,
  chainPer: 350,
  /** FINAL BLOW ก่อนประกาศผู้ชนะ */
  finalBlow: 2600 + LETHAL_SLOW_EXTRA,
  /** X-Rare cut-in ก่อนการ์ดบินลงสนาม (การ์ดเริ่มบินตอน cut-in กำลังจาง) */
  cutIn: CUTIN_MS.normal - 250,
  /** cut-in ระดับพิเศษ (XX/XV) ยาวกว่า X */
  cutInSpecial: CUTIN_MS.special - 250,
} as const;

/**
 * แปลง event ของ engine เป็นเอฟเฟกต์ภาพแบบไทม์ไลน์
 * engine ประมวลผลเสร็จในครั้งเดียว แต่ภาพจะเล่นตามลำดับ event: ลงการ์ด → เอฟเฟกต์ทำงาน (ยกขึ้นเรืองแสง) → ผลของเอฟเฟกต์
 * t = เวลาที่ขั้นถัดไปจะเริ่ม
 */
/** ตัวเลือก cut-in อัญเชิญ: always = ทุกครั้ง (ค่าเริ่มต้น), first = ครั้งแรกของการ์ดชนิดนั้นในเกม, off = ปิด (ลงหนักแทน) */
export type CutInMode = 'always' | 'first' | 'off';
let cutInMode: CutInMode = (() => {
  try {
    const v = localStorage.getItem('bs-cutin');
    return v === 'always' || v === 'off' || v === 'first' ? v : 'always';
  } catch {
    return 'always';
  }
})();

/** ธีมฉากเต็มจอที่เกมนี้อาจเล่น (สีของการ์ด X-Rare ขึ้นไป + เวที On Stage ในเด็คทั้งสองฝ่าย): ใช้แปล shader ไว้ก่อน (newgen/cutinWarm.ts) */
export function cutInThemes(s: GameState, stage3D: boolean): string[] {
  const out = new Set<string>();
  const THEME: Partial<Record<string, string>> = { red: 'fire', blue: 'water', purple: 'dark', green: 'wind', white: 'ice', yellow: 'holy' };
  for (const no of new Set(Object.values(s.cards).map((c) => c.cardNo))) {
    const def = db.get(no);
    const stage = def.abilities.some((a) => a.kind === 'onStage');
    const cut = cutInMode !== 'off' && (rarityOf(def.rarity)?.rank ?? 0) >= 5 && def.type !== 'magic';
    if (stage && (stage3D || cutInMode !== 'off')) out.add('idol').add('onstage');
    if (!cut) continue;
    const th = def.family.includes('ดีว่า') ? 'idol' : THEME[def.colors[0] ?? 'red'];
    if (th) out.add(th);
  }
  return [...out];
}

/** ควรเล่น cut-in ให้การอัญเชิญนี้ไหม (first: ดูจาก log ว่าการ์ดชนิดนี้เคยลงสนามมาก่อนในเกมนี้หรือยัง) */
function wantCutIn(s: GameState, events: GameEvent[], e: GameEvent, cardNo: string): boolean {
  if (cutInMode === 'off') return false;
  if (cutInMode === 'always') return true;
  const at = s.log.length - events.length + events.indexOf(e);
  // สลับจากมือ (ก็อด-เซคส์ -รูปแบบจุดจบ-) นับเป็นการลงสนามของการ์ดใบนั้นด้วย
  return !s.log.slice(0, at).some((x) => ((x.type === 'summoned' || x.type === 'nexusDeployed') && s.cards[x.cardId]?.cardNo === cardNo) || (x.type === 'cardSwapped' && s.cards[x.fieldId]?.cardNo === cardNo));
}

/** เวลาบนไทม์ไลน์ FX ของแต่ละ event ในชุดล่าสุด (ms) ใช้หน่วงการแสดงผลบนกระดานให้ตรงกับแอนิเมชัน */
let lastEventAt = new Map<GameEvent, number>();

function eventsToFx(events: GameEvent[], s: GameState, prev: GameState, rects: Record<string, Rect>, pick?: unknown): Fx[] {
  const out: FxInput[] = [];
  lastEventAt = new Map();
  const newTurn = events.some((e) => e.type === 'turnStarted');
  const unsealShown = new Set<PlayerId>();
  let t = 0;
  // ผลของการเลือกที่รออยู่: แสดงให้เห็นก่อนว่าเลือกอะไร แล้วผลค่อยตามมา
  const pc = prev.choice;
  const revealed = new Set<string>();
  // BS30 ทิ้งการ์ด Advent ต้นทาง: ฉากถอดการ์ดข้างใต้ (advDetach) แสดงใบที่เลือกเอง ไม่ต้องมีพัด
  if (pc?.kind === 'card' && typeof pick === 'string' && pc.step.do !== 'discardAdventSource') {
    if (pc.revealed) {
      pc.revealed.forEach((id) => revealed.add(id));
      // พัดหายพอดีตอนการ์ดเริ่มบินออก (ภาพบินจับตำแหน่งจากพัดตอนเริ่ม) ไม่ซ้อนกัน
      out.push({ kind: 'reveal', owner: pc.player, cardIds: pc.revealed, chosen: pick, delay: 0, duration: 900 });
      t = 900;
    } else if (PLAYERS.some((p) => teamTrash(prev, p).includes(pick) || (prev.players[p].songs ?? []).includes(pick))) {
      // เลือกจากแทรช / เพลงบนฟิลด์ (ข้อมูลเปิด): ทั้งสองฝ่ายเห็นพัดการ์ดที่เลือกได้ ใบที่เลือกยกขึ้น แล้วค่อยบินไปปลายทาง
      // (ไม่เล็งที่ปลายทาง: การ์ดย้ายเข้ามือไปแล้ว ฝั่งที่มองไม่เห็นมือจะเห็นแค่หลังการ์ด)
      const ids = pc.candidates.includes(pick) ? pc.candidates : [pick];
      ids.forEach((id) => revealed.add(id));
      out.push({ kind: 'reveal', owner: pc.player, cardIds: ids, chosen: pick, delay: 0, duration: 900, title: i18n.tr(pc.prompt) });
      t = 900;
    } else {
      out.push({ kind: 'target', sourceId: pc.sourceId, targetId: pick, delay: 0, duration: 1000 });
      t = 900;
    }
  }
  // อัญเชิญหลายใบจากที่แสดงจากเด็ค (การ์ดจากมือ = ภาพบินจากมือตามปกติ ไม่ต้องเปิดพัด)
  if (pc?.kind === 'multiSummon' && pc.step.do !== 'summonFromHandFree' && pc.step.do !== 'summonFromTrashBudget' && typeof pick === 'object' && pick !== null && 'summons' in pick) {
    pc.revealed.forEach((id) => revealed.add(id));
    out.push({ kind: 'reveal', owner: pc.player, cardIds: pc.revealed, chosen: null, delay: 0, duration: 650, title: i18n.t('อัญเชิญการ์ดที่เลือก · ที่เหลือไว้ใต้สุดเด็ค') });
    t = 650;
  }
  const fromReveal = (id: string, fallback: string) => (revealed.has(id) ? `[data-reveal-card="${id}"]` : fallback);
  let draws = 0;
  // กดจั่วใน Draw Step (จอของคนจั่ว): ทุกใบที่จั่วใน Draw Step นี้ (รวมใบที่เอฟเฟกต์ให้จั่วเพิ่ม) พลิกเปิดกลางจอทีละใบ
  // การ์ดของฝั่งที่ซ่อนจากจอนี้ (เช่น บอท) ห้ามพลิกเปิดหน้า
  const drawPrompt = prev.awaitingDraw && !hiddenFrom(useGame.getState(), prev.awaitingDraw) ? promptRect() : null;
  let inDrawStep = !!drawPrompt;
  let reveals = 0;
  const onAnyField = (id: string) => PLAYERS.some((p) => s.players[p].field.includes(id) || prev.players[p].field.includes(id));
  /** การ์ดที่นอนอยู่บนสนามก่อน action นี้ (เสื่อมสภาพ): ภาพบินเริ่มจากท่านอน */
  /** อิมาจิน (กลางกลุ่ม หรือรูปแบบสปิริตบนสนาม) */
  const imagineSel = (id: string) => `[data-imagine-center="${id}"], [data-field-card="${id}"] > div:first-child`;
  /**
   * การ์ดใบอื่นในแถวค่อย ๆ ขยับหลีก/ชิดเข้ามา (เดิมวาร์ปไปที่ใหม่ทันที): ส่งตำแหน่งก่อน action ให้ FieldShift
   * except = การ์ดที่มีท่าของตัวเอง · เรียกซ้ำใน action เดียว = รวมเป็นอันเดียว (เวลาของอันแรก)
   */
  let shift: Extract<FxInput, { kind: 'fieldShift' }> | null = null;
  const shiftRow = (except: string, at: number) => {
    if (!shift) {
      shift = { kind: 'fieldShift', from: {}, except: [], delay: at };
      out.push(shift);
      for (const p of ['p1', 'p2'] as const)
        for (const id of prev.players[p].field) {
          const r = rects[`field:${id}`];
          if (r && s.players[p].field.includes(id)) shift.from[id] = r;
          for (const b of prev.cards[id]!.braves) if (prev.cards[b]?.imagine && rects[`brave:${b}`]) shift.from[b] = rects[`brave:${b}`]!;
        }
    }
    shift.except.push(except);
  };
  /** เบรฟที่อัญเชิญแล้วรวมร่างทันที · คืนเวลาที่เหตุการณ์ถัดไปเริ่มได้ */
  const braveArrive = (id: string, hostId: string, from: Rect | string | null, at: number): number => {
    shiftRow(id, at);
    // อิมาจิน: ร่อนลงกลางกลุ่มก่อน แล้วผู้รวมร่างค่อยร่อนเข้าหา (เหตุการณ์ braved)
    if (isImagine(db.get(s.cards[id]!.cardNo))) {
      out.push({ kind: 'fly', cardId: id, from, to: `[data-brave-card="${id}"]`, mode: 'glide', delay: at, hideTarget: true });
      return at + Math.round(BRAVE_MS.glide * 0.8);
    }
    out.push({ kind: 'fly', cardId: id, from, to: `[data-brave-card="${id}"]`, via: `[data-field-card="${hostId}"] > div:first-child`, mode: 'equip', delay: at, hideTarget: true });
    return at + BRAVE_MS.equip;
  };
  const lyingRot = (id: string) => (prev.players[prev.cards[id]?.owner ?? 'p1'].field.includes(id) && prev.cards[id]?.state === 'exhausted' ? 90 : 0);

  // Spell Stage: เมจิก/เบิร์สที่กำลังร่ายใน action นี้ + ที่ค้างอยู่บนเวทีจาก action ก่อน (รอเลือกจ่าย Flash / วาง Core ฯลฯ)
  type SpellIn = Extract<FxInput, { kind: 'spell' }>;
  /** accel = BS28 Accel (การ์ดยังอยู่ในมือ · เอฟเฟกต์แรกไม่ขึ้นป้ายซ้ำกับป้าย Accel) */
  const casting = new Map<string, SpellIn & { fresh: boolean; exitSet: boolean; accelLabeled?: boolean }>();
  for (const id of castCards(prev)) {
    if (!s.cards[id]) continue;
    casting.set(id, { kind: 'spell', cardId: id, owner: s.cards[id]!.owner, tone: castTone(prev, id), from: 'stage', delay: 0, pulses: [], end: 0, exit: 'stay', fresh: false, exitSet: false });
  }

  // การต่อสู้ที่ตัดสินใน action นี้ (ผู้โจมตี/ผู้ป้องกันอาจถูกประกาศใน action เดียวกัน เพราะ Auto Pass)
  const pb = prev.battle;
  const declared = events.find((e) => e.type === 'attackDeclared');
  const attackerId = pb?.attackerId ?? (declared?.type === 'attackDeclared' ? declared.attackerId : undefined);
  const blockers = [...(pb?.blockers ?? []), ...events.flatMap((e) => (e.type === 'blockDeclared' ? [e.blockerId] : []))];
  /** ถูกทำลายจากการต่อสู้ (ไม่ใช่จากเอฟเฟกต์/เบิร์สระหว่างการต่อสู้) */
  const byBattle = (e: GameEvent) => e.type === 'destroyed' && !!e.bySource && [attackerId, ...blockers].includes(e.bySource) && [attackerId, ...blockers].includes(e.cardId);
  const destroyedIds = new Set(events.flatMap((e) => (e.type === 'destroyed' && byBattle(e) ? [e.cardId] : [])));
  let charge: FxInput | null = null;
  let attackerDies = false;
  let defender: PlayerId | null = null;
  if (attackerId) {
    const attacker = prev.cards[attackerId]!;
    defender = opponentOf(attacker.owner);
    const blocked = blockers.length > 0;
    // ตัดสินการต่อสู้แล้วแต่ไม่มีใครเสียอะไร (เช่น ลิมิเต็ดบาเรีย / ลองเคพ / เจ็ม 0 / ทั้งคู่ไม่ถูกทำลาย): ยังวิ่งชนให้เห็น
    // ไม่นับการต่อสู้ที่จบเพราะผู้โจมตี/ผู้ป้องกันออกจากสนามไปก่อน
    const onFieldBoth = (id: string) => PLAYERS.some((p) => prev.players[p].field.includes(id) && s.players[p].field.includes(id));
    const quietEnd =
      events.some((e) => e.type === 'battleEnded') && onFieldBoth(attackerId) && (!blocked || blockers.some(onFieldBoth)) && (!pb || (pb.step !== 'flashBeforeBlock' && !pb.resolved));
    // ฉากวิ่งชนของการต่อสู้นี้เล่นไปแล้วใน action ก่อน (แล้วหยุดถามเบิร์ส/เอฟเฟกต์): ผู้ชนะที่ถูกทำลายต่อจากนั้นไม่ใช่ผลของการชน
    // ไม่งั้นเสียงและท่าวิ่งชนเล่นซ้ำตั้งแต่ต้น (ผู้เล่นรายงาน 86.16.7)
    let charged = false;
    for (let i = prev.log.length - 1; pb?.resolved && i >= 0; i--) {
      const x = prev.log[i]!;
      if (x.type === 'attackDeclared' || x.type === 'blockDeclared') break;
      if (byBattle(x)) charged = true;
    }
    const resolved =
      !charged &&
      ((blocked
        ? destroyedIds.size > 0
        : events.some((e) => e.type === 'lifeLost' && e.player === defender && e.attack)) || quietEnd);
    const from = rects[`field:${attackerId}`];
    if (resolved && from) {
      attackerDies = destroyedIds.has(attackerId);
      const after = s.cards[attackerId]!;
      charge = {
        kind: 'charge',
        cardId: attackerId,
        cardNo: attacker.cardNo,
        from,
        target: blocked ? (rects[`field:${blockers[0]}`] ?? `[data-field-card="${blockers[0]}"] > div`) : `[data-player-target="${defender}"]`,
        fromExhausted: attacker.state === 'exhausted',
        toExhausted: s.players[after.owner].field.includes(attackerId) && after.state === 'exhausted',
        dies: attackerDies,
        ...(blocked ? {} : { gems: attackGemColors(prev, attackerId) }),
        ...(blocked ? {} : finisherFor(prev, events, attackerId, defender)),
        // เสียงวิ่งชนตามธาตุ: เฉพาะเมื่อถูกป้องกัน (โจมตีเข้าไลฟ์ = เสียงวิ่งชนแบบเดิม · เจ้าของโปรเจกต์กำหนด)
        ...(() => {
          const st = attackStyle(prev, attackerId);
          if (!st) return {};
          const kill = blocked && blockers.some((b) => destroyedIds.has(b));
          return { element: st.element, big: st.big, kill, ...(blocked ? { sound: { name: attackSfxName(st.element, st.big), explode: kill } } : {}) };
        })(),
        delay: 0,
      };
    }
  }
  /** ภาพผู้ป้องกันแตกช้ากว่าจังหวะชนเท่าไร ให้ตรงกับเสียงระเบิดในไฟล์เสียงวิ่งชน (ไม่มีไฟล์ = 0 = แตกตอนชนตามเดิม) */
  const chargeBoomLag = charge?.kind === 'charge' && charge.sound?.explode && hasSfxFile(charge.sound.name) ? Math.max(0, attackBoomLag(charge.sound.name) - GHOST_MS.destroyBreak) : 0;
  /** เวลาที่ผู้โจมตีชนเป้าหมาย (เริ่มวิ่งเมื่อถึง event แรกที่เป็นผลของการต่อสู้) */
  let hitAt: number | null = null;
  /** มีเอฟเฟกต์ทำงานหลังการชนแล้ว: Life ที่เสียต่อจากนี้เป็นผลของเอฟเฟกต์ (ตามไทม์ไลน์ ไม่ใช่จังหวะชน) */
  let effectAfterHit = false;
  const battleResult = (e: GameEvent) =>
    !!charge &&
    hitAt === null &&
    (byBattle(e) || (e.type === 'lifeLost' && e.player === defender && (e.attack || blockers.length > 0)) || e.type === 'battleEnded');

  /** ภาพการ์ดแตก/สูญสลายเล่นจบเมื่อไหร่: ขั้นถัดไปต้องรอ ไม่งั้นเอฟเฟกต์ที่ตามมาจะยกเรืองแสงทับกับการ์ดที่กำลังแตก */
  let ghostsEnd = 0;
  /** ภาพแตกเล่นจบจริง (ช่องเดิมว่าง การ์ดที่รอลงแทรชขึ้นมาแสดงบนสนาม) */
  let ghostsGone = 0;

  // ลำดับใน Chain ของการโจมตีนี้ (เอฟเฟกต์ที่ทำงานตั้งแต่ประกาศโจมตีจนจบการต่อสู้)
  // เทียบด้วยตำแหน่งใน log: events คือท้าย log พอดี (Auto Pass คัดลอก state ใหม่ จึงเทียบ object ตรง ๆ ไม่ได้)
  // นับ Chain ณ จังหวะของ event นั้น (ตัด log ถึงตรงนั้น): ถ้าใช้สภาพสุดท้าย เอฟเฟกต์ที่ตามด้วยการเปลี่ยนสเต็ป/จบการต่อสู้
  // ในชุดเดียวกัน (เช่น จ่ายคอสต์ใช้ Flash ของเบิร์ส แล้ว Attack Step จบ) จะหลุดจาก Chain และฉากต่อ Chain ไม่ขึ้น
  const chainPos = new Map<GameEvent, number>();
  /** กอง Chain ณ จังหวะนั้น (ฉากต่อ Chain ใช้ ไม่ใช้กองจากสภาพสุดท้ายที่อาจว่างไปแล้ว) */
  const chainStackAt = new Map<GameEvent, { cardId: string; player: PlayerId }[]>();
  events.forEach((ev, i) => {
    if (ev.type !== 'effectResolving') return;
    const at = s.log.length - events.length + i;
    const idxs = chainLogIndices({ ...s, log: s.log.slice(0, at + 1) });
    const pos = idxs.indexOf(at);
    if (pos < 0) return;
    chainPos.set(ev, pos);
    chainStackAt.set(
      ev,
      idxs.slice(0, pos + 1).map((li) => {
        const x = s.log[li] as Extract<GameEvent, { type: 'effectResolving' }>;
        return { cardId: x.cardId, player: x.player };
      }),
    );
  });
  /** การ์ดเสื่อมสภาพอยู่ไหม ณ จังหวะของ event ลำดับ idx (ประกาศโจมตี/ป้องกัน = เสื่อมสภาพทันที) */
  const exhaustedAt = (id: string, idx: number) => {
    let ex = prev.cards[id]?.state === 'exhausted';
    for (let i = 0; i < idx; i++) {
      const x = events[i]!;
      if ((x.type === 'exhausted' && x.cardId === id) || (x.type === 'blockDeclared' && x.blockerId === id) || (x.type === 'attackDeclared' && x.attackerId === id)) ex = true;
      else if (x.type === 'cardRefreshed' && x.cardId === id) ex = false;
    }
    return ex;
  };

  /** การ์ดที่ฟื้นสภาพด้วยเอฟเฟกต์ใน action นี้แล้วออกจากสนาม: เวลาที่ภาพลุกขึ้น */
  const refreshedAt = new Map<string, number>();
  /** event ทิ้งจากมือที่รวมเข้าชุดก่อนหน้าแล้ว */
  const grouped = new Set<GameEvent>();
  // U Trigger: การ์ดที่เปิดแสดงในฉาก U Trigger (ไม่เล่นภาพทิ้งเด็คซ้ำ)
  const uRevealed = new Set(events.flatMap((x) => (x.type === 'uTrigger' ? [x.revealedId] : [])));
  for (const e of events) {
    // การ์ดที่ออกจากสนามพร้อมกันแตกพร้อมกันได้ ส่วน event อื่นรอให้ภาพแตกเล่นจบก่อน
    if (e.type !== 'destroyed' && e.type !== 'depleted') t = Math.max(t, ghostsEnd);
    if (battleResult(e)) {
      out.push({ ...charge!, delay: t } as FxInput);
      hitAt = t + (charge?.kind === 'charge' && charge.finisher ? FINISHER_MS[charge.finisher.id].hit : T.hit);
      t = hitAt + 250;
    }
    const at = (battleEvent: boolean) => (battleEvent && hitAt !== null ? hitAt : t);
    lastEventAt.set(e, t);

    switch (e.type) {
      case 'mulliganDecided':
        // รีมือ: ป้ายเล็ก แล้วการ์ดใหม่บินจากเด็คขึ้นมือ (cardDrawn ที่ตามมา)
        if (e.redraw) {
          out.push({ kind: 'banner', tone: 'mini', title: 'MULLIGAN', sub: i18n.t('{player} รีมือ: จั่วใหม่', { player: who(e.player) }), delay: t, player: e.player });
          t += T.miniBanner;
        }
        break;
      case 'turnStarted':
        // รอแอนิเมชันก่อนหน้าเล่นจบก่อน (กระดานจะพลิกฝั่งพร้อมป้ายนี้)
        out.push({ kind: 'banner', tone: 'turn', title: i18n.t('เทิร์นที่ {n}', { n: e.turn }), sub: `${who(e.player)}`, delay: t });
        t += T.turnBannerFull;
        break;
      case 'phaseChanged': {
        if (e.phase !== 'draw') inDrawStep = false;
        if (e.phase === 'attack' && !newTurn) out.push({ kind: 'banner', tone: 'step', title: 'ATTACK STEP', sub: i18n.t('เลือกสปิริตที่จะโจมตี'), player: s.turnPlayer });
        // ป้ายเล็กของสเต็ปช่วงต้นเทิร์น (Start → Core → Draw → Refresh → Main) และ End
        const gotCore = events.some((x) => x.type === 'coreGained' && x.player === s.turnPlayer);
        const mini: Partial<Record<typeof e.phase, [string, string]>> = {
          start: ['START STEP', i18n.t('เริ่มเทิร์น')],
          core: ['CORE STEP', gotCore ? i18n.t('ได้รับ Core 1 ดวง') : i18n.t('เทิร์นแรกของผู้เริ่มก่อน: ไม่ได้รับ Core')],
          draw: ['DRAW STEP', i18n.t('จั่วการ์ด')],
          refresh: ['REFRESH STEP', i18n.t('ฟื้นสภาพการ์ดและนำ Core ใน Trash กลับ Reserve')],
          main: ['MAIN STEP', i18n.t('เล่นการ์ดและจัด Core')],
          end: ['END STEP', i18n.t('จบเทิร์น')],
        };
        const m = mini[e.phase];
        if (m) {
          // End Step เป็นของผู้เล่นเทิร์นก่อน (เหตุการณ์ก่อนเปลี่ยนเทิร์น) ที่เหลือเป็นของผู้ถือเทิร์นใหม่
          const owner = e.phase === 'end' ? prev.turnPlayer : s.turnPlayer;
          out.push({ kind: 'banner', tone: 'mini', title: m[0], sub: m[1], delay: t, player: owner, ...(e.phase === 'end' ? { holdView: true } : {}) });
          // Core Step: Core ใหม่โผล่กลางป้าย (ครึ่งหลังนับต่อที่ coreGained)
          t += e.phase === 'core' && gotCore ? T.miniBanner / 2 : T.miniBanner;
        }
        break;
      }
      case 'coreGained':
        if (newTurn) t += T.miniBanner / 2;
        break;
      case 'cardDrawn': {
        // กดจั่วใน Draw Step (จอของคนจั่ว): พลิกเปิดหน้ากลางจอก่อน แล้วค่อยบินเข้ามือ ทีละใบ
        const pr = inDrawStep && prev.awaitingDraw === e.player ? drawPrompt : null;
        if (pr) {
          // ใบถัดไป: เว้นจังหวะให้ใบก่อนหน้าบินออกจากกลางจอก่อน
          if (reveals++ > 0) t += 220;
          const cardNo = s.cards[e.cardId]!.cardNo;
          const tier = drawTier(rarityOf(db.get(cardNo).rarity)?.rank ?? 0);
          const k = DRAW_TIER[tier]!.scale;
          out.push({ kind: 'drawReveal', cardId: e.cardId, cardNo, rect: pr, tier, delay: t });
          t += DRAW_TIER[tier]!.ms;
          const big = { x: pr.x + pr.w / 2 - (pr.w * k) / 2, y: pr.y + pr.h / 2 - (pr.h * k) / 2, w: pr.w * k, h: pr.h * k };
          out.push({ kind: 'fly', cardId: e.cardId, from: big, to: `[data-hand-card="${e.cardId}"]`, mode: 'draw', fromReveal: true, delay: t, hideTarget: true });
          draws++;
          break;
        }
        out.push({
          kind: 'fly',
          cardId: e.cardId,
          from: `[data-deck="${e.player}"]`,
          to: `[data-hand-card="${e.cardId}"]`,
          mode: 'draw',
          delay: t + draws * T.drawGap,
          hideTarget: true,
        });
        draws++;
        break;
      }
      case 'bunshinPlaced': {
        // Bunshin: ร่างแยกหลุดออกจากสปิริตที่ใช้ความสามารถ (ต้นทางไม่อยู่บนสนาม = ออกจากเด็ค)
        const src = onAnyField(e.sourceId) ? `[data-field-card="${e.sourceId}"] > div:first-child` : `[data-deck="${e.player}"]`;
        const srcOnField = onAnyField(e.sourceId);
        out.push({ kind: 'fly', cardId: e.cardId, from: src, to: `[data-field-card="${e.cardId}"] > div:first-child`, mode: 'split', side: e.index % 2 === 0 ? 1 : -1, ...(srcOnField ? { sourceId: e.sourceId, fromRotate: lyingRot(e.sourceId) } : {}), delay: t, hideTarget: true });
        t += T.split;
        break;
      }
      case 'summoned':
      case 'nexusDeployed': {
        const card = s.cards[e.cardId]!;
        const to = `[data-field-card="${e.cardId}"] > div:first-child`;
        draws = 0;
        // การ์ดบนเวที (เบิร์ส/เมจิกที่ลงสนาม): ออกจากเวทีตอนนี้ (ภาพบินลงสนามรับช่วงต่อ)
        const staged = casting.get(e.cardId);
        if (staged) Object.assign(staged, { end: t, exit: 'field', exitSet: true });
        // ระดับความหายาก: C/U ปกติ · R แสงฟ้าแวบ · M ลงหนัก · X cut-in · XX/XV cut-in พิเศษ
        const rank = rarityOf(db.get(card.cardNo).rarity)?.rank ?? 0;
        const host0 = Object.values(s.cards).find((c) => c.braves.includes(e.cardId));
        if (e.type === 'summoned' && e.onStage && !host0) {
          // BS07 On Stage: ม่านเปิด → การ์ดใหม่ขึ้นเวทีกลางจอ (แทน cut-in) → บินจากเวทีลงสนาม
          // X-Rare ขึ้นไป: ฉากฉบับ X-Rare (แสงวาบหนัก จอสั่น ฟอยรุ้ง ป้าย X-RARE) แทน Cut-in
          const special = rank >= 5;
          // NewGen: X-Rare ขึ้นไป = ฉากเดียว (ขึ้นเวที + Cut-in ในฉาก 3 มิติเดียวกัน · ON_STAGE_CUT)
          // Cut-in ใช้แบบ NewGen ทั้งสองโหมดกราฟิก (เจ้าของโปรเจกต์ 2026-12-22)
          const merged = special && wantCutIn(s, events, e, card.cardNo);
          const dur = merged ? ON_STAGE_CUT.ms : special ? T.onStageX : T.onStage;
          out.push({ kind: 'idol', variant: 'onStage', cardId: e.cardId, title: shownName(db.get(card.cardNo)), delay: t, duration: dur, ...(special ? { special } : {}), ...(merged ? { cutin: true } : {}) });
          t += Math.round(dur * onStageCues(merged).handoff);
          // Legacy + X-Rare ขึ้นไป: ขึ้นเวทีแล้วต่อด้วย Cut-in (ดีว่า = ธีมเวทีไอดอล) ก่อนบินลงสนาม (เจ้าของโปรเจกต์ 2026-12-19 เลือกแบบต่อกัน · เดิมไม่มี Cut-in)
          if (special && !merged && wantCutIn(s, events, e, card.cardNo)) {
            const sp = rank >= 6;
            out.push({ kind: 'summon', cardId: e.cardId, level: cardLevel(s, db, e.cardId), bp: currentBpSafe(s, e.cardId), ...cutinElement(card.cardNo), delay: t, special: sp });
            t += sp ? T.cutInSpecial : T.cutIn;
          }
          out.push({ kind: 'fly', cardId: e.cardId, from: 'center', to, mode: 'play', heavy: true, delay: t, hideTarget: true });
          t += T.landHeavy;
          break;
        }
        if (rank >= 5 && wantCutIn(s, events, e, card.cardNo)) {
          // cut-in เล่นก่อน (การ์ดบนสนามซ่อนไว้) แล้วการ์ดใหญ่กลางจอค่อยทุบลงสนาม
          const onField = s.players[card.owner].field.includes(e.cardId);
          const special = rank >= 6;
          out.push({
            kind: 'summon',
            cardId: e.cardId,
            level: onField ? cardLevel(s, db, e.cardId) : 0,
            bp: onField ? currentBpSafe(s, e.cardId) : host0 ? (db.get(card.cardNo).braveCondition?.bp ?? 0) : 0,
            ...(host0 ? { braveOnto: shownName(db.get(host0.cardNo)) } : {}),
            ...cutinElement(card.cardNo),
            delay: t,
            special,
          });
          t += special ? T.cutInSpecial : T.cutIn;
          if (host0) {
            // เบรฟ X-Rare ที่อัญเชิญไปรวมร่างทันที: หลัง Cut-in ลอยจากกลางจอไปเหนือผู้รวมร่างแล้วหมุนเข้าช่องเบรฟ
            t = braveArrive(e.cardId, host0.id, 'center', t);
          } else {
            out.push({ kind: 'fly', cardId: e.cardId, from: 'center', to, mode: 'play', heavy: true, delay: t, hideTarget: true });
            t += T.landHeavy;
          }
        } else {
          const heavy = rank >= 4 && !host0;
          const origin = e.type === 'summoned' ? e.from : undefined;
          // อยู่บนเวที (เช่น เบิร์สที่อัญเชิญตัวเอง): บินจากเวทีลงสนาม
          const fromStage = casting.has(e.cardId);
          const from = fromStage
            ? `stage:${card.owner}`
            : origin === 'deck'
              ? fromReveal(e.cardId, `[data-deck="${e.player}"]`)
              : origin === 'burst'
                ? (burstRect(rects, s, e.player, e.cardId) ?? 'center')
                : origin === 'trash' || (e.type === 'summoned' && e.fromTrash)
                  ? (rects[`trash:${e.player}`] ?? 'center')
                  : (rects[`hand:${e.cardId}`] ?? null);
          // Brave ที่รวมร่าง: บินไปที่ผู้รวมร่าง
          const host = Object.values(s.cards).find((c) => c.braves.includes(e.cardId));
          if (host) {
            // ลอยไปข้างผู้รวมร่างแล้วสอดเข้าใต้การ์ด (ป้าย BRAVE! ตามมาจากเหตุการณ์ braved)
            t = braveArrive(e.cardId, host.id, from, t);
          } else {
            // ลงสนามแล้วออกไปใน action เดียวกัน (Kagemusha): ลงช่องสมมติ แล้วแอนิเมชันออกจากสนาม (แตก/กลับมือ) ใช้ตำแหน่งเดียวกัน
            const gone = !s.players[card.owner].field.includes(e.cardId) && !rects[`field:${e.cardId}`];
            const toRect = gone ? virtualFieldRect(prev, card.owner, rects) : null;
            if (toRect) rects[`field:${e.cardId}`] = toRect;
            out.push({ kind: 'fly', cardId: e.cardId, from, to, ...(toRect ? { toRect } : {}), mode: 'play', heavy, rare: rank === 3, delay: t, hideTarget: true });
            t += heavy ? T.landHeavy : T.land;
          }
        }
        break;
      }
      case 'effectResolving': {
        if (hitAt !== null) effectAfterHit = true;
        // การ์ดบนเวที (เมจิก/เบิร์ส): ครั้งแรกเรืองแสงไปแล้วตอนขึ้นเวที · ครั้งต่อ ๆ ไป (เช่น จ่ายใช้ Flash) เรืองแสงซ้ำที่เวที
        // ออกจากเวทีแล้ว (เน็กซัส/สปิริตที่เบิร์สวางลงสนาม) = การ์ดบนสนามตามปกติ (ผู้เล่นรายงาน 86.16.7: [เมื่อเน็กซัสนี้ถูกวาง] ไม่มีแอนิเมชัน)
        const cast = casting.get(e.cardId);
        if (cast && !cast.exitSet) {
          if (cast.fresh) cast.fresh = false;
          else {
            // เบิร์สที่พักอยู่ในช่อง Burst: ยกขึ้น (ขยาย) ก่อนแล้วค่อยเรืองแสง
            const rise = cast.from === 'stage' && cast.tone === 'burst' && cast.pulses.length === 0 ? CAST_MS.rise : 0;
            cast.pulses.push(t + rise);
            t += rise + T.castPulse;
          }
          if (e.source !== null && !(cast.accel && !cast.accelLabeled)) {
            out.push({ kind: 'activate', cardId: e.cardId, label: i18n.t('เอฟเฟกต์ทำงาน'), text: effectText(s.cards[e.cardId]!.cardNo, e.source), delay: t });
          }
          if (cast.accel) cast.accelLabeled = true;
          // ต่อ Chain (ตั้งแต่ Chain 2): ผลของการ์ดรอจนฉาก Chain จบ
          const ci = chainPos.get(e) ?? -1;
          if (ci >= 1) {
            out.push({ kind: 'chainAdd', cardId: e.cardId, index: ci, delay: t, stack: chainStackAt.get(e) ?? [] });
            t += T.chainLink;
          }
          draws = 0;
          break;
        }
        // การ์ดบนสนามยกขึ้นเรืองแสง → ผลของเอฟเฟกต์เกิดทันที → การ์ดบินไปต่อท้าย Chain
        // การ์ดบนสนาม หรือบนมือ (เอฟเฟกต์ที่ทำงานจากมือ): ยกขึ้นเรืองแสง + จอสลัว
        // อัญเชิญจากมือไปรวมร่างใน action เดียวกัน = อยู่บนผู้รวมร่างแล้ว ไม่ใช่บนมือ (ผู้เล่นรายงาน 86.16.7: [เมื่อเบรฟนี้ถูกอัญเชิญ] ไม่มีแอนิเมชัน)
        const landed = events.slice(0, events.indexOf(e)).some((x) => (x.type === 'summoned' || x.type === 'nexusDeployed') && x.cardId === e.cardId);
        const inHand = !landed && !onAnyField(e.cardId) && PLAYERS.some((p) => s.players[p].hand.includes(e.cardId) || prev.players[p].hand.includes(e.cardId));
        // Brave ที่รวมร่างอยู่ (เอฟเฟกต์ที่ผู้รวมร่างได้รับ): การ์ด Brave ใบเล็กบนผู้รวมร่างยกขึ้น
        const onHost = !onAnyField(e.cardId) && !inHand && Object.values(s.cards).some((c) => c.braves.includes(e.cardId));
        // การ์ดที่ไปอยู่ใน Trash แล้ว (เอฟเฟกต์ "เมื่อถูกทำลาย" ฯลฯ): ยกขึ้นจากช่อง Trash หลังภาพแตกลง Trash เล่นจบ
        // (Magic / Burst มีภาพของตัวเองแล้ว)
        const viaSpell = events.some((x) => (x.type === 'magicUsed' || x.type === 'burstActivated') && x.cardId === e.cardId);
        // ดูตามไทม์ไลน์ ไม่ใช่สภาพสุดท้าย: การ์ดที่ยังอยู่บนสนาม ณ จังหวะนี้ แล้วค่อยออกจากสนามทีหลังในชุดเดียวกัน
        // (ผู้ป้องกันที่ "เมื่อป้องกัน" ทำงานแล้วแพ้การต่อสู้) ต้องยกขึ้นจากสนาม ไม่ใช่จาก Trash
        const idx = events.indexOf(e);
        const leftEarlier = events
          .slice(0, idx)
          .some((x) => ((x.type === 'destroyed' && !x.stays) || x.type === 'depleted') && x.cardId === e.cardId);
        const stillOnField = PLAYERS.some((p) => prev.players[p].field.includes(e.cardId)) && !leftEarlier;
        const trashOwner =
          !viaSpell && !inHand && !stillOnField && !PLAYERS.some((p) => s.players[p].field.includes(e.cardId)) && db.get(s.cards[e.cardId]!.cardNo).type !== 'magic'
            ? PLAYERS.find((p) => s.players[p].trashCards.includes(e.cardId))
            : undefined;
        if (trashOwner) t = Math.max(t, ghostsEnd);
        // ออกจากสนามแล้วแต่ยังรอลงแทรช (เอฟเฟกต์ "เมื่อถูกทำลาย" ที่ต้องเลือกเป้า): ไม่อยู่ทั้งบนสนามและใน Trash
        // = ยกขึ้นจากการ์ดที่รอบนสนาม (WaitingCard) หลังภาพแตกจบ (ผู้เล่นรายงาน: ฉากไม่เล่น)
        const waiting = !stillOnField && !trashOwner && !inHand && !!s.cards[e.cardId]?.waiting && (s.depleting ?? []).includes(e.cardId);
        if (waiting && leftEarlier) t = Math.max(t, ghostsGone);
        const field = onAnyField(e.cardId) || inHand || onHost || !!trashOwner || waiting;
        // ยังอยู่บนสนามตอนนี้ แต่ไม่อยู่แล้วในสภาพสุดท้าย: ใช้ตำแหน่งก่อน action
        const goneLater = stillOnField && !PLAYERS.some((p) => s.players[p].field.includes(e.cardId));
        const fieldRect = goneLater ? rects[`field:${e.cardId}`] : waiting ? (rects[`field:${e.cardId}`] ?? rects[`brave:${e.cardId}`]) : undefined;
        if (field)
          out.push({
            kind: 'cardActivate',
            cardId: e.cardId,
            delay: t,
            duration: T.activate,
            hand: inHand,
            brave: onHost && !trashOwner && !waiting,
            ...(waiting ? { waiting: true } : {}),
            ...(trashOwner ? { trash: trashOwner } : {}),
            ...(fieldRect ? { rect: fieldRect } : {}),
            // ท่าของการ์ดบนสนาม ณ จังหวะนี้ (เช่น ป้องกันแล้ว = นอน) ไม่ใช่จากกล่องบนจอที่อาจกำลังหมุนอยู่
            ...(!inHand && !onHost && !trashOwner && !waiting ? { lying: exhaustedAt(e.cardId, events.indexOf(e)) } : {}),
          });
        if (e.source !== null) {
          out.push({ kind: 'activate', cardId: e.cardId, label: i18n.t('เอฟเฟกต์ทำงาน'), text: effectText(s.cards[e.cardId]!.cardNo, e.source), delay: t });
        }
        const index = chainPos.get(e) ?? -1;
        // ต่อ Chain: แสดงกอง "CHAIN n" เฉพาะเมื่อมีตั้งแต่ 2 Chain ขึ้นไป (Chain 1 เดี่ยว ๆ ไม่ต้องโชว์)
        const chained = index >= 1;
        if (chained) out.push({ kind: 'chainAdd', cardId: e.cardId, index, delay: t + (field ? T.activate : 0), stack: chainStackAt.get(e) ?? [] });
        t += (field ? T.activate : 250) + (chained ? T.chainLink : 0);
        draws = 0;
        break;
      }
      case 'magicUsed': {
        const cardNo = s.cards[e.cardId]!.cardNo;
        const magicDef = db.get(cardNo);
        const text = (magicDef.effects as TextEffect[]).flatMap((x, i) => (x.timing === e.timing ? [cardEffectText(magicDef, i, x.text)] : [])).join(' ');
        // ตำแหน่งเดิมในพัดมือ (ซ้าย→ขวาบนจอ): พัดมือเว้นช่องไว้ให้การ์ดกลับมาพักระหว่างรอเลือก
        {
          const mine = rects[`hand:${e.cardId}`];
          if (mine) {
            const others = prev.players[e.player].hand.filter((id) => id !== e.cardId && rects[`hand:${id}`]);
            castSlots.set(e.cardId, others.filter((id) => rects[`hand:${id}`]!.x < mine.x).length);
          }
        }
        // ยกขึ้นจากมือ → เวที → เรืองแสง (ป้ายข้อความขึ้นตอนเรืองแสง) · ค้างที่เวทีจนผลจบแล้วค่อยลง Trash
        out.push({ kind: 'activate', cardId: e.cardId, label: `Magic [${e.timing === 'main' ? 'Main' : 'Flash'}]`, text, delay: t + T.castGlow });
        casting.set(e.cardId, {
          kind: 'spell',
          cardId: e.cardId,
          owner: e.player,
          tone: e.timing,
          from: 'hand',
          ...(rects[`hand:${e.cardId}`] ? { fromRect: rects[`hand:${e.cardId}`] } : {}),
          delay: t,
          pulses: [t + T.castGlow],
          end: 0,
          exit: 'stay',
          fresh: true,
          exitSet: false,
        });
        t += T.cast;
        draws = 0;
        break;
      }
      case 'accelUsed': {
        // BS28 Accel: ฉากเดียวกับใช้ Magic (ยกขึ้นจากมือ → เวที → เรืองแสง) · จบแล้วบินไปโซน "นอกมือ" (cardShown)
        const def = db.get(s.cards[e.cardId]!.cardNo);
        const ab = def.abilities.find((a) => a.kind === 'accel');
        const tone = ab?.kind === 'accel' && ab.timing === 'main' ? 'main' : 'flash';
        const text = ab ? cardEffectText(def, ab.source, (def.effects as TextEffect[])[ab.source]?.text ?? '') : '';
        out.push({ kind: 'activate', cardId: e.cardId, label: `Accel [${tone === 'main' ? 'Main' : 'Flash'}]`, text, delay: t + T.castGlow });
        casting.set(e.cardId, {
          kind: 'spell',
          cardId: e.cardId,
          owner: e.player,
          tone,
          from: 'hand',
          ...(rects[`hand:${e.cardId}`] ? { fromRect: rects[`hand:${e.cardId}`] } : {}),
          delay: t,
          pulses: [t + T.castGlow],
          end: 0,
          exit: 'stay',
          fresh: true,
          exitSet: false,
          accel: true,
        });
        t += T.cast;
        draws = 0;
        break;
      }
      case 'cardShown': {
        // ไปวางนอกมือ: การ์ดที่ใช้ Accel อยู่บนเวที = ออกจากเวทีไปโซนนอกมือ · อื่น ๆ = บินจากมือไปโซนนอกมือ
        const c = casting.get(e.cardId);
        if (c && !c.exitSet) {
          const soFar = Math.max(t, ghostsEnd, ...out.filter((f) => f.kind !== 'banner' && f.kind !== 'result' && f.kind !== 'finalBlow' && f !== c).map(fxEnd));
          Object.assign(c, { end: c.from === 'stage' ? soFar : Math.max(soFar, c.delay + T.cast), exit: 'outside', exitSet: true });
        } else if (!c) {
          const rect = rects[`hand:${e.cardId}`];
          if (rect) {
            out.push({ kind: 'fly', cardId: e.cardId, from: rect, to: `[data-outside-zone="${e.player}"] [data-hand-card="${e.cardId}"]`, mode: 'move', delay: t, hideTarget: true });
            t += 480;
          }
        }
        break;
      }
      case 'spellResolved': {
        // ผลของการ์ดนี้จบแล้ว: ลง Trash ตอนนี้ (ไม่รอแอนิเมชันอื่นที่ตามมาใน action เดียวกัน เช่น จบการต่อสู้/เปลี่ยนสเต็ป)
        const c = casting.get(e.cardId);
        if (c && !c.exitSet) {
          const soFar = Math.max(t, ghostsEnd, ...out.filter((f) => f.kind !== 'banner' && f.kind !== 'result' && f.kind !== 'finalBlow' && f !== c).map(fxEnd));
          Object.assign(c, { end: c.from === 'stage' ? soFar : Math.max(soFar, c.delay + T.cast), exit: 'trash', exitSet: true });
        }
        break;
      }
      // ---------------- BS07
      case 'songPlaced': {
        if (e.from === 'used') {
          // เมจิคไทป์เพลงที่ใช้เสร็จ: ออกจากเวทีไปวางที่โซนเพลงแทนลงแทรช
          const c = casting.get(e.cardId);
          if (c && !c.exitSet) {
            const soFar = Math.max(t, ghostsEnd, ...out.filter((f) => f.kind !== 'banner' && f.kind !== 'result' && f.kind !== 'finalBlow' && f !== c).map(fxEnd));
            Object.assign(c, { end: c.from === 'stage' ? soFar : Math.max(soFar, c.delay + T.cast), exit: 'song', exitSet: true });
            // โน้ตเพลงเฉพาะเมจิคไทป์เพลง (เมจิคที่วางบนฟิลด์แบบอื่นไม่มี)
            if (!e.fieldMagic) out.push({ kind: 'idol', variant: 'notes', anchor: `[data-song-zone="${e.player}"]`, delay: c.end + T.castExit, duration: 1100 });
          }
        } else {
          const rect = rects[`hand:${e.cardId}`];
          if (rect) out.push({ kind: 'fly', cardId: e.cardId, from: rect, to: `[data-song-card="${e.cardId}"]`, mode: 'move', delay: t, hideTarget: true, revealFirst: true });
          t += 500;
          out.push({ kind: 'idol', variant: 'notes', anchor: `[data-song-zone="${e.player}"]`, delay: t, duration: 1100 });
        }
        break;
      }
      case 'songRemoved': {
        const rect = rects[`song:${e.cardId}`];
        if (rect && e.to === 'trash') out.push({ kind: 'idol', variant: 'notesBurst', rect, delay: t, duration: 900 });
        const to = e.to === 'trash' ? `[data-trash="${e.player}"]` : `[data-hand-card="${e.cardId}"]`;
        if (rect) out.push({ kind: 'fly', cardId: e.cardId, from: rect, to, mode: 'move', delay: t, hideTarget: e.to === 'hand', shrink: e.to === 'trash' });
        t += 500;
        break;
      }
      case 'onStage':
        // ลงจากเวที (กลับใต้เด็ค / เสื่อมสภาพแทน): ป้ายเล็กบนการ์ด · ฉากขึ้นเวทีเต็มจอเล่นตอนการ์ดใหม่ถูกอัญเชิญ (summoned.onStage)
        out.push({ kind: 'float', anchor: `[data-field-card="${e.cardId}"]`, text: e.exhaustedInstead ? i18n.t('On Stage · เสื่อมสภาพแทนกลับใต้เด็ค') : 'On Stage!', tone: e.exhaustedInstead ? 'bad' : 'good', delay: t });
        t += 450;
        break;
      case 'myUnit':
        out.push({ kind: 'idol', variant: 'myUnit', cardId: e.attackerId, cardIds: e.cardIds, title: e.cardIds.map((id) => shownName(db.get(s.cards[id]!.cardNo))).join(' · '), delay: t, duration: 1400 });
        t += 1400;
        break;
      case 'showdown': {
        // BS08 Showdown: ป้ายเทียบ BP แล้วค่อยแตก (destroyed ตามหลัง)
        const nm = (id: string) => shownName(db.get(s.cards[id]!.cardNo));
        out.push({ kind: 'banner', tone: 'burst', title: 'SHOWDOWN!', sub: i18n.t('{a} BP {bp} ปะทะ {b} BP {tbp}', { a: nm(e.cardId), bp: e.bp.toLocaleString(), b: nm(e.targetId), tbp: e.targetBp.toLocaleString() }), delay: t });
        out.push({ kind: 'float', anchor: `[data-field-card="${e.cardId}"]`, text: `BP ${e.bp.toLocaleString()}`, tone: e.bp > e.targetBp ? 'good' : 'bad', delay: t + 300 });
        out.push({ kind: 'float', anchor: `[data-field-card="${e.targetId}"]`, text: `BP ${e.targetBp.toLocaleString()}`, tone: e.targetBp > e.bp ? 'good' : 'bad', delay: t + 300 });
        t += 1300;
        break;
      }
      case 'sealed':
        // กติกา 16 Seal: โซลคอร์ไปไลฟ์ (ป้าย + ข้อความลอยที่ช่องไลฟ์ของผู้เล่นนั้น)
        out.push({ kind: 'idol', variant: 'seal', cardId: e.cardId, lifeOf: e.player, title: shownName(db.get(s.cards[e.cardId]!.cardNo)), delay: t, duration: T.seal });
        out.push({ kind: 'float', anchor: `[data-life="${e.player}"]`, text: '+1 Life', tone: 'good', delay: t + T.seal - 150 });
        t += T.seal;
        break;
      case 'unsealed':
        // กติกา 16 ข้อ 3: เลือกปลด Seal = วงอักขระที่ช่องไลฟ์แตก โซลคอร์ออกไป คอร์ปกติกลับเข้าไลฟ์ (จำนวนไลฟ์เท่าเดิม)
        if (!unsealShown.has(e.player)) {
          unsealShown.add(e.player);
          out.push({ kind: 'idol', variant: 'unseal', lifeOf: e.player, delay: t, duration: T.unseal });
          out.push({ kind: 'float', anchor: `[data-life="${e.player}"]`, text: i18n.t('ปลด Seal'), tone: 'bad', delay: t + 200 });
          t += 500;
        }
        break;
      case 'soulDrive':
        // บีบโซลคอร์เหนือการ์ดจนแตกกระจาย + ป้าย SOUL DRIVE (ผลของ Soul Drive เกิดหลังฉากจบ)
        out.push({ kind: 'idol', variant: 'soulDrive', cardId: e.cardId, title: shownName(db.get(s.cards[e.cardId]!.cardNo)), delay: t, duration: T.soulDrive });
        out.push({ kind: 'float', anchor: `[data-field-card="${e.cardId}"]`, text: i18n.t('Soul Core ออกจากเกม'), tone: 'bad', delay: t + Math.round(T.soulDrive * SOUL_DRIVE_BREAK) + 300 });
        t += T.soulDrive;
        break;
      case 'uTrigger': {
        // ฉาก U Trigger (Double / Triple U Trigger = event ติดกัน 2–3 ครั้งของอัลติเมทเดียวกัน รวมเป็นฉากเดียว · เดิมรวมได้แค่ 2 = Triple แตกเป็น 2 ฉาก)
        if (grouped.has(e)) break;
        const idx = events.indexOf(e);
        const group: Extract<GameEvent, { type: 'uTrigger' }>[] = [e];
        for (let j = idx + 1; j < events.length; j++) {
          const x = events[j]!;
          if (x.type === 'staticApplied') continue;
          if (x.type !== 'uTrigger' || x.cardId !== e.cardId || group.length >= 3) break;
          group.push(x);
          grouped.add(x);
        }
        // Critical Hit / Double Hit ของ U Trigger นี้ (event ตามมาหลังผลฮิต ก่อน U Trigger ครั้งถัดไป)
        let bonus: 'critical' | 'double' | undefined;
        for (let j = idx + group.length; j < events.length; j++) {
          const x = events[j]!;
          if (x.type === 'uTrigger') break;
          if (x.type === 'uTriggerBonus' && x.cardId === e.cardId) {
            bonus = x.bonus;
            grouped.add(x);
            break;
          }
        }
        const ult = s.cards[e.cardId] ?? prev.cards[e.cardId];
        const ultDef = db.get(ult!.cardNo);
        const onFieldNow = PLAYERS.some((p) => s.players[p].field.includes(e.cardId));
        out.push({
          kind: 'uTrigger',
          cardId: e.cardId,
          cardNo: ult!.cardNo,
          ultCost: onFieldNow ? fieldCost(s, db, e.cardId) : ultDef.cost,
          owner: s.cards[e.revealedId]!.owner,
          cards: group.map((g) => ({ cardId: g.revealedId, cardNo: s.cards[g.revealedId]!.cardNo, cost: g.cost, hit: g.hit })),
          ...(bonus ? { bonus } : {}),
          delay: t,
        });
        t += uTriggerDuration(group.length, !!bonus);
        break;
      }
      case 'uTriggerBonus':
        // เกิดใน action ถัดไป (หลังผู้เล่นเลือกเป้าของผลฮิต): ป้ายแยก
        if (grouped.has(e)) break;
        out.push({ kind: 'banner', tone: 'burst', title: e.bonus === 'double' ? 'DOUBLE HIT!' : 'CRITICAL HIT!', sub: shownName(db.get((s.cards[e.cardId] ?? prev.cards[e.cardId])!.cardNo)), delay: t });
        t += 900;
        break;
      case 'extraTurn':
        out.push({ kind: 'banner', tone: 'turn', title: 'EXTRA TURN!', sub: `${shownName(db.get(s.cards[e.cardId]!.cardNo))} · ${i18n.t('ได้เล่นอีก 1 เทิร์นหลังจบเทิร์นนี้')}`, delay: t });
        t += 1100;
        break;
      case 'noSummonTargets':
        // เปิดการ์ดแล้วไม่มีใบที่อัญเชิญได้ (เช่น อัลติเมท โซดิแอค เปิดเจอแต่เบรฟ): บอกให้รู้ว่าไม่ใช่บั๊ก
        out.push({ kind: 'banner', tone: 'step', title: i18n.t('ไม่มีการ์ดที่อัญเชิญได้'), sub: `${shownName(db.get((s.cards[e.cardId] ?? prev.cards[e.cardId])!.cardNo))} · ${i18n.t('เปิด {n} ใบ ไม่มีใบที่ตรงเงื่อนไข', { n: e.count })}`, delay: t });
        t += 900;
        break;
      case 'battleCancelled':
        // BS15 แบทเทิลแคนเซิล
        out.push({ kind: 'banner', tone: 'burst', title: 'BATTLE CANCEL', sub: i18n.t('จบการต่อสู้โดยไม่เทียบ BP'), delay: t });
        t += 900;
        break;
      case 'magicNegated':
        out.push({ kind: 'negate', cardId: e.cardId, bySource: e.bySource, delay: t, duration: NEGATE_MS.effect });
        t += NEGATE_MS.effectStep;
        break;
      case 'effectsLostAll': {
        // สปิริต/เน็กซัสบนสนามของฝั่งนั้นพร้อมกัน (อัลติเมทไม่โดน)
        const ids = s.players[e.player].field.filter((id) => s.cards[id] && db.get(s.cards[id]!.cardNo).type !== 'ultimate');
        for (const id of ids) out.push({ kind: 'cardActivate', cardId: id, delay: t, duration: NEGATE_MS.lost, negated: true, ...(ids.length > 1 ? { group: true } : {}), lying: exhaustedAt(id, events.indexOf(e)) });
        out.push({ kind: 'banner', tone: 'mini', player: e.player, title: 'EFFECT LOST', sub: i18n.t('ในเทิร์นนี้ สปิริต/เน็กซัสของ{player}ทั้งหมดสูญเสียเอฟเฟกต์', { player: who(e.player) }), delay: t });
        if (ids.length) t += NEGATE_MS.lostStep;
        break;
      }
      case 'extraStep':
        out.push({ kind: 'banner', tone: 'step', player: s.cards[e.cardId]!.owner, title: e.step === 'refresh' ? 'REFRESH STEP' : e.step === 'draw' ? 'DRAW STEP' : 'ATTACK STEP', sub: i18n.t('อีกครั้ง ({name})', { name: shownName(db.get(s.cards[e.cardId]!.cardNo)) }), delay: t });
        t += 900;
        break;
      case 'cleansed':
        out.push({ kind: 'float', anchor: `[data-field-card="${e.cardId}"]`, text: i18n.t('เอฟเฟกต์คู่แข่งไร้ผล'), tone: 'good', delay: t });
        t += 400;
        break;
      case 'burstActivated':
        out.push({ kind: 'banner', tone: 'burst', title: 'BURST!', sub: shownName(db.get(s.cards[e.cardId]!.cardNo)) });
        // พลิกหงายที่ช่อง Burst → เวที (ขยายให้อ่านง่าย) → เรืองแสง · ค้างจนผลจบ / รอเลือก แล้วค่อยลง Trash หรือลงสนาม
        casting.set(e.cardId, {
          kind: 'spell',
          cardId: e.cardId,
          owner: e.player,
          tone: 'burst',
          from: 'burst',
          ...(burstRect(rects, s, e.player, e.cardId) ? { fromRect: burstRect(rects, s, e.player, e.cardId) } : {}),
          delay: t,
          pulses: [t + T.castGlow],
          end: 0,
          exit: 'stay',
          fresh: true,
          exitSet: false,
        });
        t += T.cast;
        draws = 0;
        break;
      case 'cardRefreshed': {
        // ฟื้นสภาพแล้วออกจากสนามใน action เดียวกัน: ภาพการ์ดที่จะแตกลุกขึ้นก่อน (บนสนามจริงการ์ดหายไปแล้ว)
        const leaves = PLAYERS.some((p) => prev.players[p].field.includes(e.cardId)) && !PLAYERS.some((p) => s.players[p].field.includes(e.cardId));
        if (leaves && exhaustedAt(e.cardId, events.indexOf(e))) {
          refreshedAt.set(e.cardId, t);
          t += 450;
        }
        break;
      }
      case 'abilityTriggered': {
        // "ดรอว์สเต็ปของเรา" (จำนวนจั่ว +N): ไม่ผ่านคิวเอฟเฟกต์ จึงไม่มี effectResolving · การ์ดต้นเหตุยกขึ้นเรืองแสง + ข้อความเอฟเฟกต์ ก่อนจั่ว
        // (trigger อื่นมีแอนิเมชันตอน effectResolving อยู่แล้ว: ไม่ทำซ้ำ)
        const c = s.cards[e.cardId];
        if (!c || db.get(c.cardNo).abilities.find((ab) => ab.source === e.source)?.kind !== 'drawStep' || !onAnyField(e.cardId)) break;
        out.push({ kind: 'cardActivate', cardId: e.cardId, delay: t, duration: T.activate, lying: exhaustedAt(e.cardId, events.indexOf(e)) });
        out.push({ kind: 'activate', cardId: e.cardId, label: i18n.t('เอฟเฟกต์ทำงาน'), text: effectText(c.cardNo, e.source), delay: t });
        t += T.activate;
        draws = 0;
        break;
      }
      case 'staticApplied': {
        // ความสามารถถาวรลงมือ (Shield กัน, ปิดเอฟเฟกต์, ส่งใต้เด็คแทนขึ้นมือ ฯลฯ): การ์ดต้นเหตุยกขึ้นเรืองแสง + ข้อความเอฟเฟกต์ ก่อนผลจะเกิด
        const onHost = !onAnyField(e.cardId) && [s, prev].some((st) => Object.values(st.cards).some((c) => c.braves.includes(e.cardId)));
        if (!onAnyField(e.cardId) && !onHost) break;
        const idx = events.indexOf(e);
        const goneLater = PLAYERS.some((p) => prev.players[p].field.includes(e.cardId)) && !PLAYERS.some((p) => s.players[p].field.includes(e.cardId));
        const fieldRect = goneLater ? rects[`field:${e.cardId}`] : undefined;
        out.push({
          kind: 'cardActivate',
          cardId: e.cardId,
          delay: t,
          duration: T.activate,
          brave: onHost,
          ...(fieldRect ? { rect: fieldRect } : {}),
          ...(!onHost ? { lying: exhaustedAt(e.cardId, idx) } : {}),
        });
        out.push({ kind: 'activate', cardId: e.cardId, label: i18n.t('เอฟเฟกต์ถาวร'), text: effectText(s.cards[e.cardId]!.cardNo, e.source), delay: t });
        {
          const ab = db.get(s.cards[e.cardId]!.cardNo).abilities.find((a) => a.source === e.source);
          if (ab?.kind === 'destroyImmune' && ab.soloPart && onAnyField(e.cardId)) out.push({ kind: 'idol', variant: 'soloPart', cardId: e.cardId, delay: t + 200, duration: 1300 });
        }
        t += T.activate;
        draws = 0;
        break;
      }
      case 'evolved':
        // [Evolution]: สปิริตที่รับ Core ยกขึ้นเรืองแสง
        if (onAnyField(e.cardId)) out.push({ kind: 'cardActivate', cardId: e.cardId, delay: t, duration: T.activate });
        t += T.activate;
        break;
      case 'attackDeclared': {
        // อิมาจินเบรฟส่งพลังให้ผู้รวมร่างที่โจมตี (อิมาจินอยู่ที่เดิม · ผู้โจมตีมีแสงสีอิมาจินค้างจนจบการต่อสู้: ImagineHost ใน Board.tsx)
        // มีท่าพุ่ง = ส่งพลังหลังพุ่ง (การ์ดนอนลงแล้ว) ก่อนเอฟเฟกต์ "เมื่อโจมตี" · ไม่มี (ตัดสินทันที) = ส่งพลังก่อนวิ่งชน
        const power = imaginePowerOf(prev.cards[e.attackerId] ? prev : s, e.attackerId, events);
        const pushPower = () => {
          if (!power) return;
          out.push({ ...power, delay: t });
          t += IMAGINE_POWER_MS - 220;
        };
        // การโจมตีที่ถ้าไม่ป้องกัน Life คู่แข่งจะเป็น 0: แถบ Final Blow ขึ้นตั้งแต่ประกาศโจมตี
        {
          const atkOwner = prev.cards[e.attackerId]?.owner ?? s.cards[e.attackerId]!.owner;
          const lifeNow = prev.players[opponentOf(atkOwner)].life.length;
          const at0 = s.battle?.attackerId === e.attackerId ? s : prev;
          if (lifeNow > 0 && at0.cards[e.attackerId] && attackLifeDamage(at0, db, e.attackerId) >= lifeNow) out.push({ kind: 'finalBlowBanner', attackerId: e.attackerId, delay: t });
        }
        // ตัดสินใน action เดียวกัน: แสดงแค่การวิ่งชน · ยกเว้นมีเอฟเฟกต์ทำงานก่อนผลการต่อสู้ (เช่น "เมื่อสปิริตนี้โจมตี")
        // ต้องให้การ์ดพุ่ง/นอนลงก่อน แล้วเอฟเฟกต์ค่อยทำงาน แล้วจึงวิ่งชน (เริ่มจากท่านอน)
        if (charge) {
          const i0 = events.indexOf(e);
          const iHit = events.findIndex((x, i) => i > i0 && ((x.type === 'destroyed' && (x.cardId === attackerId || blockers.includes(x.cardId))) || (x.type === 'lifeLost' && x.player === defender && (x.attack || blockers.length > 0))));
          const effectFirst = events.some((x, i) => i > i0 && (iHit < 0 || i < iHit) && x.type === 'effectResolving');
          if (!effectFirst) {
            pushPower();
            break;
          }
          if (charge.kind === 'charge' && !charge.fromExhausted) charge.startLying = true;
        }
        const target = opponentOf(s.cards[e.attackerId]!.owner);
        out.push({ kind: 'lunge', cardId: e.attackerId, target: `[data-player-target="${target}"]`, delay: t, max: 36 });
        // เอฟเฟกต์ "เมื่อสปิริตนี้โจมตี" เริ่มหลังพุ่งเสร็จ (การ์ดนอนลงแล้ว)
        t += T.lunge;
        pushPower();
        break;
      }
      case 'blockDeclared': {
        if (charge) break;
        // ผู้ป้องกันนอนลงแล้วขยับเข้าหาผู้โจมตี ก่อนเอฟเฟกต์ "เมื่อสปิริตนี้ป้องกัน"
        const atk = s.battle?.attackerId ?? pb?.attackerId;
        if (atk) out.push({ kind: 'lunge', cardId: e.blockerId, target: `[data-field-card="${atk}"]`, delay: t, max: 24 });
        t += T.lunge;
        break;
      }
      case 'destroyed':
      case 'depleted': {
        if (e.type === 'destroyed' && e.stays) {
          out.push({ kind: 'float', anchor: `[data-field-card="${e.cardId}"]`, text: i18n.t('ถูกทำลาย → อยู่ต่อ (เสื่อมสภาพ)'), tone: 'bad', delay: t });
          t += 450;
          break;
        }
        const rect = rects[`field:${e.cardId}`];
        const battle = e.type === 'destroyed' && (e.cardId === attackerId || blockers.includes(e.cardId));
        // ผู้โจมตีที่แพ้: วิ่งกลับถึงที่เดิมก่อน แล้วค่อยแตก
        const recoil = !!charge && attackerDies && e.cardId === attackerId && hitAt !== null;
        if (rect) {
          // ผู้ป้องกันที่แพ้: ภาพแตก (GHOST_MS.destroyBreak) ตรงกับเสียงระเบิดในไฟล์เสียงวิ่งชน
          const blockerHit = battle && !recoil && blockers.includes(e.cardId);
          const boomLag = blockerHit ? chargeBoomLag : 0;
          const elementKill = blockerHit && charge?.kind === 'charge' && charge.big && charge.kill ? charge.element : undefined;
          // ภาพการ์ดถูกทำลายเดินตามเสียงระเบิดจริง (วิเคราะห์จากไฟล์ที่ถอดรหัสแล้ว) · ไม่มีไฟล์/ยังไม่ถอดรหัส = ค่ากลาง
          const boom = elementKill && charge?.kind === 'charge' ? ((charge.sound && hasSfxFile(charge.sound.name) ? attackBoomShape(charge.sound.name) : null) ?? DEFAULT_BOOM) : undefined;
          const delay = recoil ? hitAt! - T.hit + T.chargeEnd : at(battle) + boomLag;
          const push = ((): [number, number] | undefined => {
            if (!blockerHit || charge?.kind !== 'charge' || !rect) return undefined;
            const dx = rect.x + rect.w / 2 - (charge.from.x + charge.from.w / 2);
            const dy = rect.y + rect.h / 2 - (charge.from.y + charge.from.h / 2);
            const d = Math.hypot(dx, dy) || 1;
            return [dx / d, dy / d];
          })();
          const owner = s.cards[e.cardId]!.owner;
          const slot = prev.players[owner].field.filter((id) => db.get(prev.cards[id]!.cardNo).type !== 'nexus' || !!nexusSpiritOf(prev, db, id)).indexOf(e.cardId);
          // ผู้โจมตีที่แพ้: แตกตรงจุดที่กระเด็นกลับมาหยุด (CHARGE_KNOCK = 0: ช่องเดิมบนสนาม แบบตั้งตรง)
          const knock = recoil && charge?.kind === 'charge' && typeof charge.target !== 'string' ? chargeKnockRect(rect, charge.fromExhausted, charge.target) : null;
          const refreshAt = refreshedAt.get(e.cardId);
          out.push({ kind: 'ghost', cardId: e.cardId, owner, slot, cardNo: s.cards[e.cardId]!.cardNo, rect: knock ?? rect, mode: e.type === 'destroyed' ? 'destroy' : 'deplete', delay, hiddenUntilStart: recoil, ...(elementKill && boom && e.type === 'destroyed' ? { element: elementKill, boom } : {}), ...(push ? { push } : {}), ...(boomLag > 0 ? { hitLead: boomLag } : {}), ...(blockerHit && charge?.kind === 'charge' && charge.sound && hasSfxFile(charge.sound.name) && ATTACK_CUES[charge.sound.name].noShatter ? { noShatter: true as const } : {}), ...(refreshAt !== undefined && !knock ? { refreshAt } : {}) });
          ghostsGone = Math.max(ghostsGone, delay + (boom ? elementGhostTimes(boom).total : e.type === 'destroyed' ? GHOST_MS.destroy : GHOST_MS.deplete) + 60);
          ghostsEnd = Math.max(ghostsEnd, delay + (boom ? elementGhostTimes(boom).total - (GHOST_MS.destroy - T.ghostDestroy) : e.type === 'destroyed' ? T.ghostDestroy : T.ghost));
        }
        break;
      }
      case 'lifeLost':
        if (e.amount > 0) {
          const burnAt = events.indexOf(e);
          const burn: ReturnType<typeof burnFinisherFor> = hitAt === null ? burnFinisherFor(s, events, burnAt) : null;
          const burnFrom = burn && rects[`field:${burn.cardId}`];
          if (burn && burnFrom) {
            // ท่าปิดเกมด้วยเอฟเฟกต์ (แม็กนาไมเซอร์ Double Hit): ฉากของการ์ดต้นเหตุยิงใส่ไลฟ์ แทนตัวเลขลดไลฟ์เฉย ๆ
            const was = prev.cards[burn.cardId]?.state === 'exhausted';
            // ศรทะลวงดารา: การ์ดที่เอฟเฟกต์เดียวกันเพิ่งทำลาย = ศรเจาะก่อนถึงไลฟ์ → ฉากวาดใบนั้นเอง เริ่มตรงจังหวะที่มันถูกทำลาย
            const before = events[burnAt - 1];
            const gi = burn.id === 'sagittoPierce' && before?.type === 'destroyed' ? out.findIndex((f) => f.kind === 'ghost' && f.cardId === before.cardId && f.owner === e.player) : -1;
            const gone = gi >= 0 ? (out.splice(gi, 1)[0] as Extract<FxInput, { kind: 'ghost' }>) : null;
            // รอการ์ดต้นเหตุเรืองแสง "เอฟเฟกต์ทำงาน" จบก่อน (ไม่งั้นเห็นการ์ดเดียวกันสองใบ)
            if (gone) t = Math.max(gone.delay, ...out.map((f) => (f.kind === 'cardActivate' && f.cardId === burn.cardId ? f.delay + f.duration : 0)));
            const landAt: number = t + FINISHER_MS[burn.id].hit;
            hitAt = landAt;
            out.push({
              kind: 'charge',
              cardId: burn.cardId,
              cardNo: s.cards[burn.cardId]!.cardNo,
              from: burnFrom,
              target: `[data-player-target="${e.player}"]`,
              fromExhausted: was,
              ...(!was && exhaustedAt(burn.cardId, burnAt) ? { startLying: true } : {}),
              toExhausted: s.cards[burn.cardId]!.state === 'exhausted',
              dies: false,
              finisher: { id: burn.id, limbs: imagineLimbs(prev, burn.cardId), hits: burn.hits, life: e.amount, soulLife: soulInLife(prev, e.player), ...(gone ? { victim: { cardNo: gone.cardNo, foil: s.cards[gone.cardId]?.foil, owner: gone.owner, rect: gone.rect } } : {}) },
              ...(isBowFinisher(burn.id) ? { gems: attackGemColors(prev, burn.cardId) } : {}),
              delay: t,
            });
            out.push({ kind: 'damage', player: e.player, amount: e.amount, big: true, delay: landAt, finisher: burn.id });
            t = landAt + 250;
            break;
          }
          const direct = !!charge && e.player === defender && blockers.length === 0;
          // เสีย Life จากการโจมตีเอง = จังหวะชน, จากเอฟเฟกต์ที่ทำงานทีหลัง (เช่น ส่งไลฟ์ลงรีเสิร์ฟ) = ตามคิวเอฟเฟกต์
          // ไม่ถูกป้องกัน: นับเป็นจังหวะชนเฉพาะไลฟ์ที่หายเพราะการโจมตีจริง (เอฟเฟกต์ "เมื่อโจมตี" ส่งไลฟ์ เช่น มิสึรุกิ = ตามคิวเอฟเฟกต์)
          const fromBattle = e.player === defender && !effectAfterHit && (blockers.length > 0 || !!e.attack);
          const lossAt = at(fromBattle);
          out.push({ kind: 'damage', player: e.player, amount: e.amount, big: direct && fromBattle, delay: lossAt, ...(direct && fromBattle && charge?.kind === 'charge' && charge.finisher ? { finisher: charge.finisher.id } : {}) });
          // กติกา 16: โซลคอร์หลุดจากไลฟ์ = Seal สลาย (เทียบ state ก่อน/หลัง · ครั้งเดียวต่อ action)
          const soulIn = (st: GameState) => st.players[e.player].life.some((c) => st.cores[c]?.isSoul);
          if (!unsealShown.has(e.player) && soulIn(prev) && !soulIn(s)) {
            unsealShown.add(e.player);
            out.push({ kind: 'idol', variant: 'unseal', lifeOf: e.player, delay: lossAt + 250, duration: T.unseal });
            out.push({ kind: 'float', anchor: `[data-life="${e.player}"]`, text: i18n.t('Seal สลาย'), tone: 'bad', delay: lossAt + 450 });
          }
          if (!fromBattle) t += 700;
        }
        break;
      case 'exhausted':
        out.push({ kind: 'float', anchor: `[data-field-card="${e.cardId}"]`, text: i18n.t('เสื่อมสภาพ'), tone: 'bad', delay: t });
        t += 350;
        break;
      case 'bounced': {
        const rect = rects[`field:${e.cardId}`];
        // ค้างที่ช่องบนสนามจนถึงคิวของตัวเอง (FlyCard fill both) แล้วบินขึ้นมือ · กลับหลายตัวในเอฟเฟกต์เดียว = ไล่ตามกันถี่ ๆ
        if (rect) out.push({ kind: 'fly', cardId: e.cardId, from: rect, to: `[data-hand-card="${e.cardId}"]`, mode: 'move', delay: t, hideTarget: true, revealFirst: true, fromRotate: lyingRot(e.cardId) });
        out.push({ kind: 'float', anchor: `[data-hand-card="${e.cardId}"]`, text: i18n.t('กลับขึ้นมือ'), tone: 'bad', delay: t });
        t += 260;
        break;
      }
      case 'returnedToDeck': {
        // การ์ดบนสนามบินกลับเด็ค (คว่ำ)
        const rect = rects[`field:${e.cardId}`];
        if (rect) out.push({ kind: 'fly', cardId: e.cardId, from: rect, to: `[data-deck="${e.player}"]`, mode: 'move', shrink: true, faceDown: true, delay: t, hideTarget: false, fromRotate: lyingRot(e.cardId) });
        out.push({ kind: 'float', anchor: `[data-deck="${e.player}"]`, text: e.where === 'top' ? i18n.t('บนสุดเด็ค') : i18n.t('ใต้สุดเด็ค'), tone: 'bad', delay: t });
        t += 500;
        break;
      }
      case 'voidCore':
        out.push({
          kind: 'float',
          // คอร์วอยด์ลงแทรช (เอปวิป): ป้ายขึ้นที่แทรช ไม่ใช่รีเสิร์ฟ
          anchor: e.cardId ? `[data-field-card="${e.cardId}"]` : e.trash ? `[data-trash="${e.player}"]` : e.side ? `[data-deck="${e.player}"]` : `[data-reserve="${e.player}"]`,
          text: `+${e.count} Core`,
          tone: 'good',
          delay: t,
        });
        t += 300;
        break;
      case 'soulToReserve':
        out.push({ kind: 'float', anchor: `[data-field-card="${e.cardId}"]`, text: 'Soul Core → Reserve', tone: 'good', delay: t });
        break;
      case 'coresToTrash':
        out.push({ kind: 'float', anchor: `[data-field-card="${e.cardId}"]`, text: `-${e.count} Core`, tone: 'bad', delay: t });
        break;
      case 'coresRemoved':
        out.push({ kind: 'float', anchor: `[data-field-card="${e.cardId}"]`, text: `-${e.count} Core`, tone: 'bad', delay: t });
        t += 350;
        break;
      case 'cardsToDeckBottom': {
        // BS32 คิชูด็อก ฯลฯ: การ์ดบนสนาม + ในมือทั้งหมดไปใต้สุดเด็ค = ป้ายอธิบายก่อน แล้วการ์ดบินจากที่เดิมทีละใบ (ผู้เล่นรายงานบ่อย: การ์ดหายไปเฉย ๆ)
        if (e.mass) {
          const src = e.mass.sourceIds.map((id) => s.cards[id] ?? prev.cards[id]).filter((c) => !!c);
          const by = src.length ? shownName(db.get(src[0]!.cardNo)) : '';
          const what = [e.mass.fieldCount ? i18n.t('สนาม {n} ใบ', { n: e.mass.fieldCount }) : '', e.mass.handCount ? i18n.t('ในมือ {n} ใบ', { n: e.mass.handCount }) : ''].filter(Boolean).join(' + ');
          out.push({
            kind: 'banner',
            tone: 'burst',
            title: i18n.t('กลับใต้สุดเด็คทั้งหมด!'),
            sub: `${by ? by + ': ' : ''}${i18n.t('{player}จั่วตั้งแต่ 2 ใบในครั้งเดียว → การ์ด{what}ไปใต้สุดเด็ค', { player: who(e.player), what })}`,
            delay: t,
          });
          // การ์ดเริ่มบินจากที่เดิมทันที (state ใหม่ไม่มีการ์ดเหล่านี้แล้ว: รอนาน = เห็นการ์ดหายก่อน)
        }
        const step = e.mass ? 140 : 120;
        e.cardIds.forEach((id, i) =>
          out.push({
            kind: 'fly',
            cardId: id,
            // การ์ดบนสนาม / เบรฟ / ในมือ: บินจากที่เดิม (เดิมเริ่มที่เด็ค = เหมือนหายไปเฉย ๆ)
            from: rects[`field:${id}`] ?? rects[`brave:${id}`] ?? rects[`hand:${id}`] ?? fromReveal(id, `[data-deck="${e.player}"]`),
            ...(rects[`field:${id}`] ? { fromRotate: lyingRot(id) } : {}),
            to: `[data-deck="${e.player}"]`,
            mode: 'move',
            shrink: true,
            faceDown: true,
            // การ์ดที่แสดงอยู่ในพัด: เริ่มแบบหงาย (ไม่บังพัด) แล้วพลิกคว่ำกลางทาง
            ...(revealed.has(id) || (e.mass && rects[`field:${id}`]) ? { revealFirst: true } : {}),
            delay: t + i * step,
            hideTarget: false,
          }),
        );
        if (e.mass && e.cardIds.length) {
          out.push({ kind: 'float', anchor: `[data-deck="${e.player}"]`, text: i18n.t('ใต้สุดเด็ค ×{n}', { n: e.cardIds.length }), tone: 'bad', delay: t + e.cardIds.length * step });
          t += e.cardIds.length * step + 400;
        } else t += 300;
        break;
      }
      case 'braved': {
        // อัญเชิญมารวมร่างใน action นี้: ภาพบินเล่นไปแล้วตอน summoned
        const summonedNow = events.some((x) => x.type === 'summoned' && x.cardId === e.cardId);
        // อิมาจินเบรฟ (กติกา 17): อิมาจินอยู่กับที่ ผู้รวมร่างกระโดดเข้าข้างอิมาจินแทน
        const imNow = s.cards[e.cardId]?.imagine;
        if (imNow && (imNow.right === e.hostId || imNow.left === e.hostId)) {
          const hostRect = rects[`field:${e.hostId}`];
          if (hostRect) {
            shiftRow(e.hostId, t);
            out.push({ kind: 'fly', cardId: e.hostId, from: hostRect, to: `[data-field-card="${e.hostId}"] > div:first-child`, via: imagineSel(e.cardId), braveId: e.cardId, mode: 'link', delay: t, hideTarget: true, fromRotate: lyingRot(e.hostId) });
            t += BRAVE_MS.link;
          }
          out.push({ kind: 'float', anchor: `[data-field-card="${e.hostId}"]`, text: 'BRAVE!', tone: 'good', delay: t - (hostRect ? braveSettle('link') : 0), sound: 'brave' });
          break;
        }
        // รวมร่างจากสนาม (เบรฟเดี่ยว) หรือย้ายจากผู้รวมร่างเดิม (ตำแหน่งช่องเบรฟเดิม)
        const rect = summonedNow ? undefined : (rects[`field:${e.cardId}`] ?? rects[`brave:${e.cardId}`]);
        if (rect) {
          shiftRow(e.cardId, t);
          out.push({ kind: 'fly', cardId: e.cardId, from: rect, to: `[data-brave-card="${e.cardId}"]`, via: `[data-field-card="${e.hostId}"] > div:first-child`, mode: 'equip', delay: t, hideTarget: true, ...(rects[`field:${e.cardId}`] ? { fromRotate: lyingRot(e.cardId) } : {}) });
          t += BRAVE_MS.equip;
        }
        // ป้าย/เสียง BRAVE! ตรงจังหวะที่สอดเข้าที่ (ไม่ใช่ตอนท่าจบ)
        out.push({ kind: 'float', anchor: `[data-field-card="${e.hostId}"]`, text: 'BRAVE!', tone: 'good', delay: t - (rect || summonedNow ? braveSettle('equip') : 0), sound: 'brave' });
        break;
      }
      case 'advented': {
        // BS30 Advent (煌臨): การ์ดจากมือลอยขึ้น → เสาแสง + ADVENT → กระแทกลงซ้อนบนสปิริต (ตำแหน่งเดิม)
        // X-Rare ขึ้นไป: Cut-in แบบเดียวกับอัญเชิญ X-Rare (ป้าย ADVENT) ก่อน แล้วการ์ดลอยจากกลางจอลงซ้อน (เสาแสงรุ้ง)
        const advNo = s.cards[e.cardId]!.cardNo;
        const advRank = rarityOf(db.get(advNo).rarity)?.rank ?? 0;
        const xr = advRank >= 5;
        // ลำดับ: แสงโพยพุ่งจากร่างต้น → พุ่งขึ้นสุดขอบจอ (ADVENT_CALL_MS) → การ์ด Advent กลางจอ / Cut-in X-Rare (mid) → ลงจากกลางจอไปซ้อนบนร่างต้น (ADVENT_LAND_MS)
        // ฉากแสดงการ์ดเดิมทับช่องเป้าตลอด จนการ์ดใหม่กระแทกลง
        const cut = xr && wantCutIn(s, events, e, advNo);
        const special = advRank >= 6;
        const mid = cut ? (special ? T.cutInSpecial : T.cutIn) : ADVENT_CENTER_MS;
        out.push({ kind: 'advent', cardId: e.cardId, cardNo: advNo, oldCardNo: s.cards[e.sourceId]!.cardNo, foil: s.cards[e.cardId]?.foil, oldFoil: s.cards[e.sourceId]!.foil, owner: e.player, delay: t, mid, ...(cut ? { cut: true } : {}), ...(xr ? { xrare: true } : {}) });
        if (cut) out.push({ kind: 'summon', cardId: e.cardId, level: cardLevel(s, db, e.cardId), bp: currentBpSafe(s, e.cardId), delay: t + ADVENT_CALL_MS, special, advent: shownName(db.get(s.cards[e.sourceId]!.cardNo)), ...cutinElement(advNo) });
        t += ADVENT_CALL_MS + mid + ADVENT_LAND_MS;
        break;
      }
      case 'adventSourceDiscarded': {
        const host = s.cards[e.cardId];
        const src = s.cards[e.sourceId];
        if (host && src) {
          out.push({ kind: 'advDetach', cardId: e.cardId, hostNo: host.cardNo, sourceNo: src.cardNo, hostFoil: host.foil, sourceFoil: src.foil, owner: src.owner, delay: t });
          t += ADVENT_DETACH_MS;
        }
        break;
      }
      case 'cardSwapped': {
        // BS35 ก็อด-เซคส์ -รูปแบบจุดจบ-: การ์ดบนสนามเปลี่ยนเป็นใบจากมือ (ตำแหน่งเดิม)
        // X-Rare ขึ้นไป: ฉากเดียวกับอัญเชิญ X-Rare = Cut-in แล้วการ์ดทุบลงช่องเดิม (เจ้าของโปรเจกต์ขอ 86.14.2 · ตามตั้งค่า Cut-in การ์ด X)
        const swapped = s.cards[e.fieldId];
        const swapRank = swapped ? (rarityOf(db.get(swapped.cardNo).rarity)?.rank ?? 0) : 0;
        if (swapped && swapRank >= 5 && wantCutIn(s, events, e, swapped.cardNo)) {
          const special = swapRank >= 6;
          const oldNo = s.cards[e.handId]?.cardNo;
          out.push({ kind: 'summon', cardId: e.fieldId, level: cardLevel(s, db, e.fieldId), bp: currentBpSafe(s, e.fieldId), ...cutinElement(swapped.cardNo), delay: t, special, ...(oldNo ? { swapFrom: shownName(db.get(oldNo)) } : {}) });
          t += special ? T.cutInSpecial : T.cutIn;
          out.push({ kind: 'fly', cardId: e.fieldId, from: 'center', to: `[data-field-card="${e.fieldId}"] > div:first-child`, mode: 'play', heavy: true, delay: t, hideTarget: true });
          t += T.landHeavy;
        }
        out.push({ kind: 'float', anchor: `[data-field-card="${e.fieldId}"]`, text: i18n.t('สลับจากมือ!'), tone: 'good', delay: t });
        t += 600;
        break;
      }
      case 'braveSeparated': {
        // อิมาจินเบรฟ (กติกา 17): ผู้รวมร่างที่แยกออกร่อนออกจากกลุ่มไปที่ใหม่ · ฝั่งสุดท้าย = อิมาจินเลื่อนลงสนามในรูปแบบสปิริต
        const before = prev.cards[e.cardId]?.imagine;
        if (!e.stays) break;
        if (!before) {
          // เบรฟธรรมดา: เลื่อนออกจากใต้ผู้รวมร่าง เส้นพลังขาด แล้วร่อนลงสนาม (เดิมไม่มีแอนิเมชัน การ์ดวาร์ปไปที่ใหม่)
          const r = rects[`brave:${e.cardId}`];
          if (!r || !s.players[s.cards[e.cardId]!.owner].field.includes(e.cardId)) break;
          const host = Object.values(prev.cards).find((c) => c.braves.includes(e.cardId));
          shiftRow(e.cardId, t);
          out.push({ kind: 'fly', cardId: e.cardId, from: r, to: `[data-field-card="${e.cardId}"] > div:first-child`, ...(host ? { via: `[data-field-card="${host.id}"] > div:first-child`, fromRotate: lyingRot(host.id) } : {}), mode: 'detach', delay: t, hideTarget: true });
          out.push({ kind: 'float', anchor: `[data-field-card="${e.cardId}"]`, text: i18n.t('แยกร่าง'), tone: 'bad', delay: t + Math.round(BRAVE_MS.detach * 0.5) });
          t += BRAVE_MS.detach;
          break;
        }
        const after = s.cards[e.cardId]?.imagine ?? {};
        const gone = (['left', 'right'] as const).map((x) => before[x]).filter((h): h is string => !!h && h !== after.left && h !== after.right);
        let moved = false;
        for (const h of gone) {
          const r = rects[`field:${h}`];
          if (!r || !s.players[s.cards[h]!.owner].field.includes(h)) continue;
          shiftRow(h, t);
          out.push({ kind: 'fly', cardId: h, from: r, to: `[data-field-card="${h}"] > div:first-child`, via: imagineSel(e.cardId), braveId: e.cardId, mode: 'unlink', delay: t, hideTarget: true, fromRotate: lyingRot(h) });
          out.push({ kind: 'float', anchor: `[data-field-card="${h}"]`, text: i18n.t('แยกร่าง'), tone: 'bad', delay: t + Math.round(BRAVE_MS.unlink * 0.5) });
          moved = true;
        }
        const imRect = rects[`brave:${e.cardId}`];
        if (imRect && s.players[s.cards[e.cardId]!.owner].field.includes(e.cardId)) {
          shiftRow(e.cardId, t);
          out.push({ kind: 'fly', cardId: e.cardId, from: imRect, to: `[data-field-card="${e.cardId}"] > div:first-child`, mode: 'glide', delay: t + 160, hideTarget: true });
          moved = true;
        }
        if (moved) t += BRAVE_MS.unlink;
        break;
      }
      case 'catalyze':
        // บาเซล (U Trigger) สั่งใช้เบิร์สธรรมดา ไม่ใช่ Catalyze: ไม่ขึ้นป้าย CATALYZE (ป้าย BURST! ของเบิร์สนั้นตามมาเอง)
        if (e.plain) break;
        out.push({ kind: 'banner', tone: 'burst', title: 'CATALYZE!', sub: shownName(db.get(s.cards[e.burstId]!.cardNo)), delay: t });
        t += 600;
        break;
      case 'lifeGained':
        out.push({ kind: 'float', anchor: `[data-life="${e.player}"]`, text: `+${e.amount} Life`, tone: 'good', delay: t });
        break;
      case 'bpBuffed':
        out.push({
          kind: 'float',
          anchor: `[data-field-card="${e.cardId}"]`,
          text: e.amount >= 0 ? `BP +${e.amount.toLocaleString()}` : `BP -${(-e.amount).toLocaleString()}`,
          tone: e.amount >= 0 ? 'good' : 'bad',
          delay: t,
          sound: e.amount >= 0 ? 'bpUp' : 'bpDown',
        });
        // ลดจนถูกทำลาย: ให้เห็นป้าย BP ก่อนการ์ดแตก · ลดหลายใบติดกัน = ป้ายขึ้นพร้อมกัน
        const after = events[events.indexOf(e) + 1];
        if (e.amount < 0 && !(after?.type === 'bpBuffed' && after.amount < 0)) t += events.some((x) => (x.type === 'destroyed' || x.type === 'depleted') && x.cardId === e.cardId) ? 800 : 500;
        break;
      case 'cardLocked':
        if (e.negated) {
          if (onAnyField(e.cardId)) out.push({ kind: 'cardActivate', cardId: e.cardId, delay: t, duration: NEGATE_MS.lost, negated: true, lying: exhaustedAt(e.cardId, events.indexOf(e)) });
          if (e.negated === 'locked') out.push({ kind: 'float', anchor: `[data-field-card="${e.cardId}"]`, text: i18n.t('โจมตี/ป้องกันไม่ได้'), tone: 'bad', delay: t + NEGATE_MS.lostStep });
          t += NEGATE_MS.lostStep;
          break;
        }
        out.push({ kind: 'float', anchor: `[data-field-card="${e.cardId}"]`, text: i18n.t('โจมตี/ป้องกันไม่ได้ในเทิร์นนี้'), tone: 'bad', delay: t });
        t += 450;
        break;
      case 'coresPaidToBlock':
        out.push({ kind: 'float', anchor: `[data-reserve="${e.player}"]`, text: i18n.t('-{n} Core (ค่าป้องกัน)', { n: e.count }), tone: 'bad', delay: t });
        t += 350;
        break;
      case 'attackBanned':
        out.push({ kind: 'banner', tone: 'step', title: i18n.t('ห้ามโจมตี'), sub: i18n.t('สปิริตของ{player}โจมตีไม่ได้ในเทิร์นนี้', { player: who(e.player) }), delay: t });
        t += 900;
        break;
      case 'discarded': {
        // ทิ้งจากมือ: รวมใบที่ทิ้งต่อเนื่องกันเป็นชุดเดียว หงายเรียงกลางจอให้ทั้งสองฝั่งเห็น แล้วแตกลง Trash
        if (grouped.has(e)) break;
        const i0 = events.indexOf(e);
        const ids: string[] = [];
        for (let i = i0; i < events.length; i++) {
          const x = events[i]!;
          if (x.type !== 'discarded' || x.player !== e.player) break;
          grouped.add(x);
          ids.push(x.cardId);
        }
        const fromHand: Record<string, Rect> = {};
        for (const id of ids) {
          const r = rects[`hand:${id}`];
          if (r) fromHand[id] = r;
        }
        out.push({ kind: 'mill', owner: e.player, cardIds: ids, delay: t, fromHand, title: i18n.t('{player}ทิ้งการ์ดจากมือ', { player: who(e.player) }) });
        t += millDuration(ids.length) - 600;
        draws = 0;
        break;
      }
      case 'cardsRevealed':
        // ไม่มีใบที่เลือกได้ (ไม่มีการเลือกตามมา): แสดงพัดครู่หนึ่ง แล้วค่อยทิ้งลง Trash
        if (s.choice?.kind !== 'card' || !s.choice.revealed) {
          e.cardIds.forEach((id) => revealed.add(id));
          // เปิดการ์ดในมือ (เทพมารคำราม ฯลฯ ที่ไม่มีใบให้ทิ้ง): หัวข้อบอกว่าเป็นมือ (เดิมขึ้นว่า "จากเด็ค") + นานขึ้น · อ่านต่อได้ที่แผง HandPeek
          const fromHand = e.cardIds.every((id) => prev.players[e.player].hand.includes(id) || !!prev.players[e.player].partner?.hand.includes(id));
          const toTrash = events.some((x) => x.type === 'milled');
          // เบิร์สที่คว่ำอยู่ถูกหงายให้ดู (เอฟเฟกต์ดูเบิร์ส / กันการทิ้งแล้วคว่ำกลับ / กลับขึ้นมือ)
          const fromBurst = e.cardIds.length === 1 && [prev.players[e.player], prev.players[e.player].partner].some((z) => z?.burst === e.cardIds[0]);
          const kept = fromBurst && events.some((x) => x.type === 'staticApplied' && x.cardId === e.cardIds[0]);
          const long = fromHand || fromBurst;
          const title = kept ? i18n.t('เบิร์สของ{player} · ไม่ถูกทิ้ง', { player: who(e.player) }) : fromBurst ? i18n.t('เบิร์สของ{player}', { player: who(e.player) }) : fromHand ? i18n.t('การ์ดในมือของ{player}', { player: who(e.player) }) : toTrash ? undefined : i18n.t('แสดงการ์ดจากเด็ค · ไม่มีใบที่เลือกได้ ไว้ใต้สุดเด็ค');
          out.push({ kind: 'reveal', owner: e.player, cardIds: e.cardIds, chosen: null, delay: t, duration: long ? 2400 : 1550, title });
          t += long ? 2050 : 1200;
        }
        break;
      case 'milled': {
        if (e.cardIds.every((id) => uRevealed.has(id))) break;
        const fresh = e.cardIds.filter((id) => !revealed.has(id) && !uRevealed.has(id));
        if (fresh.length > 0) {
          out.push({ kind: 'mill', owner: e.player, cardIds: fresh, delay: t });
          t += millDuration(fresh.length) - 600;
        }
        e.cardIds.filter((id) => revealed.has(id)).forEach((id, i) =>
          out.push({
            kind: 'fly',
            cardId: id,
            from: fromReveal(id, `[data-deck="${e.player}"]`),
            to: `[data-trash="${e.player}"]`,
            mode: 'move',
            shrink: true,
            delay: t + i * 120,
            hideTarget: false,
          }),
        );
        if (fresh.length < e.cardIds.length) t += 250 + (e.cardIds.length - fresh.length) * 120;
        break;
      }
      // BS17 ออร์แกนปีกทองคำ: ใบบนสุดเด็คบินคว่ำไปใต้เน็กซัส / การ์ดใต้เน็กซัสบินลงแทรช
      case 'deckToUnder':
        e.cardIds.forEach((id, i) =>
          // BS19 บาร็อค บอร์โดซ์: จากมือ (ตำแหน่งการ์ดในมือก่อน action ถ้ามี)
          out.push({ kind: 'fly', cardId: id, from: (e.fromHand ? rects[`hand:${id}`] : undefined) ?? `[data-deck="${e.player}"]`, to: `[data-under="${e.cardId}"]`, mode: 'move', faceDown: true, shrink: true, delay: t + i * 160, hideTarget: false }),
        );
        t += 450 + e.cardIds.length * 160;
        break;
      case 'underDiscarded':
        out.push({ kind: 'fly', cardId: e.cardId, from: `[data-under="${e.nexusId}"]`, to: `[data-trash="${e.player}"]`, mode: 'move', shrink: true, delay: t, hideTarget: false });
        t += 550;
        break;
      case 'cardToHand':
        out.push({
          kind: 'fly',
          cardId: e.cardId,
          from: fromReveal(e.cardId, e.from === 'deck' ? `[data-deck="${e.player}"]` : `[data-trash="${e.player}"]`),
          to: `[data-hand-card="${e.cardId}"]`,
          mode: 'move',
          delay: t,
          hideTarget: true,
          // การ์ดในแทรช / การ์ดที่แสดงจากเด็ค เป็นข้อมูลเปิด: บินแบบหงายให้ทั้งสองฝ่ายเห็น แล้วค่อยพลิกคว่ำตอนเข้ามือที่อีกฝ่ายมองไม่เห็น
          ...(e.from === 'trash' || revealed.has(e.cardId) ? { revealFirst: true, revealLate: true } : {}),
        });
        break;
      case 'burstDiscarded': {
        const slot = burstRect(rects, s, e.player, e.cardId);
        // ถูกเอฟเฟกต์ทำลาย: หงายการ์ดที่ช่อง Burst ให้เห็น → ร้าวแล้วแตก → ดวงวิญญาณลอยลง Trash (แบบเดียวกับสปิริตถูกทำลาย)
        if (e.byEffect && slot) {
          out.push({ kind: 'float', anchor: burstSeatSel(s, e.player, e.cardId), text: i18n.t('BURST ถูกทำลาย!'), tone: 'bad', delay: t });
          out.push({ kind: 'ghost', cardId: e.cardId, owner: e.player, slot: -1, cardNo: s.cards[e.cardId]!.cardNo, rect: slot, mode: 'destroy', delay: t + 150 });
          t += 150 + T.ghostDestroy;
          break;
        }
        out.push({ kind: 'fly', cardId: e.cardId, from: slot ?? burstSeatSel(s, e.player, e.cardId), to: `[data-trash="${e.player}"]`, mode: 'move', shrink: true, delay: t, hideTarget: false });
        break;
      }
      case 'burstToHand': {
        // ช่อง Burst → มือ (คว่ำ: ไม่เปิดเผยการ์ด)
        const slot = burstRect(rects, s, e.player, e.cardId);
        out.push({ kind: 'fly', cardId: e.cardId, from: slot ?? burstSeatSel(s, e.player, e.cardId), to: `[data-hand-card="${e.cardId}"]`, mode: 'move', faceDown: true, delay: t, hideTarget: true });
        out.push({ kind: 'float', anchor: `[data-hand-card="${e.cardId}"]`, text: i18n.t('BURST กลับขึ้นมือ'), tone: 'bad', delay: t });
        t += 260;
        break;
      }
      case 'burstSet': {
        if (e.replacedCardId) {
          out.push({ kind: 'fly', cardId: e.replacedCardId, from: burstRect(rects, s, e.player, e.replacedCardId) ?? null, to: `[data-trash="${e.player}"]`, mode: 'move', shrink: true, delay: t, hideTarget: false });
        }
        // 2VS2: ใบที่เพิ่งเซ็ทอาจอยู่ในช่องของเพื่อนร่วมทีม (players[p].burst = เฉพาะที่นั่งที่สลับอยู่)
        const nowSet = [s.players[e.player].burst, s.players[e.player].partner?.burst];
        const before = [prev.players[e.player].burst, prev.players[e.player].partner?.burst];
        const set = nowSet.find((b) => b && !before.includes(b)) ?? s.players[e.player].burst;
        // ใบใหม่: ออกจากมือแบบหงาย (เฉพาะคนที่เห็นมือนั้น) แล้วพลิกคว่ำกลางทาง · ใบเดิมออกจากช่องก่อนเล็กน้อย
        // ช่อง Burst ซ่อนใบใหม่ไว้จนบินถึง (hideTarget)
        if (set) {
          out.push({
            kind: 'fly',
            cardId: set,
            from: rects[`hand:${set}`] ?? rects[`field:${set}`] ?? null,
            to: burstSeatSel(s, e.player, set),
            mode: 'move',
            delay: t + (e.replacedCardId ? 250 : 0),
            hideTarget: true,
            faceDown: true,
            flipMid: true,
            landSound: 'burstSet',
          });
          t += e.replacedCardId ? 250 : 0;
        }
        break;
      }
      case 'gameOver': {
        // ประกาศผลหลังแอนิเมชันทั้งหมดเล่นจบ; แพ้เพราะ Life เป็น 0 = FINAL BLOW ตรงจังหวะที่โดนตี
        const end = Math.max(t, ...out.map(fxEnd));
        let at = end + 300;
        if (e.reason === 'lifeZero') {
          const loser = opponentOf(e.winner);
          const hit = [...out].reverse().find((f): f is Extract<FxInput, { kind: 'damage' }> => f.kind === 'damage' && f.player === loser);
          const fb = hit?.delay ?? end;
          if (hit) hit.lethal = true;
          out.push({ kind: 'finalBlow', loser, winner: e.winner, delay: fb, direct: !!hit?.big, ...(hit?.finisher ? { finisher: hit.finisher } : {}) });
          at = Math.max(end + 300, fb + T.finalBlow);
        }
        out.push({ kind: 'result', winner: e.winner, reason: e.reason, delay: at });
        break;
      }
    }
  }
  // ไร้ผลจากความสามารถถาวร (เมียวโอดาบแดง / เจ้าหญิงตกสวรรค์ เอลชา / No.38 เลิฟพรินเซส / พรีสเนค ฯลฯ): ไม่มี event → เทียบสถานะก่อน/หลัง
  // การ์ดที่อยู่บนสนามทั้งก่อนและหลัง แล้วเพิ่งไม่มีเอฟเฟกต์ (ไม่ได้มาจาก cardLocked / effectsLostAll ในชุดนี้)
  // → การ์ดต้นเหตุเรืองแสง (เอฟเฟกต์ถาวร) แล้วการ์ดที่โดนทุกใบถูกไฟช็อตพร้อมกัน
  {
    const covered = new Set(out.flatMap((f) => (f.kind === 'cardActivate' && f.negated ? [f.cardId] : [])));
    const wasOn = new Set(PLAYERS.flatMap((p) => prev.players[p].field));
    const bySource = new Map<string, { source: number; ids: string[] }>();
    for (const p of PLAYERS) {
      for (const id of s.players[p].field) {
        if (!wasOn.has(id) || covered.has(id) || !prev.cards[id]) continue;
        const def = db.get(s.cards[id]!.cardNo);
        if (def.abilities.length === 0 && def.effects.length === 0) continue;
        if (!effectsNegated(s, db, id) || effectsNegated(prev, db, id)) continue;
        const src = negatedBy(s, db, id);
        if (!src) continue;
        const g = bySource.get(src.cardId) ?? { source: src.source, ids: [] };
        g.ids.push(id);
        bySource.set(src.cardId, g);
      }
    }
    for (const [srcId, g] of bySource) {
      if (onAnyField(srcId)) {
        out.push({ kind: 'cardActivate', cardId: srcId, delay: t, duration: T.activate, lying: exhaustedAt(srcId, events.length) });
        out.push({ kind: 'activate', cardId: srcId, label: i18n.t('เอฟเฟกต์ถาวร'), text: effectText(s.cards[srcId]!.cardNo, g.source), delay: t });
        t += T.activate;
      }
      for (const id of g.ids) out.push({ kind: 'cardActivate', cardId: id, delay: t, duration: NEGATE_MS.lost, negated: true, ...(g.ids.length > 1 ? { group: true } : {}), lying: exhaustedAt(id, events.length) });
      t += NEGATE_MS.lostStep;
    }
  }
  // จั่วหลายใบใน Draw Step: พื้นมืดต่อเนื่องตั้งแต่ใบแรกจนใบสุดท้ายบินออก (ไม่ซ้อน ไม่กระพริบระหว่างใบ)
  const revealFx = out.filter((f): f is Extract<FxInput, { kind: 'drawReveal' }> => f.kind === 'drawReveal');
  if (revealFx.length > 1) {
    const last = revealFx[revealFx.length - 1]!;
    revealFx[0]!.dimMs = last.delay + DRAW_TIER[last.tier]!.ms - revealFx[0]!.delay;
    revealFx.slice(1).forEach((f) => (f.noDim = true));
  }
  // Spell Stage: การ์ดบนเวทีออกเมื่อผลทั้งหมดเล่นจบ: ลง Trash / ค้างไว้ (ยังร่ายไม่จบ รอผู้เล่นเลือก) · ที่ลงสนามตั้งไว้แล้วตอนอัญเชิญ
  if (casting.size > 0) {
    const endAll = Math.max(t, ghostsEnd, ...out.filter((f) => f.kind !== 'banner' && f.kind !== 'result' && f.kind !== 'finalBlow').map(fxEnd));
    const pending = new Set(castCards(s));
    for (const c of casting.values()) {
      const { fresh: _fresh, exitSet, accelLabeled: _al, ...spell } = c;
      castToneMemo.set(c.cardId, c.tone);
      if (!exitSet) {
        spell.end = spell.from === 'stage' ? endAll : Math.max(endAll, spell.delay + T.cast);
        spell.exit = PLAYERS.some((p) => s.players[p].trashCards.includes(c.cardId)) && !pending.has(c.cardId) ? 'trash' : 'stay';
      }
      out.push(spell);
    }
  }
  // ป้ายแสดงทีละอัน และนับ delay ตอนขึ้นมาเป็นอันแรกในคิว: อันที่ตามหลังป้ายอื่นในชุดเดียวกันจึงไม่ต้องรอซ้ำ
  let bannerSeen = false;
  for (const f of out) {
    if (f.kind !== 'banner' || f.tone === 'win') continue;
    if (bannerSeen) f.delay = 0;
    bannerSeen = true;
  }
  // Cut-in แสดงทีละอัน (คิวเดียวกับป้าย) และนับเวลารอตอนขึ้นเป็นอันแรกของคิว: X-Rare หลายตัวในชุดเดียวกัน
  // อันที่ตามมารอแค่ช่วงห่างจากอันก่อนหน้าเล่นจบ ให้ตรงกับจังหวะการ์ดบินลงสนาม (เดิมรอซ้ำ = การ์ดลงสนามก่อน Cut-in ของตัวเองขึ้น)
  let cutInEnd: number | null = null;
  for (const f of out) {
    if (f.kind === 'banner' && f.tone !== 'win') cutInEnd = null;
    if (f.kind !== 'summon') continue;
    if (cutInEnd !== null) f.wait = Math.max(0, f.delay - cutInEnd);
    cutInEnd = f.delay + (f.special ? CUTIN_MS.special : CUTIN_MS.normal);
  }
  // ป้ายที่เกาะการ์ดซึ่งออกจากสนามไปในชุดเดียวกัน (เช่น BP -N แล้วถูกทำลาย): ใช้ตำแหน่งก่อน action (ผู้เล่นรายงาน 86.16.7: ไม่เห็นป้าย)
  for (const f of out) {
    if (f.kind !== 'float') continue;
    const id = /^\[data-field-card="([^"]+)"\]$/.exec(f.anchor)?.[1];
    const r = id && !PLAYERS.some((p) => s.players[p].field.includes(id)) ? rects[`field:${id}`] : undefined;
    if (r) f.rect = r;
    if (f.sound === 'bpDown' && out.some((g) => g !== f && g.kind === 'float' && g.sound === 'bpDown' && g.delay === f.delay)) f.small = true;
  }
  return out.map((f) => ({ ...f, ...(f.kind === 'reveal' ? { faces: facesIn(f.cardIds, s, prev) } : {}), id: ++fxSeq }) as Fx);
}

/** เวลาที่การ์ดทุบลงสนาม (ms หลังเริ่มบิน) = duration ของการบินใน FlyCard */
/** เวลาของภาพการ์ดออกจากสนาม (ms): แตก/รวมฝุ่น → ดวงวิญญาณลอยลง Trash */
/** BS30 ฉาก Advent (AdventFx) */
/** ฉาก Advent: แสงโพยพุ่งจากร่างต้นแล้วพุ่งขึ้นสุดขอบจอ / การ์ด Advent กลางจอ (ไม่มี Cut-in) / ลงจากกลางจอไปซ้อนบนร่างต้น */
export const ADVENT_CALL_MS = 1000;
export const ADVENT_CENTER_MS = 1700;
export const ADVENT_LAND_MS = 1150;
/** ถอดการ์ดต้นทาง (ทิ้งการ์ดใต้ Advent) */
export const ADVENT_DETACH_MS = 1300;
// destroyBreak = การ์ดร้าวค้างก่อนระเบิด (เจ้าของโปรเจกต์เลือก 0.60 วิ จากวิดีโอเทียบ 2026-12-15 · เดิม 0.38 เร็วไป)
export const GHOST_MS = { destroyBreak: 600, destroy: 1520, depleteGather: 700, deplete: 1450 } as const;
/** ค่ากลางของเสียงระเบิด (ไม่มีไฟล์เสียง / ยังไม่ถอดรหัส): ตูมที่ 140 ms · จบที่ 860 ms */
const DEFAULT_BOOM: BoomShape = { impact: -GHOST_MS.destroyBreak, peak: 140, end: 860, pops: [] };
/**
 * เวลาของภาพการ์ดถูกทำลายเฉพาะธาตุ (ms นับจากเริ่มภาพ): ไฟติด = จังหวะแตกเดิม (ตรงเสียงระเบิดเริ่ม) → ตูม → ไหม้/สลายจนเสียงจบ → ดวงวิญญาณลอยลง Trash
 */
export const elementGhostTimes = (b: BoomShape) => {
  const ignite = GHOST_MS.destroyBreak;
  // crack = จังหวะการ์ดชน (รอยร้าวขึ้นทันทีตอนปะทะ · เจ้าของโปรเจกต์กำหนด) · อาจก่อนเริ่มภาพ (ติดลบ): ภาพแสดงการ์ดแทนตั้งแต่ mount จึงร้าวได้
  return { crack: ignite + b.impact, ignite, peak: ignite + b.peak, end: ignite + b.end, pops: b.pops.map((p) => ignite + p), total: ignite + b.end + 560 };
};

/** การ์ดบินลงสนาม (ท่าแบบ Advent: ยกตัว → บินโค้งเอียง 3 มิติ → ลอยเหนือช่อง → ทิ้งตัวลง → ยุบแล้วเด้ง · เจ้าของโปรเจกต์ขอ 86.9.1) · slam = สัดส่วนจังหวะแตะพื้น */
// ท่าลงสนาม = ท่าวางของ Advent จากการ์ดในมือ (slam = 0.8 เหมือน Advent)
export const PLAY_HIT = { normal: 900, heavy: 1150, slam: 0.8 } as const;

/** เวลาของฉาก U Trigger (ms): เปิดฉาก → การ์ดแต่ละใบ (บินมาพลิก → เทียบคอสต์ → ตรา) → ค้าง → ป้ายโบนัส → ออก */
export const UT_MS = { intro: 380, per: 760, flip: 460, compare: 520, stamp: 780, hold: 700, bonus: 760, exit: 420 } as const;
/** เวลาที่ตราผลของการ์ดใบที่ i ปรากฏ (นับจากเริ่มฉาก) */
export const uTriggerStampAt = (i: number) => UT_MS.intro + i * UT_MS.per + UT_MS.stamp;
/** เวลาที่ป้ายโบนัสปรากฏ / ฉากเริ่มออก */
export const uTriggerBonusAt = (n: number) => uTriggerStampAt(n - 1) + UT_MS.hold;
export const uTriggerExitAt = (n: number, bonus: boolean) => uTriggerBonusAt(n) + (bonus ? UT_MS.bonus : 0);
export const uTriggerDuration = (n: number, bonus: boolean) => uTriggerExitAt(n, bonus) + UT_MS.exit;

/** เวลาของภาพการ์ดถูกทิ้งจากเด็ค (ms): ออกทีละใบ → ค้าง → แตกทีละใบ */
// เร็วขึ้น (เจ้าของโปรเจกต์ 2026-12-16: ช้าไป · เดิม show 170 / fly 420 / hold 700 / brk 230 + แตกแบบการ์ดถูกทำลาย 1.52 วิ = ทิ้ง 5 ใบ ~4.2 วิ)
// รอบสอง (เจ้าของโปรเจกต์: เร็วไป) = ช้าลง: show 110 → 150 · fly 340 → 400 · hold 380 → 550 · brk 110 → 160
export const MILL_MS = { show: 150, fly: 400, hold: 550, brk: 160 } as const;
/** การ์ดที่ทิ้งแตก (Ghost upright): เร็วกว่าการ์ดบนสนามถูกทำลาย (GHOST_MS.destroyBreak / destroy ปรับให้ช้าเพื่อฉากต่อสู้) */
export const MILL_GHOST = { brk: 380, total: 1150 } as const;
/**
 * เวลาของฉากทิ้งการ์ดตามจำนวนใบ: ยิ่งหลายใบ ระยะห่างแต่ละใบ (ออกจากเด็ค / แตก) ยิ่งสั้น = เวลารวมไม่ยืดตามจำนวน (เจ้าของโปรเจกต์ 2026-12-16)
 * ไม่เกิน 3 ใบ = ปกติ · มากกว่านั้นหดแบบนุ่ม √(3/n) (ขั้นต่ำ 30ms ต่อใบ) · 7 ใบขึ้นไปบินเร็วขึ้นเล็กน้อย
 * เวลารวม: 1 ใบ 2.1 วิ · 5 ใบ 3.1 วิ · 10 ใบ 3.6 วิ · 20 ใบ 4.3 วิ
 */
export function millTiming(n: number): { show: number; fly: number; hold: number; brk: number } {
  const k = n <= 3 ? 1 : Math.sqrt(3 / n);
  return {
    show: Math.max(30, Math.round(MILL_MS.show * k)),
    fly: n >= 7 ? Math.round(MILL_MS.fly * 0.85) : MILL_MS.fly,
    hold: MILL_MS.hold,
    brk: Math.max(30, Math.round(MILL_MS.brk * k)),
  };
}
export const millBreakAt = (n: number, i: number) => {
  const m = millTiming(n);
  return (n - 1) * m.show + m.fly + m.hold + i * m.brk;
};
export const millDuration = (n: number) => millBreakAt(n, n - 1) + MILL_GHOST.total;

/**
 * เวลาของฉากไร้ผล (ms) · effect = เมจิค/เบิร์สไร้ผล (ช็อตที่เวที) · lost = การ์ดบนสนามสูญเสียเอฟเฟกต์ (ท่าเอฟเฟกต์ทำงาน + ช็อต)
 * effectStep / lostStep = เวลาที่ไทม์ไลน์รอก่อนผลถัดไป
 */
export const NEGATE_MS = { effect: 1500, effectStep: 1300, lost: 1500, lostStep: 1300 } as const;

/** เวลาที่ FX หนึ่งเล่นจบ (โดยประมาณ) ใช้หาจุดจบของไทม์ไลน์ */
function fxEnd(f: FxInput): number {
  const d = 'delay' in f ? (f.delay ?? 0) : 0;
  switch (f.kind) {
    case 'fly':
      return d + (f.mode === 'play' && f.heavy ? 1100 : { draw: 420, move: 480, play: 640, magic: 2000, burst: 1900, split: 1200, ...BRAVE_MS }[f.mode]);
    case 'summon':
      return d + (f.special ? CUTIN_MS.special : CUTIN_MS.normal);
    case 'spell':
      return f.end + (f.exit === 'trash' || f.exit === 'song' || f.exit === 'outside' ? T.castExit : 0);
    case 'cardActivate':
    case 'chain':
    case 'reveal':
    case 'target':
    case 'idol':
    case 'negate':
      return d + f.duration;
    case 'charge':
      return d + (f.finisher ? FINISHER_MS[f.finisher.id].end : T.chargeEnd);
    case 'imaginePower':
      return d + IMAGINE_POWER_MS + 500;
    case 'drawReveal':
      return d + DRAW_TIER[f.tier]!.ms;
    case 'ghost':
      return d + (f.mode === 'destroy' ? (f.boom ? elementGhostTimes(f.boom).total : GHOST_MS.destroy) : GHOST_MS.deplete);
    case 'mill':
      return d + millDuration(f.cardIds.length);
    case 'uTrigger':
      return d + uTriggerDuration(f.cards.length, !!f.bonus);
    case 'damage':
      return d + 1100;
    case 'float':
      return d + 1000;
    case 'lunge':
      return d + 600;
    case 'banner':
      return f.tone === 'win' ? 0 : 1400;
    default:
      return d;
  }
}

/**
 * Chain ของการโจมตีล่าสุด: เอฟเฟกต์ที่ทำงานตั้งแต่ประกาศโจมตีจนจบการต่อสู้ (เรียงตามลำดับที่เกิด)
 * ทุกอันเกิดผลทันทีที่ทำงาน แถบ Chain แค่แสดงว่าในการโจมตีนี้มีอะไรต่อกันมาแล้วบ้าง
 */
/** ผู้เล่นที่อยู่ฝั่งล่างของจอ (ถือเป็น "ฝั่งเรา" ตอนแสดงผล) */
export const viewPlayer = (st: { fixedView: boolean; viewTurn: PlayerId; online: OnlineState | null; replay?: ReplayState | null }): PlayerId =>
  st.replay ? st.replay.me : st.online ? st.online.me : st.fixedView ? 'p1' : st.viewTurn;

/**
 * การ์ดบนมือ/Burst ของผู้เล่นนี้ต้องคว่ำไว้สำหรับคนที่ดูจอนี้หรือไม่
 * ออนไลน์ = ของคู่แข่งคว่ำเสมอ, เล่นเครื่องเดียว = ตามตัวเลือก "ซ่อนมือฝ่ายที่ไม่ได้ตัดสินใจ"
 */
export const hiddenFrom = (st: { online: OnlineState | null; hideIdleHand: boolean; state: GameState; botSeat?: PlayerId | null; replay?: ReplayState | null }, owner: PlayerId): boolean =>
  // Replay: มือ/เบิร์สของคู่แข่งคว่ำ เว้นแต่กด "เปิดไพ่ทั้งสองฝั่ง"
  st.replay ? !st.replay.reveal && owner !== st.replay.me : st.online ? !!st.online.spectator || owner !== st.online.me : st.botSeat ? owner === st.botSeat : st.hideIdleHand && actingPlayer(st.state) !== owner;

/**
 * การ์ด/Core/การเลือกของผู้เล่นนี้ จับต้องได้จากเครื่องนี้หรือไม่ (ออนไลน์ = เฉพาะของที่นั่งเรา)
 * ใช้เฉพาะฝั่ง UI ห้ามใช้ในสิ่งที่ autoAdvance ใช้ตัดสิน (responseOptions, blockCandidates, canEvolve, canQuickSummon)
 * ไม่งั้นสองเครื่องจะเดิน state ต่างกัน
 */
export function mine(player: PlayerId | null | undefined): boolean {
  const { online: on, botSeat, state, replay } = useGame.getState();
  if (replay) return false;
  if (!on && botSeat) return player !== botSeat && !partnerTurn(state, player);
  return !on || (!on.spectator && player === on.me && !partnerTurn(state, player));
}

/** ที่นั่งในทีมของเครื่องนี้ (Team Battle: 0/1 · อื่น ๆ = 0) */
export const mySeat = (): Seat => useGame.getState().online?.seat ?? 0;

/** ผู้เล่นนี้กดสั่งงานจากเครื่องนี้ได้หรือไม่ (ออนไลน์ = เฉพาะที่นั่งของเรา · ดวลกับบอท = ไม่ใช่ฝั่งบอท: ไม่แสดงตัวเลือก/หน้ากดจั่วของบอท) */
export const controls = (st: { online: OnlineState | null }, player: PlayerId | null | undefined): boolean =>
  useGame.getState().replay ? false : !st.online
    ? !player || (player !== useGame.getState().botSeat && !partnerTurn(useGame.getState().state, player))
    : !st.online.spectator && st.online.status === 'playing' && player === st.online.me && !partnerTurn(useGame.getState().state, player);

/**
 * 2VS2 (เล่นในเครื่องกับบอท): ตอนนี้เป็นตาของเพื่อนร่วมทีมของผู้เล่น (ที่นั่ง 1) ไม่ใช่ของผู้เล่น
 * เช่น ผู้เล่นกดพร้อมแล้วรอเพื่อน / ตัวเลือกของเอฟเฟกต์ของเพื่อน / แฟลชที่เพื่อนยังไม่ได้กดผ่าน
 */
/** ชื่อคนที่สองของทีม (2VS2): คนที่อยู่ใน players[p].partner ตอนนี้ */
export function partnerName(p: PlayerId, mine: boolean): string {
  const { teamNames, online, state } = useGame.getState();
  // ออนไลน์: ชื่อของที่นั่งที่อยู่ใน partner (อีกคนของทีม)
  if (online) {
    const other = (state.players[p].active ?? 0) ? 0 : 1;
    const n = online.names[seatKey(p, other)];
    if (n) return n;
  }
  return teamNames?.[p] ?? (mine ? i18n.t('เพื่อนร่วมทีม') : i18n.t('คู่แข่งคนที่ 2'));
}

export function partnerTurn(s: GameState, player: PlayerId | null | undefined): boolean {
  if (s.mode !== '2v2' || !player || actorOf(s) !== player) return false;
  const st = useGame.getState();
  // ฝั่งบอท (คู่แข่ง) / ทีมคู่แข่ง (ออนไลน์) ไม่ใช่ทีมของเรา
  if (st.botSeat === player) return false;
  if (st.online && (st.online.spectator || st.online.me !== player)) return false;
  // เมน/แอทแท็คสเต็ปของทีมเรา: สองคนเล่นพร้อมกันได้ (กติกา 15 ข้อ 3) ไม่ต้องรอคนแรกกดพร้อมก่อน
  if (seatFree(s, player, mySeat())) return false;
  return !actorSeats(s).includes(mySeat());
}

/**
 * Team Battle: เก็บ state ในมุมของที่นั่งตัวเอง (โซนของเราอยู่ที่ players[เรา]) ให้หน้าจอเดิมแสดงมือ/รีเสิร์ฟ/การกดของเราได้เลย
 * engine รับ state รูปไหนก็ได้ (คืนเป็นที่นั่ง 0 ก่อนทำ action) · แก้ state ที่สร้างใหม่ในที่ (ยังไม่ถูกเก็บ)
 */
function asMySeat(s: GameState): GameState {
  const on = useGame.getState().online;
  // สลับที่นั่งบนสำเนา: state ที่ autoAdvance ประกาศ freezeForCache / จำ responseOptions ไว้แล้วห้ามถูกแก้ (แคชจะผิด)
  if (on && !on.spectator && on.seat && s.players[on.me].partner) {
    s = structuredClone(s);
    useSeat(s, on.me, on.seat);
  }
  return s;
}

/**
 * เอฟเฟกต์ที่กำลังทำงานอยู่ตอนนี้ (หัวคิวที่เริ่มแล้ว): การ์ด + ลำดับบรรทัดเอฟเฟกต์ใน CardDef.effects
 * Magic/Burst (ไม่มี source) = บรรทัดตาม timing ที่ใช้ (Burst / [Main] / [Flash] / Magic ไม่มี timing = ทุกบรรทัดที่ไม่ใช่ Burst)
 */
export function resolvingEffect(s: GameState): { cardId: string; lines: number[] } | null {
  const head = s.queue[0];
  if (!head || !head.started || s.winner) return null;
  const cardId = head.sourceId;
  if (head.source !== undefined) return { cardId, lines: [head.source] };
  const card = s.cards[cardId];
  if (!card) return null;
  const effects = db.get(card.cardNo).effects as TextEffect[];
  const idx = (pred: (e: TextEffect) => boolean) => effects.map((e, i) => (pred(e) ? i : -1)).filter((i) => i >= 0);
  for (let i = s.log.length - 1; i >= 0; i--) {
    const e = s.log[i]!;
    if (e.type === 'burstActivated' && e.cardId === cardId) return { cardId, lines: idx((x) => x.timing === 'burst') };
    if (e.type === 'magicUsed' && e.cardId === cardId) {
      const t = idx((x) => x.timing === e.timing);
      return { cardId, lines: t.length ? t : idx((x) => x.timing !== 'burst') };
    }
  }
  return { cardId, lines: idx((x) => x.timing !== 'burst') };
}

export function chainEntries(s: GameState): Extract<GameEvent, { type: 'effectResolving' }>[] {
  return chainLogIndices(s).map((i) => s.log[i] as Extract<GameEvent, { type: 'effectResolving' }>);
}

/**
 * จุดเริ่มของ action ล่าสุดของผู้เล่นใน log (ไม่นับการตอบตัวเลือก / Pass / จัด Core)
 * นอกการต่อสู้ Chain เริ่มใหม่ทุกครั้งที่ผู้เล่นทำ action ใหม่ (อัญเชิญ, ใช้ Magic, จบสเต็ป ฯลฯ)
 */
let chainFloor = 0;
const CHAIN_CONTINUES = new Set<Action['type']>(['choose', 'passFlash', 'moveCores', 'noBlock']);

/**
 * ตำแหน่งใน log ของเอฟเฟกต์ที่อยู่ใน Chain ปัจจุบัน
 * ในการต่อสู้ แบ่ง 2 ช่วงตาม Flash Timing: ช่วงประกาศโจมตี (→ Flash ก่อนป้องกัน) และช่วงประกาศป้องกัน (→ Flash ก่อนตัดสิน)
 * นอกการต่อสู้ (Main / End Step, หลังจบการต่อสู้): เอฟเฟกต์ที่ทำงานต่อเนื่องจาก action เดียวกันของผู้เล่น
 */
function chainLogIndices(s: GameState): number[] {
  let start = -1;
  for (let i = s.log.length - 1; i >= 0; i--) {
    const t = s.log[i]!.type;
    if (t === 'attackDeclared' || t === 'blockDeclared' || t === 'battleEnded' || t === 'turnStarted' || t === 'phaseChanged') {
      start = i;
      break;
    }
  }
  const inBattle = start >= 0 && (s.log[start]!.type === 'attackDeclared' || s.log[start]!.type === 'blockDeclared');
  if (!inBattle && chainFloor <= s.log.length) start = Math.max(start, chainFloor - 1);
  const out: number[] = [];
  for (let i = start + 1; i < s.log.length; i++) {
    if (s.log[i]!.type === 'effectResolving') out.push(i);
  }
  return out;
}

/** ตำแหน่งการ์ดที่ลอยรอให้กดจั่ว (DrawPrompt) */
function promptRect(): Rect | null {
  const el = typeof document === 'undefined' ? null : document.querySelector('[data-draw-prompt]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height };
}

/** ยังพลิกกระดานไม่ได้: แอนิเมชันที่ต้องเล่นจบ หรือป้าย END STEP ของเทิร์นก่อนยังแสดงอยู่ */
function viewHeld(fx: Fx[]): boolean {
  return isFxBlocking(fx) || fx.some((f) => f.kind === 'banner' && f.holdView);
}

/** เวลา (fxNow) ที่ Core เกิดใหม่แต่ละดวงต้องโผล่ ใช้ตั้งเวลาใหม่เมื่อกระดานพลิก (Core ถูกวาดใหม่ทั้งหมด) */
const coreAppearAt = new Map<string, number>();

/** อัปเดต fx และพลิกกระดานไปฝั่งผู้เล่นเทิร์นปัจจุบันเมื่อไม่มีแอนิเมชันที่ต้องเล่นให้จบแล้ว */
function settleView(s: { state: GameState; viewTurn: PlayerId }, fx: Fx[]): { fx: Fx[]; viewTurn: PlayerId } {
  const viewTurn = viewHeld(fx) ? s.viewTurn : s.state.turnPlayer;
  if (viewTurn !== s.viewTurn) {
    const now = fxNow();
    const left = new Map<string, number>();
    for (const [id, at] of coreAppearAt) if (at > now) left.set(id, at - now);
    coreAppearAt.clear();
    primeCoreMotion(new Map(), left);
  }
  return { fx, viewTurn };
}

/** แอนิเมชันที่ต้องเล่นให้จบก่อนผู้เล่นตัดสินใจต่อ (ลงการ์ด, เอฟเฟกต์ทำงาน, Magic/Burst, วิ่งชน, cut-in) */
/** เวลา (ms) ของจังหวะในฉากต่อ Chain สำหรับเสียง: ต้องตรงกับ CL_DRAW_AT / CL_LOCK_AT ใน Fx.tsx */
const CHAIN_SFX = { draw: 420, lock: 800 };

const POWER_HEX: Record<string, string> = { red: '#ef4444', purple: '#a855f7', green: '#22c55e', white: '#e2e8f0', yellow: '#facc15', blue: '#38bdf8' };

/** ผู้โจมตีมีอิมาจินเบรฟรวมร่าง: ฉากส่งพลัง (ไม่มี = null) */
function imaginePowerOf(prev: GameState, attackerId: string, events: GameEvent[]): Omit<Extract<FxInput, { kind: 'imaginePower' }>, 'delay'> | null {
  const host = prev.cards[attackerId];
  if (!host) return null;
  for (const b of host.braves) {
    const im = prev.cards[b];
    if (!im || !isImagine(db.get(im.cardNo))) continue;
    const side = imagineSide(prev, b, attackerId);
    if (!side) continue;
    const def = db.get(im.cardNo);
    const bp = braveBpFor(prev, db, b, attackerId);
    const strong = events.some((e) => e.type === 'effectResolving' && e.cardId === b);
    return { kind: 'imaginePower', imagineId: b, hostId: attackerId, side, color: POWER_HEX[def.colors[0] ?? 'yellow'] ?? '#facc15', bp, strong };
  }
  return null;
}

/**
 * การ์ดในมือที่ถูกเปิดให้อีกฝ่ายดู (ผู้เล่นขอ 2026-12-20: "จังหวะตอนเปิดมืออีกฝ่ายดูไม่ทัน อยากอ่านได้ด้วย")
 * ฉากพัดการ์ดสั้นเกินจะอ่าน → เก็บไว้ให้แผง HandPeek เปิดอ่านต่อได้จนจบเทิร์น · logAt = ตำแหน่ง event ใน log (เกมใหม่ / ย้อน = ไม่ตรง = หายเอง)
 */
export interface HandPeek {
  owner: PlayerId;
  cardIds: string[];
  turn: number;
  logAt: number;
}
function handPeekOf(events: GameEvent[], prev: GameState, next: GameState): HandPeek | null {
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i]!;
    if (e.type !== 'cardsRevealed' || e.cardIds.length === 0) continue;
    const hand = new Set([...prev.players[e.player].hand, ...(prev.players[e.player].partner?.hand ?? [])]);
    if (!e.cardIds.every((id) => hand.has(id))) continue;
    let at = next.log.lastIndexOf(e);
    for (let k = next.log.length - 1; at < 0 && k >= 0; k--) {
      const x = next.log[k]!;
      if (x.type === 'cardsRevealed' && x.player === e.player && x.cardIds.join() === e.cardIds.join()) at = k;
    }
    if (at < 0) return null;
    return { owner: e.player, cardIds: [...e.cardIds], turn: next.turn, logAt: at };
  }
  return null;
}

/** การ์ดในมือคู่แข่งใบนี้ถูกเปิดให้ดูอยู่ (แผง HandPeek) = แผงรายละเอียดการ์ดแสดงหน้าได้ แม้ปกติมือคู่แข่งคว่ำ */
export function peekShown(st: { handPeek: HandPeek | null; state: GameState }, id: string): boolean {
  return handPeekLive(st.handPeek, st.state) && st.handPeek!.cardIds.includes(id);
}

/** แผง HandPeek ยังใช้ได้ไหม (เกม/เทิร์นเดียวกับตอนเปิด) */
export function handPeekLive(peek: HandPeek | null, s: GameState): boolean {
  if (!peek || s.turn !== peek.turn || s.winner) return false;
  const e = s.log[peek.logAt];
  return !!e && e.type === 'cardsRevealed' && e.player === peek.owner && e.cardIds.join() === peek.cardIds.join();
}

/** ความเร็วของฉากชุดนี้ตามตั้งค่า · ฉากเปิดเกม / ท่าปิดเกม / หน้าผล = ความเร็วปกติ */
function paceOf(fx: Fx[]): number {
  if (prefs().animSpeed !== 'fast') return 1;
  return fx.some((f) => f.kind === 'intro' || f.kind === 'result' || f.kind === 'finalBlow' || (f.kind === 'charge' && f.finisher)) ? 1 : FAST;
}

export function isFxBlocking(fx: Fx[]): boolean {
  return fx.some(
    (f) =>
      f.kind === 'cardActivate' ||
      f.kind === 'advent' ||
      f.kind === 'advDetach' ||
      f.kind === 'intro' ||
      f.kind === 'chain' ||
      f.kind === 'reveal' ||
      f.kind === 'mill' ||
      f.kind === 'uTrigger' ||
      f.kind === 'chainAdd' ||
      f.kind === 'target' ||
      f.kind === 'negate' ||
      f.kind === 'finalBlow' ||
      (f.kind === 'idol' && (f.variant === 'onStage' || f.variant === 'myUnit' || f.variant === 'soulDrive' || f.variant === 'seal')) ||
      (f.kind === 'banner' && f.tone === 'win' && (f.delay ?? 0) > 0) ||
      (f.kind === 'result' && f.delay > 0) ||
      f.kind === 'charge' ||
      f.kind === 'imaginePower' ||
      f.kind === 'drawReveal' ||
      f.kind === 'summon' ||
      f.kind === 'spell' ||
      (f.kind === 'fly' && f.mode !== 'draw'),
  );
}

/**
 * แสดงปุ่ม "ข้าม ▸▸" ไหม (เจ้าของโปรเจกต์กำหนด): เฉพาะแอนิเมชันที่บังการเล่นและยาวพอจะอยากข้าม
 * สั้น/เกิดบ่อย = ไม่มีปุ่ม: การ์ดบินไปโซน, เส้นเล็งเป้า, จั่วแล้วเปิดการ์ด, เพิ่มเข้า Chain, สายพลังอิมาจิน,
 * ทิ้งเด็ค / เปิดการ์ด / U Trigger ที่มีใบเดียว, ไร้ผลใบเดียว · ยังบังการคลิกตาม isFxBlocking เหมือนเดิม
 */
export function fxSkippable(fx: Fx[]): boolean {
  if (!isFxBlocking(fx)) return false;
  const negated = fx.filter((f) => (f.kind === 'cardActivate' && f.negated) || f.kind === 'negate').length;
  return fx.some((f) => {
    switch (f.kind) {
      case 'fly':
      case 'target':
      case 'drawReveal':
      case 'chainAdd':
      case 'imaginePower':
        return false;
      case 'mill':
      case 'reveal':
        return f.cardIds.length > 1;
      case 'uTrigger':
        return f.cards.length > 1;
      case 'negate':
        return negated > 1;
      case 'cardActivate':
        return !f.negated || negated > 1;
      default:
        return isFxBlocking([f]);
    }
  });
}

/**
 * การ์ดที่ "กำลังร่ายอยู่" (ไม่อยู่ในโซนไหนเลย): เมจิก/เบิร์สที่เอฟเฟกต์ยังทำงานไม่จบ (engine ใส่ Trash ตอนเอฟเฟกต์จบ)
 * เช่น รอเลือกเป้าหมาย / รอเลือกจ่ายคอสต์ใช้ Flash / รอวาง Core ลงสนามจากช่อง Burst · แสดงค้างที่เวที (SpellStage)
 */
export function castCards(s: GameState): string[] {
  const placed = (id: string) =>
    PLAYERS.some((p) => {
      const pl = s.players[p];
      return pl.hand.includes(id) || pl.field.includes(id) || pl.trashCards.includes(id) || pl.deck.includes(id) || pl.burst === id || pl.field.some((f) => s.cards[f]!.braves.includes(id));
    });
  // เฉพาะเมจิก (ลง Trash เมื่อเอฟเฟกต์จบ) และเบิร์สที่เปิดอยู่ · การ์ดอื่นที่ไม่อยู่ในโซน (เช่น เบรฟที่แยกออกมารอเลือกว่าจะอยู่ต่อไหม) ไม่ใช่การ์ดที่กำลังร่าย
  const casting = (q: GameState['queue'][number]) => q.trashWhenDone || !!q.isBurst;
  const ids = new Set<string>();
  for (const q of s.queue) if (casting(q) && s.cards[q.sourceId] && !placed(q.sourceId)) ids.add(q.sourceId);
  const pc = s.choice?.kind === 'placeCores' ? s.choice.cardId : null;
  if (pc && !placed(pc) && s.queue.some((q) => q.sourceId === pc && casting(q))) ids.add(pc);
  return [...ids];
}

/** ประเภทตอนขึ้นเวที (Magic [Main] / [Flash] / Burst) จำไว้ให้ตอนค้างรอเลือกแสดงป้ายเดิม */
const castToneMemo = new Map<string, 'main' | 'flash' | 'burst'>();
/** เมจิกที่ใช้จากมือ: เคยอยู่ใบที่เท่าไรในพัดมือ (นับจากซ้ายบนจอ) · พัดมือเว้นช่องนี้ไว้ให้การ์ดพักระหว่างรอเลือก */
const castSlots = new Map<string, number>();
/** ช่องในพัดมือที่เว้นให้เมจิกของผู้เล่นนี้ที่ยังร่ายไม่จบ ("id:index,…" เป็นข้อความ ให้ selector ของ zustand เทียบค่าได้) */
export function castHandSlots(s: GameState, player: PlayerId): string {
  return castCards(s)
    .filter((id) => s.cards[id]?.owner === player && castSlots.has(id) && castTone(s, id) !== 'burst')
    .map((id) => `${id}:${castSlots.get(id)}`)
    .join(',');
}

/** สีของการ์ดที่ค้างบนเวที: ตามตอนขึ้นเวที · ไม่รู้ = เปิดจากช่อง Burst → burst, เมจิก → flash */
export function castTone(s: GameState, cardId: string): 'main' | 'flash' | 'burst' {
  const memo = castToneMemo.get(cardId);
  if (memo) return memo;
  return s.queue.some((q) => q.sourceId === cardId && q.isBurst) ? 'burst' : db.get(s.cards[cardId]!.cardNo).type === 'magic' ? 'flash' : 'burst';
}

function currentBpSafe(s: GameState, cardId: string): number {
  const def = db.get(s.cards[cardId]!.cardNo);
  if (!isSpiritLike(def)) return 0;
  const level = cardLevel(s, db, cardId);
  return def.levels.find((l) => l.level === level)?.bp ?? 0;
}

// ---------------------------------------------------------------- Core motion

/** ลำดับที่ Core ถูกสร้าง (engine ตั้งชื่อ core-N เรียงตามลำดับ) */
const coreSeq = (id: string) => Number(id.slice(id.lastIndexOf('-') + 1)) || 0;

/** หน่วงเวลาให้ Core บินตรงกับไทม์ไลน์: Core จากการ์ดที่ออกจากสนามตามภาพแตก, Core ไลฟ์ตามตัวเลขดาเมจ */
function coreDelays(prev: GameState, next: GameState, fx: Fx[], events: GameEvent[] = []): Map<string, number> {
  const timeOf = (pred: (e: GameEvent) => boolean) => {
    const e = events.find(pred);
    return e ? lastEventAt.get(e) : undefined;
  };
  const ghostAt = new Map<string, number>();
  const damageAt = new Map<PlayerId, number>();
  for (const f of fx) {
    if (f.kind === 'ghost') ghostAt.set(f.cardId, f.delay + (f.mode === 'destroy' ? GHOST_MS.destroyBreak : 300));
    if (f.kind === 'damage' && !damageAt.has(f.player)) damageAt.set(f.player, f.delay);
  }
  const out = new Map<string, number>();
  /** Core ที่ออกจากการ์ดด้วยเอฟเฟกต์ แยกตามการ์ด (ไว้จับคู่กับ event ทีละเอฟเฟกต์) */
  const leaving = new Map<string, string[]>();
  for (const id of Object.keys(next.cores)) {
    const loc = locateCore(prev, id);
    if (!loc) continue;
    if (loc.area === 'card' && ghostAt.has(loc.cardId)) out.set(id, ghostAt.get(loc.cardId)!);
    else if (loc.area === 'life' && damageAt.has(loc.player)) out.set(id, damageAt.get(loc.player)!);
    else if (loc.area === 'card') {
      const now = locateCore(next, id);
      if (now?.area === 'card' && now.cardId === loc.cardId) continue;
      leaving.set(loc.cardId, [...(leaving.get(loc.cardId) ?? []), id]);
    }
  }
  // Core ที่ออกจากการ์ดด้วยเอฟเฟกต์ (ลง Trash / ส่งออกโดยคู่แข่ง / Soul Core → Reserve): ออกตามจังหวะของแต่ละเอฟเฟกต์
  for (const [cardId, ids] of leaving) {
    const pool = [...ids];
    for (const e of events) {
      const at = lastEventAt.get(e);
      if (e.type === 'soulToReserve' && e.cardId === cardId) {
        const soul = pool.find((c) => next.cores[c]!.isSoul);
        if (soul) {
          pool.splice(pool.indexOf(soul), 1);
          if (at) out.set(soul, at);
        }
      } else if ((e.type === 'coresToTrash' || e.type === 'coresRemoved') && e.cardId === cardId) {
        for (const c of pool.splice(0, e.count)) if (at) out.set(c, at);
      }
    }
  }
  // กติกา 16 Seal: โซลคอร์ที่เพิ่งเข้าไลฟ์ = โผล่ตอนวงอักขระผนึกลงช่องไลฟ์
  for (const e of events) {
    if (e.type !== 'sealed') continue;
    const at = lastEventAt.get(e);
    if (at === undefined) continue;
    const soul = next.players[e.player].life.find((c) => next.cores[c]?.isSoul && !prev.players[e.player].life.includes(c));
    if (soul) out.set(soul, at + Math.round(T.seal * SEAL_LAND));
  }
  // Core ที่เกิดใหม่ (Core Step / Void Core / ไลฟ์จากวอยด์): โผล่ตามจังหวะในไทม์ไลน์
  // จับคู่ทีละเม็ดตามลำดับที่เกิด: เอฟเฟกต์หลายอันที่ให้คอร์ (เช่น นอร์ธซีโรด 2 ใบ) โผล่คนละจังหวะ
  // (เดิมจับกับ event อันแรกที่ตรง → คอร์ของทุกเอฟเฟกต์โผล่พร้อมกันตอนอันแรก)
  const born = Object.keys(next.cores)
    .filter((id) => !prev.cores[id])
    .sort((a, b) => coreSeq(a) - coreSeq(b));
  const makers = events.filter((e) => e.type === 'voidCore' || e.type === 'lifeGained');
  const sizeOf = (e: GameEvent | undefined) => (e?.type === 'voidCore' ? e.count : e?.type === 'lifeGained' ? e.amount : 0);
  let mi = 0;
  let left = sizeOf(makers[0]);
  for (const id of born) {
    // Core จาก Core Step: โผล่ตอนป้าย CORE STEP แสดงจบ
    const gained = timeOf((e) => e.type === 'coreGained' && e.coreId === id);
    if (gained !== undefined) {
      out.set(id, gained);
      continue;
    }
    while (mi < makers.length && left <= 0) left = sizeOf(makers[++mi]);
    const maker = makers[mi];
    if (!maker) continue;
    left--;
    const at = lastEventAt.get(maker);
    if (at !== undefined) out.set(id, at);
  }
  return out;
}

/** ค่าที่แสดงบนการ์ดแบบหน่วงไว้ (BP / Lv เดิม) จนกว่าแอนิเมชันจะเล่นถึงเอฟเฟกต์ที่ทำให้ค่าเปลี่ยน */
/** ค่าที่แสดงแบบหน่วง: BP/Lv เดิมจนถึง until, สภาพเสื่อมสภาพจนถึง exhaustedUntil (การ์ดที่ฟื้นสภาพด้วยเอฟเฟกต์ทีหลัง) */
export type Hold = { bp?: number; level?: number; until: number; exhaustedUntil?: number };

function computeHolds(prev: GameState, next: GameState, events: GameEvent[], delays: Map<string, number>): Record<string, Hold> {
  const out: Record<string, Hold> = {};
  const now = fxNow();
  for (const p of PLAYERS) {
    for (const id of next.players[p].field) {
      const before = prev.players[p].field.includes(id) ? prev.cards[id]!.cores : [];
      const after = next.cards[id]!.cores;
      // Core ที่เข้า/ออกการ์ดนี้แบบหน่วง (ยังไม่ถึงจังหวะ)
      const entering = after.filter((c) => !before.includes(c) && (delays.get(c) ?? 0) > 0);
      const leaving = before.filter((c) => !after.includes(c) && (delays.get(c) ?? 0) > 0);
      const buffs = events.filter((e): e is Extract<GameEvent, { type: 'bpBuffed' }> => e.type === 'bpBuffed' && e.cardId === id && (lastEventAt.get(e) ?? 0) > 0);
      if (entering.length + leaving.length + buffs.length === 0) continue;
      let at = 0;
      for (const c of [...entering, ...leaving]) at = Math.max(at, delays.get(c)! + 400);
      for (const e of buffs) at = Math.max(at, lastEventAt.get(e)!);
      // สภาพก่อนผลที่หน่วงไว้: ย้อน Core ที่ยังไม่ถึงจังหวะ + หัก BP ที่ยังไม่ได้รับ
      const tmp = structuredClone(next);
      tmp.cards[id]!.cores = [...after.filter((c) => !entering.includes(c)), ...leaving];
      const bp = currentBp(tmp, db, id) - buffs.reduce((n, e) => n + e.amount, 0);
      const level = cardLevel(tmp, db, id);
      if (bp === currentBp(next, db, id) && level === cardLevel(next, db, id)) continue;
      out[id] = { bp, level, until: now + at };
    }
  }
  // ฟื้นสภาพด้วยเอฟเฟกต์ทีหลัง (เช่น ผู้โจมตีที่เนอวาน่าให้ฟื้นสภาพ): แสดงเสื่อมสภาพไว้ก่อนจนถึงจังหวะนั้น
  for (const e of events) {
    if (e.type !== 'cardRefreshed') continue;
    const at = lastEventAt.get(e) ?? 0;
    if (at <= 0) continue;
    out[e.cardId] = { ...(out[e.cardId] ?? { until: 0 }), exhaustedUntil: now + at };
  }
  return out;
}

// ---------------------------------------------------------------- SFX

/** เล่นเสียงตามไทม์ไลน์ของ FX ชุดใหม่ */
/** การ์ดที่ลงสนามเป็นสปิริต/อัลติเมท (เลือกเสียงลงสนาม) · หาการ์ดไม่เจอ = ถือว่าเป็น */
function playedUnit(cardId: string): boolean {
  const g = useGame.getState();
  const c = (g.truth ?? g.state).cards[cardId] ?? g.state.cards[cardId];
  if (!c) return true;
  const type = db.get(c.cardNo).type;
  return type === 'spirit' || type === 'ultimate';
}

export function playFxSounds(list: Fx[]) {
  // ฉากเร็วขึ้น (fxClock.ts): เสียงเล่นตรงจังหวะภาพ แต่ตัวเสียงไม่เร่ง (เร่งแล้วเสียงแหลม)
  const r = fxRate();
  const sfx: typeof playSfx = (name, ms = 0, opts) => playSfx(name, ms / r, opts);
  const sfxHit: typeof playSfxHit = (name, ms, opts) => playSfxHit(name, ms / r, opts);
  for (const f of list) {
    switch (f.kind) {
      case 'drawReveal': {
        const snd = DRAW_TIER[f.tier]!.sound;
        sfx('swish', f.delay + 60);
        if (snd) sfxHit(snd, f.delay + Math.round(DRAW_FLIP_MS * 0.55));
        break;
      }
      case 'finalBlowBanner':
        sfx('whoosh', f.delay);
        sfx('impact', f.delay + 120);
        break;
      case 'negate':
        // เมจิค/เบิร์สไร้ผล: เสียงชุดเดียวกับการ์ดบนสนามที่สูญเสียเอฟเฟกต์ (ยกขึ้น → ไฟช็อต → ดับเป็นสีเทา)
        // ไม่ใช้เสียงแตก/สูญสลาย (เจ้าของโปรเจกต์: ชวนสับสนกับถูกทำลาย)
        sfx('swish', f.delay);
        sfx('negate', f.delay + Math.round(f.duration * 0.04));
        break;
      case 'finalBlow':
        // กระแทกตอนเริ่มสโลว์ · แตก/ระเบิดตอนปล่อย
        sfx('impact', f.delay);
        // ฝั่งที่แพ้เริ่มร้าว (FinalBlow ใน Fx.tsx: fx-fb-crack เริ่ม 450ms)
        sfx('fieldCrumble', f.delay + 450);
        if (isBowFinisher(f.finisher)) {
          // ระเบิด + ไลฟ์แตกทันทีที่ศรโดน → เข้าสโลว์ → ซูเปอร์โนวาตอนปล่อย (SAGITTO_HIT)
          const nova = f.delay + slowLead(f.finisher) + LETHAL_RELEASE;
          sfx('burst', f.delay + SAGITTO_HIT.boom);
          sfx('shatter', f.delay + SAGITTO_HIT.boom + 20);
          sfx('sagittoNova', nova - 160);
          sfx('bigdamage', nova);
          sfx('burst', nova + 40);
          break;
        }
        sfx('shatter', f.delay + LETHAL_RELEASE - 80);
        sfx('bigdamage', f.delay + LETHAL_RELEASE);
        sfx('burst', f.delay + LETHAL_RELEASE + 40);
        if (f.finisher) sfx('gateOpen', f.delay + LETHAL_RELEASE - 60);
        break;
      case 'idol':
        // Soul Drive: พลังรวม → บีบ (ล็อก) → แตก (กระจก + ระเบิด) → ป้ายกระแทก
        if (f.variant === 'soulDrive') {
          sfx('buff', f.delay + 60);
          sfx('chainLockHeavy', f.delay + Math.round(f.duration * SOUL_DRIVE_SQUEEZE));
          sfx('chainLock', f.delay + Math.round(f.duration * 0.34));
          sfx('shatter', f.delay + Math.round(f.duration * SOUL_DRIVE_BREAK));
          sfx('bigdamage', f.delay + Math.round(f.duration * SOUL_DRIVE_BREAK) + 20);
          sfx('impact', f.delay + Math.round(f.duration * 0.5));
        }
        // Seal: พลังรวม → วงอักขระกาง (ก้องต่ำ) → พุ่ง → ผนึกลงไลฟ์ (ตราประทับ) · Seal สลาย = แก้วแตกเบา ๆ
        if (f.variant === 'seal') {
          sfx('buff', f.delay + 60);
          sfx('chainDrone', f.delay + Math.round(f.duration * 0.2));
          sfx('whoosh', f.delay + Math.round(f.duration * 0.52));
          sfx('chainLockHeavy', f.delay + Math.round(f.duration * SEAL_LAND));
          sfx('impact', f.delay + Math.round(f.duration * SEAL_LAND) + 30);
        }
        if (f.variant === 'unseal') {
          sfx('shatter', f.delay + 120);
          sfx('fade', f.delay + 320);
        }
        // ฉากขึ้นเวที: ม่านเปิด (ลม) → การ์ดเผยหน้า (เสียงระยิบ + ไฮไลต์)
        if (f.variant === 'onStage') {
          const cue = onStageCues(!!f.cutin);
          sfx('whoosh', f.delay + Math.round(f.duration * cue.curtain));
          sfx('buff', f.delay + Math.round(f.duration * cue.reveal));
          sfx('xrare', f.delay + Math.round(f.duration * cue.reveal) - 200);
          // ฉากรวม Cut-in: สปอตไลต์ติด = เสียง Cut-in ดีว่า (ไม่มีไฟล์ = เสียงกระแทกเดิม)
          const punch = f.delay + Math.round(f.duration * cue.punch);
          if (f.cutin && hasSfxFile('cutinIdol')) sfxHit('cutinIdol', punch + 40);
          else if (f.cutin) {
            sfx('impact', punch);
            sfx('bigdamage', punch + 20);
          } else if (f.special) {
            sfx('impact', f.delay + Math.round(f.duration * ON_STAGE_REVEAL));
            sfx('bigdamage', f.delay + Math.round(f.duration * ON_STAGE_REVEAL) + 20);
          }
        }
        break;
      case 'summon': {
        // ชาร์จ → ทุบ (เสียงกระแทกหนัก ตรงจังหวะแสงวาบ)
        const slam = f.delay + cutinSlamAt(f.special);
        // ฉากนำ (เจ็ม): ก่อตัว → เต้น 2 จังหวะ → แตกตรงจังหวะทุบ (เจ้าของโปรเจกต์ 2026-12-19)
        sfx('gemForm', f.delay + CUTIN_GEM_CUES.form);
        sfx('gemPulse', f.delay + CUTIN_GEM_CUES.pulse1);
        sfx('gemPulse', f.delay + CUTIN_GEM_CUES.pulse2);
        // เสียงแตกเลื่อนมาก่อนทุบ (ตอนเจ็มพองสุด) + ตัดหาง: เหลือแค่เสียงร้าวแตกต้นไฟล์ เงียบลงตอนเสียง Cut-in ตามธาตุเริ่ม
        // (เจ้าของโปรเจกต์ 2026-12-19: หางเสียงแตก ~0.6 วิ ไปแทรกเสียง Cut-in)
        sfxHit('gemShatter', slam - CUTIN_GEM_SHATTER_LEAD, { stopAt: CUTIN_GEM_SHATTER_STOP });
        // เสียง Cut-in ตามธาตุ (เจ้าของโปรเจกต์ 2026-12-18): ต้นไฟล์ = จังหวะทุบ · แทนชุดเสียงกลางทั้งหมด (ไม่มีเสียงลมช่วงชาร์จ)
        // ดีว่า = เสียงเวทีไอดอล (เจ้าของโปรเจกต์ 2026-12-19)
        const el: SfxName | undefined = f.idol ? 'cutinIdol' : f.element && cutinSfxName(f.element);
        if (el && hasSfxFile(el)) {
          // ทุกธาตุดังเต็มที่ 40ms หลังทุบ (จุดดังของแต่ละไฟล์ = SFX_HIT_AT · เท่ากับสีแดง/ม่วงที่ฟังตรงอยู่แล้ว)
          sfxHit(el, slam + 40);
          break;
        }
        sfx('whoosh', f.delay);
        // จุดกระแทกของเสียง xrare อยู่ที่ ~340ms จากต้นไฟล์ → เริ่มก่อนจังหวะทุบเท่านั้น
        sfx('xrare', Math.max(f.delay, slam - 340));
        sfx('impact', slam);
        sfx('bigdamage', slam + 20);
        break;
      }
      case 'fly':
        if (f.mode === 'draw') sfx('draw', f.delay);
        else if (f.mode === 'play' && f.heavy) {
          sfx('swish', f.delay);
          sfx('whoosh', f.delay + PLAY_HIT.heavy * 0.66);
          // ลงแบบหนัก: สปิริต/อัลติเมท = summonHeavy (มีเสียงนำ → จุดกระแทกตรงจังหวะการ์ดกระแทกสนาม) · การ์ดอื่น (เน็กซัส/เบรฟ) = เสียงวางเดิม
          if (playedUnit(f.cardId)) sfxHit('summonHeavy', f.delay + PLAY_HIT.heavy * PLAY_HIT.slam + 20);
          else {
            sfx('bigdamage', f.delay + PLAY_HIT.heavy * PLAY_HIT.slam + 20);
            sfx('place', f.delay + PLAY_HIT.heavy * PLAY_HIT.slam + 40);
          }
        } else if (f.mode === 'play') {
          sfx('swish', f.delay);
          sfx('whoosh', f.delay + PLAY_HIT.normal * 0.66);
          // สปิริต/อัลติเมท = summon · การ์ดอื่นบนฟิลด์ (เน็กซัส/เบรฟ) = place.wav (เจ้าของโปรเจกต์กำหนด 2026-12-16)
          if (playedUnit(f.cardId)) sfxHit('summon', f.delay + PLAY_HIT.normal * PLAY_HIT.slam);
          else sfx('place', f.delay + PLAY_HIT.normal * PLAY_HIT.slam);
        }
        else if (f.mode === 'magic') sfx(f.timing === 'flash' ? 'flash' : 'magic', f.delay);
        else if (f.landSound) {
          // เซ็ท Burst ฯลฯ: ปัดออกจากมือ แล้วเสียงประจำตอนถึงช่อง
          sfx('draw', f.delay);
          sfx(f.landSound, f.delay + 400);
        } else if (f.mode === 'move') sfx('draw', f.delay);
        else if (f.mode === 'equip' || f.mode === 'link') {
          // ลอยออกตัว → ถูกดูดเข้าหา (เสียง BRAVE! ตามมาตรงจังหวะเข้าที่ จากป้าย float)
          sfx('swish', f.delay);
          sfx('whoosh', f.delay + BRAVE_MS[f.mode] * BRAVE_DOCK[f.mode] - 170);
        } else if (f.mode === 'detach' || f.mode === 'unlink') {
          sfx('swish', f.delay + BRAVE_MS[f.mode] * BRAVE_SNAP);
        } else if (f.mode === 'glide') {
          sfx('swish', f.delay);
        } else if (f.mode === 'split') {
          // Bunshin: แยกร่าง (ตอนเงาหลุดออกจากร่างต้น) → ลอยไป → ลงช่อง
          sfx('bunshin', f.delay + 100);
          sfx('whoosh', f.delay + 650);
          sfx('place', f.delay + 1180);
        }
        break;
      case 'cardActivate':
        // ไร้ผล (สูญเสียเอฟเฟกต์): ยกขึ้น → ไฟช็อต → จางเป็นสีเทา · หลายใบพร้อมกัน = เสียงชุดเดียว
        if (f.negated) {
          if (!list.some((g) => g !== f && g.kind === 'cardActivate' && g.negated && g.delay === f.delay && g.id < f.id)) {
            sfx('swish', f.delay);
            sfx('negate', f.delay + Math.round(f.duration * 0.04));
          }
          break;
        }
        sfx('activate', f.delay);
        break;
      case 'spell':
        // ยก/พลิกขึ้นเวที → เสียงประจำประเภทตอนเรืองแสงครั้งแรก · เรืองแสงซ้ำ = เสียงเอฟเฟกต์ทำงาน · ลง Trash = ปัด
        if (f.from !== 'stage') sfx('swish', f.delay);
        f.pulses.forEach((p, i) => sfx(i === 0 && f.from !== 'stage' ? (f.tone === 'burst' ? 'burstCard' : f.tone === 'flash' ? 'flash' : 'magic') : 'activate', p));
        if (f.exit === 'trash') sfxHit('toTrash', f.end + 250);
        else if (f.exit === 'song' || f.exit === 'outside') sfx('whoosh', f.end);
        break;
      case 'chainAdd': {
        // ตรงกับไทม์ไลน์ของ ChainAddFx (Fx.tsx): พุ่งเข้า 0 · โซ่ลาก CL_DRAW_AT · ล็อก CL_LOCK_AT · เลขพลิกหลังล็อก
        const heavy = f.index + 1 >= 3;
        sfx('chainIn', f.delay);
        sfx('chainRattle', f.delay + CHAIN_SFX.draw);
        sfx(heavy ? 'chainLockHeavy' : 'chainLock', f.delay + CHAIN_SFX.lock);
        sfx('chainDrone', f.delay + CHAIN_SFX.lock);
        sfx('chainNumber', f.delay + CHAIN_SFX.lock + 110);
        break;
      }
      case 'chain':
        f.cardIds.forEach((_, i) => sfx('chain', f.delay + i * 350));
        sfx('resolve', f.delay + f.duration - 650);
        break;
      case 'lunge':
        sfx('swish', f.delay);
        break;
      case 'target':
        sfx('core', f.delay);
        sfx('activate', f.delay + 250);
        break;
      case 'reveal':
        if (f.chosen) sfx('buff', f.delay + 100);
        else f.cardIds.forEach((_, i) => sfx('draw', f.delay + i * 90));
        break;
      case 'imaginePower':
        sfx('buff', f.delay + 60);
        sfx('swish', f.delay + 260);
        break;
      case 'charge': {
        if (f.finisher?.id === 'magna') {
          // ดาบเดียวคืนธุลี: เสียงหนักที่มีอยู่ทั้งหมด (ห้ามกริ่ง/โน้ตใส) · hush → release เงียบสนิท · gateOpen ตอนระเบิดอยู่ใน finalBlow
          const M = MAGNA_MS;
          sfx('gateDrone', f.delay, { stopAt: M.hush / 1000, gain: 0.45 });
          M.seals.forEach((at, i) => {
            sfx('impact', f.delay + at, { gain: 0.6 + i * 0.25 });
            sfx('chainLockHeavy', f.delay + at - 40, { gain: 0.45 + i * 0.25 });
          });
          sfx('gateGrind', f.delay + M.shatter - 60);
          sfx('attackDarkBig', f.delay + M.hush - 960, { offset: 0.5, stopAt: 1.46, gain: 1 }); // เฉพาะช่วงรวมพลัง (ก่อนเสียงระเบิดในไฟล์ 1.5)
          // ชีพจรชาร์จ 3 จังหวะ หนักขึ้นเรื่อย ๆ
          M.pulses.forEach((at, i) => sfx('impact', f.delay + at, { gain: 0.4 + i * 0.2 }));
          // พุ่งตัว → ดาบเร็วสุด → คมดาบโดนไลฟ์ (M.hit)
          sfx('swish', f.delay + M.release - 20);
          sfx('whoosh', f.delay + M.release + 40);
          sfx('fieldCrumble', f.delay + M.hit - 180, { gain: 0.6, stopAt: 0.7 });
          sfxHit('soulClash', f.delay + M.hit, { gain: 0.85 });
          sfxHit('directAttack', f.delay + M.hit, { gain: 0.9 });
          sfxHit('sagittoHit', f.delay + M.hit);
          break;
        }
        if (f.finisher?.id === 'magnaStar') {
          // ดาวธุลีดับชีวา: ดาบปักหนัก → เสียงดูด/บดหิน → เงียบ (hush → release) → ยิง · เสียงหนักที่มีอยู่ทั้งหมด
          const M = STAR_MS;
          sfx('gateDrone', f.delay, { stopAt: M.hush / 1000, gain: 0.45 });
          sfx('swish', f.delay + M.plant - 200);
          sfx('impact', f.delay + M.plant);
          sfx('chainLockHeavy', f.delay + M.plant - 40, { gain: 0.9 });
          sfx('gateGrind', f.delay + M.cores[0]);
          M.pulses.forEach((at, i) => sfx('impact', f.delay + at, { gain: 0.4 + i * 0.2 }));
          sfx('attackDarkBig', f.delay + M.hush - 960, { offset: 0.5, stopAt: 1.46, gain: 1 });
          sfx('whoosh', f.delay + M.release - 20);
          sfx('burst', f.delay + M.release);
          sfx('fieldCrumble', f.delay + M.release, { gain: 0.6, stopAt: 0.7 });
          sfxHit('directAttack', f.delay + M.hit, { gain: 0.9 });
          sfxHit('sagittoHit', f.delay + M.hit);
          break;
        }
        if (f.finisher?.id === 'sagittoPierce') {
          // ศรทะลวงดารา: ง้างรวด → เงียบ → เจาะการ์ด → แตก + ดูดพลัง → ออกตัวรอบสอง → ทะลุไลฟ์ (เสียงหนักที่มีอยู่ทั้งหมด)
          const M = PIERCE_MS;
          sfx('gateDrone', f.delay, { stopAt: M.freeze / 1000, gain: 0.45 });
          sfx('sagittoBow', f.delay + M.bow);
          M.pulls.forEach((at, i) => sfx('impact', f.delay + at, { gain: 0.5 + i * 0.25 }));
          sfx('fieldCrumble', f.delay + M.pulls[2], { gain: 0.5, stopAt: 0.5 });
          sfx('chainLockHeavy', f.delay + M.pulls[2] + 190);
          sfxHit('sagittoDraw', f.delay + M.freeze);
          sfxHit('sagittoShot', f.delay + M.release);
          sfx('whoosh', f.delay + M.release - 20);
          sfx('impact', f.delay + M.release);
          sfxHit('soulClash', f.delay + M.pierce, { gain: 0.8 });
          sfx('impact', f.delay + M.pierce);
          sfx('shatter', f.delay + M.burst);
          sfx('burst', f.delay + M.burst, { gain: 0.8 });
          // ละอองดาวถูกดูดเข้าศร: ช่วงรวมพลังในไฟล์ จบตอนออกตัว
          sfx('attackLightBig', f.delay + M.relaunch - 700, { offset: 0.56, stopAt: 1.24, gain: 0.9 });
          sfxHit('sagittoShot', f.delay + M.relaunch);
          sfx('whoosh', f.delay + M.relaunch - 20);
          sfx('burst', f.delay + M.relaunch, { gain: 0.9 });
          sfx('fieldCrumble', f.delay + M.relaunch, { gain: 0.6, stopAt: 0.6 });
          sfxHit('sagittoHit', f.delay + M.hit);
          break;
        }
        if (f.finisher) {
          // ศรปิดดาราจักร: เสียงง้างตัดจบที่ freeze · ช่วงกลั้นหายใจ (freeze → release) เงียบ · sagittoNova อยู่ใน finalBlow
          // ตัวหลัก = เสียงหนักที่มีอยู่แล้ว (เจ้าของโปรเจกต์ทักว่าชุดเดิมฟังตลก: Rise เป็นกริ่ง 3 โน้ต · Draw / Shot แหลมบางไม่มีเบส)
          sfx('gateDrone', f.delay, { stopAt: SAGITTO_MS.freeze / 1000, gain: 0.45 });
          sfx('sagittoBow', f.delay + SAGITTO_MS.bow);
          // วงล้อ 12 ราศีหมุน → ล็อก
          sfx('gateGrind', f.delay + SAGITTO_MS.draw, { gain: 0.35, stopAt: 1.8 });
          sfx('chainLockHeavy', f.delay + SAGITTO_MS.pulls[2] + 190);
          // ง้าง 3 จังหวะ: หนักขึ้นทีละขั้น + พื้นแตก
          SAGITTO_MS.pulls.forEach((at, i) => sfx('impact', f.delay + at, { gain: 0.45 + i * 0.25 }));
          sfx('fieldCrumble', f.delay + SAGITTO_MS.pulls[1], { gain: 0.4, stopAt: 0.6 });
          sfx('fieldCrumble', f.delay + SAGITTO_MS.pulls[2], { gain: 0.6, stopAt: 0.65 });
          sfx('attackLightBig', f.delay + SAGITTO_MS.freeze - 680, { offset: 0.56, stopAt: 1.24, gain: 0.8 }); // เฉพาะช่วงรวมพลังในไฟล์ (หลังเสียงชน 0.5 · ก่อนระเบิด 1.26)
          sfxHit('sagittoDraw', f.delay + SAGITTO_MS.freeze);
          sfxHit('sagittoShot', f.delay + SAGITTO_MS.release);
          sfx('whoosh', f.delay + SAGITTO_MS.release - 20);
          sfx('whoosh', f.delay + SAGITTO_MS.release + 220, { gain: 0.8 }); // ศรวิ่งไกล
          sfx('impact', f.delay + SAGITTO_MS.release); // น้ำหนักตอนปล่อยศร
          sfx('burst', f.delay + SAGITTO_MS.release, { gain: 0.8 });
          sfxHit('sagittoHit', f.delay + SAGITTO_MS.hit);
          break;
        }
        // เสียงวิ่งชนตามธาตุ (มีไฟล์): เสียงชนในไฟล์ (cue.hit) ตรงจังหวะการ์ดชน T.hit
        // เสียงระเบิดท้ายไฟล์ = ภาพผู้ป้องกันแตกเลื่อนไปตรงนั้นเอง (chargeBoomLag ใน eventsToFx · เจ้าของโปรเจกต์กำหนด: ปรับภาพให้ตรงเสียง)
        // ไม่มีผู้ป้องกันถูกทำลายจากการชน (ผู้โจมตีแพ้ฝ่ายเดียว / ไม่มีใครเสีย) = จังหวะเดียวกันแต่หยุดก่อนเสียงระเบิด
        // ใช้เสียงธาตุ = ไม่เล่นเสียงชน attackHit ซ้อน (เจ้าของโปรเจกต์กำหนด)
        // ไฟล์ยาวเกินจังหวะ = ข้ามต้นไฟล์ (ไม่เริ่มก่อนการ์ดลุกวิ่ง)
        const snd = f.sound && hasSfxFile(f.sound.name) ? f.sound : null;
        if (snd) {
          const cue = ATTACK_CUES[snd.name];
          const startMs = T.hit / r - cue.hit * 1000;
          const boom = cue.cut !== undefined && snd.explode ? cue.cut : undefined;
          playSfx(snd.name, f.delay / r + Math.max(0, startMs), {
            offset: Math.max(0, -startMs / 1000),
            ...(boom !== undefined ? (r === 1 ? {} : { stopAt: cue.hit + (boom - cue.hit) / r }) : cue.cut !== undefined ? { stopAt: cue.cut } : cue.stop !== undefined ? { stopAt: cue.stop } : {}),
          });
          // ภาพระเบิดมาเร็วกว่าในไฟล์: ตัดช่วงกลางออก แล้วเล่นท่อนระเบิดตรงจังหวะภาพ
          if (boom !== undefined && r !== 1) playSfx(snd.name, (f.delay + T.hit + (boom - cue.hit) * 1000) / r - 30, { offset: boom - 0.03 });
        } else {
          sfx('whoosh', f.delay + CHARGE_MS * CHARGE_WIND - 40);
          sfx('attackHit', f.delay + T.hit);
        }
        break;
      }
      case 'uTrigger':
        sfx('flash', f.delay);
        f.cards.forEach((c, i) => {
          sfx('draw', f.delay + UT_MS.intro + i * UT_MS.per);
          sfx(c.hit ? 'bigdamage' : 'impact', f.delay + uTriggerStampAt(i));
        });
        if (f.bonus) sfx('burst', f.delay + uTriggerBonusAt(f.cards.length));
        sfx('whoosh', f.delay + uTriggerExitAt(f.cards.length, !!f.bonus));
        break;
      case 'mill':
        // ทิ้งจากมือ = เสียงการ์ดลงแทรช (toTrash · เจ้าของโปรเจกต์เลือกแทนไฟล์ Discard 2026-12-16) · ทิ้งเด็ค = เสียงจั่วทีละใบตามจังหวะการ์ดบิน (ไฟล์ "Milling Cards" จังหวะห่างเกินไป ไม่ตรงฉาก)
        if (f.fromHand) sfx('toTrash', f.delay);
        f.cardIds.forEach((_, i) => {
          if (!f.fromHand) sfx('draw', f.delay + i * millTiming(f.cardIds.length).show);
          sfx('shatter', f.delay + millBreakAt(f.cardIds.length, i) + MILL_GHOST.brk);
        });
        break;
      case 'ghost':
        if (f.mode === 'destroy' && f.element && f.boom) {
          // ภาพถูกทำลายเฉพาะธาตุ: เสียงระเบิดมาจากไฟล์เสียงวิ่งชนแล้ว (ไม่มีเสียงกระจกแตก)
          const gt = elementGhostTimes(f.boom);
          sfx('whoosh', f.delay + gt.end + 200);
          sfxHit('toTrash', f.delay + gt.total - 120);
          break;
        }
        if (f.mode === 'destroy') {
          if (!f.noShatter) {
            sfx('impact', f.delay + 60);
            sfx('shatter', f.delay + GHOST_MS.destroyBreak);
          }
          sfx('whoosh', f.delay + GHOST_MS.destroyBreak + 350);
        } else {
          sfx('fade', f.delay);
          sfx('whoosh', f.delay + GHOST_MS.depleteGather + 250);
        }
        sfxHit('toTrash', f.delay + (f.mode === 'destroy' ? GHOST_MS.destroy : GHOST_MS.deplete) - 120);
        break;
      case 'damage':
        // ไลฟ์หมดจากเอฟเฟกต์ = ระเบิดใหญ่เท่าโจมตีตรง: เสียงชุดเดียวกับโจมตีตรงตรงจังหวะชน (เสียงชนของ Charge + ระเบิดใหญ่)
        // เดิมเล่นเสียงดาเมจเล็ก = ไม่เข้ากับภาพ (เจ้าของโปรเจกต์รายงาน 86.7.5)
        if (f.lethal && !f.big) {
          sfx('attackHit', f.delay);
          sfx('lethalRing', f.delay, { fillMs: LETHAL_RELEASE });
          break;
        }
        // Life เป็น 0 (โจมตีตรง): วงระเบิด = lethalRing (ไม่มีไฟล์ = bigdamage เหมือนเดิม)
        // โจมตีตรงเข้าไลฟ์ (ไม่ใช่ตาย) = Big Direct Attack · จุดกระแทกของไฟล์ตรงจังหวะไลฟ์แตก
        if (f.big && !f.lethal) sfxHit('directAttack', f.delay);
        else sfx(f.lethal ? 'lethalRing' : f.big ? 'bigdamage' : 'damage', f.delay, f.lethal ? { fillMs: LETHAL_RELEASE } : undefined);
        break;
      case 'float':
        if (f.sound) sfxHit(f.sound, f.delay ?? 0);
        else if (f.tone === 'good') sfx('buff', f.delay ?? 0);
        break;
    }
  }
}

// ---------------------------------------------------------------- ลากการ์ดจากมือ

/** ปล่อยการ์ดบนมือที่สนาม จะทำอะไร (null = ปล่อยไม่ได้) */
export type HandFieldAction = { kind: PlayKind | /** BS30 Advent: ปล่อยแล้วเลือกร่างต้นบนสนาม */ 'advent'; timing?: MagicTiming; label: string };
/**
 * ลากการ์ดในมือลงสนามแล้วปล่อย: ทำอะไรได้บ้าง (หลายอย่าง = สนามแบ่งเป็นช่องให้ปล่อยตามที่ต้องการ)
 * BS28 Accel: เมนสเต็ป = อัญเชิญ / ใช้ Accel [Main หรือ Flash] · จังหวะ Flash = ใช้ Accel [Flash] (+ Quick ถ้ามี)
 */
export function handFieldActions(s: GameState, cardId: string): HandFieldAction[] {
  const card = s.cards[cardId];
  if (!card || !s.players[card.owner].hand.includes(cardId) || !mine(card.owner)) return [];
  const base = handFieldAction(s, cardId);
  const out = base ? [base] : [];
  if (accelUsable(s, db, card.owner, cardId)) {
    const ab = db.get(card.cardNo).abilities.find((a) => a.kind === 'accel');
    const t = ab?.kind === 'accel' && ab.timing === 'main' ? 'Main' : 'Flash';
    out.push({ kind: 'accel', label: out.length ? `ใช้ Accel [${t}]` : `ปล่อยเพื่อใช้ Accel [${t}]` });
    if (out.length > 1) out[0] = { ...out[0]!, label: out[0]!.label.replace(/^ปล่อยเพื่อ/, '') };
  }
  // BS30 Advent: ปล่อยที่ไหนบนสนามก็ได้ → เลือกร่างต้นที่เรืองแสง
  if (adventUsable(s, db, card.owner, cardId)) {
    out.push({ kind: 'advent', label: out.length ? 'Advent' : 'ปล่อยเพื่อ Advent' });
    if (out.length > 1) out[0] = { ...out[0]!, label: out[0]!.label.replace(/^ปล่อยเพื่อ/, '') };
  }
  return out;
}

export function handFieldAction(s: GameState, cardId: string): HandFieldAction | null {
  const card = s.cards[cardId];
  if (!card || !s.players[card.owner].hand.includes(cardId) || !mine(card.owner)) return null;
  const def = db.get(card.cardNo);
  const main = inMain(s) && card.owner === s.turnPlayer;
  const flash = flashPlayer(s) === card.owner;
  if (def.type === 'magic') {
    const t = magicTimings(card.cardNo);
    if (flash) return t.includes('flash') ? { kind: 'useMagic', timing: 'flash', label: 'ปล่อยเพื่อใช้ Magic [Flash]' } : null;
    if (!main) return null;
    if (t.length === 0) return { kind: 'useMagic', label: 'ปล่อยเพื่อใช้ Magic' };
    const timing: MagicTiming = t.includes('main') ? 'main' : 'flash';
    return { kind: 'useMagic', timing, label: `ปล่อยเพื่อใช้ Magic [${timing === 'main' ? 'Main' : 'Flash'}]` };
  }
  if (flash && canQuickSummon(s, cardId)) return { kind: 'summon', label: 'ปล่อยเพื่ออัญเชิญ [Quick]' };
  if (!main) return null;
  if (def.type === 'nexus') return { kind: 'deployNexus', label: 'ปล่อยเพื่อวาง Nexus' };
  return { kind: 'summon', label: 'ปล่อยเพื่ออัญเชิญ' };
}

const TYPE_ORDER: Record<string, number> = { spirit: 0, ultimate: 1, brave: 2, nexus: 3, magic: 4 };
const COLOR_ORDER = ['red', 'purple', 'green', 'white', 'yellow', 'blue'];

/** ลำดับการ์ดในมือตามที่ตั้งค่าไว้ (การ์ดที่ได้มาใหม่ในโหมดจัดเอง ต่อท้าย) */
export function sortHand(s: GameState, hand: string[], mode: HandSort, manual?: string[]): string[] {
  if (mode === 'draw') return hand;
  if (mode === 'manual') {
    if (!manual) return hand;
    const known = manual.filter((id) => hand.includes(id));
    return [...known, ...hand.filter((id) => !known.includes(id))];
  }
  const key = (id: string): (number | string)[] => {
    const def = db.get(s.cards[id]!.cardNo);
    const cost = def.cost;
    const color = Math.min(...def.colors.map((c) => (COLOR_ORDER.indexOf(c) + 7) % 7));
    const type = TYPE_ORDER[def.type] ?? 9;
    return mode === 'cost' ? [cost, color, def.name] : mode === 'color' ? [color, cost, def.name] : [type, cost, def.name];
  };
  const keys = new Map(hand.map((id) => [id, key(id)]));
  return [...hand].sort((a, b) => {
    const ka = keys.get(a)!;
    const kb = keys.get(b)!;
    for (let i = 0; i < ka.length; i++) {
      const x = ka[i]!;
      const y = kb[i]!;
      if (x === y) continue;
      return typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'th');
    }
    return hand.indexOf(a) - hand.indexOf(b);
  });
}

/** ปล่อยการ์ดบนมือที่ช่อง Burst ได้หรือไม่ */
export function canDropBurst(s: GameState, cardId: string): boolean {
  const card = s.cards[cardId];
  if (!card || !s.players[card.owner].hand.includes(cardId) || !mine(card.owner)) return false;
  return inMain(s) && card.owner === s.turnPlayer && db.get(card.cardNo).burst && !burstSetDone(s, card.owner) && !burstReplaceLocked(s, db, card.owner);
}

// ---------------------------------------------------------------- จัด Core (ร่าง)

/** ย้าย Core ในภาพร่างโดยไม่ตรวจสูญสลาย (ยังไม่ส่งไป engine) */
function draftMove(view: GameState, cores: string[], to: CoreTarget): GameState {
  const s = structuredClone(view);
  for (const id of cores) {
    const loc = locateCore(s, id);
    if (!loc) continue;
    const from = loc.area === 'card' ? s.cards[loc.cardId]!.cores : loc.area === 'reserve' ? s.players[loc.player].reserve : null;
    if (!from) continue;
    from.splice(from.indexOf(id), 1);
    if ('cardId' in to) s.cards[to.cardId]!.cores.push(id);
    else s.players[s.cores[id]!.owner].reserve.push(id);
  }
  return s;
}

/** การย้ายสุทธิจากสถานะจริงไปยังภาพร่าง */
function netMoves(truth: GameState, view: GameState): { coreId: string; to: CoreTarget }[] {
  const moves: { coreId: string; to: CoreTarget }[] = [];
  for (const id of Object.keys(view.cores)) {
    const a = locateCore(truth, id);
    const b = locateCore(view, id);
    if (!a || !b || (b.area !== 'reserve' && b.area !== 'card')) continue;
    const same = a.area === b.area && (a.area !== 'card' || (b.area === 'card' && a.cardId === b.cardId));
    if (!same) moves.push({ coreId: id, to: b.area === 'card' ? { cardId: b.cardId } : { area: 'reserve' } });
  }
  return moves;
}

/** การ์ดที่จะสูญสลายถ้ายืนยันการจัด Core ตอนนี้ */
export function draftDepleting(truth: GameState | null, view: GameState): string[] {
  if (!truth) return [];
  const moves = netMoves(truth, view);
  if (moves.length === 0) return [];
  const r = applyAction(truth, { type: 'moveCores', player: truth.turnPlayer, moves }, db);
  if (!r.ok) return [];
  return truth.players[truth.turnPlayer].field.filter((id) => !r.state.players[truth.turnPlayer].field.includes(id));
}

// ---------------------------------------------------------------- store

interface Store {
  state: GameState;
  seed: number;
  history: GameState[];
  error: string | null;
  decks: DeckChoice;
  hideIdleHand: boolean;
  /** true = ผู้เล่น 1 อยู่ล่างเสมอ, false = ผู้เล่นที่ถือเทิร์นอยู่ล่าง */
  fixedView: boolean;
  /** ผู้เล่นเทิร์นที่กระดานแสดงอยู่: เปลี่ยนตาม state หลังแอนิเมชันที่ต้องเล่นให้จบเล่นจบแล้ว (กระดานไม่พลิกกลางแอนิเมชัน) */
  viewTurn: PlayerId;
  /** แสดงเอฟเฟกต์ภาพ (ป้าย, cut-in, ป๊อปอัป, ตัวเลขลอย) */
  animations: boolean;
  /** Pass/ไม่ป้องกันให้อัตโนมัติเมื่อไม่มีตัวเลือก */
  autoPass: boolean;
  /**
   * จำการปฏิเสธของผู้เล่น (QuickDecline.tsx): ตอบให้เองด้วย action ปกติของเครื่องนี้ (ไม่อยู่ใน autoAdvance: ออนไลน์ทุกเครื่องต้องเดินเหมือนกัน)
   * burst = "ไม่เปิด" เบิร์สใบนี้จนจบเทิร์น · flash = PASS แฟลชจนจบแอทแท็คสเต็ปนี้
   */
  autoDecline: AutoDecline;
  setAutoDecline(kind: keyof AutoDecline, value: AutoDecline[keyof AutoDecline]): void;
  /** คิวเอฟเฟกต์ภาพที่กำลังแสดง */
  fx: Fx[];
  /** BP/Lv ที่ยังแสดงค่าเดิมไว้ระหว่างแอนิเมชัน (cardId → ค่าเดิม + เวลาเลิกหน่วง) */
  holds: Record<string, Hold>;

  /** การ์ดบนมือที่เปิดเมนูอยู่ */
  selectedHandCard: string | null;
  /** BS28 U Hand: ใบที่เลือกจะสั่งใช้ (การ์ดในมือ) · null = เบิร์สที่เซ็ท */
  burstPick: string | null;
  /** Core ที่เลือกไว้ (คลิกเลือกหลายดวงแล้วลาก/คลิกปลายทาง) */
  selectedCores: string[];
  /** อัญเชิญหลายใบจากที่แสดงบนกระดาน (ดู MultiPlan) */
  multi: MultiPlan | null;
  /** ขั้นเลือกการ์ด: เลือก/ยกเลิกการ์ดที่แสดง */
  multiToggle(cardId: string): void;
  /** ถัดไป: เลือกการ์ดเสร็จ → จัดใบแรก / จัดใบนี้เสร็จ → ใบถัดไป หรือส่งการเลือกทั้งหมด */
  multiNext(): void;
  /** ย้อนกลับไปใบก่อนหน้า / กลับไปเลือกการ์ด */
  multiBack(): void;
  /** Brave ที่กำลังจัด: ลงสนามเป็นสปิริต (วาง Core เอง) */
  multiAsSpirit(): void;
  /** เลือก Core อัตโนมัติ n ดวงจากรีเสิร์ฟ (ปุ่มเลือก Lv) */
  autoSelectCores(n: number): void;
  /** Core ที่กำลังลาก */
  dragging: string[] | null;
  play: { cardId: string; kind: PlayKind; timing?: MagicTiming; braveOnto?: string; /** BS30 คราวน์-เครน: สปิริตของคู่แข่งที่เลือกเสื่อมสภาพไว้แล้ว (เลือกบนกระดานก่อนเปิดแผง) */ quickExhaust?: string[]; /** BS30 พิทาย่า: สปิริตของเราที่เลือกทำลายเพื่อลดคอสต์ */ destroyForReduction?: string[] } | null;
  /** BS30 คราวน์-เครน: กำลังเลือกสปิริตของคู่แข่งที่จะเสื่อมสภาพบนกระดาน ก่อนเปิดแผงอัญเชิญ (ตัวที่เลือกได้เรืองแสง) */
  quickExhaustPick: { cardId: string; kind: PlayKind; timing?: MagicTiming; braveOnto?: string; picked: string[]; /** exhaust = คราวน์-เครน (สปิริตคู่แข่ง · ครบจำนวน = เปิดแผง) · destroy = พิทาย่า (สปิริตของเรา · กี่ตัวก็ได้ไม่เกิน max · กดยืนยัน) */ mode: 'exhaust' | 'destroy' } | null;
  /** พิทาย่า: ยืนยันตัวที่เลือกทำลาย (0 ตัวก็ได้) แล้วเปิดแผงอัญเชิญ */
  confirmPrePick(): void;
  pickQuickExhaust(target: string): void;
  cancelQuickExhaust(): void;
  /** แผงอัญเชิญ: กลับไปเลือกตัวที่จะเสื่อมสภาพใหม่ */
  repickQuickExhaust(): void;
  /** การ์ดที่กำลังเล่น (แผงเล่นการ์ดบนกระดาน): Core ที่จะจ่าย/วาง แสดงบน Core ในกระดาน · คลิก Core บนกระดาน = ปรับเอง */
  playCores: PlayCores | null;
  setPlayCores(v: PlayCores | null): void;
  /** คลิก Core บนกระดานระหว่างเล่นการ์ด: ว่าง → จ่าย → วางบนการ์ด → ว่าง */
  cyclePlayCore(coreId: string): void;
  /** คลิกเน็กซัสระหว่างจ่ายคอสต์ (คาเมะมิสึ): เลือก/ยกเลิกเสื่อมสภาพแทน 1 คอสต์ */
  togglePlayNexus(cardId: string): void;
  /**
   * กำลังแบ่งคอร์ที่จะส่งออก (choice distribute): key = choice ที่แบ่งอยู่ (เปลี่ยน choice = เริ่มใหม่) · n = จำนวนต่อการ์ด
   * อ่านผ่าน allocOf() เสมอ
   */
  alloc: { key: string; n: Record<string, number> } | null;
  /** เพิ่ม/ลดจำนวนคอร์ที่จะส่งออกจากการ์ดนี้ (ไม่เกินที่มี และรวมไม่เกินที่ต้องส่ง) */
  allocAdd(cardId: string, delta: number): void;
  allocClear(): void;
  /** เลือกหลายใบทีเดียว (choice multiCard): การ์ดที่เลือกไว้ · อ่านผ่าน pickedOf() */
  picked: { key: string; ids: string[] } | null;
  /** เลือก/ยกเลิกการ์ดนี้ (เต็มจำนวนแล้วเลือกเพิ่มไม่ได้) */
  togglePick(cardId: string): void;
  clearPicks(): void;
  /** สปิริตที่กดโจมตีแล้ว รอยืนยัน */
  attackConfirm: string | null;
  confirmAttack(ok: boolean): void;
  /** สปิริตที่กดป้องกันแล้ว รอยืนยัน */
  blockConfirm: string | null;
  confirmBlock(ok: boolean): void;
  /** สปิริตที่กำลังเลือก Core สำหรับ [Evolution] */
  evolveCard: string | null;
  /** แผงรายละเอียด: การ์ดที่ชี้อยู่ และการ์ดที่คลิกปักไว้ */
  hovered: string | null;
  /** การ์ดในมือที่ถูกเอฟเฟกต์เปิดให้อีกฝ่ายดูล่าสุด (แผง HandPeek · ไม่บังการเล่น) */
  handPeek: HandPeek | null;
  pinned: string | null;
  /** Log: บรรทัดเอฟเฟกต์ที่จะไฮไลต์ในแผงรายละเอียด เมื่อดูการ์ดใบนี้จาก Log */
  inspectLines: { cardId: string; lines: number[]; /** หน้าการ์ดตอนเกิดเหตุการณ์ (logFaces.ts) */ faces?: Faces } | null;
  /** ดู Trash ของผู้เล่น */
  trashView: PlayerId | null;
  /** 2VS2: Trash ที่ดูอยู่เป็นของคนที่สองของทีม */
  trashViewPartner: boolean;
  /** พัดการ์ดใน Trash ที่อัญเชิญได้ตอนนี้ (แตะช่อง Trash ตอนมีใบที่อัญเชิญได้) */
  trashFan: PlayerId | null;
  /** พัดการ์ดนอกมือ (แตะโซนนอกมือบนสนาม) */
  shownFan: PlayerId | null;

  newGame(): void;
  setDeck(player: PlayerId, deck: DeckId): void;
  dispatch(action: Action): boolean;
  /** ทำ action กับ state ในเครื่อง (silent = ไม่มีแอนิเมชัน/เสียง, remote = มาจากห้องออนไลน์: ไม่แสดง error) */
  applyLocal(action: Action, opts?: { silent?: boolean; remote?: boolean }): boolean;
  /** แสดงผลของ action: state (ก่อน) → next + แอนิเมชัน/เสียงจาก events */
  present(state: GameState, next: GameState, events: GameEvent[], action: Action, silent?: boolean): void;
  /** การเล่นออนไลน์ (null = เล่นเครื่องเดียว) */
  online: OnlineState | null;
  /** กำลังดู Replay (อ่านอย่างเดียว: กด/เลือกอะไรบนกระดานไม่ได้) */
  replay: ReplayState | null;
  onlineHost(deck: DeckId, meta?: { name: string; comment: string; listed: boolean }): Promise<void>;
  /** หน้าที่แสดงอยู่ */
  screen: Screen;
  setScreen(screen: Screen): void;
  /** ชื่อผู้เล่นของเครื่องนี้ (จำไว้ใน localStorage) */
  playerName: string;
  setPlayerName(name: string): void;
  /** เริ่มเกมเล่นเครื่องเดียวด้วยเด็คที่เลือก แล้วไปหน้ากระดาน */
  startLocal(decks: DeckChoice): void;
  /** เริ่มเกมจาก state ที่จัดไว้แล้ว (บทเรียน): ไม่มีฉากเปิดเกม · ไม่นับเป็นเกมเครื่องเดียวที่เล่นต่อได้ */
  startScripted(state: GameState): void;
  /** มีเกมเครื่องเดียวที่เล่นค้างอยู่ (กลับไปเล่นต่อได้) */
  localInProgress: boolean;
  /** ดวลกับบอท: ที่นั่งของบอท (มือคว่ำตลอด กดแทนไม่ได้) · null = เล่นเครื่องเดียวสองคน (bot/vsBot.ts) */
  botSeat: PlayerId | null;
  /** ชื่อคู่แข่งที่เป็นบอท (โหมด Story) · null = "บอท" */
  botName: string | null;
  /** รูปโปรไฟล์ของบอท (รหัสการ์ด) · null = รูปสำรอง */
  botAvatar: string | null;
  /** 2VS2: ชื่อคนที่สองของแต่ละทีม (null = ใช้ชื่อทั่วไป) */
  teamNames: Partial<Record<PlayerId, string>> | null;
  /** 2VS2: ซ่อนพัดมือของเพื่อนร่วมทีม (มือเรากางเต็มจอ) · จำไว้ในเครื่อง */
  partnerHandHidden: boolean;
  setPartnerHandHidden(v: boolean): void;
  /** ก่อนเริ่มเกม: คนชนะการเสี่ยง และผู้เริ่มก่อนที่เลือก (null = ยังเลือกอยู่) */
  pregame: { winner: PlayerId; chosen: PlayerId | null } | null;
  /** คนชนะการเสี่ยงเลือกเริ่มก่อน (true) หรือเริ่มหลัง (false) */
  chooseFirst(goFirst: boolean): void;
  /** ฉากเปิดเกมจบ: ปิดฉาก แล้วขึ้นป้ายเทิร์นที่ 1 */
  introDone(id: number): void;
  /** เด็คที่เปิดดูในหน้าเด็ค */
  deckView: DeckId;
  /** หน้าดู/จัดเด็คกดย้อนกลับแล้วไปหน้านี้ (เปิดจากหน้า DUEL = lobby) */
  deckReturn: Screen;
  /** หน้าเด็คของฉันในโหมดเลือกเด็คให้ห้องดวล (เด็คที่ใช้อยู่) · null = โหมดปกติ */
  deckPick: DeckId | null;
  onlineJoin(code: string, deck: DeckId): Promise<void>;
  /** voided = เกมไม่นับผล (คู่แข่งหลุดก่อนได้เล่น): ออกเฉย ๆ ไม่ส่งยอมแพ้ ไม่รายงานผลแรงก์ */
  onlineLeave(opts?: { voided?: boolean }): void;
  /** ห้องดวลที่อยู่ (หลายคน หลายโต๊ะ) */
  duel: DuelState | null;
  /** Casual Match: กำลังหาคู่ดวลอัตโนมัติ */
  casual: CasualState | null;
  /** เจ้าของห้องเปลี่ยนเด็คระหว่างรอคู่แข่ง */
  onlineSetDeck(deck: DeckId): Promise<void>;
  /** เจ้าของห้อง: เริ่มเกมใหม่ในห้องเดิม */
  onlineRematch(): void;
  undo(): void;
  clearError(): void;
  toggleHideIdleHand(): void;
  toggleFixedView(): void;
  toggleAnimations(): void;
  /** cut-in อัญเชิญการ์ด X ขึ้นไป */
  cutIn: CutInMode;
  setCutIn(mode: CutInMode): void;
  toggleAutoPass(): void;
  dismissFx(id: number): void;
  /** FX ที่รอเวลาครบแล้ว: แสดงทันที (delay = 0) */
  showFx(id: number): void;
  /** ข้ามแอนิเมชันที่กำลังเล่นทั้งหมด */
  skipFx(): void;

  hover(cardId: string | null): void;
  pin(cardId: string | null): void;
  openTrash(player: PlayerId | null): void;

  clickHandCard(cardId: string): void;
  openPlay(cardId: string, kind: PlayKind, timing?: MagicTiming, braveOnto?: string, picks?: { exhaust?: string[]; destroy?: string[] }): void;
  closePlay(): void;
  openEvolve(cardId: string): void;
  closeEvolve(): void;
  /** ยืนยัน [Evolution] ด้วย Core ที่เลือกไว้ */
  confirmEvolve(): void;
  /** ตอบการเลือกที่รออยู่ */
  choose(pick: ChoicePick): void;

  toggleCore(coreId: string): void;
  clearCores(): void;
  startDrag(coreId: string): void;
  endDrag(): void;
  /** การ์ดบนมือที่กำลังลาก */
  handDrag: string | null;
  /** ลำดับการ์ดในมือที่ผู้เล่นจัดเอง (ลากสลับ) · ใช้เมื่อเลือกเรียงแบบ "จัดเอง" */
  handOrder: Partial<Record<PlayerId, string[]>>;
  /** ย้ายการ์ดในมือไปไว้ตำแหน่ง index ของลำดับที่แสดงอยู่ (shown) */
  reorderHand(player: PlayerId, shown: string[], cardId: string, index: number): void;
  startHandDrag(cardId: string): void;
  endHandDrag(): void;
  /** ปล่อยการ์ดที่ลากจากมือ: สนาม = อัญเชิญ/วาง Nexus/ใช้ Magic, burst = เซ็ท Burst */
  /** index = ช่องที่ปล่อยเมื่อสนามแบ่งหลายช่อง (handFieldActions) */
  dropHand(on: 'field' | 'burst', index?: number): void;
  /** Burst ที่กำลังลาก (ไปปล่อยที่ Trash = ทิ้ง Burst) */
  burstDrag: string | null;
  /** พัดการ์ด (RevealFan): ใบที่แตะเลือกค้างไว้ = ปุ่มยืนยันที่แถบกลาง (PromptBar) · เจ้าของโปรเจกต์ 2026-12-19 */
  fanArmed: { cardId: string; label: string; /** การ์ดคว่ำ (ทิ้งการ์ดในมือคู่แข่งแบบสุ่ม): ห้ามแสดงชื่อการ์ด = บอกลำดับในพัดแทน */ blindIndex?: number; run: () => void } | null;
  /** Brave บนสนาม (เดี่ยว หรือรวมร่างอยู่) ที่กำลังลาก */
  braveDrag: string | null;
  /** อิมาจินเบรฟ (กติกา 17): กำลังเลือกสปิริตมารวมร่างฝั่งนี้ (แตะช่องว่างข้างอิมาจิน) */
  imagineLink: { imagine: string; side: 'right' | 'left' } | null;
  /** BS30 Advent: การ์ดในมือที่กำลังเลือกร่างต้น (ร่างต้นที่ตรงเงื่อนไขเรืองแสง · คลิก = ขึ้นปุ่ม ADVENT บนการ์ดนั้น) */
  adventPick: string | null;
  /** ร่างต้นที่เลือกไว้ (รอกดปุ่ม ADVENT ยืนยัน) */
  adventTarget: string | null;
  /** พัดการ์ดใต้ Advent ที่เปิดอยู่ (การ์ดบนสนามที่ซ้อน) · เปิดจากป้ายบนการ์ด / ปุ่มในแผงรายละเอียดการ์ด */
  adventFanHost: string | null;
  startAdvent(cardId: string): void;
  confirmAdvent(): void;
  cancelAdvent(): void;
  /** from = อิมาจิน: ลากผู้รวมร่างตัวนี้ออกจากกลุ่ม (แยก/ย้ายเฉพาะฝั่งของตัวนี้) */
  startBraveDrag(cardId: string, from?: string): void;
  braveDragFrom: string | null;
  endBraveDrag(): void;
  /** ปล่อย Brave ที่ลาก: บนสปิริต = รวมร่าง/ย้ายผู้รวมร่าง, 'field' = แยกร่าง */
  dropBrave(on: string | 'field'): void;
  /** ย้าย Core ที่ลาก/เลือกไว้ไปที่ปลายทาง (Main Step = จัดในภาพร่าง ยังไม่สูญสลาย) */
  moveCoresTo(to: CoreTarget): void;
  /** จัดคอร์หลายเม็ดทีเดียวเป็นภาพร่าง (เมนูปรับ Lv) */
  draftCores(moves: { coreId: string; to: CoreTarget }[]): void;
  /**
   * สถานะจริงของ engine ระหว่างจัด Core (null = ไม่ได้จัดอยู่)
   * ระหว่างจัด state คือภาพร่างที่แสดงบนกระดาน
   */
  truth: GameState | null;
  /** ยืนยันการจัด Core (ส่งการย้ายทั้งหมดไป engine ทีเดียว ตรวจสูญสลายตอนนี้) */
  confirmCores(): void;
  /** ยกเลิกการจัด Core */
  cancelCores(): void;
  clickFieldCard(cardId: string): void;
}

// ---------------------------------------------------------------- เล่นออนไลน์

export type Screen = 'home' | 'lobby' | 'decks' | 'mydeck' | 'builder' | 'game' | 'solo' | /** ทดลองเปิดซอง (dev + ?packs) */ 'packs';

function loadName(): string {
  try {
    return localStorage.getItem('bs-name') || i18n.t('นักดวล');
  } catch {
    return i18n.t('นักดวล');
  }
}

export interface OnlineState {
  code: string;
  me: PlayerId;
  /** Team Battle: ที่นั่งในทีม (1 = คนที่สอง · ไม่มี = 0) */
  seat?: Seat;
  uid: string;
  /** ชื่อ transport ที่ใช้ (Firebase / ทดสอบในเครื่อง) */
  via: string;
  /** waiting = รอคู่แข่ง, choosing = คนชนะการเสี่ยงกำลังเลือกเริ่มก่อน/หลัง, playing = เล่นอยู่ */
  status: 'waiting' | 'choosing' | 'playing';
  /** เข้าชมการดวล (ไม่ได้เป็นผู้เล่น: สั่งอะไรไม่ได้ เห็นมือคว่ำทั้งสองฝ่าย) */
  spectator?: boolean;
  /** ค่าตั้งต้นของรอบปัจจุบัน (null = ยังรอคู่แข่ง) */
  setup: RoomSetup | null;
  /** จำนวน action ของรอบนี้ที่ทำแล้ว */
  applied: number;
  opponentHere: boolean;
  /** ชื่อผู้เล่นในห้อง (Team Battle มี p1b / p2b) */
  names: Partial<Record<TableSeat, string>>;
  /** รูปโปรไฟล์ (รหัสการ์ด) ของแต่ละที่นั่ง · ไม่มี = ใช้หน้าปกเด็คของที่นั่งนั้น */
  avatars: Partial<Record<TableSeat, string>>;
  /** เลเวลผู้เล่นของแต่ละที่นั่ง (ห้องจากเครื่องเวอร์ชันเก่าไม่มี) */
  levels?: Partial<Record<TableSeat, number>>;
  /** ผู้ชมที่อยู่ในห้องเกมตอนนี้ (uid → ชื่อ) จาก rooms/<code>/watchers · ผู้ชมลบตัวเองเมื่อออก/หลุดการเชื่อมต่อ */
  watchers?: Record<string, string>;
  /** uid ของแต่ละที่นั่ง (ปุ่มเพิ่มเพื่อนในหน้าผลการดวล) */
  uids?: Partial<Record<TableSeat, string>>;
  /** นาฬิกาจับเวลา: เวลาที่ใช้ไปตาม action ในห้อง (มีเมื่อ setup.clock) · online/clock.ts */
  clock?: ClockTally;
  /** แรงก์บนเซิร์ฟเวอร์ใหม่: RP ก่อนเกมของแต่ละที่นั่ง (เหรียญในฉากเปิดเกม) */
  pts?: Partial<Record<TableSeat, number>>;
  /** เซิร์ฟเวอร์ตัดสินว่าเกมนี้ไม่นับผล (คู่แข่งหลุด/ออกก่อนได้เล่น) */
  voided?: boolean;
}

/** รูปโปรไฟล์ที่เลือกไว้ (เก็บโดย account.ts) · ยังไม่เลือก = undefined */
export const storedAvatar = (): string | undefined => {
  try {
    return localStorage.getItem('bs-avatar') || undefined;
  } catch {
    return undefined;
  }
};

/** ?online=local = ทดสอบ 2 แท็บในเครื่องเดียว (ไม่ใช้ Firebase) */
const useLocal = typeof location !== 'undefined' && new URLSearchParams(location.search).get('online') === 'local';
const transport: Transport = useLocal ? localTransport : firebaseTransport;
/** เล่นออนไลน์ได้หรือไม่ (ตั้งค่า Firebase แล้ว หรือใช้โหมดทดสอบในเครื่อง) */
/** ใช้ห้องบนเซิร์ฟเวอร์ของเราเอง (apps/server) แทน Firebase: ห้องดวล / Team Battle / ชม / แชต */
export const onCloudflare = !!SERVER_URL && !useLocal;
/** ส่วนที่ยังพึ่ง Firebase เท่านั้น (Casual / Ranked / เพื่อน) ใช้ได้ไหม */
export const firebaseOnline = !onCloudflare && (useLocal || firebaseConfigured);
export const onlineAvailable = onCloudflare || firebaseOnline;
export const onlineVia = onCloudflare ? 'Cloudflare' : transport.name;
/** transport ที่ใช้อยู่ (ระบบเพื่อน online/friends.ts ใช้ตัวเดียวกับห้อง) */
export const onlineTransport = (): Transport => transport;

/** รายการห้องที่เปิดให้เห็น (ใหม่สุดก่อน · ตัดห้องเก่าเกิน 6 ชั่วโมง) */
export async function listRooms(): Promise<LobbyEntry[]> {
  if (onCloudflare) return (await cfCall<{ rooms: LobbyEntry[] }>('GET', '/duels')).rooms;
  await transport.signIn(); // กฎฐานข้อมูลให้อ่านรายการห้องได้เฉพาะเครื่องที่ล็อกอินแล้ว
  const all = await transport.listRooms();
  const fresh = Date.now() - 6 * 3600_000;
  return all.filter((e) => e.createdAt > fresh).sort((a, b) => b.createdAt - a.createdAt);
}

/** ดูข้อมูลห้อง (ก่อนกดเข้าที่นั่ง) */
export function watchRoomInfo(code: string, cb: (info: RoomInfo | null) => void): () => void {
  let stop: (() => void) | null = null;
  let cancelled = false;
  void transport.signIn().then(
    () => {
      if (!cancelled) stop = transport.watchRoom(code, cb);
    },
    () => cb(null),
  );
  return () => {
    cancelled = true;
    stop?.();
  };
}

/** เลขกติกา (engine) เดียวกัน = เล่นออนไลน์ด้วยกันได้ (changelog.ts) */
export const compatibleVersion = (v: string | undefined) => !v || engineOf(v) === ENGINE_VERSION;

const SESSION = 'bs-online';
const randomCode = () => Array.from({ length: 5 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
const clearSession = () => sessionStorage.removeItem(SESSION);
const rememberMatch = (code: string) => {
  try {
    sessionStorage.setItem(SESSION, JSON.stringify({ code }));
  } catch {
    /* ที่เก็บปิดไว้: รีเฟรชแล้วกลับเข้าได้ทางหน้าหาคู่ */
  }
};

let unsubRoom: (() => void) | null = null;
let unsubActions: (() => void) | null = null;
let unsubWatchers: (() => void) | null = null;
/** วัดปิง / สถานะการเชื่อมต่อของห้องเกม (online/net.ts) */
let unsubNet: (() => void) | null = null;
/** ช่องถัดไปที่จะเขียน action ของเรา */
let nextIndex = 0;
/** action ที่มาก่อนลำดับ (รอจนลำดับต่อเนื่อง) */
const buffer = new Map<number, Action>();
/** action ลำดับก่อนหน้านี้มีอยู่แล้วตอนเข้าห้อง: เล่นซ้ำแบบเงียบ */
let silentBelow = 0;

function stopSync() {
  gameLink?.close();
  gameLink = null;
  cfInbox.reset();
  unsubRoom?.();
  unsubActions?.();
  unsubWatchers?.();
  unsubNet?.();
  unsubRoom = unsubActions = unsubWatchers = unsubNet = null;
  buffer.clear();
}

/** เลขกติกา (engine) เดียวกัน = engine เดินเหมือนกัน เล่นออนไลน์ด้วยกันได้ (ดูกติกาเลขเวอร์ชันใน changelog.ts) */
const sameMajor = (a: string, b: string) => engineOf(a) === engineOf(b);
const versionMismatchText = (other: string) =>
  `อีกฝ่ายใช้เวอร์ชัน ${showVersion(other)} แต่เครื่องนี้ใช้ ${showVersion(WIRE_VERSION)}: กติกาในเกมไม่ตรงกัน ให้ทั้งสองฝั่งอัปเดตเป็นเวอร์ชันล่าสุด (โหลดหน้าเว็บใหม่) ก่อนเล่นด้วยกัน`;

function enterRoom(code: string, me: PlayerId, uid: string, spectator = false, seat: Seat = 0) {
  stopSync();
  if (!spectator) sessionStorage.setItem(SESSION, JSON.stringify({ code, me, via: transport.name, ...(seat ? { seat } : {}) }));
  useGame.setState({
    online: { code, me, uid, via: transport.name, status: 'waiting', setup: null, applied: 0, opponentHere: me === 'p2', names: {}, avatars: {}, ...(spectator ? { spectator } : {}), ...(seat ? { seat } : {}) },
    error: null,
  });
  unsubRoom = transport.watchRoom(code, (info) => onRoom(code, info));
  // จำนวนผู้ชม: ทุกเครื่องในห้อง (ผู้เล่น/ผู้ชม) ฟังรายชื่อ · ผู้ชมเพิ่มชื่อตัวเอง และให้เซิร์ฟเวอร์ลบเองเมื่อหลุดการเชื่อมต่อ/ปิดแท็บ
  unsubWatchers = transport.watchPath(watcherPath(code), (v) => {
    const on = useGame.getState().online;
    if (on?.code === code) useGame.setState({ online: { ...on, watchers: (v as Record<string, string> | null) ?? {} } });
  });
  unsubNet = startNet(transport, code, spectator ? null : seatKey(me, seat));
  if (!spectator) touchRoom(code);
  if (spectator) {
    const path = watcherPath(code, uid);
    void transport
      .setPath(path, useGame.getState().playerName)
      .then(() => transport.removeOnDisconnect(path))
      .catch(() => {});
  }
}

/** รายชื่อผู้ชมของห้องเกม (uid = ผู้ชมคนนั้น) */
function watcherPath(code: string, uid?: string): string {
  return `rooms/${code}/watchers${uid ? `/${uid}` : ''}`;
}

// ---------------------------------------------------------------- เก็บกวาดห้องค้าง
// Realtime Database ไม่ลบข้อมูลหมดอายุเอง: ห้องที่เจ้าของปิดแท็บไป / ห้องเกมของโต๊ะที่เล่นจบแล้วจะค้างอยู่ตลอด
// ทุกห้องจดเวลาที่มีความเคลื่อนไหวล่าสุดที่ rooms/~index/<code> (ตอนเข้า + ทุก ROOM_TOUCH_MS ระหว่างอยู่ในห้อง)
// เปิดหน้ารายการห้องเมื่อไร = ลบห้องที่เงียบเกิน ROOM_STALE_MS (ทำไม่เกินชั่วโมงละครั้งต่อเครื่อง)
// อยู่ใต้ rooms (กฎเดิมให้เขียนได้) จึงไม่ต้องแก้ database.rules.json · อ่านแค่ดัชนี ไม่อ่านทั้ง rooms (ใหญ่ + กฎไม่ให้อ่าน)
const ROOM_INDEX = 'rooms/~index';
const ROOM_STALE_MS = 12 * 3600_000;
const ROOM_TOUCH_MS = 10 * 60_000;
const SWEEP_KEY = 'bs-room-sweep';
let roomTouchTimer: ReturnType<typeof setInterval> | null = null;
/** เวลาเซิร์ฟเวอร์ - เวลาเครื่องนี้: นาฬิกาเครื่องผู้เล่นคลาดเคลื่อนได้ (ตั้งวันผิด) → ดัชนีห้อง / การกวาดใช้เวลาเซิร์ฟเวอร์เสมอ */
let serverOffset: number | null = null;
async function serverNow(): Promise<number> {
  return Date.now() + ((await serverOffsetKnown()) ?? 0);
}

/** ส่วนต่างนาฬิกาเครื่องกับเซิร์ฟเวอร์ (null = ยังรู้ไม่ได้: ต่อไม่ติด) · จำเฉพาะค่าที่อ่านได้จริง */
async function serverOffsetKnown(): Promise<number | null> {
  if (serverOffset !== null) return serverOffset;
  if (!transport.serverTimeOffset) return (serverOffset = 0);
  try {
    return (serverOffset = await transport.serverTimeOffset());
  } catch {
    return null;
  }
}

/** จดว่าห้องนี้ยังมีคนอยู่ (และเริ่มจดซ้ำเป็นระยะระหว่างที่เครื่องนี้อยู่ในห้อง) */
function touchRoom(code: string) {
  void serverNow().then((now) => transport.setPath(`${ROOM_INDEX}/${code}`, now)).catch(() => {});
  if (roomTouchTimer) return;
  roomTouchTimer = setInterval(() => {
    const st = useGame.getState();
    void serverNow()
      .then((now) => {
        if (st.duel) void transport.setPath(`${ROOM_INDEX}/${st.duel.code}`, now).catch(() => {});
        if (st.online && !st.online.spectator) void transport.setPath(`${ROOM_INDEX}/${st.online.code}`, now).catch(() => {});
      })
      .catch(() => {});
  }, ROOM_TOUCH_MS);
}

/** ลบห้องหนึ่งทั้งหมด (ข้อมูลห้อง แชท รายการห้อง ดัชนี) */
async function removeRoom(code: string) {
  await transport.removePath(`rooms/${code}`).catch(() => {});
  await transport.removePath(chatPath(code)).catch(() => {});
  await transport.unpublishRoom(code).catch(() => {});
  await transport.removePath(`${ROOM_INDEX}/${code}`).catch(() => {});
}

/** ลบห้องที่เงียบเกิน ROOM_STALE_MS · คืนจำนวนห้องที่ลบ (force = ไม่สนว่าเพิ่งกวาดไป) */
export async function sweepRooms(force = false): Promise<number> {
  try {
    if (!force && Date.now() - Number(localStorage.getItem(SWEEP_KEY) ?? 0) < 3600_000) return 0;
    localStorage.setItem(SWEEP_KEY, String(Date.now()));
  } catch {
    /* โหมดส่วนตัว: กวาดได้ทุกครั้ง */
  }
  try {
    await transport.signIn();
    // ไม่รู้เวลาเซิร์ฟเวอร์ = ไม่กวาด (นาฬิกาเครื่องที่เพี้ยนจะลบห้องที่ยังเล่นกันอยู่)
    const offset = await serverOffsetKnown();
    if (offset === null) return 0;
    const index = ((await transport.readPath(ROOM_INDEX)) ?? {}) as Record<string, unknown>;
    const now = Date.now() + offset;
    const cut = now - ROOM_STALE_MS;
    const stale = Object.entries(index)
      .filter(([, t]) => typeof t !== 'number' || t < cut)
      .map(([code]) => code);
    let removed = 0;
    for (const code of stale) {
      // ยังมีคนต่ออยู่ (สมาชิกห้องดวล / ปิงของห้องเกม ลบเองเมื่อหลุด) = ไม่ลบ แค่จดเวลาใหม่
      const [members, pings] = await Promise.all([transport.readPath(`rooms/${code}/members`), transport.readPath(`rooms/${code}/pings`)]);
      if ((members && Object.keys(members as object).length > 0) || (pings && Object.keys(pings as object).length > 0)) {
        await transport.setPath(`${ROOM_INDEX}/${code}`, now).catch(() => {});
        continue;
      }
      await removeRoom(code);
      removed++;
    }
    return removed;
  } catch {
    return 0;
  }
}

/** ที่นั่ง (uid) ของห้องเกมล่าสุด: ฉากเปิดเกมใช้แสดง Player ID */
let lastSeats: Partial<Record<TableSeat, string>> = {};

function onRoom(code: string, info: RoomInfo | null) {
  const on = useGame.getState().online;
  if (!on || on.code !== code) return;
  if (!info) {
    stopSync();
    clearSession();
    // ผู้ชม: ผู้เล่นออกครบแล้ว ห้องเกมถูกลบ = กลับหน้า DUEL (ไม่ค้างอยู่บนกระดานเปล่า)
    useGame.setState({ online: null, error: on.spectator ? i18n.t('การดวลนี้จบแล้ว') : 'ห้องนี้ถูกปิดแล้ว', ...(on.spectator ? { screen: 'lobby' as const, fx: [] } : {}) });
    return;
  }
  const team = !!info.setup.partnerDecks;
  // Team Battle: ทุกที่นั่งของเกมต้องอยู่ครบ (1VS2 = 3 ที่นั่ง)
  const opponentHere = team ? gameSeats(info.setup).every((k) => !!info.seats[k]) : !!info.seats[opponentOf(on.me)];
  // คนอื่นในห้องใช้เวอร์ชันที่ engine ไม่ตรงกับเรา: เตือน (เครื่องเวอร์ชันเก่ามากจะไม่มีข้อมูลนี้ = ตรวจไม่ได้)
  const others = (team ? gameSeats(info.setup) : PLAYERS).filter((k) => k !== seatKey(on.me, on.seat));
  const oppVersion = others.map((k) => info.versions?.[k]).find((v) => v && !sameMajor(v, WIRE_VERSION));
  if (oppVersion && useGame.getState().error !== versionMismatchText(oppVersion)) {
    useGame.setState({ error: versionMismatchText(oppVersion) });
  }
  const ready = !!info.setup.decks.p2 && !!info.seats.p2 && (!team || gameSeats(info.setup).every((k) => !!info.seats[k]));
  const names = info.names ?? {};
  const avatars = info.avatars ?? {};
  const levels = info.levels ?? {};
  const uids = info.seats;
  lastSeats = info.seats;
  if (ready && (on.status === 'waiting' || on.setup?.round !== info.setup.round)) {
    useGame.setState({ online: { ...on, names, avatars, levels, uids } });
    void startRound(code, info.setup, opponentHere);
  } else if (on.status === 'choosing' && info.setup.first && on.setup?.round === info.setup.round) {
    // คนชนะการเสี่ยงเลือกแล้ว: สร้างเกมด้วยผู้เริ่มก่อนที่เลือก แล้วเริ่มรับ action
    useGame.setState({ online: { ...on, opponentHere, names, avatars, levels, uids } });
    beginPlay(code, info.setup, opponentHere, 0);
  } else {
    // ยังรอคู่แข่ง: เก็บ setup ของห้องไว้ (หน้า Lobby แสดงเด็คที่เลือกจริงจากห้อง)
    useGame.setState({ online: { ...on, opponentHere, names, avatars, levels, uids, ...(on.status === 'waiting' ? { setup: info.setup } : {}) } });
  }
}

async function startRound(code: string, setup: RoomSetup, opponentHere: boolean) {
  unsubActions?.();
  unsubActions = null;
  buffer.clear();
  const decks = { p1: setup.decks.p1, p2: setup.decks.p2 ?? setup.decks.p1 } as DeckChoice;
  // Starter Deck หรือเด็คที่จัดเอง (รหัส "c:..." มีรายการการ์ดในตัว) ที่ถอดได้และถูกกติกา
  const known = (id: DeckId) => !!DECKS[id] || (id.startsWith('c:') && deckInfo(id).custom && validateDeck(deckInfo(id).entries, db).valid);
  if (!known(decks.p1) || !known(decks.p2)) {
    useGame.setState({ error: 'เด็คในห้องนี้ไม่มีในเกมเวอร์ชันนี้' });
    return;
  }
  const existing = await transport.countActions(code, setup.round);
  const st = useGame.getState();
  if (!st.online || st.online.code !== code) return;
  // เกมแรงก์: กดรับเกม (ranked/ranked.ts · ไม่รับ = นับผลแบบอีกฝ่ายเงียบไม่ได้)
  if (setup.ranked && setup.round === 1 && !st.online.spectator) void acceptMatch(transport, setup.ranked, st.online.uid);
  const me = st.online.me;
  const opp = opponentOf(me);
  const winner = coinWinner(setup.seed);
  const names = st.online.names;
  const avatars = st.online.avatars;
  // Team Battle: ฉากเปิดเกมแสดงชื่อทั้งทีม (คนที่นั่งเครื่องนี้ก่อน)
  const mine = seatKey(me, st.online.seat);
  const mate = seatKey(me, st.online.seat ? 0 : 1);
  /** คนที่สองของทีม (Team Battle) สำหรับฉากเปิดเกม */
  const mateOf = (k: TableSeat, fallback: string): Pick<IntroSide, 'mate'> =>
    setup.partnerDecks?.[keySide(k)]
      ? { mate: { name: names[k] ?? fallback, ...(avatars[k] ? { avatar: avatars[k] } : {}), ...(st.online!.levels?.[k] ? { level: st.online!.levels[k] } : {}), ...(lastSeats[k] ? { uid: lastSeats[k] } : {}) } }
      : {};
  // ฉากเปิดเกม: จอของคนชนะการเสี่ยงออกหัว จอของอีกฝั่งออกก้อย
  const intro: Fx[] =
    st.animations && existing === 0
      ? matchIntro(
          winner === me,
          { name: names[mine] ?? st.playerName, deck: decks[me], avatar: avatars[mine] ?? storedAvatar(), uid: lastSeats[mine] ?? st.online.uid, level: st.online.levels?.[mine] ?? myLevel(), ...mateOf(mate, 'เพื่อนร่วมทีม') },
          { name: names[opp] ?? 'คู่แข่ง', deck: decks[opp], avatar: avatars[opp], uid: lastSeats[opp], ...(st.online.levels?.[opp] ? { level: st.online.levels[opp] } : {}), ...mateOf(seatKey(opp, 1), 'คู่แข่งคนที่ 2') },
        )
      : [];
  const nav = st.screen === 'lobby' ? {} : { screen: 'game' as const };
  if (setup.first) {
    // เลือกผู้เริ่มก่อนไปแล้ว (เช่น กลับเข้าห้องหลังรีเฟรช)
    useGame.setState({ fx: intro, pregame: { winner, chosen: setup.first }, ...nav });
    beginPlay(code, setup, opponentHere, existing);
    return;
  }
  // ยังไม่ได้เลือก: แสดงกระดานชั่วคราว (ผู้ชนะการเสี่ยงเริ่มก่อน) ระหว่างรอคนชนะเลือก
  useGame.setState({
    ...resetUi,
    state: asMySeat(startGame(setup.seed, decks, winner, setup.partnerDecks ?? null, setup.date)),
    truth: null,
    seed: setup.seed,
    decks,
    history: [],
    error: null,
    pinned: null,
    fx: intro,
    pregame: { winner, chosen: null },
    online: { ...st.online, status: 'choosing', setup, applied: 0, opponentHere, clock: setup.clock ? newTally() : undefined },
    ...nav,
  });
}

/** สร้างเกมของรอบนี้ด้วยผู้เริ่มก่อนที่เลือกแล้ว แล้วเริ่มรับ action (existing = action ที่มีอยู่แล้ว เล่นซ้ำแบบเงียบ) */
function beginPlay(code: string, setup: RoomSetup, opponentHere: boolean, existing: number) {
  unsubActions?.();
  replayLog = { code, round: setup.round, actions: [] };
  buffer.clear();
  const st = useGame.getState();
  if (!st.online || !setup.first) return;
  const decks = { p1: setup.decks.p1, p2: setup.decks.p2 ?? setup.decks.p1 } as DeckChoice;
  silentBelow = existing;
  nextIndex = existing;
  clearPending();
  resetPending();
  useGame.setState({
    ...resetUi,
    state: asMySeat(startGame(setup.seed, decks, setup.first, setup.partnerDecks ?? null, setup.date)),
    truth: null,
    seed: setup.seed,
    decks,
    history: [],
    error: null,
    pinned: null,
    pregame: { winner: st.pregame?.winner ?? coinWinner(setup.seed), chosen: setup.first },
    online: { ...st.online, status: 'playing', setup, applied: 0, opponentHere, clock: setup.clock ? newTally() : undefined },
  });
  unsubActions = transport.watchActions(code, setup.round, (index, action) => receive(code, setup.round, index, action));
}

function receive(code: string, round: number, index: number, action: Action) {
  markEchoed(index);
  buffer.set(index, action);
  const draft: { coreId: string; to: CoreTarget }[] = [];
  try {
    applyBuffered(code, round, draft);
  } finally {
    if (draft.length) restoreDraft(draft);
  }
}

/** จัด Core ในภาพร่างเดิมกลับหลังทำ action ที่มาจากห้อง (ข้ามตัวที่ย้ายไม่ได้แล้ว / อยู่ที่ปลายทางแล้ว) */
function restoreDraft(moves: { coreId: string; to: CoreTarget }[]) {
  const { state, truth } = useGame.getState();
  if (truth) return;
  let view = state;
  for (const m of moves) {
    if (!canMoveCore(view, m.coreId) || alreadyAt(view, m.coreId, m.to)) continue;
    if ('cardId' in m.to && !view.players[view.turnPlayer].field.includes(m.to.cardId)) continue;
    view = draftMove(view, [m.coreId], m.to);
  }
  if (netMoves(state, view).length > 0) useGame.setState({ state: view, truth: state });
}

/** สถานะย่อของเกมสำหรับหน้า "ชมการดวล": เครื่อง p1 ของเกมในห้องดวลเขียนเมื่อเทิร์นเปลี่ยน / จบเกม */
let liveSent = '';
function publishLive(on: OnlineState) {
  const st = useGame.getState();
  if (on.spectator || on.me !== 'p1' || on.seat || !on.setup || !st.duel?.room?.meta.watch) return;
  const s = st.truth ?? st.state;
  const live: LiveInfo = { round: on.setup.round, turn: s.turn, ...(s.winner ? { over: true as const } : {}) };
  const key = `${on.code}:${live.round}:${live.turn}:${!!live.over}`;
  if (key === liveSent) return;
  liveSent = key;
  void transport.setPath(`rooms/${on.code}/live`, live).catch(() => {});
}

function applyBuffered(code: string, round: number, draft: { coreId: string; to: CoreTarget }[]) {
  for (;;) {
    const st = useGame.getState();
    const on = st.online;
    if (!on || on.code !== code || on.setup?.round !== round) return;
    const a = buffer.get(on.applied);
    if (!a) return void publishLive(on);
    buffer.delete(on.applied);
    // action ที่มาถึงทับภาพร่างการจัด Core ของเรา: ใช้สถานะจริงแล้วทำตามลำดับในห้อง
    // แล้วจัดภาพร่างเดิมกลับให้ (2VS2: เพื่อนกดยืนยันการจัดของเขา ภาพร่างของเราต้องไม่หาย)
    // action ของเราเอง = ส่งภาพร่างไปพร้อมกันแล้ว (dispatch รวม moveCores ไว้) → ไม่ต้องจัดกลับ
    const own = !on.spectator && a.player === on.me && (a.seat ?? 0) === (on.seat ?? 0);
    if (own) draft.length = 0;
    if (st.truth) {
      if (!own) draft.push(...netMoves(st.truth, st.state));
      useGame.setState({ state: st.truth, truth: null });
    }
    const pre = useGame.getState().state;
    const before = { turn: pre.turn, turnPlayer: pre.turnPlayer };
    st.applyLocal(a, { silent: on.applied < silentBelow, remote: true });
    // Replay: จด action ตามลำดับในห้อง (กลับเข้าห้องใหม่ก็ทำซ้ำตั้งแต่ 0)
    if (replayLog?.code === code && replayLog.round === round && replayLog.actions.length === on.applied) replayLog.actions.push(a);
    const after = useGame.getState().online!;
    // นาฬิกาจับเวลา: ทุกเครื่องรวมเวลาจาก action ชุดเดียวกัน (_t ที่ผู้ส่งแนบมา) = ค่าเดียวกัน
    const post = useGame.getState();
    const clock = on.setup.clock ? tallyClock(after.clock ?? newTally(), on.setup.clock, a, before, (post.truth ?? post.state).turn) : after.clock;
    useGame.setState({ online: { ...after, applied: on.applied + 1, ...(clock ? { clock } : {}) } });
    nextIndex = Math.max(nextIndex, on.applied + 1);
  }
}

async function sendActions(list: Action[]) {
  const on = useGame.getState().online;
  if (!on?.setup) return;
  if (onCloudflare) return cfAct(list);
  // นาฬิกาจับเวลา: เวลาที่ใช้คิดตั้งแต่ส่งครั้งก่อน แนบไปกับ action แรก (online/clock.ts)
  if (on.setup.clock && list.length > 0) list = [Object.assign({}, list[0]!, { _t: takeSpent() }) as Action, ...list.slice(1)];
  for (const a of list) {
    const index = nextIndex++;
    markSent(index);
    try {
      const ok = await transport.pushAction(on.code, on.setup.round, index, a);
      if (!ok) {
        clearPending();
        useGame.setState({ error: 'ส่ง action ไม่สำเร็จ: มี action อื่นมาก่อน ลองใหม่อีกครั้ง' });
        nextIndex = useGame.getState().online?.applied ?? nextIndex;
        return;
      }
    } catch (e) {
      clearPending();
      useGame.setState({ error: `ส่ง action ไม่สำเร็จ: ${(e as Error).message}` });
      return;
    }
  }
}


// ---------------------------------------------------------------- ห้องดวล (Duel Room: หลายคน หลายโต๊ะ)

/** ห้องดวลที่เครื่องนี้อยู่ */
export interface DuelState {
  code: string;
  uid: string;
  room: DuelRoom | null;
}

const DUEL_SESSION = 'bs-duel-room';
const roomPath = (code: string) => `rooms/${code}`;
let unsubDuel: (() => void) | null = null;
/** เกมที่เครื่องนี้ออกมาแล้ว (ไม่ดึงกลับเข้าไปเองอีก) */
const leftGames = new Set<string>();
/** กำลังสร้างเกมของโต๊ะ (กันสร้างซ้ำ) */
let startingTable = false;

export { CHAT_MAX, DUEL_MAX, gameSeatOf, seatOf, seatUid, tableIds, tablePlayers, tableSeats, type ChatMsg };

function stopDuel() {
  duelLink?.close();
  duelLink = null;
  unsubDuel?.();
  unsubDuel = null;
}

function watchDuel(code: string, uid: string) {
  stopDuel();
  touchRoom(code);
  try {
    sessionStorage.setItem(DUEL_SESSION, code);
  } catch {
    /* */
  }
  useGame.setState({ duel: { code, uid, room: null }, error: null });
  unsubDuel = transport.watchPath(roomPath(code), (v) => onDuel(code, uid, v as DuelRoom | null));
}

function onDuel(code: string, uid: string, room: DuelRoom | null) {
  const st = useGame.getState();
  if (st.duel?.code !== code) return;
  if (!room || room.kind !== 'duel') {
    stopDuel();
    sessionStorage.removeItem(DUEL_SESSION);
    useGame.setState({ duel: null, error: 'ห้องนี้ถูกปิดแล้ว' });
    return;
  }
  // หลุดแล้วกลับมา (เน็ตหลุดชั่วคราว): ใส่ชื่อกลับเข้าห้อง
  if (!room.members?.[uid]) {
    const n = Object.keys(room.members ?? {}).length;
    if (n < room.meta.max) {
      void transport.setPath(`${roomPath(code)}/members/${uid}`, myMember(lastLobbyDeck)).then(() => transport.removeOnDisconnect(`${roomPath(code)}/members/${uid}`)).catch(() => {});
      // เจ้าของห้องต่อกลับมา: รายการห้องถูกลบตอนหลุด → ลงใหม่
      relistRoom(code, room, uid);
    }
  }
  useGame.setState({ duel: { code, uid, room } });
  const mine = seatOf(room, uid);
  if (!mine) return;
  const tb = room.tables?.[mine.t] ?? {};
  // ทุกที่นั่งนั่งครบและพร้อม: ที่นั่ง p1 เป็นคนสร้างเกม
  const players = tablePlayers(room, mine.t);
  const allReady = !!players && players.every((k) => !!tb.ready?.[k]);
  if (!tb.game && gameSeatOf(room, mine.t, mine.seat) === 'p1' && allReady && !startingTable) {
    void startTable(code, room, mine.t, uid);
  }
  // โต๊ะของเราเริ่มเกมแล้ว: เข้ากระดาน (Team Battle: ฝั่ง + ที่นั่งในทีม)
  if (tb.game && !leftGames.has(tb.game) && st.online?.code !== tb.game) {
    const g = gameSeatOf(room, mine.t, mine.seat);
    enterRoom(tb.game, keySide(g), uid, false, keySeat(g));
  }
}

/** ข้อมูลของแต่ละที่นั่งสำหรับห้องเกม (ไม่ใส่ค่าว่าง: Firebase ไม่รับ undefined) */
function seatData<T>(members: Partial<Record<TableSeat, DuelMember>>, pick: (m: DuelMember) => T | undefined): Partial<Record<TableSeat, T>> {
  const out: Partial<Record<TableSeat, T>> = {};
  for (const [k, m] of Object.entries(members) as [TableSeat, DuelMember][]) {
    const v = pick(m);
    if (v !== undefined && v !== null && v !== '' && v !== 0) out[k] = v;
  }
  return out;
}

async function startTable(code: string, room: DuelRoom, t: string, uid: string) {
  startingTable = true;
  try {
    const keys = tablePlayers(room, t) ?? [];
    const seats: Partial<Record<TableSeat, string>> = {};
    const members: Partial<Record<TableSeat, DuelMember>> = {};
    for (const k of keys) {
      const g = gameSeatOf(room, t, k);
      seats[g] = seatUid(room, t, k)!;
      members[g] = room.members![seats[g]!]!;
    }
    const game = `${code}-${randomCode()}`;
    const setup: RoomSetup = {
      round: 1,
      seed: randomSeed(),
      date: todayMMDD(),
      decks: { p1: members.p1!.deck, p2: members.p2!.deck },
      // Team Battle: เด็คของคนที่สองของแต่ละทีม
      // 1VS2: ฝั่งที่ไม่มีคนที่สอง = เล่นคนเดียว (ไม่มีเด็คคนที่สองของฝั่งนั้น)
      ...(room.meta.team ? { partnerDecks: { ...(members.p1b ? { p1: members.p1b.deck } : {}), ...(members.p2b ? { p2: members.p2b.deck } : {}) } } : {}),
      // นาฬิกาจับเวลา (Team Battle ยังไม่ใช้)
      ...(room.meta.clock && !room.meta.team ? { clock: clockConfig(room.meta.clock)! } : {}),
    };
    const avatars = seatData(members, (m) => m.avatar);
    const levels = seatData(members, (m) => m.level);
    await transport.createRoom(game, {
      seats,
      setup,
      names: seatData(members, (m) => m.name),
      versions: seatData(members, (m) => m.version),
      ...(Object.keys(avatars).length ? { avatars } : {}),
      ...(Object.keys(levels).length ? { levels } : {}),
    });
    const res = await transport.transactPath(`${roomPath(code)}/tables/${t}`, (cur: DuelTable | null) => {
      if (!cur) return cur;
      if (cur.game || keys.some((k) => !cur.ready?.[k] || cur.seats?.[k] !== seats[gameSeatOf(room, t, k)])) return undefined;
      return { ...cur, game };
    });
    if (!res.committed || (res.value as DuelTable | null)?.game !== game) void transport.removePath(roomPath(game)).catch(() => {});
  } catch (e) {
    useGame.setState({ error: `เริ่มเกมไม่สำเร็จ: ${(e as Error).message}` });
  } finally {
    startingTable = false;
  }
}

// ---------------------------------------------------------------- ห้องบนเซิร์ฟเวอร์ของเรา (apps/server)
// เซิร์ฟเวอร์เป็นเจ้าของเกม: ส่ง action ไป แล้วแสดง state ที่ส่งกลับมา (ไม่มีมือ/เด็คของคนอื่นอยู่ในเครื่องนี้)

let gameLink: Link<ClientMsg> | null = null;
let duelLink: Link<DuelClientMsg> | null = null;
/** ฝั่งที่เคยทำ action แล้วในรอบนี้ */
let actedSides = new Set<PlayerId>();
let choiceNo = 0;
let actId = 0;
/** รอบที่เล่นฉากเปิดเกมไปแล้ว */
let introShown = '';
let chatLog: ChatMsg[] = [];
const chatListeners = new Set<(m: ChatMsg[]) => void>();

/** เหตุผลที่เซิร์ฟเวอร์ตอบว่าทำไม่ได้ */
function cfReason(code: string): string {
  const msg: Record<string, string> = {
    OFFLINE: i18n.t('ต่อเซิร์ฟเวอร์ไม่ได้: เช็กอินเทอร์เน็ตแล้วลองใหม่'),
    SIGNED_OUT: i18n.t('หมดเวลาเข้าสู่ระบบ: เข้าสู่ระบบใหม่อีกครั้ง'),
    NO_ROOM: i18n.t('ไม่พบห้องนี้'),
    FULL: i18n.t('ห้องนี้เต็มแล้ว'),
    NOT_ALLOWED: i18n.t('ห้องนี้ไม่เปิดให้คนนอกเข้าชม'),
    WATCH_FULL: i18n.t('ผู้ชมเต็มแล้ว ({n} คน)', { n: MAX_WATCHERS }),
    SEAT_TAKEN: i18n.t('นั่งที่นี่ไม่ได้ (มีคนนั่งแล้ว)'),
    NOT_OWNED: i18n.t('เด็คนี้มีการ์ดที่คุณยังไม่มี · สร้างการ์ดที่ขาดด้วย Spirit Dust หรือเปลี่ยนเด็คก่อน'),
    BAD_DECK: i18n.t('เด็คนี้ผิดกติกาของห้อง (Banlist) ใช้ดวลในห้องนี้ไม่ได้ · เปลี่ยนเด็คก่อน'),
    DECK_LOCKED: i18n.t('กดพร้อมแล้วเปลี่ยนเด็คไม่ได้ · ยกเลิกพร้อมก่อน'),
    TOO_FAST: i18n.t('ส่งข้อความถี่เกินไป รอสักครู่'),
    REPLACED: i18n.t('บัญชีนี้เปิดเกมจากแท็บหรือเครื่องอื่นแล้ว'),
    NOT_MEMBER: i18n.t('คุณออกจากห้องนี้แล้ว'),
  };
  return msg[code] ?? i18n.t('เกิดข้อผิดพลาด ลองใหม่อีกครั้ง');
}
async function cfCall<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  try {
    return await serverCall<T>(method, path, body);
  } catch (e) {
    throw new Error(cfReason(e instanceof ServerError ? e.code : ''));
  }
}
/** เลขกติกาของเซิร์ฟเวอร์ไม่ตรงกับหน้าเว็บที่เปิดค้างไว้: ออกจากห้องแล้วบอกให้อัปเดต */
function cfOutdated(engine: number): boolean {
  if (engine === ENGINE_VERSION) return false;
  stopSync();
  stopDuel();
  sessionStorage.removeItem(DUEL_SESSION);
  const playing = !!useGame.getState().online;
  useGame.setState({ online: null, duel: null, error: i18n.t('เกมมีเวอร์ชันใหม่แล้ว · รีเฟรชหน้านี้เพื่ออัปเดตก่อนดวลออนไลน์'), ...(playing ? { screen: 'home' as const, fx: [] } : {}) });
  return true;
}

// ---- ห้องดวล

async function cfDuelEnter(path: string, body: object, deck: DeckId, failed: string): Promise<boolean> {
  lastLobbyDeck = deck;
  try {
    const { code, uid } = await cfCall<{ code: string; uid: string }>('POST', path, { ...body, deck: deckToken(deck), level: myLevel() });
    cfWatchDuel(code, uid);
    return true;
  } catch (e) {
    useGame.setState({ error: i18n.t(failed, { error: (e as Error).message }) });
    return false;
  }
}
function cfDuelSend(m: DuelClientMsg) {
  if (!duelLink?.send(m, m.t === 'deck')) useGame.setState({ error: cfReason('OFFLINE') });
}
function cfWatchDuel(code: string, uid: string) {
  stopDuel();
  try {
    sessionStorage.setItem(DUEL_SESSION, code);
  } catch {
    /* */
  }
  setChat([]);
  useGame.setState({ duel: { code, uid, room: null }, error: null });
  const here = () => useGame.getState().duel?.code === code;
  duelLink = openLink<DuelServerMsg, DuelClientMsg>(`/duels/${code}`, '', {
    onMessage: (m) => {
      if (!here()) return;
      if (m.t === 'chat') setChat(m.all ? m.list : [...chatLog, ...m.list].slice(-100));
      else if (m.t === 'err') useGame.setState({ error: cfReason(m.code) });
      else if (m.t === 'closed') cfDuelGone(i18n.t('ห้องนี้ถูกปิดแล้ว'));
      else if (!cfOutdated(m.engine)) cfDuelRoom(code, uid, m.room);
    },
    onEnd: (reason) => {
      if (!here()) return;
      // หลุดนานจนถูกเอาออกจากห้อง: เข้าใหม่ให้เอง
      if (reason === 'NOT_MEMBER') void duelJoin(code, lastLobbyDeck).then((ok) => !ok && cfDuelGone());
      else cfDuelGone(reason === 'NO_ROOM' ? i18n.t('ห้องนี้ถูกปิดแล้ว') : cfReason(reason));
    },
  });
}
function cfDuelGone(error?: string) {
  stopDuel();
  sessionStorage.removeItem(DUEL_SESSION);
  useGame.setState({ duel: null, ...(error ? { error } : {}) });
}
function cfDuelRoom(code: string, uid: string, room: DuelRoom) {
  useGame.setState({ duel: { code, uid, room } });
  const mine = seatOf(room, uid);
  const game = mine && room.tables?.[mine.t]?.game;
  if (game && !leftGames.has(game) && useGame.getState().online?.code !== game) cfEnter(game, uid, false);
}
function setChat(list: ChatMsg[]) {
  chatLog = list;
  chatListeners.forEach((f) => f(list));
}

// ---- ห้องเกม

function cfEnter(code: string, uid: string, spectator: boolean) {
  stopSync();
  actedSides = new Set();
  // รีเฟรชหน้า = กลับเข้าเกม Casual / Ranked เดิม (resumeSession)
  if (code.startsWith(CASUAL_PREFIX)) rememberMatch(code);
  useGame.setState({
    online: { code, me: 'p1', uid, via: onlineVia, status: 'waiting', setup: null, applied: 0, opponentHere: true, names: {}, avatars: {}, ...(spectator ? { spectator } : {}) },
    error: null,
  });
  const here = () => useGame.getState().online?.code === code;
  // "ยังอยู่หน้าจอ": ส่งเฉพาะตอนเกมรอเรา และไม่ถี่ (ทุกข้อความปลุกห้องบนเซิร์ฟเวอร์ = ค่าใช้จ่าย)
  let touched = false;
  let sentAt = 0;
  const offInput = startLinkNet(() => (touched = true));
  const beat = setInterval(() => {
    const g = useGame.getState();
    const on = g.online;
    if (!on || on.spectator || on.status !== 'playing' || Date.now() - sentAt < 20_000) return;
    const s = g.truth ?? g.state;
    if (s.winner || (!touched && !isFxBlocking(g.fx)) || !cfMyTurn(s, on)) return;
    const ms = useNet.getState().rtt;
    if (gameLink?.send({ t: 'active', ...(ms === null ? {} : { ms }) })) [touched, sentAt] = [false, Date.now()];
  }, 2000);
  unsubNet = () => (clearInterval(beat), offInput());
  gameLink = openLink<ServerMsg, ClientMsg>(`/rooms/${code}`, `?pf=${detectPlatform()}`, {
    onMessage: (m) => here() && cfInbox.push(m),
    onState: (connected) => useNet.setState(connected ? { connected } : { connected, pendingSince: null }),
    onPing: (p) => useNet.setState(p.pending !== null ? { probeSince: p.pending } : { rtt: p.ms, probeSince: null }),
    onEnd: (reason) => {
      if (!here()) return;
      stopSync();
      leftGames.add(code);
      clearSession();
      const back = useGame.getState().duel || spectator || code.startsWith(CASUAL_PREFIX) ? ('lobby' as const) : ('home' as const);
      const text = reason === 'NO_ROOM' ? i18n.t('การดวลนี้จบแล้ว') : cfReason(reason);
      useGame.setState({ online: null, screen: back, fx: [], error: text });
    },
  });
}
/** เกมกำลังรอเครื่องนี้กดอยู่ (Team Battle: คนใดคนหนึ่งในทีม = นับด้วย) */
const cfMyTurn = (s: GameState, on: OnlineState) => actorOf(s) === on.me;

/** ชื่อ/รูป/การเชื่อมต่อของแต่ละที่นั่ง */
function cfSeats(on: OnlineState, seats: Partial<Record<TableSeat, SeatInfo>>): OnlineState {
  const list = Object.entries(seats) as [TableSeat, SeatInfo][];
  const pick = <T,>(f: (s: SeatInfo) => T | undefined) => Object.fromEntries(list.flatMap(([k, s]) => (f(s) === undefined ? [] : [[k, f(s)]]))) as Partial<Record<TableSeat, T>>;
  const mine = on.spectator ? null : seatKey(on.me, on.seat);
  const prev = useNet.getState().peers;
  const peers: Partial<Record<TableSeat, PeerPing>> = {};
  for (const [k, s] of list) {
    if (k === mine) continue;
    const pf = asPlatform(s.pf) ?? prev[k]?.pf;
    peers[k] = { ms: s.online ? (prev[k]?.ms ?? null) : null, seenAt: Infinity, ...(s.online ? {} : { gone: true }), ...(prev[k]?.activeAt ? { activeAt: prev[k].activeAt } : {}), ...(pf ? { pf } : {}) };
  }
  useNet.setState({ peers, colo: pick((s) => s.colo) });
  lastSeats = pick((s) => s.uid);
  return { ...on, names: pick((s) => s.name), avatars: pick((s) => s.avatar), levels: pick((s) => s.level), pts: pick((s) => s.pts), uids: lastSeats };
}

/** ข้อความจากห้องเกม: รอภาพการ์ดที่เพิ่งเปิดก่อนเล่นแอนิเมชัน (ลำดับเดิมเสมอ) */
const cfInbox = inOrder<ServerMsg>((m) => (m.t === 'upd' && useGame.getState().online ? waitFaces(newFaces(useGame.getState().state, m.state)) : null), cfGame);

function cfGame(m: ServerMsg) {
  const on = useGame.getState().online;
  if (!on) return;
  if (m.t === 'snap') return cfSnap(m);
  if (m.t === 'upd') return cfUpdate(m);
  if (m.t === 'seats') return useGame.setState({ online: cfSeats(on, m.seats) });
  if (m.t === 'watchers') return useGame.setState({ online: { ...on, watchers: Object.fromEntries(m.names.map((n, i) => [`${i}`, n])) } });
  if (m.t === 'status') return useGame.setState({ online: { ...on, ...(m.status === 'void' ? { voided: true } : {}) } });
  if (m.t === 'alive') {
    const { peers } = useNet.getState();
    const p = peers[m.seat];
    if (p) useNet.setState({ peers: { ...peers, [m.seat]: { ...p, activeAt: Date.now(), ms: m.ms ?? p.ms } } });
    return;
  }
  if (m.t === 'ok') return markEchoed(m.id);
  if (m.t === 'ranked') return cfRanked(on, m.rank);
  if (m.t === 'coins') return gotCoins(on.code, m.got, m.coins);
  if (m.id !== undefined) markEchoed(m.id);
  // STALE = กดซ้ำ/กดช้ากว่าที่เกมเดินไปแล้ว: ไม่ใช่ความผิดของผู้เล่น
  if (m.code === 'STALE') return;
  sfx('error');
  useGame.setState({ error: m.message });
}

/** ผลแรงก์ของเกมนี้: rank = เซิร์ฟเวอร์นับแล้ว · ไม่มี = จบเกมแล้วกำลังบันทึก */
function cfRanked(on: OnlineState, rank?: RankChange) {
  const winner = useGame.getState().state.winner;
  if (rank) return useRanked.setState((s) => ({ me: s.me && { ...s.me, ...rank.after }, outcome: { match: on.code, status: 'done', won: rank.after.w > rank.before.w, before: rank.before, after: rank.after } }));
  const { outcome } = useRanked.getState();
  if (outcome?.match !== on.code) useRanked.setState({ outcome: { match: on.code, status: 'waiting', won: winner === on.me } });
}

/** สถานะทั้งหมด: ตอนเข้าห้อง / ต่อกลับมา / เริ่มรอบใหม่ / เลือกผู้เริ่มก่อนแล้ว */
function cfSnap(m: Extract<ServerMsg, { t: 'snap' }>) {
  if (cfOutdated(m.engine)) return;
  const g = useGame.getState();
  const me = m.you ? keySide(m.you) : 'p1';
  const seat = m.you ? keySeat(m.you) : 0;
  const on = cfSeats({ ...g.online!, me, ...(seat ? { seat } : {}) }, m.seats);
  const key = `${on.code}-${m.round}`;
  if (m.status !== 'over') useCollection.setState({ gain: null });
  const first = g.online!.status === 'waiting';
  const deckOf = (k: TableSeat) => m.decks[k] ?? hiddenDeck(m.seats[k]);
  const decks: DeckChoice = { p1: deckOf('p1'), p2: deckOf('p2') };
  if (m.you) preloadFaces(deckInfo(deckOf(m.you)).entries.map((e) => e.cardNo));
  const setup: RoomSetup = {
    round: m.round,
    seed: 0,
    decks,
    ...(m.seats.p1b || m.seats.p2b ? { partnerDecks: { ...(m.seats.p1b ? { p1: deckOf('p1b') } : {}), ...(m.seats.p2b ? { p2: deckOf('p2b') } : {}) } } : {}),
    ...(m.first ? { first: m.first } : {}),
    ...(m.clock ? { clock: m.clock.config } : {}),
    ...(m.season ? { ranked: { season: seasonKey(m.season), match: on.code } } : {}),
  };
  if (m.replay) cfReplay = { ...m.replay, code: on.code };
  const intro = m.status === 'choosing' && introShown !== key;
  if (intro) introShown = key;
  // เริ่มเล่นต่อจากฉากเปิดที่กำลังแสดงอยู่: ฉากเล่นจนจบเอง
  const fromIntro = g.online!.status === 'choosing' && g.online!.setup?.round === m.round && m.status === 'playing' && m.seq === 0;
  choiceNo = m.choiceNo;
  actedSides = new Set(m.acted.map(keySide));
  clearPending();
  resetPending();
  if (!m.state) return;
  // asMySeat อ่านที่นั่งจาก online: ต้องตั้งก่อนแปลง state
  useGame.setState({ online: { ...on, setup } });
  const again = !first && g.online!.code === on.code && g.online!.setup?.round === m.round;
  const state = asMySeat({ ...m.state, log: again ? keepFaces(g.state.log, m.log) : m.log });
  const over = m.status === 'over' && !!state.winner;
  const result: Fx[] = over && first ? eventsToFx(m.log.filter((e) => e.type === 'gameOver'), state, state, {}).filter((f) => f.kind === 'result').map((f) => ({ ...f, delay: 0 })) : [];
  useGame.setState({
    ...resetUi,
    state,
    truth: null,
    seed: 0,
    decks,
    history: [],
    error: null,
    pinned: null,
    holds: {},
    viewTurn: state.turnPlayer,
    pregame: { winner: m.coin, chosen: m.status === 'choosing' ? null : m.first },
    ...(intro ? { fx: g.animations ? cfIntro(m, on, decks) : [] } : fromIntro ? {} : { fx: result }),
    online: { ...on, setup, status: m.status === 'choosing' ? 'choosing' : 'playing', applied: m.seq, opponentHere: true, clock: m.clock?.tally, ...(m.status === 'void' ? { voided: true } : { voided: false }) },
    ...(first && g.screen !== 'lobby' ? { screen: 'game' as const } : {}),
  });
  if (over && setup.ranked && m.you) cfRanked(on, m.rank);
}
/** เด็คที่เซิร์ฟเวอร์ยังไม่บอก (ของคนอื่นระหว่างเล่น): รู้แค่ธีมสนาม */
const hiddenDeck = (s: SeatInfo | undefined): DeckId => encodeDeck('?', [], s?.field);

function cfIntro(m: Extract<ServerMsg, { t: 'snap' }>, on: OnlineState, decks: DeckChoice): Fx[] {
  const opp = opponentOf(on.me);
  const side = (k: TableSeat, deck: DeckId, fallback: string): IntroSide => ({ name: on.names[k] ?? fallback, deck, avatar: on.avatars[k], level: on.levels?.[k], uid: on.uids?.[k] });
  const withMate = (s: IntroSide, k: TableSeat): IntroSide => (m.seats[k] ? { ...s, mate: { name: on.names[k]!, avatar: on.avatars[k], level: on.levels?.[k], uid: on.uids?.[k] } } : s);
  return matchIntro(
    m.coin === on.me,
    withMate(side(seatKey(on.me, on.seat), decks[on.me], 'ผู้เล่น'), seatKey(on.me, on.seat ? 0 : 1)),
    withMate(side(opp, decks[opp], 'คู่แข่ง'), seatKey(opp, 1)),
  );
}

/** ผลของ action หนึ่งครั้งจากเซิร์ฟเวอร์ */
function cfUpdate(m: Extract<ServerMsg, { t: 'upd' }>) {
  const g = useGame.getState();
  const on = g.online!;
  // ข้อความหายไประหว่างทาง: ขอสถานะเต็มใหม่
  if (m.seq !== on.applied + 1 || !on.setup) return void gameLink?.send({ t: 'sync' });
  const a = m.action;
  const own = !on.spectator && a.player === on.me && (a.seat ?? 0) === (on.seat ?? 0);
  // ภาพร่างการจัด Core ของเรา: ของคนอื่นมาถึง = จัดกลับหลังแสดงผล · ของเราเอง = ส่งไปแล้ว
  const draft = g.truth && !own ? netMoves(g.truth, g.state) : [];
  if (g.truth) useGame.setState({ state: g.truth, truth: null });
  const prev = useGame.getState().state;
  const next = asMySeat({ ...m.state, log: [...prev.log.slice(0, m.logFrom), ...stampFaces(m.log, prev, m.state)] });
  choiceNo = m.choiceNo;
  if ('player' in a) actedSides.add(a.player);
  if (!CHAIN_CONTINUES.has(a.type)) chainFloor = prev.log.length;
  g.present(prev, next, m.events, a);
  const decks = m.decks ? { p1: m.decks.p1 ?? g.decks.p1, p2: m.decks.p2 ?? g.decks.p2 } : null;
  if (m.replay) cfReplay = { ...m.replay, code: on.code };
  if (m.status === 'over' && on.setup.ranked && !on.spectator) cfRanked(on);
  useGame.setState({ online: { ...on, applied: m.seq, ...(m.clock ? { clock: m.clock } : {}), ...(decks ? { setup: { ...on.setup, decks } } : {}) }, ...(decks ? { decks } : {}) });
  if (draft.length) restoreDraft(draft);
}

function cfAct(actions: Action[]) {
  const id = ++actId;
  const { online, state } = useGame.getState();
  const clock = online?.setup?.clock;
  const at = state.mode === '2v2' ? { at: pressSpot(state) } : {};
  if (gameLink?.send({ t: 'act', id, actions, choiceNo, ...at, ...(clock ? { spent: takeSpent() } : {}) })) markSent(id);
}

/** เด็คที่เลือกล่าสุดในหน้าห้อง (ใช้ตอนกลับเข้าห้องเอง) */
let lastLobbyDeck: DeckId = 'sd01';
function myMember(deck: DeckId): DuelMember {
  lastLobbyDeck = deck;
  const avatar = storedAvatar();
  return { name: useGame.getState().playerName, deck: deckToken(deck), version: WIRE_VERSION, joinedAt: Date.now(), level: myLevel(), ...(avatar ? { avatar } : {}) };
}

function lobbyCount(code: string, room: DuelRoom | null) {
  if (!room?.meta.listed) return;
  // แก้เฉพาะรายการที่ยังอยู่ (ถูกลบไปแล้ว = ไม่สร้างรายการที่มีแต่ count ค้างไว้)
  const count = Object.keys(room.members ?? {}).length;
  void transport.transactPath(`lobby/${code}`, (cur: Record<string, unknown> | null) => (cur ? { ...cur, count } : undefined)).catch(() => {});
}

/** รายการห้อง (lobby/<code>) จากข้อมูลห้อง: ใช้ทั้งตอนสร้างและตอนลงใหม่ (ป้ายกติกาจะได้ไม่หาย) */
const lobbyEntry = (code: string, room: DuelRoom, host: string): LobbyEntry => ({
  code,
  name: room.meta.name,
  comment: room.meta.comment,
  host,
  createdAt: room.meta.createdAt,
  version: WIRE_VERSION,
  count: Math.max(1, Object.keys(room.members ?? {}).length),
  max: room.meta.max,
  ...(room.meta.team ? { team: true } : {}),
  ...(room.meta.clock ? { clock: room.meta.clock } : {}),
  ...(room.meta.noBanlist ? { noBanlist: true as const } : {}),
  ...(room.meta.watch ? { watch: true as const } : {}),
});

/**
 * เจ้าของห้องกลับเข้าห้อง (รีเฟรชหน้า / เน็ตหลุดแล้วต่อใหม่): รายการห้อง lobby/<code> ถูกลบไปตอนหลุด (onDisconnect ของ publishRoom)
 * → ลงรายการใหม่ ไม่งั้นห้องหายจากรายการทั้งที่ยังเล่นกันอยู่
 */
function relistRoom(code: string, room: DuelRoom | null, uid: string) {
  if (!room?.meta.listed || room.host !== uid) return;
  const name = useGame.getState().playerName;
  void transport
    .publishRoom(lobbyEntry(code, room, name))
    .catch(() => {});
}

export async function duelCreate(meta: { name: string; comment: string; listed: boolean; max: number; team?: boolean; clock?: number; noBanlist?: boolean; owned?: boolean; watch?: boolean }, deck: DeckId): Promise<void> {
  if (onCloudflare) return void (await cfDuelEnter('/duels', { meta }, deck, 'สร้างห้องไม่สำเร็จ: {error}'));
  try {
    const uid = await transport.signIn();
    const code = randomCode();
    const name = useGame.getState().playerName;
    // Team Battle: โต๊ะละ 4 คน (2VS2) · ห้องละ 4–8 คน
    const max = meta.team ? Math.max(4, Math.min(8, meta.max)) : Math.max(2, Math.min(DUEL_MAX, meta.max));
    const room: DuelRoom = {
      kind: 'duel',
      host: uid,
      meta: {
        name: meta.name.trim() || `ห้องของ ${name}`,
        comment: meta.comment,
        listed: meta.listed,
        createdAt: Date.now(),
        max,
        tables: meta.team ? Math.floor(max / 4) : Math.ceil(max / 2),
        version: WIRE_VERSION,
        ...(meta.team ? { team: true } : {}),
        // นาฬิกาจับเวลา: Team Battle ยังไม่ใช้
        ...(meta.clock && !meta.team ? { clock: meta.clock } : {}),
        ...(meta.noBanlist ? { noBanlist: true as const } : {}),
        // ชมการดวล: เฉพาะ Room Match (Team Battle ยังไม่ใช้)
        ...(meta.watch && !meta.team ? { watch: true as const } : {}),
      },
      members: { [uid]: myMember(deck) },
    };
    const res = await transport.transactPath(roomPath(code), (cur) => (cur ? undefined : room));
    if (!res.committed) throw new Error('รหัสห้องนี้ถูกใช้แล้ว ลองใหม่อีกครั้ง');
    void transport.removeOnDisconnect(`${roomPath(code)}/members/${uid}`).catch(() => {});
    if (room.meta.listed) {
      void transport
        .publishRoom(lobbyEntry(code, room, name))
        .catch(() => {});
    }
    watchDuel(code, uid);
  } catch (e) {
    useGame.setState({ error: `สร้างห้องไม่สำเร็จ: ${(e as Error).message}` });
  }
}

export async function duelJoin(rawCode: string, deck: DeckId): Promise<boolean> {
  if (onCloudflare) return cfDuelEnter(`/duels/${encodeURIComponent(rawCode.trim().toUpperCase())}/join`, {}, deck, 'เข้าห้องไม่สำเร็จ: {error}');
  try {
    const uid = await transport.signIn();
    const code = rawCode.trim().toUpperCase();
    let reason = '';
    const res = await transport.transactPath(roomPath(code), (cur: DuelRoom | null) => {
      // ครั้งแรก SDK อาจส่ง null มาก่อนอ่านค่าจริง: คืนค่าเดิมให้ลองใหม่กับข้อมูลจริง
      if (!cur) return cur;
      if (cur.kind !== 'duel') {
        reason = 'ไม่พบห้องนี้';
        return undefined;
      }
      if (!compatibleVersion(cur.meta.version)) {
        reason = versionMismatchText(cur.meta.version);
        return undefined;
      }
      const members = cur.members ?? {};
      if (!members[uid] && Object.keys(members).length >= cur.meta.max) {
        reason = 'ห้องนี้เต็มแล้ว';
        return undefined;
      }
      return { ...cur, members: { ...members, [uid]: myMember(deck) } };
    });
    const room = res.value as DuelRoom | null;
    if (!res.committed || !room) throw new Error(reason || 'ไม่พบห้องนี้');
    void transport.removeOnDisconnect(`${roomPath(code)}/members/${uid}`).catch(() => {});
    if (room.host === uid) relistRoom(code, room, uid);
    else lobbyCount(code, room);
    watchDuel(code, uid);
    return true;
  } catch (e) {
    useGame.setState({ error: `เข้าห้องไม่สำเร็จ: ${(e as Error).message}` });
    return false;
  }
}

/** แก้ห้องของเรา (ทรานแซกชันทั้งห้อง) */
async function duelUpdate(fn: (room: DuelRoom, uid: string) => DuelRoom | undefined): Promise<boolean> {
  const d = useGame.getState().duel;
  if (!d) return false;
  const res = await transport.transactPath(roomPath(d.code), (cur: DuelRoom | null) => {
    if (!cur) return cur;
    return fn(cur, d.uid);
  });
  return res.committed;
}

export async function duelLeave(): Promise<void> {
  const st = useGame.getState();
  const d = st.duel;
  if (!d) return;
  if (st.online) st.onlineLeave();
  duelLink?.send({ t: 'leave' });
  stopDuel();
  sessionStorage.removeItem(DUEL_SESSION);
  useGame.setState({ duel: null });
  if (onCloudflare) return;
  const host = d.room?.host === d.uid;
  try {
    if (host) {
      // ห้องเกมของแต่ละโต๊ะอยู่แยก (rooms/<code>-<id>): ไม่มีใครนั่งแล้ว = ลบตามไปด้วย
      // ยังเล่นกันอยู่ = ปล่อยให้เล่นจนจบ (คนสุดท้ายที่ออกลบ / ไม่งั้นถูกกวาดเมื่อเงียบเกิน 12 ชม.)
      for (const tb of Object.values(d.room?.tables ?? {})) {
        if (!tb?.game) continue;
        const seats = await transport.readPath(`rooms/${tb.game}/seats`).catch(() => ({}));
        if (!seats || Object.keys(seats as object).length === 0) await removeRoom(tb.game);
      }
      await removeRoom(d.code);
    } else {
      const res = await transport.transactPath(roomPath(d.code), (cur: DuelRoom | null) => {
        if (!cur) return cur;
        if (cur.members) delete cur.members[d.uid];
        vacate(cur, d.uid);
        return cur;
      });
      lobbyCount(d.code, res.value as DuelRoom | null);
    }
  } catch {
    /* ออกแล้วฝั่งเรา */
  }
}

export function duelSit(t: string, seat: TableSeat) {
  if (onCloudflare) return cfDuelSend({ t: 'sit', table: t, seat });
  void duelUpdate((room, uid) => {
    const tb = room.tables?.[t] ?? {};
    const taken = tb.seats?.[seat];
    if (taken && taken !== uid && room.members?.[taken]) return undefined;
    if (tb.game) return undefined;
    vacate(room, uid);
    room.tables = { ...(room.tables ?? {}), [t]: { ...(room.tables?.[t] ?? {}), seats: { ...(room.tables?.[t]?.seats ?? {}), [seat]: uid }, ready: { ...(room.tables?.[t]?.ready ?? {}), [seat]: false } } };
    return room;
  }).then((ok) => !ok && useGame.setState({ error: 'นั่งที่นี่ไม่ได้ (มีคนนั่งแล้ว)' }));
}

export function duelStand() {
  if (onCloudflare) return cfDuelSend({ t: 'stand' });
  void duelUpdate((room, uid) => {
    const s = seatOf(room, uid);
    if (s && room.tables?.[s.t]?.game) return undefined;
    vacate(room, uid);
    return room;
  });
}

export function duelReady(ready: boolean) {
  if (ready && !deckPlayable(lastLobbyDeck, duelNoBanlist())) {
    useGame.setState({ error: i18n.t('เด็คนี้ผิดกติกาของห้อง (Banlist) ใช้ดวลในห้องนี้ไม่ได้ · เปลี่ยนเด็คก่อน') });
    return;
  }
  if (onCloudflare) return cfDuelSend({ t: 'ready', on: ready });
  void duelUpdate((room, uid) => {
    const s = seatOf(room, uid);
    if (!s || room.tables?.[s.t]?.game) return undefined;
    const tb = room.tables![s.t]!;
    tb.ready = { ...(tb.ready ?? {}), [s.seat]: ready };
    return room;
  });
}

export function duelSetDeck(deck: DeckId) {
  const d = useGame.getState().duel;
  lastLobbyDeck = deck;
  if (!d) return;
  if (onCloudflare) return cfDuelSend({ t: 'deck', deck: deckToken(deck) });
  void transport.setPath(`${roomPath(d.code)}/members/${d.uid}/deck`, deckToken(deck)).catch((e: Error) => useGame.setState({ error: `เปลี่ยนเด็คไม่สำเร็จ: ${e.message}` }));
}

// ---------------------------------------------------------------- แชตในห้องดวล
// เก็บแยกจากข้อมูลห้องที่ rooms/<code>-chat (ใช้กฎ Realtime Database ของ rooms เดิม ·
// ไม่ชนกับทรานแซกชันของห้อง และหน้าห้องไม่ต้องวาดใหม่ทุกข้อความ)

const chatPath = (code: string) => `rooms/${code}-chat`;

/** ติดตามแชตของห้องดวล (เรียงตามเวลา เก็บ 100 ข้อความล่าสุด) */
export function watchDuelChat(code: string, cb: (msgs: ChatMsg[]) => void): () => void {
  if (onCloudflare) {
    chatListeners.add(cb);
    cb(chatLog);
    return () => void chatListeners.delete(cb);
  }
  // โหลดแค่ 100 ข้อความล่าสุด (คีย์ = เวลา: เรียงตามเวลาอยู่แล้ว)
  return transport.watchPath(chatPath(code), (v) => {
    const all = Object.values((v ?? {}) as Record<string, ChatMsg>).filter((m) => m && typeof m.text === 'string');
    all.sort((a, b) => a.at - b.at);
    cb(all.slice(-100));
  }, { last: 100 });
}

export function duelChatSend(text: string) {
  const d = useGame.getState().duel;
  const msg = text.trim().slice(0, CHAT_MAX);
  if (!d || !msg) return;
  if (onCloudflare) return cfDuelSend({ t: 'chat', text: msg });
  const at = Date.now();
  const avatar = storedAvatar();
  const m: ChatMsg = { uid: d.uid, name: useGame.getState().playerName, text: msg, at, ...(avatar ? { avatar } : {}) };
  void transport
    .setPath(`${chatPath(d.code)}/${at.toString(36)}-${d.uid.slice(0, 8)}`, m)
    .catch((e: Error) => useGame.setState({ error: `ส่งข้อความไม่สำเร็จ: ${e.message}` }));
}

/** เข้าชมการดวลของโต๊ะ t (มือทั้งสองฝ่ายคว่ำ สั่งอะไรไม่ได้) */
// ---------------------------------------------------------------- Replay (Casual Match · เก็บในเครื่อง)
/**
 * engine เป็นแบบ deterministic: Replay = สถานะตอนเริ่ม (seed + เด็ค + ผู้เริ่มก่อน) + action ทั้งหมดของห้องตามลำดับ
 * เล่นซ้ำด้วย applyAction + autoAdvance แบบเดียวกับตอนเล่นออนไลน์ (applyBuffered) · ใช้ได้เฉพาะเวอร์ชัน MAJOR เดียวกัน
 */
export interface ReplayData {
  /** เวอร์ชันแอปตอนบันทึก */
  v: string;
  seed: number;
  decks: { p1: string; p2: string };
  first: PlayerId;
  /** ฝั่งของเราในเกมนั้น */
  me: PlayerId;
  names: Partial<Record<PlayerId, string>>;
  /** action มี _t (ms) = เวลาที่ผู้เล่นใช้คิดก่อนกด (นาฬิกาจับเวลา · ห้องที่มีนาฬิกาเท่านั้น) */
  actions: Action[];
  /** วันที่เริ่มเกม (RoomSetup.date) */
  date?: number;
  /** เด็คที่สับแล้ว (เกมจากเซิร์ฟเวอร์ใหม่ · ใช้แทนรหัสเด็คตอนเล่นซ้ำ) */
  lists?: { p1: string[]; p2: string[] };
  /** นาฬิกาของห้อง (Replay เก่าก่อนมีช่องนี้ = ใช้ CASUAL_CLOCK ถ้า action มี _t) */
  clock?: ClockConfig;
}
/** เวลาของ action ที่ i ใน Replay (ผู้เล่นขอ 2026-12-20: แสดงเวลาที่ใช้คิดตามเกมจริง) · tally = นาฬิกาหลังทำ action นั้น */
export interface ReplayTime {
  player: PlayerId | null;
  spent: number;
  tally: ClockTally;
}
export interface ReplayState {
  me: PlayerId;
  names: Partial<Record<PlayerId, string>>;
  data: ReplayData;
  /** จำนวน action ที่เล่นไปแล้ว */
  index: number;
  playing: boolean;
  speed: 1 | 2 | 4;
  reveal: boolean;
  /** นาฬิกา (ไม่มี = เกมนี้ไม่ได้จับเวลา) + เวลาของแต่ละ action (คำนวณครั้งเดียวตอนเปิด Replay) */
  clock?: ClockConfig;
  times?: ReplayTime[];
}
/** action ของเกมออนไลน์ที่กำลังเล่น (จดใน applyBuffered) */
let replayLog: { code: string; round: number; actions: Action[] } | null = null;
/** ข้อมูลเล่นซ้ำที่เซิร์ฟเวอร์ใหม่ส่งมาตอนจบเกม */
let cfReplay: (ReplaySource & { code: string }) | null = null;

/** ข้อมูล Replay ของเกมออนไลน์ที่เพิ่งจบ (เรียกจากหน้าผลการดวล) */
export function currentReplayData(): ReplayData | null {
  const on = useGame.getState().online;
  if (onCloudflare) {
    if (!on?.setup || on.spectator || cfReplay?.code !== on.code) return null;
    const { code: _, ...src } = cfReplay;
    const { decks: d, clock } = on.setup;
    return { v: WIRE_VERSION, ...src, decks: { p1: d.p1, p2: d.p2 ?? d.p1 }, me: on.me, names: { p1: on.names.p1, p2: on.names.p2 }, ...(clock ? { clock } : {}) };
  }
  if (!on?.setup?.first || on.spectator || !replayLog || replayLog.code !== on.code || replayLog.round !== on.setup.round) return null;
  const d = on.setup.decks;
  return {
    v: WIRE_VERSION,
    seed: on.setup.seed,
    decks: { p1: d.p1, p2: d.p2 ?? d.p1 },
    first: on.setup.first,
    me: on.me,
    names: { p1: on.names.p1, p2: on.names.p2 },
    actions: [...replayLog.actions],
    ...(on.setup.clock ? { clock: on.setup.clock } : {}),
    ...(on.setup.date ? { date: on.setup.date } : {}),
  };
}

/** Replay นี้ดูได้ไหม (engine เปลี่ยนเมื่อขึ้น MAJOR = เล่นซ้ำไม่ตรง) */
export const replayPlayable = (d: ReplayData) => engineOf(d.v) === ENGINE_VERSION;

const replayStart = (d: ReplayData): GameState => startGame(d.seed, d.decks, d.first, null, d.date, d.lists);
/** สถานะหลังเล่น action ไป k ตัว (ไม่มีแอนิเมชัน) */
function replayStateAt(d: ReplayData, k: number): GameState {
  let st = replayStart(d);
  for (const a of d.actions.slice(0, k)) {
    const r = applyAction(st, a, db);
    if (r.ok) st = autoAdvance(r.state, r.events);
  }
  return st;
}

/**
 * เวลาที่ใช้คิดของแต่ละ action + นาฬิกาหลัง action นั้น (รวมแบบเดียวกับตอนเล่นออนไลน์: tallyClock)
 * เกมที่ไม่มี _t เลย = ไม่ได้จับเวลา → ไม่มีนาฬิกา
 */
function replayTimes(d: ReplayData): { clock: ClockConfig; times: ReplayTime[] } | null {
  if (!d.actions.some((a) => spentOf(a) > 0)) return null;
  const clock = d.clock ?? CASUAL_CLOCK;
  const times: ReplayTime[] = [];
  let st = replayStart(d);
  let tally = newTally();
  for (const a of d.actions) {
    const before = { turn: st.turn, turnPlayer: st.turnPlayer };
    const r = applyAction(st, a, db);
    if (r.ok) st = autoAdvance(r.state, r.events);
    tally = tallyClock(tally, clock, a, before, st.turn);
    times.push({ player: 'player' in a ? (a.player as PlayerId) : null, spent: spentOf(a), tally });
  }
  return { clock, times };
}

export function startReplay(d: ReplayData): void {
  if (useGame.getState().online || useGame.getState().casual) return;
  const state = replayStateAt(d, 0);
  const timed = replayTimes(d);
  // ป้ายชื่อ / ข้อความ "ผู้เล่น 1/2" = ชื่อผู้เล่นในเกมนั้น
  setSeatNames(d.names);
  useGame.setState({
    ...resetUi,
    state,
    truth: null,
    history: [],
    fx: [],
    holds: {},
    error: null,
    pregame: null,
    seed: d.seed,
    decks: d.decks as DeckChoice,
    botSeat: null,
    replay: { me: d.me, names: d.names, data: d, index: 0, playing: false, speed: 1, reveal: false, ...(timed ?? {}) },
    viewTurn: state.turnPlayer,
    localInProgress: false,
    screen: 'game',
  });
}

/** เล่น action ถัดไป (มีแอนิเมชัน · speed 4 = ไม่มีแอนิเมชัน) */
export function replayStep(): boolean {
  const g = useGame.getState();
  const r = g.replay;
  if (!r || r.index >= r.data.actions.length) return false;
  const a = r.data.actions[r.index]!;
  if (r.speed === 4) {
    const res = applyAction(g.state, a, db);
    if (res.ok) useGame.setState({ ...resetUi, state: autoAdvance(res.state, res.events), fx: [], holds: {}, viewTurn: r.me });
  }
  else g.applyLocal(a, { remote: true });
  useGame.setState({ replay: { ...useGame.getState().replay!, index: r.index + 1 } });
  return true;
}

/** ข้ามไปหลัง action ที่ k (ไม่มีแอนิเมชัน) */
export function replaySeek(k: number): void {
  const r = useGame.getState().replay;
  if (!r) return;
  const idx = Math.max(0, Math.min(r.data.actions.length, k));
  useGame.setState({ ...resetUi, state: replayStateAt(r.data, idx), truth: null, fx: [], holds: {}, replay: { ...r, index: idx } });
}

export function replaySet(patch: Partial<Pick<ReplayState, 'playing' | 'speed' | 'reveal'>>): void {
  const r = useGame.getState().replay;
  if (r) useGame.setState({ replay: { ...r, ...patch } });
}

/** ออกจาก Replay กลับหน้า Casual Match */
export function exitReplay(): void {
  setSeatNames(null);
  useGame.setState({ ...resetUi, replay: null, fx: [], holds: {}, screen: 'lobby' });
  useGame.getState().newGame();
}

// ---------------------------------------------------------------- Casual Match (จับคู่ดวลอัตโนมัติ 1VS1)
/**
 * คิวรอ = match/queue/<MAJOR>/<uid> (จับคู่เฉพาะเวอร์ชัน MAJOR เดียวกัน · หลุดการเชื่อมต่อ = เซิร์ฟเวอร์ลบเอง)
 * คนที่เข้าคิวทีหลังเป็นคนจับคู่: ล็อกตัวเองก่อน (claimedBy = ตัวเอง) แล้วจองคนที่รอนานที่สุดด้วย transaction
 * → สร้างห้องเกม (ตัวเองเป็น p1) แล้วเขียนรหัสห้องให้อีกฝ่ายที่ match/found/<uid> · อีกฝ่ายเข้าห้องเป็น p2
 * ห้องเกมขึ้นต้นด้วย "cm-" (ออกจากเกมครบทุกคน = ลบห้องเหมือนห้องของโต๊ะดวล) · ผลการดวลบันทึกที่ casualHistory.ts (MatchResult)
 */
export interface CasualState {
  status: 'searching' | 'found';
  /** คิวแรงก์ (Ranked Duel) · ไม่มี = Casual Match */
  ranked?: boolean;
  /** Casual Match: ช่วงการ์ดที่ใช้ (eras.ts CASUAL_FORMATS · ไม่มี = ไม่จำกัด) = คิวแยก จับคู่เฉพาะคนที่เลือกเหมือนกัน */
  format?: string;
  /** เริ่มหาคู่เมื่อ (เวลาในเครื่อง) */
  since: number;
  deck: DeckId;
  uid: string;
}
interface CasualEntry {
  uid: string;
  name: string;
  deck: string;
  version: string;
  level?: number;
  avatar?: string;
  /** เวลาเข้าคิว (ใช้เรียงว่าใครรอก่อน) */
  at: number;
  /** สัญญาณชีพ: เจ้าของเปลี่ยนค่านี้ทุกรอบ (คนอื่นดูว่าเปลี่ยนไหม ไม่เทียบนาฬิกาข้ามเครื่อง) */
  seen: number;
  /** ผู้ที่จองคนนี้ไว้ (ตัวเอง = กำลังจับคู่ให้คนอื่น) */
  claimedBy?: string;
  /** คิวแรงก์: RP ของซีซันนี้ (จับคู่ขั้นใกล้กันก่อน) */
  pts?: number;
  /** คู่ล่าสุดของเจ้าของ (uid) + รอมานานเท่าไร (ms เจ้าของจับเอง): เลี่ยงเจอคนซ้ำ (online/recentOpponents.ts) */
  recent?: string[];
  waited?: number;
}
export const CASUAL_PREFIX = 'cm-';
/** คิวแรงก์แยกจาก Casual (match/rqueue · match/rfound) */
type QueueOf = { ranked?: boolean; format?: string } | null | undefined;
/** คิว: แรงก์ = match/rqueue/<engine> · Casual = match/queue/<engine>[-<ช่วงการ์ด>] (ช่วงการ์ดต่างกัน = คนละคิว) */
const casualQueuePath = (uid?: string, c: QueueOf = useGame.getState().casual) =>
  `match/${c?.ranked ? 'rqueue' : 'queue'}/${ENGINE_VERSION}${!c?.ranked && c?.format ? `-${c.format}` : ''}${uid ? `/${uid}` : ''}`;
const queueMode = (c: QueueOf): QueueMode => (c?.ranked ? 'ranked' : 'casual');
const casualFoundPath = (uid: string, c: QueueOf = useGame.getState().casual) => `match/${c?.ranked ? 'rfound' : 'found'}/${uid}`;

/** ข้อมูลที่ ranked/ranked.ts ต้องใช้ (uid / เวลาเซิร์ฟเวอร์ / ชื่อ / รูป) */
export async function rankedDeps(): Promise<RankedDeps> {
  const uid = await transport.signIn();
  const avatar = storedAvatar();
  return { tp: transport, uid, now: await serverNow(), localAt: Date.now(), name: useGame.getState().playerName, ...(avatar ? { avatar } : {}) };
}

let casualTimer: ReturnType<typeof setInterval> | null = null;
let casualUnsub: (() => void) | null = null;
/** เซิร์ฟเวอร์ใหม่: สายที่ต่อกับคิว */
let queueLink: Link<QueueClientMsg> | null = null;
let casualBusy = false;
/** เห็นว่าถูกจองไว้แต่ยังไม่มีห้องตั้งแต่เมื่อไร (ผู้จองหลุดกลางทาง = ปลดเอง) */
let casualClaimedAt = 0;
/** สัญญาณชีพของคนอื่นในคิวที่เห็นล่าสุด + เวลาในเครื่องเราที่เห็นค่านั้นครั้งแรก */
const casualSeen = new Map<string, { seen: number; at: number; changed: boolean }>();
/** ไม่เห็นสัญญาณชีพเปลี่ยนนานเกินนี้ (ms) = หลุดไปแล้ว */
const CASUAL_STALE = 10000;

function casualStopLocal() {
  if (casualTimer) clearInterval(casualTimer);
  casualTimer = null;
  casualUnsub?.();
  casualUnsub = null;
  queueLink?.close();
  queueLink = null;
  casualBusy = false;
  casualClaimedAt = 0;
  casualSeen.clear();
}

/** เริ่มหาคู่ดวลด้วยเด็คนี้ · ranked = คิวแรงก์ (Ranked Duel) */
export async function casualStart(deck: DeckId, opts: { ranked?: boolean; format?: string } = {}): Promise<void> {
  if (!onlineAvailable) return;
  const st = useGame.getState();
  if (st.casual || st.online || st.duel) return;
  if (!deckPlayable(deck)) {
    useGame.setState({ error: i18n.t('เด็คนี้ผิดกติกา (Banlist) ใช้ใน Casual Match ไม่ได้ · เปลี่ยนเด็คก่อน') });
    return;
  }
  if (onCloudflare) return cfQueue(deck, opts);
  try {
    const uid = await transport.signIn();
    const avatar = storedAvatar();
    const me: CasualEntry = { uid, name: st.playerName, deck: deckToken(deck), version: WIRE_VERSION, level: myLevel(), at: Date.now(), seen: Date.now(), waited: 0, recent: recentOpponents(uid, queueMode(opts)), ...(avatar ? { avatar } : {}) };
    if (opts.ranked) {
      // บันทึกแรงก์ของซีซันนี้ (ยังไม่มี = สร้าง) · RP ใช้จับคู่ขั้นใกล้กัน
      const rec = await loadMyRank(await rankedDeps());
      if (!rec) throw new Error(i18n.t('โหลดข้อมูลแรงก์ไม่สำเร็จ'));
      me.pts = rec.pts;
    }
    useGame.setState({ casual: { status: 'searching', since: Date.now(), deck, uid, ...(opts.ranked ? { ranked: true } : opts.format ? { format: opts.format } : {}) }, error: null });
    await transport.removePath(casualFoundPath(uid)).catch(() => {});
    casualUnsub = transport.watchPath(casualFoundPath(uid), (v) => {
      if (typeof v === 'string' && v) void casualMatched(v, uid);
    });
    await transport.setPath(casualQueuePath(uid), me);
    await transport.removeOnDisconnect(casualQueuePath(uid));
    await transport.removeOnDisconnect(casualFoundPath(uid));
    casualTimer = setInterval(() => void casualTick(uid), 2500);
    void casualTick(uid);
  } catch (e) {
    casualStopLocal();
    useGame.setState({ casual: null, error: `หาคู่ดวลไม่สำเร็จ: ${(e as Error).message}` });
  }
}

/** หาคู่บนเซิร์ฟเวอร์ใหม่: ต่อสายค้างไว้ เซิร์ฟเวอร์จับคู่แล้วบอกรหัสห้องเกม */
function cfQueue(deck: DeckId, { ranked, format }: { ranked?: boolean; format?: string }) {
  casualStopLocal();
  useGame.setState({ casual: { status: 'searching', since: Date.now(), deck, uid: '', ...(ranked ? { ranked: true } : format ? { format } : {}) }, error: null });
  const stop = (error: string) => {
    casualStopLocal();
    useGame.setState({ casual: null, error });
  };
  const join = () => link.send({ t: 'join', deck: deckToken(deck), engine: ENGINE_VERSION, level: myLevel() });
  const link: Link<QueueClientMsg> = openLink<QueueServerMsg, QueueClientMsg>(`/queue/${ranked ? 'ranked' : 'casual'}`, ranked ? '' : `?format=${format ?? ''}`, {
    onState: (connected) => connected && join(),
    onMessage: (m) => {
      if (queueLink !== link) return;
      if (m.t === 'found') {
        casualStopLocal();
        // เกมที่เคยกดออกไปแล้วแต่เซิร์ฟเวอร์ยังไม่รู้ = ไม่พากลับเข้าไป
        if (leftGames.has(m.game)) return void cfLeaveLate(m.game).then(() => useGame.getState().casual?.status === 'searching' && cfQueue(deck, { ranked, format }));
        useGame.setState({ casual: { ...useGame.getState().casual!, uid: m.uid, status: 'found' } });
        cfEnter(m.game, m.uid, false);
      } else if (m.code === 'TRY_AGAIN') setTimeout(() => queueLink === link && join(), 1500);
      else if (m.code === 'OUTDATED') stop(i18n.t('เกมมีเวอร์ชันใหม่แล้ว · รีเฟรชหน้านี้เพื่ออัปเดตก่อนดวลออนไลน์'));
      else stop(m.code === 'BAD_DECK' ? i18n.t('เด็คนี้ผิดกติกา (Banlist) ใช้ใน Casual Match ไม่ได้ · เปลี่ยนเด็คก่อน') : cfReason(m.code));
    },
    onEnd: (reason) => queueLink === link && stop(cfReason(reason)),
  });
  queueLink = link;
}
/** ออกจากเกม: บอกทาง HTTP เสมอ (รู้ผลว่าถึงเซิร์ฟเวอร์จริง · สายที่ขาดแบบเงียบ ๆ ส่งแล้วหาย) เน็ตหลุด = ลองซ้ำ */
async function cfLeaveLate(code: string): Promise<void> {
  for (const wait of [0, 2000, 5000, 15_000, 30_000]) {
    if (wait) await new Promise((r) => setTimeout(r, wait));
    try {
      return void (await serverCall('POST', `/rooms/${code}/leave`));
    } catch (e) {
      // เซิร์ฟเวอร์ตอบแล้วว่าทำไม่ได้ (ไม่มีห้องแล้ว ฯลฯ) = ไม่ต้องลองอีก
      if (e instanceof ServerError && e.status >= 400 && e.status < 500) return;
    }
  }
}

/** ยกเลิกการหาคู่ */
export function casualCancel(): void {
  const c = useGame.getState().casual;
  casualStopLocal();
  useGame.setState({ casual: null });
  if (!c || onCloudflare) return;
  void transport.removePath(casualQueuePath(c.uid, c)).catch(() => {});
  void transport.removePath(casualFoundPath(c.uid, c)).catch(() => {});
}

/** ทุก 2.5 วิ: ดูว่ามีคนรอก่อนเราไหม แล้วจองมาเป็นคู่ */
async function casualTick(uid: string) {
  if (casualBusy || useGame.getState().casual?.status !== 'searching') return;
  casualBusy = true;
  try {
    // สัญญาณชีพของเรา
    const waited = Date.now() - useGame.getState().casual!.since;
    await transport.transactPath(casualQueuePath(uid), (cur: CasualEntry | null) => (cur ? { ...cur, seen: Date.now(), waited } : cur));
    const all = ((await transport.readPath(casualQueuePath())) ?? {}) as Record<string, CasualEntry>;
    const mine = all[uid];
    if (!mine) return;
    // คนอื่น: ยังมีชีวิตอยู่ไหม (ค่าสัญญาณชีพต้องเปลี่ยนภายใน CASUAL_STALE ตามนาฬิกาเครื่องเรา · เห็นครั้งแรก = รอดูอีกรอบ)
    const now = Date.now();
    const alive = new Set<string>();
    for (const [id, e] of Object.entries(all)) {
      if (id === uid || !e) continue;
      const o = casualSeen.get(id);
      if (!o || o.seen !== e.seen) {
        // เปลี่ยนจากที่เคยเห็น = ยังอยู่ · เห็นครั้งแรก = ยังไม่รู้ (รอดูว่าเปลี่ยนไหม)
        casualSeen.set(id, { seen: e.seen, at: now, changed: !!o });
        if (o) alive.add(id);
      } else if (o.changed && now - o.at < CASUAL_STALE) alive.add(id);
      // ค้างในคิว (ปิดแอปแบบที่เซิร์ฟเวอร์ลบให้ไม่ได้): ลบทิ้งถ้ายังเป็นค่าเดิม
      else if (now - o.at >= CASUAL_STALE) void transport.transactPath(casualQueuePath(id), (cur: CasualEntry | null) => (cur && cur.seen === o.seen ? null : cur)).catch(() => {});
    }
    // ถูกจองแล้ว: รอผู้จองสร้างห้อง · เกิน 15 วิไม่มาก็ปลดตัวเองกลับเข้าคิว
    if (mine.claimedBy && mine.claimedBy !== uid) {
      if (!casualClaimedAt) casualClaimedAt = Date.now();
      if (Date.now() - casualClaimedAt > 15000) {
        casualClaimedAt = 0;
        await transport.transactPath(casualQueuePath(uid), (cur: CasualEntry | null) => (cur && cur.claimedBy && cur.claimedBy !== uid ? { ...cur, claimedBy: null } : cur));
      }
      return;
    }
    casualClaimedAt = 0;
    // จองได้เฉพาะคนที่รอก่อนเรา (เรียงด้วย at แล้ว uid: ทุกเครื่องเห็นลำดับเดียวกัน สองคนไม่จองกันเองพร้อมกัน)
    const older = (e: CasualEntry, id: string) => e.at < mine.at || (e.at === mine.at && id < uid);
    // คิวแรงก์: ขั้นใหญ่เดียวกันเท่านั้น (sameMajor ใน rank.ts = sameRankTier) · ในนั้นระดับย่อยใกล้กันก่อน
    const cs = useGame.getState().casual;
    const tierOk = (e: CasualEntry) => !cs?.ranked || sameRankTier(e.pts ?? 0, mine.pts ?? 0);
    const dist = (e: CasualEntry) => (cs?.ranked ? Math.abs(rankIndex(e.pts ?? 0) - rankIndex(mine.pts ?? 0)) : 0);
    const inOrder = Object.entries(all)
      .filter(([id, e]) => id !== uid && e && !e.claimedBy && alive.has(id) && older(e, id) && tierOk(e))
      .sort(([a, x], [b, y]) => dist(x) - dist(y) || x.at - y.at || (a < b ? -1 : 1));
    // คนที่เพิ่งเจอกัน = ไว้ท้ายสุด และยังไม่จับจนกว่าฝ่ายใดรอนานพอ
    const cands = avoidRepeats(inOrder.map(([id, e]) => ({ ...e, uid: id })), { ...mine, uid }, queueMode(cs));
    if (cands.length === 0) return;
    // ล็อกตัวเองก่อน: ระหว่างนี้คนอื่นจองเราไม่ได้
    const self = await transport.transactPath(casualQueuePath(uid), (cur: CasualEntry | null) => (cur && !cur.claimedBy ? { ...cur, claimedBy: uid } : cur ? undefined : cur));
    if (!self.committed || (self.value as CasualEntry | null)?.claimedBy !== uid) return;
    for (const { uid: oid } of cands) {
      const r = await transport.transactPath(casualQueuePath(oid), (cur: CasualEntry | null) => (cur && !cur.claimedBy ? { ...cur, claimedBy: uid } : cur ? undefined : cur));
      const opp = r.value as CasualEntry | null;
      if (r.committed && opp?.claimedBy === uid) {
        await casualCreateGame({ ...mine, claimedBy: uid }, opp);
        return;
      }
    }
    // ไม่ได้ใครเลย: ปลดล็อกตัวเอง
    await transport.transactPath(casualQueuePath(uid), (cur: CasualEntry | null) => (cur && cur.claimedBy === uid ? { ...cur, claimedBy: null } : cur));
  } catch {
    /* ลองใหม่รอบถัดไป */
  } finally {
    casualBusy = false;
  }
}

/** เราเป็นผู้จับคู่: สร้างห้องเกม (เราเป็น p1) แจ้งอีกฝ่าย แล้วเข้าห้อง */
async function casualCreateGame(me: CasualEntry, opp: CasualEntry) {
  const game = `${CASUAL_PREFIX}${randomCode()}${randomCode()}`;
  const avatars = { ...(me.avatar ? { p1: me.avatar } : {}), ...(opp.avatar ? { p2: opp.avatar } : {}) };
  const levels = { ...(me.level ? { p1: me.level } : {}), ...(opp.level ? { p2: opp.level } : {}) };
  // แรงก์: สร้าง match ก่อนห้องเกม (ranked/<ซีซัน>/matches/<id>) · ห้องเกมจำไว้ที่ setup.ranked
  const ranked = useGame.getState().casual?.ranked ? await createMatch(transport, currentSeason(await serverNow()), me.uid, opp.uid) : undefined;
  await transport.createRoom(game, {
    seats: { p1: me.uid, p2: opp.uid },
    setup: { round: 1, seed: randomSeed(), date: todayMMDD(), decks: { p1: me.deck, p2: opp.deck }, clock: CASUAL_CLOCK, ...(ranked ? { ranked } : {}) },
    names: { p1: me.name, p2: opp.name },
    versions: { p1: me.version, p2: opp.version },
    ...(Object.keys(avatars).length ? { avatars } : {}),
    ...(Object.keys(levels).length ? { levels } : {}),
  });
  await transport.setPath(casualFoundPath(opp.uid), game);
  await transport.removePath(casualQueuePath(opp.uid)).catch(() => {});
  await transport.removePath(casualQueuePath(me.uid)).catch(() => {});
  noteOpponent(me.uid, queueMode(useGame.getState().casual), opp.uid);
  casualStopLocal();
  useGame.setState({ casual: { ...useGame.getState().casual!, status: 'found' } });
  enterRoom(game, 'p1', me.uid);
}

/** มีคนจับคู่กับเราแล้ว: เข้าห้องเกมเป็น p2 */
async function casualMatched(game: string, uid: string) {
  const c = useGame.getState().casual;
  if (!c || c.uid !== uid || useGame.getState().online) return;
  casualStopLocal();
  useGame.setState({ casual: { ...c, status: 'found' } });
  void transport.removePath(casualFoundPath(uid)).catch(() => {});
  void transport.removePath(casualQueuePath(uid)).catch(() => {});
  void transport.readPath(`${roomPath(game)}/seats/p1`).then((v) => typeof v === 'string' && noteOpponent(uid, queueMode(c), v)).catch(() => {});
  enterRoom(game, 'p2', uid);
}

export function duelSpectate(t: string) {
  const d = useGame.getState().duel;
  const game = d?.room?.tables?.[t]?.game;
  if (!d || !game) return;
  leftGames.delete(game);
  if (onCloudflare) return cfEnter(game, d.uid, true);
  enterRoom(game, 'p1', d.uid, true);
}

/** โต๊ะที่กำลังดวลในห้องที่เปิดให้คนนอกชม (หน้า "ชมการดวล") */
export async function listWatchable(): Promise<WatchEntry[]> {
  if (onCloudflare) return (await cfCall<{ games: WatchEntry[] }>('GET', '/duels/watch')).games;
  return watchEntries(transport, await listRooms(), compatibleVersion);
}

/** โต๊ะที่กำลังดวลของห้องตามรหัส (ห้องที่ไม่แสดงในรายการด้วย) · ชมไม่ได้ = โยนข้อความบอกเหตุผล */
export async function watchableOf(rawCode: string): Promise<WatchEntry[]> {
  if (onCloudflare) return (await cfCall<{ games: WatchEntry[] }>('GET', `/duels/${encodeURIComponent(rawCode.trim().toUpperCase())}/watch`)).games;
  await transport.signIn();
  const code = rawCode.trim().toUpperCase();
  const meta = (await transport.readPath(`${roomPath(code)}/meta`)) as DuelRoom['meta'] | null;
  if (!meta) throw new Error(i18n.t('ไม่พบห้องนี้'));
  if (!watchAllowed(meta)) throw new Error(i18n.t('ห้องนี้ไม่เปิดให้คนนอกเข้าชม'));
  if (!compatibleVersion(meta.version)) throw new Error(i18n.t('ห้องนี้ใช้เกมคนละเวอร์ชัน เข้าชมไม่ได้'));
  return liveTables(transport, { code, ...meta });
}

/** เข้าชมโต๊ะโดยไม่เป็นสมาชิกห้อง (ไม่กินที่ในห้อง ไม่ต้องมีเด็ค) */
export async function watchDuelGame(e: Pick<WatchEntry, 'room' | 'game'>): Promise<boolean> {
  const busy = () => {
    const st = useGame.getState();
    return !!(st.online || st.duel || st.casual);
  };
  if (busy()) return false;
  try {
    if (onCloudflare) {
      const { uid } = await cfCall<{ uid: string }>('GET', `/rooms/${e.game}`);
      if (busy()) return false;
      leftGames.delete(e.game);
      cfEnter(e.game, uid, true);
      return true;
    }
    const uid = await transport.signIn();
    const [meta, tables] = await Promise.all([transport.readPath(`${roomPath(e.room)}/meta`), transport.readPath(`${roomPath(e.room)}/tables`)]);
    if (!watchAllowed(meta as DuelRoom['meta'] | null)) throw new Error(i18n.t('ห้องนี้ไม่เปิดให้คนนอกเข้าชม'));
    if (!Object.values((tables ?? {}) as Record<string, DuelTable | null>).some((tb) => tb?.game === e.game)) throw new Error(i18n.t('การดวลนี้จบแล้ว'));
    const res = await transport.transactPath(watcherPath(e.game), (cur: Record<string, string> | null) => addWatcher(cur, uid, useGame.getState().playerName));
    if (!res.committed) throw new Error(i18n.t('ผู้ชมเต็มแล้ว ({n} คน)', { n: MAX_WATCHERS }));
    // ระหว่างรอเซิร์ฟเวอร์ไปทำอย่างอื่นแล้ว (เข้าห้อง / หาคู่): คืนที่ผู้ชม
    if (busy()) {
      void transport.removePath(watcherPath(e.game, uid)).catch(() => {});
      return false;
    }
    leftGames.delete(e.game);
    enterRoom(e.game, 'p1', uid, true);
    return true;
  } catch (err) {
    useGame.setState({ error: i18n.t('เข้าชมไม่สำเร็จ: {error}', { error: (err as Error).message }) });
    return false;
  }
}

/** รีเฟรชหน้า: กลับเข้าห้องดวลเดิม */
async function resumeDuel() {
  const code = sessionStorage.getItem(DUEL_SESSION);
  if (!code || !onlineAvailable) return;
  let deck: DeckId = 'sd01';
  try {
    deck = localStorage.getItem('bs-lobby-deck') ?? 'sd01';
  } catch {
    /* */
  }
  if (!(await duelJoin(code, deck))) sessionStorage.removeItem(DUEL_SESSION);
}
if (typeof window !== 'undefined') setTimeout(() => void resumeDuel(), 0);

/** รีเฟรชหน้า: กลับเข้าห้องเดิม (ถ้ายังนั่งที่เดิมอยู่) */
async function resumeSession() {
  const raw = sessionStorage.getItem(SESSION);
  if (!raw) return;
  // เซิร์ฟเวอร์ใหม่: เกม Casual / Ranked ที่ยังไม่จบ (เกมของห้องดวลกลับเข้าทาง resumeDuel)
  if (onCloudflare) {
    const cur = await serverCall<{ game: string | null; uid: string }>('GET', '/match/current').catch(() => null);
    if (!cur?.game) return clearSession();
    if (!useGame.getState().online) cfEnter(cur.game, cur.uid, false);
    return;
  }
  if (!firebaseOnline) return;
  try {
    const { code, me, via, seat = 0 } = JSON.parse(raw) as { code: string; me: PlayerId; via: string; seat?: Seat };
    if (via !== transport.name) return;
    const uid = await transport.signIn();
    const info = await transport.readRoom(code);
    if (!info || info.seats[seatKey(me, seat)] !== uid) {
      clearSession();
      return;
    }
    enterRoom(code, me, uid, false, seat);
  } catch {
    clearSession();
  }
}
if (typeof window !== 'undefined') setTimeout(() => void resumeSession(), 0);

/** ผู้เล่นฝั่งหนึ่งในฉากเปิดเกม */
/** เลเวลของเรา (ส่งให้ห้องออนไลน์ / ฉากเปิดเกม) */
const myLevel = () => levelOf(useLevel.getState().exp).level;

export interface IntroSide {
  name: string;
  deck: string;
  /** รูปโปรไฟล์ (รหัสการ์ด) · ไม่มี = หน้าปกเด็ค */
  avatar?: string;
  /** เลเวลผู้เล่น · ไม่มี = ไม่แสดง (บอท / ห้องจากเครื่องเวอร์ชันเก่า) */
  level?: number;
  /** uid ของที่นั่ง (แสดง Player ID) · เล่นเครื่องเดียว = ไม่มี */
  uid?: string;
  /** 2VS2: คนที่สองของทีมฝั่งนี้ */
  mate?: { name: string; avatar?: string; level?: number; uid?: string };
}

/** ฉากเปิดเกม (โยนเหรียญ + เลือกเริ่มก่อน/หลัง) ป้ายเทิร์นที่ 1 ขึ้นเมื่อฉากจบ (introDone) */
function matchIntro(heads: boolean, left: IntroSide, right: IntroSide): Fx[] {
  return [{ id: ++fxSeq, kind: 'intro', heads, left, right }];
}

/**
 * 2VS2 เล่นในเครื่อง (ดวลกับบอท 3 ตัว): เด็คของคนที่สองในแต่ละทีม · null = 1VS1
 * ผู้เล่นอยู่ทีม p1 ที่นั่ง 0 เสมอ (state ในรูปปกติ = มุมของผู้เล่นพอดี ไม่ต้องสลับที่นั่งเพื่อแสดงผล)
 */
let localPartners: Partial<DeckChoice> | null = null;
export function setLocalPartners(p: Partial<DeckChoice> | null): void {
  localPartners = p;
}

function startGame(seed: number, decks: DeckChoice, firstPlayer?: PlayerId, partners: Partial<DeckChoice> | null = null, date?: number, lists?: { p1: string[]; p2: string[] }): GameState {
  return createGame({
    db,
    seed,
    // เด็คที่ไม่มีแล้ว (เช่น เด็คตัวอย่างเดิมจากห้องออนไลน์เก่า) ใช้ Starter Deck 01 แทน
    // เด็คที่จัดเอง/หาไม่เจอ: deckInfo จัดการให้ (หาไม่เจอ = Starter Deck 01)
    decks: lists ?? { p1: expandFoilDeck(deckInfo(decks.p1).entries), p2: expandFoilDeck(deckInfo(decks.p2).entries) },
    // 1VS2: ระบุเด็คคนที่สองแค่ฝั่งเดียว = อีกฝั่งเล่นคนเดียว
    ...(partners
      ? { partnerDecks: Object.fromEntries((['p1', 'p2'] as const).filter((p) => partners[p]).map((p) => [p, expandFoilDeck(deckInfo(partners[p]!).entries)])) }
      : {}),
    ...(firstPlayer ? { firstPlayer } : {}),
    // Draw Step รอผู้เล่นกดจั่วเอง (DrawPrompt) · รีมือก่อนเริ่มเกม (กติกาเอเทอร์นัล Ver.17.0 · MulliganPrompt) ยกเว้นโหมดมีเพื่อนร่วมทีม
    config: { manualDraw: true, mulligan: !partners, ...(date ? { date } : {}) },
  }).state;
}

/** คนชนะการเสี่ยงของรอบออนไลน์ (คำนวณจาก seed ของห้อง: ทั้งสองเครื่องได้ผลเดียวกัน) */
/** หมดเวลาเลือกเริ่มก่อน/หลัง: สุ่มจาก seed (ทุกเครื่องได้ค่าเดียวกัน · คนละบิตกับการเสี่ยง) */
function randomFirst(seed: number): PlayerId {
  let x = (seed ^ 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d) >>> 0;
  x = Math.imul(x ^ (x >>> 12), 0x297a2d39) >>> 0;
  return ((x ^ (x >>> 15)) & 1) === 0 ? 'p1' : 'p2';
}

/** เวลาเลือกเริ่มก่อน/หลัง (ออนไลน์) · ฝั่งที่รอเขียนผลสุ่มแทนหลังหมดเวลา + PREGAME_GRACE_MS (เผื่อคนเลือกเน็ตช้า) */
export const PREGAME_CHOOSE_MS = 10_000;
export const PREGAME_GRACE_MS = 3_000;
/** ออนไลน์: หมดเวลาเลือกเริ่มก่อน/หลัง = สุ่ม (เขียนได้ทุกที่นั่ง: setFirst เขียนเฉพาะตอนยังไม่มีใครเลือก + ค่าสุ่มมาจาก seed จึงตรงกันทุกเครื่อง) */
export function pregameTimeout() {
  const { online, pregame } = useGame.getState();
  if (!online || online.spectator || online.status !== 'choosing' || !online.setup || online.setup.first || pregame?.chosen) return;
  // เซิร์ฟเวอร์ใหม่: เครื่องของคนที่ต้องเลือกสุ่มให้ (เครื่องเงียบ = เซิร์ฟเวอร์สุ่มเอง)
  if (onCloudflare) return void (online.me === pregame?.winner && !online.seat && gameLink?.send({ t: 'first', first: Math.random() < 0.5 ? 'p1' : 'p2' }));
  void transport.setFirst(online.code, online.setup.round, randomFirst(online.setup.seed)).catch(() => {});
}
/** ออนไลน์: คู่แข่งไม่มีการกระทำเกินเวลา = ส่ง concede (timeout) แทนเขา ที่ช่อง action ถัดไป (มีคนเขียนก่อน = เขากลับมาแล้ว ไม่ต้องทำอะไร) */
export function forfeitOpponent() {
  // เซิร์ฟเวอร์ใหม่ตัดสินคนหลุด/หมดเวลาเอง
  if (onCloudflare) return;
  const on = useGame.getState().online;
  if (!on?.setup || on.spectator || on.status !== 'playing') return;
  void transport.pushAction(on.code, on.setup.round, on.applied, { type: 'concede', player: opponentOf(on.me), timeout: true }).catch(() => {});
}
/**
 * คู่แข่งหลุดก่อนได้เล่น (ยังไม่มี action เลย): แรงก์ = คนที่รอชนะและได้ RP (เจ้าของโปรเจกต์กำหนด 2026-12-21 · กันเห็นคู่แข่ง/มือแรกแล้วปิดเกมหนี)
 * คืน false = ไม่นับผล (ไม่ใช่แรงก์ / เขาไม่เคยเข้าห้องเกมจึงยังไม่รับเกม = กฎนับ RP ไม่ได้)
 */
export async function forfeitNoShow(): Promise<boolean> {
  if (onCloudflare) return true;
  const on = useGame.getState().online;
  const ranked = on?.setup?.round === 1 ? on.setup.ranked : undefined;
  if (!on || !ranked || !(await opponentAccepted(transport, ranked, on.uid))) return false;
  const cur = useGame.getState().online;
  // ระหว่างอ่านข้อมูล เขากลับมาเล่นแล้ว (มี action ใหม่) = ไม่ส่งแพ้แทน
  if (cur?.code === on.code && cur.applied === on.applied) forfeitOpponent();
  return true;
}
/** นาฬิกาจับเวลา: เวลาของเราหมด / เกินเพดานเทิร์น = เครื่องเราส่ง concede (timeout) ของตัวเอง */
export function concedeTimeout() {
  const on = useGame.getState().online;
  if (!on?.setup || on.spectator || on.status !== 'playing' || useGame.getState().state.winner) return;
  if (onCloudflare) return void gameLink?.send({ t: 'timeout' }, true);
  void transport.pushAction(on.code, on.setup.round, on.applied, { type: 'concede', player: on.me, timeout: true }).catch(() => {});
}
/** คู่แข่งค้างหน้าต่างเรียงลำดับการ์ด (choice arrange) นานเกิน: เครื่องเราส่ง "ตามลำดับที่แสดง" แทน (AfkWatch · เจ้าของโปรเจกต์กำหนด) */
export function autoArrangeOpponent() {
  const g = useGame.getState();
  const on = g.online;
  if (onCloudflare || !on?.setup || on.spectator || on.status !== 'playing') return;
  const c = (g.truth ?? g.state).choice;
  if (c?.kind !== 'arrange' || c.player !== opponentOf(on.me)) return;
  void transport.pushAction(on.code, on.setup.round, on.applied, { type: 'choose', player: c.player, pick: { order: c.cardIds } }).catch(() => {});
}
/** ผู้เล่นนี้มี action ในรอบนี้แล้วหรือยัง (ยังไม่เคยเลย = หลุดก่อนได้เล่น → ไม่นับผล) */
export function actedInRound(p: PlayerId): boolean {
  if (onCloudflare) return actedSides.has(p);
  const on = useGame.getState().online;
  return !!on?.setup && replayLog?.code === on.code && replayLog.round === on.setup.round && replayLog.actions.some((a) => 'player' in a && a.player === p);
}

function coinWinner(seed: number): PlayerId {
  let x = (seed ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
  return ((x ^ (x >>> 16)) & 1) === 0 ? 'p1' : 'p2';
}

const randomSeed = () => Math.floor(Math.random() * 2 ** 31);

/** ล้างสิ่งที่ผู้เล่นเลือกค้างไว้ทุกครั้งที่ state เปลี่ยน */
const resetUi: Pick<Store, 'selectedHandCard' | 'selectedCores' | 'dragging' | 'play' | 'playCores' | 'attackConfirm' | 'blockConfirm' | 'evolveCard' | 'multi'> = {
  selectedHandCard: null,
  selectedCores: [],
  multi: null,
  dragging: null,
  play: null,
  playCores: null,
  attackConfirm: null,
  blockConfirm: null,
  evolveCard: null,
};

export const useGame = create<Store>((set, get) => {
  const seed = randomSeed();
  const decks: DeckChoice = { p1: 'sd01', p2: 'sd01' };
  const initial = startGame(seed, decks, undefined, null, todayMMDD());
  return {
    state: initial,
    seed,
    history: [],
    error: null,
    decks,
    hideIdleHand: false,
    fixedView: false,
    viewTurn: initial.turnPlayer,
    animations: true,
    holds: {},
    autoPass: true,
    autoDecline: { burst: null, flash: null },
    online: null,
    replay: null,
    screen: 'home',
    setScreen: (screen) => set({ screen }),
    playerName: loadName(),
    setPlayerName: (name) => {
      const clean = name.trim().slice(0, 16) || i18n.t('นักดวล');
      try {
        localStorage.setItem('bs-name', clean);
      } catch {
        /* ไม่มี storage ก็ใช้ชื่อในหน่วยความจำ */
      }
      set({ playerName: clean });
    },
    localInProgress: false,
    botSeat: null,
    botName: null,
    botAvatar: null,
    teamNames: null,
    partnerHandHidden: (() => {
      try {
        return localStorage.getItem('bs-partner-hand') === 'hide';
      } catch {
        return false;
      }
    })(),
    setPartnerHandHidden: (v) => {
      try {
        localStorage.setItem('bs-partner-hand', v ? 'hide' : 'show');
      } catch {
        /* ไม่มี storage ก็จำแค่ในหน่วยความจำ */
      }
      set({ partnerHandHidden: v });
    },
    deckView: 'sd01',
    deckReturn: 'home',
    deckPick: null,
    pregame: null,
    startScripted: (state) => {
      set({ ...resetUi, state, truth: null, history: [], error: null, fx: [], holds: {}, pregame: null, viewTurn: state.turnPlayer, screen: 'game', localInProgress: false });
    },
    startLocal: (decks) => {
      set({ decks });
      get().newGame();
      set({ screen: 'game', localInProgress: true });
    },
    chooseFirst: (goFirst) => {
      const { pregame, online, seed, decks } = get();
      if (!pregame || pregame.chosen) return;
      const first = goFirst ? pregame.winner : opponentOf(pregame.winner);
      sfx('click');
      if (online) {
        if (online.spectator || online.me !== pregame.winner || !online.setup) return;
        if (onCloudflare) gameLink?.send({ t: 'first', first });
        else void transport.setFirst(online.code, online.setup.round, first);
        return;
      }
      // เล่นเครื่องเดียว: สร้างเกมใหม่ด้วย seed เดิมและผู้เริ่มก่อนที่เลือก
      const state = startGame(seed, decks, first, localPartners, todayMMDD());
      set({ ...resetUi, state, truth: null, history: [], pregame: { ...pregame, chosen: first }, viewTurn: state.turnPlayer });
    },
    introDone: (id) => {
      const st = get();
      // ยังรอรีมือ: ป้าย "เทิร์นที่ 1" มาจาก turnStarted หลังทุกคนตัดสินใจ
      if (st.state.mulligan?.length) {
        set({ fx: st.fx.filter((f) => f.id !== id), viewTurn: st.state.turnPlayer });
        return;
      }
      const banner: Fx = { id: ++fxSeq, kind: 'banner', tone: 'turn', title: i18n.t('เทิร์นที่ {n}', { n: 1 }), sub: i18n.t('{player} เริ่มก่อน', { player: who(st.state.turnPlayer) }) };
      set({ fx: [...st.fx.filter((f) => f.id !== id), ...(st.animations ? [banner] : [])], viewTurn: st.state.turnPlayer });
    },
    onlineHost: async (deck, meta) => {
      try {
        const uid = await transport.signIn();
        const code = randomCode();
        const setup: RoomSetup = { round: 1, seed: randomSeed(), date: todayMMDD(), decks: { p1: deckToken(deck), p2: null } };
        const name = get().playerName;
        const roomMeta = { name: meta?.name.trim() || `ห้องของ ${name}`, comment: meta?.comment ?? '', listed: meta?.listed ?? false, createdAt: Date.now() };
        await transport.createRoom(code, { seats: { p1: uid }, setup, names: { p1: name }, meta: roomMeta });
        // เวอร์ชันของเรา: เขียนแยก เขียนไม่ได้ก็เล่นได้ตามเดิม (แค่ตรวจเวอร์ชันไม่ได้)
        void transport.setVersion(code, 'p1', WIRE_VERSION).catch(() => {});
        const av1 = storedAvatar();
        if (av1) void transport.setAvatar(code, 'p1', av1).catch(() => {});
        void transport.setLevel(code, 'p1', myLevel()).catch(() => {});
        // ลงรายการห้อง: ลงไม่ได้ (สิทธิ์ฐานข้อมูล) ก็ยังเข้าด้วยรหัสห้องได้
        if (roomMeta.listed) {
          void transport
            .publishRoom({ code, name: roomMeta.name, comment: roomMeta.comment, host: name, createdAt: roomMeta.createdAt, version: WIRE_VERSION })
            .catch(() => {});
        }
        enterRoom(code, 'p1', uid);
      } catch (e) {
        set({ error: `สร้างห้องไม่สำเร็จ: ${(e as Error).message}` });
      }
    },
    onlineJoin: async (code, deck) => {
      try {
        const uid = await transport.signIn();
        const c = code.trim().toUpperCase();
        // เจ้าของห้องใช้เวอร์ชันที่ engine ไม่ตรงกับเรา (MAJOR ต่างกัน): เล่นด้วยกันจะเดินไม่ตรงกัน ไม่ให้เข้า
        const host = (await transport.readRoom(c))?.versions?.p1;
        if (host && !sameMajor(host, WIRE_VERSION)) {
          set({ error: versionMismatchText(host) });
          return;
        }
        await transport.joinRoom(c, uid, deckToken(deck), get().playerName);
        // ห้องเต็มแล้ว: เอาออกจากรายการห้อง
        void transport.unpublishRoom(c).catch(() => {});
        void transport.setVersion(c, 'p2', WIRE_VERSION).catch(() => {});
        const av2 = storedAvatar();
        if (av2) void transport.setAvatar(c, 'p2', av2).catch(() => {});
        void transport.setLevel(c, 'p2', myLevel()).catch(() => {});
        enterRoom(c, 'p2', uid);
      } catch (e) {
        set({ error: `เข้าห้องไม่สำเร็จ: ${(e as Error).message}` });
      }
    },
    onlineLeave: (opts) => {
      const on = get().online;
      const duel = get().duel;
      if (onCloudflare && on && !on.spectator) {
        void cfLeaveLate(on.code);
        duelLink?.send({ t: 'left', game: on.code }, true);
      }
      stopSync();
      clearSession();
      if (on) leftGames.add(on.code);
      if (onCloudflare) {
        set({ online: null, casual: null, screen: duel || on?.spectator || on?.code.startsWith(CASUAL_PREFIX) ? 'lobby' : 'home', localInProgress: false });
        get().newGame();
        return;
      }
      // Casual / Ranked: ออกกลางเกม = ยอมแพ้ (อีกฝ่ายชนะทันที ไม่ต้องรอตัวจับหลุด) · แรงก์ = รายงานผลแพ้ของเราด้วย
      // (ผู้เล่นรายงาน 86.11.1: กดออกเกมแล้วประวัติไม่ถูกนับ แต้มไม่ลด · ฝั่งชนะรอแล้วแต้มไม่ขึ้น)
      // เกมไม่นับผล (AfkWatch voided) = ห้ามส่งยอมแพ้: เดิมคนที่รอถูกรายงานว่าแพ้แรงก์ ทั้งที่คู่แข่งเป็นฝ่ายหลุด
      if (!opts?.voided && on && !on.spectator && on.setup && on.status === 'playing' && on.code.startsWith(CASUAL_PREFIX) && !(get().truth ?? get().state).winner) {
        void transport.pushAction(on.code, on.setup.round, on.applied, { type: 'concede', player: on.me }).catch(() => {});
        const ranked = on.setup.round === 1 ? on.setup.ranked : undefined;
        if (ranked) void rankedDeps().then((d) => reportLoss(d, ranked)).catch(() => {});
      }
      if (on && !on.spectator) {
        const code = on.code;
        void transport
          .leave(code, seatKey(on.me, on.seat))
          // ผู้เล่นออกครบทุกที่นั่งแล้ว (เกมของโต๊ะจบ): ลบห้องเกมทิ้ง · ห้องที่เข้าด้วยรหัสแบบเดิม (ไม่มีห้องดวล) เจ้าของลบเมื่อออก
          .then(async () => {
            if (!duel && !code.startsWith(CASUAL_PREFIX)) return;
            const seats = await transport.readPath(`rooms/${code}/seats`);
            if (!seats || Object.keys(seats as object).length === 0) await removeRoom(code);
          })
          .catch(() => {});
      }
      // ผู้ชมออกจากเกม: เอาชื่อออกจากรายชื่อผู้ชมทันที (ไม่ต้องรอหลุดการเชื่อมต่อ)
      if (on?.spectator) void transport.removePath(watcherPath(on.code, on.uid)).catch(() => {});
      if (on?.me === 'p1' && !on.spectator && !duel && !on.code.startsWith(CASUAL_PREFIX)) void transport.unpublishRoom(on.code).catch(() => {});
      // ผู้เล่นออกจากเกมของโต๊ะ: โต๊ะกลับไปรอพร้อมใหม่ (ยังนั่งที่เดิม)
      if (duel && on && !on.spectator) {
        void transport
          .transactPath(`rooms/${duel.code}/tables`, (cur: Record<string, DuelTable> | null) => {
            if (!cur) return cur;
            for (const tb of Object.values(cur)) {
              if (tb?.game === on.code) {
                delete tb.game;
                tb.ready = {};
              }
            }
            return cur;
          })
          .catch(() => {});
      }
      const casualGame = !!on?.code.startsWith(CASUAL_PREFIX);
      set({ online: null, casual: null, screen: duel || casualGame || on?.spectator || (on && on.status === 'waiting') ? 'lobby' : 'home', localInProgress: false });
      get().newGame();
    },
    onlineSetDeck: async (deck) => {
      const on = get().online;
      if (!on || on.me !== 'p1' || on.status !== 'waiting') return;
      try {
        if (!(await transport.setHostDeck(on.code, deckToken(deck)))) set({ error: 'เปลี่ยนเด็คไม่ได้: คู่แข่งเข้าที่นั่งแล้ว' });
      } catch (e) {
        set({ error: `เปลี่ยนเด็คไม่สำเร็จ: ${(e as Error).message}` });
      }
    },
    onlineRematch: () => {
      const on = get().online;
      if (!on || on.spectator || on.me !== 'p1' || !on.setup) return;
      // รอบใหม่: โยนเหรียญและเลือกผู้เริ่มก่อนใหม่ (ไม่เอา first ของรอบก่อน)
      // Team Battle: เก็บเด็คของคนที่สองไว้ด้วย ไม่งั้นรอบใหม่กลายเป็น 1VS1
      void transport.setSetup(on.code, { round: on.setup.round + 1, seed: randomSeed(), date: todayMMDD(), decks: on.setup.decks, ...(on.setup.partnerDecks ? { partnerDecks: on.setup.partnerDecks } : {}), ...(on.setup.clock ? { clock: on.setup.clock } : {}) });
    },
    fx: [{ id: ++fxSeq, kind: 'banner', tone: 'turn', title: i18n.t('เทิร์นที่ {n}', { n: 1 }), sub: i18n.t('เริ่มเกม') }],
    selectedHandCard: null,
    burstPick: null,
    selectedCores: [],
    multi: null,
    dragging: null,
    play: null,
    playCores: null,
    attackConfirm: null,
    blockConfirm: null,
    alloc: null,
    allocAdd(cardId, delta) {
      const { state } = get();
      const c = state.choice;
      if (c?.kind !== 'distribute' || !mine(c.player) || !c.candidates.includes(cardId)) return;
      const n = { ...allocOf(get()) };
      const sum = Object.values(n).reduce((a, b) => a + b, 0);
      const cur = n[cardId] ?? 0;
      const next = Math.max(0, Math.min(c.caps[cardId] ?? 0, cur + delta, cur + (c.total - sum)));
      if (next === cur) return;
      sfx('click');
      n[cardId] = next;
      set({ alloc: { key: distributeKey(c), n } });
    },
    allocClear() {
      set({ alloc: null });
    },
    picked: null,
    togglePick(cardId) {
      const c = get().state.choice;
      if (c?.kind !== 'multiCard' || !mine(c.player) || !c.candidates.includes(cardId)) return;
      const ids = pickedOf(get());
      // ฟง-นีด: เลือกได้จนกว่าค่ารวมจะเกินงบ
      const fits = (list: string[]) => (c.budget ? list.reduce((n, x) => n + (c.budget!.values[x] ?? 0), 0) <= c.budget.max : list.length <= c.count);
      const next = ids.includes(cardId) ? ids.filter((x) => x !== cardId) : fits([...ids, cardId]) ? [...ids, cardId] : ids;
      if (next === ids) return;
      sfx('click');
      set({ picked: { key: multiCardKey(c), ids: next } });
    },
    clearPicks() {
      set({ picked: null });
    },
    duel: null,
    casual: null,
    evolveCard: null,
    hovered: null,
    handPeek: null,
    pinned: null,
    inspectLines: null,
    trashView: null,
    trashViewPartner: false,
    trashFan: null,
    shownFan: null,
    truth: null,
    handDrag: null,
    handOrder: {},
    braveDrag: null,
    imagineLink: null,
    adventPick: null,
    adventTarget: null,
    adventFanHost: null,
    startAdvent(cardId) {
      const { state } = get();
      const owner = state.cards[cardId]?.owner;
      if (!owner || !adventUsable(state, db, owner, cardId)) return;
      // เลือกร่างต้นบนสนามเสมอ (เป้าเดียวก็เลือก) → ปุ่ม ADVENT บนการ์ด = ยืนยัน
      set({ adventPick: cardId, adventTarget: null, selectedHandCard: null, pinned: null });
    },
    confirmAdvent() {
      const { adventPick: ap, adventTarget: tg, state, dispatch } = get();
      set({ adventPick: null, adventTarget: null });
      const owner = ap ? state.cards[ap]?.owner : undefined;
      if (ap && tg && owner && adventUsable(state, db, owner, ap) && adventTargets(state, db, owner, ap).includes(tg)) dispatch({ type: 'advent', player: owner, cardId: ap, targetId: tg });
    },
    cancelAdvent() {
      set({ adventPick: null, adventTarget: null });
    },
    burstDrag: null,
    fanArmed: null,

    braveDragFrom: null,
    startBraveDrag: (cardId, from) => set({ braveDrag: cardId, braveDragFrom: from ?? null, selectedHandCard: null, selectedCores: [] }),
    endBraveDrag: () => set({ braveDrag: null, braveDragFrom: null }),
    dropBrave(on) {
      const { braveDrag, braveDragFrom, state, dispatch, fx } = get();
      set({ braveDrag: null, braveDragFrom: null });
      if (!braveDrag || isFxBlocking(fx)) return;
      const player = state.cards[braveDrag]!.owner;
      if (on !== 'field') {
        if (on === braveDragFrom) return;
        // อิมาจินที่ยังมีฝั่งว่าง: ลากไปวางบนสปิริตอีกตัวที่เข้าเงื่อนไขฝั่งนั้น = รวมร่างเพิ่มอีกฝั่ง (ผู้รวมร่างเดิมอยู่ต่อ · ผู้เล่นแจ้ง 86.8.6: ลากแล้วย้ายออกจากตัวเดิม รวมร่าง 2 ตัวไม่ได้)
        const im = state.cards[braveDrag]!.imagine;
        if (im && (im.right || im.left) && !(im.right && im.left)) {
          const free = im.right ? 'left' : 'right';
          if (imagineOptions(state, db, braveDrag).some((o) => o.hostId === on && o.side === free)) {
            dispatch({ type: 'brave', player, braveId: braveDrag, hostId: on, side: free });
            return;
          }
        }
        // อิมาจิน: ลากผู้รวมร่างไปวางบนสปิริตอีกตัว (ไม่มีฝั่งว่างที่เข้าเงื่อนไข) = ย้ายฝั่งนั้นไปตัวนั้น
        const side = braveDragFrom ? imagineSide(state, braveDrag, braveDragFrom) : undefined;
        dispatch({ type: 'brave', player, braveId: braveDrag, hostId: on, ...(side ? { side } : {}) });
        return;
      }
      const fromHost = braveDragFrom ?? braveHostOf(state, braveDrag);
      if (!fromHost) return;
      // อิมาจินเบรฟที่ยังรวมร่างอีกฝั่ง: แยกร่างฝั่งนี้ไม่ต้องวางคอร์
      const im = state.cards[braveDrag]!.imagine;
      if (im?.right && im.left) {
        dispatch({ type: 'brave', player, braveId: braveDrag, hostId: null, from: fromHost });
        return;
      }
      const placement = separatePlacement(state, braveDrag);
      if (!placement) {
        sfx('error');
        set({ error: 'Core ในรีเสิร์ฟไม่พอวางบนเบรฟที่แยกร่าง' });
        return;
      }
      dispatch({ type: 'brave', player, braveId: braveDrag, hostId: null, placement });
    },

    startHandDrag(cardId) {
      set({ handDrag: cardId, selectedHandCard: null, selectedCores: [] });
    },
    endHandDrag: () => set({ handDrag: null }),
    reorderHand(player, shown, cardId, index) {
      const rest = shown.filter((id) => id !== cardId);
      rest.splice(Math.max(0, Math.min(rest.length, index)), 0, cardId);
      setPrefs({ handSort: 'manual' });
      set({ handOrder: { ...get().handOrder, [player]: rest }, handDrag: null });
    },
    dropHand(on, index = 0) {
      const { handDrag, state, openPlay, dispatch, fx } = get();
      set({ handDrag: null });
      if (!handDrag || isFxBlocking(fx)) return;
      if (on === 'burst') {
        if (canDropBurst(state, handDrag)) dispatch({ type: 'setBurst', player: state.cards[handDrag]!.owner, cardId: handDrag });
        return;
      }
      const a = handFieldActions(state, handDrag)[index];
      if (a?.kind === 'advent') return get().startAdvent(handDrag);
      if (a) openPlay(handDrag, a.kind, a.timing);
    },

    newGame() {
      const seed = randomSeed();
      const state = startGame(seed, get().decks, undefined, localPartners, todayMMDD());
      const d = get().decks;
      // ดวลกับบอท: ชื่อเรา / ชื่อและรูปของบอท · สองคนเครื่องเดียว: ผู้เล่น 1 / 2
      const { botSeat, botName, botAvatar, playerName } = get();
      const side = (p: PlayerId): IntroSide =>
        botSeat
          ? p === botSeat
            ? { name: botName ?? i18n.t('บอท'), deck: d[p], ...(botAvatar ? { avatar: botAvatar } : {}) }
            : { name: playerName, deck: d[p], avatar: storedAvatar(), level: myLevel() }
          : p === 'p1'
            ? { name: i18n.t('ผู้เล่น 1'), deck: d.p1, avatar: storedAvatar() }
            : { name: i18n.t('ผู้เล่น 2'), deck: d.p2 };
      const teamNames = get().teamNames;
      const withMate = (p: PlayerId): IntroSide => ({ ...side(p), ...(localPartners?.[p] && teamNames?.[p] ? { mate: { name: teamNames[p] } } : {}) });
      const fx: Fx[] = get().animations ? matchIntro(true, withMate('p1'), withMate('p2')) : [];
      // คนชนะการเสี่ยง = ผู้เริ่มก่อนชั่วคราวที่ seed สุ่มได้ (ไม่มีแอนิเมชัน = ใช้ตามนั้นเลย)
      set({ pregame: { winner: state.turnPlayer, chosen: get().animations ? null : state.turnPlayer } });
      set({ ...resetUi, state, truth: null, seed, history: [], error: null, pinned: null, hovered: null, fx, viewTurn: state.turnPlayer });
    },

    setDeck(player, deck) {
      set({ decks: { ...get().decks, [player]: deck } });
      get().newGame();
    },

    dispatch(action) {
      // ดู Replay: กดอะไรบนกระดานไม่ได้
      if (get().replay) return false;
      const on = get().online;
      if (!on) {
        if (tutorialHooks && !tutorialHooks.guard(action)) {
          sfx('error');
          return false;
        }
        const ok = get().applyLocal(action);
        if (ok) tutorialHooks?.after(action);
        return ok;
      }
      // ออนไลน์: ตรวจในเครื่องก่อน แล้วส่งเข้าห้อง (ทั้งสองเครื่องทำ action เมื่อได้รับกลับมาตามลำดับ)
      if (on.status !== 'playing') {
        set({ error: 'รอคู่แข่งเข้าห้องก่อน' });
        return false;
      }
      if (action.player !== on.me) {
        sfx('error');
        set({ error: 'ยังไม่ถึงตาคุณ' });
        return false;
      }
      // ส่งไปแล้วยังไม่ได้คำตอบ (กดซ้ำ) / สายหลุด: ไม่ส่งซ้อน
      if (onCloudflare && useNet.getState().pendingSince !== null) return false;
      if (onCloudflare && !gameLink?.connected) {
        sfx('error');
        set({ error: 'ยังต่อเซิร์ฟเวอร์ไม่ได้ รอสักครู่แล้วลองใหม่' });
        return false;
      }
      const { truth, state } = get();
      const list: Action[] = [];
      let base = truth ?? state;
      // Team Battle: action ของเครื่องนี้ = ที่นั่งของเรา
      const seated = (a: Action): Action => (on.seat ? { ...a, seat: on.seat } : a);
      if (truth) {
        const moves = netMoves(truth, state);
        if (moves.length > 0) list.push(seated({ type: 'moveCores', player: truth.turnPlayer, moves }));
      }
      if (!(action.type === 'moveCores' && action.moves.length === 0)) list.push(seated(action));
      for (const a of list) {
        const r = applyAction(base, a, db);
        if (!r.ok) {
          sfx('error');
          set({ error: r.error.message });
          return false;
        }
        base = r.state;
      }
      if (list.length === 0) {
        set({ ...resetUi, state: truth ?? state, truth: null });
        return true;
      }
      void sendActions(list);
      return true;
    },

    applyLocal(action, opts = {}) {
      const silent = !!opts.silent;
      const { truth, state: view } = get();
      // มีการจัด Core ค้างอยู่: ยืนยันการจัดก่อน แล้วค่อยทำ action
      const state = truth ?? view;
      let base = state;
      const pre: GameEvent[] = [];
      if (truth) {
        const moves = netMoves(truth, view);
        if (moves.length > 0) {
          const r = applyAction(truth, { type: 'moveCores', player: truth.turnPlayer, moves }, db);
          if (!r.ok) {
            set({ error: r.error.message });
            return false;
          }
          base = r.state;
          pre.push(...r.events);
        }
      }
      const result = action.type === 'moveCores' && action.moves.length === 0 ? { ok: true as const, state: base, events: [] } : applyAction(base, action, db);
      if (!result.ok) {
        if (opts.remote) {
          console.warn('online: action ใช้ไม่ได้', action, result.error);
          return false;
        }
        sfx('error');
        set({ error: result.error.message });
        return false;
      }
      const events = [...pre, ...result.events];
      if (!CHAIN_CONTINUES.has(action.type)) chainFloor = base.log.length;
      // ออนไลน์: Auto Pass เปิดเสมอ (ทั้งสองเครื่องต้องเดิน state เหมือนกัน)
      const next = asMySeat(get().autoPass || get().online || get().replay ? autoAdvance(result.state, events) : result.state);
      get().present(state, next, events, action, silent);
      return true;
    },

    present(state, next, events, action, silent = false) {
      const animate = get().animations && !silent;
      const { history } = get();
      const rects = animate ? snapRects() : {};
      const coreRects = animate ? snapCores() : new Map();
      const newFx = eventsToFx(events, next, state, rects, action.type === 'choose' ? action.pick : undefined);
      const peek = handPeekOf(events, state, next);
      // ไม่มีแอนิเมชัน (ปิดแอนิเมชัน / เล่นซ้ำแบบเงียบตอนกลับเข้าห้อง) แต่เกมจบใน action นี้ = ยังต้องขึ้นหน้าผลการดวล
      // ไม่งั้นค้างอยู่ที่ "🏆 ชนะ!" ออกไม่ได้ (ผู้เล่นรายงาน 86.3.0: มือถือ Android โหลดแท็บใหม่ระหว่างเกมจบ)
      const fx = animate ? [...get().fx, ...newFx] : next.winner && !state.winner ? newFx.filter((f) => f.kind === 'result').map((f) => ({ ...f, delay: 0 })) : [];
      let holds: Record<string, Hold> = {};
      if (animate) {
        setFxRate(paceOf(fx));
        playFxSounds(newFx);
        // มุมมองสลับฝั่งเมื่อเปลี่ยนเทิร์น: ไม่ให้ Core ทั้งกระดานบินข้ามฝั่ง
        // ออนไลน์กระดานไม่พลิกฝั่ง: Core บินตามปกติแม้เปลี่ยนเทิร์น
        const flipped = !get().online && !get().fixedView && !viewHeld(fx) && next.turnPlayer !== get().viewTurn;
        const delays = coreDelays(state, next, newFx, events);
        // กติกา 16 Seal: ฉาก Seal พาโซลคอร์ไปช่องไลฟ์เอง = ไม่บินจากการ์ดซ้ำ แต่ซ่อนแล้วโผล่ที่ช่องไลฟ์ตอนผนึกลง (delays)
        for (const e of events) {
          if (e.type !== 'sealed') continue;
          for (const id of next.players[e.player].life) if (next.cores[id]?.isSoul && !state.players[e.player].life.includes(id)) coreRects.delete(id);
        }
        // จำเวลาโผล่ของ Core เกิดใหม่ไว้ เผื่อกระดานพลิกทีหลัง
        const now = fxNow();
        for (const [id, d] of delays) if (!state.cores[id]) coreAppearAt.set(id, now + d);
        if (!flipped) primeCoreMotion(coreRects, delays);
        // กระดานพลิก: ไม่ให้ Core บิน แต่ Core ที่เกิดใหม่ (Core Step) ยังโผล่ตามจังหวะ
        else primeCoreMotion(new Map(), new Map([...delays].filter(([id]) => !state.cores[id])));
        holds = { ...get().holds, ...computeHolds(state, next, events, delays) };
      }
      else if (!silent && events.length > 0) sfx('click');
      const c = next.choice;
      const preselect =
        c?.kind === 'payCost'
          ? next.players[c.player].reserve.filter((id) => !next.cores[id]!.isSoul).slice(0, c.cost)
          : c?.kind === 'placeCores'
            ? [...next.players[c.player].reserve].sort((a, b) => Number(next.cores[a]!.isSoul) - Number(next.cores[b]!.isSoul)).slice(0, c.min)
            : [];
      // กระดานพลิกเมื่อแอนิเมชันที่กำลังเล่นจบแล้ว (ดู settleView)
      const viewTurn = viewHeld(fx) ? get().viewTurn : next.turnPlayer;
      set({ ...resetUi, state: next, truth: null, history: [...history, state].slice(-100), error: null, fx, holds, selectedCores: preselect, viewTurn, ...(peek ? { handPeek: peek } : {}) });
    },

    confirmCores() {
      const { truth, state, dispatch } = get();
      if (!truth) return;
      dispatch({ type: 'moveCores', player: state.turnPlayer, moves: [] });
    },
    cancelCores() {
      const { truth } = get();
      if (truth) set({ ...resetUi, state: truth, truth: null });
    },

    undo() {
      if (get().truth) return get().cancelCores();
      const { history } = get();
      const prev = history.at(-1);
      if (!prev) return;
      set({ ...resetUi, state: prev, truth: null, history: history.slice(0, -1), error: null, fx: [], viewTurn: prev.turnPlayer });
    },

    clearError: () => set({ error: null }),
    toggleHideIdleHand: () => set((s) => ({ hideIdleHand: !s.hideIdleHand })),
    toggleFixedView: () => set((s) => ({ fixedView: !s.fixedView })),
    toggleAnimations: () => set((s) => ({ animations: !s.animations, fx: [] })),
    cutIn: cutInMode,
    setCutIn: (mode) => {
      cutInMode = mode;
      try {
        localStorage.setItem('bs-cutin', mode);
      } catch {
        /* ไม่มีที่เก็บ: ใช้ได้แค่รอบนี้ */
      }
      set({ cutIn: mode });
    },
    toggleAutoPass: () => set((s) => ({ autoPass: !s.autoPass })),
    setAutoDecline: (kind, value) => set((s) => ({ autoDecline: { ...s.autoDecline, [kind]: value } })),
    dismissFx: (id) => set((s) => settleView(s, s.fx.filter((f) => f.id !== id))),
    showFx: (id) => set((s) => settleView(s, s.fx.map((f) => (f.id === id && 'delay' in f ? { ...f, delay: 0 } : f)))),
    skipFx: () => {
      cancelSfx();
      set({ holds: {} });
      set((s) =>
        settleView(
          s,
          s.fx
            .filter((f) => (f.kind === 'banner' && (f.tone === 'win' || f.tone === 'turn')) || f.kind === 'result' || (f.kind === 'intro' && !s.pregame?.chosen))
            .map((f) => (f.kind === 'banner' || f.kind === 'result' ? { ...f, delay: 0 } : f)),
        ),
      );
    },

    hover: (cardId) => {
      if (cardId && cardId !== get().hovered) sfx('hover');
      set({ hovered: cardId });
    },
    pin: (cardId) => set({ pinned: cardId }),
    openTrash: (player) => set({ trashView: player }),

    clickHandCard(cardId) {
      const { state, selectedHandCard, choose } = get();
      togglePinned(cardId);
      if (isChoiceCandidate(state, cardId)) return choose(cardId);
      // เลือกหลายใบทีเดียว: คลิก = เลือก/ยกเลิก
      if (isMultiCardCandidate(state, cardId)) return get().togglePick(cardId);
      if (state.choice) return;
      const owner = state.cards[cardId]!.owner;
      if (!mine(owner)) return;
      const canPlay = inMain(state)
        ? owner === state.turnPlayer
        : flashPlayer(state) === owner && (handMagicTimings(state, cardId).includes('flash') || canQuickSummon(state, cardId));
      // เล่นตอนนี้ไม่ได้ก็ยังเปิดเมนูได้ (บอกว่าใช้ตอนนี้ไม่ได้)
      set({ selectedHandCard: selectedHandCard === cardId ? null : cardId, selectedCores: canPlay ? [] : get().selectedCores });
    },

    openPlay: (cardId, kind, timing, braveOnto, picks) => {
      sfx('click');
      if (kind === 'summon') {
        const { state } = get();
        const owner = state.cards[cardId]?.owner;
        const fromHand = !!owner && !state.players[owner].trashCards.includes(cardId);
        const base = { cardId, kind, timing, ...(braveOnto ? { braveOnto } : {}) };
        // BS30 พิทาย่า: เลือกสปิริตของเราที่จะทำลายเพื่อลดคอสต์บนกระดานก่อน (มีตัวให้เลือก)
        if (!picks?.destroy && fromHand && (summonDestroyReduce(state, db, owner!, cardId)?.candidates.length ?? 0) > 0) {
          set({ quickExhaustPick: { ...base, picked: [], mode: 'destroy' }, play: null, playCores: null, selectedHandCard: null, pinned: null });
          return;
        }
        // BS30 คราวน์-เครน: อัญเชิญการ์ด Quick ในแอทแท็คสเต็ป = เลือกสปิริตของคู่แข่งที่จะเสื่อมสภาพบนกระดานก่อน
        if (!picks?.exhaust && fromHand && (quickSummonExhaust(state, db, owner!, cardId)?.need ?? 0) > 0) {
          set({ quickExhaustPick: { ...base, picked: [], mode: 'exhaust' }, play: null, playCores: null, selectedHandCard: null, pinned: null });
          return;
        }
      }
      set({
        play: { cardId, kind, timing, ...(braveOnto ? { braveOnto } : {}), ...(picks?.exhaust ? { quickExhaust: picks.exhaust } : {}), ...(picks?.destroy && picks.destroy.length > 0 ? { destroyForReduction: picks.destroy } : {}) },
        quickExhaustPick: null,
        selectedHandCard: null,
      });
    },
    quickExhaustPick: null,
    pickQuickExhaust(target) {
      const { quickExhaustPick: q, state } = get();
      if (!q) return;
      const owner = state.cards[q.cardId]?.owner;
      if (!owner) return;
      if (q.mode === 'destroy') {
        const sdr = summonDestroyReduce(state, db, owner, q.cardId);
        if (!sdr?.candidates.includes(target)) return;
        sfx('click');
        // แตะซ้ำ = เอาออก · ครบ max แล้วแตะตัวใหม่ = ไม่เพิ่ม
        const picked = q.picked.includes(target) ? q.picked.filter((x) => x !== target) : q.picked.length < sdr.max ? [...q.picked, target] : q.picked;
        set({ quickExhaustPick: { ...q, picked } });
        return;
      }
      const qx = quickSummonExhaust(state, db, owner, q.cardId);
      if (!qx || !qx.candidates.includes(target) || q.picked.includes(target)) return;
      const picked = [...q.picked, target];
      sfx('click');
      if (picked.length >= qx.need) get().openPlay(q.cardId, q.kind, q.timing, q.braveOnto, { exhaust: picked, destroy: [] });
      else set({ quickExhaustPick: { ...q, picked } });
    },
    confirmPrePick() {
      const q = get().quickExhaustPick;
      if (q?.mode === 'destroy') get().openPlay(q.cardId, q.kind, q.timing, q.braveOnto, { destroy: q.picked });
    },
    cancelQuickExhaust() {
      set({ quickExhaustPick: null });
    },
    repickQuickExhaust() {
      const p = get().play;
      if (!p) return;
      const mode = p.destroyForReduction || !p.quickExhaust ? 'destroy' : 'exhaust';
      set({ play: null, playCores: null, quickExhaustPick: { cardId: p.cardId, kind: p.kind, timing: p.timing, ...(p.braveOnto ? { braveOnto: p.braveOnto } : {}), picked: mode === 'destroy' ? (p.destroyForReduction ?? []) : [], mode } });
    },
    closePlay: () => set({ play: null, playCores: null }),
    setPlayCores: (v) => set({ playCores: v }),
    togglePlayNexus(cardId) {
      const pc = get().playCores;
      const nx = pc?.nexus;
      if (!pc || !nx || !nx.pickable.includes(cardId)) return;
      const picked = nx.picked.includes(cardId) ? nx.picked.filter((id) => id !== cardId) : nx.picked.length < nx.max ? [...nx.picked, cardId] : nx.picked;
      if (picked === nx.picked) return;
      sfx('core');
      set({ playCores: { ...pc, nexus: { ...nx, picked, touched: true } } });
    },
    cyclePlayCore(coreId) {
      const pc = get().playCores;
      if (!pc || !pc.pool.includes(coreId)) return;
      const marks = { ...pc.marks };
      const cur = marks[coreId];
      if (!cur) marks[coreId] = 'pay';
      else if (cur === 'pay' && pc.allowPlace && !pc.payOnly?.includes(coreId)) marks[coreId] = 'place';
      else delete marks[coreId];
      sfx('core');
      set({ playCores: { ...pc, marks, manual: true } });
    },
    confirmAttack(ok) {
      const id = get().attackConfirm;
      set({ attackConfirm: null });
      if (!ok || !id) return;
      const { state, dispatch } = get();
      const card = state.cards[id];
      // Double Drive: ตัวที่โจมตีต่อได้อีกครั้งเสื่อมสภาพอยู่ (canAttackWith ตรวจ attackAgain · ผู้เล่นรายงาน 86.8.5: กดยืนยันแล้วไม่โจมตี)
      if (card && state.phase === 'attack' && !state.battle && card.owner === state.turnPlayer && canAttackWith(state, db, id)) {
        dispatch({ type: 'declareAttack', player: card.owner, attackerId: id });
      }
    },
    confirmBlock(ok) {
      const id = get().blockConfirm;
      set({ blockConfirm: null });
      if (!ok || !id) return;
      const { state, dispatch } = get();
      const card = state.cards[id];
      if (card && state.battle?.step === 'declareBlock' && card.owner !== state.turnPlayer && blockCandidates(state).includes(id)) {
        dispatch({ type: 'declareBlock', player: card.owner, blockerId: id });
      }
    },
    openEvolve: (cardId) => set({ evolveCard: cardId, selectedHandCard: null, selectedCores: [] }),
    closeEvolve: () => set({ evolveCard: null, selectedCores: [] }),
    confirmEvolve() {
      const { state, evolveCard, selectedCores, dispatch } = get();
      if (!evolveCard || selectedCores.length === 0) return;
      dispatch({ type: 'evolve', player: state.cards[evolveCard]!.owner, cardId: evolveCard, cores: selectedCores });
    },
    choose(pick) {
      const { state, dispatch } = get();
      // U Hand: การเลือกเบิร์สครั้งถัดไปเริ่มที่เบิร์สที่เซ็ทเสมอ
      if (get().burstPick) set({ burstPick: null });
      if (state.choice) dispatch({ type: 'choose', player: state.choice.player, pick });
    },

    multiToggle(cardId) {
      const { state } = get();
      const c = state.choice;
      if (c?.kind !== 'multiSummon' || !c.candidates.includes(cardId)) return;
      const m = get().multi ?? EMPTY_MULTI;
      if (m.phase !== 'pick') return;
      if (m.picks.includes(cardId)) {
        set({ multi: { ...m, picks: m.picks.filter((id) => id !== cardId) } });
        return;
      }
      // ใบใน extra (ฟรอมาจ) ไม่นับใน max
      if (c.max !== null && !c.extra?.includes(cardId) && m.picks.filter((id) => !c.extra?.includes(id)).length >= c.max) return;
      // คอสต์รวมไม่เกินงบ (ไชนิ่ง-ริวแมน / ยาคุโมะ / อิชู-บารัม)
      if (c.costBudget !== undefined) {
        const cost = (id: string) => (c.zoneCost ? baseCost(state, db, id) : db.get(state.cards[id]!.cardNo).cost);
        if (m.picks.reduce((n, id) => n + cost(id), 0) + cost(cardId) > c.costBudget) return;
      }
      sfx('click');
      set({ multi: { ...m, picks: [...m.picks, cardId] } });
    },
    multiNext() {
      const { state, selectedCores, choose } = get();
      const c = state.choice;
      if (c?.kind !== 'multiSummon') return;
      const m = get().multi ?? EMPTY_MULTI;
      // เตรียมใบที่ i: Core ที่วางไว้เดิม หรือเลือกอัตโนมัติตามจำนวนขั้นต่ำ
      const enter = (mm: MultiPlan, i: number) => {
        const id = mm.picks[i]!;
        const prev = mm.plans[id];
        const used = Object.entries(mm.plans).flatMap(([k, p]) => (k !== id && 'cores' in p ? p.cores : []));
        const at = { ...mm, phase: 'place' as const, index: i };
        const cores = multiNeedsHost(state, at)
          ? []
          : prev && 'cores' in prev
            ? prev.cores
            : autoCores(state, c.player, summonMinCores(state, db, id) + multiTax(state, id), used);
        set({ multi: at, selectedCores: cores });
      };
      if (m.phase === 'pick') {
        if (m.picks.length === 0) return;
        enter(m, 0);
        return;
      }
      const cur = m.picks[m.index]!;
      const plans = { ...m.plans };
      if (!multiNeedsHost(state, m)) plans[cur] = { cores: [...selectedCores] };
      const next = { ...m, plans };
      if (m.index + 1 < m.picks.length) {
        enter(next, m.index + 1);
        return;
      }
      const summons = m.picks.map((id) => {
        const p = plans[id]!;
        return 'host' in p ? { cardId: id, braveOnto: p.host } : { cardId: id, cores: p.cores };
      });
      choose({ summons });
    },
    multiBack() {
      const { state } = get();
      const m = get().multi;
      if (state.choice?.kind !== 'multiSummon' || !m || m.phase !== 'place') return;
      if (m.index === 0) {
        set({ multi: { ...m, phase: 'pick' }, selectedCores: [] });
        return;
      }
      const prev = m.picks[m.index - 1]!;
      const p = m.plans[prev];
      set({ multi: { ...m, index: m.index - 1 }, selectedCores: p && 'cores' in p ? p.cores : [] });
    },
    multiAsSpirit() {
      const { state } = get();
      const m = get().multi;
      const cur = multiCurrent(state, m);
      if (!cur || !m) return;
      const used = multiAssigned(state, m);
      const plans = { ...m.plans };
      delete plans[cur];
      set({
        multi: { ...m, plans, asSpirit: [...m.asSpirit, cur] },
        selectedCores: autoCores(state, state.choice!.player, summonMinCores(state, db, cur) + multiTax(state, cur), used),
      });
    },
    autoSelectCores(n) {
      const { state, multi } = get();
      const c = state.choice;
      if (!c) return;
      set({ selectedCores: autoCores(state, c.player, n, multiAssigned(state, multi)) });
    },

    toggleCore(coreId) {
      const { state, selectedCores, evolveCard } = get();
      if (!canSelectCore(state, evolveCard, coreId, get().multi)) return;
      set({
        selectedCores: selectedCores.includes(coreId) ? selectedCores.filter((id) => id !== coreId) : [...selectedCores, coreId],
        selectedHandCard: null,
      });
    },
    clearCores: () => set({ selectedCores: [] }),

    startDrag(coreId) {
      const { state, selectedCores } = get();
      if (!canMoveCore(state, coreId)) return;
      set({ dragging: selectedCores.includes(coreId) ? selectedCores : [coreId], selectedHandCard: null });
    },
    endDrag: () => set({ dragging: null }),

    moveCoresTo(to) {
      const { state, truth, dragging, selectedCores } = get();
      const cores = (dragging ?? selectedCores).filter((id) => canMoveCore(state, id) && !alreadyAt(state, id, to));
      if (cores.length === 0) return set({ dragging: null });
      if ('cardId' in to && !state.players[state.turnPlayer].field.includes(to.cardId)) return set({ dragging: null });
      // จัดในภาพร่าง: ยังไม่ตรวจสูญสลาย จนกว่าจะยืนยัน (หรือทำ action อื่น)
      const view = draftMove(state, cores, to);
      const base = truth ?? state;
      const changed = netMoves(base, view).length > 0;
      if (changed) sfx('core');
      if (get().animations) primeCoreMotion(snapCores());
      set({ state: changed ? view : base, truth: changed ? base : null, selectedCores: [], dragging: null, error: null });
    },

    draftCores(moves) {
      const { state, truth } = get();
      // ย้ายไม่ได้แม้เม็ดเดียว = ไม่ทำเลย (กันได้ครึ่งเดียว เช่น โซลคอร์ออกแต่คอร์เติมไม่มา)
      if (moves.length === 0 || moves.some((m) => !canMoveCore(state, m.coreId))) return;
      const view = moves.reduce((s, m) => draftMove(s, [m.coreId], m.to), state);
      const base = truth ?? state;
      const changed = netMoves(base, view).length > 0;
      sfx('core');
      if (get().animations) primeCoreMotion(snapCores());
      set({ state: changed ? view : base, truth: changed ? base : null, selectedCores: [], dragging: null, error: null });
    },

    clickFieldCard(cardId) {
      const { state, selectedCores, moveCoresTo, dispatch, evolveCard, choose } = get();
      const card = state.cards[cardId]!;
      const def = db.get(card.cardNo);
      // BS30 คราวน์-เครน: กำลังเลือกสปิริตของคู่แข่งที่จะเสื่อมสภาพ · ตัวที่เลือกได้ = เลือก · การ์ดอื่น = ดูการ์ดตามปกติ
      {
        const q = get().quickExhaustPick;
        if (q) {
          const owner = state.cards[q.cardId]?.owner;
          const cands = !owner ? [] : q.mode === 'destroy' ? (summonDestroyReduce(state, db, owner, q.cardId)?.candidates ?? []) : (quickSummonExhaust(state, db, owner, q.cardId)?.candidates ?? []);
          if (cands.includes(cardId)) return get().pickQuickExhaust(cardId);
          togglePinned(cardId);
          return;
        }
      }
      // BS30 Advent: กำลังเลือกร่างต้น · คลิกร่างต้นที่ตรงเงื่อนไข = ขึ้นปุ่ม ADVENT (คลิกซ้ำ = ยืนยัน) · การ์ดอื่น = ดูการ์ดตามปกติ
      {
        const ap = get().adventPick;
        if (ap) {
          const owner = state.cards[ap]?.owner;
          if (owner && adventUsable(state, db, owner, ap) && adventTargets(state, db, owner, ap).includes(cardId)) {
            if (get().adventTarget === cardId) return get().confirmAdvent();
            set({ adventTarget: cardId });
            return;
          }
          togglePinned(cardId);
          return;
        }
      }
      togglePinned(cardId);

      if (isChoiceCandidate(state, cardId)) return choose(cardId);
      // เลือกหลายใบทีเดียว: คลิก = เลือก/ยกเลิก
      if (isMultiCardCandidate(state, cardId)) return get().togglePick(cardId);
      // แบ่งคอร์ที่จะส่งออก: คลิก = +1 เม็ด
      if (isDistributeCandidate(state, cardId)) return get().allocAdd(cardId, 1);
      // อัญเชิญหลายใบ: Brave ที่กำลังจัด → คลิกสปิริตที่จะรวมร่าง
      {
        const m = get().multi;
        const cur = multiCurrent(state, m);
        if (cur && multiNeedsHost(state, m) && multiHosts(state, m, cur).includes(cardId)) {
          set({ multi: { ...m!, plans: { ...m!.plans, [cur]: { host: cardId } } } });
          get().multiNext();
          return;
        }
      }
      if (evolveCard || state.choice || !mine(card.owner)) return;

      if (selectedCores.length > 0 && card.owner === state.turnPlayer) {
        moveCoresTo({ cardId });
        return;
      }
      // BS36 แพนเจีย: เน็กซัสที่ถือว่าเป็นสปิริต (แอทแท็คสเต็ป) โจมตี/ป้องกันได้ (ผู้เล่นแจ้ง 86.8.9: คลิกเน็กซัสแล้วไม่โจมตี)
      if (state.choice || !isSpiritCard(state, db, cardId)) return;
      // ป้องกัน: ตามรายชื่อจาก engine (บางตัวป้องกันได้แม้เสื่อมสภาพ เช่น ชิงุเระ / ชิรานุอิ / ราดัน)
      if (state.battle?.step === 'declareBlock' && card.owner !== state.turnPlayer) {
        if (!blockCandidates(state).includes(cardId)) return;
        // ยืนยันก่อนป้องกัน (ตั้งค่าเดียวกับยืนยันโจมตี): กดปุ่มโล่เพื่อป้องกัน · คลิกการ์ดเดิมอีกครั้ง = พับปุ่ม
        if (prefs().confirmAttack) {
          sfx('click');
          set({ blockConfirm: get().blockConfirm === cardId ? null : cardId });
          return;
        }
        dispatch({ type: 'declareBlock', player: card.owner, blockerId: cardId });
        return;
      }
      // Double Drive (สุดยอด-เทพมารอัคคี): ตัวที่โจมตีต่อได้อีกครั้งเสื่อมสภาพอยู่ = คลิกโจมตีได้ (ผู้เล่นแจ้ง 86.8.9: ฟอร์มูล่ากดโจมตีต่อไม่ได้)
      const again = state.attackAgain?.cardId === cardId && state.attackAgain.turn === state.turn;
      if (card.state !== 'refresh' && !again) return;
      if (state.phase === 'attack' && !state.battle && card.owner === state.turnPlayer) {
        // ยืนยันก่อนโจมตี (ตั้งค่าได้): กดปุ่มโจมตีเพื่อยืนยัน · คลิกสปิริตเดิมอีกครั้ง = พับปุ่ม
        // ทำ On Stage ได้ (BS07): ต้องผ่านขั้นยืนยันเสมอ (ปุ่ม On Stage อยู่ข้างปุ่มโจมตี)
        const stage = onStageAbilities(state, db, card.owner, cardId).length > 0;
        if (prefs().confirmAttack || stage) {
          sfx('click');
          set({ attackConfirm: get().attackConfirm === cardId ? null : cardId });
          return;
        }
        set({ attackConfirm: null });
        dispatch({ type: 'declareAttack', player: card.owner, attackerId: cardId });
      } else if (state.battle?.step === 'declareBlock' && card.owner !== state.turnPlayer) {
        dispatch({ type: 'declareBlock', player: card.owner, blockerId: cardId });
      }
    },
  };
});

// state ที่อยู่ใน store ไม่ถูกแก้อีก (แก้ = clone ก่อนเสมอ) → ให้ rules จำผลคำนวณ เลเวล/สี/เจ็ม/คอสต์ ต่อ state ได้
// (listener นี้ลงทะเบียนก่อน component ทุกตัว: ทำงานก่อนหน้าจอจะอ่าน state ใหม่)
freezeForCache(useGame.getState().state);
useGame.subscribe((n, p) => {
  if (n.state !== p.state) freezeForCache(n.state);
  if (n.truth && n.truth !== p.truth) freezeForCache(n.truth);
});

// เครื่องมือทดสอบระหว่างพัฒนา (เฉพาะ dev server)
// dev / build ทดสอบความลื่น (VITE_PERF_HOOKS=1 ตั้งเฉพาะตอนวัดในเครื่อง ไม่มีใน build ที่ขึ้นเว็บ): ให้สคริปต์ทดสอบเข้าถึง store
if (import.meta.env.DEV || import.meta.env.VITE_PERF_HOOKS) Object.assign(globalThis, { __game: useGame, __db: db, __setPrefs: setPrefs });

/** คลิกการ์ด = ปักแผงรายละเอียดการ์ด · คลิกใบเดิมที่ปักอยู่ซ้ำ = เลิกปัก (ผู้เล่นเสนอ 86.7.5: แผงบังหน้าจอ) */
export function togglePinned(cardId: string): void {
  useGame.setState((s) => ({ pinned: s.pinned === cardId ? null : cardId }));
}

/** ฟอยของการ์ดใบนี้ในเกมตอนนี้ (หน้าตาอย่างเดียว) */
export const foilOf = (id: string | null | undefined): Foil | undefined => (id ? useGame.getState().state.cards[id]?.foil : undefined);
