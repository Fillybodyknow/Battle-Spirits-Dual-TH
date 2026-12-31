/**
 * Worker + Durable Object ของห้องเกม
 *   /auth/* , /me*         ล็อกอิน + ข้อมูลบัญชี (auth.ts / account.ts · ฐานข้อมูล D1)
 *   POST /rooms            สร้างห้อง (ตอนนี้เฉพาะ DEV_OPEN · ขั้นถัดไประบบจับคู่/ห้องดวลเป็นคนเรียก)
 *   GET  /rooms/<code>     เข้าห้องเกมนี้ได้ไหม · /rooms/<code>/ws = WebSocket (ผู้เล่น = uid ของ session ตรงกับที่นั่ง · คนอื่น = ผู้ชมถ้าห้องเปิดให้ชม)
 *   GET  /duels            รายการห้องดวล · /duels/watch โต๊ะที่ชมได้ · /duels/<code>/watch ของห้องนี้
 *   POST /duels            สร้างห้องดวล · /duels/<code>/join เข้าห้อง · GET /duels/<code>/ws WebSocket ของห้อง
 * ใช้ WebSocket Hibernation: ห้องที่เงียบไม่คิดค่าเวลา · state อยู่ใน storage เสมอ (ห้ามพึ่งตัวแปรในหน่วยความจำ)
 */
import { cryptoRandom, GameRoom, RoomError, serverDb, type Out, type RoomData } from './room';
import type { ClientMsg, DuelClientMsg, DuelServerMsg, RoomInit } from './protocol';
import { DuelLobby, type DuelData, type DuelResult, type Person } from './duel';
import { dropLive, dropRoom, listRooms, listWatch, saveLive, saveRoom } from './rooms-db';
import { handleAccount } from './account';
import { currentUser, handleAuth, methods } from './auth';
import { allowedOrigin, fail, isDev, json, readJson, withCors, type Env as BaseEnv } from './http';
import type { TableSeat } from '../../web/src/online/transport';

interface DoStub {
  fetch(req: Request): Promise<Response>;
}
export interface Env extends BaseEnv {
  GAME_ROOM: DoNamespace;
  DUEL_ROOM: DoNamespace;
}
interface DoNamespace {
  idFromName(name: string): unknown;
  get(id: unknown): DoStub;
}
const stub = (ns: DoNamespace, name: string): DoStub => ns.get(ns.idFromName(name));
interface Socket {
  send(data: string): void;
  close(code?: number, reason?: string): void;
  serializeAttachment(v: unknown): void;
  deserializeAttachment(): unknown;
}
interface DoState {
  storage: {
    get<T>(key: string): Promise<T | undefined>;
    put(key: string, value: unknown): Promise<void>;
    deleteAll(): Promise<void>;
    setAlarm(at: number): Promise<void>;
  };
  acceptWebSocket(ws: unknown): void;
  getWebSockets(): Socket[];
  setWebSocketAutoResponse?(pair: unknown): void;
  blockConcurrencyWhile<T>(fn: () => Promise<T>): Promise<T>;
}
interface Attachment {
  uid: string;
  to: TableSeat | 'watch';
  /** ผู้ชม: ชื่อที่แสดง · member = สมาชิกห้องดวล (ไม่นับในจำนวนผู้ชมคนนอก) */
  name?: string;
  member?: true;
  pf?: string;
}

/** ห้องเงียบเกินนี้ = ลบทิ้ง */
const IDLE_MS = 12 * 3600_000;
const MAX_WATCHERS = 10;
const MAX_MESSAGE = 32_000;
const CODE = /^[A-Za-z0-9-]{4,40}$/;
const DUEL_CODE = /^[A-Z0-9]{5}$/;
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const randomCode = (): string => Array.from(crypto.getRandomValues(new Uint8Array(5)), (x) => ALPHABET[x % 32]!).join('');

/** ปิง/ปอง: Cloudflare ตอบให้เองโดยไม่ปลุกห้อง (ไม่คิดค่าเวลา) */
function autoPong(ctx: DoState): void {
  const Pair = (globalThis as { WebSocketRequestResponsePair?: new (a: string, b: string) => unknown }).WebSocketRequestResponsePair;
  if (Pair) ctx.setWebSocketAutoResponse?.(new Pair('ping', 'pong'));
}

async function personOf(env: Env, uid: string, level?: unknown): Promise<Person> {
  const u = await env.DB.prepare('SELECT name, avatar FROM users WHERE id = ?').bind(uid).first<{ name: string | null; avatar: string | null }>();
  const lv = typeof level === 'number' && Number.isInteger(level) && level > 0 && level < 1000 ? level : 0;
  return { uid, name: u?.name || 'นักดวล', ...(u?.avatar ? { avatar: u.avatar } : {}), ...(lv ? { level: lv } : {}) };
}

/** API ทั้งหมด (แยกจาก export default ให้เทสต์ใส่ fetch จำลองได้) */
export async function handle(req: Request, env: Env, http: typeof fetch = (u, o) => fetch(u, o), now = Date.now()): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname;
  const origin = req.headers.get('origin');
  if (req.method === 'OPTIONS') return new Response(null, { status: allowedOrigin(env, origin) ? 204 : 403 });
  const socket = req.headers.get('upgrade') === 'websocket';
  // คำขอที่เปลี่ยนข้อมูล / WebSocket ต้องมาจากหน้าเว็บของเรา (คุกกี้ถูกแนบไปเองได้: กันเว็บอื่นสั่งแทนผู้เล่น)
  if ((req.method !== 'GET' || socket) && !allowedOrigin(env, origin) && !(isDev(env) && !origin)) return fail(403, 'BAD_ORIGIN');
  if (path.startsWith('/auth/')) return handleAuth(env, req, path, now, http);

  const me = await currentUser(env, req, now);
  const room = (code: string) => env.GAME_ROOM.get(env.GAME_ROOM.idFromName(code));
  const renewed = (res: Response): Response => {
    if (!me?.renew) return res;
    const out = new Response(res.body, res);
    out.headers.append('set-cookie', me.renew);
    return out;
  };
  if (path === '/me' && req.method === 'GET') return renewed(json({ user: me?.user ?? null, methods: methods(env) }));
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
    return to.fetch(new Request(req, { headers }));
  };
  const m = /^\/rooms\/([^/]+?)(\/ws)?$/.exec(path);
  if (m && CODE.test(m[1]!) && req.method === 'GET' && !!m[2] === socket) return forward(room(m[1]!));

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

/** ส่วนที่ห้องทุกแบบใช้ร่วมกัน: ส่งข้อความ / รายชื่อที่ต่ออยู่ */
abstract class SocketRoom<A extends { uid: string }> {
  constructor(
    protected readonly ctx: DoState,
    protected readonly env: Env,
  ) {
    autoPong(ctx);
  }
  protected sockets(except?: Socket): { ws: Socket; at: A }[] {
    return this.ctx.getWebSockets().flatMap((ws) => {
      const at = ws === except ? null : (ws.deserializeAttachment() as A | null);
      return at ? [{ ws, at }] : [];
    });
  }
  protected push(ws: Socket, msg: unknown): void {
    try {
      ws.send(typeof msg === 'string' ? msg : JSON.stringify(msg));
    } catch {
      // ปิดไปแล้ว: webSocketClose จัดการ
    }
  }
  protected accept(at: A): { client: unknown; server: Socket } {
    const { 0: client, 1: server } = new (globalThis as unknown as { WebSocketPair: new () => { 0: unknown; 1: Socket } }).WebSocketPair();
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment(at);
    return { client, server };
  }
  /** อ่านข้อความ JSON (ผิดรูปแบบ / ใหญ่เกิน = ตัดการเชื่อมต่อ) */
  protected read<M>(ws: Socket, data: string | ArrayBuffer): M | null {
    if (typeof data !== 'string' || data.length > MAX_MESSAGE) return (ws.close(1009, 'too big'), null);
    try {
      const m = JSON.parse(data) as M | null;
      if (m && typeof m === 'object') return m;
    } catch {
      // ด้านล่าง
    }
    ws.close(1003, 'bad json');
    return null;
  }
  abstract webSocketClose(ws: Socket): Promise<void>;
  webSocketError(ws: Socket): Promise<void> {
    return this.webSocketClose(ws);
  }
  /** ต้องปิดตอบเอง ไม่งั้นฝั่งผู้เล่นค้างรอจนหมดเวลา (ปิดไปแล้ว = เรียกซ้ำได้) */
  protected bye(ws: Socket): void {
    try {
      ws.close(1000, 'bye');
    } catch {
      // ปิดไปแล้ว
    }
  }
}
const upgraded = (client: unknown): Response => new Response(null, { status: 101, webSocket: client } as ResponseInit);
/** งานเสริมที่ล้มเหลวได้โดยไม่กระทบการเล่น (รายการห้อง / แจ้งห้องดวล) */
const quietly = (p: Promise<unknown>): Promise<void> => p.then(() => {}, (e: unknown) => console.error(e));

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
    const uid = req.headers.get('x-uid') ?? '';
    const entry = await this.admit(uid);
    if ('error' in entry) return json({ error: entry.error }, entry.error === 'NO_ROOM' ? 404 : 403);
    if (req.headers.get('upgrade') !== 'websocket') return json({ ok: true, uid });
    const room = this.room!;
    const { to } = entry;
    // บัญชีเดียวกันต่อซ้ำ (เปิดสองเครื่อง / เน็ตกลับมา) = ใช้อันใหม่
    for (const x of this.sockets()) if (x.at.uid === uid) x.ws.close(4001, 'replaced');
    const pf = url.searchParams.get('pf')?.slice(0, 16);
    const { client, server } = this.accept({ ...entry, ...(pf ? { pf } : {}) });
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

  private online(except?: Socket): Map<TableSeat, string> {
    return new Map(this.sockets(except).flatMap((x) => (x.at.to !== 'watch' ? [[x.at.to, x.at.pf ?? ''] as const] : [])));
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
    await this.ctx.storage.put('room', room.data);
    await this.ctx.storage.put('savedAt', Date.now());
    await this.ctx.storage.setAlarm(Math.max(Date.now() + 50, room.nextDeadline() ?? Date.now() + IDLE_MS));
  }

  /** ทำงานกับห้องหนึ่งครั้ง: เก็บก่อนส่ง (ถ้าเซิร์ฟเวอร์ล้มระหว่างนี้ ผู้เล่นจะไม่เห็นผลที่ไม่ได้ถูกบันทึก) แล้วบอกส่วนอื่นเมื่อเทิร์น/สถานะเปลี่ยน */
  private async run(fn: (room: GameRoom) => Out[]): Promise<void> {
    const room = this.room!;
    const d = room.data;
    const was = { status: d.status, turn: d.state?.turn };
    const out = fn(room);
    await this.save();
    this.send(out);
    const ended = (d.status === 'over' || d.status === 'void') && was.status !== d.status;
    if (ended) {
      if (d.room) await quietly(stub(this.env.DUEL_ROOM, d.room).fetch(new Request(`https://duel/over?game=${encodeURIComponent(d.code)}`, { method: 'POST' })));
      if (d.watch) await quietly(dropLive(this.env.DB, d.code));
    } else if (d.state?.turn !== was.turn) await this.publishLive();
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
    const saved = (await this.ctx.storage.get<number>('savedAt')) ?? 0;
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
    if (url.pathname === '/member') return lobby.isMember(url.searchParams.get('uid') ?? '') ? json({ ok: true }) : json({ error: 'NOT_MEMBER' }, 403);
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
