/**
 * Durable Object ของคิวจับคู่ + เครื่องที่ล็อกอินอยู่
 * ทั้งสองตัวหลับได้ระหว่างไม่มีเหตุการณ์ (คนรอคิว / คนเปิดแอปทิ้งไว้ ไม่คิดค่าเวลา)
 */
import { cardEra, CASUAL_FORMATS } from '../../web/src/cardEras';
import { addRecent, freshRecent, type QueueMode } from '../../web/src/online/recentOpponents';
import { CASUAL_CLOCK } from '../../web/src/online/transport';
import { seasonOf } from '../../web/src/ranked/rank';
import { splitFoil } from '@bs/cards';
import { ENGINE_VERSION } from './engine-version';
import { PRESENCE_RENEW, setPresence, type PresenceState } from './friends';
import { json } from './http';
import type { LiveClientMsg, LiveServerMsg, QueueClientMsg, QueueServerMsg, RoomInit, SeatInit } from './protocol';
import { findPairs, nextTry, type Waiting } from './queue';
import { ownedDeck } from './packs';
import { rankRecord } from './ranked';
import { readDeck, RoomError, serverDb } from './room';
import { personOf, quietly, randomCode, SocketRoom, stub, upgraded, type Env, type Socket } from './sockets';

/** เกม Casual / Ranked ที่ผู้เล่นยังเล่นค้างอยู่ (จบไปแล้ว = null) */
export async function ongoingGame(env: Env, uid: string): Promise<string | null> {
  const row = await env.DB.prepare('SELECT game FROM playing WHERE user_id = ?').bind(uid).first<{ game: string }>();
  if (!row) return null;
  const res = await stub(env.GAME_ROOM, row.game).fetch(new Request('https://room/status'));
  const { status } = (await res.json()) as { status: string | null };
  if (status === 'choosing' || status === 'playing') return row.game;
  await env.DB.prepare('DELETE FROM playing WHERE user_id = ? AND game = ?').bind(uid, row.game).run();
  return null;
}

/** ไม่ส่งปิงนานเท่านี้ = ไม่จับคู่ให้ (แท็บที่อยู่เบื้องหลังส่งปิงได้แค่นาทีละครั้ง) */
const QUEUE_SILENT_MS = 75_000;
interface QueueSocket {
  uid: string;
  /** กำลังรออยู่ (ไม่มี = ยังไม่ส่งเด็คมา / กำลังสร้างเกม) */
  wait?: Omit<Waiting, 'uid' | 'recent'> & { seat: Omit<SeatInit, 'deck'> };
}
type Entry = Waiting & { ws: Socket; seat: Omit<SeatInit, 'deck'> };
type Met = { uid: string; at: number }[];

export class MatchQueueObject extends SocketRoom<QueueSocket> {
  async fetch(req: Request): Promise<Response> {
    const uid = req.headers.get('x-uid') ?? '';
    const url = new URL(req.url);
    const mode: QueueMode = url.pathname.startsWith('/queue/ranked') ? 'ranked' : 'casual';
    await this.ctx.storage.put('queue', { mode, format: url.searchParams.get('format') ?? '' });
    for (const x of this.sockets()) if (x.at.uid === uid) (x.ws.serializeAttachment(null), x.ws.close(4001, 'replaced'));
    return upgraded(this.accept({ uid }).client);
  }

  private async settings(): Promise<{ mode: QueueMode; format: string }> {
    return (await this.ctx.storage.get<{ mode: QueueMode; format: string }>('queue'))!;
  }
  private fail(ws: Socket, code: string): void {
    this.push(ws, { t: 'err', code } satisfies QueueServerMsg);
  }

  async webSocketMessage(ws: Socket, data: string | ArrayBuffer): Promise<void> {
    const at = ws.deserializeAttachment() as QueueSocket | null;
    const msg = at && this.read<QueueClientMsg>(ws, data);
    if (!at || msg?.t !== 'join' || at.wait) return;
    const { uid } = at;
    if (msg.engine !== ENGINE_VERSION) return this.fail(ws, 'OUTDATED');
    const { mode, format } = await this.settings();
    let deck = String(msg.deck);
    try {
      const cards = readDeck(serverDb(), deck, false);
      const max = CASUAL_FORMATS.find((f) => f.key === format)!.maxEra;
      if (cards.some((c) => cardEra(splitFoil(c).cardNo) > max)) throw new RoomError('BAD_DECK', 'เด็คมีการ์ดเกินช่วงที่กำหนด');
      deck = await ownedDeck(this.env.DB, uid, deck, Date.now());
    } catch (e) {
      if (e instanceof RoomError) return this.fail(ws, e.code);
      throw e;
    }
    // เล่นเกมอื่นค้างอยู่ (รีเฟรช / เปลี่ยนเครื่อง / สายหลุดตอนพบคู่พอดี) = กลับเข้าเกมนั้น
    const playing = await ongoingGame(this.env, uid);
    if (playing) return this.push(ws, { t: 'found', game: playing, uid } satisfies QueueServerMsg);
    const now = Date.now();
    const [seat, rank] = await Promise.all([personOf(this.env, uid, msg.level), mode === 'ranked' ? rankRecord(this.env.DB, seasonOf(now), uid) : null]);
    await this.ctx.storage.put(`deck:${uid}`, deck);
    ws.serializeAttachment({ uid, wait: { at: now, pts: rank?.pts ?? 0, seat: { ...seat, ...(rank ? { pts: rank.pts } : {}) } } } satisfies QueueSocket);
    await this.match();
  }

  private waiting(met: Record<string, Met>, now: number): Entry[] {
    return this.sockets().flatMap(({ ws, at }) => {
      if (!at.wait) return [];
      if (this.silent(ws, QUEUE_SILENT_MS, at.wait.at, now)) return (ws.serializeAttachment(null), this.bye(ws), []);
      return [{ ws, uid: at.uid, ...at.wait, recent: freshRecent(met[at.uid] ?? [], now) }];
    });
  }

  private async match(): Promise<void> {
    const { mode } = await this.settings();
    const met = (await this.ctx.storage.get<Record<string, Met>>('met')) ?? {};
    // ตั้งแต่ตรงนี้จนเอาทุกคู่ออกจากคิวห้ามมี await: คนเดียวกันต้องไม่ถูกจับคู่สองครั้ง
    const now = Date.now();
    const pairs = findPairs(this.waiting(met, now), mode, now);
    for (const e of pairs.flat()) e.ws.serializeAttachment({ uid: e.uid } satisfies QueueSocket);
    const next = nextTry(this.waiting(met, now), mode, now);
    if (next !== null) await this.ctx.storage.setAlarm(next + 50);
    if (!pairs.length) return;
    const done = await Promise.all(pairs.map((p) => this.start(p, mode, now)));
    const fresh = ((await this.ctx.storage.get<Record<string, Met>>('met')) ?? {}) as Record<string, Met>;
    for (const [i, [a, b]] of pairs.entries()) {
      if (!done[i]) continue;
      fresh[a.uid] = addRecent(fresh[a.uid] ?? [], b.uid, now, mode);
      fresh[b.uid] = addRecent(fresh[b.uid] ?? [], a.uid, now, mode);
    }
    for (const [k, v] of Object.entries(fresh)) if (!freshRecent(v, now).length) delete fresh[k];
    await this.ctx.storage.put('met', fresh);
  }

  /** สร้างห้องเกมให้คู่นี้ แล้วบอกทั้งสองคน */
  private async start([a, b]: [Entry, Entry], mode: QueueMode, now: number): Promise<boolean> {
    const game = `cm-${randomCode()}${randomCode()}`;
    const seat = async (e: Entry): Promise<SeatInit> => ({ ...e.seat, deck: (await this.ctx.storage.get<string>(`deck:${e.uid}`)) ?? '' });
    let ok = false;
    try {
      const init: RoomInit = { code: game, kind: mode, seats: { p1: await seat(a), p2: await seat(b) }, clock: CASUAL_CLOCK, ...(mode === 'ranked' ? { season: seasonOf(now) } : {}) };
      ok = (await stub(this.env.GAME_ROOM, game).fetch(new Request('https://room/create', { method: 'POST', body: JSON.stringify(init) }))).ok;
      const put = (uid: string) => this.env.DB.prepare('INSERT INTO playing (user_id, game, at) VALUES (?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET game = excluded.game, at = excluded.at').bind(uid, game, now);
      if (ok) await quietly(this.env.DB.batch([put(a.uid), put(b.uid)]));
    } catch (e) {
      console.error(e);
    }
    for (const e of [a, b]) {
      if (ok) {
        this.push(e.ws, { t: 'found', game, uid: e.uid } satisfies QueueServerMsg);
        await this.ctx.storage.delete(`deck:${e.uid}`);
      } else this.fail(e.ws, 'TRY_AGAIN');
    }
    return ok;
  }

  async webSocketClose(ws: Socket): Promise<void> {
    const at = ws.deserializeAttachment() as QueueSocket | null;
    this.bye(ws);
    if (at?.wait) await this.ctx.storage.delete(`deck:${at.uid}`);
  }
  async alarm(): Promise<void> {
    await this.match();
  }
}

const MAX_DEVICES = 8;
interface LiveSocket {
  uid: string;
  since: number;
  state?: PresenceState;
}
/** หนึ่งตัวต่อผู้เล่น: ทุกเครื่อง/แท็บที่เปิดแอปอยู่ */
export class UserObject extends SocketRoom<LiveSocket> {
  async fetch(req: Request): Promise<Response> {
    if (new URL(req.url).pathname === '/poke') {
      for (const x of this.sockets()) this.push(x.ws, { t: 'friends' } satisfies LiveServerMsg);
      return json({ ok: true });
    }
    const old = this.sockets().sort((a, b) => a.at.since - b.at.since);
    for (const x of old.slice(0, Math.max(0, old.length - MAX_DEVICES + 1))) (x.ws.serializeAttachment(null), x.ws.close(4001, 'replaced'));
    return upgraded(this.accept({ uid: req.headers.get('x-uid') ?? '', since: Date.now() }).client);
  }

  /** สถานะรวมของทุกเครื่อง (กำลังดวล > อยู่ในห้อง > ออนไลน์) · เขียนเฉพาะตอนเปลี่ยน / ต่ออายุ */
  private async publish(uid: string, gone?: Socket, renew = false): Promise<void> {
    const states = this.sockets(gone).map((x) => x.at.state);
    const state = (['game', 'room', 'online'] as const).find((s) => states.includes(s)) ?? null;
    const was = (await this.ctx.storage.get<PresenceState | null>('state')) ?? null;
    if (state === was && !renew) return;
    await quietly(setPresence(this.env.DB, uid, state, Date.now()));
    await this.ctx.storage.put('state', state);
    if (state) await this.ctx.storage.setAlarm(Date.now() + PRESENCE_RENEW);
  }

  async webSocketMessage(ws: Socket, data: string | ArrayBuffer): Promise<void> {
    const at = ws.deserializeAttachment() as LiveSocket | null;
    const msg = at && this.read<LiveClientMsg>(ws, data);
    if (!at || msg?.t !== 'state' || !['online', 'room', 'game'].includes(msg.state)) return;
    ws.serializeAttachment({ ...at, state: msg.state } satisfies LiveSocket);
    await this.publish(at.uid);
  }
  async webSocketClose(ws: Socket): Promise<void> {
    const at = ws.deserializeAttachment() as LiveSocket | null;
    this.bye(ws);
    if (at) await this.publish(at.uid, ws);
  }
  async alarm(): Promise<void> {
    const now = Date.now();
    const list = this.sockets();
    for (const x of list) if (this.silent(x.ws, 3 * 60_000, x.at.since, now)) (x.ws.serializeAttachment(null), this.bye(x.ws));
    if (list[0]) await this.publish(list[0].at.uid, undefined, true);
  }
}
