/**
 * ซอง / คอลเลกชัน / เหรียญ: สุ่มและบันทึกที่เซิร์ฟเวอร์เท่านั้น · ตัวเลขและกติกา = apps/web/src/packs/economy.ts
 *   GET  /packs                          ของทั้งหมดของเรา (ครั้งแรก = ได้ของต้อนรับ)
 *   POST /packs/open      { req, set, n }        เปิดซอง (ใช้ซองฟรีก่อน แล้วเหรียญ)
 *   POST /packs/craft     { req, cards: [{ cardNo, n }] }   ใช้ผงสร้าง (ทั้งรายการหรือไม่เลย · มีโอกาสได้ฟอย)
 *   POST /packs/dust      { req, cards: [{ cardNo, n, foil? }] }   ย่อยเป็นผง (ไม่ใส่ foil = ใบธรรมดา)
 *   POST /packs/upgrade   { req, from, n }       ผงระดับล่าง n × UPGRADE → ระดับถัดไป n
 *   POST /packs/structure { req, id }            ซื้อ Structure Deck (ชุดละครั้ง)
 *   POST /packs/login                            รับ Login Bonus ของวันนี้
 *   POST /packs/mission   { id, weekly? }        รับภารกิจรายวัน / รายสัปดาห์
 *   POST /packs/missions  { req, weekly? }       รับทุกภารกิจที่ครบแล้วในครั้งเดียว
 *   POST /packs/bot       { req, won, turn, node? }   จบเกมกับบอท: นับภารกิจจำนวนเกม · ชนะด่าน SOLO (node) ครั้งแรก = ได้ Coin (soloCoins.ts)
 * req = รหัสที่หน้าเว็บสุ่ม: เน็ตหลุดแล้วส่งซ้ำ = ได้ผลเดิม ไม่เสียเหรียญ/ไม่ได้ของซ้ำ
 */
import { CLONE_CARD_NO, decodeDeck, encodeDeck, type DeckEntry } from '@bs/cards';
import { addCard, BACK, CRAFT, DAILY_CAP, dropCard, dustKey, GAME_COINS, LEVELS, MAX_COPIES, MIN_TURN, missing, nextLevel, noDust, NONE, PACK_PRICE, RATES, realFoils, UPGRADE, WELCOME, type Collection, type Dust, type Finish, type Level, type Owned, type Wallet } from '../../web/src/packs/economy';
import { locked, STARTER } from '../../web/src/packs/locked';
import { addStats, canClaim, DAILY_COINS, dayOf, nextLogin, thisWeek, today, WEEKLY_COINS, weekOf, type Login, type Reward, type Stats } from '../../web/src/packs/missions';
import { ALL_SETS, buildPools, cryptoRand, openMixedPack, rollFoil, type PackPool, type PulledCard } from '../../web/src/packs/packLogic';
import { paySolo } from '../../web/src/packs/soloCoins';
import { STRUCTURE_DECKS, structureCards, structurePrice } from '../../web/src/packs/structureDecks';
import { fail, json, readJson, type D1 } from './http';
import type { RoomKind } from './protocol';
import { RoomError, serverDb } from './room';

const MAX_OPEN = 10;
/** เก็บยาวพอให้สถิติ (stats.ts) เห็นครบทั้งช่วงเบต้า */
const KEEP_LOG = 3000;
let info: { pools: Map<string, PackPool>; all: PackPool; rarity: Map<string, Level> } | null = null;
function cardInfo() {
  if (info) return info;
  const cards = serverDb().all();
  const pools = new Map(buildPools(cards).map((p) => [p.set, p]));
  const rarity = new Map<string, Level>();
  for (const c of cards) if (c.cardNo !== CLONE_CARD_NO) rarity.set(c.cardNo, dustKey(c.rarity));
  return (info = { pools, all: pools.get(ALL_SETS)!, rarity });
}

interface Row {
  rev: number;
  coins: number;
  dust: string;
  tickets: number;
  pity: string;
  daily: string | null;
  weekly: string | null;
  login: string | null;
  bought: string;
  cards: string;
  mail: string | null;
  /** ผลของคำขอรหัสนี้ที่เคยทำไปแล้ว (อ่านพร้อมกระเป๋าในรอบเดียว) */
  done: string | null;
}
/** mail = สถานะจดหมาย (mail.ts) */
export type Full = Wallet & { rev: number; cards: Collection; mail: Record<string, number> };
/** ทำไม่ได้ตามกติกา (ไม่มีอะไรถูกบันทึก) */
export class Refused extends Error {}

const readRow = (db: D1, uid: string, ref = '') =>
  db
    .prepare('SELECT rev, coins, dust, tickets, pity, daily, weekly, login, bought, cards, mail, (SELECT result FROM wallet_log WHERE user_id = ?1 AND ref = ?2) AS done FROM wallets WHERE user_id = ?1')
    .bind(uid, ref)
    .first<Row>();
const unpack = (r: Row, uid: string, now: number): Full => ({
  rev: r.rev,
  coins: r.coins,
  dust: JSON.parse(r.dust) as Dust,
  tickets: r.tickets,
  pity: JSON.parse(r.pity) as Record<string, number>,
  daily: today(r.daily ? JSON.parse(r.daily) : null, uid, now),
  weekly: thisWeek(r.weekly ? JSON.parse(r.weekly) : null, uid, now),
  login: r.login ? (JSON.parse(r.login) as Login) : { n: 0, day: 0 },
  bought: JSON.parse(r.bought) as string[],
  cards: JSON.parse(r.cards) as Collection,
  mail: r.mail ? (JSON.parse(r.mail) as Record<string, number>) : {},
});

/** กระเป๋าของผู้เล่น · ยังไม่มี = สร้างพร้อมของต้อนรับ */
export const loadWallet = async (db: D1, uid: string, now: number): Promise<Full> => (await load(db, uid, now)).wallet;
async function load(db: D1, uid: string, now: number, ref?: string): Promise<{ wallet: Full; done: string | null }> {
  let row = await readRow(db, uid, ref);
  if (!row) {
    const cards: Record<string, Owned> = {};
    for (const [no, [n, w, r]] of Object.entries(STARTER)) cards[no] = [Math.min(MAX_COPIES, n), Math.min(MAX_COPIES, w), Math.min(MAX_COPIES - Math.min(MAX_COPIES, w), r)];
    await db.prepare("INSERT INTO wallets (user_id, rev, coins, dust, tickets, pity, bought, cards) VALUES (?, 0, ?, ?, ?, '{}', '[]', ?) ON CONFLICT (user_id) DO NOTHING").bind(uid, WELCOME.coins, JSON.stringify(WELCOME.dust), WELCOME.tickets, JSON.stringify(cards)).run();
    row = (await readRow(db, uid, ref))!;
  }
  return { wallet: unpack(row, uid, now), done: row.done };
}

/** เปลี่ยนกระเป๋าหนึ่งครั้ง (fn แก้ค่าใน object ที่ได้ แล้วคืนผลลัพธ์) · ref เดิม = คืนผลเดิมโดยไม่ทำซ้ำ */
export async function change<T extends object>(db: D1, uid: string, ref: string, now: number, fn: (w: Full) => T): Promise<{ result: T; wallet: Full; again: boolean }> {
  for (let i = 0; ; i++) {
    const { wallet: w, done } = await load(db, uid, now, ref);
    if (done !== null) return { result: JSON.parse(done) as T, wallet: w, again: true };
    const { rev, coins } = w;
    const dust = { ...w.dust };
    const result = fn(w);
    w.rev = rev + 1;
    try {
      await db.batch([
        db.prepare('INSERT INTO wallet_log (user_id, rev, ref, coins, dust, result, at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(uid, w.rev, ref, w.coins - coins, JSON.stringify(Object.fromEntries(LEVELS.map((l) => [l, w.dust[l] - dust[l]]).filter(([, n]) => n))), JSON.stringify(result), now),
        db
          .prepare('UPDATE wallets SET rev = ?, coins = ?, dust = ?, tickets = ?, pity = ?, daily = ?, weekly = ?, login = ?, bought = ?, cards = ?, mail = ? WHERE user_id = ?')
          .bind(w.rev, w.coins, JSON.stringify(w.dust), w.tickets, JSON.stringify(w.pity), JSON.stringify(w.daily), JSON.stringify(w.weekly), JSON.stringify(w.login), JSON.stringify(w.bought), JSON.stringify(w.cards), JSON.stringify(w.mail), uid),
        ...(w.rev % 50 === 0 ? [db.prepare('DELETE FROM wallet_log WHERE user_id = ? AND rev <= ?').bind(uid, w.rev - KEEP_LOG)] : []),
      ]);
      return { result, wallet: w, again: false };
    } catch (e) {
      // มีอีกคำขอแทรกระหว่างอ่านกับเขียน = คิดใหม่จากค่าล่าสุด
      if (i >= 4) throw e;
    }
  }
}

function spend(w: Full, n: number): void {
  if (w.coins < n) throw new Refused('NO_COINS');
  w.coins -= n;
}
export const hasCard = (cardNo: string): boolean => cardInfo().rarity.has(cardNo);
const levelOf = (cardNo: string): Level => cardInfo().rarity.get(cardNo)!;
function spendDust(w: Full, level: Level, n: number): void {
  if (w.dust[level] < n) throw new Refused('NO_DUST');
  w.dust[level] -= n;
}
/** ใส่การ์ดเข้าคอลเลกชัน */
export function give(w: Full, cardNo: string, foil?: PulledCard['foil']): void {
  w.cards[cardNo] = addCard(w.cards[cardNo] ?? NONE, foil);
}

export type OpenedCard = PulledCard & { src: 'set' | 'all'; /** ใบแรกที่เคยได้ */ isNew?: true };
export function openPacks(w: Full, set: string, n: number, rand: () => number): OpenedCard[][] {
  const { pools, all } = cardInfo();
  const pool = set === ALL_SETS ? undefined : pools.get(set);
  if (!pool) throw new Refused('NO_SET');
  const free = Math.min(w.tickets, n);
  spend(w, (n - free) * PACK_PRICE);
  w.tickets -= free;
  return Array.from({ length: n }, () =>
    openMixedPack(pool, all, RATES, rand, w.pity, (no) => !!w.cards[no]?.[0]).map((c) => {
      const isNew = !w.cards[c.cardNo]?.[0];
      give(w, c.cardNo, c.foil);
      return { ...c, ...(isNew ? { isNew: true as const } : {}) };
    }),
  );
}

interface Pick {
  cardNo: string;
  n: number;
  finish: Finish;
}
/** รายการการ์ดจากหน้าเว็บ (รวมใบซ้ำ) */
function cardList(v: unknown): Pick[] {
  if (!Array.isArray(v) || !v.length || v.length > 400) throw new Refused('BAD_DATA');
  const out = new Map<string, Pick>();
  for (const x of v as { cardNo?: unknown; n?: unknown; foil?: unknown }[]) {
    if (typeof x?.cardNo !== 'string' || !cardInfo().rarity.has(x.cardNo) || !Number.isInteger(x.n) || (x.n as number) < 1 || (x.n as number) > 999) throw new Refused('BAD_DATA');
    if (x.foil !== undefined && x.foil !== 'white' && x.foil !== 'rainbow') throw new Refused('BAD_DATA');
    const finish = x.foil ?? 'plain';
    const key = `${x.cardNo}|${finish}`;
    out.set(key, { cardNo: x.cardNo, finish, n: (out.get(key)?.n ?? 0) + (x.n as number) });
  }
  return [...out.values()];
}
/** สร้างการ์ด · แต่ละใบมีโอกาสเป็นฟอยเท่ากับเปิดซอง (เลือกไม่ได้) */
export function craft(w: Full, cards: Pick[], rand: () => number): { made: Pick[] } {
  const made: Pick[] = [];
  for (const { cardNo, n } of cards) {
    if ((w.cards[cardNo]?.[0] ?? 0) + n > MAX_COPIES) throw new Refused('HAVE_ALL');
    spendDust(w, levelOf(cardNo), n * CRAFT);
    for (let i = 0; i < n; i++) {
      const foil = rollFoil(RATES, rand);
      give(w, cardNo, foil);
      made.push({ cardNo, n: 1, finish: foil ?? 'plain' });
    }
  }
  return { made };
}
export function toDust(w: Full, cards: Pick[]): { dust: Dust } {
  const got = noDust();
  for (const { cardNo, n, finish } of cards) {
    if ((w.cards[cardNo]?.[0] ?? 0) - n < locked(w.bought, cardNo)) throw new Refused('NOT_OWNED');
    for (let i = 0; i < n; i++) {
      const left = dropCard(w.cards[cardNo] ?? NONE, finish);
      if (!left) throw new Refused('NOT_OWNED');
      if (left[0]) w.cards[cardNo] = left;
      else delete w.cards[cardNo];
    }
    got[levelOf(cardNo)] += n * BACK[finish];
    w.dust[levelOf(cardNo)] += n * BACK[finish];
  }
  return { dust: got };
}
function upgrade(w: Full, from: unknown, n: unknown): { to: Level; got: number } {
  const level = LEVELS.find((l) => l === from);
  const to = level && nextLevel(level);
  if (!to || !Number.isInteger(n) || (n as number) < 1) throw new Refused('BAD_DATA');
  spendDust(w, level, (n as number) * UPGRADE);
  w.dust[to] += n as number;
  return { to, got: n as number };
}
function buyStructure(w: Full, id: unknown): object {
  const deck = STRUCTURE_DECKS.find((d) => d.id === id);
  if (!deck || deck.entries.some((e) => !cardInfo().rarity.has(e.cardNo))) throw new Refused('NO_SET');
  if (w.bought.includes(deck.id)) throw new Refused('BOUGHT');
  spend(w, structurePrice(deck));
  w.bought.push(deck.id);
  for (const e of structureCards(deck)) for (let i = 0; i < e.count; i++) give(w, e.cardNo, e.foils?.[i] ?? undefined);
  return {};
}

export function reward(w: Full, r: Reward): { reward: Reward } {
  w.coins += r.coins ?? 0;
  w.tickets += r.tickets ?? 0;
  for (const l of LEVELS) w.dust[l] += r.dust?.[l] ?? 0;
  return { reward: r };
}

/** เหรียญของเกมที่จบ (ไม่เกินเพดานของวัน) + นับภารกิจ */
function earn(w: Full, coins: number, pool: 'online' | 'side', stats: Stats): { coins: number } {
  const got = Math.max(0, Math.min(coins, DAILY_CAP[pool] - w.daily[pool]));
  w.coins += got;
  w.daily[pool] += got;
  for (const b of [w.daily, w.weekly]) addStats(b.stats, stats);
  return { coins: got };
}

export interface EndedGame {
  /** รหัสห้อง + รอบ */
  game: string;
  kind: RoomKind;
  turn: number;
  /** stats = สิ่งที่ทำในเกมนี้ (ภารกิจ) */
  players: { uid: string; won: boolean; stats?: Stats }[];
}
/** จบเกมออนไลน์: ให้เหรียญทุกคน · คืนเหรียญที่ได้ต่อ uid */
export async function payGame(db: D1, g: EndedGame, now: number): Promise<Record<string, { got: number; coins: number }>> {
  if (g.turn < MIN_TURN) return {};
  const pay = GAME_COINS[g.kind];
  const list = await Promise.all(
    g.players.map(async ({ uid, won, stats }) => {
      const match = g.kind !== 'duel';
      const count: Stats = { ...stats, games: 1, ...(match ? { online: 1, ...(won ? { wins: 1 } : {}) } : {}) };
      const r = await change(db, uid, `game:${g.game}`, now, (w) => earn(w, won ? pay.win : pay.lose, match ? 'online' : 'side', count));
      return [uid, { got: r.result.coins, coins: r.wallet.coins }] as const;
    }),
  );
  return Object.fromEntries(list);
}

/** เด็คนี้ใช้การ์ดที่มีจริงทั้งหมดไหม · คืนรหัสเด็คที่ตัดฟอยที่ไม่มีออกแล้ว */
export async function ownedDeck(db: D1, uid: string, token: string, now: number): Promise<string> {
  // Starter Deck (sd01–sd04) มีทุกคน
  const deck = token.startsWith('c:') ? decodeDeck(token) : null;
  if (!deck) return token;
  const { cards } = await loadWallet(db, uid, now);
  if (missing(cards, deck.entries).length) throw new RoomError('NOT_OWNED', 'เด็คมีการ์ดที่ยังไม่มี');
  return encodeDeck(deck.label, realFoils(cards, deck.entries), deck.field);
}

/** ห้องที่ใช้การ์ดได้ทุกใบ: ตัดเฉพาะฟอยที่ไม่มีจริง */
export async function ownedFoils(db: D1, uid: string, token: string, now: number): Promise<string> {
  const deck = token.startsWith('c:') ? decodeDeck(token) : null;
  if (!deck?.entries.some((e) => e.foils?.some(Boolean))) return token;
  return encodeDeck(deck.label, realFoils((await loadWallet(db, uid, now)).cards, deck.entries), deck.field);
}

export const view = ({ coins, dust, tickets, pity, daily, weekly, login, bought }: Full): Wallet => ({ coins, dust, tickets, pity, daily, weekly, login, bought });

export async function handlePacks(db: D1, req: Request, path: string, uid: string, now: number, rand: () => number = cryptoRand): Promise<Response> {
  if (path === '/packs' && req.method === 'GET') {
    const w = await loadWallet(db, uid, now);
    return json({ wallet: view(w), cards: w.cards, now });
  }
  if (req.method !== 'POST') return fail(404, 'NOT_FOUND');
  const b = await readJson(req, 30_000);
  if (!b) return fail(400, 'BAD_DATA');
  const what = path.slice('/packs/'.length);
  // รับรางวัลได้ครั้งเดียวต่อวัน/สัปดาห์: ใช้ชื่อภารกิจเป็นรหัสคำขอ (ไม่ใช้ req)
  const once = what === 'login' ? `${what}:${dayOf(now)}` : what === 'mission' ? (b.weekly === true ? `weekly:${weekOf(now)}:${String(b.id)}` : `mission:${dayOf(now)}:${String(b.id)}`) : null;
  if (once) {
    if (what !== 'login' && (typeof b.id !== 'string' || b.id.length > 20)) return fail(400, 'BAD_DATA');
  } else if (typeof b.req !== 'string' || !/^[A-Za-z0-9-]{8,40}$/.test(b.req)) return fail(400, 'BAD_DATA');
  const ref = once ?? `${what}:${b.req as string}`;
  const act = (w: Full): object => {
    switch (what) {
      case 'open':
        if (!Number.isInteger(b.n) || (b.n as number) < 1 || (b.n as number) > MAX_OPEN) throw new Refused('BAD_DATA');
        return { set: String(b.set), packs: openPacks(w, String(b.set), b.n as number, rand) };
      case 'craft':
        return craft(w, cardList(b.cards), rand);
      case 'dust':
        return toDust(w, cardList(b.cards));
      case 'upgrade':
        return upgrade(w, b.from, b.n);
      case 'structure':
        return buyStructure(w, b.id);
      case 'mission': {
        const list = b.weekly === true ? w.weekly : w.daily;
        if (!canClaim(list, b.id as string)) throw new Refused('NOT_DONE');
        list.claimed.push(b.id as string);
        return reward(w, { coins: b.weekly === true ? WEEKLY_COINS : DAILY_COINS });
      }
      case 'missions': {
        const list = b.weekly === true ? w.weekly : w.daily;
        const ids = list.list.filter((id) => canClaim(list, id));
        if (!ids.length) throw new Refused('NOT_DONE');
        list.claimed.push(...ids);
        return reward(w, { coins: ids.length * (b.weekly === true ? WEEKLY_COINS : DAILY_COINS) });
      }
      case 'login': {
        if (w.login.day === dayOf(now)) throw new Refused('NOT_DONE');
        const r = nextLogin(w.login);
        w.login = { n: w.login.n + 1, day: dayOf(now) };
        return reward(w, r);
      }
      case 'bot':
        if (typeof b.turn === 'number' && b.turn >= MIN_TURN) earn(w, 0, 'side', { games: 1 });
        return { coins: b.won === true && typeof b.node === 'string' ? paySolo(w, b.node) : 0 };
      default:
        throw new Refused('NOT_FOUND');
    }
  };
  try {
    const before = what === 'open' || what === 'craft' || what === 'dust' || what === 'structure';
    const { result, wallet } = await change(db, uid, ref, now, act);
    // การ์ดเปลี่ยน = ส่งคอลเลกชันล่าสุดไปด้วย (หน้าเว็บไม่ต้องคิดเอง)
    return json({ ...result, wallet: view(wallet), ...(before ? { cards: wallet.cards } : {}) });
  } catch (e) {
    if (e instanceof Refused) return fail(e.message === 'NOT_FOUND' ? 404 : e.message === 'BAD_DATA' ? 400 : 409, e.message);
    throw e;
  }
}
