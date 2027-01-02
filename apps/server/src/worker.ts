/**
 * Worker + Durable Object ของห้องเกม
 *   /auth/* , /me*         ล็อกอิน + ข้อมูลบัญชี (auth.ts / account.ts · ฐานข้อมูล D1)
 *   /api/announce , /api/report   ป้ายประกาศ + แจ้งปัญหา (site.ts · ไม่ต้องล็อกอิน)
 *   POST /rooms            สร้างห้อง (ตอนนี้เฉพาะ DEV_OPEN · ขั้นถัดไประบบจับคู่/ห้องดวลเป็นคนเรียก)
 *   GET  /rooms/<code>     เข้าห้องเกมนี้ได้ไหม · /rooms/<code>/ws = WebSocket (ผู้เล่น = uid ของ session ตรงกับที่นั่ง · คนอื่น = ผู้ชมถ้าห้องเปิดให้ชม)
 *   GET  /duels            รายการห้องดวล · /duels/watch โต๊ะที่ชมได้ · /duels/<code>/watch ของห้องนี้
 *   POST /duels            สร้างห้องดวล · /duels/<code>/join เข้าห้อง · GET /duels/<code>/ws WebSocket ของห้อง
 *   GET  /queue/<casual|ranked>/ws   หาคู่ (live.ts) · GET /match/current เกมที่เล่นค้างอยู่ · /ranked/* (ranked.ts)
 *   /mail , /mail/*        ช่องจดหมาย (mail.ts)
 *   /packs , /packs/*      ซอง + คอลเลกชัน (packs.ts)
 *   /friends/* , /online , /live/ws  เพื่อน + สถานะออนไลน์ (friends.ts / live.ts)
 * ใช้ WebSocket Hibernation: ห้องที่เงียบไม่คิดค่าเวลา · state อยู่ใน storage เสมอ (ห้ามพึ่งตัวแปรในหน่วยความจำ)
 */
import { cryptoRandom, GameRoom, RoomError, serverDb, type Online, type Out, type RoomData } from './room';
import { handleSite } from './site';
import { markActive, saveGame } from './stats';
import type { ClientMsg, DuelClientMsg, DuelServerMsg, RoomInit, ServerMsg } from './protocol';
import { DuelLobby, type DuelData, type DuelResult, type Person } from './duel';
import { dropLive, dropRoom, listRooms, listWatch, saveLive, saveRoom } from './rooms-db';
import { handleAccount } from './account';
import { currentUser, handleAuth, methods } from './auth';
import { allowedOrigin, fail, isDev, json, readJson, withCors } from './http';
import { splitFoil } from '@bs/cards';
import { ENGINE_VERSION } from './engine-version';
import { handleFriends, onlineCount } from './friends';
import { handleMail } from './mail';
import { handlePacks, ownedDeck, ownedFoils, payGame } from './packs';
import { handleRanked, saveRanked } from './ranked';
import { ongoingGame } from './live';
import { personOf, quietly, randomCode, SocketRoom, stub, upgraded, type DoState, type DoStub, type Env, type Socket } from './sockets';
import { CASUAL_FORMATS } from '../../web/src/cardEras';
import { keySide } from '../../web/src/online/transport';

export type { Env };
export { MatchQueueObject, UserObject } from './live';
import type { TableSeat } from '../../web/src/online/transport';

interface Attachment {
  uid: string;
  to: TableSeat | 'watch';
  /** ผู้ชม: ชื่อที่แสดง · member = สมาชิกห้องดวล (ไม่นับในจำนวนผู้ชมคนนอก) */
  name?: string;
  member?: true;
  pf?: string;
  colo?: string;
}

/** ห้องเงียบเกินนี้ = ลบทิ้ง */
const IDLE_MS = 12 * 3600_000;
const MAX_WATCHERS = 10;
const CODE = /^[A-Za-z0-9-]{4,40}$/;
const DUEL_CODE = /^[A-Z0-9]{5}$/;
/** API ทั้งหมด (แยกจาก export default ให้เทสต์ใส่ fetch จำลองได้) */
export async function handle(req: Request, env: Env, http: typeof fetch = (u, o) => fetch(u, o), now = Date.now()): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname;
  const origin = req.headers.get('origin');
  if (req.method === 'OPTIONS') return new Response(null, { status: allowedOrigin(env, origin) ? 204 : 403 });
  const socket = req.headers.get('upgrade') === 'websocket';
  // คำขอที่เปลี่ยนข้อมูล / WebSocket ต้องมาจากหน้าเว็บของเรา (คุกกี้ถูกแนบไปเองได้: กันเว็บอื่นสั่งแทนผู้เล่น)
  if ((req.method !== 'GET' || socket) && !allowedOrigin(env, origin) && !(isDev(env) && !origin)) return fail(403, 'BAD_ORIGIN');
  // กันคำขอถล่ม (ผู้เล่นปกติไม่ถึง · เน็ตมือถือหลายคนใช้ IP เดียวกันได้จึงตั้งไว้สูง)
  const ip = req.headers.get('cf-connecting-ip');
  if (ip && env.LIMIT && !(await env.LIMIT.limit({ key: ip })).success) return fail(429, 'SLOW_DOWN');
  if (path.startsWith('/auth/')) return handleAuth(env, req, path, now, http);
  if (path.startsWith('/api/')) return handleSite(env, req, path, now, http);

  const me = await currentUser(env, req, now);
  const room = (code: string) => env.GAME_ROOM.get(env.GAME_ROOM.idFromName(code));
  const renewed = (res: Response): Response => {
    if (!me?.renew) return res;
    const out = new Response(res.body, res);
    out.headers.append('set-cookie', me.renew);
    return out;
  };
  if (path === '/me' && req.method === 'GET') {
    if (me) await quietly(markActive(env.DB, me.user.uid, now).run());
    return renewed(json({ user: me?.user ?? null, methods: methods(env) }));
  }
  if (path.startsWith('/me/')) return me ? renewed(await handleAccount(env, req, path, me.user.uid, now)) : fail(401, 'SIGNED_OUT');

  if (req.method === 'POST' && path === '/rooms') {
    if (!isDev(env)) return fail(403, 'NOT_OPEN');
    const init = (await readJson(req, 100_000)) as RoomInit | null;
    if (!init || !CODE.test(init.code ?? '')) return fail(400, 'BAD_ROOM');
    return room(init.code).fetch(new Request('https://room/create', { method: 'POST', body: JSON.stringify(init) }));
  }
  // จากตรงนี้ต้องล็อกอิน · ห้องเชื่อ uid จากหัวข้อ x-uid เท่านั้น: ตั้งทับทุกครั้ง (ค่าที่ผู้เล่นส่งมาเองใช้ไม่ได้)
  const uid = me?.user.uid ?? (isDev(env) ? url.searchParams.get('uid') : null);
  if (!uid) return fail(401, 'SIGNED_OUT');
  const forward = (to: DoStub): Promise<Response> => {
    const headers = new Headers(req.headers);
    headers.set('x-uid', uid);
    headers.delete('cookie');
    // จุดของ Cloudflare ที่รับคำขอนี้ (ตั้งทับเสมอ: ค่าที่ผู้เล่นส่งมาเองใช้ไม่ได้)
    headers.delete('x-colo');
    const colo = (req as { cf?: { colo?: unknown } }).cf?.colo;
    if (typeof colo === 'string' && /^[A-Z]{3}$/.test(colo)) headers.set('x-colo', colo);
    return to.fetch(new Request(req, { headers }));
  };
  const m = /^\/rooms\/([^/]+?)(\/ws|\/leave)?$/.exec(path);
  if (m && CODE.test(m[1]!)) {
    if (m[2] === '/leave' ? req.method === 'POST' : req.method === 'GET' && !!m[2] === socket) return forward(room(m[1]!));
  }

  const q = /^\/queue\/(casual|ranked)(\/ws)?$/.exec(path);
  if (q && req.method === 'GET' && !!q[2] === socket) {
    const format = q[1] === 'casual' ? (url.searchParams.get('format') ?? '') : '';
    if (!CASUAL_FORMATS.some((f) => f.key === format)) return fail(400, 'BAD_DATA');
    return socket ? forward(stub(env.MATCH_QUEUE, `${q[1]}/${format}/${ENGINE_VERSION}`)) : json({ ok: true });
  }
  if (path === '/match/current' && req.method === 'GET') return json({ game: await ongoingGame(env, uid), uid });
  if (path.startsWith('/ranked/') && req.method === 'GET') return handleRanked(env.DB, url, uid, now);
  if (path === '/packs' || path.startsWith('/packs/')) return handlePacks(env.DB, req, path, uid, now);
  if (path === '/mail' || path.startsWith('/mail/')) return handleMail(env.DB, req, path, uid, now);
  if (path === '/online' && req.method === 'GET') return json({ n: await onlineCount(env.DB, now) });
  if (path === '/live' || path === '/live/ws') return req.method !== 'GET' || (path === '/live/ws') !== socket ? fail(404, 'NOT_FOUND') : socket ? forward(stub(env.USER_LIVE, uid)) : json({ ok: true });
  if (path === '/friends' || path.startsWith('/friends/'))
    return handleFriends(env.DB, req, path, uid, now, {
      roomOf: async (code, who) => {
        if (!DUEL_CODE.test(code)) return null;
        const res = await stub(env.DUEL_ROOM, code).fetch(new Request(`https://duel/member?uid=${encodeURIComponent(who)}`));
        return res.ok ? ((await res.json()) as { name: string; team: boolean }) : null;
      },
      poke: (who) => quietly(stub(env.USER_LIVE, who).fetch(new Request('https://user/poke', { method: 'POST' }))),
    });

  if (path === '/duels' && req.method === 'GET') return json({ rooms: await listRooms(env.DB, now) });
  if (path === '/duels/watch' && req.method === 'GET') return json({ games: await listWatch(env.DB, now) });
  if (path === '/duels' && req.method === 'POST') {
    const body = await readJson(req, 30_000);
    if (!body) return fail(400, 'BAD_DATA');
    const host = await personOf(env, uid, body.level);
    for (let i = 0; i < 5; i++) {
      const code = randomCode();
      const res = await stub(env.DUEL_ROOM, code).fetch(new Request('https://duel/create', { method: 'POST', body: JSON.stringify({ code, host, meta: body.meta ?? {}, deck: body.deck }) }));
      if (res.status !== 409) return res;
    }
    return fail(503, 'TRY_AGAIN');
  }
  const d = /^\/duels\/([^/]+?)(?:\/(ws|join|watch))?$/.exec(path);
  if (d && DUEL_CODE.test(d[1]!)) {
    const duel = stub(env.DUEL_ROOM, d[1]!);
    if (d[2] === 'ws' ? socket : !d[2] && req.method === 'GET') return forward(duel);
    if (d[2] === 'watch' && req.method === 'GET') {
      const games = await listWatch(env.DB, now, d[1]!);
      return games === null ? fail(404, 'NO_ROOM') : games === 'closed' ? fail(403, 'NOT_ALLOWED') : json({ games });
    }
    if (d[2] === 'join' && req.method === 'POST') {
      const body = await readJson(req, 30_000);
      if (!body) return fail(400, 'BAD_DATA');
      return duel.fetch(new Request('https://duel/join', { method: 'POST', body: JSON.stringify({ who: await personOf(env, uid, body.level), deck: body.deck }) }));
    }
  }
  return fail(404, 'NOT_FOUND');
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    try {
      return withCors(env, req, await handle(req, env));
    } catch (e) {
      console.error(e);
      return withCors(env, req, fail(500, 'SERVER_ERROR'));
    }
  },
};

/** บันทึกผลแรงก์ไม่ได้: ลองใหม่กี่ครั้ง (ห่างขึ้นเรื่อย ๆ รวม ~3 ชม.) */
const MAX_SAVE_TRIES = 11;
const endReason = (d: RoomData): string => {
  const e = [...d.state!.log].reverse().find((x) => x.type === 'gameOver');
  return e?.type === 'gameOver' ? e.reason : '';
};

export class GameRoomObject extends SocketRoom<Attachment> {
  private room: GameRoom | null = null;

  constructor(ctx: DoState, env: Env) {
    super(ctx, env);
    void ctx.blockConcurrencyWhile(async () => {
      const data = await ctx.storage.get<RoomData>('room');
      if (data) this.room = new GameRoom(data, { db: serverDb(), random: cryptoRandom });
    });
  }

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/create') {
      if (this.room) return json({ error: 'EXISTS' }, 409);
      try {
        this.room = GameRoom.create((await req.json()) as RoomInit, { db: serverDb(), random: cryptoRandom }, Date.now());
      } catch (e) {
        if (e instanceof RoomError) return json({ error: e.code, message: e.message }, 400);
        throw e;
      }
      await this.save();
      return json({ ok: true });
    }
    if (url.pathname === '/status') return json({ status: this.room?.data.status ?? null });
    const uid = req.headers.get('x-uid') ?? '';
    if (req.method === 'POST') {
      // ออกจากเกมตอนที่ WebSocket หลุดอยู่
      const seat = this.room?.seatOf(uid);
      if (seat) await this.run((room) => room.handle(seat, { t: 'leave' }, Date.now(), this.online()));
      return json({ ok: true });
    }
    const entry = await this.admit(uid);
    if ('error' in entry) return json({ error: entry.error }, entry.error === 'NO_ROOM' ? 404 : 403);
    if (req.headers.get('upgrade') !== 'websocket') return json({ ok: true, uid });
    const room = this.room!;
    const { to } = entry;
    // บัญชีเดียวกันต่อซ้ำ (เปิดสองเครื่อง / เน็ตกลับมา) = ใช้อันใหม่
    for (const x of this.sockets()) if (x.at.uid === uid) x.ws.close(4001, 'replaced');
    const pf = url.searchParams.get('pf')?.slice(0, 16);
    const colo = req.headers.get('x-colo');
    const { client, server } = this.accept({ ...entry, ...(pf ? { pf } : {}), ...(colo ? { colo } : {}) });
    if (to !== 'watch') room.data.activeAt[to] = Date.now();
    this.push(server, room.snapshot(to, this.online()));
    if (to !== 'watch') this.announceSeats(server);
    await this.save();
    await this.watchersChanged(to === 'watch' ? undefined : server);
    return upgraded(client);
  }

  /** ใครเข้าได้: ผู้เล่นของที่นั่ง · สมาชิกห้องดวลเดียวกัน · คนนอกถ้าห้องเปิดให้ชมและยังไม่เต็ม */
  private async admit(uid: string): Promise<Attachment | { error: string }> {
    if (!this.room) return { error: 'NO_ROOM' };
    const seat = this.room.seatOf(uid);
    if (seat) return { uid, to: seat };
    const { watch, room } = this.room.data;
    const member = !!room && (await stub(this.env.DUEL_ROOM, room).fetch(new Request(`https://duel/member?uid=${encodeURIComponent(uid)}`)).then((r) => r.ok, () => false));
    if (!member && !watch) return { error: 'NOT_ALLOWED' };
    if (!member && this.sockets().filter((x) => x.at.to === 'watch' && !x.at.member && x.at.uid !== uid).length >= MAX_WATCHERS) return { error: 'WATCH_FULL' };
    return { uid, to: 'watch', name: (await personOf(this.env, uid)).name, ...(member ? { member: true as const } : {}) };
  }

  private online(except?: Socket): Online {
    const seats = new Map(this.sockets(except).flatMap((x) => (x.at.to !== 'watch' ? [[x.at.to, x.at] as const] : [])));
    return { has: (k) => seats.has(k), get: (k) => seats.get(k)?.pf, colo: (k) => seats.get(k)?.colo };
  }
  private send(out: Out[]): void {
    const text = new Map<unknown, string>();
    const list = this.sockets();
    for (const o of out) {
      for (const x of list) {
        if (x.at.to !== o.to) continue;
        let t = text.get(o.msg);
        if (t === undefined) text.set(o.msg, (t = JSON.stringify(o.msg)));
        this.push(x.ws, t);
      }
    }
  }
  private announceSeats(except?: Socket, gone?: Socket): void {
    const t = JSON.stringify({ t: 'seats', seats: this.room!.seatInfo(this.online(gone)) });
    for (const x of this.sockets(gone)) if (x.ws !== except) this.push(x.ws, t);
  }
  /** รายชื่อผู้ชมเปลี่ยน: บอกทุกคน (only = คนที่เพิ่งเข้าคนเดียว) + จำนวนในหน้า "ชมการดวล" */
  private async watchersChanged(only?: Socket, gone?: Socket): Promise<void> {
    const names = this.sockets(gone).flatMap((x) => (x.at.to === 'watch' ? [x.at.name ?? ''] : []));
    if (only && !names.length) return;
    const t = JSON.stringify({ t: 'watchers', names });
    for (const x of this.sockets(gone)) if (!only || x.ws === only) this.push(x.ws, t);
    if (!only) await this.publishLive(gone);
  }
  private async publishLive(gone?: Socket): Promise<void> {
    const d = this.room!.data;
    if (!d.watch || (d.status !== 'choosing' && d.status !== 'playing')) return;
    await quietly(saveLive(this.env.DB, d.code, d.state?.turn ?? 1, this.sockets(gone).filter((x) => x.at.to === 'watch' && !x.at.member).length, Date.now()));
  }
  private async save(): Promise<void> {
    const room = this.room!;
    // เก็บเป็นก้อนเดียว: คิดเงินตามจำนวนแถวที่เขียน และตรงนี้ทำทุกครั้งที่กด
    room.data.savedAt = Date.now();
    await this.ctx.storage.put('room', room.data);
    await this.ctx.storage.setAlarm(Math.max(Date.now() + 50, room.nextDeadline() ?? Date.now() + (room.data.unsaved === undefined ? IDLE_MS : 10_000 * 2 ** room.data.unsaved)));
  }

  /** ทำงานกับห้องหนึ่งครั้ง: เก็บก่อนส่ง (ถ้าเซิร์ฟเวอร์ล้มระหว่างนี้ ผู้เล่นจะไม่เห็นผลที่ไม่ได้ถูกบันทึก) แล้วบอกส่วนอื่นเมื่อเทิร์น/สถานะเปลี่ยน */
  private async run(fn: (room: GameRoom) => Out[]): Promise<void> {
    const room = this.room!;
    const d = room.data;
    const was = { status: d.status, turn: d.state?.turn };
    const out = fn(room);
    if (d.status === 'playing' && was.status !== 'playing') d.startedAt = Date.now();
    await this.save();
    this.send(out);
    const ended = (d.status === 'over' || d.status === 'void') && was.status !== d.status;
    if (ended) {
      if (d.room) await quietly(stub(this.env.DUEL_ROOM, d.room).fetch(new Request(`https://duel/over?game=${encodeURIComponent(d.code)}`, { method: 'POST' })));
      if (d.watch) await quietly(dropLive(this.env.DB, d.code));
      if (d.kind !== 'duel') await quietly(this.env.DB.prepare('DELETE FROM playing WHERE game = ?').bind(d.code).run());
      if (d.unsaved !== undefined) await this.saveRank();
      if (d.status === 'over') await quietly(this.pay());
      await quietly(this.log());
    } else if (d.state?.turn !== was.turn) await this.publishLive();
  }

  /** จดเกมนี้ไว้เป็นสถิติ */
  private async log(): Promise<void> {
    const d = this.room!.data;
    const over = d.status === 'over';
    const now = Date.now();
    const side = (k: 'p1' | 'p2') => d.start.decks[k]!.map((c) => splitFoil(c).cardNo);
    const keys = this.room!.seatKeys();
    await saveGame(
      this.env.DB,
      { game: `${d.code}/${d.round}`, kind: d.kind, players: keys.map((k) => d.seats[k]!.uid), win: over ? d.state!.winner! : null, first: d.first, turn: d.state?.turn ?? 0, secs: d.startedAt ? Math.round((now - d.startedAt) / 1000) : null, reason: over ? endReason(d) : 'void', engine: ENGINE_VERSION, ...(d.kind !== 'ranked' && keys.length === 2 ? { decks: [side('p1'), side('p2')] } : {}) },
      now,
    );
  }

  /** เหรียญของเกมนี้ (ไม่นับผล = ไม่ได้) */
  private async pay(): Promise<void> {
    const d = this.room!.data;
    const { winner, turn } = d.state!;
    const players = this.room!.seatKeys().map((k) => ({ uid: d.seats[k]!.uid, won: keySide(k) === winner, stats: this.room!.statsOf(k) }));
    const got = await payGame(this.env.DB, { game: `${d.code}/${d.round}`, kind: d.kind, turn, players }, Date.now());
    for (const x of this.sockets()) if (x.at.to !== 'watch' && got[x.at.uid]) this.push(x.ws, { t: 'coins', ...got[x.at.uid]! } satisfies ServerMsg);
  }

  /** บันทึกผลแรงก์แล้วบอกทั้งสองคน · ฐานข้อมูลขัดข้อง = ลองใหม่ด้วย alarm (บันทึกซ้ำไม่ได้: ดู saveRanked) */
  private async saveRank(): Promise<void> {
    const d = this.room!.data;
    try {
      d.ranks = await saveRanked(
        this.env.DB,
        { game: d.code, season: d.season!, p1: d.seats.p1!.uid, p2: d.seats.p2!.uid, decks: { p1: d.start.decks.p1!.map((c) => splitFoil(c).cardNo), p2: d.start.decks.p2!.map((c) => splitFoil(c).cardNo) }, win: d.state!.winner!, first: d.first!, turn: d.state!.turn, reason: endReason(d), engine: ENGINE_VERSION },
        Date.now(),
      );
      delete d.unsaved;
    } catch (e) {
      console.error(e);
      d.unsaved = (d.unsaved ?? 0) + 1;
      if (d.unsaved >= MAX_SAVE_TRIES) delete d.unsaved;
    }
    await this.save();
    if (d.ranks) for (const x of this.sockets()) if (x.at.to !== 'watch') this.push(x.ws, { t: 'ranked', rank: d.ranks[keySide(x.at.to)] } satisfies ServerMsg);
  }

  async webSocketMessage(ws: Socket, data: string | ArrayBuffer): Promise<void> {
    const at = ws.deserializeAttachment() as Attachment | null;
    if (!at || !this.room) return;
    const msg = this.read<ClientMsg>(ws, data);
    if (!msg) return;
    const { to } = at;
    if (to === 'watch') {
      if (msg.t === 'sync') this.push(ws, this.room.snapshot('watch', this.online()));
      return;
    }
    await this.run((room) => room.handle(to, msg, Date.now(), this.online()));
  }
  async webSocketClose(ws: Socket): Promise<void> {
    const at = ws.deserializeAttachment() as Attachment | null;
    this.bye(ws);
    if (!this.room || !at) return;
    if (at.to === 'watch') await this.watchersChanged(undefined, ws);
    else this.announceSeats(undefined, ws);
  }

  async alarm(): Promise<void> {
    if (!this.room) return;
    const now = Date.now();
    if (this.room.data.unsaved !== undefined) return this.saveRank();
    const saved = this.room.data.savedAt ?? 0;
    if (this.room.nextDeadline() === null) {
      if (now - saved >= IDLE_MS && this.sockets().length === 0) {
        await this.ctx.storage.deleteAll();
        this.room = null;
      } else await this.ctx.storage.setAlarm(now + IDLE_MS);
      return;
    }
    await this.run((room) => room.tick(now, this.online()));
  }
}

export class DuelRoomObject extends SocketRoom<{ uid: string }> {
  private lobby: DuelLobby | null = null;

  constructor(ctx: DoState, env: Env) {
    super(ctx, env);
    void ctx.blockConcurrencyWhile(async () => {
      const data = await ctx.storage.get<DuelData>('duel');
      if (data) this.lobby = new DuelLobby(data);
    });
  }

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const now = Date.now();
    if (url.pathname === '/create') {
      const b = (await req.json()) as { code: string; host: Person; meta: Record<string, unknown>; deck: unknown };
      if (this.lobby) return json({ error: 'EXISTS' }, 409);
      this.lobby = DuelLobby.create(b.code, b.host, b.meta, b.deck, now);
      await this.changed(now);
      return json({ code: b.code, uid: b.host.uid });
    }
    const lobby = this.lobby;
    if (!lobby) return json({ error: 'NO_ROOM' }, 404);
    if (url.pathname === '/member') return lobby.isMember(url.searchParams.get('uid') ?? '') ? json({ name: lobby.data.room.meta.name, team: !!lobby.data.room.meta.team }) : json({ error: 'NOT_MEMBER' }, 403);
    if (url.pathname === '/over') {
      if (lobby.gameOver(url.searchParams.get('game') ?? '')) await this.changed(now);
      return json({ ok: true });
    }
    if (url.pathname === '/join') {
      const b = (await req.json()) as { who: Person; deck: unknown };
      try {
        lobby.join(b.who, b.deck, now);
      } catch (e) {
        if (e instanceof RoomError) return json({ error: e.code }, 409);
        throw e;
      }
      // ยังต่ออยู่จากแท็บเดิม = ไม่ถือว่าหลุด
      if (this.sockets().some((x) => x.at.uid === b.who.uid)) lobby.connected(b.who.uid);
      await this.changed(now);
      return json({ code: lobby.data.code, uid: b.who.uid });
    }
    const uid = req.headers.get('x-uid') ?? '';
    if (!lobby.isMember(uid)) return json({ error: 'NOT_MEMBER' }, 403);
    if (req.headers.get('upgrade') !== 'websocket') return json({ ok: true });
    for (const x of this.sockets()) if (x.at.uid === uid) x.ws.close(4001, 'replaced');
    const { client, server } = this.accept({ uid });
    lobby.connected(uid);
    this.push(server, { t: 'chat', list: lobby.data.chat, all: true } satisfies DuelServerMsg);
    await this.changed(now);
    return upgraded(client);
  }

  private all(msg: DuelServerMsg): void {
    const t = JSON.stringify(msg);
    for (const x of this.sockets()) this.push(x.ws, t);
  }
  private async save(now: number): Promise<void> {
    await this.ctx.storage.put('duel', this.lobby!.data);
    await this.ctx.storage.setAlarm(Math.max(now + 50, Math.min(this.lobby!.nextDeadline() ?? Infinity, now + IDLE_MS / 2)));
  }
  /** ห้องเปลี่ยน: เก็บ ส่งให้ทุกคน และปรับรายการห้อง */
  private async changed(now: number): Promise<void> {
    await this.save(now);
    this.all(this.lobby!.view());
    await quietly(saveRoom(this.env.DB, this.lobby!, now));
  }
  private async close(now: number): Promise<void> {
    const { code } = this.lobby!.data;
    this.all({ t: 'closed' });
    for (const x of this.sockets()) this.bye(x.ws);
    this.lobby = null;
    await this.ctx.storage.deleteAll();
    await quietly(dropRoom(this.env.DB, code, now));
  }
  private async startGame(t: string): Promise<void> {
    // กันคนลุก/ออกระหว่างรอสร้างห้องเกม
    await this.ctx.blockConcurrencyWhile(async () => {
      const lobby = this.lobby!;
      const game = `${lobby.data.code}-${randomCode()}`;
      const res = await stub(this.env.GAME_ROOM, game)
        .fetch(new Request('https://room/create', { method: 'POST', body: JSON.stringify(lobby.gameInit(t, game)) }))
        .catch(() => null);
      if (res?.ok) lobby.started(t, game);
      else lobby.startFailed(t);
    });
  }
  private async finish(r: DuelResult, now: number): Promise<void> {
    if (r.closed) return this.close(now);
    if (r.start) await this.startGame(r.start);
    if (r.changed) await this.changed(now);
    if (r.chat) {
      await this.save(now);
      this.all({ t: 'chat', list: [r.chat] });
    }
  }

  async webSocketMessage(ws: Socket, data: string | ArrayBuffer): Promise<void> {
    const at = ws.deserializeAttachment() as { uid: string } | null;
    if (!at || !this.lobby?.isMember(at.uid)) return;
    const msg = this.read<DuelClientMsg>(ws, data);
    if (!msg) return;
    const now = Date.now();
    // ก่อนกดพร้อม: ห้องที่ต้องใช้การ์ดที่มี = ตรวจการ์ด · ทุกห้อง = ฟอยที่ไม่มีจริงแสดงเป็นใบธรรมดา
    if (msg.t === 'ready' && msg.on) {
      const deck = this.lobby.data.decks[at.uid]!;
      try {
        const real = await (this.lobby.data.room.meta.owned ? ownedDeck : ownedFoils)(this.env.DB, at.uid, deck, now);
        // เปลี่ยนเด็ค/ออกจากห้องระหว่างตรวจ = ไม่นับการกดครั้งนี้
        if (this.lobby?.data.decks[at.uid] !== deck) return;
        this.lobby.data.decks[at.uid] = real;
      } catch (e) {
        if (!(e instanceof RoomError)) throw e;
        return this.push(ws, { t: 'err', code: e.code } satisfies DuelServerMsg);
      }
    }
    const r = this.lobby.handle(at.uid, msg, now);
    if (r.error) this.push(ws, { t: 'err', code: r.error } satisfies DuelServerMsg);
    if (msg.t === 'deck') await this.save(now);
    // ออกจากห้องแล้ว: ไม่ให้ webSocketClose นับว่า "หลุด"
    if (msg.t === 'leave') ws.serializeAttachment(null);
    await this.finish(r, now);
    if (msg.t === 'leave') this.bye(ws);
  }
  async webSocketClose(ws: Socket): Promise<void> {
    const at = ws.deserializeAttachment() as { uid: string } | null;
    this.bye(ws);
    if (!at || !this.lobby?.isMember(at.uid) || this.sockets(ws).some((x) => x.at.uid === at.uid)) return;
    const now = Date.now();
    this.lobby.disconnected(at.uid, now);
    await this.changed(now);
  }
  async alarm(): Promise<void> {
    if (!this.lobby) return;
    const now = Date.now();
    const r = this.lobby.tick(now);
    // ไม่มีอะไรเปลี่ยน = แค่ต่ออายุแถวในรายการห้อง
    await this.finish(r.closed ? r : { changed: true }, now);
  }
}
